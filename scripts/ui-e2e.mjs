// Drives the real SafeGig UI in Chromium with an injected EIP-1193 test wallet backed by the
// testnet-only demo keys (signing happens in Node; the browser only sees a provider).
// Flow: client creates + funds -> worker accepts + delivers -> AI verify -> worker disputes ->
// final re-check -> both sides see the breakdown.
// Usage: APP=http://127.0.0.1:3000 RPC=http://127.0.0.1:8545 DELIVERY_URL=... node scripts/ui-e2e.mjs
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || "playwright");
import { createWalletClient, createPublicClient, http, defineChain } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import fs from "node:fs";
import path from "node:path";
import { config } from "dotenv";

config({ path: path.resolve(import.meta.dirname, "../.env") });
const APP = process.env.APP || "http://127.0.0.1:3000";
const RPC = process.env.RPC || "http://127.0.0.1:8545";
const CHAIN_ID = Number(process.env.CHAIN || 31337);
const OUT = process.env.OUT || "/tmp/safegig-ui";
const DELIVERY_URL = process.env.DELIVERY_URL;
fs.mkdirSync(OUT, { recursive: true });

const chain = defineChain({ id: CHAIN_ID, name: "x", nativeCurrency: { name: "OKB", symbol: "OKB", decimals: 18 }, rpcUrls: { default: { http: [RPC] } } });
const pub = createPublicClient({ chain, transport: http(RPC) });

async function walletPage(browser, key, label) {
  const account = privateKeyToAccount(key);
  const wallet = createWalletClient({ chain, transport: http(RPC), account });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  page.on("pageerror", (e) => console.log(`[${label} pageerror]`, e.message));
  await page.exposeFunction("__wallet", async (method, params) => {
    switch (method) {
      case "eth_requestAccounts":
      case "eth_accounts": return [account.address];
      case "eth_chainId": return "0x" + CHAIN_ID.toString(16);
      case "net_version": return String(CHAIN_ID);
      case "wallet_switchEthereumChain": return null;
      case "wallet_requestPermissions": return [{ parentCapability: "eth_accounts" }];
      case "eth_sendTransaction": {
        const t = params[0];
        const hash = await wallet.sendTransaction({ to: t.to, data: t.data, value: t.value ? BigInt(t.value) : undefined, gas: t.gas ? BigInt(t.gas) : undefined });
        return hash;
      }
      default: {
        const r = await fetch(RPC, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
        const j = await r.json();
        if (j.error) throw new Error(j.error.message);
        return j.result;
      }
    }
  });
  await page.addInitScript(() => {
    const listeners = {};
    const provider = {
      isMetaMask: true,
      request: ({ method, params }) => window.__wallet(method, params || []),
      on: (e, f) => ((listeners[e] ||= []).push(f), provider),
      removeListener: () => provider,
    };
    window.ethereum = provider;
    window.addEventListener("eip6963:requestProvider", () => {
      window.dispatchEvent(new CustomEvent("eip6963:announceProvider", { detail: Object.freeze({ info: { uuid: "test-wallet", name: "Test Wallet", icon: "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg'/>", rdns: "test.wallet" }, provider }) }));
    });
  });
  return { page, account };
}

async function connect(page) {
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(1500); // let wagmi auto-reconnect settle
  if (await page.locator("header button.font-mono").count()) return;
  await page.getByRole("button", { name: "Connect wallet" }).click();
  await page.locator("header .absolute button").first().click();
  await page.waitForSelector("header button.font-mono", { timeout: 15000 });
}
async function waitText(page, text, timeout = 90000) {
  await page.getByText(text, { exact: false }).first().waitFor({ timeout });
}
const shot = (page, name) => page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });

const browser = await chromium.launch();
const C = await walletPage(browser, process.env.DEMO_CLIENT_KEY, "client");
const W = await walletPage(browser, process.env.DEMO_WORKER_KEY, "worker");

