// 接地符号、未接线的 PE 端子、按阻值认的电阻和总线终端电阻、三相五线插座，以及框里带端子表的设备方框：
// 1. 接地符号：三道居中横线、一道比一道短，引线接在最长一道的中点（IEC 60417-5017）。旁边印 PE 时位号是 PE，
//    没印时是“接地（临时）”。横线拆成从中点向两边画的两半也认。端口在引线和最长横线的交点。
// 2. 未接线 PE 端子：旁边印 PE、没有任何导线接入的端子圆。
// 3. 电阻：导线断口里的空方框没有位号，但旁边印着阻值（120R、4k7、4.7kΩ）；阻值不会被当成位号（4R7 和 3R2 这样的数字前缀位号分不开，仍按位号读）；印 120 Ω 的是 CAN / RS-485 总线终端电阻。
// 4. 三相五线插座：五个并排的插座半圆，导线止于圆顶、圆里和圆后什么也没有，按印的 L1、L2、L3、N、PE 认成三相五线设备接口。
// 5. 设备方框里画着端子表（一排格子，上面印针号、下面印信号名）时，表格线不算框里的元件；端口标签带上信号名。
// 近似反例：只有两道横线、三道一样长、中间一道太短、有导线横穿、引线不在中点；没印 PE 的圆、接了导线的 PE 圆；
// 印电流（2A）的空方框；四个或六个插座、圆里插着针的插座、标记不对的插座；框里画对角线的方框。
// 位号、标记都是编的，不取自任何实际图纸。PDF 坐标原点在左下角；端子字高 6，即 H≈6。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tracePdf, text} from './helpers/pdf.mjs';
import {matchSnapshot} from './helpers/snapshot.mjs';

const SNAP = 'recognition-interfaces';
// 只看通用规则的结果：老识别器也会认一部分画得规整的接地符号，这里测的是通用规则自己。
const mine = (r, re) => r.devices.filter(d => d.generic && re.test(d.type));
const brief = (r, re) => mine(r, re).map(d => [d.type, d.tag, d.ports.map(p => p.id + '=' + p.label).join(' '), (d.hiddenPorts || []).join(',')])
  .sort((a, b) => a[1].localeCompare(b[1]) || a[0].localeCompare(b[0]) || a[2].localeCompare(b[2]));
const digest = (r, re) => mine(r, re).map(d => ({type: d.type, tag: d.tag, box: d.box, ports: d.ports.map(p => ({id: p.id, label: p.label, x: p.x, y: p.y})),
  hiddenPorts: d.hiddenPorts, resistance: d.resistance, evidence: d.evidence.map(e => e.feature)}))
  .sort((a, b) => a.tag.localeCompare(b.tag) || a.type.localeCompare(b.type) || a.box.x - b.box.x || a.box.y - b.box.y);
const line = (x0, y0, x1, y1) => `${x0} ${y0} m ${x1} ${y1} l S`;
const circle = (cx, cy, r) => { const k = 0.5523 * r;
  return `${cx + r} ${cy} m ${cx + r} ${cy + k} ${cx + k} ${cy + r} ${cx} ${cy + r} c ${cx - k} ${cy + r} ${cx - r} ${cy + k} ${cx - r} ${cy} c ` +
    `${cx - r} ${cy - k} ${cx - k} ${cy - r} ${cx} ${cy - r} c ${cx + k} ${cy - r} ${cx + r} ${cy - k} ${cx + r} ${cy} c h S`; };

// 接地符号：引线从上面 (x, 400) 下来，最长横线在 y=380。widths 是三道横线的长度，split 时每道从中点向两边各画一半。
const earth = (x, {widths = [8, 4, 2], split = false, label = 'PE', stemDx = 0, cross = false} = {}) => [
  line(x + stemDx, 400, x + stemDx, 380),
  ...widths.flatMap((w, k) => { const y = 380 - 2.2 * k;
    return split ? [line(x, y, x + w / 2, y), line(x, y, x - w / 2, y)] : [line(x - w / 2, y, x + w / 2, y)]; }),
  ...(cross ? [line(x - 3, 376, x - 3, 384)] : []),
  ...(label ? [text(x + 6, 380, label)] : [])];

