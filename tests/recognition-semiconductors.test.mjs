// 晶闸管、稳压二极管和 IGBT（docs/generic-symbols.js 的 classifyGapInk）。
// 晶闸管（IEC 60617 S00655）：二极管的三角形加横杠，阴极横杠处（或三角形紧挨横杠处）引出一条门极线，指向阴极一侧。
// 稳压二极管（S00646）：横杠两端各有一小段折边，方向相反（Z 形）；两端折边再折回来（S 形）是肖特基二极管，仍按普通二极管。
// IGBT（S00671）：集电极、发射极两根引线斜着接到导线旁的沟道横杠上，外侧隔开一段画门极板，门极线从门极板向外引出；
// 箭头画在哪条斜线上，那端就是发射极。没有单独门极板（基极直接接横杠）的是普通三极管，没有箭头时分不出两端，都不认。
// 近似反例：普通二极管；横杠旁有两条平行短线（光敏 / 发光二极管的箭头）；只有一端折边；两端同向折边；S 形折边；横杠两端接出的共线短线；
// 斜穿导线的线；三极管；没有箭头、没有门极线或斜线够不着沟道横杠的 IGBT。
// 位号都是编的，不取自任何实际图纸。PDF 坐标原点在左下角，页高 595；字高 6。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tracePdf, text} from './helpers/pdf.mjs';
import {matchSnapshot} from './helpers/snapshot.mjs';
import {defs} from '../docs/symbols.js';
import {evaluateCircuit} from '../docs/circuit-solver.js';
import {build} from './helpers/circuit.mjs';

const SNAP = 'recognition-semiconductors';
const line = (x0, y0, x1, y1) => `${x0} ${y0} m ${x1} ${y1} l S`;
const mine = r => r.devices.filter(d => d.generic && /^(?:diode|zener|thyristor|igbt|lamp)$/.test(d.type));
const brief = r => mine(r).map(d => [d.type, d.tag, d.ports.map(p => p.id + '=' + p.label).join(' ')]).sort((a, b) => a[1].localeCompare(b[1]));
const at = (r, tag) => mine(r).find(d => d.tag === tag).ports.map(p => [p.id, Math.round(p.x), Math.round(p.y)]);
const digest = r => mine(r).map(d => ({type: d.type, tag: d.tag, box: d.box, ports: d.ports.map(p => ({id: p.id, label: p.label, x: p.x, y: p.y})),
  evidence: d.evidence.map(e => e.feature)})).sort((a, b) => a.tag.localeCompare(b.tag));

// 竖画的二极管，导线从 (x, 540) 下到三角形底边 y = 490，阴极横杠在 y = 466，下面的导线从横杠接到 (x, 400)。
// flipped：三角形倒过来，阳极在下。extra(x, bar, toK) 画在横杠附近的附加笔画：bar 是横杠的 y，toK 是朝阴极的方向（±1）。
const diode = (x, tag, extra = () => [], {flipped = false} = {}) => {
  const [base, bar] = flipped ? [466, 490] : [490, 466], toK = flipped ? 1 : -1;
  return [line(x, 540, x, flipped ? bar : base), line(x, flipped ? base : bar, x, 400), `${x - 6} ${base} m ${x + 6} ${base} l ${x} ${bar} l h S`,
    line(x - 6, bar, x + 6, bar), ...extra(x, bar, toK), text(x + 10, 478, tag)];
};
// 门极从横杠右端斜着朝阴极一侧引出，再接一段横线；label 为门极旁印的端子名。
const gateFromBar = (label = 'G') => (x, bar, toK) => [line(x + 6, bar, x + 14, bar + 8 * toK), line(x + 14, bar + 8 * toK, x + 40, bar + 8 * toK), text(x + 16, bar + 8 * toK + 2, label)];
// 门极从三角形斜边紧挨横杠处引出，越过横杠所在的高度。
const gateFromSide = () => (x, bar, toK) => [line(x + 2, bar - 3 * toK, x + 12, bar + 6 * toK)];
const zenerFlags = () => (x, bar) => [line(x - 6, bar, x - 6, bar + 3), line(x + 6, bar, x + 6, bar - 3)];

