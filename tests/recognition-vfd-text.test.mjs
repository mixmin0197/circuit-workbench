// 方框里只写名字的变频器（docs/generic-power.js 的 textDrives）：方框里没有画符号，只写 VFD、VSD、变频器、
// frequency converter 或 AC drive。引线印 L1/L2/L3（或 R/S/T）是电源输入，印 U/V/W（或 U2/V2/W2、T1/T2/T3）是电机输出；
// 输出印 U2/V2/W2 时，U1/V1/W1 是输入。PE、DC+/DC−、PB、RUN/COM/FAULT 照印的名字接。
// 引线都没印名字时，一边三根、对边三根（可另有一根 PE），按上方或左边三根为输入推定，并在说明里请人确认。
// 近似反例：写的是别的字（PLC）；一组三根分在两边；有引线没印名字；名字重复；没印名字时两边根数不是三根对三根；外面再套一个大框只认里面的。
// 位号、端子名都是编的，不取自任何实际图纸。PDF 坐标原点在左下角；端子字高 5，H≈5。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tracePdf, text} from './helpers/pdf.mjs';
import {matchSnapshot} from './helpers/snapshot.mjs';

const SNAP = 'recognition-vfd-text';
const brief = r => r.devices.filter(d => d.type === 'vfd').map(d => [d.tag, d.ports.map(p => p.id + '=' + p.label).join(' '), !!d.inputGuessed])
  .sort((a, b) => a[0].localeCompare(b[0]));
const digest = r => r.devices.filter(d => d.type === 'vfd').map(d => ({tag: d.tag, box: d.box, ports: d.ports.map(p => ({id: p.id, label: p.label, x: p.x, y: p.y})),
  hiddenPorts: d.hiddenPorts, evidence: d.evidence, description: d.description}));
const line = (x0, y0, x1, y1) => `${x0} ${y0} m ${x1} ${y1} l S`;
const rect = (x, y, w, h) => `${x} ${y} m ${x + w} ${y} l ${x + w} ${y + h} l ${x} ${y + h} l h S`;
// 方框左下角 (bx, by)，宽 60、高 50，中间写 name；top、bottom、right 是各边引线上印的名字（'' 不印）。
const drive = (bx, by, tag, {name = 'VFD', top = ['L1', 'L2', 'L3'], bottom = ['U', 'V', 'W'], right = []} = {}) => [
  rect(bx, by, 60, 50), text(bx + 20, by + 22, name, 7), text(bx - 22, by + 45, tag),
  ...top.flatMap((t, k) => [line(bx + 12 + 14 * k, by + 50, bx + 12 + 14 * k, by + 80), ...(t ? [text(bx + 13 + 14 * k, by + 44, t, 5)] : [])]),
  ...bottom.flatMap((t, k) => [line(bx + 12 + 14 * k, by, bx + 12 + 14 * k, by - 30), ...(t ? [text(bx + 13 + 14 * k, by + 2, t, 5)] : [])]),
  ...right.flatMap((t, k) => [line(bx + 60, by + 40 - 10 * k, bx + 90, by + 40 - 10 * k), ...(t ? [text(bx + 50, by + 41 - 10 * k, t, 5)] : [])])];

test('只写名字的变频器：VFD、VSD、frequency converter、AC drive 都认，L1/L2/L3 进 U/V/W 出；R/S/T、U1/V1/W1 对 U2/V2/W2、T1/T2/T3 都认；PE、DC±、RUN/COM/FAULT 照名字接', async () => {
  const r = await tracePdf(['0.5 w',
    ...drive(60, 400, '-U81', {right: ['PE']}),
    ...drive(250, 400, '-U82', {name: 'frequency converter', top: ['R', 'S', 'T'], bottom: ['T1', 'T2', 'T3'], right: ['DC+', 'DC-']}),
    ...drive(440, 400, '-U83', {name: 'VSD', top: ['U1', 'V1', 'W1'], bottom: ['U2', 'V2', 'W2'], right: ['RUN', 'COM', 'FAULT']}),
    // 画反了：上边是电机侧。
    ...drive(60, 180, '-U84', {name: 'AC drive', top: ['U', 'V', 'W'], bottom: ['L1', 'L2', 'L3']}),
  ].join('\n'), {height: 595});
  assert.deepEqual(brief(r), [
    ['-U81', 'L1=L1 L2=L2 L3=L3 PE=PE U=U V=V W=W', false],
    ['-U82', 'L1=R L2=S L3=T DC+=DC+ DC−=DC- U=T1 V=T2 W=T3', false],
    ['-U83', 'L1=U1 L2=V1 L3=W1 RUN=RUN COM=COM FAULT=FAULT U=U2 V=V2 W=W2', false],
    ['-U84', 'U=U V=V W=W L1=L1 L2=L2 L3=L3', false]]);
  const u81 = r.devices.find(d => d.tag === '-U81');
  assert.deepEqual(u81.hiddenPorts, ['DC+', 'DC−', 'PB', 'RUN', 'COM', 'FAULT', 'ETH']);
  matchSnapshot(SNAP, '端子名', digest(r));
});

