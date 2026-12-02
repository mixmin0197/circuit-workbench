// 急停按钮本体（IEC 60947-5-5）：两个常闭触点并排跨同一断口，同一个位号，一根联动线从一个触点的刀片穿过
// 另一个触点的刀片，中间有一个锁定用的 V 形缺口，末端是蘑菇头。蘑菇头有的导出程序画成曲线，
// 有的画成很多短直线拼成的实心半圆。
// 规则：实心半圆（闭合、短直线拼成）也算蘑菇头；联动线穿过刀片时从刀片算起；同一位号、同一断口、
// 都带蘑菇头联动的正好两个常闭触点合成一个双常闭急停 estop2NC，两组端子各自独立（1A 2A 一组，1B 2B 一组）。
// 近似反例：末端是实心三角不是半圆；三个常闭触点（不合成双常闭，合成多组触点急停 estopMulti，见 recognition-tabletransposed-estop-ct-damper.test.mjs）；
// 两个常开触点（急停辅助触点不合）；
// 位号 SE 表明急停、但没画蘑菇头和联动线的两个常闭触点（看不出是同一个按钮）；位号不同的两个常闭急停。
// 位号都是编的，不取自任何实际图纸。PDF 坐标原点在左下角，页高 595；文字高 6，即 H≈6。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tracePdf, text} from './helpers/pdf.mjs';
import {matchSnapshot} from './helpers/snapshot.mjs';
import {groupEstopPoles} from '../docs/generic-actuators.js';

const SNAP = 'recognition-estop-body';
const HAND = /^(button|estop|contact)/;
const mine = r => r.devices.filter(d => d.generic && HAND.test(d.type));
const brief = r => mine(r).map(d => [d.type, d.tag, d.ports.map(p => p.id + '=' + p.label).join(' ')]).sort((a, b) => a[1].localeCompare(b[1]) || a[2].localeCompare(b[2]));
const digest = r => mine(r).map(d => ({type: d.type, tag: d.tag, actuator: d.actuator, box: d.box, ports: d.ports.map(p => ({id: p.id, label: p.label, x: p.x, y: p.y})),
  evidence: d.evidence.map(e => e.feature)})).sort((a, b) => a.tag.localeCompare(b.tag) || a.box.x - b.box.x);
const line = (x0, y0, x1, y1) => `${x0} ${y0} m ${x1} ${y1} l S`;
const r1 = v => Math.round(v * 100) / 100;

// 一个竖画的触点：上导线到 y=470，下导线从 y=460 起。nc 时上端有横钩、刀片越过钩；否则刀片斜向左上、停在断口里。
const pole = (x, {nc = true, terms = ['1', '2']} = {}) => [
  line(x, 520, x, 470), line(x, 460, x, 410),
  ...(nc ? [line(x, 470, x + 3.5, 470), line(x, 460, x + 2.4, 474.2)] : [line(x, 460, x - 4.5, 469.5)]),
  text(x + 3, 474, terms[0]), text(x + 3, 452, terms[1])];

// 蘑菇头：以 (x, 465) 为直边中点、向左鼓出的半圆，宽 3.1、高 6.4。flat 时用 12 段短直线拼成并填实，
// 否则用一段贝塞尔曲线画成空心弧。arrow 时画成同样大小的实心三角（只有三个顶点，不是蘑菇头）。
const head = (x, {flat = true, arrow = false} = {}) => {
  if (arrow) return [`${x} 468.2 m ${x - 3.1} 465 l ${x} 461.8 l h f`, line(x, 462.2, x, 467.8)];
  if (flat) {
    const pts = Array.from({length: 13}, (_, i) => { const a = Math.PI / 2 + Math.PI * i / 12; return [x + 3.1 * Math.cos(a), 465 + 3.2 * Math.sin(a)]; });
    return [`${pts.map(([px, py], i) => `${r1(px)} ${r1(py)} ${i ? 'l' : 'm'}`).join(' ')} h f`, line(x, 462.2, x, 467.8)];
  }
  return [`${x} 468.2 m ${x - 3.5} 468.2 ${x - 3.5} 461.8 ${x} 461.8 c S`, line(x, 462.2, x, 467.8)];
};

