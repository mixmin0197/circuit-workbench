// 旋转操作件和左—停—右选择开关（docs/generic-actuators.js）。
// IEC 60617 02-13-05 的“旋转操作”可以画成一根短杆、两端短线朝相反方向（Z 形）；很多导出程序把短杆在联动线接入处
// 断成两段，要先接起来再看两端短线。三位选择开关（左—停—右）画成同一位号、并排跨同一断口的两个常开触点，
// 由一个旋钮操作，旋钮旁写着两个端位（左 / 右、LEFT / RIGHT、CCW / CW）；左位只闭合一个触点，右位只闭合另一个，
// 中位都断开。图上不画哪个触点对哪一档，规则把先读到的那行档位字配给离旋钮近的触点，并注明待核对。
// 近似反例：两端短线同向（推动按钮）；没写档位字；档位字只有一边；档位字含糊（左位写了两行）；位号不同；三个触点。
// 位号都是编的，不取自任何实际图纸。PDF 坐标原点在左下角，页高 595；文字高 6，即 H≈6。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tracePdf, text} from './helpers/pdf.mjs';
import {matchSnapshot} from './helpers/snapshot.mjs';
import {groupSelectorPoles} from '../docs/generic-actuators.js';

const SNAP = 'recognition-selector';
const HAND = /^(button|switch|selector)/;
const mine = r => r.devices.filter(d => d.generic && HAND.test(d.type));
const brief = r => mine(r).map(d => [d.type, d.tag, d.ports.map(p => p.id + '=' + p.label).join(' '), d.actuator || ''])
  .sort((a, b) => a[1].localeCompare(b[1]) || a[2].localeCompare(b[2]));
const digest = r => mine(r).map(d => ({type: d.type, tag: d.tag, actuator: d.actuator, box: d.box, ports: d.ports.map(p => ({id: p.id, label: p.label, x: p.x, y: p.y})),
  evidence: d.evidence.map(e => e.feature)})).sort((a, b) => a.tag.localeCompare(b.tag) || a.box.x - b.box.x);
const line = (x0, y0, x1, y1) => `${x0} ${y0} m ${x1} ${y1} l S`;

// 一个竖画的常开触点：上导线到 y=470，下导线从 y=460 起，刀片从 (x, 460) 斜向左上、停在断口里。
const pole = (x, terms) => [line(x, 520, x, 470), line(x, 460, x, 410), line(x, 460, x - 4.5, 469.5), text(x + 3, 474, terms[0]), text(x + 3, 452, terms[1])];

// 操作件：以 (k, 465) 为中点、竖着的一根短杆（高 6），split 时在联动线接入处断成两段。
// z：上端短线朝触点、下端短线背向触点（旋转）；push：两端短线都朝触点（推动）。
const knob = (k, {glyph = 'z', split = true} = {}) => [
  ...(split ? [line(k, 465, k, 468), line(k, 465, k, 462)] : [line(k, 462, k, 468)]),
  line(k, 468, k + 2.8, 468), glyph === 'z' ? line(k - 2.8, 462, k, 462) : line(k, 462, k + 2.8, 462)];

// 开关：poles 个常开触点相距 14，第一个的端子号 3、4，其余 4、3；联动虚线在 y=465，从旋钮画到第一个刀片（through 时穿过它画到最后一个刀片）；
// 位号印在旋钮右上，档位字 legend 两行印在旋钮左边（第一行在上）。
const selector = (x, tag, {poles = 2, legend = ['LEFT CCW', 'RIGHT CW'], through = false, tags = [], ...k} = {}) => {
  const kx = x - 17;
  return [...Array.from({length: poles}, (_, i) => pole(x + 14 * i, i ? ['4', '3'] : ['3', '4'])).flat(),
    `[1.5 1.5] 0 d ${kx} 465 m ${x - 2.4 + (through ? 14 * (poles - 1) : 0)} 465 l S [] 0 d`, ...knob(kx, k), text(x - 30, 471, tag),
    ...tags.map(([i, t]) => text(x + 14 * i - 10, 440, t)),
    ...legend.map((t, i) => text(x - 60, 468 - 12 * i, t))];
};

// 把一组图形整体往下挪 dy（改每个 m、l、Td 的 y 坐标），好在同一页再画一排。
const lower = (parts, dy) => parts.map(c => c.replace(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?) (m|l|Td)/g, (_, x, y, op) => `${x} ${+y - dy} ${op}`));

test('旋转操作：Z 形操作件（两端短线朝相反方向）为保持型开关，杆子断成两段也认得出', async () => {
  const r = await tracePdf(['0.5 w', ...selector(200, '5S1', {poles: 1, legend: []}), ...selector(450, '5S2', {poles: 1, legend: [], split: false})].join('\n'));
  assert.deepEqual(brief(r), [['switch', '5S1', '1=3 2=4', 'turn'], ['switch', '5S2', '1=3 2=4', 'turn']]);
});

test('推动操作：杆子断成两段、两端短线都朝触点，接起来后认成推动按钮', async () => {
  const r = await tracePdf(['0.5 w', ...selector(200, '5S3', {poles: 1, legend: [], glyph: 'push'})].join('\n'));
  assert.deepEqual(brief(r), [['buttonNO', '5S3', '13=3 14=4', 'push']]);
});

