"use client";
import { useEffect, useRef, useState } from "react";
import { useAccount, useConnect, useDisconnect, useSwitchChain } from "wagmi";
import { activeChain } from "@/lib/config";
import { short } from "@/lib/format";

export function ConnectButton() {
  const { address, isConnected, chainId } = useAccount();
  const { connectors, connect, isPending, error } = useConnect();
  const { disconnect } = useDisconnect();
  const { switchChain, isPending: switching } = useSwitchChain();
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    const h = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("click", h);
    return () => document.removeEventListener("click", h);
  }, []);

  if (!mounted) return <div className="h-10 w-36" />;

  if (isConnected && chainId !== activeChain.id) {
    return (
      <button className="btn-accent" disabled={switching} onClick={() => switchChain({ chainId: activeChain.id })}>
        {switching ? "Switching…" : `Switch to ${activeChain.name}`}
      </button>
    );
  }
  if (isConnected) {
    return (
      <button className="btn-ghost font-mono" onClick={() => disconnect()} title="Disconnect">
        <span className="h-2 w-2 rounded-full bg-bottle" /> {short(address)}
      </button>
    );
  }
  return (
    <div className="relative" ref={ref}>
      <button className="btn-primary" disabled={isPending} onClick={() => setOpen((o) => !o)}>
        {isPending ? "Connecting…" : "Connect wallet"}
      </button>
      {open && (
        <div className="absolute right-0 z-20 mt-2 w-64 rounded-xl border border-line bg-paper p-2 shadow-lg">
          {connectors.map((c) => (
            <button
              key={c.uid}
              className="w-full rounded-lg px-3 py-2.5 text-left text-sm font-medium hover:bg-bottle-soft"
              onClick={() => { connect({ connector: c, chainId: activeChain.id }); setOpen(false); }}
            >
              {c.name === "Injected" ? "Browser wallet (OKX Wallet, MetaMask…)" : c.name}
            </button>
          ))}
          {error && <p className="px-3 py-2 text-xs text-vermillion">{error.message.split("\n")[0]}</p>}
        </div>
      )}
    </div>
  );
}
