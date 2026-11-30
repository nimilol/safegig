// Opens a delivery link so the verifier can read it. Honest about what it cannot read:
// anything it cannot open is reported as unreadable, and every item is then "cannot verify".

export type Delivery = {
  readable: boolean;
  kind: "text" | "html" | "json" | "github-repo" | "image" | "video" | "pdf" | "binary" | "blocked" | "error";
  url: string;
  note: string; // what was read, or why it could not be read
  text?: string; // extracted text (capped)
  image?: { mime: string; base64: string };
  // Small videos go inline (base64); large ones (> MAX_INLINE_VIDEO) are uploaded to Gemini's File API from `buffer`.
  video?: { mime: string; base64?: string; buffer?: Buffer; bytes: number; durationSec: number | null; large: boolean };
  meta: Record<string, string | number>;
};

const MAX_BYTES = 4_000_000;
export const MAX_INLINE_VIDEO = 18_000_000; // inline limit for one model request
const MAX_VIDEO_BYTES = 200_000_000; // larger videos go through Gemini's File API (2 GB limit); 200 MB keeps the download sane

const REUPLOAD_HELP =
  "Upload the file to Google Drive (set sharing to 'Anyone with the link') or use a direct .mp4 link, then resubmit.";

import { walledSite } from "../sites";
export { walledSite };

/** Share links -> direct file downloads. */
function directLink(url: URL): URL {
  const h = url.hostname.toLowerCase();
  if (h === "drive.google.com") {
    const id = url.pathname.match(/\/file\/d\/([\w-]+)/)?.[1] || url.searchParams.get("id");
    // usercontent + confirm=t skips Drive's "can't scan for viruses" page on larger files
    if (id) return new URL(`https://drive.usercontent.google.com/download?id=${id}&export=download&confirm=t`);
  }
  if (h.endsWith("dropbox.com")) {
    const u = new URL(url.toString());
    u.searchParams.delete("dl");
    u.searchParams.set("raw", "1");
    return u;
  }
  return url;
}

/** Duration of an MP4/MOV file from its 'mvhd' box (no external tools). */
export function mp4DurationSec(buf: Buffer): number | null {
  const i = buf.indexOf("mvhd");
  if (i < 0 || i + 32 > buf.length) return null;
  const version = buf[i + 4];
  try {
    if (version === 1) {
      const timescale = buf.readUInt32BE(i + 24);
      const duration = Number(buf.readBigUInt64BE(i + 28));
      return timescale ? duration / timescale : null;
    }
    const timescale = buf.readUInt32BE(i + 16);
    const duration = buf.readUInt32BE(i + 20);
    return timescale ? duration / timescale : null;
  } catch {
    return null;
  }
}
const MAX_TEXT = 60_000;
const TIMEOUT_MS = 15_000;

function blockedHost(host: string) {
  const h = host.toLowerCase();
  return (
    h === "localhost" || h.endsWith(".local") || h.endsWith(".internal") ||
    /^127\./.test(h) || /^10\./.test(h) || /^192\.168\./.test(h) || /^169\.254\./.test(h) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(h) || h === "0.0.0.0" || h.startsWith("[")
  );
}

async function get(url: string, accept = "*/*") {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    return await fetch(url, { signal: ctrl.signal, redirect: "follow", headers: { accept, "user-agent": "SafeGig-Verifier/1.0" } });
  } finally {
    clearTimeout(t);
  }
}

function decodeEntities(t: string) {
  return t.replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
}

