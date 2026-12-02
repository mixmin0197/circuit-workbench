// Multi-position selector switches: one hand-turned switch with several positions, each closing its own set of contacts.
//
// IEC 60617 and GB/T 4728 draw such a switch as its contacts, one tag, and a statement of which contact is closed in which
// position. Three ways of stating it are read:
//   * a position diagram: dashed lines, one per position, run square across the contact gaps and carry the position's
//     name at one end (手动 / 0 / 自动, I / 0 / II, 45° ...); a dot where a position line crosses a contact means that
//     contact is closed in that position. The contacts may be drawn as plain wire gaps (the cam-switch notation) or as
//     make contacts under a turn knob.
//   * a position table beside the switch: a header row of position names, one row per contact headed by its terminal
//     pair (1-2, 3-4), and a mark (×, ●) in the cells where the contact is closed.
//     The table may be drawn the other way round: the terminal pairs head the columns in one row and the position names
//     run down one column on the left.
//   * a legend only: two or more make contacts under one turn knob with the positions spelled out beside the knob, one
//     of them the off position (0 / OFF / 停), and as many other positions as contacts. Each other position is taken to
//     close one contact, the first named the one nearest the knob; the drawing does not say so, which the result notes.
// Left / stop / right with two contacts stays the dedicated left - stop - right selector (generic-actuators.js).
// The contacts may also be changeover contacts (common, break and make) under one knob, read with a position table (a
// row per path, common–break and common–make) or a legend (off leaves every common on its break side, each other position
// throws one pole); they become one selectorChangeover. Up to six changeover poles are read. A position diagram over
// changeover contacts is read too: a dot on a position line in the column of a pole's make contact throws that pole to
// its make side in that position, and a pole with no dot rests on its break side; where any dot sits in the column of a
// break contact, the dots are taken literally, each closing the path to the contact whose column it is in.
// The switch rests in the off position where one is named, otherwise in a position that closes nothing. Every result is
// a candidate for review.
const ZERO = /^(?:0|O|OFF|停|停止|中|中位|零位)$/i;
const TOKEN = /^(?:0|O|OFF|ON|[1-9]|I{1,3}|IV|VI{0,2}|[ⅠⅡⅢⅣⅤⅥ]|\d{1,3}°|手动|自动|手|自|就地|远程|远方|本地|检修|运行|试验|测试|停|停止|中|中位|零位|左\d?|右\d?|HAND|AUTO|MAN|MANUAL|LOC|LOCAL|REM|REMOTE|TEST|LEFT|RIGHT)$/i;
const SEP = /[\s\-–—~\/·,，、]+/;
const MARK = /^(?:×|x|X|\*|●|•|\+|√)$/;
const PAIR = /^\s*([A-Za-z]?\d{1,3})\s*[-–—]\s*([A-Za-z]?\d{1,3})\s*$/;
const POLE = ['switch', 'buttonNO', 'buttonNC'];
const MAX_POLES = 6;
// Changeover poles: the two-way selector a turned changeover became (C/1/2), or one still read as a plain changeover.
const CHANGEOVER = ['selector', 'changeover'], MAX_CHANGEOVER = 6;
const MAINTAINED = ['turn', 'key', 'handwheel', 'lever', 'crank', 'removable'];

const textAt = b => b.center || {x: b.x + b.w / 2, y: b.y - b.h / 2};
const grow = pts => { const xs = pts.flatMap(p => [p.x, p.x + (p.w || 0)]), ys = pts.flatMap(p => [p.y, p.y + (p.h || 0)]);
  return {x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys)}; };
const overlaps = (a, b, m = 0) => a.x < b.x + b.w + m && b.x < a.x + a.w + m && a.y < b.y + b.h + m && b.y < a.y + a.h + m;

// The position names a text block spells, each with its place along the text; null unless every word is one.
function tokens(b) {
  const t = String(b.text).trim();
  if (!t) return null;
  const words = t.split(SEP).filter(Boolean);
  if (!words.length || !words.every(w => TOKEN.test(w))) return null;
  const q = textAt(b);
  let from = 0;
  return words.map(w => { const i = t.indexOf(w, from); from = i + w.length;
    return {t: w, x: words.length > 1 && b.w ? b.x + b.w * (i + w.length / 2) / t.length : q.x, y: q.y, b}; });
}

const printed = (d, i) => (d.printedLabels || [])[i] || d.ports[i].label || '';

function describe(positions, table, how) {
  const closes = positions.map((p, j) => { const on = table.map((r, k) => r[j] ? k + 1 : 0).filter(Boolean);
    return `${p}位${on.length ? '闭合触点' + on.join('、') : '各触点断开'}`; });
  return `通用规则识别：多位置选择开关，${table.length}组触点、${positions.length}个档位（${positions.join(' / ')}）；${closes.join('，')}；${how}；待核对`;
}

function rest(positions, table) {
  const z = positions.findIndex(p => ZERO.test(p));
  if (z >= 0) return z;
  const empty = positions.findIndex((_, j) => table.every(r => !r[j]));
  return empty >= 0 ? empty : 0;
}

