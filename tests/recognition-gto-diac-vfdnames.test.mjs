// 门极可关断晶闸管、双向触发二极管（docs/generic-symbols.js）和变频器控制端子的别家叫法（docs/generic-power.js）。
// GTO：晶闸管（三角形加横杠、阴极旁引出门极）的门极线上再画一道短横穿过它（IEC 60617 的图读不到，画法按推测），
// 或者普通晶闸管旁边印着 GTO。端子 A / K / G，按门极未触发处理，不导通。
// DIAC：两道横杠之间两个方向相反、分在导线两侧的三角形，没有门极也没有光箭头（IEC 60617 05-04-03），端子 T1 / T2 按画的先后定。
// 变频器控制端子：S1–S8、MI1–MI8、LI1–LI8 读作 DI1–DI8；A1–A3 读作 AI1–AI3、AC 读作 GND；FM / AFM 读作 AO1、AM 读作 AO2；
// Y1–Y4、MO1–MO4 读作开路集电极输出 DO1–DO4，CME / MCM / SE 是它们的公共端 DOCOM；MA/MB/MC、R1A/R1B/R1C、30A/30B/30C
// 读作故障继电器 RA/RB/RC；SC 读作 COM。端子上显示的仍是印的名字，只保留接线。
// 近似反例：门极旁的短线没有穿过门极线、穿过门极线的是一根长线；同一个控制端子印了两次（S1 和 X1、MCM 和 SE）。
// 位号、端子名都是编的，不取自任何实际图纸。PDF 坐标原点在左下角，页高 595；字高 6（变频器端子字高 5）。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tracePdf, text} from './helpers/pdf.mjs';
import {matchSnapshot} from './helpers/snapshot.mjs';
import {defs} from '../docs/symbols.js';
import {evaluateCircuit} from '../docs/circuit-solver.js';
import {build} from './helpers/circuit.mjs';

const SNAP = 'recognition-gto-diac-vfdnames';
const line = (x0, y0, x1, y1) => `${x0} ${y0} m ${x1} ${y1} l S`;
const KIND = /^(?:gto|thyristor|diac|triac|vfd)$/;
const mine = r => r.devices.filter(d => d.generic && KIND.test(d.type));
const brief = r => mine(r).map(d => [d.type, d.tag, d.ports.map(p => p.id + '=' + p.label).join(' ')]).sort((a, b) => a[1].localeCompare(b[1]));
const digest = r => mine(r).map(d => ({type: d.type, tag: d.tag, box: d.box, ports: d.ports.map(p => ({id: p.id, label: p.label, x: p.x, y: p.y})),
  description: d.description, evidence: d.evidence.map(e => e.feature)})).sort((a, b) => a.tag.localeCompare(b.tag));

// 竖画的晶闸管：导线从 (x, 540) 下到三角形底边 y = 490，阴极横杠在 y = 466，下面的导线从横杠接到 (x, 400)；flipped 时阳极在下。
// 门极从横杠右端斜着朝阴极一侧引出到 (x + 14, 横杠 ∓ 8)，再横着接到 x + 40。mark(x, bar, toK) 画门极上的附加笔画。
const thyristor = (x, tag, mark = () => [], {flipped = false} = {}) => {
  const [base, bar] = flipped ? [466, 490] : [490, 466], toK = flipped ? 1 : -1;
  return [line(x, 540, x, flipped ? bar : base), line(x, flipped ? base : bar, x, 400), `${x - 6} ${base} m ${x + 6} ${base} l ${x} ${bar} l h S`,
    line(x - 6, bar, x + 6, bar), line(x + 6, bar, x + 14, bar + 8 * toK), line(x + 14, bar + 8 * toK, x + 40, bar + 8 * toK), ...mark(x, bar, toK), text(x + 10, 478, tag)];
};
// 门极斜线中点 (x + 10, 横杠 ∓ 4) 处垂直穿过的一道短横，长约 5.7。
const tick = (x, bar, toK) => [line(x + 8, bar + 6 * toK, x + 12, bar + 2 * toK)];
// 近似反例：短横画在门极斜线旁边、和它平行，没有穿过；一根长线穿过门极斜线。
const beside = (x, bar, toK) => [line(x + 11.5, bar - 2.5 * toK, x + 14.5, bar + 0.5 * toK)];
// 一道垂直于门极斜线、从它旁边 1 处往外画的短横，碰不到门极线。
const stub = (x, bar, toK) => [line(x + 10.8, bar + 4.8 * toK, x + 13.5, bar + 7.5 * toK)];
const longCross = (x, bar, toK) => [line(x + 2, bar + 12 * toK, x + 18, bar - 4 * toK)];

