// 三档以上的转换开关（docs/generic-selector.js 的 recognizeRotarySelectors）：一把刀片铰接在公共端引线末端，刀片自由端前方
// 并排三到六个固定触点，各是一根往外走的引线的端头。刀片搭在哪个触点上，开关就静止在哪一档；刀片不搭任何触点时为 0 位（空档），
// 按刀片指向排在相邻两档之间，所以两个触点、刀片停在中间就是 1–0–2 中间断开的转换开关。每档公共端只接一个输出端。
// 元件库新增 selectorRotary：公共端 C、输出端 1–6，按位置表通断。位号字母须为 S。
// 近似反例：并排三个各有铰点的常开触点（三极开关）、位号 K、触点挤得太近、刀片搭在一个触点上而另一侧只有一个触点。
// 刀片画在公共端引线的延长线上时（公共端引线、刀片、中间触点引线三笔连成一条直线），铰点取刀片和公共端引线的分笔处；
// 一笔画到底的直线没有分笔，不认。位号、端子号都是编的。PDF 坐标原点在左下角，页高 595，
// 识别结果的端子坐标按页面向下为正；字高 6，即 H≈6。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tracePdf, text} from './helpers/pdf.mjs';
import {matchSnapshot} from './helpers/snapshot.mjs';
import {build, sim} from './helpers/circuit.mjs';

const SNAP = 'recognition-selector-rotary';
const page = parts => ['0.5 w', '200 450 m 600 450 l S', '200 150 m 600 150 l S', text(205, 455, '+24V'), text(205, 140, '0V'), ...parts].join('\n');
const seg = (x0, y0, x1, y1) => `${x0} ${y0} m ${x1} ${y1} l S`;
// 公共端引线从下面上来到 (300,300)，铰点在此；固定触点在 y=322，各自的引线往上走；刀片从铰点画到 tip。
const fan = (xs, tip, {tag = '-S1', labels = xs.map((_, i) => String(i + 1)), c = 'C'} = {}) => [seg(300, 150, 300, 300), ...xs.map(x => seg(x, 322, x, 420)),
  seg(300, 300, ...tip), text(305, 292, c), ...xs.map((x, i) => text(x + 2, 325, labels[i])), text(250, 310, tag)];
const pole = x => [seg(x, 150, x, 300), seg(x, 322, x, 420), seg(x, 300, x - 8, 320)];
const brief = r => r.devices.map(d => [d.type, d.tag, d.ports.map(p => p.id + '=' + p.label).join(' '), (d.positions || []).join('/'), d.position ?? '']);
const digest = r => r.devices.map(d => ({type: d.type, tag: d.tag, ports: d.ports.map(p => ({id: p.id, label: p.label, x: p.x, y: p.y})), hiddenPorts: d.hiddenPorts,
  positions: d.positions, positionTable: d.positionTable, position: d.position, description: d.description, evidence: d.evidence}));
const at = async parts => brief(await tracePdf(page(parts)));

test('刀片搭在第一个触点上：单刀三掷，三档 1/2/3，静止在 1 位；每档公共端只接一个输出端', async () => {
  const r = await tracePdf(page(fan([284, 300, 316], [285, 320.5])));
  assert.deepEqual(brief(r), [['selectorRotary', '-S1', 'C=C 1=1 2=2 3=3', '1/2/3', 0]]);
  const [s] = r.devices;
  assert.deepEqual(s.ports.map(p => [p.id, Math.round(p.x), Math.round(p.y)]), [['C', 300, 295], ['1', 284, 273], ['2', 300, 273], ['3', 316, 273]]);
  assert.deepEqual(s.positionTable, [[true, false, false], [false, true, false], [false, false, true]]);
  assert.deepEqual(s.hiddenPorts, ['4', '5', '6']);
  matchSnapshot(SNAP, '单刀三掷', digest(r));
});

