// Generic IEC 60617 / GB/T 4728 symbol rules that extend generic-recognition.js.
// Each rule reads only drawn geometry (lines, closed and curved paths) plus the device letter code
// (GB/T 7159 two-letter codes, IEC 81346-2 letters). Nothing here depends on one drawing or one vendor.
// Every result is a candidate: displayName / description say so, and the review step still applies.

const len = l => Math.hypot(l.a.x - l.b.x, l.a.y - l.b.y);
const lo = (l, k) => Math.min(l.a[k], l.b[k]), hi = (l, k) => Math.max(l.a[k], l.b[k]);
const dist = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
// Two strokes cross: each one's ends lie on opposite sides of the other.
const side = (p, l) => Math.sign((l.b.x - l.a.x) * (p.y - l.a.y) - (l.b.y - l.a.y) * (p.x - l.a.x));
const crosses = (u, v) => side(u.a, v) * side(u.b, v) < 0 && side(v.a, u) * side(v.b, u) < 0;
const segDist = (p, l) => { const dx = l.b.x - l.a.x, dy = l.b.y - l.a.y, n = dx * dx + dy * dy;
  const t = n ? Math.max(0, Math.min(1, ((p.x - l.a.x) * dx + (p.y - l.a.y) * dy) / n)) : 0;
  return Math.hypot(p.x - l.a.x - t * dx, p.y - l.a.y - t * dy); };

// Port ids per catalog type (docs/symbols.js), in the order the two wire ends are met along the wire.
export const GENERIC_PORT_IDS = {
  resistor: ['1', '2'], capacitor: ['1', '2'], reactor: ['1', '2'], buzzer: ['1', '2'], snubber: ['1', '2'],
  limitNO: ['13', '14'], limitNC: ['21', '22'], thermostatNO: ['1', '2'], thermostatNC: ['1', '2'],
  estop: ['11', '12'], estopAuxNO: ['3', '4'], switch: ['1', '2'], switchNC: ['1', '2'], buttonNO: ['13', '14'], buttonNC: ['21', '22'], timerON: ['A1', 'A2'], timerOFF: ['A1', 'A2'],
};

const NAMES = {
  resistor: '电阻', capacitor: '电容', reactor: '电感 / 电抗器', diode: '二极管', zener: '稳压二极管', thyristor: '晶闸管', gto: '门极可关断晶闸管（GTO）', diac: '双向触发二极管（DIAC）', igbt: 'IGBT', npn: 'NPN 三极管', pnp: 'PNP 三极管', nmos: 'N 沟道 MOSFET', pmos: 'P 沟道 MOSFET', buzzer: '蜂鸣器', snubber: 'RC吸收器',
  limitNO: '行程/压力/液位开关（常开）', limitNC: '行程/压力/液位开关（常闭）', thermostatNO: '温度开关（常开）', thermostatNC: '温度开关（常闭）',
  estop: '急停按钮', estopAuxNO: '急停常开辅助触点', switch: '保持开关', switchNC: '保持开关（常闭）', buttonNO: '按钮（常开，自复位）', buttonNC: '按钮（常闭，自复位）', timerON: '通电延时线圈', timerOFF: '断电延时线圈', lamp: '指示灯',
};

// Curved, solid paths (arcs, humps, domes). Full circles are left to the ring rules.
export function curvedPaths(g) {
  return (g.paths || []).filter(p => !p.dashed && (p.commands || []).some(c => c[0] === 'C' || c[0] === 'Q'))
    .map(p => { const first = p.commands[0], last = p.commands.at(-1);
      const start = first && first[0] === 'M' ? {x: first[1], y: first[2]} : null;
      const end = !last || last[0] === 'Z' ? start : {x: last.at(-2), y: last.at(-1)};
      return {x: p.x, y: p.y, w: p.w, h: p.h, cx: p.x + p.w / 2, cy: p.y + p.h / 2, filled: p.filled, start, end,
        bends: p.commands.filter(c => c[0] === 'C' || c[0] === 'Q').length}; });
}

// Closing edges of small filled polygons (a filled diode triangle): generic-recognition reads only their M/L strokes.
export function filledClosures(g) {
  return (g.paths || []).filter(p => p.filled && !p.dashed && Math.max(p.w, p.h) < 25 && (p.commands || []).length <= 8 && p.commands.some(c => c[0] === 'Z'))
    .flatMap(p => { const pts = p.commands.filter(c => c[0] === 'M' || c[0] === 'L'); if (pts.length < 3) return [];
      const a = {x: pts.at(-1)[1], y: pts.at(-1)[2]}, b = {x: pts[0][1], y: pts[0][2]}; return dist(a, b) > 0.01 ? [{a, b, filledEdge: true}] : []; });
}

// Arcs whose centre sits in a wire gap, close to the wire axis, and that are not full circles.
export function gapArcs(curves, inside, c, vertical, H) {
  return curves.filter(s => {
    if (!inside({x: s.cx, y: s.cy})) return false;
    const across = vertical ? [s.x, s.x + s.w] : [s.y, s.y + s.h];
    if (across[0] > c + 2 * H || across[1] < c - 2 * H) return false;
    return !(Math.abs(s.w - s.h) < 0.3 * Math.max(s.w, s.h) && Math.max(s.w, s.h) > 0.6 * H);
  });
}

// Inductor humps exported as polylines: some CAD exports break each arc into a run of short straight strokes. Strokes joined
// end to end away from the wire make one hump when the run starts and ends on the wire axis, bulges to one side only, is
// at least three strokes long and no more than a couple of text heights wide. Returns those humps (with the side they bulge to) shaped like curvedPaths entries, and the
// strokes they used, so the inductor rule can read them as arcs.
export function polylineHumps(ink, c, vertical, H) {
  const A = vertical ? 'y' : 'x', C = vertical ? 'x' : 'y', off = q => q[C] - c, onAxis = q => Math.abs(off(q)) < 0.15 * H;
  const cand = ink.filter(l => len(l) < 1.2 * H && !(onAxis(l.a) && onAxis(l.b)) && Math.abs(off(l.a)) < 1.6 * H && Math.abs(off(l.b)) < 1.6 * H);
  // Join strokes that share an end off the axis; an end on the axis is where one hump stops and the next begins.
  const parent = cand.map((_, i) => i), find = i => parent[i] === i ? i : (parent[i] = find(parent[i]));
  for (let i = 0; i < cand.length; i++) for (let j = i + 1; j < cand.length; j++)
    if ([cand[i].a, cand[i].b].some(p => !onAxis(p) && [cand[j].a, cand[j].b].some(q => dist(p, q) < 0.05 * H))) parent[find(i)] = find(j);
  const groups = new Map();
  cand.forEach((l, i) => { const k = find(i); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(l); });
  const arcs = [], used = new Set();
  for (const run of groups.values()) {
    if (run.length < 3) continue;
    const pts = run.flatMap(l => [l.a, l.b]), offs = pts.map(off), side = Math.sign(offs.reduce((m, o) => Math.abs(o) > Math.abs(m) ? o : m, 0));
    if (!side || offs.some(o => o * side < -0.15 * H)) continue;
    const bulge = Math.max(...offs.map(o => o * side)), a0 = Math.min(...pts.map(q => q[A])), a1 = Math.max(...pts.map(q => q[A]));
    if (bulge < 0.3 * H || a1 - a0 < 0.4 * H || a1 - a0 > 2.5 * H) continue;
    // Both feet on the axis: the points furthest along the wire either way sit on it.
    if (!pts.some(q => q[A] < a0 + 0.1 * H && onAxis(q)) || !pts.some(q => q[A] > a1 - 0.1 * H && onAxis(q))) continue;
    // Each stroke is a free end or shares both its ends: no branch, no spur.
    const degree = q => run.reduce((n, l) => n + [l.a, l.b].filter(e => dist(e, q) < 0.05 * H).length, 0);
    if (pts.some(q => !onAxis(q) && degree(q) !== 2)) continue;
    const x = Math.min(...pts.map(q => q.x)), y = Math.min(...pts.map(q => q.y)), w = Math.max(...pts.map(q => q.x)) - x, h = Math.max(...pts.map(q => q.y)) - y;
    arcs.push({x, y, w, h, cx: x + w / 2, cy: y + h / 2, filled: false, bends: 1, polyline: true, side});
    run.forEach(l => used.add(l));
  }
  return {arcs, used};
}

