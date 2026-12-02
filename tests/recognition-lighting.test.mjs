// 照明灯：画法和指示灯一样，导线断口里一个打叉的圆（IEC 60617 S00965），但两端引线旁印着电源名 L（L1/L2/L3）和 N，
// 是挂在市电上的负载，按 L/N 照明灯认，端口 L、N；从圆侧面垂直引出、旁印 PE 的第三根线是 PE 端口，没有这根线时 PE 隐藏。
// 1. 横画带 PE 引线、竖画不带 PE。PE 引线留作导线，从圆边一直接到接地处。
// 2. 同一个圆两个方向都能读成断口（上下也各有一根导线停在圆边）时，取 L、N 紧挨引线端的那个方向。
// 3. 没有位号的叫“照明灯（临时）”。
// 近似反例：引线印 1/2、只印 L、两端都印 L，都还是指示灯；侧面引线旁没印 PE 的不算 PE 端口。
// 位号都是编的，不取自任何实际图纸。PDF 坐标原点在左下角；文字高 6，即 H≈6。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tracePdf, text} from './helpers/pdf.mjs';
import {matchSnapshot} from './helpers/snapshot.mjs';

const SNAP = 'recognition-lighting';
const mine = r => r.devices.filter(d => d.generic && /^(lamp|lighting)$/.test(d.type));
const brief = r => mine(r).map(d => [d.type, d.tag, d.ports.map(p => p.id + '=' + p.label).join(' '), (d.hiddenPorts || []).join(',')])
  .sort((a, b) => a[1].localeCompare(b[1]) || a[0].localeCompare(b[0]));
const digest = r => mine(r).map(d => ({type: d.type, tag: d.tag, box: d.box, ports: d.ports.map(p => ({id: p.id, label: p.label, x: p.x, y: p.y})),
  hiddenPorts: d.hiddenPorts, evidence: d.evidence.map(e => e.feature)})).sort((a, b) => a.tag.localeCompare(b.tag) || a.box.x - b.box.x);
const line = (x0, y0, x1, y1) => `${x0} ${y0} m ${x1} ${y1} l S`;
const circle = (cx, cy, r) => { const k = 0.5523 * r;
  return `${cx + r} ${cy} m ${cx + r} ${cy + k} ${cx + k} ${cy + r} ${cx} ${cy + r} c ${cx - k} ${cy + r} ${cx - r} ${cy + k} ${cx - r} ${cy} c ` +
    `${cx - r} ${cy - k} ${cx - k} ${cy - r} ${cx} ${cy - r} c ${cx + k} ${cy - r} ${cx + r} ${cy - k} ${cx + r} ${cy} c h S`; };
const cross = (cx, cy, r) => { const d = r * 0.7; return [line(cx - d, cy - d, cx + d, cy + d), line(cx - d, cy + d, cx + d, cy - d)]; };

// 横画：圆心 (x, 300)、半径 5，左右引线停在离圆 2 处；labels 是左右引线旁印的字，pe 时圆底下垂直引出一根 PE 线。
// peText 为 false 时那根线旁不印 PE。
const hLamp = (x, {tag = '', labels = ['L', 'N'], pe = false, peText = true} = {}) => [
  circle(x, 300, 5), ...cross(x, 300, 5), line(x - 57, 300, x - 7, 300), line(x + 7, 300, x + 57, 300),
  ...(labels[0] ? [text(x - 10, 301.5, labels[0])] : []), ...(labels[1] ? [text(x + 6, 301.5, labels[1])] : []),
  ...(pe ? [line(x, 293, x, 270), ...(peText ? [text(x - 10, 287, 'PE')] : [])] : []),
  ...(tag ? [text(x - 20, 312, tag)] : [])];
// 竖画：圆心 (x, 300)，上下引线，L 印在上引线端、N 印在下引线端。
const vLamp = (x, {tag = '', labels = ['L', 'N']} = {}) => [
  circle(x, 300, 5), ...cross(x, 300, 5), line(x, 307, x, 360), line(x, 293, x, 240),
  ...(labels[0] ? [text(x + 1.5, 307, labels[0])] : []), ...(labels[1] ? [text(x + 1.5, 288, labels[1])] : []),
  ...(tag ? [text(x - 24, 298, tag)] : [])];

test('照明灯：打叉圆两端印 L、N 的认成照明灯，侧面印 PE 的垂直引线是 PE 端口，没有时 PE 隐藏；没有位号的临时命名', async () => {
  const r = await tracePdf(['0.5 w', ...hLamp(150, {tag: '4H1', pe: true}), ...vLamp(400, {tag: '4H2'}), ...hLamp(650, {pe: true})].join('\n'), {height: 595});
  assert.deepEqual(brief(r), [
    ['lighting', '4H1', 'L=L N=N PE=PE', ''],
    ['lighting', '4H2', 'L=L N=N', 'PE'],
    ['lighting', '照明灯（临时）', 'L=L N=N PE=PE', ''],
  ]);
  // PE 端口在圆底边引线起点（595 − 293 = 302），引线本身仍是导线。
  const pe = mine(r).find(d => d.tag === '4H1').ports.find(p => p.id === 'PE');
  assert.deepEqual([pe.x, pe.y], [150, 302]);
  matchSnapshot(SNAP, '照明灯', digest(r));
});

// 6H3：圆在一个十字路口上，四面都有导线停在圆边；L 印在左引线端的左上，N 印在右引线端的右下，竖着读也能凑成上 N 下 L。
// 6H4：带 PE 引线的横画照明灯，上方还有一根竖导线停在圆边，竖着读是一个两端没印 L、N 的指示灯。
test('两个方向都能读成断口的圆：取 L、N 紧挨引线端的横向读法，竖向不另出指示灯或照明灯', async () => {
  const x = 300;
  const r = await tracePdf(['0.5 w', circle(x, 300, 5), ...cross(x, 300, 5), line(x - 57, 300, x - 7, 300), line(x + 7, 300, x + 57, 300),
    line(x, 293, x, 240), line(x, 307, x, 360), text(x - 10, 303, 'L'), text(x + 6, 294, 'N'), text(x - 20, 312, '6H3'),
    ...hLamp(600, {tag: '6H4', pe: true}), line(600, 314, 600, 380)].join('\n'), {height: 595});
  assert.deepEqual(brief(r), [['lighting', '6H3', 'L=L N=N', 'PE'], ['lighting', '6H4', 'L=L N=N PE=PE', '']]);
  assert.deepEqual(mine(r).find(d => d.tag === '6H3').ports.map(p => [p.id, p.x, p.y]), [['L', 293, 295], ['N', 307, 295]]);
});

test('照明灯近似反例：引线印 1/2、只印 L、两端都印 L 的打叉圆仍是指示灯；侧面引线旁没印 PE 的不出 PE 端口', async () => {
  const r = await tracePdf(['0.5 w', ...hLamp(150, {tag: '7H1', labels: ['1', '2']}), ...hLamp(350, {tag: '7H2', labels: ['L', '']}),
    ...hLamp(550, {tag: '7H3', labels: ['L1', 'L2']}), ...hLamp(750, {tag: '7H4', pe: true, peText: false})].join('\n'), {height: 595});
  assert.deepEqual(brief(r).map(([type, tag, , hidden]) => [type, tag, hidden]),
    [['lamp', '7H1', ''], ['lamp', '7H2', ''], ['lamp', '7H3', ''], ['lighting', '7H4', 'PE']]);
});
