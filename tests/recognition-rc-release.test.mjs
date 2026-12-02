// RC 抑制支路和分励脱扣器（docs/generic-recognition.js 导线断口一段）。
// RC 抑制支路：同一根导线上串着一个电阻方框（IEC 60617 S00555）和两块等长、靠得很近的电容极板（S00567），常画在一个模块外框里，
// 并在线圈旁边。有外框时外框两边就是两个端子；没有位号字母 R 时给临时名“RC支路（临时）”。旁边印的 A1/A2 是它所并联线圈的端子名，
// 不当作它自己的端子名。
// 分励脱扣器：线圈方框两端印 C1、C2（IEC 60947-2 的分励脱扣器端子）。位号常写成断路器位号加后缀（-Q1.YO），印的 C1/C2 只是端子，
// 不能当位号。
// 近似反例：只有电阻方框没有极板；两块极板一长一短（电池）；两道线画在方框里面；一端印 C1、另一端印 A2；两端印 A1/A2。
// 位号都是编的，不取自任何实际图纸。PDF 坐标原点在左下角，页高 595；位号字高 8。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tracePdf, text} from './helpers/pdf.mjs';
import {matchSnapshot} from './helpers/snapshot.mjs';

const SNAP = 'recognition-rc-release';
const line = (x0, y0, x1, y1) => `${x0} ${y0} m ${x1} ${y1} l S`;
const rect = (x, y, w, h) => `${x} ${y} ${w} ${h} re S`;
const mine = r => r.devices.filter(d => d.generic && /^(?:rcSnubber|snubber|shuntRelease|coil|contactorCoil|resistor|capacitor)$/.test(d.type));
const brief = r => mine(r).map(d => [d.type, d.tag, d.ports.map(p => p.id + '=' + p.label).join(' '), !!d.temporaryTag])
  .sort((a, b) => a[1].localeCompare(b[1]));
const digest = r => mine(r).map(d => ({type: d.type, tag: d.tag, box: d.box, ports: d.ports.map(p => ({id: p.id, label: p.label, x: p.x, y: p.y})),
  evidence: d.evidence.map(e => e.feature)})).sort((a, b) => a.tag.localeCompare(b.tag));

// 竖画的 RC 支路，上面的导线从 (x, 540) 下到 y0 = 480。outline：画模块外框；plates：[上板长, 下板长]，0 表示不画极板。
const rc = (x, tag, {outline = true, plates = [5.6, 5.6], coilLabels = false} = {}) => {
  const y0 = 480, top = outline ? y0 - 4.2 : y0, foot = outline ? y0 - 22.7 : y0 - 18.4;
  const parts = [line(x, 540, x, y0), line(x, y0, x, top), rect(x - 1.4, top - 10, 2.8, 10), line(x, top - 10, x, top - 12.7)];
  if (plates[0]) parts.push(line(x - plates[0] / 2, top - 12.7, x + plates[0] / 2, top - 12.7));
  if (plates[1]) parts.push(line(x - plates[1] / 2, top - 14.1, x + plates[1] / 2, top - 14.1));
  parts.push(line(x, top - 14.1, x, foot), line(x, foot, x, 400));
  if (outline) parts.push(rect(x - 4.25, y0 - 22.7, 8.5, 22.7));
  if (coilLabels) parts.push(text(x - 23, y0 + 5, 'A1'), text(x - 23, y0 - 31, 'A2'));
  if (tag) parts.push(text(x + 8, y0 - 12, tag, 8));
  return parts;
};
// 竖画的线圈方框：top / bottom 是两端印的端子名（空串不印）。
const box = (x, tag, top, bottom) => {
  const y0 = 480;
  const parts = [line(x, 540, x, y0), rect(x - 11.3, y0 - 10.6, 22.6, 10.6), line(x, y0 - 10.6, x, 400), text(x - 45, y0 - 7, tag, 8)];
  if (top) parts.push(text(x + 1.3, y0 + 2, top));
  if (bottom) parts.push(text(x + 1.3, y0 - 17, bottom));
  return parts;
};

test('RC 抑制支路：电阻方框串电容极板认成 rcSnubber；有外框时端子取外框两边，A1/A2 不算它的端子名', async () => {
  const r = await tracePdf(['0.5 w', ...box(150, '5K1', 'A1', 'A2'), ...rc(190, '5R1', {coilLabels: true}), ...rc(330, '5R2', {outline: false})].join('\n'));
  assert.deepEqual(brief(r), [['coil', '5K1', 'A1=A1 A2=A2', false], ['rcSnubber', '5R1', '1=1 2=2', false], ['rcSnubber', '5R2', '1=1 2=2', false]]);
  // 外框上边 y = 595 − 480 = 115，下边 115 + 22.7。
  assert.deepEqual(mine(r).find(d => d.tag === '5R1').ports.map(p => [p.id, +p.x.toFixed(1), +p.y.toFixed(1)]), [['1', 190, 115], ['2', 190, 137.7]]);
  matchSnapshot(SNAP, 'RC 抑制支路', digest(r));
});

test('RC 抑制支路：没有位号（或位号不是 R）时给临时名', async () => {
  const r = await tracePdf(['0.5 w', ...box(150, '5K3', 'A1', 'A2'), ...rc(190, '')].join('\n'));
  assert.deepEqual(brief(r).filter(d => d[0] === 'rcSnubber'), [['rcSnubber', 'RC支路（临时）', '1=1 2=2', true]]);
});

test('分励脱扣器：方框两端印 C1/C2，位号取“断路器位号.YO”，印的 C1/C2 不当位号；只印 C1/C2 时给临时名', async () => {
  const r = await tracePdf(['0.5 w', ...box(150, '7Q3.YO', 'C1', 'C2'), ...box(330, '-7Q4-YO', 'C2', 'C1'), ...box(510, '', 'C1', 'C2')].join('\n'));
  assert.deepEqual(brief(r), [['shuntRelease', '-7Q4-YO', 'C2=C2 C1=C1', false], ['shuntRelease', '7Q3.YO', 'C1=C1 C2=C2', false],
    ['shuntRelease', '分励脱扣（临时）', 'C1=C1 C2=C2', true]]);
  matchSnapshot(SNAP, '分励脱扣器', digest(r));
});

// 电阻方框中间横着两道靠得很近的等长线（极板画在电阻里面，不是串联）。
const barred = (x, tag) => [...box(x, tag, '', ''), line(x - 11.3, 475, x + 11.3, 475), line(x - 11.3, 473.6, x + 11.3, 473.6)];

test('近似反例：没有极板、极板一长一短、两道线画在方框里面、一端印 C1 另一端印 A2、两端印 A1/A2，都不认成 RC 支路或分励脱扣器', async () => {
  const r = await tracePdf(['0.5 w', ...rc(80, '5R6', {plates: [0, 0]}), ...rc(200, '5R7', {plates: [5.6, 4]}), ...barred(320, '5R8'), ...box(460, '7K8', 'C1', 'A2'),
    ...box(620, '7K9', 'A1', 'A2')].join('\n'));
  assert.ok(!r.devices.some(d => /^(?:rcSnubber|shuntRelease)$/.test(d.type)), JSON.stringify(brief(r)));
  assert.deepEqual(brief(r).filter(d => /^7K/.test(d[1])).map(d => d[0] + ' ' + d[1]), ['coil 7K8', 'coil 7K9']);
});