// Transformer windings exported as polylines: each hump of a winding broken into short straight strokes, the humps chained
// end to end on one straight base line. A hump's feet are the sharp corners where one hump ends and the next begins (the
// stroke turns back on itself there; along a hump the strokes bend gently), or the free ends of the run. A hump is at least
// three strokes from foot to foot, both feet on one line square to nothing but that base, moving steadily along it, bulging
// to one side by a fair share of a text height. Returns the humps shaped like curvedPaths entries, with start and end on
// the base, so the transformer rules read them as they read drawn arcs.
export function polylineWindingHumps(lines, H) {
  const cand = lines.filter(l => !l.filledEdge && len(l) > 0.05 * H && len(l) < 1.2 * H);
  const verts = [], grid = new Map(), cell = 0.25 * H, key = (i, j) => i + ',' + j;
  const vid = q => {
    const i = Math.floor(q.x / cell), j = Math.floor(q.y / cell);
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) for (const k of grid.get(key(i + di, j + dj)) || []) if (dist(verts[k], q) < 0.05 * H) return k;
    verts.push(q); if (!grid.has(key(i, j))) grid.set(key(i, j), []); grid.get(key(i, j)).push(verts.length - 1); return verts.length - 1;
  };
  const edges = cand.map(l => [vid(l.a), vid(l.b)]).filter(([u, v]) => u !== v), adj = verts.map(() => []);
  edges.forEach(([u, v], k) => { adj[u].push(k); adj[v].push(k); });
  // Runs: walk through vertices joined to exactly two strokes; a branch or a free end stops the run. Closed loops are left out.
  const seen = new Set(), runs = [];
  for (let v0 = 0; v0 < verts.length; v0++) {
    if (adj[v0].length === 2) continue;
    for (const k0 of adj[v0]) {
      if (seen.has(k0)) continue;
      const run = [v0]; let k = k0, v = v0;
      while (k !== undefined && !seen.has(k)) { seen.add(k); const [a, b] = edges[k]; v = a === v ? b : a; run.push(v); k = adj[v].length === 2 ? adj[v].find(e => e !== k) : undefined; }
      if (run.length >= 4) runs.push(run.map(i => verts[i]));
    }
  }
  const out = [];
  for (const pts of runs) {
    const turn = i => { const ux = pts[i].x - pts[i - 1].x, uy = pts[i].y - pts[i - 1].y, vx = pts[i + 1].x - pts[i].x, vy = pts[i + 1].y - pts[i].y;
      return Math.acos(Math.max(-1, Math.min(1, (ux * vx + uy * vy) / Math.hypot(ux, uy) / Math.hypot(vx, vy)))) * 180 / Math.PI; };
    const feet = [0, ...pts.map((_, i) => i).filter(i => i > 0 && i < pts.length - 1 && turn(i) > 100), pts.length - 1];
    for (let f = 0; f + 1 < feet.length; f++) {
      const i = feet[f], j = feet[f + 1], p = pts[i], q = pts[j];
      if (j - i < 3) continue;
      const horizontal = Math.abs(q.x - p.x) > Math.abs(q.y - p.y), A = horizontal ? 'x' : 'y', C = horizontal ? 'y' : 'x';
      if (Math.abs(q[C] - p[C]) > 0.15 * H) continue;
      const chord = Math.abs(q[A] - p[A]), dir = Math.sign(q[A] - p[A]), base = (p[C] + q[C]) / 2, inner = pts.slice(i + 1, j);
      if (chord < 0.4 * H || chord > 2.5 * H) continue;
      // Steadily along the base, every corner off it on one side.
      if (pts.slice(i, j).some((u, k) => (pts[i + k + 1][A] - u[A]) * dir < -0.05 * H)) continue;
      const side = Math.sign(inner[0][C] - base);
      if (!side || inner.some(u => (u[C] - base) * side < 0.1 * H)) continue;
      if (Math.max(...inner.map(u => (u[C] - base) * side)) < 0.3 * H) continue;
      const seg = pts.slice(i, j + 1), x = Math.min(...seg.map(u => u.x)), y = Math.min(...seg.map(u => u.y)), w = Math.max(...seg.map(u => u.x)) - x, h = Math.max(...seg.map(u => u.y)) - y;
      out.push({x, y, w, h, cx: x + w / 2, cy: y + h / 2, filled: false, start: p, end: q, bends: 1, polyline: true});
    }
  }
  return out;
}

// Shapes drawn inside a wire gap that the box / blade / ring rules do not cover.
// s < e are the two wire ends bounding the gap along the axis A; C is the cross axis at coordinate c.
// all holds every stroke on the page: a gate lead leaves the gap, so it is looked up there.
export function classifyGapInk({slanted, perp, para, rings, arcs, c, A, C, s, e, gap, H, letter, all = [], envelopes = []}) {
  const off = q => q[C] - c;
  const onAxis = l => Math.abs(off(l.a)) < 0.1 * H && Math.abs(off(l.b)) < 0.1 * H;
  // A bipolar transistor drawn in its envelope (a circle round the whole symbol): one circle round the gap, small enough to count
  // among the rings in it or larger. Anything else in a ring, or a large circle round something else, is read as before.
  const env = rings.length === 1 ? envelopeOf(rings[0], {c, A, C, s, e, H}) : !rings.length ? envelopes.map(r => envelopeOf(r, {c, A, C, s, e, H})).find(Boolean) : null;
  if (rings.length && !env) return null;
  const t = env && classifyBjt({slanted, para, A, s, e, H, all, off, onAxis});
  if (rings.length && !t) return null;
  if (t) {
    const damper = /^(?:npn|pnp)$/.test(t.type) ? innerDamper({all, env, t, A, C, c, s, e, H, off, onAxis}) : null;
    if (damper) return {...t, type: t.type + 'Damper', why: t.why + '_envelope_inner_damper', extra: [...t.extra, ...damper.parts], envelope: env.ring,
      desc: (t.type === 'npn' ? '圆圈里两条斜线接基极横杠、基极引线和朝外的发射极箭头，集电极和发射极之间反向并一只二极管（带阻尼二极管的 NPN 三极管，阳极接发射极）'
        : '圆圈里两条斜线接基极横杠、基极引线和朝里的发射极箭头，集电极和发射极之间反向并一只二极管（带阻尼二极管的 PNP 三极管，阳极接集电极）')};
    return {...t, why: t.why + '_envelope', envelope: env.ring};
  }
  const crossing = perp.filter(l => lo(l, C) < c - 0.3 * H && hi(l, C) > c + 0.3 * H);
  const igbt = classifyIgbt({slanted, para, c, A, C, s, e, gap, H, all, off, onAxis});
  if (igbt) return igbt;
  const bjt = classifyBjt({slanted, para, A, s, e, H, all, off, onAxis});
  if (bjt) return bjt;
  const fet = classifyMosfet({slanted, perp, A, C, s, e, H, all, off, onAxis});
  if (fet) return fet;
  const triac = classifyTriac({slanted, crossing, A, gap, H, all, off, onAxis});
  if (triac) return triac;

  // Diode: a triangle whose apex sits on the wire and touches a bar across the wire (IEC 60617 S00641).
  for (let i = 0; i < slanted.length; i++) for (let j = i + 1; j < slanted.length; j++) {
    const u = slanted[i], v = slanted[j];
    for (const pu of [u.a, u.b]) for (const pv of [v.a, v.b]) {
      if (dist(pu, pv) > 0.3 * H || Math.abs(off(pu)) > 0.4 * H) continue;
      const apex = {x: (pu.x + pv.x) / 2, y: (pu.y + pv.y) / 2};
      const bu = pu === u.a ? u.b : u.a, bv = pv === v.a ? v.b : v.a;
      if (Math.abs(bu[A] - bv[A]) > 0.4 * H) continue;
      if (Math.sign(off(bu)) === Math.sign(off(bv)) || Math.abs(off(bu) + off(bv)) > 0.5 * H) continue;
      const half = (Math.abs(off(bu)) + Math.abs(off(bv))) / 2, height = Math.abs(apex[A] - bu[A]);
      if (half < 0.3 * H || half > 3 * H || height < 0.4 * H || height > gap + 0.5 * H) continue;
      const base = crossing.find(l => Math.abs((l.a[A] + l.b[A]) / 2 - bu[A]) < 0.4 * H);
      const bar = crossing.find(l => l !== base && Math.abs((l.a[A] + l.b[A]) / 2 - apex[A]) < 0.4 * H);
      if (!bar || !base) continue;
      const anodeAtStart = Math.abs(bu[A] - s) < Math.abs(bu[A] - e);
      const led = /^[HP]/.test(letter);
      if (led) return {type: 'lamp', why: 'led_triangle_bar', anodeAtStart};
      const symbol = [u, v, base, bar];
      // Thyristor (IEC 60617 S00655): one gate stroke leaves the cathode bar, or the triangle right at it, and points away
      // from the anode. Two strokes there are the arrows of a light-emitting or light-sensitive diode, not a gate.
      const toK = Math.sign(apex[A] - bu[A]);
      // Arrows beside the symbol: two leaving it, side by side, emit light (IEC 60617 S00691); two pointing at it receive light
      // (a photodiode, S00692, or with a gate a light-triggered thyristor). Their shafts are no gate.
      const near = q => Math.min(segDist(q, u), segDist(q, v), segDist(q, bar)) < 1.5 * H;
      const arrows = arrowsAt(all, H), rayParts = arrows.flatMap(r => r.parts);
      const rays = arrows.filter(r => near(r.from) && Math.abs(off(r.to)) > Math.abs(off(r.from)) + 0.4 * H);
      const inRays = arrows.filter(r => near(r.to) && Math.abs(off(r.from)) > Math.abs(off(r.to)) + 0.4 * H);
      const inSides = new Set(inRays.map(r => Math.sign(off(r.from)))), lit = inRays.length >= 2 && inSides.size === 1 ? [...inSides][0] : 0;
      const gates = all.filter(l => !symbol.includes(l) && !rayParts.includes(l) && !onAxis(l) && len(l) >= 0.6 * H && len(l) < 4 * H).map(l => {
        const [q, far] = [l.a, l.b].sort((m, n) => Math.min(segDist(m, bar), segDist(m, u), segDist(m, v)) - Math.min(segDist(n, bar), segDist(n, u), segDist(n, v)));
        const touch = segDist(q, bar) < 0.4 * H || ((segDist(q, u) < 0.3 * H || segDist(q, v) < 0.3 * H) && Math.abs(q[A] - apex[A]) < 0.6 * H);
        const away = Math.abs(off(far)) >= Math.abs(off(q)) + 0.5 * H && (far[A] - apex[A]) * toK > -0.3 * H;
        const across = Math.sign(off(q)) !== Math.sign(off(far)) && Math.abs(off(q)) > 0.2 * H;
        return touch && away && !across ? {l, far} : null;
      }).filter(Boolean);
      if (gates.length === 1 && lit) return {type: 'photothyristor', why: 'photothyristor_triangle_bar_gate_light_arrows', anodeAtStart, gate: gates[0].far, light: lit,
        extra: [gates[0].l, ...inRays.flatMap(r => r.parts)]};
      // Gate turn-off thyristor (GTO): the same gate lead with a short stroke drawn across it (shape assumed: the IEC 60617
      // drawing could not be read). The word GTO printed by an ordinary thyristor is read in refineGenericTypes.
      if (gates.length === 1) {
        const g = gates[0], tick = all.find(l => l !== g.l && !symbol.includes(l) && !rayParts.includes(l) && len(l) >= 0.3 * H && len(l) <= 1.2 * H && crosses(l, g.l));
        if (tick) return {type: 'gto', why: 'gto_triangle_bar_gate_stroke', anodeAtStart, gate: g.far, extra: [g.l, ...(tick ? [tick] : [])]};
        return {type: 'thyristor', why: 'thyristor_triangle_bar_gate', anodeAtStart, gate: g.far, extra: [g.l]};
      }
      // Anode-side gate (N-gate thyristor, IEC 60617 S00656): no gate at the cathode, and one stroke leaving the triangle's
      // base or its sides by the base, pointing away from the cathode. Arrows beside the symbol rule it out.
      if (!gates.length && !lit && !rays.length) {
        const aGates = all.filter(l => !symbol.includes(l) && !rayParts.includes(l) && !onAxis(l) && len(l) >= 0.6 * H && len(l) < 4 * H).map(l => {
          const [q, far] = [l.a, l.b].sort((m, n) => Math.min(segDist(m, base), segDist(m, u), segDist(m, v)) - Math.min(segDist(n, base), segDist(n, u), segDist(n, v)));
          const touch = segDist(q, base) < 0.4 * H || ((segDist(q, u) < 0.3 * H || segDist(q, v) < 0.3 * H) && Math.abs(q[A] - bu[A]) < 0.6 * H);
          const away = Math.abs(off(far)) >= Math.abs(off(q)) + 0.5 * H && (far[A] - q[A]) * toK < 0.3 * H;
          const across = Math.sign(off(q)) !== Math.sign(off(far)) && Math.abs(off(q)) > 0.2 * H;
          return touch && away && !across ? {l, far} : null;
        }).filter(Boolean);
        if (aGates.length === 1) return {type: 'thyristor', why: 'thyristor_triangle_bar_anode_gate', anodeAtStart, gate: aGates[0].far, extra: [aGates[0].l],
          desc: '三角形加横杠、阳极一侧的三角形底边旁引出门极（阳极侧门极晶闸管，N 门极）'};
      }
      // Zener (breakdown) diode (IEC 60617 S00646): the bar ends in two short flags pointing opposite ways along the wire.
      // Flags that bend back again (an S at each end) are a Schottky diode, still read as a plain diode.
      const flag = end => all.filter(l => !symbol.includes(l) && len(l) >= 0.15 * H && len(l) <= 1.2 * H && [l.a, l.b].some(q => dist(q, end) < 0.25 * H)).map(l => {
        const far = dist(l.a, end) < dist(l.b, end) ? l.b : l.a;
        const bends = all.some(m => m !== l && !symbol.includes(m) && len(m) < 1.2 * H && [m.a, m.b].some(q => dist(q, far) < 0.15 * H));
        return Math.abs(far[A] - end[A]) >= 0.15 * H && !bends ? {l, dir: Math.sign(far[A] - end[A])} : null;
      }).filter(Boolean);
      const raySides = new Set(rays.map(r => Math.sign(off(r.to))));
      if (rays.length >= 2 && raySides.size === 1 && !inRays.length) return {type: 'diode', why: 'led_triangle_bar_arrows', anodeAtStart, emitting: [...raySides][0], extra: rays.flatMap(r => r.parts)};
      if (lit && !rays.length) return {type: 'photodiode', why: 'photodiode_triangle_bar_light_arrows', anodeAtStart, light: lit, extra: inRays.flatMap(r => r.parts)};
      const f1 = flag(bar.a), f2 = flag(bar.b);
      if (f1.length === 1 && f2.length === 1 && f1[0].dir === -f2[0].dir) return {type: 'zener', why: 'zener_bar_flags', anodeAtStart, extra: [f1[0].l, f2[0].l]};
      return {type: 'diode', why: 'diode_triangle_bar', anodeAtStart};
    }
  }

  // Resistor drawn as a zigzag (ANSI / older GB drawings): short strokes alternating across the wire.
  if (!crossing.length && slanted.length >= 4 && (!letter || /^R/.test(letter))) {
    const pts = slanted.flatMap(l => [l.a, l.b]), offs = pts.map(off);
    const both = offs.some(o => o > 0.3 * H) && offs.some(o => o < -0.3 * H);
    const short = slanted.every(l => Math.abs(l.a[A] - l.b[A]) < 0.4 * gap);
    const cover = Math.max(...pts.map(p => p[A])) - Math.min(...pts.map(p => p[A]));
    if (both && short && Math.max(...offs.map(Math.abs)) < 2.5 * H && cover > 0.6 * gap) return {type: 'resistor', why: 'zigzag'};
  }

  // Inductor / reactor: three or more humps along the wire (IEC 60617 S00583), optionally with a core line beside them.
  if (arcs.length && crossing.length < 2 && !slanted.length && !/^(?:K|Y|Q|T|M|H|X|S|F|P)/.test(letter)) {
    const near = arcs.filter(a => (A === 'y' ? a.w : a.h) < 1.6 * H);
    const span = near.length ? Math.max(...near.map(a => A === 'y' ? a.y + a.h : a.x + a.w)) - Math.min(...near.map(a => A === 'y' ? a.y : a.x)) : 0;
    const humps = near.length >= 3 || near.some(a => a.bends >= 3 && (A === 'y' ? a.h : a.w) > 2 * (A === 'y' ? a.w : a.h));
    if (humps && span > 0.6 * gap) return {type: 'reactor', why: 'arc_humps'};
  }
  return null;
}

