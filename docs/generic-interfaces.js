// Boundary marks drawn as IEC 60617 / IEC 60417 / GB/T 4728 symbols that no wire gap or box frames:
//   - earth (IEC 60417-5017): three centred bars, each shorter than the one before, with a lead meeting the middle of the
//     longest. Printed "PE" beside it makes it the protective conductor; without it the mark is still an earth point.
//   - unwired PE terminal: a small terminal circle with "PE" printed at it and no conductor touching it.
//   - socket outlet (IEC 60617 S00031): per core a dome (half circle) with the core's wire ending at its crown and
//     nothing beyond it. Five cores side by side printed L1, L2, L3, N, PE make a three-phase five-wire equipment socket.
//   - panel socket: three such domes printed L, N, PE inside a drawn frame the cores enter through, with one more lead
//     entering the same edge and ending in a small separate box inside the frame (a data or service connector), make a
//     maintenance panel with ports L, N, PE and the connector. Three L/N/PE domes alone are not read.
// Only what is drawn is read: no rating, voltage or internal circuit is inferred. Every result is a candidate.

import {drawnRects} from './generic-boxes.js?v=public-generic-symbols-v2';

const lo = (l, k) => Math.min(l.a[k], l.b[k]), hi = (l, k) => Math.max(l.a[k], l.b[k]);
const len = l => Math.hypot(l.a.x - l.b.x, l.a.y - l.b.y);
const textAt = b => b.center || {x: b.x + (b.w || 0) / 2, y: b.y - (b.h || 0) / 2};
const dist = (q, r) => Math.hypot(Math.max(0, r.x - q.x, q.x - r.x - r.w), Math.max(0, r.y - q.y, q.y - r.y - r.h));
const overlapArea = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
const union = boxes => {
  const x = Math.min(...boxes.map(b => b.x)), y = Math.min(...boxes.map(b => b.y));
  return {x, y, w: Math.max(...boxes.map(b => b.x + b.w)) - x, h: Math.max(...boxes.map(b => b.y + b.h)) - y};
};
const nearestText = (blocks, q, re, reach, used = new Set()) => blocks.map(b => ({b, t: String(b.text).trim(), p: textAt(b)}))
  .filter(({b, t, p}) => !used.has(b) && re.test(t) && Math.hypot(p.x - q.x, p.y - q.y) < reach)
  .sort((u, v) => Math.hypot(u.p.x - q.x, u.p.y - q.y) - Math.hypot(v.p.x - q.x, v.p.y - q.y))[0];

export function recognizeBoundaryMarks({g, lines, blocks, tags, taken, existing = [], circles = [], H, tol, tagLetter}) {
  const straight = lines.filter(l => !l.dashed && !l.filledEdge && len(l) >= 0.15 * H);
  const out = [];
  const free = box => !taken.concat(out.flatMap(d => d.maskBoxes || [d.box])).some(t => overlapArea(t, box) > 0.2 * Math.max(0.01, Math.min(box.w * box.h, Math.max(1, t.w * t.h))) ||
    (box.w * box.h < 1 && box.x + box.w / 2 > t.x && box.x + box.w / 2 < t.x + t.w && box.y + box.h / 2 > t.y && box.y + box.h / 2 < t.y + t.h));
  const portTaken = q => existing.concat(out).some(d => (d.ports || []).some(p => Math.hypot(p.x - q.x, p.y - q.y) < 0.3 * H));
  const ctx = {g, straight, blocks, tags, H, tol, tagLetter, free, portTaken, circles};
  out.push(...earthMarks(ctx));
  out.push(...unwiredPE(ctx));
  out.push(...socketRows(ctx));
  return out;
}

