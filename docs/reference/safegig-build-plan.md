# SafeGig — Build Plan
## X Layer TapeOut Accelerate Hackathon

**Product:** SafeGig — escrow for creators and freelancers paid in crypto, with AI verification that pays fairly to both sides.
**Hackathon:** X Layer TapeOut Accelerate, Build X Series (OKX)
**Deadline:** 7 Dec 2026, 23:59 UTC (provisional — confirm before submitting)
**Submit via:** https://forms.gle/EoDNbxQ65dev1wFd9
**Prize pool:** 100,000 USDT — 1st 20,000 USDT (1 winner), 2nd 10,000 USDT each (5 winners), 3rd 6,000 USDT each (5 winners)
**Builder:** Nimi, solo, with Claude Code
**Today:** 29 Nov 2026 — 8 days left

---

## 1. The problem (one line)

A creator does the work, the payer refuses to pay — or a payer locks money, the worker delivers nothing. Both sides lose trust, so small gigs in Nigeria / Africa stall on "send first, I go pay you after."

## 2. The fix (one line)

The client locks the full payment in a smart contract on X Layer *before* work starts. On delivery, an AI checks the work against the checklist both sides agreed upfront. Fully done = full pay. Partly done = partial pay, in proportion. Nothing done = money back.

The rule that makes it fair: **the AI checks what was agreed, not what the payer feels like after the work is done.**

## 3. Why this can win — judging criteria

| Criterion | How SafeGig answers it |
|---|---|
| User Value and Commercial Potential | Real money problem for creators, freelancers, and small clients in Africa and beyond. Escrow + fair pay is a business, not a demo toy. |
| Innovation | AI as a neutral verifier, not a human judge. Partial payment by checklist completion is the new part — most escrows are all-or-nothing. |
| Ecosystem Integration | Own escrow contract on X Layer, TapeOut circuit for the payout decision, gig records onchain, AI verdict as a signed TapeAPI receipt. |
| Product Readiness and UX | One clear flow: create gig → lock funds → deliver → AI check → pay. Working demo with demo funds, public URL, 3-minute video. |

## 4. The flow — end to end

### Step 1 — Agree first, in writing
- Client creates a gig: title, description, price, deadline.
- **Checklist, max 8 items.** Each item is one checkable thing, e.g. "30-second video, 1080p, with captions", "logo in PNG + SVG", "landing page with 3 sections, mobile responsive".
- Both sides accept the checklist. This is the contract the AI will check. No checklist, no gig.
- Optional: milestones. For v1, keep it to one gig = one delivery, to stay buildable in 8 days.

### Step 2 — Money locks first
- Client deposits the full amount into the SafeGig escrow contract on X Layer.
- Worker can see onchain that the money is there before starting work.
- Funds stay locked in the contract. Neither side can move them alone.

### Step 3 — Worker delivers
- Worker submits delivery: a link, a file, or a short note + link (video, code repo, design file, doc).
- Delivery is timestamped onchain (hash + link stored in the gig record).

### Step 4 — AI verifies (the core)
- The AI verifier reads: (a) the agreed checklist, (b) the delivery link / file.
- It returns, per item: pass / fail, with one line of evidence each.
- It returns a completion score: e.g. 6 of 8 items = 75%.
- The verdict is **signed** — a TapeAPI-style signed receipt (TAPI-21 pattern): who verified, what request, what result, what was checked. Anyone can verify the signature offline.
- The AI does NOT move money. It only produces a signed score.

### Step 5 — Payout (deterministic, onchain)
- The escrow contract takes the signed score and releases funds by the payout rule:
  - 100% complete → 100% to worker
  - 75% complete → 75% to worker, 25% back to client
  - 0% / wrong work → 0% to worker, 100% back to client
- The payout split is computed by a small deterministic TapeOut circuit (checklist bits in → payout % out), or, as a fallback, by the escrow contract itself from the signed score. The circuit is the TapeOut integration; the contract is the money logic.
- Both sides see the per-item breakdown, so a partial payout is explainable, not a surprise.

### Step 6 — Dispute (fair to both)
- Either side has 24 hours after the AI verdict to dispute, but only by naming a specific checklist item and why the AI got it wrong.
- On dispute, the AI re-checks **only the disputed items**, with the new evidence attached.
- The re-check is final for that gig. No endless appeals.
- If the client never responds after delivery + AI verdict, funds auto-release to the worker after the dispute window + a timeout (e.g. 48 hours). This stops a payer from stalling forever.

