// Opens a delivery link so the verifier can read it. Honest about what it cannot read:
// anything it cannot open is reported as unreadable, and every item is then "cannot verify".

export type Delivery = {
  readable: boolean;
  kind: "text" | "html" | "json" | "github-repo" | "image" | "pdf" | "binary" | "error";
  url: string;
  note: string; // what was read, or why it could not be read
  text?: string; // extracted text (capped)
  image?: { mime: string; base64: string };
  meta: Record<string, string | number>;
};

const MAX_BYTES = 4_000_000;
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
    // GitHub file view -> raw
    if (gh.length > 4 && gh[2] === "blob") {
      url = new URL(`https://raw.githubusercontent.com/${gh[0]}/${gh[1]}/${gh.slice(3).join("/")}`);
    }

    const res = await get(url.toString());
    const mime = (res.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    const len = Number(res.headers.get("content-length") || 0);
    const meta: Record<string, string | number> = { status: res.status, contentType: mime || "unknown", contentLength: len || "unknown", finalUrl: res.url };
    if (!res.ok) return { readable: false, kind: "error", url: rawUrl, note: `link returned HTTP ${res.status}`, meta };
    if (len > MAX_BYTES) return { readable: false, kind: "binary", url: rawUrl, note: `file too large to inspect (${len} bytes, ${mime})`, meta };

    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > MAX_BYTES) return { readable: false, kind: "binary", url: rawUrl, note: `file too large to inspect (${buf.length} bytes)`, meta };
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
