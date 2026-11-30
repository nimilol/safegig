import Link from "next/link";
import type { GigMeta, OnchainGig } from "@/lib/gigs";
import { fmtAmount, relative, short } from "@/lib/format";
import { StatusPill } from "./StatusPill";
import { zeroAddress } from "viem";

export function GigCard({ gig, meta, role }: { gig: OnchainGig; meta: GigMeta | null; role?: string }) {
  return (
    <Link href={`/gig/${gig.id}`} className="card block p-4 transition hover:border-bottle/50 hover:shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs text-muted">
            Gig #{gig.id.toString()} {role && <span className="ml-1 rounded bg-bottle-soft px-1.5 py-0.5 font-semibold text-ink">{role}</span>}
          </p>
          <h3 className="mt-1 truncate font-display text-lg font-semibold">{meta?.title ?? "(untitled — metadata unreadable)"}</h3>
        </div>
        <div className="text-right">
          <p className="font-mono text-base font-semibold">{fmtAmount(gig.price)}</p>
          <div className="mt-1"><StatusPill state={gig.state} /></div>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        <span>{gig.itemCount} checklist item{gig.itemCount === 1 ? "" : "s"}</span>
        <span>Deadline {relative(Number(gig.deadline))}</span>
        <span>Client {short(gig.client)}</span>
        <span>{gig.worker === zeroAddress ? "Open to any worker" : `Worker ${short(gig.worker)}`}</span>
      </div>
    </Link>
  );
}
