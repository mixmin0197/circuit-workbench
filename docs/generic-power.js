// Power-circuit devices drawn as IEC 60617 / GB/T 4728 symbols that the wire-gap scan cannot read, because their
// conductors run into a box instead of stopping at a blade:
//   - thermal overload relay (main circuit): a box each pole's wire enters and leaves on the same axis, stepping
//     sideways inside it (the bimetal's step). Three such poles make a three-pole overload; its 95/96, 97/98 contacts
//     elsewhere follow it by tag.
//   - electromagnetic brake: a plain box with two or three leads and a brake mark off another side (a short stroke
//     ending in two diverging strokes against a bar).
//   - AC/DC power supply: a box split corner to corner by a diagonal, an AC sign (~) in one half and a DC sign (a solid
//     bar over a broken one) in the other. Leads printed L, N, PE, +, −, 11/12/14 become its terminals.
//   - converters: the same box with DC in both halves (DC/DC), DC and AC fed from the DC side (inverter), AC in both
//     halves (AC/AC), or a three-phase output printed U/V/W fed from L1/L2/L3 or + / − (frequency converter).
//   - a frequency converter drawn as a plain box with only its name written in it (VFD, VSD, 变频器, frequency converter,
//     AC drive): mains input by the leads printed L1/L2/L3 (R/S/T, or U1/V1/W1 when the output reads U2/V2/W2), motor output
//     by U/V/W (U2/V2/W2, T1/T2/T3). With no names on its leads, three on one side and three opposite: top or left is input, flagged.
//   - plug and socket: per core a socket's dome with the plug's pin drawn into it, the core's wire meeting the dome's
//     crown and leaving from the pin's end. Two cores make a two-pole plug-in connector, four a four-core plug.
// Only what is drawn is read: no rating, current, voltage or internal circuit is inferred. Every result is a candidate.

const lo = (l, k) => Math.min(l.a[k], l.b[k]), hi = (l, k) => Math.max(l.a[k], l.b[k]);
const len = l => Math.hypot(l.a.x - l.b.x, l.a.y - l.b.y);
const textAt = b => b.center || {x: b.x + (b.w || 0) / 2, y: b.y - (b.h || 0) / 2};
const inside = (q, r, m = 0) => q.x > r.x - m && q.x < r.x + r.w + m && q.y > r.y - m && q.y < r.y + r.h + m;
const dist = (q, r) => Math.hypot(Math.max(0, r.x - q.x, q.x - r.x - r.w), Math.max(0, r.y - q.y, q.y - r.y - r.h));
const overlapArea = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
const union = boxes => {
  const x = Math.min(...boxes.map(b => b.x)), y = Math.min(...boxes.map(b => b.y));
  return {x, y, w: Math.max(...boxes.map(b => b.x + b.w)) - x, h: Math.max(...boxes.map(b => b.y + b.h)) - y};
};

// Closed axis-aligned outlines: drawn rectangles, detected shapes and closed paths whose every vertex is a corner.
function outlines(g, tol) {
  const rects = [];
  const pathRects = (g.paths || []).filter(p => !p.filled && !p.dashed && p.w > 0 && p.h > 0 && (p.commands || []).every(c => ['M', 'L', 'Z'].includes(c[0]))).filter(p => {
    const pts = p.commands.filter(c => c[0] !== 'Z').map(c => ({x: c[1], y: c[2]})), corners = new Set();
    for (const q of pts) {
      const h = Math.abs(q.x - p.x) < tol ? 'l' : Math.abs(q.x - p.x - p.w) < tol ? 'r' : null, v = Math.abs(q.y - p.y) < tol ? 't' : Math.abs(q.y - p.y - p.h) < tol ? 'b' : null;
      if (!h || !v) return false;
      corners.add(h + v);
    }
    return corners.size === 4 && pts.length <= 6;
  });
  for (const r of [...(g.rectangles || []), ...(g.shapes || []).filter(s => s.detected === 'rectangle'), ...pathRects])
    if (!r.filled && !r.curved && !r.dashed && !rects.some(q => Math.abs(q.x - r.x) < 0.5 && Math.abs(q.y - r.y) < 0.5 && Math.abs(q.w - r.w) < 0.5 && Math.abs(q.h - r.h) < 0.5)) rects.push({x: r.x, y: r.y, w: r.w, h: r.h});
  return rects;
}

// Straight leads that leave an outline square to its edge: one end on (or just inside) the edge, the other well outside.
function leadsOf(r, straight, H, tol, minOut = 0.5 * H) {
  const out = [];
  for (const l of straight) {
    const vertical = Math.abs(l.a.x - l.b.x) < tol, horizontal = Math.abs(l.a.y - l.b.y) < tol;
    if (vertical === horizontal) continue;
    const A = vertical ? 'y' : 'x', C = vertical ? 'x' : 'y', c = (l.a[C] + l.b[C]) / 2, e0 = vertical ? r.y : r.x, e1 = e0 + (vertical ? r.h : r.w);
    const c0 = vertical ? r.x : r.y, c1 = c0 + (vertical ? r.w : r.h);
    if (c <= c0 + tol || c >= c1 - tol) continue;
    const s = lo(l, A), e = hi(l, A);
    let side = null, at = null;
    if (e >= e0 - tol - 0.2 && e < e1 - tol && s < e0 - minOut) { side = vertical ? 'top' : 'left'; at = e0; }
    else if (s <= e1 + tol + 0.2 && s > e0 + tol && e > e1 + minOut) { side = vertical ? 'bottom' : 'right'; at = e1; }
    if (!side) continue;
    // A wire running straight through the box is no lead of it.
    if (s < e0 - minOut && e > e1 + minOut) continue;
    const q = vertical ? {x: c, y: at} : {x: at, y: c};
    if (!out.some(t => Math.hypot(t.x - q.x, t.y - q.y) < 1)) out.push({...q, side, vertical, line: l, inner: side === 'top' || side === 'left' ? e : s});
  }
  return out;
}

// Leads of a device box: any straight line crossing the outline square to it, whether it stops on the edge or runs on inside (a contact).
function boxLeads(r, axis, H, tol) {
  const leads = leadsOf(r, axis, H, tol, 0.5 * H);
  for (const l of axis) {
    const vertical = Math.abs(l.a.x - l.b.x) < tol, A = vertical ? 'y' : 'x', C = vertical ? 'x' : 'y', c = l.a[C];
    const e0 = vertical ? r.y : r.x, e1 = e0 + (vertical ? r.h : r.w), c0 = vertical ? r.x : r.y, c1 = c0 + (vertical ? r.w : r.h);
    if (c <= c0 + tol || c >= c1 - tol) continue;
    for (const [edge, sideName, outward] of [[e0, vertical ? 'top' : 'left', -1], [e1, vertical ? 'bottom' : 'right', 1]]) {
      const outer = outward < 0 ? lo(l, A) : hi(l, A), inner = outward < 0 ? hi(l, A) : lo(l, A);
      if ((outer - edge) * outward < 0.5 * H || (inner - edge) * outward > -tol - 0.2) continue;
      if (lo(l, A) < e0 - 0.5 * H && hi(l, A) > e1 + 0.5 * H) continue;
      const q = vertical ? {x: c, y: edge} : {x: edge, y: c};
      if (!leads.some(t => Math.hypot(t.x - q.x, t.y - q.y) < 1)) leads.push({...q, side: sideName, vertical, line: l});
    }
  }
  return leads;
}

