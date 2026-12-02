// 光敏二极管、光控晶闸管输出的光耦（docs/generic-symbols.js 的 classifyGapInk 二极管一段和 pairOptocouplers）。
// 1. 光敏二极管（IEC 60617 S00692 一类画法）：导线断口里的三角形加横杠，旁边两支箭头从同一侧指向它。
// 2. 光控晶闸管：同样两支箭头指向它，阴极横杠处另引出一根门极线。箭头杆不算门极线。没有门极线的按光敏二极管读。
// 3. 光耦（S00698）：发光二极管（箭头往外指）和光敏二极管或光控晶闸管面对面，箭头从发光管指向它。合成 optocouplerDiode
//    （A / K 输入，A2 / K2 输出）或 optocouplerThyristor（另有门极 G2）；位号取任一半的，两半都没有位号时给临时位号。
//    没配上对的一半，有自己的位号才保留（photodiode / photothyristor），没位号的丢掉。
// 左右颠倒（箭头从右边那只指向左边那只）也认。近似反例：箭头从两侧来、只有一支箭头、两半位号不同；两根门极线的按光敏二极管读。
// 位号、端子名都是编的，不取自任何实际图纸。PDF 坐标原点在左下角，页高 595；字高 6，即 H≈6。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tracePdf, text} from './helpers/pdf.mjs';
import {matchSnapshot} from './helpers/snapshot.mjs';
import {defs} from '../docs/symbols.js';
import {evaluateCircuit} from '../docs/circuit-solver.js';
import {build} from './helpers/circuit.mjs';

const SNAP = 'recognition-opto-diode-thyristor';
const page = parts => ['0.5 w', ...parts.filter(Boolean)].join('\n');
const KIND = /^(?:diode|lamp|thyristor|photodiode|photothyristor|optocoupler(?:Diode|Thyristor)?)$/;
const mine = r => r.devices.filter(d => d.generic && KIND.test(d.type));
const brief = r => mine(r).map(d => [d.type, d.tag, d.ports.map(p => p.id + '=' + p.label).join(' ')]).sort((a, b) => a[1].localeCompare(b[1]) || a[0].localeCompare(b[0]));
const at = (r, tag) => mine(r).find(d => d.tag === tag).ports.map(p => [p.id, Math.round(p.x), Math.round(p.y)]);
const digest = r => mine(r).map(d => ({type: d.type, tag: d.tag, box: d.box, ports: d.ports.map(p => ({id: p.id, label: p.label, x: p.x, y: p.y})),
  evidence: d.evidence.map(e => e.feature), description: d.description})).sort((a, b) => a.tag.localeCompare(b.tag));
const types = async parts => brief(await tracePdf(page(parts))).map(d => d[0] + ' ' + d[1]).sort();
const line = (x0, y0, x1, y1) => `${x0} ${y0} m ${x1} ${y1} l S`;
// 箭头：尖在 (tx, ty)，朝 (dx, dy) 方向；两笔往回 3、往两边各 1.5 张开。
const arrow = (tx, ty, dx, dy) => { const n = Math.hypot(dx, dy); dx /= n; dy /= n; const bx = tx - 3 * dx, by = ty - 3 * dy;
  return [line(tx, ty, bx - 1.5 * dy, by + 1.5 * dx), line(tx, ty, bx + 1.5 * dy, by - 1.5 * dx)]; };
// 一支箭头：杆从 (x0, y) 到 (x1, y)，尖在 x1。
const ray = (x0, x1, y) => [line(x0, y, x1, y), ...arrow(x1, y, Math.sign(x1 - x0), 0)];
// 二极管竖画在 x：导线 540 下到三角形底边 490，阴极横杠在 466，横杠下导线接到 400；flip 时倒过来（阳极在下）。
// gate：阴极横杠处往右下引出门极线到 x + 30（gate 为 2 时再引一根）；gateLabel 印在线端。
const diode = (x, {tag = '', flip = false, gate = 0, gateLabel = ''} = {}) => { const [tb, bar] = flip ? [466, 490] : [490, 466], toK = flip ? 1 : -1;
  return [line(x, 540, x, flip ? bar : tb), line(x, flip ? tb : bar, x, 400), `${x - 6} ${tb} m ${x + 6} ${tb} l ${x} ${bar} l h S`, line(x - 6, bar, x + 6, bar),
    ...(gate ? [line(x + 6, bar, x + 14, bar + 8 * toK), line(x + 14, bar + 8 * toK, x + 30, bar + 8 * toK)] : []),
    ...(gate > 1 ? [line(x - 6, bar, x - 14, bar + 8 * toK)] : []),
    gateLabel ? text(x + 31, bar + 8 * toK - 2, gateLabel) : '', tag ? text(x + 10, 500, tag) : '']; };
