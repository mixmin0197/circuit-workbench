// 自耦变压器和带抽头的变压器（docs/generic-transformers.js）。
// 1. 自耦变压器（IEC 60617 S00847 画法二）：只有一组绕组弧，对面没有绕组，两端各一根引线，绕组中间（两个半圆弧的接点）
//    再引出一到三根抽头，抽头引线朝绕组鼓起的反方向走。位号 T。公共端 N 按三种办法定：各端子旁的电压从一端到另一端单调
//    （0V 或最低电压的一端为公共端）；只有一端标 0/N/X；都没有时取离抽头远的一端，并标记待确认。整个绕组按输入（降压接法）认。
// 2. 带抽头的变压器：两组相对的绕组弧，其中一组或两组中间有一到三根抽头，一次侧抽头记 PT1–PT3，二次侧记 ST1–ST3。
// 近似反例：位号不是 T；抽头引线朝绕组鼓起的一侧走；引线不在两个半圆弧的接点上；超过三根抽头；没有抽头的单组绕组。
// 位号、电压都是编的，不取自任何实际图纸。PDF 坐标原点在左下角，页高 595；字高 6，即 H≈6。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tracePdf, text} from './helpers/pdf.mjs';
import {matchSnapshot} from './helpers/snapshot.mjs';
import {defs} from '../docs/symbols.js';
import {evaluateCircuit} from '../docs/circuit-solver.js';
import {build} from './helpers/circuit.mjs';

const SNAP = 'recognition-transformer-tap';
const page = parts => ['0.5 w', ...parts].join('\n');
const KIND = /^(?:transformer|transformerTap|autoTransformer|voltageTV|currentTA)$/;
const mine = r => r.devices.filter(d => d.generic && KIND.test(d.type));
const ports = d => d.ports.map(p => p.id + '=' + p.label).join(' ');
const digest = r => mine(r).map(d => ({type: d.type, tag: d.tag, box: d.box, ports: d.ports.map(p => ({id: p.id, label: p.label, x: p.x, y: p.y})),
  hiddenPorts: d.hiddenPorts, evidence: d.evidence, commonGuessed: d.commonGuessed, description: d.description}));
const line = (x0, y0, x1, y1) => `${x0} ${y0} m ${x1} ${y1} l S`;
// 竖直绕组的半圆弧：从 (x,y) 向 dir 一侧鼓出 5，到 (x,y-8)。
const hump = (x, y, dir) => `${x} ${y} m ${x + 5 * dir} ${y} ${x + 5 * dir} ${y - 8} ${x} ${y - 8} c S`;
const winding = (x, dir, ys = [330, 322, 314, 306]) => ys.map(y => hump(x, y, dir));
// 单组绕组在 x=290 向右鼓，两端引线在 y=330、298，从左边进来；抽头引线也从左边进来。
const auto = (taps, extra, ys) => page([...winding(290, 1, ys), line(250, 330, 290, 330), line(250, (ys?.at(-1) ?? 306) - 8, 290, (ys?.at(-1) ?? 306) - 8),
  ...taps.map(y => line(250, y, 290, y)), ...extra]);

test('自耦变压器：一组绕组中间有抽头，电压从 400 到 0 单调，0 的一端为公共端 N，整个绕组为输入', async () => {
  const r = await tracePdf(auto([314], [text(285, 345, '-T1'), text(270, 332, '400'), text(270, 316, '230'), text(270, 300, '0')]));
  const [t, ...rest] = mine(r);
  assert.ok(t && !rest.length, JSON.stringify(r.devices.map(d => d.type)));
  assert.equal(t.type, 'autoTransformer');
  assert.equal(t.tag, '-T1');
  assert.equal(ports(t), 'P1=400 N=0 S1=230');
  assert.deepEqual(t.hiddenPorts, ['S2', 'S3']);
  assert.ok(!t.commonGuessed);
  assert.match(t.evidence[0].feature, /voltages/);
  assert.ok(!r.devices.some(d => d.type === 'reactor'), '绕组不应再被单独认成电感');
  assert.match(t.description, /降压接法/);
  matchSnapshot(SNAP, '自耦 电压', digest(r));
});

