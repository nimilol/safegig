"use client";
import { useEffect, useState } from "react";
import { keccak256, toHex, zeroAddress } from "viem";
import { useAccount, usePublicClient } from "wagmi";
import { escrowAbi, tokenAbi } from "@/lib/abi";
import {
  activeChain, ESCROW_ADDRESS, GRACE, State, TOKEN_ADDRESS, VERDICT_TIMEOUT, explorerTx,
} from "@/lib/config";
import type { OnchainGig } from "@/lib/gigs";
import { fmtAmount, fmtTime, relative } from "@/lib/format";
import { useTx } from "@/lib/hooks";
import { walledSite } from "@/lib/sites";
import { TxNotice } from "./TxNotice";

type Props = { gig: OnchainGig; checklist: string[]; role: "client" | "worker" | null; onDone: () => void };

function useNow() {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const t = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 15_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

export function GigActions({ gig, checklist, role, onDone }: Props) {
  const { address, isConnected, chainId } = useAccount();
  const client = usePublicClient({ chainId: activeChain.id });
  const tx = useTx();
  const now = useNow();
  const [busy, setBusy] = useState(false);
  const [deliveryUrl, setDeliveryUrl] = useState("");
  const [deliveryNote, setDeliveryNote] = useState("");
  const [apiState, setApiState] = useState<{ state: "idle" | "running" | "done" | "error"; msg?: string; tx?: string }>({ state: "idle" });

  const walledHint = (() => {
    try { return walledSite(new URL(deliveryUrl.trim()).hostname); } catch { return null; }
  })();

  const s = gig.state;
  const wrongChain = isConnected && chainId !== activeChain.id;
  const isOpenGig = gig.worker === zeroAddress;

  async function act(label: string, fn: () => Promise<unknown>) {
    setBusy(true);
    try { await fn(); onDone(); } catch { /* shown in TxNotice */ } finally { setBusy(false); }
  }
  const write = (label: string, functionName: any, args: any[]) =>
    act(label, () => tx.run(label, { address: ESCROW_ADDRESS, abi: escrowAbi, functionName, args }));

  async function fund() {
    await act("Lock payment", async () => {
      const allowance = (await client!.readContract({ address: TOKEN_ADDRESS, abi: tokenAbi, functionName: "allowance", args: [address!, ESCROW_ADDRESS] })) as bigint;
      if (allowance < gig.price) await tx.run("Approve escrow", { address: TOKEN_ADDRESS, abi: tokenAbi, functionName: "approve", args: [ESCROW_ADDRESS, gig.price] });
      await tx.run("Lock the full payment", { address: ESCROW_ADDRESS, abi: escrowAbi, functionName: "fundGig", args: [gig.id] });
    });
  }

  async function deliver() {
    let u: URL;
    try { u = new URL(deliveryUrl.trim()); } catch { setApiState({ state: "error", msg: "Delivery must be a valid public link (https://…)." }); return; }
    if (!/^https?:$/.test(u.protocol)) { setApiState({ state: "error", msg: "Use an http(s) link." }); return; }
    setApiState({ state: "idle" });
    // deliveryHash commits to the link + note at delivery time
    const deliveryHash = keccak256(toHex(`${u.toString()}\n${deliveryNote.trim()}`));
    await write("Submit delivery", "submitDelivery", [gig.id, deliveryHash, u.toString()]);
  }

  async function callApi(path: string, body: object, label: string) {
    setApiState({ state: "running", msg: label });
    try {
      const res = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || `HTTP ${res.status}`);
      setApiState({ state: "done", msg: j.scoreBps === 10000 ? "Job complete: the worker was paid in full in this transaction." : "Not complete: nothing paid. The AI's notes are below and the job is open again.", tx: j.submittedTx });
      onDone();
    } catch (e: any) {
      setApiState({ state: "error", msg: e.message });
    }
  }

  // ---------- which actions apply now
  const blocks: React.ReactNode[] = [];

  if (s === State.Created && role === "client") {
    blocks.push(
      <div key="fund" className="space-y-2">
        <p className="text-sm">Lock the full {fmtAmount(gig.price)} so the worker can see the money is there before starting.</p>
        <button className="btn-primary w-full" disabled={busy} onClick={fund}>Lock {fmtAmount(gig.price)} in escrow</button>
        <button className="btn-ghost w-full" disabled={busy} onClick={() => write("Cancel gig", "cancelGig", [gig.id])}>Cancel gig</button>
      </div>,
    );
  }
  if (s === State.Funded) {
    if (role === "client") {
      blocks.push(
        <div key="cancel" className="space-y-2">
          <p className="text-sm">Waiting for {isOpenGig ? "a worker" : "the worker"} to accept. You can cancel and get a full refund until then.</p>
          <button className="btn-ghost w-full" disabled={busy} onClick={() => write("Cancel & refund", "cancelGig", [gig.id])}>Cancel & refund</button>
        </div>,
      );
    } else if (isConnected && (role === "worker" || isOpenGig)) {
      blocks.push(
        <div key="accept" className="space-y-2">
          <p className="text-sm">The payment is locked onchain. Accepting commits you to the checklist and the deadline ({fmtTime(gig.deadline)}).</p>
          <button className="btn-primary w-full" disabled={busy || now > Number(gig.deadline)} onClick={() => write("Accept gig", "acceptGig", [gig.id])}>Accept gig</button>
        </div>,
      );
    }
  }
  if (s === State.Accepted && role === "worker") {
    blocks.push(
      <div key="deliver" className="space-y-2">
        <label className="label" htmlFor="durl">Delivery link (public)</label>
        <input id="durl" className="input" placeholder="https://… (Google Drive, .mp4, page, repo, image)" value={deliveryUrl} onChange={(e) => setDeliveryUrl(e.target.value)} />
        <p className="text-xs text-muted">The AI must be able to open and watch the work itself. For videos use <span className="text-ink">Google Drive (sharing: "Anyone with the link")</span> or a direct <span className="text-ink">.mp4</span> link (up to 200 MB). Links to X, Instagram, TikTok, Facebook or YouTube can&apos;t be opened by the AI and will not be paid.</p>
        {walledHint && <p className="text-xs font-semibold text-vermillion">{walledHint} blocks automated access. The AI won&apos;t be able to watch this, so nothing would be paid. Use Google Drive or a direct .mp4 link instead.</p>}
        <label className="label" htmlFor="dnote">Short note (optional)</label>
        <input id="dnote" className="input" maxLength={200} value={deliveryNote} onChange={(e) => setDeliveryNote(e.target.value)} />
        <button className="btn-primary w-full" disabled={busy || !deliveryUrl || now > Number(gig.deadline)} onClick={deliver}>Submit delivery</button>
        <p className="text-xs text-muted">Due {relative(Number(gig.deadline), now)}. The link and its hash are stored onchain.</p>
      </div>,
    );
  }
  if (s === State.Delivered) {
    blocks.push(
      <div key="verify" className="space-y-2">
        <p className="text-sm">Delivery is in. The AI opens and checks the actual work (it watches videos) against every checklist item. Complete = the worker is paid in full at once, no extra step. Anything missing or unviewable = nothing paid, and the job reopens.</p>
        <button className="btn-primary w-full" disabled={apiState.state === "running"} onClick={() => callApi("/api/verify", { gigId: gig.id.toString() }, "AI is checking the delivery…")}>
          {apiState.state === "running" ? "Checking…" : "Run AI verification"}
        </button>
        <p className="text-xs text-muted">If no verdict lands within 72h of delivery, anyone can trigger a full refund to the client.</p>
      </div>,
    );
  }
  // Timeout paths — available to anyone once due
  const timeoutDue =
    ((s === State.Funded || s === State.Accepted) && now > Number(gig.deadline) + GRACE) ? "No delivery by deadline + 48h → refund the client" :
    (s === State.Delivered && now > Number(gig.deliveredAt) + VERDICT_TIMEOUT) ? "No verdict within 72h → refund the client" : null;
  if (timeoutDue) {
    blocks.push(
      <div key="timeout" className="space-y-2">
        <p className="text-sm">{timeoutDue}</p>
        <button className="btn-ghost w-full" disabled={busy} onClick={() => write("Timeout refund", "timeoutRelease", [gig.id])}>Refund by timeout rule</button>
      </div>,
    );
  }

  const settled = s >= State.Paid;
  return (
    <section className="card p-5">
      <h3 className="eyebrow mb-3">{settled ? "Closed" : "Next step"}</h3>
      {settled ? (
        <p className="text-sm text-muted">{s === State.Paid ? "Job complete: the worker was paid in full the moment the AI verified it. " : ""}This gig is settled onchain. The record (checklist, delivery, verdict and payout) stays on X Layer.</p>
      ) : !isConnected && blocks.length === 0 ? (
        <p className="text-sm text-muted">Connect your wallet to act on this gig.</p>
      ) : wrongChain ? (
        <p className="text-sm text-vermillion">Switch your wallet to {activeChain.name}.</p>
      ) : blocks.length === 0 ? (
        <p className="text-sm text-muted">Nothing for you to do right now{role ? "" : " — you are not a party to this gig"}.</p>
      ) : (
        <div className="space-y-3">{blocks}</div>
      )}
      <TxNotice status={tx.status} />
      {apiState.state !== "idle" && (
        <div className={`mt-3 rounded-lg border px-3 py-2 text-sm ${apiState.state === "error" ? "border-vermillion/40 bg-vermillion-soft" : apiState.state === "done" ? "border-bottle/30 bg-bottle-soft" : "border-line text-muted"}`}>
          {apiState.msg}
          {apiState.tx && <a className="ml-2 font-medium text-bottle underline" href={explorerTx(apiState.tx)} target="_blank" rel="noreferrer">View transaction ↗</a>}
        </div>
      )}
    </section>
  );
}
