import "server-only";
import type { Hex } from "viem";
import { activeChain, DEPLOY_BLOCK, ESCROW_ADDRESS, isConfigured } from "../config";
import type { VerifierEnv } from "./core";

export function verifierEnv(): VerifierEnv {
  const key = process.env.VERIFIER_KEY as Hex | undefined;
  if (!isConfigured) throw new Error("Escrow address not configured");
  if (!key || !/^0x[0-9a-fA-F]{64}$/.test(key)) throw new Error("VERIFIER_KEY not configured on the server");
  return { chain: activeChain, escrow: ESCROW_ADDRESS, verifierKey: key, fromBlock: DEPLOY_BLOCK };
}
