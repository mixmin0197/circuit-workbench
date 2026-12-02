// 转换触点画的选择开关（docs/generic-actuators.js）：公共端、常闭端、常开端三端的转换触点，位号字母 S，刀片上经联动虚线接
// 旋转（Z 形）、钥匙或手轮操作件 → 两位转换开关 selector：C 静止时接常闭端（1），转动后接常开端（2）并保持。
// 推动、拉拔、脚踏这类自复位操作件、K 位号、没有操作件的转换触点都保持原样。位号、端子号都是编的。
// PDF 坐标原点在左下角；文字高 6，即 H≈6。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tracePdf, text} from './helpers/pdf.mjs';
import {matchSnapshot} from './helpers/snapshot.mjs';
import {build, sim} from './helpers/circuit.mjs';

const SNAP = 'recognition-changeover-selector';
const brief = r => r.devices.filter(d => /^(?:selector|changeover)$/.test(d.type)).map(d => [d.type, d.tag, d.ports.map(p => p.id + '=' + p.label).join(' '), d.actuator || '']);
const digest = r => r.devices.map(d => ({type: d.type, tag: d.tag, actuator: d.actuator, ports: d.ports.map(p => ({id: p.id, label: p.label, x: p.x, y: p.y})),
  description: d.description, evidence: d.evidence}));
// 竖向转换触点：公共端在下（y 300），刀片斜向左上到 (x-6, 318)；常开端在轴线上方（y 320），常闭端的搭边在左侧 y 320，常闭引线另走。
// 联动虚线从刀片中部 (x-3, 309) 往左到 x-17，操作件画在 x-17 以外。
const changeover = (x, tag, glyph = [], link = true) => [
  `${x} 150 m ${x} 300 l S`, `${x} 300 m ${x - 6} 318 l S`, `${x} 320 m ${x} 450 l S`,
  `${x - 3} 320 m ${x - 16} 320 l S`, `${x - 16} 320 m ${x - 16} 400 l S`, `${x - 16} 400 m ${x - 60} 400 l S`,
  text(x + 2, 294, '11'), text(x + 2, 322, '14'), text(x - 24, 322, '12'), text(x - 42, 305, tag),
  ...(link ? [`[1.5 1.5] 0 d ${x - 3} 309 m ${x - 17} 309 l S [] 0 d`] : []), ...glyph(x - 17)];
const circle = (cx, cy, r) => { const k = 0.5523 * r;
  return `${cx + r} ${cy} m ${cx + r} ${cy + k} ${cx + k} ${cy + r} ${cx} ${cy + r} c ${cx - k} ${cy + r} ${cx - r} ${cy + k} ${cx - r} ${cy} c ` +
    `${cx - r} ${cy - k} ${cx - k} ${cy - r} ${cx} ${cy - r} c ${cx + k} ${cy - r} ${cx + r} ${cy - k} ${cx + r} ${cy} c h S`; };
const seg = (x0, y0, x1, y1) => `${x0} ${y0} m ${x1} ${y1} l S`;
const TURN = fx => [seg(fx, 309, fx, 314), seg(fx - 3, 309, fx - 3, 304), seg(fx, 309, fx - 3, 309)];
const KEY = fx => [circle(fx - 2, 309, 2)];
const WHEEL = fx => { const cx = fx - 2.5, d = 1.75; return [circle(cx, 309, 2.5), seg(cx - d, 309 - d, cx + d, 309 + d), seg(cx - d, 309 + d, cx + d, 309 - d)]; };
const PUSH = fx => [seg(fx, 303, fx, 315), seg(fx, 315, fx + 3, 315), seg(fx, 303, fx + 3, 303)];
const none = () => [];
const page = parts => ['0.5 w', ...parts].join('\n');

test('转换触点带旋转、钥匙、手轮操作件，位号 S：认成两位转换开关，公共端 C，静止接常闭端 1，转动后接常开端 2', async () => {
  const r = await tracePdf(page([...changeover(150, '-S1', TURN), ...changeover(300, '-S2', KEY), ...changeover(450, '-S3', WHEEL)]));
  assert.deepEqual(brief(r), [
    ['selector', '-S1', 'C=11 1=12 2=14', 'turn'],
    ['selector', '-S2', 'C=11 1=12 2=14', 'key'],
    ['selector', '-S3', 'C=11 1=12 2=14', 'handwheel'],
  ]);
  const s1 = r.devices.find(d => d.tag === '-S1');
  // 公共端 (150, 300) → 页面 y 295；常闭端在搭边上 (134, 320) → (134, 275)；常开端 (150, 320) → (150, 275)。
  assert.deepEqual(s1.ports.map(p => [p.id, Math.round(p.x), Math.round(p.y)]), [['C', 150, 295], ['1', 134, 275], ['2', 150, 275]]);
  assert.equal(s1.ref, undefined, '转换开关不再引用继电器线圈');
  matchSnapshot(SNAP, '转换开关', digest(r));
});

test('旁注 KEY：没有图形、只写字时也认成转换开关', async () => {
  const r = await tracePdf(page(changeover(300, '-S4', () => [text(266, 312, 'KEY')], false)));
  assert.deepEqual(brief(r), [['selector', '-S4', 'C=11 1=12 2=14', 'key']]);
  assert.ok(r.devices[0].evidence.some(e => e.feature === 'generic_changeover_actuator_key_text'), JSON.stringify(r.devices[0].evidence));
});

test('近似反例：推动操作件（自复位）、K 位号、没有操作件、操作件没连到刀片，都保持转换触点', async () => {
  const r = await tracePdf(page([...changeover(150, '-S5', PUSH), ...changeover(300, '-K6', TURN), ...changeover(450, '-S7', none), ...changeover(600, '-S8', TURN, false)]));
  assert.deepEqual(brief(r), [
    ['changeover', '-S5', '11=11 12=12 14=14', 'push'],
    ['changeover', '-K6', '11=11 12=12 14=14', ''],
    ['changeover', '-S7', '11=11 12=12 14=14', ''],
    ['changeover', '-S8', '11=11 12=12 14=14', ''],
  ]);
  // 推动操作件只记作证据，类型不变。
  assert.ok(r.devices.find(d => d.tag === '-S5').evidence.some(e => e.feature === 'generic_actuator_push'));
});

test('仿真：转换开关静止时 C–1 通，转到另一位 C–2 通并保持', () => {
  const s = sim(build().add('G1', 'dc').add('S1', 'selector').add('H1', 'lamp').add('H2', 'lamp')
    .wire('G1', 'P', 'S1', 'C').wire('S1', '1', 'H1', '1').wire('S1', '2', 'H2', '1').wire('H1', '2', 'G1', 'N').wire('H2', '2', 'G1', 'N').p);
  assert.deepEqual(s.step().energized, ['H1']);
  s.set('S1', true);
  assert.deepEqual(s.step(10).energized, ['H2']);
  assert.deepEqual(s.step(1000).energized, ['H2'], '保持型：不会自己复位');
});
