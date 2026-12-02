# Project: SafeGig — X Layer TapeOut Accelerate
Deadline: 7 Dec 2026, 23:59 UTC (provisional — confirm on the OKX page before submitting).
Prize pool: 100,000 USDT. Submit via https://forms.gle/EoDNbxQ65dev1wFd9

## What this is
SafeGig is an escrow for creators and freelancers paid in crypto.
A client locks the full payment in a smart contract on X Layer before
work starts. An AI checks the delivery against a checklist both sides
agreed upfront. Complete job (AI saw it, every item passed) = full pay.
Not complete or not viewable = nothing paid, job reopens. Never delivered = money back. The goal is fair to both sides.

## Hard rule — never break this
- The project MUST use TapeOut circuits, contracts, or onchain data
  on X Layer, with a provable artefact: contract address, circuit ID,
  or onchain link.
- NEVER invent a TapeOut function, ABI, address or circuit ID.
  If it is not in docs/tapeout/, STOP and ask me. No placeholder
  ABIs in production code.
- Explain in README.md which features run in-circuit and which run
  off-circuit. AI verification runs off-circuit (it is not
  deterministic). The payout split runs onchain / in-circuit
  (it is deterministic).

## Networks (X Layer, EVM)
- Mainnet: chain 196, RPC https://rpc.xlayer.tech,
  explorer https://www.okx.com/web3/explorer/xlayer, gas OKB
- Testnet: chain 1952, RPC https://testrpc.xlayer.tech/terigon,
  explorer https://www.okx.com/web3/explorer/xlayer-test, gas OKB
- Test on testnet first. Demo funds only. Keys only in .env
  (gitignored). Never commit keys.

## TapeOut facts (fill from docs/tapeout/)
- Escrow contract: 0x951b3bd1a952de7159cc94428896eaf3d0858442 (testnet 1952, block 47772201) — deployments/1952.json
- Payout circuit: **5.2.461** taped out on X Layer mainnet (tx 0xa171baf493e8e89a2ffa458d7fb09d6f3351b25cf596169b64079efa8e6744fc)
- Processor: CircuitWill #461 0x099004aaf7142fb7ad849c4714cf943583bca773
- Escrow computes the same payout rule itself; it does not call the circuit (no evaluation ABI in docs/tapeout/)
- DeWEB container: [NAME / ID — optional, Day 6-7 only]
- Docs: docs/tapeout/INTEGRATION.md, docs/tapeout/ADDRESSES.md

## What does NOT exist — do not call these
- TapeAPIEscrow: NOT DEPLOYED. ServiceDirectory: NOT DEPLOYED.
  (TapeAPI docs, v3.0.0, 6 Nov 2026.) SafeGig builds its own
  escrow contract. Do not import or call a TapeOut escrow.

## Stack and commands
- Frontend: Next.js + Tailwind + viem / wagmi
- Contracts: Hardhat 2 + hardhat-viem, Solidity 0.8.24, OZ 5.0.2, evm paris
- Test: `npm test` (contracts)   Circuit: `npx tsx circuit/build.ts && npx tsx circuit/simulate.ts`
- Dev: `npm run dev` (frontend, needs frontend/.env.local)   Build: `npm run build`
- Deploy: `cd contracts && npx hardhat run scripts/deploy.ts --network xlayerTestnet` then `node scripts/export-abi.mjs`
- E2E: `CHAIN=1952 DELIVERY_URL=... npx tsx scripts/e2e-demo.ts` (Node needs NODE_USE_ENV_PROXY=1 behind a proxy)
- AI verifier: frontend/lib/verifier/ (Gemini via OpenAI-compatible endpoint, GEMINI_API_KEY)
- Run tests after every contract or wiring change.

## SafeGig rules
- Checklist: max 8 items, each one checkable. No checklist, no gig.
- Money locks first: client deposits the full price before the
  worker starts. Worker must be able to see the locked balance.
- AI verdict: per-item pass/fail with one line of evidence each,
  plus a score in basis points (0-10000). The AI signs its verdict.
  Only the authorised verifier address can submit a verdict
  onchain. A verdict cannot be replayed to another gig.
- Payout: COMPLETE JOB, COMPLETE PAY. Only a 100% verdict pays (100% to the
  worker). Any lower verdict rejects the delivery onchain and reopens the gig.
  The AI must see the work itself (videos up to 200 MB: Drive/.mp4, >18 MB via
  Gemini File API; X/IG/TikTok/YouTube refused).
- Instant payout (owner's rule, 2 Dec 2026): a complete verdict pays the
  worker 100% in the SAME transaction as the verdict. No dispute step,
  no client approval, no waiting. (The 24h dispute flow was removed.)
- Timeout: if the worker never delivers by the deadline + 48h grace, or
  no verdict lands within 72h of delivery, anyone can refund the client.

## Working style
- Plan before coding on any new feature.
- Small commits. Summarise every onchain call you write:
  contract, function, inputs, expected proof link.
- End every session by updating PROOF.md.

## Submission proof — keep PROOF.md current
- Public URL:
- Contract address(es):
- Circuit ID:
- Explorer links:
- Demo video: [link, under 3 min]