// ---- client: create + fund
await C.page.goto(APP);
await connect(C.page);
const balText = await C.page.locator("text=Your balance").textContent();
if (/ 0 dUSD|0\.00 dUSD/.test(balText) || balText.includes(": 0 ")) {
  await C.page.getByRole("button", { name: "Get 500 demo dUSD" }).click();
  await waitText(C.page, "confirmed onchain");
}
await C.page.fill("#title", "Logo + landing page check (UI e2e)");
await C.page.fill("#desc", "UI end-to-end test gig.");
await C.page.fill("#price", "40");
const dl = new Date(Date.now() + 2 * 86400e3);
await C.page.fill("#deadline", new Date(dl.getTime() - dl.getTimezoneOffset() * 60e3).toISOString().slice(0, 16));
await C.page.fill("#worker", W.account.address);
const items = [
  "Page has a main headline with the bakery name \"Mama Tee's Bakery\"",
  "Page has three sections: About, Menu and Contact",
  "Contact section includes a phone number",
  "Includes a link to the bakery's Instagram page",
];
const rows = C.page.locator("ol input");
for (let i = 0; i < items.length; i++) await rows.nth(i).fill(items[i]);
await C.page.getByRole("button", { name: /Create & lock/ }).click();
await C.page.waitForURL(/\/gig\/\d+/, { timeout: 120000 });
const gigId = C.page.url().split("/").pop();
await waitText(C.page, "40 dUSD locked");
console.log(`✔ client created + funded gig #${gigId} via UI`);
await shot(C.page, "1-client-funded");

// ---- worker: accept + deliver
await W.page.goto(`${APP}/gig/${gigId}`);
await connect(W.page);
await W.page.getByRole("button", { name: "Accept gig" }).click();
await waitText(W.page, "Accept gig: confirmed onchain");
await W.page.reload(); await connect(W.page).catch(() => {});
await W.page.fill("#durl", DELIVERY_URL);
await W.page.fill("#dnote", "Live page, single HTML file.");
await W.page.getByRole("button", { name: "Submit delivery" }).click();
await waitText(W.page, "Submit delivery: confirmed onchain");
console.log("✔ worker accepted + delivered via UI");

// ---- anyone: run AI verification
await W.page.reload(); await connect(W.page).catch(() => {});
await W.page.getByRole("button", { name: "Run AI verification" }).click();
await waitText(W.page, "Verdict signed and recorded onchain", 180000);
await W.page.reload(); await connect(W.page).catch(() => {});
await waitText(W.page, "matches the report onchain");
const score1 = await W.page.locator("h2:has-text('AI verdict') + span, section:has(h2:has-text('AI verdict')) .text-2xl").first().textContent();
console.log(`✔ AI verdict onchain: ${score1}`);
await shot(W.page, "2-worker-verdict");

// ---- worker disputes item 4, then final re-check
await W.page.locator("select").selectOption("3");
await W.page.fill("textarea", "Item 4: I believe the Instagram link is on the page — please check the contact section again.");
await W.page.getByRole("button", { name: "Raise dispute" }).click();
await waitText(W.page, "confirmed onchain");
await W.page.reload(); await connect(W.page).catch(() => {});
await W.page.getByRole("button", { name: "Run final re-check" }).click();
await waitText(W.page, "Verdict signed and recorded onchain", 180000);
await W.page.reload(); await connect(W.page).catch(() => {});
await waitText(W.page, "final re-check");
await waitText(W.page, "Payout (paid onchain)");
console.log("✔ dispute + final re-check settled via UI");
await shot(W.page, "3-worker-final");

// ---- client sees the same breakdown
await C.page.reload(); await connect(C.page).catch(() => {});
await waitText(C.page, "Payout (paid onchain)");
const breakdown = await C.page.locator("section:has(h3:has-text('Payout')) dl").textContent();
console.log(`✔ client sees breakdown: ${breakdown.replace(/\s+/g, " ")}`);
await shot(C.page, "4-client-final");
await C.page.goto(`${APP}/my`); await connect(C.page).catch(() => {});
await C.page.waitForTimeout(3000);
await shot(C.page, "5-client-my");

const g = await pub.readContract({ address: JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, `../deployments/${CHAIN_ID}.json`))).escrow, abi: [{ type: "function", name: "getGig", stateMutability: "view", inputs: [{ type: "uint256" }], outputs: [{ type: "tuple", components: [{ name: "client", type: "address" }, { name: "worker", type: "address" }, { name: "price", type: "uint256" }, { name: "deadline", type: "uint64" }, { name: "deliveredAt", type: "uint64" }, { name: "verdictAt", type: "uint64" }, { name: "disputedAt", type: "uint64" }, { name: "itemCount", type: "uint8" }, { name: "passMask", type: "uint8" }, { name: "disputeMask", type: "uint8" }, { name: "scoreBps", type: "uint16" }, { name: "finalized", type: "bool" }, { name: "state", type: "uint8" }, { name: "checklistHash", type: "bytes32" }, { name: "deliveryHash", type: "bytes32" }, { name: "itemResultsHash", type: "bytes32" }, { name: "deliveryURI", type: "string" }] }] }], functionName: "getGig", args: [BigInt(gigId)] });
console.log(`onchain: state ${g.state}, scoreBps ${g.scoreBps}, finalized ${g.finalized}, disputeMask ${g.disputeMask}`);
await browser.close();
