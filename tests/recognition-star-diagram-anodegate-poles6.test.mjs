// 星形接法的三相 RC 吸收器（docs/generic-rc3.js）、画位置图的转换触点多位开关和四到六组转换触点（docs/generic-selector.js）、
// 阳极侧门极的晶闸管（docs/generic-symbols.js）。
// 星形 RC：三个 RC 支路（电阻方框加两块极板）一端各接一根引出线，另一端接在一个星点上；支路两两夹角不小于 60°（也认 T 形，
// 两支路在一条直线上）；星点另有一根引出线时为 N，没有时 N 不显示。端子 X1/X2/X3 按左右排。
//   近似反例：没有位号或附近只有别类位号、一个支路只有电阻、一个支路电阻方框不封口、两支路夹角太小、一个支路轴线不过星点或没接到星点、星点引出两根线、
//   三个并排的单相 RC。
// 位置图：几组同位号的转换触点并排，每档一根虚线横穿各组的刀片，档位名写在虚线一端；点打在常开端一列的那组在该档拨到常开端，
// 没打点的接常闭端；只要有一个点打在常闭端一列，就按点逐个读（点在哪列接哪端）。
//   近似反例：有一个点不在任何一组的常闭端或常开端一列上、虚线下混有普通常开触点、两组位号不同。
// 四到六组转换触点：联动虚线穿过各组画到旋钮，旁边只写档位字（零位一个，其余档位数等于组数），最多六组。
// 阳极侧门极晶闸管：三角形加横杠，门极从三角形底边（阳极一侧）引出，往远离阴极的方向或横着出去；端子 A / K / G。
//   近似反例：门极线往阴极方向折过去、没有门极线、一笔斜穿轴线、一笔太长（都仍是二极管）。
// 位号、端子号都是编的，不取自任何实际图纸。PDF 坐标原点在左下角，页高 595；字高 6，即 H≈6。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tracePdf, text} from './helpers/pdf.mjs';
import {matchSnapshot} from './helpers/snapshot.mjs';
import {defs} from '../docs/symbols.js';
import {evaluateCircuit, validateProject} from '../docs/circuit-solver.js';
import {build} from './helpers/circuit.mjs';

const SNAP = 'recognition-star-diagram-anodegate-poles6';
const r2 = v => Math.round(v * 100) / 100;
const line = (x0, y0, x1, y1) => `${r2(x0)} ${r2(y0)} m ${r2(x1)} ${r2(y1)} l S`;
const dash = (x0, y0, x1, y1) => `[1.5 1.5] 0 d ${line(x0, y0, x1, y1)} [] 0 d`;
const dot = (x, y) => `${x - 0.9} ${y - 0.9} 1.8 1.8 re f`;
const page = parts => ['0.5 w', ...parts].join('\n');
const at = (d, p) => `${p.id}@${Math.round(p.x)},${Math.round(p.y)}`;

