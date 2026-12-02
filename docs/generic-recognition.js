import {refineActuators, groupEstopPoles, groupSelectorPoles, adoptLinkedPoles} from './generic-actuators.js?v=public-generic-symbols-v2';
import {refineHygrostats} from './generic-hygrostat.js?v=public-generic-symbols-v2';
import {recognizeBoxes} from './generic-boxes.js?v=public-generic-symbols-v2';
import {recognizeSupplies} from './generic-supplies.js?v=public-generic-symbols-v2';
import {recognizeHeaters} from './generic-heaters.js?v=public-generic-symbols-v2';
import {recognizeSurgeProtectors} from './generic-surge.js?v=public-generic-symbols-v2';
import {recognizePowerDevices} from './generic-power.js?v=public-generic-symbols-v2';
import {recognizeBoundaryMarks} from './generic-interfaces.js?v=public-generic-symbols-v2';
import {recognizeTransformers} from './generic-transformers.js?v=public-generic-symbols-v2';
import {refineOptical} from './generic-optical.js?v=public-generic-symbols-v2';
import {refineSelectors, recognizeRotarySelectors} from './generic-selector.js?v=public-generic-symbols-v2';
import {recognizeDeltaRC} from './generic-rc3.js?v=public-generic-symbols-v2';
import {curvedPaths, filledClosures, gapArcs, polylineHumps, polylineWindingHumps, classifyGapInk, delayMark, recognizeCapacitors, refineGenericTypes, refineByCaption, refineByWiredChannel, pairOptocouplers, pairDampers, GENERIC_PORT_IDS} from './generic-symbols.js?v=public-generic-symbols-v2';
// Drawing-independent symbol recognition.
// A symbol sits in a gap of a straight wire run. The gap's ink (blade, box, circle), the terminal
// numbers at both ends and the letter code of the nearest device tag decide the device type.
// All distances scale with the page's typical text height, never with absolute drawing units.

const TERMINAL_LABEL = /^(?:A[12]|X[12]|\d{1,3}|[1-6][LT][1-3]|[UVW][12]?|PE|N|L[123])$/;
// A tag printed together with its rating ("F0 am0,5A", "F1gg4A", "Q3 16A") keeps the tag (and a fuse class run into it).
const RATINGS = ['0,5', '0.5', '1', '2', '3', '4', '6', '10', '13', '16', '20', '25', '32', '40', '50', '63', '80', '100', '125', '160', '250', '400', '630'];
function tagText(text) {
  const raw = String(text).trim();
  // Protective device tag run into its current rating with no space: "Q220A" = Q2 + 20 A, "Q32A" = Q3 + 2 A.
  const run = raw.match(/^((?:[=+][A-Z0-9_.]+)*-?\d{0,4}[QF][A-Z]?)(\d+)A$/);
  if (run) for (let k = 1; k < run[2].length; k++) if (RATINGS.includes(run[2].slice(k))) return run[1] + run[2].slice(0, k);
  // Tag followed by a description ("QM1 M / A", "01K1 01/6") keeps the tag.
  const head = raw.match(/^(\S+)\s+\S/);
  if (head && TAG.test(head[1]) && !TAG.test(raw)) return head[1];
  return raw.replace(/^(\S+)\s+(?:gG|gg|gL|aM|am|gR|aR)?\d+(?:[.,]\d+)?\s*[mk]?A$/, '$1')
    .replace(/^([A-Z]+\d+)\s+[-–:]\s*\d+(?:[.,]\d+)?\s*[A-Za-z]{0,3}$/, '$1')
    .replace(/^([A-Z]+\d+(?:gG|gg|gL|aM|am|gR|aR))\d+(?:[.,]\d+)?[mk]?A$/, '$1');
}
// Also a device on a board: "A9-J1" (relay J1 on control board A9).
const TAG = /^(?:[=+][A-Z0-9_.]+)*-?\d{0,4}([A-Z]{1,4})\d{1,4}(?:[.-]\d{1,3})?(?:-[A-Z]{1,2}\d{1,3})?$/;

const lo = (l, k) => Math.min(l.a[k], l.b[k]), hi = (l, k) => Math.max(l.a[k], l.b[k]);
const len = l => Math.hypot(l.a.x - l.b.x, l.a.y - l.b.y);
const median = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };
// Two segments cross at a point inside both (touching at an end does not count).
const properCross = (u, v) => { const d = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  return d(u.a, u.b, v.a) * d(u.a, u.b, v.b) < 0 && d(v.a, v.b, u.a) * d(v.a, v.b, u.b) < 0; };
const overlaps = (a, b, m = 0) => a.x < b.x + b.w + m && b.x < a.x + a.w + m && a.y < b.y + b.h + m && b.y < a.y + a.h + m;

// Resistance printed beside a plain box (IEC 60062 RKM code with R as the decimal sign, or a value with Ω): "120R", "4R7",
// "4k7", "120Ω", "4.7 kΩ". A bare "1K1" or "2M1" is a relay or motor tag, so capital K and M count only with the Ω sign.
export function ohmsOf(text) {
  const t = String(text || '').trim().replace(/\s+/g, '');
  let m = /^(\d+(?:[.,]\d+)?)([kKM]?)(?:Ω|ohms?|Ohms?|OHMS?)$/.exec(t);
  if (m) return Number(m[1].replace(',', '.')) * ({k: 1e3, K: 1e3, M: 1e6}[m[2]] || 1);
  m = /^(\d+)([Rk])(\d*)$/.exec(t);
  return m ? Number(m[1] + (m[3] ? '.' + m[3] : '')) * (m[2] === 'k' ? 1e3 : 1) : null;
}

function tagLetter(code) {
  const leaf = String(code || '').split(/[=+]/).at(-1).replace(/^-/, '').split('-').at(-1);
  const l = leaf.match(TAG)?.[1] || '';
  return l === 'J' && /-J\d/.test(code) ? 'K' : l;  // relay on a board
}

// Collinear axis-aligned solid lines merged into maximal runs, grouped by axis coordinate.
function axisRuns(lines, vertical, tol) {
  // Cluster by coordinate with a tolerance: exporters drift by a few hundredths along one wire.
  const along = vertical ? 'y' : 'x', across = vertical ? 'x' : 'y';
  const items = lines.filter(l => Math.abs(l.a[across] - l.b[across]) <= tol && len(l) >= tol)
    .map(l => ({c: (l.a[across] + l.b[across]) / 2, iv: [lo(l, along), hi(l, along)]})).sort((p, q) => p.c - q.c);
  const clusters = [];
  for (const it of items) {
    const last = clusters.at(-1);
    if (last && it.c - last.cs.at(-1) <= 0.5) { last.cs.push(it.c); last.iv.push(it.iv); }
    else clusters.push({cs: [it.c], iv: [it.iv]});
  }
  const out = [];
  for (const {cs, iv} of clusters) {
    const c = cs.reduce((a, b) => a + b, 0) / cs.length;
    iv.sort((p, q) => p[0] - q[0]);
    const runs = [];
    for (const [s, e] of iv) {
      const last = runs.at(-1);
      if (last && s <= last.e + tol) last.e = Math.max(last.e, e);
      else runs.push({c, s, e});
    }
    out.push({c, runs});
  }
  return out;
}


// Circles come as true curves from some exporters and as many-sided polygons from others (EPLAN).
function circleShapes(g, H) {
  const out = (g.shapes || []).filter(s => s.curved && Math.abs(s.w - s.h) < 0.3 * Math.max(s.w, s.h)).map(s => ({x: s.x, y: s.y, w: s.w, h: s.h}));
  for (const c of g.contours || []) {
    const pts = c.points || [];
    if (pts.length < 12 || !(c.w > 0.6 * H) || Math.abs(c.w - c.h) > 0.2 * Math.max(c.w, c.h)) continue;
    const cx = c.x + c.w / 2, cy = c.y + c.h / 2, r = (c.w + c.h) / 4;
    if (pts.some(p => Math.abs(Math.hypot(p.x - cx, p.y - cy) - r) > 0.15 * r)) continue;
    if (!out.some(o => Math.abs(o.x - c.x) < 0.5 && Math.abs(o.y - c.y) < 0.5 && Math.abs(o.w - c.w) < 1)) out.push({x: c.x, y: c.y, w: c.w, h: c.h});
  }
  return out;
}

