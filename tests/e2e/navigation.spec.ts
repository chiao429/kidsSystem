import { expect, test } from '@playwright/test';
import { ACCOUNTS, BLUE, EVENT, KIDS, rowsOf } from './fixtures';
import { login, pathOf } from './helpers';

test('分隊：調整小隊後畫面立即更新', async ({ page }) => {
  await login(page, ACCOUNTS.manager);
  await page.goto('/data-tools');
  await page.getByRole('link', { name: EVENT.name }).click();
  await page.waitForURL(`**/data-tools/e/${EVENT.id}`);
  await page.getByRole('main').getByRole('link', { name: '分隊', exact: true }).click();
  await page.waitForURL(`**/data-tools/e/${EVENT.id}/teams`);
  const select = page.getByRole('listitem').filter({ hasText: KIDS.move }).getByRole('combobox');
  await expect(select).toHaveValue('');
  await select.selectOption(BLUE.id);
  // 沒有重新整理，靠 revalidatePath 更新
  await expect(select).toHaveValue(BLUE.id);
  await expect.poll(() => rowsOf(EVENT.id, '分組成員').filter((r) => r.姓名 === KIDS.move)).toMatchObject([{ 分組ID: BLUE.id, 角色: '隊員' }]);
  await expect(page.getByText('2 人（男 2・女 0）')).toHaveCount(2); // 紅隊原本就 2 人，藍隊由 1 變 2
});

test('後台：活動的每個分頁都打得開，網址留在 /admin', async ({ page }) => {
  await login(page, ACCOUNTS.admin);
  const home = `/admin/events/${EVENT.id}`;
  await page.goto(home);
  const tabs = page.locator('nav').filter({ hasText: '更多' }).getByRole('link', { includeHidden: true });
  const hrefs = await tabs.evaluateAll((els) => els.map((e) => e.getAttribute('href')!));
  expect(hrefs.length).toBeGreaterThan(4);
  for (const href of hrefs) {
    expect(href.startsWith(home), href).toBe(true);
    const res = await page.goto(href);
    expect(res?.status(), href).toBe(200);
    expect(pathOf(page)).toBe(href);
    await expect(page.getByText(EVENT.name).first(), href).toBeVisible();
  }
});

test('左側選單的每個項目都打得開', async ({ page }) => {
  await login(page, ACCOUNTS.admin);
  await page.goto('/admin'); // 左側選單在寬螢幕整頁載入後會固定顯示
  await page.getByRole('button', { name: '設定' }).click();
  const hrefs = await page.locator('nav a').evaluateAll((els) => [...new Set(els.map((e) => e.getAttribute('href')!))]);
  expect(hrefs).toEqual(expect.arrayContaining(['/admin', '/checkin', '/rollcall', '/groups', '/admin/families', '/import', '/admin/accounts']));
  for (const href of hrefs) {
    const res = await page.goto(href);
    expect(res?.status(), href).toBe(200);
    expect(pathOf(page)).toBe(href);
  }
});

test('舊的家長頁網址會轉到家長端', async ({ page }) => {
  await page.goto(`/e/${EVENT.id}`);
  expect(new URL(page.url()).port).toBe('3007');
  await expect(page.getByText(EVENT.name).first()).toBeVisible();
});
