// 横竖倒画的位置表、多组触点的急停按钮本体、三到四个二次绕组的电流互感器、带阻尼二极管的三极管。
// 1. 位置表横竖倒画（docs/generic-selector.js）：表头一行印各组触点的端子号（1-2、3-4，或转换触点的 11-12、11-14），
//    左列自上而下印档位名，该档闭合的格子里打 ×。多位开关（常开触点）和转换触点多位开关都认，读法和正着画的表一样。
//    近似反例：有一个 × 落在格子外、表头端子号对不上、两个档位同名、档位名没对齐成一列。
// 2. 急停本体（docs/generic-actuators.js 的 groupEstopPoles）：同一位号、同一断口、由一个蘑菇头联动的二到六组触点合成一个急停：
//    两常闭仍是 estop2NC，两常闭一常开是 estop2NC1NO，其余（三个以上常闭、一常闭一常开、两常闭两常开……）是 estopMulti，
//    poleKinds 按离蘑菇头由近到远记每组是常闭还是常开。全是常开触点的不合（那是急停的辅助触点）。
//    近似反例：两个常开、没画蘑菇头、位号不同。
// 3. 电流互感器（docs/generic-transformers.js 2a）：一根不断开的导线穿过并排的三个或四个等大圆环，每个圆环一组二次引线，
//    认成 currentTA3 / currentTA4，二次绕组按 1S…4S 标记编号；只标了一部分时，标了的按标记就位、没标的按位置补空位；
//    都没标时按位置编号（上或左为 1S），都注明待核对。近似反例：五个圆环（既不合成也不再拆成单只互感器）、中间一个圆环大小不等、
//    导线在圆环之间断开、有一个圆环没有二次引线、位号不是 TA。
// 4. 带阻尼二极管的三极管（docs/generic-symbols.js 的 pairDampers）：三极管旁边一条支路上画一只二极管，支路两头各一根横线
//    接到三极管集电极、发射极外侧的导线上，二极管方向和三极管导通方向相反（NPN 阳极接发射极，PNP 阳极接集电极），
//    合成 npnDamper / pnpDamper，端子仍是 C / B / E。近似反例：二极管同向（不是阻尼管）、只有一根横线接上、离得太远、位号不同、
//    集电极导线在横线处断开。
// 位号、端子号都是编的，不取自任何实际图纸。PDF 坐标原点在左下角，页高 595；字高 6，即 H≈6。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tracePdf, text} from './helpers/pdf.mjs';
import {matchSnapshot} from './helpers/snapshot.mjs';
import {defs} from '../docs/symbols.js';
import {evaluateCircuit, validateProject} from '../docs/circuit-solver.js';
import {build} from './helpers/circuit.mjs';
import {groupEstopPoles} from '../docs/generic-actuators.js';

const SNAP = 'recognition-tabletransposed-estop-ct-damper';
const r2 = v => Math.round(v * 100) / 100;
const line = (x0, y0, x1, y1) => `${r2(x0)} ${r2(y0)} m ${r2(x1)} ${r2(y1)} l S`;
const dash = (x0, y0, x1, y1) => `[1.5 1.5] 0 d ${line(x0, y0, x1, y1)} [] 0 d`;
const page = parts => ['0.5 w', ...parts].join('\n');
const pick = (r, re) => r.devices.filter(d => d.generic && re.test(d.type));
const digest = (r, re) => pick(r, re).map(d => ({type: d.type, tag: d.tag, box: d.box, ports: d.ports.map(p => ({id: p.id, label: p.label, x: p.x, y: p.y})),
  hiddenPorts: d.hiddenPorts, positions: d.positions, positionTable: d.positionTable, poleKinds: d.poleKinds, description: d.description, evidence: d.evidence}))
  .sort((a, b) => a.tag.localeCompare(b.tag) || a.type.localeCompare(b.type));

