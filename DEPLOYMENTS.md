# Deployments

Machine-readable: `deployments/<chainId>.json` (written by `contracts/scripts/deploy.ts`) and `deployments/e2e-<chainId>.json`
(written by `scripts/e2e-demo.ts`, with every transaction hash). Explorer: https://www.okx.com/web3/explorer/xlayer-test

## X Layer testnet (1952)
- SafeGigEscrow: [0x0e50e26e15cef93279bb4db2eabb5f58a8882cb2](https://www.okx.com/web3/explorer/xlayer-test/address/0x0e50e26e15cef93279bb4db2eabb5f58a8882cb2) (block 47581170)
- DemoUSD: [0x367a44ffd0983faededce9e3892438644bb4facc](https://www.okx.com/web3/explorer/xlayer-test/address/0x367a44ffd0983faededce9e3892438644bb4facc)
- Public app: https://safegig-nimilols-projects.vercel.app

### Demo gig #4 (75% partial payout)
| Step | Transaction |
|---|---|
| approve | [0xa728ed06…](https://www.okx.com/web3/explorer/xlayer-test/tx/0xa728ed0687574115b861dcf0eae41a92691b95ba3cbc57942011c18f904fd257) |
| createGig | [0x40f30a65…](https://www.okx.com/web3/explorer/xlayer-test/tx/0x40f30a651cc59a6f9d345323d5e75afc117a8f6b6168e9b79cff454fe202e625) |
| fundGig | [0x180d2cef…](https://www.okx.com/web3/explorer/xlayer-test/tx/0x180d2cefade71211bc7e79d024b71ebb59636303d0291a0da259156c688af6a1) |
| acceptGig | [0x9673bd0a…](https://www.okx.com/web3/explorer/xlayer-test/tx/0x9673bd0aa61986a3b5e1b7b4211900602727e668893e510460e5981b5ea612d6) |
| submitDelivery | [0xdfd692f3…](https://www.okx.com/web3/explorer/xlayer-test/tx/0xdfd692f35d4a08429cfa536043d69e3108c88bb04a4d66c01957ebf00ce98b47) |
| submitVerdict | [0xdd5dc9a8…](https://www.okx.com/web3/explorer/xlayer-test/tx/0xdd5dc9a861b1caf7341fbcd669f0495d57b9089c1b6c5572bac68de3c7da8f0c) |
| approveRelease | [0xe889a092…](https://www.okx.com/web3/explorer/xlayer-test/tx/0xe889a092575c59252abb028776c5aa918e2f30f5b9fd41747a44fff8f3af7f2e) |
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
