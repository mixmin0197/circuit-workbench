// 多位置选择开关（docs/generic-selector.js）：一个旋钮转到不同档位，各档闭合各自的触点。图上用三种方式说明哪档闭合哪组触点：
// 1. 位置图（GB/T 4728、IEC 60617 的凸轮开关画法）：每档一根虚线横穿各触点的断口，虚线一头写档位名（I / 0 / II、HAND / 0 / AUTO），
//    虚线和触点相交处打黑点的，表示该档这组触点闭合。触点可以只画成导线断口，也可以画成旋钮操作的常开触点。
// 2. 位置表：开关旁边一张表，左列每行是一组触点的端子号（1-2、3-4），表头是档位名，该档闭合的格子里打 ×。
// 3. 只写档位字：两组以上常开触点由一个旋钮操作，旁边写着档位，其中一个是零位（0 / OFF / 停），其余档位数等于触点数；
//    规则按“零位以外每档闭合一组、先写的档位配离旋钮近的触点”推断，并注明待核对。左—停—右两组触点仍归左停右选择开关。
// 开关停在零位；没有零位时停在不闭合任何触点的档位。
// 近似反例：位置图——虚线上有一个黑点不在任何触点上、一个点都没有、有一根虚线没写档位名、实线代替虚线、附近只有不是 S 的位号、
// 只有一根虚线、断口里另有虚线、区域和别的元件重叠；位置表——有一个 × 落在格子外、端子号对不上、表头两个档位同名；
// 只写档位字——没有零位、两个零位、档位数和触点数对不上、档位字不在一条线上。另外，位号是 S 的三个并排常开触点不再并成三极接触器。
// 位号、端子号都是编的，不取自任何实际图纸。PDF 坐标原点在左下角，页高 595；字高 6，即 H≈6。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tracePdf, text} from './helpers/pdf.mjs';
import {matchSnapshot} from './helpers/snapshot.mjs';
import {defs} from '../docs/symbols.js';
import {evaluateCircuit, validateProject} from '../docs/circuit-solver.js';
import {build} from './helpers/circuit.mjs';
import {refineSelectors} from '../docs/generic-selector.js';

const SNAP = 'recognition-selector-multi';
const page = parts => ['0.5 w', ...parts].join('\n');
const mine = r => r.devices.filter(d => d.type === 'selectorMulti');
const brief = r => mine(r).map(d => [d.tag, d.positions.join('/'), d.positionTable.map(row => row.map(v => v ? 1 : 0).join('')).join(' '), d.position,
  d.ports.map(p => p.id + '=' + p.label).join(' ')]).sort((a, b) => a[0].localeCompare(b[0]));
const digest = r => mine(r).map(d => ({tag: d.tag, box: d.box, ports: d.ports.map(p => ({id: p.id, label: p.label, x: p.x, y: p.y})), hiddenPorts: d.hiddenPorts,
  positions: d.positions, positionTable: d.positionTable, position: d.position, actuator: d.actuator, evidence: d.evidence, description: d.description}))
  .sort((a, b) => a.tag.localeCompare(b.tag));
const line = (x0, y0, x1, y1) => `${x0} ${y0} m ${x1} ${y1} l S`;
const dash = (x0, y0, x1, y1) => `[1.5 1.5] 0 d ${line(x0, y0, x1, y1)} [] 0 d`;
const dot = (x, y) => `${x - 0.9} ${y - 0.9} 1.8 1.8 re f`;

