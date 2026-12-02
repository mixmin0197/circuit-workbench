// 开关执行机构的另外三种画法（docs/generic-actuators.js 的 glyphAt）：手轮、凸轮、脚踏，接在联动虚线末端。
// 手轮：联动线末端一个小圆，圆心处至少两根辐条交叉 → 保持型开关。
// 凸轮：一段圆弧，两端各接一笔直线，在另一头合成尖角（凸轮的凸起）→ 行程开关。
// 脚踏：从联动线末端斜着往外伸出一笔（踏板），踏板远端接一笔与它垂直的短线 → 自复位按钮（松开复位）。
// 旁边写 凸轮 / CAM、手轮 / HANDWHEEL 时，没有图形也按旁注定。位号、端子号都是编的。PDF 坐标原点在左下角；文字高 6，即 H≈6。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tracePdf, text} from './helpers/pdf.mjs';
import {matchSnapshot} from './helpers/snapshot.mjs';

const SNAP = 'recognition-actuators-shapes';
const page = parts => ['0.5 w', '200 450 m 600 450 l S', '200 150 m 600 150 l S', text(205, 455, '+24V'), text(205, 140, '0V'),
  '300 450 m 300 360 l S', '300 335 m 300 150 l S', ...parts].join('\n');
const brief = r => r.devices.map(d => [d.type, d.tag, d.ports.map(p => p.id).join('/'), d.actuator || '']);
const digest = r => r.devices.map(d => ({type: d.type, tag: d.tag, actuator: d.actuator, ports: d.ports.map(p => ({id: p.id, label: p.label})), evidence: d.evidence}));

// 常开触点：刀片从 (300,360) 铰接，自由端 (292,337)，联动虚线在 y=348 往左到 x=282，执行机构画在 x≤282。
const NO = (tag, glyph, link = true) => ['300 360 m 292 337 l S', text(303, 362, '13'), text(303, 330, '14'), text(250, 365, tag),
  ...(link ? ['[1.5 1.5] 0 d 296 348 m 282 348 l S [] 0 d'] : []), ...glyph];
// 常闭触点：刀片从 (300,335) 铰接越过导线到 (308,360)，带止挡；联动虚线往右到 x=318。
const NC = (tag, glyph, link = true) => ['300 335 m 308 360 l S', '300 360 m 310 360 l S', text(290, 362, '11'), text(290, 330, '12'), text(250, 365, tag),
  ...(link ? ['[1.5 1.5] 0 d 304 348 m 318 348 l S [] 0 d'] : []), ...glyph];
const at = async parts => brief(await tracePdf(page(parts)));
// 以联动线末端 (fx, 348) 为准往外画；side 为 -1 时往左，1 时往右。
const circle = (cx, cy, r) => { const k = 0.5523 * r;
  return `${cx + r} ${cy} m ${cx + r} ${cy + k} ${cx + k} ${cy + r} ${cx} ${cy + r} c ${cx - k} ${cy + r} ${cx - r} ${cy + k} ${cx - r} ${cy} c ` +
    `${cx - r} ${cy - k} ${cx - k} ${cy - r} ${cx} ${cy - r} c ${cx + k} ${cy - r} ${cx + r} ${cy - k} ${cx + r} ${cy} c h S`; };
const seg = (x0, y0, x1, y1) => `${x0} ${y0} m ${x1} ${y1} l S`;
// 手轮：半径 2.5 的圆贴着线端，spokes 根辐条（交叉的两笔，或只画一笔）；chords 时两笔是不过圆心的弦，long 时两笔交叉线伸出圆外。
const WHEEL = (fx, side, {spokes = 2, r = 2.5, chords = false, long = false} = {}) => { const cx = fx + side * r, d = r * 0.7, k = long ? 3 * d : d;
  if (chords) return [circle(cx, 348, r), seg(cx - 1.5, 349.5, cx + 1.5, 349.5), seg(cx - 1.5, 346.5, cx + 1.5, 346.5)];
  return [circle(cx, 348, r), seg(cx - k, 348 - k, cx + k, 348 + k), ...(spokes > 1 ? [seg(cx - k, 348 + k, cx + k, 348 - k)] : [])]; };
// 凸轮：半圆弧凸向触点、两端在线端上下各 4，两笔直线在外侧 nose 处合成尖角；open 时只画一笔直线；
// apart 时两笔各自往外伸、不碰头；stray 时第二笔从尖角往别处去、不回到圆弧。
const CAM = (fx, side, {nose = 6, open = false, apart = false, stray = false} = {}) => { const cx = fx + side * 4, k = 0.5523 * 4;
  const arc = `${cx} 344 m ${cx - side * k} 344 ${fx} ${348 - k} ${fx} 348 c ${fx} ${348 + k} ${cx - side * k} 352 ${cx} 352 c S`;
  const tip = cx + side * nose;
  if (apart) return [arc, seg(cx, 344, tip, 344), seg(cx, 352, tip, 352)];
  if (stray) return [arc, seg(cx, 344, tip, 348), seg(tip, 348, tip, 354)];
  return [arc, seg(cx, 344, tip, 348), ...(open ? [] : [seg(cx, 352, tip, 348)])]; };
