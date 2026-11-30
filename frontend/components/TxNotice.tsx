"use client";
import type { TxStatus } from "@/lib/hooks";
import { explorerTx } from "@/lib/config";

export function TxNotice({ status }: { status: TxStatus }) {
  if (status.state === "idle") return null;
  const link = status.hash ? explorerTx(status.hash) : undefined;
  const tone =
    status.state === "failed" ? "border-vermillion/40 bg-vermillion-soft text-ink" :
    status.state === "confirmed" ? "border-bottle/30 bg-bottle-soft text-ink" : "border-line bg-paper text-muted";
  const text =
    status.state === "wallet" ? `${status.label}: confirm in your wallet…` :
    status.state === "pending" ? `${status.label}: waiting for X Layer…` :
    status.state === "confirmed" ? `${status.label}: confirmed onchain` : `${status.label}: ${status.error}`;
  return (
    <div className={`mt-3 rounded-lg border px-3 py-2 text-sm ${tone}`} role="status">
      {text}
      {link && (
        <a className="ml-2 font-medium text-bottle underline underline-offset-2" href={link} target="_blank" rel="noreferrer">
          View transaction ↗
        </a>
      )}
    </div>
  );
}
