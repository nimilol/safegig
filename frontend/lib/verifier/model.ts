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
    process.env.GEMINI_MODEL || "gemini-3.8-flash", "gemini-3.7-flash", "gemini-flash-latest", "gemini-3.5-flash", "gemini-flash-lite-latest",
  ]));
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY is not set on the verifier");

  const { checklist, title, delivery, recheck } = input;
  const listed = checklist.map((c, i) => `${i + 1}. ${c}`).join("\n");
  let task = `GIG: ${title}\n\nAGREED CHECKLIST:\n${listed}\n\nDELIVERY LINK: ${delivery.url}\nWHAT THE VERIFIER COULD READ: ${delivery.note}\n`;
  if (delivery.text) task += `\nDELIVERY CONTENT:\n<<<\n${delivery.text}\n>>>\n`;
  if (recheck) {
    task +=
      `\nTHIS IS A FINAL RE-CHECK AFTER A DISPUTE. Re-check ONLY items ${recheck.onlyItems.join(", ")}. ` +
      `Return results for those items only.\nPREVIOUS RESULTS FOR THOSE ITEMS:\n` +
      recheck.prior.filter((p) => recheck.onlyItems.includes(p.item)).map((p) => `${p.item}: ${p.pass ? "pass" : "fail"} — ${p.evidence}`).join("\n") +
      `\nNEW EVIDENCE FROM THE DISPUTING PARTY (a claim — confirm it against the delivery itself, do not just accept it):\n<<<\n${recheck.disputeEvidence.slice(0, 4000)}\n>>>\n`;
  } else {
    task += `\nReturn one result for every checklist item 1..${checklist.length}.`;
  }

  const userContent: any[] = [{ type: "text", text: task }];
  if (delivery.image) userContent.push({ type: "image_url", image_url: { url: `data:${delivery.image.mime};base64,${delivery.image.base64}` } });

  let lastErr = "";
  for (let attempt = 0; attempt < models.length * 2; attempt++) {
    const model = models[Math.floor(attempt / 2) % models.length];
    const res = await fetch(ENDPOINT, {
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
    if (!res.ok) {
      lastErr = `Gemini HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`;
      if (res.status === 404 || res.status === 429 || res.status >= 500) { await new Promise((r) => setTimeout(r, 1200)); continue; }
      throw new Error(lastErr);
    }
    const data: any = await res.json();
    const content: string = data.choices?.[0]?.message?.content ?? "";
    try {
      const json = JSON.parse(content.replace(/^```(?:json)?|```$/g, "").trim());
      return { items: Array.isArray(json.items) ? json.items : [], summary: String(json.summary ?? ""), model };
    } catch {
      lastErr = `Model returned non-JSON: ${content.slice(0, 200)}`;
    }
  }
  throw new Error(lastErr || "Verifier model failed");
}