### Step 7 — Reputation (v1, light)
- After a gig closes, both sides get a public onchain record: gig, score, payout. No star ratings in v1 — the record itself is the reputation.

## 5. Architecture

```
Frontend (Next.js + Tailwind, wagmi / viem, WalletConnect)
  |
  |  create gig, accept, deliver, view verdict
  v
SafeGig Escrow Contract (Solidity, X Layer)
  - holds funds, state machine, payout, dispute window, timeout
  |
  |  reads signed AI score, calls / references payout circuit
  v
TapeOut Payout Circuit (FabX / tapeout.net)
  - NAND / LATCH netlist, checklist bits in -> payout % out
  - circuit ID + contract address recorded in submission
  |
AI Verifier Service (off-chain, TapeAPI pattern)
  - reads checklist + delivery, returns signed verdict
  - MCP / API, signed envelope (TAPI-21)
  |
Storage (optional in v1)
  - gig metadata + delivery links onchain (events + gig record)
  - files via TapeRelay / DeWEB if needed; otherwise plain links in v1
```

### What runs where — and why
- **Money logic onchain:** escrow, payout, timeout. Never offchain.
- **AI judgement offchain:** AI is not deterministic, it cannot be a NAND circuit. It produces a signed verdict; the chain trusts the signature, not the AI's mood.
- **Payout math onchain / in circuit:** deterministic, re-checkable by anyone. This is the part the hackathon FAQ allows to be split: "interfaces / computation / other features may run outside circuits — explain which features use circuits and which do not."

## 6. Smart contract spec — SafeGigEscrow.sol

**Chain:** X Layer mainnet chain ID 196, RPC https://rpc.xlayer.tech. Testnet chain ID 1952, RPC https://testrpc.xlayer.tech/terigon. EVM-equivalent, deploy with Hardhat or Foundry, same as Ethereum.
**Token (v1):** demo USDC on testnet first, like ViperX did. Confirm the USDT / USDC address on X Layer before any mainnet demo. Never use real user funds for the hackathon demo.
**Gas token:** OKB.

### State machine
`Created → Funded → Accepted → Delivered → Verified → Paid / PartiallyPaid / Refunded`
`Delivered → Disputed → Verified (final)`
`Funded → Cancelled (before accept, client only)`
`Any funded state → Timeout release (after deadline + grace)`

### Functions
- `createGig(checklistHash, price, deadline, worker)` — client, stores gig, emits `GigCreated`
- `fundGig(gigId)` — client deposits full price (ERC-20 transferFrom, or native in v0 test). Emits `GigFunded`
- `acceptGig(gigId)` — worker accepts. Emits `GigAccepted`
- `submitDelivery(gigId, deliveryHash, deliveryURI)` — worker only, before deadline. Emits `DeliverySubmitted`
- `submitVerdict(gigId, scoreBps, itemResultsHash, signature)` — verifier only (authorised signer address). Score in basis points, 0–10000. Emits `VerdictSubmitted`
- `release(gigId)` — anyone, after verdict + dispute window (24h) has passed, or after client approves early. Pays worker `price * score / 10000`, refunds client the rest.
- `dispute(gigId, itemIndex, reasonHash)` — client or worker, within 24h of verdict, naming specific items. Emits `DisputeRaised`
- `submitFinalVerdict(gigId, scoreBps, itemResultsHash, signature)` — verifier only, after dispute. Final.
- `timeoutRelease(gigId)` — anyone, after deadline + grace (48h) with no delivery → refund client; or after verdict + dispute window with no dispute → release by score.
- `cancelGig(gigId)` — client only, before worker accepts. Refund.

### Events (for the frontend + judges to read onchain)
`GigCreated, GigFunded, GigAccepted, DeliverySubmitted, VerdictSubmitted, DisputeRaised, GigPaid, GigRefunded`

### Security — non-negotiable, even in 8 days
- Checks-effects-interactions, reentrancy guard on all payout functions.
- Only the authorised verifier address can submit a verdict.
- Verdict signature must match the gig ID + delivery hash + score, so a verdict cannot be replayed to another gig.
- No admin can move funds except by the payout / refund rules above.
- Test with demo funds only. No audit is expected in 8 days — say that honestly in the submission, and show the test suite instead.

## 7. AI verifier spec

