import type { OnchainGig } from "@/lib/gigs";
import { State } from "@/lib/config";
import { fmtAmount } from "@/lib/format";

/** Complete job = complete pay. A delivery that fails any item pays nothing (the gig reopens). */
export function PayoutBreakdown({ gig, lastRejected }: { gig: OnchainGig; lastRejected: boolean }) {
  const s = gig.state;
  const paid = s === State.Paid;
  const refunded = s === State.Refunded || s === State.Cancelled;
  const passed = s === State.Verified || s === State.Disputed;

  return (
    <section className="card p-5">
      <h3 className="eyebrow">Payout</h3>
      {paid ? (
        <>
          <div className="mt-3 h-3 overflow-hidden rounded-full bg-bottle" aria-hidden />
          <p className="mt-3 flex justify-between text-sm"><span>Worker · job complete</span><span className="font-mono font-semibold">{fmtAmount(gig.price)}</span></p>
          <p className="mt-1 text-xs text-muted">Paid onchain. Every checklist item passed.</p>
        </>
      ) : refunded ? (
        <>
          <p className="mt-3 flex justify-between text-sm"><span>Back to client</span><span className="font-mono font-semibold">{fmtAmount(gig.price)}</span></p>
          <p className="mt-1 text-xs text-muted">{s === State.Cancelled ? "Cancelled before anyone accepted. Full refund." : "No complete delivery by the deadline. Full refund."}</p>
        </>
      ) : passed ? (
        <>
          <p className="mt-3 flex justify-between text-sm"><span>Worker · all items passed</span><span className="font-mono font-semibold">{fmtAmount(gig.price)}</span></p>
          <p className="mt-1 text-xs text-muted">Full payment releases when the client approves, or automatically after the dispute window.</p>
        </>
      ) : (
        <p className="mt-2 text-sm text-muted">
          <span className="font-semibold text-ink">Complete job, complete pay.</span> The worker gets the full {fmtAmount(gig.price)} only when
          the AI has seen the work and <span className="text-ink">every</span> checklist item passes. No half payments.
          {lastRejected && <span className="mt-2 block text-vermillion">The last delivery was not complete, so nothing was paid.</span>}
        </p>
      )}
    </section>
  );
}
