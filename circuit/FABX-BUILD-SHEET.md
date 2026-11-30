# SafeGig payout circuit — build sheet for FabX / tapeout.net

**What it does:** 8 checklist pass bits in → payout in basis points out (`popcount × 1250`, 0–10000), held in latches.
**Parts:** 208 × NAND, 14 × LATCH. That's all, nothing else.
**Verified:** all 256 input combinations plus the latch hold behaviour (`npx tsx circuit/simulate.ts`, table in `verification-table.csv`).

> This sheet describes the **netlist**. It does not describe FabX canvas buttons. I haven't seen the FabX UI and won't
> guess its steps. Place the parts and wire them in the canvas exactly as listed in `popcount8-payout.json`.

## Pins
| Pin | Direction | Meaning |
|---|---|---|
| x0 … x7 | input | checklist item 1 … 8 passed (1) or failed (0) |
| en | input | 1 = latch the new payout, 0 = hold the last payout |
| q0 … q13 | output | payout in basis points, binary, q0 = LSB (weight 1) … q13 = weight 8192 |
| CONST0 | constant | logic 0 (tie low). It feeds q0, because 1250·k is always even, so bit 0 is always 0 |

## Structure (in build order)
1. **Popcount (gates g1–g51):** a 3-level adder tree built from NAND full adders (9 NAND each) and half adders (5 NAND each).
   It outputs a 4-bit count `b3 b2 b1 b0` (0–8). The gate ids for the count bits are in `internal.count` in the JSON.
2. **One-hot decoder:** NOT the 4 count bits, then a NAND-built 4-input AND for each count value 0…8 → `d0…d8` (`internal.oneHot`).
3. **Payout encoder:** each output bit is a NAND-built OR of the one-hot lines `dk` where bit *i* of `k·1250` is 1.
4. **Output latches:** `q_i = LATCH(d = encoder bit i, en)`.

## Wiring list
Every gate in `popcount8-payout.json → gates` has `{id, type, in:[a,b]}` and is listed in topological order. Wire input `a`
and input `b` of each part to the named signal (an input pin, `CONST0`, or an earlier gate id). The order matters only
for building. The circuit is purely combinational up to the latches.

## Check before taping out
Set these inputs on the canvas (with en=1) and read q13…q0 as binary:
| x7..x0 | items | expected bps | expected q13..q0 |
|---|---|---|---|
| 00000000 | 0 | 0 | 00000000000000 |
| 00111111 | 6 | 7500 | 01110101001100 |
| 01111111 | 7 | 8750 | 10001000101110 |
| 11111111 | 8 | 10000 | 10011100010000 |
Then set en=0, change the inputs, and check that the outputs don't change.

## After tape-out — send back to the SafeGig repo
- Circuit ID (format `token.processor`)
- Processor contract address + the X Layer network it's on
- Explorer / TapeKit link to the taped-out circuit

These go into `docs/tapeout/CIRCUIT.md`, `docs/tapeout/ADDRESSES.md`, `PROOF.md` and `src/lib/tapeout.ts`.
