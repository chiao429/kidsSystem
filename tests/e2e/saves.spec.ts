import { expect, test, type Page } from '@playwright/test';
import { ACCOUNTS, EVENT, KIDS, SMALL_GROUP, rowsOf } from './fixtures';
import { SEPARATE } from './env';
import { login, pathOf } from './helpers';

/**
 * 存檔後畫面要立刻更新：revalidatePath 的路徑寫錯不會報錯，只會看到舊資料，所以這裡都不重新整理。
 */

test('後台：新增、修改、刪除時段後畫面立即更新', async ({ page }) => {
  await login(page, ACCOUNTS.manager);
  await page.goto(`/admin/events/${EVENT.id}/schedule`);
  await page.locator('input[name=start]').first().fill('09:00');
  await page.locator('input[name=end]').first().fill('09:30');
  await page.locator('input[name=content]').first().fill('測試開場');
  await page.getByRole('button', { name: '新增', exact: true }).click();
  const row = page.getByRole('row').filter({ has: page.getByRole('button', { name: '刪除' }) });
  await expect(row).toHaveCount(1);
  await row.locator('input[name=content]').fill('測試閉幕');
  await row.getByRole('button', { name: '儲存' }).click();
  await expect.poll(() => rowsOf(EVENT.id, '時間表').map((r) => r.內容)).toEqual(['測試閉幕']);
  await row.getByRole('button', { name: '刪除' }).click();
  await expect(page.getByText('尚無時段')).toBeVisible();
});

test('後台：新增問卷、簽名檔後前往編輯頁，網址留在 /admin', async ({ page }) => {
  await login(page, ACCOUNTS.admin);
  await page.goto(`/admin/events/${EVENT.id}/surveys`);
  await page.locator('input[name=title]').fill('測試問卷');
  await page.getByRole('button', { name: '＋ 新增題目' }).click();
  await page.getByPlaceholder('題目', { exact: true }).fill('喜歡嗎');
  await page.getByPlaceholder('選項 1').fill('喜歡');
  await page.getByPlaceholder('選項 2').fill('普通');
  await page.getByRole('button', { name: '儲存問卷' }).click();
  await page.waitForURL(new RegExp(`/admin/events/${EVENT.id}/surveys/[^/]+$`));
  await expect(page.getByText('填寫連結')).toBeVisible();

  await page.goto('/admin/signatures');
  await page.getByRole('button', { name: '新增簽名檔' }).click();
  await page.waitForURL(/\/admin\/signatures\/[^/]+$/);
  await page.getByRole('button', { name: '刪除', exact: true }).click();
  await page.waitForURL('**/admin/signatures');
  await expect(page.getByText('還沒有簽名檔')).toBeVisible();
});

test('後台：修改家庭後畫面立即更新，列表也是新的', async ({ page }) => {
  await login(page, ACCOUNTS.admin);
  await page.goto('/admin/families/H-1');
  await page.locator('input[name=contact]').fill('新的家長');
  await page.getByRole('button', { name: '儲存家庭' }).click();
  await expect(page.getByText('家庭：新的家長')).toBeVisible();
  await page.getByRole('link', { name: '← 家庭與成員' }).click();
  await page.waitForURL('**/admin/families');
  await expect(page.getByText('新的家長')).toBeVisible();
});

test('後台：新增、刪除帳號後列表立即更新', async ({ page }) => {
  await login(page, ACCOUNTS.admin);
  await page.goto('/admin/accounts');
  await page.locator('input[name=account]').fill('0911222333');
  await page.locator('input[name=displayName]').fill('臨時同工');
  await page.getByRole('button', { name: '建立帳號' }).click();
  const row = page.getByRole('row').filter({ hasText: '臨時同工' });
  await expect(row).toBeVisible();
  await row.getByRole('link', { name: '編輯' }).click();
  await page.waitForURL('**/admin/accounts?edit=0911222333');
  await page.goto('/admin/accounts');
  await row.getByRole('button', { name: '刪除' }).click();
  await expect(row).toHaveCount(0);
});

