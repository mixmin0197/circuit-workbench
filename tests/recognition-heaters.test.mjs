// 加热元件：窄方框被三道以上等距横栅分成比框宽还窄的小格（IEC 60617 / GB/T 4728 的发热电阻画法）。
// 1. 带外壳：外壳方框里只有加热元件，引线从外面接到外壳边上。U/V/W 三根为三相加热器，L、N 两根为 L/N 加热器，
//    另两根为两线加热器；标 PE 的一根是外壳接地。
// 2. 没有自己的外壳：元件本身是两线加热器，两端接画到它跟前的导线。
// 近似反例：普通电阻方框、只有两道横栅、小格和框一样宽的端子排、带熔丝线的熔断器、引线悬空的元件。
// 位号、电缆号、说明文字都是编的，不取自任何实际图纸。PDF 坐标原点在左下角；端子字高 6，即 H≈6。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tracePdf, text} from './helpers/pdf.mjs';
import {matchSnapshot} from './helpers/snapshot.mjs';

const SNAP = 'recognition-heaters';
const heaters = r => r.devices.filter(d => /heater/i.test(d.type));
const brief = r => heaters(r).map(d => [d.type, d.tag, d.ports.map(p => p.id + '=' + p.label).join(' '), (d.hiddenPorts || []).join(',')])
  .sort((a, b) => a[2].localeCompare(b[2]) || a[1].localeCompare(b[1]));
const digest = r => heaters(r).map(d => ({type: d.type, tag: d.tag, box: d.box, ports: d.ports, hiddenPorts: d.hiddenPorts, evidence: d.evidence}));

// 横放的加热元件，中心在 (cx, cy)：21 × 7 的框、5 道横栅、两端短引线、下方的外壳记号。
// bars 改横栅数，pitch 改格宽（默认 3.5），stub 改两端短引线长度。
const element = (cx, cy, {bars = 5, w = 21, h = 7, stub = 7, mark = true} = {}) => {
  const x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy - h / 2, y1 = cy + h / 2, pitch = w / (bars + 1);
  return [`${x0} ${y0} m ${x1} ${y0} l S`, `${x0} ${y1} m ${x1} ${y1} l S`, `${x0} ${y0} m ${x0} ${y1} l S`, `${x1} ${y0} m ${x1} ${y1} l S`,
    ...Array.from({length: bars}, (_, i) => `${x0 + pitch * (i + 1)} ${y0} m ${x0 + pitch * (i + 1)} ${y1} l S`),
    ...(stub ? [`${x0 - stub} ${cy} m ${x0} ${cy} l S`, `${x1} ${cy} m ${x1 + stub} ${cy} l S`] : []),
    ...(mark ? [`${cx - 7} ${y0 - 3.5} m ${cx + 7} ${y0 - 3.5} l S`, `${cx} ${y0 - 3.5} m ${cx} ${y0 - 7} l S`] : [])];
};
const rect = (x, y, w, h) => `${x} ${y} m ${x + w} ${y} l ${x + w} ${y + h} l ${x} ${y + h} l h S`;
// 外壳 56 × 28，左下角 (x, y)；leads 是从顶边往上的引线 [横坐标, 端子名]，pe 为真时 PE 从底边往下引出。
const housing = (x, y, leads, {pe = false, caption = '', cable = ''} = {}) => [rect(x, y, 56, 28), ...element(x + 28, y + 16),
  ...leads.flatMap(([dx, name]) => [`${x + dx} ${y + 28} m ${x + dx} ${y + 70} l S`, text(x + dx + 1.5, y + 30, name)]),
  ...(pe ? [`${x + 28} ${y} m ${x + 28} ${y - 30} l S`, text(x + 29.5, y - 8, 'PE')] : []),
  ...(caption ? [text(x + 2, y - 22, caption, 8)] : []), ...(cable ? [text(x - 30, y + 55, cable, 8)] : [])];

