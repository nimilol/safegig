"use client";
import Link from "next/link";
import { useState } from "react";
import { GigCard } from "@/components/GigCard";
import { CreateGigForm } from "@/components/CreateGigForm";
import { NotConfigured } from "@/components/NotConfigured";
import { useGigs } from "@/lib/hooks";
import { isConfigured, State } from "@/lib/config";

export default function Home() {
  const { data, isLoading, error } = useGigs();
  const [filter, setFilter] = useState<"open" | "all">("open");
  const gigs = (data ?? []).filter(({ gig }) => (filter === "all" ? true : gig.state === State.Funded || gig.state === State.Created));

  return (
    <div className="space-y-10">
      <section className="grid gap-6 pt-4 md:grid-cols-[1.4fr_1fr] md:items-end">
        <div>
          <p className="eyebrow">Escrow for creators & freelancers · X Layer</p>
          <h1 className="mt-3 font-display text-4xl font-semibold leading-[1.05] tracking-tight sm:text-5xl">
            The money is locked <span className="text-bottle">before</span> the work starts.
          </h1>
          <p className="mt-4 max-w-xl text-base text-muted">
            Agree a checklist. The client locks the full payment in the SafeGig contract. On delivery an AI checks
            each item and signs its verdict, then the contract pays by the rule:{" "}
            <span className="font-semibold text-ink">complete job = full pay. Not complete = nothing paid, and the job reopens. Never delivered = money back.</span>
          </p>
        </div>
        <div className="card p-5 text-sm">
          <p className="eyebrow mb-3">The rule that makes it fair</p>
          <p className="font-display text-lg leading-snug">
            The AI checks <span className="text-bottle">what was agreed</span> — not what the payer feels like after the work is done.
          </p>
          <p className="mt-3 text-muted">
            No half payments: the AI must see the work itself (it watches videos) and every item must pass.
            When every item passes, the worker is paid in the same transaction. No dispute step, no waiting.
          </p>
        </div>
      </section>

      {!isConfigured ? (
        <NotConfigured />
      ) : (
        <div className="grid gap-8 lg:grid-cols-[1fr_420px]">
          <section>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-2xl font-semibold">Gigs</h2>
              <div className="flex rounded-lg border border-line p-0.5 text-sm">
                {(["open", "all"] as const).map((f) => (
                  <button
                    key={f}
                    onClick={() => setFilter(f)}
                    className={`rounded-md px-3 py-1 font-medium ${filter === f ? "bg-bottle text-bone" : "text-muted"}`}
                  >
                    {f === "open" ? "Open" : "All"}
                  </button>
                ))}
              </div>
            </div>
            {isLoading && <p className="text-sm text-muted">Reading gigs from X Layer…</p>}
            {error && <p className="text-sm text-vermillion">Could not read gigs from the chain: {(error as Error).message}</p>}
            {!isLoading && !error && gigs.length === 0 && (
              <div className="card p-8 text-center">
                <p className="font-display text-lg">No {filter === "open" ? "open " : ""}gigs onchain yet.</p>
                <p className="mt-1 text-sm text-muted">Create the first one — it will appear here as soon as the transaction confirms.</p>
              </div>
            )}
            <div className="space-y-3">
              {gigs.map(({ gig, meta }) => (
                <GigCard key={gig.id.toString()} gig={gig} meta={meta} />
              ))}
            </div>
            {filter === "open" && (data?.length ?? 0) > gigs.length && (
              <button className="mt-4 text-sm font-medium text-bottle underline underline-offset-2" onClick={() => setFilter("all")}>
                Show all {data?.length} gigs
              </button>
            )}
          </section>
          <aside>
            <CreateGigForm />
            <p className="mt-3 text-xs text-muted">
              Already have a gig? See <Link className="underline" href="/my">My gigs</Link>.
            </p>
          </aside>
        </div>
      )}
    </div>
  );
}
