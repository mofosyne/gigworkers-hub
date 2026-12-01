#!/usr/bin/env node
// Validate the map data, and optionally export it as JSON.
//
//   node tools/validate.mjs                 check every data/*.rec
//   node tools/validate.mjs --json out.json also write a JSON export
//   node tools/validate.mjs path/to/file.rec

import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseRec, validate, flatten } from "../assets/recfile.js";

const args = process.argv.slice(2);
const jsonIdx = args.indexOf("--json");
const jsonOut = jsonIdx >= 0 ? args.splice(jsonIdx, 2)[1] : null;
const dataDir = new URL("../data/", import.meta.url).pathname;
const files = args.length
  ? args
  : readdirSync(dataDir).filter((f) => f.endsWith(".rec")).sort().map((f) => join(dataDir, f));

const inRange = (lat, lon) => lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180;
const out = {};
let failed = false;

for (const file of files) {
  let parsed;
  try {
    parsed = parseRec(readFileSync(file, "utf8"));
  } catch (e) {
    console.error(`${file}: ${e.message}`);
    failed = true;
    continue;
  }

  const errors = validate(parsed);

  // Extra checks the recfile descriptors can't express.
  for (const [type, { records }] of Object.entries(parsed.types)) {
    for (const r of records) {
      if (!r.fields.Lat) continue;
      if (!inRange(+r.fields.Lat[0], +r.fields.Lon?.[0]))
        errors.push(`${type} record at line ${r.line}: coordinates out of range`);
    }
  }
  for (const r of parsed.types.Route?.records || []) {
    const pts = r.fields.Point || [];
    if (pts.length < 2) errors.push(`Route record at line ${r.line}: needs at least 2 Point fields`);
    for (const p of pts) {
      const [lat, lon, extra] = p.trim().split(/\s+/).map(Number);
      if (extra !== undefined || !inRange(lat, lon) || isNaN(lat + lon))
        errors.push(`Route record at line ${r.line}: bad Point "${p}" (want "lat lon")`);
    }
  }

  if (errors.length) {
    for (const e of errors) console.error(`${file}: ${e}`);
    failed = true;
    continue;
  }

  const summary = Object.entries(parsed.types)
    .filter(([name]) => name)
    .map(([name, { records }]) => `${records.length} ${name}`)
    .join(", ");
  console.log(`${file}: OK (${summary})`);

  for (const [name, { records }] of Object.entries(parsed.types)) {
    if (name) out[name] = records.map((r) => flatten(r, ["Tag", "Point"]));
  }
}

if (failed) {
  console.error("\nProblems found.");
  process.exit(1);
}

if (jsonOut) {
  writeFileSync(jsonOut, JSON.stringify(out, null, 2) + "\n");
  console.log(`wrote ${jsonOut}`);
}
