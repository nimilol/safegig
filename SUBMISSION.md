# SafeGig — X Layer TapeOut Accelerate submission (draft)

Form: https://forms.gle/EoDNbxQ65dev1wFd9 · Deadline: 7 Dec 2026, 23:59 UTC (**provisional: confirm on the OKX page before submitting**)

## One line
SafeGig is escrow for creators and freelancers paid in crypto. The money is locked before the work starts, an AI checks the delivery
against the checklist both sides agreed, and the contract pays only for a complete job: no half payments for work nobody saw.

## Problem
A creator does the work and the payer refuses to pay. Or a payer locks money and the worker delivers nothing. Both sides lose trust,
so small gigs stall on "send first, I go pay you after". Most escrows are all-or-nothing, so half-done work becomes a fight.

## Product
1. The client creates a gig with a checklist of up to 8 checkable items, stored onchain. No checklist, no gig.
2. The client locks the full price in SafeGigEscrow on X Layer. The worker sees the locked balance before starting.
3. The worker delivers a link. It is hashed and stored onchain.
4. The AI verifier checks only the agreed checklist: per item pass/fail, with one line of evidence. It signs the verdict (EIP-712).
5. Complete job, complete pay: every item must pass, then the worker gets 100% in the same transaction (no approval, no waiting). Anything missing, or anything the AI can't open
   (e.g. a video posted on X), pays nothing; the AI says what to fix and the job reopens so anyone can deliver it.
   The AI watches videos (Google Drive / .mp4) and checks length with a tolerance (30 s → 27–34.5 s).
6. Timeouts mean nobody can stall forever: no delivery by the deadline, or no verdict in 72h → the client is refunded.

## Target users and how we reach them
- **Who:** freelance designers, video editors, developers and social-media creators, plus the small businesses and individuals who hire
  them. We start in Nigeria and West Africa, where crypto payments for gigs are common and "pay first or work first" is a daily standoff.
- **Reach:** creator communities on X, Telegram and WhatsApp; freelancer groups; and crypto-native clients who already pay in stablecoins.
  The share link for a gig page is itself the onboarding: the worker opens it, sees the locked funds, and accepts.
- **Business:** a small protocol fee on settled gigs (not enabled in the hackathon build).

## How SafeGig uses TapeOut / X Layer: in-circuit vs off-circuit
| Part | Where |
|---|---|
| Escrow, state machine, instant payout, timeouts | Onchain: our own SafeGigEscrow on X Layer |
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
- SafeGigEscrow (X Layer testnet 1952): 0x951b3bd1a952de7159cc94428896eaf3d0858442 — https://www.okx.com/web3/explorer/xlayer-test/address/0x951b3bd1a952de7159cc94428896eaf3d0858442
- Demo gigs: https://safegig-nimilols-projects.vercel.app/gig/1 (video) and https://safegig-nimilols-projects.vercel.app/gig/2 (landing page) — all transactions listed in PROOF.md / DEPLOYMENTS.md
- Payout circuit: **5.2.461** on processor 0x099004aaf7142fb7ad849c4714cf943583bca773 (X Layer mainnet) — tape-out tx https://www.oklink.com/xlayer/tx/0xa171baf493e8e89a2ffa458d7fb09d6f3351b25cf596169b64079efa8e6744fc
- GitHub: github.com/nimilol/safegig (make it public)
- Demo video: **TO FILL**

## 3-minute demo script
**0:00–0:30 · Problem.** "You finished the video. The client says 'I'll pay later'. Or you paid upfront and the editor vanished.
Small gigs die on trust. SafeGig fixes that with one rule: the AI checks what was agreed, not what the payer feels like afterwards."

**0:30–1:00 · Solution.** Show the home page. "The client writes a checklist — up to 8 checkable items — and locks the full
payment in a contract on X Layer before work starts. On delivery, an AI checks each item and signs its verdict. The contract
pays only for a complete job — the AI must see the work, and every item must pass."

**1:00–2:30 · Live flow (90s).**
- Client: create "30-second promo video for SafeGig" with 4 items (30-second video, shows "SafeGig", shows the tagline, dark green
  background) and lock 100 dUSD. Point at the **"100 dUSD locked"** card: *the money is there before the work starts.*
- Worker (second wallet): accept, and first paste an **X link**. Run AI verification: refused, "X blocks automated access, upload to
  Drive or .mp4". **Nothing paid.** The job is open again.
- Worker delivers the **20 s video** (`/demo/safegig-promo-20s.mp4`): the AI watches it, 3 items pass, length fails ("20 s,
  accepted 27–34.5 s"). **Still nothing paid.** Show the red "what to fix" box.
- Worker delivers the **31 s video** (`/demo/safegig-promo-31s.mp4`): all 4 items pass, and the
  **100 dUSD goes to the worker in that same transaction**: nobody clicks "approve", nobody waits. Open the transaction on the OKX explorer.

**2:30–3:00 · TapeOut proof on screen.** Show PROOF.md and the explorer:
- the SafeGigEscrow address
- the verdict transaction with the signed report onchain ("matches the report onchain ✓")
- the payout circuit: `circuit/verification-table.csv`, 256/256, plus circuit 5.2.461 on OKLink

Close: "The money was there before the work started. The AI watched the work and checked what was agreed. Complete job, complete pay."