// 凸轮开关画法：rows 组横着的触点，上下相距 14，第 k 组在 y − 14k；导线从 x − 40 到 x，断口 x…x + 30，再从 x + 30 到 x + 70；
// 端子号印在断口两侧导线上方。断口里每档一根竖虚线（档位均分断口），从第一组上方 6 画到最后一组下方 6，档位名印在虚线上端。
// table[k][j] 为 1 时在第 j 根虚线和第 k 组的交点打黑点。rot：整组以 (x, y) 为中心顺时针转 90°（触点竖着、虚线横着，档位名在虚线右端）。
// solid：虚线画成实线；split：每根虚线在中间断成两段画；unnamed：第几根虚线不写档位名；stray：在第几根虚线上、两组触点中间多打一个点；
// far：右边导线往右挪开这么多（断口变宽）；bridge：第几组触点另有一根导线直通断口；noTerms：不印端子号；extra：多印的字 [文字, x, y]；tag：位号（印在左上角）。
const cam = (x, y, tag, {rows = 2, names = ['I', '0', 'II'], table = [[1, 0, 0], [0, 0, 1]], rot = false, solid = false, split = false, unnamed = -1, stray = -1, far = 0,
  bridge = -1, noTerms = false, extra = []} = {}) => {
  const T = (u, v) => rot ? [x + (v - y), y - (u - x)] : [u, v];
  const L = (u0, v0, u1, v1, d) => (d ? dash : line)(...T(u0, v0), ...T(u1, v1));
  const out = [];
  for (let k = 0; k < rows; k++) {
    const yy = y - 14 * k;
    out.push(L(x - 40, yy, x, yy), L(x + 30 + far, yy, x + 70 + far, yy), ...(k === bridge ? [L(x - 40, yy, x + 70, yy)] : []),
      ...(noTerms ? [] : [text(...T(x - 8, yy + 2), String(2 * k + 1)), text(...T(x + 32 + far, yy + 2), String(2 * k + 2))]));
  }
  names.forEach((n, j) => {
    const xx = x + 30 * (j + 1) / (names.length + 1);
    const bottom = y - 14 * (rows - 1) - 6, mid = (y + 6 + bottom) / 2;
    out.push(...(split ? [L(xx, y + 6, xx, mid, !solid), L(xx, mid, xx, bottom, !solid)] : [L(xx, y + 6, xx, bottom, !solid)]));
    if (j !== unnamed) out.push(rot ? text(x + 8, y - (xx - x) - 2, n) : text(xx - 3, y + 9, n));
    for (let k = 0; k < rows; k++) if (table[k][j]) out.push(dot(...T(xx, y - 14 * k)));
    if (j === stray) out.push(dot(...T(xx, y - 7)));
  });
  out.push(text(...(rot ? [x - 20, y + 45] : [x - 40, y + 9]), tag), ...extra.map(([t, u, v]) => text(u, v, t)));
  return out;
};

// 旋钮操作的常开触点：竖着画，上导线到 y = 480，下导线从 y = 450 起，刀片从 (x, 450) 斜到 (x − 6, 477)；端子号 2k+1、2k+2。
// 旋钮在第一组左边 17，联动虚线在 y = 474 画到第一个刀片。names 给出时在断口里画横的位置虚线（y = 455、460、465…），
// 档位名印在虚线右端，table 同上；lift：位置虚线整体上移这么多（移到上导线上，不在断口里）；through：联动虚线一直画过所有刀片；
// legend 是印在旋钮左边的档位字（每行一条，自上而下）。
const pole = (x, terms) => [line(x, 520, x, 480), line(x, 450, x, 410), line(x, 450, x - 6, 477), text(x + 3, 484, terms[0]), text(x + 3, 442, terms[1])];
const knob = k => [line(k, 474, k, 477), line(k, 474, k, 471), line(k, 477, k + 2.8, 477), line(k - 2.8, 471, k, 471)];
const turned = (x, tag, {poles = 2, names, table, legend = [], terms, lift = 0, through = false} = {}) => {
  const kx = x - 17, last = x + 14 * (poles - 1);
  const out = [...Array.from({length: poles}, (_, i) => pole(x + 14 * i, terms?.[i] || [String(2 * i + 1), String(2 * i + 2)])).flat(),
    dash(kx, 474, (through ? last : x) - 5.3, 474), ...knob(kx), text(x - 30, 481, tag), ...legend.map((t, i) => text(x - 60, 478 - 12 * i, t))];
  (names || []).forEach((n, j) => {
    const yy = 455 + 5 * j + lift;
    out.push(dash(x - 7, yy, last + 6, yy), text(last + 8, yy - 2, n));
    for (let k = 0; k < poles; k++) if (table[k][j]) out.push(dot(x + 14 * k, yy));
  });
  return out;
};

