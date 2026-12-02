// 三极管和 MOSFET（docs/generic-symbols.js 的 classifyBjt / classifyMosfet）。
// 1. 三极管（IEC 60617 S00663 / S00664）：集电极、发射极两条斜线从导线拐到旁边的基极横杠上，基极线从横杠往外引出；
//    没有单独的门极板（有门极板的是 IGBT）。发射极斜线上画箭头：朝外（指向导线）为 NPN，朝里（指向横杠）为 PNP。
// 2. MOSFET（IEC 60617 S00676–S00683）：漏极、源极引线从导线垂直拐到沟道横杠，沟道外侧隔开一块栅极板，栅极线从板往外引出；
//    中间的衬底引线画箭头并沿导线接到源极，所以导线断口到衬底引线为止，源极引线在它外侧不远处。箭头朝沟道为 N 沟道，朝外为 P 沟道。
//    沟道画成三段（增强型）或一整条（耗尽型）都认。
// 位号、端子名都是编的，不取自任何实际图纸。PDF 坐标原点在左下角，页高 595；字高 6，即 H≈6。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tracePdf, text} from './helpers/pdf.mjs';
import {matchSnapshot} from './helpers/snapshot.mjs';
import {defs} from '../docs/symbols.js';
import {evaluateCircuit} from '../docs/circuit-solver.js';
import {build} from './helpers/circuit.mjs';

const SNAP = 'recognition-transistors';
const page = parts => ['0.5 w', ...parts.filter(Boolean)].join('\n');
const KIND = /^(?:npn|pnp|nmos|pmos|igbt|diode|thyristor)$/;
const mine = r => r.devices.filter(d => d.generic && KIND.test(d.type));
const brief = r => mine(r).map(d => [d.type, d.tag, d.ports.map(p => p.id + '=' + p.label).join(' ')]).sort((a, b) => a[1].localeCompare(b[1]));
const at = (r, tag) => mine(r).find(d => d.tag === tag).ports.map(p => [p.id, Math.round(p.x), Math.round(p.y)]);
const digest = r => mine(r).map(d => ({type: d.type, tag: d.tag, box: d.box, ports: d.ports.map(p => ({id: p.id, label: p.label, x: p.x, y: p.y})), evidence: d.evidence}))
  .sort((a, b) => a.tag.localeCompare(b.tag));
// 画法都按竖着写；flip 为 true 时 x、y 对调，画成横的。
const L = flip => (x0, y0, x1, y1) => flip ? `${y0} ${x0} m ${y1} ${x1} l S` : `${x0} ${y0} m ${x1} ${y1} l S`;
const T = flip => (x, y, s) => flip ? text(y, x, s) : text(x, y, s);
// 箭头：尖在 (tx, ty)，朝 (dx, dy) 方向；两笔往回 3、往两边各 1.5 张开；filled 时画实心三角。
const arrow = (line, flip, tx, ty, dx, dy, filled = false) => { const n = Math.hypot(dx, dy); dx /= n; dy /= n; const bx = tx - 3 * dx, by = ty - 3 * dy;
  const p1 = [bx - 1.5 * dy, by + 1.5 * dx], p2 = [bx + 1.5 * dy, by - 1.5 * dx];
  if (!filled) return [line(tx, ty, ...p1), line(tx, ty, ...p2)];
  const q = ([x, y]) => flip ? `${y} ${x}` : `${x} ${y}`;
  return [`${q(p1)} m ${q([tx, ty])} l ${q(p2)} l h f`]; };

