# TapeOut addresses — real only, no guesses

## X Layer (verified, OKX docs)
- Mainnet: chain 196, RPC https://rpc.xlayer.tech
- Testnet: chain 1952, RPC https://testrpc.xlayer.tech/terigon
- Gas token: OKB on both

## SafeGig (fill after deploy, with explorer links)
- SafeGigEscrow (testnet 1952): 0x0e50e26e15cef93279bb4db2eabb5f58a8882cb2 — https://www.okx.com/web3/explorer/xlayer-test/address/0x0e50e26e15cef93279bb4db2eabb5f58a8882cb2 — our own contract, deployed 30 Nov 2026 (block 47581170). ABI: docs/tapeout/abis/SafeGigEscrow.json
- DemoUSD (testnet 1952, no value): 0x367a44ffd0983faededce9e3892438644bb4facc — https://www.okx.com/web3/explorer/xlayer-test/address/0x367a44ffd0983faededce9e3892438644bb4facc
- Verifier signer: 0xD1aD181910052F90aFfbD0DBDc7F24F405fE604e
- Superseded first deploy (do not use): escrow 0xf646ca033f75fce454af824d093292823cdd927c
- SafeGigEscrow (mainnet 196): not deployed (needs a confirmed stablecoin address first)
- Payout circuit: [CIRCUIT ID token.processor — TO CONFIRM]
- Processor contract: [ADDRESS — TO CONFIRM]

## TapeOut protocol on X Layer (from the official tapeout.net app config, read 30 Nov 2026 — confirm in Telegram)
- Network: X Layer **mainnet 196** only (no testnet listed). Explorer used by the app: https://www.oklink.com/xlayer
- Processor factory (X Layer): 0x1f09daefa827f02cbb40967cc91b259763760761
- Protocol paper: https://tapeout.net/TapeOut-Protocol.pdf (transistor = ERC-1155 NAND token; tape-out burns them and mints the circuit as ERC-721)
- BEM token (X Layer): 0x60e62Efa9405d6873C5deaBD4E6CC91c25363952 — symbol "BEM" checked onchain 30 Nov 2026; LayerZero 1:1 copy of BNB Chain BEM
- BEM token (BNB Chain, origin): 0x5ce033B2bFCa3Af30b3e8C8457DeaF776A8b695a — main liquidity on PancakeSwap (BEM/USDT, BEM/WBNB) per DexScreener, 30 Nov 2026
- BEM bridge: tapeout.net → "BEM cross-chain" (BNB Chain ⇄ X Layer, ~1–3 min). Tape-out on X Layer charges 0.01 BEM purchase fee + ~0.0013 OKB.
- No ABI recorded here. SafeGig does not call these contracts; the user tapes out through the tapeout.net canvas.

## TapeAPI (verified, tapeapi.fun docs, v3.0.0)
- Public API: https://api.tapeapi.fun
- MCP: https://api.tapeapi.fun/mcp
- SDK: @tapeapi/sdk — GitHub: BruceLanLan/tapeapi
- TapeAPIEscrow: NOT DEPLOYED — do not call
- ServiceDirectory: NOT DEPLOYED — do not call

## To confirm in the TapeOut Telegram before locking scope
- Recommended processor / circuit for a payout circuit on X Layer
- Whether submission contracts should be on mainnet (196) or testnet (1952)
- DeWEB publish route + how to get a TapeKit link
- Whether the 7 Dec 2026, 23:59 UTC deadline is final
