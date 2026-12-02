// 达林顿管和光耦（docs/generic-symbols.js 的 classifyBjt / darlingtonDriver / pairOptocouplers）。
// 1. 达林顿管（IEC 60617 S00665）：导线上的三极管照常读，它的基极线由旁边第二只三极管（驱动管）的发射极接过来，
//    驱动管的集电极接到导线的集电极一段。两只箭头方向相同（同为 NPN 或同为 PNP）才算；端子 C / E / B，B 取驱动管基极线外端。
// 2. 光敏三极管：导线上的三极管没有基极线，横杠外侧有两支箭头指向横杠（S00697）。
// 3. 光耦（S00698）：发光二极管（三角形加横杠，旁边两支箭头往外指）和光敏三极管面对面，箭头从二极管指向三极管横杠。
//    两半合成一个 optocoupler，A / K 取自二极管，C / E 取自三极管；位号取任一半的，两半都没有位号时给临时位号。
//    没配上对的两半，有自己的位号才保留（发光二极管按 diode、光敏三极管按 phototransistor），没有位号的丢掉。
// 位号、端子名都是编的，不取自任何实际图纸。PDF 坐标原点在左下角，页高 595；字高 6，即 H≈6。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tracePdf, text} from './helpers/pdf.mjs';
import {matchSnapshot} from './helpers/snapshot.mjs';
import {defs} from '../docs/symbols.js';
import {evaluateCircuit} from '../docs/circuit-solver.js';
import {build} from './helpers/circuit.mjs';

const SNAP = 'recognition-darlington-opto';
const page = parts => ['0.5 w', ...parts.filter(Boolean)].join('\n');
const KIND = /^(?:npn|pnp|npnDarlington|pnpDarlington|phototransistor|optocoupler|diode|lamp)$/;
const mine = r => r.devices.filter(d => d.generic && KIND.test(d.type));
const brief = r => mine(r).map(d => [d.type, d.tag, d.ports.map(p => p.id + '=' + p.label).join(' ')]).sort((a, b) => a[1].localeCompare(b[1]));
const at = (r, tag) => mine(r).find(d => d.tag === tag).ports.map(p => [p.id, Math.round(p.x), Math.round(p.y)]);
const digest = r => mine(r).map(d => ({type: d.type, tag: d.tag, box: d.box, ports: d.ports.map(p => ({id: p.id, label: p.label, x: p.x, y: p.y})),
  evidence: d.evidence.map(e => e.feature)})).sort((a, b) => a.tag.localeCompare(b.tag));
const line = (x0, y0, x1, y1) => `${x0} ${y0} m ${x1} ${y1} l S`;
// 箭头：尖在 (tx, ty)，朝 (dx, dy) 方向；两笔往回 3、往两边各 1.5 张开。
const arrow = (tx, ty, dx, dy) => { const n = Math.hypot(dx, dy); dx /= n; dy /= n; const bx = tx - 3 * dx, by = ty - 3 * dy;
  return [line(tx, ty, bx - 1.5 * dy, by + 1.5 * dx), line(tx, ty, bx + 1.5 * dy, by - 1.5 * dx)]; };

