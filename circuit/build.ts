// Builds the SafeGig payout circuit as a NAND + LATCH netlist and writes circuit/popcount8-payout.json.
// Inputs:  x0..x7 (checklist item pass bits), en (latch enable)
// Outputs: q0..q13 = payout in basis points (popcount * 1250, 0..10000), held in LATCHes.
// Only two primitives are used: NAND(a,b) and LATCH(d,en) (transparent when en=1, holds when en=0).
import fs from "node:fs";
import path from "node:path";

type Gate = { id: string; type: "NAND" | "LATCH"; in: [string, string]; note?: string };
const gates: Gate[] = [];
let n = 0;
const nand = (a: string, b: string, note?: string) => {
  const id = `g${++n}`;
  gates.push({ id, type: "NAND", in: [a, b], note });
  return id;
};
const not = (a: string) => nand(a, a);
const and = (a: string, b: string) => not(nand(a, b));
const or = (a: string, b: string) => nand(not(a), not(b));
const xor = (a: string, b: string) => {
  const m = nand(a, b);
  return nand(nand(a, m), nand(b, m));
};
const halfAdder = (a: string, b: string) => {
  const m = nand(a, b);
  const sum = nand(nand(a, m), nand(b, m));
  return { sum, carry: not(m) };
};
const fullAdder = (a: string, b: string, c: string) => {
  // classic 9-NAND full adder
  const m1 = nand(a, b);
  const m2 = nand(a, m1);
  const m3 = nand(b, m1);
  const s1 = nand(m2, m3); // a xor b
  const m4 = nand(s1, c);
  const m5 = nand(s1, m4);
  const m6 = nand(c, m4);
  const sum = nand(m5, m6);
  const carry = nand(m4, m1);
  return { sum, carry };
};
const andN = (xs: string[]) => xs.reduce((acc, x) => and(acc, x));
const orN = (xs: string[]) => xs.reduce((acc, x) => or(acc, x));

const X = Array.from({ length: 8 }, (_, i) => `x${i}`);

// ---- 1. popcount(x0..x7) -> 4-bit count b3 b2 b1 b0 (0..8)
const fa1 = fullAdder(X[0], X[1], X[2]);
const fa2 = fullAdder(X[3], X[4], X[5]);
const ha1 = halfAdder(X[6], X[7]);
const w1 = fullAdder(fa1.sum, fa2.sum, ha1.sum); // weight-1 column
const b0 = w1.sum;
const w2a = fullAdder(fa1.carry, fa2.carry, ha1.carry); // weight-2 column
const w2b = halfAdder(w2a.sum, w1.carry);
const b1 = w2b.sum;
const w4 = halfAdder(w2a.carry, w2b.carry); // weight-4 column
const b2 = w4.sum;
const b3 = w4.carry;

// ---- 2. decode count (0..8) to one-hot d0..d8
const bits = [b0, b1, b2, b3];
const nbits = bits.map(not);
const lit = (k: number) => [0, 1, 2, 3].map((i) => ((k >> i) & 1 ? bits[i] : nbits[i]));
const d = Array.from({ length: 9 }, (_, k) => andN(lit(k)));

// ---- 3. payout bps = count * 1250 -> 14 output bits, each an OR of the one-hot lines
const OUT_BITS = 14; // 10000 < 2^14
const outs: string[] = [];
for (let bit = 0; bit < OUT_BITS; bit++) {
  const terms = d.filter((_, k) => ((k * 1250) >> bit) & 1);
  if (terms.length === 0) outs.push("CONST0");
  else outs.push(orN(terms));
}

// ---- 4. output LATCHes: hold the payout when en = 0
const q = outs.map((o, i) => {
  const id = `q${i}`;
  gates.push({ id, type: "LATCH", in: [o === "CONST0" ? "CONST0" : o, "en"], note: `payout bit ${i} (weight ${1 << i})` });
  return id;
});

const netlist = {
  name: "SafeGig payout circuit v1 (popcount8 -> bps)",
  rule: "payout_bps = popcount(x0..x7) * 10000 / 8 = popcount * 1250",
  primitives: { NAND: "out = !(a & b)", LATCH: "if en then q = d else q holds (transparent D-latch)" },
  inputs: [...X, "en"],
  constants: { CONST0: 0 },
  outputs: q,
  internal: { count: [b0, b1, b2, b3], oneHot: d },
  gateCount: {
    NAND: gates.filter((g) => g.type === "NAND").length,
    LATCH: gates.filter((g) => g.type === "LATCH").length,
  },
  gates,
};
const out = path.join(__dirname, "popcount8-payout.json");
fs.writeFileSync(out, JSON.stringify(netlist, null, 2));
console.log(`wrote ${out}: ${netlist.gateCount.NAND} NAND + ${netlist.gateCount.LATCH} LATCH`);
