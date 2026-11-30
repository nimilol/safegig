import { NextResponse } from "next/server";
import { recheckGig, VerifyError } from "@/lib/verifier/core";
import { verifierEnv } from "@/lib/verifier/env";

export const runtime = "nodejs";
export const maxDuration = 300;

// POST { gigId, reasons: string[] } — final re-check of ONLY the disputed items.
// Each reason must hash to a reasonHash recorded onchain by dispute().
export async function POST(req: Request) {
  try {
    const { gigId, reasons } = await req.json();
    if (!/^\d+$/.test(String(gigId))) return NextResponse.json({ error: "gigId must be a number" }, { status: 400 });
    if (!Array.isArray(reasons) || !reasons.length) return NextResponse.json({ error: "reasons required" }, { status: 400 });
    const out = await recheckGig(verifierEnv(), BigInt(gigId), reasons.map(String).slice(0, 8), { submit: true });
    return NextResponse.json({ ...out.verdict, ...out });
  } catch (e: any) {
    const status = e instanceof VerifyError ? e.status : 500;
    return NextResponse.json({ error: e?.shortMessage || e?.message || "verifier error" }, { status });
  }
}
