// 两类“开关画对了、类型认错了”的修正：
// 1. 专用识别器按印刷端子 3/4 认出的手动触点（switch34），刀片上挂着推动操作件时应是自复位按钮；
//    旋转等保持型图形、没有图形时保持 switch34 不变。
// 2. 只按位号 S 认成按钮、没有执行机构图形的触点，回路旁注（列标题）写着液位/压力/流量/温度时是现场开关；
//    旁注说的是手动操作（复位、测试、启动等）时不改。
// 图形都是手写的最小复现，不取自任何实际图纸。PDF 坐标原点在左下角；文字高 6，即 H≈6。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tracePdf, text} from './helpers/pdf.mjs';
import {matchSnapshot} from './helpers/snapshot.mjs';

const SNAP = 'recognition-field-switches';
const brief = r => r.devices.filter(d => /switch|button|limit|thermostat/.test(d.type))
  .map(d => [d.type, d.tag, d.ports.map(p => p.id + '=' + p.label).join(' '), d.actuator || '']);
const digest = r => r.devices.map(d => ({type: d.type, tag: d.tag, actuator: d.actuator, ports: d.ports.map(p => ({id: p.id, label: p.label})), evidence: d.evidence}));

// 端子号 3/4 印在导线右侧、位号形如 12S3 的竖向常开触点：短引线、斜刀片、上下长导线。
const contact34 = (x, tag, glyph = () => []) => [
  `${x + 0.2} 450 m ${x + 0.2} 380 l S`, `${x} 380 m ${x} 373 l S`,
  `${x} 359 m ${x - 5} 372.2 l S`,
  `${x} 359 m ${x} 352 l S`, `${x + 0.2} 352 m ${x + 0.2} 150 l S`,
  text(x + 1.5, 380, '3'), text(x + 1.5, 348, '4'), text(x - 38, 375, tag), ...glyph(x)];
// 刀片中部引出的实线联动杆，末端操作件在左侧。
const link = x => `${x - 2.8} 365.6 m ${x - 14} 365.6 l S`;
const PUSH = x => [link(x), `${x - 14} 360 m ${x - 14} 371.2 l S`, `${x - 14} 371.2 m ${x - 11.2} 371.2 l S`, `${x - 14} 360 m ${x - 11.2} 360 l S`];
const TURN = x => [link(x), `${x - 14} 365.6 m ${x - 14} 370.6 l S`, `${x - 17} 365.6 m ${x - 17} 360.6 l S`, `${x - 14} 365.6 m ${x - 17} 365.6 l S`];

test('3/4 手动触点：画推动操作件的改认自复位按钮，端子号仍印 3/4；旋转和无图形的保持 switch34', async () => {
  const r = await tracePdf(['0.5 w', ...contact34(300, '12S3', PUSH), ...contact34(420, '12S1', TURN), ...contact34(540, '12S7')].join('\n'));
  assert.deepEqual(brief(r).sort((a, b) => a[1].localeCompare(b[1])), [
    ['switch34', '12S1', '3=3 4=4', 'turn'],
    ['buttonNO', '12S3', '13=3 14=4', 'push'],
    ['switch34', '12S7', '3=3 4=4', ''],
  ]);
  matchSnapshot(SNAP, '3/4 推动按钮', digest(r).filter(d => d.tag === '12S3'));
});

// 位号 -S2、只画了常开刀片的触点（没有执行机构图形），列标题文字放在触点下方约 8H 处。
const page = caption => ['0.5 w', '200 450 m 600 450 l S', '200 150 m 600 150 l S', text(205, 455, '+24V'), text(205, 140, '0V'),
  '300 450 m 300 360 l S', '300 335 m 300 150 l S', '300 360 m 292 337 l S', text(303, 362, '1'), text(303, 330, '2'), text(286, 345, '-S2'),
  ...(caption ? [text(262, 298, caption, 10)] : [])].join('\n');

test('回路旁注：LEVEL / PRESSURE / TEMP 把没有执行机构图形的“按钮”改认现场开关', async () => {
  const r = await tracePdf(page('LOW OIL LEVEL'));
  assert.deepEqual(brief(r), [['limitNO', '-S2', '13=1 14=2', '']]);
  assert.equal(r.devices[0].sensing, 'level');
  matchSnapshot(SNAP, '液位旁注', digest(r));
  assert.deepEqual(brief(await tracePdf(page('HIGH PRESSURE'))), [['limitNO', '-S2', '13=1 14=2', '']]);
  assert.deepEqual(brief(await tracePdf(page('OIL TEMP HIGH'))), [['thermostatNO', '-S2', '1=1 2=2', '']]);
});

test('近似反例：旁注是手动操作、没有旁注、旁注不在这一列，都仍是按钮', async () => {
  assert.deepEqual(brief(await tracePdf(page('LEVEL ALARM RESET'))), [['buttonNO', '-S2', '13=1 14=2', '']]);
  assert.deepEqual(brief(await tracePdf(page(''))), [['buttonNO', '-S2', '13=1 14=2', '']]);
  const elsewhere = page('').replace(/\n?$/, '\n' + text(420, 298, 'LOW OIL LEVEL', 10));
  assert.deepEqual(brief(await tracePdf(elsewhere)), [['buttonNO', '-S2', '13=1 14=2', '']]);
});