test('带外壳的加热器：L/N 两根认成 L/N 加热器，U/V/W 三根认成三相加热器，没画 PE 时 PE 隐藏', async () => {
  const r = await tracePdf(['0.5 w',
    ...housing(100, 400, [[14, 'L'], [28, 'N'], [42, 'PE']], {caption: 'OIL SUMP HEATER'}),
    ...housing(300, 400, [[14, 'U'], [28, 'V'], [42, 'W']], {pe: true, cable: '-W17'}),
    ...housing(500, 400, [[14, 'U'], [28, 'V'], [42, 'W']]),
    ...housing(100, 200, [[18, '1'], [38, '2']], {caption: 'CABINET HEATER'})].join('\n'));
  assert.deepEqual(brief(r), [
    ['heater', 'CABINET HEATER（临时）', '1=1 2=2', ''],
    ['immersionHeater', 'OIL SUMP HEATER（临时）', 'L=L N=N', ''],
    ['heater3', '-W17·加热器（临时）', 'U=U V=V W=W PE=PE', ''],
    ['heater3', '加热器（临时）', 'U=U V=V W=W', 'PE'],
  ].sort((a, b) => a[2].localeCompare(b[2]) || a[1].localeCompare(b[1])));
  // 端口在外壳边上，外壳里的短引线和外壳记号不是端子。
  for (const d of heaters(r)) assert.ok(d.ports.every(p => Math.abs(p.y - d.box.y) < 0.5 || Math.abs(p.y - d.box.y - d.box.h) < 0.5));
  matchSnapshot(SNAP, '带外壳', digest(r));
});

test('没有自己外壳的加热元件：两端接导线时认成两线加热器；导线里带 E 位号的照旧按位号', async () => {
  // 左边：元件两端的短引线各拐进一段导线，没有位号。右边：横导线里的同样元件，旁边印着 -E5。
  const r = await tracePdf(['0.5 w', ...element(200, 400), '182.5 400 m 182.5 300 l 150 300 l S', '217.5 400 m 217.5 520 l S',
    ...element(500, 400), '482.5 400 m 450 400 l S', '517.5 400 m 560 400 l S', text(495, 412, '-E5')].join('\n'));
  const got = brief(r);
  assert.ok(got.some(([type, tag, ports]) => type === 'heater' && tag === '加热器（临时）' && ports === '1=1 2=2'), JSON.stringify(got));
  assert.ok(got.some(([type, tag]) => type === 'heater' && tag === '-E5'), JSON.stringify(got));
  assert.equal(got.length, 2);
  matchSnapshot(SNAP, '裸元件', digest(r));
});

test('近似反例：普通电阻、两道横栅、端子排小格、熔断器、引线悬空的元件都不认成加热器', async () => {
  // 导线里的普通电阻方框（没有横栅），位号 -R3。
  const resistor = ['0.5 w', '100 500 m 100 430 l S', '96.5 430 m 103.5 430 l 103.5 409 l 96.5 409 l h S', '100 409 m 100 340 l S', text(106, 418, '-R3')];
  // 只有两道横栅的方框（两端照样接着导线）。
  const twoBars = [...element(300, 420, {bars: 2}), '282.5 420 m 250 420 l 250 520 l S', '317.5 420 m 350 420 l 350 520 l S'];
  // 端子排：一长条被分成和条宽一样宽的方格（两端照样接着导线）。
  const strip = [...element(500, 420, {bars: 5, w: 42, h: 7, mark: false}), '472 420 m 450 420 l 450 520 l S', '528 420 m 560 420 l 560 520 l S'];
  // 熔断器：方框中间一条顺着导线的熔丝线，位号 -F2。
  const fuse = ['200 300 m 200 230 l S', '196.5 230 m 203.5 230 l 203.5 209 l 196.5 209 l h S', '200 230 m 200 209 l S', '200 209 m 200 140 l S', text(206, 218, '-F2')];
  // 外壳里有四根引线、元件两端的短引线悬空：既不是一个能认的加热器外壳，也不是接在导线里的元件。
  const four = housing(450, 150, [[8, '1'], [20, '2'], [36, '3'], [48, '4']]);
  const r = await tracePdf(['0.5 w', ...resistor, ...twoBars, ...strip, ...fuse, ...four].join('\n'));
  assert.deepEqual(brief(r), []);
  const types = r.devices.map(d => d.type + ':' + d.tag);
  assert.ok(types.includes('resistor:-R3'), types.join(' '));
  assert.ok(types.includes('fuse:-F2'), types.join(' '));
});
