// 通用符号识别（docs/generic-symbols.js 及 generic-recognition.js 的位号规则）：
// 每种符号一页手写矢量 PDF，一条 +24V→0V 支路，符号画在导线断口里。每种符号一个正例和至少一个近似反例。
// PDF 坐标原点在左下角；文字高 6，即识别器里的 H≈6。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tracePdf, text} from './helpers/pdf.mjs';
import {matchSnapshot} from './helpers/snapshot.mjs';

const SNAP = 'recognition-symbols';
const page = (symbol, {top = 330, bottom = 300, x = 300} = {}) => ['0.5 w',
  '200 450 m 600 450 l S', '200 150 m 600 150 l S', text(205, 455, '+24V'), text(205, 140, '0V'),
  `${x} 450 m ${x} ${top} l S`, `${x} ${bottom} m ${x} 150 l S`, ...symbol].join('\n');
const brief = r => r.devices.map(d => [d.type, d.tag, (d.ports || []).map(p => p.id).join('/')]);
const only = async (content, opts) => brief(await tracePdf(page(content, opts)));
const digest = r => r.devices.map(d => ({type: d.type, tag: d.tag, box: d.box, ports: d.ports.map(p => ({id: p.id, label: p.label, x: p.x, y: p.y})),
  evidence: d.evidence, ...(d.polarized ? {polarized: true} : {}), ...(d.delayModeUnknown ? {delayModeUnknown: true} : {})}));

// 触点刀片（断口 360→335），与 recognition-pdf 里的写法一致。
const contact = {top: 360, bottom: 335};
const NO = (tag, extra = []) => ['300 360 m 292 337 l S', text(303, 362, '13'), text(303, 330, '14'), text(266, 345, tag), ...extra];
const NC = (tag, extra = []) => ['300 335 m 308 360 l S', '300 360 m 310 360 l S', text(303, 362, '21'), text(303, 330, '22'), text(266, 345, tag), ...extra];
// 线圈方框（断口 270→250）。
const coilAt = {top: 270, bottom: 250};
const coil = (tag, extra = []) => ['290 250 m 310 250 l 310 270 l 290 270 l h S', text(266, 258, tag), text(312, 272, 'A1'), text(312, 244, 'A2'), ...extra];

test('二极管：三角形顶点抵住横杠，阳极在三角形底边一侧', async () => {
  const tri = ['294 330 m 306 330 l 300 306 l h S', '294 306 m 306 306 l S', text(312, 316, '-V1')];
  const r = await tracePdf(page(tri, {top: 330, bottom: 306}));
  assert.deepEqual(brief(r), [['diode', '-V1', 'A/K']]);
  const [a, k] = r.devices[0].ports;
  assert.ok(a.y < k.y, '阳极在上（PDF 里 y=330 一端），阴极在横杠一端');
  matchSnapshot(SNAP, '二极管', digest(r));
  // 实心三角形、朝上：阴极在上。
  const up = ['294 306 m 306 306 l 300 330 l h f', '294 330 m 306 330 l S', text(312, 316, '-V2')];
  assert.deepEqual(await only(up, {top: 330, bottom: 306}), [['diode', '-V2', 'K/A']]);
  // 位号是 H：发光二极管指示，按指示灯处理。
  assert.deepEqual(await only([...tri.slice(0, 2), text(312, 316, '-H5')], {top: 330, bottom: 306}), [['lamp', '-H5', '1/2']]);
});

test('二极管近似反例：只有三角形没有横杠，不认成二极管', async () => {
  const types = (await only(['294 330 m 306 330 l 300 306 l h S', text(312, 316, '-V1')], {top: 330, bottom: 306})).map(d => d[0]);
  assert.ok(!types.includes('diode'), String(types));
});

