// Generic interface boxes: a plain rectangle with leads that stop on its outline and run away from it.
// PLC I/O channels, safety-controller I/O, multi-pin signal channels and field device boundaries are all drawn
// this way. The box is read by its outline, its leads and the text printed in it, never by a drawing's own tag scheme.
//   - one lead and a DI / I0.0 / %I0.0 / E0.0 channel name: PLC input (plcDI, its M side not drawn here)
//   - one lead and a DO / Q0.0 / %Q0.0 channel name: PLC output (plcDO, its L+/M supply not drawn here)
//   - one lead and any other channel name (DIO, IN, OUT, AI, AO, CH …): a one-pin signal interface
//   - several leads: a multi-pin interface boundary, one port per lead, pins in reading order
//   - leads that are cores of marked cables (a cross line with a slash at every core and a W cable tag at its end,
//     IEC 60617 / GB/T 4728): one boundary per cable, pins named by the printed core marks; two cables into one box
//     make two boundaries
//   - a box whose printed terminal names are exactly the terminals of one simulator type (a safety relay's A1, T1, IN1 …
//     14, 42): that type, whatever is drawn inside it
//   - a small box with + and − printed inside, a switch contact drawn in it and four leads numbered 1–4: a two-signal
//     proximity sensor (IEC 60947-5-2 pin numbers)
// Every result is a candidate for review; nothing inside the box is inferred.

import {defs} from './symbols.js?v=public-generic-symbols-v2';

const lo = (l, k) => Math.min(l.a[k], l.b[k]), hi = (l, k) => Math.max(l.a[k], l.b[k]);
const overlapArea = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
const textAt = b => b.center || {x: b.x + (b.w || 0) / 2, y: b.y - (b.h || 0) / 2};

const PLC_IN = /^(?:DI\d{1,3}|%?I\d{1,3}\.[0-7]|E\d{1,3}\.[0-7])$/i;
const PLC_OUT = /^(?:DO\d{1,3}|%?Q\d{1,3}\.[0-7])$/i;
const CHANNEL = /^(?:DI|DO|DIO|AI|AO|IN|OUT|INPUT|OUTPUT|CH|CN|CHANNEL|X|IO)\s?\d{1,3}$|^%?[IQEA][WB]?\d{1,3}(?:\.[0-7])?$/i;
const PIN = /^(?:\d{1,3}[A-Z]?|[A-Z]{2,4}\d{1,2}|[A-Z]\d{1,2}|[+\-−~]|[+\-−][A-Z0-9]{1,4}|[A-Z0-9]{1,4}[+\-−]|L[1-3+\-]?|N|M|P|PE|GND|COM|SH|SHD|SCR|S|T|U|V|W|[A-Z]{1,3}\d{0,2}_[A-Z0-9]{1,3}|[+\-−]_\d{1,2})$/i;
// Port lists of the simulator types a box becomes; a box with fewer leads hides the rest.
const PORTS = {fieldSignal2: ['1', '2'], fieldSignal3: ['1', '2', '3'], signalChannel5: ['1', '2', '3', '4', '5'], fieldCable5: ['1', '2', '3', '4', '5'],
  fieldDevice10: Array.from({length: 10}, (_, i) => String(i + 1)), encoder12: Array.from({length: 12}, (_, i) => String(i + 1))};
// An encoder's connector is captioned as one (in the box or just above or below it); it may carry up to twelve pins.
const ENCODER = /编码器|encoder/i;
// Core marks printed at a cable's slashes: core numbers and the protective conductor's colour.
const CORE = /^(?:\d{1,2}|PE|Y\/?G|G\/?Y|GN\/?YE|YE\/?GN|GNYE|BK|BN|BU|GY|WH|RD|OG|VT)$/i;
const PROTECTIVE = /^(?:PE|Y\/?G|G\/?Y|GN\/?YE|YE\/?GN|GNYE)$/i;
const coreLabel = t => /^\d+$/.test(t) ? '芯' + t : PROTECTIVE.test(t) ? 'PE' : t;
// A terminal name compared with a simulator type's terminal ids: case, spaces and slashes do not count ("IN F/S" is INFS).
const termKey = t => String(t).toUpperCase().replace(/[\s\/·.]/g, '');
// Simulator types a box can be matched to by its printed terminals: several named terminals, not a plain numbered row.
const NAMED_TYPES = Object.values(defs).map(d => ({type: d.type, prefix: d.prefix, ids: (d.ports || []).map(q => q[0])}))
  .filter(d => d.ids.length >= 6 && d.ids.some(id => !/^\d+$/.test(id)) && new Set(d.ids.map(termKey)).size === d.ids.length);

// Every closed rectangle drawn on the page: rectangle primitives, detected shapes and closed axis paths.
export function drawnRects(g, tol) {
  const rects = [];
  const pathRects = (g.paths || []).filter(p => !p.filled && !p.dashed && p.w > 0 && p.h > 0 && (p.commands || []).every(c => ['M', 'L', 'Z'].includes(c[0]))).filter(p => {
    const pts = p.commands.filter(c => c[0] !== 'Z').map(c => ({x: c[1], y: c[2]})), corners = new Set();
    for (const q of pts) {
      const k = (Math.abs(q.x - p.x) < tol ? 'l' : Math.abs(q.x - p.x - p.w) < tol ? 'r' : null) && (Math.abs(q.y - p.y) < tol ? 't' : Math.abs(q.y - p.y - p.h) < tol ? 'b' : null);
      if (!k) return false;
      corners.add((Math.abs(q.x - p.x) < tol ? 'l' : 'r') + k);
    }
    return corners.size === 4 && pts.length <= 6;
  });
  for (const r of [...(g.rectangles || []), ...(g.shapes || []).filter(s => s.detected === 'rectangle'), ...pathRects])
    if (!r.filled && !r.curved && !r.dashed && !rects.some(q => Math.abs(q.x - r.x) < 0.5 && Math.abs(q.y - r.y) < 0.5 && Math.abs(q.w - r.w) < 0.5 && Math.abs(q.h - r.h) < 0.5)) rects.push({x: r.x, y: r.y, w: r.w, h: r.h});
  return rects;
}