test('自耦变压器：电压反过来标（0 在上）时公共端在上；只有一端标 N 时按 N 定公共端，两个抽头按离输入端的远近编 S1、S2', async () => {
  const up = mine(await tracePdf(auto([314], [text(285, 345, '-T1'), text(270, 332, '0V'), text(270, 316, '110V'), text(270, 300, '230V')])))[0];
  assert.equal(ports(up), 'P1=230V N=0V S1=110V');
  assert.ok(up.ports.find(p => p.id === 'N').y < up.ports.find(p => p.id === 'P1').y);
  const r = await tracePdf(auto([322, 314], [text(285, 345, '-T3'), text(280, 300, 'N')]));
  const t = mine(r)[0];
  assert.ok(t && t.type === 'autoTransformer', JSON.stringify(r.devices.map(d => d.type)));
  assert.deepEqual(t.ports.map(p => [p.id, Math.round(p.y)]), [['P1', 265], ['N', 297], ['S1', 273], ['S2', 281]]);
  assert.equal(t.ports.find(p => p.id === 'N').label, 'N');
  assert.ok(!t.commonGuessed);
  assert.deepEqual(t.hiddenPorts, ['S3']);
  // N 标在上端时输入端在下，S1 是离下端近的抽头。
  const flip = mine(await tracePdf(auto([322, 314], [text(285, 345, '-T3'), text(280, 332, 'N')])))[0];
  assert.deepEqual(flip.ports.map(p => [p.id, Math.round(p.y)]), [['P1', 297], ['N', 265], ['S1', 281], ['S2', 273]]);
  // 两端都标了公共端记号，不按记号定。
  assert.ok(mine(await tracePdf(auto([322], [text(285, 345, '-T3'), text(280, 332, 'N'), text(280, 300, 'X')])))[0].commonGuessed);
});

test('自耦变压器：没有电压也没有公共端标记时，取离抽头远的一端为公共端，并标记待确认', async () => {
  const t = mine(await tracePdf(auto([322], [text(285, 345, '-T2')])))[0];
  assert.ok(t && t.type === 'autoTransformer');
  assert.ok(t.commonGuessed);
  assert.equal(Math.round(t.ports.find(p => p.id === 'N').y), 297, '抽头靠上，下端为公共端');
  assert.match(t.description, /请确认/);
  const low = mine(await tracePdf(auto([306], [text(285, 345, '-T2')])))[0];
  assert.equal(Math.round(low.ports.find(p => p.id === 'N').y), 265, '抽头靠下，上端为公共端');
  // 这些情况都不按电压定，仍按位置推定并标待确认：电压不单调（中间最高）、只有一端标了电压、只标端子号 3/2/1（没有 0 也没有 V）、
  // 端子名 U3/U2/U0 里带数字、电压字写在引线延长线上离引线端头三个字高远的地方。
  const guessed = async marks => mine(await tracePdf(auto([314], [text(285, 345, '-T2'), ...marks])))[0].commonGuessed;
  assert.ok(await guessed([text(270, 332, '110V'), text(270, 316, '400V'), text(270, 300, '230V')]), '不单调');
  assert.ok(await guessed([text(270, 332, '230V')]), '只有一端');
  assert.ok(await guessed([text(266, 332, '3'), text(266, 316, '2'), text(266, 300, '1')]), '端子号');
  assert.ok(await guessed([text(270, 332, 'U3'), text(270, 316, 'U2'), text(270, 300, 'U0')]), '端子名');
  assert.ok(await guessed([text(223, 332, '400V'), text(223, 316, '230V'), text(226, 300, '0V')]), '离得远');
  assert.ok(!(await guessed([text(270, 332, '400V'), text(270, 316, '230V'), text(270, 300, '0V')])), '同样的电压字写在引线旁就按电压定');
});

