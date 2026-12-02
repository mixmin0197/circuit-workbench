// 热过载继电器主回路、电磁制动器、AC/DC 开关电源、插接件、编码器接口，以及保护开关下方同位号的脱扣器方框：
// 1. 热过载：方框里每一极导线同轴进出，中间向同一侧折一个台阶；正好三极时认成三相热过载继电器主回路，
//    端子号按印的 1L1…6T3 定线侧，引线短段进框时端口落在短段外端，长导线直接进框时落在框边上。
// 2. 制动器：方框一边两三根引线，另一边一根短线，短线末端两道斜线分开顶到一道横档上；三根引线是三相制动器，两根是制动器线圈（PE 隐藏）。
// 3. 开关电源：方框被对角线一分为二，一半画交流符号（波浪线或印 ~/AC），另一半画直流符号（一实一虚两道横线或印 =/DC），
//    引线按印的 L、N、PE、+、−、11/12/14 接；三根 − 是 2+/3− 型，否则是普通交流转直流开关电源，没画的端子隐藏。
// 4. 插接件：每芯一个插座弧顶、一根插进弧里的插针，导线从弧顶进、从针尾出；两芯是两极插接件（按 L/N 标记），四芯是四芯插头。
// 5. 编码器接口：标着 ENCODER/编码器 的方框，最多十二根引线，端口号按印的针号，标签带框里的信号名，没接线的针隐藏。
// 6. 保护开关刀片下方、印着同一位号、被读成熔断器的方框是它自己的脱扣器，合并进保护开关。
// 近似反例：导线直穿的方框、只有两极台阶的方框；短线末端只有横档或接地横档的方框；没有对角线、两半都是交流、引线没印标记的方框；
// 只有一芯、或者没有插针的插座；没标编码器的十二针方框；不同位号的熔断器。
// 位号、标记都是编的，不取自任何实际图纸。PDF 坐标原点在左下角；端子字高 6，即 H≈6。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tracePdf, text} from './helpers/pdf.mjs';
import {matchSnapshot} from './helpers/snapshot.mjs';

const SNAP = 'recognition-power';
const brief = (r, re) => r.devices.filter(d => re.test(d.type)).map(d => [d.type, d.tag, d.ports.map(p => p.id + '=' + p.label).join(' '), (d.hiddenPorts || []).join(',')])
  .sort((a, b) => a[1].localeCompare(b[1]) || a[0].localeCompare(b[0]));
const digest = (r, re) => r.devices.filter(d => re.test(d.type)).map(d => ({type: d.type, tag: d.tag, box: d.box, ports: d.ports.map(p => ({id: p.id, label: p.label, x: p.x, y: p.y})), hiddenPorts: d.hiddenPorts, evidence: d.evidence}))
  .sort((a, b) => a.tag.localeCompare(b.tag) || a.type.localeCompare(b.type) || a.box.x - b.box.x);
const line = (x0, y0, x1, y1) => `${x0} ${y0} m ${x1} ${y1} l S`;
const rect = (x, y, w, h) => `${x} ${y} m ${x + w} ${y} l ${x + w} ${y + h} l ${x} ${y + h} l h S`;

// 竖向热过载：方框左下角 (bx, 400)，宽 42、高 15；三极在 bx+7、+21、+35。split 时进出框的是单独的短段（像很多 CAD 导出的那样）。
// steps 是每极台阶的方向（-1 向左，1 向右，0 不折、直穿，'gap' 框里断开、什么也没画）；flip 时印的端子号上下颠倒（负载侧在上）。
const overload = (bx, tag, {split = false, steps = [-1, -1, -1], marks = true, flip = false} = {}) => [rect(bx, 400, 42, 15),
  ...steps.flatMap((s, k) => { const x = bx + 7 + 14 * k;
    const ins = split ? [line(x, 470, x, 422), line(x, 422, x, 410)] : [line(x, 470, x, 410)];
    const outs = split ? [line(x, 402, x, 393), line(x, 393, x, 340)] : [line(x, 402, x, 340)];
    const body = s === 'gap' ? [] : s ? [line(x, 410, x + 4 * s, 410), line(x + 4 * s, 410, x + 4 * s, 402), line(x + 4 * s, 402, x, 402)] : [line(x, 410, x, 402)];
    const [up, down] = flip ? [`${2 * k + 2}T${k + 1}`, `${2 * k + 1}L${k + 1}`] : [`${2 * k + 1}L${k + 1}`, `${2 * k + 2}T${k + 1}`];
    return [...ins, ...body, ...outs, ...(marks ? [text(x + 1, 417, up, 5), text(x + 1, 393, down, 5)] : [])]; }),
  text(bx - 20, 420, tag)];