function device({poles, ports, positions, table, how, feature, tag, knob, extraBoxes = []}) {
  const box = grow([...poles.map(d => d.box), ...ports, ...extraBoxes]);
  const ids = Array.from({length: MAX_POLES}, (_, k) => [`${k + 1}A`, `${k + 1}B`]).flat();
  return {type: 'selectorMulti', tag, box, maskBoxes: [box], ports, hiddenPorts: ids.slice(ports.length), positions, positionTable: table,
    position: rest(positions, table), ...(knob ? {actuator: 'turn', actuatorAt: knob} : {}), generic: true, displayName: '通用识别 · selectorMulti',
    description: describe(positions, table, how), evidence: [{feature, count: table.length}]};
}

const polePorts = (d, k) => [{...d.ports[0], id: `${k + 1}A`, label: (printed(d, 0) || '1') + ' · 触点' + (k + 1)},
  {...d.ports[1], id: `${k + 1}B`, label: (printed(d, 1) || '2') + ' · 触点' + (k + 1)}];

// Dashed position lines side by side, each named at one end.
function positionBundles(g, blocks, H) {
  const out = [];
  const named = blocks.map(tokens).filter(Boolean).flat();
  for (const horiz of [false, true]) {
    const P = horiz ? 'y' : 'x', E = horiz ? 'x' : 'y';
    const ls = [];
    for (const l of (g.primitives || []).filter(l => l.dashed && Math.abs(l.a[P] - l.b[P]) < 0.1 * H)) {
      const at = (l.a[P] + l.b[P]) / 2, lo = Math.min(l.a[E], l.b[E]), hi = Math.max(l.a[E], l.b[E]);
      const same = ls.find(m => Math.abs(m.at - at) < 0.1 * H && lo <= m.hi + 0.6 * H && hi >= m.lo - 0.6 * H);
      if (same) { same.lo = Math.min(same.lo, lo); same.hi = Math.max(same.hi, hi); } else ls.push({at, lo, hi});
    }
    // Lines of one diagram run over the same stretch; group by stretch first, then split where the spacing breaks.
    const clusters = [];
    for (const l of ls) {
      const c = clusters.find(c => Math.abs(c[0].lo - l.lo) < H && Math.abs(c[0].hi - l.hi) < H);
      if (c) c.push(l); else clusters.push([l]);
    }
    for (const cluster of clusters) for (let i = 0, long = cluster.sort((u, v) => u.at - v.at); i < long.length;) {
      let j = i + 1;
      while (j < long.length && long[j].at - long[j - 1].at < 4 * H) j++;
      const lines = long.slice(i, j);
      i = j;
      if (lines.length < 2 || lines.length > 8) continue;
      const pitch = Math.min(...lines.slice(1).map((l, k) => l.at - lines[k].at));
      // Names at the same end of every line: just beyond it along the line, within half a pitch across.
      for (const end of ['lo', 'hi']) {
        const tip = lines.map(l => l[end]), sign = end === 'lo' ? -1 : 1;
        const near = named.filter(o => { const s = sign * (o[E] - tip[0]); return s > -0.3 * H && s < 3 * H && o[P] > lines[0].at - pitch && o[P] < lines.at(-1).at + pitch; });
        const blocksUsed = new Set(near.map(o => o.b));
        const all = [...blocksUsed].flatMap(b => tokens(b));
        const pick = lines.map(l => near.filter(o => Math.abs(o[P] - l.at) < Math.min(0.5 * pitch, 1.5 * H)));
        if (!pick.every(p => p.length === 1) || new Set(pick.map(p => p[0])).size !== lines.length || all.length !== lines.length) continue;
        out.push({P, E, horiz, lines, pitch, names: pick.map(p => p[0].t), nameBlocks: [...blocksUsed], others: ls.filter(l => !lines.includes(l))});
        break;
      }
    }
  }
  return out;
}

