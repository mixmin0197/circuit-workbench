// 保护器件（Q/F 位号）旁边两类“画对了、认错了”的修正：
// 1. 转换辅助触点（公共端 11、常闭 12、常开 14，或 21/22/24）：通用规则以前只认出轴线上的两端，当成常开，
//    把偏在一边的常闭支路丢掉。现在印着第三个端子号、并且那里真有一段引线时，认成三端转换触点。
// 2. 断路器脱扣器方框（导线伸进框里，框内画热/磁脱扣的台阶和半圆）：以前旁边的附件型号文字被当成位号，
//    方框被认成线圈。现在框内有图形、导线伸进框里的方框不再当线圈，并回上方断路器；空方框照旧是线圈。
// 图形都是手写的最小复现，不取自任何实际图纸。PDF 坐标原点在左下角；文字高 6，即 H≈6。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tracePdf, text} from './helpers/pdf.mjs';
import {matchSnapshot} from './helpers/snapshot.mjs';

const SNAP = 'recognition-protective-aux';
const brief = (r, re) => r.devices.filter(d => re.test(d.type)).map(d => [d.type, d.tag, d.ports.map(p => p.id + '=' + p.label).join(' ')])
  .sort((a, b) => a[1].localeCompare(b[1]));
const digest = d => ({type: d.type, tag: d.tag, box: d.box, ports: d.ports.map(p => ({id: p.id, label: p.label, x: p.x, y: p.y})), evidence: d.evidence});
const wiredPorts = (r, d) => new Set(((r.pageCircuit || r.partialCircuit)?.connections || []).flatMap(c => [c.from, c.to]).filter(e => e?.deviceId === d.id).map(e => e.port));

// 竖向转换触点：公共端在下，刀片从公共端斜向上；常开端在轴线上方，常闭端在左侧，横向搭边伸到刀片上方，常闭引线另走一路。
const changeover = (x, tag, [c, nc, no], {ncLabel = true} = {}) => [
  `${x} 150 m ${x} 300 l S`, `${x} 300 m ${x - 6} 318 l S`, `${x} 320 m ${x} 450 l S`,
  `${x - 3} 320 m ${x - 16} 320 l S`, `${x - 16} 320 m ${x - 16} 400 l S`, `${x - 16} 400 m ${x - 60} 400 l S`,
  text(x + 2, 294, c), text(x + 2, 322, no), ...(ncLabel ? [text(x - 24, 322, nc)] : []), text(x - 42, 305, tag)];

test('断路器转换辅助触点：11/12/14、21/22/24 认成三端转换触点，常闭端接上偏置引线', async () => {
  const r = await tracePdf(['0.5 w', ...changeover(300, '3Q5', ['11', '12', '14']), ...changeover(500, '-F7', ['21', '22', '24'])].join('\n'));
  assert.deepEqual(brief(r, /breakerAux|changeover/i), [
    ['breakerAuxChangeover2', '-F7', '21=21 22=22 24=24'],
    ['breakerAuxChangeover', '3Q5', '11=11 12=12 14=14'],
  ]);
  const aux = r.devices.find(d => d.tag === '3Q5');
  assert.deepEqual([...wiredPorts(r, aux)].sort(), ['11', '12', '14']);
  assert.equal(aux.ports.find(p => p.id === '12').x, 284);  // 常闭端在偏置引线上，不在主轴线上
  matchSnapshot(SNAP, '转换辅助触点', r.devices.map(digest));
});

test('近似反例：没印 12、印的是 13/14、K 位号，都按原来的规则', async () => {
  const r = await tracePdf(['0.5 w', ...changeover(300, '4Q2', ['11', '12', '14'], {ncLabel: false}), ...changeover(500, '4Q4', ['13', '12', '14']),
    ...changeover(700, '4K1', ['11', '12', '14'])].join('\n'));
  assert.deepEqual(brief(r, /breakerAux|changeover|contact/i), [
    ['changeover', '4K1', '11=11 12=12 14=14'],
    ['breakerAuxNO', '4Q2', '13=14 14=11'],
    ['breakerAuxNO', '4Q4', '13=13 14=14'],
  ]);
});

