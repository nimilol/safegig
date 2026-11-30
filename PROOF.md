# SafeGig — submission proof

Everything here is real and can be checked. Items marked **TO FILL** don't exist yet. Nothing is invented to fill a gap.

| Item | Value | Status |
|---|---|---|
| Public URL | https://safegig-nimilols-projects.vercel.app | live: reads real testnet data |
| SafeGigEscrow (X Layer testnet 1952) | [`0x0e50e26e15cef93279bb4db2eabb5f58a8882cb2`](https://www.okx.com/web3/explorer/xlayer-test/address/0x0e50e26e15cef93279bb4db2eabb5f58a8882cb2) | deployed 30 Nov 2026, block 47581170 |
| DemoUSD (testnet only, no value) | [`0x367a44ffd0983faededce9e3892438644bb4facc`](https://www.okx.com/web3/explorer/xlayer-test/address/0x367a44ffd0983faededce9e3892438644bb4facc) | deployed |
| Verifier signer address | `0xD1aD181910052F90aFfbD0DBDc7F24F405fE604e` (testnet-only key) | ready |
| Demo gig #4 (75% partial payout) | [https://safegig-nimilols-projects.vercel.app/gig/4](https://safegig-nimilols-projects.vercel.app/gig/4): 6/8 items, 75 dUSD to worker, 25 dUSD back to client | done, tx links below |
| Payout circuit ID | **5.2.461** on CircuitWill #461, X Layer mainnet — [tape-out tx](https://www.oklink.com/xlayer/tx/0xa171baf493e8e89a2ffa458d7fb09d6f3351b25cf596169b64079efa8e6744fc) | taped out 30 Nov 2026, 236 NAND |
| Processor contract | [`0x099004aaf7142fb7ad849c4714cf943583bca773`](https://www.oklink.com/xlayer/address/0x099004aaf7142fb7ad849c4714cf943583bca773) | CircuitWill #461 |
| GitHub repo | github.com/nimilol/safegig (currently **private**: make it public before submitting) | action for owner |
| Demo video (max 3 min) | **TO FILL** | script in SUBMISSION.md |
| SafeGigEscrow mainnet (196) | not deployed (optional, demo funds only) | — |

## Demo gig #4 on X Layer testnet — every step onchain
| Step | Transaction |
|---|---|
| approve | [0xa728ed06…](https://www.okx.com/web3/explorer/xlayer-test/tx/0xa728ed0687574115b861dcf0eae41a92691b95ba3cbc57942011c18f904fd257) |
| createGig | [0x40f30a65…](https://www.okx.com/web3/explorer/xlayer-test/tx/0x40f30a651cc59a6f9d345323d5e75afc117a8f6b6168e9b79cff454fe202e625) |
| fundGig | [0x180d2cef…](https://www.okx.com/web3/explorer/xlayer-test/tx/0x180d2cefade71211bc7e79d024b71ebb59636303d0291a0da259156c688af6a1) |
| acceptGig | [0x9673bd0a…](https://www.okx.com/web3/explorer/xlayer-test/tx/0x9673bd0aa61986a3b5e1b7b4211900602727e668893e510460e5981b5ea612d6) |
| submitDelivery | [0xdfd692f3…](https://www.okx.com/web3/explorer/xlayer-test/tx/0xdfd692f35d4a08429cfa536043d69e3108c88bb04a4d66c01957ebf00ce98b47) |
| submitVerdict | [0xdd5dc9a8…](https://www.okx.com/web3/explorer/xlayer-test/tx/0xdd5dc9a861b1caf7341fbcd669f0495d57b9089c1b6c5572bac68de3c7da8f0c) |
| approveRelease | [0xe889a092…](https://www.okx.com/web3/explorer/xlayer-test/tx/0xe889a092575c59252abb028776c5aa918e2f30f5b9fd41747a44fff8f3af7f2e) |

The verdict report (per-item evidence) is stored in the contract (`getReport(4)`) and emitted in `VerdictSubmitted`. The signer is
`0xD1aD181910052F90aFfbD0DBDc7F24F405fE604e`, the contract's immutable `verifier`.

**Honest record of AI errors:** gigs #2 and #3 on the same contract, run before a verifier fix, each paid 62.5%. The AI
(a fallback "flash-lite" model) wrongly failed the "About / Menu / Contact sections" item. The cause was that the delivery page was flattened to
one line of text. Fixes: structure-preserving HTML extraction, a stricter "read the item literally" prompt rule, and a stronger
model order. The contract correctly paid exactly what was signed. In real use the worker would have disputed that item. Gig #1 is
delivered and waiting for verification. Anyone can click "Run AI verification" on the live site once `GEMINI_API_KEY` is set in Vercel.

## What is already proven (reproducible from the repo)
- **Contract tests:** `npm test` → 23 passing. Covers 100%, 75% and 0% payouts, dispute + final verdict, dispute timeout (original stands),
  timeout refund, timeout release, no-verdict refund, cancel before accept, replayed verdict (fails), wrong delivery hash (fails),
  wrong signer (fails), score/bit mismatch (fails), tampered report (fails), the reentrancy guard, and the 256-input score table.
- **Circuit:** `npx tsx circuit/build.ts && npx tsx circuit/simulate.ts` → 208 NAND + 14 LATCH, 256/256 inputs correct, latch hold OK.
- **Full flow on a local chain (Hardhat, 30 Nov 2026):**
  - Scripted: create → fund → accept → deliver → Gemini verdict 6/8 = 7500 bps → contract accepted the signature → 75 / 25 dUSD.
  - Through the real UI with an injected test wallet: same flow plus a worker dispute → final re-check (only the disputed item) → settled 75%. Client and worker both see the breakdown.

## TapeOut payout circuit — taped out
- **Circuit 5.2.461** (ERC-721 tokenId 5) on processor CircuitWill #461 [`0x099004aaf7142fb7ad849c4714cf943583bca773`](https://www.oklink.com/xlayer/address/0x099004aaf7142fb7ad849c4714cf943583bca773), X Layer mainnet 196.
- Tape-out tx [`0xa171baf493…`](https://www.oklink.com/xlayer/tx/0xa171baf493e8e89a2ffa458d7fb09d6f3351b25cf596169b64079efa8e6744fc) (block 77279232, success): 236 NAND transistors burned, circuit NFT #5 minted to the designer.
- Transistor purchase tx [`0xc42d2e74a2…`](https://www.oklink.com/xlayer/tx/0xc42d2e74a2d3a681f770274dd308dd5c74364afd88d47d09a60c0d2150c5b31e) (0.01 BEM → 236 NAND).
- What it computes: 8 checklist pass bits → payout in basis points (`items passed × 1250`). Verified on all 256 inputs before tape-out.
- **Honest scope:** SafeGigEscrow computes the identical rule itself (`computeScore`) from the verifier-signed bits; it does not
  call the circuit onchain (no circuit evaluation ABI is recorded in `docs/tapeout/`). The circuit is the TapeOut artefact of the payout rule.

## Daily log
- 30 Nov 2026:
  - Scaffold.
  - SafeGigEscrow + DemoUSD, 22 tests passing.
  - AI verifier (Gemini, EIP-712 signed, report onchain).
  - 3-page frontend.
  - Payout circuit netlist verified 256/256.
  - Local scripted and UI end-to-end runs pass.
  - Deployed to X Layer testnet (first deploy at 0xf646…927c was superseded: the testnet RPC caps getLogs at 100 blocks, so records are now also stored in contract state).
  - Testnet demo gig #4: 75/25 payout.
  - Live on Vercel.
  - Payout circuit taped out on TapeOut (X Layer mainnet): circuit 5.2.461.