// Cable marks: a straight line across two or more parallel cores with a short slash on every core it crosses and the
// cable's W tag printed just past one end. Each crossing keeps the core mark printed beside its slash.
function cableMarks(lines, blocks, H, tol, tagLetter) {
  const axis = l => Math.abs(l.a.x - l.b.x) < tol ? 'v' : Math.abs(l.a.y - l.b.y) < tol ? 'h' : null;
  const len = l => Math.hypot(l.a.x - l.b.x, l.a.y - l.b.y);
  const slashes = lines.filter(l => !axis(l) && len(l) > 0.5 * H && len(l) < 2 * H).map(l => ({x: (l.a.x + l.b.x) / 2, y: (l.a.y + l.b.y) / 2}));
  const words = blocks.map(b => ({b, t: String(b.text).trim(), p: textAt(b)})).filter(w => w.t);
  const out = [];
  for (const l of lines) {
    const k = axis(l);
    if (!k || len(l) < 2 * H) continue;
    const across = k === 'h', A = across ? 'x' : 'y', C = across ? 'y' : 'x', c = (l.a[C] + l.b[C]) / 2, s = lo(l, A), e = hi(l, A);
    if (out.some(m => m.across === across && Math.abs(m.c - c) < tol && Math.abs(m.s - s) < tol)) continue;
    const ticks = slashes.filter(q => Math.abs(q[C] - c) < 0.4 * H && q[A] > s - 0.5 * H && q[A] < e + 0.5 * H).map(q => q[A]).sort((u, v) => u - v)
      .filter((v, i, a) => !i || v - a[i - 1] > 0.5 * H);
    if (ticks.length < 2) continue;
    // The tag reads along the mark from its free end: just past either end, on the line.
    // A long tag is measured from its near edge, not its middle.
    const ext = ({b, p}) => { const half = (A === 'x' ? b.w || 0 : b.h || 0) / 2; return [p[A] - half, p[A] + half]; };
    const tag = words.filter(w => tagLetter(w.t) === 'W' && Math.abs(w.p[C] - c) < 1.5 * H && (w.p[A] < s && s - Math.max(w.p[A], ext(w)[1]) < 4 * H || w.p[A] > e && Math.min(w.p[A], ext(w)[0]) - e < 4 * H))
      .sort((u, v) => Math.min(Math.abs(u.p[A] - s), Math.abs(u.p[A] - e)) - Math.min(Math.abs(v.p[A] - s), Math.abs(v.p[A] - e)))[0];
    if (!tag) continue;
    out.push({across, c, s, e, tag: tag.t, ticks});
  }
  // Core marks: the short text printed nearest each slash.
  for (const m of out) {
    const A = m.across ? 'x' : 'y', C = m.across ? 'y' : 'x', used = new Set();
    m.cores = m.ticks.map(at => {
      const w = words.filter(w => !used.has(w.b) && CORE.test(w.t) && Math.abs(w.p[C] - m.c) < 2 * H && w.p[A] > at - 0.8 * H && w.p[A] < at + 2 * H)
        .sort((u, v) => Math.hypot(u.p[A] - at, u.p[C] - m.c) - Math.hypot(v.p[A] - at, v.p[C] - m.c))[0];
      if (w) used.add(w.b);
      return {at, mark: w ? w.t : ''};
    });
  }
  return out;
}