// 脚踏：踏板从线端斜着往外上方伸 6、6，远端的短线与踏板垂直（toe: 'square'），或顺着踏板（'along'），或没有（'none'），
// 或垂直但离开踏板端 2（'loose'）。straight 时踏板顺着联动线；upright 时踏板竖着（与联动线垂直）；gap 时踏板起点离线端 3。
const PEDAL = (fx, side, {toe = 'square', straight = false, upright = false, gap = 0} = {}) => {
  const x0 = fx + side * gap, fx1 = upright ? x0 : x0 + side * 6, fy1 = straight ? 348 : 354;
  const out = [seg(x0, 348, fx1, fy1)];
  if (toe === 'square') out.push(straight ? seg(fx1, fy1, fx1, fy1 + 3) : upright ? seg(fx1, fy1, fx1 + side * 3, fy1) : seg(fx1, fy1, fx1 - side * 2.5, fy1 + 2.5));
  if (toe === 'loose') out.push(seg(fx1 - side * 2, fy1 + 2, fx1 - side * 4.5, fy1 + 4.5));
  if (toe === 'along') out.push(seg(fx1, fy1, fx1 + side * 2.5, fy1 + 2.5));
  return out; };

test('手轮：线端小圆里有交叉辐条，为保持型开关；常闭进仿真为保持型常闭开关', async () => {
  const r = await tracePdf(page(NO('-S1', WHEEL(282, -1))));
  assert.deepEqual(brief(r), [['switch', '-S1', '1/2', 'handwheel']]);
  matchSnapshot(SNAP, '手轮 常开', digest(r));
  assert.deepEqual(await at(NC('-S2', WHEEL(318, 1))), [['switchNC', '-S2', '1/2', 'handwheel']]);
});

test('凸轮：圆弧加两笔合成尖角的凸起，为行程开关，常开常闭都认', async () => {
  const r = await tracePdf(page(NO('-S3', CAM(282, -1))));
  assert.deepEqual(brief(r), [['limitNO', '-S3', '13/14', 'cam']]);
  matchSnapshot(SNAP, '凸轮 常开', digest(r));
  assert.deepEqual(await at(NC('-S4', CAM(318, 1))), [['limitNC', '-S4', '21/22', 'cam']]);
});

test('脚踏：线端斜伸出的踏板、远端一笔垂直短线，为自复位按钮，常开常闭都认', async () => {
  const r = await tracePdf(page(NO('-S5', PEDAL(282, -1))));
  assert.deepEqual(brief(r), [['buttonNO', '-S5', '13/14', 'foot']]);
  matchSnapshot(SNAP, '脚踏 常开', digest(r));
  assert.deepEqual(await at(NC('-S6', PEDAL(318, 1))), [['buttonNC', '-S6', '21/22', 'foot']]);
});

test('旁注：CAM、HANDWHEEL 字样在没有图形时也能定执行机构（凸轮、手轮的中文旁注同样认，测试 PDF 写不了中文）', async () => {
  assert.deepEqual(await at(NO('-S7', [text(270, 352, 'CAM')], false)), [['limitNO', '-S7', '13/14', 'cam']]);
  assert.deepEqual(await at(NO('-S9', [text(262, 352, 'HANDWHEEL')], false)), [['switch', '-S9', '1/2', 'handwheel']]);
});

test('近似反例：圆里只有一根辐条是钥匙，大圆带辐条不算手轮；圆弧只接一笔、尖角离得太远不是凸轮；踏板没有短线、短线顺着踏板、踏板不斜，都不是脚踏', async () => {
  assert.deepEqual(await at(NO('-S1', WHEEL(282, -1, {spokes: 1, r: 2}))), [['switch', '-S1', '1/2', 'key']]);
  assert.deepEqual(await at(NO('-SA1', WHEEL(282, -1, {r: 10}))), [['switch', '-SA1', '1/2', '']]);
  assert.notEqual((await at(NO('-SA2', CAM(282, -1, {open: true}))))[0][3], 'cam');
  assert.notEqual((await at(NO('-SA6', CAM(282, -1, {nose: 14}))))[0][3], 'cam');
  assert.deepEqual(await at(NO('-SA3', PEDAL(282, -1, {toe: 'none'}))), [['switch', '-SA3', '1/2', '']]);
  assert.deepEqual(await at(NO('-SA4', PEDAL(282, -1, {toe: 'along'}))), [['switch', '-SA4', '1/2', '']]);
  assert.deepEqual(await at(NO('-SA5', PEDAL(282, -1, {straight: true}))), [['switch', '-SA5', '1/2', '']]);
});

test('近似反例：圆里两笔不过圆心的弦、交叉线伸出圆外，都只是钥匙；圆弧两端的直线各自伸出不碰头、第二笔从尖角往别处去，不是凸轮；踏板竖着（是曲柄）、踏板离开线端、短线离开踏板端，不是脚踏', async () => {
  assert.deepEqual(await at(NO('-S1', WHEEL(282, -1, {chords: true}))), [['switch', '-S1', '1/2', 'key']]);
  assert.deepEqual(await at(NO('-S2', WHEEL(282, -1, {long: true}))), [['switch', '-S2', '1/2', 'key']]);
  for (const o of [{apart: true}, {stray: true}]) assert.notEqual((await at(NO('-SA1', CAM(282, -1, o))))[0][3], 'cam', JSON.stringify(o));
  for (const o of [{gap: 3}, {toe: 'loose'}]) assert.deepEqual(await at(NO('-SA2', PEDAL(282, -1, o))), [['switch', '-SA2', '1/2', '']], JSON.stringify(o));
  // 竖着的踏板（顺着触点方向一笔、远端往外折一笔）正是曲柄的画法（recognition-actuators-more.test.mjs）。
  assert.deepEqual(await at(NO('-SA2', PEDAL(282, -1, {upright: true}))), [['switch', '-SA2', '1/2', 'crank']]);
});
