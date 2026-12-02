// 常闭触点的通用画法（IEC 60617 S00229 / GB/T 4728.7）：固定端导线末端有一道横过轴线的短钩，
// 刀片从另一端导线铰接，越过这道钩（可以伸出钩外很多）。
// 1. 没有位号、没有端子号的这种触点按现场常闭触点出临时名，名字取最近的电缆号（W 位号）；附近没有电缆号时只叫“常闭触点（临时）”。
// 2. 钩很长、刀片伸出断口很远的也认。横画的也认。
// 3. 设备（A / U / G 位号）内部的触点：越过横钩的是常闭；没有钩的要两端都印端子号才认常开。
// 4. 两个按钮的联动虚线挨得很近（高差不到 0.3H）时，各自的推动操作件都认得出来。
// 近似反例：没有钩的无位号触点（不出）、刀片没越过钩、钩在刀片铰接的一端、钩其实是一排联动虚线里的一段、
// 没有端子号的 U 位号常开。
// 位号、电缆号都是编的，不取自任何实际图纸。PDF 坐标原点在左下角；文字高 6，即 H≈6。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tracePdf, text} from './helpers/pdf.mjs';
import {matchSnapshot} from './helpers/snapshot.mjs';

const SNAP = 'recognition-contacts';
// 只看通用规则的结果。
const mine = r => r.devices.filter(d => d.generic && /^(contact|button)(NO|NC)$/.test(d.type));
const brief = r => mine(r).map(d => [d.type, d.tag, d.ports.map(p => p.id + '=' + p.label).join(' '), d.actuator || ''])
  .sort((a, b) => a[1].localeCompare(b[1]) || a[0].localeCompare(b[0]) || a[2].localeCompare(b[2]));
const digest = r => mine(r).map(d => ({type: d.type, tag: d.tag, box: d.box, ports: d.ports.map(p => ({id: p.id, label: p.label, x: p.x, y: p.y})),
  actuator: d.actuator, evidence: d.evidence.map(e => e.feature)}))
  .sort((a, b) => a.tag.localeCompare(b.tag) || a.box.x - b.box.x);
const line = (x0, y0, x1, y1) => `${x0} ${y0} m ${x1} ${y1} l S`;

// 竖画触点：上导线到 y=470，下导线从 y=460 起。hook 是上端横钩长度（0 为没有钩），blade 是刀片末端相对下端铰点的偏移。
// hookAt: 'top' 钩在固定端（上端），'hinge' 钩在刀片铰接的下端；dashes 时钩换成一排联动虚线。
const vContact = (x, {hook = 5.5, blade = [4.2, 11.2], hookAt = 'top', dashes = false, tag = '', terms = null} = {}) => [
  line(x, 520, x, 470), line(x, 460, x, 410),
  ...(dashes ? [3, 10, 17, 24].map(d => line(x - 1 + d - 3, 470, x - 1 + d + 2, 470))
    : hook ? [hookAt === 'top' ? line(x, 470, x + hook, 470) : line(x, 460, x + hook, 460)] : []),
  line(x, 460, x + blade[0], 460 + blade[1]),
  ...(tag ? [text(x - 26, 463, tag)] : []),
  ...(terms ? [text(x + 3, 474, terms[0]), text(x + 3, 452, terms[1])] : [])];

test('越过横钩的常闭触点：无位号的取最近电缆号作临时名，附近没有电缆号的只叫常闭触点；长钩、刀片伸出断口很远的也认', async () => {
  const r = await tracePdf(['0.5 w', text(150, 500, '7W3'), ...vContact(100), ...vContact(220, {hook: 12, blade: [10, 17]}),
    ...vContact(700)].join('\n'), {height: 595});
  assert.deepEqual(brief(r), [
    ['contactNC', '7W3·常闭触点（临时）', '1=1 2=2', ''],
    ['contactNC', '7W3·常闭触点（临时）', '1=1 2=2', ''],
    ['contactNC', '常闭触点（临时）', '1=1 2=2', ''],
  ]);
  // 识别框盖住横钩和伸出去的刀片（长钩那个钩到 x=232、刀尖到 y=595−477=118），它们不会被剩下当成导线碎段。
  const long = mine(r).find(d => d.box.x > 200 && d.box.x < 300);
  assert.ok(long.box.x + long.box.w >= 232 - 0.01 && long.box.y <= 118 + 0.01, JSON.stringify(long.box));
  matchSnapshot(SNAP, '无位号常闭触点', digest(r));
});

