// 急停的辅助触点画在用到它信号的那一页：只画一个普通触点（没有蘑菇头），旁边印按钮位号和交叉索引，
// 一根导线直接接进一个单通道方框（PLC 输入或信号接口），框里写着这一路信号是急停反馈。
// 规则：手动触点（没画操作件的 S 类触点）沿一根直导线接进单引线方框、中间没有别的元件，方框里写着急停
// （急停 / EMERGENCY / E-STOP / NOT-AUS / EMG），这个触点就是急停按钮的触点：常开读成急停常开辅助触点，常闭读成急停。
// 方框写的是复位、释放、测试、指示灯时说的是别的按钮或灯，不改。
// 近似反例：方框写复位或普通信号；导线拐了弯才进框；两根引线的方框；现场开关；串在中间、没有直接接进框的那个触点；
// 导线上压着端子排。
// 位号、通道名、说明文字都是编的，不取自任何实际图纸。PDF 坐标原点在左下角，页高 595；文字高 6，即 H≈6。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tracePdf, text} from './helpers/pdf.mjs';
import {matchSnapshot} from './helpers/snapshot.mjs';
import {refineByWiredChannel} from '../docs/generic-symbols.js';

const SNAP = 'recognition-estop-aux';
const HAND = /^(button|estop)/;
const mine = r => r.devices.filter(d => d.generic && HAND.test(d.type));
const brief = r => mine(r).map(d => [d.type, d.tag, d.ports.map(p => p.id + '=' + p.label).join(' ')]).sort((a, b) => a[1].localeCompare(b[1]));
const digest = r => mine(r).map(d => ({type: d.type, tag: d.tag, box: d.box, ports: d.ports.map(p => ({id: p.id, label: p.label, x: p.x, y: p.y})),
  signalBox: d.signalBox, evidence: d.evidence.map(e => e.feature)})).sort((a, b) => a.tag.localeCompare(b.tag));
const line = (x0, y0, x1, y1) => `${x0} ${y0} m ${x1} ${y1} l S`;

// 单通道方框：左下角 (x − 42.5, y)，85×78，表头线下印通道名，框里印说明，底边内侧印针脚号；leads 为 2 时底边再出一根引线。
const channelBox = (x, y, {module = '-KF4', channel = 'DI5', pin = '7', note = 'E-STOP FEEDBACK', leads = 1} = {}) => [
  `${x - 42.5} ${y} 85 78 re S`, line(x - 42.5, y + 56, x + 42.5, y + 56),
  text(x - 64, y + 80, module), text(x - 37, y + 64, channel), text(x - 37, y + 30, note), text(x + 3, y + 3, pin),
  ...(leads === 2 ? [line(x + 25, y, x + 25, y - 60), text(x + 28, y + 3, '8')] : [])];

// 竖画触点：固定端导线从 top 往下到 b + 10，铰点在 b，下导线到 b − 60。nc 时固定端有横钩、刀片越过钩；
// 常开时刀片从铰点斜向左上、停在固定端旁。位号印在左边，端子号印在两端右边。
const contact = (x, b, top, {tag, nc = false, terms = nc ? ['21', '22'] : ['13', '14']} = {}) => [
  line(x, top, x, b + 10), line(x, b, x, b - 60),
  ...(nc ? [line(x, b + 10, x + 5.5, b + 10), line(x, b, x + 4.2, b + 11.2)] : [line(x, b, x - 5, b + 13)]),
  text(x - 26, b + 3, tag), text(x + 3, b + 14, terms[0]), text(x + 3, b - 8, terms[1])];

test('急停辅助触点：普通触点直接接进写着急停反馈的单通道方框，常开读成急停常开辅助触点，常闭读成急停', async () => {
  const r = await tracePdf(['0.5 w', ...channelBox(150, 450), ...contact(150, 380, 450, {tag: '7S3'}),
    ...channelBox(400, 450, {channel: 'DI6', pin: '9', note: 'EMERGENCY STOP OK'}), ...contact(400, 380, 450, {tag: '7S4', nc: true})].join('\n'));
  assert.deepEqual(brief(r), [
    ['estopAuxNO', '7S3', '3=13 4=14'],
    ['estop', '7S4', '11=21 12=22'],
  ]);
  // 记下接进的方框，端口位置不变（205 = 595 − 390，215 = 595 − 380）。
  assert.deepEqual(mine(r).map(d => d.signalBox), ['-KF4.DI5', '-KF4.DI6']);
  assert.deepEqual(mine(r).find(d => d.tag === '7S3').ports.map(p => [p.x, p.y]), [[150, 205], [150, 215]]);
  matchSnapshot(SNAP, '急停辅助触点', digest(r));
});