test('只写名字的变频器：引线都没印名字时，上边三根为输入、下边三根为输出，并请人确认；横着的左进右出', async () => {
  const r = await tracePdf(['0.5 w', ...drive(60, 400, '-U85', {top: ['', '', ''], bottom: ['', '', ''], right: ['PE']})].join('\n'), {height: 595});
  assert.deepEqual(brief(r), [['-U85', 'L1=L1 L2=L2 L3=L3 PE=PE U=U V=V W=W', true]]);
  assert.match(r.devices.find(d => d.type === 'vfd').description, /推定，请确认/);
  // 横着：左边三根进、右边三根出。
  const side = (bx, by) => [rect(bx, by, 50, 60), text(bx + 12, by + 28, 'VFD', 7), text(bx - 10, by + 68, '-U86'),
    ...[0, 1, 2].flatMap(k => [line(bx - 30, by + 48 - 14 * k, bx, by + 48 - 14 * k), line(bx + 50, by + 48 - 14 * k, bx + 80, by + 48 - 14 * k)])];
  const h = await tracePdf(['0.5 w', ...side(100, 300)].join('\n'), {height: 595});
  assert.deepEqual(brief(h).map(d => d[0] + ' ' + d[2]), ['-U86 true']);
  assert.ok(h.devices.find(d => d.type === 'vfd').ports.filter(p => /^L/.test(p.id)).every(p => Math.round(p.x) === 100));
});

test('只写名字的变频器近似反例：写的是 PLC、一组分在两边、有引线没印名字、名字重复、没印名字时不是三根对三根、外面套的大框', async () => {
  const none = async parts => brief(await tracePdf(['0.5 w', ...parts].join('\n'), {height: 595}));
  assert.deepEqual(await none(drive(60, 400, '-U1', {name: 'PLC'})), []);
  assert.deepEqual(await none(drive(60, 400, '-U2', {top: ['L1', 'L2'], bottom: ['U', 'V', 'W'], right: ['L3']})), []);
  assert.deepEqual(await none(drive(60, 400, '-U3', {right: ['']})), []);
  assert.deepEqual(await none(drive(60, 400, '-U4', {bottom: ['U', 'V', 'V']})), []);
  assert.deepEqual(await none(drive(60, 400, '-U5', {top: ['', '', ''], bottom: ['', '']})), []);
  assert.deepEqual(await none(drive(60, 400, '-U6', {top: ['', '', ''], bottom: ['', '', ''], right: ['']})), []);
  // 名字重复（两根 PE）；没印名字时一边三根、对边四根，或三根在上、三根在右，或另一根印的不是 PE。
  assert.deepEqual(await none(drive(60, 400, '-U8', {right: ['PE', 'PE']})), []);
  assert.deepEqual(await none(drive(60, 400, '-U9', {top: ['', '', ''], bottom: ['', '', '', '']})), []);
  assert.deepEqual(await none(drive(60, 400, '-U10', {top: ['', '', ''], bottom: [], right: ['', '', '']})), []);
  assert.deepEqual(await none(drive(60, 400, '-U11', {top: ['', '', ''], bottom: ['', '', ''], right: ['RUN']})), []);
  // L1、L2、L3 分在上边和下边。
  assert.deepEqual(await none(drive(60, 400, '-U12', {top: ['L1', 'L2', 'U'], bottom: ['L3', 'V', 'W']})), []);
  // 外面套一个大框：只有里面的方框认成变频器。
  const nested = await tracePdf(['0.5 w', rect(40, 350, 120, 160), ...drive(60, 400, '-U7')].join('\n'), {height: 595});
  assert.deepEqual(nested.devices.filter(d => d.type === 'vfd').map(d => [d.tag, d.box.w]), [['-U7', 60]]);
});
