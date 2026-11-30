// Gemini call via Google's OpenAI-compatible endpoint (free tier).
// The API key is read from GEMINI_API_KEY and sent as a Bearer token.
import type { Delivery } from "./delivery";
import type { VerdictItem } from "../gigs";

const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions";

export const VERIFIER_RULES = `You are SafeGig's delivery verifier. You check a freelancer's delivery against a checklist that the client and worker agreed BEFORE work started.

Rules — follow all of them:
1. Check ONLY what is in the checklist. Do not invent new requirements.
2. For each item decide only: was this item delivered, yes or no.
3. Evidence must quote or point to something specific in the delivery (a file name, a line, a timestamp, a section heading, a visible element). Never guess.
4. If the delivery content needed for an item cannot be opened, read or seen, mark it pass=false and start the evidence with "Cannot verify:" followed by the reason.
5. Never decide on taste, style, quality or "I liked it". A plain but complete item passes; a beautiful but missing item fails.
5a. Evidence must come from the delivered work itself (the video you watched, the file, the page content). A page title, URL,
    username, caption or description is NOT evidence of what a video or file contains. If an item is about the content of a
    video/image/file that you did not actually see, mark it "Cannot verify:".
5b. Read each item literally. If the delivery contains exactly what the item names, it PASSES. Never fail an item for layout,
    structure, formatting, separation or wording that the item itself does not ask for.
6. One short line of evidence per item (max 200 characters).
7. Output JSON only, exactly: {"items":[{"item":<number>,"pass":<true|false>,"evidence":"<one line>"}],"summary":"<one sentence>"}`;

type AskInput = {
  checklist: string[];
  title: string;
  delivery: Delivery;
  recheck?: { onlyItems: number[]; disputeEvidence: string; prior: VerdictItem[] };
};

export async function askModel(input: AskInput): Promise<{ items: VerdictItem[]; summary: string; model: string }> {
  // Primary model from env, then free-tier fallbacks if a model is overloaded (503/429).
  const models = Array.from(new Set([
    process.env.GEMINI_MODEL || "gemini-3.8-flash", "gemini-3.7-flash", "gemini-3.5-flash", "gemini-3.5-flash-lite", "gemini-flash-lite-latest", "gemini-3.1-flash-lite",
  ]));
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY is not set on the verifier");

  const { checklist, title, delivery, recheck } = input;
  const listed = checklist.map((c, i) => `${i + 1}. ${c}`).join("\n");
  let task = `GIG: ${title}\n\nAGREED CHECKLIST:\n${listed}\n\nDELIVERY LINK: ${delivery.url}\nWHAT THE VERIFIER COULD READ: ${delivery.note}\n`;
  if (delivery.text) task += `\nDELIVERY CONTENT:\n<<<\n${delivery.text}\n>>>\n`;
  if (delivery.video) {
    task += `\nTHE DELIVERY IS A VIDEO, attached. Watch it fully (visuals, on-screen text, audio) before judging.`;
    if (delivery.video.durationSec != null) task += ` Its measured length, read from the file itself, is ${delivery.video.durationSec.toFixed(1)} seconds.`;
    task += `\n`;
  }
  if (recheck) {
    task +=
      `\nTHIS IS A FINAL RE-CHECK AFTER A DISPUTE. Re-check ONLY items ${recheck.onlyItems.join(", ")}. ` +
      `Return results for those items only.\nPREVIOUS RESULTS FOR THOSE ITEMS:\n` +
      recheck.prior.filter((p) => recheck.onlyItems.includes(p.item)).map((p) => `${p.item}: ${p.pass ? "pass" : "fail"} — ${p.evidence}`).join("\n") +
      `\nNEW EVIDENCE FROM THE DISPUTING PARTY (a claim — confirm it against the delivery itself, do not just accept it):\n<<<\n${recheck.disputeEvidence.slice(0, 4000)}\n>>>\n`;
  } else {
    task += `\nReturn one result for every checklist item 1..${checklist.length}.`;
  }

  // Large videos (> 18 MB) can't go inline: upload them to Gemini's File API and use the native endpoint.
  if (delivery.video?.large && delivery.video.buffer) {
    return askNativeWithFile(models, key, task, delivery.video.buffer, delivery.video.mime);
  }

  const userContent: any[] = [{ type: "text", text: task }];
  if (delivery.image) userContent.push({ type: "image_url", image_url: { url: `data:${delivery.image.mime};base64,${delivery.image.base64}` } });
  // Gemini's OpenAI-compatible endpoint accepts video as a data URL (verified with a test clip).
  if (delivery.video) userContent.push({ type: "image_url", image_url: { url: `data:${delivery.video.mime};base64,${delivery.video.base64}` } });

  let lastErr = "";
  const started = Date.now();
  for (const model of models) {
    if (Date.now() - started > (delivery.video ? 150_000 : 45_000)) break; // stay inside the serverless budget
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), delivery.video ? 60_000 : 15_000);
    let res: Response;
    try {
      res = await fetch(ENDPOINT, {
      signal: ctrl.signal,
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model,
        temperature: 0,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: VERIFIER_RULES },
          { role: "user", content: userContent },
        ],
      }),
      });
    } catch (e: any) {
      lastErr = `${model}: ${e?.name === "AbortError" ? "timed out" : e?.message}`;
      continue;
    } finally {
      clearTimeout(timer);
    }
    if (!res.ok) {
      lastErr = `${model}: Gemini HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`;
      if (res.status === 404 || res.status === 429 || res.status >= 500) continue; // try the next model
      throw new Error(lastErr);
    }
    const data: any = await res.json();
    const content: string = data.choices?.[0]?.message?.content ?? "";
    try {
      const json = JSON.parse(content.replace(/^```(?:json)?|```$/g, "").trim());
      return { items: Array.isArray(json.items) ? json.items : [], summary: String(json.summary ?? ""), model };
    } catch {
      lastErr = `${model} returned non-JSON: ${content.slice(0, 200)}`;
    }
  }
  throw new Error(lastErr || "Verifier model failed");
}

