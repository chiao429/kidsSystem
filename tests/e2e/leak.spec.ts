import { readdirSync } from 'node:fs';
import path from 'node:path';
import { expect, test, type APIRequestContext } from '@playwright/test';
import { ACCOUNTS, EVENT, KIDS, OTHER_EVENT, RED, SMALL_GROUP } from './fixtures';
import { login } from './helpers';

/** 由檔案列出所有同工頁面與下載端點，之後新增的頁面也會測到 */
const APP = path.resolve(__dirname, '../../apps/registration/app');
const urls = ['admin', 'checkin', 'rollcall', 'data-tools', 'groups'].flatMap((zone) =>
  readdirSync(path.join(APP, zone), { recursive: true, encoding: 'utf8' })
    .filter((f) => /(^|\/)(page\.tsx|route\.ts)$/.test(f) && !f.includes('api/'))
    .map((f) =>
      `/${zone}/${path.dirname(f)}`
        .replace('/(main)', '')
        .replace(/\/\.$/, '')
        .replace('[eventId]', EVENT.id)
        .replace('[team]', RED.id)
        .replace('[groupId]', SMALL_GROUP.id)
        .replace('[householdId]', 'H-1')
        .replace('[kind]', 'grades')
        .replace(/\[\w+\]/, 'x'),
    ),
);
/** 假資料裡的孩子、家長、分組、帳號名稱：不該出現在沒有權限的回應裡 */
const SECRETS = [...Object.values(KIDS), '家長1', RED.name, SMALL_GROUP.name, '測試管理員', '090000000'];

async function expectNoData(request: APIRequestContext, url: string, headers: Record<string, string>) {
  const res = await request.get(url, { headers, maxRedirects: 0 });
  const body = await res.text();
  expect(SECRETS.filter((s) => body.includes(s)), `${url} ${JSON.stringify(headers)} → ${res.status()}`).toEqual([]);
}

test('未登入時，任何同工頁面的回應內容都不含資料', async ({ request }) => {
  expect(urls.length).toBeGreaterThan(25);
  for (const url of urls) for (const headers of [{}, { RSC: '1' }] as Record<string, string>[]) await expectNoData(request, url, headers);
});

test('沒有後台與分隊權限的同工，也不能從回應讀到資料', async ({ page }) => {
  await login(page, ACCOUNTS.staff);
  // 這位同工自己的名稱會在選單上，這裡只看後台與分隊的活動頁
  for (const url of urls.filter((u) => /^\/(admin|data-tools)\/e/.test(u))) await expectNoData(page.request, url, { RSC: '1' });
});

test('活動領袖不能從回應讀到別場活動', async ({ page }) => {
  await login(page, ACCOUNTS.manager);
  for (const url of urls.filter((u) => u.includes(EVENT.id))) {
    const res = await page.request.get(url.replace(EVENT.id, OTHER_EVENT.id), { headers: { RSC: '1' }, maxRedirects: 0 });
    expect(await res.text(), url).not.toContain(OTHER_EVENT.name);
  }
});