// ---------- 1. 横竖倒画的位置表 ----------
// 旋钮操作的常开触点（同 recognition-selector-multi）：竖着画，上导线到 y = 480，下导线从 y = 450 起，刀片从 (x, 450) 斜到 (x − 6, 477)；
// 端子号 2k+1、2k+2；旋钮在第一组左边 17，联动虚线在 y = 474 画到第一个刀片。
const nopole = (x, terms) => [line(x, 520, x, 480), line(x, 450, x, 410), line(x, 450, x - 6, 477), text(x + 3, 484, terms[0]), text(x + 3, 442, terms[1])];
const knob = k => [line(k, 474, k, 477), line(k, 474, k, 471), line(k, 477, k + 2.8, 477), line(k - 2.8, 471, k, 471)];
const turned = (x, tag, poles = 2) => [...Array.from({length: poles}, (_, i) => nopole(x + 14 * i, [String(2 * i + 1), String(2 * i + 2)])).flat(),
  dash(x - 17, 474, x - 5.3, 474), ...knob(x - 17), text(x - 30, 481, tag)];
// 倒画的位置表：表头 heads（端子号）依次印在 (x + 30 + 25j, y)，左列档位名 names[i] 印在 (x + shift[i], y − 12(i+1))；
// marks 里的 [j, i] 表示第 j 列（那组触点或那条通路）在第 i 档闭合，在对应格子印 X；out 时在第一列两行之间多印一个 X（落在格子外）。
const tt = (x, y, heads, names, marks, {shift = [], out = false} = {}) => [...heads.map((h, j) => text(x + 30 + 25 * j, y, h)),
  ...names.map((t, i) => text(x + (shift[i] || 0), y - 12 * (i + 1), t)), ...marks.map(([j, i]) => text(x + 32 + 25 * j, y - 12 * (i + 1), 'X')),
  ...(out ? [text(x + 32, y - 18, 'X')] : [])];
// 转换触点（同 recognition-changeover-multi-rc3）：公共端在下（y 300），刀片斜到 (x−6, 318)；常开端在轴线上方，常闭端的搭边在左侧，
// 常闭引线从 (x−16, 320) 往上到 420。端子号 k1（公共端）、k4（常开）、k2（常闭）；两组相距 50，旋钮在第一组左边 17。
const cpole = (x, tag, t) => [line(x, 150, x, 300), line(x, 300, x - 6, 318), line(x, 320, x, 450), line(x - 3, 320, x - 16, 320), line(x - 16, 320, x - 16, 420),
  text(x + 2, 294, t + '1'), text(x + 2, 322, t + '4'), text(x - 24, 322, t + '2'), text(x + 10, 340, tag)];
const cknob = fx => [line(fx, 309, fx, 314), line(fx - 3, 309, fx - 3, 304), line(fx, 309, fx - 3, 309)];
const csw = (x, tag, n) => [...Array.from({length: n}, (_, k) => cpole(x + 50 * k, tag, String(k + 1))).flat(),
  `[1.5 1.5] 0 d ${x + 50 * (n - 1) - 3} 309 m ${x - 17} 309 l S [] 0 d`, ...cknob(x - 17)];
const SEL = /^(?:selectorMulti|selectorChangeover)$/;
const sel = r => pick(r, SEL).map(d => [d.type, d.tag, d.positions.join('/'), d.positionTable.map(row => row.map(v => v ? 1 : 0).join('')).join(' '), d.position])
  .sort((a, b) => a[1].localeCompare(b[1]));

test('位置表横竖倒画：表头一行是端子号、左列是档位名，常开触点多位开关和转换触点多位开关都按表通断', async () => {
  const r = await tracePdf(page([...turned(150, '5S31'), ...tt(200, 500, ['1-2', '3-4'], ['HAND', '0', 'AUTO'], [[0, 0], [1, 2]]),
    ...turned(450, '5S32', 3), ...tt(520, 520, ['1-2', '3-4', '5-6'], ['I', '0', 'II', 'III'], [[0, 0], [1, 2], [2, 3], [0, 3]])]));
  const c = await tracePdf(page([...csw(150, '-S33', 2), ...tt(230, 260, ['11-12', '11-14', '21-22', '21-24'], ['I', '0', 'II'], [[0, 1], [0, 2], [1, 0], [2, 0], [2, 1], [3, 2]])]));
  assert.deepEqual(sel(r), [['selectorMulti', '5S31', 'HAND/0/AUTO', '100 001', 1], ['selectorMulti', '5S32', 'I/0/II/III', '1001 0010 0001', 1]]);
  assert.deepEqual(sel(c), [['selectorChangeover', '-S33', 'I/0/II', '011 100 110 001', 1]]);
  for (const d of [...pick(r, SEL), ...pick(c, SEL)]) {
    assert.match(d.description, /横竖倒过来画/);
    assert.ok(d.evidence.some(e => /transposed/.test(e.feature)), JSON.stringify(d.evidence));
  }
  matchSnapshot(SNAP, '倒画的位置表', [...digest(r, SEL), ...digest(c, SEL)]);
});