/** HTML -> readable text that keeps structure (headings, rows, list items, links), so the model sees sections. */
function htmlToText(html: string) {
  const links = Array.from(html.matchAll(/<(?:a|img|video|source)\b[^>]*(?:href|src)=["']([^"']+)["']/gi)).map((m) => m[1]);
  let t = html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<title[^>]*>([\s\S]*?)<\/title>/gi, "\nPAGE TITLE: $1\n");
  t = t.replace(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi, (_m, l, inner) => `\n${"#".repeat(Number(l))} ${inner.replace(/<[^>]+>/g, " ").trim()}\n`);
  t = t.replace(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, (_m, href, inner) => `${inner.replace(/<[^>]+>/g, " ").trim()} [link: ${href}]`);
  t = t.replace(/<\/(td|th)>/gi, " | ").replace(/<(tr)[^>]*>/gi, "\n| ").replace(/<li[^>]*>/gi, "\n- ");
  t = t.replace(/<(br|hr)\s*\/?>/gi, "\n").replace(/<\/(p|div|section|header|footer|article|main|nav|table|ul|ol|tr|h[1-6])>/gi, "\n");
  t = t.replace(/<(section|header|footer|nav|main|article)\b[^>]*?(?:id=["']([^"']+)["'])?[^>]*>/gi, (_m, tag, id) => `\n[${tag}${id ? ` #${id}` : ""}]\n`);
  t = decodeEntities(t.replace(/<[^>]+>/g, " "));
  const text = t.split("\n").map((l) => l.replace(/[ \t]+/g, " ").trim()).filter(Boolean).join("\n");
  return { text, links: Array.from(new Set(links)).slice(0, 200) };
}

async function readGithubRepo(owner: string, repo: string, url: string): Promise<Delivery> {
  const meta: Record<string, string | number> = { owner, repo };
  const info = await get(`https://api.github.com/repos/${owner}/${repo}`, "application/vnd.github+json");
  if (!info.ok) return { readable: false, kind: "error", url, note: `GitHub repo not accessible (HTTP ${info.status})`, meta };
  const repoJson: any = await info.json();
  const branch = repoJson.default_branch || "main";
  const tree = await get(`https://api.github.com/repos/${owner}/${repo}/git/trees/${branch}?recursive=1`, "application/vnd.github+json");
  const treeJson: any = tree.ok ? await tree.json() : { tree: [] };
  const files: string[] = (treeJson.tree || []).filter((n: any) => n.type === "blob").map((n: any) => `${n.path} (${n.size ?? "?"} bytes)`);
  let readme = "";
  const r = await get(`https://raw.githubusercontent.com/${owner}/${repo}/${branch}/README.md`);
  if (r.ok) readme = (await r.text()).slice(0, 20_000);
  const text =
    `GitHub repository ${owner}/${repo} (default branch ${branch}).\n` +
    `Description: ${repoJson.description ?? "(none)"}\n\nFILE TREE (${files.length} files):\n${files.slice(0, 600).join("\n")}\n\n` +
    `README.md:\n${readme || "(no README.md)"}`;
  return { readable: true, kind: "github-repo", url, note: `Read GitHub repo file tree (${files.length} files) and README`, text: text.slice(0, MAX_TEXT), meta };
}

