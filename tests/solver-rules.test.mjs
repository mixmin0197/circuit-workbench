// 手搭的小回路：通断规则、PLC 联动，以及各种“不该给出结果”的告警路径。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {evaluateCircuit, validateProject, canForceCoil} from '../docs/circuit-solver.js';
import {build, sim, view} from './helpers/circuit.mjs';
import {matchSnapshot} from './helpers/snapshot.mjs';

const SNAP = 'solver-rules';

// 24V → 开关 → 线圈；线圈常开触点 → 灯
const relayLamp = () => build()
  .add('G1', 'dc').add('S1', 'switch').add('K1', 'coil')
  .add('K1a', 'contactNO', {tag: 'K1', ref: 'K1'}).add('H1', 'lamp')
  .wire('G1', 'P', 'S1', '1').wire('S1', '2', 'K1', 'A1').wire('K1', 'A2', 'G1', 'N')
  .wire('G1', 'P', 'K1a', '13').wire('K1a', '14', 'H1', '1').wire('H1', '2', 'G1', 'N');

test('线圈得电后，同位号的常开触点闭合、常闭触点断开', () => {
  const b = relayLamp().add('K1b', 'contactNC', {tag: 'K1', ref: 'K1'}).add('H2', 'lamp')
    .wire('G1', 'P', 'K1b', '21').wire('K1b', '22', 'H2', '1').wire('H2', '2', 'G1', 'N');
  const s = sim(b.p);
  let r = s.step();
  assert.deepEqual(r.energized.sort(), ['H2']);
  s.set('S1', true);
  r = s.step(10);
  assert.deepEqual(r.energized.sort(), ['H1', 'K1']);
  assert.equal(r.closed.K1a, true);
  assert.equal(r.closed.K1b, false);
  matchSnapshot(SNAP, '常开常闭 得电', view(r));
});

test('负载只接了一端不得电，也不报错', () => {
  const r = evaluateCircuit(build().add('G1', 'dc').add('H1', 'lamp').wire('G1', 'P', 'H1', '1').p);
  assert.deepEqual(r.energized, []);
  assert.deepEqual(r.warnings, []);
});

test('电源正负极被开关直接短接：报短路，并给出短路路径', () => {
  const s = sim(build().add('G1', 'dc').add('S1', 'switch').wire('G1', 'P', 'S1', '1').wire('S1', '2', 'G1', 'N').p);
  assert.deepEqual(s.step().shorts, []);
  s.set('S1', true);
  const r = s.step(10);
  assert.deepEqual(r.shorts, ['G1']);
  assert.deepEqual(r.shortPaths, [{source: 'G1', kind: 'dc', path: ['G1:P', 'S1:1', 'S1:2', 'G1:N']}]);
  assert.ok(r.warnings.some(w => w.includes('短接')));
});

test('短路的电源不再给负载供电', () => {
  const b = relayLamp().add('S2', 'switch').wire('G1', 'P', 'S2', '1').wire('S2', '2', 'G1', 'N');
  const s = sim(b.p);
  s.set('S1', true);
  assert.equal(s.step().coils.K1, true);
  s.set('S2', true);
  const r = s.step(10);
  assert.deepEqual(r.shorts, ['G1']);
  assert.equal(r.coils.K1, false);
  matchSnapshot(SNAP, '短路后负载', view(r));
});

test('线圈经自己的常闭触点供电（蜂鸣器式振荡）：判为没有稳定状态', () => {
  const p = build().add('G1', 'dc').add('K1', 'coil').add('K1b', 'contactNC', {tag: 'K1', ref: 'K1'})
    .wire('G1', 'P', 'K1b', '21').wire('K1b', '22', 'K1', 'A1').wire('K1', 'A2', 'G1', 'N').p;
  const s = sim(p);
  for (let i = 0; i < 3; i++) {
    const r = s.step(10);
    assert.equal(r.unstable, true);
    assert.equal(r.coils.K1, false, '不稳定时不采用半途结果');
    assert.ok(r.warnings.some(w => w.includes('没有稳定状态')));
  }
});