test('电阻：IEC 方框（位号 R）和锯齿线；E 方框仍是加热器', async () => {
  const box = ['294 300 m 306 300 l 306 330 l 294 330 l h S', text(310, 312, '-R2')];
  assert.deepEqual(await only(box), [['resistor', '-R2', '1/2']]);
  assert.deepEqual(await only(['294 300 m 306 300 l 306 330 l 294 330 l h S', text(310, 312, '-E1')]), [['heater', '-E1', '1/2']]);
  const zig = ['300 340 m 305 335 l 295 325 l 305 315 l 295 305 l 300 300 l S', text(310, 318, '-R1')];
  const r = await tracePdf(page(zig, {top: 340, bottom: 300}));
  assert.deepEqual(brief(r), [['resistor', '-R1', '1/2']]);
  matchSnapshot(SNAP, '锯齿电阻', digest(r));
});

test('电阻近似反例：只有两笔的 V 形，或位号是 K 的锯齿线，都不认成电阻', async () => {
  assert.ok(!(await only(['300 340 m 306 320 l 300 300 l S', text(310, 318, '-R1')], {top: 340, bottom: 300})).some(d => d[0] === 'resistor'));
  assert.ok(!(await only(['300 340 m 305 335 l 295 325 l 305 315 l 295 305 l 300 300 l S', text(310, 318, '-K7')], {top: 340, bottom: 300})).some(d => d[0] === 'resistor'));
});

const hump = y => `300 ${y} m 306 ${y} 306 ${y - 10} 300 ${y - 10} c S`;
test('电感：沿导线连续四个半圆弧', async () => {
  const r = await tracePdf(page([hump(340), hump(330), hump(320), hump(310), text(312, 318, '-L1')], {top: 340, bottom: 300}));
  assert.deepEqual(brief(r), [['reactor', '-L1', '1/2']]);
  matchSnapshot(SNAP, '电感', digest(r));
});

test('电感近似反例：只有两个弧，不认成电感', async () => {
  assert.deepEqual(await only([hump(340), hump(330), text(312, 318, '-L1')], {top: 340, bottom: 320}), []);
});

const plates = (top, bottom, lenTop = 16, lenBottom = 16) => [`${300 - lenTop / 2} ${top} m ${300 + lenTop / 2} ${top} l S`, `${300 - lenBottom / 2} ${bottom} m ${300 + lenBottom / 2} ${bottom} l S`];
test('电容：导线止于两块等长平行极板；弧形极板或 + 号为有极性电容', async () => {
  const r = await tracePdf(page([...plates(318, 312), text(312, 313, '-C1')], {top: 318, bottom: 312}));
  assert.deepEqual(brief(r), [['capacitor', '-C1', '1/2']]);
  assert.ok(!r.devices[0].polarized);
  matchSnapshot(SNAP, '电容', digest(r));
  const pol = await tracePdf(page([plates(318, 312)[0], '292 312 m 296 309 304 309 308 312 c S', text(312, 313, '-C2'), text(290, 322, '+')], {top: 318, bottom: 312}));
  assert.deepEqual(brief(pol), [['capacitor', '-C2', '1/2']]);
  assert.ok(pol.devices[0].polarized);
});

test('电容近似反例：长短极板（电池）、带侧边的方框、没有 C 位号，都不认成电容', async () => {
  assert.deepEqual(await only([...plates(318, 312, 18, 6), text(312, 313, '-C3')], {top: 318, bottom: 312}), []);
  const boxed = ['292 312 m 292 318 l S', '308 312 m 308 318 l S'];
  assert.ok(!(await only([...plates(318, 312), ...boxed, text(312, 313, '-C4')], {top: 318, bottom: 312})).some(d => d[0] === 'capacitor'));
  assert.deepEqual(await only([...plates(318, 312), text(312, 313, '-K4')], {top: 318, bottom: 312}), []);
});

