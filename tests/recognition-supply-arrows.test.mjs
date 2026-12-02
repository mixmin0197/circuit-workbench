// 跨页来线的电源：带 /图号-列号 引用的跨页箭头，箭头尖抵住导线（来线），旁边印着电位名。
// 同一组并排的来线按电位名认成本页的理想电源接口：L1/L2/L3（可带 N）为三相，单相加 N 为单相交流，
// 一正一负（24V/0V、L+/M、L8/M1）为直流。整份文档里两页的箭头互相引用、电位名相同才接线。
// 写成 名字-24V / 名字-0V 的成对标签另有专用识别器（不看箭头），这里的电位名用下划线，只测通用规则。
// 位号、电位名、图号都是编的，不取自任何实际图纸。PDF 坐标原点在左下角。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tracePdf, text} from './helpers/pdf.mjs';
import {matchSnapshot} from './helpers/snapshot.mjs';
import {pageRecord, documentAudit} from '../docs/document-network.js';

const SNAP = 'recognition-supply-arrows';
const supplies = r => r.devices.filter(d => d.generic && d.evidence?.[0]?.feature === 'generic_supply_arrows');
const brief = r => supplies(r).map(d => [d.type, d.ports.map(p => p.id + '=' + p.label).join(' '), (d.hiddenPorts || []).join(',')])
  .sort((a, b) => a[1].localeCompare(b[1]));
const digest = r => supplies(r).map(d => ({type: d.type, tag: d.tag, box: d.box, ports: d.ports, hiddenPorts: d.hiddenPorts, state: d.state, boundary: d.boundary, evidence: d.evidence}));
const WHOLE = {trace: {whole: true}};

// 来线：箭头尖朝右抵住导线，引用号在箭头左边，电位名印在导线上方。
const incoming = (x, y, name, ref) => [`${x} ${y - 2.9} m ${x} ${y + 2.9} l ${x + 7.1} ${y} l h f`, `${x + 7.1} ${y} m 420 ${y} l S`,
  text(x - 24, y - 2, ref), text(x + 9, y + 2, name, 9)];
// 去线：导线止于箭头底边，箭头尖朝外。
const outgoing = (x, y, name, ref) => [`${x - 300} ${y} m ${x} ${y} l S`, `${x} ${y - 2.9} m ${x} ${y + 2.9} l ${x + 7.1} ${y} l h f`,
  text(x + 10, y - 2, ref), text(x - 40, y + 2, name, 9)];
const stack = (fn, x, y0, names, ref, pitch = 14) => names.flatMap((n, i) => fn(x, y0 - pitch * i, n, ref));

test('来线电源：三相加 N、单相加 N、24V/0V、L+/M 各认成对应的电源接口', async () => {
  const r = await tracePdf(['0.5 w',
    ...stack(incoming, 60, 520, ['690V-L1-1', '690V-L2-1', '690V-L3-1', '690V-N-1'], '/03-2'),
    ...stack(incoming, 60, 420, ['AUX-L', 'AUX-N'], '/03-4'),
    ...stack(incoming, 60, 340, ['PUMP_24V', 'PUMP_0V'], '/04-1', 20),
    ...stack(incoming, 60, 260, ['L+', 'M'], '/04-2', 20)].join('\n'), WHOLE);
  assert.deepEqual(brief(r), [
    ['threephase', 'L1=690V-L1-1 L2=690V-L2-1 L3=690V-L3-1 N=690V-N-1', ''],
    ['ac', 'P=AUX-L N=AUX-N', ''],
    ['dc', 'P=L+ N=M', ''],
    ['dc', 'P=PUMP_24V N=PUMP_0V', ''],
  ].sort((a, b) => a[1].localeCompare(b[1])));
  // 电源端口就落在箭头尖上，同一点不再另有跨页端子。
  assert.equal(r.devices.filter(d => d.type === 'pageBoundary').length, 0);
  matchSnapshot(SNAP, '来线电源', digest(r));
});