// 达林顿管：导线在 x，上段（集电极）下到 330，下段（发射极）从 290 起；主管横杠在 x − 10（y 324–296），基极线在 y 310 往左到 x − 30。
// 驱动管横杠在 x − 40（y 326–298），集电极斜线从 (x − 40, 320) 到 (x − 30, 328)，再竖上去接到 y 350、横着接到导线；
// 发射极斜线从 (x − 40, 304) 落到主管基极线上 (x − 22, 310)；驱动管基极线在 y 312 往左引出 20。
// pnp：两只的箭头都朝横杠；driverArrow 单独改驱动管的箭头（'same' 同主管，'flip' 反向，'none' 不画，'both' 两条斜线都画）；
// open：集电极那段不接到导线；far：驱动管发射极斜线停在离基极线 8 处。
const darlington = (x, tag, {pnp = false, driverArrow = 'same', open = false, far = false, driverBase = true} = {}) => {
  const b = x - 10, d = x - 40, ex = far ? -30 : -22;
  const out = [line(x, 400, x, 330), line(x, 290, x, 220), line(x, 330, b, 320), line(x, 290, b, 300), line(b, 324, b, 296), line(b, 310, x - 30, 310),
    line(d, 326, d, 298), line(d, 320, x - 30, 328), line(x - 30, 328, x - 30, 350), open ? '' : line(x - 30, 350, x, 350),
    line(d, 304, x + ex, far ? 302 : 310), driverBase ? line(d, 312, d - 20, 312) : '', text(x + 10, 312, tag)];
  // 主管发射极箭头：斜线 (b, 300) → (x, 290) 的 0.8 处朝导线（NPN），或 0.2 处朝横杠（PNP）。
  out.push(...(pnp ? arrow(b + 2, 298, -10, 10) : arrow(b + 8, 292, 10, -10)));
  const dpnp = driverArrow === 'flip' ? !pnp : pnp, dx = x + ex - d, dy = (far ? 302 : 310) - 304;
  if (driverArrow === 'both') out.push(...arrow(d + 0.8 * (x - 30 - d), 320 + 0.8 * 8, x - 30 - d, 8));
  if (driverArrow !== 'none') out.push(...(dpnp ? arrow(d + 0.2 * dx, 304 + 0.2 * dy, -dx, -dy) : arrow(d + 0.8 * dx, 304 + 0.8 * dy, dx, dy)));
  return out;
};

test('达林顿管：主管基极线由驱动管发射极接过来、驱动管集电极接到集电极导线，两只同为 NPN 认成 npnDarlington、同为 PNP 认成 pnpDarlington', async () => {
  const r = await tracePdf(page([...darlington(200, '-V1'), ...darlington(400, '-V2', {pnp: true}), text(140, 314, 'B1')]));
  assert.deepEqual(brief(r), [['npnDarlington', '-V1', 'C=C E=E B=B1'], ['pnpDarlington', '-V2', 'C=C E=E B=B']]);
  // 集电极导线端 (200, 330) → 页面 y 265；发射极 (200, 290) → 305；B 取驱动管基极线外端 (140, 312) → (140, 283)。
  assert.deepEqual(at(r, '-V1'), [['C', 200, 265], ['E', 200, 305], ['B', 140, 283]]);
  matchSnapshot(SNAP, '达林顿管', digest(r));
});

test('达林顿管近似反例：驱动管箭头和主管相反或没画箭头、驱动管集电极没接到导线、驱动管发射极够不着基极线、驱动管没有基极线、驱动管两条斜线都画箭头，都只认成普通三极管', async () => {
  const r = await tracePdf(page([...darlington(120, '-V3', {driverArrow: 'flip'}), ...darlington(240, '-V4', {driverArrow: 'none'}), ...darlington(360, '-V5', {open: true}),
    ...darlington(480, '-V6', {far: true})]));
  assert.deepEqual(brief(r).filter(d => /^-V/.test(d[1])).map(d => d[0] + ' ' + d[1]), ['npn -V3', 'npn -V4', 'npn -V5', 'npn -V6']);
  const r2 = await tracePdf(page([...darlington(200, '-V7', {driverBase: false}), ...darlington(400, '-V8', {driverArrow: 'both'})]));
  assert.deepEqual(brief(r2).filter(d => /^-V/.test(d[1])).map(d => d[0] + ' ' + d[1]), ['npn -V7', 'npn -V8']);
});

// 光耦：发光二极管竖画在 x（导线 540 下到三角形底边 490，阴极横杠在 466，横杠下导线接到 400）；ledFlip 时倒过来（阳极在下）。
const led = (x, {tag = '', flip = false} = {}) => { const [tb, bar] = flip ? [466, 490] : [490, 466];
  return [line(x, 540, x, flip ? bar : tb), line(x, flip ? tb : bar, x, 400), `${x - 6} ${tb} m ${x + 6} ${tb} l ${x} ${bar} l h S`, line(x - 6, bar, x + 6, bar), tag ? text(x - 30, 478, tag) : '']; };
