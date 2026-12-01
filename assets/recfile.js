// Minimal parser for GNU recutils recfiles.
// Supports: comments (#), record sets (%rec:), descriptor fields (%...),
// multi-line values (+ continuation), and repeated fields.
// Shared by the browser (assets/app.js) and the validator (tools/validate.mjs).

const FIELD_RE = /^([a-zA-Z%][a-zA-Z0-9_]*):[ \t]?(.*)$/;

// Returns { types: { [name]: { descriptor, records } } }.
// Each record is { line, fields: { Name: [value, ...] } }.
// Records that appear before any %rec: go under the type "".
export function parseRec(text) {
  const types = {};
  let current = ensureType(types, "");
  let rec = null;
  let lastField = null;

  const flush = () => {
    if (!rec) return;
    if ("%rec" in rec.fields) {
      const name = rec.fields["%rec"][0].split(/\s+/)[0];
      current = ensureType(types, name);
      current.descriptor = rec.fields;
    } else {
      current.records.push(rec);
    }
    rec = null;
    lastField = null;
  };

  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.startsWith("#")) continue;
    if (line.trim() === "") { flush(); continue; }

    if (line.startsWith("+")) {
      if (!lastField) throw new SyntaxError(`line ${i + 1}: continuation with no field`);
      const vals = rec.fields[lastField];
      vals[vals.length - 1] += "\n" + line.slice(1).replace(/^ /, "");
      continue;
    }

    const m = FIELD_RE.exec(line);
    if (!m) throw new SyntaxError(`line ${i + 1}: expected "Field: value", got ${JSON.stringify(line)}`);
    if (!rec) rec = { line: i + 1, fields: {} };
    const [, name, value] = m;
    (rec.fields[name] ||= []).push(value);
    lastField = name;
  }
  flush();
  return { types };
}

function ensureType(types, name) {
  return (types[name] ||= { descriptor: {}, records: [] });
}

// Collapse a record's fields: single values become strings, repeated fields
// stay arrays. Fields listed in `multi` are always arrays.
export function flatten(rec, multi = []) {
  const out = {};
  for (const [k, v] of Object.entries(rec.fields)) {
    out[k] = multi.includes(k) || v.length > 1 ? v : v[0];
  }
  return out;
}

// Check records against their descriptor's %mandatory, %allowed, %key and
// %type (enum, real, int, date) rules. Returns a list of error strings.
export function validate(parsed) {
  const errors = [];
  for (const [typeName, { descriptor: d, records }] of Object.entries(parsed.types)) {
    const words = (f) => (d[f] || []).join(" ").split(/\s+/).filter(Boolean);
    const mandatory = words("%mandatory");
    const allowed = words("%allowed");
    const key = words("%key")[0];
    const fieldTypes = {};
    for (const t of d["%type"] || []) {
      const [names, kind, ...args] = t.trim().split(/\s+/);
      for (const n of names.split(",")) fieldTypes[n] = { kind, args };
    }

    const seen = new Set();
    for (const r of records) {
      const where = `${typeName || "(no type)"} record at line ${r.line}`;
      for (const f of mandatory) if (!(f in r.fields)) errors.push(`${where}: missing ${f}`);
      for (const f of Object.keys(r.fields)) {
        if (allowed.length && !allowed.includes(f)) errors.push(`${where}: field ${f} not allowed`);
        const t = fieldTypes[f];
        if (!t) continue;
        for (const v of r.fields[f]) {
          const bad = checkType(t, v.trim());
          if (bad) errors.push(`${where}: ${f} ${bad}`);
        }
      }
      if (key && r.fields[key]) {
        const k = r.fields[key][0];
        if (seen.has(k)) errors.push(`${where}: duplicate ${key} "${k}"`);
        seen.add(k);
      }
    }
  }
  return errors;
}

function checkType({ kind, args }, v) {
  switch (kind) {
    case "enum": return args.includes(v) ? null : `"${v}" is not one of: ${args.join(", ")}`;
    case "real": return /^-?\d+(\.\d+)?$/.test(v) ? null : `"${v}" is not a number`;
    case "int": return /^-?\d+$/.test(v) ? null : `"${v}" is not an integer`;
    case "date": return /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v)) ? null : `"${v}" is not a YYYY-MM-DD date`;
    default: return null;
  }
}
