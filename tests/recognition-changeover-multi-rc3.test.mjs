// 转换触点画的多位置选择开关（docs/generic-selector.js 第 3 部分）和三角形接法的三相 RC 吸收器（docs/generic-rc3.js）。
// 多位置选择开关：同一位号 S 的几组转换触点（公共端、常闭端、常开端）并排，由一个保持型旋钮经联动虚线操作，旁边有
// 1. 位置表：每组触点两行（公共端–常闭端如 11-12、公共端–常开端如 11-14），在该档打 × 的通路接通；或
// 2. 只写档位字：零位一个、其余档位数等于触点组数，零位时各公共端接常闭端，其余每档把一组拨到常开端（先写的配离旋钮近的），是推断的。
// 合成 selectorChangeover，端子 1C/1NC/1NO、2C/2NC/2NO…，开关停在零位。
// 近似反例：没有位置表也没有档位字（各自仍是两位转换开关 / 转换触点）、表里端子号对不上、档位数和触点组数对不上、两组位号不同。
// 三相 RC 吸收器：三个 RC 支路（电阻方框加电容两块极板，同在一根轴线上）首尾相接成三角形，支路可以斜着画；三个顶点从左到右为
// X1/X2/X3，位号取附近的 R / RC 类位号。近似反例：只有两个支路是 RC（第三边只有电阻）、星形接法（三支路接到一个中心点）、没有位号。
// 位号、端子号都是编的，不取自任何实际图纸。PDF 坐标原点在左下角，页高 595；字高 6，即 H≈6。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tracePdf, text} from './helpers/pdf.mjs';
import {matchSnapshot} from './helpers/snapshot.mjs';
import {defs} from '../docs/symbols.js';
import {evaluateCircuit, validateProject} from '../docs/circuit-solver.js';
import {build} from './helpers/circuit.mjs';

const SNAP = 'recognition-changeover-multi-rc3';
const r2 = v => Math.round(v * 100) / 100;
const line = (x0, y0, x1, y1) => `${r2(x0)} ${r2(y0)} m ${r2(x1)} ${r2(y1)} l S`;
const page = parts => ['0.5 w', ...parts].join('\n');

// 竖画的转换触点：公共端在下（y 300），刀片斜到 (x−6, 318)；常开端在轴线上方（y 320 往上），常闭端的搭边在左侧 y 320，
// 常闭引线从 (x−16, 320) 往上到 420。端子号 t1（公共端）、t4（常开）、t2（常闭），位号印在常开端右边 (x+10, 340)。
const pole = (x, tag, t) => [line(x, 150, x, 300), line(x, 300, x - 6, 318), line(x, 320, x, 450), line(x - 3, 320, x - 16, 320), line(x - 16, 320, x - 16, 420),
  ...(t ? [text(x + 2, 294, t + '1'), text(x + 2, 322, t + '4'), text(x - 24, 322, t + '2')] : []), text(x + 10, 340, tag)];
// 旋钮（Z 形旋转操作件）在第一组左边 17；联动虚线一笔从最后一组刀片中部穿过各组画到旋钮。n 组触点相距 50，第 k 组端子号 k1/k2/k4，bare 那组不印端子号。
const knob = fx => [line(fx, 309, fx, 314), line(fx - 3, 309, fx - 3, 304), line(fx, 309, fx - 3, 309)];
const sw = (x, tag, n, {tags, bare = -1} = {}) => [...Array.from({length: n}, (_, k) => pole(x + 50 * k, tags?.[k] || tag, k === bare ? null : String(k + 1))).flat(),
  `[1.5 1.5] 0 d ${x + 50 * (n - 1) - 3} 309 m ${x - 17} 309 l S [] 0 d`, ...knob(x - 17)];
// 位置表：表头 heads 印在 (x + 30 + 25j, y)，每行 rowsText[i] 印在 (x, y − 12(i+1))，marks 里的 [i, j] 在对应格子印 X。
const tableAt = (x, y, heads, rowsText, marks) => [...heads.map((h, j) => text(x + 30 + 25 * j, y, h)), ...rowsText.map((t, i) => text(x, y - 12 * (i + 1), t)),
  ...marks.map(([i, j]) => text(x + 32 + 25 * j, y - 12 * (i + 1), 'X'))];

