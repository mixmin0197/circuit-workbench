// 开关的执行机构（docs/generic-actuators.js）：IEC 60617 / GB/T 4728.2 02-13 节的操作件图形，经机械联动虚线连在触点刀片上。
// 推动、拉拔为自复位按钮；旋转、钥匙为保持型开关；蘑菇头为锁定型急停；刀片端的小滚轮为行程开关。
// 没有执行机构图形时仍按位号字母判断。PDF 坐标原点在左下角；文字高 6，即 H≈6。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tracePdf, text} from './helpers/pdf.mjs';
import {matchSnapshot} from './helpers/snapshot.mjs';

const SNAP = 'recognition-actuators';
const page = parts => ['0.5 w', '200 450 m 600 450 l S', '200 150 m 600 150 l S', text(205, 455, '+24V'), text(205, 140, '0V'),
  '300 450 m 300 360 l S', '300 335 m 300 150 l S', ...parts].join('\n');
const brief = r => r.devices.map(d => [d.type, d.tag, d.ports.map(p => p.id).join('/'), d.actuator || '']);
const digest = r => r.devices.map(d => ({type: d.type, tag: d.tag, actuator: d.actuator, ports: d.ports.map(p => ({id: p.id, label: p.label})), evidence: d.evidence}));

// 常开触点：刀片从 (300,360) 铰接，自由端 (292,337)，执行机构在左侧，联动虚线在 y=348。
const NO = (tag, glyph, link = true) => ['300 360 m 292 337 l S', text(303, 362, '13'), text(303, 330, '14'), text(250, 365, tag),
  ...(link ? ['[1.5 1.5] 0 d 296 348 m 282 348 l S [] 0 d'] : []), ...glyph];
// 常闭触点：刀片从 (300,335) 铰接越过导线到 (308,360)，带止挡；执行机构在右侧。
const NC = (tag, glyph, link = true) => ['300 335 m 308 360 l S', '300 360 m 310 360 l S', text(290, 362, '11'), text(290, 330, '12'), text(250, 365, tag),
  ...(link ? ['[1.5 1.5] 0 d 304 348 m 318 348 l S [] 0 d'] : []), ...glyph];
const at = async parts => brief(await tracePdf(page(parts)));

// 左侧（x=282）的各种操作件图形。
const PUSH = ['282 342 m 282 354 l S', '282 354 m 285 354 l S', '282 342 m 285 342 l S'];
const PULL = ['282 342 m 282 354 l S', '282 354 m 279 354 l S', '282 342 m 279 342 l S'];
const TURN = ['282 348 m 282 353 l S', '279 348 m 279 343 l S', '282 348 m 279 348 l S'];
const circle = (cx, cy, r) => { const k = 0.5523 * r;
  return `${cx + r} ${cy} m ${cx + r} ${cy + k} ${cx + k} ${cy + r} ${cx} ${cy + r} c ${cx - k} ${cy + r} ${cx - r} ${cy + k} ${cx - r} ${cy} c ` +
    `${cx - r} ${cy - k} ${cx - k} ${cy - r} ${cx} ${cy - r} c ${cx + k} ${cy - r} ${cx + r} ${cy - k} ${cx + r} ${cy} c h S`; };
const KEY = [circle(279, 348, 2)];
// 右侧（x=318）的蘑菇头。
const MUSHROOM = ['318 343 m 324 343 324 353 318 353 c S', '318 343 m 318 353 l S'];

test('推动操作：E 形操作件（端部短线朝向触点）为自复位按钮，即使位号是 SA', async () => {
  const r = await tracePdf(page(NO('-SA1', PUSH)));
  assert.deepEqual(brief(r), [['buttonNO', '-SA1', '13/14', 'push']]);
  matchSnapshot(SNAP, '推动 常开', digest(r));
});

test('拉拔、旋转、钥匙：拉拔为按钮，旋转和钥匙为保持型开关', async () => {
  assert.deepEqual(await at(NO('-S2', PULL)), [['buttonNO', '-S2', '13/14', 'pull']]);
  assert.deepEqual(await at(NO('-S3', TURN)), [['switch', '-S3', '1/2', 'turn']]);
  assert.deepEqual(await at(NO('-S4', KEY)), [['switch', '-S4', '1/2', 'key']]);
});

