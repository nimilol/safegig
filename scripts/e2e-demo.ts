// Full SafeGig demo gig with the testnet-only demo wallets. COMPLETE JOB, COMPLETE PAY:
// create -> fund -> accept -> deliver -> AI verify. An incomplete (or unviewable) delivery is rejected with nothing
// paid and the gig reopens; the worker redoes it with the next delivery in the scenario until one is complete,
// and that same verdict transaction pays the worker 100% (no dispute step, no approval).
// Usage (from repo root):
//   CHAIN=1952 SITE=https://<site> SCENARIO=demo/scenarios/landing.json npx tsx scripts/e2e-demo.ts
//   CHAIN=31337 ... for a local Hardhat node.
import fs from "node:fs";
import path from "node:path";
import { config as loadEnv } from "dotenv";
import {
  createPublicClient, createWalletClient, http, keccak256, parseEventLogs, toHex, parseUnits, formatUnits,
  type Address, type Hex,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { escrowAbi, tokenAbi } from "../frontend/lib/abi";
import { localChain, xLayerTestnetChain } from "../frontend/lib/config";
import { verifyGig } from "../frontend/lib/verifier/core";

loadEnv({ path: path.resolve(__dirname, "../.env") });

const chainId = Number(process.env.CHAIN || 1952);
const chain = chainId === 31337 ? localChain : chainId === 1952 ? xLayerTestnetChain : null;
if (!chain) throw new Error("e2e demo runs on 1952 (testnet) or 31337 (local) only");
const dep = JSON.parse(fs.readFileSync(path.resolve(__dirname, `../deployments/${chainId}.json`), "utf8"));
const escrow = dep.escrow as Address;
const token = dep.token as Address;
const SITE = (process.env.SITE || "").replace(/\/$/, "");
const scenarioPath = path.resolve(__dirname, "..", process.env.SCENARIO || "demo/scenarios/landing.json");
const scenario = JSON.parse(fs.readFileSync(scenarioPath, "utf8")) as { title: string; description: string; price: string; checklist: string[]; deliveries: string[] };
const deliveries = scenario.deliveries.map((d) => (d.startsWith("/") ? `${SITE}${d}` : d));
if (deliveries.some((d) => !/^https?:/.test(d))) throw new Error("Set SITE to the public site that serves /demo/* files");

const explorer = chain.blockExplorers?.default.url;
const link = (h: string) => (explorer ? `${explorer}/tx/${h}` : h);

const transport = http(chain.rpcUrls.default.http[0]);
const pub = createPublicClient({ chain, transport });
const clientAcc = privateKeyToAccount(process.env.DEMO_CLIENT_KEY as Hex);
const workerAcc = privateKeyToAccount(process.env.DEMO_WORKER_KEY as Hex);
const clientW = createWalletClient({ chain, transport, account: clientAcc });
const workerW = createWalletClient({ chain, transport, account: workerAcc });

const proof: { step: string; tx: string; url: string }[] = [];
async function send(step: string, p: Promise<Hex>) {
  const hash = await p;
  const r = await pub.waitForTransactionReceipt({ hash });
  if (r.status !== "success") throw new Error(`${step} reverted: ${hash}`);
  proof.push({ step, tx: hash, url: link(hash) });
  console.log(`✔ ${step.padEnd(16)} ${link(hash)}`);
  return r;
}
/** Wait until a (possibly lagging) RPC node reflects the gig state we just wrote. */
async function waitState(gigId: bigint, state: number) {
  for (let i = 0; i < 15; i++) {
    const g = (await pub.readContract({ address: escrow, abi: escrowAbi, functionName: "getGig", args: [gigId] })) as any;
    if (Number(g.state) === state) return;
    await new Promise((r) => setTimeout(r, 1500));
  }
  throw new Error(`gig ${gigId} never reached state ${state}`);
}
const bal = async (a: Address) => (await pub.readContract({ address: token, abi: tokenAbi, functionName: "balanceOf", args: [a] })) as bigint;
const fmt = (v: bigint) => formatUnits(v, 6);

async function main() {
  console.log(`SafeGig e2e demo on chain ${chainId}\nescrow ${escrow}\ntoken  ${token}\nclient ${clientAcc.address}\nworker ${workerAcc.address}\n`);
  const price = parseUnits(scenario.price, 6);

  if ((await bal(clientAcc.address)) < price) {
    await send("mint demo dUSD", clientW.writeContract({ address: token, abi: tokenAbi, functionName: "mint", args: [clientAcc.address, parseUnits("500", 6)], chain }));
  }
  const c0 = await bal(clientAcc.address), w0 = await bal(workerAcc.address);

  const metadata = JSON.stringify({ title: scenario.title, description: scenario.description, checklist: scenario.checklist });
  const checklistHash = keccak256(toHex(metadata));
  const deadline = BigInt(Math.floor(Date.now() / 1000) + 3 * 24 * 3600);

  await send("approve", clientW.writeContract({ address: token, abi: tokenAbi, functionName: "approve", args: [escrow, price], chain }));
  const createR = await send("createGig", clientW.writeContract({ address: escrow, abi: escrowAbi, functionName: "createGig", args: [checklistHash, scenario.checklist.length, price, deadline, workerAcc.address, metadata], chain }));
  // take the id from the receipt's GigCreated log (load-balanced RPCs can lag on a fresh read)
  const created = parseEventLogs({ abi: escrowAbi, logs: createR.logs, eventName: "GigCreated" })[0] as any;
  const gigId = created.args.gigId as bigint;
  console.log(`  gig #${gigId} (block ${createR.blockNumber})`);
  await send("fundGig", clientW.writeContract({ address: escrow, abi: escrowAbi, functionName: "fundGig", args: [gigId], chain }));
  await waitState(gigId, 2);
  console.log(`  locked in escrow: ${fmt(await bal(escrow))} dUSD (contract balance)`);
  await send("acceptGig", workerW.writeContract({ address: escrow, abi: escrowAbi, functionName: "acceptGig", args: [gigId], chain }));
  let v: Awaited<ReturnType<typeof verifyGig>> | null = null;
  const attempts: { delivery: string; complete: boolean; summary: string; tx?: string }[] = [];
  for (const [n, deliveryUrl] of deliveries.entries()) {
    await waitState(gigId, 3);
    const deliveryHash = keccak256(toHex(`${deliveryUrl}\nattempt ${n + 1}`));
    await send(`submitDelivery #${n + 1}`, workerW.writeContract({ address: escrow, abi: escrowAbi, functionName: "submitDelivery", args: [gigId, deliveryHash, deliveryUrl], chain }));
    await waitState(gigId, 4);
    console.log(`\n… AI verifier checking delivery #${n + 1}: ${deliveryUrl}`);
    if (process.env.VERIFY_VIA_SITE === "1") {
      // use the live site's verifier (needed for the Gemini File API path, which requires the real key on the server)
      const r = await fetch(`${SITE}/api/verify`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ gigId: gigId.toString() }) });
      const j: any = await r.json();
      if (!r.ok) throw new Error(`site verifier: ${j.error}`);
      v = j;
    } else {
      v = await verifyGig({ chain, escrow, verifierKey: process.env.VERIFIER_KEY as Hex }, gigId, { submit: true });
    }
    for (const it of v.verdict.items) console.log(`   ${it.pass ? "✓" : "✗"} ${it.item}. ${it.evidence}`);
    console.log(`   ${v.verdict.summary}  (model ${v.receipt.request.model})`);
    if (v.submittedTx) {
      proof.push({ step: `submitVerdict #${n + 1}${v.scoreBps === 10000 ? " (complete)" : " (rejected)"}`, tx: v.submittedTx, url: link(v.submittedTx) });
      console.log(`✔ ${"submitVerdict".padEnd(16)} ${link(v.submittedTx)}`);
    }
    attempts.push({ delivery: deliveryUrl, complete: v.scoreBps === 10000, summary: v.verdict.summary, tx: v.submittedTx });
    if (v.scoreBps === 10000) break;
    console.log(`   → not complete: nothing paid, escrow still holds ${fmt(await bal(escrow))} dUSD; worker redoes the job`);
    if (n + 1 < deliveries.length) {
      // named-worker gig returns to Accepted; reconfirm the state before redelivering
      await waitState(gigId, 3);
    }
  }
  if (!v || v.scoreBps !== 10000) throw new Error("No complete delivery in this scenario; nothing was paid (as intended).");

  await waitState(gigId, 7); // Paid, by the verdict tx itself
  // prove the payment happened INSIDE the verdict transaction: its receipt carries the GigPaid event
  let paidInVerdictTx = false;
  if (v.submittedTx) {
    const vr = await pub.getTransactionReceipt({ hash: v.submittedTx as Hex });
    const paid = parseEventLogs({ abi: escrowAbi, logs: vr.logs, eventName: "GigPaid" }) as any[];
    paidInVerdictTx = paid.some((l) => l.args.gigId === gigId && l.args.workerAmount === price);
    console.log(`  GigPaid in verdict tx: ${paidInVerdictTx ? "yes" : "NO"}`);
    if (!paidInVerdictTx) throw new Error("verdict tx did not pay the worker");
  }
  const c1 = await bal(clientAcc.address), w1 = await bal(workerAcc.address);
  const workerGot = w1 - w0;
  const clientBack = price - (c0 - c1);
  const expectedWorker = price; // complete job = complete pay
  console.log(`\nscore ${v.scoreBps / 100}%  worker +${fmt(workerGot)} dUSD  client refunded ${fmt(clientBack)} dUSD  escrow left ${fmt(await bal(escrow))}`);
  if (workerGot !== expectedWorker || clientBack !== 0n) throw new Error("PAYOUT MISMATCH");
  console.log("✔ complete job, complete pay: worker received 100% in the verdict transaction");

  const out = { chainId, scenario: path.basename(scenarioPath), gigId: gigId.toString(), escrow, token, scoreBps: v.scoreBps, attempts, paidInVerdictTx, workerGot: fmt(workerGot), clientRefund: fmt(clientBack), verdict: v.verdict, signer: v.receipt.signer, proof, at: new Date().toISOString() };
  fs.writeFileSync(path.resolve(__dirname, `../deployments/e2e-${chainId}-${path.basename(scenarioPath, ".json")}.json`), JSON.stringify(out, null, 2));
}

main().catch((e) => { console.error(e); process.exit(1); });
