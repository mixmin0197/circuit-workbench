// 变压器与互感器的通用识别（docs/generic-transformers.js）：绕组弧、双圆、穿心圆环三种画法，各有正例和近似反例。
// 一次/二次侧靠端子标记、电压标注、端子号区分，都没有时按位置（上/左为一次侧）并标记待确认。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tracePdf, text} from './helpers/pdf.mjs';
import {matchSnapshot} from './helpers/snapshot.mjs';

const SNAP = 'recognition-transformers';
const page = parts => ['0.5 w', ...parts].join('\n');
const ports = d => d.ports.map(p => p.id + '=' + p.label).join(' ');
const digest = r => r.devices.map(d => ({type: d.type, tag: d.tag, box: d.box, ports: d.ports.map(p => ({id: p.id, label: p.label, x: p.x, y: p.y})),
  evidence: d.evidence, ...(d.primaryGuessed ? {primaryGuessed: true} : {}), ...(d.singleLine ? {singleLine: true} : {})}));
const find = (r, type) => r.devices.filter(d => d.type === type);

// 竖直绕组：左绕组在 x=290 向右鼓，右绕组在 x=310 向左鼓，各 4 个半圆弧，中间两条铁芯线，四根水平引线。
const hump = (x, y, dir) => `${x} ${y} m ${x + 5 * dir} ${y} ${x + 5 * dir} ${y - 8} ${x} ${y - 8} c S`;
const winding = (x, dir) => [330, 322, 314, 306].map(y => hump(x, y, dir));
const leads = ['250 330 m 290 330 l S', '250 298 m 290 298 l S', '310 330 m 350 330 l S', '310 298 m 350 298 l S'];
const core = ['299 332 m 299 296 l S', '301 332 m 301 296 l S'];
const pair = (extra, {left = 1, right = -1} = {}) => page([...winding(290, left), ...winding(310, right), ...core, ...leads, ...extra]);

test('绕组画法：两组相对的绕组弧认成变压器，端子号小的一侧为一次侧', async () => {
  const r = await tracePdf(pair([text(285, 345, '-T1'), text(280, 333, '1'), text(280, 290, '2'), text(316, 333, '3'), text(316, 290, '4')]));
  const [t, ...rest] = find(r, 'transformer');
  assert.ok(t && !rest.length, JSON.stringify(r.devices.map(d => d.type)));
  assert.equal(t.tag, '-T1');
  assert.equal(ports(t), 'P1=1 P2=2 S1=3 S2=4');
  assert.ok(!t.primaryGuessed);
  assert.ok(!r.devices.some(d => d.type === 'reactor'), '绕组不应再被单独认成电感');
  matchSnapshot(SNAP, '绕组 端子号', digest(r));
});

test('绕组画法：没有端子号时按电压标注定一次侧；都没有时按位置并标记待确认', async () => {
  const r = await tracePdf(pair([text(285, 345, '-T1'), text(255, 312, '230V'), text(330, 312, '400V')]));
  const t = find(r, 'transformer')[0];
  assert.ok(t, JSON.stringify(r.devices.map(d => d.type)));
  assert.ok(t.ports.find(p => p.id === 'P1').x > 300, '400V 在右侧，右侧绕组为一次侧');
  const g = find(await tracePdf(pair([text(285, 345, '-T1')])), 'transformer')[0];
  assert.ok(g && g.primaryGuessed && g.ports.find(p => p.id === 'P1').x < 300);
});

test('绕组画法近似反例：同向鼓起的两组绕组（两只电感）、没有 T 位号，都不认成变压器', async () => {
  const same = await tracePdf(pair([text(285, 345, '-T1')], {left: 1, right: 1}));
  assert.ok(!same.devices.some(d => /transformer|TA|TV/i.test(d.type)), JSON.stringify(same.devices.map(d => d.type)));
  const untagged = await tracePdf(pair([text(285, 345, '-L1')]));
  assert.ok(!untagged.devices.some(d => /transformer|TA|TV/i.test(d.type)));
});

// 双圆：圆心 (300,322) 和 (300,310)，半径 8。
const circle = (cx, cy, r) => { const k = 0.5523 * r;
  return `${cx + r} ${cy} m ${cx + r} ${cy + k} ${cx + k} ${cy + r} ${cx} ${cy + r} c ${cx - k} ${cy + r} ${cx - r} ${cy + k} ${cx - r} ${cy} c ` +
    `${cx - r} ${cy - k} ${cx - k} ${cy - r} ${cx} ${cy - r} c ${cx + k} ${cy - r} ${cx + r} ${cy - k} ${cx + r} ${cy} c h S`; };
const rim = Math.sqrt(64 - 16);
const twoCircles = (extra, r2 = 8, cy2 = 310) => page([circle(300, 322, 8), circle(300, cy2, r2), ...extra]);