// ---- 星形 RC ----
// RC 支路从 P 画到 Q：P 起 26 为引线，26–40 为电阻方框（宽 6），40–44 引线，44 和 47 处两块极板（长 12），47 起引线到 Q。
const branch = (P, Q, {plates = true, open = false} = {}) => {
  const L = Math.hypot(Q[0] - P[0], Q[1] - P[1]), u = [(Q[0] - P[0]) / L, (Q[1] - P[1]) / L], v = [-u[1], u[0]];
  const pt = (s, o = 0) => [P[0] + u[0] * s + v[0] * o, P[1] + u[1] * s + v[1] * o], seg = (a, b) => line(...a, ...b);
  return [seg(pt(0), pt(26)), seg(pt(40), pt(44)), seg(pt(47), pt(L)), seg(pt(26, -3), pt(40, -3)), ...(open ? [] : [seg(pt(40, -3), pt(40, 3))]), seg(pt(40, 3), pt(26, 3)),
    ...(open ? [] : [seg(pt(26, 3), pt(26, -3))]), ...(plates ? [seg(pt(44, -6), pt(44, 6)), seg(pt(47, -6), pt(47, 6))] : [seg(pt(44), pt(47))])];
};
// 星点 (x, y)，三支路长 70，分别朝上、左下、右下；外端各接引出线，上面那根直着往上，左右两根先横着出去再往上。
// neutral：星点往下引出 N 线（twoN 时再往右下多引一根）；third：第三个支路（右下）的画法；narrow：右下支路改成和朝上支路夹 40°；
// shift：右下支路整体横移 15（轴线不过星点）；short：右下支路里端停在离星点 30 处（没接到星点）。
const star = (x, y, tag, {neutral = false, twoN = false, third = {}, narrow = false, shift = false, short = false} = {}) => {
  const c = narrow ? [x + 70 * Math.sin(40 * Math.PI / 180), y + 70 * Math.cos(40 * Math.PI / 180)] : [x + 60.62, y - 35];
  const ends = [[x, y + 70], [x - 60.62, y - 35], c];
  const inner = short ? [x + 25.98, y - 15] : shift ? [x + 7.5, y + 12.99] : [x, y], outer = shift ? [c[0] + 7.5, c[1] + 12.99] : c;
  return [...branch(ends[0], [x, y]), ...branch(ends[1], [x, y]), ...branch(outer, inner, third), ...(shift ? [line(...outer, ...c)] : []),
    ...(twoN ? [line(x, y, x + 30, y - 50)] : []),
    line(x, y + 70, x, y + 110), line(x - 60.62, y - 35, x - 90, y - 35), line(x - 90, y - 35, x - 90, y + 110),
    line(...c, x + 90, c[1]), line(x + 90, c[1], x + 90, y + 110), ...(neutral ? [line(x, y, x, y - 60)] : []), ...(tag ? [text(x + 30, y + 50, tag)] : [])];
};
// T 形：三支路朝左、朝右、朝下。
const tee = (x, y, tag) => [...[[x - 70, y], [x + 70, y], [x, y - 70]].flatMap(P => branch(P, [x, y])),
  line(x - 70, y, x - 70, y + 60), line(x + 70, y, x + 70, y + 60), line(x, y - 70, x, y - 110), text(x + 20, y + 20, tag)];
const rc = r => r.devices.filter(d => /RCSnubber$/.test(d.type)).map(d => [d.type, d.tag, d.ports.map(p => at(d, p)).join(' '), (d.hiddenPorts || []).join()])
  .sort((a, b) => a[1].localeCompare(b[1]));
const linked = (r, d) => (r.pageCircuit?.connections || r.partialCircuit?.connections || []).flatMap(l => [l.from, l.to]).filter(e => e.deviceId === d.id).map(e => e.port).sort();

test('星形三相 RC：三个 RC 支路接到一个星点（Y 形或 T 形），合成 starRCSnubber，X1/X2/X3 按左右排；星点有引出线时为 N', async () => {
  const r = await tracePdf(page([...star(200, 400, '-RC1'), ...tee(500, 400, '-RC3')]));
  // 页面 y = 595 − PDF y：-RC1 上面那支路外端 (200, 470) → y 125，左右两支路外端 y 230。
  assert.deepEqual(rc(r), [['starRCSnubber', '-RC1', 'X1@139,230 X2@200,125 X3@261,230', 'N'], ['starRCSnubber', '-RC3', 'X1@430,195 X2@500,265 X3@570,195', 'N']]);
  const d = r.devices.find(x => x.tag === '-RC1');
  assert.deepEqual(linked(r, d), ['X1', 'X2', 'X3']);
  assert.match(d.description, /三相星形 RC 吸收器.*星点没有引出线/);
  const rn = await tracePdf(page(star(200, 400, '-RC2', {neutral: true})));
  assert.deepEqual(rc(rn), [['starRCSnubber', '-RC2', 'X1@139,230 X2@200,125 X3@261,230 N@200,230', '']]);
  const dn = rn.devices.find(x => x.tag === '-RC2');
  assert.deepEqual(linked(rn, dn), ['N', 'X1', 'X2', 'X3']);
  assert.equal(dn.evidence[0].feature, 'generic_three_rc_branches_star_neutral');
  // 星点里的电阻、电容不再单独出现。
  assert.ok(!rn.devices.some(x => x.generic && /^(?:resistor|capacitor|rcSnubber)$/.test(x.type)), JSON.stringify(rn.devices.map(x => x.type)));
  matchSnapshot(SNAP, '星形RC', [...r.devices, ...rn.devices].filter(x => x.type === 'starRCSnubber').map(x => ({tag: x.tag, box: x.box, ports: x.ports, hiddenPorts: x.hiddenPorts, description: x.description, evidence: x.evidence})));
});