export function refineSelectors(devs, {g, lines = [], blocks, tags = [], H, tagLetter = () => '', taken = []}) {
  const added = [];
  // 1. Position diagrams.
  for (const bundle of positionBundles(g, blocks, H)) {
    const {P, E, lines: pl, names} = bundle, first = pl[0].at, last = pl.at(-1).at, lo = Math.max(...pl.map(l => l.lo)), hi = Math.min(...pl.map(l => l.hi));
    const inside = c => c > lo + 0.3 * H && c < hi - 0.3 * H;
    // Contacts the gap scan read, square to the lines, whose gap holds every line.
    // Changeover poles (common, break, make) too: a and b are the common and the make contact.
    const isCo = d => CHANGEOVER.includes(d.type) && d.ports?.length === 3;
    const poleRows = devs.filter(d => (POLE.includes(d.type) || isCo(d)) && d.span && d.vertical === (P === 'y') && inside(d.axis) &&
      d.span[0] < first && d.span[1] > last).map(d => ({at: d.axis, d, a: d.ports[0], b: d.ports[isCo(d) ? 2 : 1], co: isCo(d)}));
    // Plain wire gaps: a lead ends just before the first line and the lead on the same line starts just after the last.
    const along = lines.filter(l => Math.abs(l.a[E] - l.b[E]) < 0.1 * H).map(l => ({at: (l.a[E] + l.b[E]) / 2, s: Math.min(l.a[P], l.b[P]), e: Math.max(l.a[P], l.b[P])})).filter(l => l.e - l.s > 0.5 * H);  // not the edges of a dot
    const gapRows = [];
    for (const u of along.filter(u => inside(u.at) && u.e < first - 0.15 * H && u.e > first - 3 * H)) {
      const v = along.find(v => Math.abs(v.at - u.at) < 0.2 * H && v.s > last + 0.15 * H && v.s < last + 3 * H);
      if (!v || along.some(w => Math.abs(w.at - u.at) < 0.2 * H && w.s < last && w.e > first) || poleRows.some(r => Math.abs(r.at - u.at) < 0.5 * H) ||
        gapRows.some(r => Math.abs(r.at - u.at) < 0.5 * H)) continue;
      const at = (u.at + v.at) / 2;
      gapRows.push({at, a: {[P]: u.e, [E]: at}, b: {[P]: v.s, [E]: at}});
    }
    const rows = [...poleRows, ...gapRows].sort((u, v) => u.at - v.at);
    if (!rows.length || rows.length > MAX_POLES) continue;
    // Every dashed line through the contact gaps is a named position line.
    // (The knob's own linkage may run through every blade.)
    const knobs = rows.filter(r => r.d?.actuatorAt).map(r => r.d.actuatorAt);
    const linkage = l => knobs.some(k => Math.abs(k[P] - l.at) < 0.5 * H && Math.min(Math.abs(k[E] - l.lo), Math.abs(k[E] - l.hi)) < 2 * H);
    if (bundle.others.some(l => !linkage(l) && rows.some(r => l.at > Math.min(r.a[P], r.b[P]) && l.at < Math.max(r.a[P], r.b[P]) && l.lo < r.at && l.hi > r.at))) continue;
    const dots = (g.dots || []).filter(q => q[P] > first - 0.3 * H && q[P] < last + 0.3 * H && q[E] > lo - 0.3 * H && q[E] < hi + 0.3 * H &&
      pl.some(l => Math.abs(q[P] - l.at) < 0.3 * H));
    let table, coHow;
    if (rows.some(r => r.co)) {
      // Changeover poles only, all of them; each dot sits in the column of one pole's break or make contact.
      if (!rows.every(r => r.co) || rows.length > MAX_CHANGEOVER || rows.some(r => Math.abs(r.d.ports[1][E] - r.d.ports[2][E]) < 0.8 * H)) continue;
      const col = (r, i, q) => Math.abs(q[E] - r.d.ports[i][E]) < 0.5 * H;
      if (dots.some(q => !rows.some(r => col(r, 1, q) || col(r, 2, q)))) continue;
      const hit = (r, l, i) => dots.some(q => Math.abs(q[P] - l.at) < 0.3 * H && col(r, i, q));
      const nc = rows.map(r => pl.map(l => hit(r, l, 1))), no = rows.map(r => pl.map(l => hit(r, l, 2)));
      if (!no.some(m => m.some(Boolean))) continue;
      const literal = nc.some(m => m.some(Boolean));
      table = rows.flatMap((_, k) => [pl.map((__, j) => literal ? nc[k][j] : !no[k][j]), no[k]]);
      coHow = literal ? '位置图：每档一根虚线横穿各转换触点，虚线上打点的通路在该档接通（点在常闭端一列接常闭端，在常开端一列接常开端）'
        : '位置图：每档一根虚线横穿各转换触点，点在常开端一列的触点在该档拨到常开端，没打点的接常闭端';
    } else {
      table = rows.map(r => pl.map(l => dots.some(q => Math.abs(q[P] - l.at) < 0.3 * H && Math.abs(q[E] - r.at) < 0.3 * H)));
      // Every dot on a position line sits on a contact; a stray one means a contact was not read.
      if (!table.some(r => r.some(Boolean)) || dots.some(q => !rows.some(r => Math.abs(q[E] - r.at) < 0.3 * H))) continue;
    }
    const poles = rows.filter(r => r.d).map(r => r.d), poleTags = new Set(poles.map(d => d.tag).filter(Boolean));
    if (poleTags.size > 1) continue;
    const spanBox = grow([...rows.flatMap(r => r.co ? r.d.ports : [r.a, r.b]), ...pl.map(l => ({[P]: l.at, [E]: l.lo})), ...pl.map(l => ({[P]: l.at, [E]: l.hi}))]);
    if (poles.length < rows.length && [...taken, ...devs.filter(d => !poles.includes(d)).flatMap(d => d.maskBoxes || [d.box])].some(b => overlaps(b, spanBox, -0.3 * H))) continue;
    let tag = [...poleTags][0];
    if (!tag) {
      const dist = t => Math.hypot(Math.max(0, spanBox.x - t.x, t.x - spanBox.x - spanBox.w), Math.max(0, spanBox.y - t.y, t.y - spanBox.y - spanBox.h));
      tag = tags.filter(t => /^S/.test(tagLetter(t.code)) && dist(t) < 8 * H).sort((u, v) => dist(u) - dist(v))[0]?.code;
    }
    if (!tag) continue;
    if (coHow) {
      const lab = poles.map((e, k) => e.ports.map((p, i) => p.label || `${k + 1}${[1, 2, 4][i]}`));
      const actor = poles.find(d => MAINTAINED.includes(d.actuator));
      added.push(changeoverDevice({row: poles, lab, positions: names, table, tag, how: coHow, feature: 'generic_changeover_position_diagram_dots',
        actuator: actor?.actuator, knob: actor?.actuatorAt, extraBoxes: [spanBox, ...bundle.nameBlocks.map(b => ({x: b.x, y: b.y - b.h, w: b.w, h: b.h}))]}));
      for (const d of poles) devs.splice(devs.indexOf(d), 1);
      continue;
    }
    // Terminal numbers printed at the ends of the plain gaps.
    const used = new Set(bundle.nameBlocks);
    const numberAt = p => { const b = blocks.filter(b => !used.has(b) && /^[A-Za-z]?\d{1,3}$/.test(String(b.text).trim()) && Math.hypot(textAt(b).x - p.x, textAt(b).y - p.y) < 2.5 * H)
      .sort((u, v) => Math.hypot(textAt(u).x - p.x, textAt(u).y - p.y) - Math.hypot(textAt(v).x - p.x, textAt(v).y - p.y))[0]; if (b) used.add(b); return b ? String(b.text).trim() : ''; };
    const ports = rows.flatMap((r, k) => r.d ? polePorts(r.d, k) : [{x: r.a.x, y: r.a.y, id: `${k + 1}A`, label: (numberAt(r.a) || String(2 * k + 1)) + ' · 触点' + (k + 1)},
      {x: r.b.x, y: r.b.y, id: `${k + 1}B`, label: (numberAt(r.b) || String(2 * k + 2)) + ' · 触点' + (k + 1)}]);
    const knob = poles.find(d => d.actuator === 'turn')?.actuatorAt;
    added.push(device({poles, ports, positions: names, table, knob, tag, extraBoxes: [spanBox, ...bundle.nameBlocks.map(b => ({x: b.x, y: b.y - b.h, w: b.w, h: b.h}))],
      how: '位置图：每档一根虚线横穿各触点，虚线上打点的触点在该档闭合', feature: 'generic_position_diagram_dots'}));
    for (const d of poles) devs.splice(devs.indexOf(d), 1);
  }

  // 2. Contacts under one turn knob: a position table, or the positions named beside the knob.
  for (const d of [...devs]) {
    if (d.type !== 'switch' || d.actuator !== 'turn' || !d.actuatorAt || !d.span || !devs.includes(d)) continue;
    const C = d.vertical ? 'x' : 'y', knob = d.actuatorAt;
    const same = devs.filter(e => POLE.includes(e.type) && e.tag && e.tag === d.tag && e.span && e.vertical === d.vertical && (!e.actuator || e.actuator === 'turn') &&
      Math.abs(e.span[0] - d.span[0]) < 0.5 * H && Math.abs(e.span[1] - d.span[1]) < 0.5 * H).sort((u, v) => Math.abs(u.axis - knob[C]) - Math.abs(v.axis - knob[C]));
    // The contacts side by side from the knob outwards, each within a few text heights of the last.
    const row = [];
    for (const e of same) if (!row.length ? Math.abs(e.axis - knob[C]) < 6 * H : Math.abs(e.axis - row.at(-1).axis) < 4 * H) row.push(e); else break;
    if (!row.length || row.length > MAX_POLES || !row.includes(d)) continue;
    const box = grow(row.map(e => e.box));
    let found = positionTable(row.map(e => [printed(e, 0), printed(e, 1)]), {blocks, H, box});
    if (!found) found = legendOnly(row, {blocks, H, knob});
    if (!found) continue;
    const ports = row.flatMap((e, k) => polePorts(e, k));
    const dev = device({poles: row, ports, knob, tag: d.tag, ...found});
    devs.splice(devs.indexOf(d), 1, dev);
    for (const e of row) if (e !== d) devs.splice(devs.indexOf(e), 1);
  }

  // 3. Changeover contacts (common, break, make) under one knob: the same, each pole two paths, C–break and C–make.
  for (const d of [...devs]) {
    if (!devs.includes(d) || !CHANGEOVER.includes(d.type) || d.ports?.length !== 3 || !MAINTAINED.includes(d.actuator) || !d.actuatorAt || !d.span) continue;
    const C = d.vertical ? 'x' : 'y', knob = d.actuatorAt;
    const same = devs.filter(e => CHANGEOVER.includes(e.type) && e.ports?.length === 3 && e.tag && e.tag === d.tag && e.span && e.vertical === d.vertical &&
      (!e.actuator || MAINTAINED.includes(e.actuator)) && Math.abs(e.span[0] - d.span[0]) < 0.5 * H && Math.abs(e.span[1] - d.span[1]) < 0.5 * H)
      .sort((u, v) => Math.abs(u.axis - knob[C]) - Math.abs(v.axis - knob[C]));
    const row = [];
    for (const e of same) if (!row.length ? Math.abs(e.axis - knob[C]) < 6 * H : Math.abs(e.axis - row.at(-1).axis) < 9 * H) row.push(e); else break;
    if (!row.length || row.length > MAX_CHANGEOVER || !row.includes(d)) continue;
    // Ports come as common, break, make.
    const lab = row.map(e => e.ports.map(p => p.label || ''));
    if (lab.some(l => l.some(t => !t) || new Set(l).size !== 3)) continue;
    const box = grow(row.map(e => e.box));
    let found = positionTable(lab.flatMap(([c, nc, no]) => [[c, nc], [c, no]]), {blocks, H, box});
    if (found) { const turned = found.feature.includes('transposed');
      found = {...found, how: turned ? '位置表（横竖倒过来画）：表头每列是一条通路（公共端–常闭端、公共端–常开端），左列是档位名，在该档打×的通路接通'
        : '位置表：表里每行是一条通路（公共端–常闭端、公共端–常开端），在该档打×的通路接通', feature: turned ? 'generic_changeover_position_table_transposed_marks' : 'generic_changeover_position_table_marks'}; }
    if (!found && row.length >= 2) {
      // Positions named beside the knob, one of them off: off leaves every common on its break side, each other position
      // throws one pole to its make side, the first named the pole nearest the knob.
      const legend = legendOnly(row, {blocks, H, knob});
      if (legend) found = {positions: legend.positions, table: legend.table.flatMap(r => [r.map(v => !v), r]),
        how: '图上只写了档位：零位时各公共端接常闭端，零位以外每档把一个转换触点拨到常开端，先写的档位配离旋钮近的触点，是按图示排列推断的', feature: 'generic_changeover_turn_poles_position_legend'};
    }
    if (!found) continue;
    const dev = changeoverDevice({row, lab, positions: found.positions, table: found.table, tag: d.tag, how: found.how, feature: found.feature, actuator: d.actuator, knob});
    devs.splice(devs.indexOf(d), 1, dev);
    for (const e of row) if (e !== d) devs.splice(devs.indexOf(e), 1);
  }
  return added;
}

