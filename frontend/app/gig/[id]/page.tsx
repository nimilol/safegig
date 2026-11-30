"use client";
import { useParams } from "next/navigation";
import Link from "next/link";
import { keccak256, toHex, zeroAddress } from "viem";
import { useAccount, useReadContract } from "wagmi";
import { escrowAbi } from "@/lib/abi";
import { activeChain, ESCROW_ADDRESS, explorerAddress, explorerTx, isConfigured, State } from "@/lib/config";
import { useGig, useVerdictTx } from "@/lib/hooks";
import { fmtAmount, fmtTime, pct, relative, short } from "@/lib/format";
import { StatusPill } from "@/components/StatusPill";
import { Timeline } from "@/components/Timeline";
import { PayoutBreakdown } from "@/components/PayoutBreakdown";
import { GigActions } from "@/components/GigActions";
import { NotConfigured } from "@/components/NotConfigured";
import { PAYOUT_CIRCUIT } from "@tapeout";

export default function GigPage() {
  const params = useParams<{ id: string }>();
  const id = /^\d+$/.test(params.id) ? BigInt(params.id) : null;
  const { data, isLoading, error, refetch } = useGig(id);
  const { data: verdictTx } = useVerdictTx(id, data?.gig.verdictAt || undefined);
  const { address } = useAccount();
  const { data: verifier } = useReadContract({ address: ESCROW_ADDRESS, abi: escrowAbi, functionName: "verifier", chainId: activeChain.id, query: { enabled: isConfigured } });

  if (!isConfigured) return <NotConfigured />;
  if (id === null) return <p className="text-vermillion">Invalid gig id.</p>;
  if (isLoading) return <p className="text-sm text-muted">Reading gig #{params.id} from X Layer…</p>;
  if (error) return <p className="text-sm text-vermillion">Could not read the gig: {(error as Error).message}</p>;
  if (!data) return (
    <div className="card p-8 text-center">
      <p className="font-display text-lg">Gig #{params.id} does not exist onchain.</p>
      <Link href="/" className="mt-2 inline-block text-sm text-bottle underline">Back to gigs</Link>
    </div>
  );

  const { gig, meta, verdict, escrowBalance, rejections } = data;
  const report = verdict?.report ?? null;
  const reportMatches = verdict?.raw ? keccak256(toHex(verdict.raw)) === gig.itemResultsHash : false;
  const me = address?.toLowerCase();
  const role = me === gig.client.toLowerCase() ? "client" : me && me === gig.worker.toLowerCase() ? "worker" : null;
  const locked = gig.state >= State.Funded && gig.state <= State.Disputed;
  const checklist = meta?.checklist ?? [];
  const resultFor = (i: number) => report?.items.find((x) => x.item === i + 1);
  // A rejected delivery leaves its report onchain while the gig is open again.
  const lastRejected = !!report && (gig.state === State.Funded || gig.state === State.Accepted);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <Link href="/" className="text-xs text-muted hover:text-ink">← All gigs</Link>
          <p className="mt-2 text-xs text-muted">Gig #{gig.id.toString()} {role && <span className="ml-1 rounded bg-bottle-soft px-1.5 py-0.5 font-semibold text-ink">you are the {role}</span>}</p>
          <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight sm:text-4xl">{meta?.title ?? "(metadata unreadable)"}</h1>
          {meta?.description && <p className="mt-2 max-w-2xl text-muted">{meta.description}</p>}
        </div>
        <div className="text-right">
          <p className="font-mono text-2xl font-semibold">{fmtAmount(gig.price)}</p>
          <div className="mt-1"><StatusPill state={gig.state} /></div>
        </div>
      </div>

      {/* The trust moment: the money is visibly in the contract */}
      <section className={`card overflow-hidden ${locked ? "border-bottle/40" : ""}`}>
        <div className="grid gap-4 p-5 sm:grid-cols-[auto_1fr_auto] sm:items-center">
          <div className={`grid h-12 w-12 place-items-center rounded-xl text-2xl ${locked ? "bg-bottle text-bone" : "bg-line/60 text-muted"}`} aria-hidden>
            {locked ? "🔒" : gig.state === State.Created ? "…" : "✓"}
          </div>
          <div>
            <p className="eyebrow">Funds in escrow</p>
            <p className="mt-1 font-display text-2xl font-semibold">
              {locked ? `${fmtAmount(gig.price)} locked` : gig.state === State.Created ? "Not funded yet" : "Settled — nothing locked"}
            </p>
            <p className="mt-1 text-sm text-muted">
              {locked
                ? "Held by the SafeGig contract. Neither side can move it alone — only the payout / refund rules can."
                : gig.state === State.Created
                ? "The worker should not start until the client locks the full price."
                : "This gig's funds have been paid out by the contract rules."}
            </p>
          </div>
          <div className="text-sm sm:text-right">
            <a className="font-mono text-bottle underline underline-offset-2" href={explorerAddress(ESCROW_ADDRESS)} target="_blank" rel="noreferrer">
              {short(ESCROW_ADDRESS)} ↗
            </a>
            <p className="text-xs text-muted">contract holds {fmtAmount(escrowBalance)} across all gigs</p>
          </div>
        </div>
      </section>

      {lastRejected && report && (
        <section className="card border-vermillion/50 bg-vermillion-soft/40 p-5" role="alert">
          <p className="font-display text-lg font-semibold text-vermillion">Last delivery not complete. Nothing was paid.</p>
          <p className="mt-1 text-sm">{report.summary}</p>
          <ul className="mt-3 space-y-1 text-sm">
            {report.items.filter((it) => !it.pass).map((it) => (
              <li key={it.item}><span className="font-semibold">Item {it.item}: {checklist[it.item - 1]}</span> — <span className="text-muted">{it.evidence}</span></li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted">
            {gig.worker === zeroAddress ? "The job is open again: anyone (including the last worker) can take it and deliver a complete job." : "The worker can redo it and resubmit before the deadline."}
            {rejections > 1 ? ` Rejected deliveries so far: ${rejections}.` : ""}
          </p>
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          {/* Checklist + per-item verdict */}
          <section className="card p-5">
            <div className="flex items-baseline justify-between">
              <h2 className="font-display text-xl font-semibold">Agreed checklist{lastRejected && <span className="ml-2 align-middle text-xs font-normal text-muted">results from the last delivery</span>}</h2>
              {report && <span className="font-mono text-sm">{report.items.filter((i) => i.pass).length}/{gig.itemCount} done</span>}
            </div>
            <ol className="mt-4 divide-y divide-line">
              {checklist.map((item, i) => {
                const r = resultFor(i);
                const disputed = (gig.disputeMask >> i) & 1;
                return (
                  <li key={i} className="flex gap-3 py-3">
                    <span
                      className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold ${
                        !r ? "bg-line/60 text-muted" : r.pass ? "bg-bottle text-bone" : "bg-vermillion text-white"
                      }`}
                      aria-label={!r ? "not checked yet" : r.pass ? "pass" : "fail"}
                    >
                      {!r ? i + 1 : r.pass ? "✓" : "✕"}
                    </span>
                    <div className="min-w-0">
                      <p className="font-medium">{item}</p>
                      {r && <p className={`mt-0.5 text-sm ${r.pass ? "text-muted" : "text-vermillion"}`}>{r.evidence}</p>}
                      {disputed ? <p className="mt-1 text-xs font-semibold text-vermillion">Disputed{report?.recheckedItems?.includes(i + 1) ? " · re-checked (final)" : ""}</p> : null}
                    </div>
                  </li>
                );
              })}
            </ol>
            {!report && <p className="mt-2 text-sm text-muted">No AI verdict yet — results appear here, item by item, once the delivery is checked.</p>}
          </section>

          {/* Delivery */}
          <section className="card p-5">
            <h2 className="font-display text-xl font-semibold">Delivery</h2>
            {gig.deliveredAt > 0n ? (
              <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-[120px_1fr]">
                <dt className="text-muted">Link</dt>
                <dd className="break-all"><a className="text-bottle underline underline-offset-2" href={gig.deliveryURI} target="_blank" rel="noreferrer noopener">{gig.deliveryURI}</a></dd>
                <dt className="text-muted">Delivered</dt>
                <dd>{fmtTime(gig.deliveredAt)}</dd>
                <dt className="text-muted">Delivery hash</dt>
                <dd className="break-all font-mono text-xs">{gig.deliveryHash}</dd>
              </dl>
            ) : (
              <p className="mt-2 text-sm text-muted">Nothing delivered yet. Deadline {fmtTime(gig.deadline)} ({relative(Number(gig.deadline))}).</p>
            )}
          </section>

          {/* Signed verdict receipt */}
          {verdict && report && (
            <section className="card p-5">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="font-display text-xl font-semibold">{lastRejected ? "AI verdict (last delivery, rejected)" : "AI verdict"} {verdict.isFinal && <span className="ml-1 rounded bg-vermillion-soft px-2 py-0.5 text-xs font-semibold text-vermillion">final re-check</span>}</h2>
                <span className={`font-display text-2xl font-semibold ${report.scoreBps === 10000 ? "text-bottle" : "text-vermillion"}`}>{report.scoreBps === 10000 ? "Complete" : "Not complete"}</span>
              </div>
              <p className="mt-2 text-sm">{report.summary}</p>
              {report.disputeReasons?.length ? (
                <div className="mt-3 rounded-lg bg-bone/60 p-3 text-sm">
                  <p className="eyebrow mb-1">Dispute evidence considered</p>
                  {report.disputeReasons.map((r, i) => <p key={i} className="text-muted">“{r}”</p>)}
                </div>
              ) : null}
              <dl className="mt-4 grid gap-2 text-xs sm:grid-cols-[150px_1fr]">
                <dt className="text-muted">Signed by verifier</dt>
                <dd className="break-all font-mono">{verifier as string}</dd>
                <dt className="text-muted">Report hash</dt>
                <dd className="break-all font-mono">{gig.itemResultsHash} {reportMatches ? <span className="font-sans font-semibold text-bottle">✓ matches the report onchain</span> : <span className="font-sans text-vermillion">mismatch</span>}</dd>
                <dt className="text-muted">Verdict transaction</dt>
                <dd>{verdictTx ? <a className="font-mono text-bottle underline" href={explorerTx(verdictTx)} target="_blank" rel="noreferrer">{short(verdictTx)} ↗</a> : <span className="text-muted">stored in contract (getReport) · tx lookup unavailable</span>}</dd>
                <dt className="text-muted">Payout rule</dt>
                <dd>
                  full pay only when completion = 100% (popcount(pass bits) × 10000 ÷ items) — enforced by the contract.{" "}
                  {PAYOUT_CIRCUIT.circuitId ? (<>Same rule as TapeOut circuit{" "}<a className="font-mono text-bottle underline" href={PAYOUT_CIRCUIT.link ?? undefined} target="_blank" rel="noreferrer">{PAYOUT_CIRCUIT.circuitId} ↗</a>{" "}(X Layer mainnet).</>) : "TapeOut circuit tape-out pending (netlist verified on all 256 inputs)."}
                </dd>
              </dl>
            </section>
          )}
        </div>

        <div className="space-y-6">
          <PayoutBreakdown gig={gig} lastRejected={lastRejected} />
          <GigActions gig={gig} checklist={checklist} role={role} onDone={() => refetch()} />
          <Timeline gig={gig} />
          <section className="card p-5 text-sm">
            <h3 className="eyebrow mb-2">Parties</h3>
            <p>Client <a className="font-mono text-bottle" href={explorerAddress(gig.client)} target="_blank" rel="noreferrer">{short(gig.client)}</a></p>
            <p>Worker {gig.worker === zeroAddress ? <span className="text-muted">open — first to accept</span> : <a className="font-mono text-bottle" href={explorerAddress(gig.worker)} target="_blank" rel="noreferrer">{short(gig.worker)}</a>}</p>
          </section>
        </div>
      </div>
    </div>
  );
}
