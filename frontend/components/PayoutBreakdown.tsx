import type { OnchainGig } from "@/lib/gigs";
import { State } from "@/lib/config";
import { fmtAmount, pct } from "@/lib/format";

export function PayoutBreakdown({ gig, hasVerdict }: { gig: OnchainGig; hasVerdict: boolean }) {
  const settledByScore = gig.state === State.Paid || gig.state === State.PartiallyPaid || (gig.state === State.Refunded && hasVerdict);
  const refundedNoVerdict = (gig.state === State.Refunded && !hasVerdict) || gig.state === State.Cancelled;
  const score = refundedNoVerdict ? 0 : gig.scoreBps;
  const worker = (gig.price * BigInt(score)) / 10000n;
  const client = gig.price - worker;
  const show = hasVerdict || refundedNoVerdict;

  return (
    <section className="card p-5">
      <h3 className="eyebrow">Payout {settledByScore || refundedNoVerdict ? "(paid onchain)" : hasVerdict ? "(if released at this score)" : ""}</h3>
      {!show ? (
        <p className="mt-2 text-sm text-muted">
          Decided by the AI verdict: worker gets <span className="font-mono text-ink">price × score ÷ 10000</span>, the client gets the rest back.
        </p>
      ) : (
        <>
          <div className="mt-3 flex h-3 overflow-hidden rounded-full bg-line/60" aria-hidden>
            <div className="bg-bottle" style={{ width: `${score / 100}%` }} />
            <div className="bg-vermillion/70" style={{ width: `${100 - score / 100}%` }} />
          </div>
          <dl className="mt-4 space-y-2 text-sm">
            <div className="flex justify-between"><dt><span className="mr-2 inline-block h-2.5 w-2.5 rounded-full bg-bottle" />Worker · {pct(score)}</dt><dd className="font-mono font-semibold">{fmtAmount(worker)}</dd></div>
            <div className="flex justify-between"><dt><span className="mr-2 inline-block h-2.5 w-2.5 rounded-full bg-vermillion/70" />Back to client · {pct(10000 - score)}</dt><dd className="font-mono font-semibold">{fmtAmount(client)}</dd></div>
          </dl>
          {refundedNoVerdict && <p className="mt-3 text-xs text-muted">{gig.state === State.Cancelled ? "Cancelled before the worker accepted — full refund." : "Refunded by timeout rule — full refund."}</p>}
        </>
      )}
    </section>
  );
}
