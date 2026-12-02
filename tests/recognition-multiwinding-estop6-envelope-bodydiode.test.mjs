// 四绕组以上的弧线变压器、长实线联动五六组触点的急停、圆圈里画阻尼二极管的三极管、MOSFET 旁边单独画的体二极管。
// 1. 弧线绕组变压器（docs/generic-transformers.js 2b）：一组长绕组对着并排的三组或四组短绕组（都在一条基线上、互不重叠、
//    都在长绕组的范围内），认成 transformer4 / transformer5（三个、四个二次绕组）；位号是 TA 且印了 P1 的认成 currentTA3 / currentTA4。
//    二次绕组按 1S…4S 标记编号，只标了一部分时标了的就位、没标的按位置补空位；都没标时按位置编号（上或左为 1S），都注明待核对。
//    近似反例：并排五组（不合成）。
// 2. 急停（docs/generic-actuators.js 的 findActuator / adoptLinkedPoles）：五六组触点由一根长实线联动、实线一头接蘑菇头，
//    认成 estopMulti；离位号远的那几组（没认到位号，或只得了临时位号）沿同一根联动线借用旁边那组的位号。
//    近似反例：没画蘑菇头（按各自的常闭触点认，不合成急停）。
// 3. 圆圈里的阻尼二极管（docs/generic-symbols.js 的 envelopeOf / innerDamper）：三极管外面画一个圆圈，圆圈里集电极、发射极之间
//    并一只反向二极管，认成 npnDamper / pnpDamper；只有圆圈没有二极管的仍认成 npn / pnp 并注明外面画了圆圈。
//    近似反例：二极管和三极管同向（三极管和二极管各认各的）。
// 4. MOSFET 体二极管（docs/generic-symbols.js 的 pairDampers）：MOSFET 旁边一条支路上画一只二极管，两根横线接到漏极、源极外侧的导线上，
//    方向是体二极管的方向（N 沟道阳极接源极，P 沟道阳极接漏极），认成 nmosDiode / pmosDiode，端子仍是 D / S / G。
//    近似反例：二极管方向反了、只有一根横线接上、二极管另有位号、离得太远。
// 位号、端子号都是编的，不取自任何实际图纸。PDF 坐标原点在左下角，页高 595；字高 6，即 H≈6。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tracePdf, text} from './helpers/pdf.mjs';
import {matchSnapshot} from './helpers/snapshot.mjs';
import {defs} from '../docs/symbols.js';
import {evaluateCircuit} from '../docs/circuit-solver.js';
import {build} from './helpers/circuit.mjs';

const SNAP = 'recognition-multiwinding-estop6-envelope-bodydiode';
const r2 = v => Math.round(v * 100) / 100;
const line = (x0, y0, x1, y1) => `${r2(x0)} ${r2(y0)} m ${r2(x1)} ${r2(y1)} l S`;
const page = parts => ['0.5 w', ...parts.filter(Boolean)].join('\n');
const pick = (r, re) => r.devices.filter(d => d.generic && re.test(d.type));
const digest = (r, re) => pick(r, re).map(d => ({type: d.type, tag: d.tag, box: d.box, ports: d.ports.map(p => ({id: p.id, label: p.label, x: p.x, y: p.y})),
  poleKinds: d.poleKinds, description: d.description, evidence: d.evidence})).sort((a, b) => a.tag.localeCompare(b.tag) || a.type.localeCompare(b.type));
const brief = (r, re) => pick(r, re).map(d => d.type + ' ' + d.tag).sort();