test('星形三相 RC 近似反例：没有位号（附近只有 Q 类位号）、一个支路只有电阻、一个支路电阻方框不封口、两支路夹角只有 40°、一个支路轴线不过星点、一个支路没接到星点、星点引出两根线、三个并排的单相 RC，都不合成', async () => {
  // 三个并排的单相 RC（底端由一根母线连起来）：各自是 rcSnubber，不合成星形。
  const row = [0, 40, 80].flatMap(dx => [...branch([200 + dx, 470], [200 + dx, 400]), line(200 + dx, 470, 200 + dx, 500)]);
  for (const parts of [star(200, 400, null), star(200, 400, '-Q7'), star(200, 400, '-RC4', {third: {plates: false}}), star(200, 400, '-RC5', {third: {open: true}}), star(200, 400, '-RC6', {narrow: true}),
    star(200, 400, '-RC7', {shift: true}), star(200, 400, '-RC8', {short: true}), star(200, 400, '-RC9', {neutral: true, twoN: true}),
    [...row, line(200, 400, 280, 400), text(300, 440, '-RC10')]]) {
    const r = await tracePdf(page(parts));
    assert.ok(!r.devices.some(d => /RCSnubber$/.test(d.type) && d.type !== 'rcSnubber'), JSON.stringify(rc(r)));
  }
});

test('元件库：三相星形 RC 吸收器端子 X1/X2/X3/N，不当作导线接通', () => {
  assert.deepEqual(defs.starRCSnubber.ports.map(p => p[0]), ['X1', 'X2', 'X3', 'N']);
  for (const [a, b] of [['X1', 'X2'], ['X1', 'N']]) {
    const lit = evaluateCircuit(build().add('G1', 'dc').add('R1', 'starRCSnubber').add('H1', 'lamp')
      .wire('G1', 'P', 'R1', a).wire('R1', b, 'H1', '1').wire('H1', '2', 'G1', 'N').p).energized.includes('H1');
    assert.equal(lit, false);
  }
});

// ---- 转换触点多位开关 ----
// 竖画的转换触点（同 recognition-changeover-multi-rc3）：公共端在下（y 300），刀片斜到 (x−6, 318)；常开端在轴线上方（y 320 往上），
// 常闭端搭边在左侧，常闭引线从 (x−16, 320) 往上。端子号 t1（公共端）、t4（常开）、t2（常闭），位号印在 (x+10, 340)。
const pole = (x, tag, t) => [line(x, 150, x, 300), line(x, 300, x - 6, 318), line(x, 320, x, 450), line(x - 3, 320, x - 16, 320), line(x - 16, 320, x - 16, 420),
  ...(t ? [text(x + 2, 294, t + '1'), text(x + 2, 322, t + '4'), text(x - 24, 322, t + '2')] : []), text(x + 10, 340, tag)];
