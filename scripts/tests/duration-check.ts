// Regression cases for the deterministic video-length rule (run: npx tsx scripts/tests/duration-check.ts)
import { durationCheck } from "../../frontend/lib/verifier/core";
const cases: [string, number, boolean | null][] = [
  ["the video must be in the range of 15s - 60s", 35.4, true],
  ["the video must be in the range of 15s - 60s", 61.5, false],
  ["the video must be in the range of 15s - 60s", 12, false],
  ["video between 15 and 60 seconds", 61.5, false],
  ["video between 15 and 60 seconds", 40, true],
  ["1-2 minutes long", 90, true],
  ["1–2 minutes long", 150, false],
  ["15s to 1 min", 59, true],
  ["from 20 to 40 seconds", 41, true],
  ["30-second video", 31, true],
  ["30-second video", 26, false],
  ["15-second video", 15.2, true],
  ["video should be less than one minute", 58, true],
  ["video should be less than one minute", 64, false],
  ["at least 15 seconds", 14.5, true],
  ["half a minute clip", 29, true],
  ["30 seconds and shows 3 scenes", 31, true],
  ["logo in PNG", 10, null],
];
let bad = 0;
for (const [item, d, want] of cases) {
  const r = durationCheck(item, d);
  const got = r ? r.pass : null;
  const ok = got === want;
  if (!ok) bad++;
  console.log(`${ok ? "✔" : "✘"} ${JSON.stringify(item)} @ ${d}s -> ${got}${r ? ` (${r.evidence})` : ""}`);
}
console.log(bad ? `${bad} FAILED` : `all ${cases.length} passed`);
process.exit(bad ? 1 : 0);
