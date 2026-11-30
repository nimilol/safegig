// Generates fresh TESTNET-ONLY throwaway keys into ../.env (gitignored).
// Prints public addresses only. Never reuse these keys on mainnet with real funds.
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import fs from "node:fs";
const envPath = new URL("../.env", import.meta.url);
let env = fs.existsSync(envPath) ? fs.readFileSync(envPath, "utf8") : fs.readFileSync(new URL("../.env.example", import.meta.url), "utf8");
for (const name of ["DEPLOYER_KEY", "VERIFIER_KEY", "DEMO_CLIENT_KEY", "DEMO_WORKER_KEY"]) {
  const re = new RegExp(`^${name}=(.*)$`, "m");
  const cur = env.match(re)?.[1]?.trim();
  const key = cur && cur.startsWith("0x") ? cur : generatePrivateKey();
  env = re.test(env) ? env.replace(re, `${name}=${key}`) : env + `\n${name}=${key}`;
  console.log(`${name.replace("_KEY", "").padEnd(12)} ${privateKeyToAccount(key).address}`);
}
fs.writeFileSync(envPath, env, { mode: 0o600 });
