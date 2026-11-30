"use client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { WagmiProvider, createConfig, http } from "wagmi";
// Import from @wagmi/core directly: the wagmi/connectors barrel pulls in heavy SDKs we do not use.
import { injected } from "@wagmi/core";
import { activeChain } from "@/lib/config";

export const wagmiConfig = createConfig({
  chains: [activeChain],
  // v1: injected browser wallets (OKX Wallet, MetaMask, Rabby…). WalletConnect is not wired in v1.
  connectors: [injected({ shimDisconnect: true })],
  transports: { [activeChain.id]: http(activeChain.rpcUrls.default.http[0]) },
  ssr: true,
});

export function Providers({ children }: { children: ReactNode }) {
  const [qc] = useState(() => new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: false, staleTime: 5_000 } } }));
  return (
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    </WagmiProvider>
  );
}
