// Surge protective devices (IEC 61643 SPDs) drawn as an outline, solid or dashed, around their protective elements:
//   - a varistor (IEC 60617 S00559): a resistor box crossed by a slanted line that runs out past both of its sides;
//   - a gas discharge tube: a small circle with marks drawn inside it.
// A fuse is a box in the wire with nothing slanted through it, and a lamp has no outline around it, so neither is read here.
// The outline must carry a protection tag (letter F, IEC 81346-2). Its terminals are the leads drawn onto the outline,
// named by the marks printed at them; the marks decide the kind:
//   L1/L2/L3 (+N) three-phase, L and N single-phase, + and - two-pole DC, the same numbers on two opposite sides a
//   signal line protector (the side marked LINE is the input). PE leads are the earth side; 11/12/14 the remote-signal
//   changeover. Terminals the drawing does not show stay hidden. Surge levels, clamping and ratings are not read.
// A bus line protector (CAN, RS-485) adds to the two protected signal pairs two unprotected tracks run straight through
// the housing, each with an earth mark drawn beside it at both ends (IEC 60417-5017 earth or 5020 frame), for the bus
// ground and the cable screen. The earth line from the protective elements crosses both and is dot-bonded to one of
// them; that track is the one tied to the housing's earth (the DIN rail), the other only passes through.

const lo = (l, k) => Math.min(l.a[k], l.b[k]), hi = (l, k) => Math.max(l.a[k], l.b[k]);
const LEAD = /^(?:L[123]?|N|PE|\(?[+\-−]\)?|\d{1,2})$/;
const norm = t => String(t).trim().replace(/−/g, '-');

// Straight strokes merged across the gaps of a dash pattern, so dashed outlines read as whole edges.
function mergedEdges(lines, tol, gapMax) {
  const out = [];
  for (const [A, C] of [['x', 'y'], ['y', 'x']]) {
    const byC = new Map();
    for (const l of lines) {
      if (Math.abs(l.a[C] - l.b[C]) > tol || hi(l, A) - lo(l, A) < 0.3) continue;
      const k = Math.round(l.a[C] * 2) / 2;
      let key = [...byC.keys()].find(q => Math.abs(q - k) <= tol);
      if (key === undefined) { key = k; byC.set(key, []); }
      byC.get(key).push([lo(l, A), hi(l, A), l.a[C]]);
    }
    for (const segs of byC.values()) {
      segs.sort((u, v) => u[0] - v[0]);
      let cur = null;
      for (const [s, e, c] of segs) {
        if (cur && s <= cur.e + gapMax) cur.e = Math.max(cur.e, e);
        else { if (cur) out.push(cur); cur = {A, c, s, e}; }
      }
      if (cur) out.push(cur);
    }
  }
  return out;
}

// Closed axis-aligned outlines: two horizontal and two vertical edges meeting at the four corners.
function outlines(edges, tol, minSide, maxSide) {
  const hs = edges.filter(e => e.A === 'x' && e.e - e.s >= minSide && e.e - e.s <= maxSide + 2 * tol);
  const vs = edges.filter(e => e.A === 'y' && e.e - e.s >= minSide && e.e - e.s <= maxSide + 2 * tol);
  const near = (a, b) => Math.abs(a - b) <= tol + 0.3;
  const out = [];
  for (const top of hs) for (const bot of hs) {
    if (bot.c - top.c < minSide || bot.c - top.c > maxSide || !near(top.s, bot.s) || !near(top.e, bot.e)) continue;
    // Sides may run on past a corner (a lead leaving along the edge line); the top and bottom fix the corners.
    const side = x => vs.some(v => near(v.c, x) && v.s <= top.c + tol + 0.3 && v.e >= bot.c - tol - 0.3);
    if (side(top.s) && side(top.e)) out.push({x: top.s, y: top.c, w: top.e - top.s, h: bot.c - top.c});
  }
  return out;
}