// 普通常开触点（没有常闭搭边）。
const make = (x, tag, t) => [line(x, 150, x, 300), line(x, 300, x - 6, 318), line(x, 320, x, 450), text(x + 2, 294, t + '1'), text(x + 2, 322, t + '4'), text(x + 10, 340, tag)];
// 位置图：n 组触点相距 50，每档一根横虚线（在 y 303–315 之间均分，三档时 303、309、315）从第一组常闭端左边画到最后一组右边，档位名印在右端。
// no[k][j] 为 1 时在第 j 档、第 k 组常开端一列 (x) 打点，nc[k][j] 为 1 时在常闭端一列 (x−16) 打点；stray 是多打的点 [x, y]；
// kinds[k] 为 'make' 时第 k 组换成普通常开触点；tags[k] 改第 k 组的位号。
const diag = (x, tag, names, no, {nc = [], stray, kinds = [], tags = []} = {}) => {
  const n = no.length, last = x + 50 * (n - 1);
  const out = Array.from({length: n}, (_, k) => (kinds[k] === 'make' ? make : pole)(x + 50 * k, tags[k] || tag, String(k + 1))).flat();
  names.forEach((nm, j) => { const yy = 303 + 12 * j / (names.length - 1); out.push(dash(x - 22, yy, last + 6, yy), text(last + 8, yy - 2, nm));
    for (let k = 0; k < n; k++) { if (no[k][j]) out.push(dot(x + 50 * k, yy)); if (nc[k]?.[j]) out.push(dot(x + 50 * k - 16, yy)); } });
  return [...out, ...(stray ? [dot(...stray)] : [])];
};
// 旋钮操作的 n 组（同 recognition-changeover-multi-rc3）：旋钮在第一组左边 17，联动虚线一笔从最后一组刀片穿过各组画到旋钮。
const knob = fx => [line(fx, 309, fx, 314), line(fx - 3, 309, fx - 3, 304), line(fx, 309, fx - 3, 309)];
const sw = (x, tag, n) => [...Array.from({length: n}, (_, k) => pole(x + 50 * k, tag, String(k + 1))).flat(),
  `[1.5 1.5] 0 d ${x + 50 * (n - 1) - 3} 309 m ${x - 17} 309 l S [] 0 d`, ...knob(x - 17)];
const SEL = /^(?:selectorChangeover|selector|changeover|switch)$/;
const brief = r => r.devices.filter(d => SEL.test(d.type)).map(d => [d.type, d.tag, d.positions?.join('/') || '',
  (d.positionTable || []).map(row => row.map(v => v ? 1 : 0).join('')).join(' '), d.position ?? '', d.ports.length])
  .sort((a, b) => a[1].localeCompare(b[1]) || a[0].localeCompare(b[0]));
const digest = r => r.devices.filter(d => d.type === 'selectorChangeover').map(d => ({tag: d.tag, box: d.box, ports: d.ports.map(p => ({id: p.id, label: p.label, x: p.x, y: p.y})),
  hiddenPorts: d.hiddenPorts, positions: d.positions, positionTable: d.positionTable, position: d.position, actuator: d.actuator, description: d.description, evidence: d.evidence}))
  .sort((a, b) => a.tag.localeCompare(b.tag));

test('转换触点位置图：点在常开端一列的那组在该档拨到常开端，没打点的接常闭端；合成 selectorChangeover，停在零位', async () => {
  // 档位虚线自上而下（页面上）是 II、0、I：第一组 I 位拨到常开端，第二组 II 位拨到常开端。
  const r = await tracePdf(page(diag(150, '-S21', ['I', '0', 'II'], [[1, 0, 0], [0, 0, 1]])));
  assert.deepEqual(brief(r), [['selectorChangeover', '-S21', 'II/0/I', '110 001 011 100', 1, 6]]);
  const d = r.devices.find(x => x.type === 'selectorChangeover');
  assert.deepEqual(d.ports.slice(0, 3).map(p => [p.id, p.label, Math.round(p.x), Math.round(p.y)]), [['1C', '11 · 触点1', 150, 295], ['1NC', '12 · 触点1', 134, 275], ['1NO', '14 · 触点1', 150, 275]]);
  assert.ok(!('actuator' in d) && !('actuatorAt' in d));
  assert.equal(d.evidence[0].feature, 'generic_changeover_position_diagram_dots');
  assert.match(d.description, /II位触点1接12、触点2接24，0位触点1接12、触点2接22，I位触点1接14、触点2接22；位置图.*没打点的接常闭端/);
  // 三组、四档。
  const r3 = await tracePdf(page(diag(150, '-S22', ['0', '1', '2', '3'], [[0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]])));
  assert.deepEqual(brief(r3).map(x => x.slice(0, 3).concat(x[5])), [['selectorChangeover', '-S22', '3/2/1/0', 9]]);
  matchSnapshot(SNAP, '位置图', [...digest(r), ...digest(r3)]);
});

