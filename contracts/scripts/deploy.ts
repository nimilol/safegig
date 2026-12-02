// Deploys DemoUSD (testnet only) + SafeGigEscrow, then gives the verifier / demo wallets a
// little gas OKB. Writes deployments/<chainId>.json and exports ABIs to docs/tapeout/abis/.
// Usage: npx hardhat run scripts/deploy.ts --network xlayerTestnet   (or --network localhost)
import hre from "hardhat";
import fs from "fs";
import path from "path";
import { parseEther, formatEther } from "viem";
import { privateKeyToAccount } from "viem/accounts";

const root = path.resolve(__dirname, "../..");

async function main() {
  const publicClient = await hre.viem.getPublicClient();
  const [deployer] = await hre.viem.getWalletClients();
  const chainId = await publicClient.getChainId();
  if (chainId === 196) throw new Error("Refusing to deploy DemoUSD to mainnet. Use a real stablecoin address for mainnet.");

  const verifierKey = process.env.VERIFIER_KEY as `0x${string}`;
  if (!verifierKey) throw new Error("VERIFIER_KEY missing in .env (run node scripts/keygen.mjs)");
  const verifier = privateKeyToAccount(verifierKey).address;

  const bal = await publicClient.getBalance({ address: deployer.account.address });
  console.log(`chain ${chainId} deployer ${deployer.account.address} balance ${formatEther(bal)} OKB`);
  if (bal === 0n) throw new Error("Deployer has 0 OKB. Fund it from the X Layer testnet faucet first.");

  const startBlock = await publicClient.getBlockNumber();
  // REUSE_TOKEN=0x… keeps an existing DemoUSD (wallets keep their demo balances); otherwise deploy a new one.
  const reuse = process.env.REUSE_TOKEN as `0x${string}` | undefined;
  const token = reuse ? { address: reuse } : await hre.viem.deployContract("DemoUSD");
  const escrow = await hre.viem.deployContract("SafeGigEscrow", [token.address, verifier]);
  console.log("DemoUSD       ", token.address);
  console.log("SafeGigEscrow ", escrow.address);

  // Gas top-ups for the verifier relayer + demo wallets (testnet / local only).
  const share = bal / 20n > parseEther("0.05") ? parseEther("0.05") : bal / 20n;
  for (const k of ["VERIFIER_KEY", "DEMO_CLIENT_KEY", "DEMO_WORKER_KEY"]) {
    const key = process.env[k] as `0x${string}` | undefined;
    if (!key) continue;
    const to = privateKeyToAccount(key).address;
    if ((await publicClient.getBalance({ address: to })) >= share) continue;
    const hash = await deployer.sendTransaction({ to, value: share });
    await publicClient.waitForTransactionReceipt({ hash });
    console.log(`sent ${formatEther(share)} OKB gas to ${k.replace("_KEY", "")} ${to}`);
  }

  const out = {
    chainId,
    escrow: escrow.address,
    token: token.address,
    verifier,
    deployer: deployer.account.address,
    deployBlock: Number(startBlock),
    deployedAt: new Date().toISOString(),
  };
  fs.mkdirSync(path.join(root, "deployments"), { recursive: true });
  fs.writeFileSync(path.join(root, "deployments", `${chainId}.json`), JSON.stringify(out, null, 2));

  for (const name of ["SafeGigEscrow", "DemoUSD"]) {
    const art = await hre.artifacts.readArtifact(name);
    fs.writeFileSync(path.join(root, "docs/tapeout/abis", `${name}.json`), JSON.stringify(art.abi, null, 2));
  }
  console.log(JSON.stringify(out, null, 2));
}

main().catch((e) => { console.error(e); process.exit(1); });
