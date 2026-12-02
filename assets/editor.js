// Story map editor (#/edit). Desktop first. Edits go straight into the
// recfile text (comments and record order kept) and are stored as an
// imported copy in this tab, so the whole app previews them. Warnings never
// block; "Download all (.zip)" gives the files to send to the maintainer.
//
// One-way: text -> parse -> draw. Every action changes the text, then redraws.

import { parseRec, flatten } from "./recfile.js";

const LINK_FIELDS = ["Yes", "No", "Unsure", "Next"];
const LINK_LABEL = { Yes: "Yes", No: "No", Unsure: "Not sure", Next: "Next" };
const PORT = { Yes: "Y", No: "N", Unsure: "?", Next: "→" };
const MULTI = { "urgent.rec": ["Checks", "Ready"], "triage.rec": [] };
const BOX = { w: 232, h: 104, gx: 216, gy: 30, pad: 24 };
// Each gap has a chip lane (jump chips, at their own handle's row) and then a
// bend lane, where drawn arrows change height. Arrows never cross the chips.
const CHIP_LANE = 160;

// ---- Recfile text edits: find a record's block of lines and rewrite it ----

const splitLines = (text) => text.replace(/\r\n?/g, "\n").split("\n");

function recordBlock(lines, id) {
  const i = lines.findIndex((l) => l === `Id: ${id}`);
  if (i < 0) return null;
  let start = i, end = i;
  while (start > 0 && lines[start - 1].trim() !== "") start--;
  while (end < lines.length - 1 && lines[end + 1].trim() !== "") end++;
  return [start, end + 1];
}

function fieldLines(name, value) {
  return String(value).split("\n").map((v, i) => (i ? `+ ${v}` : `${name}: ${v}`).replace(/ +$/, ""));
}

// fields: { Name: string | string[] }. Keeps the record's comment lines and
// field order; new fields go in `order` (the schema's %allowed) order.
function serialise(oldLines, fields, order) {
  const comments = oldLines.filter((l) => l.startsWith("#"));
  const seen = [];
  for (const l of oldLines) { const m = /^([A-Za-z][A-Za-z0-9_]*):/.exec(l); if (m && !seen.includes(m[1])) seen.push(m[1]); }
  const names = [...seen, ...order.filter((n) => !seen.includes(n))].filter((n) => n in fields);
  const out = [...comments];
  for (const n of names) {
    const vals = (Array.isArray(fields[n]) ? fields[n] : [fields[n]]).filter((v) => v !== undefined && v !== null && String(v).trim() !== "");
    for (const v of vals) out.push(...fieldLines(n, v));
  }
  return out;
}

function updateRecord(text, id, fields, order) {
  const lines = splitLines(text);
  const b = recordBlock(lines, id);
  if (!b) return text;
  lines.splice(b[0], b[1] - b[0], ...serialise(lines.slice(b[0], b[1]), fields, order));
  return lines.join("\n");
}

function insertRecord(text, afterId, fields, order) {
  const lines = splitLines(text);
  const b = afterId && recordBlock(lines, afterId);
  const at = b ? b[1] : lines.length;
  lines.splice(at, 0, "", ...serialise([], fields, order));
  return lines.join("\n").replace(/\n{3,}/g, "\n\n");
}

function deleteRecord(text, id) {
  const lines = splitLines(text);
  const b = recordBlock(lines, id);
  if (!b) return text;
  const extra = lines[b[1]] !== undefined && lines[b[1]].trim() === "" ? 1 : 0;
  lines.splice(b[0], b[1] - b[0] + extra);
  return lines.join("\n");
}

// Rename an Id and every link to it in the same file.
function renameId(text, from, to) {
  const esc = from.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return text.replace(new RegExp(`^(Id|Yes|No|Unsure|Next|Parent): ${esc}$`, "gm"), `$1: ${to}`);
}

// ---- The editor ----

// Undo history lives for the whole tab, so leaving the editor to check a
// screen and coming back keeps it.
const history = [];