// ---------- 1. 弧线绕组变压器 ----------
// 左边长绕组：6n−3 个向右鼓的半圆弧（x = 290，从 y 350 起每 8 一个），两头水平引线往左到 250；右边 n 组各 3 个向左鼓的（x = 310），
// 每组相距 48，两头水平引线往右到 350；中间两条铁芯线。names[i] 是第 i 组（自上而下）两根引线旁印的标记，null 为不印；tops 另给各组顶端。
const hump = (x, y, dir) => `${x} ${y} m ${x + 5 * dir} ${y} ${x + 5 * dir} ${y - 8} ${x} ${y - 8} c S`;
const multi = ({n = 3, tag = '-T41', names = null, tops = null} = {}) => {
  const groups = tops || Array.from({length: n}, (_, i) => 350 - 48 * i), left = Array.from({length: 6 * n - 3}, (_, i) => 350 - 8 * i), bottom = left.at(-1) - 8;
  return page([...left.map(y => hump(290, y, 1)), line(250, 350, 290, 350), line(250, bottom, 290, bottom),
    ...groups.flatMap((top, i) => [...[top, top - 8, top - 16].map(y => hump(310, y, -1)), line(310, top, 350, top), line(310, top - 24, 350, top - 24),
      ...(names && names[i] ? [text(312, top + 1, names[i][0]), text(312, top - 30, names[i][1])] : [])]),
    line(299, 352, 299, bottom - 2), line(301, 352, 301, bottom - 2), text(285, 360, tag), text(277, 352, 'P1'), text(277, bottom - 6, 'P2')]);
};
const TR = /^(?:transformer\d?|currentTA\d?)$/;
const at = (r, tag) => Object.fromEntries(pick(r, TR).find(d => d.tag === tag).ports.map(p => [p.id, [Math.round(p.x), Math.round(p.y)]]));

test('弧线绕组：一组绕组对着并排的三组、四组短绕组认成 transformer4 / transformer5，二次绕组没有标记时按位置编号（上为 1S）', async () => {
  const r3 = await tracePdf(multi());
  assert.deepEqual(brief(r3, TR), ['transformer4 -T41']);
  // 页面 y = 595 − PDF y：第一组上引线 350 → 245，第三组下引线 254 → 341。
  assert.deepEqual(at(r3, '-T41'), {P1: [290, 245], P2: [290, 365], '1S1': [310, 245], '1S2': [310, 269], '2S1': [310, 293], '2S2': [310, 317], '3S1': [310, 341], '3S2': [310, 365]});
  assert.match(pick(r3, TR)[0].description, /三组二次绕组按位置编号（上或左为 1S）/);
  const r4 = await tracePdf(multi({n: 4, names: [['1S1', '1S2'], ['2S1', '2S2'], ['3S1', '3S2'], ['4S1', '4S2']]}));
  assert.deepEqual(brief(r4, TR), ['transformer5 -T41']);
  assert.deepEqual(at(r4, '-T41')['4S2'], [310, 413]);
  assert.doesNotMatch(pick(r4, TR)[0].description, /按位置/);
  matchSnapshot(SNAP, '弧线绕组', [...digest(r3, TR), ...digest(r4, TR)]);
});

test('弧线绕组：位号 TA 印了 P1 的认成 currentTA3；只标了一部分的标了的就位、没标的补空位并注明', async () => {
  assert.deepEqual(brief(await tracePdf(multi({tag: '-TA41'})), TR), ['currentTA3 -TA41']);
  const part = await tracePdf(multi({names: [null, ['1S1', '1S2'], null]}));
  assert.deepEqual([at(part, '-T41')['1S1'], at(part, '-T41')['2S1'], at(part, '-T41')['3S1']], [[310, 293], [310, 245], [310, 341]]);
  assert.match(pick(part, TR)[0].description, /没印标记的二次绕组按位置补到空着的编号上/);
});

test('弧线绕组近似反例：并排五组短绕组不合成也不拆开；三组里有两组上下叠在一起，不认成四绕组', async () => {
  assert.deepEqual(brief(await tracePdf(multi({n: 5})), TR), []);
  assert.ok(!brief(await tracePdf(multi({tops: [350, 336, 254]})), TR).some(t => /^transformer4/.test(t)));
});

