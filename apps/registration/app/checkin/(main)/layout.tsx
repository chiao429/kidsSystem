import { siteMenuFor } from '@kids/schema';
import { Shell } from '@kids/ui';
import { logout, requireSession } from '@kids/auth/next';
import { checkinPath } from '@/modules/checkin/path';

export const dynamic = 'force-dynamic';

async function logoutAction() {
  'use server';
  logout();
}

export default function MainLayout({ children }: { children: React.ReactNode }) {
  const session = requireSession({ permission: 'checkin' });
  return (
    <Shell home={checkinPath('/')} title="報到系統" brand="#315bc7" menu={siteMenuFor(session.permissions)} user={session.name} logoutAction={logoutAction}>
      {children}
    </Shell>
  );
}
