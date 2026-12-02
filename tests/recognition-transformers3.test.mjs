// 三绕组变压器和双二次绕组电流互感器（docs/generic-transformers.js）。
// 1. 三圆画法（IEC 60617 S00845）：三个等大的圆两两相交或相切，每个圆一到两根引线。一次侧按端子标记（P1/P2、A/X、1U…）、
//    电压标注、端子号定；都没有时取不和另两个对齐的那个圆（另两个并排或上下摞着），并标记待确认。
// 2. 绕组画法：一组绕组弧对着另一侧并排的两组短绕组弧（同一条基线、互不重叠、都在长绕组的范围里）。
// 3. 双铁芯电流互感器（IEC 61869-2 端子 1S1/1S2、2S1/2S2）：一根不断开的导线穿过并排的两个等大圆环，每个圆环一组二次引线。
// 两个二次绕组按 1S / 2S（或 a-x / da-dn、2U / 3U）的标记编号，没有标记时上或左为 1S，并注明。
// 近似反例：圆大小不等、有一个圆离得远、一个圆三根引线；两组短绕组不在一条基线上、有一组伸出长绕组、并排三组（那是四绕组变压器 transformer4，见 recognition-multiwinding-estop6-envelope-bodydiode）；
// 位号不是 TA；两个圆环大小不等或离得太远；导线在两个圆环之间断开；三个圆环（认成 currentTA3，见 recognition-tabletransposed-estop-ct-damper.test.mjs）；
// 有一个圆环没有二次引线（顺着导线方向的短线不算二次引线）。
// 位号、端子名都是编的，不取自任何实际图纸。PDF 坐标原点在左下角，页高 595；字高 6，即 H≈6。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tracePdf, text} from './helpers/pdf.mjs';
import {matchSnapshot} from './helpers/snapshot.mjs';
import {defs} from '../docs/symbols.js';
import {evaluateCircuit} from '../docs/circuit-solver.js';
import {build} from './helpers/circuit.mjs';

const SNAP = 'recognition-transformers3';
const page = parts => ['0.5 w', ...parts].join('\n');
const KIND = /^(?:transformer|transformer3|currentTA|currentTA2|voltageTV|boxTransformer)$/;
const mine = r => r.devices.filter(d => d.generic && KIND.test(d.type));
const brief = r => mine(r).map(d => [d.type, d.tag, d.ports.map(p => p.id + '=' + p.label).join(' ')]).sort((a, b) => a[1].localeCompare(b[1]));
const at = (r, tag) => Object.fromEntries(mine(r).find(d => d.tag === tag).ports.map(p => [p.id, [Math.round(p.x), Math.round(p.y)]]));
const digest = r => mine(r).map(d => ({type: d.type, tag: d.tag, box: d.box, ports: d.ports.map(p => ({id: p.id, label: p.label, x: p.x, y: p.y})),
  evidence: d.evidence, primaryGuessed: d.primaryGuessed, singleLine: d.singleLine})).sort((a, b) => a.tag.localeCompare(b.tag));
const line = (x0, y0, x1, y1) => `${x0} ${y0} m ${x1} ${y1} l S`;
const circle = (cx, cy, r) => { const k = 0.5523 * r;
  return `${cx + r} ${cy} m ${cx + r} ${cy + k} ${cx + k} ${cy + r} ${cx} ${cy + r} c ${cx - k} ${cy + r} ${cx - r} ${cy + k} ${cx - r} ${cy} c ` +
    `${cx - r} ${cy - k} ${cx - k} ${cy - r} ${cx} ${cy - r} c ${cx + k} ${cy - r} ${cx + r} ${cy - k} ${cx + r} ${cy} c h S`; };

