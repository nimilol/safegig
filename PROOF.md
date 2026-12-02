# SafeGig — submission proof

Everything here is real and can be checked. Items marked **TO FILL** don't exist yet. Nothing is invented to fill a gap.

| Item | Value | Status |
|---|---|---|
| Public URL | https://safegig-nimilols-projects.vercel.app | live: reads real testnet data |
| SafeGigEscrow (X Layer testnet 1952) | [`0x951b3bd1a952de7159cc94428896eaf3d0858442`](https://www.okx.com/web3/explorer/xlayer-test/address/0x951b3bd1a952de7159cc94428896eaf3d0858442) | deployed 2 Dec 2026, block 47772201 ([tx](https://www.okx.com/web3/explorer/xlayer-test/tx/0x1f1e1951e00afc1420ba237c6a2ddcc69d1ae545c0fd91651e41c5835f60fdb2)). Rule: complete job, complete pay, **paid in the verdict tx** |
| DemoUSD (testnet only, no value) | [`0x816c46844694f326a5f60d731e64b5c1baf9009a`](https://www.okx.com/web3/explorer/xlayer-test/address/0x816c46844694f326a5f60d731e64b5c1baf9009a) | deployed |
| Verifier signer address | `0xD1aD181910052F90aFfbD0DBDc7F24F405fE604e` (testnet-only key) | ready |
| Demo gig #1 — video | [https://safegig-nimilols-projects.vercel.app/gig/1](https://safegig-nimilols-projects.vercel.app/gig/1): X link refused, 20 s video rejected (wrong length), 31 s video passed → **100 dUSD to worker in the same verdict transaction** | done, tx links below |
| Payout circuit ID | **5.2.461** on CircuitWill #461, X Layer mainnet — [tape-out tx](https://www.oklink.com/xlayer/tx/0xa171baf493e8e89a2ffa458d7fb09d6f3351b25cf596169b64079efa8e6744fc) | taped out 30 Nov 2026, 236 NAND |
| Processor contract | [`0x099004aaf7142fb7ad849c4714cf943583bca773`](https://www.oklink.com/xlayer/address/0x099004aaf7142fb7ad849c4714cf943583bca773) | CircuitWill #461 |
| GitHub repo | github.com/nimilol/safegig (currently **private**: make it public before submitting) | action for owner |
| Demo video (max 3 min) | **TO FILL** | script in SUBMISSION.md |
| SafeGigEscrow mainnet (196) | not deployed (optional, demo funds only) | — |

## Rule: complete job, complete pay (changed 30 Nov 2026 after a real test)
The owner tested the live site with a video gig delivered as an **X link**. The old verifier could not watch the video (X blocks
automated access), passed one item from the post's URL/handle alone, and the old contract paid **50%** for work nobody had seen.
That is the failure SafeGig exists to prevent, so the rule changed:
- The worker is paid **only when the AI has seen the work and every checklist item passes**. No half payments.
- An incomplete or unviewable delivery is **rejected onchain** (nothing moves, the AI's report says what to fix) and the gig
  **reopens** — open gigs go back to the public so anyone, including the same worker, can take it.
- The AI **watches videos** up to **200 MB** (Gemini; ≤18 MB inline, larger via Gemini's File API; from Google Drive or a direct .mp4) and measures video length from the file:
  a "30-second video" passes at 27–34.5 s. X, Instagram, TikTok, Facebook and YouTube links are refused with re-upload instructions.

## Instant payout (changed 2 Dec 2026 after a real test)
The owner ran a gig on the live site: a deliberately wrong video was rejected, then the correct video verified 3/3. The page then
showed a 24h dispute box, a dispute got raised on an item that had passed, and the 250 dUSD only released after a "final re-check"
(old contract 0x6c53…8dd4, gig #8: it did end Paid, score 10000). A step that adds nothing once the AI has seen the work and every
agreed item passed. So: **a complete verdict now pays the worker 100% inside `submitVerdict`**. The dispute window, final re-check,
client approval and release functions were removed. An incomplete verdict still pays nothing and reopens the gig.

## Demo gig #1 (video) on X Layer testnet — every step onchain
Deliveries: (1) an X link → refused, (2) a 20 s video → rejected for length, (3) a 31 s video → complete, paid 100% **in the verdict tx**
(its receipt holds `GigPaid`: 100 dUSD to the worker, 0 to the client; escrow balance afterwards 0). Record: `deployments/e2e-1952-video.json`.

| Step | Transaction |
|---|---|
| approve | [0xf6f52437…](https://www.okx.com/web3/explorer/xlayer-test/tx/0xf6f52437f789c9243f85a0892118bd2e80ce96f9e706a4375e0888e3626e9449) |
| createGig | [0x897b3cd0…](https://www.okx.com/web3/explorer/xlayer-test/tx/0x897b3cd0231a2f79013da2f69ca0203d8a014946c0a0d025ca3b8e22b8d7c5bf) |
| fundGig | [0x717de9ea…](https://www.okx.com/web3/explorer/xlayer-test/tx/0x717de9ea350489e3644129202067f561b314d2aec6980d897dc9cb1a6d9ff46b) |
| acceptGig | [0x4aba2b1c…](https://www.okx.com/web3/explorer/xlayer-test/tx/0x4aba2b1c482810dfdb4646a8296377971d52607a0644df600d163e3cda88ba27) |
| submitDelivery #1 (x.com link) | [0x959f977f…](https://www.okx.com/web3/explorer/xlayer-test/tx/0x959f977fcd7f53d6804b5d9a49fc1d5064158fa5ee67753020e6271b5054ee5a) |
| submitVerdict #1 (rejected: X link can't be watched) | [0xfa9713f7…](https://www.okx.com/web3/explorer/xlayer-test/tx/0xfa9713f7831b53fb1fa290c3ca56c91074da5d6c164793371761c7bca37a2dcb) |
| submitDelivery #2 (20 s video) | [0x0b887534…](https://www.okx.com/web3/explorer/xlayer-test/tx/0x0b887534a8953c082a29ad9c8b26bf3952c9d2ec1505791d61ef8215a7afc144) |
| submitVerdict #2 (rejected) | [0x6597e89e…](https://www.okx.com/web3/explorer/xlayer-test/tx/0x6597e89e596f6a7c8eb29e7f96f5a97b3a7377213d7ff6068b08d35dc50eab06) |
| submitDelivery #3 | [0x48c71e83…](https://www.okx.com/web3/explorer/xlayer-test/tx/0x48c71e83bf81ded1f5ac6beb263aa1a38e1a2cdc022856bd9b0675634374d8a1) |
| submitVerdict #3 (complete, paid in this tx) | [0xf794a0b9…](https://www.okx.com/web3/explorer/xlayer-test/tx/0xf794a0b9e9e089e72f7f35a172e2a47e99707f090c345dbf1566e82158c9c176) |

| Step | Transaction |
|---|---|
| mint demo dUSD | [0xb8cc16ef…](https://www.okx.com/web3/explorer/xlayer-test/tx/0xb8cc16efadff5b8227a002138fe8faf9e74635ce9543fe0cef7f9d8278ca5d8d) |
| approve | [0xb2016b60…](https://www.okx.com/web3/explorer/xlayer-test/tx/0xb2016b600db7249aaa85d62d2c5547d240ff31f6060e7437568887b0571c1428) |
| createGig | [0xb044bfe0…](https://www.okx.com/web3/explorer/xlayer-test/tx/0xb044bfe0216c938c94449ae59a510a8b2a9db10c55109c010e684a71d7f3e484) |
| fundGig | [0xbc3a96d0…](https://www.okx.com/web3/explorer/xlayer-test/tx/0xbc3a96d095812346c588e0a52f7c7a1c1c73e4e56950bbac6ea15a954e00f0e2) |
| acceptGig | [0x121c1246…](https://www.okx.com/web3/explorer/xlayer-test/tx/0x121c1246dd2428ca1bedd0df799b3f41e6370565c60ee083a0917a05ef75dc81) |
| submitDelivery #1 | [0x299dd18a…](https://www.okx.com/web3/explorer/xlayer-test/tx/0x299dd18abe00f3f0d2cad87f86f24f17a36eb93d5792b0d73b7c5fad039ea563) |
| submitVerdict #1 (rejected) | [0xe56f1807…](https://www.okx.com/web3/explorer/xlayer-test/tx/0xe56f180767a24568c8aecccde3e3976df50da60b19c6b4fff60a82507894430b) |
| submitDelivery #2 | [0xc12617c6…](https://www.okx.com/web3/explorer/xlayer-test/tx/0xc12617c63e29a8aff87b10b6920077674e96daa32de513de85f7ab89302023b0) |
| submitVerdict #2 (rejected) | [0xac7517d3…](https://www.okx.com/web3/explorer/xlayer-test/tx/0xac7517d3e9ee767122e6bfb70cf9ad631e85106c49e5d52c433574ec63b110db) |
| submitDelivery #3 | [0xb4586594…](https://www.okx.com/web3/explorer/xlayer-test/tx/0xb4586594a41dcb82f94a3a16f7a3dee123f363151f2604231398090529a958fb) |
| submitVerdict #3 (complete) | [0x62498930…](https://www.okx.com/web3/explorer/xlayer-test/tx/0x6249893034cd9a7dc492749486d91d0e245086b80b84254fe7283bee278f5f8f) |
| approveRelease | [0xde680738…](https://www.okx.com/web3/explorer/xlayer-test/tx/0xde680738d2bc0ead78dc64f370c361ae7cf8800284fd67f60dc3764de0eb15a8) |

## Demo gig #2 (landing page) on X Layer testnet
Deliveries: (1) page with 6 of 8 items → rejected, nothing paid, (2) fixed page with 8 of 8 → paid 100%.
| Step | Transaction |
|---|---|
| approve | [0x53bcacab…](https://www.okx.com/web3/explorer/xlayer-test/tx/0x53bcacab374b10a7e6fa207c6119d64d50b6c4b1a6c882075065abe8fa2ab130) |
| createGig | [0x3db8383d…](https://www.okx.com/web3/explorer/xlayer-test/tx/0x3db8383ddcf662b9bdd8b96e4898555979cffa21af8205c5038bfb9e0e18c7b6) |
| fundGig | [0xb9587dd9…](https://www.okx.com/web3/explorer/xlayer-test/tx/0xb9587dd92004f9fb58f7c99b382113b005f5bc557bc7aa47ac49cc4763f8f0c9) |
| acceptGig | [0x6309c926…](https://www.okx.com/web3/explorer/xlayer-test/tx/0x6309c926c99ae1befdb8542f403de679640eab5bb9ba7afdc88790d3b1c19aa3) |
| submitDelivery #1 | [0x4c9cc47e…](https://www.okx.com/web3/explorer/xlayer-test/tx/0x4c9cc47e2bbe6b2b3a0577c2e938038f611c712341f42ba6c615589a222219e1) |
| submitVerdict #1 (rejected) | [0x20567265…](https://www.okx.com/web3/explorer/xlayer-test/tx/0x2056726517fe0d3c44e05d5b615f60688cdec36894f61239b681c9add03f260c) |
| submitDelivery #2 | [0xccb0e9f9…](https://www.okx.com/web3/explorer/xlayer-test/tx/0xccb0e9f9d2877a7481e0a090792a952890486526d9a566626c5b8ce001842af0) |
| submitVerdict #2 (complete) | [0x421e9068…](https://www.okx.com/web3/explorer/xlayer-test/tx/0x421e9068bfd2b204ff2081db77345f1f9e59d285b39f10f927004281775a7d50) |
| approveRelease | [0x3f1f7125…](https://www.okx.com/web3/explorer/xlayer-test/tx/0x3f1f71259dd93fcadb2999ffd813e97bcc5e73971c78413231441aec2ef220e2) |

## Demo gigs #4 and #5 — large video (30.7 MB, Gemini File API) via the live site's verifier
- Gig #4: checklist asked for "a large animated rabbit"; the AI watched the clip and reported "static scene with a tree and hole,
  no large animated rabbit" — correct (the rabbit appears later in that film). Rejected, **nothing paid**.
- Gig #5: checklist matching the clip ("10-second video", "outdoor nature scene with a large tree") → complete, **100 dUSD paid**.
| Step (gig #5) | Transaction |
|---|---|
| approve | [0x2528463e…](https://www.okx.com/web3/explorer/xlayer-test/tx/0x2528463e1a54f678d4b7ed371a486c0aad0d75f5b4392f440f1b77ca887eb164) |
| createGig | [0xa897faac…](https://www.okx.com/web3/explorer/xlayer-test/tx/0xa897faaca3e24d4bffd0196eb9f81f97be2d2013736239e2f568c0f0d80b3ab3) |
| fundGig | [0x9ea0189f…](https://www.okx.com/web3/explorer/xlayer-test/tx/0x9ea0189f267ce5fa9208c76c3f8825e813e101e84ba0fe3824dd8239492ce0b0) |
| acceptGig | [0x2dc4fb56…](https://www.okx.com/web3/explorer/xlayer-test/tx/0x2dc4fb56c7468896716ef784c4feefab686903e71c2451a38409966bc4db14b5) |
| submitDelivery #1 | [0xd6504af9…](https://www.okx.com/web3/explorer/xlayer-test/tx/0xd6504af9ba7b8de1792c7ef40a9f80eadbd93c0b090af9b451d972310b0dfb18) |
| submitVerdict #1 (complete) | [0xb2b3fee1…](https://www.okx.com/web3/explorer/xlayer-test/tx/0xb2b3fee13d7d36c6bb1cf24371a39273126f00965887f5dd01965d970f8cd5a7) |
| approveRelease | [0xeed69d83…](https://www.okx.com/web3/explorer/xlayer-test/tx/0xeed69d836bd6571901d00672934a4f492a2f0e1d447f045a081a242a75e3a6e9) |

Each verdict report (per-item evidence) is stored in the contract (`getReport`) and emitted in `VerdictSubmitted`; rejections emit
`DeliveryRejected`. The signer is `0xD1aD181910052F90aFfbD0DBDc7F24F405fE604e`, the contract's immutable `verifier`.

**Superseded contracts (history only):** `0x6c5380d81cabb8cecc4a42aee987307c0a2e8dd4` (complete-pay rule with a dispute window; its gigs #1 and #2
are the earlier demo runs, gigs #4–#5 the large-video test, gig #8 the owner's test that triggered instant payout), `0xf646…927c` (first deploy) and
`0x0e50e26e15cef93279bb4db2eabb5f58a8882cb2` (partial-payout rule; its gig #4 paid 75/25 and gig #5 is the X-link test that paid 50% and triggered the rule change). Both remain onchain as a record.

## What is already proven (reproducible from the repo)
- **Contract tests:** `npm test` → 19 passing. Covers full pay in the verdict tx (no approval), incomplete delivery rejected with nothing paid (named worker redoes it; open gig reopens to the public), nothing verifiable,
  timeout refund, no-verdict refund, no double payment, dispute functions gone, cancel before accept, replayed verdict (fails), wrong delivery hash (fails),
  wrong signer (fails), score/bit mismatch (fails), tampered report (fails), the reentrancy guard, and the 256-input score table.
- **Circuit:** `npx tsx circuit/build.ts && npx tsx circuit/simulate.ts` → 208 NAND + 14 LATCH, 256/256 inputs correct, latch hold OK.
- **Full flow on a local chain (Hardhat, 30 Nov 2026):**
  - Earlier (partial-pay version): scripted flow and a full UI run with dispute + final re-check. Superseded by the testnet runs above under the new rule.

## TapeOut payout circuit — taped out
- **Circuit 5.2.461** (ERC-721 tokenId 5) on processor CircuitWill #461 [`0x099004aaf7142fb7ad849c4714cf943583bca773`](https://www.oklink.com/xlayer/address/0x099004aaf7142fb7ad849c4714cf943583bca773), X Layer mainnet 196.
- Tape-out tx [`0xa171baf493…`](https://www.oklink.com/xlayer/tx/0xa171baf493e8e89a2ffa458d7fb09d6f3351b25cf596169b64079efa8e6744fc) (block 77279232, success): 236 NAND transistors burned, circuit NFT #5 minted to the designer.
- Transistor purchase tx [`0xc42d2e74a2…`](https://www.oklink.com/xlayer/tx/0xc42d2e74a2d3a681f770274dd308dd5c74364afd88d47d09a60c0d2150c5b31e) (0.01 BEM → 236 NAND).
- What it computes: 8 checklist pass bits → completion in basis points (`items passed × 1250`). Verified on all 256 inputs before tape-out.
  Under the complete-pay rule the contract pays only when this completion value is 10000 (all items passed).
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
  - Rule change after the owner's X-link test: complete job, complete pay; AI watches videos; contract redeployed to 0x6c53…8dd4; demo gigs #1 (video) and #2 (landing) paid 100% after rejected attempts.
  - Large videos: up to 200 MB via Gemini's File API; 30.7 MB test video verified on the live site (gig #5 paid 100%, gig #4 correctly rejected).
- 1 Dec 2026: video-length ranges ("15s - 60s") parsed correctly.
- 2 Dec 2026: instant payout. A complete verdict pays the worker in the same tx; dispute/approve/release removed. Escrow redeployed to
  0x951b…8442 (same DemoUSD). Demo gig #1 re-run on it: X link refused → 20 s rejected → 31 s paid 100 dUSD in the verdict tx.
