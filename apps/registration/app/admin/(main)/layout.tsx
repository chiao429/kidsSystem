import { siteMenuFor } from '@kids/schema';
import { Shell } from '@kids/ui';
import { logout, requireSession } from '@kids/auth/next';
import { adminPath } from '@/modules/admin/path';

export const dynamic = 'force-dynamic';

async function logoutAction() {
  'use server';
  logout();
}

export default function MainLayout({ children }: { children: React.ReactNode }) {
  const session = requireSession({ permission: 'admin' });
  // 左側選單所有系統共用，只顯示角色有勾選的項目
  return (
    <Shell home={adminPath('/')} title="系統管理後台" brand="#315bc7" menu={siteMenuFor(session.permissions)} user={session.name} logoutAction={logoutAction}>
      {children}
    </Shell>
  );
}
