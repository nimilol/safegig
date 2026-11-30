"use client";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import { usePublicClient, useWriteContract } from "wagmi";
import type { Hex, PublicClient } from "viem";
import { activeChain, ESCROW_ADDRESS, TOKEN_ADDRESS, isConfigured, explorerTx } from "./config";
import { findVerdictTx, readAllGigs, readGig, readLatestReport, readMeta } from "./gigs";
import { escrowAbi, tokenAbi } from "./abi";
import { errMsg } from "./format";

export function useGigs() {
  const client = usePublicClient({ chainId: activeChain.id }) as PublicClient | undefined;
  return useQuery({
    queryKey: ["gigs", ESCROW_ADDRESS],
    enabled: !!client && isConfigured,
    queryFn: () => readAllGigs(client!),
    refetchInterval: 15_000,
  });
}

export function useGig(id: bigint | null) {
  const client = usePublicClient({ chainId: activeChain.id }) as PublicClient | undefined;
  return useQuery({
    queryKey: ["gig", ESCROW_ADDRESS, id?.toString()],
    enabled: !!client && isConfigured && id !== null,
    refetchInterval: 10_000,
    queryFn: async () => {
      const gig = await readGig(client!, id!);
      if (!gig) return null;
      const [meta, verdict, locked, rejections] = await Promise.all([
        readMeta(client!, id!),
        gig.verdictAt > 0n ? readLatestReport(client!, id!, ESCROW_ADDRESS, gig.finalized) : Promise.resolve(null),
        client!.readContract({ address: TOKEN_ADDRESS, abi: tokenAbi, functionName: "balanceOf", args: [ESCROW_ADDRESS] }) as Promise<bigint>,
        client!.readContract({ address: ESCROW_ADDRESS, abi: escrowAbi, functionName: "getRejections", args: [id!] }) as Promise<bigint>,
      ]);
      return { gig, meta: meta?.meta ?? null, verdict, escrowBalance: locked, rejections: Number(rejections) };
    },
  });
}

export function useVerdictTx(id: bigint | null, verdictAt: bigint | undefined) {
  const client = usePublicClient({ chainId: activeChain.id }) as PublicClient | undefined;
  return useQuery({
    queryKey: ["verdictTx", ESCROW_ADDRESS, id?.toString(), verdictAt?.toString()],
    enabled: !!client && isConfigured && id !== null && !!verdictAt,
    staleTime: Infinity,
    queryFn: async () => (await findVerdictTx(client!, id!, verdictAt!)) ?? null,
  });
}

export type TxStatus = { state: "idle" | "wallet" | "pending" | "confirmed" | "failed"; hash?: Hex; error?: string; label?: string };

/** Wraps a contract write: wallet prompt -> pending (with explorer link) -> confirmed / failed. */
export function useTx() {
  const client = usePublicClient({ chainId: activeChain.id });
  const { writeContractAsync } = useWriteContract();
  const [status, setStatus] = useState<TxStatus>({ state: "idle" });

  const run = useCallback(
    async (label: string, args: Parameters<typeof writeContractAsync>[0]) => {
      setStatus({ state: "wallet", label });
      try {
        const hash = await writeContractAsync({ ...args, chainId: activeChain.id } as any);
        setStatus({ state: "pending", hash, label });
        const r = await client!.waitForTransactionReceipt({ hash });
        if (r.status !== "success") throw new Error("Transaction reverted");
        setStatus({ state: "confirmed", hash, label });
        return hash;
      } catch (e) {
        setStatus((s) => ({ state: "failed", hash: s.hash, error: errMsg(e), label }));
        throw e;
      }
    },
    [client, writeContractAsync],
  );
  return { status, run, reset: () => setStatus({ state: "idle" }), link: status.hash ? explorerTx(status.hash) : undefined };
}