test('自耦变压器：横着画的绕组（向上鼓，引线向下）也认，0.4kV 按 400 计', async () => {
  const hh = x => `${x} 300 m ${x} 306 ${x + 12} 306 ${x + 12} 300 c S`;
  const r = await tracePdf(page([...[270, 282, 294, 306].map(hh), line(270, 300, 270, 260), line(294, 300, 294, 260), line(318, 300, 318, 260),
    text(290, 318, '-T5'), text(272, 285, '0.4kV'), text(296, 275, '230V'), text(320, 265, '0V')]));
  const t = mine(r)[0];
  assert.ok(t && t.type === 'autoTransformer', JSON.stringify(r.devices.map(d => d.type)));
  assert.equal(ports(t), 'P1=0.4kV N=0V S1=230V');
  assert.ok(!t.commonGuessed);
  assert.match(t.evidence[0].feature, /voltages/, '按电压定，不是按 0V 记号定');
  matchSnapshot(SNAP, '自耦 横画', digest(r));
});

test('自耦变压器近似反例：位号不是 T、抽头朝鼓起一侧走、引线不在接点上、超过三根抽头、没有抽头，都不认成自耦变压器', async () => {
  const none = async (parts, why) => { const r = await tracePdf(parts); assert.ok(!r.devices.some(d => d.type === 'autoTransformer'), why + ' ' + JSON.stringify(r.devices.map(d => d.type))); };
  await none(auto([314], [text(285, 345, '-L1')]), '位号 L');
  await none(page([...winding(290, 1), line(250, 330, 290, 330), line(250, 298, 290, 298), line(296, 314, 336, 314), text(285, 345, '-T1')]), '抽头朝鼓起一侧');
  await none(page([...winding(290, 1), line(250, 330, 290, 330), line(250, 298, 290, 298), line(250, 318, 290, 318), text(285, 345, '-T1')]), '引线在半圆弧中间');
  await none(auto([322, 314, 306, 298], [text(285, 345, '-T1')], [330, 322, 314, 306, 298]), '四根抽头');
  await none(auto([], [text(285, 345, '-T1')]), '没有抽头');
  await none(page([...winding(290, 1), line(250, 330, 290, 330), line(250, 298, 290, 298), line(290, 314, 336, 314), text(285, 345, '-T1')]), '抽头从接点朝鼓起一侧走');
  await none(page([...winding(290, 1), line(250, 330, 290, 330), line(250, 298, 290, 298), line(286, 314, 290, 314), text(285, 345, '-T1')]), '接点上只有一小段毛刺');
  await none(page([...winding(290, 1), line(250, 330, 290, 330), line(250, 314, 290, 314), text(285, 345, '-T1')]), '一端没有引线');
});

// 两组相对的绕组：左绕组 x=290 向右鼓，右绕组 x=310 向左鼓，两条铁芯线，四根端头引线。
const pair = (extra) => page([...winding(290, 1), ...winding(310, -1), line(299, 332, 299, 296), line(301, 332, 301, 296),
  line(250, 330, 290, 330), line(250, 298, 290, 298), line(310, 330, 350, 330), line(310, 298, 350, 298), ...extra]);

test('带抽头的变压器：二次绕组中心抽头，认成 transformerTap，抽头记 ST1，按电压定一次侧', async () => {
  const r = await tracePdf(pair([line(310, 314, 350, 314), text(285, 345, '-T6'), text(255, 312, '230V'), text(330, 320, '24V')]));
  const [t, ...rest] = mine(r);
  assert.ok(t && !rest.length, JSON.stringify(r.devices.map(d => d.type)));
  assert.equal(t.type, 'transformerTap');
  assert.equal(ports(t), 'P1=P1 P2=P2 S1=S1 ST1=24V S2=S2');
  assert.deepEqual(t.hiddenPorts, ['PT1', 'PT2', 'PT3', 'ST2', 'ST3']);
  assert.deepEqual(t.taps, [0, 1]);
  matchSnapshot(SNAP, '带抽头 二次中心抽头', digest(r));
});

