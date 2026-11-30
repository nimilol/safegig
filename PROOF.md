# SafeGig — submission proof

Everything here is real and can be checked. Items marked **TO FILL** don't exist yet. Nothing is invented to fill a gap.

| Item | Value | Status |
|---|---|---|
| Public URL | **TO FILL** after the Vercel deploy | blocked: testnet deploy |
| SafeGigEscrow (X Layer testnet 1952) | **TO FILL** — `deployments/1952.json` | blocked: deployer needs test OKB |
| DemoUSD (testnet only, no value) | **TO FILL** | blocked: same |
| Verifier signer address | `0xD1aD181910052F90aFfbD0DBDc7F24F405fE604e` (testnet-only key) | ready |
| Demo gig (75% partial payout) tx links | **TO FILL** — `deployments/e2e-1952.json` | blocked: deploy |
| Payout circuit ID (token.processor) | **TO FILL** after FabX tape-out | netlist verified 256/256; fallback in use |
| Processor contract | **TO FILL** after tape-out | — |
| GitHub repo | github.com/nimilol/safegig (currently **private**: make it public before submitting) | action for owner |
| Demo video (max 3 min) | **TO FILL** | script in SUBMISSION.md |
| SafeGigEscrow mainnet (196) | not deployed (optional, demo funds only) | — |

## What is already proven (reproducible from the repo)
- **Contract tests:** `npm test` → 22 passing. Covers 100%, 75% and 0% payouts, dispute + final verdict, dispute timeout (original stands),
  timeout refund, timeout release, no-verdict refund, cancel before accept, replayed verdict (fails), wrong delivery hash (fails),
  wrong signer (fails), score/bit mismatch (fails), tampered report (fails), the reentrancy guard, and the 256-input score table.
- **Circuit:** `npx tsx circuit/build.ts && npx tsx circuit/simulate.ts` → 208 NAND + 14 LATCH, 256/256 inputs correct, latch hold OK.
- **Full flow on a local chain (Hardhat, 30 Nov 2026):**
  - Scripted: create → fund → accept → deliver → Gemini verdict 6/8 = 7500 bps → contract accepted the signature → 75 / 25 dUSD.
  - Through the real UI with an injected test wallet: same flow plus a worker dispute → final re-check (only the disputed item) → settled 75%. Client and worker both see the breakdown.

## Circuit: fallback statement (required by the brief)
**FALLBACK IN USE.** The payout circuit isn't taped out yet: tape-out happens in the FabX canvas with the owner's wallet.
SafeGigEscrow computes the identical rule (`popcount(passMask) × 10000 ÷ itemCount`, which is `popcount × 1250` for 8 items) from the
verifier-signed pass bits, and rejects any verdict whose score doesn't match. The circuit netlist is verified on all 256
inputs. No circuit ID or processor address is claimed until one is issued.

## Daily log
- 30 Nov 2026:
  - Scaffold.
  - SafeGigEscrow + DemoUSD, 22 tests passing.
  - AI verifier (Gemini, EIP-712 signed, report onchain).
  - 3-page frontend.
  - Payout circuit netlist verified 256/256.
  - Local scripted and UI end-to-end runs pass.
  - Testnet deploy is waiting for test OKB on deployer `0x51981B34B8Ea1246A276334ee490cafB5C1c0C0f`.
