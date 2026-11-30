# Tape out the SafeGig payout circuit on TapeOut (X Layer)

**What it is:** 8 checklist pass bits in → payout in basis points out (`items passed × 1250`, 0–10000).
**File to open (recommended):** `circuit/safegig-payout.tapeout.json`, the canvas's native design file. Open it with **Open design file…**. It places exactly
208 NAND, so the tape-out burns **236 NAND** (208 + 2 output buffers × 14 outputs). Download:
https://safegig-nimilols-projects.vercel.app/circuit/safegig-payout.tapeout.json
(The BLIF file `safegig-payout.blif` also works through **Import BLIF netlist…**, but the importer rebuilds each NAND from AND/OR/NOT pieces,
so it burns about 652 NAND. Same truth table, more gates.)
**Verified:** all 256 inputs. `npx tsx circuit/simulate-canvas.ts` checks the design file and `npx tsx circuit/simulate-blif.ts` the BLIF file, and `circuit/verification-table.csv` holds the table.

## What you need to know first (from TapeOut's own sources, checked 30 Nov 2026)
- **A transistor is a token.** Each NAND gate is one "transistor", an ERC-1155 token minted on a *processor*.
  Taping out **burns** those tokens and mints your circuit as an **ERC-721 NFT** (the circuit ID).
  Source: https://tapeout.net/TapeOut-Protocol.pdf
- **Drawing is free. The tape-out is one transaction.** The canvas runs in your browser at no cost until you press 流片 / Tape out.
- **TapeOut on X Layer is mainnet (chain 196).** The tapeout.net app lists X Layer mainnet with factory
  `0x1f09daefa827f02cbb40967cc91b259763760761`. I found no testnet. So you need a **little real OKB** for gas, plus whatever the
  processor charges per transistor (some processors have a 0 mint price).
- **The canvas can import BLIF netlists**, so you don't wire 208 gates by hand. The import preview shows exactly how many
  transistors it will burn.
- I haven't seen the canvas screens myself. The button names below come from the app's own labels. Where I'm not sure, it says
  **(check on screen)**.

## Steps
1. **Wallet:** open https://tapeout.net, connect your wallet, and switch to **X Layer** (mainnet, 196). Keep about 0.01–0.05 OKB for gas.
2. **Transistors:** pick a processor (CPU) on X Layer that has supply left. Prefer a free or cheap mint price. Mint about
   **250 transistors**: the circuit burns about 237 (208 NAND + 1 buffer + 2 output buffers per output pin, as the importer reports).
   Note the processor's name and address.
   **(check on screen: the processor list and mint button.)**
3. **Canvas:** open the canvas, then use **Open design file…** and choose `safegig-payout.tapeout.json`.
4. **Check the right-hand panel:** Input pin 8, Output pin 14, Timing unit 0, **Number of doors 208**, "Will be consumed" **236 NAND**,
   and "Self-test passed, tape-out possible".
5. **Test it in the browser simulator** (free). Set the inputs and read q13…q0 as binary:

   | x7..x0 | items passed | expected payout (bps) | q13..q0 |
   |---|---|---|---|
   | 00000000 | 0 | 0 | 00000000000000 |
   | 00111111 | 6 | 7500 | 01110101001100 |
   | 01111111 | 7 | 8750 | 10001000101110 |
   | 11111111 | 8 | 10000 | 10011100010000 |

6. **Self-check:** the app only lets you tape out after the circuit passes its self-check.
7. **Tape out (流片):** press the button and sign the transaction in your wallet. This burns the transistors and mints the circuit NFT.
8. **Send me three things:**
   - the **circuit ID**, in `token.processor` format (for example `4339.0`)
   - the **processor contract address**
   - the **OKLink transaction link** of the tape-out (https://www.oklink.com/xlayer/tx/…)

I'll then put them in `docs/tapeout/CIRCUIT.md`, `ADDRESSES.md`, `PROOF.md`, the submission draft and the app, which will show
"Same rule as TapeOut circuit <id>" on every verdict. After that, PROOF.md no longer says "fallback".

## Why there are no latches in this version
The original design latched the outputs. The importer only accepts edge-triggered latches, and the circuit is meant to be
evaluated with a free read-only call. So the taped-out circuit is purely combinational: same truth table, fewer parts.
The latched design is still in `circuit/popcount8-payout.json` and was verified with `circuit/simulate.ts`.

## Relationship to the escrow (honest)
SafeGigEscrow computes the identical rule onchain (`computeScore`). It does **not** call the TapeOut circuit, because no circuit
evaluation ABI is recorded in `docs/tapeout/` yet. The circuit is the TapeOut proof of the payout rule. The contract is the money logic.
