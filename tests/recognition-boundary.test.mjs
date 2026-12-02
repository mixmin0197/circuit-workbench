// 现场设备方框的几种边界画法：
// 1. 电缆芯线进框：方框的引线是一根电缆的芯线，芯线上横着一道电缆标记线，每根芯一道斜杠，标记线一端印电缆的 W 位号，
//    斜杠旁印芯号（1、2…）或保护线颜色（YG、GN/YE）。按电缆出设备，每芯一个端口，端口名取芯号，保护线叫 PE；
//    两根电缆进同一个方框时各出一个。芯线画成虚线、最后一段短划比别的短、标记线的短桩压在芯线上，都还是引线。
// 2. 双信号接近开关（IEC 60947-5-2）：小方框里印 + 和 −、画着开关触点，四根引线旁印针脚 1–4，+ 挨着 1、− 挨着 4。
// 3. 方框各引线处印的端子名正好是仿真里某一个类型的全部端子时，按这个类型认（这里用超速继电器 A1 A2 S1 S2 13 14 21 22）；
//    框里画的触点是它自己的内部接线，不另出元件。
// 4. 维护面板：方框里三个插座半圆旁印 L、N、PE，导线穿过方框边止于圆顶，另一根引线接进框里的小方框（独立接口），
//    端口在引线进框处。
// 近似反例：标记线旁没有 W 位号、芯线上没有斜杠；接近开关 + − 印反；端子名有一个对不上、少一个、对得上好几个类型；
// 只有三个插座半圆没有外框、有外框但没有独立接口引线、独立接口接进两根引线。
// 位号都是编的，不取自任何实际图纸。PDF 坐标原点在左下角，页高 595；文字高 6，即 H≈6。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tracePdf, text} from './helpers/pdf.mjs';
import {matchSnapshot} from './helpers/snapshot.mjs';

const SNAP = 'recognition-boundary';
const mine = (r, re) => r.devices.filter(d => d.generic && re.test(d.type));
const brief = (r, re) => mine(r, re).map(d => [d.type, d.tag, d.ports.map(p => p.id + '=' + p.label).join(' '), (d.hiddenPorts || []).join(',')])
  .sort((a, b) => a[1].localeCompare(b[1]) || a[0].localeCompare(b[0]));
const digest = (r, re) => mine(r, re).map(d => ({type: d.type, tag: d.tag, box: d.box, ports: d.ports.map(p => ({id: p.id, label: p.label, x: p.x, y: p.y})),
  hiddenPorts: d.hiddenPorts, evidence: d.evidence.map(e => e.feature)})).sort((a, b) => a.tag.localeCompare(b.tag) || a.box.x - b.box.x);
const line = (x0, y0, x1, y1) => `${x0} ${y0} m ${x1} ${y1} l S`;
const FIELD = /^(fieldSignal2|fieldSignal3|fieldCable5|fieldDevice10|signalInterface1)$/;

// 电缆进框：方框左下角 (x, 300)、宽 w、高 60，芯线从框顶 (y=360) 向上到 457。marks 是各芯的标记（空串表示斜杠旁不印字），
// 标记线在 y=400，tag 印在标记线左端外，字的中心离线端超过 4H、字的右边不到 4H。dashed 时芯线画成 7 长、3.5 间隔的短划，最后一段只剩 2.5 长。
// slash 为 false 时芯线上不画斜杠。
const cable = (x, w, cores, {tag, at = x + 20, dashed = false, slash = true} = {}) => {
  const xs = cores.map((_, i) => at + 20 * i);
  const core = cx => dashed ? Array.from({length: 10}, (_, i) => line(cx, 457 - 10.5 * i, cx, Math.max(360, 450 - 10.5 * i))) : [line(cx, 457, cx, 360)];
  return [`${x} 300 ${w} 60 re S`, ...xs.flatMap(core),
    line(xs[0] - 10, 400, xs.at(-1) + 12, 400), ...(slash ? xs.map(cx => line(cx - 2.8, 398.5, cx + 2.8, 401.5)) : []),
    ...cores.flatMap((m, i) => m ? [text(xs[i] + 1.5, 391, m)] : []), ...(tag ? [text(xs[0] - 44, 398, tag)] : [])];
};

test('电缆芯线进框：每根电缆一个设备，每芯一个端口，芯号做端口名，YG 是 PE；两根电缆进同一方框各出一个；虚线芯线也认', async () => {
  const r = await tracePdf(['0.5 w', ...cable(100, 100, ['1', '2', 'YG'], {tag: '6W4', dashed: true}),
    `400 300 260 60 re S`, ...cable(400, 0, ['1', '2'], {tag: '6W5', at: 420}).slice(1), ...cable(400, 0, ['1', '2', '3', '4', 'GN/YE'], {tag: '6W6', at: 520}).slice(1)].join('\n'));
  assert.deepEqual(brief(r, FIELD), [
    ['fieldSignal3', '6W4外部接口', '1=芯1 2=芯2 3=PE', ''],
    ['fieldSignal2', '6W5外部接口', '1=芯1 2=芯2', ''],
    ['fieldCable5', '6W6外部接口', '1=芯1 2=芯2 3=芯3 4=芯4 5=PE', ''],
  ]);
  // 端口在芯线进框处（235 = 595 − 360）；两根电缆的设备共用一个方框。
  assert.deepEqual(mine(r, FIELD).find(d => d.tag === '6W4外部接口').ports.map(p => [p.x, p.y]), [[120, 235], [140, 235], [160, 235]]);
  assert.deepEqual(mine(r, FIELD).filter(d => /^6W[56]/.test(d.tag)).map(d => d.box.w), [260, 260]);
  matchSnapshot(SNAP, '电缆芯线进框', digest(r, FIELD));
});