test('延时线圈：侧边带叉方框为通电延时，实心方框为断电延时，KT 位号无标记时按通电延时并注明待确认', async () => {
  const cross = ['278 250 m 290 250 l 290 270 l 278 270 l h S', '278 250 m 290 270 l S', '278 270 m 290 250 l S'];
  assert.deepEqual(await only(coil('-K3', cross), coilAt), [['timerON', '-K3', 'A1/A2']]);
  assert.deepEqual(await only(coil('-K4', ['278 250 m 290 250 l 290 270 l 278 270 l h f']), coilAt), [['timerOFF', '-K4', 'A1/A2']]);
  const kt = await tracePdf(page(coil('-KT1'), coilAt));
  assert.deepEqual(brief(kt), [['timerON', '-KT1', 'A1/A2']]);
  assert.ok(kt.devices[0].delayModeUnknown);
  matchSnapshot(SNAP, 'KT 线圈', digest(kt));
});

test('延时线圈近似反例：侧边空方框不算延时标记，普通 K 线圈保持 coil', async () => {
  assert.deepEqual(await only(coil('-K5', ['278 250 m 290 250 l 290 270 l 278 270 l h S']), coilAt), [['coil', '-K5', 'A1/A2']]);
  assert.deepEqual(await only(coil('-KA1'), coilAt), [['coil', '-KA1', 'A1/A2']]);
});

test('开关触点按位号分类：按钮、保持开关、行程/压力/液位、温度开关、IEC B 类传感触点', async () => {
  const cases = [
    [NO('-SB1'), 'buttonNO', '13/14'], [NO('-SA1'), 'switch', '1/2'], [NO('-SQ1'), 'limitNO', '13/14'], [NC('-SP2'), 'limitNC', '21/22'],
    [NC('-SL1'), 'limitNC', '21/22'], [NO('-BG1'), 'limitNO', '13/14'], [NO('-ST1'), 'thermostatNO', '1/2'], [NC('-BT2'), 'thermostatNC', '1/2'],
    [NO('-S4'), 'buttonNO', '13/14'],
  ];
  for (const [symbol, type, ports] of cases) {
    const got = await only(symbol, contact);
    assert.deepEqual(got.map(d => [d[0], d[2]]), [[type, ports]], symbol.at(-1));
  }
});

test('急停：SE 位号或旁注 EMERGENCY / 急停 的常闭按钮为急停；常开为急停辅助触点', async () => {
  assert.deepEqual(await only(NC('-SE1'), contact), [['estop', '-SE1', '11/12']]);
  assert.deepEqual(await only(NC('-SB2', [text(250, 372, 'EMERGENCY STOP')]), contact), [['estop', '-SB2', '11/12']]);
  assert.deepEqual(await only(NO('-SB3', [text(250, 372, 'E-STOP')]), contact), [['estopAuxNO', '-SB3', '3/4']]);
});

test('急停近似反例：远处的急停字样不影响普通按钮；行程开关旁的急停字样也不改它', async () => {
  assert.deepEqual(await only(NC('-SB2', [text(450, 420, 'EMERGENCY STOP')]), contact), [['buttonNC', '-SB2', '21/22']]);
  assert.deepEqual(await only(NC('-SQ2', [text(250, 372, 'EMERGENCY STOP')]), contact), [['limitNC', '-SQ2', '21/22']]);
});

test('两字母国标位号：YV 电磁阀、HL 指示灯、HA 蜂鸣器、FU 熔断器方框都能认出', async () => {
  assert.deepEqual(await only(coil('-YV1'), coilAt), [['solenoid', '-YV1', 'A1/A2']]);
  const box = tag => ['290 250 m 310 250 l 310 270 l 290 270 l h S', text(266, 258, tag)];
  assert.deepEqual(await only(box('-HL1'), coilAt), [['lamp', '-HL1', '1/2']]);
  assert.deepEqual(await only(box('-HA1'), coilAt), [['buzzer', '-HA1', '1/2']]);
  assert.deepEqual(await only(box('-FU1'), coilAt), [['fuse', '-FU1', '1/2']]);
});
