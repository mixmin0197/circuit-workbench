// 变换器（IEC 60617 S00213 一类画法）：方框被对角线一分为二，输入一半画输入的符号，输出一半画输出的符号。
// 1. 两半都是直流（一实一虚两道横线或印 =）、引线印 +/−：DC/DC 变换器。
// 2. 一半直流、一半交流，直流一半在上方（或左边），交流引线印 L/N：逆变器（DC/AC）。
// 3. 两半都是交流、引线都印 L/N：交流变换器（AC/AC）。
// 4. 一半引线印 L1/L2/L3（或 DC+/DC−）、另一半印 U/V/W：变频器，按端子名定输入输出，画反了也认。
// 输入输出没有端子名可依时，按符号位置推定（上方或左边一半为输入），在说明里请人确认。
// 近似反例：引线没印标记、两半都印 L1/L2/L3、没有对角线。L/N 进 U/V/W 出和带 11/14 状态触点的变频器另见 recognition-vfd-single-status。
// 位号、标记都是编的，不取自任何实际图纸。PDF 坐标原点在左下角；端子字高 6，即 H≈6。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tracePdf, text} from './helpers/pdf.mjs';
import {matchSnapshot} from './helpers/snapshot.mjs';
import {defs} from '../docs/symbols.js';
import {evaluateCircuit} from '../docs/circuit-solver.js';
import {build} from './helpers/circuit.mjs';

const SNAP = 'recognition-converters';
const RE = /^(?:dcdc|inverter|acConverter|vfd|psu)/;
const brief = r => r.devices.filter(d => RE.test(d.type)).map(d => [d.type, d.tag, d.ports.map(p => p.id + '=' + p.label).join(' '), (d.hiddenPorts || []).join(','), !!d.inputGuessed])
  .sort((a, b) => a[1].localeCompare(b[1]));
const digest = r => r.devices.filter(d => RE.test(d.type)).map(d => ({type: d.type, tag: d.tag, box: d.box, ports: d.ports.map(p => ({id: p.id, label: p.label, x: p.x, y: p.y})), hiddenPorts: d.hiddenPorts, evidence: d.evidence}))
  .sort((a, b) => a.tag.localeCompare(b.tag));
const line = (x0, y0, x1, y1) => `${x0} ${y0} m ${x1} ${y1} l S`;
const rect = (x, y, w, h) => `${x} ${y} m ${x + w} ${y} l ${x + w} ${y + h} l ${x} ${y + h} l h S`;

// 方框左下角 (bx, by)，宽 60、高 72，对角线从左下到右上：左上一半管上边的引线，右下一半管右边和下边的引线。
// halves 是左上、右下两半的符号：'wave' 波浪线、'bars' 一实一虚两道横线、文字直接印出。
const conv = (bx, by, tag, {diag = true, halves = ['bars', 'bars'], top = ['+', '-'], right = ['+', '-'], bottom = []} = {}) => {
  const spots = [[bx + 8, by + 55], [bx + 36, by + 12]];
  const sign = (kind, [x, y]) => kind === 'wave' ? [`${x} ${y} m ${x + 3} ${y + 4} ${x + 6} ${y + 4} ${x + 9} ${y} c ${x + 12} ${y - 4} ${x + 15} ${y - 4} ${x + 18} ${y} c S`]
    : kind === 'bars' ? [line(x, y, x + 14, y), line(x, y - 3, x + 3, y - 3), line(x + 5.5, y - 3, x + 8.5, y - 3), line(x + 11, y - 3, x + 14, y - 3)]
    : [text(x, y - 2, kind, 8)];
  return [rect(bx, by, 60, 72), ...(diag ? [line(bx, by, bx + 60, by + 72)] : []), ...sign(halves[0], spots[0]), ...sign(halves[1], spots[1]),
    ...top.flatMap((t, k) => [line(bx + 12 + 14 * k, by + 72, bx + 12 + 14 * k, by + 100), ...(t ? [text(bx + 13 + 14 * k, by + 66, t, 5)] : [])]),
    ...right.flatMap((t, k) => [line(bx + 60, by + 62 - 10 * k, bx + 90, by + 62 - 10 * k), ...(t ? [text(bx + 61, by + 63 - 10 * k, t, 5)] : [])]),
    ...bottom.flatMap((t, k) => [line(bx + 15 + 10 * k, by, bx + 15 + 10 * k, by - 30), ...(t ? [text(bx + 16 + 10 * k, by + 2, t, 5)] : [])]),
    text(bx - 22, by + 65, tag)];
};