function earthMarks({straight, blocks, H, tol, free, portTaken}) {
  // A bar may be exported as two halves drawn out from its middle: join collinear pieces that meet.
  const pieces = straight.filter(l => Math.abs(l.a.y - l.b.y) < tol).map(l => ({ls: [l], x0: lo(l, 'x'), x1: hi(l, 'x'), y: (l.a.y + l.b.y) / 2}))
    .sort((u, v) => u.y - v.y || u.x0 - v.x0);
  const joined = [];
  for (const p of pieces) {
    const j = joined.find(b => Math.abs(b.y - p.y) < tol && p.x0 <= b.x1 + 0.1 && p.x1 >= b.x0 - 0.1);
    if (j) { j.x0 = Math.min(j.x0, p.x0); j.x1 = Math.max(j.x1, p.x1); j.ls.push(...p.ls); } else joined.push(p);
  }
  const bars = joined.map(b => ({...b, w: b.x1 - b.x0, cx: (b.x0 + b.x1) / 2}));
  const vert = straight.filter(l => Math.abs(l.a.x - l.b.x) < tol);
  const out = [];
  for (const top of bars) {
    if (top.w < 0.8 * H || top.w > 6 * H) continue;
    for (const dir of [1, -1]) {
      // The lead ends on the middle of the longest bar and comes from the side away from the shorter ones.
      const stem = vert.find(l => Math.abs(l.a.x - top.cx) < 0.12 * top.w && Math.abs((dir > 0 ? hi(l, 'y') : lo(l, 'y')) - top.y) < 0.2 * H &&
        hi(l, 'y') - lo(l, 'y') >= 0.5 * H);
      if (!stem) continue;
      const centred = bars.filter(b => b !== top && Math.abs(b.cx - top.cx) < 0.13 * top.w + 0.15);
      const step = (from, max) => centred.find(b => { const gap = (b.y - from.y) * dir;
        return b.w < max && gap >= 0.075 * top.w && gap <= 0.38 * top.w; });
      const mid = step(top, 0.81 * top.w);
      if (!mid || mid.w < 0.41 * top.w) continue;
      const last = step(mid, Math.min(0.45 * top.w, 0.79 * mid.w));
      if (!last) continue;
      const y0 = Math.min(top.y, last.y), y1 = Math.max(top.y, last.y);
      const box = {x: top.x0 - 0.1 * H, y: y0 - 0.1 * H, w: top.w + 0.2 * H, h: y1 - y0 + 0.2 * H};
      // Nothing else runs through the bars: three short centred bars inside a larger drawing are not an earth mark.
      if (straight.some(l => l !== stem && ![top, mid, last].some(b => b.ls.includes(l)) && lo(l, 'x') < box.x + box.w && hi(l, 'x') > box.x &&
        lo(l, 'y') < box.y + box.h && hi(l, 'y') > box.y)) continue;
      const port = {x: (stem.a.x + stem.b.x) / 2, y: top.y};
      if (!free(box) || portTaken(port)) continue;
      const pe = nearestText(blocks, {x: top.cx, y: (y0 + y1) / 2}, /^PE$/i, 3.5 * H);
      out.push({type: 'pe', tag: pe ? 'PE' : '接地（临时）', ...(pe ? {} : {temporaryTag: true}), box, maskBoxes: [box], generic: true,
        ports: [{id: 'PE', label: 'PE', ...port}],
        displayName: '通用识别 · 保护接地端',
        description: pe ? '通用规则识别：三道依次变短的居中横线、引线接在最长一道中点（IEC 60417-5017 接地符号），旁印 PE；作为本页独立接地端点；待核对'
          : '通用规则识别：三道依次变短的居中横线、引线接在最长一道中点（IEC 60417-5017 接地符号），没有印 PE；作为本页独立接地端点；待核对',
        evidence: [{feature: 'generic_earth_three_descending_bars' + (pe ? '_pe_label' : ''), count: 3}]});
      break;
    }
  }
  return out;
}