const nearestText = (blocks, q, re, reach, used = new Set()) => blocks.map(b => ({b, t: String(b.text).trim(), p: textAt(b)}))
  .filter(({b, t, p}) => !used.has(b) && re.test(t) && Math.hypot(p.x - q.x, p.y - q.y) < reach)
  .sort((u, v) => Math.hypot(u.p.x - q.x, u.p.y - q.y) - Math.hypot(v.p.x - q.x, v.p.y - q.y))[0];

const ownTag = (tags, box, letters, H, tagLetter) => tags.filter(t => letters.test(tagLetter(t.code) || '') && dist(t, box) < 4 * H)
  .sort((u, v) => dist(u, box) - dist(v, box))[0]?.code || '';

export function recognizePowerDevices({g, lines, blocks, tags, taken, H, tol, tagLetter}) {
  const straight = lines.filter(l => !l.filledEdge && len(l) >= 0.15 * H);
  const axis = straight.filter(l => Math.abs(l.a.x - l.b.x) < tol || Math.abs(l.a.y - l.b.y) < tol);
  const rects = outlines(g, tol);
  const out = [];
  const free = box => !taken.concat(out.flatMap(d => d.maskBoxes || [d.box])).some(t => overlapArea(t, box) > 0.2 * Math.min(box.w * box.h, Math.max(1, t.w * t.h)));
  const ctx = {g, straight, axis, rects, blocks, tags, H, tol, tagLetter, free};
  out.push(...overloads(ctx));
  out.push(...brakes(ctx));
  out.push(...supplies(ctx));
  out.push(...textDrives(ctx));
  out.push(...connectors(ctx));
  return out;
}

function overloads({axis, rects, blocks, tags, H, tol, tagLetter, free}) {
  const out = [];
  const near = (a, b) => Math.abs(a - b) < tol + 0.15;
  for (const r of rects) {
    if (Math.min(r.w, r.h) < 1.2 * H || Math.max(r.w, r.h) > 25 * H || !free(r)) continue;
    for (const vertical of [true, false]) {
      const A = vertical ? 'y' : 'x', C = vertical ? 'x' : 'y', e0 = vertical ? r.y : r.x, e1 = e0 + (vertical ? r.h : r.w);
      const c0 = vertical ? r.x : r.y, c1 = c0 + (vertical ? r.w : r.h);
      const along = axis.filter(l => vertical ? Math.abs(l.a.x - l.b.x) < tol : Math.abs(l.a.y - l.b.y) < tol);
      const cross = axis.filter(l => vertical ? Math.abs(l.a.y - l.b.y) < tol : Math.abs(l.a.x - l.b.x) < tol);
      const poles = [];
      for (const inL of along) {
        const c = inL.a[C];
        if (c <= c0 + tol || c >= c1 - tol || lo(inL, A) > e0 - 0.2 || hi(inL, A) <= e0 + 0.2 || hi(inL, A) >= e1 - 0.2) continue;
        const yA = hi(inL, A);
        const outL = along.find(l => near(l.a[C], c) && hi(l, A) > e1 + 0.2 && lo(l, A) > yA + 0.3 * H && lo(l, A) < e1 - 0.2);
        if (!outL) continue;
        const yB = lo(outL, A);
        // Straight through between the two ends is a plain conductor, not a heating element.
        if (along.some(l => near(l.a[C], c) && lo(l, A) < (yA + yB) / 2 && hi(l, A) > (yA + yB) / 2)) continue;
        // The step: across at both inner ends to the same side, joined by a run parallel to the pole.
        const jogA = cross.filter(l => near(l.a[A], yA) && (near(lo(l, C), c) || near(hi(l, C), c)) && len(l) >= 0.3 * H && len(l) <= 2 * H);
        let step = null;
        for (const j of jogA) {
          const off = near(lo(j, C), c) ? hi(j, C) : lo(j, C);
          if (off <= c0 + tol || off >= c1 - tol) continue;
          const jogB = cross.some(l => near(l.a[A], yB) && near(Math.min(lo(l, C), hi(l, C)), Math.min(c, off)) && near(Math.max(lo(l, C), hi(l, C)), Math.max(c, off)));
          const side = along.some(l => near(l.a[C], off) && lo(l, A) < yA + tol + 0.15 && hi(l, A) > yB - tol - 0.15);
          if (jogB && side) { step = off - c; break; }
        }
        if (step === null || poles.some(p => near(p.c, c))) continue;
        const outerA = lo(inL, A), outerB = hi(outL, A);
        poles.push({c, step, top: e0 - outerA <= 2.5 * H ? outerA : e0, bottom: outerB - e1 <= 2.5 * H ? outerB : e1});
      }
      if (poles.length !== 3 || poles.some(p => Math.sign(p.step) !== Math.sign(poles[0].step))) continue;
      poles.sort((p, q) => p.c - q.c);
      const top = Math.min(...poles.map(p => p.top)), bottom = Math.max(...poles.map(p => p.bottom));
      const box = vertical ? {x: r.x, y: top, w: r.w, h: bottom - top} : {x: top, y: r.y, w: bottom - top, h: r.h};
      const mask = vertical ? {...box, y: top + 0.15, h: bottom - top - 0.3} : {...box, x: top + 0.15, w: bottom - top - 0.3};
      const at = (p, end) => vertical ? {x: p.c, y: end} : {x: end, y: p.c};
      // Printed terminal marks (1L1 … 6T3, or L1 … T3) say which side is the line side; without them the first side is.
      const used = new Set(), mark = q => { const t = nearestText(blocks, q, /^(?:\d?[LT]\d)$/i, 2.5 * H, used); if (t) used.add(t.b); return t?.t || ''; };
      const firstMarks = poles.map(p => mark(at(p, p.top))), secondMarks = poles.map(p => mark(at(p, p.bottom)));
      const swap = firstMarks.some(t => /T/i.test(t)) && secondMarks.some(t => /L/i.test(t)) && !firstMarks.some(t => /L/i.test(t));
      const ports = poles.flatMap((p, k) => {
        const line = swap ? at(p, p.bottom) : at(p, p.top), load = swap ? at(p, p.top) : at(p, p.bottom);
        const lm = swap ? secondMarks[k] : firstMarks[k], tm = swap ? firstMarks[k] : secondMarks[k];
        return [{id: String(2 * k + 1), label: lm || `${2 * k + 1}L${k + 1}`, ...line}, {id: String(2 * k + 2), label: tm || `${2 * k + 2}T${k + 1}`, ...load}];
      });
      const tag = ownTag(tags, r, /^F/, H, tagLetter);
      out.push({type: 'overloadMain3', tag: tag || '热过载继电器（临时）', temporaryTag: !tag, generic: true, displayName: '通用识别 · 三相热过载继电器主回路',
        box, maskBoxes: [mask], ports,
        description: '方框内三路导线各自折一个台阶（热元件）后同轴穿出；通用规则认成三相热过载继电器主回路，同位号 95/96、97/98 辅助触点跟随它；不读整定电流，待核对',
        evidence: [{feature: 'generic_thermal_overload_steps', count: 3}]});
      break;
    }
  }
  return out;
}