test('後台：報表可以下載', async ({ page }) => {
  await login(page, ACCOUNTS.manager);
  await page.goto(`/admin/events/${EVENT.id}/reports`);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: '下載' }).first().click();
  expect(await (await download).failure()).toBeNull();
});

test('小組：加入組員、點名、匯出', async ({ page }) => {
  await login(page, ACCOUNTS.staff);
  await page.goto('/groups');
  await page.getByRole('main').getByRole('link', { name: SMALL_GROUP.name }).click();
  await page.waitForURL(`**/groups/g/${SMALL_GROUP.id}`);
  await page.getByRole('link', { name: '管理組員' }).click();
  await page.waitForURL(`**/groups/g/${SMALL_GROUP.id}/members`);
  await page.getByPlaceholder(/^搜尋孩子姓名/).fill(KIDS.smallGroup);
  await page.getByRole('button', { name: '加入', exact: true }).click();
  await expect(page.getByRole('heading', { name: '組員（1）' })).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('link', { name: '匯出組員' }).click();
  expect(await (await download).failure()).toBeNull();

  await page.goto(`/groups/g/${SMALL_GROUP.id}`);
  await page.getByRole('button', { name: '出席', exact: true }).click();
  await expect.poll(() => rowsOf('master', '小組點名')).toMatchObject([{ 姓名: KIDS.smallGroup, 狀態: '出席', 操作者: '測試同工' }]);
  await page.reload();
  await expect(page.getByRole('button', { name: '出席', exact: true })).toHaveAttribute('aria-pressed', 'true');
});

test('小組設定：新增小組後立即列出，首頁也看得到', async ({ page }) => {
  await login(page, ACCOUNTS.admin);
  await page.goto('/groups/settings');
  await page.locator('input[name=name]').fill('新的小組');
  await page.getByRole('button', { name: '新增小組' }).click();
  await expect(page.getByRole('heading', { name: '新的小組' })).toBeVisible();
  await page.locator('nav a[href="/groups"]').click();
  await page.waitForURL('**/groups');
  await expect(page.getByRole('main').getByRole('link', { name: '新的小組' })).toBeVisible();
});

test('同步與推播的端點沒有設定金鑰時不開放', async ({ request }) => {
  for (const path of ['/admin/api/sync/push', '/admin/api/migrate', '/groups/api/line/push', '/groups/api/line/webhook']) {
    const res = await request.post(path, { data: {} });
    expect([401, 403, 404, 405, 503], `${path} → ${res.status()}`).toContain(res.status());
  }
});

test('登入後左側選單直接固定；換系統不重新載入，也不會看到舊畫面', async ({ page, context }) => {
  await login(page, ACCOUNTS.admin);
  await expect(page.locator('nav a[href="/groups"]')).toBeVisible();
  await page.goto('/groups');
  await page.evaluate(() => ((window as unknown as { marker: number }).marker = 1));
  await page.locator('nav a[href="/checkin"]').click();
  await page.waitForURL('**/checkin');
  await expect(page.getByRole('banner').getByRole('link', { name: '報到系統' })).toBeVisible();
  // 併入後由同一個 app 處理，只換內容；獨立部署時是整頁導向
  expect(await page.evaluate(() => (window as unknown as { marker?: number }).marker ?? 0)).toBe(SEPARATE ? 0 : 1);

  // 別人這時改了資料：回到剛剛看過的畫面要是新的
  const other = await context.newPage();
  await other.goto('/groups/settings');
  await other.locator('input[name=name]').fill('同事新增的小組');
  await other.getByRole('button', { name: '新增小組' }).click();
  await expect(other.getByRole('heading', { name: '同事新增的小組' })).toBeVisible();
  await page.locator('nav a[href="/groups"]').click();
  await page.waitForURL('**/groups');
  await expect(page.getByRole('main').getByRole('link', { name: '同事新增的小組' })).toBeVisible({ timeout: 5_000 });

  // 標題連到各系統自己的首頁
  await page.getByRole('banner').getByRole('link', { name: '小組系統' }).click();
  await page.waitForLoadState();
  expect(pathOf(page)).toBe('/groups');
});