// One selectorChangeover from its changeover poles: ports kC/kNC/kNO, two table rows per pole (common–break, common–make).
function changeoverDevice({row, lab, positions, table, tag, how, feature, actuator, knob, extraBoxes = []}) {
  const ports = row.flatMap((e, k) => e.ports.map((p, i) => ({...p, id: `${k + 1}${['C', 'NC', 'NO'][i]}`, label: lab[k][i] + ' · 触点' + (k + 1)})));
  const ids = Array.from({length: MAX_CHANGEOVER}, (_, k) => [`${k + 1}C`, `${k + 1}NC`, `${k + 1}NO`]).flat();
  const z = positions.findIndex(p => ZERO.test(p)), allBreak = positions.findIndex((_, j) => table.every((r, i) => i % 2 ? !r[j] : r[j]));
  const position = z >= 0 ? z : allBreak >= 0 ? allBreak : 0;
  const closes = positions.map((p, j) => p + '位' + row.map((e, k) => {
    const nc = table[2 * k][j], no = table[2 * k + 1][j];
    return '触点' + (k + 1) + (nc && no ? '两边都接' : nc ? '接' + lab[k][1] : no ? '接' + lab[k][2] : '悬空');
  }).join('、'));
  const box = grow([...row.map(e => e.box), ...ports, ...extraBoxes]);
  return {type: 'selectorChangeover', tag, box, maskBoxes: [box], ports, hiddenPorts: ids.slice(ports.length), positions, positionTable: table, position,
    ...(actuator ? {actuator, actuatorAt: knob} : {}), generic: true, displayName: '通用识别 · selectorChangeover',
    description: `通用规则识别：多位置选择开关，${row.length}组转换触点（公共端、常闭端、常开端）、${positions.length}个档位（${positions.join(' / ')}）；${closes.join('，')}；${how}；待核对`,
    evidence: [{feature, count: row.length}]};
}

