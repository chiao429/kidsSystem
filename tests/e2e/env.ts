import { DATA_DIR } from './fixtures';

/**
 * 測試用的環境變數，會蓋過各 app 的 .env.local：固定使用 tests/e2e/.data 的本機 JSON，
 * 並清空所有外部服務的設定，確保測試不會連到真的資料庫、試算表或 LINE。
 */
export const ENTRY = 'http://localhost:3001';
export const env = {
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
