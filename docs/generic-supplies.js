// Supply potentials that arrive from another sheet.
// A drawn cross-sheet arrow (triangle, printed /sheet-column reference, a lead running into the page) whose tip
// touches the lead is an incoming conductor. The potential name printed beside it decides what it carries:
//   - L1, L2, L3 (with an optional N) under one name stem, e.g. 690V-L1-2 … 690V-N-2: a three-phase supply
//   - one phase (L, L1 … L3) and N under one stem, e.g. AUX-L / AUX-N: a single-phase supply
//   - one positive (L+, +24V, 24V, L8, P24) and one negative (M, M1, 0V, GND, L-) under one stem,
//     e.g. PUMP-24V / PUMP-0V or L7 / M2: a DC control supply
// Only arrows stacked next to each other (one name per arrow) form a supply, and every stem must be unambiguous:
// two positives or two neutrals under one stem form nothing. The result is the same ideal page-boundary source
// the solver already uses for a standalone page; whole-document linkage switches it off once the upstream sheet
// is connected through the same arrows. Same-text labels without an arrow and a printed reference are never linked.
import {offPageReferences} from './document-network.js?v=public-generic-symbols-v2';

const STEM = '((?:.*[-_./ ])?)';
const SUFFIX = '(?:[-_.]\\d{1,2})?';
const PHASE = new RegExp(`^${STEM}L([123]?)${SUFFIX}$`);
const NEUTRAL = new RegExp(`^${STEM}N${SUFFIX}$`);
const POSITIVE = new RegExp(`^${STEM}(L\\+|\\+|\\+?\\d+(?:[.,]\\d+)?V(?:DC)?|L\\d{1,2}|P\\d{1,2})$`);
const NEGATIVE = new RegExp(`^${STEM}(L-|-|0V(?:DC)?|GND|M\\d{0,2})$`);

// What a printed potential name can be. A bare L1 is a phase or a control rail: its partner decides.
function roles(name) {
  const s = String(name).toUpperCase().replace(/\s+/g, ''), out = [];
  let m;
  if ((m = s.match(PHASE))) out.push({role: 'phase', stem: m[1], phase: m[2] || ''});
  if ((m = s.match(NEUTRAL))) out.push({role: 'neutral', stem: m[1]});
  if ((m = s.match(POSITIVE)) && !/^0/.test(m[2])) out.push({role: 'positive', stem: m[1]});
  if ((m = s.match(NEGATIVE))) out.push({role: 'negative', stem: m[1]});
  return out;
}

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// The arrow's tip touches the lead on an incoming arrow; on an outgoing one the lead ends at its base.
function incoming(g, point) {
  const tri = (g.paths || []).filter(p => p.filled && p.w >= 3 && p.h >= 3 && p.w < 15 && p.h < 15 && dist({x: p.x + p.w / 2, y: p.y + p.h / 2}, point) < 9)
    .sort((a, b) => dist({x: a.x + a.w / 2, y: a.y + a.h / 2}, point) - dist({x: b.x + b.w / 2, y: b.y + b.h / 2}, point))[0];
  if (!tri) return false;
  const pts = [];
  for (const c of tri.commands || []) if (c[0] === 'M' || c[0] === 'L') { const q = {x: c[1], y: c[2]}; if (!pts.some(o => dist(o, q) < 0.3)) pts.push(q); }
  if (pts.length !== 3) return false;
  const size = Math.max(tri.w, tri.h), d = pts.map(q => dist(q, point)).sort((a, b) => a - b);
  return d[0] < 0.25 * size && d[1] > 0.5 * size;
}

