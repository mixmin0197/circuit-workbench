// 开关执行机构的又三种画法（docs/generic-actuators.js 的 glyphAt），接在联动虚线末端：
// 接近：菱形，一个角在联动线末端，往两侧各一笔、再收到远端一角 → 行程开关（物体离开后复位）。
// 杠杆：从联动线末端斜着伸出一笔，末端接一个小圆（手柄球）→ 保持型开关。
// 曲柄：从联动线末端沿触点方向往一侧画一笔，远端再往外折一笔作手柄（Γ 形）→ 保持型开关。
// 旁边写 PROX / LEVER / CRANK（接近 / 杠杆 / 曲柄）时，没有图形也按旁注定。S 位号的转换触点配杠杆或曲柄认成两位转换开关。
// IEC 符号库网页上的图打不开，这三种图形按常见画法写。位号、端子号都是编的。PDF 坐标原点在左下角；文字高 6，即 H≈6。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tracePdf, text} from './helpers/pdf.mjs';
import {matchSnapshot} from './helpers/snapshot.mjs';

const SNAP = 'recognition-actuators-more';
const page = parts => ['0.5 w', '200 450 m 600 450 l S', '200 150 m 600 150 l S', text(205, 455, '+24V'), text(205, 140, '0V'),
  '300 450 m 300 360 l S', '300 335 m 300 150 l S', ...parts].join('\n');
const brief = r => r.devices.map(d => [d.type, d.tag, d.ports.map(p => p.id).join('/'), d.actuator || '']);
const digest = r => r.devices.map(d => ({type: d.type, tag: d.tag, actuator: d.actuator, ports: d.ports.map(p => ({id: p.id, label: p.label})), evidence: d.evidence}));

// 常开触点：刀片从 (300,360) 铰接，自由端 (292,337)，联动虚线在 y=348 往左到 x=282。
const NO = (tag, glyph, link = true) => ['300 360 m 292 337 l S', text(303, 362, '13'), text(303, 330, '14'), text(250, 365, tag),
  ...(link ? ['[1.5 1.5] 0 d 296 348 m 282 348 l S [] 0 d'] : []), ...glyph];
// 常闭触点：刀片从 (300,335) 铰接越过导线到 (308,360)，带止挡；联动虚线往右到 x=318。
const NC = (tag, glyph, link = true) => ['300 335 m 308 360 l S', '300 360 m 310 360 l S', text(290, 362, '11'), text(290, 330, '12'), text(250, 365, tag),
  ...(link ? ['[1.5 1.5] 0 d 304 348 m 318 348 l S [] 0 d'] : []), ...glyph];
const at = async parts => brief(await tracePdf(page(parts)));
const circle = (cx, cy, r) => { const k = 0.5523 * r;
  return `${cx + r} ${cy} m ${cx + r} ${cy + k} ${cx + k} ${cy + r} ${cx} ${cy + r} c ${cx - k} ${cy + r} ${cx - r} ${cy + k} ${cx - r} ${cy} c ` +
    `${cx - r} ${cy - k} ${cx - k} ${cy - r} ${cx} ${cy - r} c ${cx + k} ${cy - r} ${cx + r} ${cy - k} ${cx + r} ${cy} c h S`; };
const seg = (x0, y0, x1, y1) => `${x0} ${y0} m ${x1} ${y1} l S`;
// 以联动线末端 (fx, fy) 为准往外画；side 为 -1 时往左，1 时往右。
// 接近：对角线长 2s；path 时画成一条闭合路径，否则四笔分开画；open 时缺远端一笔。
const PROX = (fx, side, {fy = 348, s = 3, path = false, open = false} = {}) => { const m = fx + side * s, n = fx + 2 * side * s;
  return path ? [`${fx} ${fy} m ${m} ${fy + s} l ${n} ${fy} l ${m} ${fy - s} l h S`]
    : [seg(fx, fy, m, fy + s), seg(fx, fy, m, fy - s), seg(m, fy + s, n, fy), ...(open ? [] : [seg(m, fy - s, n, fy)])]; };
// 杠杆：斜向一笔长 L（45°），末端接半径 r 的小圆；knob 为 false 时只画斜线。
const LEVER = (fx, side, {fy = 348, L = 5, r = 1.5, knob = true} = {}) => { const d = L / Math.SQRT2, ex = fx + side * d, ey = fy + d, k = r / Math.SQRT2;
  return [seg(fx, fy, ex, ey), ...(knob ? [circle(ex + side * k, ey + k, r)] : [])]; };
// 曲柄：沿触点方向一笔长 arm，远端往外一笔长 handle；back 时线端也加一笔（成了拉拔 / 旋转的样子）。
const CRANK = (fx, side, {fy = 348, arm = 6, handle = 4, back = false} = {}) => [seg(fx, fy, fx, fy + arm), seg(fx, fy + arm, fx + side * handle, fy + arm),
  ...(back ? [seg(fx, fy, fx + side * handle, fy)] : [])];

