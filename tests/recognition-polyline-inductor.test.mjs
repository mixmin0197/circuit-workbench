// 用折线画的电感：有些 CAD 导出时把每个半圆弧拆成几段短直线。沿导线连续三个以上这样的“折线弧”，都从导线轴上起、落回轴上，
// 鼓向同一侧，认成电感 / 电抗器；每个弧单独一笔或整串一笔都认。
// 近似反例：只有两个折线弧；每个弧只有两笔（尖角）；弧一左一右交替（像波浪）；位号是 K；每段折到导线另一侧（Z 字）；
// 扁得贴着导线；弧脚没回到导线上；弧绕过了弧脚（Ω 形）；弧顶多一根小刺；三笔画的方形凸起。
// 位号都是编的，不取自任何实际图纸。PDF 坐标原点在左下角；文字高 6，即识别器里的 H≈6。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tracePdf, text} from './helpers/pdf.mjs';
import {matchSnapshot} from './helpers/snapshot.mjs';

const SNAP = 'recognition-polyline-inductor';
// 一条 +24V→0V 支路，导线在 top 和 bottom 之间断开。
const page = (symbol, {x = 300, top = 340, bottom = 300} = {}) => ['0.5 w',
  '200 450 m 600 450 l S', '200 150 m 600 150 l S', text(205, 455, '+24V'), text(205, 140, '0V'),
  `${x} 450 m ${x} ${top} l S`, `${x} ${bottom} m ${x} 150 l S`, ...symbol].join('\n');
const brief = r => r.devices.map(d => [d.type, d.tag, (d.ports || []).map(p => p.id).join('/')]);
const digest = r => r.devices.map(d => ({type: d.type, tag: d.tag, box: d.box, ports: d.ports.map(p => ({id: p.id, x: p.x, y: p.y})), evidence: d.evidence}));
// 一个折线弧的各点：从 (x, y) 起，向下走 10，鼓向 side 一侧（1 右、-1 左），半圆拆成 n 段。
const humpPts = (x, y, {n = 4, side = 1} = {}) => Array.from({length: n + 1}, (_, k) => { const t = -Math.PI / 2 + Math.PI * k / n;
  return [+(x + side * 5 * Math.cos(t)).toFixed(3), +(y - 5 - 5 * Math.sin(t)).toFixed(3)]; });
const poly = pts => pts.map(([x, y], k) => `${x} ${y} ${k ? 'l' : 'm'}`).join(' ') + ' S';
const humps = (ys, opts = {}, sides = ys.map(() => 1)) => ys.map((y, k) => poly(humpPts(300, y, {...opts, side: sides[k]})));

test('折线电感：四个折线弧，各自一笔或整串一笔，鼓向同一侧，认成电感', async () => {
  const each = await tracePdf(page([...humps([340, 330, 320, 310]), text(312, 318, '-L5')]));
  assert.deepEqual(brief(each), [['reactor', '-L5', '1/2']]);
  const chain = await tracePdf(page([poly([340, 330, 320, 310].flatMap((y, k) => humpPts(300, y, {n: 6, side: -1}).slice(k ? 1 : 0))), text(312, 318, '-L6')]));
  assert.deepEqual(brief(chain), [['reactor', '-L6', '1/2']]);
  matchSnapshot(SNAP, '折线电感', digest(each));
});

test('折线电感近似反例：只有两个弧、每个弧只有两笔、一左一右交替、位号是 K，都不认成电感', async () => {
  const kinds = async (symbol, opts) => brief(await tracePdf(page(symbol, opts))).map(d => d[0]);
  assert.ok(!(await kinds([...humps([340, 330]), text(312, 330, '-L7')], {bottom: 320})).includes('reactor'));
  assert.ok(!(await kinds([...humps([340, 330, 320, 310], {n: 2}), text(312, 318, '-L8')])).includes('reactor'));
  assert.ok(!(await kinds([...humps([340, 330, 320, 310], {}, [1, -1, 1, -1]), text(312, 318, '-L9')])).includes('reactor'));
  assert.ok(!(await kinds([...humps([340, 330, 320, 310]), text(312, 318, '-K5')])).includes('reactor'));
});

test('折线电感近似反例：每段折到导线另一侧（Z 字）、扁得贴着导线、弧脚没回到导线上、弧绕过了弧脚（Ω 形）、弧顶多一根小刺、方形凸起', async () => {
  const kinds = async symbol => brief(await tracePdf(page([...symbol, text(312, 318, '-L4')]))).map(d => d[0]);
  const ys = [340, 330, 320, 310];
  const z = y => poly([[300, y], [302.5, y - 3], [297.5, y - 7], [300, y - 10]]);
  const flat = y => poly(humpPts(300, y).map(([x, yy]) => [300 + (x - 300) * 0.3, yy]));
  const lifted = y => poly(humpPts(300, y).map(([x, yy], k) => k ? [x, yy] : [x + 2, yy]));
  const omega = y => poly([[300, y], [302, y + 1.5], [305, y - 2], [305, y - 8], [302, y - 11.5], [300, y - 10]]);
  const spur = y => [poly(humpPts(300, y)), poly([[305, y - 5], [308, y - 5]])];
  const square = y => poly([[300, y], [308, y], [308, y - 9], [300, y - 9]]);
  for (const draw of [z, flat, lifted, omega, spur, square]) assert.ok(!(await kinds(ys.flatMap(draw))).includes('reactor'), draw.name);
});
