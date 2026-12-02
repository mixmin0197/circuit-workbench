// 用折线画的变压器绕组（docs/generic-symbols.js 的 polylineWindingHumps，交给 docs/generic-transformers.js 的绕组规则）：
// 有些 CAD 导出时把绕组的每个半圆弧拆成几段短直线。相邻两个弧在弧脚处折返（拐角超过 100°），弧中间转得平缓；
// 每个弧从弧脚到弧脚至少三笔、两个弧脚在同一条底线上、沿底线一路往前、只鼓向一侧。这样的弧和画成曲线的弧一样参与
// 变压器的规则：两组相对的绕组认成变压器，一组带抽头且位号为 T 的认成自耦变压器。
// 近似反例：两组同向鼓起（两只电感）；位号是 L；每个弧只有两笔（锯齿）；弧脚不在同一条线上（台阶）；弧倒退绕回（Ω 形）；鼓得太浅；弧中间贴回底线（W 形）。
// 位号、端子号都是编的，不取自任何实际图纸。PDF 坐标原点在左下角；字高 6，即 H≈6。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tracePdf, text} from './helpers/pdf.mjs';
import {matchSnapshot} from './helpers/snapshot.mjs';

const SNAP = 'recognition-polyline-transformer';
const page = parts => ['0.5 w', ...parts].join('\n');
const KIND = /^(?:transformer|transformerTap|autoTransformer|voltageTV|currentTA|reactor)$/;
const brief = r => r.devices.filter(d => KIND.test(d.type)).map(d => [d.type, d.tag, d.ports.map(p => p.id + '=' + p.label).join(' ')]);
const digest = r => r.devices.filter(d => KIND.test(d.type)).map(d => ({type: d.type, tag: d.tag, box: d.box,
  ports: d.ports.map(p => ({id: p.id, label: p.label, x: p.x, y: p.y})), evidence: d.evidence}));
const poly = pts => pts.map(([x, y], k) => `${+x.toFixed(3)} ${+y.toFixed(3)} ${k ? 'l' : 'm'}`).join(' ') + ' S';
// 一个折线弧：从 (x, y) 往下 8，鼓向 dir 一侧 4，半圆拆成 n 段。
const humpPts = (x, y, dir, n = 4) => Array.from({length: n + 1}, (_, k) => { const t = -Math.PI / 2 + Math.PI * k / n;
  return [x + dir * 4 * Math.cos(t), y - 4 - 4 * Math.sin(t)]; });
const YS = [330, 322, 314, 306];
// 一组竖直绕组：whole 时整组一笔，否则每个弧一笔。
const winding = (x, dir, {whole = false, n = 4, shape = humpPts} = {}) => whole
  ? [poly(YS.flatMap((y, k) => shape(x, y, dir, n).slice(k ? 1 : 0)))] : YS.map(y => poly(shape(x, y, dir, n)));
const leads = ['250 330 m 290 330 l S', '250 298 m 290 298 l S', '310 330 m 350 330 l S', '310 298 m 350 298 l S'];
const core = ['299 332 m 299 296 l S', '301 332 m 301 296 l S'];
const swap = s => s.replace(/(-?[\d.]+) (-?[\d.]+) (m|l|c)/g, (_, x, y, op) => `${y} ${x} ${op}`);
const pair = (extra, {left = 1, right = -1, flip = false, ...opts} = {}) => {
  const parts = [...winding(290, left, opts), ...winding(310, right, opts), ...core, ...leads];
  return page([...(flip ? parts.map(swap) : parts), ...extra]);
};
const terms = [text(285, 345, '-T1'), text(280, 333, '1'), text(280, 290, '2'), text(316, 333, '3'), text(316, 290, '4')];

test('折线绕组：两组相对的折线绕组认成变压器，每个弧一笔、整组一笔、弧拆成六段都认，端子号小的一侧为一次侧', async () => {
  const r = await tracePdf(pair(terms));
  assert.deepEqual(brief(r), [['transformer', '-T1', 'P1=1 P2=2 S1=3 S2=4']]);
  matchSnapshot(SNAP, '折线绕组', digest(r));
  assert.deepEqual(brief(await tracePdf(pair(terms, {whole: true}))), [['transformer', '-T1', 'P1=1 P2=2 S1=3 S2=4']]);
  assert.deepEqual(brief(await tracePdf(pair(terms, {n: 6}))).map(d => d[0]), ['transformer']);
});

test('折线绕组：横着画的一样认；一组带抽头、位号为 T 的折线绕组认成自耦变压器', async () => {
  const h = await tracePdf(pair([text(345, 285, '-T2')], {flip: true}));
  assert.deepEqual(brief(h).map(d => d[0] + ' ' + d[1]), ['transformer -T2']);
  // 单个绕组鼓向右，左边两端引线，第二、三个弧之间往左引出抽头。
  const auto = await tracePdf(page([...winding(300, 1, {whole: true}), '260 330 m 300 330 l S', '260 298 m 300 298 l S', '300 314 m 260 314 l S',
    text(312, 340, '-T3'), text(255, 333, '400V'), text(255, 317, '230V'), text(255, 290, '0')]));
  const [a] = brief(auto);
  assert.equal(a[0], 'autoTransformer');
  assert.equal(a[1], '-T3');
  assert.equal(a[2], 'P1=400V N=0 S1=230V');
  matchSnapshot(SNAP, '折线自耦', digest(auto));
});

test('折线绕组近似反例：两组同向鼓起、位号是 L、每个弧只有两笔、弧脚不在一条线上、弧倒退绕回、鼓得太浅、弧中间贴回底线，都不认成变压器', async () => {
  const kinds = async (opts, extra = terms) => brief(await tracePdf(pair(extra, opts))).map(d => d[0]).filter(t => t !== 'reactor');
  assert.deepEqual(await kinds({left: 1, right: 1}), []);
  assert.deepEqual(await kinds({}, [text(285, 345, '-L1')]), []);
  assert.deepEqual(await kinds({n: 2}), []);
  assert.deepEqual(await kinds({n: 2, whole: true}), []);
  // 台阶：每个弧的下脚往旁边错开 1.5。
  const step = (x, y, dir, n) => humpPts(x, y, dir, n).map(([px, py], k) => k === n ? [px + 1.5 * dir, py] : [px, py]);
  assert.deepEqual(await kinds({shape: step}), []);
  // Ω 形：弧先往回走一点再鼓出去，最后又往回落到弧脚。
  const omega = (x, y, dir) => [[x, y], [x + 2 * dir, y + 1.5], [x + 4 * dir, y - 2], [x + 4 * dir, y - 6], [x + 2 * dir, y - 9.5], [x, y - 8]];
  assert.deepEqual(await kinds({shape: omega}), []);
  // 鼓得太浅：弧只鼓出 1.2。
  const flat = (x, y, dir, n) => humpPts(x, y, dir, n).map(([px, py]) => [x + (px - x) * 0.3, py]);
  assert.deepEqual(await kinds({shape: flat}), []);
  // W 形：弧中间缓缓贴回底线再鼓出去（中间那点不够弧脚的拐角）。
  const w = (x, y, dir) => [[0, 0], [2, 1], [2, 2], [1, 2.5], [0, 4], [1, 5.5], [2, 6], [2, 7], [0, 8]].map(([c, a]) => [x + dir * c, y - a]);
  assert.deepEqual(await kinds({shape: w}), []);
});