// 两道横杠间两个反向三角形（同双向晶闸管的画法），gate 为 false 时不画门极。
const twoTriangles = (x, tag, {gate = false} = {}) => [line(x, 400, x, 336), line(x, 316, x, 250), line(x - 14, 336, x + 14, 336), line(x - 14, 316, x + 14, 316),
  line(x - 12, 336, x - 6, 316), line(x, 336, x - 6, 316), line(x, 316, x + 6, 336), line(x + 12, 316, x + 6, 336), text(x + 18, 340, tag),
  ...(gate ? [line(x + 14, 316, x + 24, 304)] : [])];

test('GTO：门极线上画一道短横穿过，或晶闸管旁印 GTO，认成 gto，端子 A / K / G', async () => {
  const r = await tracePdf(['0.5 w', ...thyristor(150, '-V1', tick), ...thyristor(300, '-V2', () => [text(320, 440, 'GTO')]), ...thyristor(450, '-V3', tick, {flipped: true})].join('\n'));
  assert.deepEqual(brief(r), [['gto', '-V1', 'A=A K=K G=G'], ['gto', '-V2', 'A=A K=K G=G'], ['gto', '-V3', 'K=K A=A G=G']]);
  const v1 = mine(r).find(d => d.tag === '-V1');
  // 门极端子在门极斜线外端 (164, 458) → 页面 y 137；短横也算进元件框里。
  assert.deepEqual(v1.ports.map(p => [p.id, Math.round(p.x), Math.round(p.y)]), [['A', 150, 105], ['K', 150, 129], ['G', 164, 137]]);
  assert.ok(v1.box.x + v1.box.w >= 162);
  assert.ok(v1.evidence.some(e => e.feature.startsWith('generic_gto_triangle_bar_gate_stroke')));
  assert.ok(mine(r).find(d => d.tag === '-V2').evidence.some(e => e.feature === 'generic_gto_text'));
  assert.match(v1.description, /门极可关断晶闸管 GTO，画法按推测/);
  matchSnapshot(SNAP, 'GTO', digest(r));
});

test('GTO 近似反例：短横和门极线平行、短横垂直但没碰到门极线、穿过门极线的是长线、没印字，都仍是普通晶闸管', async () => {
  const r = await tracePdf(['0.5 w', ...thyristor(100, '-V4', beside), ...thyristor(220, '-V5', longCross), ...thyristor(340, '-V6'), ...thyristor(460, '-V9', stub)].join('\n'));
  assert.deepEqual(brief(r).map(d => d.slice(0, 2)), [['thyristor', '-V4'], ['thyristor', '-V5'], ['thyristor', '-V6'], ['thyristor', '-V9']]);
});

test('DIAC：两道横杠间两个反向三角形、没有门极也没有光箭头，认成 diac，T1 / T2 按画的先后；加了门极仍是双向晶闸管', async () => {
  const r = await tracePdf(['0.5 w', ...twoTriangles(150, '-V7'), ...twoTriangles(300, '-V8', {gate: true})].join('\n'));
  assert.deepEqual(brief(r), [['diac', '-V7', 'T1=T1 T2=T2'], ['triac', '-V8', 'T2=T2 T1=T1 G=G']]);
  const v7 = mine(r).find(d => d.tag === '-V7');
  // T1 在上导线的断口端 (150, 336) → 页面 y 259，T2 在下横杠 (150, 316) → 页面 y 279。
  assert.deepEqual(v7.ports.map(p => [p.id, Math.round(p.x), Math.round(p.y)]), [['T1', 150, 259], ['T2', 150, 279]]);
  assert.match(v7.description, /双向触发二极管 DIAC/);
  matchSnapshot(SNAP, 'DIAC', digest(r));
});

test('元件库和仿真：GTO 按门极未触发、DIAC 按没到转折电压处理，主端子之间都不导通', () => {
  assert.deepEqual(defs.gto.ports.map(p => p[0]), ['A', 'K', 'G']);
  assert.deepEqual(defs.diac.ports.map(p => p[0]), ['T1', 'T2']);
  const lit = (type, a, b) => evaluateCircuit(build().add('G1', 'dc').add('V1', type).add('H1', 'lamp')
    .wire('G1', 'P', 'V1', a).wire('V1', b, 'H1', '1').wire('H1', '2', 'G1', 'N').p).energized.includes('H1');
  assert.equal(lit('gto', 'A', 'K'), false);
  assert.equal(lit('gto', 'K', 'A'), false);
  assert.equal(lit('diac', 'T1', 'T2'), false);
  assert.equal(lit('diac', 'T2', 'T1'), false);
});