test('四个触点、刀片搭在最后一个上；档位名取印的端子号', async () => {
  assert.deepEqual(await at(fan([276, 292, 308, 324], [323, 320.5], {labels: ['12', '14', '16', '18'], c: '11'})),
    [['selectorRotary', '-S1', 'C=11 1=12 2=14 3=16 4=18', '12/14/16/18', 3]]);
});

test('刀片不搭触点：0 位按刀片指向排在两档之间；两个触点、刀片在中间是 1–0–2', async () => {
  const r = await tracePdf(page(fan([284, 300, 316], [292, 316])));
  assert.deepEqual(brief(r), [['selectorRotary', '-S1', 'C=C 1=1 2=2 3=3', '1/0/2/3', 1]]);
  assert.deepEqual(r.devices[0].positionTable, [[true, false, false, false], [false, false, true, false], [false, false, false, true]]);
  assert.match(r.devices[0].description, /0 位全部断开/);
  assert.deepEqual(await at(fan([284, 316], [292, 316])), [['selectorRotary', '-S1', 'C=C 1=1 2=2', '1/0/2', 1]]);
});

test('近似反例：三个各有铰点的并排常开触点、位号 K、触点挤得太近、刀片搭一个而另一侧只有一个触点，都不认成多档开关', async () => {
  assert.deepEqual((await at([...pole(280), ...pole(300), ...pole(320), text(250, 310, '-S2')])).map(d => d[0]), ['buttonNO', 'buttonNO', 'buttonNO']);
  assert.deepEqual((await at(fan([284, 300, 316], [285, 320.5], {tag: '-K1'}))).map(d => d[0]), ['contactNO']);
  assert.deepEqual((await at(fan([296, 300, 304], [296.5, 320.5]))).map(d => d[0]), ['buttonNO']);
  assert.deepEqual((await at(fan([284, 300], [285, 320.5]))).some(d => d[0] === 'selectorRotary'), false);
});

test('近似反例：两个触点、开着的刀片停在轴线上那个触点旁（常开触点加一根线头）、刀片指向所有触点的一侧，都不认成多档开关', async () => {
  assert.deepEqual((await at(fan([300, 316], [307, 317]))).some(d => d[0] === 'selectorRotary'), false);
  assert.deepEqual((await at(fan([300, 316, 330], [290, 320]))).some(d => d[0] === 'selectorRotary'), false);
});

test('触点附近的杂线不算输出端：刀片够不着的近处线头、旁边或前方离得太远的线头、太短的线头', async () => {
  const r = await at([...fan([284, 300, 316], [285, 320.5]), seg(334, 306, 334, 420), seg(345, 322, 345, 420), seg(330, 345, 330, 420), seg(326, 322, 326, 326)]);
  assert.deepEqual(r.filter(d => d[0] === 'selectorRotary'), [['selectorRotary', '-S1', 'C=C 1=1 2=2 3=3', '1/2/3', 0]]);
});

test('仿真：selectorRotary 每档只接通公共端和这一档的输出端，0 位全部断开', () => {
  const p = build().add('G1', 'dc').add('S1', 'selectorRotary', {positions: ['1', '0', '2'], positionTable: [[true, false, false], [false, false, true]], position: 1})
    .add('H1', 'lamp').add('H2', 'lamp')
    .wire('G1', 'P', 'S1', 'C').wire('S1', '1', 'H1', '1').wire('S1', '2', 'H2', '1').wire('H1', '2', 'G1', 'N').wire('H2', '2', 'G1', 'N').p;
  const s = sim(p);
  assert.deepEqual(s.step().energized, []);
  s.c('S1').position = 0;
  assert.deepEqual(s.step(10).energized, ['H1']);
  s.c('S1').position = 2;
  assert.deepEqual(s.step(10).energized, ['H2']);
  assert.equal(build().add('S1', 'selectorRotary').p.components[0].position, 0);
});