function brakes({straight, axis, rects, g, blocks, tags, H, tol, tagLetter, free}) {
  const out = [];
  const diagonals = straight.filter(l => Math.abs(l.a.x - l.b.x) >= tol && Math.abs(l.a.y - l.b.y) >= tol);
  for (const r of rects) {
    if (Math.min(r.w, r.h) < 1.5 * H || Math.max(r.w, r.h) > 15 * H || !free(r)) continue;
    // Nothing drawn inside but text: a box holding a symbol is that symbol.
    const m = 0.3 * H, deep = {x: r.x + m, y: r.y + m, w: r.w - 2 * m, h: r.h - 2 * m};
    if (straight.some(l => inside(l.a, deep) && inside(l.b, deep)) || (g.paths || []).some(p => p.x > deep.x && p.y > deep.y && p.x + p.w < deep.x + deep.w && p.y + p.h < deep.y + deep.h)) continue;
    const leads = leadsOf(r, axis, H, tol, 0.5 * H);
    let brake = null;
    for (const s of leads) {
      const stubLen = Math.abs(s.inner - (s.vertical ? s.line.a.y + s.line.b.y - s.inner : s.line.a.x + s.line.b.x - s.inner));
      if (stubLen < 0.8 * H || stubLen > 3 * H) continue;
      const A = s.vertical ? 'y' : 'x', C = s.vertical ? 'x' : 'y', dir = s.side === 'top' || s.side === 'left' ? -1 : 1;
      const far = {[C]: s[C], [A]: dir < 0 ? lo(s.line, A) : hi(s.line, A)};
      // The bar: across the stub's axis, just beyond its end, centred on it.
      const bar = axis.find(l => (s.vertical ? Math.abs(l.a.y - l.b.y) < tol : Math.abs(l.a.x - l.b.x) < tol) && len(l) >= H && len(l) <= 4 * H &&
        (l.a[A] - far[A]) * dir > 0.2 * H && (l.a[A] - far[A]) * dir < 1.2 * H && Math.abs((lo(l, C) + hi(l, C)) / 2 - far[C]) < 0.3 * len(l));
      if (!bar) continue;
      const barA = bar.a[A];
      // Two strokes diverging from the stub's end onto the bar, one to each side.
      const strokes = diagonals.filter(l => [[l.a, l.b], [l.b, l.a]].some(([p, q]) => Math.hypot(p.x - far.x, p.y - far.y) < 0.8 * H && Math.abs(q[A] - barA) < tol + 0.3 &&
        q[C] >= lo(bar, C) - tol && q[C] <= hi(bar, C) + tol));
      const sides = new Set(strokes.map(l => Math.sign((Math.abs(l.a[A] - barA) < Math.abs(l.b[A] - barA) ? l.a : l.b)[C] - far[C])));
      if (!sides.has(1) || !sides.has(-1)) continue;
      brake = {stub: s, mark: union([{x: Math.min(s.x, far.x, bar.a.x, bar.b.x), y: Math.min(s.y, far.y, bar.a.y, bar.b.y), w: 0, h: 0},
        {x: Math.max(s.x, far.x, bar.a.x, bar.b.x), y: Math.max(s.y, far.y, bar.a.y, bar.b.y), w: 0, h: 0}])};
      break;
    }
    if (!brake) continue;
    const feeds = leads.filter(l => l !== brake.stub && l.side !== brake.stub.side);
    if (feeds.length < 2 || feeds.length > 3 || new Set(feeds.map(l => l.side)).size !== 1) continue;
    feeds.sort((u, v) => u.vertical ? u.x - v.x : u.y - v.y);
    const used = new Set();
    const printed = feeds.map(l => { const t = nearestText(blocks, l, /^\d$/, 2 * H, used); if (t) used.add(t.b); return t?.t || ''; });
    const ids = feeds.length === 3 ? ['1', '2', '3'] : ['1', '2'];
    const byPrint = printed.every(t => ids.includes(t)) && new Set(printed).size === feeds.length;
    const ports = feeds.map((l, k) => ({id: byPrint ? printed[k] : ids[k], label: printed[k] || ids[k], x: l.x, y: l.y}));
    const type = feeds.length === 3 ? 'brake3' : 'brake';
    const box = union([r, brake.mark]);
    const tag = ownTag(tags, box, /^Y/, H, tagLetter);
    out.push({type, tag: tag || '制动器（临时）', temporaryTag: !tag, generic: true, displayName: '通用识别 · ' + (type === 'brake3' ? '三相电磁制动器' : '电磁制动器线圈'),
      box, maskBoxes: [r, brake.mark], ports, ...(type === 'brake' ? {hiddenPorts: ['PE']} : {}),
      description: '方框带 ' + feeds.length + ' 根引线，另一侧画有制动标记（短线、两道斜线和一道横档）；通用规则认成' + (type === 'brake3' ? '三相电磁制动器' : '电磁制动器线圈，没有画 PE 引线，PE 端隐藏') + '；不读电压和功率，待核对',
      evidence: [{feature: 'generic_brake_mark', count: feeds.length}]});
  }
  return out;
}