test('位置表横竖倒画近似反例：一个 × 落在格子外、表头端子号对不上、两个档位同名、档位名没对齐，都不按表读', async () => {
  const cases = {
    out: [...turned(150, '5S34'), ...tt(200, 500, ['1-2', '3-4'], ['HAND', '0', 'AUTO'], [[0, 0], [1, 2]], {out: true})],
    terms: [...turned(150, '5S35'), ...tt(200, 500, ['1-2', '5-6'], ['HAND', '0', 'AUTO'], [[0, 0], [1, 2]])],
    twins: [...turned(150, '5S36'), ...tt(200, 500, ['1-2', '3-4'], ['I', '0', 'I'], [[0, 0], [1, 2]])],
    shifted: [...turned(150, '5S37'), ...tt(200, 500, ['1-2', '3-4'], ['HAND', '0', 'AUTO'], [[0, 0], [1, 2]], {shift: [0, -12, 0]})],
  };
  for (const [k, parts] of Object.entries(cases)) {
    const r = await tracePdf(page(parts));
    assert.ok(!pick(r, SEL).some(d => /transposed/.test(JSON.stringify(d.evidence))), k + ' ' + JSON.stringify(sel(r)));
  }
});

// ---------- 2. 多组触点的急停本体 ----------
// 竖画的触点，导线 520→470、460→410；常闭：搭边 (x, 470)–(x+3.5, 470)，刀片 (x, 460)→(x+2.4, 474.2)；常开：刀片 (x, 460)→(x−4.5, 469.5)。
// 蘑菇头：短直线拼成的实心半圆；联动虚线 y = 465 从蘑菇头画过所有触点。kinds 自左（离蘑菇头近）往右；head 为 false 时不画蘑菇头和联动线。
const r1 = v => Math.round(v * 100) / 100;
const epole = (x, {nc = true, terms = ['1', '2']} = {}) => [line(x, 520, x, 470), line(x, 460, x, 410),
  ...(nc ? [line(x, 470, x + 3.5, 470), line(x, 460, x + 2.4, 474.2)] : [line(x, 460, x - 4.5, 469.5)]), text(x + 3, 474, terms[0]), text(x + 3, 452, terms[1])];
const mushroom = x => { const pts = Array.from({length: 13}, (_, i) => { const a = Math.PI / 2 + Math.PI * i / 12; return [x + 3.1 * Math.cos(a), 465 + 3.2 * Math.sin(a)]; });
  return [`${pts.map(([px, py], i) => `${r1(px)} ${r1(py)} ${i ? 'l' : 'm'}`).join(' ')} h f`, line(x, 462.2, x, 467.8)]; };
const estop = (x, tag, kinds, {head = true} = {}) => {
  const xs = kinds.map((_, i) => x + 14 * i), v = x - 5.7, dashes = [];
  for (let s = v; s < xs.at(-1); s += 12.3) dashes.push(line(r1(s), 465, r1(s + 8.7), 465));
  return [...xs.flatMap((px, i) => epole(px, {nc: kinds[i] === 'NC', terms: kinds[i] === 'NC' ? [`${i + 1}1`, `${i + 1}2`] : [`${i + 1}3`, `${i + 1}4`]})),
    ...(head ? [...dashes, line(v, 465, v - 4.2, 461), line(v - 4.2, 461, v - 8.4, 465), line(v - 8.4, 465, v - 11.3, 465), ...mushroom(v - 11.3)] : []),
    text(x - 30, 471, tag)];
};
const HAND = /^(?:button|estop|contact)/;
const hand = r => pick(r, HAND).map(d => [d.type, d.tag, (d.poleKinds || []).join(','), d.ports.map(p => p.id + '=' + p.label).join(' ')])
  .sort((a, b) => a[1].localeCompare(b[1]) || a[0].localeCompare(b[0]) || a[3].localeCompare(b[3]));

