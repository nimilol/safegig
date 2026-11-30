import type { OnchainGig } from "@/lib/gigs";
import { State, DISPUTE_WINDOW, GRACE } from "@/lib/config";
import { fmtTime } from "@/lib/format";

type Step = { label: string; done: boolean; at?: bigint; note?: string; tone?: "bad" };

export function Timeline({ gig }: { gig: OnchainGig }) {
  const s = gig.state;
  const settled = s >= State.Paid;
  const inFlight = s >= State.Funded && s <= State.Disputed;
  const delivered = gig.deliveredAt > 0n;
  // Only claim a step happened when contract storage proves it.
  const funded = inFlight || delivered || s === State.Paid || s === State.PartiallyPaid;
  const accepted = (s >= State.Accepted && s <= State.Disputed) || delivered;
  const steps: Step[] = [
    { label: "Checklist agreed & gig created", done: true },
    { label: "Full payment locked", done: funded },
    { label: "Worker accepted", done: accepted },
    { label: "Delivery submitted", done: gig.deliveredAt > 0n, at: gig.deliveredAt || undefined },
    // after a final re-check, verdictAt holds the final verdict time
    { label: "AI verdict signed", done: gig.verdictAt > 0n, at: gig.disputedAt > 0n ? undefined : gig.verdictAt || undefined,
      note: s === State.Verified ? `Dispute window until ${fmtTime(gig.verdictAt + BigInt(DISPUTE_WINDOW))}` : undefined },
  ];
  if (gig.disputedAt > 0n) steps.push({ label: "Disputed", done: true, at: gig.disputedAt, tone: "bad" });
  if (gig.disputedAt > 0n) steps.push({ label: "Final re-check (AI)", done: gig.finalized, at: gig.finalized ? gig.verdictAt : undefined });
  steps.push({
    label: s === State.Cancelled ? "Cancelled — refunded" : s === State.Refunded ? "Refunded to client" : s === State.Paid ? "Paid in full" : s === State.PartiallyPaid ? "Partially paid" : "Paid out",
    done: settled,
  });
  if (s === State.Accepted) steps[3].note = `Due ${fmtTime(gig.deadline)} (refund possible after ${fmtTime(gig.deadline + BigInt(GRACE))})`;

  return (
    <section className="card p-5">
      <h3 className="eyebrow mb-3">Timeline</h3>
      <ol className="relative space-y-3 border-l border-line pl-5">
        {steps.map((st, i) => (
          <li key={i} className="relative">
            <span className={`absolute -left-[27px] top-1 h-3 w-3 rounded-full border-2 ${st.done ? (st.tone === "bad" ? "border-vermillion bg-vermillion" : "border-bottle bg-bottle") : "border-line bg-paper"}`} />
            <p className={`text-sm ${st.done ? "font-medium" : "text-muted"}`}>{st.label}</p>
            {st.at ? <p className="text-xs text-muted">{fmtTime(st.at)}</p> : null}
            {st.note && <p className="text-xs text-muted">{st.note}</p>}
          </li>
        ))}
      </ol>
    </section>
  );
}