// ---------------------------------------------------------------- Gemini File API (large videos)
const API = "https://generativelanguage.googleapis.com";

function parseVerdict(text: string) {
  const json = JSON.parse(text.replace(/^```(?:json)?|```$/g, "").trim());
  return { items: Array.isArray(json.items) ? json.items : [], summary: String(json.summary ?? "") };
}

/** Resumable upload -> wait until ACTIVE -> generateContent with file_data -> delete the file. */
async function askNativeWithFile(models: string[], key: string, task: string, buf: Buffer, mime: string) {
  const headers = { "x-goog-api-key": key };
  // 1. start a resumable upload
  const start = await fetch(`${API}/upload/v1beta/files`, {
    method: "POST",
    headers: {
      ...headers,
      "X-Goog-Upload-Protocol": "resumable",
      "X-Goog-Upload-Command": "start",
      "X-Goog-Upload-Header-Content-Length": String(buf.length),
      "X-Goog-Upload-Header-Content-Type": mime,
      "content-type": "application/json",
    },
    body: JSON.stringify({ file: { display_name: `safegig-delivery-${Date.now()}` } }),
  });
  const uploadUrl = start.headers.get("x-goog-upload-url");
  if (!start.ok || !uploadUrl) throw new Error(`Gemini file upload could not start (HTTP ${start.status}): ${(await start.text()).slice(0, 200)}`);
  // 2. send the bytes and finalize
  const up = await fetch(uploadUrl, {
    method: "POST",
    headers: { "X-Goog-Upload-Offset": "0", "X-Goog-Upload-Command": "upload, finalize", "content-length": String(buf.length) },
    body: new Uint8Array(buf),
  });
  if (!up.ok) throw new Error(`Gemini file upload failed (HTTP ${up.status}): ${(await up.text()).slice(0, 200)}`);
  let file: any = (await up.json()).file;
  // 3. wait for Google to finish processing the video
  const t0 = Date.now();
  while (file?.state === "PROCESSING" && Date.now() - t0 < 120_000) {
    await new Promise((r) => setTimeout(r, 3000));
    const r = await fetch(`${API}/v1beta/${file.name}`, { headers });
    if (r.ok) file = await r.json();
  }
  if (file?.state !== "ACTIVE") throw new Error(`Gemini could not process the video (state ${file?.state ?? "unknown"})`);

  try {
    let lastErr = "";
    for (const model of models) {
      const res = await fetch(`${API}/v1beta/models/${model}:generateContent`, {
        method: "POST",
        headers: { ...headers, "content-type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: VERIFIER_RULES }] },
          contents: [{ role: "user", parts: [{ file_data: { mime_type: file.mimeType || mime, file_uri: file.uri } }, { text: task }] }],
          generationConfig: { temperature: 0, responseMimeType: "application/json" },
        }),
      });
      if (!res.ok) {
        lastErr = `${model}: Gemini HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`;
        if (res.status === 404 || res.status === 429 || res.status >= 500) continue;
        throw new Error(lastErr);
      }
      const data: any = await res.json();
      const text: string = (data.candidates?.[0]?.content?.parts ?? []).map((p: any) => p.text ?? "").join("");
      try {
        return { ...parseVerdict(text), model: `${model} (File API)` };
      } catch {
        lastErr = `${model} returned non-JSON: ${text.slice(0, 200)}`;
      }
    }
    throw new Error(lastErr || "Verifier model failed");
  } finally {
    fetch(`${API}/v1beta/${file.name}`, { method: "DELETE", headers }).catch(() => {});
  }
}
