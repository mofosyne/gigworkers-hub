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

// triage.rec (home "Not sure?" guide): links resolve, ends go to a screen,
// and every question is reachable from start.
const tri = parseRec(readFileSync(new URL("../data/triage.rec", import.meta.url), "utf8")).types.Triage.records.map((r) => flatten(r));
const tids = new Set(tri.map((t) => t.Id));
for (const t of tri) {
  for (const k of ["Yes", "No", "Unsure"]) if (t[k] && !tids.has(t[k])) errors.push(`triage ${t.Id}: ${k} -> missing ${t[k]}`);
  if (t.Kind === "question" && !(t.Yes && t.No)) errors.push(`triage ${t.Id}: question needs Yes and No`);
  if (t.Kind === "end" && !t.Go) errors.push(`triage ${t.Id}: end needs Go`);
}
const seen = new Set();
const walk = (id) => { if (!id || seen.has(id)) return; seen.add(id); const t = tri.find((x) => x.Id === id); if (t) ["Yes", "No", "Unsure"].forEach((k) => walk(t[k])); };
walk("start");
for (const t of tri) if (!seen.has(t.Id)) errors.push(`triage ${t.Id}: not reachable from start`);

if (errors.length) { console.error(errors.join("\n")); process.exit(1); }
console.log(`urgent.rec flows OK (${steps.length} nodes); triage.rec OK (${tri.length} nodes)`);