test('急停本体：一个蘑菇头联动三组以上触点或常闭加常开，合成 estop2NC1NO 或 estopMulti，按离蘑菇头的远近记每组常闭常开', async () => {
  const r = await tracePdf(page([...estop(120, '7S31', ['NC', 'NC', 'NC']), ...estop(260, '7S32', ['NC', 'NC', 'NO']), ...estop(400, '7S33', ['NC', 'NO']),
    ...estop(540, '7S34', ['NC', 'NO', 'NC', 'NO'])]));
  assert.deepEqual(hand(r), [
    ['estopMulti', '7S31', 'NC,NC,NC', '1A=11 · 触点1 1B=12 · 触点1 2A=21 · 触点2 2B=22 · 触点2 3A=31 · 触点3 3B=32 · 触点3'],
    ['estop2NC1NO', '7S32', '', '1A=11 · 触点1 2A=12 · 触点1 1B=21 · 触点2 2B=22 · 触点2 3=33 · 触点3 4=34 · 触点3'],
    ['estopMulti', '7S33', 'NC,NO', '1A=11 · 触点1 1B=12 · 触点1 2A=23 · 触点2 2B=24 · 触点2'],
    ['estopMulti', '7S34', 'NC,NO,NC,NO', '1A=11 · 触点1 1B=12 · 触点1 2A=23 · 触点2 2B=24 · 触点2 3A=31 · 触点3 3B=32 · 触点3 4A=43 · 触点4 4B=44 · 触点4'],
  ]);
  const four = pick(r, /^estopMulti$/).find(d => d.tag === '7S34');
  assert.deepEqual(four.hiddenPorts, ['5A', '5B', '6A', '6B']);
  assert.equal(four.actuator, 'mushroom');
  assert.match(four.description, /4组触点（触点1常闭、触点2常开、触点3常闭、触点4常开）/);
  matchSnapshot(SNAP, '多组触点急停', digest(r, /^estop/));
});

test('急停本体近似反例：两个常开触点、没画蘑菇头、三组触点位号各不相同，都不合成多组急停', async () => {
  const r = await tracePdf(page([...estop(120, '7S35', ['NO', 'NO']), ...estop(260, '7SE36', ['NC', 'NC', 'NC'], {head: false})]));
  const kinds = hand(r);
  assert.ok(!kinds.some(([type]) => /^estop(?:Multi|2NC1NO|2NC)$/.test(type)), JSON.stringify(kinds));
  assert.deepEqual(kinds.filter(d => d[1] === '7S35').map(d => d[0]), ['estopAuxNO', 'estopAuxNO']);
  // 位号各不相同的三组带蘑菇头的触点（两常闭一常开）各归各的按钮。
  const at = (x, tag, nc = true) => ({type: nc ? 'estop' : 'estopAuxNO', tag, actuator: 'mushroom', vertical: true, axis: x, span: [125, 135], box: {x: x - 2, y: 125, w: 6, h: 10},
    ports: nc ? [{id: '11', label: '1', x, y: 125}, {id: '12', label: '2', x, y: 135}] : [{id: '13', label: '3', x, y: 125}, {id: '14', label: '4', x, y: 135}]});
  assert.deepEqual(groupEstopPoles([at(200, '7S37'), at(214, '7S38'), at(228, '7S39', false)], 6).map(d => d.type), ['estop', 'estop', 'estopAuxNO']);
  assert.deepEqual(groupEstopPoles([at(200, '7S37'), at(214, '7S37'), at(228, '7S37', false)], 6).map(d => d.type), ['estop2NC1NO']);
  // 同位号但离得远的一组触点（相隔十几个字高）不算同一个按钮。
  assert.deepEqual(groupEstopPoles([at(200, '7S40'), at(214, '7S40'), at(300, '7S40', false)], 6).map(d => d.type), ['estop2NC', 'estopAuxNO']);
  // 蘑菇头画在第二组触点旁时，合成后的按钮仍记蘑菇头和它的位置。
  const [m] = groupEstopPoles([{...at(200, '7S41'), actuator: undefined}, {...at(214, '7S41', false), actuatorAt: {x: 209, y: 130}}], 6);
  assert.deepEqual([m.type, m.actuator, m.actuatorAt], ['estopMulti', 'mushroom', {x: 209, y: 130}]);
});