export function editorView(app) {
  const { el, data, dataText, setImported, checkImport, downloadAll, toast, FLOWS } = app;

  // Canvases: each flow's scene and after phases, plus the home guide.
  const canvases = [
    ...FLOWS.flatMap((f) => [
      { key: `${f.id}-now`, file: "urgent.rec", type: "Step", label: `${f.label}: at the scene`, fixed: { Flow: f.id, Phase: "now" }, kinds: ["question", "action", "end"] },
      { key: `${f.id}-after`, file: "urgent.rec", type: "Step", label: `${f.label}: after`, fixed: { Flow: f.id, Phase: "after" }, kinds: ["question", "group", "item"] },
    ]),
    { key: "triage", file: "triage.rec", type: "Triage", label: "Home: \"Not sure?\"", fixed: {}, kinds: ["question", "end"] },
  ];
  let cv = canvases.find((c) => c.key === sessionGet("editor:canvas")) || canvases[0];
  let selected = null;
  const texts = {};

  const root = el("div", { class: "editor" }, el("p", {}, "Loading…"));
  Promise.all(["urgent.rec", "triage.rec"].map(async (f) => { texts[f] = await dataText(f); })).then(draw);

  function sessionGet(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }
  function sessionSet(k, v) { try { sessionStorage.setItem(k, v); } catch (e) {} }

  // Parsed view of the current canvas's file.
  const parsed = (file) => parseRec(texts[file]);
  const schema = (file, type) => parsed(file).types[type].descriptor;
  const words = (d, k) => (d[k] || []).join(" ").split(/\s+/).filter(Boolean);
  const enums = (d) => Object.fromEntries((d["%type"] || []).map((t) => t.trim().split(/\s+/)).filter((t) => t[1] === "enum").flatMap(([names, , ...vals]) => names.split(",").map((n) => [n, vals])));
  const dateFields = (d) => (d["%type"] || []).map((t) => t.trim().split(/\s+/)).filter((t) => t[1] === "date").flatMap(([n]) => n.split(","));
  const records = (c) => (parsed(c.file).types[c.type]?.records || []).map((r) => flatten(r, MULTI[c.file]))
    .filter((r) => Object.entries(c.fixed).every(([k, v]) => r[k] === v));

  // Every change: save the old text for Undo, write, store as imported, redraw.
  function change(file, fn, note) {
    const before = texts[file];
    const after = fn(before);
    if (after === before) return;
    history.push({ file, text: before, note });
    if (history.length > 100) history.shift();
    texts[file] = after;
    setImported(file, after);
    draw();
  }
  function undo() {
    const h = history.pop();
    if (!h) return toast("Nothing to undo.");
    texts[h.file] = h.text;
    setImported(h.file, h.text);
    toast(`Undid: ${h.note}`);
    draw();
  }

  // Positions: saved per canvas in this browser; auto layout fills the gaps.
  const posKey = () => `editor:pos:${cv.key}`;
  // Arrow or jump, per link: a display choice kept in this browser, like positions.
  const styleKey = () => `editor:style:${cv.key}`;
  const loadStyle = () => { try { return JSON.parse(localStorage.getItem(styleKey()) || "{}"); } catch (e) { return {}; } };
  const setStyle = (id, k, v) => { const st = loadStyle(); if (v) st[`${id}:${k}`] = v; else delete st[`${id}:${k}`]; try { localStorage.setItem(styleKey(), JSON.stringify(st)); } catch (e) {} };
  const loadPos = () => { try { return JSON.parse(localStorage.getItem(posKey()) || "{}"); } catch (e) { return {}; } };
  const savePos = (p) => { try { localStorage.setItem(posKey(), JSON.stringify(p)); } catch (e) {} };
  // Layered layout, left to right. Columns are the fewest steps from a start
  // (compact, like the review maps). Items nobody links to sit just after the
  // questions; each group sits to the right of its items. Within a column,
  // boxes are ordered by their neighbours' rows to cut down crossing lines.
  // Happy path: from the first start, the longest chain of links. It runs as
  // a straight line along the top; everything else hangs off it.
  function happyPath(nodes) {
    const byId = new Map(nodes.map((n) => [n.Id, n]));
    const links = (n) => LINK_FIELDS.map((k) => n[k]).filter((t) => t && byId.has(t) && t !== n.Id);
    const hasIn = new Set(nodes.flatMap(links));
    const sorted = [...nodes].sort((a, b) => Number(a.Order) - Number(b.Order));
    const start = sorted.find((n) => !hasIn.has(n.Id) && n.Kind !== "group" && n.Kind !== "item") || sorted.find((n) => n.Kind !== "group");
    if (!start) return [];
    const memo = new Map(), stack = new Set();
    const longest = (id) => {
      if (memo.has(id)) return memo.get(id);
      stack.add(id);
      let best = [id];
      for (const t of links(byId.get(id))) if (!stack.has(t)) { const p = longest(t); if (p.length + 1 > best.length) best = [id, ...p]; }
      stack.delete(id);
      memo.set(id, best);
      return best;
    };
    return longest(start.Id);
  }

  function autoLayout(nodes, spine = []) {
    const byId = new Map(nodes.map((n) => [n.Id, n]));
    const links = (n) => LINK_FIELDS.map((k) => n[k]).filter((t) => t && byId.has(t) && t !== n.Id);
    const sorted = [...nodes].sort((a, b) => Number(a.Order) - Number(b.Order));
    const hasIn = new Set(nodes.flatMap(links));
    const onSpine = new Set(spine);
    const col = new Map(spine.map((id, i) => [id, i]));
    const queue = [...spine, ...sorted.filter((n) => !onSpine.has(n.Id) && !hasIn.has(n.Id) && n.Kind !== "group" && n.Kind !== "item").map((n) => n.Id)];
    if (!queue.length && sorted.length) queue.push(sorted.find((n) => n.Kind !== "group")?.Id || sorted[0].Id);
    queue.forEach((id) => { if (!col.has(id)) col.set(id, 0); });
    for (let i = 0; i < queue.length; i++) for (const t of links(byId.get(queue[i]))) if (!col.has(t)) { col.set(t, col.get(queue[i]) + 1); queue.push(t); }
    // Items and ends go to the right of everything that leads to them, so
    // arrows into them point forward.
    for (let pass = 0; pass < nodes.length; pass++) {
      let moved = false;
      for (const n of sorted) if (col.has(n.Id)) for (const t of links(n)) {
        const k = byId.get(t).Kind;
        if ((k === "item" || k === "end") && !onSpine.has(t) && col.has(t) && col.get(t) <= col.get(n.Id)) { col.set(t, col.get(n.Id) + 1); moved = true; }
      }
      if (!moved) break;
    }
    const qMax = Math.max(-1, ...sorted.filter((n) => col.has(n.Id) && n.Kind !== "item").map((n) => col.get(n.Id)));
    for (const n of sorted) if (!col.has(n.Id) && n.Kind !== "group") col.set(n.Id, qMax + 1);
    for (const n of sorted) if (n.Kind === "group") {
      const kids = nodes.filter((x) => x.Parent === n.Id && col.has(x.Id)).map((x) => col.get(x.Id));
      col.set(n.Id, (kids.length ? Math.max(...kids) : Math.max(0, ...col.values())) + 1);
    }
    // Neighbours both ways (links, and item <-> group) for ordering rows.
    const near = new Map(nodes.map((n) => [n.Id, []]));
    for (const n of nodes) {
      for (const t of links(n)) { near.get(n.Id).push(t); near.get(t).push(n.Id); }
      if (n.Kind === "item" && byId.has(n.Parent)) { near.get(n.Id).push(n.Parent); near.get(n.Parent).push(n.Id); }
    }
    const cols = [];
    for (const n of sorted) (cols[col.get(n.Id)] ||= []).push(n.Id);
    const row = new Map();
    cols.forEach((c) => (c || []).forEach((id, r) => row.set(id, r)));
    for (let sweep = 0; sweep < 6; sweep++) {
      const order = sweep % 2 === 0 ? cols : [...cols].reverse();
      for (const c of order) {
        if (!c) continue;
        const score = (id) => { const ns = near.get(id).filter((x) => col.get(x) !== col.get(id)); return ns.length ? ns.reduce((a, x) => a + row.get(x), 0) / ns.length : row.get(id); };
        const sc = new Map(c.map((id) => [id, score(id)]));
        c.sort((a, b) => (onSpine.has(b) - onSpine.has(a)) || sc.get(a) - sc.get(b)); // happy path stays on top
        c.forEach((id, r) => row.set(id, r));
      }
    }
    const pos = {};
    cols.forEach((c, ci) => (c || []).forEach((id, r) => { pos[id] = { x: BOX.pad + ci * (BOX.w + BOX.gx), y: BOX.pad + r * (BOX.h + BOX.gy) }; }));
    return pos;
  }

  function warningsByNode() {
    const list = checkImport({ [cv.file]: texts[cv.file] });
    const by = {};
    for (const w of list) { const m = / ([A-Za-z0-9_-]+): /.exec(w); if (m) (by[m[1]] ||= []).push(w); }
    return { list, by };
  }

  // ---- Draw everything ----
  function draw() {
    const nodes = records(cv);
    const ids = new Set(nodes.map((n) => n.Id));
    const byId = new Map(nodes.map((n) => [n.Id, n]));
    const saved = loadPos();
    const linksOf = (n) => (n.Kind === "question" ? ["Yes", "No", "Unsure"] : n.Kind === "action" ? ["Next"] : []);
    const outs = (n) => linksOf(n).map((k) => n[k]).filter((t) => t && byId.has(t) && t !== n.Id);

    // Streams: runs of boxes where each leads to exactly one next box and
    // nothing else jumps into the middle. Worked out from the links; nothing
    // extra in the data. Drawn as one frame with the steps stacked inside.
    const indeg = new Map(nodes.map((n) => [n.Id, 0]));
    for (const n of nodes) for (const t of outs(n)) indeg.set(t, indeg.get(t) + 1);
    const succ = (n) => { const o = outs(n); return o.length === 1 && indeg.get(o[0]) === 1 ? o[0] : null; };
    const isSucc = new Set(nodes.map(succ).filter(Boolean));
    const streams = [];
    for (const n of [...nodes].sort((a, b) => Number(a.Order) - Number(b.Order))) {
      if (isSucc.has(n.Id)) continue; // inside someone else's run
      const chain = [n.Id];
      for (let t = succ(n); t && !chain.includes(t); t = succ(byId.get(t))) chain.push(t);
      if (chain.length >= 2) streams.push(chain);
    }
    // A loop of single links has no head: leave those as plain boxes.
    const streamOf = new Map();
    streams.forEach((st) => st.forEach((id, i) => streamOf.set(id, { st, i })));
    const unitOf = (id) => (streamOf.has(id) ? streamOf.get(id).st[0] : id);
    const SG = 22, FR = 10, LBL = 26; // gap between steps, frame padding, label height
    const unitH = (head) => { const st = streamOf.get(head)?.st; return st ? LBL + st.length * BOX.h + (st.length - 1) * SG + FR : BOX.h; };

    // Lay out units (a stream counts as one box: its head's place, its tail's links).
    const units = nodes.filter((n) => !streamOf.has(n.Id) || streamOf.get(n.Id).i === 0).map((n) => {
      const st = streamOf.get(n.Id)?.st;
      const tail = st ? byId.get(st[st.length - 1]) : n;
      return { ...tail, Id: n.Id, Order: n.Order, Kind: tail.Kind === "action" && st ? "action" : tail.Kind };
    });
    const spineU = happyPath(units);
    const autoU = autoLayout(units, spineU);
    // Restack each column for the taller stream frames.
    const byCol = new Map();
    for (const u of units) { const p = autoU[u.Id]; (byCol.get(p.x) || byCol.set(p.x, []).get(p.x)).push(u.Id); }
    for (const list of byCol.values()) {
      list.sort((a, b) => autoU[a].y - autoU[b].y);
      let y = BOX.pad;
      for (const id of list) { autoU[id] = { x: autoU[id].x, y }; y += unitH(id) + BOX.gy; }
    }
    const upos = Object.fromEntries(units.map((u) => [u.Id, saved[u.Id] || autoU[u.Id]]));
    // Where each step's box sits (inside its frame for streams).
    const boxAt = (id) => {
      const head = unitOf(id), u = upos[head];
      if (!u) return null;
      const s = streamOf.get(id);
      const top = u.y, bottom = u.y + unitH(head);
      return s ? { x: u.x + FR, y: u.y + LBL + s.i * (BOX.h + SG), ut: top, ub: bottom } : { x: u.x, y: u.y, ut: top, ub: bottom };
    };
    const pos = Object.fromEntries(nodes.map((n) => [n.Id, boxAt(n.Id)]));
    // Happy path through units, as box-to-box links.
    const spine = spineU.flatMap((h) => streamOf.get(h)?.st || [h]);
    const warn = warningsByNode();
    if (selected && !ids.has(selected)) selected = null;

    // Top bar
    const pick = el("select", { class: "ed-pick", "aria-label": "Which map" },
      ...canvases.map((c) => el("option", { value: c.key }, records(c).length ? c.label : `${c.label} (empty)`)));
    pick.value = cv.key;
    pick.addEventListener("change", () => { cv = canvases.find((c) => c.key === pick.value); sessionSet("editor:canvas", cv.key); selected = null; draw(); });
    const btn = (label, fn, cls = "act") => { const b = el("button", { type: "button", class: cls }, label); b.addEventListener("click", fn); return b; };
    const addMenu = el("select", { class: "ed-add", "aria-label": "Add a box" }, el("option", { value: "" }, "+ Add box…"), ...cv.kinds.map((k) => el("option", { value: k }, k)));
    addMenu.addEventListener("change", () => { if (addMenu.value) addNode(addMenu.value, nodes, pos); addMenu.value = ""; });
    const warnBox = el("details", { class: `ed-warn${warn.list.length ? " has" : ""}` },
      el("summary", {}, warn.list.length ? `⚠ ${warn.list.length} to check` : "✓ No warnings"),
      warn.list.length ? el("ul", {}, ...warn.list.map((w) => el("li", {}, w))) : null);
    const bar = el("div", { class: "ed-bar" },
      el("a", { href: "#/review", class: "back" }, "‹ Review"), pick, addMenu,
      btn("Tidy layout", () => { savePos({}); draw(); }),
      btn("Undo", undo),
      warnBox,
      el("span", { class: "ed-spacer" }),
      btn("Download all (.zip)", () => downloadAll().catch((e) => toast(e.message)), "act primary"));

    // Canvas: boxes, ports, arrows
    const W = Math.max(900, ...Object.values(pos).map((p) => p.x + BOX.w + BOX.gx + BOX.pad * 2));
    const H = Math.max(500, ...Object.values(pos).map((p) => p.ub + BOX.pad * 4));
    const ns = "http://www.w3.org/2000/svg";
    const mk = (tag, attrs) => { const e = document.createElementNS(ns, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; };
    const svg = mk("svg", { class: "ed-edges", width: W, height: H });
    const defs = mk("defs", {});
    for (const k of ["", ...LINK_FIELDS]) {
      const marker = mk("marker", { id: `ed-arr${k}`, viewBox: "0 0 10 10", refX: "9", refY: "5", markerWidth: "7", markerHeight: "7", orient: "auto-start-reverse" });
      marker.append(mk("path", { d: "M0,0 L10,5 L0,10 z", class: `smap-head h-${k || "none"}` }));
      defs.append(marker);
    }
    svg.append(defs);
    const portY = (n, k) => { const ls = linksOf(n); return 16 + ls.indexOf(k) * ((BOX.h - 24) / Math.max(1, ls.length - 1 || 1)); };
    const curve = (x1, y1, x2, y2) => {
      const mx = (x1 + x2) / 2;
      return `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`;
    };
    // Arrow from a box's right side to another box's left side. Forward: a
    // curve. Back or same column: through the gaps (right, along the row gap
    // below both boxes, then into the target from its left), not under boxes.
    const route = (a, y1, b) => {
      const x1 = a.x + BOX.w, x2 = b.x;
      const gap = x2 - x1;
      // Next column over: straight along the handle's row through the chip
      // lane, then bend into the target (level with the handle if that's
      // within the target's height).
      if (gap >= BOX.gx / 2 && gap <= BOX.gx * 1.5) {
        const y2 = Math.min(b.y + BOX.h - 12, Math.max(b.y + 12, y1));
        const bend = Math.min(x1 + CHIP_LANE, x2 - 30);
        return y2 === y1 ? `M${x1},${y1} H${x2}` : `M${x1},${y1} H${bend} C${(bend + x2) / 2},${y1} ${(bend + x2) / 2},${y2} ${x2},${y2}`;
      }
      const y2 = b.y + BOX.h / 2;
      const r = 10, out = x1 + Math.min(CHIP_LANE + 20, BOX.gx - 24), inn = x2 - 24;
      // Skipping columns: along the row gap just above the target. Going back:
      // along the row gap below both boxes.
      const lane = gap > 0 ? (b.ut ?? b.y) - BOX.gy / 2 : Math.max(a.ub ?? a.y + BOX.h, b.ub ?? b.y + BOX.h) + BOX.gy / 2;
      const turn = (fromY, toY) => (toY > fromY ? r : -r);
      if (gap > 0) return `M${x1},${y1} H${out - r} Q${out},${y1} ${out},${y1 + turn(y1, lane)} V${lane - turn(y1, lane)} Q${out},${lane} ${out + r},${lane} `
        + `H${inn - r} Q${inn},${lane} ${inn},${lane + turn(lane, y2)} V${y2 - turn(lane, y2)} Q${inn},${y2} ${inn + r},${y2} H${x2}`;
      return `M${x1},${y1} H${out - r} Q${out},${y1} ${out},${y1 + r} V${lane - r} Q${out},${lane} ${out - r},${lane} `
        + `H${inn + r} Q${inn},${lane} ${inn},${lane - r} V${y2 + r} Q${inn},${y2} ${inn + r},${y2} H${x2}`;
    };
    // Happy path links are drawn; so are short hops to the next column. Long
    // jumps, links back, and links into a box many others reach become named
    // jump points ("→ scene-end"), with a "↩" badge on the box they go to.
    const spineNext = new Map(spine.slice(0, -1).map((id, i) => [id, spine[i + 1]]));
    const incoming = new Map(nodes.map((n) => [n.Id, []]));
    for (const n of nodes) for (const k of linksOf(n)) if (n[k] && incoming.has(n[k])) incoming.get(n[k]).push({ from: n.Id, k });
    const HUB = 3;
    const inStream = (n, k) => { const s = streamOf.get(n.Id); return s && s.st[s.i + 1] === n[k]; };
    const styles = loadStyle();
    const isJump = (n, k) => {
      const t = n[k], a = pos[n.Id], b = pos[t];
      if (!b || inStream(n, k)) return false;
      const forced = styles[`${n.Id}:${k}`];
      if (forced) return forced === "jump";
      if (spineNext.get(n.Id) === t) return false;
      if (incoming.get(t).length >= HUB) return true;
      const gap = b.x - (a.x + BOX.w);
      return !(gap >= BOX.gx / 2 && gap <= BOX.gx * 1.5);
    };
    const jumpsInto = new Map(nodes.map((n) => [n.Id, []]));
    for (const n of nodes) for (const k of linksOf(n)) if (n[k] && pos[n[k]] && isJump(n, k)) jumpsInto.get(n[k]).push({ from: n.Id, k });
    const drawEdges = () => {
      svg.querySelectorAll(".smap-edge, .smap-label").forEach((e) => e.remove());
      const keep = svg.querySelector(".ed-temp"); // stays on top
      for (const n of nodes) {
        const a = pos[n.Id];
        for (const k of linksOf(n)) {
          const b = n[k] && pos[n[k]];
          if (!b || isJump(n, k) || inStream(n, k)) continue;
          const main = spineNext.get(n.Id) === n[k];
          const d = route(a, a.y + portY(n, k), b);
          svg.insertBefore(mk("path", { d, class: `smap-edge e-${k}${main ? " e-main" : ""}`,
            "data-from": n.Id, "data-k": k, "marker-end": `url(#ed-arr${k})` }), keep);
          const hit = mk("path", { d, class: "smap-edge ed-hit", "data-from": n.Id, "data-k": k });
          hit.addEventListener("mouseenter", () => lightLinks(n, [k]));
          hit.addEventListener("mouseleave", unhl);
          hit.addEventListener("click", (e) => linkMenu(e, n, k, false));
          svg.insertBefore(hit, keep);
        }
        if (n.Kind === "item" && n.Parent && pos[n.Parent]) {
          // "belongs to" line from the item to its group (no arrowhead)
          const g = pos[n.Parent];
          svg.insertBefore(mk("path", { d: route(a, a.y + BOX.h / 2, g), class: "smap-edge e-Item", "data-from": n.Id }), keep);
        }
      }
    };
    drawEdges();
    const temp = mk("path", { class: "ed-temp" }); svg.append(temp);

    const canvas = el("div", { class: "ed-canvas", style: `width:${W}px;height:${H}px` }, svg);
    for (const st of streams) {
      const u = upos[st[0]];
      const frame = el("div", { class: "ed-stream", "data-head": st[0], title: `Stream: ${st.join(" → ")}. Drag the frame to move it; drag a step to reorder.`,
        style: `left:${u.x}px;top:${u.y}px;width:${BOX.w + FR * 2}px;height:${unitH(st[0])}px` },
        el("span", { class: "ed-stream-label" }, `stream · ${st.length} steps`),
        ...st.slice(1).map((_, i) => el("span", { class: "ed-stream-arrow", style: `top:${LBL + (i + 1) * (BOX.h + SG) - SG + 2}px` }, "↓")));
      frame.addEventListener("pointerdown", (e) => { if (e.target === frame || e.target.closest(".ed-stream-label")) startMove(e, byId.get(st[0]), frame); });
      canvas.append(frame);
    }
    for (const n of nodes) {
      const p = pos[n.Id];
      const wn = warn.by[n.Id] || [];
      const box = el("div", { class: `smap-box ed-box k-${n.Kind}${selected === n.Id ? " on" : ""}${wn.length ? " warn" : ""}`, "data-id": n.Id,
        style: `left:${p.x}px;top:${p.y}px;width:${BOX.w}px;height:${BOX.h}px`, tabindex: "0", role: "button", "aria-label": `${n.Id}: ${n.Title}` },
        el("small", {}, n.Id, wn.length ? ` ⚠${wn.length}` : ""), el("span", {}, n.Title || "(no title)"));
      // Jump points: a named chip instead of a long arrow. Click to go there.
      for (const k of linksOf(n)) if (n[k] && pos[n[k]] && isJump(n, k)) {
        const chip = el("button", { type: "button", class: `ed-jump j-${k}`, title: `${LINK_LABEL[k]} → ${n[k]}`,
          style: `left:${BOX.w + 14}px;top:${portY(n, k) - 11}px` }, `→ ${n[k]}`);
        chip.addEventListener("pointerdown", (e) => e.stopPropagation());
        // Hover: light up where it goes, with a dashed line to it.
        chip.addEventListener("mouseenter", () => {
          hl([n[k]], [chip]);
          const a = pos[n.Id], b = pos[n[k]];
          temp.setAttribute("d", curve(a.x + BOX.w + 14 + chip.offsetWidth, a.y + portY(n, k), b.x, b.y + BOX.h / 2));
          temp.classList.add("hover");
        });
        chip.addEventListener("mouseleave", unhl);
        chip.addEventListener("contextmenu", (e) => { e.preventDefault(); linkMenu(e, n, k, true); });
        chip.addEventListener("click", (e) => { e.stopPropagation(); goTo(n[k]); });
        box.append(chip);
      }
      const ins = jumpsInto.get(n.Id);
      if (ins.length) {
        const badge = el("span", { class: "ed-in", title: `Jumps here from: ${ins.map((x) => `${x.from} (${LINK_LABEL[x.k]})`).join(", ")}` }, `↩ ${ins.length}`);
        // Hover the badge: light up every box and chip that jumps here.
        badge.addEventListener("mouseenter", () => hl(ins.map((x) => x.from),
          [...canvas.querySelectorAll(".ed-jump")].filter((c) => ins.some((x) => c.closest(".ed-box")?.dataset.id === x.from && c.title.endsWith(`→ ${n.Id}`)))));
        badge.addEventListener("mouseleave", unhl);
        box.append(badge);
      }
      if (spine.includes(n.Id)) box.classList.add("main");
      // Ports: drag onto another box to link.
      for (const k of linksOf(n)) {
        const port = el("span", { class: `ed-port p-${k}${n[k] ? " set" : ""}`, title: `${LINK_LABEL[k]}: drag to a box`, style: `top:${portY(n, k) - 9}px` }, PORT[k]);
        port.addEventListener("pointerdown", (e) => startLink(e, n, k));
        port.addEventListener("mouseenter", () => lightLinks(n, [k]));
        port.addEventListener("mouseleave", unhl);
        box.append(port);
      }
      box.addEventListener("pointerdown", (e) => {
        if (e.target.closest(".ed-port")) return;
        if (streamOf.has(n.Id)) startReorder(e, n, box); else startMove(e, n, box);
      });
      box.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { selected = n.Id; draw(); } });
      box.addEventListener("mouseenter", (e) => { if (!e.buttons) lightLinks(n, linksOf(n)); });
      box.addEventListener("mouseleave", unhl);
      canvas.append(box);
    }

    // Small menu for one link: show it as a jump or an arrow, or delete it.
    function linkMenu(e, n, k, jump) {
      e.stopPropagation();
      canvas.querySelector(".ed-menu")?.remove();
      const rect = canvas.getBoundingClientRect();
      const close = () => { menu.remove(); removeEventListener("pointerdown", outside, true); };
      const outside = (ev) => { if (!menu.contains(ev.target)) close(); };
      const item = (label, fn, cls = "") => { const b = el("button", { type: "button", class: cls }, label); b.addEventListener("click", () => { close(); fn(); }); return b; };
      const menu = el("div", { class: "ed-menu", role: "menu", style: `left:${e.clientX - rect.left + 6}px;top:${e.clientY - rect.top + 6}px` },
        el("strong", {}, `${n.Id} · ${LINK_LABEL[k]} → ${n[k]}`),
        item(jump ? "Show as arrow" : "Show as jump", () => { setStyle(n.Id, k, jump ? "line" : "jump"); draw(); }),
        styles[`${n.Id}:${k}`] ? item("Back to automatic", () => { setStyle(n.Id, k, null); draw(); }) : null,
        item("Delete link", () => setFields(n, { [k]: "" }, `${n.Id} ${LINK_LABEL[k]}: removed`), "danger"));
      canvas.append(menu);
      setTimeout(() => addEventListener("pointerdown", outside, true));
    }

    // Light up a box's outgoing links (arrows or chips) and where they go.
    function lightLinks(n, ks) {
      const targets = ks.map((k) => n[k]).filter(Boolean);
      hl(targets, [...canvas.querySelectorAll(`.ed-box[data-id="${CSS.escape(n.Id)}"] .ed-jump`)].filter((c) => ks.some((k) => c.classList.contains(`j-${k}`))));
      for (const k of ks) svg.querySelector(`.smap-edge[data-from="${CSS.escape(n.Id)}"][data-k="${k}"]`)?.classList.add("hl");
    }
    function hl(boxIds, chips = []) {
      unhl();
      for (const id of boxIds) canvas.querySelector(`.ed-box[data-id="${CSS.escape(id)}"]`)?.classList.add("hl");
      chips.forEach((c) => c.classList.add("hl"));
    }
    function unhl() {
      canvas.querySelectorAll(".hl").forEach((x) => x.classList.remove("hl"));
      svg.querySelectorAll(".hl").forEach((x) => x.classList.remove("hl"));
      if (temp.classList.contains("hover")) { temp.setAttribute("d", ""); temp.classList.remove("hover"); }
    }

    function goTo(id) {
      selected = id;
      draw();
      const b = root.querySelector(`.ed-box[data-id="${CSS.escape(id)}"]`);
      if (b) { b.scrollIntoView({ behavior: "smooth", block: "center", inline: "center" }); b.classList.add("glow"); setTimeout(() => b.classList.remove("glow"), 2100); }
    }

    // Move a box, or a whole stream by its frame. Positions are per unit.
    function startMove(e, n, el0) {
      e.preventDefault();
      const head = unitOf(n.Id);
      const members = streamOf.get(head)?.st || [head];
      const x0 = e.clientX, y0 = e.clientY, u0 = { ...upos[head] };
      const els = [el0, ...members.map((id) => canvas.querySelector(`.ed-box[data-id="${CSS.escape(id)}"]`))].filter(Boolean);
      const start = els.map((x) => [parseFloat(x.style.left), parseFloat(x.style.top)]);
      let moved = false;
      const move = (ev) => {
        const dx = Math.max(-u0.x, ev.clientX - x0), dy = Math.max(-u0.y, ev.clientY - y0);
        if (Math.abs(dx) + Math.abs(dy) > 3) moved = true;
        upos[head] = { x: Math.round(u0.x + dx), y: Math.round(u0.y + dy) };
        els.forEach((x, i) => { if (i === 0 && x.classList.contains("ed-box") && members.length > 1) return; x.style.left = `${start[i][0] + dx}px`; x.style.top = `${start[i][1] + dy}px`; });
        for (const id of members) pos[id] = boxAt(id);
        drawEdges();
      };
      const up = () => {
        removeEventListener("pointermove", move); removeEventListener("pointerup", up);
        if (moved) savePos({ ...loadPos(), ...Object.fromEntries(units.map((u) => [u.Id, upos[u.Id]])) });
        else { selected = n.Id; draw(); }
      };
      addEventListener("pointermove", move); addEventListener("pointerup", up);
    }

    // Drag a step up or down inside its stream to reorder; a click selects.
    function startReorder(e, n, box) {
      e.preventDefault();
      const { st, i } = streamOf.get(n.Id);
      const y0 = e.clientY, top0 = parseFloat(box.style.top);
      let moved = false;
      box.classList.add("dragging");
      const move = (ev) => {
        const dy = ev.clientY - y0;
        if (Math.abs(dy) > 4) moved = true;
        box.style.top = `${top0 + dy}px`;
      };
      const up = (ev) => {
        removeEventListener("pointermove", move); removeEventListener("pointerup", up);
        box.classList.remove("dragging");
        if (!moved) { selected = n.Id; draw(); return; }
        const to = Math.max(0, Math.min(st.length - 1, i + Math.round((ev.clientY - y0) / (BOX.h + SG))));
        if (to === i) { draw(); return; }
        reorderStream(st, i, to);
      };
      addEventListener("pointermove", move); addEventListener("pointerup", up);
    }

    function startLink(e, n, k) {
      e.preventDefault(); e.stopPropagation();
      const rect = canvas.getBoundingClientRect();
      const x1 = pos[n.Id].x + BOX.w, y1 = pos[n.Id].y + portY(n, k);
      const move = (ev) => temp.setAttribute("d", curve(x1, y1, ev.clientX - rect.left, ev.clientY - rect.top));
      const up = (ev) => {
        removeEventListener("pointermove", move); removeEventListener("pointerup", up);
        temp.setAttribute("d", "");
        const target = document.elementFromPoint(ev.clientX, ev.clientY)?.closest(".ed-box");
        const to = target && target.dataset.id;
        if (to && to !== n.Id) setFields(n, { [k]: to }, `${n.Id} ${LINK_LABEL[k]} → ${to}`);
      };
      addEventListener("pointermove", move); addEventListener("pointerup", up);
    }

    if (!nodes.length) canvas.append(el("div", { class: "ed-empty" },
      el("strong", {}, "Nothing here yet."),
      el("p", {}, cv.fixed.Phase === "now"
        ? "This flow has no at-the-scene steps, so it isn't on Urgent help; riders start at its after list. Use + Add box if it needs some."
        : "Use + Add box to start this map.")));
    const scroller = el("div", { class: "ed-scroll" }, canvas);
    // Drag the empty background to pan.
    scroller.addEventListener("pointerdown", (e) => {
      if (e.target.closest(".ed-box, .ed-stream") || e.button !== 0) return;
      const x0 = e.clientX, y0 = e.clientY, l0 = scroller.scrollLeft, t0 = scroller.scrollTop;
      const move = (ev) => { scroller.scrollLeft = l0 - (ev.clientX - x0); scroller.scrollTop = t0 - (ev.clientY - y0); };
      const up = () => { removeEventListener("pointermove", move); removeEventListener("pointerup", up); };
      addEventListener("pointermove", move); addEventListener("pointerup", up);
    });
    const prev = root.querySelector(".ed-scroll");
    const keep = prev ? [prev.scrollLeft, prev.scrollTop] : null;

    const linkTools = { isJump: (n, k) => isJump(n, k), styled: (n, k) => styles[`${n.Id}:${k}`],
      setStyle: (n, k, v) => { setStyle(n.Id, k, v); draw(); } };
    root.replaceChildren(bar, el("div", { class: "ed-main" }, scroller, inspector(nodes, warn, incoming, goTo, streamOf, linkTools)));
    if (keep) [scroller.scrollLeft, scroller.scrollTop] = keep;
  }

  // Apply changes to several records as one edit (one Undo).
  function patchMany(changes, note, extra = (t) => t) {
    const d = schema(cv.file, cv.type);
    const order = words(d, "%allowed");
    change(cv.file, (text) => {
      const now = new Map((parseRec(text).types[cv.type]?.records || []).map((r) => { const f = flatten(r, MULTI[cv.file]); return [f.Id, f]; }));
      let t = text;
      for (const [id, ch] of changes) if (now.has(id)) t = updateRecord(t, id, { ...now.get(id), ...ch }, order);
      return extra(t);
    }, note);
  }
  const linkersTo = (id) => records(cv).flatMap((x) => LINK_FIELDS.filter((k) => x[k] === id).map((k) => [x.Id, k]));
  const put = (m, id, ch) => m.set(id, { ...(m.get(id) || {}), ...ch });

  // Reorder a stream: the steps keep their Orders (in sequence), Next links
  // are rewritten, and anything that led into the old first step leads into
  // the new one. Only steps (actions) move; a question or end stays last.
  function reorderStream(st, from, to) {
    const nodes = st.map((id) => records(cv).find((x) => x.Id === id));
    const lastFixed = nodes[nodes.length - 1].Kind !== "action";
    const maxIdx = lastFixed ? nodes.length - 2 : nodes.length - 1;
    if (from > maxIdx || to > maxIdx) { toast("The last box ends the stream: only the steps before it can be reordered."); draw(); return; }
    const L = [...nodes]; const [m] = L.splice(from, 1); L.splice(to, 0, m);
    const ch = new Map();
    const orders = nodes.map((x) => Number(x.Order)).sort((a, b) => a - b);
    const exitNext = lastFixed ? null : nodes[nodes.length - 1].Next;
    L.forEach((x, i) => put(ch, x.Id, { Order: String(orders[i]), ...(x.Kind === "action" ? { Next: i < L.length - 1 ? L[i + 1].Id : exitNext } : {}) }));
    if (L[0].Id !== nodes[0].Id) for (const [id, k] of linkersTo(nodes[0].Id)) if (!st.includes(id)) put(ch, id, { [k]: L[0].Id });
    patchMany(ch, `reorder ${st[0]} stream`);
  }

  function insertAfter(n) {
    const d = schema(cv.file, cv.type);
    const all = (parsed(cv.file).types[cv.type]?.records || []).map((r) => flatten(r));
    const base = cv.fixed.Flow ? `${cv.fixed.Flow}-new` : "new";
    let i = 1; while (all.some((r) => r.Id === `${base}-${i}`)) i++;
    const id = `${base}-${i}`;
    const order = Math.max(0, ...all.map((r) => Number(r.Order) || 0)) + 1;
    const fields = { Id: id, ...cv.fixed, Kind: "action", Order: String(order), Title: "New step", Next: n.Next };
    selected = id;
    patchMany(new Map([[n.Id, { Next: id }]]), `insert step after ${n.Id}`, (t) => insertRecord(t, n.Id, fields, words(d, "%allowed")));
  }

  function deleteAndJoin(n) {
    const ch = new Map();
    for (const [id, k] of linkersTo(n.Id)) put(ch, id, { [k]: n.Next });
    selected = n.Next || null;
    patchMany(ch, `delete ${n.Id} and join up`, (t) => deleteRecord(t, n.Id));
  }

  function setFields(n, changes, note) {
    const d = schema(cv.file, cv.type);
    const fields = { ...n, ...changes };
    change(cv.file, (t) => updateRecord(t, n.Id, fields, words(d, "%allowed")), note);
  }

  function addNode(kind, nodes, pos) {
    const d = schema(cv.file, cv.type);
    const all = (parsed(cv.file).types[cv.type]?.records || []).map((r) => flatten(r));
    const base = cv.fixed.Flow ? `${cv.fixed.Flow}-new` : "new";
    let i = 1; while (all.some((r) => r.Id === `${base}-${i}`)) i++;
    const id = `${base}-${i}`;
    const order = Math.max(0, ...all.map((r) => Number(r.Order) || 0)) + 1;
    const fields = { Id: id, ...cv.fixed, Kind: kind, Order: String(order), Title: `New ${kind}` };
    const last = [...nodes].sort((a, b) => Number(a.Order) - Number(b.Order)).pop();
    const scroller = root.querySelector(".ed-scroll");
    const at = scroller ? { x: scroller.scrollLeft + 40, y: scroller.scrollTop + 40 } : { x: 40, y: 40 };
    savePos({ ...loadPos(), ...pos, [id]: at });
    selected = id;
    change(cv.file, (t) => insertRecord(t, last && last.Id, fields, words(d, "%allowed")), `add ${id}`);
  }

  // ---- Right panel: every field the schema allows, for the selected box ----
  function inspector(nodes, warn, incoming = new Map(), goTo = () => {}, streamOf = new Map(), linkTools = null) {
    const n = nodes.find((x) => x.Id === selected);
    if (!n) return el("aside", { class: "ed-panel" },
      el("h2", {}, "Editor"),
      el("p", {}, "Drag boxes to move them. Drag from a box's Y / N / ? / → handle onto another box to link it. Click a box to edit it here."),
      el("p", { class: "note" }, "Changes go into this tab only and show across the app (yellow banner). When you're done, Download all (.zip) and send it to whoever maintains this site."),
      el("p", { class: "note" }, "Warnings never stop you; they're the same checks GitHub runs."));
    const d = schema(cv.file, cv.type);
    // Links only where the kind uses them (unless one is already set).
    const usesLink = { Yes: "question", No: "question", Unsure: "question", Next: "action", Parent: "item" };
    const allowed = words(d, "%allowed").filter((f) => !(f in cv.fixed) && f !== "Id")
      .filter((f) => !usesLink[f] || n.Kind === usesLink[f] || n[f]);
    const en = enums(d), dates = dateFields(d), multi = MULTI[cv.file];
    const others = nodes.filter((x) => x.Id !== n.Id).map((x) => x.Id);
    const groups = nodes.filter((x) => x.Kind === "group").map((x) => x.Id);
    const rows = allowed.map((f) => {
      let input;
      const val = n[f];
      if (LINK_FIELDS.includes(f) || f === "Parent") {
        const opts = f === "Parent" ? groups : others;
        input = el("select", {}, el("option", { value: "" }, "(none)"), ...opts.map((o) => el("option", { value: o }, o)));
        if (val && !opts.includes(val)) input.append(el("option", { value: val }, `${val} (missing)`));
        input.value = val || "";
      } else if (en[f]) {
        input = el("select", {}, el("option", { value: "" }, "(none)"), ...en[f].map((o) => el("option", { value: o }, o)));
        input.value = val || "";
      } else if (multi.includes(f)) {
        input = el("textarea", { rows: "3", placeholder: "One per line" });
        input.value = (val || []).join("\n");
      } else if (f === "Text" || f === "Answer") {
        input = el("textarea", { rows: "5" });
        input.value = val || "";
      } else {
        input = el("input", { type: "text" });
        input.value = val || "";
      }
      input.addEventListener("change", () => {
        const v = multi.includes(f) ? input.value.split("\n").map((s) => s.trim()).filter(Boolean) : input.value.replace(/\s+$/, "");
        setFields(n, { [f]: v }, `${n.Id} ${f}`);
      });
      const today = dates.includes(f) ? (() => { const b = el("button", { type: "button", class: "act small" }, "Today");
        b.addEventListener("click", () => setFields(n, { [f]: new Date().toISOString().slice(0, 10) }, `${n.Id} ${f}`)); return b; })() : null;
      const need = words(d, "%mandatory").includes(f);
      // Links: arrow/jump toggle and remove, beside the picker.
      const tools = LINK_FIELDS.includes(f) && val && linkTools ? (() => {
        const jump = linkTools.isJump(n, f);
        const tog = el("button", { type: "button", class: "act small" }, jump ? "Show as arrow" : "Show as jump");
        tog.addEventListener("click", (e) => { e.preventDefault(); linkTools.setStyle(n, f, jump ? "line" : "jump"); });
        const rm = el("button", { type: "button", class: "act small danger", title: `Remove the ${LINK_LABEL[f]} link` }, "✕ Remove");
        rm.addEventListener("click", (e) => { e.preventDefault(); setFields(n, { [f]: "" }, `${n.Id} ${LINK_LABEL[f]}: removed`); });
        return el("span", { class: "ed-linktools" }, tog, rm);
      })() : null;
      return el("label", { class: "field" }, el("span", {}, LINK_FIELDS.includes(f) ? LINK_LABEL[f] : f, need ? " *" : ""), input, tools, today);
    });
    const idInput = el("input", { type: "text", value: n.Id });
    idInput.addEventListener("change", () => {
      const to = idInput.value.trim();
      if (!to || to === n.Id) return;
      if (!/^[A-Za-z0-9_-]+$/.test(to)) { toast("Ids use letters, numbers, - and _ only."); idInput.value = n.Id; return; }
      if (nodes.some((x) => x.Id === to) || (parsed(cv.file).types[cv.type]?.records || []).some((r) => r.fields.Id?.[0] === to)) { toast(`${to} is already used.`); idInput.value = n.Id; return; }
      const p = loadPos(); if (p[n.Id]) { p[to] = p[n.Id]; delete p[n.Id]; savePos(p); }
      selected = to;
      change(cv.file, (t) => renameId(t, n.Id, to), `rename ${n.Id} → ${to}`);
    });
    const del = el("button", { type: "button", class: "act danger" }, "Delete this box");
    del.addEventListener("click", () => {
      if (del.dataset.armed !== "1") { del.dataset.armed = "1"; del.textContent = "Tap again to delete"; return; }
      selected = null;
      change(cv.file, (t) => deleteRecord(t, n.Id), `delete ${n.Id}`);
    });
    const wn = warn.by[n.Id] || [];
    const s = streamOf.get(n.Id);
    const streamNote = s ? el("p", { class: "note" }, `Step ${s.i + 1} of ${s.st.length} in a stream. Drag it up or down in the frame to reorder.`) : null;
    const ins = n.Kind === "action" ? (() => { const b = el("button", { type: "button", class: "act" }, "+ Insert step after"); b.addEventListener("click", () => insertAfter(n)); return b; })() : null;
    const join = n.Kind === "action" && n.Next ? (() => {
      const b = el("button", { type: "button", class: "act danger" }, "Delete and join up");
      b.title = `Links into ${n.Id} will go to ${n.Next}`;
      b.addEventListener("click", () => { if (b.dataset.armed !== "1") { b.dataset.armed = "1"; b.textContent = "Tap again: delete and join up"; return; } deleteAndJoin(n); });
      return b; })() : null;
    const from = incoming.get(n.Id) || [];
    const fromList = from.length ? el("p", { class: "note ed-from" }, "Comes from: ", ...from.flatMap((x, i) => {
      const b = el("button", { type: "button", class: "linkish inline" }, `${x.from} (${LINK_LABEL[x.k]})`);
      b.addEventListener("click", () => goTo(x.from));
      return [i ? ", " : "", b];
    })) : null;
    return el("aside", { class: "ed-panel" },
      el("h2", {}, n.Title || n.Id),
      streamNote,
      fromList,
      wn.length ? el("ul", { class: "ed-node-warn" }, ...wn.map((w) => el("li", {}, w.replace(/^\S+ \S+: /, "⚠ ")))) : null,
      el("label", { class: "field" }, el("span", {}, "Id (renaming updates links to it)"), idInput),
      ...rows,
      el("div", { class: "acts" },
        n.Phase === "now" ? el("a", { href: `#/urgent/${n.Flow}/${n.Id}`, class: "act" }, "Open screen") : null,
        n.Phase === "after" ? el("a", { href: `#/after/${n.Flow}/${n.Id}`, class: "act" }, "Open screen") : null,
        cv.file === "triage.rec" ? el("a", { href: `#/unsure/${n.Id}`, class: "act" }, "Open screen") : null,
        ins, join, del));
  }

  addEventListener("keydown", function onKey(e) {
    if (!root.isConnected) return removeEventListener("keydown", onKey);
    if ((e.ctrlKey || e.metaKey) && e.key === "z" && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) { e.preventDefault(); undo(); }
  });

  return root;
}

// Exposed for tests and tools.
export const _text = { updateRecord, insertRecord, deleteRecord, renameId, recordBlock };