test('变换器：两半都是直流是 DC/DC，直流进交流 L/N 出是逆变器，两半交流 L/N 是 AC/AC，L1/L2/L3 或 DC+/DC− 进 U/V/W 出是变频器', async () => {
  const r = await tracePdf(['0.5 w',
    ...conv(60, 380, '-G71'),
    ...conv(250, 380, '-G72', {halves: ['bars', 'wave'], top: ['+', '-', 'PE'], right: ['L', 'N'], bottom: ['11', '14']}),
    ...conv(440, 380, '-G73', {halves: ['wave', 'wave'], top: ['L', 'N'], right: ['L', 'N']}),
    ...conv(60, 150, '-U74', {halves: ['wave', 'wave'], top: ['L1', 'L2', 'L3'], right: ['U', 'V', 'W', 'PE']}),
    ...conv(250, 150, '-U75', {halves: ['bars', 'wave'], top: ['DC+', 'DC-'], right: ['U', 'V', 'W']}),
    // 画反了：上边是电机侧，按端子名仍认右下一半为输入。
    ...conv(440, 150, '-U76', {halves: ['wave', 'wave'], top: ['U', 'V', 'W'], right: ['L1', 'L2', 'L3']}),
  ].join('\n'), {height: 595});
  assert.deepEqual(brief(r), [
    ['dcdc', '-G71', 'INP=+ INM=− P=+ M=−', 'PE,11,12,14', true],
    ['inverter', '-G72', 'P=+ M=− L=L N=N PE=PE 11=11 14=14', '12', true],
    ['acConverter', '-G73', 'L=L N=N LO=L NO=N', 'PE,11,12,14', true],
    ['vfd', '-U74', 'L1=L1 L2=L2 L3=L3 U=U V=V W=W PE=PE', 'DC+,DC−,PB,RUN,COM,FAULT,ETH', false],
    ['vfd', '-U75', 'DC+=+ DC−=− U=U V=V W=W', 'L1,L2,L3,PE,PB,RUN,COM,FAULT,ETH', false],
    ['vfd', '-U76', 'L1=L1 L2=L2 L3=L3 U=U V=V W=W', 'PE,DC+,DC−,PB,RUN,COM,FAULT,ETH', false],
  ]);
  // 按位置推定输入的，说明里要请人确认。
  assert.match(r.devices.find(d => d.tag === '-G71').description, /请确认/);
  assert.doesNotMatch(r.devices.find(d => d.tag === '-U76').description, /请确认/);
  matchSnapshot(SNAP, '变换器', digest(r));
});

test('变频器画反了：交流一半在上印 U/V/W、直流一半在下印 DC+/DC−，按端子名认直流一半为输入', async () => {
  const r = await tracePdf(['0.5 w', ...conv(250, 380, '-U77', {halves: ['wave', 'bars'], top: ['U', 'V', 'W'], right: ['DC+', 'DC-']})].join('\n'), {height: 595});
  assert.deepEqual(brief(r), [['vfd', '-U77', 'DC+=+ DC−=− U=U V=V W=W', 'L1,L2,L3,PE,PB,RUN,COM,FAULT,ETH', false]]);
});

test('变换器近似反例：引线没印标记、两半都印 L1/L2/L3、没有对角线；开关电源照旧', async () => {
  const r = await tracePdf(['0.5 w',
    ...conv(60, 380, '-G81', {right: ['+', '']}),
    ...conv(440, 380, '-U83', {halves: ['wave', 'wave'], top: ['L1', 'L2', 'L3'], right: ['L1', 'L2', 'L3']}),
    ...conv(250, 150, '-G85', {diag: false}),
    // 交流在上、直流在下、引线 L/N 和 +/−：仍是开关电源。
    ...conv(440, 150, '-G86', {halves: ['wave', 'bars'], top: ['L', 'N'], right: ['+', '-']}),
  ].join('\n'), {height: 595});
  assert.deepEqual(brief(r), [['psu', '-G86', 'L=L N=N P=+ M=−', 'PE,P2,M2,11,12,14', false]]);
});

test('变换器近似反例：两根 PE、两半画交流符号却印 +/−、两半画直流符号却印 L/N', async () => {
  const r = await tracePdf(['0.5 w',
    ...conv(60, 380, '-G87', {bottom: ['PE', 'PE']}),
    ...conv(250, 380, '-G88', {halves: ['wave', 'wave']}),
    ...conv(440, 380, '-G89', {top: ['L', 'N'], right: ['L', 'N']}),
  ].join('\n'), {height: 595});
  assert.deepEqual(brief(r), []);
});

test('元件库：DC/DC、逆变器、AC/AC 变换器输入得电后输出侧带电，输入断电后输出侧也断', () => {
  assert.deepEqual(defs.dcdc.ports.map(p => p[0]), ['INP', 'INM', 'P', 'M', 'PE', '11', '12', '14']);
  assert.deepEqual(defs.inverter.ports.map(p => p[0]), ['P', 'M', 'L', 'N', 'PE', '11', '12', '14']);
  assert.deepEqual(defs.acConverter.ports.map(p => p[0]), ['L', 'N', 'LO', 'NO', 'PE', '11', '12', '14']);
  const lit = (src, type, [a, b], [c, d], on = true) => evaluateCircuit(build().add('G1', src, {state: on}).add('G2', type).add('H1', 'lamp')
    .wire('G1', 'P', 'G2', a).wire('G1', 'N', 'G2', b).wire('G2', c, 'H1', '1').wire('H1', '2', 'G2', d).p).energized.includes('H1');
  assert.deepEqual([lit('dc', 'dcdc', ['INP', 'INM'], ['P', 'M']), lit('dc', 'inverter', ['P', 'M'], ['L', 'N']), lit('ac', 'acConverter', ['L', 'N'], ['LO', 'NO'])], [true, true, true]);
  assert.deepEqual([lit('dc', 'dcdc', ['INP', 'INM'], ['P', 'M'], false), lit('dc', 'inverter', ['P', 'M'], ['L', 'N'], false), lit('ac', 'acConverter', ['L', 'N'], ['LO', 'NO'], false)], [false, false, false]);
});
