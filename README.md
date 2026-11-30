# SafeGig

Escrow for creators and freelancers paid in crypto, with AI verification that pays fairly to both sides.

**X Layer TapeOut Accelerate — deadline 7 Dec 2026, 23:59 UTC (provisional)**

## How it works
1. Client and worker agree a checklist (max 8 items) — that is what "done" means.
2. Client locks the full payment in a smart contract on X Layer before work starts.
3. Worker delivers.
4. An AI checks the delivery against the checklist and signs its verdict.
5. Fully done = full pay. Partly done = partial pay in proportion. Nothing done = money back.
6. Either side can dispute within 24 hours by naming a specific checklist item. The AI re-checks only those items. That re-check is final.

## What runs where
- **Onchain / in-circuit:** escrow, payout split, timeout, dispute window.
- **Off-circuit:** AI judgement, frontend, delivery file hosting. The hackathon FAQ allows this — explain it in the submission.

## Repo
- `CLAUDE.md` — the rules Claude Code must follow. Read it first.
- `docs/tapeout/` — real TapeOut addresses, integration notes, circuit spec, TapeAPI notes, Telegram answers. If it is not in here, do not invent it — stop and ask.
- `contracts/SafeGigEscrow.sol` — the escrow contract (built in Prompt 2 / Day 2).
- `src/lib/tapeout.ts` — the one file for all TapeOut calls. TODOs only until a real ABI exists.
- `frontend/` — Next.js, 3 pages: create gig, gig detail, my gigs.
- `PROOF.md` — submission evidence, updated every day.

## Build plan and teaching guide
- Build plan: `../safegig-build-plan/safegig-build-plan.md`
- Teach Claude Code TapeOut guide: `../teach-claude-code-tapeout/teach-claude-code-tapeout.pdf`
- Starter pack (source of these files): `../safegig-starter-pack/safegig-starter-pack.md`

## Status
Day 1 scaffold — 30 Nov 2026. No product code yet. Run Prompt 1 in Claude Code first: "Research, no code."