test('转换触点位置图：有点打在常闭端一列时按点逐个读，点在哪列接哪端', async () => {
  // 第一组：I 位接常开、0 和 II 位接常闭；第二组：I 和 0 位接常闭、II 位两边都打点。
  const r = await tracePdf(page(diag(150, '-S23', ['I', '0', 'II'], [[1, 0, 0], [0, 0, 1]], {nc: [[0, 1, 1], [1, 1, 1]]})));
  assert.deepEqual(brief(r), [['selectorChangeover', '-S23', 'II/0/I', '110 001 111 100', 1, 6]]);
  assert.match(r.devices.find(x => x.type === 'selectorChangeover').description, /II位触点1接12、触点2两边都接.*打点的通路在该档接通/);
});

test('转换触点位置图近似反例：有个点不在任何一组的常闭端或常开端一列上、混有普通常开触点、两组位号不同、只在常闭端一列打点，都不合成', async () => {
  const cases = [
    diag(150, '-S24', ['I', '0', 'II'], [[1, 0, 0], [0, 0, 1]], {stray: [175, 309]}),
    diag(150, '-S25', ['I', '0', 'II'], [[1, 0, 0], [0, 0, 1]], {kinds: [null, 'make']}),
    diag(150, '-S26', ['I', '0', 'II'], [[1, 0, 0], [0, 0, 1]], {tags: [null, '-S27']}),
    diag(150, '-S28', ['I', '0', 'II'], [[0, 0, 0], [0, 0, 0]], {nc: [[0, 1, 1], [1, 1, 0]]}),
  ];
  for (const parts of cases) {
    const r = await tracePdf(page(parts));
    assert.ok(!r.devices.some(d => /^selector(?:Changeover|Multi)$/.test(d.type)), JSON.stringify(brief(r)));
  }
});

test('四到六组转换触点：旋钮旁只写档位字，零位各组接常闭端，其余每档拨一组到常开端', async () => {
  const r = await tracePdf(page([...sw(100, '-S31', 6), text(30, 312, '1-0-2-3-4-5-6')]));
  assert.deepEqual(brief(r), [['selectorChangeover', '-S31', '1/0/2/3/4/5/6',
    '0111111 1000000 1101111 0010000 1110111 0001000 1111011 0000100 1111101 0000010 1111110 0000001', 1, 18]]);
  const d = r.devices.find(x => x.type === 'selectorChangeover');
  assert.deepEqual(d.hiddenPorts, []);
  assert.equal(d.ports.at(-1).id, '6NO');
  const r4 = await tracePdf(page([...sw(150, '-S32', 4), text(80, 312, 'I-0-II-III-IV')]));
  assert.deepEqual(brief(r4).map(x => [x[0], x[1], x[2], x[5]]), [['selectorChangeover', '-S32', 'I/0/II/III/IV', 12]]);
  assert.deepEqual(r4.devices.find(x => x.type === 'selectorChangeover').hiddenPorts, ['5C', '5NC', '5NO', '6C', '6NC', '6NO']);
  matchSnapshot(SNAP, '六组', digest(r));
});

test('元件库和仿真：selectorChangeover 有六组端子，第六组按位置表接通；位置表最多 12 行', () => {
  assert.deepEqual(defs.selectorChangeover.ports.map(p => p[0]).slice(-3), ['6C', '6NC', '6NO']);
  assert.equal(defs.selectorChangeover.ports.length, 18);
  const table = Array.from({length: 12}, (_, i) => [i % 2 === 0, i === 11]);
  const lit = (position, to) => evaluateCircuit(build().add('G1', 'dc').add('S1', 'selectorChangeover', {positions: ['0', '1'], positionTable: table, position}).add('H1', 'lamp')
    .wire('G1', 'P', 'S1', '6C').wire('S1', to, 'H1', '1').wire('H1', '2', 'G1', 'N').p).energized.includes('H1');
  assert.deepEqual([[0, '6NC'], [0, '6NO'], [1, '6NC'], [1, '6NO']].map(([p, to]) => lit(p, to)), [true, false, false, true]);
  const bad = extra => { try { validateProject(build().add('S1', 'selectorChangeover', extra).p); return 'ok'; } catch (e) { return e.message; } };
  assert.deepEqual([bad({positions: ['0', '1'], positionTable: table}), bad({positions: ['0', '1'], positionTable: [...table, [false, false]]})], ['ok', '多位置选择开关的位置表无效']);
});

