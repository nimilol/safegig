# Payout circuit — spec

- Inputs: 8 bits, one per checklist item (1 = pass, 0 = fail)
- Output: payout in basis points, 0-10000
- v1 rule: payout = (count of 1 bits / 8) * 10000
  (equal weight per item — honest and explainable)
- Build on: FabX / tapeout.net canvas, NAND + LATCH
- Verify: all 256 input combinations before taping out
- Record here: circuit ID, processor, contract address,
  explorer / TapeKit link, verification table
- Status: [NOT STARTED — TO CONFIRM]
