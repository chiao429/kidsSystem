const path = require('path');

/**
 * registration 是同工端的統一入口（root zone）：自己處理 /login、/import、/staff、現場報名（/e/:id/onsite）。
 *
 * 其餘系統的程式已搬進 app/<系統> 與 modules/<系統>，由 MERGED_ZONES 決定哪些啟用（逗號分隔的路徑名稱，
 * 例如 data-tools,rollcall；all 表示全部）。沒有列入的仍轉送到獨立部署的舊 app。
 * 兩者都在 build 時決定；步驟見 docs/plans/staff-app-merge-plan.md。
 */
const allZones = [
  ['/admin', process.env.ADMIN_ORIGIN],
  ['/checkin', process.env.CHECKIN_ORIGIN],
  ['/rollcall', process.env.ROLLCALL_ORIGIN],
  ['/data-tools', process.env.DATA_TOOLS_ORIGIN],
  ['/groups', process.env.SMALLGROUPS_ORIGIN],
];
const requested = (process.env.MERGED_ZONES ?? '').split(',').map((s) => s.trim()).filter(Boolean);
const names = allZones.map(([zone]) => zone.slice(1));
const unknown = requested.filter((n) => n !== 'all' && !names.includes(n));
// 打錯字會讓該系統悄悄留在舊服務，直接讓 build 失敗
if (unknown.length) throw new Error(`MERGED_ZONES 有未知的系統：${unknown.join(', ')}（可用：all, ${names.join(', ')}）`);
const merged = names.filter((n) => requested.includes('all') || requested.includes(n));
const zones = allZones.filter(([zone, origin]) => !merged.includes(zone.slice(1)) && !!origin);

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Docker 部署：輸出可獨立執行的 server（monorepo 需追蹤到 repo 根目錄的套件）
  output: 'standalone',
  transpilePackages: ['@kids/schema', '@kids/sheets-core', '@kids/auth', '@kids/ui', '@kids/registration-core'],
  // 左側選單用：這些路徑由本 app 處理，換頁時只換內容；其他系統要整頁導向
  env: { NEXT_PUBLIC_LOCAL_PATHS: ['/staff', '/import', ...merged.map((n) => `/${n}`)].join(',') },
  experimental: {
    // Next 14 換頁時預設沿用 30 秒內看過的畫面；同工會在報到、點名之間來回切換，一律重新讀取
    staleTimes: { dynamic: 0 },
    serverComponentsExternalPackages: ['mongodb'],
    outputFileTracingRoot: path.join(__dirname, '../..'),
  },
  // 家長頁已拆到 apps/parents（家長網址）：舊連結轉過去；現場報名（/e/:id/onsite）留在這裡
  async redirects() {
    const parent = (process.env.NEXT_PUBLIC_PARENT_URL ?? '').replace(/\/+$/, '');
    // 已併入的系統不再有自己的登入、改密碼、無權限頁（query 會自動保留，例如 ?next=）
    const shared = merged.flatMap((n) => ['login', 'password', 'forbidden'].map((page) => ({ source: `/${n}/${page}`, destination: `/${page}`, permanent: false })));
    if (!parent) return shared;
    return [
      ...shared,
      { source: '/qr', destination: `${parent}/qr`, permanent: false },
      { source: '/privacy', destination: `${parent}/privacy`, permanent: false },
      { source: '/e/:eventId', destination: `${parent}/e/:eventId`, permanent: false },
      { source: '/e/:eventId/:page((?!onsite$).*)', destination: `${parent}/e/:eventId/:page`, permanent: false },
    ];
  },
  async rewrites() {
    return {
      // 目的 app 設有相同的 basePath，因此轉送時保留路徑前綴
      beforeFiles: zones.flatMap(([path, origin]) => {
        const target = origin.replace(/\/+$/, '');
        return [
          { source: path, destination: `${target}${path}` },
          { source: `${path}/:path*`, destination: `${target}${path}/:path*` },
        ];
      }),
    };
  },
};

module.exports = nextConfig;