**Input:** gig checklist (8 items max, plain language), delivery link / file, deadline.
**Output (JSON, signed):**
```json
{
  "gigId": "…",
  "deliveryHash": "…",
  "items": [
    {"item": 1, "pass": true, "evidence": "Video is 32s, 1080p, captions visible at 0:04"},
    {"item": 2, "pass": false, "evidence": "No SVG file in the delivery link"}
  ],
  "scoreBps": 7500,
  "summary": "6 of 8 items done. Missing: SVG logo, source file."
}
```
**Rules for the verifier prompt:**
- Check only what is in the checklist. Do not invent new requirements.
- Evidence must quote / point to the delivery, not guess.
- If a delivery cannot be opened / read, mark those items as "cannot verify" and score them as fail, with that reason stated.
- Never decide on taste, style, or "I liked it". Only: was the item delivered, yes or no.
- Output the JSON above, nothing else, then sign it.

**Implementation (v1, simplest that works):**
- A small API service in the same repo (Node / TypeScript), calling a frontier model with the prompt above.
- It signs the JSON with a dedicated verifier key, returns the envelope. The contract checks the signer.
- TapeAPI pattern to follow: service identity tied to a TapeOut circuit container, manifest, signed envelope (TAPI-21). Use `@tapeapi/sdk` if time allows; if not, implement the same shape (signed JSON + onchain signer check) and note TapeAPI as the target integration.
- MCP: expose the verifier as an MCP tool so Claude / Cursor can call it, as TapeAPI docs describe.

## 8. TapeOut circuit spec — payout circuit

**Goal:** a small, deterministic circuit the judges can inspect, that turns checklist bits into a payout %.
**Design (v1):**
- Inputs: 8 bits, one per checklist item (1 = pass, 0 = fail).
- Output: payout % in basis points, 0–10000. In v1, equal weight per item: `payout = (count of 1 bits / 8) * 10000`. A more advanced version weights items, but equal weight is honest, explainable, and tape-out-able in days.
- Build it on FabX / tapeout.net canvas from NAND + LATCH, verify all 256 input combinations (8 bits = 256 cases) before taping out, like ViperX verified all 65,536 inputs for its risk circuits.
- Record: circuit ID, processor, contract address, and the verification table. Put all three in the submission form.
- **Fallback, if the circuit takes too long:** the escrow contract computes the same payout from the signed score, and the gig records + onchain data still satisfy the hackathon's "use TapeOut circuits, contracts, or onchain data" rule. Do not let the circuit block the demo. Ship the escrow first, add the circuit second.

## 9. Frontend spec (v1 — keep it small)

**Pages (3 only):**
1. **Browse / Create gig** — list open gigs, create form (title, price, deadline, checklist editor with 8 rows).
2. **Gig detail** — status timeline, checklist with pass/fail, delivery link, AI verdict with per-item evidence, payout breakdown, dispute button.
3. **My gigs** — gigs I created / accepted, with status.

**Wallet:** WalletConnect / wagmi, X Layer testnet (1952) first, mainnet (196) for the final demo. Show the locked funds balance on the gig page — that is the trust moment.
**Hosting:** normal web host (Vercel) for the submission URL. Optional: also publish the frontend to DeWEB via TapeCode / TapeDeck, so it has an onchain name. Only if time remains on Day 6–7.

## 10. 8-day timeline

| Day | Date | Focus | Done when… |
|---|---|---|---|
| 1 | Sat 29 Nov | Setup + contract skeleton | Repo, Hardhat/Foundry, X Layer testnet configured, `SafeGigEscrow.sol` skeleton compiles, gig state machine written |
| 2 | Sun 30 Nov | Contract + tests | `fund / accept / deliver / verdict / release / dispute / timeout` all implemented, unit tests pass for happy path, partial, zero, dispute, timeout |
| 3 | Mon 1 Dec | Frontend core | Create gig + gig detail pages work, wallet connects on X Layer testnet, gig list reads onchain events |
| 4 | Tue 2 Dec | AI verifier | Verifier API returns signed JSON for a test gig, contract accepts the signature, payout matches the score |
| 5 | Wed 3 Dec | TapeOut circuit | Payout circuit built on FabX, all 256 inputs verified, circuit ID + address recorded, escrow references it (or fallback documented) |
| 6 | Thu 4 Dec | End-to-end | One full demo gig, start to finish, on testnet: create → fund → accept → deliver → AI check → partial pay → both sides see the breakdown. Fix every bug found. |
| 7 | Fri 5 Dec | Polish + video | Mainnet demo (demo funds only), frontend polish, record 3-minute demo video, draft submission text |
| 8 | Sat 6 – Sun 7 Dec | Submit | Final check, submit via the Google Form before **7 Dec, 23:59 UTC**. Do not leave it to the last hour. |

