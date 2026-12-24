import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: '思麥特基地X夢夢基地｜分組分隊',
  description: '分組、家庭/手足整理、分隊、名單匯出',
};

export default function ModuleLayout({ children }: { children: React.ReactNode }) {
  return <div className="min-h-screen bg-gray-50 text-gray-900">{children}</div>;
}
