import { defineChain, type Address, type Chain } from "viem";
import { xLayer, xLayerTestnet } from "viem/chains";

// X Layer networks — values from CLAUDE.md / docs/tapeout/ADDRESSES.md.
export const xLayerTestnetChain: Chain = {
  ...xLayerTestnet,
  name: "X Layer Testnet",
  rpcUrls: { default: { http: ["https://testrpc.xlayer.tech/terigon"] } },
  blockExplorers: { default: { name: "OKX Explorer", url: "https://www.okx.com/web3/explorer/xlayer-test" } },
};
export const xLayerMainnetChain: Chain = {
  ...xLayer,
  name: "X Layer",
  rpcUrls: { default: { http: ["https://rpc.xlayer.tech"] } },
  blockExplorers: { default: { name: "OKX Explorer", url: "https://www.okx.com/web3/explorer/xlayer" } },
};
export const localChain = defineChain({
  id: 31337,
  name: "Hardhat local",
  nativeCurrency: { name: "ETH", symbol: "ETH", decimals: 18 },
  rpcUrls: { default: { http: ["http://127.0.0.1:8545"] } },
});

const CHAIN_ID = Number(process.env.NEXT_PUBLIC_CHAIN_ID || 1952);
export const activeChain: Chain =
  CHAIN_ID === 196 ? xLayerMainnetChain : CHAIN_ID === 31337 ? localChain : xLayerTestnetChain;

export const ESCROW_ADDRESS = (process.env.NEXT_PUBLIC_ESCROW_ADDRESS || "") as Address;
export const TOKEN_ADDRESS = (process.env.NEXT_PUBLIC_TOKEN_ADDRESS || "") as Address;
export const DEPLOY_BLOCK = BigInt(process.env.NEXT_PUBLIC_DEPLOY_BLOCK || "0");
export const TOKEN_DECIMALS = 6;
export const TOKEN_SYMBOL = activeChain.id === 196 ? "USD" : "dUSD";
export const IS_TESTNET = activeChain.id !== 196;
export const isConfigured = /^0x[0-9a-fA-F]{40}$/.test(ESCROW_ADDRESS) && /^0x[0-9a-fA-F]{40}$/.test(TOKEN_ADDRESS);

export function explorerTx(hash: string) {
  const base = activeChain.blockExplorers?.default.url;
  return base ? `${base}/tx/${hash}` : undefined;
}
export function explorerAddress(addr: string) {
  const base = activeChain.blockExplorers?.default.url;
  return base ? `${base}/address/${addr}` : undefined;
}

export const STATE_NAMES = [
  "None", "Created", "Funded", "Accepted", "Delivered", "Verified", "Disputed",
  "Paid", "Partially paid", "Refunded", "Cancelled",
] as const;
export const State = {
  None: 0, Created: 1, Funded: 2, Accepted: 3, Delivered: 4, Verified: 5, Disputed: 6,
  Paid: 7, PartiallyPaid: 8, Refunded: 9, Cancelled: 10,
} as const;

export const DISPUTE_WINDOW = 24 * 3600;
export const GRACE = 48 * 3600;
export const VERDICT_TIMEOUT = 72 * 3600;
export const FINAL_VERDICT_TIMEOUT = 48 * 3600;
