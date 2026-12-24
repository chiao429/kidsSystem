import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: '思麥特基地X夢夢基地｜報到系統',
  description: '報到資格驗證、報到課程管理、現場報到作業',
};

export default function ModuleLayout({ children }: { children: React.ReactNode }) {
  return children;
}
