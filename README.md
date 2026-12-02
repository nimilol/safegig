# SafeGig

**Escrow for creators and freelancers paid in crypto, with AI verification that pays fairly to both sides.**
Built on X Layer for the X Layer TapeOut Accelerate hackathon (Build X Series, OKX).

> **Demo funds only. Contracts are unaudited.** Testnet uses `dUSD`, a mintable demo token with no value.

**Live (X Layer testnet):** https://safegig-nimilols-projects.vercel.app · SafeGigEscrow [`0x951b3bd1a952de7159cc94428896eaf3d0858442`](https://www.okx.com/web3/explorer/xlayer-test/address/0x951b3bd1a952de7159cc94428896eaf3d0858442) · demo gig: [video, paid instantly](https://safegig-nimilols-projects.vercel.app/gig/1)

## The problem
A creator does the work, and then the payer refuses to pay. Or a payer locks money, and the worker delivers nothing. Small gigs stall on
"send first, I go pay you after".

## How SafeGig fixes it
1. **Agree first, in writing.** The client creates a gig with a checklist of up to 8 checkable items. The checklist text is stored
   onchain (`GigMetadata` event), and its hash sits in the gig record. No checklist, no gig.
2. **Money locks first.** The client deposits the full price into `SafeGigEscrow` on X Layer. The worker sees the locked balance
   on the gig page before starting.
3. **Worker delivers** a public link. The link and a delivery hash are written onchain.
4. **The AI verifies the actual work** against the checklist only: per item pass/fail, with one line of evidence each. It
   **watches videos** up to 200 MB (Google Drive or direct .mp4; over 18 MB they go through Gemini's File API) and measures their length from the file itself (a "30-second video" passes at
   27–34.5 s). It never uses a page title, URL or caption as evidence of what a video contains. Links it cannot open (X, Instagram,
   TikTok, Facebook, YouTube) are refused with re-upload instructions. It signs an EIP-712 verdict. The AI never moves money.
5. **Complete job, complete pay, paid instantly.** The contract recomputes the score from the signed pass bits. A complete verdict
   (every item passed) pays the worker **100% in the same transaction**: no dispute step, no client approval, no waiting. Anything less **rejects the delivery**: no money moves, the
   AI's report stays onchain as "what to fix", and the gig **reopens**. Open gigs go back to the public, so anyone (including the
   same worker) can take it. Nobody gets paid for work the AI did not see.
6. **Timeouts stop stalling.**
   - No delivery by deadline + 48h → refund.
   - No verdict within 72h of delivery → refund.

   (An earlier version had a 24h dispute window after a complete verdict. It was removed on 2 Dec 2026 after a real test: a
   correct video verified 3/3 but the payout still waited behind a dispute box. If the AI saw the work and every agreed item
   passed, there is nothing left to argue about. An incomplete verdict already pays nothing and lets the worker redo it.)

**The rule that makes it fair: the AI checks what was agreed, not what the payer feels like after the work is done.**

## What runs where (in-circuit vs off-circuit), honestly

| Part | Where it runs | Why |
|---|---|---|
| Escrow: holding funds, state machine, instant payout on a complete verdict, timeouts | **Onchain**, `SafeGigEscrow` on X Layer | Money logic must be trustless |
| Completion check `popcount(pass bits) × 10000 ÷ items` (pay only at 10000) | **Onchain** in `SafeGigEscrow.computeScore`. The same rule is **TapeOut circuit 5.2.461** (236 NAND, X Layer mainnet), verified on all 256 inputs (`circuit/`) | Deterministic and re-checkable by anyone |
| Verdict authenticity (signer, gig, delivery, score, report hash) | **Onchain** EIP-712 signature check | A verdict can't be forged or replayed to another gig, delivery or chain |
| Gig records: checklist text, delivery link and hash, verdict report with per-item evidence, payouts | **Onchain** storage (`getMetadata`, `getReport`, `getGig`) + events on X Layer | Anyone can audit a gig with no database. Stored in state because the testnet RPC caps log queries at 100 blocks |
| AI judgement: reading the delivery, deciding pass/fail per item | **Off-circuit** (Gemini, server-side) | AI isn't deterministic, so it can't be a circuit. It only produces a signed score |
| Frontend, delivery file hosting | **Off-circuit** (Next.js on Vercel; deliveries are links) | Interface only |