export function recognizeGeneric(g, blocks, candidates, existing = [], options = {}) {
  // Panel layouts and device face drawings: thousands of strokes per text label (schematics run 1–6). No circuit symbols to read there.
  const strokes = (g.primitives || []).length;
  if (strokes > 3000 && strokes > 30 * Math.max(1, blocks.length)) return [];
  // A single-line overview draws three-phase devices as one symbol; the multi-line sheets carry the real circuit.
  if (blocks.some(b => /单线(?:原理)?图|single[- ]line/i.test(String(b.text)) && b.y > (g.height || 0) * 0.85)) return [];
  // Small filled outlines (a sensor blade drawn with its solid actuator triangle) carry blade strokes too.
  const filledEdges = (g.paths || []).filter(p => p.filled && !p.dashed && Math.max(p.w, p.h) < 25 && (p.commands || []).length <= 8).flatMap(p => {
    const pts = p.commands.filter(c => c[0] === 'M' || c[0] === 'L').map(c => ({x: c[1], y: c[2]}));
    return pts.slice(1).map((q, i) => ({a: pts[i], b: q, filledEdge: true}));
  });
  const lines = (g.primitives || []).filter(l => !l.dashed).concat(filledEdges);
  if (!lines.length) return [];
  const labelBlocks = blocks.filter(b => TERMINAL_LABEL.test(String(b.text).trim()));
  const H = Math.max(2.5, Math.min(12, median((labelBlocks.length ? labelBlocks : blocks).map(b => b.h).filter(h => h > 0)) || 5));
  const tol = 0.4;
  const taken = existing.flatMap(d => d.maskBoxes || (d.box ? [d.box] : []));
  // Tags straight from the text layer: any letter code, not a fixed vocabulary.
  const ownTags = blocks.map(b => ({b, t: tagText(b.text)})).filter(({t}) => TAG.test(t) && !TERMINAL_LABEL.test(t))
    .map(({b, t}) => { const q = b.center || {x: b.x + b.w / 2, y: b.y - b.h / 2}; return {code: t, x: q.x, y: q.y, h: b.h, w: b.w || 0}; });
  const tags = [...ownTags, ...candidates.filter(c => tagLetter(c.code) && !TERMINAL_LABEL.test(c.code) && !ownTags.some(o => Math.hypot(o.x - c.x, o.y - c.y) < 3 || (o.code.startsWith(c.code + '-') && Math.abs(o.y - c.y) < 8 && Math.abs(o.x - c.x) < 40)))];  // "A9" read out of "A9-J1"
  // A printed resistance ("4k7", "120R", "120Ω") is a value, not a tag, even where the text layer reads it as one ("4K7").
  // "4R7" reads the same as a number-prefixed tag ("3R2" = resistor 2 of section 3), so that form stays a tag.
  const plainValue = s => ohmsOf(s) !== null && !/^\d+R\d+$/.test(String(s).trim());
  const valueBlocks = blocks.filter(b => plainValue(b.text));
  const isValue = t => plainValue(t.code) || valueBlocks.some(b => t.x > b.x - 1 && t.x < b.x + (b.w || 0) + 1 && t.y > b.y - (b.h || 0) - 1 && t.y < b.y + 1);
  // Free-form names ("ppe", "FC_D", "dcy") are common outside IEC letter codes; used only as a fallback.
  const NOT_NAME = /^(?:\d+(?:[.,]\d+)?|\d+-[A-Z]\d+|\/?\d+[./-]\d+)$/;
  const freeNames = blocks.filter(b => /^(?:[A-Za-z][A-Za-z0-9_.\-\/]{1,11}(?: \d{1,3})?|[ABDFGHJKOQ])$/.test(tagText(b.text)) && !TERMINAL_LABEL.test(tagText(b.text)) && !NOT_NAME.test(tagText(b.text)))
    // A fuse tag with its class and rating run together ("F1gg4A", "F2aM10A") keeps the tag and class.
    .map(b => { const q = b.center || {x: b.x + b.w / 2, y: b.y - b.h / 2}; return {code: tagText(b.text), x: q.x, y: q.y, w: b.w || 0, free: true}; });
  const allCircles = circleShapes(g, H);
  const curves = curvedPaths(g), closures = filledClosures(g);
  const circles = allCircles.filter(s => s.w > 0.6 * H && s.w < 7 * H);
  const out = [], tripBoxes = [];
  const allRuns = [true, false].flatMap(v => axisRuns(lines, v, tol).flatMap(({c, runs}) => runs.map(r => ({...r, vertical: v}))));
  const runEnds = allRuns.flatMap(r => [
    {x: r.vertical ? r.c : r.s, y: r.vertical ? r.s : r.c, far: r.vertical ? {x: r.c, y: r.e} : {x: r.e, y: r.c}, run: r},
    {x: r.vertical ? r.c : r.e, y: r.vertical ? r.e : r.c, far: r.vertical ? {x: r.c, y: r.s} : {x: r.s, y: r.c}, run: r}]);
  const textAt = b => b.center || {x: b.x + b.w / 2, y: b.y - b.h / 2};
  // A "×" drawn on a wire at the end of a contact gap: four short arms from one point on the wire, or two strokes crossing on it.
  // dir points from the gap end out along the lead the mark sits on.
  const crossMark = (c, a0, dir, vertical) => {
    const A = vertical ? 'y' : 'x', C = vertical ? 'x' : 'y';
    const arms = lines.filter(l => { const L = len(l), dx = Math.abs(l.a.x - l.b.x), dy = Math.abs(l.a.y - l.b.y);
      return L > 0.25 * H && L < 1.5 * H && Math.min(dx, dy) > 0.3 * L; });
    const onLead = q => Math.abs(q[C] - c) < 0.3 && (q[A] - a0) * dir > -0.6 * H && (q[A] - a0) * dir < 2.5 * H;
    for (const l of arms) for (const q of [l.a, l.b]) {
      if (!onLead(q)) continue;
      const quads = new Set(arms.flatMap(m => [[m.a, m.b], [m.b, m.a]].filter(([u]) => Math.hypot(u.x - q.x, u.y - q.y) < 0.3).map(([, v]) => (v.x > q.x ? 1 : 0) + (v.y > q.y ? 2 : 0))));
      if (quads.size === 4) return true;
    }
    for (const l of arms) for (const m of arms) {
      if (l === m) continue;
      const ml = {x: (l.a.x + l.b.x) / 2, y: (l.a.y + l.b.y) / 2}, mm = {x: (m.a.x + m.b.x) / 2, y: (m.a.y + m.b.y) / 2};
      const sl = (l.b.x - l.a.x) * (l.b.y - l.a.y), sm = (m.b.x - m.a.x) * (m.b.y - m.a.y);
      if (Math.hypot(ml.x - mm.x, ml.y - mm.y) < 0.3 && sl * sm < 0 && onLead(ml)) return true;
    }
    return false;
  };
  out.push(...recognizeMotors(allCircles, blocks, tags, freeNames, runEnds, taken, H));
  out.push(...recognizeSensors(g, blocks, tags, freeNames, runEnds, taken.concat(out.map(m => m.box)), H));
  out.push(...recognizeTransformers({curves: curves.concat(polylineWindingHumps(lines, H)), circles: allCircles, blocks, tags, freeNames, runEnds, taken: taken.concat(out.map(m => m.box)), H, tagLetter, overlaps, lines}));
  // Surge protectors: an F-tagged outline around varistors or discharge tubes. Read before the wire-gap scan, which would
  // otherwise take one protective branch inside the outline for a fuse.
  out.push(...recognizeSurgeProtectors({g, lines, circles: allCircles, blocks, tags, taken: taken.concat(out.map(m => m.box)), H, tol, tagLetter}));
  for (const m of out) taken.push(m.box);

  // Pre-pass: where every plausible symbol sits, so a tag can go to the symbol it is really closest to.
  const mids = [...out.map(m => ({x: m.box.x + m.box.w / 2, y: m.box.y + m.box.h / 2}))];
  for (const vertical of [true, false]) for (const {c, runs: axisAll} of axisRuns(lines, vertical, tol)) for (let i = 0, runs = axisAll.filter(r => r.e - r.s >= 0.8 * H); i + 1 < runs.length; i++) {
    const r1 = runs[i], r2 = runs[i + 1], gap = r2.s - r1.e;
    if (gap < 0.8 * H || gap > 9 * H || r1.e - r1.s < 0.8 * H || r2.e - r2.s < 0.8 * H) continue;
    const m = (r1.e + r2.s) / 2;
    mids.push(vertical ? {x: c, y: m} : {x: m, y: c});
  }
  // Distance from a text to a symbol's drawn extent (0 inside), so a tag printed against the symbol is never lost to a neighbour.
  const boxDist = (t, b) => { const hw = t.free && !/[\d-]/.test(t.code) ? (t.w || 0) / 2 : 0;  /* a long plain name printed beside the symbol */ return Math.hypot(Math.max(0, b.x - t.x - hw, t.x - hw - b.x - b.w), Math.max(0, b.y - t.y, t.y - b.y - b.h)); };
  const ownedElsewhere = (t, mid, b) => mids.some(m => Math.hypot(m.x - mid.x, m.y - mid.y) > H && Math.hypot(t.x - m.x, t.y - m.y) < 0.8 * boxDist(t, b));
  // Tags are printed at least as large as the model or rating notes around a symbol: smaller text costs distance.
  const pick = (list, mid, b, prefer) => {
    if (!list.length) return undefined;
    const hMax = Math.max(...list.map(t => t.h || H));
    const cost = t => boxDist(t, b) + 3 * Math.max(0, hMax - (t.h || H)) + (prefer && !prefer.test(tagLetter(t.code)) ? 4 * H : 0);
    const sorted = list.sort((u, v) => cost(u) - cost(v));
    return sorted.find(t => !ownedElsewhere(t, mid, b)) || sorted[0];
  };

  for (const vertical of [true, false]) {
    const A = vertical ? 'y' : 'x', C = vertical ? 'x' : 'y';  // along / across
    for (const {c, runs: allAxisRuns} of axisRuns(lines, vertical, tol)) {
      // Stubs shorter than a lead belong to the symbol drawn between two real wire runs (trip boxes, coil bends).
      const runs = allAxisRuns.filter(r => r.e - r.s >= 0.8 * H);
      for (let i = 0; i + 1 < runs.length; i++) {
        const r1 = runs[i], r2 = runs[i + 1], gap = r2.s - r1.e;
        const dbg = globalThis.__GDBG && globalThis.__GDBG(vertical, c, r1, r2, gap, H);
        if (gap < 0.8 * H || gap > 9 * H) { dbg && dbg('gap-size'); continue; }
        if (r1.e - r1.s < 0.8 * H || r2.e - r2.s < 0.8 * H) { dbg && dbg('short-leads'); continue; }
        // Contact images and legends draw symbols with free-floating leads; a circuit symbol is wired on at least one side.
        const farA = vertical ? {x: c, y: r1.s} : {x: r1.s, y: c}, farB = vertical ? {x: c, y: r2.e} : {x: r2.e, y: c};
        const anchored = (p, run) => run.e - run.s >= 4 * H || lines.some(l => {
          if (Math.abs(l.a[C] - c) < tol && Math.abs(l.b[C] - c) < tol) return false;  // the run itself
          if ([l.a, l.b].some(q => Math.hypot(q.x - p.x, q.y - p.y) < 0.8 * H)) return true;
          return Math.abs(l.a[A] - l.b[A]) < tol && Math.abs(l.a[A] - p[A]) < tol && lo(l, C) - tol <= p[C] && hi(l, C) + tol >= p[C];
        }) || circles.some(s => Math.hypot(s.x + s.w / 2 - p.x, s.y + s.h / 2 - p.y) < s.w / 2 + 0.8 * H);
        // A lead broken by a plug or terminal gap still leads on: another run picks up on the same line just past the break.
        const continues = (run, before) => allAxisRuns.some(r => r !== run && r.e - r.s >= 0.8 * H && (before ? r.e < run.s && run.s - r.e <= 1.5 * H : r.s > run.e && r.s - run.e <= 1.5 * H));
        if (!anchored(farA, r1) && !anchored(farB, r2) && !continues(r1, true) && !continues(r2, false)) { dbg && dbg('floating'); continue; }
        const w = 3 * H;
        const corridor = vertical ? {x: c - w, y: r1.e, w: 2 * w, h: gap} : {x: r1.e, y: c - w, w: gap, h: 2 * w};
        const endA = vertical ? {x: c, y: r1.e} : {x: r1.e, y: c}, endB = vertical ? {x: c, y: r2.s} : {x: r2.s, y: c};
        const nearBox = (p, b) => p.x > b.x - H && p.x < b.x + b.w + H && p.y > b.y - H && p.y < b.y + b.h + H;
        if (taken.some(b => overlaps(b, corridor, -0.5) || nearBox(endA, b) || nearBox(endB, b))) { dbg && dbg('taken'); continue; }
        const inside = p => p[A] >= r1.e - 0.5 * H && p[A] <= r2.s + 0.5 * H && Math.abs(p[C] - c) <= w + H;
        const ink = lines.filter(l => inside(l.a) && inside(l.b) && len(l) < 3 * gap + 2 * H &&
          !(Math.abs(l.a[C] - c) < tol && Math.abs(l.b[C] - c) < tol && (hi(l, A) <= r1.e + tol || lo(l, A) >= r2.s - tol)));
        // A break contact's fixed side ends in a short hook across the axis (IEC 60617 S00229); the blade, hinged on the other
        // wire end, crosses that hook and may reach well past it. Such a blade overshoots the gap and is kept with its ink.
        const runEnd = q => Math.abs(q[C] - c) < 0.3 * H && (Math.abs(q[A] - r1.e) < 0.3 * H ? 1 : Math.abs(q[A] - r2.s) < 0.3 * H ? 2 : 0);
        // A dash of a mechanical linkage (a row of short collinear strokes) is not a hook.
        const dashed = h => lines.some(m => m !== h && Math.abs(m.a[A] - m.b[A]) < tol && Math.abs(m.a[A] - h.a[A]) < tol &&
          Math.max(lo(m, C), lo(h, C)) - Math.min(hi(m, C), hi(h, C)) < 1.5 * H);
        const hooks = ink.filter(l => Math.abs(l.a[A] - l.b[A]) < tol && len(l) < 3 * H && (runEnd(l.a) || runEnd(l.b)) && !dashed(l));
        const crossesHook = l => { const at = runEnd(l.a) || runEnd(l.b);
          return at && hooks.some(h => (runEnd(h.a) || runEnd(h.b)) !== at && properCross(l, h)); };
        const overshoot = lines.filter(l => !ink.includes(l) && len(l) < gap + 2 * H && Math.min(Math.abs(l.a.x - l.b.x), Math.abs(l.a.y - l.b.y)) > Math.max(tol, 0.12 * len(l)) &&
          [l.a, l.b].every(q => q[A] > r1.e - 1.5 * H && q[A] < r2.s + 1.5 * H && Math.abs(q[C] - c) <= w) && crossesHook(l));
        ink.push(...overshoot);
        const rings = circles.filter(s => inside({x: s.x + s.w / 2, y: s.y + s.h / 2}) && Math.abs((vertical ? s.x + s.w / 2 : s.y + s.h / 2) - c) < s.w);
        const arcs = gapArcs(curves, inside, c, vertical, H);  // humps of an inductor are curves, not lines
        // ... unless the export broke each hump into short strokes: three such humps, all to one side, count as arcs and leave the ink.
        const bumps = polylineHumps(ink, c, vertical, H);
        if (bumps.arcs.length >= 3 && bumps.arcs.every(b => b.side === bumps.arcs[0].side)) { arcs.push(...bumps.arcs); for (const l of bumps.used) ink.splice(ink.indexOf(l), 1); }
        if (!ink.length && !rings.length && !arcs.length) { dbg && dbg('no-ink'); continue; }
        const slanted = ink.filter(l => Math.min(Math.abs(l.a.x - l.b.x), Math.abs(l.a.y - l.b.y)) > Math.max(tol, 0.12 * len(l)));
        // A contact blade is hinged at one wire end and spans most of the gap; loose diagonals are not blades.
        const hinged = l => [l.a, l.b].some(q => Math.abs(q[C] - c) < 0.6 * H && q[A] > r1.e - 0.6 * H && q[A] < r2.s + 0.6 * H);
        const blades = slanted.filter(l => hinged(l) && Math.abs(l.a[A] - l.b[A]) > 0.45 * gap);
        const diags = rings.length ? slanted : blades;
        const perp = ink.filter(l => Math.abs(l.a[A] - l.b[A]) < tol);
        const para = ink.filter(l => Math.abs(l.a[C] - l.b[C]) < tol && Math.abs(l.a[C] - c) > tol);
        const crossesAxis = l => lo(l, C) < c - 0.3 * H && hi(l, C) > c + 0.3 * H;
        // A coil box is crossed by one wire; a long box edge spanning several circuits is a module (PLC, relay base).
        // A box sitting on a long edge (module outline, terminal row) is a module terminal, not a coil.
        const onLongEdge = perp.filter(crossesAxis).some(e => lines.some(l => Math.abs(l.a[A] - l.b[A]) < tol && Math.abs(l.a[A] - e.a[A]) < tol && lo(l, C) < c - 5 * H && hi(l, C) > c + 5 * H));
        const rectLike = perp.filter(crossesAxis).length >= 2 && para.length >= 2 && perp.filter(crossesAxis).every(l => len(l) <= 6 * H) && !onLongEdge;

        // Ports at the two wire ends that bound the gap.
        const p1 = vertical ? {x: c, y: r1.e} : {x: r1.e, y: c}, p2 = vertical ? {x: c, y: r2.s} : {x: r2.s, y: c};
        // Terminal labels: nearest short label to each port, within a few text heights.
        const near = (p, other) => labelBlocks.map(b => ({b, q: b.center || {x: b.x + b.w / 2, y: b.y - b.h / 2}}))
          .filter(({q}) => Math.abs(q[C] - c) < 3.5 * H && Math.abs(q[A] - p[A]) < 4 * H && Math.abs(q[A] - p[A]) <= Math.abs(q[A] - other[A]))
          .sort((u, v) => Math.hypot(u.q.x - p.x, u.q.y - p.y) - Math.hypot(v.q.x - p.x, v.q.y - p.y))[0]?.b.text.trim();
        const L1 = near(p1, p2), L2 = near(p2, p1);
        const mid = {x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2};
        const xs = ink.flatMap(l => [l.a[C], l.b[C]]).concat(rings.flatMap(s => vertical ? [s.x, s.x + s.w] : [s.y, s.y + s.h]), [c - 0.5 * H, c + 0.5 * H]);
        const cMin = Math.min(...xs), cMax = Math.max(...xs);
        // The hook and an overshooting blade belong to the symbol, so the box reaches over them; otherwise they are left as wire stubs.
        const reach = [...hooks, ...overshoot].flatMap(l => [l.a[A], l.b[A]]), a0 = Math.min(r1.e, ...reach), a1 = Math.max(r2.s, ...reach);
        let box = vertical ? {x: cMin, y: a0, w: cMax - cMin, h: a1 - a0} : {x: a0, y: cMin, w: a1 - a0, h: cMax - cMin};
        const boxIn = perp.filter(l => lo(l, C) < c - 0.3 * H && hi(l, C) > c + 0.3 * H).length >= 2 && para.length >= 2;
        const coilHint = boxIn && [L1, L2].some(t => /^A[12]$/.test(t || ''));
        const tag = pick(tags.filter(t => !isValue(t) && Math.abs(t[C] - c) < 12 * H && Math.abs(t[A] - mid[A]) < gap / 2 + 5 * H && !(diags.length && /^[XW]/.test(tagLetter(t.code)))), mid, box, coilHint ? /^(?:K|Q|Y)/ : null);
        const free = tag ? null : pick(freeNames.filter(t => !isValue(t) && Math.abs(t[C] - c) - (vertical && !/[\d-]/.test(t.code) ? (t.w || 0) / 2 : 0) < 7 * H && Math.abs(t[A] - mid[A]) < gap / 2 + 3 * H), mid, box);
        let code = tag?.code || free?.code || '';
        const letter = tag ? tagLetter(code) : '';
        let ohms = null, ohmsText = '';

        // Two-digit numbers (11/12, 13/14, 21/22...) carry contact function in the last digit;
        // single digits (1/2, 3/4, 5/6) are main-circuit pole numbers and say nothing about NO/NC.
        const pairNum = /^\d{2,3}$/.test(L1 || '') && /^\d{2,3}$/.test(L2 || '') ? [Number(L1) % 10, Number(L2) % 10].sort().join('') : '';
        const poleNum = /^[1-6]$/.test(L1 || '') && /^[1-6]$/.test(L2 || '');
        const coilLabels = /^A[12]$/.test(L1 || '') || /^A[12]$/.test(L2 || '');

        // Diode, zigzag resistor, inductor: shapes the box / blade / ring rules below never claim.
        // Circles too large to count among the rings (a transistor's envelope round the whole gap).
        const envelopes = allCircles.filter(s => s.w >= 7 * H && s.w <= 12 * H && inside({x: s.x + s.w / 2, y: s.y + s.h / 2}));
        const shape = classifyGapInk({slanted: slanted.concat(closures.filter(l => inside(l.a) && inside(l.b))), perp, para, rings, arcs, c, A, C, s: r1.e, e: r2.s, gap, H, letter, all: lines, envelopes});
        if (shape) {
          // The halves of an optocoupler often share one tag between them; they wait for their partner below.
          if (!code && shape.type !== 'lamp' && !shape.emitting && !shape.light) continue;
          // A gate lead and the flags of a zener bar leave the gap; the box reaches over them so they are not read as wire stubs.
          const own = ink.concat(shape.extra || []);
          // A transistor's envelope circle belongs to the symbol too.
          const env = shape.envelope ? [{a: {x: shape.envelope.x, y: shape.envelope.y}, b: {x: shape.envelope.x + shape.envelope.w, y: shape.envelope.y + shape.envelope.h}}] : [];
          const xs3 = own.concat(env).flatMap(l => [l.a[C], l.b[C]]).concat(arcs.flatMap(s => vertical ? [s.x, s.x + s.w] : [s.y, s.y + s.h]), [c - 0.5 * H, c + 0.5 * H]);
          const as3 = (shape.extra || []).concat(env).flatMap(l => [l.a[A], l.b[A]]), sa0 = Math.min(r1.e, ...as3), sa1 = Math.max(r2.s, ...as3);
          const sbox = vertical ? {x: Math.min(...xs3), y: sa0, w: Math.max(...xs3) - Math.min(...xs3), h: sa1 - sa0} : {x: sa0, y: Math.min(...xs3), w: sa1 - sa0, h: Math.max(...xs3) - Math.min(...xs3)};
          const ak = shape.anodeAtStart ? ['A', 'K'] : ['K', 'A'];
          const sids = shape.ends || (/^(?:diode|zener|thyristor|gto|photodiode|photothyristor)$/.test(shape.type) ? ak : shape.type === 'igbt' ? (shape.collectorAtStart ? ['C', 'E'] : ['E', 'C'])
            : shape.type === 'lamp' ? ['1', '2'] : GENERIC_PORT_IDS[shape.type]);
          const ports = [{id: sids[0], label: L1 || sids[0], x: p1.x, y: p1.y}, {id: sids[1], label: L2 || sids[1], x: p2.x, y: p2.y}];
          if (shape.gate) {
            // The gate's (base's) printed name (G, G1, B...) sits by the end of its lead.
            const gid = shape.gateId || 'G', g = shape.gate, lg = blocks.map(b => ({t: b.text.trim(), q: b.center || {x: b.x + b.w / 2, y: b.y - b.h / 2}}))
              .filter(({t, q}) => new RegExp('^' + gid + '\\d?$').test(t) && Math.hypot(q.x - g.x, q.y - g.y) < 3 * H).sort((u, v) => Math.hypot(u.q.x - g.x, u.q.y - g.y) - Math.hypot(v.q.x - g.x, v.q.y - g.y))[0]?.t;
            ports.push({id: gid, label: lg || gid, x: g.x, y: g.y});
          }
          out.push({type: shape.type, tag: code, box: sbox, maskBoxes: [sbox], generic: true, vertical, axis: c, span: [r1.e, r2.s], printedLabels: [L1 || '', L2 || ''],
            ...(shape.emitting ? {emitting: shape.emitting} : {}), ...(shape.light ? {light: shape.light} : {}), ...(shape.polarity ? {polarity: shape.polarity} : {}),
            ...(shape.hidden ? {hiddenPorts: shape.hidden} : {}), ...(shape.stages ? {stages: shape.stages} : {}), ...(shape.envelope && /Damper$/.test(shape.type) ? {envelope: shape.envelope} : {}),
            ports,
            displayName: '通用识别 · ' + shape.type, description: '通用规则识别：导线断口内的' + (shape.desc || {diode: '三角形加横杠（二极管）', lamp: '三角形加横杠（发光二极管指示）', resistor: '锯齿线（电阻）', reactor: '连续半圆弧（电感 / 电抗器）',
              zener: '三角形加两端带折边的横杠（稳压二极管）', thyristor: '三角形加横杠、阴极旁引出门极（晶闸管）', gto: '三角形加横杠、阴极旁引出门极，门极线上加一道短横（门极可关断晶闸管 GTO，画法按推测）', igbt: '两条斜线接沟道横杠、旁边隔开的门极板和发射极箭头（IGBT）',
              npn: '两条斜线接基极横杠、基极引线和朝外的发射极箭头（NPN 三极管）', pnp: '两条斜线接基极横杠、基极引线和朝里的发射极箭头（PNP 三极管）',
              nmos: '漏极、源极引线接沟道、旁边隔开的栅极板和朝沟道的衬底箭头（N 沟道 MOSFET）', pmos: '漏极、源极引线接沟道、旁边隔开的栅极板和朝外的衬底箭头（P 沟道 MOSFET）',
              npnDarlington: '两只 NPN 三极管，前一只的发射极接后一只的基极、集电极接在一起（NPN 达林顿管）', pnpDarlington: '两只 PNP 三极管，前一只的发射极接后一只的基极、集电极接在一起（PNP 达林顿管）',
              phototransistor: '两条斜线接横杠、没有基极线，两个箭头指向横杠（光敏三极管）', photodiode: '三角形加横杠，两个箭头指向它（光敏二极管）',
              photothyristor: '三角形加横杠、阴极旁引出门极，两个箭头指向它（光控晶闸管）',
              diac: '两道横杠间两个方向相反、分在导线两侧的三角形，没有门极（双向触发二极管 DIAC），T1/T2 按画的先后定',
              triac: '两道横杠间两个方向相反、分在导线两侧的三角形，横杠旁引出门极（双向晶闸管）',
              phototriac: '两道横杠间两个方向相反、分在导线两侧的三角形，两个箭头指向它（光控双向晶闸管）' + (shape.gate ? '' : '；没画门极，T1/T2 按画的先后定')}[shape.type])
              .replace(/^两只/, shape.stages ? ['', '', '两', '三', '四', '五'][shape.stages] + '只' : '两只') + (shape.envelope && !shape.desc ? '，外面画一个圆圈' : '') + '；待核对',
            evidence: [{feature: 'generic_' + shape.why + (L1 || L2 ? '_terminal_labels' : '') + (code ? '_tag' : ''), count: 2}]});
          continue;
        }

        let type = null, why = '', bladeNC = null, geoNC = null, fieldNC = false, heaterBars = false, innerInk = 0, enters = false, rcEnds = null, release = null;
        // A lamp is a ring filling the wire gap, tagged as a signal device (H / P / E) or not tagged with a letter code at all.
        const lampX = rings.length && diags.length >= 2 && rings.some(s => Math.max(s.w, s.h) >= 0.6 * gap) && (!letter || /^[HPE]/.test(letter));
        if (rings.length && /^Y/.test(letter)) { type = 'solenoid'; why = 'valve_ring'; }
        else if (lampX || (rings.length && /^H/.test(letter))) { type = 'lamp'; why = 'circle_with_cross'; }
        else if (rings.length && /^M/.test(letter)) { type = 'motor'; why = 'circle_motor'; }
        else if (diags.length >= 2 && rings.some(s => Math.max(s.w, s.h) >= 0.6 * gap || s.w >= 1.6 * H)) { dbg && dbg('ring-not-lamp'); continue; }  // a crossed ring that is not a lamp is no blade either
        // Breaker with its trip units drawn in the same gap: a short blade hinged on one wire end, boxes filling the rest.
        else if (rectLike && !diags.length && /^[QF]/.test(letter) && !/^FU/.test(letter) &&
          slanted.some(l => hinged(l) && Math.abs(l.a[A] - l.b[A]) > 0.8 * H && Math.abs(l.a[A] - l.b[A]) < 0.45 * gap)) { type = 'breaker'; why = 'blade_with_trip_boxes'; }
        else if (rectLike && !diags.length) {
          // Ink inside the outline (the conductor drawn through the box, a step or a loop) marks a release, not an empty coil box.
          { const caps = perp.filter(crossesAxis), oLo = Math.min(...caps.map(l => lo(l, C))), oHi = Math.max(...caps.map(l => hi(l, C)));
            const oA0 = Math.min(...caps.map(l => l.a[A])), oA1 = Math.max(...caps.map(l => l.a[A]));
            const within = q => q[C] > oLo + tol && q[C] < oHi - tol && q[A] > oA0 + tol && q[A] < oA1 - tol;
            innerInk = ink.filter(l => !caps.includes(l) && (within(l.a) || within(l.b))).length;
            // The wire runs on past an end of the outline into the box: a coil's leads stop at its edges.
            enters = caps.some(l => (l.a[A] < r1.e - tol && l.a[A] > r1.s) || (l.a[A] > r2.s + tol && l.a[A] < r2.e)); }
          // Three or more bars across the box inside it: heating element (IEC 60617), whatever the tag letter.
          // Bars match the box's end caps in extent, and the box is long along the wire.
          const caps = perp.filter(l => crossesAxis(l) && (Math.abs(l.a[A] - r1.e) < 0.3 * H || Math.abs(l.a[A] - r2.s) < 0.3 * H));
          const cap = caps[0], capLen = cap ? len(cap) : 0;
          const bars = cap && gap > 1.5 * capLen ? perp.filter(l => crossesAxis(l) && l.a[A] > r1.e + 0.3 * H && l.a[A] < r2.s - 0.3 * H &&
            Math.abs(lo(l, C) - lo(cap, C)) < 0.2 * capLen && Math.abs(hi(l, C) - hi(cap, C)) < 0.2 * capLen).length : 0;
          // A resistor box and two capacitor plates in series on the wire (IEC 60617 S00555 and S00567): an RC suppressor, wired
          // across a coil or a contact and often drawn inside a module outline. Plates: two strokes across the wire, of equal
          // length and close together, outside the resistor's two end caps.
          const across = perp.filter(crossesAxis);
          const plates = across.filter(l => across.some(m => m !== l && Math.abs(m.a[A] - l.a[A]) > 0.1 * H && Math.abs(m.a[A] - l.a[A]) < 0.6 * H &&
            Math.abs(len(m) - len(l)) < 0.2 * len(l)));
          const rEnds = perp.filter(l => !plates.includes(l) && lo(l, C) <= c + tol && hi(l, C) >= c - tol).sort((u, v) => u.a[A] - v.a[A]);
          const rLo = rEnds.length ? rEnds[0].a[A] : 0, rHi = rEnds.length ? rEnds[rEnds.length - 1].a[A] : 0;
          const rSides = para.filter(l => lo(l, A) > rLo - tol && hi(l, A) < rHi + tol);
          const rcSeries = plates.length === 2 && rEnds.length === 2 && rHi - rLo >= H &&
            rSides.some(l => l.a[C] < c) && rSides.some(l => l.a[C] > c) && plates.every(l => l.a[A] > rHi + 0.2 * H || l.a[A] < rLo - 0.2 * H);
          // Shunt release (IEC 60947-2): a coil box whose two terminals are printed C1 and C2; undervoltage release: D1 and D2.
          const printed = p => blocks.map(b => ({t: String(b.text).trim(), q: textAt(b)})).filter(({t, q}) => /^[CD][12]$/.test(t) &&
            Math.abs(q[C] - c) < 3.5 * H && Math.abs(q[A] - p[A]) < 4 * H).sort((u, v) => Math.hypot(u.q.x - p.x, u.q.y - p.y) - Math.hypot(v.q.x - p.x, v.q.y - p.y))[0]?.t;
          const C1 = printed(p1), C2 = printed(p2);
          if (rcSeries) {
            type = 'rcSnubber'; why = 'resistor_box_and_capacitor_plates';
            // A module outline round both: its edges across the wire, just beyond the gap, are the two terminals.
            const pl = len(plates[0]), edge = (from, to) => lines.filter(l => Math.abs(l.a[A] - l.b[A]) < tol && crossesAxis(l) && len(l) > 1.2 * pl && len(l) < 4 * pl &&
              l.a[A] >= Math.min(from, to) - tol && l.a[A] <= Math.max(from, to) + tol).sort((u, v) => Math.abs(u.a[A] - from) - Math.abs(v.a[A] - from))[0];
            const top = edge(r1.e, r1.e - 2 * H), bottom = edge(r2.s, r2.s + 2 * H);
            if (top && bottom) {
              const e0 = top.a[A], e1 = bottom.a[A], c0 = Math.min(lo(top, C), lo(bottom, C)), c1 = Math.max(hi(top, C), hi(bottom, C));
              box = vertical ? {x: c0, y: e0, w: c1 - c0, h: e1 - e0} : {x: e0, y: c0, w: e1 - e0, h: c1 - c0};
              rcEnds = [vertical ? {x: c, y: e0} : {x: e0, y: c}, vertical ? {x: c, y: e1} : {x: e1, y: c}];
            }
          } else if (C1 && C2 && C1 !== C2 && C1[0] === C2[0]) {
            const uv = C1[0] === 'D';
            type = uv ? 'undervoltageRelease' : 'shuntRelease'; why = uv ? 'box_d1_d2_terminals' : 'box_c1_c2_terminals'; release = [C1, C2];
            // Named as a part of its breaker ("-Q2.YO", "=A1-Q3-YU"); a printed C1 / C2 / D1 / D2 is a terminal, never the tag.
            const own = blocks.map(b => ({t: tagText(b.text), q: textAt(b)})).filter(({t, q}) => {
              const m = t.match(/^(.+?)[.\-:]Y[A-Z]{0,2}\d{0,2}$/);
              return m && TAG.test(m[1]) && /^[QF]/.test(tagLetter(m[1])) && Math.abs(q[C] - c) < 12 * H && Math.abs(q[A] - mid[A]) < gap / 2 + 5 * H;
            }).sort((u, v) => Math.hypot(u.q.x - mid.x, u.q.y - mid.y) - Math.hypot(v.q.x - mid.x, v.q.y - mid.y))[0];
            code = own ? own.t : /^[CD][12]$/.test(code) ? '' : code;
          }
          else if (bars >= 3 && !/^(?:K|Q|Y|A)/.test(letter)) { type = 'heater'; why = 'hatched_box'; heaterBars = true; }
          else if (/^Y/.test(letter)) type = 'solenoid';
          else if (/^K/.test(letter) || coilLabels) type = /^(?:KM|Q)/.test(letter) || (!letter && /^(?:KM|Q)/i.test(code)) ? 'contactorCoil' : 'coil';
          else if (/^H/.test(letter)) type = 'lamp';
          else if (/^RC/.test(letter)) type = 'snubber';
          else if (/^R/.test(letter)) type = 'resistor';  // IEC 60617 resistor; E / EH stay heaters
          else if (/^E/.test(letter)) type = 'heater';
          else if (/^Q/.test(letter) || (!letter && code)) type = /^(?:KM|Q)/i.test(code.replace(/^[-\d]+/, '')) ? 'contactorCoil' : 'coil';  // QM/QA contactors (IEC 81346) and free-named coils
          else if (/^F(?:U)?$/.test(letter) && !/^(?:A[12]|PE)$/.test(L1 || '') && !/^(?:A[12]|PE)$/.test(L2 || '')) type = 'fuse';
          // No tag, but a resistance printed beside the box: a resistor; 120 Ω across a line is the standard CAN / RS-485 bus termination.
          else if (!letter && !code) {
            const val = blocks.map(b => ({b, q: textAt(b), v: ohmsOf(b.text)})).filter(({q, v}) => v !== null && Math.abs(q[C] - c) < 3.5 * H && q[A] > r1.e - H && q[A] < r2.s + H)
              .sort((u, v) => Math.abs(u.q[C] - c) - Math.abs(v.q[C] - c))[0];
            if (val) { type = val.v === 120 ? 'busTerminator' : 'resistor'; ohms = val.v; ohmsText = String(val.b.text).trim(); }
          }
          if (!heaterBars && !rcSeries && !release) why = 'box_in_wire_gap';
          // A box the wire runs into, with a step or loop drawn inside, is a breaker's release (thermal / magnetic), not a coil;
          // nearby text then is the breaker's accessory model (e.g. an auxiliary block's type), not a coil name. Printed A1/A2 still wins.
          if (['coil', 'contactorCoil'].includes(type) && innerInk && enters && !coilLabels) { type = null; why = ''; }
        } else if (diags.length && !rings.length && diags.every(l => hi(l, C) - lo(l, C) > 0.9 * gap + H)) { dbg && dbg('too-flat-for-blade'); continue;  // long flat diagonals: device outlines in layout views
        } else if (diags.length) {
          let nc = null;
          { const blade = diags.slice().sort((u, v) => len(v) - len(u))[0], ends = [blade.a, blade.b];
            geoNC = crossesHook(blade) || perp.some(l => len(l) < 2 * H && ends.some(e => [l.a, l.b].some(q => Math.hypot(q.x - e.x, q.y - e.y) < 0.6 * H) ||
              (Math.abs(l.a[A] - e[A]) < 0.6 * H && lo(l, C) - 0.3 * H < e[C] && hi(l, C) + 0.3 * H > e[C]))); }
          if (pairNum === '12' || /^(?:95|96)$/.test(L1 || '') || /^(?:95|96)$/.test(L2 || '')) nc = true;
          else if (pairNum === '34' || /^(?:97|98)$/.test(L1 || '')) nc = false;
          else if (/^[QF]/.test(letter)) nc = false;  // a trip mark on a protective device looks like an NC hook
          else {
            const blade = diags.sort((u, v) => len(v) - len(u))[0];
            const ends = [blade.a, blade.b];
            nc = crossesHook(blade) || perp.some(l => len(l) < 2 * H && ends.some(e => [l.a, l.b].some(q => Math.hypot(q.x - e.x, q.y - e.y) < 0.6 * H) ||
              (Math.abs(l.a[A] - e[A]) < 0.6 * H && lo(l, C) - 0.3 * H < e[C] && hi(l, C) + 0.3 * H > e[C])));
          }
          // A small closed body lying along the blade is a fuse link (fuse switch-disconnector).
          const blade0 = diags.slice().sort((u, v) => len(v) - len(u))[0];
          const onBlade = q => { const dx = blade0.b.x - blade0.a.x, dy = blade0.b.y - blade0.a.y, L = Math.hypot(dx, dy) || 1;
            return Math.abs((q.x - blade0.a.x) * dy - (q.y - blade0.a.y) * dx) / L < 0.6 * H; };
          const fuseBody = (g.shapes || []).some(sh => !sh.curved && Math.max(sh.w, sh.h) < 3.5 * H && Math.max(sh.w, sh.h) > 0.8 * H &&
            inside({x: sh.x + sh.w / 2, y: sh.y + sh.h / 2}) && onBlade({x: sh.x + sh.w / 2, y: sh.y + sh.h / 2}));
          const thermalPair = [L1, L2].filter(t => /^(?:95|96|97|98)$/.test(t || '')).length === 2;
          // A "×" on the lead of the fixed contact (IEC 60617 draws it for the breaker function) on a single contact that is
          // not a protective device (Q/F): these drawings use it for a snap-action microswitch, drawn open. The blade's free end
          // stops short of the fixed contact's bar; a blade crossing that bar would be a closed contact and is left as read.
          const hingeAt = q => Math.abs(q[C] - c) < 0.6 * H;
          const fixedA = [blade0.a, blade0.b].some(q => hingeAt(q) && Math.abs(q[A] - r2.s) < 0.6 * H) ? r1.e : [blade0.a, blade0.b].some(q => hingeAt(q) && Math.abs(q[A] - r1.e) < 0.6 * H) ? r2.s : null;
          const xMark = fixedA !== null && !/^[QF]/.test(letter) && crossMark(c, fixedA, fixedA === r1.e ? -1 : 1, vertical);
          const meets = l => { const d = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
            return d(blade0.a, blade0.b, l.a) * d(blade0.a, blade0.b, l.b) <= 0 && d(l.a, l.b, blade0.a) * d(l.a, l.b, blade0.b) <= 0; };
          const microswitch = xMark && !fuseBody && !thermalPair && !perp.some(meets);
          if (microswitch) { type = 'microswitch'; why = 'blade_x_mark'; nc = false; }
          else if (fuseBody) { type = 'fuse'; why = 'fuse_on_blade'; }
          else if (thermalPair) type = 'thermal';  // overload auxiliary contact: follows its protective device, not a coil
          else if (!code && !nc) type = 'contactNO';  // provisional untagged pole; kept only if it joins a tagged multi-pole group
          // No tag, but unmistakably a break contact: the blade crosses the hook on the fixed side. Field contacts (sensor,
          // feedback, brush-wear detection) are drawn this way at the end of a cable with no device tag of their own.
          else if (!code && nc && crossesHook(blade0)) { type = 'contactNC'; fieldNC = true; }
          else if (letter === 'S' || (!letter && code)) type = nc ? 'buttonNC' : 'buttonNO';
          else if (/^B/.test(letter) || /^S[LPQRT]/.test(letter)) type = nc ? 'limitNC' : 'limitNO';  // IEC 81346 B-class sensor contacts, GB/T 7159 SQ/SP/SL/SR/ST
          else if (/^S/.test(letter)) type = nc ? 'buttonNC' : 'buttonNO';  // SB, SA, SE ...: refined by letter code at the end
          else if (/^[QF]/.test(letter) && pairNum && !/^(?:95|96|97|98)$/.test(L1 || '')) type = nc ? 'breakerAuxNC' : 'breakerAuxNO';  // two-digit numbers on a protective device: auxiliary contact
          else if (/^[QF]/.test(letter) && (!nc || poleNum)) type = 'breaker';
          else if (/^K/.test(letter) || letter === 'F') type = nc ? 'contactNC' : 'contactNO';
          // A contact inside a unit (IEC 81346 A / U / G: a braking-resistor unit's thermostat, a supply's status relay):
          // a break contact by its crossed hook, or a make contact with both terminals printed.
          else if (/^[AUG]/.test(letter) && (nc || (L1 && L2))) type = nc ? 'contactNC' : 'contactNO';
          bladeNC = nc;
          if (!fuseBody && !microswitch) why = nc ? (crossesHook(blade0) ? 'blade_crossing_hook' : 'blade_nc') : 'blade_no';
        } else if (rings.length && (/^X/.test(letter) || !code) && rings.every(s => s.w < 1.6 * H)) { type = 'terminal'; why = 'terminal_ring'; }
        dbg && dbg('classify', {L1, L2, code, letter, ink: ink.length, diags: diags.length, perp: perp.length, para: para.length, rings: rings.length, rectLike, type});
        if (!type && rectLike && !diags.length) tripBoxes.push({vertical, axis: c, span: [r1.e, r2.s], ports: [{x: p1.x, y: p1.y}, {x: p2.x, y: p2.y}], box, tag: code});
        // W = cable or conductor marking, never a component; a heater on a cable keeps the cable name as a provisional tag.
        let tagNote = null;
        let provisional = '';
        if (fieldNC) {
          // Named after the nearest cable (W) mark, the usual way a field contact is identified on the drawing.
          const cable = tags.filter(t => tagLetter(t.code) === 'W' && Math.hypot(t.x - mid.x, t.y - mid.y) < 20 * H)
            .sort((u, v) => Math.hypot(u.x - mid.x, u.y - mid.y) - Math.hypot(v.x - mid.x, v.y - mid.y))[0];
          provisional = (cable ? cable.code + '·' : '') + '常闭触点（临时）'; tagNote = 'provisional';
        }
        if (ohms !== null && ['resistor', 'busTerminator'].includes(type)) { provisional = (type === 'busTerminator' ? '总线终端电阻' : '电阻') + ' ' + ohmsText + '（临时）'; tagNote = 'provisional'; }
        if (type === 'rcSnubber' && !/^R/.test(letter)) { provisional = 'RC支路（临时）'; tagNote = 'provisional'; }
        if (type === 'shuntRelease' && !code) { provisional = '分励脱扣（临时）'; tagNote = 'provisional'; }
        if (type === 'undervoltageRelease' && !code) { provisional = '欠压脱扣（临时）'; tagNote = 'provisional'; }
        if (heaterBars && !/^[ER]/.test(letter)) {
          // No heater tag printed: name it after the cable feeding it (or the nearest code), clearly provisional.
          const cable = pick(tags.filter(t => tagLetter(t.code) === 'W' && Math.abs(t[C] - c) < 12 * H && Math.abs(t[A] - mid[A]) < gap / 2 + 10 * H), mid, box);
          provisional = (cable?.code || code || '加热器') + '·加热器（临时）'; tagNote = 'provisional';
        } else if (letter === 'W') type = null;
        if (!type) continue;
        const delay = ['coil', 'contactorCoil'].includes(type) ? delayMark({g, ink, inside, c, C, H}) : null;
        if (!code && ohms === null && !fieldNC && !['terminal', 'lamp', 'fuse', 'rcSnubber', 'shuntRelease', 'undervoltageRelease'].includes(type) && !(type === 'contactNO' && bladeNC === false)) continue;  // untagged NO blades wait for pole grouping; nothing else stays untagged

        // Changeover: a common (x1) and one of x2/x4 on the axis, the third terminal printed beside the far end.
        let changeover = null;
        // A protective device's auxiliary (Q/F with two-digit numbers) is drawn the same way and keeps its breaker linkage.
        if (['contactNO', 'contactNC', 'buttonNO', 'buttonNC', 'breakerAuxNO', 'breakerAuxNC'].includes(type) && /^\d{2}$/.test(L1 || '') && /^\d{2}$/.test(L2 || '') && L1[0] === L2[0]) {
          const tens = L1[0], d1 = L1[1], d2 = L2[1];
          const common = d1 === '1' ? 1 : d2 === '1' ? 2 : 0, other = common === 1 ? d2 : d1;
          if (common && (other === '2' || other === '4')) {
            const want = tens + (other === '2' ? '4' : '2'), far = common === 1 ? p2 : p1, near = common === 1 ? p1 : p2;
            const lab = labelBlocks.filter(b => String(b.text).trim() === want).map(textAt)
              .filter(q => Math.abs(q[A] - far[A]) < 2 * H && Math.abs(q[C] - c) > 0.5 * H && Math.abs(q[C] - c) < 5 * H)
              .sort((u, v) => Math.hypot(u.x - far.x, u.y - far.y) - Math.hypot(v.x - far.x, v.y - far.y))[0];
            // The third lead lies beside the axis and is a real lead, not the dot or tick that ends the far terminal.
            const end = lab && runEnds.filter(e => Math.hypot(e.x - lab.x, e.y - lab.y) < 3 * H && Math.hypot(e.x - far.x, e.y - far.y) > 0.8 * H &&
              Math.abs(e[C] - c) > 0.5 * H && e.run.e - e.run.s >= 0.8 * H &&
              Math.abs(e[A] - far[A]) < 1.5 * H && Math.hypot(e.far.x - near.x, e.far.y - near.y) > Math.hypot(e.x - near.x, e.y - near.y))
              .sort((u, v) => Math.hypot(u.x - lab.x, u.y - lab.y) - Math.hypot(v.x - lab.x, v.y - lab.y))[0];
            if (end) changeover = {common: near, nc: other === '2' ? far : {x: end.x, y: end.y}, no: other === '4' ? far : {x: end.x, y: end.y},
              labels: {c: tens + '1', nc: tens + '2', no: tens + '4'}, third: {x: end.x, y: end.y}};
          }
        }
        // Board relay changeover ("3" common, "1" and "5"): the blade leaves the common end and rests on a hooked stub beside
        // the far end; the far end on the axis is the make (NO) side, the stub the break (NC) side.
        if (!changeover && diags.length === 1 && ['contactNO', 'contactNC', 'buttonNO', 'buttonNC'].includes(type) && /^\d$/.test(L1 || '') && /^\d$/.test(L2 || '')) {
          const bl = diags[0], hingeAt1 = [bl.a, bl.b].some(q => Math.hypot(q.x - p1.x, q.y - p1.y) < 0.8 * H);
          const nearP = hingeAt1 ? p1 : p2, farP = hingeAt1 ? p2 : p1, free = [bl.a, bl.b].sort((u, v) => Math.hypot(v.x - nearP.x, v.y - nearP.y) - Math.hypot(u.x - nearP.x, u.y - nearP.y))[0];
          const stub = lines.find(l => Math.abs(l.a[C] - l.b[C]) < tol && Math.abs(l.a[C] - c) > 0.5 * H && Math.abs(l.a[C] - c) < 4 * H && len(l) < 3 * H &&
            Math.abs(l.a[C] - free[C]) < 0.8 * H && Math.min(Math.abs(l.a[A] - farP[A]), Math.abs(l.b[A] - farP[A])) < 2 * H);
          if (stub) {
            const sEnd = [stub.a, stub.b].sort((u, v) => Math.abs(v[A] - nearP[A]) - Math.abs(u[A] - nearP[A]))[0];
            const used = new Set([L1, L2]);
            const lab = labelBlocks.map(b => ({t: String(b.text).trim(), q: textAt(b)})).filter(({t, q}) => /^\d$/.test(t) && !used.has(t) &&
              Math.hypot(q.x - sEnd.x, q.y - sEnd.y) < 2.5 * H).sort((u, v) => Math.hypot(u.q.x - sEnd.x, u.q.y - sEnd.y) - Math.hypot(v.q.x - sEnd.x, v.q.y - sEnd.y))[0];
            const Lc = hingeAt1 ? L1 : L2, Lno = hingeAt1 ? L2 : L1;
            if (lab) changeover = {common: nearP, nc: {x: sEnd.x, y: sEnd.y}, no: farP, labels: {c: Lc, nc: lab.t, no: Lno}, third: {x: sEnd.x, y: sEnd.y}};
          }
        }
        if (changeover) {
          const xs2 = [box.x, box.x + box.w, changeover.third.x], ys2 = [box.y, box.y + box.h, changeover.third.y];
          const cbox = {x: Math.min(...xs2), y: Math.min(...ys2), w: Math.max(...xs2) - Math.min(...xs2), h: Math.max(...ys2) - Math.min(...ys2)};
          // Breaker auxiliary changeovers keep the printed 11/12/14 or 21/22/24 as their own terminals so the breaker drives them.
          const aux = /^breakerAux/.test(type), tens = changeover.labels.c[0], auxType = aux && (tens === '1' ? 'breakerAuxChangeover' : tens === '2' ? 'breakerAuxChangeover2' : null);
          const ids = auxType ? [changeover.labels.c, changeover.labels.nc, changeover.labels.no] : ['11', '12', '14'], kind = auxType || 'changeover';
          out.push({type: kind, tag: code, ref: code, box: cbox, maskBoxes: [cbox], generic: true, vertical, axis: c, span: [r1.e, r2.s],
            ports: [{id: ids[0], label: changeover.labels.c, ...changeover.common}, {id: ids[1], label: changeover.labels.nc, ...changeover.nc}, {id: ids[2], label: changeover.labels.no, ...changeover.no}],
            contactPair: ids.join('/'), displayName: '通用识别 · ' + kind,
            description: auxType ? '通用规则识别：保护器件转换辅助触点（公共端、常闭、常开三端，随同位号断路器动作）；待核对' : '通用规则识别：转换触点（公共端、常闭、常开三端）；待核对',
            evidence: [{feature: 'generic_changeover_terminal_triple' + (code ? '_tag' : ''), count: 3}, ...(aux ? [{feature: 'generic_protective_aux_letter', count: 1}] : [])]});
          continue;
        }
        if (type === 'thermal') {
          const ordered = [{p: p1, l: L1}, {p: p2, l: L2}];
          out.push({type, tag: code, box, maskBoxes: [box], generic: true, vertical, axis: c, span: [r1.e, r2.s],
            ports: ordered.map(({p, l}) => ({id: l, label: l, x: p.x, y: p.y})),
            displayName: '通用识别 · thermal', description: '通用规则识别：95/96 或 97/98 过载辅助触点，跟随同位号保护器件；待核对',
            evidence: [{feature: 'generic_overload_contact_terminal_labels' + (code ? '_tag' : ''), count: 2}]});
          continue;
        }
        if (type === 'lamp') {
          // A lighting fixture is drawn like a signal lamp (a crossed ring), but its leads carry the supply names L and N, and a
          // third lead may leave the ring sideways to PE. It is a load on the mains, so it gets L / N / PE terminals.
          const supplyAt = (p, other) => blocks.map(b => ({t: String(b.text).trim(), q: textAt(b)})).filter(({t, q}) => /^(?:L[123]?|N)$/.test(t) &&
            Math.abs(q[C] - c) < 2 * H && Math.abs(q[A] - p[A]) < 4 * H && Math.abs(q[A] - p[A]) <= Math.abs(q[A] - other[A]))
            .sort((u, v) => Math.hypot(u.q.x - p.x, u.q.y - p.y) - Math.hypot(v.q.x - p.x, v.q.y - p.y))[0];
          const s1 = supplyAt(p1, p2), s2 = supplyAt(p2, p1), S1 = s1?.t, S2 = s2?.t, live = t => /^L/.test(t || '');
          if ((live(S1) && S2 === 'N') || (S1 === 'N' && live(S2))) {
            const ring = [...rings].sort((u, v) => v.w * v.h - u.w * u.h)[0], o = {x: ring.x + ring.w / 2, y: ring.y + ring.h / 2}, rad = (ring.w + ring.h) / 4;
            const segDist = (q, r) => { const a = r.vertical ? {x: r.c, y: r.s} : {x: r.s, y: r.c}, b = r.vertical ? {x: r.c, y: r.e} : {x: r.e, y: r.c};
              const t = Math.max(0, Math.min(1, ((q.x - a.x) * (b.x - a.x) + (q.y - a.y) * (b.y - a.y)) / ((b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1)));
              return Math.hypot(q.x - a.x - t * (b.x - a.x), q.y - a.y - t * (b.y - a.y)); };
            const peText = blocks.filter(b => String(b.text).trim() === 'PE').map(textAt);
            // The PE lead runs square to the supply axis, starts at the ring and is labelled PE somewhere along it.
            const pe = runEnds.filter(e => e.run.vertical !== vertical && Math.abs(Math.hypot(e.x - o.x, e.y - o.y) - rad) < 0.6 * H &&
              Math.hypot(e.far.x - o.x, e.far.y - o.y) > Math.hypot(e.x - o.x, e.y - o.y) && e.run.e - e.run.s >= 0.5 * H &&
              peText.some(q => segDist(q, e.run) < 2 * H))
              .sort((u, v) => Math.hypot(u.x - o.x, u.y - o.y) - Math.hypot(v.x - o.x, v.y - o.y))[0];
            const at = (t, q) => ({id: live(t) ? 'L' : 'N', label: t, x: q.x, y: q.y});
            const lports = [at(S1, p1), at(S2, p2), ...(pe ? [{id: 'PE', label: 'PE', x: pe.x, y: pe.y}] : [])];
            // Only the ring is masked across the supply axis, so the PE lead stays a wire from the ring to wherever it is earthed.
            const mask = vertical ? {x: ring.x, y: box.y, w: ring.w, h: box.h} : {x: box.x, y: ring.y, w: box.w, h: ring.h};
            const xs3 = [mask.x, mask.x + mask.w, ...lports.map(q => q.x)], ys3 = [mask.y, mask.y + mask.h, ...lports.map(q => q.y)];
            const lbox = {x: Math.min(...xs3), y: Math.min(...ys3), w: Math.max(...xs3) - Math.min(...xs3), h: Math.max(...ys3) - Math.min(...ys3)};
            out.push({type: 'lighting', tag: code || '照明灯（临时）', ...(code ? {} : {temporaryTag: true}), box: lbox, maskBoxes: [mask], ports: lports, hiddenPorts: pe ? [] : ['PE'],
              generic: true, vertical, axis: c, span: [r1.e, r2.s], printedLabels: [S1, S2], displayName: '通用识别 · 照明灯',
              supplyFit: Math.hypot(s1.q.x - p1.x, s1.q.y - p1.y) + Math.hypot(s2.q.x - p2.x, s2.q.y - p2.y),
              description: '通用规则识别：画法同指示灯（圆里打叉），但两端引线印着电源 L、N' + (pe ? '，侧面引线印 PE' : '') + '，按 L/N 照明灯（负载）处理；待核对',
              evidence: [{feature: 'generic_circle_with_cross_supply_labels' + (pe ? '_pe' : '') + (code ? '_tag' : ''), count: lports.length}]});
            continue;
          }
        }
        const ids = {...GENERIC_PORT_IDS, microswitch: ['1', '2'], coil: ['A1', 'A2'], contactorCoil: ['A1', 'A2'], solenoid: ['A1', 'A2'], contactNO: ['13', '14'], contactNC: ['21', '22'],
          buttonNO: ['13', '14'], buttonNC: ['21', '22'], breakerAuxNO: ['13', '14'], breakerAuxNC: ['21', '22'], breaker: ['1', '2'], lamp: ['1', '2'], heater: ['1', '2'], motor: ['1', '2'], terminal: ['1', '2'], fuse: ['1', '2'], busTerminator: ['1', '2'], rcSnubber: ['1', '2'], shuntRelease: ['C1', 'C2'], undervoltageRelease: ['D1', 'D2'], ...(fieldNC ? {contactNC: ['1', '2']} : {})}[type];
        let ports = [{id: ids[0], label: L1 || ids[0], x: p1.x, y: p1.y}, {id: ids[1], label: L2 || ids[1], x: p2.x, y: p2.y}];
        if (ids[0] === 'A1' && L1 === 'A2' && L2 === 'A1') ports = [{...ports[0], id: 'A2'}, {...ports[1], id: 'A1'}];
        if (release) ports = ports.map((p, k) => ({...p, id: release[k], label: release[k]}));
        if (rcEnds) ports = ports.map((p, k) => ({...p, ...rcEnds[k]}));
        if (type === 'rcSnubber') ports = ports.map(p => /^A[12]$/.test(p.label) ? {...p, label: p.id} : p);  // A1 / A2 name the coil it is wired across
        const reference = ['contactNO', 'contactNC', 'breakerAuxNO', 'breakerAuxNC'].includes(type);
        out.push({type, tag: tagNote ? provisional : code, ...(tagNote ? {temporaryTag: true} : {}), ...(reference ? {ref: code} : {}), ...(tag && code === tag.code ? {tagDist: Math.hypot(tag.x - mid.x, tag.y - mid.y)} : {}), box, maskBoxes: [box], ports, generic: true, vertical, axis: c, span: [r1.e, r2.s], printedLabels: [L1 || '', L2 || ''], ...(delay ? {delayMark: delay} : {}),
          ...(why === 'fuse_on_blade' ? {bladeFuse: true} : {}), ...(geoNC !== null ? {geoNC} : {}), displayName: '通用识别 · ' + (type === 'microswitch' ? '微动开关' : type),
          ...(ohms !== null ? {resistance: ohms} : {}),
          description: type === 'rcSnubber' ? '通用规则识别：同一根导线上串着电阻方框和电容两块极板（RC 抑制支路）' + (rcEnds ? '，画在模块外框里，端子取外框两边' : '') + '；不当作导通，不计算阻容；待核对' :
            type === 'shuntRelease' ? '通用规则识别：线圈方框两端印 C1、C2（IEC 60947-2 分励脱扣器端子）' + (tagNote ? '' : '，位号带断路器前缀') + '；待核对' :
            type === 'undervoltageRelease' ? '通用规则识别：线圈方框两端印 D1、D2（IEC 60947-2 欠压脱扣器端子），失电时断路器脱扣' + (tagNote ? '' : '，位号带断路器前缀') + '；待核对' :
            type === 'busTerminator' ? '通用规则识别：无位号方框旁印 120 Ω（CAN / RS-485 总线终端电阻的标准阻值），按总线终端电阻处理；待核对' :
            ohms !== null ? '通用规则识别：无位号方框旁印阻值，按电阻处理；待核对' :
            fieldNC ? '通用规则识别：没有位号、刀片越过固定端横钩的常闭触点（IEC 60617），按现场常闭触点处理，名字取最近的电缆号；待核对' :
            type === 'microswitch' ? '通用规则识别：固定端引线上画着 × 的单个触点，位号不是保护器件（Q/F），按微动开关（图示断开）处理；待核对' : '通用规则识别：导线断口内符号、两端端子号和位号字母；待核对',
          evidence: [{feature: 'generic_' + why + (L1 || L2 ? '_terminal_labels' : '') + (code ? '_tag' : '') + (ohms !== null ? '_printed_resistance' : ''), count: 2}]});
      }
    }
  }
  out.push(...recognizeThreadedFuses(lines, tags, pick, taken.concat(out.map(d => d.box)), labelBlocks, H, tol));
  out.push(...recognizeCapacitors({lines, curves, tags, pick, taken: taken.concat(out.map(d => d.box)), labelBlocks, blocks, H, tol, axisRuns, tagLetter, overlaps}));
  out.push(...recognizeStubChangeovers(lines, tags, pick, taken.concat(out.map(d => d.box)), labelBlocks, H, tol));
  const coilNames = new Set(out.filter(d => ['coil', 'contactorCoil', 'solenoid'].includes(d.type)).map(d => d.tag));
  // Multi-pole devices often carry one tag to the left of the operating mechanism, far from the poles.
  const groupTag = box => {
    const cx = box.x + box.w / 2, cy = box.y + box.h / 2;
    const inReach = t => t.y > box.y - 4 * H && t.y < box.y + box.h + 4 * H && t.x > box.x - 25 * H && t.x < box.x + box.w + 8 * H ||
      t.x > box.x - 4 * H && t.x < box.x + box.w + 4 * H && t.y > box.y - 25 * H && t.y < box.y + box.h + 8 * H;
    const free = tags.filter(t => inReach(t) && /^[QKF]/.test(tagLetter(t.code)) && !out.some(d => d.tag === t.code && !overlaps(d.box, box, H)));
    return free.sort((u, v) => boxDist(u, box) - boxDist(v, box))[0]?.code || '';
  };
  // A straight line threading three or more boxes is a rail or strip in a layout view, not a wire.
  const boxed = new Map();
  for (const d of out) if (['coil', 'contactorCoil', 'solenoid', 'heater', 'fuse'].includes(d.type) && !d.bladeFuse) {
    const k = (d.vertical ? 'v' : 'h') + d.axis; boxed.set(k, (boxed.get(k) || 0) + 1);
  }
  for (let i = out.length - 1; i >= 0; i--) {
    const d = out[i];
    if (['coil', 'contactorCoil', 'solenoid', 'heater', 'fuse'].includes(d.type) && !d.bladeFuse && boxed.get((d.vertical ? 'v' : 'h') + d.axis) >= 3) out.splice(i, 1);
  }
  // Devices mounted side by side on a rail (layout views) touch or nearly touch; schematic coils are spread out.
  const BOXES = ['coil', 'contactorCoil', 'solenoid', 'heater', 'fuse', 'lamp'];  // screw heads on a rail look like lamps
  const width = d => d.vertical ? d.box.w : d.box.h, span = d => d.vertical ? [d.box.y, d.box.y + d.box.h] : [d.box.x, d.box.x + d.box.w];
  const packed = new Set();
  for (const d of out) if (BOXES.includes(d.type)) for (const e of out) {
    if (e === d || !BOXES.includes(e.type) || e.vertical !== d.vertical) continue;
    const [a0, a1] = span(d), [b0, b1] = span(e);
    if (Math.min(a1, b1) - Math.max(a0, b0) > 0.5 * Math.min(a1 - a0, b1 - b0) && Math.abs(e.axis - d.axis) < 1.6 * Math.max(width(d), width(e))) { packed.add(d); packed.add(e); }
  }
  // Printed A1/A2 marks a real coil even when a suppressor box sits right beside it.
  // Fuse links drawn on switch blades are poles of one fuse switch, side by side by design.
  for (let i = out.length - 1; i >= 0; i--) if (packed.has(out[i]) && !out[i].bladeFuse && !(out[i].printedLabels || []).some(t => /^A[12]$/.test(t))) out.splice(i, 1);
  // A box right under a blade on the same wire is that switch's own trip element (thermal / magnetic release), not a coil.
  const BLADES = ['breaker', 'contactNO', 'contactNC', 'buttonNO', 'buttonNC'];
  for (const d of tripBoxes) {  // untagged boxes under a blade: the blade's own trip element
    const blade = out.find(e => BLADES.includes(e.type) && e.vertical === d.vertical && Math.abs(e.axis - d.axis) < 0.5 * H && !e.trip &&
      (Math.abs(e.span[1] - d.span[0]) < 6 * H || Math.abs(d.span[1] - e.span[0]) < 6 * H));  // thermal + magnetic releases may stack below the blade
    if (!blade) continue;
    const far = blade.span[0] < d.span[0] ? 1 : 0;
    blade.ports[far] = {...blade.ports[far], x: d.ports[far].x, y: d.ports[far].y};
    blade.trip = {side: far, at: far ? d.span[1] : d.span[0]};
    const bx = Math.min(blade.box.x, d.box.x), by = Math.min(blade.box.y, d.box.y);
    blade.box = {x: bx, y: by, w: Math.max(blade.box.x + blade.box.w, d.box.x + d.box.w) - bx, h: Math.max(blade.box.y + blade.box.h, d.box.y + d.box.h) - by};
    blade.maskBoxes = [blade.box];
  }
  for (let i = out.length - 1; i >= 0; i--) {
    const d = out[i];
    // A box read as a fuse carrying the blade's own tag is that protective switch's trip element too (thermal step plus magnetic release).
    const ownFuse = d.type === 'fuse' && d.tag && d.span;
    if ((!['coil', 'contactorCoil'].includes(d.type) && !ownFuse) || (d.printedLabels || []).some(t => /^A[12]$/.test(t))) continue;
    const blade = out.find(e => BLADES.includes(e.type) && e.vertical === d.vertical && Math.abs(e.axis - d.axis) < 0.5 * H &&
      (Math.abs(e.span[1] - d.span[0]) < 2.5 * H || Math.abs(d.span[1] - e.span[0]) < 2.5 * H) && (ownFuse ? e.tag === d.tag : (!e.tag || !d.tag || e.tag === d.tag)));
    if (!blade) continue;
    out.splice(i, 1);
    if (blade.type !== 'breaker') { blade.type = 'breaker'; blade.ports = [{...blade.ports[0], id: '1'}, {...blade.ports[1], id: '2'}]; delete blade.ref; blade.displayName = '通用识别 · breaker'; }
    blade.box = {x: Math.min(blade.box.x, d.box.x), y: Math.min(blade.box.y, d.box.y), w: Math.max(blade.box.x + blade.box.w, d.box.x + d.box.w) - Math.min(blade.box.x, d.box.x), h: Math.max(blade.box.y + blade.box.h, d.box.y + d.box.h) - Math.min(blade.box.y, d.box.y)};
    blade.maskBoxes = [blade.box];
    const far = blade.span[0] < d.span[0] ? 1 : 0;  // the trip box side becomes the switch's outgoing terminal
    blade.ports[far] = {...blade.ports[far], x: d.ports[far].x, y: d.ports[far].y};
    blade.trip = {side: far, at: far ? d.span[1] : d.span[0]};  // span stays the blade's, so poles still line up
  }
  // A contact named like a coil on this page belongs to that coil, whatever its letter code suggests.
  const liveCoilNames = new Set(out.filter(d => ['coil', 'contactorCoil', 'solenoid'].includes(d.type)).map(d => d.tag));  // after trip boxes left the list
  for (const d of out) if (['buttonNO', 'buttonNC', 'breaker'].includes(d.type) && d.tag && liveCoilNames.has(d.tag)) {
    const nc = d.type === 'buttonNC';
    d.type = nc ? 'contactNC' : 'contactNO'; d.ref = d.tag;
    d.ports = [{...d.ports[0], id: nc ? '21' : '13'}, {...d.ports[1], id: nc ? '22' : '14'}];
    d.displayName = '通用识别 · ' + d.type;
  }
  // Stable ids per page: label audits and documents look devices up by id. Untagged single blades never stand alone.

  // A ring read along both of its axes: the reading with L / N supply leads (lighting) wins over the plain lamp, and of two
  // lighting readings the one whose L / N marks sit right at the lead ends is the real one.
  const lit = out.filter(d => d.type === 'lighting');
  const kept = out.filter(d => d.type === 'lamp' ? !lit.some(l => overlaps(l.maskBoxes[0], d.box, 0)) :
    d.type !== 'lighting' || !lit.some(l => l !== d && overlaps(l.maskBoxes[0], d.maskBoxes[0], 0) && l.supplyFit < d.supplyFit));
  for (const d of lit) delete d.supplyFit;
  // One symbol can be reached from two scans (both axes of a box); keep it once.
  const unique = [];
  kept.splice(0, kept.length, ...pairOptocouplers(kept, H));
  kept.splice(0, kept.length, ...pairDampers(kept, lines, H));
  // Two contacts on parallel wires are two poles even when their gap ink (a linkage shared through both blades) makes
  // their boxes overlap. Protective switches keep the old reading: their trip elements are merged per pole above.
  const POLE = /^(?:button|contact|limit)(?:NO|NC)$/;
  const otherPole = (u, d) => POLE.test(u.type) && POLE.test(d.type) && u.span && d.span && u.vertical === d.vertical && Math.abs(u.axis - d.axis) > 0.5 * H;
  adoptLinkedPoles(kept, {prims: g.primitives || [], H, tagLetter});
  for (const d of out) delete d.tagDist;
  for (const d of groupPoles(kept, H, groupTag)) if ((d.tag || ['terminal', 'lamp', 'motor', 'motor3'].includes(d.type)) && !unique.some(u => u.type === d.type && u.tag === d.tag && overlaps(u.box, d.box, H) && !otherPole(u, d))) unique.push(d);
  // A single pole named like a multi-pole protective switch on this page is that switch's auxiliary contact.
  const ownerTags = new Set([...unique.filter(d => d.type === 'breaker3').map(d => d.tag),
    ...existing.filter(d => d.tag && (d.type === 'motorBreaker' || /^thermalBreaker[2-4]$|^motorBreakerMain3$/.test(d.type))).map(d => d.tag)]);
  for (const d of unique) if (d.type === 'breaker' && ownerTags.has(d.tag)) asBreakerAux(d);
  // An 11/12/14 changeover named like a surge protector on this page is that protector's remote-signal contact.
  const surgeTags = new Set([...unique, ...existing].filter(d => d.tag && /^(?:spd[A-Z]|signalSPD|canSurge)/.test(d.type) && d.type !== 'spdAuxChangeover').map(d => d.tag));
  for (const d of unique) if (/^(?:breakerAuxChangeover|changeover)$/.test(d.type) && surgeTags.has(d.tag) && d.ports.map(p => p.label).join('/') === '11/12/14') {
    d.type = 'spdAuxChangeover'; d.ref = d.tag; d.ports = d.ports.map(p => ({...p, id: p.label})); d.contactPair = '11/12/14';
    d.displayName = '通用识别 · 防雷器状态触点';
    d.description = '通用规则识别：与同页防雷器同位号的 11/12/14 转换触点，是防雷器的遥信反馈，随防雷器动作；待核对';
    d.evidence = [...(d.evidence || []).filter(e => e.feature !== 'generic_protective_aux_letter'), {feature: 'generic_surge_status_same_tag', count: 1}];
  }
  // GB/T 7159 two-letter codes: FU is a fuse, whatever the blade looks like.
  for (const d of unique) if ((d.type === 'breaker' || d.type === 'breaker3') && /^FU/.test(tagLetter(d.tag))) { d.type = 'fuse'; d.displayName = '通用识别 · fuse'; d.ports = d.ports.slice(0, 2).map((p, k) => ({...p, id: String(k + 1)})); }
  // Protective switches enter the simulator as breaker owners, so their auxiliary contacts can follow them across pages.
  for (const d of unique) if (d.type === 'breaker' || d.type === 'breaker3') {
    d.type = d.type === 'breaker' ? 'thermalBreaker1' : 'thermalBreaker3'; d.displayName = '通用识别 · ' + (d.type === 'thermalBreaker1' ? '一极保护开关' : '三极保护开关');
  }
  refineGenericTypes(unique, {blocks, H, tagLetter});
  // A contact beside an RH mark is a humidity switch; its RH box is not a hand actuator.
  refineHygrostats(unique, {g, blocks, H});
  refineActuators(unique, {g, curves, circles: allCircles, blocks, H, tagLetter});
  refineByCaption(unique, {blocks, H});
  groupEstopPoles(unique, H);
  groupSelectorPoles(unique, {blocks, H});
  // Multi-position selectors: a position diagram, a position table or a position legend says which contact each position closes.
  unique.push(...refineSelectors(unique, {g, lines, blocks, tags, H, tagLetter, taken: taken.concat(existing.flatMap(d => d.box ? [d.box] : []))}));
  // Selectors with three or more positions drawn as one blade fanned over three or more fixed contacts (or two, with an off position between).
  unique.push(...recognizeRotarySelectors(unique, {lines, runEnds, blocks, tags, H, tagLetter, taken: taken.concat(existing.flatMap(d => d.box ? [d.box] : []))}));
  // Specialist recognizers read a 3/4 hand contact by its printed terminals alone; its actuator glyph still says whether it springs back.
  refineActuators(existing.filter(d => d.type === 'switch34'), {g, curves, circles: allCircles, blocks, H, tagLetter});
  // Overload relays, brakes, AC/DC supplies and plug-in connectors: conductors drawn into a box or a socket, which the wire-gap scan cannot read.
  unique.push(...recognizePowerDevices({g, lines, blocks, tags, taken: taken.concat(unique.flatMap(d => d.maskBoxes || [d.box]), existing.flatMap(d => d.box ? [d.box] : [])), H, tol, tagLetter}));
  // Earth marks, unwired PE terminals and socket outlets: boundary symbols with no wire gap or box of their own.
  unique.push(...recognizeBoundaryMarks({g, lines, blocks, tags, taken: taken.concat(unique.flatMap(d => d.maskBoxes || [d.box]), existing.flatMap(d => d.box ? [d.box] : [])),
    existing: existing.concat(unique), circles: allCircles, H, tol, tagLetter}));
  // Heating elements (a box split by bars into narrow cells) the wire-gap scan did not read: housed loads and untagged elements.
  unique.push(...recognizeHeaters({g, lines, blocks, tags, taken: taken.concat(unique.map(d => d.box), existing.flatMap(d => d.box ? [d.box] : [])), H, tol, tagLetter}));
  // Interface boxes last: a box any other rule already read (a coil, a trip box, a specialist's module) stays theirs.
  // A box read as a whole simulator type takes in the contacts already read inside it: they are its own drawn insides.
  const inBoxes = recognizeBoxes({g, lines, allRuns, blocks, tags, taken: taken.concat(unique.flatMap(d => d.maskBoxes || [d.box]), existing.flatMap(d => d.box ? [d.box] : [])), ports: existing.flatMap(d => d.ports || []), generic: unique, H, tol, tagLetter});
  for (const d of inBoxes.filter(d => d.absorbs)) {
    const r = d.box;
    for (let i = unique.length - 1; i >= 0; i--) {
      const b = unique[i].box, c = {x: b.x + b.w / 2, y: b.y + b.h / 2};
      if (c.x > r.x && c.x < r.x + r.w && c.y > r.y && c.y < r.y + r.h) unique.splice(i, 1);
    }
    delete d.absorbs;
  }
  unique.push(...inBoxes);
  // Boxes marked with a fibre connector family are optical couplers and ports, not electrical interfaces.
  refineOptical(unique, {g, blocks, H, tol});
  // A hand contact wired straight into a one-channel box that says emergency stop is that stop button's contact.
  refineByWiredChannel(unique, {runs: allRuns, others: existing, tol});
  // Incoming cross-sheet arrows that carry a supply's potentials become that page's supply boundary.
  unique.push(...recognizeSupplies({g, blocks, existing, H, options}));
  // Three RC branches joined end to end into a triangle, or meeting at one star point: one three-phase RC snubber.
  unique.push(...recognizeDeltaRC(unique, {g, tags, H, tagLetter, taken: taken.concat(existing.flatMap(d => d.box ? [d.box] : []))}));
  // A fibre port's runs to its coupler are its connections: they name the coupler by its final id.
  const ids = new Map(unique.map((d, i) => [d, `generic-${i + 1}-${d.type}`]));
  return unique.map(d => {
    const {fibreRuns, ...rest} = d, id = ids.get(d);
    if (!fibreRuns) return {...rest, id};
    return {...rest, id, opticalRoutes: fibreRuns.filter(f => ids.has(f.peer)).map((f, k) => ({id: id + '-fibre-' + (k + 1), from: {deviceId: id, port: f.port},
      to: {deviceId: ids.get(f.peer), port: f.peerPort}, points: f.points, medium: 'optical', evidence: 'generic_optical_run', confirmed: false, review: true}))};
  });
}

// Two or three identical contacts side by side over the same span form one multi-pole device.
function groupPoles(devs, H, groupTag = () => '') {
  // Fuse poles side by side over one span carry one tag printed beside one of them.
  // The other poles of a fuse switch (an unfused neutral) switch with it: same device, same conducting role.
  for (const d of devs) if (d.bladeFuse) for (const e of devs) if (['contactNO', 'contactNC', 'breaker', 'buttonNO', 'buttonNC'].includes(e.type) && (!e.tag || e.tag === d.tag) &&
    e.vertical === d.vertical && Math.abs(e.span[0] - d.span[0]) < 0.5 * H && Math.abs(e.span[1] - d.span[1]) < 0.5 * H && Math.abs(e.axis - d.axis) < 6 * H) {
    e.type = 'fuse'; e.bladeFuse = true; e.tag = d.tag; e.ports = e.ports.map((p, k) => ({...p, id: String(k + 1)}));
  }
  for (const d of devs) if (d.type === 'fuse' && !d.tag) {
    const mate = devs.find(e => e !== d && e.type === 'fuse' && e.tag && e.vertical === d.vertical && Math.abs(e.span[0] - d.span[0]) < 0.5 * H &&
      Math.abs(e.span[1] - d.span[1]) < 0.5 * H && Math.abs(e.axis - d.axis) < 6 * H);
    if (mate) d.tag = mate.tag;
  }
  const used = new Set(), out = [];
  for (let i = 0; i < devs.length; i++) {
    if (used.has(i)) continue;
    const d = devs[i];
    if (!['contactNO', 'breaker', 'buttonNO'].includes(d.type)) { out.push(d); continue; }
    const row = devs.map((e, j) => [e, j]).filter(([e, j]) => !used.has(j) && e.vertical === d.vertical && ['contactNO', 'breaker', 'buttonNO'].includes(e.type) &&
      Math.abs(e.span[0] - d.span[0]) < 0.5 * H && Math.abs(e.span[1] - d.span[1]) < 0.5 * H && Math.abs(e.axis - d.axis) < 12 * H)
      .sort((u, v) => u[0].axis - v[0].axis);
    const pitch = row.length === 3 ? [row[1][0].axis - row[0][0].axis, row[2][0].axis - row[1][0].axis] : [];
    let rowTags = new Set(row.map(([e]) => e.tag).filter(Boolean));
    if (row.length === 3 && rowTags.size === 0) {
      const xs0 = row.flatMap(([e]) => [e.box.x, e.box.x + e.box.w]), ys0 = row.flatMap(([e]) => [e.box.y, e.box.y + e.box.h]);
      const t = groupTag({x: Math.min(...xs0), y: Math.min(...ys0), w: Math.max(...xs0) - Math.min(...xs0), h: Math.max(...ys0) - Math.min(...ys0)});
      if (t) { row.forEach(([e]) => { e.tag = t; }); rowTags = new Set([t]); }
    }
    if (row.length !== 3 || rowTags.size !== 1 || Math.abs(pitch[0] - pitch[1]) > 0.2 * Math.max(...pitch)) { out.push(d); continue; }  // poles of one device share one tag
    // A hand switch (letter S) with three poles is a selector or a three-pole switch, never contactor main contacts.
    if (/^S/.test(tagLetter([...rowTags][0]))) { out.push(d); continue; }
    row.forEach(([, j]) => used.add(j));
    const tag = row.map(([e]) => e.tag).find(Boolean) || '';
    const type = row.some(([e]) => e.type === 'breaker' || e.trip) ? 'breaker3' : 'contactor3';  // trip elements make it a protective switch  // three ganged NO poles: contactor main contacts unless drawn as breakers
    const xs = row.flatMap(([e]) => [e.box.x, e.box.x + e.box.w]), ys = row.flatMap(([e]) => [e.box.y, e.box.y + e.box.h]);
    const box = {x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys)};
    // Ganged poles are drawn alike: one pole's trip element means all three end below their trip boxes.
    const trip = row.map(([e]) => e.trip).find(Boolean);
    const moved = (e, i) => !trip || trip.side !== i || e.trip ? e.ports[i] : {...e.ports[i], ...(e.vertical ? {y: trip.at} : {x: trip.at})};
    const printed = (e, i) => (e.printedLabels || [])[i] || '';
    const ports = row.flatMap(([e], k) => [{...moved(e, 0), id: String(2 * k + 1), label: printed(e, 0) || String(2 * k + 1)},
      {...moved(e, 1), id: String(2 * k + 2), label: printed(e, 1) || String(2 * k + 2)}]);
    const px = ports.map(p => p.x), py = ports.map(p => p.y);
    const gx0 = Math.min(box.x, ...px), gy0 = Math.min(box.y, ...py), gbox = {x: gx0, y: gy0, w: Math.max(box.x + box.w, ...px) - gx0, h: Math.max(box.y + box.h, ...py) - gy0};
    out.push({...d, type, tag, ...(type === 'contactor3' ? {ref: tag} : {ref: undefined}), box: gbox, maskBoxes: [gbox], ports,
      displayName: '通用识别 · ' + type, evidence: [{feature: 'generic_three_aligned_poles', count: 3}]});
  }
  return out;
}