export function recognizeSupplies({g, blocks, existing = [], H, options = {}}) {
  // An endpoint some other recognizer already gave a port (a specialist's supply, a device terminal) stays theirs.
  const claimed = existing.filter(d => d.type !== 'pageBoundary').flatMap(d => d.ports || []);
  const arrows = offPageReferences(g, blocks, options)
    .filter(r => r.signal && !claimed.some(p => dist(p, r.point) < 0.85))
    .map(r => {
      const lead = (g.primitives || []).filter(l => !l.dashed && (dist(l.a, r.point) < 0.5 || dist(l.b, r.point) < 0.5)).sort((a, b) => dist(b.a, b.b) - dist(a.a, a.b))[0];
      return {r, vertical: lead ? Math.abs(lead.a.x - lead.b.x) < Math.abs(lead.a.y - lead.b.y) : false, roles: roles(r.signal)};
    })
    .filter(a => a.roles.length && incoming(g, a.r.point));
  // Stacks: incoming arrows on parallel leads, side by side, each within a few text heights of the next.
  const groups = [];
  for (const vertical of [false, true]) {
    const along = vertical ? 'y' : 'x', across = vertical ? 'x' : 'y';
    const list = arrows.filter(a => a.vertical === vertical).sort((a, b) => a.r.point[across] - b.r.point[across]);
    for (const a of list) {
      const last = groups.find(gr => gr.vertical === vertical && gr.items.some(b => Math.abs(b.r.point[along] - a.r.point[along]) < 3 * H) &&
        a.r.point[across] - gr.items[gr.items.length - 1].r.point[across] < 6 * H);
      if (last) last.items.push(a); else groups.push({vertical, items: [a]});
    }
  }
  // A page whose supply another recognizer already drew (e.g. from a labelled supply box) keeps that one source per potential.
  const known = new Set(existing.filter(d => ['dc', 'ac', 'threephase'].includes(d.type))
    .flatMap(d => [...String(d.tag || '').split(/\s*\/\s*/), ...(d.ports || []).map(p => p.label)]).map(t => String(t || '').trim().toUpperCase()).filter(Boolean));
  const out = [], used = new Set();
  const pick = (items, role, stem, phase) => items.filter(a => !used.has(a) && a.roles.some(o => o.role === role && o.stem === stem && (phase === undefined || o.phase === phase)));
  const fresh = list => list.every(([a]) => !known.has(String(a.r.signal).trim().toUpperCase()));
  for (const {items} of groups) {
    const stems = [...new Set(items.flatMap(a => a.roles.map(o => o.stem)))];
    for (const stem of stems) {
      const [p1, p2, p3, n] = [pick(items, 'phase', stem, '1'), pick(items, 'phase', stem, '2'), pick(items, 'phase', stem, '3'), pick(items, 'neutral', stem)];
      if (p1.length === 1 && p2.length === 1 && p3.length === 1 && n.length <= 1) {
        const ports = [[p1[0], 'L1'], [p2[0], 'L2'], [p3[0], 'L3'], ...(n.length ? [[n[0], 'N']] : [])];
        if (fresh(ports)) out.push(make('threephase', ports, n.length ? [] : ['N']));
        ports.forEach(([a]) => used.add(a));
        continue;
      }
      // A neutral beside one phase is single-phase AC; beside two or three phases it is not settled here.
      const phases = pick(items, 'phase', stem);
      if (phases.length === 1 && n.length === 1 && !pick(items, 'positive', stem).filter(a => a !== phases[0]).length) {
        const ports = [[phases[0], 'P'], [n[0], 'N']];
        if (fresh(ports)) out.push(make('ac', ports, []));
        used.add(phases[0]); used.add(n[0]);
        continue;
      }
      const pos = pick(items, 'positive', stem), neg = pick(items, 'negative', stem);
      if (pos.length === 1 && neg.length === 1 && pos[0] !== neg[0] && !n.length) {
        const ports = [[pos[0], 'P'], [neg[0], 'N']];
        if (fresh(ports)) out.push(make('dc', ports, []));
        used.add(pos[0]); used.add(neg[0]);
      }
    }
  }
  // The supply's own ports now end those arrows; a plain cross-sheet terminal at the same point would be a second endpoint.
  const points = out.flatMap(d => d.ports);
  for (let i = existing.length - 1; i >= 0; i--) {
    const d = existing[i];
    if (d.type === 'pageBoundary' && (d.ports || []).some(p => points.some(q => dist(p, q) < 0.85))) existing.splice(i, 1);
  }
  return out;

  function make(type, ports, hiddenPorts) {
    const P = ports.map(([a, id]) => ({id, label: a.r.signal, x: a.r.point.x, y: a.r.point.y, side: 'in', reference: a.r.text}));
    const xs = P.map(p => p.x), ys = P.map(p => p.y), m = 0.8 * H;
    const names = P.map(p => p.label);
    return {
      type, tag: names.join(' / '), generic: true, displayName: '通用识别 · 跨页电源接口',
      box: {x: Math.min(...xs) - m, y: Math.min(...ys) - m, w: Math.max(...xs) - Math.min(...xs) + 2 * m, h: Math.max(...ys) - Math.min(...ys) + 2 * m},
      // A boundary masks no artwork: the leads run on from its ports into the page.
      maskBoxes: [], ports: P, hiddenPorts, state: true, boundary: true, simulationBoundary: 'ideal-cross-sheet-supply',
      description: '跨页来线 ' + P.map(p => p.label + (p.reference ? '（' + p.reference + '）' : '')).join('、') +
        '；通用规则按电位名认成本页的理想' + ({dc: '直流', ac: '单相交流', threephase: '三相'})[type] + '电源接口，整份文档里上游页接通后自动停用；不推断电压和容量，待核对',
      evidence: [{feature: 'generic_supply_arrows', count: P.length}],
    };
  }
}