// 三圆：左圆 (300, 316)，右上 (314, 324)，右下 (314, 308)，半径 8。左圆两根引线向左，右边两个圆各两根引线向右，引线离圆心 ±3。
// labels：[左圆两根, 右上两根, 右下两根] 的端子名，印在引线和圆周交点旁；single：每个圆只画中间一根引线；
// r2：右边两个圆的半径；high、low：右上、右下圆的圆心；third：右上圆顶上多画一根引线；mirror：左右镜像（单独的圆在右边）。
const rimX = (r, d) => Math.sqrt(r * r - d * d);
const threeCircles = ({labels = [['P1', 'P2'], ['1S1', '1S2'], ['2S1', '2S2']], single = false, r2 = 8, high = [314, 324], low = [314, 308], third = false, mirror = false,
  tag = '-T5', extra = []} = {}) => {
  const m = x => mirror ? 614 - x : x, circles = [[m(300), 316, 8, mirror ? 1 : -1], [m(high[0]), high[1], r2, mirror ? -1 : 1], [m(low[0]), low[1], r2, mirror ? -1 : 1]];
  return page([...circles.flatMap(([cx, cy, r, dir], i) => (single ? [0] : [3, -3]).flatMap((d, k) => {
    const x = cx + dir * rimX(r, d), name = labels[i]?.[single ? 0 : k];
    return [line(x, cy + d, cx + dir * 40, cy + d), ...(name ? [text(dir < 0 ? x - 18 : x + 2, cy + d + (d > 0 ? 1 : -6), name)] : [])];
  })), ...circles.map(([cx, cy, r]) => circle(cx, cy, r)), ...(third ? [line(high[0], high[1] + r2, high[0], 360)] : []), text(290, 336, tag), ...extra]);
};

test('三圆画法：三个两两相交的等圆认成 transformer3，按 P1/P2 和 1S/2S 标记分一次侧和两个二次绕组', async () => {
  const r = await tracePdf(threeCircles());
  assert.deepEqual(brief(r), [['transformer3', '-T5', 'P1=P1 P2=P2 1S1=1S1 1S2=1S2 2S1=2S1 2S2=2S2']]);
  // 页面坐标 y = 595 − PDF y。左圆引线 y 319 / 313 → 276 / 282，右上圆 327 / 321 → 268 / 274。
  assert.deepEqual(at(r, '-T5'), {P1: [292, 276], P2: [292, 282], '1S1': [322, 268], '1S2': [322, 274], '2S1': [322, 284], '2S2': [322, 290]});
  assert.ok(!mine(r)[0].primaryGuessed);
  matchSnapshot(SNAP, '三圆 标记', digest(r));
});

test('三圆画法：标记写在哪个圆上就按哪个圆分，不看位置；2S 印在上面的圆时，1S 端口跟着标记落在下面的圆', async () => {
  const r = await tracePdf(threeCircles({labels: [['1S1', '1S2'], ['2S1', '2S2'], ['P1', 'P2']]}));
  assert.deepEqual(brief(r), [['transformer3', '-T5', 'P1=P1 P2=P2 1S1=1S1 1S2=1S2 2S1=2S1 2S2=2S2']]);
  const p = at(r, '-T5');
  assert.deepEqual([p.P1, p['1S1'], p['2S1']], [[322, 284], [292, 276], [322, 268]]);
});

test('三圆画法：位号是 TA、一次侧印 P1 / P2 时认成双二次绕组电流互感器 currentTA2', async () => {
  assert.deepEqual(brief(await tracePdf(threeCircles({tag: '-TA9'}))), [['currentTA2', '-TA9', 'P1=P1 P2=P2 1S1=1S1 1S2=1S2 2S1=2S1 2S2=2S2']]);
});

test('三圆画法：没有任何标记时，一次侧取不和另两个对齐的圆，标记待确认；单线图每个圆一根引线', async () => {
  const r = await tracePdf(threeCircles({labels: [], tag: '-T7'}));
  const t = mine(r)[0];
  assert.deepEqual(brief(r).map(d => d[0] + ' ' + d[1]), ['transformer3 -T7']);
  assert.ok(t.primaryGuessed);
  assert.deepEqual(at(r, '-T7').P1, [292, 276]);
  // 镜像过来，单独的圆在右边，一次侧跟着在右边，不是按“左为一次侧”。
  assert.deepEqual(at(await tracePdf(threeCircles({labels: [], tag: '-T7', mirror: true})), '-T7').P1, [322, 276]);
  const one = await tracePdf(threeCircles({single: true, labels: [['10kV'], [], []], tag: '-T8', extra: [text(326, 326, '0.69kV'), text(326, 300, '0.4kV')]}));
  const s = mine(one)[0];
  assert.ok(s && s.type === 'transformer3' && s.singleLine, JSON.stringify(brief(one)));
  assert.deepEqual(s.ports.map(p => p.id), ['P1', '1S1', '2S1']);
});

