// 单相进三相出、带状态触点的变频器（docs/generic-power.js 的 converterOf 和 textDrives）。
// 1. 对角线方框画法：一半引线印 L/N（或 L1/N）、另一半印 U/V/W，是单相进、三相出的变频器（vfd1）。
// 2. 三相变频器（L1/L2/L3 或 DC+/DC− 进、U/V/W 出）另带 11/12/14 状态触点：带状态触点的变频器（vfdStatus），
//    状态触点只保留接线，不知道是运行、就绪还是故障触点，不模拟动作。单相的也可带 11/12/14。
// 3. 方框里只写 VFD / 变频器的画法同样认 L/N（或 L1/N）进、U/V/W 出和 11/12/14；引线都没印名字时仍按三根对三根推定。
// 近似反例：L/N 进、L1/L2/L3 出（输出不是电机侧）；L、N 和 L2 混着印；L/N 或 U/V/W 分在两边；两根 11；单相少了 W。
// 位号、标记都是编的，不取自任何实际图纸。PDF 坐标原点在左下角；端子字高 5～6，H≈6。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tracePdf, text} from './helpers/pdf.mjs';
import {matchSnapshot} from './helpers/snapshot.mjs';
import {defs} from '../docs/symbols.js';

const SNAP = 'recognition-vfd-single-status';
const brief = r => r.devices.filter(d => /^vfd/.test(d.type)).map(d => [d.type, d.tag, d.ports.map(p => p.id + '=' + p.label).join(' '), (d.hiddenPorts || []).join(','), !!d.inputGuessed])
  .sort((a, b) => a[1].localeCompare(b[1]));
const digest = r => r.devices.filter(d => /^vfd/.test(d.type)).map(d => ({type: d.type, tag: d.tag, box: d.box, ports: d.ports.map(p => ({id: p.id, label: p.label, x: p.x, y: p.y})),
  hiddenPorts: d.hiddenPorts, evidence: d.evidence, description: d.description})).sort((a, b) => a.tag.localeCompare(b.tag));
const line = (x0, y0, x1, y1) => `${x0} ${y0} m ${x1} ${y1} l S`;
const rect = (x, y, w, h) => `${x} ${y} m ${x + w} ${y} l ${x + w} ${y + h} l ${x} ${y + h} l h S`;

// 对角线方框：左下角 (bx, by)，宽 60、高 72；左上一半管上边引线，右下一半管右边和下边引线；两半都画波浪线（交流）。
const conv = (bx, by, tag, {halves = ['wave', 'wave'], top = ['L', 'N'], right = ['U', 'V', 'W'], bottom = []} = {}) => {
  const spots = [[bx + 8, by + 55], [bx + 36, by + 12]];
  const sign = (kind, [x, y]) => kind === 'wave' ? [`${x} ${y} m ${x + 3} ${y + 4} ${x + 6} ${y + 4} ${x + 9} ${y} c ${x + 12} ${y - 4} ${x + 15} ${y - 4} ${x + 18} ${y} c S`]
    : [line(x, y, x + 14, y), line(x, y - 3, x + 3, y - 3), line(x + 5.5, y - 3, x + 8.5, y - 3), line(x + 11, y - 3, x + 14, y - 3)];
  return [rect(bx, by, 60, 72), line(bx, by, bx + 60, by + 72), ...sign(halves[0], spots[0]), ...sign(halves[1], spots[1]),
    ...top.flatMap((t, k) => [line(bx + 12 + 14 * k, by + 72, bx + 12 + 14 * k, by + 100), ...(t ? [text(bx + 13 + 14 * k, by + 66, t, 5)] : [])]),
    ...right.flatMap((t, k) => [line(bx + 60, by + 62 - 10 * k, bx + 90, by + 62 - 10 * k), ...(t ? [text(bx + 61, by + 63 - 10 * k, t, 5)] : [])]),
    ...bottom.flatMap((t, k) => [line(bx + 15 + 10 * k, by, bx + 15 + 10 * k, by - 30), ...(t ? [text(bx + 16 + 10 * k, by + 2, t, 5)] : [])]),
    text(bx - 22, by + 65, tag)];
};
// 只写名字的方框：左下角 (bx, by)，宽 60、高 50，中间写 name；各边引线上印的名字（'' 不印），右边的名字靠着引线端印在框内。
const drive = (bx, by, tag, {name = 'VFD', top = ['L', 'N'], bottom = ['U', 'V', 'W'], right = []} = {}) => [
  rect(bx, by, 60, 50), text(bx + 20, by + 22, name, 7), text(bx - 22, by + 45, tag),
  ...top.flatMap((t, k) => [line(bx + 12 + 14 * k, by + 50, bx + 12 + 14 * k, by + 80), ...(t ? [text(bx + 13 + 14 * k, by + 44, t, 5)] : [])]),
  ...bottom.flatMap((t, k) => [line(bx + 12 + 14 * k, by, bx + 12 + 14 * k, by - 30), ...(t ? [text(bx + 13 + 14 * k, by + 2, t, 5)] : [])]),
  ...right.flatMap((t, k) => [line(bx + 60, by + 40 - 10 * k, bx + 90, by + 40 - 10 * k), ...(t ? [text(bx + 55 - 1.5 * t.length, by + 41 - 10 * k, t, 5)] : [])])];