// A table of terminal pairs against position names, with a mark where the contact is closed.
function positionTable(pairs, {blocks, H, box}) {
  const near = b => { const q = textAt(b); return Math.hypot(Math.max(0, box.x - q.x, q.x - box.x - box.w), Math.max(0, box.y - q.y, q.y - box.y - box.h)) < 25 * H; };
  const heads = pairs.map(pair => blocks.filter(b => { const m = String(b.text).match(PAIR); if (!m || !near(b)) return false;
    return pair.includes(m[1]) && pair.includes(m[2]) && m[1] !== m[2]; }));
  if (!heads.every(h => h.length === 1) || new Set(heads.map(h => h[0])).size !== pairs.length) return null;
  const rowsAt = heads.map(h => textAt(h[0]));
  // One column of row heads, one above another; or, drawn the other way round, one row of column heads.
  if (rowsAt.every(q => Math.abs(q.y - rowsAt[0].y) < 0.6 * H) && pairs.length >= 2) return transposedTable(heads.map(h => h[0]), blocks, H);
  if (rowsAt.some(q => Math.abs(q.x - rowsAt[0].x) > 1.5 * H)) return null;
  const top = Math.min(...rowsAt.map(q => q.y)), right = Math.max(...heads.map(h => h[0].x + h[0].w));
  // Position names in one line just above the first row, right of the row heads.
  const names = blocks.filter(b => { const q = textAt(b); return q.y < top - 0.5 * H && q.y > top - 3 * H && b.x > right - 0.5 * H && b.x < right + 30 * H; })
    .map(tokens).filter(Boolean).flat().sort((u, v) => u.x - v.x);
  if (names.length < 2 || names.length > 8 || names.some(o => Math.abs(o.y - names[0].y) > 0.6 * H) || new Set(names.map(o => o.t)).size !== names.length) return null;
  const pitch = Math.min(...names.slice(1).map((o, k) => o.x - names[k].x));
  const marks = blocks.filter(b => MARK.test(String(b.text).trim())).map(textAt)
    .filter(q => q.x > names[0].x - pitch && q.x < names.at(-1).x + pitch && q.y > top - 0.6 * H && q.y < Math.max(...rowsAt.map(r => r.y)) + 0.6 * H);
  const cell = (q, i, j) => Math.abs(q.x - names[j].x) < 0.5 * pitch && Math.abs(q.y - rowsAt[i].y) < 0.6 * H;
  // Every mark in the table's area sits in one cell.
  if (!marks.length || marks.some(q => !rowsAt.some((_, i) => names.some((_, j) => cell(q, i, j))))) return null;
  const table = rowsAt.map((_, i) => names.map((_, j) => marks.some(q => cell(q, i, j))));
  return {positions: names.map(o => o.t), table, how: '位置表：表里每行是一组触点的端子号，在该档打×的触点闭合', feature: 'generic_position_table_marks'};
}