// 横向热过载：导线从左进右出，台阶向上折。
const overloadAcross = (by, tag) => [rect(600, by, 15, 42),
  ...[0, 1, 2].flatMap(k => { const y = by + 7 + 14 * k;
    return [line(540, y, 605, y), line(605, y, 605, y + 4), line(605, y + 4, 613, y + 4), line(613, y + 4, 613, y), line(613, y, 680, y)]; }),
  text(598, by + 46, tag)];

test('热过载继电器：三极台阶的方框认成三相热过载主回路，端口落在进出框的位置，按印的端子号定线侧，横画的也认', async () => {
  const r = await tracePdf(['0.5 w', ...overload(100, '-F41'), ...overload(250, '-F42', {split: true}), ...overloadAcross(200, '-F43'), ...overload(400, '-F47', {flip: true})].join('\n'), {height: 595});
  assert.deepEqual(brief(r, /^overload/), [
    ['overloadMain3', '-F41', '1=1L1 2=2T1 3=3L2 4=4T2 5=5L3 6=6T3', ''],
    ['overloadMain3', '-F42', '1=1L1 2=2T1 3=3L2 4=4T2 5=5L3 6=6T3', ''],
    ['overloadMain3', '-F43', '1=1L1 2=2T1 3=3L2 4=4T2 5=5L3 6=6T3', ''],
    ['overloadMain3', '-F47', '1=1L1 2=2T1 3=3L2 4=4T2 5=5L3 6=6T3', ''],
  ]);
  const at = tag => r.devices.find(d => d.tag === tag).ports.map(p => [p.id, p.x, p.y]);
  // 长导线直接进框：端口在框边（页面坐标向下：180 = 595 − 415，195 = 595 − 400）。
  assert.deepEqual(at('-F41'), [['1', 107, 180], ['2', 107, 195], ['3', 121, 180], ['4', 121, 195], ['5', 135, 180], ['6', 135, 195]]);
  // 进框的是短段：端口在短段外端（173 = 595 − 422，202 = 595 − 393）。
  assert.deepEqual(at('-F42').slice(0, 2), [['1', 257, 173], ['2', 257, 202]]);
  // 端子号印反了（T 在上、L 在下）：线侧 1/3/5 在下边框。
  assert.deepEqual(at('-F47').slice(0, 2), [['1', 407, 195], ['2', 407, 180]]);
  // 横画的：左边是线侧。
  const across = r.devices.find(d => d.tag === '-F43');
  assert.ok(across.ports.filter(p => +p.id % 2).every(p => p.x === 600) && across.ports.filter(p => !(+p.id % 2)).every(p => p.x === 615));
  matchSnapshot(SNAP, '热过载', digest(r, /^overload/));
});

test('热过载近似反例：导线直穿的方框、框里断开没有台阶、只有两极台阶、台阶方向不一致', async () => {
  const r = await tracePdf(['0.5 w', ...overload(100, '-F44', {steps: [0, 0, 0]}), ...overload(250, '-F45', {steps: [-1, -1]}), ...overload(400, '-F46', {steps: [-1, 1, -1]}), ...overload(550, '-F48', {steps: ['gap', 'gap', 'gap']})].join('\n'), {height: 595});
  assert.deepEqual(brief(r, /^overload/), []);
});