test('元件库：多组触点急停按 poleKinds 通断，按下后常闭组断开、常开组闭合；触点组设置不合法时不让导入', () => {
  assert.deepEqual(defs.estopMulti.ports.map(p => p[0]), ['1A', '1B', '2A', '2B', '3A', '3B', '4A', '4B', '5A', '5B', '6A', '6B']);
  const lit = pressed => evaluateCircuit(build().add('G1', 'dc').add('S1', 'estopMulti', {state: pressed, poleKinds: ['NC', 'NO']}).add('H1', 'lamp').add('H2', 'lamp')
    .wire('G1', 'P', 'S1', '1A').wire('S1', '1B', 'H1', '1').wire('H1', '2', 'G1', 'N')
    .wire('G1', 'P', 'S1', '2A').wire('S1', '2B', 'H2', '1').wire('H2', '2', 'G1', 'N').p).energized;
  assert.deepEqual(['H1', 'H2'].filter(h => lit(false).includes(h)), ['H1']);
  assert.deepEqual(['H1', 'H2'].filter(h => lit(true).includes(h)), ['H2']);
  for (const bad of [[], ['NC', 'XX'], ['NC', 'NC', 'NC', 'NC', 'NC', 'NC', 'NC'], 'NC'])
    assert.throws(() => validateProject(build().add('S1', 'estopMulti', {poleKinds: bad}).p), /急停触点组设置无效/, JSON.stringify(bad));
});

// ---------- 3. 三到四个二次绕组的电流互感器 ----------
// 竖直导线 x = 300 从 480 到 150 不断开；圆环圆心 (300, rings[i])，半径 radii[i]（默认 6），每个圆环右边两根二次引线（离圆心 ±3，到 x = 340），
// names[i] 是旁边印的端子名（null 不印）；bare 里的圆环不画二次引线；flip 时 x、y 对调画成横的。位号印在第一个圆环左上方。
const rimX = (r, d) => Math.sqrt(r * r - d * d);
const cores = ({rings = [344, 320, 296], names = [['1S1', '1S2'], ['2S1', '2S2'], ['3S1', '3S2']], radii = [], bare = [], tag = '-TA31', flip = false,
  wire = [[300, 480, 300, 150]]} = {}) => {
  const L = flip ? (x0, y0, x1, y1) => line(y0, x0, y1, x1) : line, T = flip ? (x, y, s) => text(y, x, s) : text;
  const C = (cx, cy, r) => { const k = 0.5523 * r, [X, Y] = flip ? [cy, cx] : [cx, cy];
    return `${X + r} ${Y} m ${X + r} ${Y + k} ${X + k} ${Y + r} ${X} ${Y + r} c ${X - k} ${Y + r} ${X - r} ${Y + k} ${X - r} ${Y} c ` +
      `${X - r} ${Y - k} ${X - k} ${Y - r} ${X} ${Y - r} c ${X + k} ${Y - r} ${X + r} ${Y - k} ${X + r} ${Y} c h S`; };
  return page([...wire.map(w => L(...w)), ...rings.map((y, i) => C(300, y, radii[i] || 6)),
    ...rings.flatMap((y, i) => bare.includes(i) ? [] : [L(300 + rimX(radii[i] || 6, 3), y + 3, 340, y + 3), L(300 + rimX(radii[i] || 6, 3), y - 3, 340, y - 3),
      ...(names[i] ? [T(310, y + 4, names[i][0]), T(310, y - 7, names[i][1])] : [])]),
    T(302, rings[0] + 12, 'P1'), T(302, rings.at(-1) - 16, 'P2'), T(276, rings[0] + 6, tag)]);
};
const CT = /^currentTA\d?$/;
const ct = r => pick(r, CT).map(d => [d.type, d.tag, d.ports.map(p => p.id + '=' + p.label).join(' ')]).sort((a, b) => a[1].localeCompare(b[1]));
const ctAt = r => Object.fromEntries(pick(r, CT)[0].ports.map(p => [p.id, [Math.round(p.x), Math.round(p.y)]]));

