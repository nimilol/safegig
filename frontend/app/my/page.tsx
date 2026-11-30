"use client";
import { useAccount } from "wagmi";
import { GigCard } from "@/components/GigCard";
import { NotConfigured } from "@/components/NotConfigured";
import { useGigs } from "@/lib/hooks";
import { isConfigured, State } from "@/lib/config";

export default function MyGigs() {
  const { address, isConnected } = useAccount();
  const { data, isLoading, error } = useGigs();
  if (!isConfigured) return <NotConfigured />;

  const me = address?.toLowerCase();
  const created = (data ?? []).filter(({ gig }) => gig.client.toLowerCase() === me);
  const working = (data ?? []).filter(({ gig }) => gig.worker.toLowerCase() === me);
  const active = (xs: typeof created) => xs.filter(({ gig }) => gig.state < State.Paid).length;

  return (
    <div className="space-y-8">
      <div>
        <p className="eyebrow">Your record on X Layer</p>
        <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight">My gigs</h1>
      </div>
      {!isConnected ? (
        <div className="card p-8 text-center">
          <p className="font-display text-lg">Connect your wallet to see the gigs you created or accepted.</p>
          <p className="mt-1 text-sm text-muted">SafeGig reads them straight from the contract — there is no account or database.</p>
        </div>
      ) : isLoading ? (
        <p className="text-sm text-muted">Reading gigs from X Layer…</p>
      ) : error ? (
        <p className="text-sm text-vermillion">Could not read gigs: {(error as Error).message}</p>
      ) : (
        <div className="grid gap-8 lg:grid-cols-2">
          {[
            { title: "As client", hint: "Gigs you created and paid into escrow.", list: created, role: "client" },
            { title: "As worker", hint: "Gigs you accepted.", list: working, role: "worker" },
          ].map((col) => (
            <section key={col.title}>
              <div className="mb-3 flex items-baseline justify-between">
                <h2 className="font-display text-xl font-semibold">{col.title}</h2>
                <span className="text-xs text-muted">{col.list.length} total · {active(col.list)} active</span>
              </div>
              {col.list.length === 0 ? (
                <div className="card p-6 text-sm text-muted">{col.hint} None yet.</div>
              ) : (
                <div className="space-y-3">
                  {col.list.map(({ gig, meta }) => <GigCard key={gig.id.toString()} gig={gig} meta={meta} role={col.role} />)}
                </div>
              )}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
