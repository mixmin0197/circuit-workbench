// 插接件的其他画法：
// 1. 三芯、五到十二芯：每芯一个插座弧顶加一根插进去的插针，导线从弧顶进、从针尾出，并排同向，认成多芯插头 / 插座，没画的芯隐藏。
// 2. 只画插座一侧：一排开口朝同一边的插座弧，导线从弧顶进，弧口空着，旁边印 X 位号，认成只画插座一侧的插座，每芯一个独立端子。
// 3. 只画插头一侧：一排实心插针，导线从针尾出，针头空着，旁边印 X 位号，认成只画插头一侧的插头；印了针号就按针号。
// 近似反例：单边画法没有 X 位号、只有一芯、弧口接着导线、插针两头都接导线、插针只画空心细框、弧两脚不齐、一排里开口方向不一。
// 位号、标记都是编的，不取自任何实际图纸。PDF 坐标原点在左下角；端子字高 6，即 H≈6。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tracePdf, text} from './helpers/pdf.mjs';
import {matchSnapshot} from './helpers/snapshot.mjs';
import {defs} from '../docs/symbols.js';
import {evaluateCircuit} from '../docs/circuit-solver.js';
import {build} from './helpers/circuit.mjs';

const SNAP = 'recognition-connectors-more';
const RE = /^(?:socket|plug)/;
const brief = r => r.devices.filter(d => RE.test(d.type)).map(d => [d.type, d.tag, d.ports.map(p => p.id + '=' + p.label).join(' '), (d.hiddenPorts || []).join(',')])
  .sort((a, b) => a[1].localeCompare(b[1]));
const digest = r => r.devices.filter(d => RE.test(d.type)).map(d => ({type: d.type, tag: d.tag, box: d.box, ports: d.ports.map(p => ({id: p.id, label: p.label, x: p.x, y: p.y})), hiddenPorts: d.hiddenPorts, evidence: d.evidence}))
  .sort((a, b) => a.tag.localeCompare(b.tag));
const line = (x0, y0, x1, y1) => `${x0} ${y0} m ${x1} ${y1} l S`;
const dome = (x, y) => `${x - 4.5} ${y} m ${x - 4.5} ${y + 2.5} ${x - 2.5} ${y + 4.5} ${x} ${y + 4.5} c ${x + 2.5} ${y + 4.5} ${x + 4.5} ${y + 2.5} ${x + 4.5} ${y} c S`;
// 完整一芯：弧顶在上（弧脚 y），插针从弧里往下 8，导线从弧顶进、从针尾出。
const core = (x, y) => [dome(x, y), line(x, y + 40, x, y + 4.5), `${x - 0.6} ${y - 8} 1.2 8 re f`, line(x, y - 8, x, y - 50)];
// 只画插座：弧口朝下空着，导线从弧顶进；mouth 时弧口再接一根导线。
const socket = (x, y, {mouth = false} = {}) => [dome(x, y), line(x, y + 40, x, y + 4.5), ...(mouth ? [line(x, y, x, y - 30)] : [])];
// 只画插头：针头朝上空着，导线从针尾出；both 时针头也接导线；hollow 时插针只画空心细框。
const pin = (x, y, {both = false, hollow = false} = {}) => [hollow ? `${x - 0.6} ${y - 8} 1.2 8 re S` : `${x - 0.6} ${y - 8} 1.2 8 re f`, line(x, y - 8, x, y - 50), ...(both ? [line(x, y, x, y + 30)] : [])];
// 歪弧：一只脚在弧口，另一只脚抬高一截，导线仍从上面进。
const skewed = (x, y) => [`${x - 4.5} ${y} m ${x - 4.5} ${y + 2.5} ${x - 2.5} ${y + 4.5} ${x} ${y + 4.5} c ${x + 2.5} ${y + 4.5} ${x + 4.5} ${y + 4} ${x + 4.5} ${y + 3.5} c S`, line(x, y + 40, x, y + 4.5)];
// 弧口朝上的插座：导线从下面进到弧顶。
const socketUp = (x, y) => [`${x - 4.5} ${y} m ${x - 4.5} ${y - 2.5} ${x - 2.5} ${y - 4.5} ${x} ${y - 4.5} c ${x + 2.5} ${y - 4.5} ${x + 4.5} ${y - 2.5} ${x + 4.5} ${y} c S`, line(x, y - 40, x, y - 4.5)];
// 横画的插座：弧口朝右，导线从左边进到弧顶。
const socketAcross = (x, y) => [`${x} ${y - 4.5} m ${x - 2.5} ${y - 4.5} ${x - 4.5} ${y - 2.5} ${x - 4.5} ${y} c ${x - 4.5} ${y + 2.5} ${x - 2.5} ${y + 4.5} ${x} ${y + 4.5} c S`, line(x - 40, y, x - 4.5, y)];

