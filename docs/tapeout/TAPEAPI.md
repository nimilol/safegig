# AI verifier — signed receipt

- Verifier output (JSON, signed by the verifier key):
  gigId, deliveryHash, items[] {item, pass, evidence},
  scoreBps (0-10000), summary
- Rules: check only what is in the checklist. Evidence must
  point to the delivery, not guess. If a delivery cannot be
  opened, mark those items "cannot verify" and score them fail,
  with that reason stated. Never judge taste or style.
- TapeAPI pattern: service identity tied to a TapeOut circuit
  container, signed envelope (TAPI-21), MCP at
  https://api.tapeapi.fun/mcp, SDK @tapeapi/sdk.
- v1 shortcut (allowed): implement the same shape — signed JSON
  + onchain signer check — and note TapeAPI as the target
  integration. Do not claim a TapeAPI integration you did not build.
