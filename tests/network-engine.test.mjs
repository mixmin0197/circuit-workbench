// docs/engine.js：连接表（节点 + 支路）求解，网页里核对后的识别结果走这一条。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {solveNetwork, validateNetwork} from '../docs/engine.js';

const net = (extra = []) => ({
  sources: [{id: 'G', positive: 'P', negative: 'N'}],
  edges: [
    {id: 'w1', kind: 'wire', from: 'P', to: 'a', confirmed: true},
    {id: 'S1', kind: 'switch', from: 'a', to: 'b', confirmed: true},
    {id: 'K1', kind: 'coil', from: 'b', to: 'N', confirmed: true},
    {id: 'k1a', kind: 'no', control: 'K1', from: 'P', to: 'c', confirmed: true},
    {id: 'H1', kind: 'load', from: 'c', to: 'N', confirmed: true},
    ...extra,
  ],
});

test('只用已确认的支路；开关合上后线圈吸合、触点带灯', () => {
  const m = net([{id: 'x', kind: 'wire', from: 'P', to: 'N', confirmed: false}]);
  assert.doesNotThrow(() => validateNetwork(m));
  let r = solveNetwork(m, {});
  assert.deepEqual(r.coils, {K1: false});
  assert.deepEqual(r.energized, []);
  assert.equal(r.unconfirmed, 1, '未确认的短接线不参与求解');
  assert.deepEqual(r.shorts, []);
  r = solveNetwork(m, {S1: true});
  assert.deepEqual(r.coils, {K1: true});
  assert.deepEqual(r.energized.sort(), ['H1', 'K1']);
  assert.equal(r.unstable, false);
});

test('自保持：previous 里线圈已吸合时，松开开关仍保持', () => {
  const m = net([{id: 'hold', kind: 'no', control: 'K1', from: 'a', to: 'b', confirmed: true}]);
  const on = solveNetwork(m, {S1: true});
  assert.equal(solveNetwork(m, {}, on.coils).coils.K1, true);
  assert.equal(solveNetwork(m, {}, {}).coils.K1, false);
});

test('已确认支路把电源正负直接接通：报短路，负载不得电', () => {
  const r = solveNetwork(net([{id: 'x', kind: 'wire', from: 'P', to: 'N', confirmed: true}]), {S1: true});
  assert.deepEqual(r.shorts, ['G']);
  assert.deepEqual(r.energized, []);
});

test('线圈经自己的常闭供电：不收敛，全部线圈按失电处理', () => {
  const m = {sources: [{id: 'G', positive: 'P', negative: 'N'}], edges: [
    {id: 'k', kind: 'nc', control: 'K1', from: 'P', to: 'a', confirmed: true},
    {id: 'K1', kind: 'coil', from: 'a', to: 'N', confirmed: true}]};
  const r = solveNetwork(m);
  assert.equal(r.unstable, true);
  assert.deepEqual(r.coils, {K1: false});
  assert.ok(r.warnings.length > 0);
});

test('连接表校验：重复支路位号、未知支路类型', () => {
  assert.throws(() => validateNetwork(net([{id: 'S1', kind: 'wire', from: 'a', to: 'b', confirmed: true}])), /不能重复/);
  assert.throws(() => validateNetwork(net([{id: 'z', kind: 'fuse', from: 'a', to: 'b', confirmed: true}])), /未知支路类型/);
});
