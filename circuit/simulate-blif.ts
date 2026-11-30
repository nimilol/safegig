// Independent check: parses circuit/safegig-payout.blif ITSELF (generic .names truth tables) and
// verifies all 256 inputs give payout_bps = popcount * 1250.
import fs from "node:fs";
import path from "node:path";

const text = fs.readFileSync(path.join(__dirname, "safegig-payout.blif"), "utf8");
let inputs: string[] = [], outputs: string[] = [];
const tables: { ins: string[]; out: string; rows: [string, string][] }[] = [];
let cur: (typeof tables)[number] | null = null;
for (const raw of text.split("\n")) {
  const line = raw.replace(/#.*/, "").trim();
  if (!line) continue;
  const t = line.split(/\s+/);
  if (t[0] === ".inputs") inputs = t.slice(1);
  else if (t[0] === ".outputs") outputs = t.slice(1);
  else if (t[0] === ".names") { cur = { ins: t.slice(1, -1), out: t[t.length - 1], rows: [] }; tables.push(cur); }
  else if (t[0] === ".model" || t[0] === ".end") cur = null;
  else if (cur) cur.rows.push(cur.ins.length ? [t[0], t[1]] : ["", t[0]]);
}
function evalAll(vals: Record<string, number>) {
  const v = { ...vals };
  let pending = [...tables];
  while (pending.length) {
    const next = pending.filter((tb) => {
      if (!tb.ins.every((s) => s in v)) return true;
      // BLIF: rows list either the ON-set (output column 1) or the OFF-set (output column 0); no rows = constant 0.
      const match = tb.rows.some(([pat]) => [...pat].every((c, i) => c === "-" || Number(c) === v[tb.ins[i]]));
      const offSet = tb.rows.length > 0 && tb.rows[0][1] === "0";
      v[tb.out] = offSet ? (match ? 0 : 1) : match ? 1 : 0;
      return false;
    });
    if (next.length === pending.length) throw new Error("combinational loop or undefined signal");
    pending = next;
  }
  return v;
}
const pc = (m: number) => m.toString(2).split("").filter((c) => c === "1").length;
let ok = 0;
for (let m = 0; m < 256; m++) {
  const vals: Record<string, number> = {};
  inputs.forEach((x, i) => (vals[x] = (m >> i) & 1));
  const v = evalAll(vals);
  const bps = outputs.reduce((a, q, i) => a | (v[q] << i), 0);
  if (bps === pc(m) * 1250) ok++;
  else console.log("MISMATCH", m, bps);
}
const nand2 = tables.filter((t) => t.ins.length === 2).length;
console.log(`BLIF: ${inputs.length} inputs, ${outputs.length} outputs, ${tables.length} tables (${nand2} two-input NAND)`);
console.log(`BLIF check: ${ok}/256 input combinations give popcount*1250`);
if (ok !== 256) process.exit(1);