// 三极管：导线在 x，上段下到 330，下段从 290 起；横杠在导线左边 off（默认 10，y 324–296），基极线在 y 310 往左引出 20。
// arrow：'out' 发射极（下斜线）箭头朝导线，'in' 朝横杠，'none' 不画，'both' 两条斜线都画，'ticks' 只在发射极斜线上横划两道；
// plate 时横杠外侧再画一块板；skew 时发射极斜线多拐出 6、够不着横杠；stray 时集电极斜线上往两边多出四根短线。
const bjt = (x, tag, {arrow: a = 'out', flip = false, filled = false, base = true, baseIn = false, plate = false, bar = [324, 296], top = false,
  off = 10, skew = false, stray = false} = {}) => {
  const line = L(flip), t = T(flip), b = x - off, eb = skew ? b - 6 : b;
  const out = [line(x, 400, x, 330), line(x, 290, x, 220), line(x, 330, b, 320), line(x, 290, eb, 300), line(b, bar[0], b, bar[1]), t(x + 10, 312, tag)];
  if (base) out.push(baseIn ? line(b, 310, x - 4, 310) : line(b, 310, b - 20, 310));
  if (plate) out.push(line(b - 3, 324, b - 3, 296));
  if (stray) out.push(line(b + 3, 323, b - 0.5, 326.5), line(b + 7, 327, b + 3.5, 330.5), line(b + 8.5, 321.5, b + 5, 325), line(b + 5.5, 318.5, b + 2, 322));
  // 箭头沿斜线画：从横杠一端到导线一端的 0.8 处（朝导线）或 0.2 处（朝横杠）。
  const [p, q] = top ? [[b, 320], [x, 330]] : [[eb, 300], [x, 290]], pt = k => [p[0] + k * (q[0] - p[0]), p[1] + k * (q[1] - p[1])];
  const d = [q[0] - p[0], q[1] - p[1]];
  if (a === 'out') out.push(...arrow(line, flip, ...pt(0.8), d[0], d[1], filled));
  if (a === 'in') out.push(...arrow(line, flip, ...pt(0.2), -d[0], -d[1], filled));
  if (a === 'both') out.push(...arrow(line, flip, x - 2, 292, 1, -1), ...arrow(line, flip, x - 2, 328, 1, 1));
  if (a === 'ticks') for (const k of [0.4, 0.6]) { const [cx, cy] = pt(k), n = Math.hypot(...d), ux = -d[1] / n * 1.5, uy = d[0] / n * 1.5;
    out.push(line(cx - ux, cy - uy, cx + ux, cy + uy)); }
  return out;
};

test('三极管：两条斜线接基极横杠、基极线往外引出，发射极箭头朝外为 NPN、朝里为 PNP；箭头两笔或实心、竖画横画都认', async () => {
  const r = await tracePdf(page([...bjt(150, '-V1'), ...bjt(250, '-V2', {arrow: 'in', filled: true}), ...bjt(350, '-V3', {top: true}),
    text(118, 312, 'B1')]));
  assert.deepEqual(brief(r), [['npn', '-V1', 'C=C E=E B=B1'], ['pnp', '-V2', 'C=C E=E B=B'], ['npn', '-V3', 'E=E C=C B=B']]);
  // 上段导线端 (150, 330) → 页面 y 265；基极线外端 (120, 310) → (120, 285)。
  assert.deepEqual(at(r, '-V1'), [['C', 150, 265], ['E', 150, 305], ['B', 120, 285]]);
  matchSnapshot(SNAP, '三极管', digest(r));
  const h = await tracePdf(page([...bjt(150, '-V4', {flip: true}), ...bjt(300, '-V5', {flip: true, arrow: 'in'})]));
  assert.deepEqual(brief(h).map(d => d[0] + ' ' + d[1]), ['npn -V4', 'pnp -V5']);
  // 集电极斜线上多出几根短线，不算箭头，照样认得出发射极。
  const st = await tracePdf(page(bjt(150, '-V6', {stray: true})));
  assert.deepEqual(brief(st).map(d => d[0] + ' ' + d[1]), ['npn -V6']);
});