// 位置表：表头 heads 依次印在 (x + 30 + 25j, y)，每行 rowsText[i] 印在 (x + shift[i], y − 12(i+1))，marks 里的 [i, j] 在对应格子印 X。
const tableAt = (x, y, heads, rowsText, marks, shift = []) => [...heads.map((h, j) => text(x + 30 + 25 * j, y, h)), ...rowsText.map((t, i) => text(x + (shift[i] || 0), y - 12 * (i + 1), t)),
  ...marks.map(([i, j]) => text(x + 32 + 25 * j, y - 12 * (i + 1), 'X'))];

test('多位置选择开关元件库：按位置表通断，每档只闭合表里打点的触点；位置表和档位号不合法时不让导入', () => {
  assert.deepEqual(defs.selectorMulti.ports.map(p => p[0]), ['1A', '1B', '2A', '2B', '3A', '3B', '4A', '4B', '5A', '5B', '6A', '6B']);
  const lit = (extra, from, to) => {
    const b = build().add('G1', 'dc').add('S1', 'selectorMulti', extra).add('H1', 'lamp');
    return evaluateCircuit(b.wire('G1', 'P', 'S1', from).wire('S1', to, 'H1', '1').wire('H1', '2', 'G1', 'N').p).energized.includes('H1');
  };
  // 默认：手动 / 0 / 自动，触点1 手动位闭合，触点2 自动位闭合，零位都断开。
  assert.deepEqual([0, 1, 2].map(p => [lit({position: p}, '1A', '1B'), lit({position: p}, '2A', '2B'), lit({position: p}, '3A', '3B'), lit({position: p}, '1A', '2B')]),
    [[true, false, false, false], [false, false, false, false], [false, true, false, false]]);
  assert.equal(build().add('S1', 'selectorMulti').p.components[0].position, 1);
  // 识别结果的位置表在 sourceGeometry 里。
  const sg = {positions: ['I', 'II', 'III'], positionTable: [[false, true, true], [false, false, true]]};
  assert.deepEqual([0, 1, 2].map(p => [lit({position: p, positions: undefined, positionTable: undefined, sourceGeometry: sg}, '1A', '1B'),
    lit({position: p, positions: undefined, positionTable: undefined, sourceGeometry: sg}, '2A', '2B')]), [[false, false], [true, false], [true, true]]);
  const bad = extra => { const b = build().add('S1', 'selectorMulti', extra); try { validateProject(b.p); return 'ok'; } catch (e) { return e.message; } };
  assert.deepEqual([bad({}), bad({position: 3}), bad({position: -1}), bad({position: 1.5}), bad({positions: ['A']}), bad({positionTable: [[true, false]]}),
    bad({positionTable: [[1, 0, 0]]}), bad({positionTable: Array(7).fill([false, false, false])}), bad({positions: ['A', 'B', 5]})],
  ['ok', ...Array(8).fill('多位置选择开关的位置表无效')]);
});

test('位置图（凸轮开关画法）：每档一根虚线穿过各触点断口，打点的触点在该档闭合；竖画、横画都认，开关停在零位', async () => {
  const r = await tracePdf(page([...cam(150, 450, '5S1', {table: [[0, 1, 0], [0, 0, 1]]}), ...cam(480, 450, '5S10', {split: true, noTerms: true, names: ['5', '0', '6']}),
    ...cam(350, 450, '5S2', {rows: 3, names: ['1', '0', '2', '3'], table: [[1, 0, 0, 1], [0, 0, 1, 1], [1, 0, 0, 0]]}),
    ...cam(600, 450, '5S3', {rot: true, names: ['I', 'II', 'III'], table: [[0, 1, 1], [0, 0, 1]]})]));
  assert.deepEqual(brief(r), [
    ['5S1', 'I/0/II', '010 001', 1, '1A=1 · 触点1 1B=2 · 触点1 2A=3 · 触点2 2B=4 · 触点2'],
    ['5S10', '5/0/6', '100 001', 1, '1A=1 · 触点1 1B=2 · 触点1 2A=3 · 触点2 2B=4 · 触点2'],
    ['5S2', '1/0/2/3', '1001 0011 1000', 1, '1A=1 · 触点1 1B=2 · 触点1 2A=3 · 触点2 2B=4 · 触点2 3A=5 · 触点3 3B=6 · 触点3'],
    ['5S3', 'I/II/III', '001 011', 0, '1A=3 · 触点1 1B=4 · 触点1 2A=1 · 触点2 2B=2 · 触点2'],
  ]);
  // 端口在断口两头的导线端点上：5S1 第一组 (150, 145)–(180, 145)。没用的端子隐藏起来。
  const s1 = mine(r).find(d => d.tag === '5S1');
  assert.deepEqual(s1.ports.map(p => [p.x, p.y]), [[150, 145], [180, 145], [150, 159], [180, 159]]);
  assert.deepEqual(s1.hiddenPorts, ['3A', '3B', '4A', '4B', '5A', '5B', '6A', '6B']);
  // 横画时触点竖着，第一组是左边那组（端子 3、4）。
  assert.deepEqual(mine(r).find(d => d.tag === '5S3').ports.map(p => [p.x, p.y]), [[586, 145], [586, 175], [600, 145], [600, 175]]);
  matchSnapshot(SNAP, '位置图', digest(r));
});