test('对角线方框：L/N 或 L1/N 进、U/V/W 出是单相进三相出的变频器；三相变频器带 11/12/14 是带状态触点的变频器', async () => {
  const r = await tracePdf(['0.5 w',
    ...conv(60, 380, '-U31'),
    ...conv(250, 380, '-U32', {top: ['L1', 'N', 'PE'], bottom: ['11', '12', '14']}),
    ...conv(440, 380, '-U33', {top: ['L1', 'L2', 'L3'], bottom: ['11', '14']}),
    // 直流进、三相出，也带状态触点。
    ...conv(60, 150, '-U34', {halves: ['bars', 'wave'], top: ['DC+', 'DC-'], bottom: ['PE', '11', '12', '14']}),
    // 画反了：上边是电机侧，右下一半印 L/N，按端子名认右下一半为输入。
    ...conv(250, 150, '-U35', {top: ['U', 'V', 'W'], right: ['L', 'N']}),
  ].join('\n'), {height: 595});
  assert.deepEqual(brief(r), [
    ['vfd1', '-U31', 'L=L N=N U=U V=V W=W', 'PE,DC+,DC−,PB,RUN,COM,FAULT,11,12,14', false],
    ['vfd1', '-U32', 'L=L1 N=N U=U V=V W=W PE=PE 11=11 12=12 14=14', 'DC+,DC−,PB,RUN,COM,FAULT', false],
    ['vfdStatus', '-U33', 'L1=L1 L2=L2 L3=L3 U=U V=V W=W 11=11 14=14', 'PE,DC+,DC−,PB,RUN,COM,FAULT,12', false],
    ['vfdStatus', '-U34', 'DC+=+ DC−=− U=U V=V W=W PE=PE 11=11 12=12 14=14', 'L1,L2,L3,PB,RUN,COM,FAULT', false],
    ['vfd1', '-U35', 'L=L N=N U=U V=V W=W', 'PE,DC+,DC−,PB,RUN,COM,FAULT,11,12,14', false],
  ]);
  assert.match(r.devices.find(d => d.tag === '-U33').description, /状态触点 11\/12\/14 只保留接线/);
  assert.doesNotMatch(r.devices.find(d => d.tag === '-U31').description, /状态触点/);
  matchSnapshot(SNAP, '对角线方框', digest(r));
});

test('对角线方框近似反例：L/N 进 L1/L2/L3 出、两根 11、L/N 两半都画直流符号；三相无状态触点照旧是 vfd', async () => {
  const r = await tracePdf(['0.5 w',
    ...conv(60, 380, '-U41', {right: ['L1', 'L2', 'L3']}),
    ...conv(250, 380, '-U42', {top: ['L1', 'L2', 'L3'], bottom: ['11', '11']}),
    ...conv(440, 380, '-U43', {halves: ['bars', 'bars']}),
    ...conv(60, 150, '-U44', {top: ['L1', 'L2', 'L3'], bottom: ['PE']}),
  ].join('\n'), {height: 595});
  assert.deepEqual(brief(r), [['vfd', '-U44', 'L1=L1 L2=L2 L3=L3 U=U V=V W=W PE=PE', 'DC+,DC−,PB,RUN,COM,FAULT,ETH', false]]);
});

