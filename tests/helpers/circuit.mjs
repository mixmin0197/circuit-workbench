// 测试用的小工具：手搭电路、按时间推进仿真。和 docs/circuit-examples.js 的 add/wire 写法一致。
import {defaultComponent} from '../../docs/symbols.js';
import {evaluateCircuit} from '../../docs/circuit-solver.js';

export function build(name = 'test') {
  const p = {schema: 'circuit-builder/1', name, components: [], wires: [], notes: []};
  let n = 0;
  const api = {
    p,
    add(id, type, options = {}) {
      p.components.push({...defaultComponent(type, 120 * p.components.length, 200, p.components), id, tag: options.tag || id, ...options});
      return api;
    },
    wire(a, ap, b, bp) {
      p.wires.push({id: 'w' + (++n), from: {component: a, port: ap}, to: {component: b, port: bp}, points: []});
      return api;
    },
  };
  return api;
}

// 教学回路用 crypto.randomUUID() 生成导线 id；换成固定 id，快照才稳定。
export function stableWireIds(p) {
  p.wires.forEach((w, i) => { w.id = 'w' + (i + 1); });
  return p;
}

// 和 builder.js 的 solve() 一样：上一次结果作为 previous，时间用毫秒。
export function sim(p) {
  let rt = {}, t = 0;
  const api = {
    p,
    c: id => {
      const c = p.components.find(x => x.id === id);
      if (!c) throw Error('没有元件 ' + id);
      return c;
    },
    set(id, state) { api.c(id).state = state; return api; },
    step(ms = 0) {
      t += ms;
      rt = evaluateCircuit(p, rt, t, {forcedCoilIds: rt.forcedCoilIds});
      return rt;
    },
    press(id, ms = 10) { api.set(id, true); api.step(ms); api.set(id, false); return api.step(ms); },
    get r() { return rt; },
    get t() { return t; },
  };
  return api;
}

// 快照里只留看得懂、会影响教学结论的字段。
export function view(r) {
  const pick = o => Object.fromEntries(Object.entries(o || {}).sort(([a], [b]) => a.localeCompare(b)));
  return {
    coils: pick(r.coils),
    contacts: pick(r.contacts),
    energized: [...(r.energized || [])].sort(),
    closed: pick(r.closed),
    remaining: pick(r.remaining),
    inrush: pick(r.inrush),
    unstable: !!r.unstable,
    shorts: [...(r.shorts || [])].sort(),
    warnings: [...(r.warnings || [])],
  };
}
