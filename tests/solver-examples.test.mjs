// 自带教学回路：按每个回路自己的说明（p.notes / 元件 behavior）操作一遍，断言该有的结果，再整体快照。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {examples, selfLatch, interlock, timerExample, windSafetyChain, gridMonitor, precharge, pitchBackup} from '../docs/circuit-examples.js';
import {validateProject} from '../docs/circuit-solver.js';
import {sim, stableWireIds, view} from './helpers/circuit.mjs';
import {matchSnapshot} from './helpers/snapshot.mjs';

const SNAP = 'solver-examples';
const on = (r, id) => r.energized.includes(id);
const make = f => sim(stableWireIds(f()));

test('所有教学回路都能通过工程校验，空载求解无告警', () => {
  for (const e of examples) {
    const p = stableWireIds(e.make());
    assert.doesNotThrow(() => validateProject(p), e.id);
    const r = sim(p).step();
    assert.equal(r.unstable, false, e.id);
    assert.deepEqual(r.warnings, [], e.id);
    assert.deepEqual(r.shorts, [], e.id);
    matchSnapshot(SNAP, `${e.id} 初始状态`, view(r));
  }
});

test('自锁：按启动吸合并自保持，按停止释放，不会自己重启', () => {
  const s = make(selfLatch);
  assert.equal(s.step().coils.KM1, false);
  s.set('SB1', true);
  let r = s.step(10);
  assert.equal(r.coils.KM1, true);
  assert.ok(on(r, 'HL1') && on(r, 'M1'), '运行灯和电机应得电');
  s.set('SB1', false);
  r = s.step(10);
  assert.equal(r.coils.KM1, true, '松开启动后靠 KAUX 自保持');
  matchSnapshot(SNAP, 'self 自保持', view(r));
  r = s.press('SB0');
  assert.equal(r.coils.KM1, false, '停止后释放');
  assert.equal(r.coils.KM1, false, '松开停止也不重启');
  assert.ok(!on(r, 'M1'));
});

test('自锁：停止优先于启动', () => {
  const s = make(selfLatch);
  s.step();
  s.set('SB1', true).set('SB0', true);
  assert.equal(s.step(10).coils.KM1, false);
  s.set('SB0', false);
  assert.equal(s.step(10).coils.KM1, true, '启动一直按着时，松开停止就会吸合');
});

test('自锁：断开 QF1 只停电机，控制回路仍保持；控制电源掉电后来电不自启', () => {
  const s = make(selfLatch);
  s.step();
  s.press('SB1');
  s.set('QF1', false);
  let r = s.step(10);
  assert.equal(r.coils.KM1, true);
  assert.ok(!on(r, 'M1') && on(r, 'HL1'));
  s.set('G1', false);
  assert.equal(s.step(10).coils.KM1, false);
  s.set('G1', true);
  r = s.step(10);
  assert.equal(r.coils.KM1, false, '来电后不应自启动');
  matchSnapshot(SNAP, 'self 失电后来电', view(r));
});

test('互锁：先合的一方吸合，另一方被常闭触点挡住', () => {
  const s = make(interlock);
  s.step();
  s.set('SA1', true);
  assert.deepEqual(s.step(10).coils, {KM1: true, KM2: false});
  s.set('SA2', true);
  const r = s.step(10);
  assert.deepEqual(r.coils, {KM1: true, KM2: false});
  assert.equal(r.unstable, false);
  s.set('SA1', false);
  assert.deepEqual(s.step(10).coils, {KM1: false, KM2: true}, 'KM1 释放后 KM2 才能吸合');
});

test('互锁：两个指令在同一时刻给出（快照，意图待定）', () => {
  // 理想同时动作是竞态：现在判为“没有稳定状态”，两个线圈都不吸合。
  // 这是否是想要的教学结论，需要作者确认；先锁住现在的行为。
  const s = make(interlock);
  s.set('SA1', true).set('SA2', true);
  const r = s.step();
  assert.equal(r.unstable, true);
  matchSnapshot(SNAP, 'interlock 同时合闸', view(r));
});

test('通电延时：持续 2 秒后触点闭合，中途断开重新计时', () => {
  const s = make(() => timerExample(false));
  s.step();
  s.set('SA1', true);
  let r = s.step(0);
  assert.equal(r.coils.KT1, true);
  assert.equal(r.contacts.KT1, false);
  assert.equal(r.remaining.KT1, 2);
  r = s.step(1999);
  assert.equal(r.contacts.KT1, false, '1.999 秒还没到');
  r = s.step(1);
  assert.equal(r.contacts.KT1, true, '2 秒整闭合');
  assert.ok(on(r, 'HL1'));
  // 中途断开
  const t = make(() => timerExample(false));
  t.step();
  t.set('SA1', true); t.step(10); t.step(1500);
  t.set('SA1', false); t.step(10);
  t.set('SA1', true); t.step(10);
  r = t.step(1500);
  assert.equal(r.contacts.KT1, false, '重新得电后要重新计满 2 秒');
  r = t.step(500);
  assert.equal(r.contacts.KT1, true);
});