// 制动器：方框左下角 (bx, 100)，宽 40、高 14，引线从上边伸出，右边是制动标记。mark: 'brake' 完整标记，'bar' 只有横档，'earth' 接地三道横档。
const brake = (bx, tag, {feeds = 3, mark = 'brake'} = {}) => {
  const xs = feeds === 3 ? [bx + 7, bx + 20, bx + 33] : [bx + 10, bx + 30];
  const right = bx + 40, m = right + 9;
  const marks = {brake: [line(right, 107, m, 107), line(m, 105, m, 109), line(m, 109, m + 3, 111), line(m, 105, m + 3, 103), line(m + 3, 100, m + 3, 114)],
    bar: [line(right, 107, m, 107), line(m + 3, 100, m + 3, 114)],
    earth: [line(right, 107, m, 107), line(m, 100, m, 114), line(m + 2, 102, m + 2, 112), line(m + 4, 104, m + 4, 110)]}[mark];
  return [rect(bx, 100, 40, 14), ...xs.flatMap((x, k) => [line(x, 114, x, 180), text(x + 1, 108, String(k + 1))]), ...marks, ...(tag ? [text(bx - 20, 120, tag)] : [])];
};

test('制动器：方框加制动标记，三根引线是三相制动器，两根是制动器线圈（PE 隐藏），没有位号用临时名', async () => {
  const r = await tracePdf(['0.5 w', ...brake(100, '-Y51'), ...brake(300, '', {feeds: 2})].join('\n'), {height: 595});
  assert.deepEqual(brief(r, /^brake/), [
    ['brake3', '-Y51', '1=1 2=2 3=3', ''],
    ['brake', '制动器（临时）', '1=1 2=2', 'PE'],
  ]);
  const b = r.devices.find(d => d.tag === '-Y51');
  // 端口在上边框（481 = 595 − 114），外框把制动标记也包进去。
  assert.deepEqual(b.ports.map(p => [p.x, p.y]), [[107, 481], [120, 481], [133, 481]]);
  assert.ok(b.box.x + b.box.w >= 152);
  matchSnapshot(SNAP, '制动器', digest(r, /^brake/));
});

test('制动器近似反例：短线末端只有横档、接地横档', async () => {
  const r = await tracePdf(['0.5 w', ...brake(100, '-Y52', {mark: 'bar'}), ...brake(300, '-Y53', {mark: 'earth'})].join('\n'), {height: 595});
  assert.deepEqual(brief(r, /^brake/), []);
});

// 开关电源：方框左下角 (bx, 300)，宽 60、高 72。diag: 'rise' 从左下到右上，'fall' 从左上到右下，'' 不画。
// ac / dc 是每一半画的符号：'wave' 波浪线、'bars' 一实一虚两道横线、文字直接印出。
const supply = (bx, tag, {diag = 'rise', halves = ['wave', 'bars'], top = ['L', 'N', 'PE'], right = ['+', '+', '-', '-', '-'], bottom = ['11', '14', '12']} = {}) => {
  // 'rise' 时左上、右下两半；'fall' 时左下、右上两半。
  const spots = diag === 'fall' ? [[bx + 10, 318], [bx + 34, 352]] : [[bx + 8, 355], [bx + 36, 312]];
  const sign = (kind, [x, y]) => kind === 'wave' ? [`${x} ${y} m ${x + 3} ${y + 4} ${x + 6} ${y + 4} ${x + 9} ${y} c ${x + 12} ${y - 4} ${x + 15} ${y - 4} ${x + 18} ${y} c S`]
    : kind === 'bars' ? [line(x, y, x + 14, y), line(x, y - 3, x + 3, y - 3), line(x + 5.5, y - 3, x + 8.5, y - 3), line(x + 11, y - 3, x + 14, y - 3)]
    : [text(x, y - 2, kind, 8)];
  return [rect(bx, 300, 60, 72), ...(diag === 'rise' ? [line(bx, 300, bx + 60, 372)] : diag === 'fall' ? [line(bx, 372, bx + 60, 300)] : []),
    ...sign(halves[0], spots[0]), ...sign(halves[1], spots[1]),
    ...top.flatMap((t, k) => [line(bx + 15 + 15 * k, 372, bx + 15 + 15 * k, 400), ...(t ? [text(bx + 16 + 15 * k, 366, t)] : [])]),
    ...right.flatMap((t, k) => [line(bx + 60, 362 - 10 * k, bx + 90, 362 - 10 * k), ...(t ? [text(bx + 61, 363 - 10 * k, t)] : [])]),
    ...bottom.flatMap((t, k) => [line(bx + 15 + 10 * k, 300, bx + 15 + 10 * k, 270), ...(t ? [text(bx + 16 + 10 * k, 302, t, 5)] : [])]),
    text(bx - 22, 365, tag)];
};