test('三极管近似反例：没有箭头或只有横划、两条斜线都有箭头、没有基极线、基极线朝导线一侧、横杠够不着斜线或贴着导线或离太远、发射极斜线够不着横杠，横杠外侧多一块板，都不认成三极管', async () => {
  const r = await tracePdf(page([...bjt(100, '-V1', {arrow: 'none'}), ...bjt(180, '-V2', {arrow: 'both'}), ...bjt(260, '-V3', {base: false}),
    ...bjt(340, '-V4', {baseIn: true}), ...bjt(420, '-V5', {bar: [316, 304]}), ...bjt(500, '-V6', {plate: true})]));
  assert.ok(!r.devices.some(d => /^(?:npn|pnp)$/.test(d.type)), JSON.stringify(brief(r)));
  // 横杠贴着导线或离得太远、发射极斜线够不着横杠、斜线上只是两道横划（没有方向）。
  const r2 = await tracePdf(page([...bjt(100, '-V7', {off: 2}), ...bjt(200, '-V8', {off: 24}), ...bjt(300, '-V9', {skew: true}), ...bjt(400, '-V10', {arrow: 'ticks'})]));
  assert.ok(!r2.devices.some(d => /^(?:npn|pnp)$/.test(d.type)), JSON.stringify(brief(r2)));
});

// MOSFET：导线在 x，漏极段下到 330，漏极引线在 y 330 往左 12 到沟道；衬底引线在 y 310，导线从 310 往下接源极；源极引线在 y src。
// 沟道 x − 12（三段或一整条），栅极板 x − 16，栅极线在 y 312 往左引出 16。arrow：'in' 衬底箭头朝沟道，'out' 朝外。
// mirror 时上下颠倒（源极在上）。off 为沟道离导线的距离（默认 12）；skew 时漏极引线多伸出 6 越过沟道；srcShort 时源极引线够不着导线，srcStub 时源极引线只从导线伸出 6、够不着沟道；
// plateUp 时栅极板整块挪到沟道上方；gateIn 时栅极线从板往导线一侧伸；ticks 时衬底引线上只斜划两道。
const fet = (x, tag, {arrow: a = 'in', mirror = false, solid = false, plate = true, gate = true, src = 295, both = false, flip = false,
  off = 12, skew = false, srcShort = false, srcStub = false, plateUp = false, gateIn = false} = {}) => {
  const line0 = L(flip), y = v => mirror ? 620 - v : v, line = (x0, y0, x1, y1) => line0(x0, y(y0), x1, y(y1)), t = T(flip), ch = x - off;
  const out = [line(x, 400, x, 330), line(x, 330, skew ? ch - 6 : ch, 330), line(x, 310, ch, 310), line(x, 310, x, 220),
    src ? line(srcShort ? x - 6 : x, src, srcStub ? x - 6 : ch, src) : '', t(x + 10, y(312), tag)];
  out.push(...(solid ? [line(ch, 333, ch, 292)] : [line(ch, 333, ch, 327), line(ch, 313, ch, 307), line(ch, 298, ch, 292)]));
  const [p0, p1, gy] = plateUp ? [336, 366, 351] : [333, 292, 312];
  if (plate) out.push(line(ch - 4, p0, ch - 4, p1));
  if (gate) out.push(gateIn ? line(ch - 4, gy, ch - 1, gy) : line(ch - 4, gy, ch - 20, gy));
  if (a === 'ticks') out.push(line(ch + 4, 308, ch + 6, 312), line(ch + 7, 308, ch + 9, 312));
  // 箭头写在未颠倒的坐标里，再按 y() 颠倒。
  const arrowAt = (tx, ty, dx) => { const n = Math.abs(dx); const bx = tx - 3 * dx / n; return [line(tx, ty, bx, ty + 1.5), line(tx, ty, bx, ty - 1.5)]; };
  if (a === 'in') out.push(...arrowAt(ch + 2, 310, -1));
  if (a === 'out') out.push(...arrowAt(x - 2, 310, 1));
  if (both) out.push(...arrowAt(ch + 2, 330, -1));
  return out;
};

