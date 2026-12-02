// 防雷器（浪涌保护器）和微动开关：
// 1. 防雷器：F 位号的外壳（实线或虚线）里画着压敏电阻（方框被一条斜线穿过，斜线两头伸出方框）或放电管（圆圈里有电极），
//    外壳上的引线按旁边的标记定类型：L1/L2/L3 三相，L 和 N 单相，+ 和 - 直流，两边印着相同编号的是信号防雷器（印 LINE 的一边进线）。
//    PE 是接地端，11/12/14 是遥信转换触点；图上没画的端子隐藏。同页同位号的 11/12/14 转换触点是它的状态触点。
// 2. 微动开关：单个触点，固定端引线上画着 ×，刀片没碰到固定端的横杠，位号不是保护器件（Q/F）。
// 近似反例：导线里的熔断器、外壳里只有普通方框或对角线不出框的方框、K 位号的外壳、没有防雷器时的 F 转换触点；
// Q 位号带 × 的断路器、刀片压过横杠的触点、没有 × 的触点、× 画在离触点很远的引线上。
// 位号、标记都是编的，不取自任何实际图纸。PDF 坐标原点在左下角；端子字高 6，即 H≈6。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tracePdf, text} from './helpers/pdf.mjs';
import {matchSnapshot} from './helpers/snapshot.mjs';

const SNAP = 'recognition-surge-micro';
const SURGE = /^(?:spd|signalSPD)/;
const brief = (r, re) => r.devices.filter(d => re.test(d.type)).map(d => [d.type, d.tag, d.ports.map(p => p.id + '=' + p.label).join(' '), (d.hiddenPorts || []).join(',')])
  .sort((a, b) => a[1].localeCompare(b[1]) || a[0].localeCompare(b[0]));
const digest = (r, re) => r.devices.filter(d => re.test(d.type)).map(d => ({type: d.type, tag: d.tag, box: d.box, ports: d.ports.map(p => ({id: p.id, label: p.label, x: p.x, y: p.y})), hiddenPorts: d.hiddenPorts, evidence: d.evidence}))
  .sort((a, b) => a.tag.localeCompare(b.tag) || a.type.localeCompare(b.type));

const rect = (x, y, w, h) => `${x} ${y} m ${x + w} ${y} l ${x + w} ${y + h} l ${x} ${y + h} l h S`;
// 虚线外框：一段段 3 长、间隔 1.5 的短实线。
const dashed = (x, y, w, h) => {
  const seg = (x0, y0, x1, y1) => { const L = Math.hypot(x1 - x0, y1 - y0), out = [];
    for (let s = 0; s < L; s += 4.5) { const e = Math.min(L, s + 3), f = t => [x0 + (x1 - x0) * t / L, y0 + (y1 - y0) * t / L];
      out.push(`${f(s).join(' ')} m ${f(e).join(' ')} l S`); }
    return out; };
  return [...seg(x, y, x + w, y), ...seg(x + w, y, x + w, y + h), ...seg(x + w, y + h, x, y + h), ...seg(x, y + h, x, y)];
};
// 压敏电阻：6 × 14 的方框，斜线从左下框外穿到右上框外。through=false 时斜线只连方框对角。
const varistor = (cx, cy, {through = true} = {}) => [rect(cx - 3, cy - 7, 6, 14),
  through ? `${cx - 6} ${cy - 9} m ${cx + 6} ${cy + 9} l S` : `${cx - 3} ${cy - 7} m ${cx + 3} ${cy + 7} l S`];
// 放电管：半径 5 的圆，里面两根相对的电极。
const gdt = (cx, cy, r = 5) => { const k = 0.5523 * r;
  return [`${cx + r} ${cy} m ${cx + r} ${cy + k} ${cx + k} ${cy + r} ${cx} ${cy + r} c ${cx - k} ${cy + r} ${cx - r} ${cy + k} ${cx - r} ${cy} c ` +
    `${cx - r} ${cy - k} ${cx - k} ${cy - r} ${cx} ${cy - r} c ${cx + k} ${cy - r} ${cx + r} ${cy - k} ${cx + r} ${cy} c S`,
    `${cx - 4.5} ${cy} m ${cx - 1.5} ${cy} l S`, `${cx + 1.5} ${cy} m ${cx + 4.5} ${cy} l S`]; };
// 外框（左下角 x, y，高 60）上的引线：top / bottom 是 [横坐标, 标记]，引线伸出框外 20。
const leads = (y, h, top, bottom) => [...top.flatMap(([x, t]) => [`${x} ${y + h} m ${x} ${y + h + 20} l S`, text(x + 1, y + h + 4, t)]),
  ...bottom.flatMap(([x, t]) => [`${x} ${y} m ${x} ${y - 20} l S`, text(x + 1, y - 10, t)])];