// A circle drawn with a thick pen may be exported as a filled ring: an outer and an inner outline around one centre.
function ringShapes(g, H) {
  const out = [];
  for (const p of g.paths || []) {
    if (!p.filled || p.w < 0.8 * H || p.w > 3 * H || Math.abs(p.w - p.h) > 0.15 * p.w) continue;
    const pts = (p.commands || []).filter(c => c.length >= 3 && typeof c[1] === 'number').map(c => ({x: c.at(-2), y: c.at(-1)}));
    if (pts.length < 12) continue;
    const cx = p.x + p.w / 2, cy = p.y + p.h / 2, R = (p.w + p.h) / 4, d = pts.map(q => Math.hypot(q.x - cx, q.y - cy));
    if (d.some(v => v > 1.08 * R || v < 0.6 * R) || !d.some(v => v < 0.93 * R) || !d.some(v => v > 0.97 * R)) continue;
    out.push({x: p.x, y: p.y, w: p.w, h: p.h});
  }
  return out;
}

function unwiredPE({g, straight, blocks, circles, H, tol, free, portTaken}) {
  const out = [];
  for (const s of circles.concat(ringShapes(g, H).filter(r => !circles.some(c => Math.abs(c.x - r.x) < 0.5 && Math.abs(c.y - r.y) < 0.5)))) {
    const d = Math.max(s.w, s.h);
    if (d < 0.8 * H || d > 3 * H || Math.abs(s.w - s.h) > 0.2 * d) continue;
    const c = {x: s.x + s.w / 2, y: s.y + s.h / 2}, R = d / 2;
    const pe = nearestText(blocks, c, /^PE$/i, R + 2.5 * H);
    if (!pe) continue;
    // No conductor ends at the ring or passes through it.
    const touch = straight.some(l => [l.a, l.b].some(e => Math.abs(Math.hypot(e.x - c.x, e.y - c.y) - R) < 0.4 * H || Math.hypot(e.x - c.x, e.y - c.y) < R) ||
      (Math.abs(l.a.y - l.b.y) < tol && Math.abs(l.a.y - c.y) < R && lo(l, 'x') < c.x && hi(l, 'x') > c.x) ||
      (Math.abs(l.a.x - l.b.x) < tol && Math.abs(l.a.x - c.x) < R && lo(l, 'y') < c.y && hi(l, 'y') > c.y));
    if (touch) continue;
    const box = {x: s.x, y: s.y, w: s.w, h: s.h};
    if (!free(box) || portTaken(c)) continue;
    out.push({type: 'pe', tag: 'PE·未接线端子（临时）', temporaryTag: true, unconnectedTerminal: true, box, maskBoxes: [box], generic: true,
      ports: [{id: 'PE', label: 'PE', ...c}], displayName: '通用识别 · 未接线PE端子',
      description: '通用规则识别：旁印 PE、没有导线接入的端子圆；保留为未接线的保护接地端子；待核对',
      evidence: [{feature: 'generic_unwired_terminal_circle_pe_label', count: 2}]});
  }
  return out;
}

