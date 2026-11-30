// Independent check of circuit/safegig-payout.tapeout.json (the TapeOut canvas design file):
// validates it the way the canvas loader does (node types, pin handles) and runs all 256 inputs.
import fs from "node:fs";
import path from "node:path";

const f = JSON.parse(fs.readFileSync(path.join(__dirname, "safegig-payout.tapeout.json"), "utf8"));
const TYPES = ["input", "output", "const0", "const1", "nand", "latch", "ref"];
const byId = new Map<string, any>();
for (const n of f.nodes) {
  if (!TYPES.includes(n.type) || byId.has(n.id) || !Number.isFinite(n.position?.x)) throw new Error(`bad node ${n.id}`);
  byId.set(n.id, n);
}
const into = new Map<string, Record<string, string>>();
for (const e of f.edges) {
  const s = byId.get(e.source), t = byId.get(e.target);
  if (!s || !t || s.type === "output" || (e.sourceHandle ?? "out") !== "out") throw new Error(`bad edge source ${e.id}`);
  const okT = t.type === "nand" ? ["a", "b"].includes(e.targetHandle) : t.type === "output" ? e.targetHandle === "in" : false;
  if (!okT) throw new Error(`bad edge target ${e.id}`);
  const m = into.get(t.id) ?? {};
  if (m[e.targetHandle]) throw new Error(`pin wired twice ${t.id}.${e.targetHandle}`);
  m[e.targetHandle] = e.source;
  into.set(t.id, m);
}
const inputs = f.nodes.filter((n: any) => n.type === "input").sort((a: any, b: any) => a.data.index - b.data.index);
const outputs = f.nodes.filter((n: any) => n.type === "output").sort((a: any, b: any) => a.data.index - b.data.index);
const nNand = f.nodes.filter((n: any) => n.type === "nand").length;
const val = (id: string, v: Map<string, number>, stack = 0): number => {
  if (v.has(id)) return v.get(id)!;
  if (stack > 1000) throw new Error("loop");
  const n = byId.get(id);
  let r: number;
  if (n.type === "const0") r = 0;
  else if (n.type === "const1") r = 1;
  else if (n.type === "nand") { const p = into.get(id)!; r = val(p.a, v, stack + 1) & val(p.b, v, stack + 1) ? 0 : 1; }
  else if (n.type === "output") r = val(into.get(id)!.in, v, stack + 1);
  else throw new Error(`unexpected ${n.type}`);
  v.set(id, r);
  return r;
};
const pc = (m: number) => m.toString(2).split("").filter((c) => c === "1").length;
let ok = 0;
for (let m = 0; m < 256; m++) {
  const v = new Map<string, number>();
  inputs.forEach((n: any, i: number) => v.set(n.id, (m >> i) & 1));
  const bps = outputs.reduce((a: number, o: any, i: number) => a | (val(o.id, v) << i), 0);
  if (bps === pc(m) * 1250) ok++;
}
console.log(`design file: ${inputs.length} inputs, ${outputs.length} outputs, ${nNand} NAND -> tape-out burn ${nNand + outputs.length * 2} NAND`);
console.log(`design file check: ${ok}/256 input combinations give popcount*1250`);
if (ok !== 256) process.exit(1);
