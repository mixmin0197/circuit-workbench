// Humidity switches (hygrostats), read from a contact the wire-gap scan already found and the "RH" printed beside it.
//
// IEC 60617 draws a sensing switch as a contact worked from a small box that names the quantity sensed. For humidity
// the box (or the text beside the contact) reads RH, %RH, φ, 湿度 or HUMIDITY. Two drawings are read:
//   * three terminals: the blade hinges on the common lead (L) on the contact's axis; one output continues on the axis,
//     the other leaves the gap as a short stroke square to the axis that turns into a lead parallel to it. The blade is
//     drawn resting on the side stroke, so that output (3) is closed below the setpoint and the axis output (2) closes
//     when the humidity reaches it: the library's L/2/3 humidity changeover. A blade that does not touch the side
//     stroke is not read (the drawing then does not say which output is closed at rest), nor taken for two terminals.
//   * two terminals: a make contact closes on rising humidity, the library's two-terminal humidity switch. A break
//     contact has no library type and keeps its reading, but its RH box is not taken for a pull knob.
// A setpoint printed beside it (SETTINGS:60%, 设定值 60%) is carried over. Every result is a candidate for review.
const HUMID_TEXT = /^(?:%\s*RH|RH\s*%?|φ|湿度|HUMIDITY|HYGRO(?:STAT)?)$/i;
const SETPOINT_TEXT = /^(?:SET(?:TING)?S?|SP|设定值?)\s*[:：=]?\s*(\d+(?:\.\d+)?)\s*%\s*(?:RH)?$/i;
const CONTACT = /^(?:button|contact|limit)(?:NO|NC)$/;

const len = l => Math.hypot(l.b.x - l.a.x, l.b.y - l.a.y);
const segDist = (p, l) => {
  const dx = l.b.x - l.a.x, dy = l.b.y - l.a.y, L2 = dx * dx + dy * dy;
  const t = L2 ? Math.max(0, Math.min(1, ((p.x - l.a.x) * dx + (p.y - l.a.y) * dy) / L2)) : 0;
  return Math.hypot(p.x - l.a.x - t * dx, p.y - l.a.y - t * dy);
};
// Distance between two strokes: 0 where they cross.
const cross = (o, p, q) => (p.x - o.x) * (q.y - o.y) - (p.y - o.y) * (q.x - o.x);
const segSeg = (u, v) => cross(u.a, u.b, v.a) * cross(u.a, u.b, v.b) < 0 && cross(v.a, v.b, u.a) * cross(v.a, v.b, u.b) < 0 ? 0 :
  Math.min(segDist(u.a, v), segDist(u.b, v), segDist(v.a, u), segDist(v.b, u));