// The envelope round a transistor: a circle, 1.5 to 6 text heights in radius, centred near the wire, holding both wire ends of the gap.
function envelopeOf(ring, {c, A, C, s, e, H}) {
  const r = (ring.w + ring.h) / 4, o = {x: ring.x + ring.w / 2, y: ring.y + ring.h / 2};
  if (Math.abs(ring.w - ring.h) > 0.15 * Math.max(ring.w, ring.h) || r < 1.5 * H || r > 6 * H || Math.abs(o[C] - c) > 0.5 * r) return null;
  if ([s, e].some(a => Math.hypot(a - o[A], c - o[C]) > r + 0.5 * H)) return null;
  return {ring, r, o};
}

// A damper diode drawn inside a transistor's envelope: a triangle and bar on an axis beside the wire, its two ends joined by
// short links to the collector and emitter wires, pointing against the transistor (NPN: cathode at the collector). Returns its strokes.
function innerDamper({all, env, t, A, C, c, s, e, H, off, onAxis}) {
  const {o, r} = env, inR = q => dist(q, o) < r + 0.5 * H;
  const skip = new Set(t.extra), pool = all.filter(l => !skip.has(l) && !onAxis(l) && inR(l.a) && inR(l.b));
  const square = pool.filter(l => Math.abs(l.a[A] - l.b[A]) < 0.1 * H && len(l) >= 0.6 * H && len(l) <= 3 * H);
  const g = Math.sign(e - s), mc = l => (l.a[C] + l.b[C]) / 2;
  // The wire (or its end) at a level along the axis: an axis line there, or a gap end.
  const wired = L => Math.abs(L - s) < 0.4 * H || Math.abs(L - e) < 0.4 * H || all.some(l => onAxis(l) && lo(l, A) - 0.3 * H <= L && hi(l, A) + 0.3 * H >= L);
  for (const bar of square) for (const base of square) {
    const d = mc(bar), h = base.a[A] - bar.a[A];
    if (bar === base || Math.abs(mc(base) - d) > 0.3 * H || Math.abs(d - c) < 0.8 * H || Math.abs(h) < 0.6 * H || Math.abs(h) > 3 * H) continue;
    const apex = {[A]: bar.a[A], [C]: d};
    const sideOf = q => pool.find(l => [[l.a, l.b], [l.b, l.a]].some(([u, w]) => dist(u, q) < 0.3 * H && dist(w, apex) < 0.3 * H));
    const sides = [sideOf(base.a), sideOf(base.b)];
    if (!sides[0] || !sides[1] || sides[0] === sides[1]) continue;
    // From the bar (cathode) and from the base (anode) outward along the diode's axis to a link back to the wire.
    const out = (level, dir) => {
      const onD = l => Math.abs(l.a[C] - d) < 0.3 * H && Math.abs(l.b[C] - d) < 0.3 * H && Math.abs(l.a[A] - l.b[A]) > 0.1 * H;
      const leg = pool.find(l => onD(l) && [l.a, l.b].some(q => Math.abs(q[A] - level) < 0.3 * H) && [l.a, l.b].some(q => (q[A] - level) * dir > 0.3 * H));
      const tip = leg ? Math.max(leg.a[A] * dir, leg.b[A] * dir) * dir : level;
      const link = pool.find(l => l !== bar && l !== base && Math.abs(l.a[A] - l.b[A]) < 0.15 * H && Math.abs(l.a[A] - tip) < 0.4 * H &&
        [[l.a, l.b], [l.b, l.a]].some(([u, w]) => Math.abs(u[C] - d) < 0.4 * H && Math.abs(off(w)) < 0.4 * H));
      return link && wired(link.a[A]) ? {at: link.a[A], parts: [...(leg ? [leg] : []), link]} : null;
    };
    const toK = Math.sign(-h), k = out(bar.a[A], toK), a = out(base.a[A], -toK);
    if (!k || !a) continue;
    // One link at the start of the gap and one at its end: the diode spans the transistor, from one wire to the other.
    const nearS = L => (L - s) * g < 0.4 * H, nearE = L => (L - e) * g > -0.4 * H;
    const kAtS = nearS(k.at) && nearE(a.at), kAtE = nearE(k.at) && nearS(a.at);
    if (!kAtS && !kAtE) continue;
    if ((t.ends[kAtS ? 0 : 1] === 'C') !== (t.type === 'npn')) continue;
    return {parts: [bar, base, ...sides, ...k.parts, ...a.parts]};
  }
  return null;
}

