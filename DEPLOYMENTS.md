# Deployments

Machine-readable: `deployments/<chainId>.json` (written by `contracts/scripts/deploy.ts`) and `deployments/e2e-<chainId>.json`
(written by `scripts/e2e-demo.ts`, with every transaction hash). Explorer: https://www.okx.com/web3/explorer/xlayer-test

## X Layer testnet (1952)
- SafeGigEscrow: [0x6c5380d81cabb8cecc4a42aee987307c0a2e8dd4](https://www.okx.com/web3/explorer/xlayer-test/address/0x6c5380d81cabb8cecc4a42aee987307c0a2e8dd4) (block 47605228) — rule: complete job, complete pay
- DemoUSD: [0x816c46844694f326a5f60d731e64b5c1baf9009a](https://www.okx.com/web3/explorer/xlayer-test/address/0x816c46844694f326a5f60d731e64b5c1baf9009a)
- Public app: https://safegig-nimilols-projects.vercel.app
- Superseded: 0x0e50e26e15cef93279bb4db2eabb5f58a8882cb2 (partial-pay rule), 0xf646ca033f75fce454af824d093292823cdd927c (first deploy)

### Demo gig #1 — video (X link refused → 20 s rejected → 31 s paid 100%)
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

### Demo gig #2 — landing page (6/8 rejected → 8/8 paid 100%)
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
- Verifier signer: 0xD1aD181910052F90aFfbD0DBDc7F24F405fE604e
- Deployer (testnet-only throwaway): 0x51981B34B8Ea1246A276334ee490cafB5C1c0C0f

## Onchain calls SafeGig makes (all on our own contract, ABI in docs/tapeout/abis/)
| Call | Who | Proof link format |
|---|---|---|
| DemoUSD.approve / mint | client | …/tx/<hash> |
| SafeGigEscrow.createGig(checklistHash, itemCount, price, deadline, worker, metadata) | client | …/tx/<hash> (GigCreated + GigMetadata) |
| fundGig(gigId) | client | …/tx/<hash> (GigFunded) |
| acceptGig(gigId) | worker | …/tx/<hash> |
| submitDelivery(gigId, deliveryHash, deliveryURI) | worker | …/tx/<hash> |
| submitVerdict(gigId, scoreBps, passMask, itemResultsHash, signature, report) | relayed by the verifier | …/tx/<hash> (VerdictSubmitted with report) |
| approveRelease / release / timeoutRelease | client / anyone | …/tx/<hash> (GigPaid / GigRefunded) |
| dispute(gigId, itemIndex, reasonHash) → submitFinalVerdict(...) | party → verifier | …/tx/<hash> |
