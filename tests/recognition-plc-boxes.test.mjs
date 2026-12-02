// “方框加引线”的通用接口识别：PLC 输入/输出通道、单针信号接口、多针通道、现场设备边界。
// 方框是普通矩形，引线止于边框并向外延伸；方框里印的通道名决定类型，没有通道名时按引线数取接口类型。
// 位号、通道名、说明文字都是编的，不取自任何实际图纸。PDF 坐标原点在左下角；文字高 6，即 H≈6。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tracePdf, text} from './helpers/pdf.mjs';
import {matchSnapshot} from './helpers/snapshot.mjs';

const SNAP = 'recognition-plc-boxes';
const boxes = r => r.devices.filter(d => d.generic && /generic_box_leads/.test(d.evidence?.[0]?.feature || ''));
const brief = r => boxes(r).map(d => [d.type, d.tag, d.ports.map(p => p.id + '=' + p.label).join(' '), (d.hiddenPorts || []).join(',')])
  .sort((a, b) => a[1].localeCompare(b[1]) || a[2].localeCompare(b[2]));
const digest = r => boxes(r).map(d => ({type: d.type, tag: d.tag, channel: d.channel, module: d.module, pin: d.pin, box: d.box,
  ports: d.ports.map(p => ({id: p.id, label: p.label, x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10})), hiddenPorts: d.hiddenPorts, evidence: d.evidence}));

// 通道方框：85×78，上方一条表头分隔线，左上角外侧印模块位号，底边内侧印针脚号，引线从底边中部往下。
const channelBox = (x, module, channel, pin, note) => [
  `${x} 300 85 78 re S`, `${x} 356 m ${x + 85} 356 l S`,
  text(x - 22, 380, module), text(x + 5, 364, channel), text(x + 8, 330, note), text(x + 40, 303, pin),
  `${x + 42.5} 300 m ${x + 42.5} 200 l S`];

test('PLC 通道：I/Q 地址名认成 plcDI / plcDO，模块位号加通道名作位号，针脚号作端口标注', async () => {
  const r = await tracePdf(['0.5 w', ...channelBox(100, '-KF2', 'I0.3', '21', 'TANK LEVEL LOW'), ...channelBox(240, '-KF2', 'Q1.2', '34', 'PUMP ON'),
    ...channelBox(380, '-KF2', '%I4.7', '9', 'DOOR OPEN'), ...channelBox(520, '-KF5', 'AI3', '12', 'FLOW')].join('\n'));
  assert.deepEqual(brief(r), [
    ['plcDI', '-KF2.%I4.7', 'I=9', 'M'],
    ['plcDI', '-KF2.I0.3', 'I=21', 'M'],
    ['plcDO', '-KF2.Q1.2', 'Q=34', 'P,M'],
    ['signalInterface1', '-KF5.AI3', '1=12', ''],
  ]);
  matchSnapshot(SNAP, 'PLC 通道', digest(r));
});

// 五针通道：底边五根引线，针脚号 1..5 印在引线旁；第 4 针只画实心端点，第 5 针只印了针脚号、没画引线。
const fivePin = (dot = true, printed = true) => ['0.5 w', '200 300 150 70 re S', text(205, 375, '-KF8'), text(260, 350, 'CH2'),
  ...[1, 2, 3].map(k => `${200 + 25 * k} 300 m ${200 + 25 * k} 200 l S`),
  ...(dot ? ['298.5 298.5 3 3 re f', '300 298 m 300 200 l S'] : ['300 300 m 300 200 l S']),
  ...(printed ? [] : ['325 300 m 325 200 l S']),
  ...[1, 2, 3, 4, 5].map(k => text(202 + 25 * k, 303, String(k)))].join('\n');

test('多针通道：五根引线（含只画端点、只印针脚号的针）加通道名认成 signalChannel5，端口号取针脚号', async () => {
  const r = await tracePdf(fivePin());
  assert.deepEqual(brief(r), [['signalChannel5', '-KF8.CH2', '1=1 2=2 3=3 4=4 5=5', '']]);
  matchSnapshot(SNAP, '五针通道', digest(r));
});

