// 欠压脱扣器（docs/generic-recognition.js 导线断口一段）：线圈方框两端印 D1、D2（IEC 60947-2 的欠压脱扣器端子）。
// 位号常写成断路器位号加后缀（-Q1.YU），印的 D1/D2 只是端子，不能当位号；只印 D1/D2 时给临时名“欠压脱扣（临时）”。
// 近似反例：一端印 D1、另一端印 C2（分励、欠压各一个端子名）；一端印 D1、另一端印 A2；两端都印 D1。
// 位号都是编的，不取自任何实际图纸。PDF 坐标原点在左下角，页高 595；位号字高 8。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tracePdf, text} from './helpers/pdf.mjs';
import {matchSnapshot} from './helpers/snapshot.mjs';
import {defs} from '../docs/symbols.js';
import {evaluateCircuit} from '../docs/circuit-solver.js';
import {build} from './helpers/circuit.mjs';

const SNAP = 'recognition-undervoltage';
const line = (x0, y0, x1, y1) => `${x0} ${y0} m ${x1} ${y1} l S`;
const rect = (x, y, w, h) => `${x} ${y} ${w} ${h} re S`;
const mine = r => r.devices.filter(d => d.generic && /^(?:undervoltageRelease|shuntRelease|coil|contactorCoil|solenoid)$/.test(d.type));
const brief = r => mine(r).map(d => [d.type, d.tag, d.ports.map(p => p.id + '=' + p.label).join(' '), !!d.temporaryTag]).sort((a, b) => a[1].localeCompare(b[1]));
const digest = r => mine(r).map(d => ({type: d.type, tag: d.tag, box: d.box, ports: d.ports.map(p => ({id: p.id, label: p.label, x: p.x, y: p.y})),
  evidence: d.evidence.map(e => e.feature)})).sort((a, b) => a.tag.localeCompare(b.tag));
// 竖画的线圈方框：top / bottom 是两端印的端子名。
const box = (x, tag, top, bottom) => {
  const y0 = 480;
  const parts = [line(x, 540, x, y0), rect(x - 11.3, y0 - 10.6, 22.6, 10.6), line(x, y0 - 10.6, x, 400), ...(tag ? [text(x - 45, y0 - 7, tag, 8)] : [])];
  if (top) parts.push(text(x + 1.3, y0 + 2, top));
  if (bottom) parts.push(text(x + 1.3, y0 - 17, bottom));
  return parts;
};

test('欠压脱扣器：方框两端印 D1/D2，位号取“断路器位号.YU”，印的 D1/D2 不当位号；只印 D1/D2 时给临时名；C1/C2 仍是分励脱扣器', async () => {
  const r = await tracePdf(['0.5 w', ...box(150, '3Q5.YU', 'D1', 'D2'), ...box(330, '-3Q6-YU', 'D2', 'D1'), ...box(510, '', 'D1', 'D2'), ...box(690, '3Q7.YO', 'C1', 'C2')].join('\n'));
  assert.deepEqual(brief(r), [['undervoltageRelease', '-3Q6-YU', 'D2=D2 D1=D1', false], ['undervoltageRelease', '3Q5.YU', 'D1=D1 D2=D2', false],
    ['shuntRelease', '3Q7.YO', 'C1=C1 C2=C2', false], ['undervoltageRelease', '欠压脱扣（临时）', 'D1=D1 D2=D2', true]]);
  assert.match(r.devices.find(d => d.tag === '3Q5.YU').description, /D1、D2.*失电时断路器脱扣/);
  matchSnapshot(SNAP, '欠压脱扣器', digest(r));
});

test('欠压脱扣器近似反例：一端 D1 一端 C2、一端 D1 一端 A2、两端都印 D1，都不认成欠压或分励脱扣器', async () => {
  const r = await tracePdf(['0.5 w', ...box(150, '3K8', 'D1', 'C2'), ...box(330, '3K9', 'D1', 'A2'), ...box(510, '3K7', 'D1', 'D1')].join('\n'));
  assert.ok(!r.devices.some(d => /Release$/.test(d.type)), JSON.stringify(brief(r)));
});

test('元件库：欠压脱扣线圈端子 D1/D2，得电时显示带电', () => {
  assert.deepEqual(defs.undervoltageRelease.ports.map(p => p[0]), ['D1', 'D2']);
  const on = state => evaluateCircuit(build().add('G1', 'dc', {state}).add('Q1', 'undervoltageRelease')
    .wire('G1', 'P', 'Q1', 'D1').wire('Q1', 'D2', 'G1', 'N').p).energized.includes('Q1');
  assert.deepEqual([on(true), on(false)], [true, false]);
});
