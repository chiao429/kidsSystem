import { expect, test, type Page } from '@playwright/test';
import { SEPARATE } from './env';
import { ACCOUNTS, CLOSED_EVENT, EVENT, rowsOf } from './fixtures';
import { login, pathOf } from './helpers';

const PARENTS = 'http://localhost:3007';

async function fillFamily(page: Page, name: string, phone?: string) {
  await page.getByLabel('主要聯絡人').fill(`${name}的家長`);
  if (phone) await page.getByLabel('手機號碼').fill(phone);
  await page.getByLabel('姓名').fill(name);
  await page.getByLabel('性別').selectOption('男');
  await page.getByLabel('年級').selectOption('二年級');
  await page.getByLabel('生日').fill('2016-05-03');
  await page.getByLabel(/^我同意主辦單位/).check();
}
const saved = (eventId: string, name: string) => rowsOf(eventId, '報名').filter((r) => r.姓名 === name);

test('家長線上報名，取得下一個序號', async ({ page }) => {
  await page.goto(`${PARENTS}/e/${EVENT.id}/new`);
  await page.getByRole('button', { name: /略過|關閉|跳過/ }).first().click({ timeout: 2_000 }).catch(() => {});
  const last = Math.max(...rowsOf(EVENT.id, '報名').map((r) => Number(r.序號)));
  await fillFamily(page, '測試線上', '0911000001');
  await page.getByLabel(/^PIN/).fill('1234');
  await page.getByLabel('再輸入一次').fill('1234');
  await page.getByRole('button', { name: '送出報名' }).click();
  await page.waitForURL('**/done?**');
  expect(saved(EVENT.id, '測試線上')).toMatchObject([{ 來源: '線上', 狀態: '正取', 序號: String(last + 1) }]);
});

test('報名截止後，網址加上 source=現場 也不能報名', async ({ page }) => {
  for (const form of ['new', 'returning']) {
    await page.goto(`${PARENTS}/e/${CLOSED_EVENT.id}/${form}?source=${encodeURIComponent('現場')}`);
    await expect(page.getByText('報名已截止')).toBeVisible();
    await expect(page.getByRole('button', { name: /送出/ })).toHaveCount(0);
  }
});

test('沒有這場活動權限的同工不能開啟現場報名', async ({ page }) => {
  await login(page, ACCOUNTS.staff);
  await page.goto(`/e/${CLOSED_EVENT.id}/onsite`);
  await expect.poll(() => pathOf(page)).toBe('/forbidden');
});

test('有權限的同工可以在截止後現場報名', async ({ page }) => {
  await login(page, ACCOUNTS.admin);
  await page.goto(`/e/${CLOSED_EVENT.id}/onsite`);
  await page.getByLabel(/家長手機號碼/).fill('0911000002');
  await page.getByRole('button', { name: '下一步' }).click();
  await fillFamily(page, '測試現場');
  await page.getByRole('button', { name: /送出/ }).click();
  await page.waitForURL(`**/checkin/e/${CLOSED_EVENT.id}**`);
  expect(saved(CLOSED_EVENT.id, '測試現場')).toMatchObject([{ 來源: '現場', 狀態: '正取', 序號: '1' }]);
});

test('報到畫面剛開過時現場報名，回到報到畫面仍會直接報到', async ({ page }) => {
  test.skip(SEPARATE, '凍結的舊版 apps/checkin 沒有這個修正（快取最長 15 秒）');
  await login(page, ACCOUNTS.admin);
  await page.goto(`/e/${CLOSED_EVENT.id}/onsite`);
  await page.getByLabel(/家長手機號碼/).fill('0911000003');
  await page.getByRole('button', { name: '下一步' }).click();
  await fillFamily(page, '測試直接報到');
  // 另一台裝置剛開過報到畫面：伺服器已快取還沒有這個孩子的名單
  const other = await page.context().newPage();
  await other.goto(`/checkin/e/${CLOSED_EVENT.id}`);
  await other.close();
  await page.getByRole('button', { name: /送出/ }).click();
  await expect(page.getByText('報到成功（1 位）')).toBeVisible();
  expect(rowsOf(CLOSED_EVENT.id, '報到').filter((r) => r.姓名 === '測試直接報到')).toMatchObject([{ 狀態: '已到', 方式: '現場' }]);
});