// ---- 阳极侧门极晶闸管 ----
// 竖着的导线断口里画三角形加横杠：三角形底边在 y 490、横杠在 y 466（阴极在下）；flipped 时倒过来。门极默认从底边右端 (x+6)
// 斜着往远离阴极的方向出去再横着到 x+40；side：从三角形右边靠底边处横着出去；toward：往阴极方向折；plain：没有门极线；
// across：一笔从底边左边 (x−4) 斜穿轴线到右边；long：从底边右端一笔横着画到 x+40（一笔长 34，像旁边经过的导线）。
const ag = (x, tag, {flipped = false, toward = false, plain = false, side = false, across = false, long = false} = {}) => {
  const [base, bar] = flipped ? [466, 490] : [490, 466], toK = flipped ? 1 : -1, d = toward ? toK : -toK;
  const g = plain ? [] : across ? [line(x - 4, base, x + 14, base + 8 * d)] : long ? [line(x + 6, base, x + 40, base)] : side ? [line(x + 4, base + 3 * toK, x + 14, base + 3 * toK), line(x + 14, base + 3 * toK, x + 40, base + 3 * toK)] : [line(x + 6, base, x + 14, base + 8 * d), line(x + 14, base + 8 * d, x + 40, base + 8 * d)];
  return [line(x, 540, x, flipped ? bar : base), line(x, flipped ? base : bar, x, 400), `${x - 6} ${base} m ${x + 6} ${base} l ${x} ${bar} l h S`,
    line(x - 6, bar, x + 6, bar), ...g, text(x - 30, 478, tag)];
};
const semi = r => r.devices.filter(d => d.generic && /^(?:diode|thyristor)$/.test(d.type)).map(d => [d.type, d.tag, d.ports.map(p => at(d, p)).join(' ')])
  .sort((a, b) => a[1].localeCompare(b[1]));

test('阳极侧门极晶闸管：门极从三角形底边一侧引出、往远离阴极方向或横着出去，认成 thyristor，G 取门极线外端', async () => {
  const r = await tracePdf(page([...ag(100, '-9V1'), ...ag(200, '-9V2', {flipped: true}), ...ag(300, '-9V5', {side: true})]));
  assert.deepEqual(semi(r).map(x => x.slice(0, 2)), [['thyristor', '-9V1'], ['thyristor', '-9V2'], ['thyristor', '-9V5']]);
  assert.deepEqual(semi(r)[0], ['thyristor', '-9V1', 'A@100,105 K@100,129 G@114,97']);
  const d = r.devices.find(x => x.tag === '-9V1');
  assert.equal(d.evidence[0].feature, 'generic_thyristor_triangle_bar_anode_gate_tag');
  assert.match(d.description, /阳极一侧.*阳极侧门极晶闸管/);
  matchSnapshot(SNAP, '阳极门极', r.devices.filter(x => x.type === 'thyristor').map(x => ({tag: x.tag, ports: x.ports, description: x.description, evidence: x.evidence})));
});

test('阳极侧门极晶闸管近似反例：门极线往阴极方向折过去、没有门极线、一笔斜穿轴线、一笔画得太长，仍是二极管', async () => {
  const r = await tracePdf(page([...ag(100, '-9V3', {toward: true}), ...ag(200, '-9V4', {plain: true}), ...ag(300, '-9V6', {across: true}), ...ag(400, '-9V7', {long: true})]));
  assert.deepEqual(semi(r).map(x => x.slice(0, 2)), [['diode', '-9V3'], ['diode', '-9V4'], ['diode', '-9V6'], ['diode', '-9V7']]);
});
