// Transformers and instrument transformers, drawn the IEC 60617 / GB/T 4728 ways:
//  1. two windings of arc humps facing each other (multi-line form), optionally with core lines between them;
//  2. two equal circles overlapping or touching (single-line form, and the compact multi-line form);
//  3. a ring threaded by a straight conductor (current transformer).
// Three-winding forms: three equal circles overlapping each other (S00845), one winding facing two to four windings side by side on
// the other side (three to five windings in all), and a conductor threading two to four rings in a row (a current transformer with that many cores, such as
// metering and protection, IEC 61869-2 terminals 1S1/1S2, 2S1/2S2 … 4S1/4S2).
// Tapped windings: a lead leaves a winding at a joint between two humps, on the outer side (IEC 60617 transformer with a tapped winding).
// One tapped winding with no winding facing it is an auto-transformer (S00847); one circle with an overlapping arc is its single-line form (S00846).
// Primary and secondary are told apart by terminal marks, voltages printed beside the windings, and only then by
// position (top / left first); a guess by position is flagged. All results are candidates for the user to confirm.

const dist = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
const textAt = b => b.center || {x: b.x + b.w / 2, y: b.y - b.h / 2};

const PORTS = {
  transformer: [['P1', 'P2'], ['S1', 'S2']],
  currentTA: [['P1', 'P2'], ['S1', 'S2']],
  voltageTV: [['A', 'X'], ['a', 'x']],
  boxTransformer: [['A', 'B', 'C'], ['a', 'b', 'c', 'n']],
  transformer3: [['P1', 'P2'], ['1S1', '1S2'], ['2S1', '2S2']],
  currentTA2: [['P1', 'P2'], ['1S1', '1S2'], ['2S1', '2S2']],
  currentTA3: [['P1', 'P2'], ['1S1', '1S2'], ['2S1', '2S2'], ['3S1', '3S2']],
  currentTA4: [['P1', 'P2'], ['1S1', '1S2'], ['2S1', '2S2'], ['3S1', '3S2'], ['4S1', '4S2']],
  transformer4: [['P1', 'P2'], ['1S1', '1S2'], ['2S1', '2S2'], ['3S1', '3S2']],
  transformer5: [['P1', 'P2'], ['1S1', '1S2'], ['2S1', '2S2'], ['3S1', '3S2'], ['4S1', '4S2']],
  autoTransformer: [['P1', 'N'], ['S1', 'S2', 'S3']],
  transformerTap: [['P1', 'PT1', 'PT2', 'PT3', 'P2'], ['S1', 'ST1', 'ST2', 'ST3', 'S2']],
};
const NAMES = {transformer: '变压器', currentTA: '电流互感器', voltageTV: '电压互感器', boxTransformer: '三相变压器', transformer3: '三绕组变压器', currentTA2: '双二次绕组电流互感器', currentTA3: '三个二次绕组的电流互感器', currentTA4: '四个二次绕组的电流互感器', transformer4: '四绕组变压器（三个二次绕组）', transformer5: '五绕组变压器（四个二次绕组）', autoTransformer: '自耦变压器', transformerTap: '带抽头的变压器'};

const LABEL = /^(?:[1-4]S[1-3]|d[an]|[PSHXK][1-4]|[kKlL]|[1-9]|1[0-2]|[AXaxBCbcNn]|[12][UVW][12]?|[UVW][12]?|[uvw]|1\.[1-4]|2\.[1-4]|0)$/;
// +1: primary mark, -1: secondary mark (IEC 61869 P/S, ANSI H/X, GB A-X / a-x, IEC 60076 1U / 2U).
const side = t => /^(?:P[12]|H[1-4]|[AXBC]|1[UVW]\d?|K|k|1\.\d)$/.test(t) ? 1 : /^(?:S[12]|[1-4]S[1-3]|d[an]|X[1-4]|[axbcn]|[23][UVW]\d?|L|l|[23]\.\d)$/.test(t) ? -1 : 0;
const volts = s => { const m = String(s).replace(',', '.').match(/^(\d+(?:\.\d+)?)\s*(k?)V(?:\s*AC|~)?$/i); return m ? Number(m[1]) * (m[2] ? 1000 : 1) : null; };

// The one index whose score beats every other, or -1.
const best = (xs, better) => xs.findIndex((x, i) => xs.every((y, j) => j === i || better(x, y)));

function decidePrimary(groups, blocks, H, fallback = 0) {
  // groups: [{labels: [...], centre, reach}], two or three of them. Returns {index, guessed, by}.
  const mark = groups.map(g => g.labels.reduce((k, t) => k + side(t || ''), 0));
  let k = best(mark, (x, y) => x > y);
  if (k >= 0) return {index: k, guessed: false, by: 'terminal_marks'};
  const v = groups.map(g => Math.max(0, ...blocks.filter(b => volts(b.text) !== null && dist(textAt(b), g.centre) < g.reach + 4 * H).map(b => volts(b.text))));
  k = best(v, (x, y) => x > y);
  if (k >= 0) return {index: k, guessed: false, by: 'voltage_text'};
  const n = groups.map(g => Math.min(99, ...g.labels.filter(t => /^\d+$/.test(t || '')).map(Number)));
  k = best(n, (x, y) => x < y);
  if (k >= 0 && n.every(x => x < 99)) return {index: k, guessed: false, by: 'terminal_numbers'};
  return {index: fallback, guessed: true, by: 'position'};
}

