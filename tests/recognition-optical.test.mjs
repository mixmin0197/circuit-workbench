// 光纤接口（docs/generic-optical.js）：电路图上光纤没有专门的 IEC 60617 符号，靠方框旁印的光纤连接器型号认（IEC 61754：
// SC、LC、ST、FC、MU、E2000、MPO / MTP、MT-RJ，后跟研磨 PC / UPC / APC、模式 SM / MM / OM1–5 / OS1–2、双芯 DX / 单芯 SX，
// 如 LC/PC/MM-DX、FC/APC，或两种型号相接的 LC-SC）。
// 1. 光纤耦合器（配线架里的适配器）：印着连接器型号的方框，两芯从一侧进、在对侧同一位置出，别的边没有引线 → opticalCoupler2，
//    端口 T1 / B1 / T2 / B2，标注带引线旁印的芯号和“上侧 / 下侧”（横画时“左侧 / 右侧”）。
// 2. 设备光纤端口：两根引线沿直线（实线或虚线）分别接到同一个耦合器同一侧两芯的方框，或自己印着连接器型号的两引线方框
//    → opticalEndpoint2，端口 1 / 2，框里印 IN / OUT 时带上；接到耦合器的两芯各出一条光纤连接（medium: optical）。
// 光不导电：这些端口之间只有光纤连接，没有导线连接。
// 近似反例：没印型号；只印 SC、ST 这样单独的系列名（ST 也是温度开关的代号）；上下引线错位；三芯；侧边多一根引线；
// 型号离方框太远或印在方框下面；虚线中间断开一大段；引线和耦合器芯线不对齐。
// 位号、型号、芯号都是编的，不取自任何实际图纸。PDF 坐标原点在左下角，页高 595；字高 6，即 H≈6。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tracePdf, text} from './helpers/pdf.mjs';
import {matchSnapshot} from './helpers/snapshot.mjs';
import {isConnectorFamily} from '../docs/generic-optical.js';

const SNAP = 'recognition-optical';
const BOX = /^(?:fieldSignal2|fieldSignal3|fieldDevice10|signalInterface1|signalChannel5|opticalCoupler2|opticalEndpoint2)$/;
const mine = r => r.devices.filter(d => d.generic && BOX.test(d.type));
const brief = r => mine(r).map(d => [d.type, d.tag, d.ports.map(p => p.id + '=' + p.label).join(' ')])
  .sort((a, b) => a[1].localeCompare(b[1]) || a[0].localeCompare(b[0]));
const digest = r => mine(r).map(d => ({type: d.type, tag: d.tag, box: d.box, medium: d.medium, model: d.ratings?.model, section: d.section,
  ports: d.ports.map(p => ({id: p.id, label: p.label, x: p.x, y: p.y})), evidence: d.evidence.map(e => e.feature)}))
  .sort((a, b) => a.tag.localeCompare(b.tag) || a.box.x - b.box.x);
// 光纤连接：[起点位号.端口, 终点位号.端口]，按字典序排。
const tagOf = r => new Map(r.partialCircuit.devices.map(d => [d.id, d.tag]));
const links = (r, optical = true) => { const t = tagOf(r);
  return r.partialCircuit.connections.filter(l => (l.medium === 'optical') === optical && t.has(l.from.deviceId) && t.has(l.to.deviceId))
    .map(l => [t.get(l.from.deviceId) + '.' + l.from.port, t.get(l.to.deviceId) + '.' + l.to.port]).sort((a, b) => a[0].localeCompare(b[0])); };
const types = r => mine(r).map(d => d.type).sort();

const line = (x0, y0, x1, y1) => `${x0} ${y0} m ${x1} ${y1} l S`;
// 竖直虚线：从 y0 往下到 y1，每段 5、间隔 3；gap 给出时在 [gap[0], gap[1]] 之间不画。
const dashed = (x, y0, y1, gap) => { const out = [];
  for (let y = y0; y > y1; y -= 8) { const e = Math.max(y1, y - 5); if (!gap || e >= gap[0] || y <= gap[1]) out.push(line(x, y, x, e)); }
  return out; };

// 竖画耦合器：方框 x..x+60、y 300..330，两芯在 x+15、x+45，上下各伸出 15；型号印在左上角外侧，位号在型号上面，芯号印在上方引线旁。
// cores：芯的 x 偏移；bottom：下侧芯的 x 偏移（默认和上侧一样）；side：左边多画一根引线；markAt：型号文字的位置（相对方框左下角）；extra：附加笔画。
const coupler = (x, {mark = 'LC/PC/MM-DX', tag = '-8U1', cores = [15, 45], bottom = cores, side = false, markAt = [-40, 22], numbers = ['1', '2'], extra = []} = {}) => [
  `${x} 300 60 30 re S`, ...(mark ? [text(x + markAt[0], 300 + markAt[1], mark)] : []), text(x - 22, 332, tag),
  ...cores.map(c => line(x + c, 330, x + c, 345)), ...bottom.map(c => line(x + c, 300, x + c, 285)),
  ...cores.map((c, i) => numbers[i] ? text(x + c + 2, 335, numbers[i]) : ''), ...(side ? [line(x, 315, x - 15, 315)] : []), ...extra].filter(Boolean);