test('晶闸管：阴极横杠处引出一条门极线认成 thyristor，端子 A / K / G，G 取门极线外端', async () => {
  const r = await tracePdf(['0.5 w', ...diode(150, '-3V1', gateFromBar()), ...diode(300, '-3V2', gateFromSide()), ...diode(450, '-3V3', gateFromBar('G1'), {flipped: true})].join('\n'));
  assert.deepEqual(brief(r), [['thyristor', '-3V1', 'A=A K=K G=G'], ['thyristor', '-3V2', 'A=A K=K G=G'], ['thyristor', '-3V3', 'K=K A=A G=G1']]);
  // 页面坐标 y = 595 − PDF y：横杠 466 → 129，门极线外端 458 → 137。
  assert.deepEqual(at(r, '-3V1'), [['A', 150, 105], ['K', 150, 129], ['G', 164, 137]]);
  assert.deepEqual(at(r, '-3V2').at(-1), ['G', 312, 135]);
  matchSnapshot(SNAP, '晶闸管', digest(r));
});

test('稳压二极管：横杠两端反向折边认成 zener；阳极在下时端子顺序跟着反过来', async () => {
  const r = await tracePdf(['0.5 w', ...diode(150, '-4V1', zenerFlags()), ...diode(300, '-4V2', zenerFlags(), {flipped: true})].join('\n'));
  assert.deepEqual(brief(r), [['zener', '-4V1', 'A=A K=K'], ['zener', '-4V2', 'K=K A=A']]);
  matchSnapshot(SNAP, '稳压二极管', digest(r));
});

// 竖画的 IGBT：上面的导线下到 y0 = 490，下面的导线从 y1 = 460 起。沟道横杠在导线左边 6，门极板在左边 9，门极线向左引出 21。
// arrow：'bottom' / 'top' 箭头画在下 / 上斜线上，'none' 不画；strokes：箭头画成两笔短线而不是实心三角；plate：false 时不画门极板，
// 基极线直接接沟道横杠（三极管）；lead：false 时不画门极线；channel：沟道横杠（和门极板）两端的 y。
const igbt = (x, tag, {arrow = 'bottom', strokes = false, plate = true, lead = true, channel = [484, 466]} = {}) => {
  const y0 = 490, y1 = 460, bx = x - 6, gx = x - 9;
  const parts = [line(x, 540, x, y0), line(x, y1, x, 400), line(x, y0, bx, y0 - 8), line(bx, y1 + 10, x, y1), line(bx, channel[0], bx, channel[1])];
  parts.push(plate ? line(gx, channel[0], gx, channel[1]) : '', lead ? line(plate ? gx : bx, 475, x - 30, 475) : '', text(x - 28, 477, 'G'), text(x + 6, 476, tag));
  // 箭头尖在斜线接导线那端，两笔（或实心三角的两边）沿斜线往回张开。
  const tip = arrow === 'bottom' ? [x, y1, 1] : [x, y0, -1];
  if (arrow !== 'none') {
    const [tx, ty, k] = tip, p1 = [tx - 3.5, ty + 2.5 * k], p2 = [tx - 0.7, ty + 4.2 * k];
    parts.push(strokes ? line(tx, ty, ...p1) + '\n' + line(tx, ty, ...p2) : `${p1[0]} ${p1[1]} m ${tx} ${ty} l ${p2[0]} ${p2[1]} l h f`);
  }
  return parts.filter(Boolean);
};

test('IGBT：斜线接沟道横杠、外侧门极板和门极线认成 igbt；箭头那端是发射极，箭头画成实心或两笔都行', async () => {
  const r = await tracePdf(['0.5 w', ...igbt(150, '-5V1'), ...igbt(300, '-5V2', {arrow: 'top', strokes: true}), ...igbt(450, '-5V3', {strokes: true})].join('\n'));
  assert.deepEqual(brief(r), [['igbt', '-5V1', 'C=C E=E G=G'], ['igbt', '-5V2', 'E=E C=C G=G'], ['igbt', '-5V3', 'C=C E=E G=G']]);
  // 门极线外端 (x − 30, 475) → 页面 y 120。
  assert.deepEqual(at(r, '-5V1'), [['C', 150, 105], ['E', 150, 135], ['G', 120, 120]]);
  matchSnapshot(SNAP, 'IGBT', digest(r));
});

