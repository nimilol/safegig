# Payout circuit — spec and status

- Inputs: 8 bits, one per checklist item (1 = pass, 0 = fail), plus `en` (latch enable)
- Output: payout in basis points, 0–10000, as 14 latched bits
- v1 rule: payout = (count of 1 bits / 8) × 10000 = popcount × 1250 (equal weight per item)
- Built from: NAND + LATCH only, 208 × NAND and 14 × LATCH (`circuit/popcount8-payout.json`)
- Verified: **256 / 256 input combinations** match the rule, plus the latch hold test.
  Run `npx tsx circuit/build.ts && npx tsx circuit/simulate.ts`. Table: `circuit/verification-table.csv`
- Build sheet for the TapeOut canvas: `circuit/FABX-BUILD-SHEET.md`
- **Tape-out file (recommended):** `circuit/safegig-payout.tapeout.json` (canvas design file, 208 NAND, burns 236; verified 256/256 by `circuit/simulate-canvas.ts`).
- Alternative: `circuit/safegig-payout.blif` (BLIF import; the importer rebuilds each NAND from AND/OR/NOT, so it burns ~652).
  Verified 256/256 by `npx tsx circuit/simulate-blif.ts`, which parses the BLIF itself. Also served at /circuit/safegig-payout.blif on the live site.
- How TapeOut works (https://tapeout.net/TapeOut-Protocol.pdf): each NAND = one ERC-1155 "transistor" token; tape-out burns
  them and mints the circuit as an ERC-721 NFT on a processor. Evaluation is a free read-only call. X Layer = mainnet 196.

## Status: NETLIST VERIFIED OFFLINE, TAPE-OUT PENDING (user taping out on FabX)
- Circuit ID (token.processor): **TO CONFIRM — not issued yet**
- Processor contract: **TO CONFIRM**
- Explorer / TapeKit link: **TO CONFIRM**

## Fallback in use (documented, per INTEGRATION.md)
SafeGigEscrow computes the identical rule onchain, in `computeScore(passMask, itemCount)`, from the
verifier-signed pass bits, and rejects any verdict whose score doesn't match. For 8-item gigs it has the same truth table
as this circuit. The contract test "computeScore matches popcount*10000/8 for all 256 inputs" checks that.
For checklists with fewer than 8 items, the contract uses popcount × 10000 / itemCount. The v1 circuit only covers
the 8-item case.
The escrow does NOT call the circuit onchain: no circuit/processor ABI exists in docs/tapeout/, and none is invented.