**Daily rule:** ship something working every day. If a piece slips, cut scope, not the deadline. The circuit is the first thing to cut to fallback; the escrow + AI verifier are never cut.

## 11. Claude Code — how to run this plan

Give Claude Code this file as the brief, then work in this order:
1. `Set up the repo: Hardhat (or Foundry) + Next.js + TypeScript, X Layer testnet (1952) in the config.`
2. `Build SafeGigEscrow.sol exactly to Section 6, with tests for every state transition.`
3. `Build the 3 frontend pages in Section 9, reading gigs from onchain events.`
4. `Build the AI verifier API in Section 7, with a test gig.`
5. `Help me tape out the payout circuit in Section 8, and wire the circuit ID into the contract + frontend.`
6. `Run the full end-to-end demo in Section 10, Day 6, and list every bug.`

Keep all contract addresses, circuit IDs, and test transactions in a `DEPLOYMENTS.md` file in the repo — the submission form asks for them.

## 12. Demo video — 3 minutes max (outline)

- 0:00–0:20 — Problem: "You did the work, the payer won't pay. Or you paid, the worker vanished."
- 0:20–0:50 — Create a gig, agree the checklist, client locks $50 in the contract — show the locked balance onchain.
- 0:50–1:40 — Worker delivers, AI checks the checklist item by item, score 75% — show the per-item evidence.
- 1:40–2:20 — Payout: $37.50 to worker, $12.50 back to client, both see why. Show the onchain transaction.
- 2:20–3:00 — Why TapeOut: escrow contract address, payout circuit ID, signed AI verdict. Close with the hook: "The money was there before the work started. The AI checked what was agreed. Both sides went home happy."

## 13. Submission package (checklist)

- [ ] Public URL (Vercel, and DeWEB link if done)
- [ ] Contract address(es) on X Layer, with explorer link
- [ ] Circuit ID(s) + processor, with link
- [ ] Project description: product, target users + how to reach them, problem solved, how it uses TapeOut
- [ ] Demo video, max 3 minutes
- [ ] GitHub repo link (public)
- [ ] Self-custodial wallet ready for prizes, KYC / AML note understood
- [ ] Deadline confirmed (provisional on the page — re-check the OKX page on Day 7)

## 14. Risks — and the mitigation

| Risk | Mitigation |
|---|---|
| AI verifier is subjective / wrong | Checklist-only prompt, per-item evidence, dispute + re-check of disputed items only, final verdict is still explainable |
| Smart contract bug, no audit in 8 days | Reentrancy guard, verifier-only verdicts, replay protection, full test suite, demo funds only, say "unaudited" honestly in submission |
| TapeOut circuit takes too long | Fallback: contract computes payout from signed score; circuit is a bonus, not a blocker. Ship escrow first. |
| X Layer testnet / RPC issues | Use the official RPCs (mainnet https://rpc.xlayer.tech, testnet https://testrpc.xlayer.tech/terigon), keep a second RPC as backup |
| Scope creep (milestones, ratings, chat) | V1 is one gig, one delivery, one verdict. Everything else is "after the hackathon". |

## 15. Key facts to not get wrong

- **No ready-made TapeOut escrow exists.** TapeAPI docs: "TapeAPIEscrow, ServiceDirectory | not deployed", paid-call escrow not deployed, no third-party audit. Bounded-agent escrow: not audited, not deployed, local/test only. TAP escrow drafts are in review, not adopted.
- **X Layer:** chain 196 mainnet, 1952 testnet, OKB gas, EVM-equivalent.
- **TapeAPI:** signed service layer, v3.0.0 (6 Nov 2026), free tier live, MCP at https://api.tapeapi.fun/mcp, SDK @tapeapi/sdk, GitHub BruceLanLan/tapeapi.
- **TapeCode.ai:** TapeOut's official AI app builder, needs wallet + BEM, +50% compute-credit bonus during the accelerator through end 2026. Alternative to Claude Code, not required.
- **ViperX pattern:** normal vault/router on X Layer + TapeOut risk circuits gating trades, verified against all inputs. Copy the pattern, not the code.
- **Hackathon rule:** build within TapeOut, use TapeOut circuits, contracts, or onchain data, provide contract addresses / circuit IDs / links. Interfaces / computation may run outside circuits, if you explain which parts do.

---

*Built for Nimi, 29 Nov 2026. Next step: start the Claude Code scaffold from Section 11, Day 1.*