test('位置图画在旋钮操作的常开触点上：横虚线穿过刀片断口，触点并进同一个开关，保留旋钮', async () => {
  const r = await tracePdf(page([...turned(150, '5S4', {names: ['I', '0', 'II'], table: [[1, 0, 0], [0, 0, 1]]}),
    ...turned(400, '5S5', {poles: 3, names: ['HAND', '0', 'AUTO', 'TEST'], table: [[1, 0, 0, 1], [0, 0, 1, 1], [0, 0, 0, 1]]}),
    ...turned(650, '5S3', {names: ['I', '0', 'II'], table: [[1, 0, 0], [0, 0, 1]], through: true})]));
  // 页面坐标 y 朝下，最上面那根虚线（y = 465 + …）先读。
  assert.deepEqual(brief(r), [
    ['5S3', 'II/0/I', '001 100', 1, '1A=1 · 触点1 1B=2 · 触点1 2A=3 · 触点2 2B=4 · 触点2'],
    ['5S4', 'II/0/I', '001 100', 1, '1A=1 · 触点1 1B=2 · 触点1 2A=3 · 触点2 2B=4 · 触点2'],
    ['5S5', 'TEST/AUTO/0/HAND', '1001 1100 1000', 2, '1A=1 · 触点1 1B=2 · 触点1 2A=3 · 触点2 2B=4 · 触点2 3A=5 · 触点3 3B=6 · 触点3'],
  ]);
  assert.ok(mine(r).every(d => d.actuator === 'turn'));
  assert.ok(!r.devices.some(d => ['5S3', '5S4', '5S5'].includes(d.tag) && d.type !== 'selectorMulti'));
  matchSnapshot(SNAP, '刀片加位置图', digest(r));
});

test('位置表：端子号对档位打 ×；只写档位字：零位以外每档闭合一组触点，先写的配离旋钮近的', async () => {
  const r = await tracePdf(page([...turned(150, '5S6'), ...tableAt(200, 500, ['HAND', '0', 'AUTO'], ['1-2', '3-4'], [[0, 0], [1, 2]]),
    ...turned(400, '5S7', {poles: 3, terms: [['13', '14'], ['23', '24'], ['33', '34']]}), ...tableAt(460, 500, ['I', 'II', 'III', 'IV'], ['33-34', '13-14', '23-24'], [[2, 0], [2, 1], [0, 1], [1, 3]]),
    ...turned(650, '5S8', {poles: 3, legend: ['1-0-2-3']}),
    ...turned(150, '5S9', {legend: ['HAND', '0', 'AUTO']}).map(c => c.replace(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?) (m|l|Td)/g, (_, a, b, op) => `${a} ${+b - 200} ${op}`))]));
  assert.deepEqual(brief(r), [
    ['5S6', 'HAND/0/AUTO', '100 001', 1, '1A=1 · 触点1 1B=2 · 触点1 2A=3 · 触点2 2B=4 · 触点2'],
    ['5S7', 'I/II/III/IV', '0001 1100 0100', 2, '1A=13 · 触点1 1B=14 · 触点1 2A=23 · 触点2 2B=24 · 触点2 3A=33 · 触点3 3B=34 · 触点3'],
    ['5S8', '1/0/2/3', '1000 0010 0001', 1, '1A=1 · 触点1 1B=2 · 触点1 2A=3 · 触点2 2B=4 · 触点2 3A=5 · 触点3 3B=6 · 触点3'],
    ['5S9', 'HAND/0/AUTO', '100 001', 1, '1A=1 · 触点1 1B=2 · 触点1 2A=3 · 触点2 2B=4 · 触点2'],
  ]);
  assert.deepEqual(mine(r).map(d => d.evidence[0].feature).sort(), ['generic_position_table_marks', 'generic_position_table_marks', 'generic_turn_poles_position_legend', 'generic_turn_poles_position_legend']);
  matchSnapshot(SNAP, '位置表和档位字', digest(r));
});

