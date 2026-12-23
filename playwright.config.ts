import { defineConfig, devices } from '@playwright/test';
import { DATA_DIR } from './tests/e2e/fixtures';

/**
 * 端對端測試：啟動全部 app，一律從統一入口（3001）操作，和正式環境的使用方式相同。
 *
 * 環境變數會蓋過各 app 的 .env.local：固定使用 tests/e2e/.data 的本機 JSON，
 * 並清空所有外部服務的設定，確保測試不會連到真的資料庫、試算表或 LINE。
 */
const ENTRY = 'http://localhost:3001';
const env = {
  DATA_BACKEND: 'sheets',
  SHEETS_LOCAL_DIR: DATA_DIR,
  GOOGLE_MASTER_SHEET_ID: 'master',
  MONGODB_URI: '',
  MONGODB_DB: '',
  GOOGLE_SERVICE_ACCOUNT_EMAIL: '',
  GOOGLE_PRIVATE_KEY: '',
  ADMIN_BOOTSTRAP_PASSWORD: '',
  SYNC_TOKEN: '',
  MIGRATE_TOKEN: '',
  LINE_CHANNEL_ACCESS_TOKEN: '',
  LINE_CHANNEL_SECRET: '',
  LINE_CRON_TOKEN: '',
  READ_ONLY: '',
  AUTH_SECRET: 'e2e-only-not-a-real-secret',
  SITE_HOST: 'localhost:3001',
  NEXT_PUBLIC_SITE_URL: ENTRY,
  NEXT_PUBLIC_REGISTRATION_URL: ENTRY,
  NEXT_PUBLIC_CHECKIN_URL: `${ENTRY}/checkin`,
  NEXT_PUBLIC_PARENT_URL: 'http://localhost:3007',
  ADMIN_ORIGIN: 'http://localhost:3004',
  CHECKIN_ORIGIN: 'http://localhost:3002',
  ROLLCALL_ORIGIN: 'http://localhost:3003',
  DATA_TOOLS_ORIGIN: 'http://localhost:3005',
  SMALLGROUPS_ORIGIN: 'http://localhost:3006',
  NEXT_TELEMETRY_DISABLED: '1',
};

/** 各 app 的健康檢查網址 */
const servers: [app: string, url: string][] = [
  ['registration', `${ENTRY}/login`],
  ['checkin', 'http://localhost:3002/checkin/login'],
  ['rollcall', 'http://localhost:3003/rollcall/login'],
  ['admin', 'http://localhost:3004/admin/login'],
  ['data-tools', 'http://localhost:3005/data-tools/login'],
  ['smallgroups', 'http://localhost:3006/groups/login'],
  ['parents', 'http://localhost:3007/privacy'],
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
    command: `npm run dev -w @kids/${app}`,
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
