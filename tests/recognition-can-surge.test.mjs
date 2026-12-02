// CAN 总线防雷器：信号防雷器的外壳里除了两路印着 1、2 的受保护信号线，还有两路直通的线（总线地线和电缆屏蔽），
// 每路两头旁边各画着接地记号（IEC 60417-5017 接地：三道依次变短的横杠；5020 机壳接地：一道横杠下挂几根斜线）；
// 放电管引出的接地线横穿这两路，只在其中一路上画着连接点——这一路就是和外壳接地（导轨）相连的 G2，另一路只贯通（G1）。
// 接地线伸到外壳侧边的地方是 PE。认成 canSurge4，端子 IN1/OUT1、IN2/OUT2、G1IN/G1OUT、G2IN/G2OUT、PE，印 LINE 的一边进线。
// 近似反例：接地线上没有连接点或两路都有、某一头没画接地记号、两头记号不一样、直通线在框里断开、只有一路直通线、
// 记号的横杠横穿直通线、记号离端子边太远、只有一道横杠的记号、直通线只画在框里不伸出去或在框里只画半截、
// 记号横杠太短、竖杠太短、三道横杠一样长、机壳记号的斜线挂在竖杠一侧、只有一对信号线——这些都只认成普通信号防雷器。
// 位号、标记都是编的，不取自任何实际图纸。PDF 坐标原点在左下角；端子字高 6，即 H≈6。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tracePdf, text} from './helpers/pdf.mjs';
import {matchSnapshot} from './helpers/snapshot.mjs';
import {defs} from '../docs/symbols.js';
import {evaluateCircuit} from '../docs/circuit-solver.js';
import {build} from './helpers/circuit.mjs';

const SNAP = 'recognition-can-surge';
const SURGE = /^(?:spd|signalSPD|canSurge)/;
const brief = r => r.devices.filter(d => SURGE.test(d.type)).map(d => [d.type, d.tag, d.ports.map(p => p.id + '=' + p.label).join(' '), (d.hiddenPorts || []).join(',')])
  .sort((a, b) => a[1].localeCompare(b[1]));
const digest = r => r.devices.filter(d => SURGE.test(d.type)).map(d => ({type: d.type, tag: d.tag, box: d.box, ports: d.ports.map(p => ({id: p.id, label: p.label, x: p.x, y: p.y})), hiddenPorts: d.hiddenPorts, evidence: d.evidence}))
  .sort((a, b) => a.tag.localeCompare(b.tag));

