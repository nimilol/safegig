import { NextResponse } from "next/server";
import { verifyGig, VerifyError } from "@/lib/verifier/core";
import { verifierEnv } from "@/lib/verifier/env";

export const runtime = "nodejs";
export const maxDuration = 300;

// POST { gigId } — reads checklist + delivery from chain, asks the AI, signs, and relays the verdict onchain.
export async function POST(req: Request) {
  try {
    const { gigId } = await req.json();
    if (!/^\d+$/.test(String(gigId))) return NextResponse.json({ error: "gigId must be a number" }, { status: 400 });
    const out = await verifyGig(verifierEnv(), BigInt(gigId), { submit: true });
    return NextResponse.json({ ...out.verdict, ...out });
  } catch (e: any) {
    const status = e instanceof VerifyError ? e.status : 500;
    return NextResponse.json({ error: e?.shortMessage || e?.message || "verifier error" }, { status });
  }
}
