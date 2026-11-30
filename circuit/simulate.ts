// Independent gate-level simulator. Reads ONLY circuit/popcount8-payout.json (never the builder),
// evaluates all 256 input combinations, checks payout == popcount * 1250, checks LATCH hold
// behaviour, and writes circuit/verification-table.csv.
import fs from "node:fs";
import path from "node:path";

type Gate = { id: string; type: "NAND" | "LATCH"; in: [string, string] };
const net = JSON.parse(fs.readFileSync(path.join(__dirname, "popcount8-payout.json"), "utf8"));
const gates: Gate[] = net.gates;

function evaluate(inputs: Record<string, number>, latchState: Record<string, number>) {
  const v: Record<string, number> = { CONST0: 0, ...inputs };
  for (const g of gates) {
    const [a, b] = g.in.map((s) => {
      if (!(s in v)) throw new Error(`gate ${g.id} reads undefined signal ${s} (netlist not topologically ordered)`);
      return v[s];
    });
    if (g.type === "NAND") v[g.id] = a & b ? 0 : 1;
    else v[g.id] = b ? a : latchState[g.id] ?? 0; // LATCH(d, en)
  }
  return v;
}
const readOut = (v: Record<string, number>) => net.outputs.reduce((acc: number, q: string, i: number) => acc | (v[q] << i), 0);
const popcount = (m: number) => m.toString(2).split("").filter((c) => c === "1").length;

const rows = ["input_bits(x7..x0),items_passed,expected_bps,circuit_bps,match"];
let pass = 0;
let latch: Record<string, number> = {};
for (let m = 0; m < 256; m++) {
  const inputs: Record<string, number> = { en: 1 };
  for (let i = 0; i < 8; i++) inputs[`x${i}`] = (m >> i) & 1;
  const v = evaluate(inputs, latch);
  const got = readOut(v);
  const want = popcount(m) * 1250;
  if (got === want) pass++;
  rows.push(`${m.toString(2).padStart(8, "0")},${popcount(m)},${want},${got},${got === want ? "OK" : "FAIL"}`);
  latch = Object.fromEntries(net.outputs.map((q: string) => [q, v[q]]));
}

// Hold test: latch 6/8 (7500), then flip inputs to all-zero with en=0 -> output must stay 7500.
let st: Record<string, number> = {};
const load = (m: number, en: number) => {
  const inputs: Record<string, number> = { en };
  for (let i = 0; i < 8; i++) inputs[`x${i}`] = (m >> i) & 1;
  const v = evaluate(inputs, st);
  st = Object.fromEntries(net.outputs.map((q: string) => [q, v[q]]));
  return readOut(v);
};
const loaded = load(0b00111111, 1);
const held = load(0, 0);
const released = load(0, 1);
const holdOk = loaded === 7500 && held === 7500 && released === 0;

fs.writeFileSync(path.join(__dirname, "verification-table.csv"), rows.join("\n") + "\n");
console.log(`netlist: ${net.gateCount.NAND} NAND + ${net.gateCount.LATCH} LATCH`);
console.log(`combinational check: ${pass}/256 input combinations match popcount*1250`);
console.log(`latch hold check: load 7500 -> inputs to 0 with en=0 -> ${held} ; en=1 -> ${released} : ${holdOk ? "OK" : "FAIL"}`);
if (pass !== 256 || !holdOk) process.exit(1);
