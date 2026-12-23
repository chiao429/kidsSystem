import { siteMenuFor } from '@kids/schema';
import { Shell } from '@kids/ui';
import { logout, requireSession } from '@kids/auth/next';
import { dataToolsPath } from '@/modules/data-tools/path';

export const dynamic = 'force-dynamic';

async function logoutAction() {
  'use server';
  logout();
}

export default function MainLayout({ children }: { children: React.ReactNode }) {
  const session = requireSession({ permission: 'data-tools' });
  return (
    <Shell home={dataToolsPath('/')} title="資料整理" brand="#0d9488" menu={siteMenuFor(session.permissions)} user={session.name} logoutAction={logoutAction}>
      {children}
    </Shell>
  );
}