test('选择开关：两个同位号常开触点由一个旋钮操作、旁边写着左右两个档位，合成一个左—停—右选择开关；联动线只到第一个刀片或穿过两个都行', async () => {
  const r = await tracePdf(['0.5 w', ...selector(200, '5S4'), ...selector(450, '5S13', {through: true})].join('\n'));
  assert.deepEqual(brief(r), [
    ['selectorLR', '5S13', '3A=3 · 触点1 4A=4 · 触点1 4B=4 · 触点2 3B=3 · 触点2', 'turn'],
    ['selectorLR', '5S4', '3A=3 · 触点1 4A=4 · 触点1 4B=4 · 触点2 3B=3 · 触点2', 'turn'],
  ]);
  // 触点1（左位闭合）是离旋钮近的那个：端口在 x=200 的断口两端（125 = 595 − 470，135 = 595 − 460）。
  assert.deepEqual(mine(r).find(d => d.tag === '5S4').ports.map(p => [p.x, p.y]), [[200, 125], [200, 135], [214, 125], [214, 135]]);
  assert.ok(mine(r).every(d => d.position === 0));
  matchSnapshot(SNAP, '左停右选择开关', digest(r));
});

test('选择开关：先写右位时，离旋钮近的触点是右位闭合的触点2；一行写全（LEFT 0 RIGHT）时按从左往右读', async () => {
  const r = await tracePdf(['0.5 w', ...selector(200, '5S5', {legend: ['RIGHT', 'LEFT']}), ...selector(400, '5S10', {legend: ['LEFT 0 RIGHT']}),
    ...selector(600, '5S11', {legend: ['RIGHT 0 LEFT']})].join('\n'));
  const ports = tag => mine(r).find(d => d.tag === tag).ports.map(p => [p.id, p.x]);
  assert.deepEqual(ports('5S5'), [['3A', 214], ['4A', 214], ['4B', 200], ['3B', 200]]);
  assert.deepEqual(ports('5S10'), [['3A', 400], ['4A', 400], ['4B', 414], ['3B', 414]]);
  assert.deepEqual(ports('5S11'), [['3A', 614], ['4A', 614], ['4B', 600], ['3B', 600]]);
});

test('选择开关近似反例：推动按钮、没写档位、只写一边、左位写了两行、三个触点，都不合成选择开关', async () => {
  const r = await tracePdf(['0.5 w',
    ...selector(150, '5S6', {glyph: 'push'}),
    ...selector(350, '5S7', {legend: []}),
    ...selector(550, '5S8', {legend: ['LEFT', 'CCW']}),
    ...selector(700, '5S9', {poles: 3}),
    ...lower(selector(150, '5S12', {legend: ['LEFT', 'RIGHT', 'CCW']}), 200)].join('\n'));
  assert.ok(!r.devices.some(d => d.type === 'selectorLR'));
  // 不合并时各触点照旧：有旋转操作件的那个是保持开关，另一个仍按位号认成按钮。
  const kinds = tag => mine(r).filter(d => d.tag === tag).map(d => d.type + (d.actuator ? '/' + d.actuator : '')).sort();
  assert.deepEqual(kinds('5S6'), ['buttonNO', 'buttonNO/push']);
  assert.deepEqual(kinds('5S7'), ['buttonNO', 'switch/turn']);
  assert.deepEqual(kinds('5S8'), ['buttonNO', 'switch/turn']);
  assert.deepEqual(kinds('5S12'), ['buttonNO', 'switch/turn']);
});

test('选择开关：中文档位字也认（分两行或一行写全）；位号不同、或另一个触点画着推动操作件时不合', () => {
  const at = (x, tag, act) => ({type: act ? 'switch' : 'buttonNO', tag, ...(act ? {actuator: 'turn', actuatorAt: {x: 183, y: 130}} : {}), vertical: true, axis: x, span: [125, 135],
    box: {x: x - 5, y: 125, w: 6, h: 10}, ports: [{id: '1', label: '3', x, y: 125}, {id: '2', label: '4', x, y: 135}], printedLabels: ['3', '4']});
  const blocks = [{text: '左-CCW', x: 150, y: 128, w: 20, h: 6}, {text: '右-CW', x: 150, y: 140, w: 18, h: 6}];
  assert.deepEqual(groupSelectorPoles([at(200, '7S1', true), at(214, '7S1')], {blocks, H: 6}).map(d => [d.type, d.ports.map(p => p.id + '@' + p.x).join(' ')]),
    [['selectorLR', '3A@200 4A@200 4B@214 3B@214']]);
  assert.deepEqual(groupSelectorPoles([at(200, '7S1', true), at(214, '7S2')], {blocks, H: 6}).map(d => d.type), ['switch', 'buttonNO']);
  // 另一个触点画着推动操作件，说明是另一个按钮，不合。
  assert.deepEqual(groupSelectorPoles([at(200, '7S1', true), {...at(214, '7S1'), actuator: 'push'}], {blocks, H: 6}).map(d => d.type), ['switch', 'buttonNO']);
  const oneLine = [{text: '右-0-左', x: 150, y: 128, w: 20, h: 6}];
  assert.deepEqual(groupSelectorPoles([at(200, '7S1', true), at(214, '7S1')], {blocks: oneLine, H: 6}).map(d => d.ports.map(p => p.id + '@' + p.x).join(' ')),
    ['3A@214 4A@214 4B@200 3B@200']);
});
