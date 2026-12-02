// 识别流程里的小函数：几何抽取、位号拆分。输入是手写数据，不经过 PDF。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {pdfjs} from './helpers/pdf.mjs';
import {extractGeometry} from '../docs/vector-trace.js';
import {identifierTokens, codeKind} from '../docs/label-recognition.js';
import {matchSnapshot} from './helpers/snapshot.mjs';

const OPS = pdfjs.OPS;
const I = [1, 0, 0, 1, 0, 0];
// PDF.js 打包后的路径格式：[绘制方式, [Float32Array(命令…)], 边界]；0=moveTo 1=lineTo 4=closePath
const path = (paint, ...cmds) => [paint, [Float32Array.from(cmds.flat())], null];
const ops = list => ({fnArray: list.map(x => x[0]), argsArray: list.map(x => x[1])});

test('几何抽取：实线进导线段，虚线只留作图元，小实心方块算连接点', () => {
  const g = extractGeometry(ops([
    [OPS.constructPath, path(OPS.stroke, [0, 100, 200], [1, 300, 200])],
    [OPS.setDash, [[3, 3], 0]],
    [OPS.constructPath, path(OPS.stroke, [0, 100, 300], [1, 300, 300])],
    [OPS.setDash, [[], 0]],
    [OPS.constructPath, path(OPS.fill, [0, 199, 199], [1, 201, 199], [1, 201, 201], [1, 199, 201], [4])],
  ]), OPS, I, 400, 400);
  assert.equal(g.segments.length, 1);
  assert.deepEqual([g.segments[0].a, g.segments[0].b], [{x: 100, y: 200}, {x: 300, y: 200}]);
  assert.ok(g.primitives.some(p => p.dashed), '虚线保留在图元里');
  assert.deepEqual(g.dots, [{x: 200, y: 200}]);
});

test('几何抽取：save/transform/restore 正确叠加坐标变换', () => {
  const g = extractGeometry(ops([
    [OPS.save, null],
    [OPS.transform, [2, 0, 0, 2, 10, 20]],
    [OPS.constructPath, path(OPS.stroke, [0, 50, 50], [1, 100, 50])],
    [OPS.restore, null],
    [OPS.constructPath, path(OPS.stroke, [0, 50, 300], [1, 100, 300])],
  ]), OPS, I, 400, 400);
  assert.deepEqual(g.segments.map(s => [s.a.x, s.a.y, s.b.x, s.b.y]), [[110, 120, 210, 120], [50, 300, 100, 300]]);
});

test('几何抽取：页边（图框外侧）和太短的线不算导线；四条边围成的框识别成矩形', () => {
  const g = extractGeometry(ops([
    [OPS.constructPath, path(OPS.stroke, [0, 5, 200], [1, 300, 200])],
    [OPS.constructPath, path(OPS.stroke, [0, 100, 250], [1, 105, 250])],
    ...[[[100, 100], [160, 100]], [[100, 140], [160, 140]], [[100, 100], [100, 140]], [[160, 100], [160, 140]]]
      .map(([a, b]) => [OPS.constructPath, path(OPS.stroke, [0, ...a], [1, ...b])]),
  ]), OPS, I, 400, 400);
  assert.equal(g.rectangles.length, 1);
  assert.deepEqual([g.rectangles[0].x, g.rectangles[0].y, g.rectangles[0].w, g.rectangles[0].h], [100, 100, 60, 40]);
  assert.equal(g.segments.length, 0, '矩形四边算边框，从导线里去掉');
  assert.equal(g.removedBoundaries, 4);
});

test('位号拆分：常见写法', () => {
  const cases = ['-K1', '=A30+NC-K12', '-K1 A1', '-X1:3', '-F1 gG4A', 'KM1/KM2', '－K１', 'A1', '24V', 'Q220A'];
  const out = Object.fromEntries(cases.map(s => [s, identifierTokens(s).map(t => `${t.code}|${t.role}|${t.kind}`)]));
  assert.deepEqual(out['-K1'], ['-K1|device|K']);
  assert.deepEqual(out['-K1 A1'], ['-K1|device|K', 'A1|terminal|terminal']);
  assert.deepEqual(out['KM1/KM2'], ['KM1|device|K', 'KM2|device|K']);
  assert.deepEqual(out['－K１'], ['-K1|device|K'], '全角字符归一化');
  assert.deepEqual(out['24V'], [], '电压不是位号');
  matchSnapshot('recognition-units', '位号拆分', out);
});

test('位号类别：codeKind 与 identifierTokens 对全角写法不一致（快照，疑似问题）', () => {
  // identifierTokens 会先做 NFKC 归一化，codeKind 不做：同一个「－K１」一个说 K，一个说 other。
  assert.equal(codeKind('-K1'), 'K');
  assert.equal(identifierTokens('－K１')[0].kind, 'K');
  matchSnapshot('recognition-units', 'codeKind 全角', codeKind('－K１'));
});