// 只写名字的变频器方框：左下角 (bx, by)，宽 60、高 70；上边 L1/L2/L3，下边 U/V/W，右边一列控制端子，间隔 10。
const rect = (x, y, w, h) => `${x} ${y} m ${x + w} ${y} l ${x + w} ${y + h} l ${x} ${y + h} l h S`;
const drive = (bx, by, tag, right) => [
  rect(bx, by, 60, 70), text(bx + 16, by + 32, 'VFD', 7), text(bx - 22, by + 65, tag),
  ...['L1', 'L2', 'L3'].flatMap((t, k) => [line(bx + 12 + 14 * k, by + 70, bx + 12 + 14 * k, by + 100), text(bx + 13 + 14 * k, by + 64, t, 5)]),
  ...['U', 'V', 'W'].flatMap((t, k) => [line(bx + 12 + 14 * k, by, bx + 12 + 14 * k, by - 30), text(bx + 13 + 14 * k, by + 2, t, 5)]),
  ...right.flatMap((t, k) => [line(bx + 60, by + 62 - 10 * k, bx + 90, by + 62 - 10 * k), text(bx + 55 - 1.5 * t.length, by + 63 - 10 * k, t, 5)])];
const one = async (tag, right) => tracePdf(['0.5 w', ...drive(60, 400, tag, right)].join('\n'), {height: 595});

test('变频器控制端子的别家叫法：S1/MI2/LI3/A1/FM/AM/SC 和 Y1/MO2/CME/MA/R1B/30C/AC 照对应端子接，端子上显示印的名字', async () => {
  const r1 = await one('-U1', ['S1', 'MI2', 'LI3', 'A1', 'FM', 'AM', 'SC']), r2 = await one('-U2', ['Y1', 'MO2', 'CME', 'MA', 'R1B', '30C', 'AC']);
  assert.deepEqual(brief(r1), [['vfd', '-U1', 'L1=L1 L2=L2 L3=L3 DI1=S1 DI2=MI2 DI3=LI3 AI1=A1 AO1=FM AO2=AM COM=SC U=U V=V W=W']]);
  assert.deepEqual(brief(r2), [['vfd', '-U2', 'L1=L1 L2=L2 L3=L3 DO1=Y1 DO2=MO2 DOCOM=CME RA=MA RB=R1B RC=30C GND=AC U=U V=V W=W']]);
  const d2 = mine(r2)[0];
  assert.match(d2.description, /控制端子 Y1、MO2、CME、MA、R1B、30C、AC 只保留接线，不模拟启停和调速/);
  // 没画的控制端子不算隐藏端子（它们只是这台没接）。
  assert.ok(!d2.hiddenPorts.includes('DO3') && !d2.hiddenPorts.includes('DOCOM'));
  assert.deepEqual(brief(await one('-U3', ['MI8', 'LI1', 'AFM', 'MO4', 'MCM', 'MC', '30A'])),
    [['vfd', '-U3', 'L1=L1 L2=L2 L3=L3 DI8=MI8 DI1=LI1 AO1=AFM DO4=MO4 DOCOM=MCM RC=MC RA=30A U=U V=V W=W']]);
  matchSnapshot(SNAP, '别家端子名', [...digest(r1), ...digest(r2)]);
});

test('变频器端子名近似反例：同一个端子印了两次（S1 和 X1、MCM 和 SE），不认成变频器', async () => {
  assert.deepEqual(brief(await one('-U4', ['S1', 'X1'])), []);
  assert.deepEqual(brief(await one('-U5', ['Y1', 'MCM', 'SE'])), []);
});

test('元件库：三种变频器都有开路集电极输出 DO1–DO4 和公共端 DOCOM，只保留接线', () => {
  for (const type of ['vfd', 'vfd1', 'vfdStatus']) {
    const ids = defs[type].ports.map(p => p[0]);
    for (const id of ['DO1', 'DO2', 'DO3', 'DO4', 'DOCOM']) assert.ok(ids.includes(id), type + ' ' + id);
  }
  assert.match(defs.vfd.behavior, /开路集电极输出DO1–DO4/);
});