test('急停辅助触点近似反例：方框写复位或普通信号、导线拐弯进框（错开或绕回同一竖线）、两根引线的方框，都还是按钮', async () => {
  const r = await tracePdf(['0.5 w',
    ...channelBox(100, 450, {note: 'E-STOP RESET'}), ...contact(100, 380, 450, {tag: '7S5'}),
    ...channelBox(250, 450, {channel: 'DI6', note: 'DOOR OPEN'}), ...contact(250, 380, 450, {tag: '7S6'}),
    ...channelBox(400, 450, {channel: 'DI7', note: 'E-STOP FEEDBACK'}), line(400, 450, 400, 420), line(400, 420, 420, 420), ...contact(420, 380, 420, {tag: '7S7'}),
    ...channelBox(600, 450, {channel: 'DI8', note: 'E-STOP FEEDBACK', leads: 2}), ...contact(600, 380, 450, {tag: '7S8'}),
    ...channelBox(750, 450, {channel: 'DI9', note: 'E-STOP FEEDBACK'}), line(750, 450, 750, 430), line(750, 430, 735, 430), line(735, 430, 735, 405), line(735, 405, 750, 405),
    ...contact(750, 380, 405, {tag: '7S9'}),
    ...channelBox(100, 200, {channel: 'DI10', note: 'E-STOP FEEDBACK'}), ...contact(100, 130, 200, {tag: '7B1'})].join('\n'));
  assert.deepEqual(brief(r).map(([type, tag]) => [type, tag]), [['buttonNO', '7S5'], ['buttonNO', '7S6'], ['buttonNO', '7S7'], ['buttonNO', '7S8'], ['buttonNO', '7S9']]);
  // 现场开关（B）接进急停反馈通道也不改：急停只说手动触点。
  assert.deepEqual(r.devices.filter(d => d.tag === '7B1').map(d => d.type), ['limitNO']);
});

test('急停辅助触点近似反例：两个触点串着接进方框，只有直接接进框的那个算，隔着一个触点的仍是按钮', async () => {
  const r = await tracePdf(['0.5 w', ...channelBox(200, 470), ...contact(200, 400, 470, {tag: '7S1'}), ...contact(200, 300, 340, {tag: '7S2'})].join('\n'));
  assert.deepEqual(brief(r).map(([type, tag]) => [type, tag]), [['estopAuxNO', '7S1'], ['buttonNO', '7S2']]);
});

// 别的识别器认出的元件（端子排之类）压在这根导线上时，导线可能不止带这一路信号，不改；同样的导线不压元件就改。
test('急停辅助触点近似反例：导线上压着别的元件（端子排）不改', () => {
  const make = () => [
    {type: 'buttonNO', tag: '7S1', box: {x: 195, y: 200, w: 8, h: 10}, ports: [{id: '13', label: '13', x: 200, y: 200}, {id: '14', label: '14', x: 200, y: 210}], printedLabels: ['13', '14']},
    {type: 'signalInterface1', tag: '-KF4.DI5', box: {x: 157.5, y: 80, w: 85, h: 78}, ports: [{id: '1', label: '7', x: 200, y: 158}], boxText: 'DI5 7 E-STOP FEEDBACK'}];
  const runs = [{vertical: true, c: 200, s: 158, e: 200}];
  const strip = {type: 'terminalBank', tag: '7X1', box: {x: 190, y: 170, w: 40, h: 12}};
  assert.deepEqual(refineByWiredChannel(make(), {runs, others: [strip], tol: 0.4}).map(d => d.type), ['buttonNO', 'signalInterface1']);
  assert.deepEqual(refineByWiredChannel(make(), {runs, others: [], tol: 0.4}).map(d => d.type), ['estopAuxNO', 'signalInterface1']);
});