// 设备方框：x..x+60、y..y+30，两根引线从底边 x+15、x+45 往下 12；框里印 IN、OUT，右边印位号。
const device = (x, y, tag, {io = true, cores = [15, 45], up = false} = {}) => [`${x} ${y} 60 30 re S`, ...(io ? [text(x + 8, y + 3, 'IN'), text(x + 36, y + 3, 'OUT')] : []),
  text(x + 65, y + 20, tag), ...cores.map(c => up ? line(x + c, y + 30, x + c, y + 42) : line(x + c, y, x + c, y - 12))];

test('竖画耦合器：印着连接器型号、两芯上下贯通的方框认成 opticalCoupler2；虚线和实线接过来的设备方框认成 opticalEndpoint2', async () => {
  const r = await tracePdf(['0.5 w', ...coupler(300), ...device(300, 420, '-8A1'), ...dashed(315, 408, 345), ...dashed(345, 408, 345),
    ...device(300, 220, '-8A2', {io: false, up: true}), line(315, 262, 315, 285), line(345, 262, 345, 285)].join('\n'));
  assert.deepEqual(brief(r), [
    ['opticalEndpoint2', '-8A1', '1=1 · IN · 光纤1 2=2 · OUT · 光纤2'],
    ['opticalEndpoint2', '-8A2', '1=光纤1 2=光纤2'],
    ['opticalCoupler2', '-8U1', 'T1=1 · 上侧 B1=1 · 下侧 T2=2 · 上侧 B2=2 · 下侧'],
  ]);
  const c = mine(r).find(d => d.tag === '-8U1');
  assert.equal(c.ratings.model, 'LC/PC/MM-DX');
  assert.equal(c.section, '1/2');
  assert.ok(mine(r).every(d => d.medium === 'optical'));
  assert.deepEqual(links(r), [['-8A1.1', '-8U1.T1'], ['-8A1.2', '-8U1.T2'], ['-8A2.1', '-8U1.B1'], ['-8A2.2', '-8U1.B2']]);
  assert.deepEqual(links(r, false), []);
  matchSnapshot(SNAP, '竖画耦合器', digest(r));
});

// 横画耦合器：方框 300..340 × 300..360，两芯在 y = 315、345 从左进、右出，型号印在方框上面，不印芯号。
// 左边的设备方框 200..240 的右边两根引线接过来；右边不接设备。
const sideways = ({mark = 'FC/APC', gapAt = null} = {}) => ['0.5 w', '300 300 40 60 re S', text(300, 365, mark), text(300, 374, '-9U2'),
  ...[315, 345].flatMap(y => [line(300, y, 285, y), line(340, y, 355, y)]),
  '200 300 40 60 re S', text(205, 365, '-9A1'), ...[315, 345].flatMap(y => [line(240, y, 252, y),
    ...(gapAt === y ? [line(252, y, 258, y), line(280, y, 285, y)] : [line(252, y, 285, y)])])];

test('横画耦合器：两芯左进右出，端口标注左侧 / 右侧；没印芯号时设备端口只按 1、2 标', async () => {
  const r = await tracePdf(sideways().join('\n'));
  assert.deepEqual(brief(r), [
    ['opticalEndpoint2', '-9A1', '1=1 2=2'],
    ['opticalCoupler2', '-9U2', 'T1=左侧 B1=右侧 T2=左侧 B2=右侧'],
  ]);
  assert.deepEqual(links(r), [['-9A1.1', '-9U2.T1'], ['-9A1.2', '-9U2.T2']]);
  matchSnapshot(SNAP, '横画耦合器', digest(r));
});

test('耦合器边上不到一个字高的小短划、顺着边框延长出去的线都不算引线，照认耦合器', async () => {
  const r = await tracePdf(['0.5 w', ...coupler(300, {extra: [line(300, 315, 297, 315), line(250, 300, 300, 300)]})].join('\n'));
  assert.deepEqual(types(r), ['opticalCoupler2']);
});