test('多铁芯电流互感器：导线穿过并排的三个、四个圆环认成 currentTA3 / currentTA4，二次绕组按 1S…4S 标记编号，横画也认', async () => {
  const three = await tracePdf(cores());
  assert.deepEqual(ct(three), [['currentTA3', '-TA31', 'P1=P1 P2=P2 1S1=1S1 1S2=1S2 2S1=2S1 2S2=2S2 3S1=3S1 3S2=3S2']]);
  // 上圆环顶 350 → 245，下圆环底 290 → 305；第一组引线 347 / 341 → 248 / 254。
  assert.deepEqual(ctAt(three), {P1: [300, 245], P2: [300, 305], '1S1': [306, 248], '1S2': [306, 254], '2S1': [306, 272], '2S2': [306, 278], '3S1': [306, 296], '3S2': [306, 302]});
  assert.ok(!three.devices.some(d => d.type === 'currentTA' || d.type === 'currentTA2'), '三个圆环不应再拆成单只或双铁芯互感器');
  const four = await tracePdf(cores({rings: [368, 344, 320, 296], names: [['4S1', '4S2'], ['3S1', '3S2'], ['2S1', '2S2'], ['1S1', '1S2']], tag: '-TA32'}));
  assert.deepEqual(ct(four), [['currentTA4', '-TA32', 'P1=P1 P2=P2 1S1=1S1 1S2=1S2 2S1=2S1 2S2=2S2 3S1=3S1 3S2=3S2 4S1=4S1 4S2=4S2']]);
  assert.deepEqual(ctAt(four)['1S1'], [306, 296]);
  const flat = await tracePdf(cores({flip: true, tag: '-TA33'}));
  assert.deepEqual(ct(flat).map(d => d[0] + ' ' + d[1]), ['currentTA3 -TA33']);
  matchSnapshot(SNAP, '多铁芯电流互感器', [...digest(three, CT), ...digest(four, CT)]);
});

test('多铁芯电流互感器：只标了一部分的按标记就位、没标的按位置补空位；标记重复或都没标时按位置编号，都注明', async () => {
  const part = await tracePdf(cores({names: [null, null, ['1S1', '1S2']]}));
  assert.deepEqual(ctAt(part)['1S1'], [306, 296]);
  assert.deepEqual(ctAt(part)['2S1'], [306, 248]);
  assert.match(pick(part, CT)[0].description, /没印标记的二次绕组按位置补到空着的编号上/);
  // 两组印了同一个标记：标记作废，按位置编号。
  const twin = await tracePdf(cores({names: [['1S1', '1S2'], ['1S1', '1S2'], null]}));
  assert.deepEqual([ctAt(twin)['1S1'], ctAt(twin)['3S1']], [[306, 248], [306, 296]]);
  assert.match(pick(twin, CT)[0].description, /三组二次绕组按位置编号/);
  const plain = await tracePdf(cores({names: []}));
  assert.deepEqual(ctAt(plain)['1S1'], [306, 248]);
  assert.match(pick(plain, CT)[0].description, /三组二次绕组按位置编号/);
});

test('多铁芯近似反例：五个圆环、中间一个大小不等、导线在圆环之间断开、一个圆环没有二次引线、位号不是 TA，都不认成 currentTA3', async () => {
  const cases = {
    five: cores({rings: [392, 368, 344, 320, 296], names: []}),
    unequal: cores({radii: [6, 4.5, 6]}),
    broken: cores({wire: [[300, 480, 300, 309], [300, 307, 300, 150]]}),
    bare: cores({bare: [1]}),
    tag: cores({tag: '-K31'}),
  };
  for (const [k, parts] of Object.entries(cases)) {
    const r = await tracePdf(parts);
    assert.ok(!pick(r, /^currentTA[34]$/).length, k + ' ' + JSON.stringify(ct(r)));
  }
  assert.deepEqual(ct(await tracePdf(cases.five)), [], '五个圆环也不应拆成单只互感器');
});