test('接近、杠杆、曲柄：常开触点上分别认成行程开关、保持型开关、保持型开关', async () => {
  const r = await tracePdf(page(NO('-S1', PROX(282, -1))));
  assert.deepEqual(brief(r), [['limitNO', '-S1', '13/14', 'proximity']]);
  matchSnapshot(SNAP, '接近 常开', digest(r));
  assert.deepEqual(await at(NO('-S2', PROX(282, -1, {path: true}))), [['limitNO', '-S2', '13/14', 'proximity']]);
  const l = await tracePdf(page(NO('-S3', LEVER(282, -1))));
  assert.deepEqual(brief(l), [['switch', '-S3', '1/2', 'lever']]);
  matchSnapshot(SNAP, '杠杆 常开', digest(l));
  const c = await tracePdf(page(NO('-S4', CRANK(282, -1))));
  assert.deepEqual(brief(c), [['switch', '-S4', '1/2', 'crank']]);
  matchSnapshot(SNAP, '曲柄 常开', digest(c));
  assert.deepEqual(await at(NO('-S5', CRANK(282, -1, {arm: -6}))), [['switch', '-S5', '1/2', 'crank']], '手柄朝下也算');
});

test('常闭触点：接近为常闭行程开关，杠杆、曲柄为保持型常闭开关', async () => {
  assert.deepEqual(await at(NC('-S6', PROX(318, 1))), [['limitNC', '-S6', '21/22', 'proximity']]);
  assert.deepEqual(await at(NC('-S7', LEVER(318, 1))), [['switchNC', '-S7', '1/2', 'lever']]);
  assert.deepEqual(await at(NC('-S8', CRANK(318, 1))), [['switchNC', '-S8', '1/2', 'crank']]);
});

test('旁注：PROX / LEVER / CRANK 字样在没有图形时也能定执行机构', async () => {
  assert.deepEqual(await at(NO('-S9', [text(270, 352, 'PROX')], false)), [['limitNO', '-S9', '13/14', 'proximity']]);
  assert.deepEqual(await at(NO('-S10', [text(266, 352, 'LEVER')], false)), [['switch', '-S10', '1/2', 'lever']]);
  assert.deepEqual(await at(NO('-S11', [text(266, 352, 'CRANK')], false)), [['switch', '-S11', '1/2', 'crank']]);
});

test('近似反例：只有斜线没有手柄球、手柄球太大、曲柄两头都有短线、曲柄臂太长、菱形没有联动线，都不改执行机构', async () => {
  assert.deepEqual(await at(NO('-SA1', LEVER(282, -1, {knob: false}))), [['switch', '-SA1', '1/2', '']]);
  assert.deepEqual(await at(NO('-SA1', LEVER(282, -1, {r: 7}))), [['switch', '-SA1', '1/2', '']]);
  assert.deepEqual(await at(NO('-SA1', CRANK(282, -1, {back: true}))).then(x => x[0][3] === 'crank'), false);
  assert.deepEqual(await at(NO('-SA1', CRANK(282, -1, {arm: 14}))), [['switch', '-SA1', '1/2', '']]);
  assert.deepEqual(await at(NO('-SA1', PROX(282, -1), false)), [['switch', '-SA1', '1/2', '']]);
});

test('近似反例：菱形远端两笔不收拢或缺一笔、手柄球离开斜线末端、曲柄手柄朝里折，都不认成对应的操作件', async () => {
  const kind = async glyph => (await at(NO('-SA2', glyph)))[0][3];
  assert.notEqual(await kind([seg(282, 348, 279, 351), seg(282, 348, 279, 345), seg(279, 351, 276, 354), seg(279, 345, 276, 342)]), 'proximity');
  assert.notEqual(await kind(PROX(282, -1, {open: true})), 'proximity');
  assert.notEqual(await kind([seg(282, 348, 278.5, 351.5), circle(274, 356, 1.5)]), 'lever');
  assert.notEqual(await kind(CRANK(282, 1, {handle: 3})), 'crank');
});

// 竖向转换触点：公共端在下（y 300），刀片斜向左上到 (x-6, 318)；常开端在轴线上方，常闭端的搭边在左侧。
// 联动虚线从刀片中部 (x-3, 309) 往左到 x-17，操作件画在 x-17 以外。
const changeover = (x, tag, glyph = []) => [
  `${x} 150 m ${x} 300 l S`, `${x} 300 m ${x - 6} 318 l S`, `${x} 320 m ${x} 450 l S`,
  `${x - 3} 320 m ${x - 16} 320 l S`, `${x - 16} 320 m ${x - 16} 400 l S`, `${x - 16} 400 m ${x - 60} 400 l S`,
  text(x + 2, 294, '11'), text(x + 2, 322, '14'), text(x - 24, 322, '12'), text(x - 42, 305, tag),
  `[1.5 1.5] 0 d ${x - 3} 309 m ${x - 17} 309 l S [] 0 d`, ...glyph];
const select = r => r.devices.filter(d => /^(?:selector|changeover)$/.test(d.type)).map(d => [d.type, d.tag, d.ports.map(p => p.id + '=' + p.label).join(' '), d.actuator || '']);

test('转换触点，位号 S：杠杆、曲柄为两位转换开关；接近（自复位）保持转换触点', async () => {
  const r = await tracePdf(['0.5 w', ...changeover(150, '-S12', LEVER(133, -1, {fy: 309})), ...changeover(300, '-S13', CRANK(283, -1, {fy: 309})),
    ...changeover(450, '-S14', PROX(433, -1, {fy: 309}))].join('\n'));
  assert.deepEqual(select(r), [
    ['selector', '-S12', 'C=11 1=12 2=14', 'lever'],
    ['selector', '-S13', 'C=11 1=12 2=14', 'crank'],
    ['changeover', '-S14', '11=11 12=12 14=14', 'proximity'],
  ]);
});