test('接地符号：横线拆成两半画的接地符号，三道依次变短、引线接在最长一道中点；印 PE 的叫 PE，没印的是临时名', async () => {
  const r = await tracePdf(['0.5 w', ...earth(100, {split: true}), ...earth(200, {split: true, label: ''})].join('\n'), {height: 595});
  assert.deepEqual(brief(r, /^pe$/), [
    ['pe', 'PE', 'PE=PE', ''],
    ['pe', '接地（临时）', 'PE=PE', ''],
  ]);
  // 端口在引线和最长横线的交点（215 = 595 − 380）。
  assert.deepEqual(mine(r, /^pe$/).map(d => [d.ports[0].x, d.ports[0].y]).sort((a, b) => a[0] - b[0]), [[100, 215], [200, 215]]);
  matchSnapshot(SNAP, '接地符号', digest(r, /^pe$/));
});

test('接地符号近似反例：只有两道横线、三道一样长、中间一道太短、有导线横穿、引线不在中点', async () => {
  const r = await tracePdf(['0.5 w', ...earth(100, {widths: [8, 4]}), ...earth(200, {widths: [8, 8, 8]}), ...earth(300, {split: true, cross: true}),
    ...earth(400, {stemDx: 3}), ...earth(500, {widths: [8, 2, 1]})].join('\n'), {height: 595});
  assert.deepEqual(brief(r, /^pe$/), []);
});

// 端子圆：圆心 (x, 300)、半径 3；wired 时下面接一根导线。页面上另有一根不相干的导线，因为一根导线都没有的页不做识别。
const wire = line(500, 100, 600, 100);
const peCircle = (x, {label = 'PE', wired = false} = {}) => [circle(x, 300, 3), ...(label ? [text(x + 4, 306, label, 5)] : []), ...(wired ? [line(x, 297, x, 250)] : [])];
// 粗笔画的圆导出成填充圆环：外圈半径 3.2、内圈 2.7，各十六个点。
const ring = (cx, cy) => { const loop = r => Array.from({length: 16}, (_, i) => { const a = i * Math.PI / 8; return `${(cx + r * Math.cos(a)).toFixed(3)} ${(cy + r * Math.sin(a)).toFixed(3)} ${i ? 'l' : 'm'}`; }).join(' ') + ' h';
  return `${loop(3.2)} ${loop(2.7)} f*`; };

test('未接线 PE 端子：印 PE、没有导线接入的端子圆，圆画成细线或填充圆环都认', async () => {
  const r = await tracePdf(['0.5 w', wire, ...peCircle(100), ring(200, 300), text(204, 306, 'PE', 5)].join('\n'), {height: 595});
  assert.deepEqual(brief(r, /^pe$/), [
    ['pe', 'PE·未接线端子（临时）', 'PE=PE', ''],
    ['pe', 'PE·未接线端子（临时）', 'PE=PE', ''],
  ]);
  assert.ok(mine(r, /^pe$/).every(d => d.unconnectedTerminal));
  matchSnapshot(SNAP, '未接线PE端子', digest(r, /^pe$/));
});

test('未接线 PE 端子近似反例：没印 PE 的圆、接了导线的 PE 圆', async () => {
  const r = await tracePdf(['0.5 w', wire, ...peCircle(100, {label: ''}), ...peCircle(200, {wired: true})].join('\n'), {height: 595});
  assert.deepEqual(brief(r, /^pe$/).filter(d => /未接线/.test(d[1])), []);
});

// 导线断口里的空方框：竖线从 y=400 到 360 断开，方框 7×28；value 印在方框左边。
const valued = (x, value) => [line(x, 440, x, 400), `${x - 3.5} 372 7 28 re S`, line(x, 372, x, 330), text(x - 4, 412, '1', 5), text(x - 4, 362, '2', 5), text(x - 20, 384, value, 5)];

test('电阻：没有位号、旁边印阻值的方框认成电阻，印 120 Ω 的认成总线终端电阻', async () => {
  const r = await tracePdf(['0.5 w', ...valued(100, '120R'), ...valued(200, '4k7'), ...valued(300, '4R7')].join('\n'), {height: 595});
  const got = mine(r, /^(resistor|busTerminator)$/).filter(d => d.resistance !== undefined).map(d => [d.type, d.resistance, d.ports.map(p => p.id).join(',')]).sort((a, b) => a[1] - b[1]);
  assert.deepEqual(got, [['busTerminator', 120, '1,2'], ['resistor', 4700, '1,2']]);
  // 4R7 和带数字前缀的位号（3R2 = 第 3 区的 R2）写法一样，按位号读：仍是电阻，只是不记阻值。
  assert.deepEqual(brief(r, /^resistor$/).find(d => d[1] === '4R7'), ['resistor', '4R7', '1=1 2=2', '']);
  matchSnapshot(SNAP, '电阻', digest(r, /^(resistor|busTerminator)$/));
});