// ---------- 2. 长实线联动的急停 ----------
// 触点竖着画，相距 14：上导线到 y 470，下导线从 y 460 起；常闭触点在轴线右边搭边、刀片从 (x, 460) 斜到 (x+2.4, 474.2)，
// 常开触点刀片斜到 (x−4.5, 469.5)。端子号常闭 k1/k2、常开 k3/k4。联动实线在 y 465 从第一组左边 5.7 一直画到最后一组右边 2；
// head 时实线左头接一段折线和实心半圆的蘑菇头；push 时不画蘑菇头，实线左头是按钮的一道竖杠。位号印在第一组左上，离后几组较远。
const epole = (x, nc, terms) => [line(x, 520, x, 470), line(x, 460, x, 410),
  ...(nc ? [line(x, 470, x + 3.5, 470), line(x, 460, x + 2.4, 474.2)] : [line(x, 460, x - 4.5, 469.5)]), text(x + 3, 474, terms[0]), text(x + 3, 452, terms[1])];
const mushroom = x => { const pts = Array.from({length: 13}, (_, i) => { const a = Math.PI / 2 + Math.PI * i / 12; return [x + 3.1 * Math.cos(a), 465 + 3.2 * Math.sin(a)]; });
  return [`${pts.map(([px, py], i) => `${r2(px)} ${r2(py)} ${i ? 'l' : 'm'}`).join(' ')} h f`, line(x, 462.2, x, 467.8)]; };
const estop = (x, tag, kinds, {head = true, push = false} = {}) => {
  const xs = kinds.map((_, i) => x + 14 * i), v = x - 5.7;
  if (push) return [...estop(x, tag, kinds, {head: false}), line(v, 465, v - 4, 465), line(v - 4, 461, v - 4, 469)];
  return [...xs.flatMap((px, i) => epole(px, kinds[i] === 'NC', kinds[i] === 'NC' ? [`${i + 1}1`, `${i + 1}2`] : [`${i + 1}3`, `${i + 1}4`])),
    line(v, 465, xs.at(-1) + 2, 465), ...(head ? [line(v, 465, v - 4.2, 461), line(v - 4.2, 461, v - 8.4, 465), line(v - 8.4, 465, v - 11.3, 465), ...mushroom(v - 11.3)] : []),
    text(x - 30, 471, tag)];
};
const ES = /^(?:estop\w*|button\w*|contact\w*)$/;
const es = r => pick(r, ES).map(d => [d.type, d.tag, (d.poleKinds || []).join(',')]).sort((a, b) => a[1].localeCompare(b[1]) || a[0].localeCompare(b[0]));

test('长实线联动的急停：五组、六组（常闭常开混排）、三组触点挂在一根实线上、实线头上是蘑菇头，都合成 estopMulti', async () => {
  const r = await tracePdf(page([...estop(120, '7S51', ['NC', 'NC', 'NC', 'NC', 'NC']), ...estop(260, '7S52', ['NC', 'NC', 'NO', 'NC', 'NO', 'NO']),
    ...estop(460, '7S53', ['NC', 'NC', 'NC'])]));
  assert.deepEqual(es(r), [['estopMulti', '7S51', 'NC,NC,NC,NC,NC'], ['estopMulti', '7S52', 'NC,NC,NO,NC,NO,NO'], ['estopMulti', '7S53', 'NC,NC,NC']]);
  const six = pick(r, /^estopMulti$/).find(d => d.tag === '7S52');
  assert.deepEqual(six.ports.map(p => p.label.split(' ')[0]), ['11', '12', '21', '22', '33', '34', '41', '42', '53', '54', '63', '64']);
  matchSnapshot(SNAP, '长实线急停', digest(r, ES));
});

test('长实线急停近似反例：没画蘑菇头、实线头上是按钮竖杠的五组常闭触点不合成急停，离位号远的那组沿联动线借到同一位号', async () => {
  const r = await tracePdf(page(estop(120, '7S54', ['NC', 'NC', 'NC', 'NC', 'NC'], {head: false})));
  assert.ok(!pick(r, /^estop/).length, JSON.stringify(es(r)));
  assert.deepEqual(es(r).map(d => d[1]), ['7S54', '7S54', '7S54', '7S54', '7S54']);
  assert.ok(pick(r, ES).some(d => (d.evidence || []).some(v => v.feature === 'generic_tag_from_shared_linkage')));
  // 实线头上是普通按钮的竖杠，也不是急停。
  const push = await tracePdf(page(estop(120, '7S55', ['NC', 'NC', 'NC', 'NC', 'NC'], {push: true})));
  assert.ok(!pick(push, /^estop/).length, JSON.stringify(es(push)));
});