// Two pass-through tracks with earth marks at both ends, one of them dot-bonded to the earth line inside the housing.
// axis is the coordinate across the terminal edges ('y': terminals on top and bottom). Returns the tracks in order
// (the unbonded one first, the bonded one second), the earth kind of each, and the PE port where the earth line meets
// a side of the housing, or null when the drawing does not show all of this.
function busTracks({g, f, axis, all, signal, allStrokes, H, tol}) {
  const A = axis, C = A === 'y' ? 'x' : 'y', e0 = f[A], e1 = f[A] + (A === 'y' ? f.h : f.w), c0 = f[C], c1 = f[C] + (A === 'y' ? f.w : f.h);
  const near = (a, b, t = 0.6) => Math.abs(a - b) < t;
  const free = all.filter(p => p.out && !signal.includes(p));
  const pairs = free.filter(p => p.side === A + '0').map(p => [p, free.find(q => q.side === A + '1' && near(q[C], p[C]))]).filter(([, q]) => q)
    .sort((u, v) => u[0][C] - v[0][C]);
  if (pairs.length !== 2) return null;
  const along = l => Math.abs(l.a[C] - l.b[C]) < tol, across = l => Math.abs(l.a[A] - l.b[A]) < tol;
  const len = l => Math.hypot(l.a.x - l.b.x, l.a.y - l.b.y);
  // The track runs unbroken from edge to edge.
  const unbroken = c => {
    const segs = allStrokes.filter(l => along(l) && near(l.a[C], c, tol + 0.3)).map(l => [Math.max(e0, lo(l, A)), Math.min(e1, hi(l, A))]).filter(([s, e]) => e > s)
      .sort((u, v) => u[0] - v[0]);
    let reach = e0;
    for (const [s, e] of segs) { if (s > reach + 0.3) return false; reach = Math.max(reach, e); }
    return reach >= e1 - 0.3;
  };
  // Bars square to the track, collinear pieces joined.
  const bars = [];
  for (const l of allStrokes.filter(l => across(l) && len(l) > 0.05 * H).sort((u, v) => lo(u, C) - lo(v, C))) {
    const k = (l.a[A] + l.b[A]) / 2, b = bars.find(b => near(b.k, k, tol) && lo(l, C) <= b.c1 + 0.1 && hi(l, C) >= b.c0 - 0.1);
    if (b) { b.c0 = Math.min(b.c0, lo(l, C)); b.c1 = Math.max(b.c1, hi(l, C)); } else bars.push({k, c0: lo(l, C), c1: hi(l, C)});
  }
  for (const b of bars) { b.w = b.c1 - b.c0; b.m = (b.c0 + b.c1) / 2; }
  // An earth mark beside the track near one edge: a stem along the track ending on the middle of a bar, then shorter
  // centred bars beyond it (earth) or at least three short slanted hatch strokes off it (frame); returns the kind.
  const mark = (c, edge) => {
    for (const bar of bars) {
      if (bar.w < 0.3 * H || bar.w > 1.5 * H || Math.abs(bar.k - edge) > 2.5 * H || bar.k < e0 || bar.k > e1) continue;
      // Beside the track, not across it.
      if (!(bar.c1 < c - 0.1 || bar.c0 > c + 0.1) || Math.min(Math.abs(bar.c0 - c), Math.abs(bar.c1 - c)) > 1.5 * H) continue;
      const stem = allStrokes.find(l => along(l) && Math.abs(l.a[C] - bar.m) < 0.15 * bar.w && hi(l, A) - lo(l, A) >= 0.25 * H &&
        (near(lo(l, A), bar.k, 0.2) || near(hi(l, A), bar.k, 0.2)));
      if (!stem) continue;
      const dir = near(hi(stem, A), bar.k, 0.2) ? 1 : -1;
      const beyond = bars.filter(b => b !== bar && Math.abs(b.m - bar.m) < 0.15 * bar.w && b.w < 0.85 * bar.w && (b.k - bar.k) * dir > 0.05 && (b.k - bar.k) * dir <= 0.5 * bar.w);
      if (beyond.length) return '接地';
      const hatch = allStrokes.filter(l => !along(l) && !across(l) && len(l) >= 0.1 * bar.w && len(l) <= 0.6 * bar.w &&
        [l.a, l.b].some(q => near(q[A], bar.k, 0.2) && q[C] > bar.c0 - 0.2 && q[C] < bar.c1 + 0.2) && (hi(l, A) + lo(l, A) - 2 * bar.k) * dir > 0);
      if (hatch.length >= 3) return '机壳接地';
    }
    return null;
  };
  const tracks = [];
  for (const [p, q] of pairs) {
    const c = (p[C] + q[C]) / 2, m0 = mark(c, e0), m1 = mark(c, e1);
    if (!unbroken(c) || !m0 || m0 !== m1) return null;
    tracks.push([p, q, m0, c]);
  }
  // The earth line across both tracks inside the housing, with a connection dot on exactly one of them.
  for (const l of allStrokes.filter(l => across(l) && l.a[A] > e0 + 0.5 && l.a[A] < e1 - 0.5)) {
    const k = (l.a[A] + l.b[A]) / 2;
    if (!tracks.every(t => lo(l, C) < t[3] - 0.3 && hi(l, C) > t[3] + 0.3)) continue;
    const dotted = tracks.filter(t => (g.dots || []).some(d => near(d[C], t[3]) && near(d[A], k)));
    if (dotted.length !== 1) continue;
    const order = dotted[0] === tracks[0] ? [tracks[1], tracks[0]] : tracks;
    // PE where the earth line reaches a side of the housing.
    const ends = [lo(l, C), hi(l, C)], side = [c0, c1].find(s => ends.some(e => Math.abs(e - s) <= 0.5 * H));
    const pe = side === undefined ? null : {id: 'PE', label: 'PE', [C]: side, [A]: k};
    return {tracks: order.map(t => [t[0], t[1], t[2]]), pe, bonded: tracks.indexOf(dotted[0]) + 1};
  }
  return null;
}

