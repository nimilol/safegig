// Full SafeGig demo gig, start to finish, with the testnet-only demo wallets:
// create -> fund -> accept -> deliver -> AI verify (signed) -> submitVerdict -> approveRelease -> payout.
// Usage (from repo root):
//   CHAIN=1952 DELIVERY_URL=https://<site>/demo/mama-tee-landing.html npx tsx scripts/e2e-demo.ts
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
const deliveryUrl = process.env.DELIVERY_URL;
if (!deliveryUrl) throw new Error("Set DELIVERY_URL to the public demo delivery page");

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
  const price = parseUnits("100", 6);

  if ((await bal(clientAcc.address)) < price) {
    await send("mint demo dUSD", clientW.writeContract({ address: token, abi: tokenAbi, functionName: "mint", args: [clientAcc.address, parseUnits("500", 6)], chain }));
  }
  const c0 = await bal(clientAcc.address), w0 = await bal(workerAcc.address);

  const metadata = JSON.stringify({
    title: "Landing page for Mama Tee's Bakery",
    description: "One-page website for a small bakery in Lagos. Deliver as a public link.",
    checklist: [
      "Page has a main headline with the bakery name \"Mama Tee's Bakery\"",
      "Page has three sections: About, Menu and Contact",
      "Menu lists at least 5 items, each with a price in naira (₦)",
      "Contact section includes a phone number",
      "Includes a WhatsApp order link (wa.me)",
      "Has a footer with a 2026 copyright line",
      "Includes a link to the bakery's Instagram page",
      "Includes a table of opening hours for each day of the week",
    ],
  });
  const checklistHash = keccak256(toHex(metadata));
  const deadline = BigInt(Math.floor(Date.now() / 1000) + 3 * 24 * 3600);

  await send("approve", clientW.writeContract({ address: token, abi: tokenAbi, functionName: "approve", args: [escrow, price], chain }));
  const createR = await send("createGig", clientW.writeContract({ address: escrow, abi: escrowAbi, functionName: "createGig", args: [checklistHash, 8, price, deadline, workerAcc.address, metadata], chain }));
  // take the id from the receipt's GigCreated log (load-balanced RPCs can lag on a fresh read)
  const created = parseEventLogs({ abi: escrowAbi, logs: createR.logs, eventName: "GigCreated" })[0] as any;
  const gigId = created.args.gigId as bigint;
  console.log(`  gig #${gigId} (block ${createR.blockNumber})`);
  await send("fundGig", clientW.writeContract({ address: escrow, abi: escrowAbi, functionName: "fundGig", args: [gigId], chain }));
  await waitState(gigId, 2);
  console.log(`  locked in escrow: ${fmt(await bal(escrow))} dUSD (contract balance)`);
  await send("acceptGig", workerW.writeContract({ address: escrow, abi: escrowAbi, functionName: "acceptGig", args: [gigId], chain }));
  const note = "Landing page is live at the link. Single HTML file.";
  const deliveryHash = keccak256(toHex(`${deliveryUrl}\n${note}`));
  await waitState(gigId, 3);
  await send("submitDelivery", workerW.writeContract({ address: escrow, abi: escrowAbi, functionName: "submitDelivery", args: [gigId, deliveryHash, deliveryUrl], chain }));

  await waitState(gigId, 4);
  console.log("\n… AI verifier checking the delivery against the checklist");
  const v = await verifyGig({ chain, escrow, verifierKey: process.env.VERIFIER_KEY as Hex }, gigId, { submit: true });
  console.log(JSON.stringify(v.verdict, null, 2));
  console.log(`model ${v.receipt.request.model}`);
  console.log(`signer ${v.receipt.signer}  signature ${v.signature.slice(0, 20)}…`);
  if (v.submittedTx) {
    proof.push({ step: "submitVerdict", tx: v.submittedTx, url: link(v.submittedTx) });
    console.log(`✔ ${"submitVerdict".padEnd(16)} ${link(v.submittedTx)}`);
  }

  await waitState(gigId, 5);
  await send("approveRelease", clientW.writeContract({ address: escrow, abi: escrowAbi, functionName: "approveRelease", args: [gigId], chain }));
  await waitState(gigId, v.scoreBps === 10000 ? 7 : v.scoreBps === 0 ? 9 : 8);
  const c1 = await bal(clientAcc.address), w1 = await bal(workerAcc.address);
  const workerGot = w1 - w0;
  const clientBack = price - (c0 - c1);
  const expectedWorker = (price * BigInt(v.scoreBps)) / 10000n;
  console.log(`\nscore ${v.scoreBps / 100}%  worker +${fmt(workerGot)} dUSD  client refunded ${fmt(clientBack)} dUSD  escrow left ${fmt(await bal(escrow))}`);
  if (workerGot !== expectedWorker || clientBack !== price - expectedWorker) throw new Error("PAYOUT MISMATCH");
  console.log("✔ payout matches price * scoreBps / 10000");

  const out = { chainId, gigId: gigId.toString(), escrow, token, scoreBps: v.scoreBps, workerGot: fmt(workerGot), clientRefund: fmt(clientBack), verdict: v.verdict, signer: v.receipt.signer, proof, at: new Date().toISOString() };
  fs.writeFileSync(path.resolve(__dirname, `../deployments/e2e-${chainId}.json`), JSON.stringify(out, null, 2));
}

main().catch((e) => { console.error(e); process.exit(1); });
