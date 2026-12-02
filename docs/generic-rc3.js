// Three-phase RC snubber in delta: three series RC branches (a resistor box and a capacitor's two plates on one axis)
// joined end to end into a triangle, the three corners its terminals (IEC 60617 S00555 resistor and S00567 capacitor,
// drawn at any angle). The branches' axes meet at the corners; leads run from each branch to both corners it joins.
// The corners become X1 / X2 / X3, left to right.
// A star: three RC branches whose axes meet at one centre, each branch between the centre and its own outer lead; the
// inner leads join at the centre. The outer ends become X1 / X2 / X3, left to right, and a lead leaving the centre on its
// own (the star point brought out) becomes N. Values, voltage ratings and transients are not read; every result is a
// candidate for review.
const sub = (a, b) => ({x: a.x - b.x, y: a.y - b.y}), dot = (a, b) => a.x * b.x + a.y * b.y, len = a => Math.hypot(a.x, a.y);
const dist = (a, b) => len(sub(a, b)), mid = l => ({x: (l.a.x + l.b.x) / 2, y: (l.a.y + l.b.y) / 2}), seg = l => len(sub(l.b, l.a));
const unit = v => { const n = len(v); return {x: v.x / n, y: v.y / n}; };
const parallel = (u, v) => Math.abs(u.x * v.y - u.y * v.x) < 0.06;

// RC branches: two equal parallel plates close together, and a box (two long sides along the plates' normal, closed by two
// short sides) on the same axis a little beyond them.
export function rcBranches(lines) {
  const short = lines.filter(l => seg(l) > 1), out = [];
  for (let i = 0; i < short.length; i++) for (let j = i + 1; j < short.length; j++) {
    const p = short[i], q = short[j], lp = seg(p), lq = seg(q), dir = unit(sub(p.b, p.a));
    if (Math.abs(lp - lq) > 0.1 * Math.max(lp, lq) || !parallel(dir, unit(sub(q.b, q.a)))) continue;
    const l = (lp + lq) / 2, u = {x: -dir.y, y: dir.x}, d = sub(mid(q), mid(p));
    const across = dot(d, u), along = dot(d, dir);
    if (Math.abs(across) < 0.1 * l || Math.abs(across) > 0.6 * l || Math.abs(along) > 0.15 * l) continue;
    const centre = {x: (mid(p).x + mid(q).x) / 2, y: (mid(p).y + mid(q).y) / 2};
    // The resistor's long sides: parallel to the axis, either side of it at the same distance, side by side.
    const sides = short.filter(s => s !== p && s !== q && parallel(unit(sub(s.b, s.a)), u) && seg(s) > 0.5 * l && seg(s) < 3 * l)
      .map(s => ({s, off: dot(sub(mid(s), centre), dir), at: dot(sub(mid(s), centre), u)}));
    let box = null;
    for (const a of sides) for (const b of sides) {
      if (a === b || a.off >= 0 || b.off <= 0 || box) continue;
      const w = b.off - a.off, L = (seg(a.s) + seg(b.s)) / 2;
      if (w < 0.2 * l || w > l || L < 1.5 * w || Math.abs(a.off + b.off) > 0.15 * l || Math.abs(seg(a.s) - seg(b.s)) > 0.1 * L || Math.abs(a.at - b.at) > 0.1 * L) continue;
      const gap = Math.abs(a.at) - L / 2 - Math.abs(across) / 2;
      if (gap < -0.05 * l || gap > 3 * l) continue;
      // Both short sides close the box.
      const ends = [a.s.a, a.s.b], closes = e => short.some(s => s !== a.s && s !== b.s && [s.a, s.b].some(x => dist(x, e) < 0.15 * l) &&
        [s.a, s.b].some(x => Math.abs(dot(sub(x, e), dir) - w) < 0.15 * l && Math.abs(dot(sub(x, e), u)) < 0.15 * l));
      if (!ends.every(closes)) continue;
      box = {a: a.s, b: b.s, at: a.at, L, w};
    }
    if (!box) continue;
    // Extent along the axis, both ways from the plates' centre.
    const tips = [Math.abs(across) / 2, Math.abs(box.at) + box.L / 2];
    const lo = box.at < 0 ? -tips[1] : -tips[0], hi = box.at < 0 ? tips[0] : tips[1];
    out.push({centre, u, l, lo, hi, glyph: [p, q, box.a, box.b]});
  }
  return out;
}