// Motors: a circle carrying the letter M; wire ends that stop on its rim are the terminals.
function recognizeMotors(circles, blocks, tags, freeNames, runEnds, taken, H) {
  const out = [];
  const textAt = b => b.center || {x: b.x + b.w / 2, y: b.y - b.h / 2};
  const rings = circles.filter(s => s.w > 2.5 * H && s.w < 14 * H && s.h > 2.5 * H);
  for (const s of rings) {
    const cx = s.x + s.w / 2, cy = s.y + s.h / 2, rx = s.w / 2, ry = s.h / 2;
    const rho = p => Math.hypot((p.x - cx) / rx, (p.y - cy) / ry);
    if (!blocks.some(b => /^M(?:\s*\d?~?)?$/.test(String(b.text).trim()) && rho(textAt(b)) < 0.75)) continue;
    const box = {x: s.x, y: s.y, w: s.w, h: s.h};
    if (taken.some(b => overlaps(b, box, -0.5))) continue;
    const ends = runEnds.filter(e => rho(e) > 0.7 && rho(e) < 1.25 && rho(e.far) > rho(e) + 0.3);
    const uniq = [];
    for (const e of ends) if (!uniq.some(u => Math.hypot(u.x - e.x, u.y - e.y) < 0.6 * H)) uniq.push(e);
    const nearLabel = p => blocks.filter(b => /^(?:[UVW][12]?|PE|\d{1,2}|[+-]|A[12]|[DEF][12])$/.test(String(b.text).trim()))
      .map(b => ({t: String(b.text).trim(), q: textAt(b)})).filter(({q}) => Math.hypot(q.x - p.x, q.y - p.y) < 2.5 * H)
      .sort((u, v) => Math.hypot(u.q.x - p.x, u.q.y - p.y) - Math.hypot(v.q.x - p.x, v.q.y - p.y))[0]?.t;
    const labeled = uniq.map(e => ({e, l: nearLabel(e)}));
    const pe = labeled.filter(x => x.l === 'PE');
    const phases = labeled.filter(x => x.l !== 'PE');
    if (phases.length < 2 || phases.length > 3) continue;
    // Order the phase leads along the side they enter from.
    const side = phases.every(x => Math.abs(x.e.y - cy) > Math.abs(x.e.x - cx)) ? 'x' : 'y';
    phases.sort((u, v) => u.e[side] - v.e[side]);
    const tag = tags.filter(t => /^M/.test(tagLetter(t.code)) && Math.hypot(t.x - cx, t.y - cy) < Math.max(rx, ry) + 8 * H)
      .sort((u, v) => Math.hypot(u.x - cx, u.y - cy) - Math.hypot(v.x - cx, v.y - cy))[0]
      || freeNames.filter(t => t.code !== 'M' && Math.hypot(t.x - cx, t.y - cy) < Math.max(rx, ry) + 4 * H && rho(t) > 1)
        .sort((u, v) => Math.hypot(u.x - cx, u.y - cy) - Math.hypot(v.x - cx, v.y - cy))[0];
    const three = phases.length === 3;
    const ids = three ? ['U', 'V', 'W'] : ['1', '2'];
    const ports = phases.map((x, i) => ({id: ids[i], label: x.l || ids[i], x: x.e.x, y: x.e.y}));
    if (pe[0]) ports.push({id: 'PE', label: 'PE', x: pe[0].e.x, y: pe[0].e.y});
    const all = [box, ...ports.map(p => ({x: p.x, y: p.y, w: 0, h: 0}))];
    const bx = Math.min(...all.map(b => b.x)), by = Math.min(...all.map(b => b.y));
    const mbox = {x: bx, y: by, w: Math.max(...all.map(b => b.x + b.w)) - bx, h: Math.max(...all.map(b => b.y + b.h)) - by};
    out.push({type: three ? 'motor3' : 'motor', tag: tag?.code || '', box: mbox, maskBoxes: [mbox], ports, generic: true,
      displayName: '通用识别 · ' + (three ? 'motor3' : 'motor'), description: '通用规则识别：带 M 的圆，导线止于圆周的引线为端子；待核对',
      evidence: [{feature: 'generic_motor_circle_leads' + (tag ? '_tag' : ''), count: ports.length}]});
  }
  return out;
}

