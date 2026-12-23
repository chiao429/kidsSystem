import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: '思麥特基地X夢夢基地｜系統管理後台',
  description: '活動與規則設定、帳號、時間表、問卷、報表',
};

export default function ModuleLayout({ children }: { children: React.ReactNode }) {
  return children;
}