test('电缆芯线进框近似反例：标记线旁没有 W 位号、芯线上没有斜杠，仍按普通方框接口认', async () => {
  const r = await tracePdf(['0.5 w', ...cable(100, 100, ['1', '2', 'YG'], {tag: '6K4'}), ...cable(400, 100, ['1', '2', 'YG'], {tag: '6W7', slash: false})].join('\n'));
  assert.deepEqual(brief(r, FIELD).map(([type, tag]) => [type, tag]), [['fieldSignal3', '方框接口（临时）'], ['fieldSignal3', '方框接口（临时）']]);
});

// 接近开关：方框 (x, 300) 30×15，上边两根引线（左 1、右 4），下边两根（左 2、右 3），框里一道斜线是开关触点。
// swap 时 + 和 − 印反。
const sensor = (x, {tag = '', swap = false} = {}) => [`${x} 300 30 15 re S`, line(x + 8, 303, x + 22, 312),
  line(x + 8, 315, x + 8, 340), line(x + 22, 315, x + 22, 340), line(x + 8, 300, x + 8, 270), line(x + 22, 300, x + 22, 270),
  text(x + 1.5, 309, swap ? '-' : '+'), text(x + 25, 309, swap ? '+' : '-'),
  text(x + 10, 318, '1'), text(x + 24, 318, '4'), text(x + 10, 290, '2'), text(x + 24, 290, '3'), ...(tag ? [text(x + 34, 305, tag)] : [])];

test('双信号接近开关：小方框里印 + −、画着触点，四根引线印 1–4，+ 挨着 1、− 挨着 4；没有 B 位号的临时命名', async () => {
  const r = await tracePdf(['0.5 w', ...sensor(100, {tag: '8B2'}), ...sensor(300)].join('\n'));
  assert.deepEqual(brief(r, /^proximity4Boundary$/), [
    ['proximity4Boundary', '8B2', '1=1 + 4=4 − 2=2 信号1 3=3 信号2', ''],
    ['proximity4Boundary', '接近开关（临时）', '1=1 + 4=4 − 2=2 信号1 3=3 信号2', ''],
  ]);
  // 端口在引线和方框边的交点（280 = 595 − 315，295 = 595 − 300）。
  assert.deepEqual(mine(r, /^proximity4Boundary$/).find(d => d.tag === '8B2').ports.map(p => [p.id, p.x, p.y]), [['1', 108, 280], ['4', 122, 280], ['2', 108, 295], ['3', 122, 295]]);
  // 带 B 位号的方框也会先被读成行程开关，读成接近开关后不再另出那个开关。
  assert.deepEqual(r.devices.filter(d => d.generic).map(d => d.type), ['proximity4Boundary', 'proximity4Boundary']);
  matchSnapshot(SNAP, '接近开关', digest(r, /^proximity4Boundary$/));
});

test('接近开关近似反例：+ − 印反的不认', async () => {
  const r = await tracePdf(['0.5 w', ...sensor(100, {tag: '8B3', swap: true})].join('\n'));
  assert.deepEqual(brief(r, /^proximity4Boundary$/), []);
});

// 端子名匹配：方框 (x, 300) 160×60，上边四根引线 A1、S1、13、21，下边四根 A2、S2、14、22，端子名印在框里引线旁。
// 13/14、21/22 两根引线穿进框里画成触点。names 可以改掉某个端子名。
const relayBox = (x, {tag = '', names = ['A1', 'S1', '13', '21', 'A2', 'S2', '14', '22'], no22 = false} = {}) => {
  const xs = [15, 55, 95, 135].map(d => x + d);
  return [`${x} 300 160 60 re S`, ...xs.flatMap((cx, i) => [line(cx, 400, cx, 360), ...(no22 && i === 3 ? [] : [line(cx, 300, cx, 260)])]),
    line(xs[2], 360, xs[2], 342), line(xs[2], 300, xs[2], 318), line(xs[2], 318, xs[2] + 8, 340),
    line(xs[3], 360, xs[3], 342), line(xs[3], 300, xs[3], 318), line(xs[3] - 2, 342, xs[3] + 6, 316),
    ...xs.flatMap((cx, i) => [text(cx + 2, 352, names[i]), ...(no22 && i === 3 ? [] : [text(cx + 2, 303, names[i + 4])])]), ...(tag ? [text(x, 364, tag)] : [])];
};
// 六根引线印 1A 1B 2A 2B 3A 3B：这组端子名有好几个类型（端子排、插头…）都对得上，不知道是哪个。
const stripBox = x => [`${x} 300 100 40 re S`, ...['1A', '1B', '2A', '2B', '3A', '3B'].flatMap((n, i) => [line(x + 10 + 15 * i, 380, x + 10 + 15 * i, 340), text(x + 12 + 15 * i, 332, n, 5)]),
  line(x + 20, 304, x + 60, 330), text(x, 344, '3X6')];

