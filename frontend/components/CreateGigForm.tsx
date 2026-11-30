"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { isAddress, keccak256, parseEventLogs, toHex, zeroAddress, type Address } from "viem";
import { useAccount, usePublicClient, useReadContract } from "wagmi";
import { escrowAbi, tokenAbi } from "@/lib/abi";
import { activeChain, ESCROW_ADDRESS, IS_TESTNET, TOKEN_ADDRESS, TOKEN_SYMBOL } from "@/lib/config";
import { fmtAmount, parseAmount } from "@/lib/format";
import { useTx } from "@/lib/hooks";
import { TxNotice } from "./TxNotice";

const MAX_ITEMS = 8;
const EXAMPLES = ["30-second video, 1080p, with captions", "Logo delivered in PNG + SVG", "Landing page with 3 sections"];

export function CreateGigForm() {
  const router = useRouter();
  const { address, isConnected, chainId } = useAccount();
  const client = usePublicClient({ chainId: activeChain.id });
  const tx = useTx();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [deadline, setDeadline] = useState("");
  const [worker, setWorker] = useState("");
  const [items, setItems] = useState<string[]>(Array(MAX_ITEMS).fill(""));
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);

  const { data: balance, refetch: refetchBal } = useReadContract({
    address: TOKEN_ADDRESS, abi: tokenAbi, functionName: "balanceOf", args: address ? [address] : undefined,
    chainId: activeChain.id, query: { enabled: !!address },
  });

  const checklist = items.map((s) => s.trim()).filter(Boolean);
  const wrongChain = isConnected && chainId !== activeChain.id;

  async function mintDemo() {
    if (!address) return;
    await tx.run("Mint 500 demo dUSD", { address: TOKEN_ADDRESS, abi: tokenAbi, functionName: "mint", args: [address, parseAmount("500")] }).catch(() => {});
    refetchBal();
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setFormError("");
    if (!address) return setFormError("Connect your wallet first.");
    if (!title.trim()) return setFormError("Give the gig a title.");
    if (checklist.length === 0) return setFormError("No checklist, no gig. Add at least one checkable item.");
    let amount: bigint;
    try { amount = parseAmount(price); } catch { return setFormError("Price is not a valid number."); }
    if (amount <= 0n) return setFormError("Price must be more than 0.");
    const dl = Math.floor(new Date(deadline).getTime() / 1000);
    if (!deadline || !Number.isFinite(dl) || dl <= Date.now() / 1000 + 600) return setFormError("Deadline must be at least 10 minutes from now.");
    const w = worker.trim();
    if (w && !isAddress(w)) return setFormError("Worker must be a valid 0x address, or leave it empty for an open gig.");
    if (w && w.toLowerCase() === address.toLowerCase()) return setFormError("You cannot hire yourself.");
    if ((balance ?? 0n) < amount) return setFormError(`Not enough ${TOKEN_SYMBOL}. You have ${fmtAmount(balance ?? 0n)}.`);

    const metadata = JSON.stringify({ title: title.trim(), description: description.trim(), checklist });
    const checklistHash = keccak256(toHex(metadata));
    setBusy(true);
    try {
      const allowance = (await client!.readContract({ address: TOKEN_ADDRESS, abi: tokenAbi, functionName: "allowance", args: [address, ESCROW_ADDRESS] })) as bigint;
      if (allowance < amount) {
        await tx.run("1/3 Approve escrow to take the payment", { address: TOKEN_ADDRESS, abi: tokenAbi, functionName: "approve", args: [ESCROW_ADDRESS, amount] });
      }
      const createHash = await tx.run("2/3 Create gig onchain", {
        address: ESCROW_ADDRESS, abi: escrowAbi, functionName: "createGig",
        args: [checklistHash, checklist.length, amount, BigInt(dl), (w || zeroAddress) as Address, metadata],
      });
      const receipt = await client!.getTransactionReceipt({ hash: createHash });
      const created = parseEventLogs({ abi: escrowAbi, logs: receipt.logs, eventName: "GigCreated" })[0];
      const gigId = (created as any).args.gigId as bigint;
      await tx.run("3/3 Lock the full payment in escrow", { address: ESCROW_ADDRESS, abi: escrowAbi, functionName: "fundGig", args: [gigId] });
      router.push(`/gig/${gigId}`);
    } catch {
      /* status shown by TxNotice */
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="card p-5">
      <h2 className="font-display text-xl font-semibold">Create a gig</h2>
      <p className="mt-1 text-sm text-muted">Agree first, in writing. The checklist is the contract the AI will check.</p>

      <div className="mt-5 space-y-4">
        <div>
          <label className="label" htmlFor="title">Title</label>
          <input id="title" className="input" maxLength={100} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Promo video for my shop" />
        </div>
        <div>
          <label className="label" htmlFor="desc">Description</label>
          <textarea id="desc" className="input min-h-[72px]" maxLength={600} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What it's for, where to deliver (a public link)." />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="price">Price ({TOKEN_SYMBOL})</label>
            <input id="price" className="input font-mono" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="50" />
          </div>
          <div>
            <label className="label" htmlFor="deadline">Deadline</label>
            <input id="deadline" type="datetime-local" className="input" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
          </div>
        </div>
        <div>
          <label className="label" htmlFor="worker">Worker address <span className="normal-case tracking-normal text-muted/80">(optional — empty = open gig)</span></label>
          <input id="worker" className="input font-mono" value={worker} onChange={(e) => setWorker(e.target.value)} placeholder="0x…" />
        </div>

        <div>
          <div className="flex items-baseline justify-between">
            <span className="label">Checklist — one checkable thing per row</span>
            <span className="text-xs text-muted">{checklist.length}/{MAX_ITEMS}</span>
          </div>
          <ol className="space-y-1.5">
            {items.map((v, i) => (
              <li key={i} className="flex items-center gap-2">
                <span className="w-5 text-right font-mono text-xs text-muted">{i + 1}</span>
                <input
                  className="input py-2"
                  maxLength={160}
                  value={v}
                  placeholder={i < EXAMPLES.length ? `e.g. ${EXAMPLES[i]}` : ""}
                  onChange={(e) => setItems((arr) => arr.map((x, j) => (j === i ? e.target.value : x)))}
                />
              </li>
            ))}
          </ol>
        </div>
      </div>

      {formError && <p className="mt-4 text-sm text-vermillion">{formError}</p>}
      <TxNotice status={tx.status} />

      <div className="mt-5 space-y-2">
        <button type="submit" className="btn-primary w-full" disabled={busy || !isConnected || wrongChain}>
          {!isConnected ? "Connect a wallet to create" : busy ? "Working…" : `Create & lock ${price ? `${price} ${TOKEN_SYMBOL}` : "payment"}`}
        </button>
        {isConnected && (
          <div className="flex items-center justify-between text-xs text-muted">
            <span>Your balance: <span className="font-mono text-ink">{fmtAmount(balance ?? 0n)}</span></span>
            {IS_TESTNET && (
              <button type="button" className="font-semibold text-bottle underline underline-offset-2" onClick={mintDemo}>
                Get 500 demo dUSD
              </button>
            )}
          </div>
        )}
      </div>
    </form>
  );
}