### TapeOut payout circuit: taped out
- **Circuit 5.2.461** on processor CircuitWill #461 [`0x099004aaf7142fb7ad849c4714cf943583bca773`](https://www.oklink.com/xlayer/address/0x099004aaf7142fb7ad849c4714cf943583bca773), X Layer mainnet 196.
  Tape-out tx: [0xa171baf493…](https://www.oklink.com/xlayer/tx/0xa171baf493e8e89a2ffa458d7fb09d6f3351b25cf596169b64079efa8e6744fc) — 236 NAND burned, circuit NFT #5 minted.
- Design: `circuit/safegig-payout.tapeout.json` (8 checklist bits in → payout bps out, combinational, 208 logic NAND + 28 output buffers).
  Verified on all 256 inputs (`npx tsx circuit/simulate-canvas.ts`); the original latched netlist is in `circuit/popcount8-payout.json`.
- The escrow computes the identical rule itself and does **not** call the circuit onchain: no circuit evaluation ABI is recorded in
  `docs/tapeout/`. The contract test suite checks the contract against the same 256-row truth table.

### TapeAPI
The verdict follows the TapeAPI **TAPI-21 pattern**: a signed, request-bound receipt saying who verified, what request and what result.
It is checked onchain by signer. **This is not a TapeAPI integration**: no TapeAPI SDK or endpoint is called.
TapeAPIEscrow and ServiceDirectory are **not deployed** (TapeAPI docs v3.0.0), and SafeGig doesn't use them.

## Architecture
```
Next.js + Tailwind + wagmi/viem (injected wallets: OKX Wallet, MetaMask…)
   │  create / fund / accept / deliver  (user signs in their wallet)
   ▼
SafeGigEscrow.sol  (X Layer)  ── holds funds, state machine, EIP-712 verdict check, pays 100% on a complete verdict (same tx)
   ▲  submitVerdict(gigId, scoreBps, passMask, itemResultsHash, signature, report)
   │
/api/verify  (Next.js server route = AI verifier, off-circuit)
   reads checklist + delivery FROM CHAIN → opens the delivery link → Gemini → pass bits
   → score computed in code → signs EIP-712 → relays tx (anyone may relay; only the verifier key's signature counts)
```

## Contract notes (deviations from the original spec, all deliberate)
- `createGig(checklistHash, itemCount, price, deadline, worker, metadata)`: adds `itemCount` (needed for the score) and the
  checklist JSON. The contract requires `keccak256(metadata) == checklistHash`. `worker = 0x0` makes an open gig.
- `submitVerdict(…, passMask, …, report)`: the score must equal `computeScore(passMask, itemCount)`, and
  `keccak256(report) == itemResultsHash`. The report (the spec's verdict JSON) is emitted onchain, so both sides see the evidence.
- "Only the verifier can submit a verdict" is enforced by **signature**. Anyone can relay it, but only a verdict signed by the
  immutable `verifier` address is accepted. That signature is bound to chainId, contract, gigId, deliveryHash, score, bits and report hash.
- A complete verdict settles inside `submitVerdict` (100% to the worker, `GigPaid` in the same tx). `dispute`, `submitFinalVerdict`,
  `approveRelease` and `release` no longer exist. The `Verified`/`Disputed` enum values are kept (unused) so state numbers stay stable.
- Added fallback: no verdict within 72h of delivery → refund.
- No owner, no admin, no upgrade path. Reentrancy guard on every payout. Checks-effects-interactions throughout.
- Built with Hardhat (Foundry binaries couldn't be downloaded in the build environment) and OpenZeppelin 5.0.2, targeting the
  `paris` EVM so it runs on any X Layer EVM version.

## Run it
```bash
npm install
npm test                                   # 19 contract tests (Hardhat)
npx tsx circuit/build.ts && npx tsx circuit/simulate.ts   # circuit 256/256
node scripts/keygen.mjs                    # testnet-only throwaway keys into .env (gitignored)
cd contracts && npx hardhat run scripts/deploy.ts --network xlayerTestnet   # needs test OKB on DEPLOYER
cd .. && node scripts/export-abi.mjs
# frontend/.env.local: NEXT_PUBLIC_CHAIN_ID, NEXT_PUBLIC_ESCROW_ADDRESS, NEXT_PUBLIC_TOKEN_ADDRESS,
#                      NEXT_PUBLIC_DEPLOY_BLOCK (from deployments/<chain>.json), VERIFIER_KEY, GEMINI_API_KEY
npm run dev                                # http://localhost:3000
CHAIN=1952 DELIVERY_URL=https://<site>/demo/mama-tee-landing.html npx tsx scripts/e2e-demo.ts
```
Local full stack: `npx hardhat node`, then deploy with `--network localhost`, `NEXT_PUBLIC_CHAIN_ID=31337` and `VERIFIER_ALLOW_LOCAL=1`.
`scripts/ui-e2e.mjs` drives the real UI in Chromium with an injected test wallet (create → fund → accept → deliver → verify → paid).

## Repo
- `contracts/`: `SafeGigEscrow.sol`, `DemoUSD.sol` (testnet only), tests, deploy script
- `frontend/`: 3 pages (`/` browse + create, `/gig/[id]` detail, `/my`) and the verifier API routes (`lib/verifier/`)
- `circuit/`: payout circuit netlist, simulator, 256-row verification table, FabX build sheet
- `src/lib/tapeout.ts`: the one file for TapeOut references (circuit status). No invented ABIs
- `docs/tapeout/`: source of truth for TapeOut facts. `abis/` holds our own contracts' ABIs
- `PROOF.md`: submission evidence · `DEPLOYMENTS.md`: addresses and transactions · `SUBMISSION.md`: form draft and demo script

## Known limits (v1)
- One gig = one delivery, no milestones. Equal weight per checklist item.
- The verifier reads web pages, text, JSON, images, GitHub repos and **videos up to 200 MB** (Google Drive "Anyone with the link" or a
  direct .mp4; >18 MB via Gemini's File API, which needs the real `GEMINI_API_KEY` on the server). Larger videos, PDFs and archives, and links on X / Instagram / TikTok / Facebook / YouTube, can't be inspected: those
  deliveries are rejected with re-upload instructions and nothing is paid.
- Gemini's free tier has daily request limits; the verifier falls back across several models, but a heavy day can still exhaust them.
- WalletConnect isn't wired in v1. Injected browser wallets only.
- The verifier is a single trusted signer key. Upgrading to a TapeAPI-attested service is the target integration.
