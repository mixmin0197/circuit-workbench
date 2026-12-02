// Heating elements drawn as IEC 60617 / GB/T 4728 heating resistors: a narrow box split by three or more evenly spaced
// bars across it into cells narrower than the box is wide. A plain resistor box has no bars, a fuse has its bar along
// the box, and a terminal strip's cells are as wide as the strip, so none of them is read here.
//   - In its own housing (a box around the element, its leads entering from outside and the element's stubs ending
//     inside): the housing is the load. U/V/W (or L1/L2/L3) leads make a three-phase heater, L and N a single-phase
//     L/N heater, any other two leads a two-wire heater; a lead marked PE is the case earth.
//   - Without a housing of its own (in a wire, or inside a larger drawing such as a motor's): the element itself is a
//     two-wire heater whose ends take the leads drawn up to them.
// A short bar beside or below the element (the case or heat mark) is never a terminal. Ratings are not read or inferred.

const lo = (l, k) => Math.min(l.a[k], l.b[k]), hi = (l, k) => Math.max(l.a[k], l.b[k]);
const LEAD_LABEL = /^(?:[UVW][12]?|L[123]?|N|PE|\d{1,2}|[+-])$/;

export function recognizeHeaters({g, lines, blocks, tags, taken, H, tol, tagLetter}) {
  const straight = lines.filter(l => !l.filledEdge);
  const hs = straight.filter(l => Math.abs(l.a.y - l.b.y) < tol), vs = straight.filter(l => Math.abs(l.a.x - l.b.x) < tol);
  const inside = (q, r, m = 0) => q.x > r.x - m && q.x < r.x + r.w + m && q.y > r.y - m && q.y < r.y + r.h + m;
  const elements = [];
  for (const vertical of [false, true]) {
    // Long sides run along A; bars and end caps cross them along C.
    const A = vertical ? 'y' : 'x', C = vertical ? 'x' : 'y';
    const sides = (vertical ? vs : hs).filter(l => hi(l, A) - lo(l, A) > 1.5 * H && hi(l, A) - lo(l, A) < 12 * H);
    const across = vertical ? hs : vs;
    for (let i = 0; i < sides.length; i++) for (let j = 0; j < sides.length; j++) {
      const s1 = sides[i], s2 = sides[j], d = s2.a[C] - s1.a[C];
      if (d < 0.5 * H || d > 3 * H || Math.abs(lo(s1, A) - lo(s2, A)) > tol + 0.1 || Math.abs(hi(s1, A) - hi(s2, A)) > tol + 0.1) continue;
      const s = lo(s1, A), e = hi(s1, A), L = e - s;
      if (L < 1.8 * d || L > 8 * d) continue;
      const pos = [];
      for (const l of across) {
        if (Math.abs(lo(l, C) - s1.a[C]) > tol + 0.1 || Math.abs(hi(l, C) - s2.a[C]) > tol + 0.1 || l.a[A] < s - tol || l.a[A] > e + tol) continue;
        if (!pos.some(p => Math.abs(p - l.a[A]) < 0.3)) pos.push(l.a[A]);
      }
      pos.sort((u, v) => u - v);
      // Closed at both ends, three or more bars between, an even pitch, cells narrower than the element is wide.
      if (pos.length < 5 || Math.abs(pos[0] - s) > tol + 0.1 || Math.abs(pos.at(-1) - e) > tol + 0.1) continue;
      const pitch = L / (pos.length - 1);
      if (pitch > 0.8 * d || pos.slice(1).some((p, k) => Math.abs(p - pos[k] - pitch) > 0.35 * pitch)) continue;
      const box = vertical ? {x: s1.a.x, y: s, w: d, h: L} : {x: s, y: s1.a.y, w: L, h: d};
      if (!elements.some(el => Math.abs(el.box.x - box.x) < 0.5 && Math.abs(el.box.y - box.y) < 0.5)) elements.push({vertical, box, d, L, cells: pos.length - 1});
    }
  }
  if (!elements.length) return [];

  // Closed outlines that could house an element.
  const rects = [];
  const pathRects = (g.paths || []).filter(p => !p.filled && !p.dashed && p.w > 0 && p.h > 0 && (p.commands || []).length <= 6 &&
    p.commands.every(c => c[0] === 'Z' || ((c[0] === 'M' || c[0] === 'L') && (Math.abs(c[1] - p.x) < tol || Math.abs(c[1] - p.x - p.w) < tol) && (Math.abs(c[2] - p.y) < tol || Math.abs(c[2] - p.y - p.h) < tol))));
  for (const r of [...(g.rectangles || []), ...(g.shapes || []).filter(q => q.detected === 'rectangle'), ...pathRects])
    if (!r.filled && !r.curved && !r.dashed && !rects.some(q => Math.abs(q.x - r.x) < 0.5 && Math.abs(q.y - r.y) < 0.5 && Math.abs(q.w - r.w) < 0.5 && Math.abs(q.h - r.h) < 0.5)) rects.push({x: r.x, y: r.y, w: r.w, h: r.h});
  const curved = (g.paths || []).filter(p => (p.commands || []).some(c => c[0] === 'C' || c[0] === 'Q'));
  const textAt = b => b.center || {x: b.x + (b.w || 0) / 2, y: b.y - (b.h || 0) / 2};
  const dist = (q, r) => Math.hypot(Math.max(0, r.x - q.x, q.x - r.x - r.w), Math.max(0, r.y - q.y, q.y - r.y - r.h));

  const out = [];
  for (const el of elements) {
    const {box: eb, vertical, d} = el, A = vertical ? 'y' : 'x', C = vertical ? 'x' : 'y';
    const centre = {x: eb.x + eb.w / 2, y: eb.y + eb.h / 2};
    if (taken.concat(out.map(o => o.box)).some(r => inside(centre, r))) continue;
    // Stubs leaving the two end caps along the element's axis.
    const ends = [{[A]: eb[A], [C]: centre[C], dir: -1}, {[A]: eb[A] + (vertical ? eb.h : eb.w), [C]: centre[C], dir: 1}];
    const stub = end => straight.filter(l => (vertical ? Math.abs(l.a.x - l.b.x) < tol : Math.abs(l.a.y - l.b.y) < tol) && Math.abs(l.a[C] - end[C]) < tol + 0.2 &&
      (end.dir < 0 ? Math.abs(hi(l, A) - end[A]) < tol + 0.2 && lo(l, A) < end[A] - 0.5 * H : Math.abs(lo(l, A) - end[A]) < tol + 0.2 && hi(l, A) > end[A] + 0.5 * H))
      .sort((u, v) => (hi(v, A) - lo(v, A)) - (hi(u, A) - lo(u, A)))[0];
    const stubs = ends.map(stub);
    const reach = stubs.map((l, k) => l ? {...ends[k], [A]: ends[k].dir < 0 ? lo(l, A) : hi(l, A)} : null);
    // Its own housing: the smallest outline around it with nothing else drawn inside and leads entering from outside.
    const cluster = {x: Math.min(eb.x, ...reach.filter(Boolean).map(q => q.x)) - 1.2 * d, y: Math.min(eb.y, ...reach.filter(Boolean).map(q => q.y)) - 1.2 * d};
    cluster.w = Math.max(eb.x + eb.w, ...reach.filter(Boolean).map(q => q.x)) + 1.2 * d - cluster.x;
    cluster.h = Math.max(eb.y + eb.h, ...reach.filter(Boolean).map(q => q.y)) + 1.2 * d - cluster.y;
    const house = rects.filter(r => inside({x: eb.x, y: eb.y}, r) && inside({x: eb.x + eb.w, y: eb.y + eb.h}, r) && Math.max(r.w, r.h) < 8 * el.L && Math.min(r.w, r.h) < 6 * el.L)
      .sort((u, v) => u.w * u.h - v.w * v.h)[0];
    let ports = null, kind = 'element', pe = null;
    if (house && reach.every(q => !q || dist(q, {x: house.x + 0.3 * H, y: house.y + 0.3 * H, w: house.w - 0.6 * H, h: house.h - 0.6 * H}) === 0)) {
      const onEdge = q => inside(q, house, tol + 0.2) && !inside(q, house, -tol - 0.2);
      const stray = straight.some(l => inside(l.a, house, -tol - 0.2) && inside(l.b, house, -tol - 0.2) && !(inside(l.a, cluster) && inside(l.b, cluster))) ||
        curved.some(p => inside({x: p.x + p.w / 2, y: p.y + p.h / 2}, house, -tol));
      // Leads: lines ending on the outline and running away from it.
      const tails = [];
      for (const l of straight) for (const [q, o] of [[l.a, l.b], [l.b, l.a]]) {
        if (!onEdge(q) || inside(o, house, 0.2) || Math.hypot(o.x - q.x, o.y - q.y) < 0.5 * H) continue;
        const perp = (Math.abs(q.y - house.y) < tol + 0.2 || Math.abs(q.y - house.y - house.h) < tol + 0.2) ? Math.abs(o.x - q.x) < tol : Math.abs(o.y - q.y) < tol;
        if (perp && !tails.some(t => Math.hypot(t.x - q.x, t.y - q.y) < 1)) tails.push({x: q.x, y: q.y});
      }
      if (!stray && tails.length >= 2 && tails.length <= 5) {
        const labels = blocks.filter(b => LEAD_LABEL.test(String(b.text).trim())).map(b => ({t: String(b.text).trim(), q: textAt(b)}));
        for (const t of tails) {
          const lab = labels.filter(b => Math.hypot(b.q.x - t.x, b.q.y - t.y) < 2.2 * H).sort((u, v) => Math.hypot(u.q.x - t.x, u.q.y - t.y) - Math.hypot(v.q.x - t.x, v.q.y - t.y))[0];
          t.label = lab?.t || '';
        }
        const peTail = tails.find(t => t.label === 'PE'), feeds = tails.filter(t => t !== peTail).sort((u, v) => u.x - v.x || u.y - v.y);
        const phase = feeds.map(t => (t.label.match(/^(?:([UVW])[12]?|L([123]))$/) || []).slice(1).find(Boolean)).map(p => ({U: 1, V: 2, W: 3}[p] || Number(p) || 0));
        if (feeds.length === 3) {
          const order = phase.every(Boolean) && new Set(phase).size === 3 ? feeds.map((t, k) => [t, phase[k]]).sort((u, v) => u[1] - v[1]).map(u => u[0]) : feeds;
          ports = order.map((t, k) => ({id: ['U', 'V', 'W'][k], label: t.label || ['U', 'V', 'W'][k], x: t.x, y: t.y}));
          if (peTail) ports.push({id: 'PE', label: 'PE', x: peTail.x, y: peTail.y});
          kind = 'heater3';
        } else if (feeds.length === 2) {
          const ln = feeds.map(t => t.label);
          if (ln.includes('N') && ln.some(t => /^L[123]?$/.test(t))) {
            const [l, n] = ln[0] === 'N' ? [feeds[1], feeds[0]] : feeds;
            ports = [{id: 'L', label: l.label, x: l.x, y: l.y}, {id: 'N', label: 'N', x: n.x, y: n.y}];
            kind = 'immersionHeater';
          } else {
            ports = feeds.map((t, k) => ({id: String(k + 1), label: t.label || String(k + 1), x: t.x, y: t.y}));
            kind = 'heater';
          }
        }
        pe = peTail || null;
      }
    }
    let box = eb;
    if (ports) box = house;
    else {
      // No housing of its own: the element is the load, wired at the ends its leads reach.
      // Both stubs must lead on somewhere: stubs ending in the air inside an outline the rules above could not read say nothing.
      const onSeg = (q, l) => { const dx = l.b.x - l.a.x, dy = l.b.y - l.a.y, L2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((q.x - l.a.x) * dx + (q.y - l.a.y) * dy) / L2));
        return Math.hypot(l.a.x + t * dx - q.x, l.a.y + t * dy - q.y) < 0.6; };
      if (!stubs.every(Boolean) || !reach.every((q, k) => (g.primitives || []).some(l => l !== stubs[k] && onSeg(q, l)))) continue;
      ports = ends.map((q, k) => ({id: String(k + 1), label: String(k + 1), x: q.x, y: q.y}));
      kind = 'heater';
    }
    // Name: a heater tag (E, EH) printed beside it, else the caption that says it heats, else the cable feeding it.
    const tag = tags.filter(t => /^E/.test(tagLetter(t.code) || '') && dist(t, box) < 5 * H).sort((u, v) => dist(u, box) - dist(v, box))[0]?.code;
    const caption = blocks.filter(b => /加热|heat/i.test(String(b.text)) && textAt(b).y > box.y + box.h && textAt(b).y - box.y - box.h < 15 * H && Math.abs(textAt(b).x - (box.x + box.w / 2)) < Math.max(box.w, 8 * H))
      .sort((u, v) => Math.hypot(textAt(u).x - box.x - box.w / 2, textAt(u).y - box.y - box.h) - Math.hypot(textAt(v).x - box.x - box.w / 2, textAt(v).y - box.y - box.h))[0];
    const top = Math.min(...ports.map(p => p.y));
    // A housing's leads come straight down a cable; a bare element may sit among several cables' cores, so it takes none.
    const cable = box !== eb && tags.filter(t => tagLetter(t.code) === 'W' && t.y < top && top - t.y < 25 * H && ports.some(p => Math.abs(t.x - p.x) < 8 * H)).sort((u, v) => dist(u, box) - dist(v, box))[0];
    const name = tag || (caption ? String(caption.text).trim() + '（临时）' : (cable ? cable.code + '·' : '') + '加热器（临时）');
    const typeName = {heater3: '三相加热器', immersionHeater: 'L/N 加热器', heater: '两线加热器'}[kind];
    out.push({
      type: kind, tag: name, temporaryTag: !tag, generic: true, displayName: '通用识别 · ' + typeName,
      box, maskBoxes: [box], ports, hiddenPorts: kind === 'heater3' && !pe ? ['PE'] : [],
      description: (ports.length && box !== eb ? '外壳内的加热元件（方框加 ' + el.cells + ' 格横栅）' : '加热元件（方框加 ' + el.cells + ' 格横栅）') +
        '；通用规则认成' + typeName + (kind === 'heater3' && !pe ? '，没有画 PE 引线，PE 端隐藏' : '') + '；不读也不推断功率、电压，待核对',
      evidence: [{feature: box === eb ? 'generic_heating_element' : 'generic_heating_element_in_housing', count: el.cells}],
    });
  }
  return out;
}