// 一个防雷器：外框左下角 (x, y)，宽 100、高 80；横着画时（rot）整个图形绕外框左下角转 90°，端子在左右两边。
// 信号线在 x+15、x+45，放电管在 x+30；直通线在 x+58、x+78（离信号线 2 的编号只有 12，编号也会挨到它）。
// 选项：
//   kinds: 两路直通线各自的记号 [上头, 下头]，'e' 接地、'c' 机壳接地、'1' 只有一道横杠、'x' 横杠横穿直通线、'far' 记号画在框中间、
//          't' 横杠很短的接地、's' 竖杠很短的接地、'eq' 三道一样长的横杠、'cu' 斜线挂在竖杠一侧的机壳接地、null 不画；
//   dots: 接地线和哪几路直通线相交处画连接点；wire: 接地线伸到 x+98（离右边 2）还是只到 x+90；
//   tracks: 直通线条数；gap: 第一路直通线在框里断开；short: 第一路直通线从上边只画到离下边 20 处，下边另有一段伸出框外的引线；
//   inner: 直通线只画在框里、不伸出框外（不是端子）；sig2: 信号 2 下边印的编号，null 时不画信号 2；line: LINE 印在下边还是上边；pe: 下边另有一根印着 PE 的引线。
function spd(x, y, tag, {kinds = [['c', 'c'], ['e', 'e']], dots = [1], wire = true, tracks = 2, gap = false, short = false, inner = false, sig2 = '2', line = 'bottom', pe = false, rot = false} = {}) {
  const T = (px, py) => rot ? [x + (py - y), y + 80 - (px - x)] : [px, py];
  const L = (x0, y0, x1, y1) => `${T(x0, y0).join(' ')} m ${T(x1, y1).join(' ')} l S`;
  const out = ['0.5 w'];
  // 虚线外框：一段段 3 长、间隔 1.5 的短实线。
  const seg = (x0, y0, x1, y1) => { const n = Math.hypot(x1 - x0, y1 - y0);
    for (let s = 0; s < n; s += 4.5) { const e = Math.min(n, s + 3), f = t => [x0 + (x1 - x0) * t / n, y0 + (y1 - y0) * t / n]; out.push(L(...f(s), ...f(e))); } };
  seg(x, y, x + 100, y); seg(x + 100, y, x + 100, y + 80); seg(x + 100, y + 80, x, y + 80); seg(x, y + 80, x, y);
  // 两路信号线，上下都印着 1、2；放电管接在两路之间。
  for (const [dx, t] of [[15, '1'], [45, '2']]) {
    if (t === '2' && sig2 === null) continue;
    out.push(L(x + dx, y - 20, x + dx, y + 100));
    const [tx, ty] = T(x + dx + 1, y + 84), [bx, by] = T(x + dx + 1, y - 9);
    out.push(text(tx, ty, t), text(bx, by, t === '2' ? sig2 : t));
  }
  const cx = x + 30, cy = y + 40, r = 5, k = 0.5523 * r, P = (px, py) => T(px, py).join(' ');
  out.push(`${P(cx + r, cy)} m ${P(cx + r, cy + k)} ${P(cx + k, cy + r)} ${P(cx, cy + r)} c ${P(cx - k, cy + r)} ${P(cx - r, cy + k)} ${P(cx - r, cy)} c ` +
    `${P(cx - r, cy - k)} ${P(cx - k, cy - r)} ${P(cx, cy - r)} c ${P(cx + k, cy - r)} ${P(cx + r, cy - k)} ${P(cx + r, cy)} c S`,
    L(cx - 4.5, cy, cx - 1.5, cy), L(cx + 1.5, cy, cx + 4.5, cy), L(x + 15, cy, cx - r, cy), L(cx + r, cy, x + 45, cy), L(cx, cy - r, cx, y + 15));
  // 接地线：从放电管下面横穿直通线。
  out.push(L(cx, y + 15, x + (wire ? 98 : 90), y + 15));
  const tx = [58, 78].slice(0, tracks);
  tx.forEach((dx, i) => {
    const X = x + dx;
    if (gap && i === 0) out.push(L(X, y - 20, X, y + 40), L(X, y + 45, X, y + 100));
    else if (short && i === 0) out.push(L(X, y + 20, X, y + 100), L(X, y - 20, X, y));
    else if (inner) out.push(L(X, y, X, y + 80)); else out.push(L(X, y - 20, X, y + 100));
    // 记号画在直通线左边 4：竖杠从端子边往里，横杠在竖杠靠框里的一头（上头）或靠边的一头（下头）。
    for (const [end, kind] of [[1, kinds[i]?.[0]], [0, kinds[i]?.[1]]]) {
      if (!kind) continue;
      const m = kind === 'x' ? X : X - 4, far = kind === 'far', w = kind === 't' ? 0.75 : 2, d = -1;
      const b = far ? y + 40 : end ? y + 73 : y + 3, s0 = kind === 's' ? b + 1 : far ? b + 4 : end ? y + 77 : y + 6;
      out.push(L(m, s0, m, b), L(m - w, b, m + w, b));
      const [w1, w2] = kind === 'eq' ? [w, w] : [0.6 * w, 0.3 * w];
      const g = 0.7;
      if (['e', 'x', 'far', 't', 's', 'eq'].includes(kind)) out.push(L(m - w1, b + d * g, m + w1, b + d * g), L(m - w2, b + d * 2 * g, m + w2, b + d * 2 * g));
      if (kind === 'c' || kind === 'cu') for (const hx of [-1.5, -0.4, 0.7, 1.8]) out.push(L(m + hx, b, m + hx - 0.5, b + (kind === 'cu' ? 1 : d)));
    }
  });
  // 连接点：边长 1.6 的实心小方块。
  for (const i of dots) { const [px, py] = T(x + tx[i], y + 15); out.push(`${px - 0.8} ${py - 0.8} 1.6 1.6 re f`); }
  const [lx, ly] = T(x + 8, line === 'bottom' ? y + 4 : y + 72), [ex, ey] = T(x + 8, line === 'bottom' ? y + 72 : y + 4);
  out.push(text(lx, ly, 'LINE', 4), text(ex, ey, 'EQUIP', 4));
  if (pe) { out.push(L(x + 92, y, x + 92, y - 20)); const [px, py] = T(x + 93, y - 10); out.push(text(px, py, 'PE')); }
  const [gx, gy] = rot ? T(x + 100, y - 8) : [x + 105, y + 70];
  out.push(text(gx, gy, tag));
  return out;
}

