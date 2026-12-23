import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: '思麥特基地X夢夢基地｜點名系統',
  description: '人員點名、即時統計、產生報表',
};

export default function ModuleLayout({ children }: { children: React.ReactNode }) {
  return children;
}