const SEL = /^(?:selectorChangeover|selector|changeover)$/;
const brief = r => r.devices.filter(d => SEL.test(d.type)).map(d => [d.type, d.tag, d.positions?.join('/') || '',
  (d.positionTable || []).map(row => row.map(v => v ? 1 : 0).join('')).join(' '), d.position ?? '', d.ports.map(p => p.id + '=' + p.label).join(' ')])
  .sort((a, b) => a[1].localeCompare(b[1]) || a[0].localeCompare(b[0]));
const digest = r => r.devices.filter(d => d.type === 'selectorChangeover').map(d => ({tag: d.tag, box: d.box, ports: d.ports.map(p => ({id: p.id, label: p.label, x: p.x, y: p.y})),
  hiddenPorts: d.hiddenPorts, positions: d.positions, positionTable: d.positionTable, position: d.position, actuator: d.actuator, description: d.description, evidence: d.evidence}))
  .sort((a, b) => a.tag.localeCompare(b.tag));
const PORTS2 = '1C=11 · 触点1 1NC=12 · 触点1 1NO=14 · 触点1 2C=21 · 触点2 2NC=22 · 触点2 2NO=24 · 触点2';

test('转换触点多位开关：位置表每组两行（公共端–常闭端、公共端–常开端），打 × 的通路在该档接通，合成 selectorChangeover，停在零位', async () => {
  const r = await tracePdf(page([...sw(150, '-S1', 2), ...tableAt(230, 260, ['I', '0', 'II'], ['11-12', '11-14', '21-22', '21-24'], [[0, 1], [0, 2], [1, 0], [2, 0], [2, 1], [3, 2]])]));
  assert.deepEqual(brief(r), [['selectorChangeover', '-S1', 'I/0/II', '011 100 110 001', 1, PORTS2]]);
  const [d] = r.devices.filter(x => x.type === 'selectorChangeover');
  // 第一组：公共端 (150, 300) → 页面 y 295，常闭端在搭边 (134, 320) → y 275，常开端 (150, 320) → y 275。
  assert.deepEqual(d.ports.slice(0, 3).map(p => [p.id, Math.round(p.x), Math.round(p.y)]), [['1C', 150, 295], ['1NC', 134, 275], ['1NO', 150, 275]]);
  assert.deepEqual(d.hiddenPorts, ['3C', '3NC', '3NO', '4C', '4NC', '4NO', '5C', '5NC', '5NO', '6C', '6NC', '6NO']);
  assert.equal(d.actuator, 'turn');
  assert.match(d.description, /I位触点1接14、触点2接22，0位触点1接12、触点2接22，II位触点1接12、触点2接24/);
  matchSnapshot(SNAP, '位置表', digest(r));
});

test('转换触点多位开关：只写档位字（零位以外每档拨一组到常开端，先写的配离旋钮近的），三组触点也认', async () => {
  const r = await tracePdf(page([...sw(150, '-S2', 2, {}), text(80, 312, '1-0-2'), ...sw(400, '-S3', 3), text(330, 312, 'I-0-II-III')]));
  assert.deepEqual(brief(r), [
    ['selectorChangeover', '-S2', '1/0/2', '011 100 110 001', 1, PORTS2],
    ['selectorChangeover', '-S3', 'I/0/II/III', '0111 1000 1101 0010 1110 0001', 1, PORTS2 + ' 3C=31 · 触点3 3NC=32 · 触点3 3NO=34 · 触点3'],
  ]);
  assert.match(r.devices.find(d => d.tag === '-S2').description, /是按图示排列推断的/);
  matchSnapshot(SNAP, '档位字', digest(r));
});