test('刀片画在公共端引线的延长线上，搭在中间触点上：铰点取分笔处，静止在中间一档', async () => {
  const r = await tracePdf(page(fan([284, 300, 316], [300, 322])));
  assert.deepEqual(brief(r), [['selectorRotary', '-S1', 'C=C 1=1 2=2 3=3', '1/2/3', 1]]);
  assert.match(r.devices[0].description, /延长线上/);
  assert.deepEqual(r.devices[0].evidence.map(e => e.feature), ['generic_rotary_blade_on_axis']);
  matchSnapshot(SNAP, '刀片在轴线上', digest(r));
  assert.deepEqual(await at(fan([276, 292, 300, 308, 324], [300, 322], {labels: ['1', '2', '3', '4', '5']})), [['selectorRotary', '-S1', 'C=C 1=1 2=2 3=3 4=4 5=5', '1/2/3/4/5', 2]]);
});

test('刀片在轴线上、搭在中间触点上时，两侧触点要和中间触点齐平、离轴线够远才算', async () => {
  // 右边触点的端头比中间触点高出一截（还在刀片够得着的范围里）：不算一档，剩下左边和中间两个触点不认。
  const off = [seg(300, 150, 300, 300), seg(300, 300, 300, 322), seg(300, 322, 300, 420), seg(284, 322, 284, 420), seg(316, 330, 316, 420), text(250, 310, '-S1')];
  assert.deepEqual((await at(off)).filter(d => d[0] === 'selectorRotary'), []);
  // 紧贴中间触点引线的线头不算一档。
  const close = [...fan([284, 300, 316], [300, 322]), seg(303.5, 322, 303.5, 420)];
  assert.deepEqual((await at(close)).filter(d => d[0] === 'selectorRotary').map(d => d[2]), ['C=C 1=1 2=2 3=3']);
});

test('刀片在轴线上、前方中间没有触点：1–0–2 停在 0 位', async () => {
  const r = await at(fan([284, 316], [300, 316]));
  assert.deepEqual(r, [['selectorRotary', '-S1', 'C=C 1=1 2=2', '1/0/2', 1]]);
});

test('刀片在轴线上的近似反例：一笔画到底的直线、位号 K、两侧触点不齐，都不认成多档开关', async () => {
  const none = async parts => (await at(parts)).some(d => d[0] === 'selectorRotary');
  assert.equal(await none([seg(300, 150, 300, 420), seg(284, 322, 284, 420), seg(316, 322, 316, 420), text(250, 310, '-S1')]), false);
  assert.equal(await none(fan([284, 300, 316], [300, 322], {tag: '-K1'})), false);
  // 一笔画到底的导线中间斜出一根短线（不和引线在一条直线上），短线头停在两个触点之间。
  assert.equal(await none([seg(300, 150, 300, 300), seg(300, 300, 300, 420), seg(300, 300, 308, 318), seg(292, 322, 292, 420), seg(324, 322, 324, 420), text(250, 310, '-S1')]), false);
  // 横着的导线中间往上分出一根短线（T 形接头，短线和横线不在一条直线上），短线头停在两个触点之间。
  assert.equal(await none([seg(200, 300, 400, 300), seg(300, 300, 300, 316), seg(284, 322, 284, 420), seg(316, 322, 316, 420), text(250, 310, '-S1')]), false);
  // 公共端引线、刀片两笔连成直线，但前头接的是一根拐弯的线，不是触点引线。
  assert.equal(await none([seg(300, 150, 300, 300), seg(300, 300, 300, 322), seg(300, 322, 320, 342), seg(284, 322, 284, 420), seg(316, 322, 316, 420), text(250, 310, '-S1')]), false);
  assert.equal(await none([seg(300, 150, 300, 300), seg(300, 300, 300, 322), seg(300, 322, 300, 420), seg(284, 322, 284, 420), seg(316, 340, 316, 420), text(250, 310, '-S1')]), false);
});