// IGBT (IEC 60617 S00671): the collector and emitter leads bend in as two short diagonals onto a channel bar beside the wire,
// a separate gate plate runs parallel just outside it, and the gate lead leaves that plate away from the wire. The arrow on
// one diagonal marks the emitter. A bipolar transistor has no separate plate; without an arrow the ends are not told apart.
function classifyIgbt({slanted, para, c, A, C, s, e, gap, H, all, off, onAxis}) {
  const at = (q, a) => Math.abs(off(q)) < 0.4 * H && Math.abs(q[A] - a) < 0.4 * H;
  const legs = slanted.filter(l => len(l) >= 0.6 * H && len(l) < 0.6 * gap + H);
  for (const u of legs) for (const v of legs) {
    if (u === v) continue;
    const us = at(u.a, s) ? u.b : at(u.b, s) ? u.a : null, ve = at(v.a, e) ? v.b : at(v.b, e) ? v.a : null;
    if (!us || !ve) continue;
    const o = off(us);
    if (Math.abs(o) < 0.5 * H || Math.abs(o) > 3 * H || Math.abs(off(ve) - o) > 0.3 * H) continue;
    const side = Math.sign(o), level = q => off(q) * side;
    const channel = para.filter(l => Math.abs(level(l.a) - Math.abs(o)) < 0.3 * H);
    const covered = q => channel.some(l => lo(l, A) - 0.3 * H <= q[A] && hi(l, A) + 0.3 * H >= q[A]);
    if (!covered(us) || !covered(ve)) continue;
    const c0 = Math.min(...channel.map(l => lo(l, A))), c1 = Math.max(...channel.map(l => hi(l, A)));
    const plate = para.find(l => level(l.a) > Math.abs(o) + 0.15 * H && level(l.a) < Math.abs(o) + 1.5 * H && Math.min(hi(l, A), c1) - Math.max(lo(l, A), c0) > 0.5 * (hi(l, A) - lo(l, A)));
    if (!plate) continue;
    const lead = all.find(l => l !== plate && !onAxis(l) && len(l) >= 0.8 * H && [[l.a, l.b], [l.b, l.a]].some(([q, far]) =>
      segDist(q, plate) < 0.3 * H && level(far) >= level(q) + 0.8 * H));
    if (!lead) continue;
    const gate = level(lead.a) > level(lead.b) ? lead.a : lead.b;
    // Arrow: short strokes (or the edges of a filled head) lying on one diagonal.
    const head = d => slanted.filter(l => l !== u && l !== v && len(l) < 0.9 * H && segDist(l.a, d) < 0.6 * H && segDist(l.b, d) < 0.6 * H).length;
    const hu = head(u), hv = head(v);
    if ((hu >= 2) === (hv >= 2)) continue;
    return {type: 'igbt', why: 'igbt_channel_gate_plate_arrow', collectorAtStart: hv >= 2, gate, extra: [plate, lead, ...channel]};
  }
  return null;
}

// Bidirectional triode thyristor, TRIAC (IEC 60617 S00661): two bars across the wire, and between them two triangles side
// by side pointing opposite ways, one either side of the wire, each with its apex on one bar and its base on the other. A
// gate stroke leaves one bar away from the wire; that end is main terminal T1. Two arrows pointing at it from one side make
// it light-triggered (a photo-TRIAC, the output of a TRIAC optocoupler), drawn with or without a gate; with no gate its ends
// are named in drawing order, T1 first. Without gate or light it is a DIAC, ends named the same way.
function classifyTriac({slanted, crossing, A, gap, H, all, off, onAxis}) {
  const bars = [...crossing].sort((u, v) => (u.a[A] + u.b[A]) - (v.a[A] + v.b[A])), at = l => (l.a[A] + l.b[A]) / 2;
  for (let i = 0; i < bars.length; i++) for (let j = i + 1; j < bars.length; j++) {
    const b1 = bars[i], b2 = bars[j], a1 = at(b1), a2 = at(b2);
    if (a2 - a1 < 0.6 * H) continue;
    // Triangles between the bars: two slanted strokes meeting at an apex on one bar, their other ends on the other bar
    // either side of the apex.
    const tris = [];
    for (let p = 0; p < slanted.length; p++) for (let q = p + 1; q < slanted.length; q++) {
      const u = slanted[p], v = slanted[q];
      for (const pu of [u.a, u.b]) for (const pv of [v.a, v.b]) {
        if (dist(pu, pv) > 0.3 * H) continue;
        const apex = {x: (pu.x + pv.x) / 2, y: (pu.y + pv.y) / 2}, bu = pu === u.a ? u.b : u.a, bv = pv === v.a ? v.b : v.a;
        const toB2 = Math.abs(apex[A] - a2) < 0.4 * H, toB1 = Math.abs(apex[A] - a1) < 0.4 * H, baseAt = toB2 ? a1 : a2;
        if (toB1 === toB2 || Math.abs(bu[A] - baseAt) > 0.4 * H || Math.abs(bv[A] - baseAt) > 0.4 * H) continue;
        const m = (off(bu) + off(bv)) / 2, half = Math.abs(off(bu) - off(bv)) / 2;
        if (Math.abs(off(apex) - m) > 0.4 * H || half < 0.3 * H || half > 3 * H || Math.abs(m) < 0.3 * H) continue;
        tris.push({u, v, m, toB2});
      }
    }
    const down = tris.find(t => t.toB2), up = tris.find(t => !t.toB2 && Math.sign(t.m) === -Math.sign(down?.m));
    if (!down || !up) continue;
    const symbol = [b1, b2, down.u, down.v, up.u, up.v];
    const near = q => symbol.some(l => segDist(q, l) < 1.5 * H);
    const arrows = arrowsAt(all, H), rayParts = arrows.flatMap(r => r.parts);
    const inRays = arrows.filter(r => near(r.to) && Math.abs(off(r.from)) > Math.abs(off(r.to)) + 0.4 * H);
    const sides = new Set(inRays.map(r => Math.sign(off(r.from)))), lit = inRays.length >= 2 && sides.size === 1 ? [...sides][0] : 0;
    const gates = all.filter(l => !symbol.includes(l) && !rayParts.includes(l) && !onAxis(l) && len(l) >= 0.6 * H && len(l) < 4 * H).flatMap(l => [b1, b2].map(bar => {
      const [q, far] = segDist(l.a, bar) < segDist(l.b, bar) ? [l.a, l.b] : [l.b, l.a];
      const across = Math.sign(off(q)) !== Math.sign(off(far)) && Math.abs(off(q)) > 0.2 * H;
      return segDist(q, bar) < 0.4 * H && Math.abs(off(far)) >= Math.abs(off(q)) + 0.5 * H && !across ? {l, far, first: bar === b1} : null;
    })).filter(Boolean);
    if (gates.length > 1) continue;
    // No gate and no light: a DIAC (bidirectional diode thyristor, IEC 60617 05-04-03), ends T1/T2 in drawing order.
    if (!gates.length && !lit) return {type: 'diac', why: 'diac_two_triangles_no_gate', ends: ['T1', 'T2'], extra: symbol.slice(2)};
    const t1First = gates.length ? gates[0].first : true, ends = t1First ? ['T1', 'T2'] : ['T2', 'T1'];
    const extra = [...symbol.slice(2), ...gates.map(g => g.l), ...inRays.flatMap(r => r.parts)];
    if (lit) return {type: 'phototriac', why: 'phototriac_two_triangles_light_arrows' + (gates.length ? '_gate' : ''), ends, light: lit, extra,
      ...(gates.length ? {gate: gates[0].far} : {hidden: ['G']})};
    return {type: 'triac', why: 'triac_two_triangles_gate', ends, gate: gates[0].far, extra};
  }
  return null;
}

// Which way an arrow on a line points: +1 toward line.b, -1 toward line.a, 0 when the strokes are no arrow head.
// The tip lies on the line; the barbs (or the back edge of a filled head) end off it.
function arrowOn(line, strokes, H) {
  const pts = strokes.flatMap(l => [l.a, l.b]), on = pts.filter(q => segDist(q, line) < 0.1 * H), offs = pts.filter(q => !on.includes(q));
  const along = q => { const dx = line.b.x - line.a.x, dy = line.b.y - line.a.y; return ((q.x - line.a.x) * dx + (q.y - line.a.y) * dy) / Math.hypot(dx, dy); };
  // No point on the line, or none off it, leaves a mean of nothing (NaN): no arrow.
  const tip = on.reduce((a, q) => a + along(q), 0) / on.length, back = offs.reduce((a, q) => a + along(q), 0) / offs.length;
  return Math.sign(tip - back) || 0;
}
// Short strokes lying on a line, not the line itself: the barbs of an arrow head.
const headOn = (line, strokes, skip, H) => strokes.filter(l => !skip.includes(l) && segDist(l.a, line) < 0.6 * H && segDist(l.b, line) < 0.6 * H);

