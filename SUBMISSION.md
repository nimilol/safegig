# SafeGig — X Layer TapeOut Accelerate submission (draft)

Form: https://forms.gle/EoDNbxQ65dev1wFd9 · Deadline: 7 Dec 2026, 23:59 UTC (**provisional: confirm on the OKX page before submitting**)

## One line
SafeGig is escrow for creators and freelancers paid in crypto. The money is locked before the work starts, an AI checks the delivery
against the checklist both sides agreed, and the contract pays by the rule: full, partial or refund.

## Problem
A creator does the work and the payer refuses to pay. Or a payer locks money and the worker delivers nothing. Both sides lose trust,
so small gigs stall on "send first, I go pay you after". Most escrows are all-or-nothing, so half-done work becomes a fight.

## Product
1. The client creates a gig with a checklist of up to 8 checkable items, stored onchain. No checklist, no gig.
2. The client locks the full price in SafeGigEscrow on X Layer. The worker sees the locked balance before starting.
3. The worker delivers a link. It is hashed and stored onchain.
4. The AI verifier checks only the agreed checklist: per item pass/fail, with one line of evidence. It signs the verdict (EIP-712).
5. The contract pays `price × score ÷ 10000` to the worker and the rest to the client. 6 of 8 items = 75/25.
6. Either side can dispute one named item within 24h. The AI re-checks only that item, once. That re-check is final.
7. Timeouts mean nobody can stall forever.

## Target users and how we reach them
- **Who:** freelance designers, video editors, developers and social-media creators, plus the small businesses and individuals who hire
  them. We start in Nigeria and West Africa, where crypto payments for gigs are common and "pay first or work first" is a daily standoff.
- **Reach:** creator communities on X, Telegram and WhatsApp; freelancer groups; and crypto-native clients who already pay in stablecoins.
  The share link for a gig page is itself the onboarding: the worker opens it, sees the locked funds, and accepts.
- **Business:** a small protocol fee on settled gigs (not enabled in the hackathon build).

## How SafeGig uses TapeOut / X Layer: in-circuit vs off-circuit
| Part | Where |
|---|---|
| Escrow, state machine, dispute window, timeouts | Onchain: our own SafeGigEscrow on X Layer |
| Payout split from checklist bits | Onchain in SafeGigEscrow, and the same rule as a TapeOut NAND/LATCH circuit (236 NAND, verified on all 256 inputs). Taped out as **circuit 5.2.461** (CircuitWill #461, X Layer mainnet). The escrow computes the same rule itself; it doesn't call the circuit |
| Verdict authenticity (signer + gig + delivery + score + report hash) | Onchain EIP-712 check |
| Gig records: checklist, delivery, verdict report with evidence, payouts | Onchain events on X Layer |
| AI judgement | Off-circuit (not deterministic). It only produces a signed score |
| Frontend | Off-circuit (Vercel) |

Honesty notes:
- The signed verdict follows the TapeAPI TAPI-21 *pattern*. It is not a TapeAPI integration.
- TapeAPIEscrow / ServiceDirectory are not deployed and aren't used.
- Contracts are unaudited, and the testnet uses demo funds.

## Links (fill from PROOF.md)
- Public URL: https://safegig-nimilols-projects.vercel.app
- SafeGigEscrow (X Layer testnet 1952): 0x0e50e26e15cef93279bb4db2eabb5f58a8882cb2 — https://www.okx.com/web3/explorer/xlayer-test/address/0x0e50e26e15cef93279bb4db2eabb5f58a8882cb2
- Demo gig #4 (75%): https://safegig-nimilols-projects.vercel.app/gig/4 — all transactions listed in PROOF.md / DEPLOYMENTS.md
- Payout circuit: **5.2.461** on processor 0x099004aaf7142fb7ad849c4714cf943583bca773 (X Layer mainnet) — tape-out tx https://www.oklink.com/xlayer/tx/0xa171baf493e8e89a2ffa458d7fb09d6f3351b25cf596169b64079efa8e6744fc
- GitHub: github.com/nimilol/safegig (make it public)
- Demo video: **TO FILL**

## 3-minute demo script
**0:00–0:30 · Problem.** "You finished the video. The client says 'I'll pay later'. Or you paid upfront and the editor vanished.
Small gigs die on trust. SafeGig fixes that with one rule: the AI checks what was agreed, not what the payer feels like afterwards."

**0:30–1:00 · Solution.** Show the home page. "The client writes a checklist — up to 8 checkable items — and locks the full
payment in a contract on X Layer before work starts. On delivery, an AI checks each item and signs its verdict. The contract
pays by the rule: full, partial, or refund."

**1:00–2:30 · Live flow (90s).**
- Client: create the "Landing page for Mama Tee's Bakery" gig with 8 items and lock 100 dUSD. Open the gig page and point at the
  **"100 dUSD locked"** card and the contract link: *this is the trust moment.*
- Worker: accept, submit the delivery link.
- Click **Run AI verification**. The checklist fills in item by item: 6 green with quoted evidence, 2 red (no Instagram link, no
  opening hours). Score 75%.
- Client clicks **Accept verdict & pay out**. The payout bar shows **75 dUSD to the worker, 25 dUSD back to the client**. Open the
  transaction on the OKX explorer. Switch to the worker's view: they see the same breakdown.
- (Optional, 10s) Show the dispute box: you can only dispute by naming an item, and the re-check is final.

**2:30–3:00 · TapeOut proof on screen.** Show PROOF.md and the explorer:
- the SafeGigEscrow address
- the verdict transaction with the signed report onchain ("matches the report onchain ✓")
- the payout circuit: `circuit/verification-table.csv`, 256/256, plus circuit 5.2.461 on OKLink

Close: "The money was there before the work started. The AI checked what was agreed. Both sides went home with what was fair."
