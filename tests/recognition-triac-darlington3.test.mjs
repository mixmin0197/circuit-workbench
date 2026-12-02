// 双向晶闸管、光控双向晶闸管和它们的光耦，三只以上逐级接的达林顿管（docs/generic-symbols.js 的 classifyTriac / classifyBjt / pairOptocouplers）。
// 1. 双向晶闸管（IEC 60617 S00659）：导线断开处两根横杠，横杠之间两个三角形，一个尖朝下、一个尖朝上，分在导线两侧；
//    门极是一根从横杠往外走的短线。端子 T1 / T2 / G，T1 取有门极的那根横杠（门极相对 T1 触发）。
// 2. 光控双向晶闸管：同样两个三角形，旁边两支箭头指向它（有没有门极都认）；没画门极时 G 不显示，T1/T2 按画的先后定。
// 3. 光耦（光控双向晶闸管输出，如 MOC30xx 一类）：发光二极管的两支箭头指向旁边的光控双向晶闸管，合成 optocouplerTriac，
//    端子 A / K / T1 / T2 / G2；输入 A→K 得直流电时 T1–T2 接通。
// 4. 三只以上的达林顿管：驱动管的基极线由再前一只驱动管的发射极接过来、集电极同样接到集电极导线，逐级认，最多五只。
// 近似反例：只有一个三角形、两个三角形在同一侧、两根门极。没有门极也没有箭头的是双向触发二极管（见 recognition-gto-diac-vfdnames.test.mjs）。
// 位号、端子名都是编的，不取自任何实际图纸。PDF 坐标原点在左下角，页高 595；字高 6，即 H≈6。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tracePdf, text} from './helpers/pdf.mjs';
import {matchSnapshot} from './helpers/snapshot.mjs';
import {defs} from '../docs/symbols.js';
import {evaluateCircuit} from '../docs/circuit-solver.js';
import {build} from './helpers/circuit.mjs';

const SNAP = 'recognition-triac-darlington3';
const page = parts => ['0.5 w', ...parts.filter(Boolean)].join('\n');
const KIND = /^(?:npn|pnp|npnDarlington|pnpDarlington|triac|phototriac|optocouplerTriac|diode|thyristor|lamp)$/;
const mine = r => r.devices.filter(d => d.generic && KIND.test(d.type));
const brief = r => mine(r).map(d => [d.type, d.tag, d.ports.map(p => p.id + '=' + p.label).join(' '), (d.hiddenPorts || []).join(',')]).sort((a, b) => a[1].localeCompare(b[1]));
const digest = r => mine(r).map(d => ({type: d.type, tag: d.tag, box: d.box, ports: d.ports.map(p => ({id: p.id, label: p.label, x: p.x, y: p.y})), hiddenPorts: d.hiddenPorts,
  stages: d.stages, description: d.description, evidence: d.evidence.map(e => e.feature)})).sort((a, b) => a.tag.localeCompare(b.tag));
const line = (x0, y0, x1, y1) => `${x0} ${y0} m ${x1} ${y1} l S`;
const arrow = (tx, ty, dx, dy) => { const n = Math.hypot(dx, dy); dx /= n; dy /= n; const bx = tx - 3 * dx, by = ty - 3 * dy;
  return [line(tx, ty, bx - 1.5 * dy, by + 1.5 * dx), line(tx, ty, bx + 1.5 * dy, by - 1.5 * dx)]; };
const ray = (x0, x1, y) => [line(x0, y, x1, y), ...arrow(x1, y, Math.sign(x1 - x0), 0)];