test('元件库：三个、四个二次绕组的电流互感器一次侧穿心导通，二次端子 1S1…4S2', () => {
  assert.deepEqual(defs.currentTA3.ports.map(p => p[0]), ['P1', 'P2', '1S1', '1S2', '2S1', '2S2', '3S1', '3S2']);
  assert.deepEqual(defs.currentTA4.ports.map(p => p[0]), ['P1', 'P2', '1S1', '1S2', '2S1', '2S2', '3S1', '3S2', '4S1', '4S2']);
  for (const type of ['currentTA3', 'currentTA4']) {
    const on = evaluateCircuit(build().add('G1', 'dc').add('TA1', type).add('H1', 'lamp').wire('G1', 'P', 'TA1', 'P1').wire('TA1', 'P2', 'H1', '1').wire('H1', '2', 'G1', 'N').p).energized;
    assert.ok(on.includes('H1'), type);
  }
});

// ---------- 4. 带阻尼二极管的三极管 ----------
// 三极管（同 recognition-transistors）：导线在 x，上段 400→330，下段 290→220；横杠在导线左边 10（y 324–296），基极线 y 310 往左引出 20；
// 发射极在下。NPN 箭头朝导线，PNP 箭头朝横杠。二极管支路在导线右边 dx：横线 y = hi 和 y = lo 从导线接到 x + dx，
// 二极管三角形 12 宽、24 高（y 298–322），up 为 true 时尖朝上（阴极在上）。only：只画上面那根横线；flip：x、y 对调画成横的；
// dtag：二极管旁另印的位号；cut：集电极导线在上面那根横线处断开（横线接不到集电极）。
const arrowAt = (L, tx, ty, dx, dy) => { const n = Math.hypot(dx, dy); dx /= n; dy /= n; const bx = tx - 3 * dx, by = ty - 3 * dy;
  return [L(tx, ty, bx - 1.5 * dy, by + 1.5 * dx), L(tx, ty, bx + 1.5 * dy, by - 1.5 * dx)]; };
const damped = (x, tag, {pnp = false, up = !pnp, dx = 25, only = false, flip = false, dtag = '', cut = false} = {}) => {
  const L = flip ? (x0, y0, x1, y1) => line(y0, x0, y1, x1) : line, T = flip ? (a, b, s) => text(b, a, s) : text;
  const b = x - 10, d = x + dx, [base, bar] = up ? [298, 322] : [322, 298];
  const tri = flip ? `${base} ${d - 6} m ${base} ${d + 6} l ${bar} ${d} l h S` : `${d - 6} ${base} m ${d + 6} ${base} l ${d} ${bar} l h S`;
  return [...(cut ? [L(x, 400, x, 354), L(x, 346, x, 330)] : [L(x, 400, x, 330)]), L(x, 290, x, 220), L(x, 330, b, 320), L(x, 290, b, 300), L(b, 324, b, 296), L(b, 310, b - 20, 310), T(x - 34, 336, tag),
    ...(pnp ? arrowAt(L, x - 8, 298, -10, 10) : arrowAt(L, x - 2, 292, 10, -10)),
    L(x, 350, d, 350), L(d, 350, d, 322), L(d, 298, d, 270), ...(only ? [] : [L(d, 270, x, 270)]), tri, L(d - 6, bar, d + 6, bar), ...(dtag ? [T(d + 8, 312, dtag)] : [])];
};
const BJT = /^(?:npn|pnp|npnDamper|pnpDamper|diode)$/;
const bj = r => pick(r, BJT).map(d => [d.type, d.tag, d.ports.map(p => p.id + '=' + p.label).join(' ')]).sort((a, b) => a[1].localeCompare(b[1]) || a[0].localeCompare(b[0]));