// 光耦：发光二极管在 x，接收管在 x + 34；两支光箭头从 x + 10 指到 x + 24，在 y 482、472。
// rays：'in' 正常；'one' 只画一支；'away' 反过来从接收管指向发光管；'both' 接收管右侧另有两支朝它的箭头；
// 'low' 两支箭头画在 y 466、461，尖碰到接收管阴极横杠左端（箭头杆不是门极线）；'out' 接收管右侧另有两支往外指的箭头；
// 'ledIn' 发光管左侧另有两支指向它的箭头。
const opto = (x, {tagLed = '', tagRx = '', gate = 0, gateLabel = '', rays = 'in', ledFlip = false} = {}) => {
  const out = [...diode(x, {flip: ledFlip}), tagLed ? text(x - 30, 478, tagLed) : '', ...diode(x + 34, {tag: tagRx, gate, gateLabel})];
  if (rays === 'low') out.push(...ray(x + 10, x + 27.6, 466), ...ray(x + 10, x + 26, 461));
  else for (const y of rays === 'one' ? [482] : [482, 472]) out.push(...(rays === 'away' ? ray(x + 24, x + 10, y) : ray(x + 10, x + 24, y)));
  if (rays === 'both') out.push(...ray(x + 60, x + 44, 482), ...ray(x + 60, x + 44, 472));
  if (rays === 'out') out.push(...ray(x + 44, x + 60, 482), ...ray(x + 44, x + 60, 472));
  if (rays === 'ledIn') out.push(...ray(x - 30, x - 10, 482), ...ray(x - 30, x - 10, 472));
  return out;
};

test('光耦：发光二极管的箭头指向光敏二极管合成 optocouplerDiode（A/K/A2/K2），指向带门极的光控晶闸管合成 optocouplerThyristor（另有 G2）', async () => {
  const r = await tracePdf(page([...opto(100, {tagRx: '-U11'}), ...opto(250, {tagLed: '-U12', tagRx: '-U12', gate: 1, gateLabel: 'G'}), ...opto(400, {gate: 1})]));
  assert.deepEqual(brief(r), [
    ['optocouplerDiode', '-U11', 'A=A K=K A2=A2 K2=K2'],
    ['optocouplerThyristor', '-U12', 'A=A K=K A2=A2 K2=K2 G2=G2'],
    ['optocouplerThyristor', '光耦（临时）', 'A=A K=K A2=A2 K2=K2 G2=G2']]);
  // 发光管阳极导线端 (100, 490) → 页面 y 105；接收管阳极 (134, 490) → 105、阴极 (134, 466) → 129；门极取门极线第一笔外端 (298, 458) → 137。
  assert.deepEqual(at(r, '-U11'), [['A', 100, 105], ['K', 100, 129], ['A2', 134, 105], ['K2', 134, 129]]);
  assert.deepEqual(at(r, '-U12').at(-1), ['G2', 298, 137]);
  assert.match(r.devices.find(d => d.tag === '-U12').description, /光控晶闸管/);
  matchSnapshot(SNAP, '光耦', digest(r));
  // 箭头尖碰到光控晶闸管的阴极横杠：箭头杆不算门极线，仍认成光控晶闸管光耦。
  assert.deepEqual(await types(opto(200, {tagRx: '-U15', gate: 1, rays: 'low'})), ['optocouplerThyristor -U15']);
  // 发光管倒画（阳极在下）也认。左右颠倒（箭头从右边那只指向左边那只）时，右边那只是发光管、左边那只是光敏二极管，照样合成。
  assert.deepEqual(await types(opto(200, {tagRx: '-U13', ledFlip: true})), ['optocouplerDiode -U13']);
  const flipped = await tracePdf(page(opto(200, {tagRx: '-U14', rays: 'away'})));
  assert.deepEqual(brief(flipped), [['optocouplerDiode', '-U14', 'A=A K=K A2=A2 K2=K2']]);
  assert.deepEqual(at(flipped, '-U14').map(p => p.slice(0, 2)), [['A', 234], ['K', 234], ['A2', 200], ['K2', 200]]);
});