test('MOSFET：漏源引线接沟道、外侧栅极板和栅极线，衬底箭头朝沟道为 N 沟道、朝外为 P 沟道；源极在上下、沟道一整条、横画都认', async () => {
  const r = await tracePdf(page([...fet(150, '-Q1'), ...fet(250, '-Q2', {arrow: 'out'}), ...fet(350, '-Q3', {mirror: true}), ...fet(450, '-Q4', {solid: true}),
    text(112, 314, 'G1')]));
  assert.deepEqual(brief(r), [['nmos', '-Q1', 'D=D S=S G=G1'], ['pmos', '-Q2', 'D=D S=S G=G'], ['nmos', '-Q3', 'S=S D=D G=G'], ['nmos', '-Q4', 'D=D S=S G=G']]);
  // 漏极段端 (150, 330) → 页面 y 265；衬底引线处 (150, 310) → 285；栅极线外端 (118, 312) → (118, 283)。
  assert.deepEqual(at(r, '-Q1'), [['D', 150, 265], ['S', 150, 285], ['G', 118, 283]]);
  matchSnapshot(SNAP, 'MOSFET', digest(r));
  const h = await tracePdf(page([...fet(150, '-Q5', {flip: true}), ...fet(300, '-Q6', {flip: true, arrow: 'out'})]));
  assert.deepEqual(brief(h).map(d => d[0] + ' ' + d[1]), ['nmos -Q5', 'pmos -Q6']);
});

test('MOSFET 近似反例：没有栅极板或板不在沟道旁、没有栅极线或线朝里、没有源极引线或源极引线离得太远、够不着导线或沟道，沟道贴着导线或离太远、漏极引线越过沟道，没有箭头或只有斜划、两条引线都有箭头，都不认成 MOSFET', async () => {
  const r = await tracePdf(page([...fet(100, '-Q1', {plate: false}), ...fet(180, '-Q2', {gate: false}), ...fet(260, '-Q3', {src: 0}), ...fet(340, '-Q4', {src: 270}),
    ...fet(420, '-Q5', {arrow: 'none'}), ...fet(500, '-Q6', {both: true})]));
  assert.ok(!r.devices.some(d => /^(?:nmos|pmos)$/.test(d.type)), JSON.stringify(brief(r)));
  // 沟道贴着导线或离得太远、漏极引线越过沟道、源极引线够不着导线或够不着沟道、栅极板不在沟道旁、栅极线朝里、衬底引线上只是两道斜划。
  const r2 = await tracePdf(page([...fet(80, '-Q7', {off: 2}), ...fet(150, '-Q8', {off: 24}), ...fet(220, '-Q9', {skew: true}), ...fet(290, '-Q10', {srcShort: true}),
    ...fet(360, '-Q11', {plateUp: true}), ...fet(430, '-Q12', {gateIn: true}), ...fet(500, '-Q13', {arrow: 'ticks'}), ...fet(570, '-Q14', {srcStub: true})]));
  assert.ok(!r2.devices.some(d => /^(?:nmos|pmos)$/.test(d.type)), JSON.stringify(brief(r2)));
});

test('元件库：三极管和 MOSFET 按基极 / 栅极未驱动处理，集电极—发射极、漏极—源极不导通', () => {
  assert.deepEqual(defs.npn.ports.map(p => p[0]), ['C', 'E', 'B']);
  assert.deepEqual(defs.pnp.ports.map(p => p[0]), ['C', 'E', 'B']);
  assert.deepEqual(defs.nmos.ports.map(p => p[0]), ['D', 'S', 'G']);
  assert.deepEqual(defs.pmos.ports.map(p => p[0]), ['D', 'S', 'G']);
  const lit = (type, a, b) => evaluateCircuit(build().add('G1', 'dc').add('V1', type).add('H1', 'lamp')
    .wire('G1', 'P', 'V1', a).wire('V1', b, 'H1', '1').wire('H1', '2', 'G1', 'N').p).energized.includes('H1');
  assert.equal(lit('npn', 'C', 'E'), false);
  assert.equal(lit('pnp', 'E', 'C'), false);
  assert.equal(lit('nmos', 'D', 'S'), false);
  assert.equal(lit('pmos', 'S', 'D'), false);
});
