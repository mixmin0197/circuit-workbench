// 极简快照：第一次运行（或 UPDATE_SNAPSHOTS=1）写入 tests/__snapshots__/<文件>.json，之后逐项比对。
// 快照记录的是“现在的行为”，不等于“正确的行为”；改动识别器后出现差异，要对照原图判断是改好了还是改坏了。
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '__snapshots__');
const update = process.env.UPDATE_SNAPSHOTS === '1';
const stores = new Map();

function round(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v * 1000) / 1000 : String(v);
  if (Array.isArray(v)) return v.map(round);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined && typeof x !== 'function').map(([k, x]) => [k, round(x)]));
  return v;
}

function store(file) {
  if (!stores.has(file)) {
    const p = path.join(dir, file + '.json');
    const data = fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : {};
    const s = {p, data, dirty: false};
    stores.set(file, s);
    process.on('exit', () => {
      if (!s.dirty) return;
      fs.mkdirSync(dir, {recursive: true});
      const sorted = Object.fromEntries(Object.keys(s.data).sort().map(k => [k, s.data[k]]));
      fs.writeFileSync(p, JSON.stringify(sorted, null, 1) + '\n');
    });
  }
  return stores.get(file);
}

export function matchSnapshot(file, name, value) {
  const s = store(file), actual = round(JSON.parse(JSON.stringify(value)));
  if (!(name in s.data) && process.env.CI && !update) assert.fail(`缺少快照「${name}」：先在本地运行 npm run test:update`);
  if (update || !(name in s.data)) {
    s.data[name] = actual;
    s.dirty = true;
    return;
  }
  assert.deepStrictEqual(actual, s.data[name], `快照「${name}」变了。确认新结果正确后运行 npm run test:update 更新。`);
}