test('带阻尼二极管的三极管：旁边支路上反向并一只二极管，两根横线接到集电极、发射极外侧，合成 npnDamper / pnpDamper，横画也认', async () => {
  const r = await tracePdf(page([...damped(150, '-V31'), ...damped(350, '-V32', {pnp: true})]));
  assert.deepEqual(bj(r), [['npnDamper', '-V31', 'C=C E=E B=B'], ['pnpDamper', '-V32', 'C=C E=E B=B']]);
  const n = pick(r, /^npnDamper$/)[0];
  // 集电极导线端 (150, 330) → 页面 y 265，发射极 (150, 290) → 305，基极线外端 (120, 310) → (120, 285)。
  assert.deepEqual(n.ports.map(p => [p.id, Math.round(p.x), Math.round(p.y)]), [['C', 150, 265], ['E', 150, 305], ['B', 120, 285]]);
  assert.equal(n.maskBoxes.length, 2);
  assert.match(n.description, /阳极接发射极/);
  assert.match(pick(r, /^pnpDamper$/)[0].description, /阳极接集电极/);
  const flat = await tracePdf(page(damped(150, '-V33', {flip: true})));
  assert.deepEqual(bj(flat).map(d => d[0] + ' ' + d[1]), ['npnDamper -V33']);
  matchSnapshot(SNAP, '带阻尼二极管的三极管', digest(r, BJT));
});

test('带阻尼二极管的三极管：二极管引线不和集电极、发射极短接，三个端子各接各的导线', async () => {
  const r = await tracePdf(page([...damped(150, '-V34'), '140 400 m 160 400 l 160 420 l 140 420 l h S', text(120, 412, '-H31'), line(150, 420, 150, 450),
    '140 200 m 160 200 l 160 220 l 140 220 l h S', text(120, 212, '-H32'), line(150, 200, 150, 180)]));
  const v = pick(r, /^npnDamper$/)[0], conns = (r.pageCircuit || r.partialCircuit).connections;
  const node = port => conns.find(c => c.from.deviceId === v.id && c.from.port === port)?.to;
  assert.ok(node('C') && node('E'), JSON.stringify(conns));
  assert.notDeepEqual(node('C'), node('E'));
  const lamp = tag => r.devices.find(d => d.tag === tag).id;
  assert.ok(conns.some(c => c.from.deviceId === lamp('-H31') && c.to.junction === node('C').junction));
  assert.ok(conns.some(c => c.from.deviceId === lamp('-H32') && c.to.junction === node('E').junction));
});

test('阻尼二极管近似反例：二极管和三极管同向、只有一根横线接上、离得太远、二极管另有位号、集电极导线在横线处断开，都不合成', async () => {
  const cases = {
    same: damped(150, '-V35', {up: false}),
    only: damped(150, '-V36', {only: true}),
    far: damped(150, '-V37', {dx: 70, dtag: '-V37'}),
    cut: damped(150, '-V40', {cut: true}),
    other: damped(150, '-V38', {dtag: '-V39'}),
  };
  for (const [k, parts] of Object.entries(cases)) {
    const r = await tracePdf(page(parts));
    assert.ok(!pick(r, /Damper$/).length, k + ' ' + JSON.stringify(bj(r)));
    assert.ok(pick(r, /^npn$/).length === 1, k + ' 三极管应仍单独认出 ' + JSON.stringify(bj(r)));
  }
});

test('元件库：带阻尼二极管的三极管基极不驱动时只有二极管方向导通（NPN E→C，PNP C→E）', () => {
  for (const [type, from, to] of [['npnDamper', 'E', 'C'], ['pnpDamper', 'C', 'E']]) {
    assert.deepEqual(defs[type].ports.map(p => p[0]), ['C', 'E', 'B']);
    const lit = (a, b) => evaluateCircuit(build().add('G1', 'dc').add('V1', type).add('H1', 'lamp').wire('G1', 'P', 'V1', a).wire('V1', b, 'H1', '1').wire('H1', '2', 'G1', 'N').p).energized.includes('H1');
    assert.equal(lit(from, to), true, type + ' ' + from + '→' + to);
    assert.equal(lit(to, from), false, type + ' ' + to + '→' + from);
  }
});
