// 开关执行机构：可拆卸手柄和触摸（docs/generic-actuators.js 的 glyphAt / textActuator），接在联动虚线末端。
// 可拆卸手柄（IEC 60617 S00178，符号库只列出由线和方框组成，图打不开，图形按常见画法推定）：联动线末端一个小方框（插座），
// 方框远端一边再往两侧伸出去成一道横杆（T 形手柄）→ 保持型开关；S 位号的转换触点配可拆卸手柄认成两位转换开关。
// 触摸：只按旁注定（TOUCH / 触摸，写在触点旁或联动线末端的方框里）→ 自复位按钮。光一个方框不加字，照旧当拉拔操作件，
// 因为 IEC 的检测开关也是这样画、方框里写被测量。
// 近似反例：只有方框没有横杆、横杆只往一侧伸、横杆够不到两侧；TOUCH 写在远处。
// 位号、端子号都是编的。PDF 坐标原点在左下角；文字高 6，即 H≈6。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tracePdf, text} from './helpers/pdf.mjs';
import {matchSnapshot} from './helpers/snapshot.mjs';

const SNAP = 'recognition-actuators-touch-handle';
const page = parts => ['0.5 w', '200 450 m 600 450 l S', '200 150 m 600 150 l S', text(205, 455, '+24V'), text(205, 140, '0V'),
  '300 450 m 300 360 l S', '300 335 m 300 150 l S', ...parts].join('\n');
const brief = r => r.devices.map(d => [d.type, d.tag, d.ports.map(p => p.id).join('/'), d.actuator || '']);
const digest = r => r.devices.map(d => ({type: d.type, tag: d.tag, actuator: d.actuator, ports: d.ports.map(p => ({id: p.id, label: p.label})), evidence: d.evidence, description: d.description}));
// 常开触点：刀片从 (300,360) 铰接，自由端 (292,337)，联动虚线在 y=348 往左到 x=282。
const NO = (tag, glyph, link = true) => ['300 360 m 292 337 l S', text(303, 362, '13'), text(303, 330, '14'), text(250, 365, tag),
  ...(link ? ['[1.5 1.5] 0 d 296 348 m 282 348 l S [] 0 d'] : []), ...glyph];
// 常闭触点：刀片从 (300,335) 铰接越过导线到 (308,360)，带止挡；联动虚线往右到 x=318。
const NC = (tag, glyph, link = true) => ['300 335 m 308 360 l S', '300 360 m 310 360 l S', text(290, 362, '11'), text(290, 330, '12'), text(250, 365, tag),
  ...(link ? ['[1.5 1.5] 0 d 304 348 m 318 348 l S [] 0 d'] : []), ...glyph];
const at = async parts => brief(await tracePdf(page(parts)));
const seg = (x0, y0, x1, y1) => `${x0} ${y0} m ${x1} ${y1} l S`;
// 可拆卸手柄：以联动线末端 (fx, fy) 为准往外（side）画边长 s 的方框，远端一边往两侧各伸出 out（lo、hi 可分别给）成横杆。
// box 为 're' 时方框画成一个矩形、横杆另画一笔叠在远边上；square 为 false 时不画方框两条侧边（只剩两道横杆）；deep 给方框深度（默认同边长）。
const HANDLE = (fx, side, {fy = 348, s = 6, deep = s, out = 3, lo = out, hi = out, box = 'lines', square = true} = {}) => {
  const fx2 = fx + side * deep, h = s / 2;
  const sq = box === 're' ? [`${Math.min(fx, fx2)} ${fy - h} ${deep} ${s} re S`] : [seg(fx, fy - h, fx, fy + h), ...(square ? [seg(fx, fy - h, fx2, fy - h), seg(fx, fy + h, fx2, fy + h)] : [])];
  return [...sq, seg(fx2, fy - h - lo, fx2, fy + h + hi)];
};
// 拉拔方框（检测开关的方框）：同样的方框，没有横杆。
const BOX = (fx, side, {fy = 348, s = 6} = {}) => { const fx2 = fx + side * s, h = s / 2;
  return [seg(fx, fy - h, fx, fy + h), seg(fx, fy - h, fx2, fy - h), seg(fx, fy + h, fx2, fy + h), seg(fx2, fy - h, fx2, fy + h)]; };

test('可拆卸手柄：常开、常闭触点上认成保持型开关；方框画成矩形、横杆叠画也认', async () => {
  const r = await tracePdf(page(NO('-S1', HANDLE(282, -1))));
  assert.deepEqual(brief(r), [['switch', '-S1', '1/2', 'removable']]);
  assert.match(r.devices[0].description, /可拆卸手柄操作（保持型）/);
  matchSnapshot(SNAP, '可拆卸手柄 常开', digest(r));
  assert.deepEqual(await at(NC('-S2', HANDLE(318, 1))), [['switchNC', '-S2', '1/2', 'removable']]);
  assert.deepEqual(await at(NO('-S3', HANDLE(282, -1, {box: 're'}))), [['switch', '-S3', '1/2', 'removable']]);
});

