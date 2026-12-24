import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

/** 建一個只有指定檔案的假專案，回傳檢查結果 */
function check(files: Record<string, string>) {
  const root = mkdtempSync(path.join(tmpdir(), 'boundaries-'));
  try {
    for (const [name, src] of Object.entries(files)) {
      const file = path.join(root, 'apps', name);
      mkdirSync(path.dirname(file), { recursive: true });
      writeFileSync(file, src);
    }
    const r = spawnSync('node', ['scripts/check-boundaries.mjs', '--root', root], { encoding: 'utf8' });
    return { ok: r.status === 0, output: r.stdout + r.stderr };
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}
const R = 'registration';

test('自己模組內的用法可以通過', () => {
  const r = check({
    [`${R}/app/groups/page.tsx`]: `import { x } from '@/modules/smallgroups/lib/a';\n<Link href={groupsPath('/settings')} />;\n<a href={parentUrl(\`/e/\${id}\`)} />;\nexport default async function P() {\n  requireSession({});\n  await a();\n}`,
    [`${R}/app/admin/api/x/route.ts`]: `export async function POST(req) {\n  const denied = checkBearer(req, 'T');\n}`,
    'admin/app/login/page.tsx': 'export default function P() {}',
    [`${R}/modules/smallgroups/lib/tables.ts`]: `const S = 'smallgroups' as const;\nexport const a = () => new SheetTable('master', T, S, {});`,
    [`${R}/modules/checkin/components/B.tsx`]: '<a href={`/e/${eventId}/onsite`} />',
  });
  assert.equal(r.ok, true, r.output);
});

const bad: [name: string, file: string, src: string][] = [
  ['app 互相 import', 'parents/lib/a.ts', `import x from '@kids/registration/a';`],
  ['app 用相對路徑互相 import', 'parents/lib/a.ts', `import x from '../../registration/lib/a';`],
  ['模組互相 import', `${R}/modules/rollcall/lib/a.ts`, `import { x } from '@/modules/checkin/lib/a';`],
  ['模組用相對路徑互相 import', `${R}/modules/rollcall/lib/a.ts`, `import { x } from '../../checkin/lib/a';`],
  ['動態 import 其他模組', `${R}/modules/rollcall/lib/a.ts`, `const x = await import('@/modules/checkin/lib/a');`],
  ['頁面用了別的模組', `${R}/app/groups/page.tsx`, `import { x } from '@/modules/admin/lib/a';`],
  ['入口頁面用了模組', `${R}/app/staff/page.tsx`, `import { x } from '@/modules/admin/lib/a';`],
  ['用別人的系統名稱建資料表', `${R}/modules/rollcall/lib/tables.ts`, `const A = 'admin' as const;\nnew SheetTable('master', T, A);`],
  ['在 tables.ts 以外建資料表', `${R}/modules/rollcall/lib/a.ts`, `new SheetTable('master', T, 'rollcall');`],
  ['連結少了前綴', `${R}/app/rollcall/page.tsx`, '<Link href={`/e/${id}`} />'],
  ['revalidatePath 少了前綴', `${R}/modules/admin/lib/a.ts`, `revalidatePath('/');`],
  ['網址放進變數、少了前綴', `${R}/app/admin/page.tsx`, 'const base = `/events/${id}`;'],
  ['頁面沒有檢查權限', `${R}/app/admin/page.tsx`, 'export default async function P() {\n  await a();\n}'],
  ['讀完資料才檢查權限', `${R}/app/admin/page.tsx`, 'export default async function P() {\n  await a();\n  requireSession({});\n}'],
  ['只有表單動作檢查權限', `${R}/app/admin/page.tsx`, 'async function act() {\n  requireSession({});\n}\nexport default async function P() {\n  await a();\n}'],
  ['舊 app 的頁面沒有檢查權限', 'admin/app/(main)/page.tsx', 'export default async function P() {\n  await a();\n}'],
  ['Route Handler 沒有檢查權限', `${R}/app/admin/x/route.ts`, 'export async function GET() {}'],
];
for (const [name, file, src] of bad) {
  test(`會擋下：${name}`, () => assert.equal(check({ [`${R}/a.ts`]: '', 'parents/a.ts': '', [file]: src }).ok, false));
}