export function recognizeBoxes({g, lines, allRuns, blocks, tags, taken, ports: claimed = [], generic = [], H, tol, tagLetter}) {
  const rects = drawnRects(g, tol);
  const sized = rects.filter(r => Math.min(r.w, r.h) >= 2.5 * H && Math.max(r.w, r.h) >= 4 * H && r.w <= 70 * H && r.h <= 40 * H);
  const inside = (q, r, m = 0) => q.x > r.x - m && q.x < r.x + r.w + m && q.y > r.y - m && q.y < r.y + r.h + m;
  const edgeOf = (r, run) => rects.some(q => q !== r && (run.vertical ? [q.x, q.x + q.w] : [q.y, q.y + q.h]).some(c => Math.abs(c - run.c) < 2 * tol) &&
    (run.vertical ? q.y - tol <= run.s && q.y + q.h + tol >= run.e : q.x - tol <= run.s && q.x + q.w + tol >= run.e));
  // Straight segments that could be leads: merged axis runs, plus single lines drawn a hair off the axis.
  const snap = Math.max(2 * tol, 0.3 * H);
  const segs = allRuns.filter(q => q.e - q.s >= tol).map(q => ({vertical: q.vertical, c: q.c, cs: q.c, ce: q.c, s: q.s, e: q.e}));
  // Dashed cores exported as separate dashes: three or more short pieces at an even pitch on one axis form one lead.
  const byAxis = new Map();
  for (const q of allRuns) { const k = (q.vertical ? 'v' : 'h') + q.c; if (!byAxis.has(k)) byAxis.set(k, []); byAxis.get(k).push(q); }
  for (const runs of byAxis.values()) {
    runs.sort((u, v) => u.s - v.s);
    let chain = [];
    const flush = () => {
      const gaps = chain.slice(1).map((q, i) => q.s - chain[i].e), mid = gaps.slice().sort((u, v) => u - v)[gaps.length >> 1];
      // A much shorter gap is a cable mark's stroke laid over the core between two dashes, not a break in the pattern.
      if (chain.length >= 3 && gaps.every(x => Math.abs(x - mid) <= 0.3 * mid + tol || x < 0.6 * mid))
        segs.push({vertical: chain[0].vertical, c: chain[0].c, cs: chain[0].c, ce: chain[0].c, s: chain[0].s, e: chain.at(-1).e, dashed: true, gap: mid});
      chain = [];
    };
    for (const q of runs) {
      if (q.e - q.s >= 3 * H) { flush(); continue; }
      if (chain.length && q.s - chain.at(-1).e > 1.5 * H) flush();
      chain.push(q);
    }
    flush();
  }
  // Cable cores drawn dashed (a cable the supplier fits) still end on the box as leads.
  for (const l of [...lines, ...(g.primitives || []).filter(l => l.dashed)]) {
    const dx = Math.abs(l.a.x - l.b.x), dy = Math.abs(l.a.y - l.b.y), vertical = dx < dy, d = vertical ? dx : dy, n = vertical ? dy : dx;
    if ((!l.dashed && d <= tol) || d > Math.max(tol, 0.01 * n) || n < 1.5 * H) continue;
    const [p, q] = (vertical ? l.a.y < l.b.y : l.a.x < l.b.x) ? [l.a, l.b] : [l.b, l.a], A = vertical ? 'y' : 'x', C = vertical ? 'x' : 'y';
    segs.push({vertical, c: (p[C] + q[C]) / 2, cs: p[C], ce: q[C], s: p[A], e: q[A], dashed: !!l.dashed});
  }
  // Solid dots: small filled outlines, often drawn as several wedges, merged by overlap.
  const dots = [];
  for (const p of (g.paths || []).filter(p => p.filled && Math.max(p.w, p.h) < 0.5 * H)) {
    const hit = dots.find(d => p.x < d.x1 + 0.3 && p.x + p.w > d.x0 - 0.3 && p.y < d.y1 + 0.3 && p.y + p.h > d.y0 - 0.3);
    if (hit) { hit.x0 = Math.min(hit.x0, p.x); hit.y0 = Math.min(hit.y0, p.y); hit.x1 = Math.max(hit.x1, p.x + p.w); hit.y1 = Math.max(hit.y1, p.y + p.h); }
    else dots.push({x0: p.x, y0: p.y, x1: p.x + p.w, y1: p.y + p.h});
  }
  for (const d of dots) { d.x = (d.x0 + d.x1) / 2; d.y = (d.y0 + d.y1) / 2; d.size = Math.max(d.x1 - d.x0, d.y1 - d.y0); }
  dots.splice(0, dots.length, ...dots.filter(d => d.size > 0.15 * H && d.size < 0.7 * H));
  const plain = lines.filter(l => !l.filledEdge);
  const marks = cableMarks(lines, blocks, H, tol, tagLetter);
  // The cable mark a lead runs through between the outline and its far end, with a slash on this core.
  const cableAt = l => {
    if (!l.far) return null;
    const A = l.vertical ? 'y' : 'x', C = l.vertical ? 'x' : 'y', lo = Math.min(l[A], l.far[A]), hi = Math.max(l[A], l.far[A]);
    for (const m of marks) {
      if (m.across !== l.vertical || m.c <= lo + 0.3 * H || m.c >= hi + 0.3 * H || l[C] < m.s - 0.3 * H || l[C] > m.e + 0.3 * H) continue;
      const core = m.cores.find(q => Math.abs(q.at - l[C]) < 0.6 * H);
      if (core) return {mark: m, core};
    }
    return null;
  };
  const out = [];
  for (const r of sized) {
    const area = r.w * r.h;
    if (taken.some(t => overlapArea(t, r) > 0.2 * Math.min(area, Math.max(1, t.w * t.h)))) continue;
    // Another recognizer already put a terminal on this outline: the box is theirs.
    const onOutline = q => q.x > r.x - 1 && q.x < r.x + r.w + 1 && q.y > r.y - 1 && q.y < r.y + r.h + 1 && !(q.x > r.x + 1 && q.x < r.x + r.w - 1 && q.y > r.y + 1 && q.y < r.y + r.h - 1);
    if (claimed.some(onOutline)) continue;
    // A box that holds another drawn box of its own size class is an enclosure or a table, not one interface.
    if (rects.some(q => q !== r && q.w * q.h > 0.04 * area && q.w * q.h < 0.9 * area && inside({x: q.x + q.w / 2, y: q.y + q.h / 2}, r) &&
      !(Math.abs(q.x - r.x) < tol && Math.abs(q.w - r.w) < tol))) continue;  // a full-width header cell is part of the box
    const leads = [];
    let crossed = false;
    for (const run of segs) {
      const [A0, A1, C0, C1] = run.vertical ? [r.y, r.y + r.h, r.x, r.x + r.w] : [r.x, r.x + r.w, r.y, r.y + r.h];
      if (Math.max(run.cs, run.ce) <= C0 + tol || Math.min(run.cs, run.ce) >= C1 - tol) continue;
      if (run.s < A0 - snap && run.e > A1 + snap) { if (!run.dashed) { crossed = true; break; } continue; }  // a wire running straight through
      // The lead stops on the outline; a tick or a dot can carry its end a little way into the box.
      const reach = run.dashed ? Math.max(2 * tol, (run.gap || 0.8 * H) + tol) : 2 * tol;  // a dashed core may stop one dash gap short of the outline
      const fromLow = run.e >= A0 - reach && run.e <= A0 + snap && run.s < A0 - 1.5 * H, fromHigh = run.s <= A1 + reach && run.s >= A1 - snap && run.e > A1 + 1.5 * H;
      if (!fromLow && !fromHigh) continue;
      if (edgeOf(r, run)) continue;  // a neighbouring cell's edge, not a lead
      const side = run.vertical ? (fromLow ? 'top' : 'bottom') : (fromLow ? 'left' : 'right'), c = fromLow ? run.ce : run.cs;
      const at = run.vertical ? {x: c, y: fromLow ? A0 : A1} : {x: fromLow ? A0 : A1, y: c};
      const far = run.vertical ? {x: fromLow ? run.cs : run.ce, y: fromLow ? run.s : run.e} : {x: fromLow ? run.s : run.e, y: fromLow ? run.cs : run.ce};
      // The last dash of a dashed core also ends on the outline: the whole core is the lead.
      const same = leads.findIndex(l => Math.abs(l.x - at.x) < 2 * tol && Math.abs(l.y - at.y) < 2 * tol), lead = {...at, side, vertical: run.vertical, far, length: run.e - run.s};
      if (same < 0) leads.push(lead); else if (leads[same].length < lead.length) leads[same] = lead;
    }
    // A connection dot printed on the outline under a pin number is a pin too, even with no wire drawn to it here.
    for (const d of dots) for (const [side, vertical, edge, a0, a1, q] of [['top', true, r.y, r.x, r.x + r.w, d.x], ['bottom', true, r.y + r.h, r.x, r.x + r.w, d.x],
      ['left', false, r.x, r.y, r.y + r.h, d.y], ['right', false, r.x + r.w, r.y, r.y + r.h, d.y]]) {
      if (Math.abs((vertical ? d.y : d.x) - edge) > 0.5 * H || q <= a0 + tol || q >= a1 - tol) continue;
      const at = vertical ? {x: d.x, y: edge} : {x: edge, y: d.y};
      if (!leads.some(l => Math.hypot(l.x - at.x, l.y - at.y) < H)) leads.push({...at, side, vertical, dot: true});
    }
    // A caption is often exported as several pieces along one line: read each line of nearby text whole.
    const near = blocks.filter(b => String(b.text).trim() && (() => { const p = textAt(b);
      return inside(p, r) || (p.x > r.x - 2 * H && p.x < r.x + r.w + 2 * H && ((p.y > r.y + r.h && p.y - r.y - r.h < 4 * H) || (p.y < r.y && r.y - p.y < 4 * H))); })());
    const rows = [];
    for (const b of near.sort((u, v) => textAt(u).y - textAt(v).y)) { const row = rows.find(q => Math.abs(textAt(q[0]).y - textAt(b).y) < 0.5 * H); if (row) row.push(b); else rows.push([b]); }
    const captionText = rows.map(q => q.sort((u, v) => textAt(u).x - textAt(v).x).map(b => String(b.text).trim()).join('')).find(t => ENCODER.test(t));
    const caption = captionText ? {text: captionText} : null;
    const most = caption ? 12 : 10;
    if (crossed || !leads.length || leads.length > most) continue;
    // A box with a symbol drawn inside it (a heater element, a converter's diagonal, a motor circle) is that device, not an interface.
    const m = 0.3 * H, deep = {x: r.x + m, y: r.y + m, w: r.w - 2 * m, h: r.h - 2 * m};
    // A terminal table printed inside the box (a row of cells under the leads) is not a symbol.
    const grid = gridLines(g, r, tol, H);
    if ((g.paths || []).some(p => !grid.has(p) && !(p.filled && Math.max(p.w, p.h) < 0.7 * H) && p.x > deep.x && p.y > deep.y && p.x + p.w < deep.x + deep.w && p.y + p.h < deep.y + deep.h)) continue;
    // A short stroke off the outline that ends in a small glyph is an actuator or brake mark: a symbol again.
    if (leads.some(l => l.far && l.length < 3 * H && (() => {
      const at = plain.filter(q => [q.a, q.b].some(e => Math.hypot(e.x - l.far.x, e.y - l.far.y) < 2 * tol) && Math.hypot(q.a.x - q.b.x, q.a.y - q.b.y) < l.length - tol);
      return at.length && at.every(q => Math.hypot(q.a.x - q.b.x, q.a.y - q.b.y) < 0.8 * H);
    })())) continue;
    // Two leads straight through on opposite sides is a two-terminal symbol (coil, resistor, fuse), not an interface.
    if (leads.length === 2 && leads[0].vertical === leads[1].vertical && Math.abs(leads[0].vertical ? leads[0].x - leads[1].x : leads[0].y - leads[1].y) < 2 * tol && leads[0].side !== leads[1].side) continue;
    const texts = blocks.filter(b => String(b.text).trim() && inside(textAt(b), r)).map(b => ({b, t: String(b.text).trim(), p: textAt(b)}));
    // Pin labels: short text printed just inside the outline at the lead, or right beside the lead outside it.
    const usedText = new Set();
    for (const l of leads) {
      const along = l.vertical ? 'x' : 'y', across = l.vertical ? 'y' : 'x';
      const dirIn = l.side === 'top' || l.side === 'left' ? 1 : -1;
      const near = blocks.map(b => ({b, t: String(b.text).trim(), p: textAt(b)})).filter(({t, p}) => PIN.test(t) &&
        Math.abs(p[along] - l[along]) < 1.4 * H && (p[across] - l[across]) * dirIn > -2.5 * H && (p[across] - l[across]) * dirIn < 3 * H)
        .sort((u, v) => Math.hypot(u.p.x - l.x, u.p.y - l.y) - Math.hypot(v.p.x - l.x, v.p.y - l.y));
      const pick = near.find(n => !usedText.has(n.b));
      if (pick) { l.label = pick.t; usedText.add(pick.b); }
    }
    // A dot alone is only a pin when a pin number is printed at it.
    for (let i = leads.length - 1; i >= 0; i--) if (leads[i].dot && !leads[i].label) leads.splice(i, 1);
    if (!leads.some(l => !l.dot)) continue;
    // A pin number printed in the same row as the wired pins is a pin too, though nothing is drawn to it on this page.
    for (const side of ['top', 'bottom', 'left', 'right']) {
      const wired = leads.filter(l => l.side === side && /^\d+$/.test(l.label || ''));
      if (!wired.length) continue;
      const vertical = side === 'top' || side === 'bottom', along = vertical ? 'x' : 'y', across = vertical ? 'y' : 'x';
      const row = wired.map(l => [...usedText].find(b => String(b.text).trim() === l.label)).filter(Boolean).map(textAt);
      const level = row.reduce((a, q) => a + q[across], 0) / row.length, edge = vertical ? (side === 'top' ? r.y : r.y + r.h) : (side === 'left' ? r.x : r.x + r.w);
      for (const {b, t, p} of texts) {
        if (usedText.has(b) || !/^\d{1,3}$/.test(t) || Math.abs(p[across] - level) > 0.5 * H) continue;
        const at = vertical ? {x: p.x, y: edge} : {x: edge, y: p.y};
        if (leads.some(l => Math.abs(l[along] - at[along]) < H)) continue;
        leads.push({...at, side, vertical, label: t, printedOnly: true}); usedText.add(b);
      }
    }
    if (leads.length > most) continue;
    const channels = texts.filter(({t, b}) => CHANNEL.test(t) && !usedText.has(b));
    // The same channel name printed twice (header and pin) is still one channel.
    let channel = new Set(channels.map(c => c.t.toUpperCase())).size === 1 ? channels[0].t : null;
    // A one-lead box with no channel-style name still names its pin in the header row: a short code with a digit.
    // Two different channel names are ambiguous, and the header does not settle which one the lead is.
    if (!channel && !channels.length && leads.length === 1) {
      const head = texts.filter(({t, p, b}) => !usedText.has(b) && p.y < r.y + 0.35 * r.h && /\d/.test(t) && !/\d\s*-\s*\d/.test(t) && /^[A-Z0-9_\-][A-Z0-9_.\-\/]{0,7}$/i.test(t) && !/^\d+(?:[.,]\d+)?$/.test(t));
      if (head.length === 1) { channel = head[0].t; channels.push(head[0]); }
    }
    // The device tag sits against the outline, above or to the left (IEC 81346 drawings put it outside the frame).
    const dist = p => { const hw = (p.w || 0) / 2; return Math.hypot(Math.max(0, r.x - p.x - hw, p.x - hw - r.x - r.w), Math.max(0, r.y - p.y, p.y - r.y - r.h)); };
    const own = tags.filter(t => !channels.some(c => Math.hypot(c.p.x - t.x, c.p.y - t.y) < 1) && !sized.some(q => q !== r && inside(t, q)))
      .map(t => ({t, d: dist(t), inner: inside(t, r)})).filter(({t, d, inner}) => (inner ? !leads.some(l => l.label === t.code) : d < 2.5 * H && (t.y < r.y + 0.3 * r.h || t.x < r.x)))
      .sort((u, v) => u.d - v.d);
    const module = own.find(o => !o.inner)?.t.code || '', innerTag = own.find(o => o.inner)?.t.code || '';
    const description = texts.filter(({b}) => !usedText.has(b)).map(({t}) => t).join(' ');
    const ordered = [...leads].sort((u, v) => {
      const k = s => ({top: 0, right: 1, bottom: 2, left: 3})[s];
      return k(u.side) - k(v.side) || (u.vertical ? u.x - v.x : u.y - v.y);
    });
    // Leads that are all cores of marked cables: one boundary per cable, pins named by the printed core marks.
    const cabled = !channel && !innerTag && ordered.length > 1 ? ordered.map(cableAt) : [];
    if (cabled.length && cabled.every(Boolean) && (!module || new Set(cabled.map(q => q.mark)).size > 1)) {
      for (const m of new Set(cabled.map(q => q.mark))) {
        const mine = ordered.filter((l, i) => cabled[i].mark === m), cores = cabled.filter(q => q.mark === m).map(q => q.core.mark), n = mine.length;
        const kind = n === 2 ? 'fieldSignal2' : n === 3 ? 'fieldSignal3' : n === 5 ? 'fieldCable5' : n === 1 ? 'signalInterface1' : 'fieldDevice10', ids = PORTS[kind] || ['1'];
        const cablePorts = mine.map((l, i) => ({id: ids[i], label: cores[i] ? coreLabel(cores[i]) : '接线' + (i + 1), x: l.x, y: l.y}));
        out.push({type: kind, tag: m.tag + '外部接口', cable: m.tag, box: {...r}, maskBoxes: [{...r}], ports: cablePorts,
          ...(ids.length > n ? {hiddenPorts: ids.slice(n)} : {}), generic: true, displayName: '通用识别 · ' + kind,
          description: [description, '通用规则识别：方框的引线是电缆 ' + m.tag + ' 的芯线（电缆标记线上每芯一道斜杠），每芯一个端口，端口名取芯线标记；不推断方框内部，待核对'].filter(Boolean).join('；'),
          evidence: [{feature: 'generic_box_cable_cores', count: n}]});
      }
      continue;
    }
    let type, ports, hiddenPorts = [], tag, extra = {};
    if (ordered.length === 1 && channel) {
      const l = ordered[0], kind = PLC_IN.test(channel) ? 'plcDI' : PLC_OUT.test(channel) ? 'plcDO' : 'signalInterface1';
      type = kind;
      ports = [{id: kind === 'plcDI' ? 'I' : kind === 'plcDO' ? 'Q' : '1', label: l.label || channel, x: l.x, y: l.y}];
      hiddenPorts = kind === 'plcDI' ? ['M'] : kind === 'plcDO' ? ['P', 'M'] : [];
      tag = [module, channel].filter(Boolean).join('.');
      extra = {channel, ...(module ? {module} : {}), ...(l.label ? {pin: l.label} : {})};
    } else {
      const n = ordered.length, name = module || innerTag;
      type = caption && n >= 6 ? 'encoder12' : n === 1 ? 'signalInterface1' : n === 2 ? 'fieldSignal2' : n === 3 ? 'fieldSignal3' :
        n === 5 && channel ? 'signalChannel5' : n === 5 && /^W/.test(tagLetter(name) || '') ? 'fieldCable5' : 'fieldDevice10';
      // Printed pin numbers become the port ids when they fit the type's pins; otherwise pins count in reading order.
      const all = PORTS[type] || ['1'], printed = ordered.map(l => l.label), byPrint = printed.every(t => all.includes(t)) && new Set(printed).size === n && (type === 'encoder12' || printed.every(t => +t <= n));
      // An encoder pin, or a pin over a terminal table, keeps the signal name printed at it inside the box (A+, N−, GND, +24V, NC …).
      const fn = new Set(), signal = l => { if (type !== 'encoder12' && !grid.size) return '';
        const t = texts.filter(({b, t, p}) => !usedText.has(b) && !fn.has(b) && /^[+\-−]?[A-Z0-9]{1,4}[+\-−]?$/i.test(t) && !/^\d+$/.test(t) && Math.abs((l.vertical ? p.x - l.x : p.y - l.y)) < 1.2 * H)
          .sort((u, v) => Math.hypot(u.p.x - l.x, u.p.y - l.y) - Math.hypot(v.p.x - l.x, v.p.y - l.y))[0];
        if (t) fn.add(t.b); return t ? t.t : ''; };
      ports = ordered.map((l, i) => { const f = signal(l), base = l.label || '接线' + (i + 1); return {id: byPrint ? l.label : all[i], label: f ? base + ' · ' + f : base, x: l.x, y: l.y}; });
      hiddenPorts = all.filter(id => !ports.some(q => q.id === id));
      // A lone pin named by a code rather than a number (U1_1, SHD) names the interface.
      const pinName = n === 1 && ordered[0].label && !/^\d+$/.test(ordered[0].label) ? ordered[0].label : '';
      tag = channel ? [name, channel].filter(Boolean).join('.') : pinName && name ? name + '.' + pinName : name;
      if (!tag && type === 'encoder12') { tag = String(caption.text).trim() + '（临时）'; extra.temporaryTag = true; }
      if (channel) extra.channel = channel;
      if (module) extra.module = module;
    }
    if (!tag) { tag = '方框接口（临时）'; extra.temporaryTag = true; }
    // A one-lead box's text names the one signal on that lead; rules about the contact wired to it read it here.
    if (ordered.length === 1 && description) extra.boxText = description;
    out.push({type, tag, box: {...r}, maskBoxes: [{...r}], ports, ...(hiddenPorts.length ? {hiddenPorts} : {}), generic: true, ...extra,
      displayName: '通用识别 · ' + type,
      description: [description, type === 'encoder12' ? '通用规则识别：标着编码器的方框，每根引线一个针脚，保留印的信号名；NC 各自独立，不模拟编码器内部和脉冲，待核对' : '通用规则识别：方框加止于边框的引线，每根引线一个端口；不推断方框内部，待核对'].filter(Boolean).join('；'),
      evidence: [{feature: 'generic_box_leads' + (channel ? '_channel' : '') + (ordered.every(l => l.label) ? '_pins' : ''), count: ordered.length}]});
  }
  const words = blocks.map(b => ({b, t: String(b.text).trim(), p: textAt(b)})).filter(w => w.t);
  const blocked = (r, ignore = new Set()) => taken.concat(out.flatMap(d => d.maskBoxes || [d.box])).some(t => !ignore.has(t) && overlapArea(t, r) > 0.2 * Math.min(r.w * r.h, Math.max(1, t.w * t.h))) ||
    claimed.some(q => q.x > r.x - 1 && q.x < r.x + r.w + 1 && q.y > r.y - 1 && q.y < r.y + r.h + 1 && !(q.x > r.x + 1 && q.x < r.x + r.w - 1 && q.y > r.y + 1 && q.y < r.y + r.h - 1));
  // Two-signal proximity sensors (IEC 60947-5-2): a small box with + and − printed in it and a switch contact drawn in
  // it, four leads leaving the outline with the pin numbers 1–4 printed at them. The simulator's sensor takes its supply
  // on pins 1 (+) and 4 (−), so only that pinout is read; a sensor printed another way stays unread.
  for (const r of rects) {
    // A switch already read from the same box (a B tag and a blade) gives way: the printed + − and pins say more.
    const own = new Set(generic.flatMap(d => d.maskBoxes || [d.box]).filter(t => t.x >= r.x - tol && t.y >= r.y - tol && t.x + t.w <= r.x + r.w + tol && t.y + t.h <= r.y + r.h + tol));
    if (Math.min(r.w, r.h) < 1.5 * H || Math.max(r.w, r.h) > 8 * H || blocked(r, own)) continue;
    const plus = words.filter(w => w.t === '+' && inside(w.p, r)), minus = words.filter(w => /^[\-−–]$/.test(w.t) && inside(w.p, r));
    if (plus.length !== 1 || minus.length !== 1) continue;
    if (!plain.some(l => inside(l.a, r) && inside(l.b, r) && Math.abs(l.a.x - l.b.x) > tol && Math.abs(l.a.y - l.b.y) > tol)) continue;  // the contact's blade
    const pins = [];
    for (const l of plain) {
      const vertical = Math.abs(l.a.x - l.b.x) < tol;
      if (vertical === Math.abs(l.a.y - l.b.y) < tol) continue;
      for (const [e, o] of [[l.a, l.b], [l.b, l.a]]) {
        const A = vertical ? 'y' : 'x', C = vertical ? 'x' : 'y', edges = vertical ? [r.y, r.y + r.h] : [r.x, r.x + r.w], span = vertical ? [r.x, r.x + r.w] : [r.y, r.y + r.h];
        const k = edges.findIndex(v => Math.abs(e[A] - v) < 0.8), out_ = k === 0 ? edges[0] - o[A] : o[A] - edges[1];
        if (k < 0 || out_ < 0.3 * H || e[C] < span[0] + tol || e[C] > span[1] - tol) continue;
        const at = vertical ? {x: e.x, y: edges[k]} : {x: edges[k], y: e.y};
        if (!pins.some(q => Math.hypot(q.x - at.x, q.y - at.y) < 0.5 * H)) pins.push(at);
      }
    }
    if (pins.length !== 4) continue;
    const used = new Set();
    for (const q of pins) {
      const w = words.filter(w => !used.has(w.b) && /^[1-4]$/.test(w.t) && !inside(w.p, r) && Math.hypot(w.p.x - q.x, w.p.y - q.y) < 2 * H)
        .sort((u, v) => Math.hypot(u.p.x - q.x, u.p.y - q.y) - Math.hypot(v.p.x - q.x, v.p.y - q.y))[0];
      if (w) { used.add(w.b); q.id = w.t; }
    }
    if (new Set(pins.map(q => q.id).filter(Boolean)).size !== 4) continue;
    const nearestPin = w => [...pins].sort((u, v) => Math.hypot(u.x - w.p.x, u.y - w.p.y) - Math.hypot(v.x - w.p.x, v.y - w.p.y))[0].id;
    if (nearestPin(plus[0]) !== '1' || nearestPin(minus[0]) !== '4') continue;
    const dist = t => Math.hypot(Math.max(0, r.x - t.x, t.x - r.x - r.w), Math.max(0, r.y - t.y, t.y - r.y - r.h));
    const tag = tags.filter(t => tagLetter(t.code) === 'B' && dist(t) < 3 * H).sort((u, v) => dist(u) - dist(v))[0]?.code || '';
    const caption = words.filter(w => !used.has(w.b) && !inside(w.p, r) && /[一-鿿]|sensor|proximity/i.test(w.t) && dist(w.p) < 4 * H).map(w => w.t)[0] || '';
    const label = {'1': '1 +', '4': '4 −', '2': '2 信号1', '3': '3 信号2'};
    out.push({type: 'proximity4Boundary', tag: tag || (caption ? caption + '（临时）' : '接近开关（临时）'), ...(tag ? {} : {temporaryTag: true}), box: {...r}, maskBoxes: [{...r}], absorbs: true,
      ports: ['1', '4', '2', '3'].map(id => { const q = pins.find(p => p.id === id); return {id, label: label[id], x: q.x, y: q.y}; }), generic: true,
      displayName: '通用识别 · 双信号接近开关',
      description: [caption, '通用规则识别：小方框里印 + 和 −、画着开关触点，四根引线印针脚 1–4（1 为 +、4 为 −）；2、3 为两路信号，输出方式待核对'].filter(Boolean).join('；'),
      evidence: [{feature: 'generic_box_plus_minus_contact_pins_1_4', count: 4}]});
  }
  // A box whose printed terminal names are exactly the terminals of one simulator type is that type, whatever is drawn
  // inside it (a safety relay's A1, A2, T1, IN1 … 13, 14, 41, 42). A lead may stop on the outline or run on inside it to
  // the drawn contact; contacts this scan already read inside the box are the box's own and are dropped by the caller.
  for (const r of rects) {
    if (Math.min(r.w, r.h) < 4 * H || r.w > 120 * H || r.h > 60 * H) continue;
    const own = new Set(generic.flatMap(d => d.maskBoxes || [d.box]).filter(t => t.x >= r.x - tol && t.y >= r.y - tol && t.x + t.w <= r.x + r.w + tol && t.y + t.h <= r.y + r.h + tol));
    if (blocked(r, own)) continue;
    const leads = [];
    for (const run of segs) {
      const [A0, A1, C0, C1] = run.vertical ? [r.y, r.y + r.h, r.x, r.x + r.w] : [r.x, r.x + r.w, r.y, r.y + r.h];
      const c = (run.cs + run.ce) / 2;
      if (c <= C0 + tol || c >= C1 - tol) continue;
      const fromLow = run.s < A0 - 1.5 * H && run.e >= A0 - 2 * tol && run.e < A1 - snap, fromHigh = run.e > A1 + 1.5 * H && run.s <= A1 + 2 * tol && run.s > A0 + snap;
      if (!fromLow && !fromHigh) continue;
      const at = run.vertical ? {x: c, y: fromLow ? A0 : A1} : {x: fromLow ? A0 : A1, y: c};
      if (!leads.some(l => Math.hypot(l.x - at.x, l.y - at.y) < 0.5 * H)) leads.push({...at, vertical: run.vertical, inward: fromLow ? 1 : -1});
    }
    if (leads.length < 6 || leads.length > 40) continue;
    // Terminal names sit just inside the outline beside their lead, often off to one side of a contact drawn on it;
    // the closest pairs are matched first so a name is never taken by the neighbouring lead.
    const pairs = [];
    for (const l of leads) {
      const A = l.vertical ? 'y' : 'x', C = l.vertical ? 'x' : 'y';
      for (const w of words) {
        if (!inside(w.p, r) || !/^[A-Z0-9][A-Z0-9 \/+\-]{0,6}$/i.test(w.t)) continue;
        const along = (w.p[A] - l[A]) * l.inward, across = Math.abs(w.p[C] - l[C]);
        if (along > 0 && along < 2.5 * H && across < 2.2 * H) pairs.push({l, w, d: Math.hypot(along, across)});
      }
    }
    const used = new Set();
    for (const {l, w} of pairs.sort((u, v) => u.d - v.d)) if (!l.label && !used.has(w.b)) { used.add(w.b); l.label = w.t; }
    if (leads.some(l => !l.label)) continue;
    const keys = leads.map(l => termKey(l.label));
    if (new Set(keys).size !== keys.length) continue;
    const fits = NAMED_TYPES.filter(t => t.ids.length === keys.length && t.ids.every(id => keys.includes(termKey(id))));
    if (fits.length !== 1) continue;
    const {type, prefix, ids} = fits[0], def = defs[type];
    const dist = t => Math.hypot(Math.max(0, r.x - t.x, t.x - r.x - r.w), Math.max(0, r.y - t.y, t.y - r.y - r.h));
    const tag = tags.filter(t => !inside(t, r) && dist(t) < 2.5 * H).sort((u, v) => (tagLetter(v.code) === prefix) - (tagLetter(u.code) === prefix) || dist(u) - dist(v))[0]?.code || '';
    out.push({type, tag: tag || def.name + '（临时）', ...(tag ? {} : {temporaryTag: true}), box: {...r}, maskBoxes: [{...r}], absorbs: true, generic: true,
      ports: ids.map(id => { const l = leads.find(q => termKey(q.label) === termKey(id)); return {id, label: l.label, x: l.x, y: l.y}; }),
      displayName: '通用识别 · ' + def.name,
      description: '通用规则识别：方框各引线处印的端子名正好是“' + def.name + '”的全部端子，按这个类型认；框里画的内部接线不另读，待核对',
      evidence: [{feature: 'generic_box_terminal_names_match_type', count: ids.length}]});
  }
  return out;
}

