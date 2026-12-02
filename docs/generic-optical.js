// Optical fibre interfaces among the interface boxes generic-boxes.js has read.
// A fibre link has no IEC 60617 symbol of its own on circuit sheets; drawings mark it by the connector family printed at the
// box (IEC 61754 types: SC, LC, ST, FC, MU, E2000, MPO/MTP, MT-RJ, with polish PC / UPC / APC, mode SM / MM / OM1–5 / OS1–2,
// and DX / SX for duplex / simplex), as "LC/PC/MM-DX", "LC-SC" or "FC/APC". A box with that mark whose leads run straight
// through it (in on one side, out at the same place on the opposite side) is a fibre coupler, an adapter in a patch panel;
// a box whose two leads run straight to such a coupler, or that carries the mark itself, is a fibre port of a device.
// Light does not conduct: both keep their leads as independent optical ports (medium 'optical'), never as wires.

const BOXES = /^(?:fieldSignal2|fieldSignal3|fieldDevice10|signalInterface1|signalChannel5)$/;
const FAMILY = '(?:SC|LC|ST|FC|MU|E2000|MPO|MTP|MT-?RJ)';
const QUALIFIER = '(?:U?PC|APC|SM|MM|OM[1-5]|OS[12]|DX|SX|DUPLEX|SIMPLEX)';
// A bare family name ("ST" is also a GB temperature-switch code) is not enough: a qualifier or a second family must follow.
const CONNECTOR = new RegExp(`^${FAMILY}(?:(?:[/\\-]${QUALIFIER})+|-${FAMILY}(?:[/\\-]${QUALIFIER})*)$`, 'i');
const textAt = b => b.center || {x: b.x + (b.w || 0) / 2, y: b.y - (b.h || 0) / 2};

export function isConnectorFamily(t) { return CONNECTOR.test(String(t).trim()); }