test('开关电源：对角线方框一半交流一半直流，按印的标记接线；三根 − 是 2+/3− 型，其余是普通开关电源', async () => {
  const r = await tracePdf(['0.5 w', ...supply(100, '-G61'), ...supply(300, '-G62', {diag: 'fall', halves: ['=', '~'], top: ['L', 'N'], right: ['+', '-'], bottom: []})].join('\n'), {height: 595});
  assert.deepEqual(brief(r, /^psu/), [
    ['psuACDC5', '-G61', 'L=L N=N PE=PE P=+ P2=+ M=− M2=− M3=− 11=11 14=14 12=12', ''],
    ['psu', '-G62', 'L=L N=N P=+ M=−', 'PE,P2,M2,11,12,14'],
  ]);
  // 引线端口都在外框边上。
  for (const d of r.devices.filter(d => /^psu/.test(d.type)))
    assert.ok(d.ports.every(p => [d.box.y, d.box.y + d.box.h].some(y => Math.abs(p.y - y) < 0.6) || [d.box.x, d.box.x + d.box.w].some(x => Math.abs(p.x - x) < 0.6)), d.tag);
  matchSnapshot(SNAP, '开关电源', digest(r, /^psu/));
});

test('开关电源近似反例：没有对角线、两半都是交流、引线没印标记', async () => {
  const r = await tracePdf(['0.5 w', ...supply(100, '-G63', {diag: ''}), ...supply(300, '-G64', {halves: ['wave', 'wave']}),
    ...supply(500, '-G65', {right: ['+', '', '-', '-', '-']})].join('\n'), {height: 595});
  assert.deepEqual(brief(r, /^psu/), []);
});

// 插接件的一芯：插座弧顶在上（圆心在 y=300、半径 4.5），插针从弧里往下 8，导线从弧顶进、从针尾出。pin=false 时没有插针，导线直通。
const core = (x, label, {pin = true} = {}) => [
  `${x - 4.5} 300 m ${x - 4.5} 302.5 ${x - 2.5} 304.5 ${x} 304.5 c ${x + 2.5} 304.5 ${x + 4.5} 302.5 ${x + 4.5} 300 c S`,
  line(x, 340, x, 304.5), ...(pin ? [`${x - 0.6} 292 1.2 8 re f`, line(x, 292, x, 250)] : [line(x, 300, x, 250)]), ...(label ? [text(x + 2, 308, label)] : [])];

test('插接件：两芯按 L/N 认成两极插接件，四芯认成四芯插头；每芯从弧顶进、针尾出', async () => {
  const r = await tracePdf(['0.5 w', ...core(100, 'L'), ...core(114, 'N'), text(70, 298, '-X71'),
    ...[300, 314, 328, 342].flatMap(x => core(x, '')), text(270, 298, '-X72')].join('\n'), {height: 595});
  assert.deepEqual(brief(r, /^(?:socket|plug)/), [
    ['socket2', '-X71', 'L=L·进 LO=L·出 N=N·进 NO=N·出', ''],
    ['plug', '-X72', '1A=1A 1B=1B 2A=2A 2B=2B 3A=3A 3B=3B 4A=4A 4B=4B', ''],
  ]);
  // 进端在弧顶（290.5 = 595 − 304.5），出端在针尾（303 = 595 − 292）。
  assert.deepEqual(r.devices.find(d => d.tag === '-X71').ports.map(p => [p.id, p.x, p.y]), [['L', 100, 290.5], ['LO', 100, 303], ['N', 114, 290.5], ['NO', 114, 303]]);
  matchSnapshot(SNAP, '插接件', digest(r, /^(?:socket|plug)/));
});

