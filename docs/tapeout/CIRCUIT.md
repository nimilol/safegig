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

## Status: TAPED OUT ✅ (30 Nov 2026, X Layer mainnet 196)
- **Circuit ID: 5.2.461** (tapeout.net ID) = ERC-721 **tokenId 5** on processor **CircuitWill #461**
- Processor contract: `0x099004aaf7142fb7ad849c4714cf943583bca773` — https://www.oklink.com/xlayer/address/0x099004aaf7142fb7ad849c4714cf943583bca773
- Tape-out tx: `0xa171baf493e8e89a2ffa458d7fb09d6f3351b25cf596169b64079efa8e6744fc` (block 77279232, status success) — https://www.oklink.com/xlayer/tx/0xa171baf493e8e89a2ffa458d7fb09d6f3351b25cf596169b64079efa8e6744fc
  Receipt logs: transistor contract `0x50d561bf40a06332b6a65d3f9a3e7e826ecaccee` burns the NAND (ERC-1155 → 0x0); the processor mints NFT #5 to the designer
  `0x5790d2729b34fbde95da89d0df4a10bb55ad1278` and records 0xec = **236** gates.
- Transistor purchase tx: `0xc42d2e74a2d3a681f770274dd308dd5c74364afd88d47d09a60c0d2150c5b31e` (0.01 BEM → 236 NAND) — https://www.oklink.com/xlayer/tx/0xc42d2e74a2d3a681f770274dd308dd5c74364afd88d47d09a60c0d2150c5b31e
- Taped-out design: `circuit/safegig-payout.tapeout.json` (combinational: 8 in / 14 out, 208 logic NAND + 28 output buffers = 236).
- Verified before tape-out: 256/256 inputs (`npx tsx circuit/simulate-canvas.ts`), and the canvas self-test passed.

## How the escrow relates to the circuit (honest)
SafeGigEscrow computes the identical rule onchain, in `computeScore(passMask, itemCount)`, from the verifier-signed pass bits,
and rejects any verdict whose score doesn't match. For 8-item gigs it has the same truth table as circuit 5.2.461
(contract test "computeScore matches popcount*10000/8 for all 256 inputs"). For checklists with fewer than 8 items the
contract uses popcount × 10000 / itemCount; the v1 circuit covers the 8-item case.
The escrow does NOT call the circuit onchain: no circuit evaluation ABI exists in docs/tapeout/, and none is invented.