// Bipolar transistor (IEC 60617 S00663 / S00664): collector and emitter leads bend in as two diagonals onto a base bar
// beside the wire, and the base lead leaves that bar away from the wire. There is no separate plate (that is an IGBT).
// The arrow on one diagonal marks the emitter: pointing out of the bar is NPN, into the bar PNP.
function classifyBjt({slanted, para, A, s, e, H, all, off, onAxis}) {
  const at = (q, a) => Math.abs(off(q)) < 0.4 * H && Math.abs(q[A] - a) < 0.4 * H;
  for (const u of slanted) for (const v of slanted) {
    if (u === v) continue;
    const us = at(u.a, s) ? u.b : at(u.b, s) ? u.a : null, ve = at(v.a, e) ? v.b : at(v.b, e) ? v.a : null;
    if (!us || !ve) continue;
    const o = off(us);
    if (Math.abs(o) < 0.5 * H || Math.abs(off(ve) - o) > 0.3 * H) continue;
    const side = Math.sign(o), level = q => off(q) * side;
    const bar = para.find(l => Math.abs(level(l.a) - Math.abs(o)) < 0.3 * H && lo(l, A) - 0.3 * H <= Math.min(us[A], ve[A]) && hi(l, A) + 0.3 * H >= Math.max(us[A], ve[A]));
    if (!bar) continue;
    if (para.some(l => level(l.a) > Math.abs(o) + 0.15 * H && level(l.a) < Math.abs(o) + 1.5 * H)) continue;
    // Light falling on the bar (a phototransistor): two arrows outside the bar pointing at it. Their shafts are no base lead.
    const rays = arrowsAt(all, H).filter(r => segDist(r.to, bar) < 1.5 * H && level(r.to) > Math.abs(o) - 0.1 * H && level(r.from) > level(r.to) + 0.4 * H);
    const lead = all.find(l => l !== bar && !onAxis(l) && !rays.some(r => r.parts.includes(l)) && [[l.a, l.b], [l.b, l.a]].some(([q, far]) =>
      segDist(q, bar) < 0.3 * H && level(far) >= level(q) + 0.8 * H));
    if (!lead && rays.length < 2) continue;
    const hu = headOn(u, slanted, [u, v], H), hv = headOn(v, slanted, [u, v], H);
    if ((hu.length >= 2) === (hv.length >= 2)) continue;
    // Orient the emitter leg from the bar to the wire: an arrow toward the wire points out of the bar (NPN).
    const [leg, head, barEnd] = hu.length >= 2 ? [u, hu, us] : [v, hv, ve];
    const fromBar = {a: barEnd, b: barEnd === leg.a ? leg.b : leg.a}, dir = arrowOn(fromBar, head, H);
    if (!dir) continue;
    const emitterAtStart = leg === u, ends = emitterAtStart ? ['E', 'C'] : ['C', 'E'];
    if (!lead) return {type: 'phototransistor', why: 'phototransistor_bar_light_arrows', ends, light: side, polarity: dir > 0 ? 'npn' : 'pnp', extra: [bar, ...rays.flatMap(r => r.parts)]};
    const base = level(lead.a) > level(lead.b) ? lead.a : lead.b;
    // A Darlington pair: the base lead is fed by the emitter of a driver transistor whose collector joins the collector lead.
    // A driver's own base lead may be fed the same way by a further driver (a triple Darlington, and so on): the device's
    // base is the base lead of the last one.
    const collector = emitterAtStart ? {a: e, away: 1} : {a: s, away: -1};
    const drivers = [];
    for (let feed = lead, skip = [u, v, bar, lead, ...head]; drivers.length < 4;) {
      const driver = darlingtonDriver({all, H, A, off, lead: feed, dir, collector, skip, depth: 3 + drivers.length});
      if (!driver) break;
      drivers.push(driver); feed = driver.baseLead; skip = [...skip, ...driver.parts];
    }
    if (drivers.length) return {type: dir > 0 ? 'npnDarlington' : 'pnpDarlington', why: 'darlington_driver_' + (dir > 0 ? 'npn' : 'pnp') + (drivers.length > 1 ? '_' + (drivers.length + 1) + '_stages' : ''),
      ends, gate: drivers.at(-1).base, gateId: 'B', ...(drivers.length > 1 ? {stages: drivers.length + 1} : {}), extra: [bar, lead, ...drivers.flatMap(d => d.parts)]};
    return {type: dir > 0 ? 'npn' : 'pnp', why: dir > 0 ? 'bjt_bar_base_arrow_out' : 'bjt_bar_base_arrow_in', ends, gate: base, gateId: 'B', extra: [bar, lead]};
  }
  return null;
}

// Arrows drawn on their own: a straight shaft with a head (two barbs, or the edges of a filled head) at one end. from → to is
// the way each points. Light emitted (LED) or received (phototransistor) is drawn as two such arrows side by side.
function arrowsAt(all, H) {
  const short = all.filter(l => len(l) < 0.9 * H);
  return all.filter(l => len(l) >= 0.8 * H && len(l) <= 4 * H).flatMap(shaft => {
    const head = short.filter(m => m !== shaft && segDist(m.a, shaft) < 0.6 * H && segDist(m.b, shaft) < 0.6 * H && !(segDist(m.a, shaft) < 0.1 * H && segDist(m.b, shaft) < 0.1 * H));
    const dir = head.length >= 2 ? arrowOn(shaft, head, H) : 0;
    if (!dir) return [];
    const to = dir > 0 ? shaft.b : shaft.a, from = dir > 0 ? shaft.a : shaft.b;
    // The head sits at the shaft's end it points to.
    if (!head.some(m => dist(m.a, to) < 0.3 * H || dist(m.b, to) < 0.3 * H)) return [];
    return [{shaft, from, to, parts: [shaft, ...head]}];
  });
}

// The driver of a Darlington pair (IEC 60617 S00665): a second bipolar transistor drawn beside the one in the wire, its emitter
// feeding that one's base lead and its collector joined to the collector lead. It is read like the first: a bar, two diagonals
// onto it from one side, its own base lead leaving the other side, and the emitter arrow pointing the same way (both NPN or
// both PNP). Its emitter reaches the base lead and its collector reaches the collector wire through at most a couple of strokes.
function darlingtonDriver({all, H, A, off, lead, dir, collector, skip, depth = 3}) {
  const along = l => Math.abs(l.a.x - l.b.x) < 0.1 * H || Math.abs(l.a.y - l.b.y) < 0.1 * H;
  const strokes = all.filter(l => !skip.includes(l) && len(l) >= 0.3 * H);
  // Points reached from a start through at most `depth` strokes joined end to end or end on stroke.
  const reach = (start, depth, avoid, goal) => {
    let front = [start]; const seen = new Set(avoid);
    for (let d = 0; d <= depth && front.length; d++) {
      if (front.some(goal)) return true;
      const next = [];
      for (const p of front) for (const l of strokes) if (!seen.has(l) && segDist(p, l) < 0.25 * H) { seen.add(l); next.push(l.a, l.b); }
      front = next;
    }
    return false;
  };
  const onLead = q => segDist(q, lead) < 0.25 * H;
  const onCollector = q => Math.abs(off(q)) < 0.25 * H && (q[A] - collector.a) * collector.away > -0.3 * H;
  for (const bar of strokes.filter(l => along(l) && len(l) >= H && len(l) <= 6 * H)) {
    if (segDist(lead.a, bar) < 0.3 * H || segDist(lead.b, bar) < 0.3 * H) continue;
    const ax = Math.abs(bar.a.x - bar.b.x) < 0.1 * H ? 'x' : 'y', side = q => q[ax] - bar.a[ax];
    // Diagonals with one end on the bar, the other well off it on one side.
    const legs = strokes.filter(l => l !== bar && !along(l) && len(l) >= 0.6 * H && len(l) <= 4 * H).flatMap(l => [[l.a, l.b], [l.b, l.a]]
      .filter(([q, far]) => segDist(q, bar) < 0.3 * H && Math.abs(side(far)) >= 0.5 * H).map(([q, far]) => ({l, q, far})));
    for (const u of legs) for (const v of legs) {
      if (u.l === v.l || Math.sign(side(u.far)) !== Math.sign(side(v.far)) || dist(u.q, v.q) < 0.5 * H) continue;
      const out = Math.sign(side(u.far));
      const baseLead = strokes.find(l => l !== bar && l !== u.l && l !== v.l && [[l.a, l.b], [l.b, l.a]].some(([q, far]) => segDist(q, bar) < 0.3 * H && side(far) * out <= -0.8 * H));
      if (!baseLead) continue;
      const short = all.filter(m => len(m) < 0.9 * H);
      const hu = headOn(u.l, short, [u.l, v.l], H), hv = headOn(v.l, short, [u.l, v.l], H);
      if ((hu.length >= 2) === (hv.length >= 2)) continue;
      const [em, co, head] = hu.length >= 2 ? [u, v, hu] : [v, u, hv];
      if (arrowOn({a: em.q, b: em.far}, head, H) !== dir) continue;
      const own = [bar, u.l, v.l, baseLead, ...head];
      if (!reach(em.far, 2, own, onLead) || !reach(co.far, depth, [...own, lead], onCollector)) continue;
      const q = segDist(baseLead.a, bar) < segDist(baseLead.b, bar) ? baseLead.b : baseLead.a;
      return {base: q, baseLead, parts: own};
    }
  }
  return null;
}