test('横画的常闭触点也认：左导线末端的竖钩被刀片越过', async () => {
  const hContact = y => [line(100, y, 170, y), line(180, y, 250, y), line(170, y, 170, y + 5.5), line(180, y, 168.8, y + 4.2)];
  const r = await tracePdf(['0.5 w', text(120, 310, '4W1'), ...hContact(300)].join('\n'), {height: 595});
  assert.deepEqual(brief(r), [['contactNC', '4W1·常闭触点（临时）', '1=1 2=2', '']]);
});

test('设备内部触点：U / A 位号越过横钩的认常闭，没钩但两端印端子号的认常开', async () => {
  const r = await tracePdf(['0.5 w', ...vContact(100, {tag: '3U4', terms: ['21', '22']}), ...vContact(300, {tag: '5A2', hook: 0, blade: [-5, 13], terms: ['13', '14']})].join('\n'), {height: 595});
  assert.deepEqual(brief(r), [
    ['contactNC', '3U4', '21=21 22=22', ''],
    ['contactNO', '5A2', '13=13 14=14', ''],
  ]);
  matchSnapshot(SNAP, '设备内部触点', digest(r));
});

test('常闭触点近似反例：没钩的无位号触点、刀片没越过钩、钩在铰接端、钩是联动虚线的一段、没端子号的 U 位号常开', async () => {
  const r = await tracePdf(['0.5 w', ...vContact(100, {hook: 0, blade: [-5, 13]}), ...vContact(200, {hook: 2, blade: [6, 11.2]}),
    ...vContact(300, {hookAt: 'hinge'}), ...vContact(400, {dashes: true}), ...vContact(500, {tag: '6U1', hook: 0, blade: [-5, 13]}),
    // 钩画在铰接端、朝左，刀片根部稍偏下偏左，会穿过这道钩：仍不算常闭。
    line(600, 520, 600, 470), line(600, 460, 600, 410), line(600, 460, 595, 460), line(599.2, 459.2, 605, 472)].join('\n'), {height: 595});
  assert.deepEqual(brief(r), []);
});

// 两个带推动操作件的常闭按钮并排，联动虚线一高一低差 1.5（不到 0.3H），操作件在左侧，端部是开口朝触点的 [ 形。
test('并排的两个常闭按钮：联动虚线高低差不到 0.3H 时，各自的推动操作件都认得出来', async () => {
  const button = (x, y) => [...vContact(x), ...[[1.8, 4.4], [6.2, 9.6], [11, 13.6]].map(([a, b]) => line(x + 1.6 - a, y, x + 1.6 - b, y)),
    line(x - 12.4, y - 2.2, x - 12.4, y + 2.4), line(x - 12.4, y - 2.2, x - 9, y - 2.2), line(x - 12.4, y + 2.4, x - 9.8, y + 2.4)];
  // 远处的电缆号只用来给页面定字高，离得太远，不进名字。
  const r = await tracePdf(['0.5 w', text(600, 300, '9W9'), ...button(100, 465), ...button(170, 466.5)].join('\n'), {height: 595});
  assert.deepEqual(brief(r), [
    ['buttonNC', '常闭触点（临时）', '21=21 22=22', 'push'],
    ['buttonNC', '常闭触点（临时）', '21=21 22=22', 'push'],
  ]);
});
