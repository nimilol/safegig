"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ConnectButton } from "./ConnectButton";

const links = [
  { href: "/", label: "Gigs" },
  { href: "/my", label: "My gigs" },
];

export function Nav() {
  const path = usePathname();
  return (
    <header className="border-b border-line">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-4 sm:px-6">
        <div className="flex items-center gap-6">
          <Link href="/" className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-bottle font-display text-lg font-bold text-bone">S</span>
            <span className="font-display text-xl font-semibold tracking-tight">
              Safe<span className="text-vermillion">Gig</span>
            </span>
          </Link>
          <nav className="hidden gap-1 sm:flex">
            {links.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className={`rounded-md px-3 py-1.5 text-sm font-medium ${path === l.href ? "bg-bottle-soft text-ink" : "text-muted hover:text-ink"}`}
              >
                {l.label}
              </Link>
            ))}
          </nav>
        </div>
        <ConnectButton />
      </div>
      <nav className="flex gap-1 px-4 pb-3 sm:hidden">
        {links.map((l) => (
          <Link key={l.href} href={l.href} className={`rounded-md px-3 py-1.5 text-sm font-medium ${path === l.href ? "bg-bottle-soft" : "text-muted"}`}>
            {l.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