// MOSFET (IEC 60617 S00676–S00683): drain and source leads run square from the wire to a channel bar beside it, with
// a gate plate just outside the channel and the gate lead leaving it. The substrate lead in the middle carries the
// arrow and is tied to the source along the wire, so the gap ends at the substrate lead and the source lead sits just
// past it. Arrow toward the channel: N-channel; away from it: P-channel. A broken channel (enhancement) or a solid
// one (depletion) both count.
function classifyMosfet({slanted, perp, A, C, s, e, H, all, off, onAxis}) {
  const at = (q, a) => Math.abs(off(q)) < 0.4 * H && Math.abs(q[A] - a) < 0.4 * H;
  const legAt = a => perp.map(l => at(l.a, a) ? [l, l.b] : at(l.b, a) ? [l, l.a] : null).filter(Boolean);
  for (const [u, us] of legAt(s)) for (const [v, ve] of legAt(e)) {
    const o = off(us);
    if (Math.abs(o) < 0.5 * H || Math.abs(o) > 3 * H) continue;
    const side = Math.sign(o), level = q => off(q) * side;
    const isPara = l => Math.abs(l.a[C] - l.b[C]) < 0.1 * H;
    const channel = all.filter(l => isPara(l) && Math.abs(level(l.a) - Math.abs(o)) < 0.3 * H);
    const covered = a => channel.some(l => lo(l, A) - 0.3 * H <= a && hi(l, A) + 0.3 * H >= a);
    const hu = headOn(u, slanted, [], H), hv = headOn(v, slanted, [], H);
    const [body, head, bodyTip, sourceAtStart] = hu.length >= 2 ? [u, hu, us, true] : [v, hv, ve, false];
    // The source lead: square from the wire, just past the substrate lead (away from the drain), out to the channel.
    const away = sourceAtStart ? -1 : 1, b0 = bodyTip[A];
    const source = all.find(l => l !== body && [l.a, l.b].every(q => (q[A] - b0) * away > 0) &&
      [l.a, l.b].some(q => Math.abs(off(q)) < 0.4 * H) && [l.a, l.b].some(q => Math.abs(level(q) - Math.abs(o)) < 0.3 * H));
    if (!source || ![us[A], ve[A], source.a[A]].every(covered)) continue;
    const c0 = Math.min(...channel.map(l => lo(l, A))), c1 = Math.max(...channel.map(l => hi(l, A)));
    const plate = all.find(l => isPara(l) && level(l.a) > Math.abs(o) + 0.15 * H && level(l.a) < Math.abs(o) + 1.5 * H &&
      Math.min(hi(l, A), c1) - Math.max(lo(l, A), c0) > 0.5 * (hi(l, A) - lo(l, A)));
    if (!plate) continue;
    const lead = all.find(l => l !== plate && !onAxis(l) && [[l.a, l.b], [l.b, l.a]].some(([q, far]) =>
      segDist(q, plate) < 0.3 * H && level(far) >= level(q) + 0.8 * H));
    if (!lead) continue;
    const gate = level(lead.a) > level(lead.b) ? lead.a : lead.b;
    const fromWire = {a: body.a === bodyTip ? body.b : body.a, b: bodyTip}, dir = arrowOn(fromWire, head, H);
    if (!dir) continue;
    return {type: dir > 0 ? 'nmos' : 'pmos', why: dir > 0 ? 'mosfet_channel_gate_arrow_in' : 'mosfet_channel_gate_arrow_out', ends: sourceAtStart ? ['S', 'D'] : ['D', 'S'],
      gate, gateId: 'G', extra: [plate, lead, source, ...channel]};
  }
  return null;
}

// Delay marks beside a relay coil (IEC 60617 S00311 / S00312): a crossed side box means slow operating (on-delay),
// a filled side box means slow releasing (off-delay). Both sit beside the coil box, off the wire.
export function delayMark({g, ink, inside, c, C, H}) {
  const side = q => Math.abs(q[C] - c) > 0.3 * H;
  const filled = (g.paths || []).some(p => p.filled && !p.dashed && p.w > 0.3 * H && p.h > 0.3 * H && p.w < 4 * H && p.h < 4 * H &&
    inside({x: p.x + p.w / 2, y: p.y + p.h / 2}) && (C === 'x' ? p.x > c + 0.2 * H || p.x + p.w < c - 0.2 * H : p.y > c + 0.2 * H || p.y + p.h < c - 0.2 * H));
  if (filled) return 'off';
  const diag = ink.filter(l => Math.min(Math.abs(l.a.x - l.b.x), Math.abs(l.a.y - l.b.y)) > 0.3 * len(l) && side(l.a) && side(l.b) &&
    Math.sign(l.a[C] - c) === Math.sign(l.b[C] - c));
  for (let i = 0; i < diag.length; i++) for (let j = i + 1; j < diag.length; j++) {
    const a = diag[i], b = diag[j];
    const ax = a.b.x - a.a.x, ay = a.b.y - a.a.y, bx = b.b.x - b.a.x, by = b.b.y - b.a.y, den = ax * by - ay * bx;
    if (Math.abs(den) < 1e-6 || Math.sign(a.a[C] - c) !== Math.sign(b.a[C] - c)) continue;
    const dx = b.a.x - a.a.x, dy = b.a.y - a.a.y, t = (dx * by - dy * bx) / den, u = (dx * ay - dy * ax) / den;
    if (t > 0.2 && t < 0.8 && u > 0.2 && u < 0.8) return 'on';
  }
  return null;
}

// Capacitor: the wire stops at two parallel plates of about equal length, close together (IEC 60617 S00567).
// A curved second plate is a polarised capacitor. Unequal plates are a battery cell, a box is a coil, so both are refused.
export function recognizeCapacitors({lines, curves, tags, pick, taken, labelBlocks, blocks, H, tol, axisRuns, tagLetter, overlaps}) {
  const out = [];
  const textAt = b => b.center || {x: b.x + b.w / 2, y: b.y - b.h / 2};
  for (const vertical of [true, false]) {
    const A = vertical ? 'y' : 'x', C = vertical ? 'x' : 'y';
    const perps = lines.filter(l => Math.abs(l.a[A] - l.b[A]) <= tol && len(l) >= tol);
    for (const {c, runs: all} of axisRuns(lines, vertical, tol)) {
      const runs = all.filter(r => r.e - r.s >= 0.8 * H);
      for (let i = 0; i + 1 < runs.length; i++) {
        const r1 = runs[i], r2 = runs[i + 1], gap = r2.s - r1.e;
        if (gap < 0.15 * H || gap > 3 * H) continue;
        const straight = a => perps.filter(l => Math.abs(l.a[A] - a) < 0.3 * H && lo(l, C) < c - 0.5 * H && hi(l, C) > c + 0.5 * H &&
          len(l) >= H && len(l) <= 7 * H && Math.abs((lo(l, C) + hi(l, C)) / 2 - c) < 0.25 * len(l))
          .map(l => ({a0: lo(l, C), a1: hi(l, C), at: l.a[A], curved: false}))[0];
        const bent = a => curves.filter(s => {
          const [p0, p1] = vertical ? [s.x, s.x + s.w] : [s.y, s.y + s.h], [q0, q1] = vertical ? [s.y, s.y + s.h] : [s.x, s.x + s.w];
          return p0 < c - 0.5 * H && p1 > c + 0.5 * H && q1 - q0 < H && Math.min(Math.abs(q0 - a), Math.abs(q1 - a)) < 0.4 * H;
        }).map(s => vertical ? {a0: s.x, a1: s.x + s.w, at: s.cy, curved: true} : {a0: s.y, a1: s.y + s.h, at: s.cx, curved: true})[0];
        const p1 = straight(r1.e) || bent(r1.e), p2 = straight(r2.s) || bent(r2.s);
        if (!p1 || !p2 || (p1.curved && p2.curved)) continue;
        const l1 = p1.a1 - p1.a0, l2 = p2.a1 - p2.a0;
        if (Math.max(l1, l2) > 1.6 * Math.min(l1, l2) || Math.min(l1, l2) < 1.2 * gap) continue;
        // A box: edges along the wire join the two plates.
        const boxed = lines.some(l => Math.abs(l.a[C] - l.b[C]) <= tol && Math.abs(l.a[C] - c) > 0.3 * H &&
          lo(l, A) < r1.e + 0.3 * H && hi(l, A) > r2.s - 0.3 * H);
        if (boxed) continue;
        const c0 = Math.min(p1.a0, p2.a0), c1 = Math.max(p1.a1, p2.a1);
        const box = vertical ? {x: c0, y: r1.e, w: c1 - c0, h: gap} : {x: r1.e, y: c0, w: gap, h: c1 - c0};
        if (taken.some(b => overlaps(b, box, -0.2)) || out.some(o => overlaps(o.box, box))) continue;
        const mid = vertical ? {x: c, y: (r1.e + r2.s) / 2} : {x: (r1.e + r2.s) / 2, y: c};
        const tag = pick(tags.filter(t => /^C/.test(tagLetter(t.code)) && Math.abs(t[C] - c) < 8 * H && Math.abs(t[A] - mid[A]) < gap / 2 + 5 * H), mid, box);
        if (!tag) continue;
        const P = a => vertical ? {x: c, y: a} : {x: a, y: c};
        const e1 = P(r1.e), e2 = P(r2.s);
        const lab = p => labelBlocks.map(b => ({t: String(b.text).trim(), q: textAt(b)}))
          .filter(({q}) => Math.abs(q[C] - c) < 3 * H && Math.abs(q[A] - p[A]) < 2.5 * H).sort((u, v) => dist(u.q, p) - dist(v.q, p))[0]?.t;
        const plus = blocks.map(b => ({t: String(b.text).trim(), q: textAt(b)})).filter(({t, q}) => t === '+' && Math.abs(q[C] - c) < 3 * H && Math.abs(q[A] - mid[A]) < gap / 2 + 2 * H)
          .sort((u, v) => dist(u.q, mid) - dist(v.q, mid))[0];
        const polarized = p1.curved || p2.curved || !!plus;
        const L1 = lab(e1), L2 = lab(e2);
        out.push({type: 'capacitor', tag: tag.code, box, maskBoxes: [box], generic: true, vertical, axis: c, span: [r1.e, r2.s],
          ports: [{id: '1', label: L1 || '1', ...e1}, {id: '2', label: L2 && L2 !== L1 ? L2 : '2', ...e2}], printedLabels: [L1 || '', L2 || ''],
          ...(polarized ? {polarized: true} : {}),
          displayName: '通用识别 · capacitor', description: '通用规则识别：导线止于两块等长平行极板（电容' + (polarized ? '，有极性' : '') + '）；逻辑上视为开路；待核对',
          evidence: [{feature: 'generic_capacitor_parallel_plates' + (polarized ? '_polarized' : '') + '_tag', count: 2}]});
      }
    }
  }
  return out;
}