// 双向晶闸管竖画在 x：导线 400 下到上横杠 336，下横杠 316 下到 250；左三角形底边在上横杠 (x−12…x)、尖朝下落在 (x−6, 316)，
// 右三角形底边在下横杠 (x…x+12)、尖朝上到 (x+6, 336)。gate：'bottom' 门极从下横杠右端斜出到 (x+24, 304)，'top' 从上横杠右端斜出，
// 'none' 不画，'two' 两根；same：右三角形也尖朝下（两个三角形同向）；single：只画左三角形。
const triac = (x, {tag = '-V1', gate = 'bottom', same = false, single = false, light = false} = {}) => {
  const out = [line(x, 400, x, 336), line(x, 316, x, 250), line(x - 14, 336, x + 14, 336), line(x - 14, 316, x + 14, 316),
    line(x - 12, 336, x - 6, 316), line(x, 336, x - 6, 316), text(x + 18, 340, tag)];
  if (!single) out.push(...(same ? [line(x, 336, x + 6, 316), line(x + 12, 336, x + 6, 316)] : [line(x, 316, x + 6, 336), line(x + 12, 316, x + 6, 336)]));
  if (gate === 'bottom' || gate === 'two') out.push(line(x + 14, 316, x + 24, 304));
  if (gate === 'top' || gate === 'two') out.push(line(x + 14, 336, x + 24, 348));
  if (light) out.push(...ray(x - 34, x - 18, 332), ...ray(x - 34, x - 18, 322));
  return out;
};
// 光耦：发光二极管竖画在 x（导线 400 下到三角形底边 336，阴极横杠 316，下到 250），两支光箭头从 x+10 指到 x+28；
// 右边 x+40 是没画门极的光控双向晶闸管。
const led = x => [line(x, 400, x, 336), line(x, 316, x, 250), `${x - 6} 336 m ${x + 6} 336 l ${x} 316 l h S`, line(x - 6, 316, x + 6, 316)];
const optoTriac = (x, {tag = '-U1', gate = 'none'} = {}) => [...led(x), ...ray(x + 10, x + 28, 332), ...ray(x + 10, x + 28, 322),
  ...triac(x + 46, {tag, gate})];

test('双向晶闸管：两根横杠之间两个反向的三角形加一根门极，认成 triac，T1 取有门极的那根横杠', async () => {
  const r = await tracePdf(page([...triac(150), ...triac(300, {tag: '-V2', gate: 'top'})]));
  assert.deepEqual(brief(r), [['triac', '-V1', 'T2=T2 T1=T1 G=G', ''], ['triac', '-V2', 'T1=T1 T2=T2 G=G', '']]);
  matchSnapshot(SNAP, '双向晶闸管', digest(r));
});

test('光控双向晶闸管：旁边两支箭头指向它，有门极或没画门极都认；没画门极时 G 不显示', async () => {
  const r = await tracePdf(page([...triac(150, {light: true}), ...triac(300, {tag: '-V2', gate: 'none', light: true})]));
  assert.deepEqual(brief(r), [['phototriac', '-V1', 'T2=T2 T1=T1 G=G', ''], ['phototriac', '-V2', 'T1=T1 T2=T2', 'G']]);
  assert.match(mine(r).find(d => d.tag === '-V2').description, /没画门极/);
});

test('光耦：发光二极管的箭头指向光控双向晶闸管，合成 optocouplerTriac，端子 A / K / T1 / T2', async () => {
  const r = await tracePdf(page(optoTriac(150)));
  assert.deepEqual(brief(r), [['optocouplerTriac', '-U1', 'A=A K=K T1=T1 T2=T2', 'G2']]);
  matchSnapshot(SNAP, '光耦', digest(r));
});

test('双向晶闸管近似反例：只有一个三角形、两个三角形同向、两根门极，都不认成双向晶闸管；没有门极也没有箭头的认成双向触发二极管', async () => {
  const r = await tracePdf(page([...triac(100, {single: true}), ...triac(200, {tag: '-V2', same: true}), ...triac(300, {tag: '-V3', gate: 'none'}), ...triac(400, {tag: '-V4', gate: 'two'})]));
  assert.deepEqual(mine(r).filter(d => /triac/i.test(d.type)), []);
  assert.deepEqual(r.devices.filter(d => d.type === 'diac').map(d => d.tag), ['-V3']);
});