// 竖向断路器：上端 1、刀片，下面是脱扣器方框（上半磁脱扣台阶、下半热脱扣半圆），虚线联动到刀片，左边印附件型号。
const half = (x, y0, y1, r) => Array.from({length: 9}, (_, i) => { const t = Math.PI * i / 8;
  return `${(x - r * Math.sin(t)).toFixed(2)} ${((y0 + y1) / 2 + r * Math.cos(t)).toFixed(2)} ${i ? 'l' : 'm'}`; }).join(' ') + ' S';
const breaker = (x, tag, notes, {inner = true} = {}) => [
  `${x} 450 m ${x} 380 l S`, `${x} 360 m ${x - 6} 378 l S`, inner ? `${x} 360 m ${x} 349.5 l S` : `${x} 360 m ${x} 352 l S`,
  `${x - 7} 352 m ${x + 7} 352 l S`, `${x - 7} 322 m ${x + 7} 322 l S`, `${x - 7} 322 m ${x - 7} 352 l S`, `${x + 7} 322 m ${x + 7} 352 l S`,
  ...(inner ? [`${x} 349.5 m ${x - 4} 349.5 l S`, `${x - 4} 349.5 m ${x - 4} 340 l S`, `${x - 4} 340 m ${x} 340 l S`, `${x} 340 m ${x} 337 l S`,
    `${x - 7} 337 m ${x + 7} 337 l S`, half(x, 337, 322, 6)] : []),
  `${x} 322 m ${x} 150 l S`,
  '[3 2] 0 d', `${x - 7} 345 m ${x - 30} 345 l S`, `${x - 7} 329 m ${x - 30} 329 l S`, `${x - 30} 329 m ${x - 30} 369 l S`, `${x - 30} 369 m ${x - 4} 369 l S`, '[] 0 d',
  text(x + 2, 382, '1'), text(x + 2, 316, '2'), text(x - 40, 392, tag), ...notes.map((t, i) => text(x - 46, 352 - 8 * i, t))];

test('断路器脱扣器方框：旁边的附件型号不当位号，方框不认成线圈，断路器下端子落到方框下沿', async () => {
  const r = await tracePdf(['0.5 w', ...breaker(300, '2F1', ['XYZ-C20', 'XYZ-OF'])].join('\n'));
  assert.deepEqual(brief(r, /coil/i), []);
  assert.deepEqual(brief(r, /breaker/i), [['thermalBreaker1', '2F1', '1=1 2=2']]);
  const b = r.devices.find(d => d.tag === '2F1');
  assert.deepEqual(b.ports.map(p => [p.id, p.x, p.y]), [['1', 300, 215], ['2', 300, 273]]);  // 页面坐标向下：273 = 595 − 322
  matchSnapshot(SNAP, '脱扣器方框', r.devices.map(digest));
});

// 普通线圈：两端导线停在方框边上。inside 为 'slash' 时框内加一道斜线（导线仍不伸进框里）。
const coil = (x, name, inside = '') => [`${x} 450 m ${x} 352 l S`, `${x} 322 m ${x} 150 l S`,
  `${x - 7} 352 m ${x + 7} 352 l S`, `${x - 7} 322 m ${x + 7} 322 l S`, `${x - 7} 322 m ${x - 7} 352 l S`, `${x + 7} 322 m ${x + 7} 352 l S`,
  ...(inside === 'slash' ? [`${x - 5} 325 m ${x + 5} 349 l S`] : []), text(x - 46, 340, name)];

test('近似反例：空方框配型号式名字、框内有图形但导线不伸进框里，都仍是线圈', async () => {
  const r = await tracePdf(['0.5 w', ...breaker(300, '2F3', ['XYZ-OF'], {inner: false}), ...coil(500, 'PUMP-ON'), ...coil(700, 'FAN-ON', 'slash')].join('\n'));
  assert.deepEqual(brief(r, /coil/i), [['coil', 'FAN-ON', 'A1=A1 A2=A2'], ['coil', 'PUMP-ON', 'A1=A1 A2=A2'], ['coil', 'XYZ-OF', 'A1=A1 A2=2']]);
});
