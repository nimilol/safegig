# Deployments

Machine-readable: `deployments/<chainId>.json` (written by `contracts/scripts/deploy.ts`) and `deployments/e2e-<chainId>.json`
(written by `scripts/e2e-demo.ts`, with every transaction hash). Explorer: https://www.okx.com/web3/explorer/xlayer-test

## X Layer testnet (1952)
- SafeGigEscrow: TO FILL
- DemoUSD: TO FILL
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
