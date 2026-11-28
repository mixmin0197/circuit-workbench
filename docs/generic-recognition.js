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
const overlaps = (a, b, m = 0) => a.x < b.x + b.w + m && b.x < a.x + a.w + m && a.y < b.y + b.h + m && b.y < a.y + a.h + m;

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

export function recognizeGeneric(g, blocks, candidates, existing = []) {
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
  // Free-form names ("ppe", "FC_D", "dcy") are common outside IEC letter codes; used only as a fallback.
  const NOT_NAME = /^(?:\d+(?:[.,]\d+)?|\d+-[A-Z]\d+|\/?\d+[./-]\d+)$/;
  const freeNames = blocks.filter(b => /^(?:[A-Za-z][A-Za-z0-9_.\-\/]{1,11}(?: \d{1,3})?|[ABDFGHJKOQ])$/.test(tagText(b.text)) && !TERMINAL_LABEL.test(tagText(b.text)) && !NOT_NAME.test(tagText(b.text)))
    // A fuse tag with its class and rating run together ("F1gg4A", "F2aM10A") keeps the tag and class.
    .map(b => { const q = b.center || {x: b.x + b.w / 2, y: b.y - b.h / 2}; return {code: tagText(b.text), x: q.x, y: q.y, w: b.w || 0, free: true}; });
  const allCircles = circleShapes(g, H);
  const circles = allCircles.filter(s => s.w > 0.6 * H && s.w < 7 * H);
  const out = [], tripBoxes = [];
  const allRuns = [true, false].flatMap(v => axisRuns(lines, v, tol).flatMap(({c, runs}) => runs.map(r => ({...r, vertical: v}))));
  const runEnds = allRuns.flatMap(r => [
    {x: r.vertical ? r.c : r.s, y: r.vertical ? r.s : r.c, far: r.vertical ? {x: r.c, y: r.e} : {x: r.e, y: r.c}, run: r},
    {x: r.vertical ? r.c : r.e, y: r.vertical ? r.e : r.c, far: r.vertical ? {x: r.c, y: r.s} : {x: r.s, y: r.c}, run: r}]);
  const textAt = b => b.center || {x: b.x + b.w / 2, y: b.y - b.h / 2};
  out.push(...recognizeMotors(allCircles, blocks, tags, freeNames, runEnds, taken, H));
  out.push(...recognizeSensors(g, blocks, tags, freeNames, runEnds, taken.concat(out.map(m => m.box)), H));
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
        if (!anchored(farA, r1) && !anchored(farB, r2)) { dbg && dbg('floating'); continue; }
        const w = 3 * H;
        const corridor = vertical ? {x: c - w, y: r1.e, w: 2 * w, h: gap} : {x: r1.e, y: c - w, w: gap, h: 2 * w};
        const endA = vertical ? {x: c, y: r1.e} : {x: r1.e, y: c}, endB = vertical ? {x: c, y: r2.s} : {x: r2.s, y: c};
        const nearBox = (p, b) => p.x > b.x - H && p.x < b.x + b.w + H && p.y > b.y - H && p.y < b.y + b.h + H;
        if (taken.some(b => overlaps(b, corridor, -0.5) || nearBox(endA, b) || nearBox(endB, b))) { dbg && dbg('taken'); continue; }
        const inside = p => p[A] >= r1.e - 0.5 * H && p[A] <= r2.s + 0.5 * H && Math.abs(p[C] - c) <= w + H;
        const ink = lines.filter(l => inside(l.a) && inside(l.b) && len(l) < 3 * gap + 2 * H &&
          !(Math.abs(l.a[C] - c) < tol && Math.abs(l.b[C] - c) < tol && (hi(l, A) <= r1.e + tol || lo(l, A) >= r2.s - tol)));
        const rings = circles.filter(s => inside({x: s.x + s.w / 2, y: s.y + s.h / 2}) && Math.abs((vertical ? s.x + s.w / 2 : s.y + s.h / 2) - c) < s.w);
        if (!ink.length && !rings.length) { dbg && dbg('no-ink'); continue; }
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
        const box = vertical ? {x: cMin, y: r1.e, w: cMax - cMin, h: gap} : {x: r1.e, y: cMin, w: gap, h: cMax - cMin};
        const boxIn = perp.filter(l => lo(l, C) < c - 0.3 * H && hi(l, C) > c + 0.3 * H).length >= 2 && para.length >= 2;
        const coilHint = boxIn && [L1, L2].some(t => /^A[12]$/.test(t || ''));
        const tag = pick(tags.filter(t => Math.abs(t[C] - c) < 12 * H && Math.abs(t[A] - mid[A]) < gap / 2 + 5 * H && !(diags.length && /^[XW]/.test(tagLetter(t.code)))), mid, box, coilHint ? /^(?:K|Q|Y)/ : null);
        const free = tag ? null : pick(freeNames.filter(t => Math.abs(t[C] - c) - (vertical && !/[\d-]/.test(t.code) ? (t.w || 0) / 2 : 0) < 7 * H && Math.abs(t[A] - mid[A]) < gap / 2 + 3 * H), mid, box);
        const code = tag?.code || free?.code || '', letter = tag ? tagLetter(code) : '';

        // Two-digit numbers (11/12, 13/14, 21/22...) carry contact function in the last digit;
        // single digits (1/2, 3/4, 5/6) are main-circuit pole numbers and say nothing about NO/NC.
        const pairNum = /^\d{2,3}$/.test(L1 || '') && /^\d{2,3}$/.test(L2 || '') ? [Number(L1) % 10, Number(L2) % 10].sort().join('') : '';
        const poleNum = /^[1-6]$/.test(L1 || '') && /^[1-6]$/.test(L2 || '');
        const coilLabels = /^A[12]$/.test(L1 || '') || /^A[12]$/.test(L2 || '');

        let type = null, why = '', bladeNC = null, geoNC = null, heaterBars = false;
        // A lamp is a ring filling the wire gap, tagged as a signal device (H / P / E) or not tagged with a letter code at all.
        const lampX = rings.length && diags.length >= 2 && rings.some(s => Math.max(s.w, s.h) >= 0.6 * gap) && (!letter || /^[HPE]/.test(letter));
        if (rings.length && letter === 'Y') { type = 'solenoid'; why = 'valve_ring'; }
        else if (lampX || (rings.length && letter === 'H')) { type = 'lamp'; why = 'circle_with_cross'; }
        else if (rings.length && letter === 'M') { type = 'motor'; why = 'circle_motor'; }
        else if (diags.length >= 2 && rings.some(s => Math.max(s.w, s.h) >= 0.6 * gap || s.w >= 1.6 * H)) { dbg && dbg('ring-not-lamp'); continue; }  // a crossed ring that is not a lamp is no blade either
        // Breaker with its trip units drawn in the same gap: a short blade hinged on one wire end, boxes filling the rest.
        else if (rectLike && !diags.length && /^[QF]/.test(letter) && !/^FU/.test(letter) &&
          slanted.some(l => hinged(l) && Math.abs(l.a[A] - l.b[A]) > 0.8 * H && Math.abs(l.a[A] - l.b[A]) < 0.45 * gap)) { type = 'breaker'; why = 'blade_with_trip_boxes'; }
        else if (rectLike && !diags.length) {
          // Three or more bars across the box inside it: heating element (IEC 60617), whatever the tag letter.
          // Bars match the box's end caps in extent, and the box is long along the wire.
          const caps = perp.filter(l => crossesAxis(l) && (Math.abs(l.a[A] - r1.e) < 0.3 * H || Math.abs(l.a[A] - r2.s) < 0.3 * H));
          const cap = caps[0], capLen = cap ? len(cap) : 0;
          const bars = cap && gap > 1.5 * capLen ? perp.filter(l => crossesAxis(l) && l.a[A] > r1.e + 0.3 * H && l.a[A] < r2.s - 0.3 * H &&
            Math.abs(lo(l, C) - lo(cap, C)) < 0.2 * capLen && Math.abs(hi(l, C) - hi(cap, C)) < 0.2 * capLen).length : 0;
          if (bars >= 3 && !/^(?:K|Q|Y|A)/.test(letter)) { type = 'heater'; why = 'hatched_box'; heaterBars = true; }
          else if (letter === 'Y') type = 'solenoid';
          else if (/^K/.test(letter) || coilLabels) type = /^(?:KM|Q)/.test(letter) || (!letter && /^(?:KM|Q)/i.test(code)) ? 'contactorCoil' : 'coil';
          else if (letter === 'H') type = 'lamp';
          else if (/^[ER]/.test(letter)) type = 'heater';
          else if (/^Q/.test(letter) || (!letter && code)) type = /^(?:KM|Q)/i.test(code.replace(/^[-\d]+/, '')) ? 'contactorCoil' : 'coil';  // QM/QA contactors (IEC 81346) and free-named coils
          else if (letter === 'F' && !/^(?:A[12]|PE)$/.test(L1 || '') && !/^(?:A[12]|PE)$/.test(L2 || '')) type = 'fuse';
          if (!heaterBars) why = 'box_in_wire_gap';
        } else if (diags.length && !rings.length && diags.every(l => hi(l, C) - lo(l, C) > 0.9 * gap + H)) { dbg && dbg('too-flat-for-blade'); continue;  // long flat diagonals: device outlines in layout views
        } else if (diags.length) {
          let nc = null;
          { const blade = diags.slice().sort((u, v) => len(v) - len(u))[0], ends = [blade.a, blade.b];
            geoNC = perp.some(l => len(l) < 2 * H && ends.some(e => [l.a, l.b].some(q => Math.hypot(q.x - e.x, q.y - e.y) < 0.6 * H) ||
              (Math.abs(l.a[A] - e[A]) < 0.6 * H && lo(l, C) - 0.3 * H < e[C] && hi(l, C) + 0.3 * H > e[C]))); }
          if (pairNum === '12' || /^(?:95|96)$/.test(L1 || '') || /^(?:95|96)$/.test(L2 || '')) nc = true;
          else if (pairNum === '34' || /^(?:97|98)$/.test(L1 || '')) nc = false;
          else if (/^[QF]/.test(letter)) nc = false;  // a trip mark on a protective device looks like an NC hook
          else {
            const blade = diags.sort((u, v) => len(v) - len(u))[0];
            const ends = [blade.a, blade.b];
            nc = perp.some(l => len(l) < 2 * H && ends.some(e => [l.a, l.b].some(q => Math.hypot(q.x - e.x, q.y - e.y) < 0.6 * H) ||
              (Math.abs(l.a[A] - e[A]) < 0.6 * H && lo(l, C) - 0.3 * H < e[C] && hi(l, C) + 0.3 * H > e[C])));
          }
          // A small closed body lying along the blade is a fuse link (fuse switch-disconnector).
          const blade0 = diags.slice().sort((u, v) => len(v) - len(u))[0];
          const onBlade = q => { const dx = blade0.b.x - blade0.a.x, dy = blade0.b.y - blade0.a.y, L = Math.hypot(dx, dy) || 1;
            return Math.abs((q.x - blade0.a.x) * dy - (q.y - blade0.a.y) * dx) / L < 0.6 * H; };
          const fuseBody = (g.shapes || []).some(sh => !sh.curved && Math.max(sh.w, sh.h) < 3.5 * H && Math.max(sh.w, sh.h) > 0.8 * H &&
            inside({x: sh.x + sh.w / 2, y: sh.y + sh.h / 2}) && onBlade({x: sh.x + sh.w / 2, y: sh.y + sh.h / 2}));
          const thermalPair = [L1, L2].filter(t => /^(?:95|96|97|98)$/.test(t || '')).length === 2;
          if (fuseBody) { type = 'fuse'; why = 'fuse_on_blade'; }
          else if (thermalPair) type = 'thermal';  // overload auxiliary contact: follows its protective device, not a coil
          else if (!code && !nc) type = 'contactNO';  // provisional untagged pole; kept only if it joins a tagged multi-pole group
          else if (letter === 'S' || (!letter && code)) type = nc ? 'buttonNC' : 'buttonNO';
          else if (/^[QF]/.test(letter) && pairNum && !/^(?:95|96|97|98)$/.test(L1 || '')) type = nc ? 'breakerAuxNC' : 'breakerAuxNO';  // two-digit numbers on a protective device: auxiliary contact
          else if (/^[QF]/.test(letter) && (!nc || poleNum)) type = 'breaker';
          else if (/^K/.test(letter) || letter === 'F') type = nc ? 'contactNC' : 'contactNO';
          bladeNC = nc;
          if (!fuseBody) why = nc ? 'blade_nc' : 'blade_no';
        } else if (rings.length && (letter === 'X' || !code) && rings.every(s => s.w < 1.6 * H)) { type = 'terminal'; why = 'terminal_ring'; }
        dbg && dbg('classify', {L1, L2, code, letter, ink: ink.length, diags: diags.length, perp: perp.length, para: para.length, rings: rings.length, rectLike, type});
        if (!type && rectLike && !diags.length) tripBoxes.push({vertical, axis: c, span: [r1.e, r2.s], ports: [{x: p1.x, y: p1.y}, {x: p2.x, y: p2.y}], box, tag: code});
        // W = cable or conductor marking, never a component; a heater on a cable keeps the cable name as a provisional tag.
        let tagNote = null;
        let provisional = '';
        if (heaterBars && !/^[ER]/.test(letter)) {
          // No heater tag printed: name it after the cable feeding it (or the nearest code), clearly provisional.
          const cable = pick(tags.filter(t => tagLetter(t.code) === 'W' && Math.abs(t[C] - c) < 12 * H && Math.abs(t[A] - mid[A]) < gap / 2 + 10 * H), mid, box);
          provisional = (cable?.code || code || '加热器') + '·加热器（临时）'; tagNote = 'provisional';
        } else if (letter === 'W') type = null;
        if (!type) continue;
        if (!code && !['terminal', 'lamp', 'fuse'].includes(type) && !(type === 'contactNO' && bladeNC === false)) continue;  // untagged NO blades wait for pole grouping; nothing else stays untagged

        // Changeover: a common (x1) and one of x2/x4 on the axis, the third terminal printed beside the far end.
        let changeover = null;
        if (['contactNO', 'contactNC', 'buttonNO', 'buttonNC'].includes(type) && /^\d{2}$/.test(L1 || '') && /^\d{2}$/.test(L2 || '') && L1[0] === L2[0]) {
          const tens = L1[0], d1 = L1[1], d2 = L2[1];
          const common = d1 === '1' ? 1 : d2 === '1' ? 2 : 0, other = common === 1 ? d2 : d1;
          if (common && (other === '2' || other === '4')) {
            const want = tens + (other === '2' ? '4' : '2'), far = common === 1 ? p2 : p1, near = common === 1 ? p1 : p2;
            const lab = labelBlocks.filter(b => String(b.text).trim() === want).map(textAt)
              .filter(q => Math.abs(q[A] - far[A]) < 2 * H && Math.abs(q[C] - c) > 0.5 * H && Math.abs(q[C] - c) < 5 * H)
              .sort((u, v) => Math.hypot(u.x - far.x, u.y - far.y) - Math.hypot(v.x - far.x, v.y - far.y))[0];
            const end = lab && runEnds.filter(e => Math.hypot(e.x - lab.x, e.y - lab.y) < 3 * H && Math.hypot(e.x - far.x, e.y - far.y) > 0.8 * H &&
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
          out.push({type: 'changeover', tag: code, ref: code, box: cbox, maskBoxes: [cbox], generic: true, vertical, axis: c, span: [r1.e, r2.s],
            ports: [{id: '11', label: changeover.labels.c, ...changeover.common}, {id: '12', label: changeover.labels.nc, ...changeover.nc}, {id: '14', label: changeover.labels.no, ...changeover.no}],
            contactPair: '11/12/14', displayName: '通用识别 · changeover', description: '通用规则识别：转换触点（公共端、常闭、常开三端）；待核对',
            evidence: [{feature: 'generic_changeover_terminal_triple' + (code ? '_tag' : ''), count: 3}]});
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
        const ids = {coil: ['A1', 'A2'], contactorCoil: ['A1', 'A2'], solenoid: ['A1', 'A2'], contactNO: ['13', '14'], contactNC: ['21', '22'],
          buttonNO: ['13', '14'], buttonNC: ['21', '22'], breakerAuxNO: ['13', '14'], breakerAuxNC: ['21', '22'], breaker: ['1', '2'], lamp: ['1', '2'], heater: ['1', '2'], motor: ['1', '2'], terminal: ['1', '2'], fuse: ['1', '2']}[type];
        let ports = [{id: ids[0], label: L1 || ids[0], x: p1.x, y: p1.y}, {id: ids[1], label: L2 || ids[1], x: p2.x, y: p2.y}];
        if (ids[0] === 'A1' && L1 === 'A2' && L2 === 'A1') ports = [{...ports[0], id: 'A2'}, {...ports[1], id: 'A1'}];
        const reference = ['contactNO', 'contactNC', 'breakerAuxNO', 'breakerAuxNC'].includes(type);
        out.push({type, tag: tagNote ? provisional : code, ...(tagNote ? {temporaryTag: true} : {}), ...(reference ? {ref: code} : {}), box, maskBoxes: [box], ports, generic: true, vertical, axis: c, span: [r1.e, r2.s], printedLabels: [L1 || '', L2 || ''],
          ...(why === 'fuse_on_blade' ? {bladeFuse: true} : {}), ...(geoNC !== null ? {geoNC} : {}), displayName: '通用识别 · ' + type, description: '通用规则识别：导线断口内符号、两端端子号和位号字母；待核对',
          evidence: [{feature: 'generic_' + why + (L1 || L2 ? '_terminal_labels' : '') + (code ? '_tag' : ''), count: 2}]});
      }
    }
  }
  out.push(...recognizeThreadedFuses(lines, tags, pick, taken.concat(out.map(d => d.box)), labelBlocks, H, tol));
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
    if (!['coil', 'contactorCoil'].includes(d.type) || (d.printedLabels || []).some(t => /^A[12]$/.test(t))) continue;
    const blade = out.find(e => BLADES.includes(e.type) && e.vertical === d.vertical && Math.abs(e.axis - d.axis) < 0.5 * H &&
      (Math.abs(e.span[1] - d.span[0]) < 2.5 * H || Math.abs(d.span[1] - e.span[0]) < 2.5 * H) && (!e.tag || !d.tag || e.tag === d.tag));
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

  // One symbol can be reached from two scans (both axes of a box); keep it once.
  const unique = [];
  for (const d of groupPoles(out, H, groupTag)) if ((d.tag || ['terminal', 'lamp', 'motor', 'motor3'].includes(d.type)) && !unique.some(u => u.type === d.type && u.tag === d.tag && overlaps(u.box, d.box, H))) unique.push(d);
  // A single pole named like a multi-pole protective switch on this page is that switch's auxiliary contact.
  const ownerTags = new Set([...unique.filter(d => d.type === 'breaker3').map(d => d.tag),
    ...existing.filter(d => d.tag && (d.type === 'motorBreaker' || /^thermalBreaker[2-4]$|^motorBreakerMain3$/.test(d.type))).map(d => d.tag)]);
  for (const d of unique) if (d.type === 'breaker' && ownerTags.has(d.tag)) asBreakerAux(d);
  // GB/T 7159 two-letter codes: FU is a fuse, whatever the blade looks like.
  for (const d of unique) if ((d.type === 'breaker' || d.type === 'breaker3') && /^FU/.test(tagLetter(d.tag))) { d.type = 'fuse'; d.displayName = '通用识别 · fuse'; d.ports = d.ports.slice(0, 2).map((p, k) => ({...p, id: String(k + 1)})); }
  // Protective switches enter the simulator as breaker owners, so their auxiliary contacts can follow them across pages.
  for (const d of unique) if (d.type === 'breaker' || d.type === 'breaker3') {
    d.type = d.type === 'breaker' ? 'thermalBreaker1' : 'thermalBreaker3'; d.displayName = '通用识别 · ' + (d.type === 'thermalBreaker1' ? '一极保护开关' : '三极保护开关');
  }
  return unique.map((d, i) => ({...d, id: `generic-${i + 1}-${d.type}`}));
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
