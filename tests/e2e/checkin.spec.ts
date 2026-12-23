import { expect, test, type Page } from '@playwright/test';
import { ACCOUNTS, EVENT, KIDS, rowsOf } from './fixtures';
import { login } from './helpers';

const BOARD = `/checkin/e/${EVENT.id}`;

/** 看板上某位孩子的那一列 */
const card = (page: Page, name: string) =>
  page.locator('div.rounded-xl').filter({ has: page.getByText(name, { exact: true }) }).filter({ has: page.getByRole('button') });
const checkInButton = (page: Page, name: string) => card(page, name).getByRole('button', { name: '報到', exact: true });
const saved = (name: string) => rowsOf(EVENT.id, '報到').filter((r) => r.姓名 === name);
const closeResult = (page: Page) => page.getByRole('button', { name: '關閉（繼續掃描）' }).click();

test.beforeEach(async ({ page }) => {
  await login(page, ACCOUNTS.staff);
});

test('報到後重新整理仍是已到，可以取消再重新報到', async ({ page }) => {
  const name = KIDS.checkInAndCancel;
  await page.goto(BOARD);
  await checkInButton(page, name).click();
  await expect(page.getByText('報到成功（1 位）')).toBeVisible();
  await closeResult(page);
  await page.reload();
  await expect(card(page, name).getByText(/^已到/)).toBeVisible();
  expect(saved(name)).toMatchObject([{ 狀態: '已到', 分組ID: '', 操作者: '測試同工', 方式: '搜尋' }]);

  await card(page, name).getByRole('button', { name: '取消報到' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: '取消報到' }).click();
  await expect(checkInButton(page, name)).toBeVisible();
  expect(saved(name)).toMatchObject([{ 狀態: '取消報到', 報到時間: '' }]);

  await checkInButton(page, name).click();
  await expect(page.getByText('報到成功（1 位）')).toBeVisible();
  expect(saved(name)).toMatchObject([{ 狀態: '已到' }]); // 同一列更新，不會多一列
});

test('兩台裝置替同一位孩子報到，只會有一筆紀錄', async ({ page, context }) => {
  const name = KIDS.duplicate;
  const other = await context.newPage();
  await other.goto(BOARD);
  await page.goto(BOARD);
  await expect(checkInButton(other, name)).toBeEnabled();
  await checkInButton(page, name).click();
  await expect(page.getByText('報到成功（1 位）')).toBeVisible();
  const first = saved(name)[0];

  await checkInButton(other, name).click();
  await expect(other.getByText('沒有新的報到')).toBeVisible();
  await expect(other.getByRole('dialog').getByText(/已於 .* 報到過/)).toBeVisible();
  expect(saved(name)).toEqual([first]);
});

test('備取的孩子要先確認才能報到', async ({ page }) => {
  const name = KIDS.waitlist;
  await page.goto(BOARD);
  await checkInButton(page, name).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: '確認報到' })).toBeVisible();
  await expect(dialog.getByRole('button', { name: '確認報到（0 位）' })).toBeDisabled();
  expect(saved(name)).toEqual([]);
  await dialog.getByRole('checkbox', { name: '報到' }).check();
  await dialog.getByRole('button', { name: '確認報到（1 位）' }).click();
  await expect(page.getByText('報到成功（1 位）')).toBeVisible();
  expect(saved(name)).toMatchObject([{ 狀態: '已到' }]);
});

test('標記不會出席後不能報到，恢復後才可以', async ({ page }) => {
  const name = KIDS.absent;
  await page.goto(BOARD);
  await card(page, name).getByRole('button', { name: '不會出席' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: '標記不會出席' }).click();
  await expect(checkInButton(page, name)).toBeDisabled();
  await card(page, name).getByRole('button', { name: '恢復' }).click();
  await expect(checkInButton(page, name)).toBeEnabled();
});

test('報到、儀表板、現場報名之間的連結都正確', async ({ page }) => {
  await page.goto('/checkin');
  await page.getByRole('link', { name: '儀表板' }).first().click();
  await page.waitForURL(`**${BOARD}/dashboard`);
  await page.getByRole('main').getByRole('link', { name: '報到', exact: true }).click();
  await page.waitForURL(`**${BOARD}`);
  await page.getByRole('link', { name: '＋ 現場報名' }).click();
  await page.waitForURL(`**/e/${EVENT.id}/onsite`);
  expect(new URL(page.url()).port).toBe('3001'); // 沒有被轉到家長端
  await page.locator('a.rb-back').click();
  await page.waitForURL(`**${BOARD}`);
});