// Where two branch axes meet, and how far along each from its centre.
function meet(b1, b2) {
  const den = b1.u.x * b2.u.y - b1.u.y * b2.u.x;
  if (Math.abs(den) < 0.2) return null;
  const d = sub(b2.centre, b1.centre), t1 = (d.x * b2.u.y - d.y * b2.u.x) / den, t2 = (d.x * b1.u.y - d.y * b1.u.x) / den;
  return {p: {x: b1.centre.x + t1 * b1.u.x, y: b1.centre.y + t1 * b1.u.y}, t1, t2};
}

export function recognizeDeltaRC(devs, {g, tags = [], H, tagLetter = () => '', taken = []}) {
  const lines = (g.primitives || []).filter(l => !l.dashed && seg(l) > 0.25);
  const branches = rcBranches(lines.filter(l => seg(l) < 12 * H)), out = [], used = new Set();
  const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  for (let i = 0; i < branches.length; i++) for (let j = i + 1; j < branches.length; j++) for (let k = j + 1; k < branches.length; k++) {
    const tri = [branches[i], branches[j], branches[k]];
    if (tri.some(b => used.has(b))) continue;
    const ms = [[0, 1], [1, 2], [2, 0]].map(([a, b]) => ({a, b, m: meet(tri[a], tri[b])}));
    if (ms.some(x => !x.m)) continue;
    // Each branch lies between the two corners it joins: one corner past each end, not far off.
    const along = (n, x) => x.a === n ? x.m.t1 : x.m.t2;
    const ok = tri.every((b, n) => { const t = ms.filter(x => x.a === n || x.b === n).map(x => along(n, x)).sort((u, v) => u - v);
      return t[0] < b.lo + 0.1 * b.l && t[1] > b.hi - 0.1 * b.l && t[0] > b.lo - 6 * b.l && t[1] < b.hi + 6 * b.l; });
    if (!ok) continue;
    const glyph = tri.flatMap(b => b.glyph), l = Math.max(...tri.map(b => b.l));
    // A lead reaches each corner from both its branches: line ends at the corner (snapped to the nearest such end).
    const corners = ms.map(x => {
      const ends = lines.filter(s => !glyph.includes(s)).flatMap(s => [s.a, s.b]).filter(e => dist(e, x.m.p) < 0.35 * l);
      return ends.length >= 2 ? ends.sort((u, v) => dist(u, x.m.p) - dist(v, x.m.p))[0] : null;
    });
    if (corners.some(c => !c)) continue;
    const order = corners.map((c, n) => n).sort((u, v) => corners[u].x - corners[v].x || corners[u].y - corners[v].y);
    const xs = corners.map(c => c.x), ys = corners.map(c => c.y);
    const box = {x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys)};
    if (box.w < l || box.h < l) continue;
    // Every corner on the box's edge, so the feed leaving it starts outside.
    if (corners.some(c => ![box.x, box.x + box.w].some(v => Math.abs(c.x - v) < 0.05) && ![box.y, box.y + box.h].some(v => Math.abs(c.y - v) < 0.05))) continue;
    if (taken.some(b => overlaps(b, box))) continue;
    const gap = t => Math.hypot(Math.max(0, box.x - t.x, t.x - box.x - box.w), Math.max(0, box.y - t.y, t.y - box.y - box.h));
    const tag = tags.filter(t => /^(?:R|Z|C)/.test(tagLetter(t.code)) && gap(t) < 10 * H).sort((u, v) => gap(u) - gap(v))[0]?.code;
    if (!tag) continue;
    tri.forEach(b => used.add(b));
    const ids = ['X1', 'X2', 'X3'];
    out.push({type: 'deltaRCSnubber', tag, box, maskBoxes: [box], generic: true,
      ports: order.map((n, r) => ({id: ids[r], label: ids[r], x: corners[n].x, y: corners[n].y})),
      displayName: '通用识别 · deltaRCSnubber',
      description: '通用规则识别：三相三角形 RC 吸收器，三个串联 RC 支路（电阻方框加电容两块极板）首尾相接成三角形，三个顶点按从左到右为 X1/X2/X3；不读阻容值和额定电压；待核对',
      evidence: [{feature: 'generic_three_rc_branches_delta', count: 3}]});
  }
  // Stars: three branches, all three axes through one point.
  const free = branches.filter(b => !used.has(b));
  for (let i = 0; i < free.length; i++) for (let j = i + 1; j < free.length; j++) for (let k = j + 1; k < free.length; k++) {
    const tri = [free[i], free[j], free[k]];
    if (tri.some(b => used.has(b))) continue;
    // Two arms may lie on one line (a T); the third crosses it.
    const ms = [[0, 1], [1, 2], [2, 0]].map(([a, b]) => meet(tri[a], tri[b])).filter(Boolean);
    if (ms.length < 2) continue;
    const l = Math.max(...tri.map(b => b.l)), o = {x: ms.reduce((t, m) => t + m.p.x, 0) / ms.length, y: ms.reduce((t, m) => t + m.p.y, 0) / ms.length};
    if (ms.some(m => dist(m.p, o) > 0.3 * l) || tri.some(b => Math.abs(dot(sub(o, b.centre), {x: -b.u.y, y: b.u.x})) > 0.2 * l)) continue;
    const glyph = tri.flatMap(b => b.glyph), rest = lines.filter(s => !glyph.includes(s));
    // Each branch on one side of the centre, its glyph clear of it; out is the unit vector from the centre outwards.
    const arms = tri.map(b => { const t = dot(sub(o, b.centre), b.u), out = t > 0 ? {x: -b.u.x, y: -b.u.y} : b.u;
      return {b, t, out, inner: t > 0 ? b.hi : -b.lo, outer: t > 0 ? -b.lo : b.hi}; });
    if (arms.some(a => Math.abs(a.t) < a.inner + 0.1 * a.b.l || Math.abs(a.t) > a.inner + 6 * a.b.l)) continue;
    // Arms spread round the centre: no two within 60 degrees.
    if (arms.some((a, n) => arms.some((c, m) => m > n && dot(a.out, c.out) > 0.5))) continue;
    // The inner leads reach the centre; each outer lead runs on along the axis from the glyph, and ends at the port.
    const along = (s, a) => Math.abs((s.b.x - s.a.x) * a.out.y - (s.b.y - s.a.y) * a.out.x) < 0.06 * seg(s) &&
      Math.abs(dot(sub(s.a, a.b.centre), {x: -a.b.u.y, y: a.b.u.x})) < 0.1 * a.b.l && dot(sub(mid(s), o), a.out) > 0;
    const atCentre = rest.filter(s => [s.a, s.b].some(e => dist(e, o) < 0.35 * l));
    if (arms.some(a => !atCentre.some(s => along(s, a)))) continue;
    const ports = arms.map(a => { const tip = {x: a.b.centre.x + a.out.x * a.outer, y: a.b.centre.y + a.out.y * a.outer};
      const lead = rest.find(s => along(s, a) && [s.a, s.b].some(e => dist(e, tip) < 0.35 * a.b.l));
      if (!lead) return null;
      return [lead.a, lead.b].sort((u, v) => dot(sub(v, o), a.out) - dot(sub(u, o), a.out))[0]; });
    if (ports.some(p => !p)) continue;
    // The star point brought out: a lead from the centre that belongs to no arm.
    const nLead = atCentre.filter(s => !arms.some(a => along(s, a)) && seg(s) > 0.3 * l);
    if (nLead.length > 1) continue;
    const bound = pts => { const xs = pts.map(c => c.x), ys = pts.map(c => c.y);
      return {x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys)}; };
    // N sits where the star-point lead leaves the outline of the three ports (the wire runs on from there), or at its end.
    let nEnd = nLead.length ? [nLead[0].a, nLead[0].b].sort((u, v) => dist(v, o) - dist(u, o))[0] : null;
    if (nEnd) { const b0 = bound(ports), d = sub(nEnd, o);
      const ts = [[d.x, b0.x - o.x], [d.x, b0.x + b0.w - o.x], [d.y, b0.y - o.y], [d.y, b0.y + b0.h - o.y]].filter(([v]) => Math.abs(v) > 1e-9).map(([v, w]) => w / v).filter(t => t > 0);
      const t = Math.min(1, ...ts); nEnd = {x: o.x + d.x * t, y: o.y + d.y * t}; }
    const box = bound([...ports, ...(nEnd ? [nEnd] : [])]);
    if (box.w < l || box.h < l) continue;
    if ([...ports, ...(nEnd ? [nEnd] : [])].some(c => ![box.x, box.x + box.w].some(v => Math.abs(c.x - v) < 0.05) && ![box.y, box.y + box.h].some(v => Math.abs(c.y - v) < 0.05))) continue;
    if (taken.some(b => overlaps(b, box)) || out.some(d => overlaps(d.box, box))) continue;
    const gap = t => Math.hypot(Math.max(0, box.x - t.x, t.x - box.x - box.w), Math.max(0, box.y - t.y, t.y - box.y - box.h));
    const tag = tags.filter(t => /^(?:R|Z|C)/.test(tagLetter(t.code)) && gap(t) < 10 * H).sort((u, v) => gap(u) - gap(v))[0]?.code;
    if (!tag) continue;
    tri.forEach(b => used.add(b));
    const order = ports.map((c, n) => n).sort((u, v) => ports[u].x - ports[v].x || ports[u].y - ports[v].y), ids = ['X1', 'X2', 'X3'];
    out.push({type: 'starRCSnubber', tag, box, maskBoxes: [box], generic: true,
      ports: [...order.map((n, r) => ({id: ids[r], label: ids[r], x: ports[n].x, y: ports[n].y})), ...(nEnd ? [{id: 'N', label: 'N', x: nEnd.x, y: nEnd.y}] : [])],
      ...(nEnd ? {} : {hiddenPorts: ['N']}),
      displayName: '通用识别 · starRCSnubber',
      description: '通用规则识别：三相星形 RC 吸收器，三个串联 RC 支路（电阻方框加电容两块极板）一端接在一起成星点，另一端按从左到右为 X1/X2/X3' +
        (nEnd ? '，星点引出线为 N' : '，星点没有引出线') + '；不读阻容值和额定电压；待核对',
      evidence: [{feature: 'generic_three_rc_branches_star' + (nEnd ? '_neutral' : ''), count: 3}]});
  }
  // The branches the wire-gap scan read on their own (a horizontal or vertical one) belong to the three-phase snubber now.
  for (const d of out) for (let n = devs.length - 1; n >= 0; n--) {
    const e = devs[n], b = e.box;
    if (!e.generic || !b || !['rcSnubber', 'resistor', 'capacitor'].includes(e.type)) continue;
    const c = {x: b.x + b.w / 2, y: b.y + b.h / 2}, r = d.box;
    if (c.x > r.x - 0.5 * H && c.x < r.x + r.w + 0.5 * H && c.y > r.y - 0.5 * H && c.y < r.y + r.h + 0.5 * H) devs.splice(n, 1);
  }
  return out;
}
