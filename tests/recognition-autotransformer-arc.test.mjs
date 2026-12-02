// 自耦变压器的单线图画法（docs/generic-transformers.js，IEC 60617 S00846 画法一）：一个圆，圆上伸出一段等半径的圆弧，
// 像两个相交的等圆只画了第二个圆在第一个圆外面的部分。圆上的引线是绕组两端（单线图只有一根），圆弧顶上的引线是抽头。
// 输入输出按两根引线旁的电压定，电压高的一侧为输入；没有电压时按圆圈一侧为输入（降压接法）并标记待确认。
// 圆上有两根引线时，标 0/N/X 或电压为 0 的为公共端 N，都没有时取离圆弧远的一根并标记待确认。
// 斜着画（圆弧伸向一角）也认：抽头引线可以从圆弧顶斜着引出，也可以从圆弧最高处竖直引出；斜着的引线也算引线。
// 近似反例：圆弧半径和圆不同；圆弧两端不在圆上；位号不是 T；圆弧顶上没有引线；斜着时圆弧短了一截，或画的是圆里面那一段。
// 位号、电压都是编的，不取自任何实际图纸。PDF 坐标原点在左下角，页高 595，识别结果的端子坐标按页面向下为正；字高 6，即 H≈6。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tracePdf, text} from './helpers/pdf.mjs';
import {matchSnapshot} from './helpers/snapshot.mjs';

const SNAP = 'recognition-autotransformer-arc';
const page = parts => ['0.5 w', ...parts].join('\n');
const KIND = /^(?:transformer|transformerTap|autoTransformer|voltageTV|currentTA)$/;
const mine = r => r.devices.filter(d => d.generic && KIND.test(d.type));
const ports = d => d.ports.map(p => p.id + '=' + p.label).join(' ');
const digest = r => mine(r).map(d => ({type: d.type, tag: d.tag, box: d.box, ports: d.ports.map(p => ({id: p.id, label: p.label, x: p.x, y: p.y})),
  hiddenPorts: d.hiddenPorts, singleLine: d.singleLine, commonGuessed: d.commonGuessed, evidence: d.evidence, description: d.description}));
const line = (x0, y0, x1, y1) => `${x0} ${y0} m ${x1} ${y1} l S`;
const f = v => v.toFixed(3);
// 圆心 (cx,cy)、半径 r 的圆弧，从角 a0 到 a1（度，逆时针为正），每段不超过 90°，画成一条路径。
const arc = (cx, cy, r, a0, a1) => {
  const n = Math.ceil(Math.abs(a1 - a0) / 90), step = (a1 - a0) / n * Math.PI / 180, k = 4 / 3 * Math.tan(step / 4);
  const P = t => [cx + r * Math.cos(t), cy + r * Math.sin(t)];
  let t = a0 * Math.PI / 180, out = `${f(P(t)[0])} ${f(P(t)[1])} m`;
  for (let i = 0; i < n; i++, t += step) {
    const [x0, y0] = P(t), [x1, y1] = P(t + step);
    out += ` ${f(x0 - k * r * Math.sin(t))} ${f(y0 + k * r * Math.cos(t))} ${f(x1 + k * r * Math.sin(t + step))} ${f(y1 - k * r * Math.cos(t + step))} ${f(x1)} ${f(y1)} c`;
  }
  return out + ' S';
};
const circle = (cx, cy, r) => arc(cx, cy, r, 0, 360).replace(' S', ' h S');
// 圆心 (300,320)、半径 8；圆弧圆心在上方 d 处，从左交点经顶点到右交点。
const upArc = (d = 8, r2 = 8) => { const h = d / 2, a = Math.atan2(-h, -Math.sqrt(r2 * r2 - h * h)) * 180 / Math.PI;
  return arc(300, 320 + d, r2, a + 360, -180 - a + 360 - 360); };
const auto = (extra, {d = 8, r2 = 8, tap = true, bottom = true} = {}) => page([circle(300, 320, 8), upArc(d, r2),
  ...(bottom ? [line(300, 312, 300, 285)] : []), ...(tap ? [line(300, 320 + d + r2, 300, 365)] : []), ...extra]);

test('单线图：圆下一根进线，圆弧顶一根出线，没有电压时按圆圈一侧为输入，P1 在圆上、S1 在圆弧顶', async () => {
  const r = await tracePdf(auto([text(318, 330, '-T1')]));
  const [t, ...rest] = mine(r);
  assert.ok(t && !rest.length, JSON.stringify(r.devices.map(d => [d.type, d.tag])));
  assert.equal(t.type, 'autoTransformer');
  assert.equal(t.tag, '-T1');
  assert.deepEqual(t.ports.map(p => [p.id, Math.round(p.x), Math.round(p.y)]), [['P1', 300, 283], ['S1', 300, 258]]);
  assert.deepEqual(t.hiddenPorts, ['N', 'S2', 'S3']);
  assert.equal(t.singleLine, true);
  assert.match(t.evidence[0].feature, /circle_arc_position/);
  assert.match(t.description, /圆圈一侧为输入推定/);
  matchSnapshot(SNAP, '单线图 无电压', digest(r));
});

test('电压决定输入：圆上 400、圆弧顶 230 为降压；圆上 230、圆弧顶 400 为升压，P1 换到圆弧顶', async () => {
  const down = mine(await tracePdf(auto([text(318, 330, '-T2'), text(304, 290, '400'), text(304, 355, '230')])))[0];
  assert.equal(ports(down), 'P1=400 S1=230');
  assert.match(down.evidence[0].feature, /circle_arc_voltages/);
  const up = mine(await tracePdf(auto([text(318, 330, '-T3'), text(304, 290, '230'), text(304, 355, '400')])))[0];
  assert.equal(ports(up), 'P1=400 S1=230');
  assert.equal(Math.round(up.ports[0].y), 258);
  assert.doesNotMatch(up.description, /推定/);
});