test('转换触点多位开关近似反例：没有表也没有档位字、端子号对不上、档位数不对、两组位号不同、一组没印端子号，都不合成', async () => {
  const r = await tracePdf(page([...sw(150, '-S4', 2), ...sw(400, '-S5', 2), ...tableAt(480, 260, ['I', '0', 'II'], ['11-12', '11-14', '21-22', '31-34'], [[0, 1], [1, 0], [2, 1], [3, 2]])]));
  assert.deepEqual(brief(r).map(d => d.slice(0, 2)), [['changeover', '-S4'], ['selector', '-S4'], ['changeover', '-S5'], ['selector', '-S5']]);
  const r2 = await tracePdf(page([...sw(150, '-S6', 2), text(80, 312, '1-0-2-3'), ...sw(400, '-S7', 2, {tags: ['-S7', '-S8']}), text(330, 312, '1-0-2')]));
  assert.ok(!r2.devices.some(d => d.type === 'selectorChangeover'), JSON.stringify(brief(r2)));
  const r3 = await tracePdf(page([...sw(500, '-S10', 2, {bare: 1}), text(430, 312, '1-0-2')]));
  assert.ok(!r3.devices.some(d => d.type === 'selectorChangeover'), JSON.stringify(brief(r3)));
  // 同位号的第三组离得远（不在联动线上）：只合成前两组。
  const r4 = await tracePdf(page([...sw(150, '-S11', 2), text(80, 312, '1-0-2'), ...pole(400, '-S11', '3')]));
  assert.deepEqual(r4.devices.filter(d => d.type === 'selectorChangeover').map(d => d.ports.length), [6]);
});

test('元件库和仿真：selectorChangeover 按位置表接通公共端到常闭端或常开端；位置表不合法时不让导入', () => {
  assert.deepEqual(defs.selectorChangeover.ports.map(p => p[0]).slice(0, 9), ['1C', '1NC', '1NO', '2C', '2NC', '2NO', '3C', '3NC', '3NO']);
  const lit = (extra, from, to) => {
    const b = build().add('G1', 'dc').add('S1', 'selectorChangeover', extra).add('H1', 'lamp');
    return evaluateCircuit(b.wire('G1', 'P', 'S1', from).wire('S1', to, 'H1', '1').wire('H1', '2', 'G1', 'N').p).energized.includes('H1');
  };
  // 默认：I / 0 / II，零位两组都接常闭端，I 位触点1 拨到常开端，II 位触点2 拨到常开端。
  assert.deepEqual([0, 1, 2].map(p => ['1NC', '1NO', '2NC', '2NO'].map(to => lit({position: p}, to[0] + 'C', to))),
    [[false, true, true, false], [true, false, true, false], [true, false, false, true]]);
  assert.equal(lit({position: 1}, '1C', '2NC'), false, '两组之间只按外部导线连接');
  const bad = extra => { try { validateProject(build().add('S1', 'selectorChangeover', extra).p); return 'ok'; } catch (e) { return e.message; } };
  assert.deepEqual([bad({}), bad({position: 3}), bad({positionTable: [[true, false]]}), bad({positionTable: Array(13).fill([false, false, false])})],
    ['ok', '多位置选择开关的位置表无效', '多位置选择开关的位置表无效', '多位置选择开关的位置表无效']);
});

// RC 支路从 P 画到 Q：P 起 26 为引线，26–40 为电阻方框（宽 6），40–44 引线，44 和 47 处两块极板（长 12），47 起引线到 Q。
// plates: false 时极板换成一段引线（只有电阻）；open 时电阻方框两头不封口（只是两道平行线）。
const branch = (P, Q, {plates = true, open = false} = {}) => {
  const L = Math.hypot(Q[0] - P[0], Q[1] - P[1]), u = [(Q[0] - P[0]) / L, (Q[1] - P[1]) / L], v = [-u[1], u[0]];
  const at = (s, o = 0) => [P[0] + u[0] * s + v[0] * o, P[1] + u[1] * s + v[1] * o], seg = (a, b) => line(...a, ...b);
  return [seg(at(0), at(26)), seg(at(40), at(44)), seg(at(47), at(L)), seg(at(26, -3), at(40, -3)), ...(open ? [] : [seg(at(40, -3), at(40, 3))]), seg(at(40, 3), at(26, 3)), ...(open ? [] : [seg(at(26, 3), at(26, -3))]),
    ...(plates ? [seg(at(44, -6), at(44, 6)), seg(at(47, -6), at(47, 6))] : [seg(at(44), at(47))])];
};
// 三角形：边长 80，顶点朝上 (x, y + 69.28)，底边 (x − 40, y)–(x + 40, y)；down 时倒过来（顶点朝下）。三个顶点各接一根引线出去
// （顶点竖着出，底边两端先横着出 30 再竖着）。位号印在右上。
const delta = (x, y, tag, {down = false, ca = {}} = {}) => {
  const s = down ? -1 : 1, A = [x, y + s * 69.28], B = [x - 40, y], C = [x + 40, y];
  return [...branch(A, B), ...branch(B, C), ...branch(C, A, ca), line(...A, x, A[1] + s * 30), line(...B, x - 70, y), line(x - 70, y, x - 70, y + s * 100),
    line(...C, x + 70, y), line(x + 70, y, x + 70, y + s * 100), ...(tag ? [text(x + 50, y + s * 50, tag)] : [])];
};
const rc = r => r.devices.filter(d => /^(?:deltaRCSnubber|rcSnubber)$/.test(d.type)).map(d => [d.type, d.tag, d.ports.map(p => `${p.id}@${Math.round(p.x)},${Math.round(p.y)}`).join(' ')])
  .sort((a, b) => a[1].localeCompare(b[1]));

