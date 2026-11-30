// src/lib/tapeout.ts
// The ONE file for all TapeOut references in SafeGig.
//
// Rule: if a TapeOut function, ABI, address or circuit ID is not in docs/tapeout/, STOP and ask.
// Do not guess. Do not invent a placeholder ABI in production code.
//
// What does NOT exist — do not call these:
// - TapeAPIEscrow: NOT DEPLOYED
// - ServiceDirectory: NOT DEPLOYED
// SafeGig uses its OWN escrow (contracts/contracts/SafeGigEscrow.sol, ABI in docs/tapeout/abis/).

export type PayoutCircuitInfo = {
  status: "taped-out" | "pending";
  circuitId: string | null; // token.processor format, from docs/tapeout/CIRCUIT.md
  processor: string | null; // processor contract address, from docs/tapeout/ADDRESSES.md
  link: string | null; // explorer / TapeKit link
  rule: string;
  verification: string;
  gates: { nand: number; latch: number };
};

// Taped out 30 Nov 2026 on X Layer mainnet (196). Source: docs/tapeout/CIRCUIT.md — tx receipt verified onchain.
// No circuit evaluation ABI exists in docs/tapeout/abis/, so the escrow does NOT call the circuit onchain;
// it computes the identical rule itself (SafeGigEscrow.computeScore).
export const PAYOUT_CIRCUIT: PayoutCircuitInfo = {
  status: "taped-out",
  circuitId: "5.2.461", // tapeout.net circuit ID = ERC-721 tokenId 5 on processor CircuitWill #461
  processor: "0x099004aaf7142fb7ad849c4714cf943583bca773",
  link: "https://www.oklink.com/xlayer/tx/0xa171baf493e8e89a2ffa458d7fb09d6f3351b25cf596169b64079efa8e6744fc",
  rule: "payout_bps = popcount(pass bits) × 10000 / 8",
  verification: "256/256 input combinations verified offline (circuit/verification-table.csv)",
  gates: { nand: 236, latch: 0 }, // 208 logic NAND + 28 output buffers burned at tape-out; combinational
};

export function getPayoutCircuitId(): string | null {
  return PAYOUT_CIRCUIT.circuitId;
}

export function getProcessorAddress(): string | null {
  return PAYOUT_CIRCUIT.processor;
}