// Three-wire sensors: a box whose wires carry the IEC 60947-5-2 core colours (brown +, blue -, black signal).
const COLOR = {brown: /^(?:BN|BR|BRN)$/, blue: /^(?:BU|BL|BLU)$/, black: /^(?:BK|BLK|SW)$/};
function recognizeSensors(g, blocks, tags, freeNames, runEnds, taken, H) {
  const out = [];
  const textAt = b => b.center || {x: b.x + b.w / 2, y: b.y - b.h / 2};
  const boxes = (g.shapes || []).filter(s => !s.curved && s.w > 2 * H && s.h > 2 * H && s.w < 12 * H && s.h < 12 * H);
  for (const s of boxes) {
    if (taken.some(b => overlaps(b, s, -0.5))) continue;
    const grown = {x: s.x - 2 * H, y: s.y - 2 * H, w: s.w + 4 * H, h: s.h + 4 * H};
    const inGrown = p => p.x >= grown.x && p.x <= grown.x + grown.w && p.y >= grown.y && p.y <= grown.y + grown.h;
    const labels = {};
    for (const b of blocks) { const t = String(b.text).trim(), q = textAt(b); if (!inGrown(q)) continue; for (const [k, re] of Object.entries(COLOR)) if (re.test(t) && !labels[k]) labels[k] = q; }
    if (Object.keys(labels).length < 2 || !labels.black) continue;
    const cx = s.x + s.w / 2, cy = s.y + s.h / 2;
    const edgeGap = p => Math.max(0, s.x - p.x, p.x - s.x - s.w, s.y - p.y, p.y - s.y - s.h) + (p.x > s.x && p.x < s.x + s.w && p.y > s.y && p.y < s.y + s.h ? 0 : 0);
    const used = new Set(), ports = [];
    for (const [k, id] of [['brown', 'P'], ['blue', 'M'], ['black', 'Q']]) {
      const q = labels[k]; if (!q) continue;
      const e = runEnds.filter(e => !used.has(e) && edgeGap(e) < 1.2 * H && Math.hypot(e.x - q.x, e.y - q.y) < 3 * H &&
        Math.hypot(e.far.x - cx, e.far.y - cy) > Math.hypot(e.x - cx, e.y - cy))
        .sort((u, v) => Math.hypot(u.x - q.x, u.y - q.y) - Math.hypot(v.x - q.x, v.y - q.y))[0];
      if (!e) continue; used.add(e);
      ports.push({id, label: {P: 'BN', M: 'BU', Q: 'BK'}[id], x: e.x, y: e.y});
    }
    if (!ports.some(p => p.id === 'Q') || ports.length < 2) continue;
    const near = list => list.filter(t => Math.hypot(t.x - cx, t.y - cy) < Math.max(s.w, s.h) / 2 + 6 * H)
      .sort((u, v) => (/^[BS]/.test(tagLetter(v.code)) - /^[BS]/.test(tagLetter(u.code))) || Math.hypot(u.x - cx, u.y - cy) - Math.hypot(v.x - cx, v.y - cy))[0];
    const tag = near(tags) || near(freeNames.filter(t => !Object.values(COLOR).some(re => re.test(t.code))));
    const xs = [s.x, s.x + s.w, ...ports.map(p => p.x)], ys = [s.y, s.y + s.h, ...ports.map(p => p.y)];
    const box = {x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys)};
    out.push({type: 'proximity', tag: tag?.code || '', box, maskBoxes: [box], ports, generic: true,
      displayName: '通用识别 · proximity', description: '通用规则识别：三线传感器（棕+ / 蓝- / 黑信号线色标记）；待核对',
      evidence: [{feature: 'generic_three_wire_sensor_core_colours' + (tag ? '_tag' : ''), count: ports.length}]});
  }
  return out;
}