function supplies({g, straight, axis, rects, blocks, tags, H, tol, tagLetter, free}) {
  const out = [];
  for (const r of rects) {
    if (Math.min(r.w, r.h) < 3 * H || Math.max(r.w, r.h) > 25 * H || !free(r)) continue;
    const corners = [{x: r.x, y: r.y}, {x: r.x + r.w, y: r.y}, {x: r.x + r.w, y: r.y + r.h}, {x: r.x, y: r.y + r.h}];
    const at = (q, c) => Math.hypot(q.x - c.x, q.y - c.y) < tol + 0.3;
    const diag = straight.find(l => [[0, 2], [1, 3]].some(([i, j]) => (at(l.a, corners[i]) && at(l.b, corners[j])) || (at(l.b, corners[i]) && at(l.a, corners[j]))));
    if (!diag) continue;
    const side = q => Math.sign((diag.b.x - diag.a.x) * (q.y - diag.a.y) - (diag.b.y - diag.a.y) * (q.x - diag.a.x));
    const m = 0.3 * H, deep = {x: r.x + m, y: r.y + m, w: r.w - 2 * m, h: r.h - 2 * m};
    // AC sign: a wave drawn as a curve or as a small filled outline (often several wedges), or printed ~ / AC.
    const ac = new Set(), dc = new Set(), signAt = new Map();
    const note = (set, q) => { const k = side(q); set.add(k); if (!signAt.has(k)) signAt.set(k, q); };
    for (const p of g.paths || []) {
      if (!(p.x > deep.x && p.y > deep.y && p.x + p.w < deep.x + deep.w && p.y + p.h < deep.y + deep.h)) continue;
      const curved = (p.commands || []).some(c => c[0] === 'C' || c[0] === 'Q');
      if (curved || (p.filled && p.w >= 0.5 * H && p.w <= 4 * H && p.h <= 0.8 * p.w)) note(ac, {x: p.x + p.w / 2, y: p.y + p.h / 2});
    }
    for (const b of blocks) {
      const t = String(b.text).trim(), q = textAt(b);
      if (!inside(q, deep)) continue;
      if (/^(?:\d?\s*[~∼]|AC|f\d?)$/i.test(t)) note(ac, q);
      if (/^(?:=|DC|⎓)$/i.test(t)) note(dc, q);
    }
    // DC sign: a solid bar with a broken bar (two or more short pieces) right beside it.
    const flat = axis.filter(l => Math.abs(l.a.y - l.b.y) < tol && inside(l.a, deep) && inside(l.b, deep));
    for (const s of flat) {
      if (len(s) < H || len(s) > 4 * H) continue;
      const pieces = flat.filter(l => l !== s && len(l) >= 0.2 * H && len(l) <= 1.2 * H && Math.abs(l.a.y - s.a.y) > 0.15 * H && Math.abs(l.a.y - s.a.y) < 0.8 * H &&
        lo(l, 'x') >= lo(s, 'x') - 0.3 * H && hi(l, 'x') <= hi(s, 'x') + 0.3 * H);
      const rows = new Map();
      for (const l of pieces) { const k = Math.round(l.a.y * 4) / 4; rows.set(k, (rows.get(k) || 0) + 1); }
      if ([...rows.values()].some(n => n >= 2)) note(dc, s.a);
    }
    // One sign in each half: AC and DC is a power supply (or, fed from the DC side, an inverter); DC/DC, AC/AC and
    // three-phase drives are converters, read below once the power-supply reading fails.
    if (ac.has(0) || dc.has(0) || [...ac].some(k => dc.has(k))) continue;
    const kind = k => ac.has(k) ? 'ac' : dc.has(k) ? 'dc' : '';
    if (!kind(1) || !kind(-1)) continue;
    const leads = boxLeads(r, axis, H, tol);
    if (leads.length < 4 || leads.length > 30) continue;
    // The symbol is drawn input first: the half whose sign stands higher (then further left) is the input, unless leads say otherwise.
    const p1 = signAt.get(1), p2 = signAt.get(-1), first = Math.abs(p1.y - p2.y) > 0.5 * H ? (p1.y < p2.y ? 1 : -1) : (p1.x < p2.x ? 1 : -1);
    const convert = () => { const d = converterOf({r, leads, sideOf: side, kind, first, blocks, tags, H, tagLetter}); if (d) out.push(d); return d; };
    if (kind(1) === kind(-1)) { convert(); continue; }
    if (kind(first) === 'dc' && convert()) continue;
    const used = new Set();
    for (const l of leads.sort((u, v) => ({top: 0, right: 1, bottom: 2, left: 3})[u.side] - ({top: 0, right: 1, bottom: 2, left: 3})[v.side] || (u.vertical ? u.x - v.x : u.y - v.y))) {
      const t = nearestText(blocks, l, /^(?:L|N|PE|\+|-|−|0V|1[124])$/, 1.6 * H, used);
      if (t) { used.add(t.b); l.label = t.t; }
    }
    const pos = leads.filter(l => l.label === '+'), neg = leads.filter(l => /^(?:-|−|0V)$/.test(l.label || ''));
    const has = t => leads.filter(l => l.label === t);
    if (leads.some(l => !l.label) || has('L').length !== 1 || has('N').length !== 1 || has('PE').length > 1 || !pos.length || !neg.length || pos.length > 2 || neg.length > 3 ||
      ['11', '12', '14'].some(t => has(t).length > 1)) { convert(); continue; }
    const type = neg.length === 3 ? 'psuACDC5' : 'psu';
    const all = type === 'psuACDC5' ? ['L', 'N', 'PE', 'P', 'P2', 'M', 'M2', 'M3', '11', '12', '14'] : ['L', 'N', 'PE', 'P', 'M', 'P2', 'M2', '11', '12', '14'];
    const id = l => l.label === '+' ? ['P', 'P2'][pos.indexOf(l)] : neg.includes(l) ? ['M', 'M2', 'M3'][neg.indexOf(l)] : l.label;
    const ports = leads.map(l => ({id: id(l), label: l.label === '-' ? '−' : l.label, x: l.x, y: l.y}));
    const tag = ownTag(tags, r, /^(?:G|T|U|V|PS)/, H, tagLetter);
    const name = type === 'psuACDC5' ? '单相 AC/DC 开关电源（2+/3−）' : '交流转直流开关电源';
    out.push({type, tag: tag || '开关电源（临时）', temporaryTag: !tag, generic: true, displayName: '通用识别 · ' + name,
      box: {...r}, maskBoxes: [{...r}], ports, hiddenPorts: all.filter(p => !ports.some(q => q.id === p)),
      description: '方框带对角线，一半交流符号、一半直流符号，引线按印的 L/N/PE/+/−/11/12/14 接；通用规则认成' + name + '；不读额定电压、电流和功率，待核对',
      evidence: [{feature: 'generic_acdc_converter', count: leads.length}]});
  }
  return out;
}

// Converters (IEC 60617 S00213): the box split by a diagonal, the input's sign in one half and the output's in the other.
// Leads belong to the half they leave from; PE and status contacts 11/12/14 may leave from either. The input half is the
// one whose leads are printed L1/L2/L3 (or whose other half is printed U/V/W), else the half whose sign stands higher
// (then further left), as the symbol is drawn input-first; that guess is noted. A drive fed L/N (or L1/N) with U/V/W out is a
// single-phase-in drive (vfd1); a three-phase drive with status contacts 11/12/14 keeps them as terminals (vfdStatus).
// A drive's control terminals (run forward / reverse, digital and analogue inputs, the analogue output, the +10 V and +24 V
// supplies, their commons and the fault relay) may leave from either half and keep their names; they are wiring only.
// Vendors name them differently: X1–X8 read as DI1–DI8, STF / STR as FWD / REV, AVI / ACI as AI1 / AI2, TA/TB/TC as
// RA/RB/RC, DCM / DCOM / SD as COM and ACM / AGND as GND. Other makers: S1–S8, MI1–MI8 and LI1–LI8 are digital inputs DI1–DI8;
// A1–A3 analogue inputs AI1–AI3 and AC their common (GND); FM / AFM the first analogue (or pulse) output AO1 and AM the second
// AO2; Y1–Y4, MO1–MO4 and DO1–DO4 open-collector outputs DO1–DO4 with CME / MCM / SE their common DOCOM; MA/MB/MC,
// R1A/R1B/R1C and 30A/30B/30C the fault relay RA/RB/RC; SC the digital common COM.
const CONTROL = /^(?:DI[1-8]|X[1-8]|S[1-8]|MI[1-8]|LI[1-8]|FWD|REV|STF|STR|AI[1-3]|A[1-3]|AVI|ACI|AO[12]|FM|AFM|AM|Y[1-4]|MO[1-4]|DO[1-4]|CME|MCM|SE|\+?10V|\+?24V|GND|ACM|AGND|AC|COM|DCM|DCOM|SD|SC|RUN|FAULT|[RTM][ABC]|R1[ABC]|30[ABC])$/;
const controlId = t => t.replace(/^(?:X|S|MI|LI)(\d)$/, 'DI$1').replace(/^A(\d)$/, 'AI$1').replace(/^A?FM$/, 'AO1').replace(/^AM$/, 'AO2')
  .replace(/^(?:Y|MO)(\d)$/, 'DO$1').replace(/^(?:CME|MCM|SE)$/, 'DOCOM').replace(/^(?:M|R1|30)([ABC])$/, 'R$1').replace(/^SC$/, 'COM').replace(/^AC$/, 'GND').replace(/^STF$/, 'FWD').replace(/^STR$/, 'REV').replace(/^AVI$/, 'AI1').replace(/^ACI$/, 'AI2')
  .replace(/^T([ABC])$/, 'R$1').replace(/^(?:DCM|DCOM|SD)$/, 'COM').replace(/^(?:ACM|AGND)$/, 'GND').replace(/^10V$/, '+10V').replace(/^24V$/, '+24V');
