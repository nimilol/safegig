// SafeGig AI verifier — OFF-CIRCUIT. Server-side only.
// Reads the agreed checklist + delivery FROM CHAIN, asks the model per item, computes the
// score deterministically in code, and signs an EIP-712 verdict with the verifier key.
// The AI never moves money: the escrow contract checks the signature and pays by rule.
// Receipt shape follows the TapeAPI TAPI-21 *pattern* (who / what request / what result);
// this is NOT a TapeAPI integration — see docs/tapeout/TAPEAPI.md.
import {
  createPublicClient,
  createWalletClient,
  http,
  keccak256,
  toHex,
  type Address,
  type Chain,
  type Hex,
  type PublicClient,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { escrowAbi } from "../abi";
import { computeScore, readGig, readLatestReport, readMeta, type OnchainGig, type VerdictItem, type VerdictReport } from "../gigs";
import { fetchDelivery, type Delivery } from "./delivery";
import { askModel } from "./model";

export type VerifierEnv = {
  chain: Chain;
  escrow: Address;
  verifierKey: Hex;
  rpcUrl?: string;
};

export type SignedVerdict = {
  verdict: VerdictReport; // exactly the spec JSON (+ final flags on a re-check)
  report: string; // canonical JSON string that goes onchain; keccak256(report) == itemResultsHash
  itemResultsHash: Hex;
  passMask: number;
  scoreBps: number;
  isFinal: boolean;
  signature: Hex;
  receipt: {
    standard: "SafeGig-Verdict-v1 (EIP-712, TAPI-21 pattern)";
    signer: Address;
    domain: { name: "SafeGig"; version: "1"; chainId: number; verifyingContract: Address };
    request: { gigId: string; checklistHash: Hex; deliveryHash: Hex; deliveryURI: string; model: string; at: string };
    delivery: { readable: boolean; kind: string; note: string };
  };
  submittedTx?: Hex;
};


export const VERDICT_TYPES = {
  Verdict: [
    { name: "gigId", type: "uint256" },
    { name: "deliveryHash", type: "bytes32" },
    { name: "scoreBps", type: "uint16" },
    { name: "passMask", type: "uint8" },
    { name: "itemResultsHash", type: "bytes32" },
    { name: "isFinal", type: "bool" },
  ],
} as const;

export class VerifyError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

function clients(env: VerifierEnv) {
  const transport = http(env.rpcUrl ?? env.chain.rpcUrls.default.http[0]);
  const publicClient = createPublicClient({ chain: env.chain, transport }) as PublicClient;
  const account = privateKeyToAccount(env.verifierKey);
  const wallet = createWalletClient({ chain: env.chain, transport, account });
  return { publicClient, wallet, account };
}

async function loadContext(env: VerifierEnv, gigId: bigint, expectState?: number) {
  const { publicClient } = clients(env);
  // Public RPCs are load-balanced and can lag a block behind a fresh write: retry briefly.
  let gig = await readGig(publicClient, gigId, env.escrow);
  for (let i = 0; i < 6 && expectState !== undefined && gig?.state !== expectState; i++) {
    await new Promise((r) => setTimeout(r, 2000));
    gig = await readGig(publicClient, gigId, env.escrow);
  }
  if (!gig) throw new VerifyError(`Gig ${gigId} not found onchain`, 404);
  const metaLog = await readMeta(publicClient, gigId, env.escrow);
  if (!metaLog?.meta) throw new VerifyError("Gig metadata (checklist) not found onchain", 404);
  if (keccak256(toHex(metaLog.raw)) !== gig.checklistHash) throw new VerifyError("Checklist hash mismatch", 409);
  const checklist = metaLog.meta.checklist.slice(0, gig.itemCount);
  if (checklist.length !== gig.itemCount) throw new VerifyError("Checklist length does not match itemCount", 409);
  return { publicClient, gig, meta: metaLog.meta, checklist };
}

function finalize(
  gig: OnchainGig,
  items: VerdictItem[],
  summary: string,
  extra: Partial<VerdictReport>,
): { verdict: VerdictReport; report: string; passMask: number; scoreBps: number; itemResultsHash: Hex } {
  let passMask = 0;
  items.forEach((it, i) => { if (it.pass) passMask |= 1 << i; });
  const scoreBps = computeScore(passMask, gig.itemCount); // code decides the score, never the model
  const verdict: VerdictReport = {
    gigId: gig.id.toString(),
    deliveryHash: gig.deliveryHash,
    items,
    scoreBps,
    summary,
    ...extra,
  };
  const report = JSON.stringify(verdict);
  return { verdict, report, passMask, scoreBps, itemResultsHash: keccak256(toHex(report)) };
}

/** Complete job = full pay. Anything less: nothing is paid and the worker is told exactly what to fix. */
function defaultSummary(items: VerdictItem[], checklist: string[]) {
  const passed = items.filter((i) => i.pass).length;
  const missing = items.filter((i) => !i.pass).map((i) => checklist[i.item - 1]);
  if (!missing.length) return `All ${items.length} items done. Job complete: full payment.`;
  return (
    `Not complete: ${passed} of ${items.length} items done. Fix: ${missing.join("; ")}. ` +
    `Nothing has been paid and the job is open again. Redo it and resubmit.`
  );
}

const WORD_NUM: Record<string, number> = { one: 1, a: 1, an: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, fifteen: 15, twenty: 20, thirty: 30, forty: 40, "forty-five": 45, fifty: 50, sixty: 60, ninety: 90 };

const NUM_RE = "(\\d+(?:\\.\\d+)?|one|two|three|four|five|six|seven|eight|nine|ten|fifteen|twenty|thirty|forty-five|forty|fifty|sixty|ninety)";
const UNIT_RE = "(seconds?|secs?|s|minutes?|mins?)\\b";

function toSeconds(num: string, unit: string | undefined): number {
  const n = Number(num) || WORD_NUM[num] || 0;
  return unit && /^m/.test(unit) ? n * 60 : n;
}
const fmtS = (x: number) => `${Math.round(x * 10) / 10}`;

/**
 * Deterministic video-length check for checklist items like "30-second video", "15s - 60s", "between 1 and 2 minutes",
 * "less than one minute", "at least 15 seconds". Length is measured from the file itself, so the model cannot get it wrong.
 * - Range (A to B): pass if A−1 s ≤ length ≤ B+1 s.
 * - Upper / lower limit: 1 s of grace.
 * - Exact target: −10% / +15% (30 s → 27–34.5 s).
 */
export function durationCheck(item: string, durationSec: number): { pass: boolean; evidence: string } | null {
  const t = item.toLowerCase().replace(/[–—]/g, "-");
  const d = Math.round(durationSec * 10) / 10;

  // 1. ranges: "15s - 60s", "15 to 60 seconds", "between 15 and 60 seconds", "1-2 minutes", "15s to 1 min"
  const range = t.match(new RegExp(`${NUM_RE}\\s*(?:${UNIT_RE})?\\s*(?:-|to|and)\\s*${NUM_RE}\\s*${UNIT_RE}`));
  if (range) {
    const [, n1, u1, n2, u2] = range;
    let a = toSeconds(n1, u1 ?? u2), b = toSeconds(n2, u2);
    if (a && b) {
      if (a > b) [a, b] = [b, a];
      const pass = d >= a - 1 && d <= b + 1;
      return { pass, evidence: `Video is ${d} s long (agreed range: ${fmtS(a)}–${fmtS(b)} s)${pass ? "" : ". Outside the agreed range"}.` };
    }
  }

  // 2. single value
  const m = t.match(new RegExp(`(${NUM_RE.slice(1, -1)}|an?)[\\s-]*${UNIT_RE}`));
  const half = /half\s+a\s+minute/.test(t);
  if (!m && !half) return null;
  const target = half ? 30 : (m![1] === "a" || m![1] === "an" ? 1 : Number(m![1]) || WORD_NUM[m![1]] || 0) * (/^m/.test(m![2]) ? 60 : 1);
  if (!target) return null;
  const upper = /(less than|under|shorter than|at most|max(imum)?|no (more|longer) than|not (more|longer) than|up to|within)/.test(t);
  const lower = /(at least|more than|longer than|min(imum)?\b|over)/.test(t);
  if (upper && !lower) {
    const pass = d <= target + 1;
    return { pass, evidence: `Video is ${d} s long (limit: ${target} s or less)${pass ? "" : ". Too long"}.` };
  }
  if (lower && !upper) {
    const pass = d >= target - 1;
    return { pass, evidence: `Video is ${d} s long (minimum: ${target} s)${pass ? "" : ". Too short"}.` };
  }
  const lo = Math.round(target * 0.9 * 10) / 10, hi = Math.round(target * 1.15 * 10) / 10;
  const pass = d >= lo && d <= hi;
  return { pass, evidence: `Video is ${d} s long (accepted range for ${target} s: ${lo}–${hi} s)${pass ? "" : ". Outside the agreed length"}.` };
}

async function sign(env: VerifierEnv, gig: OnchainGig, f: ReturnType<typeof finalize>, isFinal: boolean) {
  const { account } = clients(env);
  const domain = { name: "SafeGig", version: "1", chainId: env.chain.id, verifyingContract: env.escrow } as const;
  const signature = await account.signTypedData({
    domain,
    types: VERDICT_TYPES,
    primaryType: "Verdict",
    message: {
      gigId: gig.id,
      deliveryHash: gig.deliveryHash,
      scoreBps: f.scoreBps,
      passMask: f.passMask,
      itemResultsHash: f.itemResultsHash,
      isFinal,
    },
  });
  return { signature, signer: account.address, domain };
}

/** Initial verdict for a Delivered gig. */
export async function verifyGig(env: VerifierEnv, gigId: bigint, opts: { submit?: boolean } = {}): Promise<SignedVerdict> {
  const { gig, checklist, meta } = await loadContext(env, gigId, 4);
  if (gig.state !== 4) throw new VerifyError("Gig is not in Delivered state", 409);

  const delivery = await fetchDelivery(gig.deliveryURI);
  const { items, summary, model } = await runModel(checklist, meta.title, delivery);
  const allPass = items.every((i) => i.pass);
  const f = finalize(gig, items, !delivery.readable ? summary : defaultSummary(items, checklist) + (allPass && summary ? ` ${summary}` : ""), {});
  const s = await sign(env, gig, f, false);
  const out = buildSigned(gig, f, s, false, model, delivery);
  if (opts.submit) out.submittedTx = await submit(env, gig.id, out);
  return out;
}

/** Final re-check after a dispute: re-checks ONLY the disputed items, with new evidence. */
export async function recheckGig(
  env: VerifierEnv,
  gigId: bigint,
  reasons: string[],
  opts: { submit?: boolean } = {},
): Promise<SignedVerdict> {
  const { publicClient, gig, checklist, meta } = await loadContext(env, gigId, 6);
  if (gig.state !== 6) throw new VerifyError("Gig is not in Disputed state", 409);
  const prior = await readLatestReport(publicClient, gigId, env.escrow);
  if (!prior?.report) throw new VerifyError("Original verdict report not found onchain", 404);

  // Only reasons whose keccak256 matches a DisputeRaised.reasonHash for this gig are used.
  const reasonHashes = (await publicClient.readContract({ address: env.escrow, abi: escrowAbi, functionName: "getDisputeReasons", args: [gigId] })) as Hex[];
  const onchainHashes = new Set(reasonHashes.map((h) => h.toLowerCase()));
  const accepted = reasons.filter((r) => onchainHashes.has(keccak256(toHex(r)).toLowerCase()));
  if (!accepted.length) throw new VerifyError("No dispute reason matches an onchain reasonHash for this gig", 400);
  const evidence = accepted.join("\n---\n");
  const disputed = checklist.map((_, i) => i).filter((i) => (gig.disputeMask >> i) & 1);
  const delivery = await fetchDelivery(gig.deliveryURI);
  const { items: rechecked, model } = await runModel(checklist, meta.title, delivery, {
    onlyItems: disputed.map((i) => i + 1),
    disputeEvidence: evidence,
    prior: prior.report.items,
  });

  const items: VerdictItem[] = prior.report.items.map((it, i) => {
    if (!disputed.includes(i)) return it;
    const r = rechecked.find((x) => x.item === i + 1);
    return r ?? { item: i + 1, pass: false, evidence: "Cannot verify: re-check returned no result for this item." };
  });
  const f = finalize(gig, items, `Final re-check of item(s) ${disputed.map((i) => i + 1).join(", ")}. ${defaultSummary(items, checklist)}`, {
    final: true,
    recheckedItems: disputed.map((i) => i + 1),
    disputeReasons: accepted,
  } as Partial<VerdictReport>);
  const s = await sign(env, gig, f, true);
  const out = buildSigned(gig, f, s, true, model, delivery);
  if (opts.submit) out.submittedTx = await submit(env, gig.id, out);
  return out;
}

async function runModel(
  checklist: string[],
  title: string,
  delivery: Delivery,
  recheck?: { onlyItems: number[]; disputeEvidence: string; prior: VerdictItem[] },
) {
  const want = recheck ? recheck.onlyItems : checklist.map((_, i) => i + 1);
  if (!delivery.readable) {
    // The AI could not open/watch the work: nothing passes, nothing is paid, the job reopens.
    return {
      items: want.map((n) => ({ item: n, pass: false, evidence: `Cannot verify: ${delivery.note}` })),
      summary: `The AI could not open the delivery: ${delivery.note} Nothing has been paid and the job is open again.`,
      model: "none (delivery unreadable)",
    };
  }
  const res = await askModel({ checklist, title, delivery, recheck });
  const items: VerdictItem[] = want.map((n) => {
    const r = res.items.find((x) => Number(x.item) === n);
    if (!r) return { item: n, pass: false, evidence: "Cannot verify: verifier returned no result for this item." };
    const evidence = String(r.evidence || "").slice(0, 280) || "No evidence given.";
    // "cannot verify" always counts as fail
    const pass = r.pass === true && !/^cannot verify/i.test(evidence);
    // Video length is measured from the file, not judged by the model.
    const dur = delivery.video?.durationSec;
    if (dur != null) {
      const d = durationCheck(checklist[n - 1] ?? "", dur);
      if (d) return { item: n, pass: d.pass, evidence: d.evidence };
    }
    return { item: n, pass, evidence };
  });
  return { items, summary: res.summary, model: res.model };
}

function buildSigned(
  gig: OnchainGig,
  f: ReturnType<typeof finalize>,
  s: Awaited<ReturnType<typeof sign>>,
  isFinal: boolean,
  model: string,
  delivery: Delivery,
): SignedVerdict {
  return {
    verdict: f.verdict,
    report: f.report,
    itemResultsHash: f.itemResultsHash,
    passMask: f.passMask,
    scoreBps: f.scoreBps,
    isFinal,
    signature: s.signature,
    receipt: {
      standard: "SafeGig-Verdict-v1 (EIP-712, TAPI-21 pattern)",
      signer: s.signer,
      domain: s.domain as SignedVerdict["receipt"]["domain"],
      request: {
        gigId: gig.id.toString(),
        checklistHash: gig.checklistHash,
        deliveryHash: gig.deliveryHash,
        deliveryURI: gig.deliveryURI,
        model,
        at: new Date().toISOString(),
      },
      delivery: { readable: delivery.readable, kind: delivery.kind, note: delivery.note },
    },
  };
}

/** Relay the signed verdict onchain from the verifier wallet (needs a little gas). */
export async function submit(env: VerifierEnv, gigId: bigint, v: SignedVerdict): Promise<Hex> {
  const { publicClient, wallet } = clients(env);
  const hash = await wallet.writeContract({
    address: env.escrow,
    abi: escrowAbi,
    functionName: v.isFinal ? "submitFinalVerdict" : "submitVerdict",
    args: [gigId, v.scoreBps, v.passMask, v.itemResultsHash, v.signature, v.report],
    chain: env.chain,
  });
  const r = await publicClient.waitForTransactionReceipt({ hash });
  if (r.status !== "success") throw new VerifyError(`Verdict tx reverted: ${hash}`, 500);
  return hash;
}