test('中文档位字和位置表也认（手动-0-自动、就地 / 0 / 远程）；档位字一行写全、分行写或并排写都行', () => {
  const at = (x, tag, act) => ({type: act ? 'switch' : 'buttonNO', tag, ...(act ? {actuator: 'turn', actuatorAt: {x: 183, y: 130}} : {}), vertical: true, axis: x, span: [125, 135],
    box: {x: x - 5, y: 125, w: 6, h: 10}, ports: [{id: '1', label: '3', x, y: 125}, {id: '2', label: '4', x, y: 135}], printedLabels: [String(x - 199), String(x - 198)]});
  const run = blocks => { const devs = [at(200, '7S1', true), at(214, '7S1')]; refineSelectors(devs, {g: {}, blocks, H: 6}); return devs.map(d => [d.type, d.positions?.join('/'), d.positionTable?.map(r => r.map(Number).join('')).join(' ')]); };
  assert.deepEqual(run([{text: '手动-0-自动', x: 140, y: 128, w: 30, h: 6}]), [['selectorMulti', '手动/0/自动', '100 001']]);
  assert.deepEqual(run(['就地', '0', '远程'].map((t, i) => ({text: t, x: 150, y: 120 + 8 * i, w: 12, h: 6}))), [['selectorMulti', '就地/0/远程', '100 001']]);
  assert.deepEqual(run(['自动', '停', '手动'].map((t, i) => ({text: t, x: 140 + 15 * i, y: 118, w: 12, h: 6}))), [['selectorMulti', '自动/停/手动', '100 001']]);
  // 位置表：端子号 1-2、15-16 两行，表头 手动 0 自动，× 打在格子里。
  const table = [{text: '手动', x: 250, y: 100, w: 12, h: 6}, {text: '0', x: 270, y: 100, w: 4, h: 6}, {text: '自动', x: 285, y: 100, w: 12, h: 6},
    {text: '1-2', x: 230, y: 112, w: 10, h: 6}, {text: '15-16', x: 230, y: 124, w: 14, h: 6}, {text: '×', x: 254, y: 112, w: 4, h: 6}, {text: '×', x: 289, y: 124, w: 4, h: 6}];
  assert.deepEqual(run(table), [['selectorMulti', '手动/0/自动', '100 001']]);
  // 位置表近似反例：端子号只对上一个、两行端子号相同、第二行端子号不在同一列、同一组端子号在表里写了两行。
  const rowsAs = (r1, r2, x2 = 230) => table.map(b => b.text === '1-2' ? {...b, text: r1} : b.text === '15-16' ? {...b, text: r2, x: x2} : b);
  for (const t of [rowsAs('1-3', '15-16'), rowsAs('1-2', '1-2'), rowsAs('1-2', '15-16', 218), [...table, {text: '1-2', x: 230, y: 136, w: 10, h: 6}]]) assert.deepEqual(run(t).map(d => d[0]), ['switch', 'buttonNO']);
  // 档位字近似反例：有一个词不是档位字、档位重名、只有两个档位。
  for (const t of ['SEL-0-2', 'HAND-0-HAND', '0-I']) assert.deepEqual(run([{text: t, x: 140, y: 128, w: 30, h: 6}]).map(d => d[0]), ['switch', 'buttonNO'], t);
  // 另一组触点是按钮操作、长短不同或离得太远时不算同一个开关的触点。
  const legend = [{text: '手动-0-自动', x: 140, y: 128, w: 30, h: 6}];
  const pair = (second, blocks = legend) => { const devs = [at(200, '7S1', true), second]; refineSelectors(devs, {g: {}, blocks, H: 6}); return devs.map(d => d.type); };
  assert.deepEqual(pair(at(214, '7S1')), ['selectorMulti']);
  assert.deepEqual(pair({...at(214, '7S1'), actuator: 'push'}), ['switch', 'buttonNO']);
  assert.deepEqual(pair({...at(214, '7S1'), span: [125, 150]}), ['switch', 'buttonNO']);
  assert.deepEqual(pair({...at(240, '7S1'), printedLabels: ['15', '16']}), ['switch', 'buttonNO']);
  // 两组触点印着同样的端子号、表里只有一行时，对不上是哪组，不认。
  assert.deepEqual(pair({...at(214, '7S1'), printedLabels: ['1', '2']}, table.filter(b => b.text !== '15-16' && b.y !== 124)), ['switch', 'buttonNO']);
  // 档位字分在两处（一处横着、一处竖着），不认。
  assert.deepEqual(run([{text: '手动', x: 140, y: 118, w: 12, h: 6}, {text: '0', x: 160, y: 118, w: 4, h: 6}, {text: '自动', x: 140, y: 140, w: 12, h: 6}]).map(d => d[0]), ['switch', 'buttonNO']);
});

