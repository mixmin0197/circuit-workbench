// 识别回归：手写几页小矢量 PDF，用仓库自带的 PDF.js 读出几何和文字，走网页同一条 tracePage 流程。
// 断言写明“应该识别出什么”，快照锁住其余细节（坐标、证据、候选），以后改识别器时会显示差异。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tracePdf, text, traceDigest} from './helpers/pdf.mjs';
import {matchSnapshot} from './helpers/snapshot.mjs';

const SNAP = 'recognition-pdf';

// +24V / 0V 两根母线之间一条控制支路：-K2 触点 → -K1 线圈；旁边一条 -H1 指示灯支路。
// PDF 坐标原点在左下角，识别结果的坐标原点在左上角（y 翻转）。
const rung = contact => [
  '0.5 w',
  '200 450 m 600 450 l S', '200 150 m 600 150 l S',
  '300 450 m 300 360 l S', '300 335 m 300 270 l S', '300 250 m 300 150 l S',
  ...contact,
  '290 250 m 310 250 l 310 270 l 290 270 l h S',
  text(270, 258, '-K1'), text(312, 272, 'A1'), text(312, 244, 'A2'),
  text(205, 455, '+24V'), text(205, 140, '0V'),
  '450 450 m 450 300 l S', '450 280 m 450 150 l S', '445 300 m 455 300 l 455 280 l 445 280 l h S',
  text(460, 288, '-H1'), text(458, 302, 'X1'), text(458, 274, 'X2'),
].join('\n');
const NO = ['300 360 m 292 337 l S', text(303, 362, '13'), text(303, 330, '14'), text(270, 345, '-K2')];
const NC = ['300 335 m 308 360 l S', '300 360 m 310 360 l S', text(303, 362, '21'), text(303, 330, '22'), text(270, 345, '-K2')];

const brief = r => r.devices.map(d => [d.type, d.tag, (d.ports || []).map(p => p.label).join('/')]);
const portOf = (r, tag, label) => {
  const d = r.devices.find(x => x.tag === tag), p = d?.ports.find(x => x.label === label);
  return d && p && {deviceId: d.id, port: p.id};
};

test('控制支路：认出常开触点、线圈、指示灯，以及端子号', async () => {
  const r = await tracePdf(rung(NO));
  assert.deepEqual(brief(r), [['contactNO', '-K2', '13/14'], ['coil', '-K1', 'A1/A2'], ['lamp', '-H1', 'X1/X2']]);
  assert.ok(r.devices.every(d => d.generic), '都应由通用规则识别（不依赖专项识别器）');
  matchSnapshot(SNAP, '控制支路 常开', traceDigest(r));
});

test('控制支路：触点 14 和线圈 A1 之间生成一条待核对的连接', async () => {
  const r = await tracePdf(rung(NO));
  const circuit = r.pageCircuit || r.partialCircuit;
  assert.ok(circuit, '应生成本页连接草稿');
  const from = portOf(r, '-K2', '14'), to = portOf(r, '-K1', 'A1');
  const hit = circuit.connections.find(c =>
    (c.from.deviceId === from.deviceId && c.from.port === from.port && c.to.deviceId === to.deviceId && c.to.port === to.port) ||
    (c.to.deviceId === from.deviceId && c.to.port === from.port && c.from.deviceId === to.deviceId && c.from.port === to.port));
  assert.ok(hit, '缺少 -K2:14 → -K1:A1');
  assert.equal(hit.confirmed, false, '识别结果一律待人工确认');
});

test('控制支路：常闭触点（刀片越过导线并带止挡）认成 contactNC', async () => {
  const r = await tracePdf(rung(NC));
  assert.deepEqual(brief(r).slice(0, 2), [['contactNC', '-K2', '21/22'], ['coil', '-K1', 'A1/A2']]);
  matchSnapshot(SNAP, '控制支路 常闭', traceDigest(r));
});

test('导线交叉：无连接点保持分离，有实心点合并，T 形接入合并并标记待核对', async () => {
  const base = ['0.5 w', '200 400 m 600 400 l S', '400 500 m 400 200 l S'];
  let r = await tracePdf(base.join('\n'));
  assert.equal(r.nets.length, 2);
  assert.equal(r.crossings.length, 1);
  r = await tracePdf([...base, '399 399 m 401 399 l 401 401 l 399 401 l h f'].join('\n'));
  assert.equal(r.nets.length, 1);
  assert.equal(r.joins.length, 1);
  r = await tracePdf([...base, '300 400 m 300 250 l S'].join('\n'));
  assert.equal(r.nets.length, 2, 'T 形接入并到横线上，竖线交叉仍分离');
  assert.ok(r.joins.some(j => j.review));
  matchSnapshot(SNAP, 'T 形接入', {nets: r.nets.length, joins: r.joins, crossings: r.crossings});
});

test('只有图框、标题栏和虚线的页面：不生成导线和元件', async () => {
  const r = await tracePdf(['1 w', '30 30 m 812 30 l 812 565 l 30 565 l h S', '30 80 m 812 80 l S',
    '[3 3] 0 d 100 300 m 700 300 l S', '[] 0 d', text(40, 50, 'Title: test'), text(600, 50, 'Sheet 1/1')].join('\n'));
  assert.equal(r.segments.length, 0);
  assert.equal(r.devices.length, 0);
  matchSnapshot(SNAP, '空图框', traceDigest(r));
});