// Letter codes and nearby words that only rename an already recognised contact, coil or signal device.
const ESTOP_TEXT = /急停|紧急停|EMERGENCY|E[-\s.]?STOP|NOT[-\s]?AUS|\bEMG\b/i;
const TEMP_TEXT = /^(?:θ|ϑ|t°|°C|℃)$/;

export function retype(d, type, why) {
  const ids = GENERIC_PORT_IDS[type];
  if (ids) d.ports = d.ports.slice(0, ids.length).map((p, k) => ({...p, id: ids[k], label: (d.printedLabels || [])[k] || ids[k]}));
  d.type = type;
  delete d.ref;
  d.displayName = '通用识别 · ' + type;
  d.description = '通用规则识别：' + (NAMES[type] || type) + '；' + why.text + '；待核对';
  d.evidence = [...(d.evidence || []), {feature: 'generic_' + why.feature, count: 1}];
}

// A field switch drawn with a plain contact (no actuator glyph) reads as a button by its S letter. Its path caption
// (the circuit's function text printed under or over its column, as EPLAN and most CAD drawings do) often names what it
// senses. Only the switch nearest a caption takes it, and a caption about operating something by hand is left alone.
const SENSED = [
  [/液位|油位|水位|LEVEL/i, 'level', '液位'], [/压力|PRESSURE|\bPRESS\b/i, 'pressure', '压力'], [/流量|FLOW/i, 'flow', '流量'],
  [/温度|温控|TEMPERATURE|\bTEMP\b/i, 'temperature', '温度'],
];
const BY_HAND = /按钮|按键|启动|停止|复位|测试|急停|手动|选择|BUTTON|START|STOP|RESET|TEST|MANUAL|SELECT|E-?STOP/i;
export function refineByCaption(devs, {blocks, H}) {
  // A microswitch (contact with a "x" on its fixed side) under a level / pressure / temperature caption is that sensing switch.
  const cand = devs.filter(d => ['buttonNO', 'buttonNC', 'microswitch'].includes(d.type) && !d.actuator && d.box);
  const mid = d => ({x: d.box.x + d.box.w / 2, y: d.box.y + d.box.h / 2});
  for (const b of blocks) {
    const t = String(b.text).trim(), hit = SENSED.find(([re]) => re.test(t));
    if (!hit || BY_HAND.test(t) || !(b.w > 0) || Math.abs(b.direction?.y || 0) > 0.2) continue;
    const q = b.center || {x: b.x + b.w / 2, y: b.y - b.h / 2};
    const near = cand.filter(d => { const m = mid(d);
      const beside = Math.abs(m.x - q.x) < b.w / 2 + 4 * H && Math.abs(m.y - q.y) < 4 * H;
      const column = m.x > b.x - H && m.x < b.x + b.w + H && Math.abs(m.y - q.y) < 12 * H;
      return beside || column; }).sort((u, v) => Math.hypot(mid(u).x - q.x, mid(u).y - q.y) - Math.hypot(mid(v).x - q.x, mid(v).y - q.y));
    const d = near[0];
    if (!d || !cand.includes(d)) continue;
    const nc = d.type === 'buttonNC', [, kind, word] = hit;
    retype(d, kind === 'temperature' ? (nc ? 'thermostatNC' : 'thermostatNO') : (nc ? 'limitNC' : 'limitNO'),
      {feature: 'caption_' + kind, text: '旁注“' + t.slice(0, 24) + '”表明' + word + '开关'});
    d.sensing = kind;
    cand.splice(cand.indexOf(d), 1);
  }
  return devs;
}

// A one-channel box (a PLC input, an interface pin) prints the one signal its lead carries. A hand contact wired straight
// into it, along one drawn run with nothing between, carries that signal: an "EMERGENCY STOP ... FEEDBACK" channel makes
// the contact a stop button's own contact, even on a sheet far from the button's head (an auxiliary contact drawn where
// its signal is used, with only a cross-reference to the button). A reset, release, test or lamp channel names another
// button or a light, so it says nothing about the contact.
const NOT_ESTOP = /复位|释放|解锁|测试|指示|灯|RESET|RELEASE|UNLOCK|TEST|LAMP|LIGHT|INDICAT/i;
export function refineByWiredChannel(devs, {runs, others = [], tol}) {
  const boxes = devs.filter(b => b.box && b.boxText && ESTOP_TEXT.test(b.boxText) && !NOT_ESTOP.test(b.boxText));
  const all = devs.concat(others).filter(o => o.box);
  for (const d of devs) {
    if (!['buttonNO', 'buttonNC'].includes(d.type) || d.actuator || !d.box) continue;
    const hit = boxes.find(b => d.ports.some(p => {
      const q = b.ports[0], v = Math.abs(p.x - q.x) <= tol ? true : Math.abs(p.y - q.y) <= tol ? false : null;
      if (v === null) return false;
      const c = v ? p.x : p.y, s = Math.min(v ? p.y : p.x, v ? q.y : q.x), e = Math.max(v ? p.y : p.x, v ? q.y : q.x);
      if (e - s < tol || !runs.some(r => r.vertical === v && Math.abs(r.c - c) <= tol && r.s <= s + tol && r.e >= e - tol)) return false;
      // No device drawn across the lead: a terminal strip or another device on it may carry more than this one signal.
      return !all.some(o => o !== d && o !== b && (v
        ? o.box.x < c + tol && o.box.x + o.box.w > c - tol && o.box.y < e - tol && o.box.y + o.box.h > s + tol
        : o.box.y < c + tol && o.box.y + o.box.h > c - tol && o.box.x < e - tol && o.box.x + o.box.w > s + tol));
    }));
    if (!hit) continue;
    retype(d, /NC$/.test(d.type) ? 'estop' : 'estopAuxNO', {feature: 'estop_wired_channel', text: '直接接到写着急停的单通道方框（' + String(hit.boxText).slice(0, 30) + '）'});
    d.signalBox = hit.tag;
  }
  return devs;
}

export function refineGenericTypes(devs, {blocks, H, tagLetter}) {
  const textAt = b => b.center || {x: b.x + b.w / 2, y: b.y - b.h / 2};
  const wordsNear = (d, re, r) => blocks.some(b => {
    const q = textAt(b);
    return re.test(String(b.text).trim()) && q.x > d.box.x - r && q.x < d.box.x + d.box.w + r && q.y > d.box.y - r && q.y < d.box.y + d.box.h + r;
  });
  for (const d of devs) {
    const L = tagLetter(d.tag || '');
    if (['buttonNO', 'buttonNC', 'limitNO', 'limitNC'].includes(d.type)) {
      const nc = /NC$/.test(d.type);
      if (/^(?:SE|ES)/.test(L) || (/^button/.test(d.type) && wordsNear(d, ESTOP_TEXT, 6 * H))) retype(d, nc ? 'estop' : 'estopAuxNO', {feature: 'estop_code_or_text', text: '位号或旁注表明急停'});
      else if (/^(?:ST|BT)/.test(L) || wordsNear(d, TEMP_TEXT, 4 * H)) retype(d, nc ? 'thermostatNC' : 'thermostatNO', {feature: 'temperature_switch_code', text: '位号（ST / BT）或 θ 标记表明温度开关'});
      else if (/^(?:S[LPQR]|B)/.test(L) && /^button/.test(d.type)) retype(d, nc ? 'limitNC' : 'limitNO', {feature: 'field_switch_code', text: '位号（SQ/SP/SL/SR 或 IEC B 类）表明现场机械/压力/液位开关'});
      else if (/^S[AM]/.test(L) && !nc) retype(d, 'switch', {feature: 'selector_code', text: '位号（SA / SM）表明保持型控制开关'});
    }
    if (['coil', 'contactorCoil'].includes(d.type)) {
      if (d.delayMark) retype(d, d.delayMark === 'off' ? 'timerOFF' : 'timerON', {feature: 'delay_side_box_' + d.delayMark, text: d.delayMark === 'off' ? '线圈旁实心方框（缓放）' : '线圈旁带叉方框（缓吸）'});
      else if (/^KT/.test(L)) { retype(d, 'timerON', {feature: 'timer_code', text: '位号 KT 表明时间继电器，通电/断电延时方式待确认'}); d.delayModeUnknown = true; }
    }
    if (d.type === 'thyristor' && wordsNear(d, /^GTO$/i, 3 * H)) retype(d, 'gto', {feature: 'gto_text', text: '晶闸管旁注 GTO'});
    if (['lamp', 'heater', 'coil'].includes(d.type) && /^H[AZ]/.test(L)) retype(d, 'buzzer', {feature: 'buzzer_code', text: '位号 HA / HZ 表明蜂鸣器或电铃'});
  }
  return devs;
}