export function recognizeSurgeProtectors({g, lines, circles = [], blocks, tags, taken, H, tol, tagLetter}) {
  const straight = lines.filter(l => !l.filledEdge);
  const allStrokes = (g.primitives || []).filter(l => !l.filledEdge);
  const inside = (q, r, m = 0) => q.x > r.x - m && q.x < r.x + r.w + m && q.y > r.y - m && q.y < r.y + r.h + m;
  const textAt = b => b.center || {x: b.x + (b.w || 0) / 2, y: b.y - (b.h || 0) / 2};
  const dist = (q, r) => Math.hypot(Math.max(0, r.x - q.x, q.x - r.x - r.w), Math.max(0, r.y - q.y, q.y - r.y - r.h));
  // Element boxes from whole strokes; outlines also across the gaps of a dash pattern.
  const solid = mergedEdges(allStrokes, tol, tol), edges = mergedEdges(allStrokes, tol, 1.2 * H);
  // Solid rectangles drawn as one path count as outlines too.
  const rects = [...(g.rectangles || []), ...(g.shapes || []).filter(q => q.detected === 'rectangle')].filter(r => !r.curved && !r.filled && r.w > 0 && r.h > 0);
  for (const r of rects) for (const E of [solid, edges]) E.push({A: 'x', c: r.y, s: r.x, e: r.x + r.w}, {A: 'x', c: r.y + r.h, s: r.x, e: r.x + r.w}, {A: 'y', c: r.x, s: r.y, e: r.y + r.h}, {A: 'y', c: r.x + r.w, s: r.y, e: r.y + r.h});

  // Varistors: a small box with a slanted stroke through it, both ends of the stroke outside the box on opposite sides.
  const boxes = outlines(solid, tol, 0.4 * H, 4 * H).filter(b => Math.max(b.w, b.h) >= 1.3 * Math.min(b.w, b.h));
  const elements = [];
  for (const b of boxes) {
    const through = straight.some(l => {
      const dx = Math.abs(l.a.x - l.b.x), dy = Math.abs(l.a.y - l.b.y);
      if (dx < 0.25 * Math.hypot(dx, dy) || dy < 0.25 * Math.hypot(dx, dy)) return false;
      // Clearly past the outline: a stroke that only joins two corners is a cross-out, not a varistor.
      const out = q => !inside(q, b, Math.max(tol, 0.1 * Math.min(b.w, b.h)));
      if (!out(l.a) || !out(l.b)) return false;
      // Opposite sides across the box's width, and the stroke passes through its middle third.
      const across = b.w < b.h ? 'x' : 'y', along = across === 'x' ? 'y' : 'x', w = across === 'x' ? b.w : b.h;
      const c0 = b[across], c1 = c0 + w, a0 = b[along], a1 = a0 + (along === 'x' ? b.w : b.h);
      if (!(lo(l, across) < c0 + 0.1 && hi(l, across) > c1 - 0.1)) return false;
      const t = (c0 + w / 2 - l.a[across]) / ((l.b[across] - l.a[across]) || 1e-9), m = l.a[along] + t * (l.b[along] - l.a[along]);
      return m > a0 && m < a1 && Math.hypot(dx, dy) < 3 * Math.max(b.w, b.h);
    });
    if (through) elements.push({kind: 'varistor', x: b.x + b.w / 2, y: b.y + b.h / 2});
  }
  // Gas discharge tubes: a small round outline with marks inside it (electrodes, dots or arrows).
  // Round outlines also come as stroked rings (an inner and an outer edge), which the plain circle finder leaves out.
  const rings = (g.contours || []).filter(c => {
    const pts = c.points || [], r = (c.w + c.h) / 4, cx = c.x + c.w / 2, cy = c.y + c.h / 2;
    if (pts.length < 12 || Math.abs(c.w - c.h) > 0.2 * Math.max(c.w, c.h)) return false;
    const d = pts.map(q => Math.hypot(q.x - cx, q.y - cy) / r);
    return d.every(v => v > 0.7 && v < 1.1) && d.filter(v => v > 0.9).length >= d.length / 2;
  });
  for (const p of circles.concat(rings)) {
    if (p.w < 0.5 * H || p.w > 4 * H || Math.abs(p.w - p.h) > 0.25 * p.w) continue;
    const marks = allStrokes.filter(l => inside(l.a, p, -0.1) && inside(l.b, p, -0.1) && Math.hypot(l.a.x - l.b.x, l.a.y - l.b.y) > 0.15 * p.w);
    const cx = p.x + p.w / 2, cy = p.y + p.h / 2;
    if (marks.length >= 2 && !elements.some(e => Math.hypot(e.x - cx, e.y - cy) < 0.5 * p.w)) elements.push({kind: 'gdt', x: cx, y: cy});
  }
  if (!elements.length) return [];

  const frames = outlines(edges, tol, 3 * H, 35 * H);
  const used = [], out = [];
  const labels = blocks.map(b => ({t: norm(b.text), q: textAt(b), h: b.h})).filter(b => LEAD.test(b.t) || /^1[124]$/.test(b.t));
  for (const el of elements) {
    if (used.some(f => inside(el, f))) continue;
    // The outermost outline around the element that holds nothing another rule has read and is not a page-size border.
    const around = frames.filter(f => inside(el, f, -0.3 * H) && !taken.some(r => inside({x: r.x + r.w / 2, y: r.y + r.h / 2}, f, -0.2)))
      .sort((u, v) => v.w * v.h - u.w * u.h);
    let picked = null;
    for (const f of around) {
      const tag = tags.filter(t => /^F/.test(tagLetter(t.code) || '') && dist(t, f) < 6 * H).sort((u, v) => dist(u, f) - dist(v, f))[0];
      if (!tag) continue;
      // Leads: strokes square to an edge that end on it (or cross it) and run on outside the outline.
      const onSide = q => [['y', f.y], ['y', f.y + f.h], ['x', f.x], ['x', f.x + f.w]].find(([k, v]) => Math.abs(q[k] - v) < tol + 0.3 &&
        (k === 'y' ? q.x > f.x + 0.2 && q.x < f.x + f.w - 0.2 : q.y > f.y + 0.2 && q.y < f.y + f.h - 0.2));
      const ports = [];
      for (const l of straight) {
        const vert = Math.abs(l.a.x - l.b.x) < tol, horiz = Math.abs(l.a.y - l.b.y) < tol;
        if (!vert && !horiz) continue;
        const A = vert ? 'y' : 'x', C = vert ? 'x' : 'y', edgesA = vert ? [f.y, f.y + f.h] : [f.x, f.x + f.w];
        // Square to the edge and between its corners (the outline's own strokes lie along the edges).
        if (l.a[C] < f[C] + 0.5 || l.a[C] > f[C] + (vert ? f.w : f.h) - 0.5) continue;
        for (const [k, e] of edgesA.entries()) {
          if (lo(l, A) > e + tol + 0.3 || hi(l, A) < e - tol - 0.3) continue;
          const outward = k ? hi(l, A) - e : e - lo(l, A), inward = k ? e - lo(l, A) : hi(l, A) - e;
          const q = {[A]: e, [C]: l.a[C]};
          let p = ports.find(p => Math.hypot(p.x - q.x, p.y - q.y) < 1);
          if (!p) ports.push(p = {...q, side: A + k, outward: 0, inward: 0});
          p.outward = Math.max(p.outward, outward); p.inward = Math.max(p.inward, inward);
        }
      }
      // A lead runs on outside the outline; a stub inside one, ending on the edge, is a terminal only where 11/12/14 is printed.
      for (const p of ports) p.out = p.outward >= 0.5 * H;
      for (let i = ports.length - 1; i >= 0; i--) if (!ports[i].out && !(ports[i].inward >= 0.5 * H && ports[i].outward < tol + 0.3)) ports.splice(i, 1);
      const okFor = (p, b) => p.out || /^1[124]$/.test(b.t);
      const nearest = p => labels.filter(b => okFor(p, b) && Math.hypot(b.q.x - p.x, b.q.y - p.y) < 2.5 * H)
        .sort((u, v) => Math.hypot(u.q.x - p.x, u.q.y - p.y) - Math.hypot(v.q.x - p.x, v.q.y - p.y))[0];
      for (const p of ports) { p.mark = nearest(p); p.label = p.mark?.t || ''; }
      // A printed mark names one terminal: where it is the nearest mark of several, the nearest of them keeps it.
      for (const p of ports) if (p.mark && ports.some(q => q !== p && q.mark === p.mark &&
        Math.hypot(q.mark.q.x - q.x, q.mark.q.y - q.y) < Math.hypot(p.mark.q.x - p.x, p.mark.q.y - p.y))) p.label = '';
      // Marks printed in a row beside a row of terminals on one edge go in order, so a mark set off by half a pitch is not lost.
      for (const side of new Set(ports.map(p => p.side + p.out))) {
        const row = ports.filter(p => p.side + p.out === side), along = side[0] === 'y' ? 'x' : 'y';
        const marks = [...new Set(row.map(p => labels.filter(b => okFor(p, b) && Math.hypot(b.q.x - p.x, b.q.y - p.y) < 2.5 * H)).flat())];
        if (row.length > 1 && marks.length === row.length) {
          row.sort((u, v) => u[along] - v[along]); marks.sort((u, v) => u.q[along] - v.q[along]);
          row.forEach((p, k) => { p.label = marks[k].t; });
        }
      }
      const leads = ports.filter(p => p.label && (p.out || /^1[124]$/.test(p.label)));
      if (leads.length >= 2) { picked = {f, tag, leads, all: ports}; break; }
    }
    if (!picked) continue;
    const {f, tag, leads, all} = picked;
    const by = t => leads.filter(p => p.label === t);
    const one = t => by(t)[0];
    const pe = by('PE'), status = ['11', '12', '14'].map(one);
    const port = (id, p) => p ? {id, label: p.label, x: p.x, y: p.y} : null;
    let type = null, ports = [], ids = [], busNote = null;
    if (['L1', 'L2', 'L3'].every(one)) {
      type = 'spdACThree'; ids = ['L1', 'L2', 'L3', 'N', 'PE1', 'PE2', '11', '12', '14'];
      ports = [port('L1', one('L1')), port('L2', one('L2')), port('L3', one('L3')), port('N', one('N')), port('PE1', pe[0]), port('PE2', pe[1]), ...status.map((p, k) => port(['11', '12', '14'][k], p))];
    } else if ((one('L') || one('L1')) && one('N') && !one('L2')) {
      type = 'spdACSingle'; ids = ['L', 'N', 'PE1', 'PE2', '11', '12', '14'];
      ports = [port('L', one('L') || one('L1')), port('N', one('N')), port('PE1', pe[0]), port('PE2', pe[1]), ...status.map((p, k) => port(['11', '12', '14'][k], p))];
    } else if ((one('+') || one('(+)')) && (one('-') || one('(-)'))) {
      type = status.every(Boolean) ? 'spdDCFeedStatus' : 'spdDCFeed'; ids = ['P', 'PO', 'M', 'MO', 'PE', '14', '11', '12'];
      ports = [port('P', one('+') || one('(+)')), port('PO', one('+') && one('(+)')), port('M', one('-') || one('(-)')), port('MO', one('-') && one('(-)')), port('PE', pe[0]),
        ...[status[2], status[0], status[1]].map((p, k) => port(['14', '11', '12'][k], p))];
    } else {
      // Signal line protector: the same numbers on two opposite sides, line side marked LINE.
      const num = leads.filter(p => /^\d{1,2}$/.test(p.label) && !['11', '12', '14'].includes(p.label));
      for (const axis of ['y', 'x']) {
        const a = num.filter(p => p.side === axis + '0'), b = num.filter(p => p.side === axis + '1');
        const pairs = a.map(p => [p, b.find(q => q.label === p.label)]).filter(([, q]) => q).sort((u, v) => u[0][axis === 'y' ? 'x' : 'y'] - v[0][axis === 'y' ? 'x' : 'y']);
        if (!pairs.length) continue;
        const line = blocks.find(t => /^LINE$/i.test(String(t.text).trim()) && inside(textAt(t), f));
        const lineNear0 = line ? Math.abs(textAt(line)[axis] - f[axis]) < Math.abs(textAt(line)[axis] - f[axis] - (axis === 'y' ? f.h : f.w)) : true;
        type = 'signalSPD'; ids = ['IN1', 'OUT1', 'IN2', 'OUT2', 'PE'];
        ports = [];
        pairs.slice(0, 2).forEach(([p, q], k) => { const [i, o] = lineNear0 ? [p, q] : [q, p]; ports.push(port('IN' + (k + 1), i), port('OUT' + (k + 1), o)); });
        ports.push(port('PE', pe[0]));
        const bus = pairs.length === 2 && busTracks({g, f, axis, all, signal: pairs.flat(), allStrokes, H, tol});
        if (bus) {
          type = 'canSurge4'; ids = ['IN1', 'OUT1', 'IN2', 'OUT2', 'G1IN', 'G1OUT', 'G2IN', 'G2OUT', 'PE'];
          ports = ports.filter(p => p && p.id !== 'PE');
          bus.tracks.forEach(([p, q, kind], k) => { const [i, o] = lineNear0 ? [p, q] : [q, p];
            ports.push({id: 'G' + (k + 1) + 'IN', label: kind, x: i.x, y: i.y}, {id: 'G' + (k + 1) + 'OUT', label: kind, x: o.x, y: o.y}); });
          ports.push(pe[0] ? port('PE', pe[0]) : bus.pe);
          busNote = bus;
        }
        break;
      }
    }
    if (!type) continue;
    ports = ports.filter(Boolean);
    const hidden = ids.filter(id => !ports.some(p => p.id === id));
    used.push(f);
    const name = {spdACThree: '三相＋N 防雷器', spdACSingle: '单相交流防雷器', spdDCFeed: '直流防雷器', spdDCFeedStatus: '直流防雷器（带遥信）', signalSPD: '信号防雷器', canSurge4: 'CAN 总线防雷器'}[type];
    const found = [...new Set(elements.filter(e => inside(e, f)).map(e => e.kind))].map(k => ({varistor: '压敏电阻（方框斜穿一线）', gdt: '放电管（圆圈内有电极）'}[k])).join('、');
    out.push({type, tag: tag.code, generic: true, displayName: '通用识别 · ' + name, box: f, maskBoxes: [f], ports, hiddenPorts: hidden,
      description: 'F 位号的外壳里画着' + found + '；通用规则认成' + name + '，端子按引线旁的标记' + (hidden.length ? '，图上没画的 ' + hidden.join('/') + ' 端隐藏' : '') + '；不计算浪涌和钳位电压，待核对',
      evidence: [{feature: 'generic_surge_element_in_housing', count: elements.filter(e => inside(e, f)).length}]});
    if (busNote) {
      const d = out[out.length - 1];
      d.description = 'F 位号的外壳里画着' + found + '，两路信号之外还有两路贯通线，两头旁边各画着接地记号；放电管的接地线只在第 ' + busNote.bonded +
        ' 路贯通线上有连接点（G2，与导轨接地相连），另一路只贯通（G1）；通用规则认成 CAN 总线防雷器（两路信号＋地线、屏蔽贯通）' +
        (hidden.length ? '，图上没画的 ' + hidden.join('/') + ' 端隐藏' : '') + '；不计算浪涌、阻抗和 CAN 协议，待核对';
      d.evidence.push({feature: 'generic_bus_spd_two_earth_marked_through_tracks_one_dot_bonded', count: 2});
    }
  }
  return out;
}