export function refineOptical(devs, {g, blocks, H, tol}) {
  const strokes = g.primitives || [];  // dashed fibre runs included
  const straight = l => Math.abs(l.a.x - l.b.x) < tol || Math.abs(l.a.y - l.b.y) < tol;
  const marks = blocks.filter(b => isConnectorFamily(b.text)).map(b => ({t: String(b.text).trim(), p: textAt(b), b}));
  // The connector mark sits with the box: inside it, or outside within a few text heights to the left or above (beside the tag).
  const markOf = r => marks.filter(({p, b}) => {
    const dx = Math.max(0, r.x - p.x - (b.w || 0) / 2, p.x - (b.w || 0) / 2 - r.x - r.w), dy = Math.max(0, r.y - p.y, p.y - r.y - r.h);
    return Math.hypot(dx, dy) < 3 * H && (p.x < r.x + r.w && p.y < r.y + r.h);
  }).sort((u, v) => Math.hypot(u.p.x - r.x, u.p.y - r.y) - Math.hypot(v.p.x - r.x, v.p.y - r.y))[0];
  // Leads leaving each side of the outline: straight strokes that start on the edge and run outward.
  const leadsOf = r => {
    const out = {top: [], bottom: [], left: [], right: []};
    for (const l of strokes) {
      if (!straight(l)) continue;
      const vertical = Math.abs(l.a.x - l.b.x) < tol, lo = vertical ? Math.min(l.a.y, l.b.y) : Math.min(l.a.x, l.b.x), hi = vertical ? Math.max(l.a.y, l.b.y) : Math.max(l.a.x, l.b.x);
      if (hi - lo < 0.8 * H) continue;
      const at = vertical ? l.a.x : l.a.y, [s0, s1] = vertical ? [r.x, r.x + r.w] : [r.y, r.y + r.h];
      if (at < s0 + tol || at > s1 - tol) continue;
      const [e0, e1] = vertical ? [r.y, r.y + r.h] : [r.x, r.x + r.w];
      const side = Math.abs(hi - e0) < tol ? (vertical ? 'top' : 'left') : Math.abs(lo - e1) < tol ? (vertical ? 'bottom' : 'right') : null;
      if (side && !out[side].some(q => Math.abs(q - at) < tol)) out[side].push(at);
    }
    for (const k in out) out[k].sort((u, v) => u - v);
    return out;
  };
  const numberAt = (r, side, at) => {
    const vertical = side === 'top' || side === 'bottom', edge = {top: r.y, bottom: r.y + r.h, left: r.x, right: r.x + r.w}[side];
    const outward = side === 'top' || side === 'left' ? -1 : 1;
    return blocks.map(b => ({t: String(b.text).trim(), p: textAt(b)})).filter(({t, p}) => /^\d{1,3}$/.test(t) &&
      Math.abs((vertical ? p.x : p.y) - at) < 1.4 * H && ((vertical ? p.y : p.x) - edge) * outward > -1.5 * H && ((vertical ? p.y : p.x) - edge) * outward < 2.5 * H)
      .sort((u, v) => Math.abs((vertical ? u.p.x : u.p.y) - at) - Math.abs((vertical ? v.p.x : v.p.y) - at))[0]?.t || '';
  };

  // Couplers: a connector mark, and exactly two leads straight through the box.
  const couplers = [];
  for (const d of devs) {
    if (!d.generic || !BOXES.test(d.type) || !d.box) continue;
    const r = d.box, mark = markOf(r);
    if (!mark) continue;
    const L = leadsOf(r);
    for (const [a, b, vertical] of [['top', 'bottom', true], ['left', 'right', false]]) {
      const pairs = L[a].filter(x => L[b].some(y => Math.abs(x - y) < tol));
      if (pairs.length !== 2 || L[a].length !== 2 || L[b].length !== 2 || L[vertical ? 'left' : 'top'].length || L[vertical ? 'right' : 'bottom'].length) continue;
      const nums = pairs.map(x => numberAt(r, a, x) || numberAt(r, b, x));
      const at = (side, x) => vertical ? {x, y: side === a ? r.y : r.y + r.h} : {x: side === a ? r.x : r.x + r.w, y: x};
      const [sa, sb] = vertical ? ['上侧', '下侧'] : ['左侧', '右侧'];
      const section = nums.every(Boolean) ? nums.join('/') : '';
      d.type = 'opticalCoupler2';
      d.ports = pairs.flatMap((x, i) => [{id: 'T' + (i + 1), label: (nums[i] ? nums[i] + ' · ' : '') + sa, ...at(a, x)}, {id: 'B' + (i + 1), label: (nums[i] ? nums[i] + ' · ' : '') + sb, ...at(b, x)}]);
      delete d.hiddenPorts;
      d.medium = 'optical';
      d.ratings = {...(d.ratings || {}), model: mark.t};
      if (section) d.section = section;
      d.displayName = '通用识别 · 双芯光纤耦合器' + (section ? ' · ' + section : '');
      d.description = '通用规则识别：方框旁印光纤连接器型号 ' + mark.t + '，两芯各自从一侧进、同一位置从对侧出（光纤耦合器 / 适配器）；每芯两侧光学贯通，芯间独立，光纤不导电；待核对';
      d.evidence = [...(d.evidence || []), {feature: 'generic_optical_connector_mark_pass_through', count: 2}];
      couplers.push({d, vertical, a, b, pairs, nums});
      break;
    }
  }

  // A run along one line from p to q, solid or dashed: no gap longer than 2 text heights, mostly inked.
  const runBetween = (vertical, at, from, to) => {
    const lo = Math.min(from, to), hi = Math.max(from, to);
    const segs = strokes.filter(l => vertical ? Math.abs(l.a.x - at) < tol && Math.abs(l.b.x - at) < tol : Math.abs(l.a.y - at) < tol && Math.abs(l.b.y - at) < tol)
      .map(l => vertical ? [Math.min(l.a.y, l.b.y), Math.max(l.a.y, l.b.y)] : [Math.min(l.a.x, l.b.x), Math.max(l.a.x, l.b.x)])
      .map(([u, v]) => [Math.max(lo, u), Math.min(hi, v)]).filter(([u, v]) => v > u).sort((u, v) => u[0] - v[0]);
    let end = lo, ink = 0;
    for (const [u, v] of segs) { if (u - end > 2 * H) return false; ink += Math.max(0, v - Math.max(end, u)); end = Math.max(end, v); }
    return hi - end <= 2 * H && ink > 0.6 * (hi - lo);
  };

  // Ports: a two-lead box run straight to both cores of one coupler side, or a two-lead box with a connector mark of its own.
  for (const d of devs) {
    if (!d.generic || !BOXES.test(d.type) || !d.box || (d.ports || []).length !== 2) continue;
    const r = d.box, [p, q] = d.ports;
    let hit = null;
    for (const c of couplers) {
      const along = c.vertical ? 'x' : 'y', across = c.vertical ? 'y' : 'x';
      if (Math.abs(p[across] - q[across]) > tol) continue;
      const order = [p, q].sort((u, v) => u[along] - v[along]);
      if (order.some((e, i) => Math.abs(e[along] - c.pairs[i]) > tol)) continue;
      const above = order[0][across] < c.d.box[across];
      const side = above ? c.a : c.b, ports = c.d.ports.filter(e => e.id.startsWith(side === c.a ? 'T' : 'B'));
      if (order.every((e, i) => runBetween(c.vertical, c.pairs[i], e[across], ports[i][across]))) { hit = {c, order, side}; break; }
    }
    const mark = hit ? null : markOf(r);
    if (!hit && !mark) continue;
    const words = blocks.filter(b => { const t = textAt(b); return t.x > r.x && t.x < r.x + r.w && t.y > r.y && t.y < r.y + r.h; }).map(b => String(b.text).trim());
    const io = i => words.includes(i ? 'OUT' : 'IN') ? (i ? 'OUT' : 'IN') : '';
    const order = hit ? hit.order : [p, q];
    d.type = 'opticalEndpoint2';
    d.ports = order.map((e, i) => {
      const own = /^\d{1,3}$/.test(e.label || '') ? e.label : String(i + 1), fibre = hit?.c.nums[i] ? '光纤' + hit.c.nums[i] : '';
      return {id: String(i + 1), label: [io(i) ? own + ' · ' + io(i) : '', fibre].filter(Boolean).join(' · ') || own, x: e.x, y: e.y};
    });
    delete d.hiddenPorts;
    d.medium = 'optical';
    if (hit) {
      const peers = hit.c.d.ports.filter(e => e.id.startsWith(hit.side === hit.c.a ? 'T' : 'B'));
      d.fibreRuns = d.ports.map((e, i) => ({port: e.id, peer: hit.c.d, peerPort: peers[i].id, points: [{x: e.x, y: e.y}, {x: peers[i].x, y: peers[i].y}]}));
    }
    if (mark) d.ratings = {...(d.ratings || {}), model: mark.t};
    if (d.temporaryTag || /（临时）$/.test(d.tag || '') || !d.tag) { d.tag = '光纤接口（临时）'; d.temporaryTag = true; }
    d.displayName = '通用识别 · 光纤设备端口';
    d.description = '通用规则识别：' + (hit ? '方框的两根引线沿直线（实线或虚线）分别接到光纤耦合器 ' + (hit.c.d.tag || '') + ' 同一侧的两芯' : '方框旁印光纤连接器型号 ' + mark.t) +
      '；两条独立光纤端口，不导电，不推断设备内部转发或协议；待核对';
    d.evidence = [...(d.evidence || []), {feature: hit ? 'generic_optical_run_to_coupler' : 'generic_optical_connector_mark', count: 2}];
  }
}