// Optocoupler (IEC 60617 S00698): a light-emitting diode and a light-sensitive device facing each other, the diode's arrows
// pointing at it and its own arrows coming from the diode's side. The receiver is a phototransistor (output C/E), a photodiode
// (output A2/K2), a light-triggered thyristor (output A2/K2/G2) or a photo-TRIAC (output T1/T2, gate G2 where drawn). Each half is read in its own wire gap; here the two become
// one device, A/K from the diode. Halves left without a partner keep their own reading only when they carry a tag of their own.
const OPTO = {
  phototransistor: {type: 'optocoupler', ids: {}, what: '光敏三极管', out: 'C/E', feature: 'phototransistor'},
  photodiode: {type: 'optocouplerDiode', ids: {A: 'A2', K: 'K2'}, what: '光敏二极管', out: 'A2/K2', feature: 'photodiode'},
  photothyristor: {type: 'optocouplerThyristor', ids: {A: 'A2', K: 'K2', G: 'G2'}, what: '光控晶闸管', out: 'A2/K2、门极 G2', feature: 'photothyristor'},
  phototriac: {type: 'optocouplerTriac', ids: {G: 'G2'}, what: '光控双向晶闸管', out: 'T1/T2', feature: 'phototriac'}};
// A bipolar transistor with a damper (freewheeling) diode: a diode on a short branch beside the transistor, its leads joined by two
// cross links to the collector and emitter wires outside the transistor, pointing against the transistor's own conduction (NPN:
// anode at the emitter, cathode at the collector; PNP the other way round). The two become one device with the transistor's C, B, E.
// A diode pointing the same way as the transistor, or one wired across only one of its leads, stays a diode of its own.
export function pairDampers(devices, lines, H) {
  const gone = new Set(), made = [];
  // A damper read inside a transistor's envelope already holds its diode: the same triangle read again on its own axis goes.
  for (const t of devices.filter(d => d.envelope && /Damper$/.test(d.type))) {
    const o = {x: t.envelope.x + t.envelope.w / 2, y: t.envelope.y + t.envelope.h / 2}, r = (t.envelope.w + t.envelope.h) / 4;
    for (const d of devices) if (d.generic && d.type === 'diode' && (!d.tag || d.tag === t.tag) && d.ports.every(p => dist(p, o) < r + 0.5 * H)) gone.add(d);
  }
  for (const t of devices.filter(d => d.generic && /^(npn|pnp|nmos|pmos)$/.test(d.type) && d.span)) {
    const A = t.vertical ? 'y' : 'x', B = t.vertical ? 'x' : 'y', port = id => t.ports.find(p => p.id === id);
    // A MOSFET's drain and source stand where a transistor's collector and emitter do; N channel: body diode cathode at the drain.
    const mos = /mos$/.test(t.type), [hiId, loId] = mos ? ['D', 'S'] : ['C', 'E'], cathodeHi = t.type === 'npn' || t.type === 'nmos';
    const c = port(hiId)?.[A], e = port(loId)?.[A];
    if (c === undefined || e === undefined) continue;
    const toC = Math.sign(c - e);
    // A line lying on an axis (bjt wire or diode leg) that covers a stretch along it.
    const onAxis = (axis, from, to) => lines.some(l => Math.abs(l.a[B] - axis) < 0.3 * H && Math.abs(l.b[B] - axis) < 0.3 * H &&
      lo(l, A) <= Math.min(from, to) + 0.5 * H && hi(l, A) >= Math.max(from, to) - 0.5 * H);
    const mates = devices.filter(d => !gone.has(d) && d !== t && d.generic && d.type === 'diode' && d.span && d.vertical === t.vertical &&
      !(d.evidence || []).some(v => /led/.test(v.feature)) && (!d.tag || !t.tag || d.tag === t.tag) &&
      Math.abs(d.axis - t.axis) > 1.5 * H && Math.abs(d.axis - t.axis) < 10 * H).flatMap(d => {
      // Cross links from the transistor's wire to the diode's axis, outside the transistor on its collector and emitter sides.
      const links = lines.filter(l => Math.abs(l.a[A] - l.b[A]) < 0.3 * H && [[l.a, l.b], [l.b, l.a]].some(([u, w]) => Math.abs(u[B] - t.axis) < 0.5 * H && Math.abs(w[B] - d.axis) < 0.5 * H))
        .map(l => (l.a[A] + l.b[A]) / 2);
      const tc = links.filter(k => (k - c) * toC > -0.5 * H).sort((u, w) => (u - w) * toC)[0], te = links.filter(k => (e - k) * toC > -0.5 * H).sort((u, w) => (w - u) * toC)[0];
      if (tc === undefined || te === undefined) return [];
      const pa = d.ports.find(p => p.id === 'A')?.[A], pk = d.ports.find(p => p.id === 'K')?.[A];
      if (pa === undefined || pk === undefined || [pa, pk].some(q => (q - tc) * toC > 0.5 * H || (te - q) * toC > 0.5 * H)) return [];
      // Against the transistor: NPN conducts C → E, so its damper's cathode faces the collector; PNP the other way round.
      const cathodeToC = (pk - pa) * toC > 0;
      if (cathodeToC !== cathodeHi) return [];
      const [nearC, nearE] = (pk - pa) * toC > 0 ? [pk, pa] : [pa, pk];
      if (!onAxis(t.axis, c, tc) || !onAxis(t.axis, e, te) || !onAxis(d.axis, nearC, tc) || !onAxis(d.axis, nearE, te)) return [];
      return [{d, gap: Math.abs(d.axis - t.axis)}];
    }).sort((u, w) => u.gap - w.gap);
    if (!mates.length) continue;
    const d = mates[0].d, tag = t.tag || d.tag, npn = t.type === 'npn', type = t.type + (mos ? 'Diode' : 'Damper');
    gone.add(t); gone.add(d);
    const box = {x: Math.min(t.box.x, d.box.x), y: Math.min(t.box.y, d.box.y)};
    box.w = Math.max(t.box.x + t.box.w, d.box.x + d.box.w) - box.x; box.h = Math.max(t.box.y + t.box.h, d.box.y + d.box.h) - box.y;
    const nch = t.type === 'nmos';
    made.push({...t, type, tag, box, maskBoxes: [...(t.maskBoxes || [t.box]), ...(d.maskBoxes || [d.box])],
      printedLabels: [...(t.printedLabels || []), ...(d.printedLabels || [])], displayName: '通用识别 · ' + type,
      description: mos
        ? `通用规则识别：${nch ? 'N' : 'P'} 沟道 MOSFET，漏极和源极之间旁边单独画一只反向二极管（体二极管，阳极接${nch ? '源极' : '漏极'}）；MOSFET 按栅极没有驱动处理，二极管按 ${nch ? 'S→D' : 'D→S'} 单向导通；待核对`
        : `通用规则识别：${npn ? 'NPN' : 'PNP'} 三极管，集电极和发射极之间并一只反向二极管（阻尼 / 续流二极管，阳极接${npn ? '发射极' : '集电极'}）；三极管按基极没有驱动处理，二极管按 ${npn ? 'E→C' : 'C→E'} 单向导通；待核对`,
      evidence: [...(t.evidence || []), {feature: (mos ? 'generic_mosfet_body_diode_' : 'generic_bjt_damper_diode_') + t.type + (tag ? '_tag' : ''), count: 2}]});
  }
  return [...devices.filter(d => !gone.has(d)), ...made].map(d => { if (!d.envelope) return d; const {envelope, ...rest} = d; return rest; });
}

export function pairOptocouplers(devices, H) {
  const leds = devices.filter(d => d.type === 'diode' && d.emitting), photos = devices.filter(d => OPTO[d.type] && d.light);
  const gone = new Set(), made = [];
  for (const led of leds) {
    const mate = photos.filter(p => !gone.has(p) && p.vertical === led.vertical && Math.sign(p.axis - led.axis) === led.emitting && Math.sign(led.axis - p.axis) === p.light &&
      Math.abs(p.axis - led.axis) < 10 * H && Math.min(p.span[1], led.span[1]) - Math.max(p.span[0], led.span[0]) > -H && (!led.tag || !p.tag || led.tag === p.tag))
      .sort((a, b) => Math.abs(a.axis - led.axis) - Math.abs(b.axis - led.axis))[0];
    if (!mate) continue;
    gone.add(led); gone.add(mate);
    const box = {x: Math.min(led.box.x, mate.box.x), y: Math.min(led.box.y, mate.box.y)};
    box.w = Math.max(led.box.x + led.box.w, mate.box.x + mate.box.w) - box.x; box.h = Math.max(led.box.y + led.box.h, mate.box.y + mate.box.h) - box.y;
    const tag = led.tag || mate.tag, o = OPTO[mate.type];
    // The receiver's own names (A, K, G) would clash with the diode's; printed names stay as they are.
    const out = mate.ports.map(p => o.ids[p.id] ? {...p, id: o.ids[p.id], label: p.label === p.id ? o.ids[p.id] : p.label} : p);
    made.push({type: o.type, tag: tag || '光耦（临时）', ...(tag ? {} : {temporaryTag: true}), box, maskBoxes: [box], generic: true, vertical: led.vertical, axis: led.axis, span: led.span,
      ...(mate.hiddenPorts ? {hiddenPorts: mate.hiddenPorts.map(id => o.ids[id] || id)} : {}),
      ports: [...led.ports, ...out], printedLabels: [...(led.printedLabels || []), ...(mate.printedLabels || [])],
      displayName: '通用识别 · 光耦', description: `通用规则识别：发光二极管的两个箭头指向旁边的${o.what}（光耦）；A/K 为输入、${o.out} 为输出；待核对`,
      evidence: [{feature: 'generic_optocoupler_led_arrows_' + o.feature + (tag ? '_tag' : ''), count: 4}]});
  }
  return [...devices.filter(d => !gone.has(d) && !((d.emitting || d.light) && !d.tag)), ...made].map(d => {
    if (d.emitting === undefined && d.light === undefined) return d;
    const {emitting, light, ...rest} = d; return rest;
  });
}
