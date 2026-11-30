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

// TODO (blocked): circuit ID, processor address and link are NOT in docs/tapeout/ yet.
// They are issued when the user tapes out circuit/popcount8-payout.json on FabX.
// No processor ABI exists in docs/tapeout/abis/, so the escrow does not call the circuit onchain.
export const PAYOUT_CIRCUIT: PayoutCircuitInfo = {
  status: "pending",
  circuitId: null,
  processor: null,
  link: null,
  rule: "payout_bps = popcount(pass bits) × 10000 / 8",
  verification: "256/256 input combinations verified offline (circuit/verification-table.csv)",
  gates: { nand: 208, latch: 14 },
};

export function getPayoutCircuitId(): string | null {
  return PAYOUT_CIRCUIT.circuitId;
}

export function getProcessorAddress(): string | null {
  return PAYOUT_CIRCUIT.processor;
}