test('裸 L 号看搭档：L1/L2/L3 是三相，L7 配 M2 是控制直流；没有 N 的三相把 N 端隐藏', async () => {
  const r = await tracePdf(['0.5 w', ...stack(incoming, 60, 520, ['L1', 'L2', 'L3'], '/05-1'), ...stack(incoming, 60, 400, ['L7', 'M2'], '/05-3', 20)].join('\n'), WHOLE);
  assert.deepEqual(brief(r), [['threephase', 'L1=L1 L2=L2 L3=L3', 'N'], ['dc', 'P=L7 N=M2', '']].sort((a, b) => a[1].localeCompare(b[1])));
});

test('近似反例：去线、两个正极、前缀不同、离得太远、没有箭头的标签，都不认成电源', async () => {
  // 去线：同样的电位名，但导线止于箭头底边，是往别页送电。
  assert.deepEqual(brief(await tracePdf(['0.5 w', ...stack(outgoing, 700, 400, ['PUMP_24V', 'PUMP_0V'], '/06-1', 20)].join('\n'), WHOLE)), []);
  // 两个正极配一个负极，不知道哪一对是一路电源。
  assert.deepEqual(brief(await tracePdf(['0.5 w', ...stack(incoming, 60, 400, ['L5', 'L6', 'M2'], '/06-2', 20)].join('\n'), WHOLE)), []);
  // 前缀不同：PUMP_24V 和 FAN_0V 不是同一路。
  assert.deepEqual(brief(await tracePdf(['0.5 w', ...stack(incoming, 60, 400, ['PUMP_24V', 'FAN_0V'], '/06-3', 20)].join('\n'), WHOLE)), []);
  // 一正一负隔得太远（相隔二十多个字高），不是并排的一组。
  assert.deepEqual(brief(await tracePdf(['0.5 w', ...incoming(60, 500, 'PUMP_24V', '/06-4'), ...incoming(60, 300, 'PUMP_0V', '/06-4')].join('\n'), WHOLE)), []);
  // 只有导线和电位名，没有箭头和引用号：同名标签不当跨页来线。
  const bare = ['0.5 w', '67 400 m 420 400 l S', text(69, 402, 'PUMP_24V', 9), '67 380 m 420 380 l S', text(69, 382, 'PUMP_0V', 9)].join('\n');
  assert.deepEqual(brief(await tracePdf(bare, WHOLE)), []);
});

// 两页：图号 03 的页把 PUMP_24V / PUMP_0V 送往图号 05，图号 05 的页从图号 03 接来。图号印在右下角图框里，引用号里的图号要和它一字不差。
const sheet = (no, body) => ['0.5 w', ...body, text(790, 30, no, 10)].join('\n');
const record = async (content, page) => pageRecord(await tracePdf(content, WHOLE), page, 'test.pdf', {whole: true});

test('整份文档：两页箭头互相引用、电位名相同，才把对方页的去线接到本页电源端口上', async () => {
  const from = await record(sheet('03', stack(outgoing, 700, 400, ['PUMP_24V', 'PUMP_0V'], '/05-1', 20)), 1);
  const to = await record(sheet('05', stack(incoming, 60, 400, ['PUMP_24V', 'PUMP_0V'], '/03-8', 20)), 2);
  const source = to.project.components.find(c => c.type === 'dc');
  assert.ok(source, '图号 05 的来线应认成直流电源接口');
  const links = documentAudit([from, to]).links.map(l => [l.signal, [l.from, l.to].find(e => e.component === source.id)?.port || '']).sort();
  assert.deepEqual(links, [['PUMP_0V', 'N'], ['PUMP_24V', 'P']]);
  // 引用号指向别的图号（这里指向不存在的图号 07）时不接，同名也不接。
  const stray = await record(sheet('05', stack(incoming, 60, 400, ['PUMP_24V', 'PUMP_0V'], '/09-6', 20)), 2);
  assert.deepEqual(documentAudit([from, stray]).links, []);
  // 图号对得上，但电位名不同（FAN_24V / FAN_0V），也不接。
  const other = await record(sheet('05', stack(incoming, 60, 400, ['FAN_24V', 'FAN_0V'], '/03-8', 20)), 2);
  assert.deepEqual(documentAudit([from, other]).links, []);
});