const CONTROL_PORTS = ['FWD', 'REV', 'DI1', 'DI2', 'DI3', 'DI4', 'DI5', 'DI6', 'DI7', 'DI8', 'AI1', 'AI2', 'AI3', 'AO1', 'AO2', '+10V', '+24V', 'GND', 'RA', 'RB', 'RC', 'DO1', 'DO2', 'DO3', 'DO4', 'DOCOM'];
const CONV_LABEL = new RegExp(/^(?:L[123]?|N|PE|U|V|W|\+|-|−|0V|DC\+|DC-|DC−|1[124])$/.source.slice(0, -2) + '|' + CONTROL.source.slice(4, -2) + ')$');
const CONV_NAME = {dcdc: '直流转直流变换器（DC/DC）', inverter: '逆变器（DC/AC）', acConverter: '交流变换器（AC/AC）', vfd: '变频器', vfd1: '变频器（单相进、三相出）',
  vfdStatus: '变频器（带状态触点）'};
const CONV_PORTS = {dcdc: ['INP', 'INM', 'P', 'M', 'PE', '11', '12', '14'], inverter: ['P', 'M', 'L', 'N', 'PE', '11', '12', '14'],
  acConverter: ['L', 'N', 'LO', 'NO', 'PE', '11', '12', '14'], vfd: ['L1', 'U', 'L2', 'V', 'L3', 'W', 'PE', 'DC+', 'DC−', 'PB', 'RUN', 'COM', 'FAULT', 'ETH', ...CONTROL_PORTS],
  vfd1: ['L', 'U', 'N', 'V', 'PE', 'W', 'DC+', 'DC−', 'PB', 'RUN', 'COM', 'FAULT', '11', '12', '14', ...CONTROL_PORTS],
  vfdStatus: ['L1', 'U', 'L2', 'V', 'L3', 'W', 'PE', 'DC+', 'DC−', 'PB', 'RUN', 'COM', 'FAULT', '11', '12', '14', ...CONTROL_PORTS]};
function converterOf({r, leads, sideOf, kind, first, blocks, tags, H, tagLetter}) {
  const used = new Set();
  const order = {top: 0, right: 1, bottom: 2, left: 3};
  const labelled = [...leads].sort((u, v) => order[u.side] - order[v.side] || (u.vertical ? u.x - v.x : u.y - v.y)).map(l => {
    const t = nearestText(blocks, l, CONV_LABEL, 1.6 * H, used); if (t) used.add(t.b);
    return {...l, label: !t ? '' : CONTROL.test(t.t) ? controlId(t.t) : t.t.replace(/^DC/, '').replace('-', '−').replace(/^0V$/, '−'), printed: t ? t.t : ''}; });
  const extra = labelled.filter(l => /^(?:PE|1[124])$/.test(l.label) || CONTROL.test(l.printed));
  if (extra.some(l => extra.filter(m => m.label === l.label).length > 1)) return null;
  const control = extra.filter(l => CONTROL.test(l.printed));
  const half = k => {
    const own = labelled.filter(l => !extra.includes(l) && sideOf(l) === k), names = own.map(l => l.label).sort().join(' ');
    const by = re => own.filter(l => re.test(l.label)).sort((u, v) => u.label.localeCompare(v.label));
    if (kind(k) === 'dc' && names === '+ −') return {k: 'dc', leads: [...by(/\+/), ...by(/−/)]};
    if (kind(k) === 'ac' && (names === 'L N' || names === 'L1 N')) return {k: 'ac1', leads: [...by(/^L1?$/), ...by(/^N$/)]};
    if (kind(k) === 'ac' && names === 'L1 L2 L3') return {k: 'ac3', mains: true, leads: by(/./)};
    if (kind(k) === 'ac' && names === 'U V W') return {k: 'ac3', motor: true, leads: by(/./)};
    return null;
  };
  const h1 = half(1), h2 = half(-1);
  if (!h1 || !h2) return null;
  // Which half feeds the other.
  const fixed1 = h1.mains || h2.motor, fixed2 = h2.mains || h1.motor;
  let input = fixed1 ? h1 : fixed2 ? h2 : null, by = 'labels';
  if (!input) { by = 'position'; input = first === 1 ? h1 : h2; }
  const output = input === h1 ? h2 : h1;
  const pair = input.k + '>' + output.k;
  const status = extra.some(l => /^1[124]$/.test(l.label));
  const type = {'dc>dc': 'dcdc', 'dc>ac1': 'inverter', 'ac1>ac1': 'acConverter', 'dc>ac3': status ? 'vfdStatus' : 'vfd', 'ac3>ac3': status ? 'vfdStatus' : 'vfd', 'ac1>ac3': 'vfd1'}[pair];
  if (!type || pair === 'ac3>ac3' && (input.motor || output.mains) || control.length && !/^vfd/.test(type)) return null;
  const ids = {dcdc: [['INP', 'INM'], ['P', 'M']], inverter: [['P', 'M'], ['L', 'N']], acConverter: [['L', 'N'], ['LO', 'NO']], vfd1: [['L', 'N'], ['U', 'V', 'W']]}[type] ||
    [input.k === 'dc' ? ['DC+', 'DC−'] : ['L1', 'L2', 'L3'], ['U', 'V', 'W']];
  const ports = [...input.leads.map((l, k) => ({id: ids[0][k], label: l.label, x: l.x, y: l.y})), ...output.leads.map((l, k) => ({id: ids[1][k], label: l.label, x: l.x, y: l.y})),
    ...extra.map(l => ({id: l.label, label: l.printed || l.label, x: l.x, y: l.y}))];
  const tag = ownTag(tags, r, /^(?:G|T|U|V|PS)/, H, tagLetter), name = CONV_NAME[type];
  const sign = h => h.k === 'dc' ? '直流' : '交流';
  return {type, tag: tag || name.replace(/（.*/, '') + '（临时）', temporaryTag: !tag, generic: true, displayName: '通用识别 · ' + name, box: {...r}, maskBoxes: [{...r}], ports,
    hiddenPorts: CONV_PORTS[type].filter(p => !CONTROL_PORTS.includes(p) && !ports.some(q => q.id === p)), ...(by === 'position' ? {inputGuessed: true} : {}),
    description: `方框带对角线，输入一半${sign(input)}符号、输出一半${sign(output)}符号；通用规则认成${name}` +
      (by === 'position' ? '；输入输出按符号位置推定（上方或左边一半为输入），请确认' : '；输入输出按端子名定') +
      (/^vfd/.test(type) && status ? '；状态触点 11/12/14 只保留接线，不知道是运行、就绪还是故障触点，不模拟动作' : '') + controlNote(control.map(l => l.printed)) + '；不读额定电压、频率和功率，待核对',
    evidence: [{feature: 'generic_converter_' + (by === 'position' ? 'position' : 'labels'), count: leads.length}]};
}