test('带抽头的变压器：一次绕组两个抽头，记 PT1、PT2；没有抽头时仍是普通变压器；抽头朝铁芯一侧不算', async () => {
  const t = mine(await tracePdf(pair([line(250, 322, 290, 322), line(250, 314, 290, 314), text(285, 345, '-T7'), text(255, 340, '1'), text(330, 340, '3')])))[0];
  assert.ok(t && t.type === 'transformerTap');
  assert.deepEqual(t.ports.map(p => p.id), ['P1', 'PT1', 'PT2', 'P2', 'S1', 'S2']);
  assert.ok(t.ports.find(p => p.id === 'PT1').y < t.ports.find(p => p.id === 'PT2').y, 'PT1 靠 P1');
  const plain = mine(await tracePdf(pair([text(285, 345, '-T7')])))[0];
  assert.equal(plain.type, 'transformer');
  const core = mine(await tracePdf(pair([line(296, 314, 298, 314), text(285, 345, '-T7')])))[0];
  assert.equal(core.type, 'transformer');
  // 抽头在左边绕组，但右边标 400V、左边标 24V：右边是一次侧，左边的抽头记 ST1。
  const right = mine(await tracePdf(pair([line(250, 314, 290, 314), text(285, 345, '-T8'), text(255, 340, '24V'), text(330, 340, '400V')])))[0];
  assert.equal(right.type, 'transformerTap');
  assert.ok(right.ports.find(p => p.id === 'ST1').x < 300 && right.ports.find(p => p.id === 'P1').x > 300);
  // 电压互感器（TV）的绕组中间有引线，不改成带抽头的变压器。
  assert.equal(mine(await tracePdf(pair([line(310, 314, 350, 314), text(285, 345, '-TV1')])))[0].type, 'voltageTV');
});

test('带抽头的变压器：一组绕组超过三个抽头时按普通变压器认（抽头不接）', async () => {
  const ys = [338, 330, 322, 314, 306];
  const t = mine(await tracePdf(page([...winding(290, 1, ys), ...winding(310, -1, ys), line(299, 340, 299, 296), line(301, 340, 301, 296),
    line(250, 338, 290, 338), line(250, 298, 290, 298), line(310, 338, 350, 338), line(310, 298, 350, 298), ...[330, 322, 314, 306].map(y => line(250, y, 290, y)),
    text(285, 352, '-T9')])))[0];
  assert.equal(t?.type, 'transformer');
});

test('元件库：自耦变压器 P1–N 得电后 S1–N 有电；带抽头的变压器从任意两个一次端子得电，抽头之间有电', () => {
  assert.deepEqual(defs.autoTransformer.ports.map(p => p[0]), ['P1', 'N', 'S1', 'S2', 'S3']);
  assert.deepEqual(defs.transformerTap.ports.map(p => p[0]), ['P1', 'PT1', 'PT2', 'PT3', 'P2', 'S1', 'ST1', 'ST2', 'ST3', 'S2']);
  const at = (on, out = 'S1') => evaluateCircuit(build().add('G1', 'ac', {state: on}).add('T1', 'autoTransformer').add('H1', 'lamp')
    .wire('G1', 'P', 'T1', 'P1').wire('G1', 'N', 'T1', 'N').wire('T1', out, 'H1', '1').wire('H1', '2', 'T1', 'N').p).energized;
  assert.ok(at(true).includes('H1'));
  assert.ok(at(true, 'S3').includes('H1'));
  assert.ok(!at(false).includes('H1'));
  const tap = (on, a = 'PT1', b = 'P2') => evaluateCircuit(build().add('G1', 'ac', {state: on}).add('T1', 'transformerTap').add('H1', 'lamp')
    .wire('G1', 'P', 'T1', a).wire('G1', 'N', 'T1', b).wire('T1', 'ST1', 'H1', '1').wire('H1', '2', 'T1', 'S2').p).energized;
  assert.ok(tap(true).includes('H1'));
  assert.ok(tap(true, 'PT2', 'PT3').includes('H1'));
  assert.ok(tap(true, 'PT2', 'PT3').includes('T1'), '从两个抽头得电时变压器本身也算得电');
  assert.ok(!tap(false).includes('H1'));
});
