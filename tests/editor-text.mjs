// Editor text edits must not disturb the data files: a no-op rewrite of every
// record, insert+delete, and rename there-and-back all give the file back exactly.
// Run: node tests/editor-text.mjs  (also run by tests/e2e.py)
import { readFileSync } from "node:fs";
import { parseRec, flatten } from "../assets/recfile.js";
import { _text } from "../assets/editor.js";
for (const [file, type, multi] of [["urgent.rec","Step",["Checks","Ready"]],["triage.rec","Triage",[]]]) {
  const text = readFileSync(new URL(`../data/${file}`, import.meta.url), "utf8");
  const p = parseRec(text); const allowed = p.types[type].descriptor["%allowed"].join(" ").split(/\s+/);
  let t = text, diffs = 0;
  for (const r of p.types[type].records) { const f = flatten(r, multi); const t2 = _text.updateRecord(t, f.Id, f, allowed); if (t2 !== t) { diffs++; if (diffs < 3) { const a=t.split("\n"), b=t2.split("\n"); const i=a.findIndex((l,j)=>l!==b[j]); console.log(file, f.Id, JSON.stringify(a[i]), "=>", JSON.stringify(b[i])); } } t = t2; }
  if (t !== text) { console.error(file, "no-op rewrite changed the file"); process.exit(1); }
  // insert + delete returns to original
  const t3 = _text.deleteRecord(_text.insertRecord(text, p.types[type].records[0].fields.Id[0], { Id: "zz-test", Kind: "end", Order: "99", Title: "T" }, allowed), "zz-test");
  if (t3 !== text) { console.error(file, "insert+delete changed the file"); process.exit(1); }
  const t4 = _text.renameId(_text.renameId(text, "start", "begin"), "begin", "start");
  if (t4 !== text) { console.error(file, "rename round trip changed the file"); process.exit(1); }
}
console.log("editor text edits round-trip OK");