// ---------- 3. 圆圈里的阻尼二极管 ----------
// 三极管（同 recognition-transistors）：导线在 x，上段 400→330，下段 290→220；横杠在导线左边 10（y 324–296），基极线 y 310 往左引出 26；
// 圆圈圆心 (x−2, 310)，半径 24；二极管轴线在导线右边 10，两根横线在 y 330、290 接回导线，三角形 8 宽、12 高，up 为 true 时阴极在上。
const circle = (cx, cy, r) => { const k = 0.5523 * r;
  return `${cx + r} ${cy} m ${cx + r} ${cy + k} ${cx + k} ${cy + r} ${cx} ${cy + r} c ${cx - k} ${cy + r} ${cx - r} ${cy + k} ${cx - r} ${cy} c ` +
    `${cx - r} ${cy - k} ${cx - k} ${cy - r} ${cx} ${cy - r} c ${cx + k} ${cy - r} ${cx + r} ${cy - k} ${cx + r} ${cy} c h S`; };
const arrowAt = (tx, ty, dx, dy) => { const n = Math.hypot(dx, dy); dx /= n; dy /= n; const bx = tx - 3 * dx, by = ty - 3 * dy;
  return [line(tx, ty, bx - 1.5 * dy, by + 1.5 * dx), line(tx, ty, bx + 1.5 * dy, by - 1.5 * dx)]; };
const env = (x, tag, {pnp = false, up = !pnp, diode = true} = {}) => {
  const b = x - 10, d = x + 10, [base, bar] = up ? [304, 316] : [316, 304];
  return [line(x, 400, x, 330), line(x, 290, x, 220), line(x, 330, b, 320), line(x, 290, b, 300), line(b, 324, b, 296), line(b, 310, b - 26, 310), text(x - 40, 340, tag),
    ...(pnp ? arrowAt(x - 8, 298, -10, 10) : arrowAt(x - 2, 292, 10, -10)), circle(x - 2, 310, 24),
    ...(diode ? [line(x, 330, d, 330), line(d, 330, d, 316), line(d, 304, d, 290), line(d, 290, x, 290), `${d - 4} ${base} m ${d + 4} ${base} l ${d} ${bar} l h S`, line(d - 4, bar, d + 4, bar)] : [])];
};
const BJ = /^(?:npn|pnp|npnDamper|pnpDamper|diode)$/;
const bj = r => pick(r, BJ).map(d => [d.type, d.tag, d.ports.map(p => p.id + '=' + p.label).join(' ')]).sort((a, b) => a[1].localeCompare(b[1]) || a[0].localeCompare(b[0]));

test('圆圈里的阻尼二极管：三极管外面画圆圈、圈里集电极和发射极之间反向并一只二极管，认成 npnDamper / pnpDamper', async () => {
  const r = await tracePdf(page([...env(150, '-V51'), ...env(350, '-V52', {pnp: true})]));
  assert.deepEqual(bj(r), [['npnDamper', '-V51', 'C=C E=E B=B'], ['pnpDamper', '-V52', 'C=C E=E B=B']]);
  const n = pick(r, /^npnDamper$/)[0];
  // 集电极 (150, 330) → 页面 y 265，发射极 (150, 290) → 305，基极线外端 (114, 310) → (114, 285)。
  assert.deepEqual(n.ports.map(p => [p.id, Math.round(p.x), Math.round(p.y)]), [['C', 150, 265], ['E', 150, 305], ['B', 114, 285]]);
  assert.match(n.description, /阳极接发射极/);
  assert.match(pick(r, /^pnpDamper$/)[0].description, /阳极接集电极/);
  assert.ok(!('envelope' in n));
  matchSnapshot(SNAP, '圆圈里的阻尼二极管', digest(r, BJ));
});