test('蘑菇头：常闭为锁定型急停，常开为急停辅助触点', async () => {
  const r = await tracePdf(page(NC('-S5', MUSHROOM)));
  assert.deepEqual(brief(r), [['estop', '-S5', '11/12', 'mushroom']]);
  matchSnapshot(SNAP, '蘑菇头 常闭', digest(r));
  const left = ['282 343 m 276 343 276 353 282 353 c S', '282 343 m 282 353 l S'];
  assert.deepEqual(await at(NO('-S6', left)), [['estopAuxNO', '-S6', '3/4', 'mushroom']]);
});

test('旋转操作的常闭触点进仿真为保持型常闭开关', async () => {
  const turnRight = ['318 348 m 318 353 l S', '321 348 m 321 343 l S', '318 348 m 321 348 l S'];
  assert.deepEqual(await at(NC('-S7', turnRight)), [['switchNC', '-S7', '1/2', 'turn']]);
});

test('滚轮：刀片自由端的小圆为行程开关，不需要联动线', async () => {
  assert.deepEqual(await at(NO('-S8', [circle(290.5, 335.5, 1.5)], false)), [['limitNO', '-S8', '13/14', 'roller']]);
});

test('旁注：KEY / FOOT（钥匙 / 脚踏）字样在没有图形时也能定执行机构', async () => {
  assert.deepEqual(await at(NO('-S9', [text(270, 352, 'KEY')], false)), [['switch', '-S9', '1/2', 'key']]);
  assert.deepEqual(await at(NO('-SA9', [text(270, 352, 'FOOT')], false)), [['buttonNO', '-SA9', '13/14', 'foot']]);
});

test('近似反例：图形没有联动线连到刀片、联动线离刀片太远、只有一根横杠，都按位号判断', async () => {
  assert.deepEqual(await at(NO('-SA1', PUSH, false)), [['switch', '-SA1', '1/2', '']]);
  const away = ['[1.5 1.5] 0 d 288 348 m 282 348 l S [] 0 d'];
  assert.deepEqual(await at([...NO('-SA1', PUSH, false), ...away].concat(['[1.5 1.5] 0 d 270 348 m 260 348 l S [] 0 d'])), [['switch', '-SA1', '1/2', '']]);
  assert.deepEqual(await at(NO('-SA1', ['282 342 m 282 354 l S'])), [['switch', '-SA1', '1/2', '']]);
  assert.deepEqual(await at(NC('-SB2', [], false)), [['buttonNC', '-SB2', '21/22', '']]);
});

test('近似反例：继电器触点上的联动线不改类型；大圆不是钥匙；带推动图形的急停字样仍是急停', async () => {
  assert.deepEqual(await at(NO('-K1', PUSH)), [['contactNO', '-K1', '13/14', '']]);
  assert.deepEqual(await at(NO('-SA1', [circle(274, 348, 8)])), [['switch', '-SA1', '1/2', '']]);
  const right = ['[1.5 1.5] 0 d 304 348 m 318 348 l S [] 0 d'];
  const pushRight = ['318 342 m 318 354 l S', '318 354 m 315 354 l S', '318 342 m 315 342 l S'];
  assert.deepEqual(await at(NC('-SE1', pushRight)), [['estop', '-SE1', '11/12', 'push']]);
});

test('仿真：保持型常闭开关（switchNC）未操作时导通，操作后断开并保持', async () => {
  const {build, sim} = await import('./helpers/circuit.mjs');
  const s = sim(build().add('G1', 'dc').add('S1', 'switchNC').add('H1', 'lamp')
    .wire('G1', 'P', 'S1', '1').wire('S1', '2', 'H1', '1').wire('H1', '2', 'G1', 'N').p);
  assert.deepEqual(s.step().energized, ['H1']);
  s.set('S1', true);
  assert.deepEqual(s.step(10).energized, []);
  assert.deepEqual(s.step(1000).energized, [], '保持型：不会自己复位');
});
