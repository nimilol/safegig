// Read gigs straight from X Layer: contract storage (getGig) + event logs. No database.
import { parseAbiItem, type Address, type PublicClient } from "viem";
import { escrowAbi } from "./abi";
import { ESCROW_ADDRESS } from "./config";

export type GigMeta = { title: string; description: string; checklist: string[]; createdBy?: string };
export type OnchainGig = {
  id: bigint;
  client: Address;
  worker: Address;
  price: bigint;
  deadline: bigint;
  deliveredAt: bigint;
  verdictAt: bigint;
  disputedAt: bigint;
  itemCount: number;
  passMask: number;
  disputeMask: number;
  scoreBps: number;
  finalized: boolean;
  state: number;
  checklistHash: `0x${string}`;
  deliveryHash: `0x${string}`;
  itemResultsHash: `0x${string}`;
  deliveryURI: string;
};
export type VerdictItem = { item: number; pass: boolean; evidence: string };
export type VerdictReport = {
  gigId: string;
  deliveryHash: string;
  items: VerdictItem[];
  scoreBps: number;
  summary: string;
  final?: boolean;
  recheckedItems?: number[];
  disputeReasons?: string[];
};

export function parseMeta(json: string | undefined): GigMeta | null {
  if (!json) return null;
  try {
    const m = JSON.parse(json);
    if (typeof m.title !== "string" || !Array.isArray(m.checklist)) return null;
    return { title: m.title, description: String(m.description ?? ""), checklist: m.checklist.map(String) };
  } catch {
    return null;
  }
}

export function parseReport(json: string | undefined): VerdictReport | null {
  if (!json) return null;
  try {
    return JSON.parse(json) as VerdictReport;
  } catch {
    return null;
  }
}

export async function readGig(client: PublicClient, id: bigint, escrow: Address = ESCROW_ADDRESS): Promise<OnchainGig | null> {
  const g = (await client.readContract({ address: escrow, abi: escrowAbi, functionName: "getGig", args: [id] })) as any;
  if (!g || Number(g.state) === 0) return null;
  return {
    id,
    client: g.client,
    worker: g.worker,
    price: g.price,
    deadline: BigInt(g.deadline),
    deliveredAt: BigInt(g.deliveredAt),
    verdictAt: BigInt(g.verdictAt),
    disputedAt: BigInt(g.disputedAt),
    itemCount: Number(g.itemCount),
    passMask: Number(g.passMask),
    disputeMask: Number(g.disputeMask),
    scoreBps: Number(g.scoreBps),
    finalized: g.finalized,
    state: Number(g.state),
    checklistHash: g.checklistHash,
    deliveryHash: g.deliveryHash,
    itemResultsHash: g.itemResultsHash,
    deliveryURI: g.deliveryURI,
  };
}

// Records are read with view calls (getMetadata / getReport), not event scans:
// the X Layer testnet RPC caps eth_getLogs at 100 blocks per request.
export async function readMeta(client: PublicClient, id: bigint, escrow: Address = ESCROW_ADDRESS) {
  const raw = (await client.readContract({ address: escrow, abi: escrowAbi, functionName: "getMetadata", args: [id] })) as string;
  return raw ? { meta: parseMeta(raw), raw } : null;
}

/** Latest verifier report stored onchain for this gig (the final re-check overwrites the first verdict). */
export async function readLatestReport(client: PublicClient, id: bigint, escrow: Address = ESCROW_ADDRESS, isFinal = false) {
  const raw = (await client.readContract({ address: escrow, abi: escrowAbi, functionName: "getReport", args: [id] })) as string;
  if (!raw) return null;
  return { report: parseReport(raw), raw, isFinal };
}

const verdictEvent = parseAbiItem(
  "event VerdictSubmitted(uint256 indexed gigId, uint16 scoreBps, uint8 passMask, bytes32 itemResultsHash, bool isFinal, string report)",
);

/** Best effort: find the verdict tx near the verdict timestamp with a few 100-block log queries. */
export async function findVerdictTx(client: PublicClient, id: bigint, verdictAt: bigint, escrow: Address = ESCROW_ADDRESS) {
  try {
    const latest = await client.getBlock();
    const ref = await client.getBlock({ blockNumber: latest.number > 2000n ? latest.number - 2000n : 0n });
    const span = Number(latest.timestamp - ref.timestamp) || 1;
    const perSec = Number(latest.number - ref.number) / span;
    const est = latest.number - BigInt(Math.round(Number(latest.timestamp - verdictAt) * perSec));
    for (const offset of [0n, -100n, 100n, -200n, 200n, -300n, 300n]) {
      const from = est + offset - 50n;
      const logs = await client.getLogs({ address: escrow, event: verdictEvent, args: { gigId: id }, fromBlock: from < 0n ? 0n : from, toBlock: from + 99n });
      if (logs.length) return logs[logs.length - 1].transactionHash;
    }
  } catch { /* link is optional */ }
  return undefined;
}

export async function readAllGigs(client: PublicClient, escrow: Address = ESCROW_ADDRESS) {
  const count = (await client.readContract({ address: escrow, abi: escrowAbi, functionName: "gigCount" })) as bigint;
  const ids = Array.from({ length: Number(count) }, (_, i) => BigInt(i + 1));
  const rows = await Promise.all(
    ids.map(async (id) => {
      const [gig, meta] = await Promise.all([readGig(client, id, escrow), readMeta(client, id, escrow)]);
      return gig ? { gig, meta: meta?.meta ?? null } : null;
    }),
  );
  return rows.filter((r): r is { gig: OnchainGig; meta: GigMeta | null } => !!r).reverse();
}

export function popcount(n: number) {
  let c = 0;
  while (n) { c += n & 1; n >>= 1; }
  return c;
}
/** Same deterministic rule as SafeGigEscrow.computeScore and the payout circuit. */
export function computeScore(passMask: number, itemCount: number) {
  const mask = passMask & ((1 << itemCount) - 1);
  return Math.floor((popcount(mask) * 10000) / itemCount);
}