// IEC fuse: a slim box with the wire running straight through it (no gap in the wire), tagged F.
function recognizeThreadedFuses(lines, tags, pick, taken, labelBlocks, H, tol) {
  const out = [];
  for (const vertical of [true, false]) {
    const A = vertical ? 'y' : 'x', C = vertical ? 'x' : 'y';
    const axial = lines.filter(l => Math.abs(l.a[C] - l.b[C]) <= tol && len(l) >= tol);
    const cross = lines.filter(l => Math.abs(l.a[A] - l.b[A]) <= tol && len(l) >= tol && len(l) <= 3 * H);
    for (const {c, runs} of axisRuns(lines, vertical, tol)) for (const run of runs) {
      const caps = cross.filter(l => lo(l, C) < c - 0.3 * H && hi(l, C) > c + 0.3 * H && l.a[A] > run.s + 0.3 * H && l.a[A] < run.e - 0.3 * H)
        .sort((u, v) => u.a[A] - v.a[A]);
      for (let i = 0; i + 1 < caps.length; i++) {
        const p = caps[i], q = caps[i + 1];
        const c0 = lo(p, C), c1 = hi(p, C), wdt = c1 - c0, lng = q.a[A] - p.a[A];
        if (Math.abs(lo(q, C) - c0) > 2 * tol || Math.abs(hi(q, C) - c1) > 2 * tol) continue;
        if (lng < 1.5 * wdt || lng > 8 * H || Math.abs((c0 + c1) / 2 - c) > 0.2 * wdt) continue;
        const side = x => axial.some(l => Math.abs(l.a[C] - x) < 2 * tol && lo(l, A) < p.a[A] + 2 * tol && hi(l, A) > q.a[A] - 2 * tol);
        if (!side(c0) || !side(c1)) continue;
        const box = vertical ? {x: c0, y: p.a[A], w: wdt, h: lng} : {x: p.a[A], y: c0, w: lng, h: wdt};
        if (taken.some(b => overlaps(b, box, -0.3))) continue;
        const mid = vertical ? {x: c, y: p.a[A] + lng / 2} : {x: p.a[A] + lng / 2, y: c};
        const tag = pick(tags.filter(t => /^F/.test(tagLetter(t.code)) && Math.abs(t[C] - c) < 8 * H && Math.abs(t[A] - mid[A]) < lng / 2 + 4 * H), mid, box);
        // Ports at the ends of the lead threading the box, or at the box ends when the lead runs on as wire.
        const thread = axial.find(l => Math.abs(l.a[C] - c) <= tol && lo(l, A) <= p.a[A] + tol && hi(l, A) >= q.a[A] - tol);
        const e0 = thread && p.a[A] - lo(thread, A) < 3 * H ? lo(thread, A) : p.a[A], e1 = thread && hi(thread, A) - q.a[A] < 3 * H ? hi(thread, A) : q.a[A];
        const P = a => vertical ? {x: c, y: a} : {x: a, y: c};
        const lab = a => labelBlocks.map(b => ({t: String(b.text).trim(), q: b.center || {x: b.x + b.w / 2, y: b.y - b.h / 2}}))
          .filter(({q}) => Math.abs(q[C] - c) < 3 * H && Math.abs(q[A] - a) < 3 * H).sort((u, v) => Math.abs(u.q[A] - a) - Math.abs(v.q[A] - a))[0]?.t;
        const L1 = lab(e0), L2 = lab(e1);
        out.push({type: 'fuse', tag: tag?.code || '', box, maskBoxes: [box], generic: true, threaded: true, vertical, axis: c, span: [e0, e1],
          ports: [{id: '1', label: L1 || '1', ...P(e0)}, {id: '2', label: L2 && L2 !== L1 ? L2 : '2', ...P(e1)}], printedLabels: [L1 || '', L2 || ''],
          displayName: '通用识别 · fuse', description: '通用规则识别：导线贯穿的细长方框（熔断器）；待核对',
          evidence: [{feature: 'generic_threaded_box' + (tag ? '_tag' : ''), count: 2}]});
      }
    }
  }
  return out;
}