// Secondaries in the order their marks give (1S before 2S, a-x before da-dn, 2U before 3U), even when only one of two is marked; otherwise as drawn.
// Three or four groups: each marked group takes the place its mark names (3S → third), the unmarked ones fill the rest as drawn.
function orderSecondaries(groups) {
  const key = g => Math.min(99, ...g.map(e => { const t = e.label || '', m = t.match(/^([1-9])S\d$/) || t.match(/^([2-9])[UVW]/) || t.match(/^([23])\.\d$/);
    return m ? Number(m[1]) : /^d[an]$/.test(t) ? 9 : /^[ax]$/.test(t) ? 1 : 99; }));
  if (groups.length > 2) {
    const ks = groups.map(key), marked = ks.filter(k => k < 99);
    if (!marked.length || new Set(marked).size < marked.length || marked.some(k => k > groups.length)) return {groups, guessed: true};
    const slots = Array(groups.length).fill(null), rest = groups.filter((_, i) => ks[i] === 99);
    groups.forEach((g, i) => { if (ks[i] < 99) slots[ks[i] - 1] = g; });
    return {groups: slots.map(g => g || rest.shift()), guessed: marked.length < groups.length, partial: marked.length < groups.length};
  }
  const [a, b] = groups.map(key);
  if (a === b) return {groups, guessed: true};
  // With one group marked, the other takes the remaining place: a group marked 2S goes second, one marked 1S first.
  const aFirst = a < 99 && b < 99 ? a < b : a < 99 ? a <= 1 : b > 1;
  return {groups: aFirst ? groups : [groups[1], groups[0]], guessed: false};
}

const MAX_CORES = 4;

function chooseType3(letters, labels) {
  return /^TA/.test(letters) && labels.includes('P1') ? 'currentTA2' : 'transformer3';
}

function chooseType(letters, labels, leads) {
  if (leads >= 3) return 'boxTransformer';
  if (/^TV/.test(letters)) return 'voltageTV';
  if (/^TA/.test(letters) && labels.includes('P1') && labels.includes('S1')) return 'currentTA';
  return 'transformer';
}

function build({type, tag, box, prim, sec, more = [], decision, why, note, extra = {}}) {
  const ids = PORTS[type];
  // 引线在元件框边上被截断，端子点要落在框边上才能接上导线：框内的点移到最近的框边。
  const edge = p => {
    const d = [[p.x - box.x, 'x', box.x], [box.x + box.w - p.x, 'x', box.x + box.w], [p.y - box.y, 'y', box.y], [box.y + box.h - p.y, 'y', box.y + box.h]];
    if (d.some(([v]) => v < 0)) return {x: p.x, y: p.y};
    const [, axis, v] = d.sort((a, b) => a[0] - b[0])[0];
    return axis === 'x' ? {x: v, y: p.y} : {x: p.x, y: v};
  };
  const ports = [prim, sec, ...more].flatMap((g, i) => g.map((p, k) => { const id = p.id || ids[i][k]; return {id, label: p.label || id, ...edge(p)}; })).filter(p => p.id);
  const notes = [decision.guessed ? '一次/二次侧按位置推定（上或左为一次侧），请确认' : '', note || ''].filter(Boolean);
  return {type, tag, box, maskBoxes: [box], ports, generic: true, ...extra, ...(decision.guessed ? {primaryGuessed: true} : {}),
    displayName: '通用识别 · ' + type, description: '通用规则识别：' + NAMES[type] + '（' + why.text + '）；不计算变比；' + (notes.length ? notes.join('；') + '；' : '') + '待核对',
    evidence: [{feature: 'generic_transformer_' + why.feature + '_' + decision.by + (tag ? '_tag' : ''), count: ports.length}]};
}

// Terminals of an auto-transformer in order along its winding: end, taps, end. The common end is the one marked 0 / N / X, or the
// low end of the voltages printed at every terminal; without either, the end farther from the taps (step-down: the taps lie
// nearer the end fed). The input goes across the whole winding (step-down); the taps are outputs, the one nearest the input first.
const COMMON = /^(?:0|0V|N|X|x|n)$/;
// The voltage printed beside a terminal's lead (230, 230V, 0.4kV), nearest first, measured to the lead from the winding out.
const LEVEL = /^(\d+(?:[.,]\d+)?)\s*(k?)(V)?(?:\s*AC|~)?$/i;
const toSegment = (q, a, b) => { const dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / L)) : 0;
  return Math.hypot(q.x - a.x - t * dx, q.y - a.y - t * dy); };
function levelAt(t, blocks, H) {
  const d = b => toSegment(textAt(b), t, t.far || t);
  const b = blocks.filter(b => LEVEL.test(String(b.text).trim()) && d(b) < 2 * H).sort((u, v) => d(u) - d(v))[0];
  if (!b) return null;
  const text = String(b.text).trim(), m = text.match(LEVEL);
  return {v: Number(m[1].replace(',', '.')) * (m[2] ? 1000 : 1), volt: !!m[3], text};
}
function autoTransformer({tag, box, terms, blocks, H, why, extra = {}}) {
  // The voltage printed at a terminal (230, 230V, 0.4kV), nearest first; plain terminal numbers 1, 2, 3 count only with a 0 at one end.
  const lv = terms.map(t => levelAt(t, blocks, H)), ends = [0, terms.length - 1];
  const scale = lv.every(Boolean) && (lv.some(l => l.volt) || Math.min(...lv.map(l => l.v)) === 0);
  const rising = scale && lv.every((l, i) => !i || l.v > lv[i - 1].v), falling = scale && lv.every((l, i) => !i || l.v < lv[i - 1].v);
  const marked = ends.filter(k => COMMON.test(terms[k].label || ''));
  let common, by;
  if (rising || falling) { common = rising ? 0 : terms.length - 1; by = 'voltages'; }
  else if (marked.length === 1) { common = marked[0]; by = 'common_mark'; }
  else { const mid = terms.slice(1, -1).reduce((a, t, _, l) => a + dist(t, terms[0]) / l.length, 0);
    common = mid < dist(terms[0], terms.at(-1)) / 2 ? terms.length - 1 : 0; by = 'position'; }
  const hot = terms.length - 1 - common;
  // A terminal with no printed name is named by the voltage beside it.
  terms = terms.map((t, k) => ({...t, label: t.label || lv[k]?.text || ''}));
  const outs = terms.filter((_, k) => k !== hot && k !== common).sort((u, v) => dist(u, terms[hot]) - dist(v, terms[hot]));
  const prim = [{...terms[hot], id: 'P1'}, {...terms[common], id: 'N'}];
  const sec = outs.map((t, i) => ({...t, id: 'S' + (i + 1)}));
  const shown = new Set([...prim, ...sec].map(p => p.id));
  const guessed = by === 'position';
  return build({type: 'autoTransformer', tag, box, prim, sec, decision: {guessed: false, by}, why,
    note: [guessed ? '公共端按位置推定（离抽头远的一端），请确认' : '', '按降压接法认（整个绕组接输入，抽头输出），升压接法要人工对调'].filter(Boolean).join('；'),
    extra: {...extra, ...(guessed ? {commonGuessed: true} : {}), hiddenPorts: ['P1', 'N', 'S1', 'S2', 'S3'].filter(id => !shown.has(id))}});
}