// 现场设备边界：没有通道名、没有位号的方框，三根引线从左边伸出，旁边印 +、-、PE。
const field = (extra = []) => ['0.5 w', '300 250 90 90 re S', text(320, 300, 'LEVEL SENSOR'),
  ...[320, 295, 270].map(y => `300 ${y} m 180 ${y} l S`), text(290, 323, '+'), text(290, 298, '-'), text(284, 273, 'PE'), ...extra].join('\n');

test('现场设备方框：三根引线、没有通道名和位号时认成 fieldSignal3，位号标成临时，待核对', async () => {
  const r = await tracePdf(field());
  assert.deepEqual(brief(r), [['fieldSignal3', '方框接口（临时）', '1=+ 2=- 3=PE', '']]);
  assert.equal(boxes(r)[0].temporaryTag, true);
  matchSnapshot(SNAP, '现场设备方框', digest(r));
});

// 虚线芯线：电缆芯线画成一段段等间距的短划，最后一段可能停在离边框一个间隙处。
const dashedCores = ['0.5 w', '200 300 120 60 re S', text(205, 365, '-WD4'), text(220, 330, 'ANEMOMETER'),
  ...[220, 245, 270, 295].flatMap((x, k) => Array.from({length: 8}, (_, i) => `${x} ${296 - 12 * i} m ${x} ${290 - 12 * i} l S`).concat(text(x + 2, 303, String(k + 1))))].join('\n');

test('虚线芯线：四根虚线引线也是引线，认成 fieldDevice10，多出的端口隐藏', async () => {
  const r = await tracePdf(dashedCores);
  assert.deepEqual(brief(r), [['fieldDevice10', '-WD4', '1=1 2=2 3=3 4=4', '5,6,7,8,9,10']]);
});

test('近似反例：线圈方框、内有元件、引线短桩、被导线穿过、表格、两个通道名，都不认成接口方框', async () => {
  // 线圈：上下各一根引线落在同一条竖线上，是两端元件。
  const coil = ['0.5 w', '300 450 m 300 330 l S', '285 300 30 30 re S', '300 300 m 300 180 l S', text(320, 312, '-QA3')].join('\n');
  assert.deepEqual(brief(await tracePdf(coil)), []);
  // 方框里画了电阻栅（锯齿线），是加热器之类的元件，不是接口。
  assert.deepEqual(brief(await tracePdf(field(['320 260 m 330 280 l 340 260 l 350 280 l 360 260 l S']))), []);
  // 引线只是一小截，末端只碰到不到一个字高的小划线（刹车机构之类的装饰）。
  const stub = ['0.5 w', '300 250 90 90 re S', '300 295 m 285 295 l S', '285 295 m 282 298 l S', '285 295 m 282 292 l S', text(310, 345, '-MB1')].join('\n');
  assert.deepEqual(brief(await tracePdf(stub)), []);
  // 一根导线从方框中间直接穿过。
  assert.deepEqual(brief(await tracePdf(field(['345 400 m 345 150 l S']))), []);
  // 表格：一格挨一格，格线都落在别的格子边上。
  const table = ['0.5 w', ...[0, 1, 2].flatMap(i => [0, 1].map(j => `${200 + 80 * i} ${300 + 30 * j} 80 30 re S`)), text(210, 310, 'DI1'), text(290, 310, 'DO2')].join('\n');
  assert.deepEqual(brief(await tracePdf(table)), []);
  // 一根引线但方框里印着两个不同的通道名，不知道是哪个，不当 PLC 通道。
  const two = channelBox(300, '-KF2', 'I0.3', '21', 'Q0.4').join('\n');
  const t = brief(await tracePdf('0.5 w\n' + two));
  assert.ok(t.every(([type]) => !/^plc/.test(type)), JSON.stringify(t));
});