// Frequency converter drawn as a plain box that names itself (VFD, VSD, 变频器, frequency converter, AC drive) with no symbol
// inside. Leads printed L1/L2/L3 (or R/S/T) are the mains input and U/V/W (or U2/V2/W2, T1/T2/T3) the motor output; with
// U2/V2/W2 on the output, U1/V1/W1 are the input. PE, DC+/DC−, PB and RUN/COM/FAULT keep their names. With no names printed,
// three leads on one side and three on the opposite side read as input on the top (or left) side; that guess is noted.
// Leads printed L/N (or L1/N) with U/V/W are a single-phase-in drive; status contacts 11/12/14 keep their names.
const DRIVE_TEXT = /^(?:VFD|VSD|变频器|变频装置|frequency\s+converter|AC\s+drive)$/i;
const DRIVE_LABEL = new RegExp(/^(?:L[123]?|N|[RST]|[UVW][12]?|T[123]|PE|DC\+|DC-|DC−|\+|-|−|PB|1[124])$/.source.slice(0, -2) + '|' + CONTROL.source.slice(4, -2) + ')$');
// The control terminals a drive was read with, for its description: wiring only, the drive is not simulated.
// RUN / COM / FAULT were drive terminals before the control set; only the others (or a vendor's name for COM) get the note.
const newControl = t => CONTROL.test(t) && (CONTROL_PORTS.includes(controlId(t)) || controlId(t) !== t);
const controlNote = names => names.length ? `；控制端子 ${names.join('、')} 只保留接线，不模拟启停和调速，电机输出不随运行命令带电` : '';
function textDrives({axis, rects, blocks, tags, H, tol, tagLetter, free}) {
  const out = [];
  const SIDE = {top: 0, right: 1, bottom: 2, left: 3}, OPPOSITE = {top: 'bottom', bottom: 'top', left: 'right', right: 'left'};
  for (const r of rects) {
    if (Math.min(r.w, r.h) < 2 * H || Math.max(r.w, r.h) > 30 * H || !free(r)) continue;
    const names = blocks.filter(b => DRIVE_TEXT.test(String(b.text).trim()) && inside(textAt(b), r));
    if (names.length !== 1) continue;
    // The innermost outline around the name is the drive; an outline around it (a cabinet, a frame) is not.
    if (rects.some(q => q !== r && q.w * q.h < r.w * r.h && inside(textAt(names[0]), q) && inside({x: q.x + q.w / 2, y: q.y + q.h / 2}, r))) continue;
    const leads = boxLeads(r, axis, H, tol).sort((u, v) => SIDE[u.side] - SIDE[v.side] || (u.vertical ? u.x - v.x : u.y - v.y));
    if (leads.length < 6 || leads.length > 30) continue;
    const used = new Set();
    for (const l of leads) { const t = nearestText(blocks, l, DRIVE_LABEL, 1.6 * H, used); if (t) used.add(t.b); l.label = t ? t.t : ''; }
    const split = leads.some(l => /^[UVW]2$/.test(l.label));
    const idOf = t => /^(?:L1|R)$/.test(t) || split && t === 'U1' ? 'L1' : /^(?:L2|S)$/.test(t) || split && t === 'V1' ? 'L2' : /^(?:L3|T)$/.test(t) || split && t === 'W1' ? 'L3'
      : /^(?:U[12]?|T1)$/.test(t) ? 'U' : /^(?:V[12]?|T2)$/.test(t) ? 'V' : /^(?:W[12]?|T3)$/.test(t) ? 'W' : /^(?:DC\+|\+)$/.test(t) ? 'DC+' : /^(?:DC-|DC−|-|−)$/.test(t) ? 'DC−'
      : CONTROL.test(t) ? controlId(t) : t;
    leads.forEach(l => { l.id = l.label ? idOf(l.label) : ''; });
    // Single phase in: L (or L1) with N and no L2/L3.
    const single = leads.some(l => l.id === 'N') && !leads.some(l => /^L[23]$/.test(l.id));
    if (single) leads.forEach(l => { if (l.id === 'L1') l.id = 'L'; });
    const ids = leads.map(l => l.id).filter(Boolean);
    if (new Set(ids).size !== ids.length) continue;
    const MAIN = single ? ['L', 'N', 'U', 'V', 'W'] : ['L1', 'L2', 'L3', 'U', 'V', 'W'], IN = MAIN.length - 3;
    let by = 'labels';
    if (!ids.some(id => MAIN.includes(id))) {
      // No names on the power leads: three on one side, three opposite, nothing else but a PE.
      const bare = leads.filter(l => !l.id), sides = [...new Set(bare.map(l => l.side))];
      if (bare.length !== 6 || sides.length !== 2 || OPPOSITE[sides[0]] !== sides[1] || bare.filter(l => l.side === sides[0]).length !== 3 || ids.some(id => !/^(?:PE|1[124])$/.test(id) && !CONTROL_PORTS.includes(id))) continue;
      const inSide = sides.find(s => s === 'top' || s === 'left');
      bare.filter(l => l.side === inSide).forEach((l, k) => { l.id = MAIN[k]; });
      bare.filter(l => l.side !== inSide).forEach((l, k) => { l.id = MAIN[IN + k]; });
      by = 'position';
    } else if (leads.some(l => !l.id) || !MAIN.every(id => ids.includes(id))) continue;
    // Each three-phase group leaves from one side.
    const sideOf = group => new Set(leads.filter(l => group.includes(l.id)).map(l => l.side)).size === 1;
    if (!sideOf(MAIN.slice(0, IN)) || !sideOf(MAIN.slice(IN))) continue;
    const ports = leads.map(l => ({id: l.id, label: l.label || l.id, x: l.x, y: l.y}));
    const status = ports.some(p => /^1[124]$/.test(p.id)), type = single ? 'vfd1' : status ? 'vfdStatus' : 'vfd';
    // A terminal name read as a tag (T1, U2) is no tag of the drive.
    const named = [...used].map(b => ({t: String(b.text).trim(), q: textAt(b)})), tag = ownTag(tags.filter(t => !named.some(n => n.t === t.code && Math.hypot(n.q.x - t.x, n.q.y - t.y) < H)), r, /^(?:U|T|G|A|V|FC)/, H, tagLetter);
    out.push({type, tag: tag || '变频器（临时）', temporaryTag: !tag, generic: true, displayName: '通用识别 · ' + CONV_NAME[type], box: {...r}, maskBoxes: [{...r}], ports,
      hiddenPorts: CONV_PORTS[type].filter(p => !CONTROL_PORTS.includes(p) && !ports.some(q => q.id === p)), ...(by === 'position' ? {inputGuessed: true} : {}),
      description: `方框里只写了“${String(names[0].text).trim()}”，没有画符号；通用规则认成${CONV_NAME[type]}` +
        (by === 'position' ? '；引线没有印端子名，按上方或左边三根为电源输入、对面三根为电机输出推定，请确认' : '；电源输入和电机输出按端子名定') +
        (status ? '；状态触点 11/12/14 只保留接线，不模拟动作' : '') + (leads.some(l => newControl(l.label)) ? controlNote(leads.filter(l => newControl(l.label)).map(l => l.label)) + '；不读额定功率，待核对' : '；不读额定功率和控制端子，待核对'),
      evidence: [{feature: 'generic_drive_text_' + by, count: leads.length}]});
  }
  return out;
}

