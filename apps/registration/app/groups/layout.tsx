import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: '思麥特基地X夢夢基地｜小組系統',
  description: '小組長期點名：出席、當天狀況、備註',
};

export default function ModuleLayout({ children }: { children: React.ReactNode }) {
  return children;
}
