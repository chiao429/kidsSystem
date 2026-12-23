import { expect, test } from '@playwright/test';
import { ACCOUNTS, EVENT, OTHER_EVENT, PASSWORD } from './fixtures';
import { login, pathOf, submitLogin } from './helpers';

const SYSTEMS = ['/admin', '/checkin', '/rollcall', '/data-tools', '/groups'];

test('未登入開啟各系統會先登入，登入後回到原本的頁面', async ({ page }) => {
  for (const path of SYSTEMS) {
    await page.context().clearCookies();
    await page.goto(path);
    await expect(page.getByRole('button', { name: '登入' }), path).toBeVisible();
    await submitLogin(page, ACCOUNTS.admin);
    await page.waitForURL((u) => u.pathname === path);
    await expect(page.getByText('Hi, 測試管理員'), path).toBeVisible();
  }
});

test('登入一次就能使用所有系統，任一系統登出即全部登出', async ({ page }) => {
  await login(page, ACCOUNTS.admin);
  for (const path of SYSTEMS) {
    await page.goto(path);
    expect(pathOf(page)).toBe(path);
    await expect(page.getByText('Hi, 測試管理員'), path).toBeVisible();
  }
  await page.goto('/rollcall');
  await page.getByRole('button', { name: '登出' }).click();
  await expect(page.getByRole('button', { name: '登入' })).toBeVisible();
  await page.goto('/checkin');
  await expect(page.getByRole('button', { name: '登入' })).toBeVisible();
});

test('密碼錯誤與停用的帳號不能登入', async ({ page }) => {
  await page.goto('/staff');
  await submitLogin(page, ACCOUNTS.admin, 'wrong-password');
  await expect(page.getByText('帳號或密碼錯誤')).toBeVisible();
  await submitLogin(page, ACCOUNTS.disabled);
  await expect(page.getByText('此帳號已停用')).toBeVisible();
});

test('登入後不會被帶到外部網站', async ({ page }) => {
  await page.goto('/checkin/login?next=https://example.com/');
  await submitLogin(page, ACCOUNTS.admin);
  await expect(page.getByText('Hi, 測試管理員')).toBeVisible();
  expect(new URL(page.url()).host).toBe('localhost:3001');
});

test('第一次登入必須先改密碼，之後用新密碼登入', async ({ page }) => {
  const newPassword = `${PASSWORD}-new`;
  await page.goto('/staff');
  await submitLogin(page, ACCOUNTS.newcomer);
  await expect(page.getByRole('heading', { name: '設定新密碼' })).toBeVisible();
  // 還沒改密碼前，其他系統都進不去
  await page.goto('/checkin');
  await expect(page.getByRole('heading', { name: '設定新密碼' })).toBeVisible();

  await page.getByLabel(/^目前密碼/).fill(PASSWORD);
  await page.getByLabel(/^新密碼/).fill(newPassword);
  await page.getByLabel('再輸入一次新密碼').fill(newPassword);
  await page.getByRole('button', { name: '更新密碼' }).click();
  await expect(page.getByText('密碼已更新')).toBeVisible();

  await submitLogin(page, ACCOUNTS.newcomer, PASSWORD);
  await expect(page.getByText('帳號或密碼錯誤')).toBeVisible();
  await submitLogin(page, ACCOUNTS.newcomer, newPassword);
  await expect(page.getByText('Hi, 新同工')).toBeVisible();
});

test('同工沒有後台、分隊權限，入口也不顯示', async ({ page }) => {
  await login(page, ACCOUNTS.staff);
  await expect(page.getByRole('link', { name: '進入報到' })).toBeVisible();
  await expect(page.getByRole('link', { name: '進入活動設定' })).toHaveCount(0);
  for (const path of ['/admin', '/data-tools', '/import']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { name: '沒有權限' }), path).toBeVisible();
    await expect(page.getByText('沒有使用本系統的權限'), path).toBeVisible();
  }
});

test('只看得到、也只能進入自己被指派的活動', async ({ page }) => {
  await login(page, ACCOUNTS.manager);
  for (const path of ['/admin', '/checkin', '/rollcall', '/data-tools']) {
    await page.goto(path);
    await expect(page.getByText(EVENT.name).first(), path).toBeVisible();
    await expect(page.getByText(OTHER_EVENT.name), path).toHaveCount(0);
  }
  for (const path of [`/admin/events/${OTHER_EVENT.id}`, `/checkin/e/${OTHER_EVENT.id}`, `/rollcall/e/${OTHER_EVENT.id}`, `/data-tools/e/${OTHER_EVENT.id}`]) {
    await page.goto(path);
    await expect(page.getByText('沒有此活動的權限'), path).toBeVisible();
  }
});
