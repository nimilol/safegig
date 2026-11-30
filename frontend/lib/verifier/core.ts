// SafeGig AI verifier — OFF-CIRCUIT. Server-side only.
// Reads the agreed checklist + delivery FROM CHAIN, asks the model per item, computes the
// score deterministically in code, and signs an EIP-712 verdict with the verifier key.
// The AI never moves money: the escrow contract checks the signature and pays by rule.
// Receipt shape follows the TapeAPI TAPI-21 *pattern* (who / what request / what result);
// this is NOT a TapeAPI integration — see docs/tapeout/TAPEAPI.md.
import {
  parseAbiItem,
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
import { computeScore, getLogsChunked, readGig, readLatestReport, readMeta, type OnchainGig, type VerdictItem, type VerdictReport } from "../gigs";
import { fetchDelivery, type Delivery } from "./delivery";
import { askModel } from "./model";

export type VerifierEnv = {
  chain: Chain;
  escrow: Address;
  verifierKey: Hex;
  rpcUrl?: string;
  fromBlock: bigint; // escrow deploy block (log scans start here)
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

const disputeEvent = parseAbiItem("event DisputeRaised(uint256 indexed gigId, address indexed by, uint8 itemIndex, bytes32 reasonHash)");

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

async function loadContext(env: VerifierEnv, gigId: bigint) {
  const { publicClient } = clients(env);
  const gig = await readGig(publicClient, gigId, env.escrow);
  if (!gig) throw new VerifyError(`Gig ${gigId} not found onchain`, 404);
  const metaLog = await readMeta(publicClient, gigId, env.escrow, env.fromBlock);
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

function defaultSummary(items: VerdictItem[], checklist: string[]) {
  const passed = items.filter((i) => i.pass).length;
  const missing = items.filter((i) => !i.pass).map((i) => checklist[i.item - 1]);
  return `${passed} of ${items.length} items done.` + (missing.length ? ` Missing: ${missing.join("; ")}.` : "");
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
  const { gig, checklist, meta } = await loadContext(env, gigId);
  if (gig.state !== 4) throw new VerifyError("Gig is not in Delivered state", 409);

  const delivery = await fetchDelivery(gig.deliveryURI);
  const { items, summary, model } = await runModel(checklist, meta.title, delivery);
  const f = finalize(gig, items, summary || defaultSummary(items, checklist), {});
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
  const { publicClient, gig, checklist, meta } = await loadContext(env, gigId);
  if (gig.state !== 6) throw new VerifyError("Gig is not in Disputed state", 409);
  const prior = await readLatestReport(publicClient, gigId, env.escrow, env.fromBlock);
  if (!prior?.report) throw new VerifyError("Original verdict report not found onchain", 404);

  // Only reasons whose keccak256 matches a DisputeRaised.reasonHash for this gig are used.
  const disputeLogs = await getLogsChunked(publicClient, (fromBlock, toBlock) =>
    publicClient.getLogs({ address: env.escrow, event: disputeEvent, args: { gigId }, fromBlock, toBlock }), env.fromBlock,
  );
  const onchainHashes = new Set(disputeLogs.map((l) => String(l.args.reasonHash).toLowerCase()));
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
    // Spec: delivery cannot be opened -> every item "cannot verify" and scored as fail.
    return {
      items: want.map((n) => ({ item: n, pass: false, evidence: `Cannot verify: ${delivery.note}` })),
      summary: `Delivery could not be opened (${delivery.note}). All items scored as fail.`,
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
