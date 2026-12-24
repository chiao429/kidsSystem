/**
 * 檢查解耦規則：
 *
 * 1. apps 之間不可互相 import
 * 2. 同工入口（apps/registration）裡的模組：
 *    - 模組之間不可互相 import；app/<系統> 只能用自己的模組，入口自己的頁面不可用任何模組
 *    - 資料表只在 lib/tables.ts 建立，而且只能用自己的系統名稱（寫入權責檢查靠它）
 *    - 站內路徑一律用模組的 path.ts 產生：少了前綴，/e/… 會被轉到家長端，revalidatePath 則會悄悄失效
 * 3. 同工系統（含舊的獨立 app）的每個頁面與 Route Handler 都要自己檢查權限，而且在讀資料之前。
 *    Next.js 會同時產生 layout 與頁面，只在 layout 檢查時，頁面資料會夾在轉址的回應裡送給未登入的人
 *
 * 可用 --root <資料夾> 指定要檢查的位置（測試用）。
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootArg = process.argv.indexOf('--root');
const root = rootArg > 0 ? resolve(process.argv[rootArg + 1]) : fileURLToPath(new URL('..', import.meta.url));
const violations = [];

/** 模組名稱（＝ SystemName）→ 網址第一段 */
const MODULES = { admin: 'admin', checkin: 'checkin', rollcall: 'rollcall', 'data-tools': 'data-tools', smallgroups: 'groups' };
const HOST = join(root, 'apps', 'registration');

function sources(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    if (name === 'node_modules' || name === '.next') return [];
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return sources(p);
    return /\.(ts|tsx|js|mjs)$/.test(name) ? [p] : [];
  });
}

/** import … from、import '…'、export … from、動態 import()、require() */
const importsOf = (src) => [...src.matchAll(/(?:\bfrom|\bimport|\bimport\s*\(|\brequire\s*\()\s*['"]([^'"]+)['"]/g)].map((m) => m[1]);
const report = (file, message) => violations.push(`${relative(root, file)} → ${message}`);

// 1. apps 之間
const apps = readdirSync(join(root, 'apps')).filter((a) => statSync(join(root, 'apps', a)).isDirectory());
for (const app of apps) {
  const home = join(root, 'apps', app);
  for (const file of sources(home)) {
    for (const spec of importsOf(readFileSync(file, 'utf8'))) {
      const outside = spec.startsWith('.') && !resolve(dirname(file), spec).startsWith(home + sep);
      if (outside || apps.some((a) => a !== app && (spec === `@kids/${a}` || spec.startsWith(`@kids/${a}/`) || spec.includes(`apps/${a}/`)))) report(file, `不可 import 其他 app：${spec}`);
    }
  }
}

// 2. 入口裡的模組
/** 檔案屬於哪個模組；null＝入口自己的頁面，undefined＝模組共用的工具（modules/*.ts） */
function ownerOf(file) {
  const [top, name, ...rest] = relative(HOST, file).split(sep);
  if (top === 'modules') return rest.length ? name : undefined;
  if (top === 'app') return Object.keys(MODULES).find((m) => MODULES[m] === name) ?? null;
  return null;
}
for (const file of sources(HOST)) {
  const src = readFileSync(file, 'utf8');
  const owner = ownerOf(file);
  for (const spec of importsOf(src)) {
    const target = spec.startsWith('@/') ? join(HOST, spec.slice(2)) : spec.startsWith('.') ? resolve(dirname(file), spec) : null;
    if (!target) continue;
    const [top, name, ...rest] = relative(HOST, target).split(sep);
    if (top === 'modules' && rest.length && name !== owner) report(file, `不可 import 其他模組：${spec}`);
    if (top === 'app' && owner !== undefined && ownerOf(target) !== owner) report(file, `不可 import 其他系統的頁面：${spec}`);
  }
  if (!owner) continue;

  if (/new SheetTable\(/.test(src)) {
    if (!file.endsWith(join('modules', owner, 'lib', 'tables.ts'))) report(file, '資料表只能在模組的 lib/tables.ts 建立');
    const constants = Object.fromEntries([...src.matchAll(/const (\w+) = '([^']+)' as const/g)].map((m) => [m[1], m[2]]));
    for (const [, id] of src.matchAll(/new SheetTable\([^,()]+,\s*\w+,\s*([^,)]+)/g)) {
      const system = constants[id.trim()] ?? id.trim().replace(/['"]/g, '');
      if (system !== owner) report(file, `資料表只能用自己的系統名稱「${owner}」，不能用「${system}」`);
    }
  }

  // 導向、更新畫面、連結裡直接寫的 '/…'；另外抓放進變數的活動、小組等網址
  const direct = /(?:\b(?:revalidatePath|redirect|permanentRedirect|push|replace|prefetch|withBase)\(\s*|\b(?:href|action|redirectTo)=\{?\s*)(['"`]\/[^'"`]*)/g;
  const literal = /(?<!Path\(\s*)(?<!parentUrl\(\s*)(['"`]\/(?:e|g|events|families|accounts|roles|setup|signatures)(?:\/|['"`?])[^'"`]*)/g;
  const found = new Set([...src.matchAll(direct), ...src.matchAll(literal)].map((m) => m[1].slice(1)));
  for (const path of found) {
    // 現場報名與同工入口是入口自己的頁面，不屬於任何模組
    if (/^\/e\/\$\{[^}]+\}\/onsite$/.test(path) || path === '/staff') continue;
    report(file, `站內路徑要用 modules/${owner}/path.ts 的函式：${path}`);
  }
}

// 3. 頁面與 Route Handler 自己檢查權限
const STAFF_PAGES = [
  ...Object.values(MODULES).map((zone) => join(HOST, 'app', zone)),
  ...Object.keys(MODULES).map((app) => join(root, 'apps', app, 'app')),
];
/** 登入前就要能看的頁面 */
const PUBLIC_PAGES = new Set(['login', 'password', 'forbidden']);
/** 給排程、LINE 等外部服務用的端點不看登入，改用金鑰或簽章 */
const API_GUARD = /\brequireSession(?:OrThrow)?\(|\bcheckBearer\(|\bverifyLineSignature\(|\bLINE_CRON_TOKEN\b/;
for (const file of STAFF_PAGES.flatMap(sources)) {
  const name = file.split(sep).at(-1);
  const src = readFileSync(file, 'utf8');
  // 從函式開頭到第一個頂層的 }
  const bodies = (pattern) => [...src.matchAll(pattern)].map((m) => src.slice(m.index).split(/\n}(?=\r?\n|$)/)[0]);
  if (name === 'page.tsx' && !PUBLIC_PAGES.has(file.split(sep).at(-2))) {
    const [body = ''] = bodies(/^export default /gm);
    const guard = body.search(/\brequireSession\(/);
    const read = body.search(/\bawait\b/);
    if (guard < 0 || (read >= 0 && read < guard)) report(file, '頁面要在讀資料之前自己呼叫 requireSession（只有 layout 檢查擋不住資料）');
  }
  if (name === 'route.ts') {
    const handlers = bodies(/^export (?:async )?(?:function|const) (?:GET|POST|PUT|PATCH|DELETE)\b/gm);
    if (!handlers.length || handlers.some((b) => !API_GUARD.test(b))) report(file, 'Route Handler 要自己檢查權限');
  }
}

if (violations.length) {
  console.error('❌ 違反解耦規則：\n' + [...new Set(violations)].join('\n'));
  process.exit(1);
}
console.log('✅ app 與模組的邊界、站內路徑、頁面權限檢查都正確');