test('断电延时：断开后触点保持 2 秒再释放', () => {
  const s = make(() => timerExample(true));
  s.step();
  s.set('SA1', true);
  let r = s.step(10);
  assert.equal(r.contacts.KT1, true, '得电立即闭合');
  s.set('SA1', false);
  r = s.step(10);
  assert.equal(r.contacts.KT1, true);
  assert.equal(r.remaining.KT1, 2);
  r = s.step(1990);
  assert.equal(r.contacts.KT1, true, '1.99 秒仍保持');
  r = s.step(10);
  assert.equal(r.contacts.KT1, false, '2 秒后释放');
  assert.ok(!on(r, 'HL1'));
});

test('风机安全链：复位后自保持；任一环节断开即失电并保持断开，直到再次复位', () => {
  const s = make(windSafetyChain);
  let r = s.step();
  assert.equal(r.coils.KA1, false, '上电不自动闭合安全链');
  r = s.press('SB1');
  assert.equal(r.coils.KA1, true);
  assert.ok(on(r, 'HL1'));
  const breakers = [
    ['急停', () => s.set('ES1', true), () => s.set('ES1', false)],
    ['看门狗', () => s.set('KW1', false), () => s.set('KW1', true)],
    ['振动', () => s.set('SV1', true), () => s.set('SV1', false)],
    ['左扭缆极限', () => { s.c('SQ1').position = -1; }, () => { s.c('SQ1').position = 0; }],
    ['右扭缆极限', () => { s.c('SQ1').position = 1; }, () => { s.c('SQ1').position = 0; }],
    ['过速', () => { s.c('KS1').value = s.c('KS1').setpoint; }, () => { s.c('KS1').value = 1500; }],
  ];
  for (const [name, trip, clear] of breakers) {
    trip();
    r = s.step(10);
    assert.equal(r.coils.KA1, false, name + ' 应断开安全链');
    matchSnapshot(SNAP, 'windSafety 断开：' + name, view(r));
    clear();
    r = s.step(10);
    assert.equal(r.coils.KA1, false, name + ' 恢复后仍保持断开');
    r = s.press('SB1');
    assert.equal(r.coils.KA1, true, name + ' 故障排除后按 SB1 复位');
  }
});

test('电网监测：缺相、相序反、欠压、过压都让“电网正常”灯灭', () => {
  let s = make(gridMonitor);
  let r = s.step();
  assert.ok(on(s.r, 'HL1'));
  s.set('FU3', true);
  r = s.step(10);
  assert.ok(!on(r, 'HL1') && !on(r, 'KF1'), 'FU3 熔断 = 缺相');
  matchSnapshot(SNAP, 'gridMonitor 缺相', view(r));
  s.set('FU3', false);
  assert.ok(on(s.step(10), 'HL1'));
  for (const [v, name] of [[80, '欠压'], [120, '过压']]) {
    s.c('KV1').value = v;
    r = s.step(10);
    assert.ok(!on(r, 'HL1') && !on(r, 'KV1') && on(r, 'KF1'), name);
  }
  s.c('KV1').value = 100;
  assert.ok(on(s.step(10), 'HL1'));
  // 对调 KF1 的 L1/L2 = 相序反
  s = make(gridMonitor);
  const w1 = s.p.wires.find(w => w.to.component === 'KF1' && w.to.port === 'L1');
  const w2 = s.p.wires.find(w => w.to.component === 'KF1' && w.to.port === 'L2');
  [w1.to.port, w2.to.port] = ['L2', 'L1'];
  r = s.step();
  assert.ok(!on(r, 'HL1') && !on(r, 'KF1') && on(r, 'KV1'), 'KV1 不判断相序，KF1 判断');
});

test('预充电：KM2 经 R1 充电 3 秒后 KM1 合闸并切除 KM2', () => {
  const s = make(precharge);
  s.step();
  s.set('SA1', true);
  let r = s.step(10);
  assert.deepEqual([r.coils.KM2, r.coils.KM1], [true, false]);
  r = s.step(2900);
  assert.deepEqual([r.coils.KM2, r.coils.KM1], [true, false], '2.91 秒还在预充电');
  r = s.step(100);
  assert.deepEqual([r.coils.KM2, r.coils.KM1], [false, true]);
  assert.deepEqual(r.inrush, {}, '正常顺序不报冲击合闸');
  matchSnapshot(SNAP, 'precharge 完成', view(r));
});

test('预充电：先合 SA2 跳过预充电，报冲击合闸', () => {
  const s = make(precharge);
  s.step();
  s.set('SA2', true); s.step(10);
  s.set('SA1', true);
  const r = s.step(10);
  assert.equal(r.inrush.C1, true);
  assert.ok(r.warnings.some(w => w.includes('冲击合闸')));
  matchSnapshot(SNAP, 'precharge 冲击合闸', view(r));
});

test('变桨后备：电网掉电由超级电容继续供电，电量耗尽后驱动器失去就绪', () => {
  const s = make(pitchBackup);
  assert.ok(on(s.step(), 'HL1'));
  s.set('G1', false);
  let r = s.step(10);
  assert.ok(on(r, 'HL1'), '超级电容经 VD2 供电');
  assert.deepEqual(r.shorts, []);
  s.set('G2', false);
  r = s.step(10);
  assert.ok(!on(r, 'HL1'));
  matchSnapshot(SNAP, 'pitchBackup 电量耗尽', view(r));
});