// 光敏三极管：导线在 p（上段下到 490、下段从 458 起），横杠在 p + 10·side（y 488–460），两条斜线接导线，发射极箭头朝导线（NPN）；
// base 时横杠上再往外引出一根基极线。
const photo = (p, {side = -1, tag = '', base = false} = {}) => { const c = p + 10 * side;
  return [line(p, 540, p, 490), line(p, 458, p, 400), line(p, 490, c, 482), line(p, 458, c, 466), line(c, 488, c, 460), ...arrow(p + 2 * side, 460, -10 * side, -8),
    base ? line(c, 477, c + 10 * side, 477) : '', tag ? text(side < 0 ? p + 10 : p - 24, 476, tag) : '']; };
// 一支箭头：杆从 (x0, y) 到 (x1, y)，尖在 x1。
const ray = (x0, x1, y) => [line(x0, y, x1, y), ...arrow(x1, y, Math.sign(x1 - x0), 0)];
// 标准光耦：二极管在 x，光敏三极管在 x + 40、横杠朝左（x + 30）；两支光箭头从二极管右侧 (x + 10) 指到横杠前 (x + 24)，在 y 482、472。
// rays：'in' 正常；'touch' 箭头尖碰到横杠；'away' 反过来从横杠指向二极管；'none' 不画；'one' 只画一支；
// 'oneStray' 二极管只发出一支，另一支从三极管下方斜前方指向横杠（不是从二极管出来的）；'both' 两支朝右外加一支朝左。
const opto = (x, {tagLed = '', tagPhoto = '', rays = 'in', base = false, ledFlip = false} = {}) => {
  const out = [...led(x, {tag: tagLed, flip: ledFlip}), ...photo(x + 40, {tag: tagPhoto, base})];
  const ys = {in: [482, 472], touch: [482, 472], away: [482, 472], one: [482], oneStray: [482], both: [482, 472], none: []}[rays];
  for (const y of ys) out.push(...(rays === 'away' ? ray(x + 24, x + 10, y) : ray(x + 10, rays === 'touch' ? x + 29.6 : x + 24, y)));
  if (rays === 'oneStray') out.push(...ray(x + 16, x + 26, 455));
  if (rays === 'both') out.push(...ray(x - 10, x - 24, 478));
  return out;
};
const types = async parts => brief(await tracePdf(page(parts))).map(d => d[0] + ' ' + d[1]).sort();

test('光耦：发光二极管的箭头指向旁边光敏三极管的横杠，合成 optocoupler，端子 A / K / C / E；位号取任一半，两半都没有位号给临时位号；箭头尖碰到横杠也认', async () => {
  const r = await tracePdf(page([...opto(100, {tagPhoto: '-U1'}), ...opto(250, {tagLed: '-U2', tagPhoto: '-U2', ledFlip: true}), ...opto(400)]));
  assert.deepEqual(brief(r), [['optocoupler', '-U1', 'A=A K=K C=C E=E'], ['optocoupler', '-U2', 'K=K A=A C=C E=E'], ['optocoupler', '光耦（临时）', 'A=A K=K C=C E=E']]);
  // 阳极导线端 (100, 490) → 页面 y 105；阴极 (100, 466) → 129；集电极 (140, 490) → 105；发射极 (140, 458) → 137。
  assert.deepEqual(at(r, '-U1'), [['A', 100, 105], ['K', 100, 129], ['C', 140, 105], ['E', 140, 137]]);
  assert.ok(mine(r).find(d => d.tag === '光耦（临时）').temporaryTag);
  matchSnapshot(SNAP, '光耦', digest(r));
  // 箭头尖碰到横杠：箭头杆不是基极线。
  assert.deepEqual(await types(opto(200, {tagPhoto: '-U8', rays: 'touch'})), ['optocoupler -U8']);
});

