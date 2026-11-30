import { formatUnits, parseUnits } from "viem";
import { TOKEN_DECIMALS, TOKEN_SYMBOL } from "./config";

export const fmtAmount = (v: bigint) => {
  const s = formatUnits(v, TOKEN_DECIMALS);
  const [i, d = ""] = s.split(".");
  return `${Number(i).toLocaleString("en-US")}${d ? "." + d.slice(0, 2).padEnd(2, "0") : ""} ${TOKEN_SYMBOL}`;
};
export const parseAmount = (s: string) => parseUnits(s || "0", TOKEN_DECIMALS);
export const short = (a?: string) => (a ? `${a.slice(0, 6)}…${a.slice(-4)}` : "");
export const pct = (bps: number) => `${(bps / 100).toFixed(bps % 100 ? 2 : 0)}%`;
export const fmtTime = (unix: bigint | number) =>
  new Date(Number(unix) * 1000).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

export function relative(unix: number, now = Date.now() / 1000) {
  const d = unix - now;
  const a = Math.abs(d);
  const unit = a >= 86400 ? [Math.round(a / 86400), "day"] : a >= 3600 ? [Math.round(a / 3600), "hour"] : [Math.max(1, Math.round(a / 60)), "minute"];
  const label = `${unit[0]} ${unit[1]}${unit[0] === 1 ? "" : "s"}`;
  return d >= 0 ? `in ${label}` : `${label} ago`;
}

export function errMsg(e: unknown) {
  const m = (e as any)?.shortMessage || (e as any)?.message || String(e);
  const custom = /reverted with the following reason:\s*(.+)/.exec(m)?.[1] || /Error: (\w+)\(/.exec(m)?.[1];
  if (/User rejected|denied/i.test(m)) return "You rejected the request in your wallet.";
  return custom ? `Transaction failed: ${custom}` : m.split("\n")[0].slice(0, 220);
}
