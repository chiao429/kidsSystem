import { expect, test, type Page } from '@playwright/test';
import { ACCOUNTS, BLUE, EVENT, KIDS, RED, rowsOf } from './fixtures';
import { login } from './helpers';

const HOME = `/rollcall/e/${EVENT.id}`;
const item = (page: Page, name: string) => page.getByRole('listitem').filter({ hasText: name });

test('小隊長點名：儲存後重新整理仍在，再次修改只更新同一筆', async ({ page }) => {
  await login(page, ACCOUNTS.staff);
  await page.goto('/rollcall');
  await page.getByRole('link', { name: EVENT.name }).click();
  await page.waitForURL(`**${HOME}`);
  await page.getByRole('link', { name: RED.name }).click();
  await page.waitForURL(`**${HOME}/t/${RED.id}`);

  await item(page, KIDS.rollA).getByRole('button', { name: '出席' }).click();
  await item(page, KIDS.rollB).getByRole('button', { name: '請假' }).click();
  await item(page, KIDS.rollB).getByPlaceholder('備註（原因）').fill('感冒');
  await page.getByRole('button', { name: '儲存點名' }).click();
  await expect(page.getByText('已儲存（2 筆變更）')).toBeVisible();

  await page.reload();
  await expect(page.getByText('出席 1・遲到 0・請假 1・缺席 0・未點 0')).toBeVisible();
  await expect(item(page, KIDS.rollB).getByPlaceholder('備註（原因）')).toHaveValue('感冒');

  await item(page, KIDS.rollA).getByRole('button', { name: '遲到' }).click();
  await page.getByRole('button', { name: '儲存點名' }).click();
  await expect(page.getByText('已儲存（1 筆變更）')).toBeVisible();
  const rows = rowsOf(EVENT.id, '點名').map(({ 姓名, 狀態, 備註, 分組ID, 操作者 }) => ({ 姓名, 狀態, 備註, 分組ID, 操作者 }));
  expect(rows).toHaveLength(2);
  expect(rows).toEqual(
    expect.arrayContaining([
      { 姓名: KIDS.rollA, 狀態: '遲到', 備註: '', 分組ID: RED.id, 操作者: '測試同工' },
      { 姓名: KIDS.rollB, 狀態: '請假', 備註: '感冒', 分組ID: RED.id, 操作者: '測試同工' },
    ]),
  );

  // 統計與匯出
  await page.goto(HOME);
  await page.getByRole('link', { name: '出席統計' }).click();
  await page.waitForURL(`**${HOME}/stats`);
  await expect(page.getByRole('link', { name: RED.name })).toBeVisible();
  const download = page.waitForEvent('download');
  await page.locator(`a[href="${HOME}/export"]`).click();
  expect(await (await download).failure()).toBeNull();
});

test('小隊長只看得到、也只能點自己負責的小隊', async ({ page }) => {
  await login(page, ACCOUNTS.staff);
  await page.goto(HOME);
  await expect(page.getByRole('link', { name: RED.name })).toBeVisible();
  await expect(page.getByRole('link', { name: BLUE.name })).toHaveCount(0);
  await page.goto(`${HOME}/t/${BLUE.id}`);
  await expect(page.getByText(`沒有「${BLUE.name}」的點名權限`)).toBeVisible();
  await expect(page.getByRole('button', { name: '儲存點名' })).toHaveCount(0);
});

test('領袖可以點活動裡所有小隊', async ({ page }) => {
  await login(page, ACCOUNTS.manager);
  await page.goto(HOME);
  await expect(page.getByRole('link', { name: RED.name })).toBeVisible();
  await page.getByRole('link', { name: BLUE.name }).click();
  await expect(item(page, KIDS.absent)).toBeVisible();
});
