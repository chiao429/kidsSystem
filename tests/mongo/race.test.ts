import assert from 'node:assert/strict';
import { fork, type ChildProcess } from 'node:child_process';
import path from 'node:path';
import { after, before, test } from 'node:test';

/**
 * 多個服務實例同時寫入 MongoDB 的測試（本機 JSON 沒有交易，瀏覽器測試測不到）。
 * 需要 replica set，用 TEST_MONGODB_URI 指定；刻意不讀 MONGODB_URI，避免寫進真的資料庫。
 * 每次使用新的資料庫，結束後刪除。
 */
const uri = process.env.TEST_MONGODB_URI;
const skip = uri ? false : '沒有設定 TEST_MONGODB_URI';
const dbName = `kids_race_test_${process.pid}_${Date.now()}`;
const env = { DATA_BACKEND: 'mongo', MONGODB_URI: uri, MONGODB_DB: dbName, AUTH_SECRET: 'race-test-not-a-real-secret', READ_ONLY: '' };
Object.assign(process.env, env);

import { EVENT_TABLES, EventTable, GroupTable, MASTER_TABLES, RegistrationTable, CheckInTable, GroupMemberTable, HouseholdTable, MemberTable } from '../../packages/schema/src';
import { SheetTable } from '../../packages/sheets-core/src';
import { ensureIndexes, getDb, getMongoClient } from '../../packages/sheets-core/src/mongo';

const WORKERS = 8;
type Result = { ids?: string[]; error?: string; errors?: string[]; ok?: boolean; already?: boolean; message?: string };
let workers: ChildProcess[] = [];

const events = () => new SheetTable('master', EventTable, 'admin');
const regs = (id: string) => new SheetTable(id, RegistrationTable, 'registration').all({ fresh: true });
const members = (id: string) => new SheetTable(id, GroupMemberTable, 'registration').all({ fresh: true });

const addEvent = (id: string, rules: object, extra: Record<string, string> = {}) =>
  events().append([{ 活動ID: id, 名稱: id, 狀態: '開放報名', 報名規則: JSON.stringify({ autoAccept: true, ...rules }), ...extra }]);

let phone = 0;
const family = (eventId: string, extra: object = {}) => {
  const n = String(++phone).padStart(8, '0');
  return {
    eventId, source: '線上', mode: 'new', pin: '1234', pinConfirm: '1234', consent: true, photoConsent: true, followUpConsent: true,
    household: { 主要聯絡人: `家長${n}`, 電話: `09${n}`, Email: '', 地址: '' },
    members: [{ 姓名: `孩子${n}`, 性別: '男', 生日: '2016-01-01', 年級: '二年級', 學校: '', 類型: '兒童', 特殊需求: '', courses: [] as string[], selected: true }],
    ...extra,
  };
};
const staff = (name: string, events: string[], permissions = ['checkin']) =>
  ({ account: name, name, role: 'staff', scope: 'assigned', permissions, events, team: '', mustChangePassword: false, permissionVersion: 2 });

/** 每個程序各送一個動作，同時開始 */
const together = (jobs: object[]) =>
  Promise.all(
    jobs.map(
      (job, i) =>
        new Promise<Result>((resolve) => {
          workers[i].once('message', (m) => resolve((m as { result: Result }).result));
          workers[i].send(job);
        }),
    ),
  );

before(async () => {
  if (skip) return;
  for (const def of [...MASTER_TABLES, ...EVENT_TABLES]) await ensureIndexes(def);
  // 活動有幾秒的讀取快取，所以在測試程序讀第一次之前就全部建好
  for (const round of [0, 1, 2]) await addEvent(`capacity-${round}`, { capacity: 3 });
  await addEvent('course', { groupTypes: ['課程'] });
  await addEvent('double', {});
  await addEvent('closed', {}, { 報名截止: '2020-01-01T00:00' });
  await addEvent('checkin', {});
  workers = await Promise.all(
    Array.from({ length: WORKERS }, () => new Promise<ChildProcess>((resolve, reject) => {
      const w = fork(path.join(__dirname, 'worker.ts'), { execArgv: ['--import', 'tsx'], env: { ...process.env, ...env } as NodeJS.ProcessEnv });
      w.once('message', () => resolve(w));
      w.once('exit', (code) => reject(new Error(`測試程序結束（${code}）`)));
    })),
  );
});

after(async () => {
  if (skip) return;
  for (const w of workers) w.kill();
  await (await getDb()).dropDatabase();
  await (await getMongoClient()).close();
});