// 急停：位号 tag 印在最左侧触点左边，poles 个常闭（或常开）触点相距 14；联动线在 y=465，从最左触点左边 5.7 处
// 往右画到最右的刀片，每段 8.7、间隔 3.6，穿过沿途的刀片；起点往左再画一个 V 形锁定缺口，末端接蘑菇头。
const estop = (x, tag, {poles = 2, nc = true, ...h} = {}) => {
  const xs = Array.from({length: poles}, (_, i) => x + 14 * i), v = x - 5.7, dashes = [];
  for (let s = v; s < xs.at(-1); s += 12.3) dashes.push(line(r1(s), 465, r1(s + 8.7), 465));
  return [...xs.flatMap(px => pole(px, {nc})), ...dashes,
    line(v, 465, v - 4.2, 461), line(v - 4.2, 461, v - 8.4, 465), line(v - 8.4, 465, v - 11.3, 465), ...head(v - 11.3, h), text(x - 30, 471, tag)];
};

test('急停本体：实心半圆蘑菇头、联动线穿过刀片，两个同位号常闭触点合成一个双常闭急停，两组端子各自独立', async () => {
  const r = await tracePdf(['0.5 w', ...estop(200, '7S1'), ...estop(450, '7S2', {flat: false})].join('\n'));
  assert.deepEqual(brief(r), [
    ['estop2NC', '7S1', '1A=1 · 触点1 2A=2 · 触点1 1B=1 · 触点2 2B=2 · 触点2'],
    ['estop2NC', '7S2', '1A=1 · 触点1 2A=2 · 触点1 1B=1 · 触点2 2B=2 · 触点2'],
  ]);
  // 端口在两个触点各自的断口两端（125 = 595 − 470，135 = 595 − 460）。
  assert.deepEqual(mine(r).find(d => d.tag === '7S1').ports.map(p => [p.x, p.y]), [[200, 125], [200, 135], [214, 125], [214, 135]]);
  assert.ok(mine(r).every(d => d.actuator === 'mushroom'));
  matchSnapshot(SNAP, '双常闭急停', digest(r));
});

test('急停本体：只有一个常闭触点时是单个急停，实心半圆同样算蘑菇头', async () => {
  const r = await tracePdf(['0.5 w', ...estop(200, '7S3', {poles: 1})].join('\n'));
  assert.deepEqual(brief(r), [['estop', '7S3', '11=1 12=2']]);
});

test('急停本体近似反例：末端是实心三角、三个常闭触点、两个常开触点，都不合成双常闭急停（三个常闭合成多组触点急停）', async () => {
  const r = await tracePdf(['0.5 w', ...estop(150, '7S4', {arrow: true}), ...estop(350, '7S5', {poles: 3}), ...estop(600, '7S6', {nc: false})].join('\n'));
  assert.deepEqual(brief(r).map(([type, tag]) => [type, tag]), [
    ['buttonNC', '7S4'], ['buttonNC', '7S4'],
    ['estopMulti', '7S5'],
    ['estopAuxNO', '7S6'], ['estopAuxNO', '7S6'],
  ]);
});

test('急停本体近似反例：位号 SE 的两个常闭触点并排，但没画蘑菇头和联动线，仍是两个急停', async () => {
  const r = await tracePdf(['0.5 w', ...pole(200), ...pole(214), text(170, 471, '7SE1')].join('\n'));
  assert.deepEqual(brief(r).map(([type, tag]) => [type, tag]), [['estop', '7SE1'], ['estop', '7SE1']]);
});

test('急停本体近似反例：位号不同的两个带蘑菇头的常闭急停不合成一个', () => {
  const at = (x, tag) => ({type: 'estop', tag, actuator: 'mushroom', vertical: true, axis: x, span: [125, 135], box: {x: x - 2, y: 125, w: 6, h: 10},
    ports: [{id: '11', label: '1', x, y: 125}, {id: '12', label: '2', x, y: 135}]});
  assert.deepEqual(groupEstopPoles([at(200, '7S1'), at(214, '7S2')], 6).map(d => d.type), ['estop', 'estop']);
  assert.deepEqual(groupEstopPoles([at(200, '7S1'), at(214, '7S1')], 6).map(d => [d.type, d.ports.map(p => p.id).join(' ')]), [['estop2NC', '1A 2A 1B 2B']]);
});