// The table turned round: the terminal pairs head the columns in one row, the position names run down one column on the
// left below them, and the marks sit where a contact's column meets a position's row.
function transposedTable(heads, blocks, H) {
  const at = heads.map(textAt), top = Math.max(...at.map(q => q.y)), left = Math.min(...heads.map(b => b.x));
  const xs = at.map(q => q.x).sort((u, v) => u - v), pitch = Math.min(...xs.slice(1).map((x, k) => x - xs[k]));
  if (pitch < 1.5 * H) return null;
  // Position names: a column just left of the first column head, starting within a few text heights below the head row,
  // one name a row, each row close below the last.
  const cand = blocks.filter(b => { const q = textAt(b); return q.y > top + 0.5 * H && q.y < top + 40 * H && b.x + b.w < left + 0.5 * H && b.x + b.w > left - 8 * H; })
    .map(b => ({b, t: tokens(b)})).filter(o => o.t && o.t.length === 1).map(o => ({t: o.t[0].t, ...textAt(o.b)})).sort((u, v) => u.y - v.y);
  const names = [];
  for (const o of cand) if (!names.length ? o.y < top + 3 * H : o.y - names.at(-1).y < 3 * H && o.y - names.at(-1).y > 0.8 * H && Math.abs(o.x - names[0].x) < 1.5 * H) names.push(o); else if (names.length) break;
  if (names.length < 2 || names.length > 8 || new Set(names.map(o => o.t)).size !== names.length) return null;
  const marks = blocks.filter(b => MARK.test(String(b.text).trim())).map(textAt)
    .filter(q => q.x > left - 0.5 * H && q.x < Math.max(...at.map(c => c.x)) + pitch && q.y > top + 0.5 * H && q.y < names.at(-1).y + 0.6 * H);
  const cell = (q, i, j) => Math.abs(q.x - at[i].x) < 0.5 * pitch && Math.abs(q.y - names[j].y) < 0.6 * H;
  if (!marks.length || marks.some(q => !at.some((_, i) => names.some((_, j) => cell(q, i, j))))) return null;
  const table = at.map((_, i) => names.map((_, j) => marks.some(q => cell(q, i, j))));
  return {positions: names.map(o => o.t), table, how: '位置表（横竖倒过来画：表头一行是各组触点的端子号，左列是档位名）：在该档打×的触点闭合', feature: 'generic_position_table_transposed_marks'};
}

// Positions named beside the knob, one of them off and one more per contact.
function legendOnly(row, {blocks, H, knob}) {
  const ports = row.flatMap(e => e.ports), box = grow(row.map(e => e.box));
  const words = blocks.filter(b => { const q = textAt(b); return Math.hypot(q.x - knob.x, q.y - knob.y) < 8 * H &&
    !ports.some(p => Math.hypot(q.x - p.x, q.y - p.y) < 1.5 * H) && !(q.x > box.x && q.x < box.x + box.w && q.y > box.y && q.y < box.y + box.h); })
    .map(tokens).filter(Boolean);
  if (!words.length) return null;
  let names;
  if (words.length === 1) names = words[0];
  else {
    // Several blocks in one line across or one column down.
    const flat = words.flat();
    if (flat.every(o => Math.abs(o.y - flat[0].y) < 0.5 * H)) names = flat.sort((u, v) => u.x - v.x);
    else if (flat.every(o => Math.abs(o.x - flat[0].x) < 1.5 * H)) names = flat.sort((u, v) => u.y - v.y);
    else return null;
  }
  const positions = names.map(o => o.t), zero = positions.filter(p => ZERO.test(p));
  if (positions.length < 3 || zero.length !== 1 || positions.length - 1 !== row.length || new Set(positions).size !== positions.length) return null;
  let k = 0;
  const order = positions.map(p => ZERO.test(p) ? -1 : k++);
  const table = row.map((_, i) => order.map(o => o === i));
  return {positions, table, how: '图上只写了档位：零位以外每档闭合一组触点，先写的档位配离旋钮近的触点，是按图示排列推断的', feature: 'generic_turn_poles_position_legend'};
}