test('插接件近似反例：只有一芯、没有插针', async () => {
  const r = await tracePdf(['0.5 w', ...core(100, 'L'), text(70, 298, '-X73'), ...core(300, 'L', {pin: false}), ...core(314, 'N', {pin: false}), text(270, 298, '-X74')].join('\n'), {height: 595});
  assert.deepEqual(brief(r, /^(?:socket|plug)/), []);
});

// 十二针方框：左下角 (100, 120)，宽 170、高 18；针号印在上边框外，信号名印在框里；skip 里的针没有接线。
const FN = ['A+', 'A-', 'B+', 'B-', 'N+', 'N-', 'NC', '0V', 'NC', '+24V', 'SH', 'NC'];
const pins12 = (caption, skip = [7, 9]) => [rect(100, 120, 170, 18),
  ...FN.flatMap((f, i) => { const x = 107 + 14 * i;
    return [...(skip.includes(i + 1) ? [] : [line(x, 138, x, 170)]), text(x + 1, 139.5, String(i + 1), 5), text(x - 3, 124, f, 5)]; }),
  text(160, 106, caption, 7)];

test('编码器接口：标着 ENCODER 的十二针方框，端口号按针号，标签带信号名，没接线的针隐藏', async () => {
  const r = await tracePdf(['0.5 w', ...pins12('ENCODER 1')].join('\n'), {height: 595});
  assert.deepEqual(brief(r, /^encoder/), [
    ['encoder12', 'ENCODER 1（临时）', '1=1 · A+ 2=2 · A- 3=3 · B+ 4=4 · B- 5=5 · N+ 6=6 · N- 8=8 · 0V 10=10 · +24V 11=11 · SH 12=12 · NC', '7,9'],
  ]);
  matchSnapshot(SNAP, '编码器', digest(r, /^encoder/));
});

test('编码器近似反例：没标编码器的十二针方框不认成编码器，也不当普通方框接口', async () => {
  const r = await tracePdf(['0.5 w', ...pins12('PANEL 1', [])].join('\n'), {height: 595});
  assert.deepEqual(brief(r, /^(?:encoder|field|signal)/), []);
});

// 竖向保护开关：刀片在上，下面隔一小段是脱扣器方框（导线从框里穿过，像熔断器），位号印在两者之间的左边，所以方框也读到同一位号；
// fuseTag 给方框单独印一个位号。
const breakerOverFuse = (x, tag, fuseTag = '') => [
  line(x, 450, x, 380), line(x, 360, x - 6, 378), line(x, 360, x, 352),
  rect(x - 5, 325, 10, 18), line(x, 352, x, 150),
  '[3 2] 0 d', line(x - 5, 330, x - 30, 330), line(x - 30, 330, x - 30, 369), line(x - 30, 369, x - 4, 369), '[] 0 d',
  text(x + 2, 382, '1'), text(x + 2, 316, '2'), text(x - 22, 343, tag), ...(fuseTag ? [text(x + 8, 331, fuseTag)] : [])];

test('保护开关下方读到同一位号的熔断器方框是它的脱扣器，合并成一个保护开关；不同位号的熔断器不合并', async () => {
  const r = await tracePdf(['0.5 w', ...breakerOverFuse(300, '-F81'), ...breakerOverFuse(500, '-F82', '-F83')].join('\n'), {height: 595});
  const f81 = r.devices.filter(d => d.tag === '-F81' && /breaker|fuse/i.test(d.type));
  assert.equal(f81.length, 1, f81.map(d => d.type).join(' '));
  assert.equal(f81[0].type, 'thermalBreaker1');
  // 下端子落到方框下沿（270 = 595 − 325）。
  assert.ok(f81[0].ports.find(p => p.id === '2').y >= 595 - 325 - 0.5);
  assert.ok(r.devices.some(d => d.tag === '-F82' && d.type === 'thermalBreaker1'));
  assert.ok(r.devices.some(d => d.tag === '-F83' && d.type === 'fuse'), r.devices.map(d => d.type + ':' + d.tag).join(' '));
  matchSnapshot(SNAP, '脱扣器方框', digest(r, /breaker|fuse/i));
});
