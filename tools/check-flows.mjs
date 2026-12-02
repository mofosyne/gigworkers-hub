// Checks that urgent.rec's flow links point at real nodes and checks.
// Run: node tools/check-flows.mjs
import { readFileSync } from "node:fs";
import { parseRec, flatten } from "../assets/recfile.js";

const rec = parseRec(readFileSync(new URL("../data/urgent.rec", import.meta.url), "utf8"));
const steps = rec.types.Step.records.map((r) => flatten(r, ["Checks"]));
const checks = new Set(rec.types.Check.records.map((r) => flatten(r).Id));
const ids = new Set(steps.map((s) => s.Id));
const errors = [];
for (const s of steps) {
  for (const k of ["Yes", "No", "Unsure", "Next", "Parent"]) if (s[k] && !ids.has(s[k])) errors.push(`${s.Id}: ${k} -> missing ${s[k]}`);
  for (const c of [s.LogCheck, ...(s.Checks || [])].filter(Boolean)) if (!checks.has(c)) errors.push(`${s.Id}: check ${c} missing`);
  if (s.Kind === "question" && !(s.Yes && s.No)) errors.push(`${s.Id}: question needs Yes and No`);
  if ((s.Kind === "action" || s.Kind === "item") && !(s.Source && s.Checked)) errors.push(`${s.Id}: needs Source and Checked`);
  if (s.Kind === "item" && !s.Parent) errors.push(`${s.Id}: item needs Parent`);
}
if (errors.length) { console.error(errors.join("\n")); process.exit(1); }
console.log(`urgent.rec flows OK (${steps.length} nodes)`);