// 横杠旁两条平行短线（光敏 / 发光二极管的箭头，朝阳极一侧或朝阴极一侧张开）；一端折边；两端同向折边；S 形折边；横杠两端接出的共线短线；
// 从横杠一端斜着穿过导线到另一边的线。
const arrows = () => (x, bar, toK) => [line(x + 7, bar - 6 * toK, x + 14, bar - 13 * toK), line(x + 7, bar - 1 * toK, x + 14, bar - 8 * toK)];
const arrowsOut = () => (x, bar, toK) => [line(x + 6, bar, x + 13, bar + 7 * toK), line(x + 0.5, bar - 2 * toK, x + 7.5, bar + 5 * toK)];
const oneFlag = () => (x, bar, toK) => [line(x + 6, bar, x + 6, bar + 4 * toK)];
const sameFlags = () => (x, bar) => [line(x - 6, bar, x - 6, bar + 3), line(x + 6, bar, x + 6, bar + 3)];
const sFlags = () => (x, bar) => [line(x - 6, bar, x - 6, bar + 3), line(x - 6, bar + 3, x - 3.5, bar + 3), line(x + 6, bar, x + 6, bar - 3), line(x + 6, bar - 3, x + 3.5, bar - 3)];
const stubs = () => (x, bar) => [line(x - 9, bar, x - 6, bar), line(x + 6, bar, x + 9, bar)];
const across = () => (x, bar, toK) => [line(x + 6, bar, x - 12, bar + 10 * toK)];

test('近似反例：普通二极管、两条平行箭头、一端折边、同向折边、S 形折边、横杠接出短线、斜穿导线的线都仍是普通二极管', async () => {
  const r = await tracePdf(['0.5 w', ...diode(60, '-6V1'), ...diode(150, '-6V2', arrows()), ...diode(240, '-6V3', arrowsOut()), ...diode(330, '-6V4', oneFlag()),
    ...diode(420, '-6V5', sameFlags()), ...diode(510, '-6V6', sFlags()), ...diode(600, '-6V7', stubs()), ...diode(690, '-6V8', across())].join('\n'));
  assert.deepEqual(brief(r).map(d => d[0] + ' ' + d[1]), ['-6V1', '-6V2', '-6V3', '-6V4', '-6V5', '-6V6', '-6V7', '-6V8'].map(t => 'diode ' + t));
});

test('近似反例：基极直接接横杠的三极管、没有箭头、没有门极线、斜线够不着沟道横杠的都不认成 igbt', async () => {
  const r = await tracePdf(['0.5 w', ...igbt(150, '-7V1', {plate: false}), ...igbt(300, '-7V2', {arrow: 'none'}), ...igbt(450, '-7V3', {lead: false}),
    ...igbt(600, '-7V4', {channel: [478, 472]})].join('\n'));
  assert.ok(!r.devices.some(d => d.type === 'igbt'), JSON.stringify(brief(r)));
});

test('元件库：稳压二极管按 A→K 单向导通，晶闸管和 IGBT 按门极未触发处理，两端不导通', () => {
  assert.deepEqual(defs.thyristor.ports.map(p => p[0]), ['A', 'K', 'G']);
  assert.deepEqual(defs.igbt.ports.map(p => p[0]), ['C', 'E', 'G']);
  const lit = (type, a, b) => evaluateCircuit(build().add('G1', 'dc').add('V1', type).add('H1', 'lamp')
    .wire('G1', 'P', 'V1', a).wire('V1', b, 'H1', '1').wire('H1', '2', 'G1', 'N').p).energized.includes('H1');
  assert.equal(lit('diode', 'A', 'K'), true);
  assert.equal(lit('zener', 'A', 'K'), true);
  assert.equal(lit('zener', 'K', 'A'), false);
  assert.equal(lit('thyristor', 'A', 'K'), false);
  assert.equal(lit('igbt', 'C', 'E'), false);
});