test('光耦近似反例：箭头反过来、没有箭头、只有一支箭头、二极管两侧都有箭头、三极管有基极线时不合成光耦；单独的光敏三极管有位号时认成 phototransistor，没位号的丢掉', async () => {
  const r = await tracePdf(page([...opto(100, {tagPhoto: '-U3', rays: 'away'}), ...opto(250, {tagPhoto: '-U4', rays: 'none'}), ...opto(400, {tagPhoto: '-U5', base: true})]));
  assert.ok(!r.devices.some(d => /^(?:optocoupler|phototransistor)$/.test(d.type)), JSON.stringify(brief(r)));
  // 二极管只发出一支箭头（光敏三极管另有一支从别处来的）、二极管两侧都有箭头：两半各认各的（位号就近，两半都取到这个位号）。
  assert.deepEqual(await types(opto(150, {tagPhoto: '-B2', rays: 'oneStray'})), ['diode -B2', 'phototransistor -B2']);
  assert.deepEqual(await types(opto(150, {tagPhoto: '-B3', rays: 'both'})), ['diode -B3', 'phototransistor -B3']);
  // 只有光敏三极管：两支箭头照样指着横杠，但旁边没有发光二极管；只有一支箭头的不认。
  const lone = (p, tag, n = 2) => [...photo(p, {tag}), ...ray(p - 30, p - 16, 482), ...(n > 1 ? ray(p - 30, p - 16, 472) : [])];
  assert.deepEqual(await types([...lone(150, '-B1'), ...lone(300, ''), ...lone(450, '-B4', 1)]), ['phototransistor -B1']);
});

test('光耦近似反例：两半不面对面、离得太远、位号不同，都各认各的', async () => {
  // 三极管在二极管左边、横杠朝右，自己的箭头从中间指向横杠；二极管的箭头朝右指向空处。
  assert.deepEqual(await types([...led(200, {tag: '-U9'}), ...ray(210, 224, 482), ...ray(210, 224, 472), ...photo(160, {side: 1, tag: '-U9'}), ...ray(184, 174, 482), ...ray(184, 174, 472)]),
    ['diode -U9', 'phototransistor -U9']);
  // 三极管在二极管右边，但横杠朝右背对二极管。
  assert.deepEqual(await types([...led(200, {tag: '-U9'}), ...ray(210, 224, 482), ...ray(210, 224, 472), ...photo(240, {side: 1, tag: '-U9'}), ...ray(266, 256, 482), ...ray(266, 256, 472)]),
    ['diode -U9', 'phototransistor -U9']);
  // 离得太远：三极管在二极管右边 100 处。
  assert.deepEqual(await types([...led(200, {tag: '-U9'}), ...ray(210, 224, 482), ...ray(210, 224, 472), ...photo(300, {tag: '-U9'}), ...ray(276, 286, 482), ...ray(276, 286, 472)]),
    ['diode -U9', 'phototransistor -U9']);
  // 位号不同。
  assert.deepEqual(await types(opto(200, {tagLed: '-U6', tagPhoto: '-U7'})), ['diode -U6', 'phototransistor -U7']);
});

test('元件库：达林顿管、光敏三极管按无驱动处理 C–E 不通；光耦输入 A→K 得直流电时 C–E 接通', () => {
  assert.deepEqual(defs.npnDarlington.ports.map(p => p[0]), ['C', 'E', 'B']);
  assert.deepEqual(defs.optocoupler.ports.map(p => p[0]), ['A', 'K', 'C', 'E']);
  const lit = (type, a, b) => evaluateCircuit(build().add('G1', 'dc').add('V1', type).add('H1', 'lamp')
    .wire('G1', 'P', 'V1', a).wire('V1', b, 'H1', '1').wire('H1', '2', 'G1', 'N').p).energized.includes('H1');
  assert.equal(lit('npnDarlington', 'C', 'E'), false);
  assert.equal(lit('phototransistor', 'C', 'E'), false);
  const opto = drive => {
    const c = build().add('G1', 'dc').add('G2', 'dc').add('U1', 'optocoupler').add('H1', 'lamp')
      .wire('G2', 'P', 'U1', 'C').wire('U1', 'E', 'H1', '1').wire('H1', '2', 'G2', 'N');
    if (drive === 'AK') c.wire('G1', 'P', 'U1', 'A').wire('U1', 'K', 'G1', 'N');
    if (drive === 'KA') c.wire('G1', 'P', 'U1', 'K').wire('U1', 'A', 'G1', 'N');
    return evaluateCircuit(c.p).energized.includes('H1');
  };
  assert.equal(opto('AK'), true);
  assert.equal(opto('KA'), false);
  assert.equal(opto(''), false);
});
