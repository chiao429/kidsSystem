import { siteMenuFor } from '@kids/schema';
import { Shell } from '@kids/ui';
import { logout, requireSession } from '@kids/auth/next';
import { rollcallPath } from '@/modules/rollcall/path';

export const dynamic = 'force-dynamic';

async function logoutAction() {
  'use server';
  logout();
}

export default function MainLayout({ children }: { children: React.ReactNode }) {
  const session = requireSession({ permission: 'rollcall' });
  return (
    <Shell home={rollcallPath('/')} title="點名系統" brand="#315bc7" menu={siteMenuFor(session.permissions)} user={session.name} logoutAction={logoutAction}>
      {children}
    </Shell>
  );
}