export function refineHygrostats(devs, {g, blocks, H}) {
  const solid = (g.primitives || []).filter(l => !l.dashed && len(l) > 0.05 * H);
  const textAt = b => b.center || {x: b.x + b.w / 2, y: b.y - b.h / 2};
  const words = blocks.map(b => ({b, t: String(b.text).trim(), q: textAt(b)}));
  const near = (box, q, r) => q.x > box.x - r && q.x < box.x + box.w + r && q.y > box.y - r && q.y < box.y + box.h + r;
  for (const d of devs) {
    if (!CONTACT.test(d.type) || d.ports?.length !== 2 || !d.box || !d.span || d.actuator) continue;
    const rh = words.find(w => HUMID_TEXT.test(w.t) && near(d.box, w.q, 3 * H));
    if (!rh) continue;
    const A = d.vertical ? 'y' : 'x', C = d.vertical ? 'x' : 'y', c = d.axis, [s0, s1] = d.span, gap = s1 - s0;
    // Blade: the longest slanted stroke hinged on one end of the gap, on the axis.
    const ends = [{[A]: s0, [C]: c}, {[A]: s1, [C]: c}];
    const blade = solid.filter(l => Math.abs(l.a[C] - l.b[C]) > 0.15 * H && Math.abs(l.a[A] - l.b[A]) > 0.3 * gap &&
      [l.a, l.b].some(q => ends.some(e => Math.hypot(q.x - e.x, q.y - e.y) < 0.5 * H))).sort((u, v) => len(v) - len(u))[0];
    const setpoint = words.filter(w => SETPOINT_TEXT.test(w.t.replace(/\s+/g, ' ')) && near(d.box, w.q, 12 * H))
      .sort((u, v) => Math.hypot(u.q.x - rh.q.x, u.q.y - rh.q.y) - Math.hypot(v.q.x - rh.q.x, v.q.y - rh.q.y))
      .map(w => Number(w.t.match(SETPOINT_TEXT)[1])).find(v => v > 0 && v <= 100);
    // Printed terminal names: the nearest short text beside each lead, a few character heights out from the contact.
    const used = new Set([rh.b]);
    const leadOut = (p, dir) => ({a: p, b: {[A]: p[A] + dir * 3 * H, [C]: p[C]}});
    const label = (seg, fallback) => {
      const hit = words.filter(w => !used.has(w.b) && /^[0-9A-Z]{1,3}$/i.test(w.t) && w.t !== d.tag && segDist(w.q, seg) < 2.2 * H)
        .sort((u, v) => segDist(u.q, seg) - segDist(v.q, seg))[0];
      if (!hit) return fallback;
      used.add(hit.b);
      return hit.t;
    };
    let third = null;
    if (blade) {
      const hingeAt0 = [blade.a, blade.b].some(q => Math.hypot(q.x - ends[0].x, q.y - ends[0].y) < 0.5 * H);
      const hinge = hingeAt0 ? ends[0] : ends[1], farEnd = hingeAt0 ? ends[1] : ends[0], out = Math.sign(farEnd[A] - hinge[A]);
      const free = Math.hypot(blade.a.x - hinge.x, blade.a.y - hinge.y) > Math.hypot(blade.b.x - hinge.x, blade.b.y - hinge.y) ? blade.a : blade.b;
      const side = Math.sign(free[C] - c);
      // Side stroke: square to the axis, in the far half of the gap, touched by the blade, running out on the blade's side.
      const stubs = solid.filter(l => l !== blade && Math.abs(l.a[A] - l.b[A]) < 0.15 * H && len(l) > 0.6 * H && len(l) < 6 * H &&
        l.a[A] > s0 - 0.5 * H && l.a[A] < s1 + 0.5 * H && Math.abs(l.a[A] - hinge[A]) > 0.3 * gap)
        .map(l => { const [n, f] = Math.abs(l.a[C] - c) < Math.abs(l.b[C] - c) ? [l.a, l.b] : [l.b, l.a]; return {l, n, f, touched: segSeg(l, blade) < 0.4 * H}; })
        .filter(s => Math.sign(s.f[C] - c) === side && Math.abs(s.n[C] - c) < 1.5 * H).sort((u, v) => v.touched - u.touched);
      for (const s of stubs) {
        // Its lead: parallel to the axis from the stroke's outer end, running the same way as the axis output.
        const lead = solid.find(l => Math.abs(l.a[C] - l.b[C]) < 0.15 * H && Math.abs(l.a[C] - s.f[C]) < 0.3 * H && len(l) > 0.6 * H &&
          [l.a, l.b].some(q => Math.hypot(q.x - s.f.x, q.y - s.f.y) < 0.3 * H) &&
          Math.sign((Math.abs(l.a[A] - s.f[A]) > Math.abs(l.b[A] - s.f[A]) ? l.a : l.b)[A] - s.f[A]) === out);
        if (lead) { third = {at: {x: s.f.x, y: s.f.y}, lead, stub: s.l, touched: s.touched}; break; }
      }
      // A third lead the blade does not rest on: the drawing does not say which output is closed, so it is left as read.
      if (third && !third.touched) { d.sensing = 'humidity'; continue; }
      if (third) {
        const common = d.ports.reduce((u, v) => Math.hypot(u.x - hinge.x, u.y - hinge.y) < Math.hypot(v.x - hinge.x, v.y - hinge.y) ? u : v);
        const axisOut = d.ports.find(p => p !== common);
        const labels = {L: label(leadOut(common, -out), 'L'), 2: label(leadOut(axisOut, out), '2'), 3: label(third.lead, '3')};
        const pts = [d.box, third.lead, rh.b].flatMap(o => o.a ? [o.a, o.b] : [{x: o.x, y: o.y}, {x: o.x + (o.w || 0), y: o.y + (o.h || 0)}]);
        const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
        const box = {x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys)};
        Object.assign(d, {type: 'hygrostat3', box, maskBoxes: [box], displayName: '通用识别 · hygrostat3',
          ports: [{...common, id: 'L', label: labels.L}, {...axisOut, id: '2', label: labels[2]}, {...third.at, id: '3', label: labels[3]}],
          description: '通用规则识别：湿度转换开关（旁注' + rh.t + '；刀片画在侧边输出上，低于设定值 L–3 接通，达到设定值 L–2 接通）' +
            (setpoint ? '；原图设定 ' + setpoint + '%RH' : '') + '；待核对',
          evidence: [...(d.evidence || []), {feature: 'generic_humidity_text_changeover', count: 3}]});
        delete d.ref; delete d.contactPair;
        if (setpoint) d.setpoint = setpoint;
        continue;
      }
    }
    if (/NO$/.test(d.type)) {
      Object.assign(d, {type: 'hygrostat', displayName: '通用识别 · hygrostat',
        ports: d.ports.map((p, k) => ({...p, id: String(k + 1), label: label(leadOut(p, Math.sign(p[A] - (s0 + s1) / 2) || 1), (d.printedLabels || [])[k] || String(k + 1))})),
        description: '通用规则识别：湿度开关（常开，旁注' + rh.t + '，达到设定值闭合）' + (setpoint ? '；原图设定 ' + setpoint + '%RH' : '') + '；待核对',
        evidence: [...(d.evidence || []), {feature: 'generic_humidity_text_contact', count: 1}]});
      delete d.ref; delete d.contactPair;
      if (setpoint) d.setpoint = setpoint;
    } else d.sensing = 'humidity';  // no library type for a break contact; its RH box is no hand actuator
  }
  return devs;
}