function connectors({g, straight, blocks, tags, H, tol, tagLetter, free}) {
  const paths = g.paths || [];
  // Plug pins: thin solid bars along a core, drawn filled or as thin outlines, merged by overlap.
  const pins = [];
  for (const p of paths) {
    const thin = Math.min(p.w, p.h), long = Math.max(p.w, p.h);
    if (thin < 0.05 * H || thin > 0.35 * H || long < 0.8 * H || long > 2.5 * H || thin > 0.3 * long) continue;
    const vertical = p.h > p.w, hit = pins.find(q => q.vertical === vertical && p.x < q.x + q.w + 0.2 && p.x + p.w > q.x - 0.2 && p.y < q.y + q.h + 0.2 && p.y + p.h > q.y - 0.2);
    if (hit) Object.assign(hit, union([hit, p]), {vertical});
    else pins.push({x: p.x, y: p.y, w: p.w, h: p.h, vertical});
  }
  const cores = [];
  for (const pin of pins) {
    if (Math.min(pin.w, pin.h) > 0.35 * H) continue;
    const A = pin.vertical ? 'y' : 'x', C = pin.vertical ? 'x' : 'y', c = pin[C] + (pin.vertical ? pin.w : pin.h) / 2;
    const p0 = pin[A], p1 = pin[A] + (pin.vertical ? pin.h : pin.w);
    for (const dir of [-1, 1]) {
      // The socket's dome sits at the pin's inserted end, opening toward the pin; its crown is where the core comes in.
      const base = dir < 0 ? p0 : p1;
      const parts = paths.filter(p => !(p.x >= pin.x - 0.05 && p.x + p.w <= pin.x + pin.w + 0.05 && p.y >= pin.y - 0.05 && p.y + p.h <= pin.y + pin.h + 0.05) &&
        Math.max(p.w, p.h) <= 2.6 * H && (pin.vertical ? p.x > c - 1.4 * H && p.x + p.w < c + 1.4 * H : p.y > c - 1.4 * H && p.y + p.h < c + 1.4 * H) &&
        (dir < 0 ? p[A] > base - 1.5 * H && p[A] + (pin.vertical ? p.h : p.w) <= base + 0.2 : p[A] >= base - 0.2 && p[A] < base + 1.5 * H));
      // Drawn as one arc, or exported as a row of small filled wedges.
      if (!parts.some(p => (p.commands || []).some(c => c[0] === 'C' || c[0] === 'Q')) && parts.length < 3) continue;
      const dome = union(parts), span = pin.vertical ? dome.w : dome.h, depth = pin.vertical ? dome.h : dome.w;
      const mid = dome[C] + span / 2, foot = dir < 0 ? dome[A] + depth : dome[A];
      if (span < 0.8 * H || span > 2.6 * H || depth < 0.35 * span || depth > 0.65 * span || Math.abs(mid - c) > 0.2 * H || Math.abs(foot - base) > 0.3) continue;
      const crown = dir < 0 ? dome[A] : dome[A] + depth;
      const along = straight.filter(l => (pin.vertical ? Math.abs(l.a.x - l.b.x) < tol : Math.abs(l.a.y - l.b.y) < tol) && Math.abs(l.a[C] - c) < tol + 0.3);
      // The core arrives at the crown from outside, and leaves from the pin's other end.
      const arrive = along.find(l => Math.abs((dir < 0 ? hi(l, A) : lo(l, A)) - crown) < 0.6 && (dir < 0 ? lo(l, A) < crown - 0.5 * H : hi(l, A) > crown + 0.5 * H));
      const tip = dir < 0 ? p1 : p0;
      const leave = along.find(l => Math.abs((dir < 0 ? lo(l, A) : hi(l, A)) - tip) < 0.6 && (dir < 0 ? hi(l, A) > tip + 0.5 * H : lo(l, A) < tip - 0.5 * H));
      if (!arrive || !leave) continue;
      const pt = v => pin.vertical ? {x: c, y: v} : {x: v, y: c};
      cores.push({vertical: pin.vertical, dir, c, crown, tip, inAt: pt(dir < 0 ? hi(arrive, A) : lo(arrive, A)), outAt: pt(tip), box: union([dome, pin])});
      break;
    }
  }
  const out = [];
  const done = new Set();
  for (const core of cores.sort((u, v) => u.c - v.c)) {
    if (done.has(core)) continue;
    // Cores of one connector: drawn the same way, side by side, crowns level, no more than a few text heights apart.
    const group = [core];
    for (const o of cores) if (o !== core && !done.has(o) && o.vertical === core.vertical && o.dir === core.dir && Math.abs(o.crown - core.crown) < 0.3 * H &&
      o.c > group.at(-1).c && o.c - group.at(-1).c < 5 * H) group.push(o);
    group.forEach(o => done.add(o));
    if (group.length < 2 || group.length > 12) continue;
    const box = union(group.map(o => o.box).concat(group.flatMap(o => [o.inAt, o.outAt].map(q => ({...q, w: 0, h: 0})))));
    if (!free(box)) continue;
    let ports, type;
    if (group.length === 2) {
      const used = new Set(), labels = group.map(o => { const t = nearestText(blocks, o.inAt, /^(?:L[123]?|N)$/, 2.5 * H, used); if (t) used.add(t.b); return t?.t || ''; });
      const order = labels[0] === 'N' && labels[1] && labels[1] !== 'N' ? [group[1], group[0]] : group;
      const names = labels[0] === 'N' && labels[1] && labels[1] !== 'N' ? [labels[1], labels[0]] : labels;
      type = 'socket2';
      ports = [{id: 'L', label: (names[0] || 'L') + '·进', ...order[0].inAt}, {id: 'LO', label: (names[0] || 'L') + '·出', ...order[0].outAt},
        {id: 'N', label: (names[1] || 'N') + '·进', ...order[1].inAt}, {id: 'NO', label: (names[1] || 'N') + '·出', ...order[1].outAt}];
    } else {
      type = group.length === 4 ? 'plug' : 'plug12';
      ports = group.flatMap((o, k) => [{id: `${k + 1}A`, label: `${k + 1}A`, ...o.inAt}, {id: `${k + 1}B`, label: `${k + 1}B`, ...o.outAt}]);
    }
    const tag = ownTag(tags, box, /^X/, H, tagLetter);
    const name = type === 'socket2' ? '两极插接件' : type === 'plug' ? '四芯插头 / 插座' : group.length + '芯插头 / 插座';
    const hiddenPorts = type === 'plug12' ? Array.from({length: 12 - group.length}, (_, k) => [`${group.length + k + 1}A`, `${group.length + k + 1}B`]).flat() : [];
    out.push({type, tag: tag || '插接件（临时）', temporaryTag: !tag, generic: true, displayName: '通用识别 · ' + name, box, maskBoxes: [box], ports, ...(hiddenPorts.length ? {hiddenPorts} : {}),
      description: '每芯画着插座的弧顶和插进去的插针，导线从弧顶进、从针尾出；通用规则认成' + name + '，每芯各自贯通，可模拟拔出；不读额定值，待核对',
      evidence: [{feature: 'generic_plug_socket_cores', count: group.length}]});
  }
  out.push(...oneSided({paths, pins, cores, straight, blocks, tags, H, tol, tagLetter, free}));
  return out;
}