test('三相 RC 吸收器：三个 RC 支路首尾相接成三角形（两边斜画），合成 deltaRCSnubber，顶点从左到右 X1/X2/X3，三根引出线接到顶点', async () => {
  const r = await tracePdf(page([...delta(200, 400, '-RC1'), ...delta(500, 500, '-RC2', {down: true})]));
  // 页面 y = 595 − PDF y：-RC1 的顶点 (200, 469.28) → y 126，底边两端 y 195。
  assert.deepEqual(rc(r), [['deltaRCSnubber', '-RC1', 'X1@160,195 X2@200,126 X3@240,195'], ['deltaRCSnubber', '-RC2', 'X1@460,95 X2@500,164 X3@540,95']]);
  const d = r.devices.find(x => x.tag === '-RC1');
  assert.deepEqual(Object.values(d.box).map(v => Math.round(v * 100) / 100), [160, 125.72, 80, 69.28]);
  assert.match(d.description, /三个串联 RC 支路/);
  // 三根引出线各自接到一个顶点。
  const links = r.pageCircuit?.connections || r.partialCircuit?.connections || [];
  const ends = links.flatMap(l => [l.from, l.to]).filter(e => e.deviceId === d.id).map(e => e.port).sort();
  assert.deepEqual(ends, ['X1', 'X2', 'X3']);
  matchSnapshot(SNAP, '三相RC', r.devices.filter(x => x.type === 'deltaRCSnubber').map(x => ({tag: x.tag, box: x.box, ports: x.ports, description: x.description, evidence: x.evidence})));
});

test('三相 RC 吸收器近似反例：第三边只有电阻、第三边电阻方框不封口、星形接法（另合成星形 RC）、没有位号，都不合成三角形', async () => {
  const star = (x, y, tag) => { const O = [x, y], ps = [[x, y + 80], [x - 69.28, y - 40], [x + 69.28, y - 40]];
    return [...ps.flatMap(P => branch(P, O)), text(x + 20, y + 60, tag)]; };
  const r = await tracePdf(page([...delta(200, 400, '-RC3', {ca: {plates: false}}), ...star(500, 400, '-RC4')]));
  assert.ok(!r.devices.some(d => d.type === 'deltaRCSnubber'), JSON.stringify(rc(r)));
  const r3 = await tracePdf(page(delta(200, 400, '-RC5', {ca: {open: true}})));
  assert.ok(!r3.devices.some(d => d.type === 'deltaRCSnubber'), JSON.stringify(rc(r3)));
  const r2 = await tracePdf(page(delta(200, 400, null)));
  assert.ok(!r2.devices.some(d => d.type === 'deltaRCSnubber'));
});

test('元件库：三相三角形 RC 吸收器端子 X1/X2/X3，不当作导线接通', () => {
  assert.deepEqual(defs.deltaRCSnubber.ports.map(p => p[0]), ['X1', 'X2', 'X3']);
  const lit = evaluateCircuit(build().add('G1', 'dc').add('R1', 'deltaRCSnubber').add('H1', 'lamp')
    .wire('G1', 'P', 'R1', 'X1').wire('R1', 'X2', 'H1', '1').wire('H1', '2', 'G1', 'N').p).energized.includes('H1');
  assert.equal(lit, false);
});