export async function fetchDelivery(rawUrl: string): Promise<Delivery> {
  let url: URL;
  try {
    url = new URL(rawUrl.trim());
  } catch {
    return { readable: false, kind: "error", url: rawUrl, note: "delivery link is not a valid URL", meta: {} };
  }
  if (!/^https?:$/.test(url.protocol)) return { readable: false, kind: "error", url: rawUrl, note: `unsupported link type ${url.protocol}`, meta: {} };
  if (blockedHost(url.hostname) && process.env.VERIFIER_ALLOW_LOCAL !== "1") return { readable: false, kind: "error", url: rawUrl, note: "private / local addresses are not allowed", meta: {} };

  try {
    // GitHub repo root -> read the tree + README via the API
    const gh = url.hostname === "github.com" ? url.pathname.split("/").filter(Boolean) : [];
    if (gh.length === 2) return await readGithubRepo(gh[0], gh[1].replace(/\.git$/, ""), rawUrl);
    const walled = walledSite(url.hostname);
    if (walled) {
      return {
        readable: false, kind: "blocked", url: rawUrl,
        note: `${walled} blocks automated access, so the AI cannot open or watch this delivery. ${REUPLOAD_HELP}`,
        meta: { site: walled },
      };
    }
    url = directLink(url);
    // GitHub file view -> raw
    if (gh.length > 4 && gh[2] === "blob") {
      url = new URL(`https://raw.githubusercontent.com/${gh[0]}/${gh[1]}/${gh.slice(3).join("/")}`);
    }

    const res = await get(url.toString());
    const mime = (res.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    const len = Number(res.headers.get("content-length") || 0);
    const meta: Record<string, string | number> = { status: res.status, contentType: mime || "unknown", contentLength: len || "unknown", finalUrl: res.url };
    if (!res.ok) return { readable: false, kind: "error", url: rawUrl, note: `link returned HTTP ${res.status}`, meta };
    const isVideo = mime.startsWith("video/");
    const cap = isVideo ? MAX_VIDEO_BYTES : MAX_BYTES;
    if (len > cap) {
      return { readable: false, kind: isVideo ? "video" : "binary", url: rawUrl,
        note: isVideo ? `video is too large for the AI to watch (${(len / 1e6).toFixed(1)} MB, max ${MAX_VIDEO_BYTES / 1e6} MB). Export a smaller version and resubmit.` : `file too large to inspect (${len} bytes, ${mime})`, meta };
    }

    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > cap) return { readable: false, kind: isVideo ? "video" : "binary", url: rawUrl, note: `file too large to inspect (${(buf.length / 1e6).toFixed(1)} MB). Export a smaller version and resubmit.`, meta };

    if (isVideo) {
      const durationSec = mime === "video/mp4" || mime === "video/quicktime" ? mp4DurationSec(buf) : null;
      if (durationSec != null) meta.durationSec = Math.round(durationSec * 10) / 10;
      return {
        readable: true, kind: "video", url: rawUrl,
        note: `Watched video file (${mime}, ${(buf.length / 1e6).toFixed(1)} MB${durationSec != null ? `, ${durationSec.toFixed(1)} s long` : ""})`,
        video: buf.length > MAX_INLINE_VIDEO
          ? { mime, buffer: buf, bytes: buf.length, durationSec, large: true }
          : { mime, base64: buf.toString("base64"), bytes: buf.length, durationSec, large: false },
        meta,
      };
    }
    if (/(^|\.)drive(\.usercontent)?\.google\.com$/.test(url.hostname) && (mime === "text/html" || mime === "")) {
      return { readable: false, kind: "error", url: rawUrl,
        note: `Google Drive did not return the file. It is probably not shared publicly, or it is too large for a direct download. ${REUPLOAD_HELP}`, meta };
    }
    meta.bytes = buf.length;

    if (mime.startsWith("image/")) {
      return { readable: true, kind: "image", url: rawUrl, note: `Read image (${mime}, ${buf.length} bytes)`, image: { mime, base64: buf.toString("base64") }, meta };
    }
    if (mime === "text/html" || mime === "application/xhtml+xml") {
      const { text, links } = htmlToText(buf.toString("utf8"));
      return {
        readable: true, kind: "html", url: rawUrl, note: `Read web page (${text.length} chars, ${links.length} links)`,
        text: `PAGE TEXT:\n${text.slice(0, MAX_TEXT - 8000)}\n\nLINKS / MEDIA ON PAGE:\n${links.join("\n")}`.slice(0, MAX_TEXT), meta,
      };
    }
    if (mime.startsWith("text/") || mime === "application/json" || mime === "application/xml" || mime === "" ) {
      const text = buf.toString("utf8");
      return { readable: true, kind: mime === "application/json" ? "json" : "text", url: rawUrl, note: `Read text file (${text.length} chars)`, text: text.slice(0, MAX_TEXT), meta };
    }
    // Video / archives / PDFs etc: the verifier can see that the file exists and its type/size,
    // but cannot inspect its contents. Report that honestly as metadata only.
    return {
      readable: true, kind: mime === "application/pdf" ? "pdf" : "binary", url: rawUrl,
      note: `File exists but contents cannot be inspected (${mime || "unknown type"}, ${buf.length} bytes) — only type and size are known`,
      text: `The delivery link is a ${mime || "binary"} file of ${buf.length} bytes. Its contents cannot be inspected by the verifier. Only the file type and size are known.`,
      meta,
    };
  } catch (e: any) {
    return { readable: false, kind: "error", url: rawUrl, note: `could not open link (${e?.name === "AbortError" ? "timeout" : e?.message || "network error"})`, meta: {} };
  }
}