// 绕组：左边一组 7 个向右鼓的半圆弧（x = 290，y 350..294），右边并排两组各 3 个向左鼓的（x = 310，上 350..326，下 318..294），
// 中间两条铁芯线，每组两头各一根水平引线；左边印 400V，右边两组各印 230V、24V。shift：右下那组的基线右移多少。
const hump = (x, y, dir) => `${x} ${y} m ${x + 5 * dir} ${y} ${x + 5 * dir} ${y - 8} ${x} ${y - 8} c S`;
// drop：右下那组往下挪多少（挪出左边绕组的范围）；third：左边绕组加长到 11 个弧，右边并排三组。
const windings = ({shift = 0, drop = 0, third = false, tag = '-T6'} = {}) => {
  const left = Array.from({length: third ? 11 : 7}, (_, i) => 350 - 8 * i), bottom = left.at(-1) - 8;
  const groups = third ? [350, 318, 286] : [350, 318 - drop];
  return page([...left.map(y => hump(290, y, 1)), line(250, 350, 290, 350), line(250, bottom, 290, bottom),
    ...groups.flatMap((top, i) => { const x = 310 + (i === 1 ? shift : 0);
      return [...[top, top - 8, top - 16].map(y => hump(x, y, -1)), line(x, top, 350, top), line(x, top - 24, 350, top - 24)]; }),
    line(299, 352, 299, bottom - 2), line(301, 352, 301, bottom - 2), text(285, 360, tag), text(255, 324, '400V'), text(330, 340, '230V'), text(330, 306, '24V')]);
};

test('绕组画法：一组绕组对着并排的两组短绕组认成 transformer3，按电压定一次侧，二次没有标记时上面为 1S 并注明', async () => {
  const r = await tracePdf(windings());
  assert.deepEqual(brief(r), [['transformer3', '-T6', 'P1=P1 P2=P2 1S1=1S1 1S2=1S2 2S1=2S1 2S2=2S2']]);
  assert.deepEqual(at(r, '-T6'), {P1: [290, 245], P2: [290, 301], '1S1': [310, 245], '1S2': [310, 269], '2S1': [310, 277], '2S2': [310, 301]});
  assert.match(mine(r)[0].description, /两个二次绕组按位置编号/);
  assert.ok(!r.devices.some(d => d.type === 'reactor'), '绕组不应再被单独认成电感');
  matchSnapshot(SNAP, '三绕组 绕组弧', digest(r));
});

// 双铁芯电流互感器：竖直导线 x = 300 从 450 到 150 不断开，圆环圆心 (300, 320) 和 (300, 296)，半径 6；每个圆环右边两根二次引线，
// 离圆心 ±3。names：上、下圆环二次引线旁印的端子名。
const rx = 300 + rimX(6, 3);
// radii：各圆环半径（默认都是 6）；extra：附加笔画。
const twoCore = ({names = [['1S1', '1S2'], ['2S1', '2S2']], tag = '-TA3', wire = [line(300, 450, 300, 150)], rings = [320, 296], radii = [], bare = [], extra = []} = {}) => page([...wire,
  ...rings.map((y, i) => circle(300, y, radii[i] || 6)), ...extra, ...rings.flatMap((y, i) => bare.includes(i) ? [] : [line(300 + rimX(radii[i] || 6, 3), y + 3, 340, y + 3), line(300 + rimX(radii[i] || 6, 3), y - 3, 340, y - 3),
    ...(names[i] ? [text(310, y + 4, names[i][0]), text(310, y - 7, names[i][1])] : [])]), text(302, 340, 'P1'), text(302, 252, 'P2'), text(276, 330, tag)]);

test('双铁芯电流互感器：导线穿过并排的两个圆环认成 currentTA2，一次侧为穿心导体，二次按 1S / 2S 标记分组', async () => {
  const r = await tracePdf(twoCore());
  assert.deepEqual(brief(r), [['currentTA2', '-TA3', 'P1=P1 P2=P2 1S1=1S1 1S2=1S2 2S1=2S1 2S2=2S2']]);
  // 上圆环顶 326 → 269，下圆环底 290 → 305。
  assert.deepEqual(at(r, '-TA3'), {P1: [300, 269], P2: [300, 305], '1S1': [306, 272], '1S2': [306, 278], '2S1': [306, 296], '2S2': [306, 302]});
  assert.ok(!r.devices.some(d => d.type === 'currentTA'), '两个圆环不应再各认成一只电流互感器');
  matchSnapshot(SNAP, '双铁芯电流互感器', digest(r));
  const swapped = await tracePdf(twoCore({names: [['2S1', '2S2'], ['1S1', '1S2']]}));
  assert.deepEqual(at(swapped, '-TA3')['1S1'], [306, 296]);
  // 只有上面一组印了 2S，下面那组就是 1S。
  assert.deepEqual(at(await tracePdf(twoCore({names: [['2S1', '2S2'], null]})), '-TA3')['1S1'], [306, 296]);
  const plain = await tracePdf(twoCore({names: []}));
  assert.match(mine(plain)[0].description, /两组二次绕组按位置编号/);
});