// One-sided connectors (IEC 60617 S00031 socket, S00032 plug): only the socket domes, or only the plug pins, drawn in a row
// under one X tag, the mating half on another sheet or not drawn at all. Each core is its own end; nothing joins them.
// A socket is an arc open toward the mating side with its core arriving at the crown; a plug is a filled bar with its core
// leaving from the tail. The mouth (the open side of the arc, the bare end of the bar) must be empty.
function oneSided({paths, pins, cores, straight, blocks, tags, H, tol, tagLetter, free}) {
  const inCore = p => cores.some(o => p.x >= o.box.x - 0.1 && p.x + p.w <= o.box.x + o.box.w + 0.1 && p.y >= o.box.y - 0.1 && p.y + p.h <= o.box.y + o.box.h + 0.1);
  const along = (vertical, c) => straight.filter(l => (vertical ? Math.abs(l.a.x - l.b.x) < tol : Math.abs(l.a.y - l.b.y) < tol) && Math.abs((vertical ? l.a.x : l.a.y) - c) < tol + 0.3);
  const curved = p => (p.commands || []).some(k => k[0] === 'C' || k[0] === 'Q');
  // A wire touching `at` and running at least half a text height away from it in direction `out`.
  const wireFrom = (ls, A, at, out) => ls.find(l => Math.abs((out > 0 ? lo(l, A) : hi(l, A)) - at) < 0.6 && (out > 0 ? hi(l, A) > at + 0.5 * H : lo(l, A) < at - 0.5 * H));
  // Anything along the core in the stretch [a, b] other than the wire itself.
  const within = (l, q) => [l.a, l.b].every(e => e.x >= q.x - 0.1 && e.x <= q.x + q.w + 0.1 && e.y >= q.y - 0.1 && e.y <= q.y + q.h + 0.1);
  const busy = (self, ls, wire, A, C, c, a, b) => ls.some(l => l !== wire && !within(l, self) && hi(l, A) > a && lo(l, A) < b) ||
    pins.some(q => q !== self && !inCore(q) && Math.abs(q[C] + (C === 'x' ? q.w : q.h) / 2 - c) < 0.3 * H && q[A] < b && q[A] + (A === 'y' ? q.h : q.w) > a) ||
    paths.some(q => q !== self && curved(q) && !inCore(q) && q[C] < c && q[C] + (C === 'x' ? q.w : q.h) > c && q[A] < b && q[A] + (A === 'y' ? q.h : q.w) > a);
  const ends = [];
  for (const p of paths) {
    if (p.filled || !curved(p) || inCore(p)) continue;
    const vertical = p.w > p.h, A = vertical ? 'y' : 'x', C = vertical ? 'x' : 'y';
    const span = vertical ? p.w : p.h, depth = vertical ? p.h : p.w;
    if (span < 0.8 * H || span > 2.6 * H || depth < 0.35 * span || depth > 0.65 * span) continue;
    const s0 = p.commands[0].slice(-2), s1 = p.commands.filter(k => k[0] !== 'Z').at(-1).slice(-2);
    const [sa, sc, ea, ec] = vertical ? [s0[1], s0[0], s1[1], s1[0]] : [s0[0], s0[1], s1[0], s1[1]];
    const lo0 = p[A], hi0 = p[A] + depth, footOf = v => Math.abs(v - lo0) < 0.15 * depth ? lo0 : Math.abs(v - hi0) < 0.15 * depth ? hi0 : null;
    // Both ends of the arc stand on the open side, one at each side of the span.
    const foot = footOf(sa);
    if (foot === null || footOf(ea) !== foot || Math.abs(Math.abs(sc - ec) - span) > 0.15 * span) continue;
    const crown = foot === lo0 ? hi0 : lo0, out = crown > foot ? 1 : -1, c = p[C] + span / 2, ls = along(vertical, c);
    const wire = wireFrom(ls, A, crown, out);
    if (!wire || busy(p, ls, wire, A, C, c, Math.min(crown, foot - 1.5 * H * out) + 0.3, Math.max(crown, foot - 1.5 * H * out) - 0.3)) continue;
    const pt = v => vertical ? {x: c, y: v} : {x: v, y: c};
    ends.push({kind: 'socket', vertical, out, c, mouth: foot, at: pt(out > 0 ? lo(wire, A) : hi(wire, A)), box: {x: p.x, y: p.y, w: p.w, h: p.h}});
  }
  for (const pin of pins) {
    if (inCore(pin) || !paths.some(q => q.filled && q.x >= pin.x - 0.05 && q.y >= pin.y - 0.05 && q.x + q.w <= pin.x + pin.w + 0.05 && q.y + q.h <= pin.y + pin.h + 0.05)) continue;
    const vertical = pin.vertical, A = vertical ? 'y' : 'x', C = vertical ? 'x' : 'y', c = pin[C] + (vertical ? pin.w : pin.h) / 2, ls = along(vertical, c);
    const p0 = pin[A], p1 = pin[A] + (vertical ? pin.h : pin.w);
    const tails = [[p0, -1], [p1, 1]].map(([at, out]) => ({at, out, wire: wireFrom(ls, A, at, out)})).filter(t => t.wire);
    if (!tails.length) continue;
    const {at, out, wire} = tails[0], tip = out > 0 ? p0 : p1;
    if (busy(pin, ls, wire, A, C, c, Math.min(tip, tip - 1.5 * H * out) - 0.6, Math.max(tip, tip - 1.5 * H * out) + 0.6)) continue;
    const pt = v => vertical ? {x: c, y: v} : {x: v, y: c};
    ends.push({kind: 'plug', vertical, out, c, mouth: tip, at: pt(at), box: {x: pin.x, y: pin.y, w: pin.w, h: pin.h}});
  }
  const out = [], done = new Set();
  for (const e of ends.sort((u, v) => u.c - v.c)) {
    if (done.has(e)) continue;
    const group = [e];
    for (const o of ends) if (o !== e && !done.has(o) && o.kind === e.kind && o.vertical === e.vertical && o.out === e.out && Math.abs(o.mouth - e.mouth) < 0.3 * H &&
      o.c > group.at(-1).c && o.c - group.at(-1).c < 5 * H) group.push(o);
    group.forEach(o => done.add(o));
    if (group.length < 2 || group.length > 12) continue;
    const box = union(group.map(o => o.box).concat(group.map(o => ({...o.at, w: 0, h: 0}))));
    // Only with the connector's own X tag: a row of bare arcs or bars alone says too little.
    const tag = ownTag(tags, box, /^X/, H, tagLetter);
    if (!tag || !free(box)) continue;
    // Printed core numbers name the ports when every core has its own, else they are numbered in order.
    const used = new Set(), nums = group.map(o => { const t = nearestText(blocks, o.at, /^(?:[1-9]|1[0-2])$/, 2 * H, used); if (t) used.add(t.b); return t?.t; });
    const ids = nums.every(Boolean) && new Set(nums).size === nums.length ? nums : group.map((_, k) => String(k + 1));
    const type = e.kind === 'socket' ? 'socketSide12' : 'plugSide12', name = (e.kind === 'socket' ? '插座' : '插头') + '（只画' + (e.kind === 'socket' ? '插座' : '插头') + '一侧）';
    out.push({type, tag, generic: true, displayName: '通用识别 · ' + group.length + '芯' + name, box, maskBoxes: [box],
      ports: group.map((o, k) => ({id: ids[k], label: ids[k], ...o.at})), hiddenPorts: Array.from({length: 12}, (_, k) => String(k + 1)).filter(id => !ids.includes(id)),
      description: `一排${group.length}个${e.kind === 'socket' ? '插座弧（开口朝对插一侧，导线从弧顶进）' : '实心插针（导线从针尾出，针头空着）'}，同一个 X 位号；通用规则认成只画一侧的${name}，每芯一个独立端子，对侧不在本图或另页；不读额定值，待核对`,
      evidence: [{feature: 'generic_connector_one_side', count: group.length}]});
  }
  return out;
}