test('单独的光敏二极管、光控晶闸管：有位号的保留，没位号的丢掉；没有箭头的晶闸管照旧是 thyristor；箭头顺着导线画的不算光', async () => {
  const solo = [...diode(300, {}), line(292, 500, 292, 486), ...arrow(292, 486, 0, -1), line(288, 500, 288, 486), ...arrow(288, 486, 0, -1)];
  assert.deepEqual(await types([...diode(150, {}), ...ray(120, 140, 482), ...ray(120, 140, 472)]), [], '没有位号的单独光敏二极管丢掉');
  assert.deepEqual(await types([...solo, text(310, 500, '-V24')]), ['diode -V24'], '两支箭头顺着导线往下指（电流方向标记），不是光');
  const lone = (x, tag, gate = 0) => [...diode(x, {tag, gate}), ...ray(x - 30, x - 10, 482), ...ray(x - 30, x - 10, 472)];
  assert.deepEqual(await types([...lone(120, '-B21'), ...lone(260, '-B22', 1), ...lone(400, ''), ...diode(520, {tag: '-V23', gate: 1})]),
    ['photodiode -B21', 'photothyristor -B22', 'thyristor -V23']);
});

test('近似反例：箭头从两侧来、只有一支箭头、两半位号不同，不合成光耦；两根门极线的不是晶闸管', async () => {
  // 接收管两侧都有箭头指向它：不知道光从哪边来，不认光敏管；只有一支箭头：同样不认。发光管没有位号、没配上对，丢掉。
  assert.deepEqual(await types(opto(150, {tagRx: '-U31', rays: 'both'})), ['diode -U31']);
  assert.deepEqual(await types(opto(150, {tagRx: '-U32', rays: 'one'})), ['diode -U32']);
  // 接收管自己也往外发光（两侧都有箭头，一进一出）、发光管另有箭头照进来：都不是单纯的发光管或光敏管，不合成。
  assert.deepEqual(await types(opto(150, {tagRx: '-U37', rays: 'out'})), ['diode -U37']);
  // 发光管另有箭头照进来时它成了普通二极管（就近取到同一个位号），接收管单独认成光敏二极管。
  assert.deepEqual(await types(opto(150, {tagRx: '-U38', rays: 'ledIn'})), ['diode -U38', 'photodiode -U38']);
  // 两半位号不同：各认各的。
  assert.deepEqual(await types(opto(150, {tagLed: '-U34', tagRx: '-U35'})), ['diode -U34', 'photodiode -U35']);
  // 两根门极线：不是晶闸管，按光敏二极管读。
  assert.deepEqual(await types(opto(150, {tagRx: '-U36', gate: 2})), ['optocouplerDiode -U36']);
});

test('元件库：光敏二极管、光控晶闸管按无光照不导通；两种光耦输入 A→K 得直流电时输出 A2–K2 接通，反接或不接时断开', () => {
  assert.deepEqual(defs.optocouplerDiode.ports.map(p => p[0]), ['A', 'K', 'A2', 'K2']);
  assert.deepEqual(defs.optocouplerThyristor.ports.map(p => p[0]), ['A', 'K', 'A2', 'K2', 'G2']);
  const lit = (type, a, b) => evaluateCircuit(build().add('G1', 'dc').add('V1', type).add('H1', 'lamp')
    .wire('G1', 'P', 'V1', a).wire('V1', b, 'H1', '1').wire('H1', '2', 'G1', 'N').p).energized.includes('H1');
  assert.equal(lit('photodiode', 'K', 'A'), false);
  assert.equal(lit('photothyristor', 'A', 'K'), false);
  const opto = (type, drive) => {
    const c = build().add('G1', 'dc').add('G2', 'dc').add('U1', type).add('H1', 'lamp')
      .wire('G2', 'P', 'U1', 'A2').wire('U1', 'K2', 'H1', '1').wire('H1', '2', 'G2', 'N');
    if (drive === 'AK') c.wire('G1', 'P', 'U1', 'A').wire('U1', 'K', 'G1', 'N');
    if (drive === 'KA') c.wire('G1', 'P', 'U1', 'K').wire('U1', 'A', 'G1', 'N');
    return evaluateCircuit(c.p).energized.includes('H1');
  };
  for (const type of ['optocouplerDiode', 'optocouplerThyristor']) assert.deepEqual([opto(type, 'AK'), opto(type, 'KA'), opto(type, '')], [true, false, false], type);
});