// 达林顿管：导线在 x，上段（集电极）下到 330，下段（发射极）从 290 起；主管横杠在 x − 10，基极线在 y 310 往左到 x − 30。
// 第 k 只驱动管（k = 1, 2, …）横杠在 x − 10 − 30k，集电极斜线到 (x − 30k, 328)，竖上去到 y 350、横着接到前一只的集电极连线（第一只接导线）；
// 发射极斜线落到前一只的基极线上，基极线在 y 310 + 2k 往左引出 20。open：最后一只的集电极不接；flip：最后一只箭头反向。
const chain = (x, tag, n, {open = false, flip = false} = {}) => {
  const b = x - 10, out = [line(x, 400, x, 330), line(x, 290, x, 220), line(x, 330, b, 320), line(x, 290, b, 300), line(b, 324, b, 296), line(b, 310, x - 30, 310),
    ...arrow(b + 8, 292, 10, -10), text(x + 10, 312, tag)];
  for (let k = 1; k <= n; k++) {
    const d = x - 10 - 30 * k, c = x - 30 * k, prevY = 310 + 2 * (k - 1), y = 310 + 2 * k, last = k === n;
    out.push(line(d, 326, d, 298), line(d, 320, c, 328), line(c, 328, c, 350), open && last ? '' : line(c, 350, c + 30, 350),
      line(d, 304, c + 8, prevY), line(d, y, d - 20, y));
    const dx = c + 8 - d, dy = prevY - 304;
    out.push(...(flip && last ? arrow(d + 0.2 * dx, 304 + 0.2 * dy, -dx, -dy) : arrow(d + 0.8 * dx, 304 + 0.8 * dy, dx, dy)));
  }
  return out;
};

test('三只、四只逐级接的达林顿管：每只驱动管的发射极接到后一只的基极线、集电极都接到集电极导线，认成 npnDarlington，B 取最前一只的基极线外端', async () => {
  const r = await tracePdf(page([...chain(250, '-V1', 2), ...chain(450, '-V2', 3)]));
  assert.deepEqual(brief(r), [['npnDarlington', '-V1', 'C=C E=E B=B', ''], ['npnDarlington', '-V2', 'C=C E=E B=B', '']]);
  assert.deepEqual(mine(r).map(d => [d.tag, d.stages, Math.round(d.ports[2].x)]), [['-V1', 3, 160], ['-V2', 4, 330]]);
  assert.match(mine(r)[0].description, /三只 NPN/);
  matchSnapshot(SNAP, '三只达林顿管', digest(r));
});

test('达林顿管近似反例：最前一只的集电极没接、箭头反向时只认前面接好的两只', async () => {
  const r = await tracePdf(page([...chain(250, '-V3', 2, {open: true}), ...chain(450, '-V4', 2, {flip: true})]));
  assert.deepEqual(mine(r).filter(d => /^-V/.test(d.tag)).map(d => [d.type, d.tag, d.stages ?? 2]), [['npnDarlington', '-V3', 2], ['npnDarlington', '-V4', 2]]);
});

test('元件库：双向晶闸管、光控双向晶闸管没有驱动时 T1–T2 不通；光耦输入 A→K 得直流电时 T1–T2 接通', () => {
  assert.deepEqual(defs.triac.ports.map(p => p[0]), ['T1', 'T2', 'G']);
  assert.deepEqual(defs.optocouplerTriac.ports.map(p => p[0]), ['A', 'K', 'T2', 'T1', 'G2']);
  const lit = type => evaluateCircuit(build().add('G1', 'dc').add('V1', type).add('H1', 'lamp')
    .wire('G1', 'P', 'V1', 'T1').wire('V1', 'T2', 'H1', '1').wire('H1', '2', 'G1', 'N').p).energized.includes('H1');
  assert.equal(lit('triac'), false);
  assert.equal(lit('phototriac'), false);
  const opto = drive => {
    const c = build().add('G1', 'dc').add('G2', 'dc').add('U1', 'optocouplerTriac').add('H1', 'lamp')
      .wire('G2', 'P', 'U1', 'T1').wire('U1', 'T2', 'H1', '1').wire('H1', '2', 'G2', 'N');
    if (drive === 'AK') c.wire('G1', 'P', 'U1', 'A').wire('U1', 'K', 'G1', 'N');
    if (drive === 'KA') c.wire('G1', 'P', 'U1', 'K').wire('U1', 'A', 'G1', 'N');
    return evaluateCircuit(c.p).energized.includes('H1');
  };
  assert.equal(opto('AK'), true);
  assert.equal(opto('KA'), false);
  assert.equal(opto(''), false);
});