test('同時報名：正取不超過名額，序號不重複，每筆都有寫入', { skip }, async () => {
  for (let round = 0; round < 3; round++) {
    const id = `capacity-${round}`;
    const results = await together(Array.from({ length: WORKERS }, () => ({ action: 'register', args: [family(id)] })));
    assert.deepEqual(results.map((r) => r.error).filter(Boolean), []);
    const rows = await regs(id);
    assert.equal(rows.length, WORKERS);
    assert.deepEqual(rows.map((r) => Number(r.序號)).sort((a, b) => a - b), Array.from({ length: WORKERS }, (_, i) => i + 1));
    assert.equal(rows.filter((r) => r.狀態 === '正取').length, 3);
    assert.equal(rows.filter((r) => r.狀態 === '備取').length, WORKERS - 3);
  }
});

test('同時搶課程：不超過課程名額，沒搶到的不會留下家庭、成員或報名', { skip }, async () => {
  const id = 'course';
  await new SheetTable(id, GroupTable, 'admin').append([{ 分組ID: 'C1', 類型: '課程', 名稱: '美勞課', 名額: '2', 狀態: '啟用' }]);
  const jobs = Array.from({ length: WORKERS }, () => {
    const f = family(id);
    f.members[0].courses = ['C1'];
    return f;
  });
  const results = await together(jobs.map((f) => ({ action: 'register', args: [f] })));
  const failed = results.flatMap((r, i) => (r.error ? [i] : []));
  assert.equal(failed.length, WORKERS - 2);
  for (const i of failed) assert.match(results[i].errors?.[0] ?? results[i].error!, /已額滿/);
  assert.equal((await regs(id)).length, 2);
  assert.equal((await members(id)).length, 2);
  const lost = new Set(failed.map((i) => jobs[i].household.電話));
  assert.deepEqual((await new SheetTable('master', HouseholdTable, 'registration').all({ fresh: true })).filter((h) => lost.has(h.電話)), []);
  const names = new Set(failed.map((i) => jobs[i].members[0].姓名));
  assert.deepEqual((await new SheetTable('master', MemberTable, 'registration').all({ fresh: true })).filter((m) => names.has(m.姓名)), []);
});

test('同一個家庭重複送出：只會有一筆報名', { skip }, async () => {
  const id = 'double';
  const f = family(id);
  const results = await together(Array.from({ length: WORKERS }, () => ({ action: 'register', args: [f] })));
  assert.equal(results.filter((r) => r.ids).length, 1);
  assert.equal((await regs(id)).length, 1);
});

test('報名截止後：只有這場活動的同工能送出現場報名', { skip }, async () => {
  const id = 'closed';
  const onsite = () => ({ action: 'register', args: [family(id, { source: '現場' })] });
  const results = await together([
    { action: 'register', args: [family(id)] },
    onsite(),
    { ...onsite(), session: staff('別場同工', ['other']) },
    { ...onsite(), session: staff('沒有報到權限', [id], ['rollcall']) },
    { ...onsite(), session: staff('本場同工', [id]) },
  ]);
  assert.deepEqual(results.map((r) => !!r.ids), [false, false, false, false, true]);
  assert.deepEqual((await regs(id)).map((r) => r.來源), ['現場']);
});

test('多台裝置同時報到：只有一台成功，其餘看到已報到，首次紀錄不被覆寫', { skip }, async () => {
  const id = 'checkin';
  const all = Array.from({ length: 10 }, (_, i) => `R${i}`);
  await new SheetTable(id, RegistrationTable, 'registration').append(all.map((r) => ({ 報名ID: r, 成員ID: `M-${r}`, 姓名: r, 狀態: '正取' })));
  const checkIns = new SheetTable(id, CheckInTable, 'checkin');
  // 一半是取消報到後再報到（已有紀錄、走更新），一半是第一次（走新增）
  await checkIns.append(all.slice(5).map((r) => ({ 報到ID: `C-${r}`, 報名ID: r, 分組ID: '', 姓名: r, 狀態: '取消報到' })));
  for (const r of all) {
    const results = await together(Array.from({ length: WORKERS }, (_, i) => ({ action: 'checkIn', args: [id, { 報名ID: r }], session: staff(`同工${i}`, [id]) })));
    assert.deepEqual(results.map((x) => x.error).filter(Boolean), []);
    const winners = results.flatMap((x, i) => (x.already ? [] : [`同工${i}`]));
    assert.equal(winners.length, 1, `${r}：${winners.join('、')} 都顯示報到成功`);
    const rows = (await checkIns.all({ fresh: true })).filter((c) => c.報名ID === r);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].操作者, winners[0]);
  }
});
