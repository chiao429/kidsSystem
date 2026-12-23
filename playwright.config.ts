import { defineConfig, devices } from '@playwright/test';
import { ENTRY, SEPARATE, env } from './tests/e2e/env';

/**
 * 端對端測試：啟動入口與家長端（E2E_SEPARATE=1 時再加上五個舊的獨立 app），一律從統一入口（3001）操作，和正式環境的使用方式相同。
 *
 * - npm run test:e2e：開發伺服器，改完程式直接測
 * - npm run test:e2e:prod：先建置再測，CI 使用。七個開發伺服器同時編譯約需 14 GB 記憶體，GitHub 的機器不夠
 */
const production = process.env.E2E_PROD === '1';

const OLD_APPS: [app: string, url: string][] = [
  ['checkin', 'http://localhost:3002/checkin/login'],
  ['rollcall', 'http://localhost:3003/rollcall/login'],
  ['admin', 'http://localhost:3004/admin/login'],
  ['data-tools', 'http://localhost:3005/data-tools/login'],
  ['smallgroups', 'http://localhost:3006/groups/login'],
];

/** 各 app 的健康檢查網址 */
const servers: [app: string, url: string][] = [
  ['registration', `${ENTRY}/login`],
  ['parents', 'http://localhost:3007/privacy'],
  ...(SEPARATE ? OLD_APPS : []),
];

export default defineConfig({
  testDir: './tests/e2e',
  globalSetup: './tests/e2e/global-setup.ts',
  // 本機 JSON 沒有鎖，同時寫入會互相覆蓋：一次只跑一個測試
  workers: 1,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  // 開發模式第一次開啟頁面要先編譯
  timeout: 120_000,
  expect: { timeout: 30_000 },
  reporter: process.env.CI ? [['github'], ['list'], ['html', { open: 'never' }]] : 'list',
  use: { ...devices['Desktop Chrome'], baseURL: ENTRY, locale: 'zh-TW', timezoneId: 'Asia/Taipei', trace: 'retain-on-failure' },
  webServer: servers.map(([app, url]) => ({
    name: app,
    command: `npm run ${production ? 'start' : 'dev'} -w @kids/${app}`,
    url,
    env,
    // 不沿用已經開著的開發伺服器：那可能連著真的資料
    reuseExistingServer: false,
    // 開發伺服器的編譯訊息很多，需要時用 E2E_DEBUG=1 顯示
    stdout: process.env.E2E_DEBUG ? 'pipe' : 'ignore',
    stderr: process.env.E2E_DEBUG ? 'pipe' : 'ignore',
    timeout: 180_000,
  })),
});
