// 变频器的控制端子（docs/generic-power.js 的 converterOf / textDrives）：带对角线的变频器方框和只写名字的变频器方框，
// 除了电源输入、电机输出、PE、DC±、RUN/COM/FAULT 和 11/12/14，引线还可以印控制端子名：FWD/REV（正反转）、DI1–DI8（数字输入）、
// AI1–AI3（模拟输入）、AO1/AO2（模拟输出）、+10V/+24V（给电位器和开关的电源）、GND、RA/RB/RC（故障继电器）。
// 各家叫法不同：X1–X8 读作 DI1–DI8，STF/STR 读作 FWD/REV，AVI/ACI 读作 AI1/AI2，TA/TB/TC 读作 RA/RB/RC，DCM/SD 读作 COM，
// ACM/AGND 读作 GND；端子上显示的仍是印的名字。控制端子只保留接线，不模拟启停和调速，电机输出不随运行命令带电。
// 近似反例：同一个控制端子印了两次（COM 和 DCM）、DC/DC 变换器上印控制端子名。
// 位号、端子名都是编的，不取自任何实际图纸。PDF 坐标原点在左下角；端子字高 5，H≈5。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tracePdf, text} from './helpers/pdf.mjs';
import {matchSnapshot} from './helpers/snapshot.mjs';
import {defs} from '../docs/symbols.js';

const SNAP = 'recognition-vfd-control';
const RE = /^(?:dcdc|inverter|acConverter|vfd)/;
const brief = r => r.devices.filter(d => RE.test(d.type)).map(d => [d.type, d.tag, d.ports.map(p => p.id + '=' + p.label).join(' ')]).sort((a, b) => a[1].localeCompare(b[1]));
const digest = r => r.devices.filter(d => RE.test(d.type)).map(d => ({type: d.type, tag: d.tag, ports: d.ports.map(p => ({id: p.id, label: p.label, x: p.x, y: p.y})),
  hiddenPorts: d.hiddenPorts, description: d.description})).sort((a, b) => a.tag.localeCompare(b.tag));
const line = (x0, y0, x1, y1) => `${x0} ${y0} m ${x1} ${y1} l S`;
const rect = (x, y, w, h) => `${x} ${y} m ${x + w} ${y} l ${x + w} ${y + h} l ${x} ${y + h} l h S`;
// 只写名字的方框：左下角 (bx, by)，宽 60、高 70；上边 L1/L2/L3，下边 U/V/W，右边一列控制端子，间隔 10。
const drive = (bx, by, tag, right, {name = 'VFD', top = ['L1', 'L2', 'L3'], bottom = ['U', 'V', 'W']} = {}) => [
  rect(bx, by, 60, 70), text(bx + 16, by + 32, name, 7), text(bx - 22, by + 65, tag),
  ...top.flatMap((t, k) => [line(bx + 12 + 14 * k, by + 70, bx + 12 + 14 * k, by + 100), text(bx + 13 + 14 * k, by + 64, t, 5)]),
  ...bottom.flatMap((t, k) => [line(bx + 12 + 14 * k, by, bx + 12 + 14 * k, by - 30), text(bx + 13 + 14 * k, by + 2, t, 5)]),
  ...right.flatMap((t, k) => [line(bx + 60, by + 62 - 10 * k, bx + 90, by + 62 - 10 * k), text(bx + 55 - 1.5 * t.length, by + 63 - 10 * k, t, 5)])];
// 带对角线的方框：宽 60、高 72，对角线左下到右上；左上一半画三相交流（波浪线）、印 L1/L2/L3，右下一半画交流、下边印 U/V/W，右边印控制端子。
const wave = (x, y) => `${x} ${y} m ${x + 3} ${y + 4} ${x + 6} ${y + 4} ${x + 9} ${y} c ${x + 12} ${y - 4} ${x + 15} ${y - 4} ${x + 18} ${y} c S`;
const conv = (bx, by, tag, right, {top = ['L1', 'L2', 'L3'], bottom = ['U', 'V', 'W'], left = false} = {}) => [
  rect(bx, by, 60, 72), line(bx, by, bx + 60, by + 72), wave(bx + 8, by + 55), wave(bx + 36, by + 12),
  ...top.flatMap((t, k) => [line(bx + 12 + 14 * k, by + 72, bx + 12 + 14 * k, by + 100), text(bx + 13 + 14 * k, by + 66, t, 5)]),
  ...bottom.flatMap((t, k) => [line(bx + 15 + 14 * k, by, bx + 15 + 14 * k, by - 30), text(bx + 16 + 14 * k, by + 2, t, 5)]),
  ...right.flatMap((t, k) => [line(bx + 60, by + 62 - 10 * k, bx + 90, by + 62 - 10 * k), text(bx + 55 - 1.5 * t.length, by + 63 - 10 * k, t, 5)]),
  text(bx - 22, by + 65, tag)];

