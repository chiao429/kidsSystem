import { siteMenuFor } from '@kids/schema';
import { Shell } from '@kids/ui';
import { logout, requireSession } from '@kids/auth/next';
import { ensureSmallGroupTables } from '@/modules/smallgroups/lib/tables';
import { groupsPath } from '@/modules/smallgroups/path';

export const dynamic = 'force-dynamic';

async function logoutAction() {
  'use server';
  logout();
}

export default async function MainLayout({ children }: { children: React.ReactNode }) {
  const session = requireSession({ permission: 'smallgroups' });
  // 小組三張表第一次使用時建立（同一程序只做一次）
  await ensureSmallGroupTables();
  return (
    <Shell home={groupsPath('/')} title="小組系統" brand="#0f9d77" menu={siteMenuFor(session.permissions)} user={session.name} logoutAction={logoutAction}>
      {children}
    </Shell>
  );
}