const read = parts => tracePdf(parts.flat().join('\n'), {height: 595});

test('CAN 总线防雷器：两路信号加两路带接地记号的直通线，接地线只在一路上有连接点', async () => {
  const r = await read([spd(80, 330, '-F21'), spd(300, 330, '-F22', {dots: [0], line: 'top'}), spd(520, 330, '-F23', {wire: false, pe: true}),
    spd(80, 60, '-F24', {rot: true}), spd(300, 120, '-F25', {kinds: [['e', 'e'], ['e', 'e']]}), spd(520, 120, '-F26', {wire: false})]);
  assert.deepEqual(brief(r), [
    ['canSurge4', '-F21', 'IN1=1 OUT1=1 IN2=2 OUT2=2 G1IN=机壳接地 G1OUT=机壳接地 G2IN=接地 G2OUT=接地 PE=PE', ''],
    // 连接点在左边那路：它是 G2；LINE 印在上边，上边进线。
    ['canSurge4', '-F22', 'IN1=1 OUT1=1 IN2=2 OUT2=2 G1IN=接地 G1OUT=接地 G2IN=机壳接地 G2OUT=机壳接地 PE=PE', ''],
    // 接地线没伸到侧边：PE 用下边印着 PE 的引线。
    ['canSurge4', '-F23', 'IN1=1 OUT1=1 IN2=2 OUT2=2 G1IN=机壳接地 G1OUT=机壳接地 G2IN=接地 G2OUT=接地 PE=PE', ''],
    ['canSurge4', '-F24', 'IN1=1 OUT1=1 IN2=2 OUT2=2 G1IN=机壳接地 G1OUT=机壳接地 G2IN=接地 G2OUT=接地 PE=PE', ''],
    ['canSurge4', '-F25', 'IN1=1 OUT1=1 IN2=2 OUT2=2 G1IN=接地 G1OUT=接地 G2IN=接地 G2OUT=接地 PE=PE', ''],
    // 接地线没伸到侧边、也没有 PE 引线：PE 隐藏。
    ['canSurge4', '-F26', 'IN1=1 OUT1=1 IN2=2 OUT2=2 G1IN=机壳接地 G1OUT=机壳接地 G2IN=接地 G2OUT=接地', 'PE'],
  ]);
  const at = (tag, id) => { const p = r.devices.find(d => d.tag === tag).ports.find(p => p.id === id); return [Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10]; };
  // 页面坐标 y 向下：竖着画的外框上边 y = 595 - 410 = 185，下边 265；印 LINE 的下边进线。
  assert.deepEqual(['IN1', 'OUT1', 'IN2', 'OUT2', 'G1IN', 'G1OUT', 'G2IN', 'G2OUT', 'PE'].map(id => at('-F21', id)),
    [[95, 265], [95, 185], [125, 265], [125, 185], [138, 265], [138, 185], [158, 265], [158, 185], [180, 250]]);
  assert.deepEqual(['IN1', 'OUT1', 'G1IN', 'G2IN', 'G2OUT'].map(id => at('-F22', id)), [[315, 185], [315, 265], [378, 185], [358, 185], [358, 265]]);
  assert.deepEqual(at('-F23', 'PE'), [612, 265]);
  // 横着画：端子在左右两边，印 LINE 的左边进线；信号 1 转到 y = 595 - (60 + 80 - 15) = 470，PE 在下边。
  assert.deepEqual(['IN1', 'OUT1', 'G2IN', 'G2OUT', 'PE'].map(id => at('-F24', id)), [[80.5, 470], [160, 470], [80.5, 533], [160, 533], [95, 555]]);
  const f21 = r.devices.find(d => d.tag === '-F21');
  assert.match(f21.description, /CAN 总线防雷器/);
  assert.ok(f21.evidence.some(e => e.feature === 'generic_bus_spd_two_earth_marked_through_tracks_one_dot_bonded'));
  matchSnapshot(SNAP, '认出', digest(r));
});