test('圆圈里的三极管：只有圆圈没有二极管仍认成 npn / pnp 并注明圆圈；二极管同向时各认各的；圆圈没圈住整个三极管的不算外壳', async () => {
  const plain = await tracePdf(page([...env(150, '-V53', {diode: false}), ...env(350, '-V54', {pnp: true, diode: false})]));
  assert.deepEqual(bj(plain).map(d => d[0] + ' ' + d[1]), ['npn -V53', 'pnp -V54']);
  assert.match(pick(plain, /^npn$/)[0].description, /外面画一个圆圈/);
  const same = await tracePdf(page(env(150, '-V55', {up: false})));
  assert.deepEqual(bj(same).map(d => d[0] + ' ' + d[1]), ['diode -V55', 'npn -V55']);
  // 圆圈只套住集电极那一头、没把整个三极管圈进去，不算外壳。
  const off = await tracePdf(page([...env(150, '-V56', {diode: false}).filter(p => !/ c h S$/.test(p)), circle(148, 325, 14)]));
  assert.ok(!pick(off, BJ).some(d => /圆圈/.test(d.description)), JSON.stringify(bj(off)));
});

// ---------- 4. MOSFET 体二极管 ----------
// MOSFET（同 recognition-transistors）：导线在 x，漏极段 400→330，衬底引线在 y 310（接源极，导线从 310 往下到 220），源极引线 y 295；
// 沟道在导线左边 12 分三段，栅极板再往左 4，栅极线 y 312 往左引出 16。N 沟道衬底箭头朝沟道，P 沟道朝导线。
// 二极管支路在导线右边 dx：横线 y 350 和 y 270 从导线接到 x + dx，三角形 12 宽、24 高（y 298–322），up 为 true 时阴极在上（漏极一侧）。
// only：只画上面那根横线；dtag：二极管旁另印的位号。
const fet = (x, tag, {pch = false, up = !pch, dx = 25, only = false, dtag = ''} = {}) => {
  const ch = x - 12, d = x + dx, [base, bar] = up ? [298, 322] : [322, 298];
  return [line(x, 400, x, 330), line(x, 330, ch, 330), line(x, 310, ch, 310), line(x, 310, x, 220), line(x, 295, ch, 295), text(x - 40, 340, tag),
    line(ch, 333, ch, 327), line(ch, 313, ch, 307), line(ch, 298, ch, 292), line(ch - 4, 333, ch - 4, 292), line(ch - 4, 312, ch - 20, 312),
    ...(pch ? [line(x - 2, 310, x - 5, 311.5), line(x - 2, 310, x - 5, 308.5)] : [line(ch + 2, 310, ch + 5, 311.5), line(ch + 2, 310, ch + 5, 308.5)]),
    line(x, 350, d, 350), line(d, 350, d, 322), line(d, 298, d, 270), only ? '' : line(d, 270, x, 270),
    `${d - 6} ${base} m ${d + 6} ${base} l ${d} ${bar} l h S`, line(d - 6, bar, d + 6, bar), dtag ? text(d + 8, 312, dtag) : ''];
};
const MOS = /^(?:nmos|pmos|nmosDiode|pmosDiode|diode)$/;
const ms = r => pick(r, MOS).map(d => [d.type, d.tag, d.ports.map(p => p.id + '=' + p.label).join(' ')]).sort((a, b) => a[1].localeCompare(b[1]) || a[0].localeCompare(b[0]));