test('可拆卸手柄近似反例：只有方框、横杆只往一侧伸（上或下）、横杆伸出太短、方框太扁，都照旧当拉拔操作件', async () => {
  assert.deepEqual(await at(NO('-SA1', BOX(282, -1))), [['buttonNO', '-SA1', '13/14', 'pull']]);
  assert.deepEqual(await at(NO('-SA1', HANDLE(282, -1, {lo: 0}))), [['buttonNO', '-SA1', '13/14', 'pull']]);
  assert.deepEqual(await at(NO('-SA1', HANDLE(282, -1, {hi: 0}))), [['buttonNO', '-SA1', '13/14', 'pull']]);
  assert.deepEqual(await at(NO('-SA1', HANDLE(282, -1, {out: 1}))), [['buttonNO', '-SA1', '13/14', 'pull']]);
  // 方框太扁（高 10、深 4，不到高的一半）：当拉拔方框。
  assert.deepEqual(await at(NO('-SA1', HANDLE(282, -1, {s: 10, deep: 4}))), [['buttonNO', '-SA1', '13/14', 'pull']]);
});

test('旁注：REMOVABLE HANDLE 字样在没有图形时也认成可拆卸手柄', async () => {
  assert.deepEqual(await at(NO('-S9', [text(240, 352, 'REMOVABLE HANDLE')], false)), [['switch', '-S9', '1/2', 'removable']]);
});

test('触摸：TOUCH 写在触点旁（没有图形）或写在联动线末端的方框旁，认成自复位按钮；写在远处不认', async () => {
  const r = await tracePdf(page(NO('-S4', [text(262, 352, 'TOUCH')], false)));
  assert.deepEqual(brief(r), [['buttonNO', '-S4', '13/14', 'touch']]);
  assert.match(r.devices[0].description, /触摸操作（松手复位）（据旁注）/);
  matchSnapshot(SNAP, '触摸 旁注', digest(r));
  assert.deepEqual(await at(NO('-S5', [...BOX(282, -1), text(255, 352, 'TOUCH')])), [['buttonNO', '-S5', '13/14', 'touch']]);
  assert.deepEqual(await at(NC('-S6', [...BOX(318, 1), text(328, 352, 'TOUCH')])), [['buttonNC', '-S6', '21/22', 'touch']]);
  // 写在远处（离触点 4 个字高以外）：不加字的方框照旧是拉拔。
  assert.deepEqual(await at(NO('-S7', [...BOX(282, -1), text(200, 420, 'TOUCH')])), [['buttonNO', '-S7', '13/14', 'pull']]);
  // 旋钮等保持型图形旁写了 TOUCH：图形为准。
  assert.deepEqual(await at(NO('-S8', [...HANDLE(282, -1), text(255, 352, 'TOUCH')])), [['switch', '-S8', '1/2', 'removable']]);
});

// 竖向转换触点：公共端在下（y 300），刀片斜向左上到 (x-6, 318)；常开端在轴线上方，常闭端的搭边在左侧。
// 联动虚线从刀片中部 (x-3, 309) 往左到 x-17，操作件画在 x-17 以外。
const changeover = (x, tag, glyph = []) => [
  `${x} 150 m ${x} 300 l S`, `${x} 300 m ${x - 6} 318 l S`, `${x} 320 m ${x} 450 l S`,
  `${x - 3} 320 m ${x - 16} 320 l S`, `${x - 16} 320 m ${x - 16} 400 l S`, `${x - 16} 400 m ${x - 60} 400 l S`,
  text(x + 2, 294, '11'), text(x + 2, 322, '14'), text(x - 24, 322, '12'), text(x - 42, 305, tag),
  `[1.5 1.5] 0 d ${x - 3} 309 m ${x - 17} 309 l S [] 0 d`, ...glyph];
const select = r => r.devices.filter(d => /^(?:selector|changeover)$/.test(d.type)).map(d => [d.type, d.tag, d.ports.map(p => p.id + '=' + p.label).join(' '), d.actuator || '']);

test('转换触点，位号 S：可拆卸手柄为两位转换开关；触摸（自复位）保持转换触点', async () => {
  const r = await tracePdf(['0.5 w', ...changeover(150, '-S12', HANDLE(133, -1, {fy: 309})), ...changeover(300, '-S13', [text(262, 312, 'TOUCH')])].join('\n'));
  assert.deepEqual(select(r), [
    ['selector', '-S12', 'C=11 1=12 2=14', 'removable'],
    ['changeover', '-S13', '11=11 12=12 14=14', 'touch'],
  ]);
});