test('多芯插接件：三芯、六芯按每芯弧顶加插针认成多芯插头 / 插座，没画的芯隐藏；两芯、四芯照旧', async () => {
  const r = await tracePdf(['0.5 w', ...[100, 114, 128].flatMap(x => core(x, 400)), text(70, 398, '-X91'),
    ...[300, 314, 328, 342, 356, 370].flatMap(x => core(x, 400)), text(270, 398, '-X92'),
    ...[100, 114, 128, 142].flatMap(x => core(x, 200)), text(70, 198, '-X93')].join('\n'), {height: 595});
  const all = n => Array.from({length: n}, (_, k) => `${k + 1}A=${k + 1}A ${k + 1}B=${k + 1}B`).join(' ');
  const rest = n => Array.from({length: 12 - n}, (_, k) => `${n + k + 1}A,${n + k + 1}B`).join(',');
  assert.deepEqual(brief(r), [
    ['plug12', '-X91', all(3), rest(3)],
    ['plug12', '-X92', all(6), rest(6)],
    ['plug', '-X93', all(4), ''],
  ]);
  matchSnapshot(SNAP, '多芯', digest(r));
});

test('单边画法：只画插座的一排弧、只画插头的一排实心插针，各带 X 位号，每芯一个独立端子；印了针号按针号，横画的也认', async () => {
  const r = await tracePdf(['0.5 w', ...[100, 114, 128].flatMap(x => socket(x, 400)), text(70, 398, '-X94'),
    ...[300, 314, 328, 342].flatMap(x => pin(x, 400)), ...[300, 314, 328, 342].map((x, k) => text(x + 2, 386, String(k + 5), 5)), text(276, 394, '-X95'),
    ...[200, 214].flatMap(y => socketAcross(600, y)), text(590, 225, '-X96')].join('\n'), {height: 595});
  assert.deepEqual(brief(r), [
    ['socketSide12', '-X94', '1=1 2=2 3=3', '4,5,6,7,8,9,10,11,12'],
    ['plugSide12', '-X95', '5=5 6=6 7=7 8=8', '1,2,3,4,9,10,11,12'],
    ['socketSide12', '-X96', '1=1 2=2', '3,4,5,6,7,8,9,10,11,12'],
  ]);
  // 端口在导线接上的地方：插座在弧顶（190.5 = 595 − 404.5），插头在针尾（203 = 595 − 392）。
  assert.deepEqual(r.devices.find(d => d.tag === '-X94').ports.map(p => [p.x, p.y]), [[100, 190.5], [114, 190.5], [128, 190.5]]);
  assert.deepEqual(r.devices.find(d => d.tag === '-X95').ports.map(p => [p.x, p.y]), [[300, 203], [314, 203], [328, 203], [342, 203]]);
  matchSnapshot(SNAP, '单边', digest(r));
});

test('单边画法近似反例：没有 X 位号、只有一芯、弧口接着导线、插针两头都接导线、插针只画空心细框、弧脚不齐、开口方向不一', async () => {
  const r = await tracePdf(['0.5 w', ...[100, 114, 128].flatMap(x => socket(x, 400)),
    ...socket(300, 400), text(270, 398, '-X97'),
    ...[500, 514].flatMap(x => socket(x, 400, {mouth: true})), text(470, 398, '-X98'),
    ...[100, 114].flatMap(x => pin(x, 200, {both: true})), text(76, 194, '-X99'),
    ...[300, 314].flatMap(x => pin(x, 200, {hollow: true})), text(276, 194, '-X90')].join('\n'), {height: 595});
  assert.deepEqual(brief(r), []);
  // 弧脚不齐的歪弧、一个朝下一个朝上的两个插座。
  const r2 = await tracePdf(['0.5 w', ...[100, 114].flatMap(x => skewed(x, 400)), text(70, 398, '-X89'),
    ...socket(300, 400), ...socketUp(314, 400), text(270, 398, '-X88')].join('\n'), {height: 595});
  assert.deepEqual(brief(r2), []);
});

test('元件库：多芯插头同号两端贯通、拔出后断开；单边插座、插头各芯独立', () => {
  assert.equal(defs.plug12.ports.length, 24);
  assert.deepEqual(defs.socketSide12.ports.map(p => p[0]), Array.from({length: 12}, (_, k) => String(k + 1)));
  const lit = state => evaluateCircuit(build().add('G1', 'dc').add('X1', 'plug12', {state}).add('H1', 'lamp')
    .wire('G1', 'P', 'X1', '7A').wire('X1', '7B', 'H1', '1').wire('H1', '2', 'G1', 'N').p).energized.includes('H1');
  assert.deepEqual([lit(false), lit(true)], [true, false]);
});