// Straight axis strokes inside a box that form a table: a rail is a line with three or more perpendicular strokes ending
// on it, and every stroke joined to a rail end to line belongs to the same table.
function gridLines(g, r, tol, H) {
  const straight = (g.paths || []).filter(p => !p.filled && (p.w < tol || p.h < tol) && Math.max(p.w, p.h) >= 0.5 * H &&
    p.x > r.x - tol && p.y > r.y - tol && p.x + p.w < r.x + r.w + tol && p.y + p.h < r.y + r.h + tol);
  const horiz = p => p.h < tol, onLine = (pt, l) => horiz(l) ? Math.abs(pt.y - l.y) < tol && pt.x > l.x - tol && pt.x < l.x + l.w + tol
    : Math.abs(pt.x - l.x) < tol && pt.y > l.y - tol && pt.y < l.y + l.h + tol;
  const ends = p => horiz(p) ? [{x: p.x, y: p.y}, {x: p.x + p.w, y: p.y}] : [{x: p.x, y: p.y}, {x: p.x, y: p.y + p.h}];
  const rails = straight.filter(l => straight.filter(q => horiz(q) !== horiz(l) && ends(q).some(e => onLine(e, l))).length >= 3);
  if (!rails.length) return new Set();
  // Every stroke joined to a rail through strokes that end on one another belongs to the same table.
  const set = new Set(rails);
  for (let grew = true; grew;) {
    grew = false;
    for (const q of straight) if (!set.has(q) && [...set].some(l => ends(q).some(e => onLine(e, l)) || ends(l).some(e => onLine(e, q)))) { set.add(q); grew = true; }
  }
  return set;
}