test('双圆画法：两根进线两根出线的电压互感器，按 A/X、a/x 标记分一次二次', async () => {
  const r = await tracePdf(twoCircles([
    `296 450 m 296 ${322 + rim} l S`, `304 450 m 304 ${322 + rim} l S`, `296 ${310 - rim} m 296 150 l S`, `304 ${310 - rim} m 304 150 l S`,
    text(320, 316, '-TV1'), text(285, 334, 'a'), text(308, 334, 'x'), text(285, 297, 'A'), text(308, 297, 'X')]));
  const t = find(r, 'voltageTV')[0];
  assert.ok(t, JSON.stringify(r.devices.map(d => d.type)));
  assert.equal(ports(t), 'A=A X=X a=a x=x');
  assert.ok(t.ports.find(p => p.id === 'A').y > t.ports.find(p => p.id === 'a').y, '标 A/X 的下圆为一次侧');
  matchSnapshot(SNAP, '双圆 电压互感器', digest(r));
});

test('双圆画法：单线图只有一进一出，认成变压器并注明需在多线图补全', async () => {
  const r = await tracePdf(twoCircles(['300 450 m 300 330 l S', '300 302 m 300 150 l S', text(312, 316, '-T2'), text(312, 335, '10kV'), text(312, 296, '0.69kV')]));
  const t = find(r, 'transformer')[0];
  assert.ok(t && t.singleLine, JSON.stringify(r.devices.map(d => d.type)));
  assert.deepEqual(t.ports.map(p => p.id), ['P1', 'S1']);
  assert.ok(t.ports[0].y < t.ports[1].y, '10kV 在上，上圆为一次侧');
});

test('双圆近似反例：大小不等的两个圆、相距太远的两个圆，都不认成变压器', async () => {
  const lead = ['300 450 m 300 330 l S', '300 150 m 300 280 l S', text(312, 316, '-T2')];
  assert.ok(!(await tracePdf(twoCircles([...lead, '300 306 m 300 280 l S'], 4, 302))).devices.some(d => d.type === 'transformer'));
  assert.ok(!(await tracePdf(twoCircles(lead, 8, 290))).devices.some(d => d.type === 'transformer'));
});

// 穿心电流互感器：竖直导线不断开地穿过圆环，二次引线 S1/S2 从右侧圆周引出。
const r6 = 300 + Math.sqrt(36 - 9);
const ct = (tag, wire = ['300 450 m 300 150 l S']) => page([...wire, circle(300, 300, 6), `${r6} 303 m 340 303 l S`, `${r6} 297 m 340 297 l S`,
  text(342, 304, 'S1'), text(342, 292, 'S2'), text(280, 312, tag)]);

test('穿心电流互感器：导线连续穿过圆环，一次侧为穿心导体，二次侧 S1/S2', async () => {
  const r = await tracePdf(ct('-TA1'));
  const t = find(r, 'currentTA')[0];
  assert.ok(t, JSON.stringify(r.devices.map(d => d.type)));
  assert.deepEqual(t.ports.map(p => p.id), ['P1', 'P2', 'S1', 'S2']);
  assert.deepEqual(t.ports.slice(2).map(p => p.label), ['S1', 'S2']);
  matchSnapshot(SNAP, '穿心电流互感器', digest(r));
});

test('穿心电流互感器近似反例：位号不是 TA、导线在圆环处断开，都不认成电流互感器', async () => {
  assert.ok(!(await tracePdf(ct('-K1'))).devices.some(d => d.type === 'currentTA'));
  assert.ok(!(await tracePdf(ct('-TA1', ['300 450 m 300 306 l S', '300 294 m 300 150 l S']))).devices.some(d => d.type === 'currentTA'));
});

test('互感器的四个端子都接上导线，进连接草稿（二次侧带一只指示灯）', async () => {
  const r = await tracePdf(twoCircles([
    `296 450 m 296 ${322 + rim} l S`, `304 450 m 304 ${322 + rim} l S`, `296 ${310 - rim} m 296 270 l S`, '296 250 m 296 150 l S', `304 ${310 - rim} m 304 150 l S`,
    '286 250 m 306 250 l 306 270 l 286 270 l h S', text(262, 258, '-H1'), text(308, 272, 'X1'), text(308, 244, 'X2'),
    text(320, 316, '-TV1'), text(285, 334, 'A'), text(308, 334, 'X'), text(285, 297, 'a'), text(308, 297, 'x')]));
  const tv = find(r, 'voltageTV')[0];
  assert.ok(tv, JSON.stringify(r.devices.map(d => d.type)));
  const ends = (r.pageCircuit || r.partialCircuit).connections.flatMap(c => [c.from, c.to]).filter(e => e.deviceId === tv.id).map(e => e.port);
  assert.deepEqual([...new Set(ends)].sort(), ['A', 'X', 'a', 'x']);
});