test('位置图近似反例：多一个不在触点上的点、没打点、有一根没写档位名、实线、位号不是 S、只有一根虚线、断口里还有一根没写档位名的虚线、右边导线离得太远、断口被一根导线直通、档位名多一个、一根虚线头上两个名字、七组触点、虚线画在导线上而不在断口里，都不认', async () => {
  const r = await tracePdf(page([...cam(150, 520, '5S11', {stray: 1}), ...cam(350, 520, '5S12', {table: [[0, 0, 0], [0, 0, 0]]}), ...cam(550, 520, '5S13', {unnamed: 2}),
    ...cam(150, 400, '5S14', {solid: true}), ...cam(350, 400, '5K15'), ...cam(550, 120, '5S16', {names: ['I'], table: [[1], [0]], noTerms: true}),
    ...cam(150, 250, '5S17', {names: ['I', '0', 'II'], table: [[1, 0, 0], [0, 0, 1]]}).concat(dash(170, 264, 170, 222)),
    ...cam(350, 250, '5S31', {far: 20}), ...cam(550, 250, '5S32', {bridge: 1}), ...cam(700, 250, '5S33', {extra: [['III', 727, 259]]}),
    ...cam(700, 400, '5S34', {extra: [['IV', 704.5, 416]]}), ...cam(750, 560, '5S35', {rows: 7, table: Array(7).fill([1, 0, 0])}),
    ...turned(150, '5S36', {names: ['I', '0', 'II'], table: [[1, 0, 0], [0, 0, 1]], lift: 40}).map(c => c.replace(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?) (m|l|Td|\S+ \S+ re)/g, (_, a, b, op) => `${a} ${+b - 400} ${op}`))]));
  assert.deepEqual(mine(r).map(d => d.tag), []);
});

