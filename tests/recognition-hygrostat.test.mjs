// 湿度开关（docs/generic-hygrostat.js）。IEC 60617 把检测开关画成由一个小方框操作的触点，方框里写被测量；湿度写 RH、%RH、
// HUMIDITY、湿度。三端湿度转换开关：公共端 L 在触点轴线上，刀片从 L 斜出；一个输出沿轴线继续（2），另一个从断口里横出一小段
// 再拐成平行于轴线的引线（3）。刀片画在横出那段上，即低于设定值时 L–3 接通，达到设定值时 L–2 接通。两端的湿度常开触点
// 达到设定值闭合；两端的湿度常闭触点没有库类型，保持原读法，但 RH 方框不再当成拉拔操作件。旁边印的设定值（SETTINGS:60%）带过去。
// 近似反例：没写 RH；RH 写在远处；方框里写的是别的字；刀片没碰到横出那段（不知道静止时哪路接通）。
// 位号都是编的，不取自任何实际图纸。PDF 坐标原点在左下角，页高 595；位号字高 8。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tracePdf, text} from './helpers/pdf.mjs';
import {matchSnapshot} from './helpers/snapshot.mjs';

const SNAP = 'recognition-hygrostat';
const line = (x0, y0, x1, y1) => `${x0} ${y0} m ${x1} ${y1} l S`;
const rect = (x, y, w, h) => `${x} ${y} ${w} ${h} re S`;
const mine = r => r.devices.filter(d => d.generic && /^(?:hygro|button|contact|limit|switch)/.test(d.type));
const brief = r => mine(r).map(d => [d.type, d.tag, d.ports.map(p => p.id + '=' + p.label).join(' '), d.actuator || '', d.setpoint ?? ''])
  .sort((a, b) => a[1].localeCompare(b[1]));
const digest = r => mine(r).map(d => ({type: d.type, tag: d.tag, box: d.box, setpoint: d.setpoint, ports: d.ports.map(p => ({id: p.id, label: p.label, x: p.x, y: p.y})),
  evidence: d.evidence.map(e => e.feature)})).sort((a, b) => a.tag.localeCompare(b.tag));

// 竖画的湿度触点，公共端导线从上面下来到 (x, 480)；刀片斜向右下。k 放大整个图形。
// third：'touch' 横出一段、刀片压在上面、再拐下去成第三根引线；'apart' 同样画但横出那段离开刀片；'hook' 只有横出那段、没有引线（两端常闭）；
// 'none' 什么都不画（两端常开）。word 写在左边小方框里，wordDx 把字挪开；setting 印在左边。
const hyg = (x, tag, {k = 1, word = 'RH', wordDx = 0, third = 'touch', setting = 'SETTINGS:60%', labels = ['L', '2', '3']} = {}) => {
  const y0 = 480, f = v => +(v * k).toFixed(2);
  const parts = [line(x, 540, x, y0), line(x, y0, x + f(5), y0 - f(14.2)), line(x, y0 - f(14.2), x, 400),
    rect(x - f(12.9), y0 - f(11.3), f(7.1), f(8.4)), line(x - f(5.8), y0 - f(7.1), x + f(2.5), y0 - f(7.1)), rect(x - f(15.6), y0 - f(18.4), f(33.9), f(22.6)),
    text(x + f(1.3), y0 + 1, labels[0]), text(x - 6, y0 - f(21), labels[1]), text(x - 45, y0 + 6, tag, 8)];
  const s = third === 'apart' ? 8 : 2.7;
  if (third !== 'none') parts.push(line(x + f(s), y0 - f(12.7), x + f(14), y0 - f(12.7)));
  if (third === 'touch' || third === 'apart') parts.push(line(x + f(14), y0 - f(12.7), x + f(14), y0 - f(21.3)), text(x + f(15), y0 - f(23), labels[2]));
  if (word) parts.push(text(x - f(12) + wordDx, y0 - f(8.5), word, 3.9));
  if (setting) parts.push(text(x - 70, y0 - 12, setting, 5));
  return parts;
};

test('三端湿度开关：RH 方框操作、刀片压在横出一段上，认成湿度转换开关 L/2/3，带上原图设定值', async () => {
  const r = await tracePdf(['0.5 w', ...hyg(200, '3B1'), ...hyg(450, '3B2', {k: 1.3, word: '%RH', setting: 'SETTING: 55 %'})].join('\n'));
  assert.deepEqual(brief(r), [['hygrostat3', '3B1', 'L=L 2=2 3=3', '', 60], ['hygrostat3', '3B2', 'L=L 2=2 3=3', '', 55]]);
  // L 在断口上端，2 在轴线下端，3 在横出那段拐弯处（y 向下：115 = 595 − 480）。
  assert.deepEqual(mine(r).find(d => d.tag === '3B1').ports.map(p => [p.id, +p.x.toFixed(1), +p.y.toFixed(1)]), [['L', 200, 115], ['2', 200, 129.2], ['3', 214, 127.7]]);
  matchSnapshot(SNAP, '三端湿度开关', digest(r));
});

test('三端湿度开关：端子印的是别的字时照印的显示，HUMIDITY 也认；没印设定值时用库里的默认值', async () => {
  const r = await tracePdf(['0.5 w', ...hyg(200, '3B3', {word: 'HUMIDITY', wordDx: -22, labels: ['C', '4', '1'], setting: ''})].join('\n'));
  assert.deepEqual(brief(r), [['hygrostat3', '3B3', 'L=C 2=4 3=1', '', '']]);
});

test('两端湿度触点：常开认成湿度开关；常闭没有库类型，保持常闭读法，但 RH 方框不算拉拔操作件', async () => {
  const r = await tracePdf(['0.5 w', ...hyg(200, '3B4', {third: 'none'}), ...hyg(450, '3B5', {third: 'hook'})].join('\n'));
  const got = brief(r);
  assert.deepEqual(got.find(d => d[1] === '3B4'), ['hygrostat', '3B4', '1=L 2=2', '', 60]);
  const nc = mine(r).find(d => d.tag === '3B5');
  assert.ok(/NC$/.test(nc.type) && !nc.actuator && nc.sensing === 'humidity', JSON.stringify(got));
});

test('近似反例：没写 RH、RH 写在远处、方框里是别的字、刀片没碰到横出那段，都不认成湿度转换开关', async () => {
  const r = await tracePdf(['0.5 w', ...hyg(150, '3B6', {word: ''}), ...hyg(330, '3B7', {wordDx: -60}), ...hyg(510, '3B8', {word: 'PS'}),
    ...hyg(690, '3B9', {third: 'apart'})].join('\n'));
  assert.ok(!r.devices.some(d => /^hygrostat/.test(d.type)), JSON.stringify(brief(r)));
  // 没写 RH 的照旧：方框当成拉拔操作件。刀片没碰到横出那段的，不当拉拔，也不硬拆成两端。
  assert.equal(mine(r).find(d => d.tag === '3B6').actuator, 'pull');
  const apart = mine(r).find(d => d.tag === '3B9');
  assert.ok(apart && !apart.actuator && apart.sensing === 'humidity' && apart.ports.length === 2);
});
