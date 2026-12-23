import { expect, type Page } from '@playwright/test';
import { PASSWORD } from './fixtures';

/** 在目前的登入畫面填帳密並送出 */
export async function submitLogin(page: Page, account: string, password = PASSWORD) {
  await page.getByLabel('帳號', { exact: true }).fill(account);
  await page.getByLabel('密碼', { exact: true }).fill(password);
  await page.getByRole('button', { name: '登入' }).click();
}

/** 從同工入口登入 */
export async function login(page: Page, account: string) {
  await page.goto('/staff');
  await submitLogin(page, account);
  await expect(page.getByText('已登入，以下系統可直接使用')).toBeVisible();
}

/** 目前網址的路徑（不含網域與 query） */
export const pathOf = (page: Page) => new URL(page.url()).pathname;