export function asBreakerAux(d) {
  const nc = !!d.geoNC;
  d.type = nc ? 'breakerAuxNC' : 'breakerAuxNO'; d.ref = d.tag;
  d.ports = [{...d.ports[0], id: nc ? '21' : '13'}, {...d.ports[1], id: nc ? '22' : '14'}];
  d.displayName = '通用识别 · ' + d.type;
  return d;
}

// Compact changeover (board relays, "3" common with "1" and "5"): a short blade hinged on a wire end, a short stub on the
// same axis (make side) and a hooked stub offset towards the blade's free end (break side, where the blade rests).
function recognizeStubChangeovers(lines, tags, pick, taken, labelBlocks, H, tol) {
  const out = [], d = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
  const axialLines = lines.filter(l => (Math.abs(l.a.x - l.b.x) <= tol) !== (Math.abs(l.a.y - l.b.y) <= tol));
  const digits = labelBlocks.map(b => ({t: String(b.text).trim(), q: b.center || {x: b.x + b.w / 2, y: b.y - b.h / 2}})).filter(o => /^\d{1,2}$/.test(o.t));
  const digitAt = (p, r) => digits.filter(o => d(o.q, p) < r).sort((u, v) => d(u.q, p) - d(v.q, p))[0];
  for (const bl of lines) {
    const dx = Math.abs(bl.a.x - bl.b.x), dy = Math.abs(bl.a.y - bl.b.y), L = len(bl);
    if (L < 0.8 * H || L > 3 * H || Math.min(dx, dy) < 0.15 * L) continue;
    for (const [hinge, free] of [[bl.a, bl.b], [bl.b, bl.a]]) {
      const vertical = dy > dx, A = vertical ? 'y' : 'x', C = vertical ? 'x' : 'y', dir = Math.sign(free[A] - hinge[A]);
      const wire = axialLines.find(l => Math.abs(l.a[C] - l.b[C]) <= tol && Math.abs(l.a[C] - hinge[C]) <= tol && len(l) >= 0.5 * H &&
        [l.a, l.b].some(q => Math.abs(q[A] - hinge[A]) <= tol) && Math.sign((l.a[A] + l.b[A]) / 2 - hinge[A]) === -dir);
      if (!wire) continue;
      const stubOn = axialLines.find(l => Math.abs(l.a[C] - l.b[C]) <= tol && Math.abs(l.a[C] - hinge[C]) <= tol && len(l) < 2 * H &&
        Math.sign(lo(l, A) - hinge[A]) === dir && Math.abs(Math.min(Math.abs(l.a[A] - hinge[A]), Math.abs(l.b[A] - hinge[A])) - Math.abs(free[A] - hinge[A])) < 1.2 * H);
      const hook = axialLines.find(l => Math.abs(l.a[A] - l.b[A]) <= tol && len(l) < 1.5 * H && [l.a, l.b].some(q => d(q, free) < 0.6 * H) &&
        Math.abs((l.a[A] + l.b[A]) / 2 - free[A]) < 0.6 * H);
      if (!stubOn || !hook) continue;
      const hookEnd = [hook.a, hook.b].sort((u, v) => Math.abs(v[C] - hinge[C]) - Math.abs(u[C] - hinge[C]))[0];
      const stubOff = axialLines.find(l => Math.abs(l.a[C] - l.b[C]) <= tol && Math.abs(l.a[C] - hookEnd[C]) <= tol && [l.a, l.b].some(q => d(q, hookEnd) < 0.4 * H));
      if (!stubOff) continue;
      const far = l => [l.a, l.b].sort((u, v) => Math.abs(v[A] - hinge[A]) - Math.abs(u[A] - hinge[A]))[0];
      const noEnd = far(stubOn), ncEnd = far(stubOff);
      if (Math.sign(ncEnd[A] - hinge[A]) !== dir) continue;
      const xs = [hinge.x, noEnd.x, ncEnd.x, free.x], ys = [hinge.y, noEnd.y, ncEnd.y, free.y];
      const box = {x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys)};
      if (taken.some(b => overlaps(b, box)) || out.some(o => overlaps(o.box, box))) continue;
      const mid = {x: box.x + box.w / 2, y: box.y + box.h / 2};
      const tag = pick(tags.filter(t => d(t, mid) < 9 * H && !/^[XW]/.test(tagLetter(t.code))), mid, box);
      if (!tag) continue;
      const lc = digitAt(hinge, 2 * H), lno = digitAt(noEnd, 2 * H), lnc = digitAt(ncEnd, 2.5 * H);
      if (!lc || !lno || !lnc) continue;  // all three terminals are numbered on these symbols
      out.push({type: 'changeover', tag: tag.code, ref: tag.code, box, maskBoxes: [box], generic: true, vertical, axis: hinge[C], span: [hinge[A], noEnd[A]],
        ports: [{id: '11', label: lc?.t || '', x: hinge.x, y: hinge.y}, {id: '12', label: lnc?.t || '', x: ncEnd.x, y: ncEnd.y}, {id: '14', label: lno?.t || '', x: noEnd.x, y: noEnd.y}],
        contactPair: '11/12/14', displayName: '通用识别 · changeover', description: '通用规则识别：紧凑转换触点（刀片靠在侧边带钩短线上为常闭端）；待核对',
        evidence: [{feature: 'generic_stub_changeover', count: 3}]});
      break;
    }
  }
  return out;
}