test('设备方框自己印着连接器型号时，不接耦合器也认成 opticalEndpoint2，型号记在 ratings.model', async () => {
  const r = await tracePdf(['0.5 w', ...device(300, 300, '-9A3'), text(300, 336, 'LC-SC'),
    ...device(500, 300, '-9A4'), text(500, 336, 'MPO/OM4')].join('\n'));
  assert.deepEqual(brief(r), [['opticalEndpoint2', '-9A3', '1=1 · IN 2=2 · OUT'], ['opticalEndpoint2', '-9A4', '1=1 · IN 2=2 · OUT']]);
  assert.deepEqual(mine(r).map(d => d.ratings.model).sort(), ['LC-SC', 'MPO/OM4']);
  assert.deepEqual(links(r), []);
});

test('连接器型号：系列名后面必须跟研磨、模式、双芯标记或另一个系列名', () => {
  for (const t of ['LC/PC/MM-DX', 'SC/APC', 'FC/UPC', 'ST/PC/OM2', 'E2000/APC/OS2', 'MTP/OM4', 'MT-RJ/MM', 'LC-SC', 'LC-FC/APC', 'lc/upc', 'MU/PC/SM-SX'])
    assert.equal(isConnectorFamily(t), true, t);
  for (const t of ['SC', 'ST', 'LC', 'FC', 'SC/PC/XX', 'LCX/PC', 'PC/LC', 'SC-', 'LC/', 'ABC/PC', 'ST1', '-ST1'])
    assert.equal(isConnectorFamily(t), false, t);
});

test('近似反例：没印型号、只印系列名、型号太远或在下面、上下错位、三芯、侧边多一根引线的方框都不认成耦合器', async () => {
  const cases = {
    noMark: coupler(300, {mark: ''}),
    bareSC: coupler(300, {mark: 'SC'}),
    bareST: coupler(300, {mark: 'ST'}),
    far: coupler(300, {markAt: [-90, 22]}),
    below: coupler(300, {markAt: [10, -12]}),
    offset: coupler(300, {bottom: [20, 50]}),
    three: coupler(300, {cores: [10, 30, 50], numbers: ['1', '2', '3']}),
    extraTop: coupler(300, {cores: [15, 30, 45], bottom: [15, 45], numbers: ['1', '', '2']}),
    side: coupler(300, {side: true}),
  };
  for (const [k, parts] of Object.entries(cases)) {
    const r = await tracePdf(['0.5 w', ...parts].join('\n'));
    assert.ok(!mine(r).some(d => d.medium === 'optical'), k + ' ' + JSON.stringify(brief(r)));
  }
});

test('近似反例：虚线中间断开一大段、引线和芯线不对齐的设备方框不认成光纤端口，耦合器本身照认', async () => {
  const gap = await tracePdf(['0.5 w', ...coupler(300), ...device(300, 420, '-8A5'), ...dashed(315, 408, 345, [395, 365]), ...dashed(345, 408, 345)].join('\n'));
  assert.deepEqual(types(gap), ['fieldSignal2', 'opticalCoupler2']);
  const skew = await tracePdf(['0.5 w', ...coupler(300), ...device(305, 420, '-8A6'), ...dashed(320, 408, 345), ...dashed(350, 408, 345)].join('\n'));
  assert.deepEqual(types(skew), ['fieldSignal2', 'opticalCoupler2']);
  // 点线：每 10 只点一小点，虽然没有大断口，大部分是空的。
  const dots = x => Array.from({length: 7}, (_, i) => line(x, 406 - 10 * i, x, 404.5 - 10 * i));
  const sparse = await tracePdf(['0.5 w', ...coupler(300), ...device(300, 420, '-8A7'), ...dots(315), ...dots(345)].join('\n'));
  assert.deepEqual(types(sparse), ['fieldSignal2', 'opticalCoupler2']);
  // 两根引线不在同一边：一根从底边下来，一根从右边横着出去，右边框正好对着第二芯。
  const corner = await tracePdf(['0.5 w', ...coupler(300), '300 420 45 30 re S', text(350, 440, '-8A8'), line(315, 420, 315, 408), line(345, 430, 360, 430),
    ...dashed(315, 408, 345), ...dashed(345, 418, 345)].join('\n'));
  assert.ok(!types(corner).includes('opticalEndpoint2'), JSON.stringify(brief(corner)));
  // 引线比芯线偏 5，芯线的虚线从耦合器往上一直画到设备方框下面，只是没接上引线。
  const beside = await tracePdf(['0.5 w', ...coupler(300), ...device(300, 420, '-8A9', {cores: [10, 50]}), ...dashed(315, 410, 345), ...dashed(345, 410, 345)].join('\n'));
  assert.deepEqual(types(beside), ['fieldSignal2', 'opticalCoupler2']);
  const sidegap = await tracePdf(sideways({gapAt: 345}).join('\n'));
  assert.deepEqual(types(sidegap), ['fieldSignal2', 'opticalCoupler2']);
  assert.deepEqual(links(sidegap), []);
});