test('位置图直接调用：区域和已认出的元件重叠时不认；附近只有别的字母的位号时不认', () => {
  // 页面坐标（y 朝下）：两组横触点在 y = 100、114，断口 100…130，三根竖虚线 x = 107.5、115、122.5，从 y = 94 画到 120。
  const wire = (x0, y, x1) => ({a: {x: x0, y}, b: {x: x1, y}});
  const lines = [wire(60, 100, 100), wire(130, 100, 170), wire(60, 114, 100), wire(130, 114, 170)];
  const g = {primitives: [107.5, 115, 122.5].map(x => ({a: {x, y: 94}, b: {x, y: 120}, dashed: true})), dots: [{x: 107.5, y: 100}, {x: 122.5, y: 114}]};
  const blocks = [['I', 106], ['0', 113.5], ['II', 120.5]].map(([text, x]) => ({text, x, y: 91, w: 3, h: 6}));
  const run = ({taken = [], devs = [], code = '5S1'} = {}) => {
    const all = [...devs];
    return refineSelectors(all, {g, lines, blocks, tags: [{code, x: 70, y: 88}], H: 6, tagLetter: c => c.match(/[A-Z]+/)?.[0] || '', taken}).map(d => [d.tag, d.positionTable.map(r => r.map(Number).join('')).join(' ')]);
  };
  assert.deepEqual(run(), [['5S1', '100 001']]);
  assert.deepEqual(run({taken: [{x: 110, y: 104, w: 10, h: 6}]}), []);
  assert.deepEqual(run({devs: [{type: 'lamp', tag: 'H1', box: {x: 110, y: 104, w: 10, h: 6}}]}), []);
  assert.deepEqual(run({code: '5K1'}), []);
  // 断口里已经认成触点（两组同位号）时并进来；两组位号不同时不认。
  const pole = (y, tag) => ({type: 'switch', tag, vertical: false, axis: y, span: [100, 130], box: {x: 100, y: y - 3, w: 30, h: 6},
    ports: [{id: '1', label: '1', x: 100, y}, {id: '2', label: '2', x: 130, y}]});
  assert.deepEqual(run({devs: [pole(100, '5S2'), pole(114, '5S2')]}), [['5S2', '100 001']]);
  assert.deepEqual(run({devs: [pole(100, '5S2'), pole(114, '5S3')]}), []);
  // 八档还认，九根虚线不认（元件库最多八档）。
  const wide = n => {
    const xs = Array.from({length: n}, (_, k) => 105 + 10 * k), end = 105 + 10 * n;
    const g2 = {primitives: xs.map(x => ({a: {x, y: 94}, b: {x, y: 120}, dashed: true})), dots: [{x: xs[0], y: 100}, {x: xs.at(-1), y: 114}]};
    const w2 = [wire(60, 100, 100), wire(end, 100, end + 40), wire(60, 114, 100), wire(end, 114, end + 40)];
    const b2 = xs.map((x, k) => ({text: String(k + 1), x: x - 1.5, y: 91, w: 3, h: 6}));
    return refineSelectors([], {g: g2, lines: w2, blocks: b2, tags: [{code: '5S1', x: 70, y: 88}], H: 6, tagLetter: c => c.match(/[A-Z]+/)?.[0] || ''}).map(d => d.positions.length);
  };
  assert.deepEqual([wide(8), wide(9)], [[8], []]);
});

test('位置表和档位字近似反例：× 落在格子外、端子号对不上、表头重名、没有零位、两个零位、档位数和触点数不符；S 位号三个并排触点不并成接触器', async () => {
  const r = await tracePdf(page([
    ...turned(150, '5S21'), ...tableAt(200, 500, ['HAND', '0', 'AUTO'], ['1-2', '3-4'], [[0, 0], [1, 2]]), text(232, 482, 'X'),
    ...turned(400, '5S22'), ...tableAt(450, 500, ['HAND', '0', 'AUTO'], ['1-2', '5-6'], [[0, 0], [1, 2]]),
    ...turned(650, '5S23'), ...tableAt(700, 500, ['I', '0', 'I'], ['1-2', '3-4'], [[0, 0], [1, 2]]),
    ...[['5S24', ['HAND AUTO TEST']], ['5S25', ['0 HAND OFF']], ['5S26', ['1-0-2-3']]].flatMap(([tag, legend], i) =>
      turned(150 + 220 * i, tag, {legend}).map(c => c.replace(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?) (m|l|Td)/g, (_, a, b, op) => `${a} ${+b - 200} ${op}`))),
    ...turned(150, '5S27', {poles: 3}).map(c => c.replace(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?) (m|l|Td)/g, (_, a, b, op) => `${a} ${+b - 330} ${op}`))]));
  assert.deepEqual(mine(r).map(d => d.tag), []);
  const kinds = tag => r.devices.filter(d => d.tag === tag).map(d => d.type + (d.actuator ? '/' + d.actuator : '')).sort();
  assert.deepEqual(kinds('5S21'), ['buttonNO', 'switch/turn']);
  assert.deepEqual(kinds('5S27'), ['buttonNO', 'buttonNO', 'switch/turn']);
  matchSnapshot(SNAP, '近似反例', r.devices.filter(d => /^5S2/.test(d.tag || '')).map(d => ({type: d.type, tag: d.tag, ports: d.ports.map(p => p.id + '=' + p.label)}))
    .sort((a, b) => a.tag.localeCompare(b.tag) || a.ports.join().localeCompare(b.ports.join())));
});