// Single-pole selector with three or more positions, drawn as a changeover with more ways (IEC 60617 S00230 family, a
// multi-position switch): one blade hinged on the end of the common lead, and three or more fixed contacts beyond its free
// end, each the end of its own lead running on away from the hinge. The blade rests on the contact it touches; a blade
// that touches none rests in an off position, placed among the others where the blade points (so two contacts with the
// blade standing between them is the 1 - 0 - 2 centre-off switch). Each position joins the common to one contact.
// The fixed contacts of a neighbouring pole each have a hinge of their own facing them, which rules them out; a fixed
// contact's lead is a wire, longer than a glyph stroke.
const ROTARY_OUTS = 6;
const TERM = /^(?:[A-Za-z]?\d{1,3}|C|COM)$/;
export function recognizeRotarySelectors(devs, {lines = [], runEnds = [], blocks, tags = [], H, tagLetter = () => '', taken = []}) {
  const out = [];
  const d2 = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
  const dot = (p, u) => p.x * u.x + p.y * u.y;
  const sub = (p, q) => ({x: p.x - q.x, y: p.y - q.y});
  const labelOf = (p, used) => { const b = blocks.filter(b => TERM.test(String(b.text).trim()) && !used.has(b) && d2(textAt(b), p) < 2 * H).sort((u, v) => d2(textAt(u), p) - d2(textAt(v), p))[0];
    if (b) used.add(b); return b ? String(b.text).trim() : ''; };
  const len = l => Math.hypot(l.b.x - l.a.x, l.b.y - l.a.y);
  const blades = lines.filter(l => !l.dashed && len(l) > 1.5 * H && len(l) < 6 * H);
  // A stroke in line with the blade, one end at p, running on away from q (dot < 0) or past it (dot > 0): the blade drawn
  // straight on from the common lead, or the lead of the contact the straight blade rests on.
  const inLine = (blade, p, q, sign) => lines.find(l => l !== blade && !l.dashed && len(l) > 1.5 * H && [[l.a, l.b], [l.b, l.a]].some(([u, v]) =>
    d2(u, p) < 0.3 && sign * dot(sub(v, p), sub(q, p)) > 0 &&
    Math.abs((v.x - p.x) * (q.y - p.y) - (v.y - p.y) * (q.x - p.x)) < 0.05 * d2(v, p) * d2(q, p)));
  const isEnd = p => runEnds.some(e => d2(e, p) < 0.3);
  // The fixed contacts ahead of a blade: lead ends beyond its reach, each running on away from the hinge, with no other
  // hinge facing it.
  const fixedAhead = (hinge, run, D, w, n) => {
    const rel = p => ({a: dot(sub(p, hinge), w), c: dot(sub(p, hinge), n)});
    const outs = [];
    for (const e of runEnds) {
      if (e.run === run || d2(e, hinge) < 0.3 * H) continue;
      const {a, c} = rel(e);
      if (a < 0.6 * D || a > 1.5 * D || Math.abs(c) > 1.5 * D || dot(sub(e.far, e), w) < Math.max(1.5 * H, 0.5 * D)) continue;
      const faced = runEnds.some(r => r.run !== run && r.run !== e.run && d2(r, hinge) > 0.3 * H && Math.abs(rel(r).c - c) < 0.3 * H && rel(r).a > -0.5 * H && rel(r).a < a - 0.5 * H && dot(sub(r.far, r), w) < 0);
      if (!faced && !outs.some(o => d2(o, e) < 0.6 * H)) outs.push(e);
    }
    return outs;
  };
  const found = [];
  for (const blade of blades) {
    for (const [hp, fp] of [[blade.a, blade.b], [blade.b, blade.a]]) {
      const hinge = runEnds.filter(e => d2(e, hp) < 0.3 * H && dot(sub(e.far, e), sub(fp, hp)) < 0).sort((u, v) => d2(u, hp) - d2(v, hp))[0];
      if (!hinge) continue;
      const D = d2(hp, fp), L = d2(hinge.far, hinge), w = {x: (hinge.x - hinge.far.x) / L, y: (hinge.y - hinge.far.y) / L}, n = {x: -w.y, y: w.x};
      if (dot(sub(fp, hinge), w) < 0.5 * D) continue;
      found.push({hinge, fp, D, w, n, outs: fixedAhead(hinge, hinge.run, D, w, n), onAxis: false});
    }
    // The blade drawn straight on from the common lead (one run with it): the hinge is the joint between the lead's last
    // stroke and the blade. Resting on the middle contact, the blade runs on into that contact's lead, also at a joint;
    // the contacts either side stand level with that joint. Open, the blade ends short of the contacts, between two.
    for (const [hp, fp] of [[blade.a, blade.b], [blade.b, blade.a]]) {
      // Not a run end: the stroke before the blade runs on in line with it (strokes in line join into one run).
      if (isEnd(hp)) continue;
      const D = d2(hp, fp), w = {x: (fp.x - hp.x) / D, y: (fp.y - hp.y) / D}, n = {x: -w.y, y: w.x};
      const run = runEnds.find(e => d2(e, fp) < 0.3)?.run || runEnds.find(e => { const r = e.run, A = r.vertical ? 'y' : 'x', C = r.vertical ? 'x' : 'y';
        return Math.abs(hp[C] - r.c) < 0.3 && hp[A] > r.s - 0.3 && hp[A] < r.e + 0.3; })?.run;
      const hinge = {x: hp.x, y: hp.y};
      const middle = !isEnd(fp) && inLine(blade, fp, hp, -1);
      // Open, the blade's free end touches nothing (a stroke going on from it, bent away, makes it a wire).
      if (!middle && (!isEnd(fp) || lines.some(l => l !== blade && (d2(l.a, fp) < 0.3 || d2(l.b, fp) < 0.3)))) continue;
      let outs = fixedAhead(hinge, run, D, w, n);
      if (middle) {
        outs = outs.filter(o => Math.abs(dot(sub(o, hinge), w) - D) < 0.6 * H && Math.abs(dot(sub(o, hinge), n)) > 0.8 * H);
        outs.push({x: fp.x, y: fp.y, middle: true});
      }
      found.push({hinge, fp, D, w, n, outs, onAxis: true});
    }
  }
  for (const {hinge, fp, D, w, n, outs, onAxis} of found) {
      const rel = p => ({a: dot(sub(p, hinge), w), c: dot(sub(p, hinge), n)});
      outs.sort((u, v) => rel(u).c - rel(v).c);
      if (outs.length > ROTARY_OUTS || outs.slice(1).some((o, k) => rel(o).c - rel(outs[k]).c < 0.8 * H)) continue;
      const touched = outs.findIndex(o => d2(o, fp) < 0.8 * H);
      if (touched >= 0 ? outs.length < 3 : outs.length < 2) continue;
      // An open blade must point between two contacts; with only two, neither may stand on the common lead's line
      // (that is a plain make contact with a stray wire end beside it).
      const tipC = rel(fp).c;
      if (touched < 0 && (!outs.some(o => rel(o).c < tipC) || !outs.some(o => rel(o).c > tipC) || outs.length === 2 && outs.some(o => Math.abs(rel(o).c) < 0.5 * H))) continue;
      const box = grow([hinge, fp, ...outs]);
      if (taken.some(b => overlaps(b, box, -0.3 * H)) || out.some(o => overlaps(o.box, box))) continue;
      const bd = t => Math.hypot(Math.max(0, box.x - t.x, t.x - box.x - box.w), Math.max(0, box.y - t.y, t.y - box.y - box.h));
      const tag = tags.filter(t => /^S/.test(tagLetter(t.code)) && bd(t) < 8 * H).sort((u, v) => bd(u) - bd(v))[0]?.code;
      if (!tag) continue;
      const used = new Set(), cLabel = labelOf(hinge, used), labels = outs.map((o, k) => labelOf(o, used) || String(k + 1));
      // Positions in order across the contacts; the off position sits where the blade points.
      const positions = [...labels];
      let restAt = touched;
      if (touched < 0) { restAt = outs.filter(o => rel(o).c < tipC).length; positions.splice(restAt, 0, '0'); }
      const table = outs.map((_, k) => positions.map((__, j) => j === (touched < 0 && k >= restAt ? k + 1 : k)));
      const ports = [{id: 'C', label: cLabel || 'C', x: hinge.x, y: hinge.y}, ...outs.map((o, k) => ({id: String(k + 1), label: labels[k], x: o.x, y: o.y}))];
      out.push({type: 'selectorRotary', tag, box, maskBoxes: [box], ports, hiddenPorts: ['1', '2', '3', '4', '5', '6'].slice(outs.length), positions, positionTable: table,
        position: restAt, generic: true, displayName: '通用识别 · selectorRotary',
        description: `通用规则识别：单刀${outs.length}掷转换开关，${positions.length}个档位（${positions.join(' / ')}）；公共端 ${cLabel || 'C'} 每档接一个输出端${touched < 0 ? '，0 位全部断开' : ''}；静止在刀片所在的 ${positions[restAt]} 位${onAxis ? '；刀片画在公共端引线的延长线上，铰点取刀片和引线的分笔处' : ''}；档位名取自输出端子号，待核对`,
        evidence: [{feature: 'generic_rotary_blade_' + (onAxis ? 'on_axis' : 'fan') + (touched < 0 ? '_off' : ''), count: outs.length}]});
  }
  // The gap scan reads the blade with one of the fixed contacts as a plain contact: the selector replaces it.
  for (const s of out) for (let i = devs.length - 1; i >= 0; i--) {
    const d = devs[i];
    if (d.generic && d.ports?.length <= 3 && d.ports.every(p => p.x > s.box.x - 0.5 * H && p.x < s.box.x + s.box.w + 0.5 * H && p.y > s.box.y - 0.5 * H && p.y < s.box.y + s.box.h + 0.5 * H)) devs.splice(i, 1);
  }
  return out;
}