test('端子名正好是一个仿真类型的全部端子：按这个类型认，框里画的触点不另出元件', async () => {
  const r = await tracePdf(['0.5 w', ...relayBox(100, {tag: '3KS5'})].join('\n'));
  assert.deepEqual(brief(r, /^overspeedRelay$/), [['overspeedRelay', '3KS5', 'A1=A1 A2=A2 S1=S1 S2=S2 13=13 14=14 21=21 22=22', '']]);
  // 端口在引线进框处：上边 235 = 595 − 360，下边 295 = 595 − 300。
  assert.deepEqual(mine(r, /^overspeedRelay$/)[0].ports.map(p => [p.id, p.x, p.y]),
    [['A1', 115, 235], ['A2', 115, 295], ['S1', 155, 235], ['S2', 155, 295], ['13', 195, 235], ['14', 195, 295], ['21', 235, 235], ['22', 235, 295]]);
  assert.deepEqual(r.devices.filter(d => d.generic && d.type !== 'overspeedRelay').map(d => d.type), []);
  matchSnapshot(SNAP, '端子名匹配', digest(r, /^overspeedRelay$/));
});

test('端子名匹配近似反例：有一个端子名对不上、少一个端子、端子名对得上好几个类型，都不按类型认', async () => {
  const r = await tracePdf(['0.5 w', ...relayBox(100, {tag: '3KS6', names: ['A1', 'S1', '13', '21', 'A2', 'S3', '14', '22']}), ...relayBox(400, {tag: '3KS7', no22: true}),
    ...stripBox(650)].join('\n'));
  assert.deepEqual(r.devices.filter(d => d.generic && d.evidence.some(e => e.feature === 'generic_box_terminal_names_match_type')).map(d => d.type), []);
});

// 维护面板：外框 (x, 300) 80×30，框里一个插座小框；三个插座半圆圆顶在 y=312、向下张开，导线从 350 穿过框顶止于圆顶，
// 旁印 L、N、PE；独立接口是框里右侧的小方框 (x+52, 310) 18×12，一根引线从 350 接进去。
// frame、data 为 false 时不画外框或独立接口引线；twoData 时独立接口小框里接进两根引线。
const outlet = (cx, label) => [`${cx - 4.5} 307.5 m ${cx - 4.5} 310 ${cx - 2.5} 312 ${cx} 312 c ${cx + 2.5} 312 ${cx + 4.5} 310 ${cx + 4.5} 307.5 c S`,
  line(cx, 350, cx, 312), text(cx + 2, 315, label, 5)];
const panel = (x, {tag = '', frame = true, data = true, twoData = false} = {}) => [
  ...(frame ? [`${x} 300 80 30 re S`, `${x + 3} 305 42 13 re S`] : []), ...outlet(x + 10, 'L'), ...outlet(x + 24, 'N'), ...outlet(x + 38, 'PE'),
  ...(data ? [`${x + 52} 310 18 12 re S`, line(x + 60, 350, x + 60, 318)] : []), ...(twoData ? [line(x + 66, 350, x + 66, 318)] : []),
  ...(tag ? [text(x - 18, 320, tag)] : [])];

test('维护面板：框里印 L、N、PE 的三个插座加一个独立接口，端口在引线进框处', async () => {
  const r = await tracePdf(['0.5 w', ...panel(300, {tag: '5X9'})].join('\n'));
  assert.deepEqual(brief(r, /^maintenancePanel$/), [['maintenancePanel', '5X9', 'L=L N=N PE=PE DATA=独立接口', '']]);
  // 265 = 595 − 330（框顶）。
  assert.deepEqual(mine(r, /^maintenancePanel$/)[0].ports.map(p => [p.id, p.x, p.y]), [['L', 310, 265], ['N', 324, 265], ['PE', 338, 265], ['DATA', 360, 265]]);
  matchSnapshot(SNAP, '维护面板', digest(r, /^maintenancePanel$/));
});

test('维护面板近似反例：只有三个插座半圆、有外框但没有独立接口引线、独立接口接进两根引线，都不认', async () => {
  const r = await tracePdf(['0.5 w', ...panel(100, {tag: '5X7', frame: false, data: false}), ...panel(300, {tag: '5X8', data: false}),
    ...panel(500, {tag: '5X6', twoData: true})].join('\n'));
  assert.deepEqual(brief(r, /^(maintenancePanel|powerInterface5)$/), []);
});
