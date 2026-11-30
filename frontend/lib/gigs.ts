// Read gigs straight from X Layer: contract storage (getGig) + event logs. No database.
import { parseAbiItem, type Address, type PublicClient } from "viem";
import { escrowAbi } from "./abi";
import { DEPLOY_BLOCK, ESCROW_ADDRESS } from "./config";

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

const LOG_CHUNK = 5_000n;

/** getLogs in chunks from the deploy block (public RPCs cap the block range). */
export async function getLogsChunked<T>(
  client: PublicClient,
  fetcher: (fromBlock: bigint, toBlock: bigint) => Promise<T[]>,
  fromBlock: bigint = DEPLOY_BLOCK,
): Promise<T[]> {
  const latest = await client.getBlockNumber();
  const out: T[] = [];
  for (let start = fromBlock; start <= latest; start += LOG_CHUNK) {
    const end = start + LOG_CHUNK - 1n > latest ? latest : start + LOG_CHUNK - 1n;
    out.push(...(await fetcher(start, end)));
  }
  return out;
}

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

const metaEvent = parseAbiItem("event GigMetadata(uint256 indexed gigId, string metadata)");
const verdictEvent = parseAbiItem(
  "event VerdictSubmitted(uint256 indexed gigId, uint16 scoreBps, uint8 passMask, bytes32 itemResultsHash, bool isFinal, string report)",
);

export async function readAllMeta(client: PublicClient, escrow: Address = ESCROW_ADDRESS, from: bigint = DEPLOY_BLOCK) {
  const logs = await getLogsChunked(client, (fromBlock, toBlock) =>
    client.getLogs({ address: escrow, event: metaEvent, fromBlock, toBlock }), from,
  );
  const map = new Map<string, GigMeta | null>();
  for (const l of logs) map.set(String(l.args.gigId), parseMeta(l.args.metadata));
  return map;
}

export async function readMeta(client: PublicClient, id: bigint, escrow: Address = ESCROW_ADDRESS, from: bigint = DEPLOY_BLOCK) {
  const logs = await getLogsChunked(client, (fromBlock, toBlock) =>
    client.getLogs({ address: escrow, event: metaEvent, args: { gigId: id }, fromBlock, toBlock }), from,
  );
  return logs.length ? { meta: parseMeta(logs[0].args.metadata), raw: logs[0].args.metadata as string } : null;
}

/** Latest verdict report emitted onchain for this gig (final re-check wins). */
export async function readLatestReport(client: PublicClient, id: bigint, escrow: Address = ESCROW_ADDRESS, from: bigint = DEPLOY_BLOCK) {
  const logs = await getLogsChunked(client, (fromBlock, toBlock) =>
    client.getLogs({ address: escrow, event: verdictEvent, args: { gigId: id }, fromBlock, toBlock }), from,
  );
  if (!logs.length) return null;
  const last = logs[logs.length - 1];
  return {
    report: parseReport(last.args.report),
    raw: last.args.report as string,
    isFinal: last.args.isFinal as boolean,
    txHash: last.transactionHash,
    all: logs.map((l) => ({ report: parseReport(l.args.report), isFinal: l.args.isFinal as boolean, txHash: l.transactionHash })),
  };
}

export async function readAllGigs(client: PublicClient, escrow: Address = ESCROW_ADDRESS, from: bigint = DEPLOY_BLOCK) {
  const count = (await client.readContract({ address: escrow, abi: escrowAbi, functionName: "gigCount" })) as bigint;
  const metas = await readAllMeta(client, escrow, from);
  const ids = Array.from({ length: Number(count) }, (_, i) => BigInt(i + 1));
  const gigs = await Promise.all(ids.map((id) => readGig(client, id, escrow)));
  return gigs
    .filter((g): g is OnchainGig => !!g)
    .map((g) => ({ gig: g, meta: metas.get(String(g.id)) ?? null }))
    .reverse();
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
