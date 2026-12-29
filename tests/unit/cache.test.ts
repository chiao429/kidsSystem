import assert from 'node:assert/strict';
import { afterEach, beforeEach, mock, test } from 'node:test';
import { cached, invalidate } from '../../packages/sheets-core/src/cache';

let n = 0;
let key = '';
beforeEach(() => {
  key = `test:${++n}`;
  mock.timers.enable({ apis: ['Date'], now: 1_000_000 });
});
afterEach(() => mock.timers.reset());

/** 每次載入回傳遞增的版本，用來分辨讀到的是快取還是重新載入 */
function source() {
  let version = 0;
  return { load: async () => ++version, count: () => version };
}

test('有效時間內共用快取，過期後重新載入', async () => {
  const s = source();
  assert.equal(await cached(key, 2_000, s.load), 1);
  mock.timers.tick(1_999);
  assert.equal(await cached(key, 2_000, s.load), 1);
  mock.timers.tick(1);
  assert.equal(await cached(key, 2_000, s.load), 2);
});

test('先被長效讀取者放進快取，短效讀取者仍依自己的有效時間重新載入', async () => {
  const s = source();
  assert.equal(await cached(key, 60_000, s.load), 1); // 例：報到讀活動
  mock.timers.tick(5_000);
  assert.equal(await cached(key, 2_000, s.load), 2); // 例：後台讀活動
});

test('先被短效讀取者放進快取，長效讀取者可以繼續沿用', async () => {
  const s = source();
  assert.equal(await cached(key, 2_000, s.load), 1);
  mock.timers.tick(30_000);
  assert.equal(await cached(key, 60_000, s.load), 1);
  assert.equal(s.count(), 1);
});

test('同時間的重複請求只載入一次', async () => {
  const s = source();
  assert.deepEqual(await Promise.all([cached(key, 2_000, s.load), cached(key, 2_000, s.load)]), [1, 1]);
});

test('invalidate 之後重新載入', async () => {
  const s = source();
  await cached(key, 60_000, s.load);
  invalidate(key);
  assert.equal(await cached(key, 60_000, s.load), 2);
});

test('讀取途中資料被改過：舊的結果不會留在快取，之後的讀取也不會共用它', async () => {
  let release = (_: string) => {};
  const slow = cached(key, 60_000, () => new Promise<string>((r) => (release = r)));
  invalidate(key); // 讀取還沒回來就有人寫入
  assert.equal(await cached(key, 60_000, async () => 'new'), 'new');
  release('old');
  assert.equal(await slow, 'old');
  assert.equal(await cached(key, 60_000, async () => 'reloaded'), 'new');
});

test('載入失敗不會留在快取', async () => {
  await assert.rejects(cached(key, 60_000, async () => Promise.reject(new Error('x'))));
  assert.equal(await cached(key, 60_000, async () => 'ok'), 'ok');
});

test('Next.js 把這個模組打包成兩份時，仍共用同一份快取', async () => {
  // 頁面與 Server Action 各載入一份：在其中一份寫入，另一份也要讀到新資料
  const file = require.resolve('../../packages/sheets-core/src/cache');
  delete require.cache[file];
  const other = require(file) as typeof import('../../packages/sheets-core/src/cache');
  assert.notEqual(other.cached, cached);
  const s = source();
  assert.equal(await cached(key, 60_000, s.load), 1);
  other.invalidate(key);
  assert.equal(await cached(key, 60_000, s.load), 2);
});