test('只写名字的变频器带控制端子：FWD/DI1/AI1/+10V/GND/RA 照名字接成端子，说明里写明只保留接线', async () => {
  const r = await tracePdf(['0.5 w', ...drive(60, 400, '-U91', ['FWD', 'DI1', 'AI1', '+10V', 'GND', 'RA'])].join('\n'), {height: 595});
  assert.deepEqual(brief(r), [['vfd', '-U91', 'L1=L1 L2=L2 L3=L3 FWD=FWD DI1=DI1 AI1=AI1 +10V=+10V GND=GND RA=RA U=U V=V W=W']]);
  const [d] = r.devices.filter(x => x.type === 'vfd');
  assert.match(d.description, /控制端子 FWD、DI1、AI1、\+10V、GND、RA 只保留接线，不模拟启停和调速/);
  assert.ok(!d.hiddenPorts.includes('REV') && d.hiddenPorts.includes('PE'));
  matchSnapshot(SNAP, '只写名字', digest(r));
});

test('各家叫法：X1、STF、AVI、TA、DCM、ACM 读作 DI1、FWD、AI1、RA、COM、GND，端子上显示印的名字', async () => {
  const r = await tracePdf(['0.5 w', ...drive(60, 400, '-U92', ['STF', 'X1', 'AVI', 'ACM', 'TA', 'DCM'])].join('\n'), {height: 595});
  assert.deepEqual(brief(r), [['vfd', '-U92', 'L1=L1 L2=L2 L3=L3 FWD=STF DI1=X1 AI1=AVI GND=ACM RA=TA COM=DCM U=U V=V W=W']]);
});

test('带对角线的变频器方框带控制端子：三相进三相出，右边 FWD/REV/COM/AI1 照名字接', async () => {
  const r = await tracePdf(['0.5 w', ...conv(60, 400, '-U93', ['FWD', 'REV', 'COM', 'AI1'])].join('\n'), {height: 595});
  assert.deepEqual(brief(r), [['vfd', '-U93', 'L1=L1 L2=L2 L3=L3 U=U V=V W=W FWD=FWD REV=REV COM=COM AI1=AI1']]);
  assert.match(r.devices.find(d => d.type === 'vfd').description, /控制端子 FWD、REV、COM、AI1 只保留接线/);
  matchSnapshot(SNAP, '对角线方框', digest(r));
  assert.deepEqual(brief(await tracePdf(['0.5 w', ...conv(60, 400, '-U97', ['STF', 'STR', 'DCM', 'AVI'])].join('\n'), {height: 595})),
    [['vfd', '-U97', 'L1=L1 L2=L2 L3=L3 U=U V=V W=W FWD=STF REV=STR COM=DCM AI1=AVI']]);
});

test('近似反例：同一个控制端子印了两次（COM 和 DCM）、DC/DC 变换器上印控制端子名，都不认', async () => {
  const none = async parts => brief(await tracePdf(['0.5 w', ...parts].join('\n'), {height: 595}));
  assert.deepEqual(await none(drive(60, 400, '-U94', ['FWD', 'COM', 'DCM'])), []);
  assert.deepEqual(await none(conv(60, 400, '-U95', ['FWD', 'REV', 'COM', 'DCM'])), []);
  // DC/DC：两半都画一实一虚两道横线，上边印 +/−，右边印 +/−，再加一根印 FWD 的引线；不加 FWD 时照常认成 DC/DC。
  const bars = (x, y) => [line(x, y, x + 14, y), line(x, y - 3, x + 3, y - 3), line(x + 5.5, y - 3, x + 8.5, y - 3), line(x + 11, y - 3, x + 14, y - 3)];
  const dc = extra => ['0.5 w', rect(60, 400, 60, 72), line(60, 400, 120, 472), ...bars(68, 455), ...bars(96, 412),
    line(72, 472, 72, 500), text(73, 466, '+', 5), line(86, 472, 86, 500), text(87, 466, '-', 5),
    line(120, 462, 150, 462), text(121, 463, '+', 5), line(120, 452, 150, 452), text(121, 453, '-', 5),
    ...(extra ? [line(120, 442, 150, 442), text(121, 443, 'FWD', 5)] : []), text(38, 465, '-G96')];
  assert.deepEqual(brief(await tracePdf(dc(false).join('\n'), {height: 595})).map(d => d[0]), ['dcdc']);
  assert.deepEqual(brief(await tracePdf(dc(true).join('\n'), {height: 595})), []);
});

test('元件库：三种变频器都带控制端子，只保留接线', () => {
  for (const type of ['vfd', 'vfd1', 'vfdStatus']) {
    const ids = defs[type].ports.map(p => p[0]);
    for (const id of ['FWD', 'REV', 'DI8', 'AI3', 'AO2', '+10V', '+24V', 'GND', 'RA', 'RB', 'RC']) assert.ok(ids.includes(id), type + ' ' + id);
    assert.match(defs[type].behavior, /控制端子/);
    assert.ok(!defs[type].model?.supply);
  }
});