function socketRows({g, straight, blocks, tags, H, tol, tagLetter, free}) {
  const paths = g.paths || [];
  const cores = [];
  for (const l of straight) {
    const vertical = Math.abs(l.a.x - l.b.x) < tol, horizontal = Math.abs(l.a.y - l.b.y) < tol;
    if (vertical === horizontal || len(l) < 0.8 * H) continue;
    const A = vertical ? 'y' : 'x', C = vertical ? 'x' : 'y', c = (l.a[C] + l.b[C]) / 2;
    for (const dir of [1, -1]) {
      // The wire ends at the dome's crown; the dome opens away from the wire.
      const end = dir > 0 ? hi(l, A) : lo(l, A);
      const parts = paths.filter(p => Math.max(p.w, p.h) <= 2.6 * H && (vertical ? p.x > c - 1.4 * H && p.x + p.w < c + 1.4 * H : p.y > c - 1.4 * H && p.y + p.h < c + 1.4 * H) &&
        (dir > 0 ? p[A] >= end - 0.5 && p[A] < end + 1.5 * H : p[A] + (vertical ? p.h : p.w) <= end + 0.5 && p[A] + (vertical ? p.h : p.w) > end - 1.5 * H) &&
        !(vertical ? p.w < tol : p.h < tol));
      // The dome is a curve, or a filled outline of many short straight pieces (how some drawing tools export an arc).
      if (!parts.some(p => (p.commands || []).some(q => q[0] === 'C' || q[0] === 'Q') || p.filled && (p.commands || []).length >= 8) && parts.length < 3) continue;
      const dome = union(parts), span = vertical ? dome.w : dome.h, depth = vertical ? dome.h : dome.w;
      const mid = dome[C] + span / 2, crown = dir > 0 ? dome[A] : dome[A] + depth, foot = dir > 0 ? dome[A] + depth : dome[A];
      if (span < 0.8 * H || span > 2.6 * H || depth < 0.35 * span || depth > 0.65 * span || Math.abs(mid - c) > 0.2 * H || Math.abs(crown - end) > 0.4) continue;
      // Nothing inside the dome or beyond its foot on the core: a pin or a wire there makes it a plug-in connector or a passing line.
      if (straight.some(q => q !== l && (vertical ? Math.abs(q.a.x - q.b.x) < tol : Math.abs(q.a.y - q.b.y) < tol) && Math.abs((q.a[C] + q.b[C]) / 2 - c) < 0.2 * H &&
        (dir > 0 ? hi(q, A) > crown + 0.2 && lo(q, A) < foot + 1.5 * H : lo(q, A) < crown - 0.2 && hi(q, A) > foot - 1.5 * H))) continue;
      const at = vertical ? {x: c, y: end} : {x: end, y: c};
      cores.push({vertical, dir, c, crown, at, l, box: union([dome, {...at, w: 0, h: 0}])});
      break;
    }
  }
  const out = [], done = new Set();
  for (const core of cores.sort((u, v) => u.c - v.c)) {
    if (done.has(core)) continue;
    const group = [core];
    for (const o of cores) if (o !== core && !done.has(o) && o.vertical === core.vertical && o.dir === core.dir && Math.abs(o.crown - core.crown) < 0.3 * H &&
      o.c > group.at(-1).c && o.c - group.at(-1).c < 5 * H) group.push(o);
    group.forEach(o => done.add(o));
    if (group.length === 3) { const panel = panelSocket(group, {g, straight, blocks, tags, H, tol, tagLetter, free}); if (panel) out.push(panel); continue; }
    if (group.length !== 5) continue;
    const used = new Set(), labels = group.map(o => { const t = nearestText(blocks, o.at, /^(?:L[123]|N|PE)$/, 2.5 * H, used); if (t) used.add(t.b); return t?.t || ''; });
    const want = ['L1', 'L2', 'L3', 'N', 'PE'];
    if ([...labels].sort().join() !== [...want].sort().join()) continue;
    const box = union(group.map(o => o.box));
    if (!free(box)) continue;
    const tag = tags.filter(t => /^[UXA]$/.test(tagLetter(t.code) || '') && dist(t, box) < 4 * H).sort((u, v) => dist(u, box) - dist(v, box))[0]?.code || '';
    out.push({type: 'powerInterface5', tag: tag || '三相五线插座（临时）', ...(tag ? {} : {temporaryTag: true}), box, maskBoxes: [box], generic: true,
      ports: group.map((o, i) => ({id: labels[i], label: labels[i], ...o.at})).sort((u, v) => want.indexOf(u.id) - want.indexOf(v.id)),
      displayName: '通用识别 · 三相五线设备接口',
      description: '通用规则识别：五个并排的插座半圆（IEC 60617 插座），导线止于圆顶，旁印 L1、L2、L3、N、PE；只保留五个独立端口；待核对',
      evidence: [{feature: 'generic_socket_domes_five_wire_labels', count: 5}]});
  }
  return out;
}

