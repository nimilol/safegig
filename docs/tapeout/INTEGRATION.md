# How SafeGig uses TapeOut

## Hard rule (OKX page)
Build within the TapeOut ecosystem and use TapeOut circuits,
contracts, or onchain data on X Layer. Provide the relevant
contract addresses, circuit IDs, or links in the submission.

## Our integration, in order
1. SafeGigEscrow — our own Solidity contract on X Layer.
   Holds funds, enforces the state machine, pays out by score.
2. Payout circuit — a small deterministic TapeOut circuit on
   FabX. 8 checklist bits in, payout % out. Equal weight per
   item in v1. Verify all 256 input combinations before taping out.
3. AI verdict — off-chain, signed. The verifier signs a JSON
   verdict (TapeAPI TAPI-21 pattern: who verified, what request,
   what result). The contract checks the signer, not the AI.
4. Gig records — onchain. Gig creation, funding, delivery,
   verdict and payout are all events / records on X Layer.

## What runs where
- Onchain / in-circuit: escrow, payout split, timeout, dispute window.
- Off-circuit: AI judgement, frontend, delivery file hosting.
  (The FAQ allows this — explain it, as done here.)

## Fallback
If the payout circuit takes too long, the escrow contract
computes the same payout from the signed score. The circuit
is a bonus, not a blocker. Ship the escrow first.