test('多线图：圆上两根引线，标 N 的一根为公共端；都不标时离圆弧远的一根为 N 并标记待确认', async () => {
  const sides = [line(292, 320, 270, 320), line(300, 312, 300, 285)];
  const marked = mine(await tracePdf(auto([...sides, text(318, 330, '-T4'), text(283, 323, 'N')], {bottom: false})))[0];
  assert.deepEqual(marked.ports.map(p => [p.id, Math.round(p.x), Math.round(p.y)]), [['P1', 300, 283], ['N', 291, 275], ['S1', 300, 258]]);
  assert.ok(!marked.commonGuessed && !marked.singleLine);
  const plain = mine(await tracePdf(auto([...sides, text(318, 330, '-T5')], {bottom: false})))[0];
  assert.equal(plain.ports.find(p => p.id === 'N').y, 283);
  assert.equal(plain.commonGuessed, true);
  assert.match(plain.description, /离圆弧远/);
});

test('近似反例：圆弧半径和圆不同、圆弧两端不在圆上、位号不是 T、圆弧顶没有引线，都不认成自耦变压器', async () => {
  assert.deepEqual(mine(await tracePdf(auto([text(318, 330, '-T1')], {r2: 12}))), []);
  assert.deepEqual(mine(await tracePdf(page([circle(300, 320, 8), arc(300, 338, 8, 200, -20), line(300, 312, 300, 285), line(300, 346, 300, 365), text(318, 330, '-T1')]))), []);
  assert.deepEqual(mine(await tracePdf(auto([text(318, 330, '-K1')]))), []);
  assert.deepEqual(mine(await tracePdf(auto([text(318, 330, '-T1')], {tap: false}))), []);
});

test('近似反例：圆弧几乎和圆重合、圆上没有引线、圆上有三根引线，都不认成自耦变压器', async () => {
  assert.deepEqual(mine(await tracePdf(auto([text(318, 330, '-T1')], {d: 3}))), []);
  assert.deepEqual(mine(await tracePdf(auto([text(318, 330, '-T1')], {bottom: false}))), []);
  assert.deepEqual(mine(await tracePdf(auto([line(292, 320, 270, 320), line(308, 320, 330, 320), text(318, 340, '-T1')]))), []);
});

// 斜着画：圆心 (300,320)、半径 8，圆弧圆心在右上 45° 方向 d=8 处。
const DIAG = Math.SQRT1_2, o2 = [300 + 8 * DIAG, 320 + 8 * DIAG];
// 从下交点经右上顶点到上交点（相对圆弧圆心的角度，逆时针）。
const diagArc = (r2 = 8, trim = 0) => { const base = 45, half = 120; return arc(o2[0], o2[1], r2, base - half + trim, base + half); };
const apex = [o2[0] + 8 * DIAG, o2[1] + 8 * DIAG];

test('斜着画：圆弧伸向右上，抽头从圆弧顶斜着引出或从圆弧最高处竖直引出，都认成自耦变压器', async () => {
  const slant = await tracePdf(page([circle(300, 320, 8), diagArc(), line(300, 312, 300, 285), line(apex[0], apex[1], apex[0] + 15, apex[1] + 15), text(330, 312, '-T6'),
    text(304, 290, '400'), text(apex[0] + 6, apex[1] + 8, '230')]));
  const [a, ...rest] = mine(slant);
  assert.ok(a && !rest.length, JSON.stringify(slant.devices.map(d => [d.type, d.tag])));
  assert.equal(a.type, 'autoTransformer');
  assert.equal(ports(a), 'P1=400 S1=230');
  assert.match(a.evidence[0].feature, /circle_arc_voltages/);
  matchSnapshot(SNAP, '斜着画 斜引线', digest(slant));
  // 竖直引线接在圆弧最高处 (o2x, o2y + 8)。
  const up = mine(await tracePdf(page([circle(300, 320, 8), diagArc(), line(300, 312, 300, 285), line(o2[0], o2[1] + 8, o2[0], 365), text(330, 312, '-T7')])));
  assert.deepEqual(up.map(d => [d.type, d.tag, d.ports.map(p => [p.id, Math.round(p.x), Math.round(p.y)])]),
    [['autoTransformer', '-T7', [['P1', 300, 283], ['S1', Math.round(o2[0]), Math.round(595 - o2[1] - 8)]]]]);
});

test('斜着画近似反例：圆弧半径和圆不同、圆弧短了一截、圆弧画在圆里面那一段、位号不是 T、圆弧上没有引线，都不认成自耦变压器', async () => {
  const tap = line(apex[0], apex[1], apex[0] + 15, apex[1] + 15), bottom = line(300, 312, 300, 285);
  assert.deepEqual(mine(await tracePdf(page([circle(300, 320, 8), arc(o2[0], o2[1], 8, 165, 285), bottom, tap, text(330, 312, '-T1')]))), []);
  assert.deepEqual(mine(await tracePdf(page([circle(300, 320, 8), diagArc(11), bottom, tap, text(330, 312, '-T1')]))), []);
  assert.deepEqual(mine(await tracePdf(page([circle(300, 320, 8), diagArc(8, 40), bottom, tap, text(330, 312, '-T1')]))), []);
  assert.deepEqual(mine(await tracePdf(page([circle(300, 320, 8), diagArc(), bottom, tap, text(330, 312, '-K1')]))), []);
  assert.deepEqual(mine(await tracePdf(page([circle(300, 320, 8), diagArc(), bottom, text(330, 312, '-T1')]))), []);
});
