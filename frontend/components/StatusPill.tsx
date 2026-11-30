import { STATE_NAMES, State } from "@/lib/config";

export function StatusPill({ state }: { state: number }) {
  const tone =
    state === State.Paid ? "bg-bottle text-bone" :
    state === State.PartiallyPaid ? "bg-bottle-soft text-ink ring-1 ring-bottle/30" :
    state === State.Refunded || state === State.Cancelled ? "bg-line/60 text-muted" :
    state === State.Disputed ? "bg-vermillion-soft text-vermillion ring-1 ring-vermillion/30" :
    state === State.Funded ? "bg-bottle-soft text-bottle ring-1 ring-bottle/30" :
    "bg-paper text-ink ring-1 ring-line";
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${tone}`}>{STATE_NAMES[state] ?? "Unknown"}</span>;
}