test('只写名字的方框：L/N 或 L1/N 进、U/V/W 出；三相带 11/12/14；没印名字的三根对三根带状态触点也认', async () => {
  const r = await tracePdf(['0.5 w',
    ...drive(60, 400, '-U51', {right: ['PE']}),
    ...drive(250, 400, '-U52', {name: 'AC drive', top: ['L1', 'N'], right: ['11', '12', '14']}),
    ...drive(440, 400, '-U53', {top: ['L1', 'L2', 'L3'], right: ['11', '12', '14']}),
    ...drive(60, 180, '-U54', {top: ['', '', ''], bottom: ['', '', ''], right: ['11', '14']}),
    // 单相也可另有 RUN/COM/FAULT。
    ...drive(250, 180, '-U55', {name: 'VSD', top: ['L', 'N'], right: ['RUN', 'COM', 'FAULT']}),
  ].join('\n'), {height: 595});
  assert.deepEqual(brief(r), [
    ['vfd1', '-U51', 'L=L N=N PE=PE U=U V=V W=W', 'DC+,DC−,PB,RUN,COM,FAULT,11,12,14', false],
    ['vfd1', '-U52', 'L=L1 N=N 11=11 12=12 14=14 U=U V=V W=W', 'PE,DC+,DC−,PB,RUN,COM,FAULT', false],
    ['vfdStatus', '-U53', 'L1=L1 L2=L2 L3=L3 11=11 12=12 14=14 U=U V=V W=W', 'PE,DC+,DC−,PB,RUN,COM,FAULT', false],
    ['vfdStatus', '-U54', 'L1=L1 L2=L2 L3=L3 11=11 14=14 U=U V=V W=W', 'PE,DC+,DC−,PB,RUN,COM,FAULT,12', true],
    ['vfd1', '-U55', 'L=L N=N RUN=RUN COM=COM FAULT=FAULT U=U V=V W=W', 'PE,DC+,DC−,PB,11,12,14', false],
  ]);
  assert.match(r.devices.find(d => d.tag === '-U52').description, /变频器（单相进、三相出）/);
  assert.match(r.devices.find(d => d.tag === '-U53').description, /状态触点 11\/12\/14 只保留接线/);
  matchSnapshot(SNAP, '只写名字', digest(r));
});

test('只写名字的方框近似反例：L、N、L2 混着印；L/N 分在两边、U/V/W 分在两边；两根 11；单相少了 W', async () => {
  const r = await tracePdf(['0.5 w',
    ...drive(60, 400, '-U61', {top: ['L', 'N', 'L2']}),
    ...drive(250, 400, '-U62', {top: ['L', 'U'], bottom: ['N', 'V', 'W']}),
    ...drive(440, 400, '-U63', {top: ['L1', 'L2', 'L3'], right: ['11', '11']}),
    ...drive(60, 180, '-U64', {bottom: ['U', 'V']}),
    ...drive(250, 180, '-U65', {top: ['L', 'PE'], right: ['N']}),
    ...drive(440, 180, '-U66', {top: ['L', 'N', 'PE'], bottom: ['U', 'V'], right: ['W']}),
  ].join('\n'), {height: 595});
  assert.deepEqual(brief(r), []);
});

test('元件库：单相变频器和带状态触点的变频器只保留接线，端子齐全', () => {
  assert.deepEqual(defs.vfd1.ports.map(p => p[0]), ['L', 'U', 'N', 'V', 'PE', 'W', 'DC+', 'DC−', 'PB', 'RUN', 'COM', 'FAULT', '11', '12', '14', 'FWD', 'REV', 'DI1', 'DI2', 'DI3', 'DI4', 'DI5', 'DI6', 'DI7', 'DI8', 'AI1', 'AI2', 'AI3', 'AO1', 'AO2', '+10V', '+24V', 'GND', 'RA', 'RB', 'RC', 'DO1', 'DO2', 'DO3', 'DO4', 'DOCOM']);
  assert.deepEqual(defs.vfdStatus.ports.map(p => p[0]), ['L1', 'U', 'L2', 'V', 'L3', 'W', 'PE', 'DC+', 'DC−', 'PB', 'RUN', 'COM', 'FAULT', '11', '12', '14', 'FWD', 'REV', 'DI1', 'DI2', 'DI3', 'DI4', 'DI5', 'DI6', 'DI7', 'DI8', 'AI1', 'AI2', 'AI3', 'AO1', 'AO2', '+10V', '+24V', 'GND', 'RA', 'RB', 'RC', 'DO1', 'DO2', 'DO3', 'DO4', 'DOCOM']);
  assert.ok(!defs.vfd1.model?.supply && !defs.vfdStatus.model?.supply);
  assert.match(defs.vfdStatus.behavior, /不模拟动作/);
});