// 竖向转换触点（公共端在下），与保护器件辅助触点的测试同一画法。
const changeover = (x, tag) => [
  `${x} 150 m ${x} 300 l S`, `${x} 300 m ${x - 6} 318 l S`, `${x} 320 m ${x} 450 l S`,
  `${x - 3} 320 m ${x - 16} 320 l S`, `${x - 16} 320 m ${x - 16} 400 l S`, `${x - 16} 400 m ${x - 60} 400 l S`,
  text(x + 2, 294, '11'), text(x + 2, 322, '14'), text(x - 24, 322, '12'), text(x - 42, 305, tag)];

test('防雷器：单相、三相、直流、信号四种按引线标记定类型，没画的端子隐藏；同位号转换触点是它的状态触点', async () => {
  const r = await tracePdf(['0.5 w',
    // 单相：虚线外框、一个压敏电阻，L/N 进线，一根 PE。
    ...dashed(100, 300, 60, 60), ...varistor(115, 327), ...leads(300, 60, [[115, 'L'], [145, 'N']], [[130, 'PE']]), text(165, 350, '-F11'),
    // 三相：实线外框、三个压敏电阻加一个放电管，L1/L2/L3/N，PE；11/12/14 只是框里接到底边的短线，编号印在框里。
    rect(250, 300, 120, 60), ...varistor(270, 327), ...varistor(300, 327), ...varistor(330, 327), ...gdt(355, 330),
    ...leads(300, 60, [[270, 'L1'], [300, 'L2'], [330, 'L3'], [355, 'N']], [[355, 'PE']]),
    ...[[258, '11'], [274, '12'], [290, '14']].flatMap(([x, t]) => [`${x} 300 m ${x} 308 l S`, text(x + 1, 310, t)]), text(375, 350, '-F12'),
    // 直流：+、(+)、-、(-)，右上角 14/11/12，PE。
    rect(450, 300, 110, 60), ...varistor(465, 327), ...varistor(495, 327),
    ...leads(300, 60, [[460, '+'], [470, '(+)'], [490, '-'], [500, '(-)'], [516, '14'], [532, '11'], [548, '12']], [[480, 'PE']]), text(565, 350, '-F13'),
    // 信号：虚线外框、放电管，上下两边都是 1、2，下边印 LINE。
    ...dashed(600, 300, 50, 60), ...gdt(625, 330), ...leads(300, 60, [[610, '1'], [640, '2']], [[610, '1'], [640, '2']]),
    text(615, 304, 'LINE', 4), text(612, 352, 'EQUIP', 4), text(655, 350, '-F14'),
    // 别处画着的 -F11 遥信转换触点。
    ...changeover(760, '-F11')].join('\n'), {height: 595});
  assert.deepEqual(brief(r, /^(?:spd|signalSPD)/), [
    ['spdACSingle', '-F11', 'L=L N=N PE1=PE', 'PE2,11,12,14'],
    ['spdAuxChangeover', '-F11', '11=11 12=12 14=14', ''],
    ['spdACThree', '-F12', 'L1=L1 L2=L2 L3=L3 N=N PE1=PE 11=11 12=12 14=14', 'PE2'],
    ['spdDCFeedStatus', '-F13', 'P=+ PO=(+) M=- MO=(-) PE=PE 14=14 11=11 12=12', ''],
    ['signalSPD', '-F14', 'IN1=1 OUT1=1 IN2=2 OUT2=2', 'PE'],
  ]);
  // 端子在外框边上；信号防雷器印 LINE 的下边是进线。
  for (const d of r.devices.filter(d => SURGE.test(d.type) && d.type !== 'spdAuxChangeover'))
    assert.ok(d.ports.every(p => [d.box.y, d.box.y + d.box.h].some(y => Math.abs(p.y - y) < 0.6) || [d.box.x, d.box.x + d.box.w].some(x => Math.abs(p.x - x) < 0.6)), d.tag);
  const sig = r.devices.find(d => d.type === 'signalSPD');
  assert.ok(sig.ports.find(p => p.id === 'IN1').y > sig.ports.find(p => p.id === 'OUT1').y);
  // 外框里的支路不再被当成熔断器。
  assert.ok(!r.devices.some(d => d.type === 'fuse'), r.devices.map(d => d.type + ':' + d.tag).join(' '));
  matchSnapshot(SNAP, '防雷器', digest(r, SURGE));
});