test('两个线圈用了同一个位号：停止求解并提示', () => {
  const p = build().add('G1', 'dc').add('K1', 'coil').add('K2', 'coil', {tag: 'K1'})
    .wire('G1', 'P', 'K1', 'A1').wire('K1', 'A2', 'G1', 'N').p;
  const r = evaluateCircuit(p);
  assert.equal(r.unstable, true);
  assert.ok(r.warnings.some(w => w.includes('线圈位号重复')));
  assert.equal(r.coils.K1, false);
  // 工程校验本身不拦这一条，留给求解器报
  assert.doesNotThrow(() => validateProject(p));
});

test('触点引用了不存在的线圈：提示，但不影响其余求解', () => {
  const p = build().add('G1', 'dc').add('X', 'contactNO', {tag: 'KX', ref: 'KX'}).add('H', 'lamp')
    .wire('G1', 'P', 'X', '13').wire('X', '14', 'H', '1').wire('H', '2', 'G1', 'N').p;
  const r = evaluateCircuit(p);
  assert.equal(r.unstable, false);
  assert.deepEqual(r.warnings, ['KX 的关联线圈 KX 不存在']);
  assert.deepEqual(r.energized, []);
});

test('强制线圈：触点动作但线圈本身未得电（快照）', () => {
  const b = relayLamp();
  assert.equal(canForceCoil(b.p.components.find(c => c.id === 'K1')), true);
  const r = evaluateCircuit(b.p, {}, 0, {forcedCoilIds: ['K1']});
  assert.deepEqual(r.forcedCoilIds, ['K1']);
  assert.equal(r.contacts.K1, true);
  assert.ok(r.energized.includes('H1'));
  matchSnapshot(SNAP, '强制线圈', view(r));
});

test('时间继电器不能强制', () => {
  const t = build().add('KT1', 'timerON').add('KT2', 'timerOFF').p.components;
  assert.equal(canForceCoil(t[0]), false);
  assert.equal(canForceCoil(t[1]), false);
});

test('PLC 规则：输出跟随输入（when=1）或取反（when=0）', () => {
  for (const when of [1, 0]) {
    const p = build().add('G1', 'dc').add('S1', 'switch').add('DI1', 'plcDI')
      .add('DO1', 'plcDO', {plcRule: {enabled: true, inputId: 'DI1', when}}).add('H1', 'lamp')
      .wire('G1', 'P', 'S1', '1').wire('S1', '2', 'DI1', 'I').wire('DI1', 'M', 'G1', 'N')
      .wire('G1', 'P', 'DO1', 'P').wire('DO1', 'M', 'G1', 'N').wire('DO1', 'Q', 'H1', '1').wire('H1', '2', 'G1', 'N').p;
    const s = sim(p);
    let r = s.step();
    assert.deepEqual(r.plcRuleInputs, {DO1: 0});
    assert.equal(r.energized.includes('H1'), when === 0, `when=${when} 输入 0`);
    s.set('S1', true);
    r = s.step(10);
    assert.deepEqual(r.plcRuleInputs, {DO1: 1});
    assert.equal(r.energized.includes('H1'), when === 1, `when=${when} 输入 1`);
  }
});

test('PLC 输出：没有规则时按手动指令；模块没供电时手动指令无效', () => {
  const wired = build().add('G1', 'dc').add('DO1', 'plcDO').add('H1', 'lamp')
    .wire('G1', 'P', 'DO1', 'P').wire('DO1', 'M', 'G1', 'N').wire('DO1', 'Q', 'H1', '1').wire('H1', '2', 'G1', 'N').p;
  const s = sim(wired);
  assert.ok(!s.step().energized.includes('H1'));
  s.set('DO1', true);
  assert.ok(s.step(10).energized.includes('H1'));
  const unpowered = build().add('G1', 'dc').add('DO1', 'plcDO', {state: true}).add('H1', 'lamp')
    .wire('DO1', 'Q', 'H1', '1').wire('H1', '2', 'G1', 'N').p;
  assert.deepEqual(evaluateCircuit(unpowered).energized, []);
});

test('工程校验：拒绝结构不完整、未知元件类型、导线接到不存在的端子', () => {
  assert.throws(() => validateProject({}), /不是有效电路工程/);
  assert.throws(() => validateProject({schema: 'circuit-builder/1', name: 'x', components: [{id: 'a', type: 'nope', x: 0, y: 0, tag: 'a'}], wires: [], notes: []}), /元件数据无效/);
  const p = build().add('G1', 'dc').add('H1', 'lamp').wire('G1', 'P', 'H1', '9').p;
  assert.throws(() => validateProject(p), /导线端子不存在/);
});
