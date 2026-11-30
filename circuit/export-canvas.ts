// Exports the payout circuit in the TapeOut canvas's native design format ("Open design file…"):
// {format:"tapeout-canvas", v:1, nodes:[input|output|const0|nand], edges:[source,sourceHandle,target,targetHandle]}.
// One canvas NAND per netlist NAND, so tape-out burns 208 NAND + 2 output buffers per output = 236.
import fs from "node:fs";
import path from "node:path";

type Gate = { id: string; type: "NAND" | "LATCH"; in: [string, string] };
const net = JSON.parse(fs.readFileSync(path.join(__dirname, "popcount8-payout.json"), "utf8"));
const gates: Gate[] = net.gates;
const nands = gates.filter((g) => g.type === "NAND");
const outs = gates.filter((g) => g.type === "LATCH"); // q_i <- driver (latch dropped: combinational version)

// depth for layout
const depth = new Map<string, number>();
for (let i = 0; i < 8; i++) depth.set(`x${i}`, 0);
depth.set("CONST0", 0);
for (const g of nands) depth.set(g.id, Math.max(depth.get(g.in[0])!, depth.get(g.in[1])!) + 1);
const maxDepth = Math.max(...nands.map((g) => depth.get(g.id)!));
const rowAt = new Map<number, number>();
const pos = (d: number) => {
  const r = rowAt.get(d) ?? 0;
  rowAt.set(d, r + 1);
  return { x: 80 + d * 140, y: 60 + r * 70 };
};

const nodes: any[] = [];
const id = (s: string) => (s === "CONST0" ? "c0" : s);
for (let i = 0; i < 8; i++) nodes.push({ id: `x${i}`, type: "input", position: pos(0), data: { index: i, value: 0 } });
const needConst = outs.some((o) => o.in[0] === "CONST0");
if (needConst) nodes.push({ id: "c0", type: "const0", position: pos(0), data: {} });
for (const g of nands) nodes.push({ id: g.id, type: "nand", position: pos(depth.get(g.id)!), data: {} });
outs.forEach((o, i) => nodes.push({ id: o.id, type: "output", position: pos(maxDepth + 1), data: { index: i } }));

const edges: any[] = [];
let e = 0;
for (const g of nands) {
  edges.push({ id: `e${e++}`, source: id(g.in[0]), sourceHandle: "out", target: g.id, targetHandle: "a" });
  edges.push({ id: `e${e++}`, source: id(g.in[1]), sourceHandle: "out", target: g.id, targetHandle: "b" });
}
for (const o of outs) edges.push({ id: `e${e++}`, source: id(o.in[0]), sourceHandle: "out", target: o.id, targetHandle: "in" });

const file = { format: "tapeout-canvas", v: 1, at: Date.now(), name: "SafeGig payout (popcount x 1250)", nodes, edges };
fs.writeFileSync(path.join(__dirname, "safegig-payout.tapeout.json"), JSON.stringify(file));
console.log(`wrote circuit/safegig-payout.tapeout.json: ${nodes.length} nodes (${nands.length} NAND), ${edges.length} edges, expected burn ${nands.length + outs.length * 2} NAND`);
