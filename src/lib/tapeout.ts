// src/lib/tapeout.ts
// The ONE file for all TapeOut calls in SafeGig.
// Day 1 scaffold: TODOs only. No real TapeOut call exists yet.
//
// Rule: if a TapeOut function, ABI, address or circuit ID is not
// in docs/tapeout/, STOP and ask. Do not guess. Do not invent
// a placeholder ABI in production code.
//
// X Layer:
// - Mainnet: chain 196, RPC https://rpc.xlayer.tech
// - Testnet: chain 1952, RPC https://testrpc.xlayer.tech/terigon
// - Gas token: OKB
//
// What does NOT exist — do not call these:
// - TapeAPIEscrow: NOT DEPLOYED
// - ServiceDirectory: NOT DEPLOYED
// SafeGig builds its own escrow contract (contracts/SafeGigEscrow.sol).

// TODO (Prompt 4): implement one real call at a time, from a
// real ABI in docs/tapeout/ — with a testnet test and a UI state
// for pending / confirmed / failed. Show the transaction link
// format it will produce.

// TODO: getEscrowContractAddress() — from docs/tapeout/ADDRESSES.md, after deploy
// TODO: getPayoutCircuitId() — from docs/tapeout/CIRCUIT.md, after tape-out
// TODO: submitVerdict() — signed AI verdict, verifier-only, replay-protected
// TODO: getGig() — read gig state from onchain events

export {};