// Three L/N/PE socket domes inside a drawn frame, plus one lead into a small connector box in the same frame.
function panelSocket(group, {g, straight, blocks, tags, H, tol, tagLetter, free}) {
  const used = new Set(), labels = group.map(o => { const t = nearestText(blocks, o.at, /^(?:L|N|PE)$/, 2.5 * H, used); if (t) used.add(t.b); return t?.t || ''; });
  if ([...labels].sort().join() !== 'L,N,PE') return null;
  const {vertical, dir} = group[0], A = vertical ? 'y' : 'x', C = vertical ? 'x' : 'y', size = r => vertical ? r.h : r.w, side = r => vertical ? r.w : r.h;
  const domes = union(group.map(o => o.box)), rects = drawnRects(g, tol);
  const holds = (r, b) => b.x >= r.x - tol && b.y >= r.y - tol && b.x + b.w <= r.x + r.w + tol && b.y + b.h <= r.y + r.h + tol;
  // The frame edge the cores come in through, crossed by every core between its far end and its dome.
  const edge = r => dir > 0 ? r[A] : r[A] + size(r);
  const crossed = (l, r) => dir > 0 ? lo(l, A) < edge(r) - 0.3 * H && hi(l, A) > edge(r) + 0.3 * H : hi(l, A) > edge(r) + 0.3 * H && lo(l, A) < edge(r) - 0.3 * H;
  // The socket insert may have its own outline inside the frame: the frame is the smallest outline that also takes the
  // one connector lead.
  const leadsInto = frame => {
    const boxes = rects.filter(q => q !== frame && holds(frame, q) && overlapArea(q, domes) === 0);
    return straight.filter(l => (vertical ? Math.abs(l.a.x - l.b.x) < tol : Math.abs(l.a.y - l.b.y) < tol) && !group.some(o => o.l === l) && crossed(l, frame)).map(l => {
      const c = (l.a[C] + l.b[C]) / 2, end = dir > 0 ? hi(l, A) : lo(l, A), at = vertical ? {x: c, y: end} : {x: end, y: c};
      return {l, c, box: boxes.find(q => at.x > q.x - tol && at.x < q.x + q.w + tol && at.y > q.y - tol && at.y < q.y + q.h + tol)};
    }).filter(d => d.box && d.c > frame[C] && d.c < frame[C] + side(frame));
  };
  const frame = rects.filter(r => holds(r, domes) && side(r) < 30 * H && group.every(o => crossed(o.l, r))).sort((u, v) => u.w * u.h - v.w * v.h)
    .find(r => leadsInto(r).length > 0);
  if (!frame || !free(frame)) return null;
  const data = leadsInto(frame);
  if (data.length !== 1) return null;
  const portAt = c => vertical ? {x: c, y: edge(frame)} : {x: edge(frame), y: c};
  const box = {...frame};
  const tag = tags.filter(t => /^[UXA]$/.test(tagLetter(t.code) || '') && dist(t, box) < 4 * H).sort((u, v) => dist(u, box) - dist(v, box))[0]?.code || '';
  const want = ['L', 'N', 'PE'];
  return {type: 'maintenancePanel', tag: tag || '维护面板（临时）', ...(tag ? {} : {temporaryTag: true}), box, maskBoxes: [box], generic: true,
    ports: [...group.map((o, i) => ({id: labels[i], label: labels[i], ...portAt(o.c)})).sort((u, v) => want.indexOf(u.id) - want.indexOf(v.id)),
      {id: 'DATA', label: '独立接口', ...portAt(data[0].c)}],
    displayName: '通用识别 · 维护面板（电源与独立接口）',
    description: '通用规则识别：方框里三个插座半圆旁印 L、N、PE，另一根引线接进框内的小方框（独立接口）；端口在引线进框处，不推断接口针脚；待核对',
    evidence: [{feature: 'generic_socket_domes_L_N_PE_with_connector_in_frame', count: 4}]};
}
