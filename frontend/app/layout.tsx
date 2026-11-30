import type { Metadata } from "next";
import { Fraunces, Inter } from "next/font/google";
import "./globals.css";
import { Providers } from "./providers";
import { Nav } from "@/components/Nav";
import { activeChain, IS_TESTNET } from "@/lib/config";

const display = Fraunces({ subsets: ["latin"], variable: "--font-display", weight: ["500", "600", "700"] });
const sans = Inter({ subsets: ["latin"], variable: "--font-sans" });

export const metadata: Metadata = {
  title: "SafeGig",
  description: "Escrow for creators and freelancers on X Layer. Money locks first, an AI checks the agreed checklist, pay is fair to both sides.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${sans.variable}`}>
      <body className="min-h-screen font-sans">
        <Providers>
          {IS_TESTNET && (
            <div className="bg-bottle text-center text-xs text-bone">
              <span className="inline-block px-4 py-1.5">
                {activeChain.name} · demo funds only (dUSD has no value) · contracts unaudited
              </span>
            </div>
          )}
          <Nav />
          <main className="mx-auto w-full max-w-5xl px-4 pb-24 pt-6 sm:px-6">{children}</main>
          <footer className="mx-auto max-w-5xl px-4 pb-10 text-xs text-muted sm:px-6">
            SafeGig · built for X Layer TapeOut Accelerate · AI verdicts are off-circuit and signed; payouts are deterministic onchain.
          </footer>
        </Providers>
      </body>
    </html>
  );
}