test('CAN 总线防雷器近似反例：没有连接点、两路都有、少一头记号、两头记号不同、直通线断开、只有一路、记号横穿、记号太远、只有一道横杠、直通线不出框、直通线只画半截、记号太小、竖杠太短、横杠一样长、斜线挂错边、只有一对信号线', async () => {
  const cases = [
    ['-F31', {dots: []}], ['-F32', {dots: [0, 1]}], ['-F33', {kinds: [['c', null], ['e', 'e']]}], ['-F34', {kinds: [['c', 'e'], ['e', 'e']]}],
    ['-F35', {gap: true}], ['-F36', {tracks: 1, dots: [0]}], ['-F37', {kinds: [['c', 'c'], ['x', 'x']]}], ['-F38', {kinds: [['c', 'c'], ['far', 'e']]}],
    ['-F39', {kinds: [['c', 'c'], ['1', '1']]}], ['-F40', {inner: true}],
    ['-F41', {short: true}], ['-F42', {kinds: [['c', 'c'], ['t', 't']]}], ['-F43', {kinds: [['c', 'c'], ['s', 's']]}], ['-F44', {kinds: [['c', 'c'], ['eq', 'eq']]}],
    ['-F45', {kinds: [['cu', 'cu'], ['e', 'e']]}],
  ];
  const r = await read(cases.map(([tag, o], i) => spd(40 + (i % 4) * 200, 20 + Math.floor(i / 4) * 140, tag, o)));
  const got = brief(r);
  assert.deepEqual(got.map(d => d[1]), cases.map(c => c[0]));
  for (const d of got) assert.deepEqual(d.slice(0, 3), ['signalSPD', d[1], 'IN1=1 OUT1=1 IN2=2 OUT2=2'], d[1]);
  // 只有一路信号线时也不认成总线防雷器。
  const one = await read([spd(80, 330, '-F46', {sig2: null})]);
  assert.deepEqual(brief(one).map(d => d.slice(0, 3)), [['signalSPD', '-F46', 'IN1=1 OUT1=1']]);
  matchSnapshot(SNAP, '近似反例', digest(r));
});

test('CAN 总线防雷器元件库：四路各自贯通，G2 和 PE 相连，G1 和 PE 不通', () => {
  assert.deepEqual(defs.canSurge4.ports.map(p => p[0]), ['IN1', 'OUT1', 'IN2', 'OUT2', 'G1IN', 'G1OUT', 'G2IN', 'G2OUT', 'PE']);
  // 电源正极接 from，lamp 接在 to 和负极之间，看灯亮不亮。
  const lit = (from, to) => evaluateCircuit(build().add('G1', 'dc').add('F1', 'canSurge4').add('H1', 'lamp')
    .wire('G1', 'P', 'F1', from).wire('F1', to, 'H1', '1').wire('H1', '2', 'G1', 'N').p).energized.includes('H1');
  assert.deepEqual([['IN1', 'OUT1'], ['IN2', 'OUT2'], ['G1IN', 'G1OUT'], ['G2IN', 'G2OUT'], ['G2IN', 'PE'], ['G1IN', 'PE'], ['IN1', 'PE'], ['IN1', 'OUT2']].map(([a, b]) => lit(a, b)),
    [true, true, true, true, true, false, false, false]);
});