test('电阻近似反例：印电流（2A）的空方框不认成电阻', async () => {
  const r = await tracePdf(['0.5 w', ...valued(100, '2A')].join('\n'), {height: 595});
  assert.deepEqual(brief(r, /^(resistor|busTerminator)$/), []);
});

// 插座：圆顶在上（y=304.5），半圆向下张开，导线从上面止于圆顶。pin 时圆里插一根针、针尾接出导线。
const outlet = (x, label, {pin = false} = {}) => [
  `${x - 4.5} 300 m ${x - 4.5} 302.5 ${x - 2.5} 304.5 ${x} 304.5 c ${x + 2.5} 304.5 ${x + 4.5} 302.5 ${x + 4.5} 300 c S`,
  line(x, 340, x, 304.5), ...(pin ? [`${x - 0.6} 292 1.2 8 re f`, line(x, 292, x, 250)] : []), ...(label ? [text(x + 2, 308, label, 5)] : [])];
const row = (x0, labels, tag, opts) => [...labels.flatMap((l, k) => outlet(x0 + 14 * k, l, opts)), text(x0 - 30, 300, tag)];

test('三相五线插座：五个并排、导线止于圆顶的插座半圆，按 L1、L2、L3、N、PE 认成三相五线设备接口', async () => {
  const r = await tracePdf(['0.5 w', ...row(100, ['L1', 'L2', 'L3', 'N', 'PE'], '-U91')].join('\n'), {height: 595});
  assert.deepEqual(brief(r, /^powerInterface5$/), [['powerInterface5', '-U91', 'L1=L1 L2=L2 L3=L3 N=N PE=PE', '']]);
  // 端口在圆顶（290.5 = 595 − 304.5）。
  assert.deepEqual(mine(r, /^powerInterface5$/).find(d => d.tag === '-U91').ports.map(p => [p.id, p.x, p.y]), [['L1', 100, 290.5], ['L2', 114, 290.5], ['L3', 128, 290.5], ['N', 142, 290.5], ['PE', 156, 290.5]]);
  matchSnapshot(SNAP, '三相五线插座', digest(r, /^powerInterface5$/));
});

test('三相五线插座近似反例：四个插座、六个插座、圆里插着针、标记不对', async () => {
  const r = await tracePdf(['0.5 w', ...row(100, ['L1', 'L2', 'L3', 'N'], '-U92'), ...row(300, ['L1', 'L2', 'L3', 'N', 'PE'], '-U93', {pin: true}),
    ...row(500, ['L1', 'L2', 'L3', 'N', 'N'], '-U94'), ...row(650, ['L1', 'L2', 'L3', 'N', 'PE', 'PE'], '-U95')].join('\n'), {height: 595});
  assert.deepEqual(brief(r, /^powerInterface5$/), []);
});

// 设备方框：方框 (300, 300) 120×50，上边四根引线；框里一排端子表，上面一行印针号，下面一行印信号名。diag 时框里再画一道对角线。
const tableBox = ({diag = false} = {}) => ['0.5 w', '300 300 120 50 re S', text(296, 356, '-BT5'),
  line(310, 335, 410, 335), line(310, 320, 410, 320), line(310, 320, 310, 350), ...[335, 360, 385, 410].map(x => line(x, 320, x, 350)),
  ...[322, 347, 372, 397].flatMap((x, k) => [line(x, 390, x, 350), text(x - 2, 340, String(k + 1), 5), text(x - 5, 325, ['24V', 'GND', 'A', 'B'][k], 5)]),
  ...(diag ? [line(330, 305, 400, 318)] : [])].join('\n');

test('带端子表的设备方框：表格线不算框里的元件，端口标签带上表里的信号名', async () => {
  const r = await tracePdf(tableBox(), {height: 595});
  assert.deepEqual(brief(r, /^fieldDevice10$/), [['fieldDevice10', '-BT5', '1=1 · 24V 2=2 · GND 3=3 · A 4=4 · B', '5,6,7,8,9,10']]);
  matchSnapshot(SNAP, '端子表方框', digest(r, /^fieldDevice10$/));
});

test('带端子表的设备方框近似反例：框里还画着对角线，仍是元件不是接口', async () => {
  const r = await tracePdf(tableBox({diag: true}), {height: 595});
  assert.deepEqual(brief(r, /^fieldDevice10$/), []);
});