test('防雷器近似反例：熔断器、外框里的普通方框、对角线不出框、K 位号外框、没有防雷器的 F 转换触点', async () => {
  const r = await tracePdf(['0.5 w',
    // 导线里的熔断器：方框中间一条顺着导线的熔丝线。
    '100 500 m 100 430 l S', '96.5 430 m 103.5 430 l 103.5 409 l 96.5 409 l h S', '100 430 m 100 409 l S', '100 409 m 100 340 l S', text(106, 418, '-F21'),
    // 外框里只有一个普通方框。
    rect(200, 300, 60, 60), rect(227, 320, 6, 14), ...leads(300, 60, [[215, 'L'], [245, 'N']], [[230, 'PE']]), text(265, 350, '-F22'),
    // 方框里的斜线只连对角，不伸出框外。
    rect(320, 300, 60, 60), ...varistor(350, 327, {through: false}), ...leads(300, 60, [[335, 'L'], [365, 'N']], [[350, 'PE']]), text(385, 350, '-F23'),
    // 压敏电阻画法对，但位号是 K。
    rect(440, 300, 60, 60), ...varistor(470, 327), ...leads(300, 60, [[455, 'L'], [485, 'N']], [[470, 'PE']]), text(505, 350, '-K24'),
    // 没有同位号防雷器的 F 转换触点：照旧是保护器件的辅助触点。
    ...changeover(700, '-F25')].join('\n'), {height: 595});
  assert.deepEqual(brief(r, SURGE), []);
  const types = r.devices.map(d => d.type + ':' + d.tag);
  assert.ok(types.includes('fuse:-F21'), types.join(' '));
  assert.ok(types.includes('breakerAuxChangeover:-F25'), types.join(' '));
});

// 竖向单触点，固定端在上：上引线到 480 止，横杠 x±3；刀片从 466 的支点斜到横杠左下方。
// cross：× 的中心离上引线末端的距离（null 不画）；closed：刀片压过横杠；plugs：两端引线在插头处断开 6 再接着走。
const contact = (x, tag, {cross = 3.6, closed = false, plugs = false, caption = ''} = {}) => [
  ...(plugs ? [`${x} 540 m ${x} 501 l S`, `${x} 495 m ${x} 480 l S`, `${x} 466 m ${x} 451 l S`, `${x} 445 m ${x} 420 l S`]
    : [`${x} 530 m ${x} 480 l S`, `${x} 466 m ${x} 430 l S`]),
  `${x - 3} 480 m ${x + 3} 480 l S`,
  closed ? `${x} 466 m ${x - 2.5} 482 l S` : `${x} 466 m ${x - 5} 479.2 l S`,
  ...(cross === null ? [] : [-1, 1].flatMap(s => [`${x} ${480 + cross} m ${x + 2.8 * s} ${480 + cross + 2.8} l S`, `${x} ${480 + cross} m ${x + 2.8 * s} ${480 + cross - 2.8} l S`])),
  text(x + 2, 476, '1'), text(x + 2, 462, '2'), text(x - 30, 470, tag), ...(caption ? [text(x - 30, 405, caption)] : [])];

test('微动开关：固定端画 × 的单触点认成微动开关；引线被插头断开也照认；液位旁注下认成液位开关', async () => {
  const r = await tracePdf(['0.5 w', ...contact(100, '-S31'), ...contact(250, '-B32', {plugs: true}), ...contact(400, '-S35', {caption: 'OIL LEVEL LOW'})].join('\n'), {height: 595});
  assert.deepEqual(brief(r, /microswitch|limit|button|contact/), [
    ['microswitch', '-B32', '1=1 2=2', ''],
    ['microswitch', '-S31', '1=1 2=2', ''],
    ['limitNO', '-S35', '13=1 14=2', ''],
  ]);
  matchSnapshot(SNAP, '微动开关', digest(r, /microswitch|limit/));
});

test('微动开关近似反例：Q 位号带 × 的是断路器，刀片压过横杠、没有 ×、× 离触点太远的都不是微动开关', async () => {
  const r = await tracePdf(['0.5 w', ...contact(100, '-Q33'), ...contact(250, '-S34', {closed: true}), ...contact(400, '-S36', {cross: null}),
    ...contact(550, '-S37', {cross: 20})].join('\n'), {height: 595});
  const types = r.devices.map(d => d.type + ':' + d.tag);
  assert.ok(!r.devices.some(d => d.type === 'microswitch'), types.join(' '));
  assert.ok(types.includes('thermalBreaker1:-Q33'), types.join(' '));
  // 刀片压过横杠的、没有 × 的、× 离得远的都照旧按常闭按钮读。
  for (const tag of ['-S34', '-S36', '-S37']) assert.ok(types.includes('buttonNC:' + tag), tag + ' ' + types.join(' '));
});