export function recognizeTransformers({curves, circles, blocks, tags, freeNames, runEnds, taken, H, tagLetter, overlaps, lines = []}) {
  const out = [];
  const labels = blocks.map(b => ({t: String(b.text).trim(), q: textAt(b)})).filter(o => LABEL.test(o.t));
  const labelAt = (p, used, r = 2.5 * H) => { const o = labels.filter(o => !used.has(o) && dist(o.q, p) < r).sort((u, v) => dist(u.q, p) - dist(v.q, p))[0]; if (o) used.add(o); return o?.t || ''; };
  const boxDist = (t, b) => Math.hypot(Math.max(0, b.x - t.x, t.x - b.x - b.w), Math.max(0, b.y - t.y, t.y - b.y - b.h));
  const tagFor = (box, re) => [...tags.filter(t => re.test(tagLetter(t.code))), ...freeNames.filter(t => /^(?:T|CT|VT|PT)\w*$/i.test(t.code))]
    .filter(t => boxDist(t, box) < 8 * H && !(t.x > box.x && t.x < box.x + box.w && t.y > box.y && t.y < box.y + box.h && t.free))
    .sort((u, v) => boxDist(u, box) - boxDist(v, box))[0];
  const free = box => !taken.some(b => overlaps(b, box, -0.3)) && !out.some(o => overlaps(o.box, box, -0.3));
  const grow = (pts, pad = 0) => { const xs = pts.flatMap(p => [p.x, p.x + (p.w || 0)]), ys = pts.flatMap(p => [p.y, p.y + (p.h || 0)]);
    return {x: Math.min(...xs) - pad, y: Math.min(...ys) - pad, w: Math.max(...xs) - Math.min(...xs) + 2 * pad, h: Math.max(...ys) - Math.min(...ys) + 2 * pad}; };

  // 1. Windings: arc humps whose chord lies on one straight base line, chained end to end.
  const humps = curves.filter(c => c.start && c.end).map(c => {
    const horizontal = Math.abs(c.start.y - c.end.y) < 0.25 * Math.max(c.w, 0.1) && c.w > c.h * 1.3;
    const vertical = Math.abs(c.start.x - c.end.x) < 0.25 * Math.max(c.h, 0.1) && c.h > c.w * 1.3;
    if (horizontal === vertical) return null;
    const A = horizontal ? 'x' : 'y', C = horizontal ? 'y' : 'x', chord = horizontal ? c.w : c.h, thick = horizontal ? c.h : c.w;
    if (thick < 0.15 * H || thick > 1.6 * H || chord < 0.5 * H) return null;
    const base = (c.start[C] + c.end[C]) / 2, centre = horizontal ? c.cy : c.cx;
    return {horizontal, A, C, base, s: Math.min(c.start[A], c.end[A]), e: Math.max(c.start[A], c.end[A]), thick, bulge: Math.sign(centre - base), count: Math.max(1, Math.round(chord / (2 * thick))), arc: c};
  }).filter(Boolean).sort((u, v) => u.s - v.s);
  const windings = [];
  for (const h of humps) {
    const w = windings.find(w => w.horizontal === h.horizontal && w.bulge === h.bulge && Math.abs(w.base - h.base) < 0.3 * H && h.s - w.e < 0.4 * H && h.s - w.e > -0.4 * H);
    if (w) { w.e = Math.max(w.e, h.e); w.count += h.count; w.thick = Math.max(w.thick, h.thick); w.arcs.push(h.arc); }
    else windings.push({...h, arcs: [h.arc]});
  }
  const coils = windings.filter(w => w.count >= 3 && w.e - w.s >= 1.5 * H);
  const used = new Set();
  // Taps: a lead that starts at a joint between two humps (not at a winding end) and runs square to the winding, out on the side given.
  const tapsOf = (w, out, usedLabels) => {
    const joints = [];
    for (const a of w.arcs.flatMap(c => [c.start[w.A], c.end[w.A]])) if (a > w.s + 0.3 * H && a < w.e - 0.3 * H && !joints.some(j => Math.abs(j - a) < 0.3 * H)) joints.push(a);
    return joints.sort((u, v) => u - v).flatMap(a => {
      const tip = w.A === 'x' ? {x: a, y: w.base} : {x: w.base, y: a};
      const lead = runEnds.filter(e => dist(e, tip) < 0.5 * H && Math.sign(e.far[w.C] - w.base) === out && Math.abs(e.far[w.C] - w.base) > 0.8 * H)
        .sort((u, v) => dist(u, tip) - dist(v, tip))[0];
      return lead ? [{x: lead.x, y: lead.y, far: lead.far}] : [];
    }).map(t => ({...t, label: labelAt(t, usedLabels) || levelAt(t, blocks, H)?.text || ''}));
  };
  const span = (u, v) => Math.min(u.e, v.e) - Math.max(u.s, v.s);
  const facingOf = w1 => coils.filter(w2 => w2 !== w1 && !used.has(w2) && w2.horizontal === w1.horizontal && w2.bulge === -w1.bulge &&
    Math.abs(w2.base - w1.base) < w1.thick + w2.thick + 5 * H && Math.abs(w2.base - w1.base) > 0.3 * H);
  // The lead that reaches a winding end and runs away from the core (core lines start and stop between the windings).
  const windingEnds = (group, inner, s0, e0, usedLabels) => group.map(w => [w.s, w.e].map(a => {
    const tip = w.A === 'x' ? {x: a, y: w.base} : {x: w.base, y: a}, C = w.C, A = w.A;
    const lead = runEnds.filter(e => dist(e, tip) < 0.8 * H && !(e.far[C] > inner.lo + 0.2 * H && e.far[C] < inner.hi - 0.2 * H && e.far[A] > s0 - H && e.far[A] < e0 + H))
      .sort((u, v) => dist(u, tip) - dist(v, tip))[0];
    const at = lead ? {x: lead.x, y: lead.y} : tip;
    return {...at, label: labelAt(at, usedLabels)};
  }));
  // Three to five windings: one winding facing two to four shorter windings that lie side by side on one base line within its span
  // (a transformer or a current transformer with that many secondaries). More than four side by side are left alone, not split up.
  for (const w1 of coils) {
    if (used.has(w1)) continue;
    const inside = facingOf(w1).filter(w2 => span(w1, w2) > 0.8 * (w2.e - w2.s)).sort((u, v) => u.s - v.s);
    if (inside.length < 2 || !inside.every((w, i) => Math.abs(w.base - inside[0].base) < 0.3 * H && (!i || span(inside[i - 1], w) < 0.4 * H))) continue;
    if (inside.length > MAX_CORES) { used.add(w1); inside.forEach(w => used.add(w)); continue; }
    const box = grow([w1, ...inside].flatMap(w => w.arcs));
    if (!free(box)) continue;
    const tag = tagFor(box, /^T/);
    if (!tag) continue;
    const inner = {lo: Math.min(w1.base, inside[0].base), hi: Math.max(w1.base, inside[0].base)};
    const group = [w1, ...inside], usedLabels = new Set(), n = inside.length;
    const ends = windingEnds(group, inner, w1.s, w1.e, usedLabels);
    const P = (w, a) => w.A === 'x' ? {x: a, y: w.base} : {x: w.base, y: a};
    // Without marks, the single winding facing the row is the primary.
    const decision = decidePrimary(group.map((w, k) => ({labels: ends[k].map(e => e.label), centre: P(w, (w.s + w.e) / 2), reach: (w.e - w.s) / 2})), blocks, H, 0);
    const rest = ends.filter((_, k) => k !== decision.index), order = orderSecondaries(rest);
    used.add(w1); inside.forEach(w => used.add(w));
    const letters = tagLetter(tag.code), all = ends.flat().map(e => e.label);
    const type = n === 2 ? chooseType3(letters, all) : /^TA/.test(letters) && all.includes('P1') ? 'currentTA' + n : 'transformer' + (n + 1);
    const words = ['', '', '两', '三', '四'][n];
    out.push(build({type, tag: tag.code, box, prim: ends[decision.index], sec: order.groups[0], more: order.groups.slice(1), decision,
      why: n === 2 ? {feature: 'three_windings', text: '一组绕组对着并排的两组绕组'} : {feature: (n + 1) + '_windings', text: `一组绕组对着并排的${words}组绕组`},
      note: [order.partial ? '没印标记的二次绕组按位置补到空着的编号上' : order.guessed ? (n === 2 ? '两个二次绕组' : words + '组二次绕组') + '按位置编号（上或左为 1S）' : '',
        /^TA/.test(letters) && /^transformer/.test(type) ? 'TA 在 IEC 81346 中是变压器、在 GB/T 7159 中是电流互感器，请确认' : ''].filter(Boolean).join('；'),
      extra: {windings: n + 1}}));
  }
  for (const w1 of coils) {
    if (used.has(w1)) continue;
    const partner = coils.filter(w2 => w2 !== w1 && !used.has(w2) && w2.horizontal === w1.horizontal && w2.bulge === -w1.bulge &&
      Math.min(w1.e, w2.e) - Math.max(w1.s, w2.s) > 0.5 * Math.min(w1.e - w1.s, w2.e - w2.s) &&
      Math.abs(w2.base - w1.base) < w1.thick + w2.thick + 5 * H && Math.abs(w2.base - w1.base) > 0.3 * H)
      .sort((u, v) => Math.abs(u.base - w1.base) - Math.abs(v.base - w1.base))[0];
    if (!partner) continue;
    const pair = [w1, partner].sort((u, v) => u.base - v.base);  // top / left first
    const {A, C} = w1;
    const box = grow(pair.flatMap(w => w.arcs));
    if (!free(box)) continue;
    const inner = {lo: pair[0].base, hi: pair[1].base};
    const P = (w, a) => A === 'x' ? {x: a, y: w.base} : {x: w.base, y: a};
    const usedLabels = new Set();
    const ends = pair.map(w => [w.s, w.e].map(a => {
      const tip = P(w, a);
      // The lead that reaches this winding end and runs away from the core (core lines start and stop between the windings).
      const lead = runEnds.filter(e => dist(e, tip) < 0.8 * H && !(e.far[C] > inner.lo + 0.2 * H && e.far[C] < inner.hi - 0.2 * H && e.far[A] > w1.s - H && e.far[A] < w1.e + H))
        .sort((u, v) => dist(u, tip) - dist(v, tip))[0];
      const at = lead ? {x: lead.x, y: lead.y} : tip;
      return {...at, label: labelAt(at, usedLabels)};
    }));
    const centres = pair.map(w => P(w, (w.s + w.e) / 2));
    const decision = decidePrimary(pair.map((w, k) => ({labels: ends[k].map(e => e.label), centre: centres[k], reach: (w.e - w.s) / 2})), blocks, H);
    const tag = tagFor(box, /^T/);
    if (!tag) continue;
    used.add(w1); used.add(partner);
    const all = ends.flat().map(e => e.label);
    const type = chooseType(tagLetter(tag.code), all, 2);
    const taps = type === 'transformer' ? pair.map((w, k) => tapsOf(w, Math.sign(w.base - pair[1 - k].base), usedLabels)) : [[], []];
    if (taps.some(t => t.length) && taps.every(t => t.length <= 3)) {
      // Terminals in order along each winding: end, taps, end.
      const named = (k, [e1, t, e2]) => [{...ends[k][0], id: e1}, ...taps[k].map((p, i) => ({...p, id: t + (i + 1)})), {...ends[k][1], id: e2}];
      const prim = named(decision.index, ['P1', 'PT', 'P2']), sec = named(1 - decision.index, ['S1', 'ST', 'S2']);
      const shown = new Set([...prim, ...sec].map(p => p.id));
      out.push(build({type: 'transformerTap', tag: tag.code, box, prim, sec, decision, why: {feature: 'facing_windings_tapped', text: '两组相对的绕组弧，绕组中间有抽头引线'},
        extra: {windings: 2, taps: taps.map(t => t.length), hiddenPorts: PORTS.transformerTap.flat().filter(id => !shown.has(id))}}));
      continue;
    }
    const prim = ends[decision.index], sec = ends[1 - decision.index];
    out.push(build({type, tag: tag.code, box, prim, sec, decision, why: {feature: 'facing_windings', text: '两组相对的绕组弧'},
      note: /^TA/.test(tagLetter(tag.code)) && type === 'transformer' ? 'TA 在 IEC 81346 中是变压器、在 GB/T 7159 中是电流互感器，请确认' : '',
      extra: {windings: 2}}));
  }

  // 1b. Auto-transformer: one tapped winding with no winding facing it, tagged T.
  for (const w of coils) {
    const usedLabels = new Set(), out0 = -w.bulge;
    const P = a => w.A === 'x' ? {x: a, y: w.base} : {x: w.base, y: a};
    // A lead at each winding end (a winding already taken by a facing pair fails the free-box check below).
    const ends = [w.s, w.e].map(a => {
      const tip = P(a);
      const lead = runEnds.filter(e => dist(e, tip) < 0.8 * H).sort((u, v) => dist(u, tip) - dist(v, tip))[0];
      return lead ? {x: lead.x, y: lead.y, far: lead.far} : null;
    });
    if (ends.some(e => !e)) continue;
    const box = grow(w.arcs);
    if (!free(box)) continue;
    const tag = tagFor(box, /^T/);
    if (!tag) continue;
    const named = ends.map(e => ({...e, label: labelAt(e, usedLabels)}));
    const taps = tapsOf(w, out0, usedLabels);
    if (!taps.length || taps.length > 3) continue;
    out.push(autoTransformer({tag: tag.code, box, terms: [named[0], ...taps, named[1]], blocks, H, why: {feature: 'tapped_winding', text: '一组绕组弧，中间有抽头引线，没有对面的绕组'}, extra: {windings: 1}}));
  }

  // 2. Two equal circles overlapping or touching, centres on one axis.
  const rings = circles.filter(s => s.w > 1.2 * H && s.w < 12 * H);
  const usedRing = new Set();
  const centreOf = s => ({x: s.x + s.w / 2, y: s.y + s.h / 2});
  const outward = (e, c, rr) => dist(e, c) / rr > 0.7 && dist(e, c) / rr < 1.3 && dist(e.far, c) > dist(e, c) + 0.3 * rr;
  const uniqueEnds = list => list.filter((e, i) => !list.slice(0, i).some(u => dist(u, e) < 0.6 * H));

  // 2a. A current transformer with two to four cores: one straight conductor threads equal rings in a row, each ring with its own secondary leads.
  const cores = circles.filter(s => s.w > 1 * H && s.w < 6 * H);
  const runs = [...new Set(runEnds.map(e => e.run))];
  for (const a of cores) for (const v of [true, false]) {
    if (usedRing.has(a)) continue;
    const A = v ? 'y' : 'x', B = v ? 'x' : 'y', ca = centreOf(a);
    // The row: equal rings on one axis, each within 4.5 radii of the next; the ring here must be its first.
    const same = cores.filter(o => Math.abs(centreOf(o)[B] - ca[B]) < 0.25 * (a.w / 2) && Math.abs(o.w - a.w) < 0.2 * a.w).sort((u, w) => centreOf(u)[A] - centreOf(w)[A]);
    let k = same.indexOf(a), lo = k, hi = k;
    while (lo > 0 && centreOf(same[lo])[A] - centreOf(same[lo - 1])[A] < 4.5 * (a.w / 2)) lo--;
    while (hi < same.length - 1 && centreOf(same[hi + 1])[A] - centreOf(same[hi])[A] < 4.5 * (a.w / 2)) hi++;
    if (lo !== k) continue;
    const row = same.slice(lo, hi + 1);
    if (row.length < 2 || row.some(o => usedRing.has(o))) continue;
    const r = row.reduce((t, o) => t + o.w / 2, 0) / row.length;
    if (row.some(o => Math.abs(o.w / 2 - r) > 0.2 * r)) continue;
    const cs = row.map(centreOf);
    if (cs.some((c, i) => i && (c[A] - cs[i - 1][A] < 1.2 * r || c[A] - cs[i - 1][A] > 4.5 * r || Math.abs(c[B] - cs[0][B]) > 0.25 * r))) continue;
    const c1 = cs[0], c2 = cs.at(-1);
    const through = runs.some(run => run.vertical === v && Math.abs(run.c - (c1[B] + c2[B]) / 2) < 0.25 * r && run.s < c1[A] - 1.3 * r && run.e > c2[A] + 1.3 * r);
    if (!through) continue;
    // Five or more cores on one conductor: not read, and none of its rings is read as a CT of its own either.
    if (row.length > MAX_CORES) { row.forEach(o => usedRing.add(o)); continue; }
    const box = grow(row);
    if (!free(box)) continue;
    const tag = tagFor(box, /^(?:TA|BE|T)/);
    if (!tag || !/^(?:TA|BE)$|^T$/.test(tagLetter(tag.code)) && !tag.free) continue;
    const usedLabels = new Set();
    const P = at => v ? {x: c1.x, y: at} : {x: at, y: c1.y};
    const prim = [P(c1[A] - r), P(c2[A] + r)].map(p => ({...p, label: labelAt(p, usedLabels, 2 * H)}));
    const secs = cs.map(own => uniqueEnds(runEnds.filter(e => outward(e, own, r) && e.run.vertical !== v && cs.every(o => o === own || dist(e, o) / r > 1.05)))
      .sort((u, w) => u[A] - w[A]).slice(0, 2).map(e => ({x: e.x, y: e.y})));
    if (!secs.every(g => g.length)) continue;
    const named = secs.map(g => g.map(e => ({...e, label: labelAt(e, usedLabels)})));
    const order = orderSecondaries(named);
    row.forEach(o => usedRing.add(o));
    const n = row.length, word = ['', '', '两', '三', '四'][n];
    out.push(build({type: n === 2 ? 'currentTA2' : 'currentTA' + n, tag: tag.code, box, prim, sec: order.groups[0], more: order.groups.slice(1), decision: {guessed: false, by: 'threaded_rings'},
      why: {feature: n === 2 ? 'threaded_two_rings' : 'threaded_' + n + '_rings', text: '一根导线穿过并排的' + word + '个圆环，每个圆环一组二次绕组'},
      note: [order.partial ? '没印标记的二次绕组按位置补到空着的编号上' : order.guessed ? word + '组二次绕组按位置编号（上或左为 1S）' : '', named.some(g => g.length < 2) ? '有一组二次引线未找全' : ''].filter(Boolean).join('；'),
      extra: {threaded: true, cores: n}}));
  }

  // 2b. Three windings: three equal circles, each overlapping or touching the other two.
  for (let i = 0; i < rings.length; i++) for (let j = i + 1; j < rings.length; j++) for (let k = j + 1; k < rings.length; k++) {
    const tri = [rings[i], rings[j], rings[k]];
    if (tri.some(o => usedRing.has(o))) continue;
    const rs = tri.map(o => o.w / 2), r = (rs[0] + rs[1] + rs[2]) / 3;
    if (rs.some(x => Math.abs(x - r) > 0.2 * r)) continue;
    const cs = tri.map(centreOf);
    if ([[0, 1], [0, 2], [1, 2]].some(([u, w]) => dist(cs[u], cs[w]) < 0.6 * r || dist(cs[u], cs[w]) > 2.15 * r)) continue;
    const box = grow(tri);
    if (!free(box)) continue;
    const usedLabels = new Set();
    const along = (c, o) => Math.abs(c.x - o.x) < 0.3 * r ? 'y' : 'x';
    const ends = cs.map((c, u) => uniqueEnds(runEnds.filter(e => outward(e, c, rs[u]) && cs.every((o, w) => w === u || dist(e, o) / rs[w] > 1.05)))
      .sort((p, q) => p.x - q.x || p.y - q.y));
    if (ends.some(g => !g.length || g.length > 2)) continue;
    const tag = tagFor(box, /^T/);
    if (!tag) continue;
    // Without marks the primary is the circle that is not one of an aligned pair (two side by side or one above the other).
    const lone = [0, 1, 2].find(u => { const [p, q] = [0, 1, 2].filter(w => w !== u).map(w => cs[w]); return Math.abs(p.x - q.x) < 0.3 * r || Math.abs(p.y - q.y) < 0.3 * r; });
    const first = lone ?? [0, 1, 2].sort((u, w) => cs[u].x - cs[w].x || cs[u].y - cs[w].y)[0];
    const named = ends.map((g, u) => { const oth = cs.find((_, w) => w !== u); const ax = along(cs[u], oth) === 'y' ? 'x' : 'y';
      return g.sort((p, q) => p[ax] - q[ax] || p.x - q.x).map(e => ({x: e.x, y: e.y, label: labelAt(e, usedLabels)})); });
    const decision = decidePrimary(named.map((g, u) => ({labels: g.map(e => e.label), centre: cs[u], reach: rs[u]})), blocks, H, first);
    const rest = named.filter((_, u) => u !== decision.index).map((g, u) => ({g, c: cs.filter((_, w) => w !== decision.index)[u]}))
      .sort((p, q) => p.c.y - q.c.y || p.c.x - q.c.x).map(o => o.g);
    const order = orderSecondaries(rest);
    tri.forEach(o => usedRing.add(o));
    const single = named.every(g => g.length === 1);
    const type = chooseType3(tagLetter(tag.code), named.flat().map(e => e.label));
    out.push(build({type, tag: tag.code, box, prim: named[decision.index], sec: order.groups[0], more: [order.groups[1]], decision,
      why: {feature: 'three_circles', text: '三个两两相交或相切的等圆'},
      note: [single ? '单线图画法，每个绕组只有一根引线，另一端需在多线图上补全' : '', order.guessed ? '两个二次绕组按位置编号（上或左为 1S）' : '',
        /^TV/.test(tagLetter(tag.code)) ? '电压互感器的剩余绕组（da–dn）按第二个二次绕组处理' : ''].filter(Boolean).join('；'),
      extra: {windings: 3, ...(single ? {singleLine: true} : {})}}));
  }
  // 2c. Auto-transformer, single-line form (S00846): a circle with an arc of the same radius standing out of it on one side, drawn like
  // a second circle overlapping the first but only outside it. The leads on the circle are the winding's ends, the lead from the top
  // of the arc is the tap. Which side is fed comes from the voltages printed at the leads, else the circle side is taken as the input.
  const arcs = curves.filter(c => c.start && c.end && dist(c.start, c.end) > 0.3 * H);
  // The symbol may stand at a slant (arc to one corner), its leads then often slanting too: straight slanted strokes count as leads here.
  const slantEnds = lines.filter(l => Math.abs(l.a.x - l.b.x) > 0.4 && Math.abs(l.a.y - l.b.y) > 0.4 && Math.hypot(l.a.x - l.b.x, l.a.y - l.b.y) >= 0.8 * H)
    .flatMap(l => [{x: l.a.x, y: l.a.y, far: l.b}, {x: l.b.x, y: l.b.y, far: l.a}]);
  const leadEnds = runEnds.concat(slantEnds);
  for (const s of rings) {
    if (usedRing.has(s)) continue;
    const c = centreOf(s), r = s.w / 2;
    for (const a of arcs) {
      if ([a.start, a.end].some(q => Math.abs(dist(q, c) / r - 1) > 0.15)) continue;
      const M = {x: (a.start.x + a.end.x) / 2, y: (a.start.y + a.end.y) / 2}, d = 2 * dist(M, c);
      if (d < 0.6 * r || d > 1.8 * r) continue;
      const u = {x: (M.x - c.x) * 2 / d, y: (M.y - c.y) * 2 / d};
      // The chord between the arc's ends stands square to the line of centres, at any slant.
      if (Math.abs((a.end.x - a.start.x) * u.x + (a.end.y - a.start.y) * u.y) > 0.15 * r) continue;
      const o2 = {x: c.x + u.x * d, y: c.y + u.y * d}, apex = {x: c.x + u.x * (d + r), y: c.y + u.y * (d + r)};
      // The arc runs from one end round through the apex to the other: its extent is that of the second circle's outer part.
      const ang = q => Math.atan2(q.y - o2.y, q.x - o2.x), t0 = ang(a.start), tA = ang(apex), sweep = t => ((t - t0) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
      const t1 = sweep(ang(a.end)), way = sweep(tA) < t1 ? 1 : -1, span = way > 0 ? t1 : 2 * Math.PI - t1;
      const outer = Array.from({length: 49}, (_, k) => { const t = t0 + way * span * k / 48; return {x: o2.x + r * Math.cos(t), y: o2.y + r * Math.sin(t)}; });
      const ox = outer.map(q => q.x), oy = outer.map(q => q.y), ex = [Math.min(...ox), Math.max(...ox)], ey = [Math.min(...oy), Math.max(...oy)];
      if ([[a.x, ex[0]], [a.x + a.w, ex[1]], [a.y, ey[0]], [a.y + a.h, ey[1]]].some(([got, want]) => Math.abs(got - want) > 0.25 * r)) continue;
      // The tap leaves the arc, outward from its centre; the one nearest the apex.
      const onArc = e => Math.abs(dist(e, o2) / r - 1) < 0.2 && dist(e, c) / r > 1.05;
      const tapLead = leadEnds.filter(e => onArc(e) && dist(e.far, o2) > dist(e, o2) + 0.3 * r).sort((p, q) => dist(p, apex) - dist(q, apex))[0];
      const ends = uniqueEnds(leadEnds.filter(e => outward(e, c, r) && dist(e, o2) / r > 1.05));
      if (!tapLead || !ends.length || ends.length > 2) continue;
      const box = grow([s, a]);
      if (!free(box)) continue;
      const tag = tagFor(box, /^T/);
      if (!tag) continue;
      const usedLabels = new Set();
      const term = e => ({x: e.x, y: e.y, far: e.far, label: labelAt(e, usedLabels)});
      const tap = term(tapLead), wind = ends.sort((p, q) => dist(q, o2) - dist(p, o2)).map(term);
      // Two leads on the circle: the common end is the one marked 0 / N / X or printed 0, else the one farther from the arc (guessed).
      let common = -1, commonBy = '';
      if (wind.length === 2) {
        const zero = wind.map(t => COMMON.test(t.label) || levelAt(t, blocks, H)?.v === 0);
        common = zero[0] !== zero[1] ? zero.indexOf(true) : 0; commonBy = zero[0] !== zero[1] ? 'mark' : 'position';
      }
      const hot = wind[wind.length === 2 ? 1 - common : 0];
      const lv = [levelAt(hot, blocks, H), levelAt(tap, blocks, H)];
      const stepUp = lv.every(Boolean) && lv[1].v > lv[0].v;
      const by = lv.every(Boolean) && lv[0].v !== lv[1].v ? 'voltages' : 'position';
      const named = t => ({...t, label: t.label || levelAt(t, blocks, H)?.text || ''});
      const prim = [{...named(stepUp ? tap : hot), id: 'P1'}, ...(common >= 0 ? [{...named(wind[common]), id: 'N'}] : [])];
      const sec = [{...named(stepUp ? hot : tap), id: 'S1'}];
      const shown = new Set([...prim, ...sec].map(p => p.id));
      usedRing.add(s);
      out.push(build({type: 'autoTransformer', tag: tag.code, box, prim, sec, decision: {guessed: false, by},
        why: {feature: 'circle_arc', text: '一个圆和从圆上伸出的一段等半径圆弧'},
        note: [by === 'position' ? '输入输出按圆圈一侧为输入推定（降压接法），请确认' : '', commonBy === 'position' ? '公共端按位置推定（离圆弧远的一端），请确认' : '',
          common < 0 ? '单线图画法，公共端 N 需在多线图上补全' : ''].filter(Boolean).join('；'),
        extra: {windings: 1, ...(common < 0 ? {singleLine: true} : {}), ...(commonBy === 'position' ? {commonGuessed: true} : {}),
          hiddenPorts: ['P1', 'N', 'S1', 'S2', 'S3'].filter(id => !shown.has(id))}}));
      break;
    }
  }
  for (let i = 0; i < rings.length; i++) for (let j = i + 1; j < rings.length; j++) {
    const a = rings[i], b = rings[j];
    if (usedRing.has(a) || usedRing.has(b)) continue;
    const ca = {x: a.x + a.w / 2, y: a.y + a.h / 2}, cb = {x: b.x + b.w / 2, y: b.y + b.h / 2}, ra = a.w / 2, rb = b.w / 2, r = (ra + rb) / 2;
    if (Math.abs(ra - rb) > 0.2 * r) continue;
    const d = dist(ca, cb), horizontal = Math.abs(ca.y - cb.y) < 0.2 * r, vertical = Math.abs(ca.x - cb.x) < 0.2 * r;
    if (d < 0.6 * r || d > 2.15 * r || horizontal === vertical) continue;
    if (rings.some(o => o !== a && o !== b && Math.hypot(o.x + o.w / 2 - (ca.x + cb.x) / 2, o.y + o.h / 2 - (ca.y + cb.y) / 2) < 2 * r)) continue;  // three-winding: not handled
    const box = {x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.max(a.x + a.w, b.x + b.w) - Math.min(a.x, b.x), h: Math.max(a.y + a.h, b.y + b.h) - Math.min(a.y, b.y)};
    if (!free(box)) continue;
    const [first, second] = (horizontal ? ca.x < cb.x : ca.y < cb.y) ? [[ca, ra], [cb, rb]] : [[cb, rb], [ca, ra]];
    const rho = (p, [c, rr]) => dist(p, c) / rr;
    const usedLabels = new Set();
    const leadsOf = (own, other) => {
      const list = runEnds.filter(e => rho(e, own) > 0.7 && rho(e, own) < 1.3 && rho(e.far, own) > rho(e, own) + 0.3 && rho(e, other) > 1.05);
      const uniq = [];
      for (const e of list) if (!uniq.some(u => dist(u, e) < 0.6 * H)) uniq.push(e);
      const along = horizontal ? 'y' : 'x';
      return uniq.sort((u, v) => u[along] - v[along] || u.x - v.x).map(e => ({x: e.x, y: e.y}));
    };
    const ends = [leadsOf(first, second), leadsOf(second, first)].map(list => list.map(e => ({...e, label: labelAt(e, usedLabels)})));
    if (!ends[0].length || !ends[1].length || ends[0].length > 4 || ends[1].length > 4) continue;
    const tag = tagFor(box, /^T/);
    if (!tag) continue;
    usedRing.add(a); usedRing.add(b);
    const decision = decidePrimary(ends.map((list, k) => ({labels: list.map(e => e.label), centre: [first, second][k][0], reach: r})), blocks, H);
    const n = Math.max(ends[0].length, ends[1].length);
    const type = chooseType(tagLetter(tag.code), ends.flat().map(e => e.label), n);
    const prim = ends[decision.index], sec = ends[1 - decision.index];
    const single = n === 1;
    out.push(build({type, tag: tag.code, box, prim, sec, decision, why: {feature: 'two_circles', text: '两个相交或相切的等圆'},
      note: single ? '单线图画法，只有一根进线和一根出线，另一端需在多线图上补全' : /^TA/.test(tagLetter(tag.code)) && type === 'transformer' ? 'TA 在 IEC 81346 中是变压器、在 GB/T 7159 中是电流互感器，请确认' : '',
      extra: single ? {singleLine: true} : {}}));
  }

  // 3. Current transformer: a ring threaded by a straight, uninterrupted conductor; secondary leads stop on the rim.
  for (const s of circles.filter(s => s.w > 1 * H && s.w < 6 * H && !usedRing.has(s))) {
    const c = {x: s.x + s.w / 2, y: s.y + s.h / 2}, r = s.w / 2;
    const box = {x: s.x, y: s.y, w: s.w, h: s.h};
    if (!free(box)) continue;
    // A straight run through the centre that reaches well beyond the rim on both sides.
    const through = [true, false].find(v => runEnds.some(e => e.run.vertical === v && Math.abs(e.run.c - (v ? c.x : c.y)) < 0.25 * r &&
      e.run.s < (v ? c.y : c.x) - 1.3 * r && e.run.e > (v ? c.y : c.x) + 1.3 * r));
    if (through === undefined) continue;
    const tag = tagFor(box, /^(?:TA|BE|T)/);
    if (!tag || !/^(?:TA|BE)$|^T$/.test(tagLetter(tag.code)) && !tag.free) continue;
    const A = through ? 'y' : 'x';
    const P = a => through ? {x: c.x, y: a} : {x: a, y: c.y};
    const usedLabels = new Set();
    const prim = [P(c[A] - r), P(c[A] + r)].map(p => ({...p, label: labelAt(p, usedLabels, 2 * H)}));
    const secondary = runEnds.filter(e => dist(e, c) / r > 0.7 && dist(e, c) / r < 1.3 && dist(e.far, c) > dist(e, c) + 0.3 * r && e.run.vertical !== through)
      .sort((u, v) => u[A] - v[A]).slice(0, 2).map(e => ({x: e.x, y: e.y, label: labelAt(e, usedLabels)}));
    out.push(build({type: 'currentTA', tag: tag.code, box, prim, sec: secondary, decision: {guessed: false, by: 'threaded_ring'},
      why: {feature: 'threaded_ring', text: '导线穿过的圆环，一次侧为穿心导体'},
      note: secondary.length < 2 ? '二次侧 S1/S2 引线未找全' : '', extra: {threaded: true}}));
  }
  return out;
}