test('三圆近似反例：大小不等、一个圆离得远、一个圆有三根引线，都不认成 transformer3', async () => {
  for (const [k, o] of Object.entries({unequal: {r2: 5, high: [311, 322], low: [311, 310]}, far: {low: [334, 300]}, third: {third: true}})) {
    const r = await tracePdf(threeCircles(o));
    assert.ok(!mine(r).some(d => d.type === 'transformer3'), k + ' ' + JSON.stringify(brief(r)));
  }
});

test('绕组近似反例：两组短绕组不在一条基线上、有一组伸出长绕组的范围、并排三组、位号不是 T，都不认成 transformer3', async () => {
  for (const o of [{shift: 4}, {drop: 16}, {third: true}])
    assert.ok(!mine(await tracePdf(windings(o))).some(d => d.type === 'transformer3'), JSON.stringify(o));
  // 并排三组如今合成四绕组变压器。
  assert.deepEqual((await tracePdf(windings({third: true}))).devices.filter(d => d.generic).map(d => d.type + ' ' + d.tag), ['transformer4 -T6']);
  assert.deepEqual(brief(await tracePdf(windings({tag: '-L6'}))), []);
});

test('双铁芯近似反例：位号不是 TA、导线在两个圆环之间断开、三个圆环、有一个圆环没有二次引线，都不认成 currentTA2', async () => {
  const cases = {
    tag: twoCore({tag: '-K3'}),
    tagTV: twoCore({tag: '-TV3'}),
    unequal: twoCore({radii: [6.5, 5]}),
    apart: twoCore({rings: [340, 296]}),
    vstub: twoCore({bare: [1], extra: [line(306, 296, 306, 270)]}),
    broken: twoCore({wire: [line(300, 450, 300, 309), line(300, 307, 300, 150)]}),
    three: twoCore({rings: [344, 320, 296], names: [['1S1', '1S2'], ['2S1', '2S2'], ['3S1', '3S2']]}),
    bare: twoCore({bare: [1]}),
  };
  for (const [k, parts] of Object.entries(cases)) {
    const r = await tracePdf(parts);
    assert.ok(!r.devices.some(d => d.type === 'currentTA2'), k + ' ' + JSON.stringify(brief(r)));
  }
});

test('元件库：三绕组变压器一次侧得电后两个二次绕组各自输出；双二次绕组电流互感器一次侧穿心导通', () => {
  assert.deepEqual(defs.transformer3.ports.map(p => p[0]), ['P1', 'P2', '1S1', '1S2', '2S1', '2S2']);
  assert.deepEqual(defs.currentTA2.ports.map(p => p[0]), ['P1', 'P2', '1S1', '1S2', '2S1', '2S2']);
  const t3 = (on = true) => evaluateCircuit(build().add('G1', 'ac', {state: on}).add('T1', 'transformer3').add('H1', 'lamp').add('H2', 'lamp')
    .wire('G1', 'P', 'T1', 'P1').wire('G1', 'N', 'T1', 'P2').wire('T1', '1S1', 'H1', '1').wire('H1', '2', 'T1', '1S2')
    .wire('T1', '2S1', 'H2', '1').wire('H2', '2', 'T1', '2S2').p).energized;
  assert.deepEqual(['H1', 'H2'].filter(h => t3().includes(h)), ['H1', 'H2']);
  assert.deepEqual(['H1', 'H2'].filter(h => t3(false).includes(h)), []);
  const ct = evaluateCircuit(build().add('G1', 'dc').add('TA1', 'currentTA2').add('H1', 'lamp')
    .wire('G1', 'P', 'TA1', 'P1').wire('TA1', 'P2', 'H1', '1').wire('H1', '2', 'G1', 'N').p).energized;
  assert.ok(ct.includes('H1'));
});