test('MOSFET 体二极管：旁边支路上画一只二极管，两根横线接到漏极、源极外侧，N 沟道阳极接源极、P 沟道阳极接漏极，合成 nmosDiode / pmosDiode', async () => {
  const r = await tracePdf(page([...fet(150, '-Q31'), ...fet(350, '-Q32', {pch: true})]));
  assert.deepEqual(ms(r), [['nmosDiode', '-Q31', 'D=D S=S G=G'], ['pmosDiode', '-Q32', 'D=D S=S G=G']]);
  const n = pick(r, /^nmosDiode$/)[0];
  assert.deepEqual(n.ports.map(p => [p.id, Math.round(p.x), Math.round(p.y)]), [['D', 150, 265], ['S', 150, 285], ['G', 118, 283]]);
  assert.equal(n.maskBoxes.length, 2);
  assert.match(n.description, /阳极接源极/);
  assert.match(pick(r, /^pmosDiode$/)[0].description, /阳极接漏极/);
  assert.ok(n.evidence.some(v => v.feature === 'generic_mosfet_body_diode_nmos_tag'));
  matchSnapshot(SNAP, 'MOSFET 体二极管', digest(r, MOS));
});

test('MOSFET 体二极管近似反例：二极管方向反了、只有一根横线接上、二极管另有位号、离得太远，都不合成', async () => {
  const cases = {
    reversed: fet(150, '-Q33', {up: false}),
    only: fet(150, '-Q34', {only: true}),
    other: fet(150, '-Q35', {dtag: '-V36'}),
    far: fet(150, '-Q37', {dx: 70, dtag: '-Q37'}),
  };
  for (const [k, parts] of Object.entries(cases)) {
    const r = await tracePdf(page(parts));
    assert.ok(!pick(r, /Diode$/).length, k + ' ' + JSON.stringify(ms(r)));
    assert.equal(pick(r, /^nmos$/).length, 1, k + ' MOSFET 应仍单独认出 ' + JSON.stringify(ms(r)));
    assert.equal(pick(r, /^diode$/).length, 1, k + ' 二极管应仍单独认出 ' + JSON.stringify(ms(r)));
  }
});

// ---------- 元件库 ----------
test('元件库：四绕组、五绕组变压器一次侧得电后每个二次绕组各自输出', () => {
  assert.deepEqual(defs.transformer4.ports.map(p => p[0]), ['P1', 'P2', '1S1', '1S2', '2S1', '2S2', '3S1', '3S2']);
  assert.deepEqual(defs.transformer5.ports.map(p => p[0]), ['P1', 'P2', '1S1', '1S2', '2S1', '2S2', '3S1', '3S2', '4S1', '4S2']);
  for (const [type, n] of [['transformer4', 3], ['transformer5', 4]]) {
    const lamps = Array.from({length: n}, (_, i) => 'H' + (i + 1));
    const run = on => { const b = build().add('G1', 'ac', {state: on}).add('T1', type).wire('G1', 'P', 'T1', 'P1').wire('G1', 'N', 'T1', 'P2');
      lamps.forEach((h, i) => b.add(h, 'lamp').wire('T1', `${i + 1}S1`, h, '1').wire(h, '2', 'T1', `${i + 1}S2`));
      return evaluateCircuit(b.p).energized; };
    assert.deepEqual(lamps.filter(h => run(true).includes(h)), lamps, type);
    assert.deepEqual(lamps.filter(h => run(false).includes(h)), [], type);
  }
});

test('元件库：带体二极管的 MOSFET 栅极不驱动时只有体二极管方向导通（N 沟道 S→D，P 沟道 D→S）', () => {
  for (const [type, from, to] of [['nmosDiode', 'S', 'D'], ['pmosDiode', 'D', 'S']]) {
    assert.deepEqual(defs[type].ports.map(p => p[0]), ['D', 'S', 'G']);
    const lit = (a, b) => evaluateCircuit(build().add('G1', 'dc').add('Q1', type).add('H1', 'lamp').wire('G1', 'P', 'Q1', a).wire('Q1', b, 'H1', '1').wire('H1', '2', 'G1', 'N').p).energized.includes('H1');
    assert.equal(lit(from, to), true, type + ' ' + from + '→' + to);
    assert.equal(lit(to, from), false, type + ' ' + to + '→' + from);
  }
});
