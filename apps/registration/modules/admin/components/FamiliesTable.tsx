'use client';

import { useEffect, useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Alert, Badge, Button, Table } from '@kids/ui';
import { DeleteButton } from '@/modules/admin/components/DeleteButton';
import { deleteHousehold, deleteHouseholds } from '@/modules/admin/lib/family-actions';
import { adminPath } from '@/modules/admin/path';

export type FamilyRow = { id: string; contact: string; phone: string; names: string[]; test: boolean };

/** 家庭列表：可勾選多筆一次刪除（直接刪除，不是封存；還有報名的家庭會略過） */
export function FamiliesTable({ rows }: { rows: FamilyRow[] }) {
  const router = useRouter();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [pending, startTransition] = useTransition();

  // 列表變動（搜尋、刪除後重新整理）時，移除已不在畫面上的勾選
  const visible = useMemo(() => new Set(rows.map((r) => r.id)), [rows]);
  useEffect(() => {
    setSelected((prev) => {
      const next = new Set([...prev].filter((id) => visible.has(id)));
      return next.size === prev.size ? prev : next;
    });
  }, [visible]);

  const allChecked = rows.length > 0 && rows.every((r) => selected.has(r.id));
  const someChecked = selected.size > 0 && !allChecked;
  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const toggleAll = () => setSelected(allChecked ? new Set() : new Set(rows.map((r) => r.id)));

  const chosen = rows.filter((r) => selected.has(r.id));
  const run = () =>
    startTransition(async () => {
      const res = await deleteHouseholds([...selected]);
      if (res.error) {
        setError(res.error);
        if (res.deleted > 0) router.refresh();
        return;
      }
      setOpen(false);
      setNotice(`已刪除 ${res.deleted} 個家庭`);
      setSelected(new Set());
      router.refresh();
    });

  return (
    <>
      <div className="mb-2 flex min-h-9 flex-wrap items-center gap-3">
        <Button
          size="sm"
          variant="danger"
          disabled={selected.size === 0}
          onClick={() => {
            setError('');
            setNotice('');
            setOpen(true);
          }}
        >
          刪除勾選的家庭{selected.size > 0 && `（${selected.size}）`}
        </Button>
        {selected.size > 0 && (
          <button type="button" className="text-sm text-gray-500 underline" onClick={() => setSelected(new Set())}>
            取消勾選
          </button>
        )}
        {notice && <span className="text-sm text-green-700">{notice}</span>}
      </div>
      <Table
        head={[
          <input
            key="all"
            type="checkbox"
            aria-label="全選"
            className="h-4 w-4 align-middle"
            checked={allChecked}
            ref={(el) => {
              if (el) el.indeterminate = someChecked;
            }}
            onChange={toggleAll}
          />,
          '主要聯絡人',
          '電話',
          '成員',
          '家庭ID',
          '',
        ]}
      >
        {rows.map((h) => (
          <tr key={h.id} className={selected.has(h.id) ? 'bg-red-50' : undefined}>
            <td className="w-8 px-2 py-1.5">
              <input
                type="checkbox"
                aria-label={`勾選 ${h.contact || h.id}`}
                className="h-4 w-4 align-middle"
                checked={selected.has(h.id)}
                onChange={() => toggle(h.id)}
              />
            </td>
            <td className="px-2 py-1.5">
              <Link href={adminPath(`/families/${h.id}`)} className="text-[#315bc7] underline">
                {h.contact || '（未填）'}
              </Link>
              {h.test && (
                <span className="ml-2">
                  <Badge tone="amber">測試</Badge>
                </span>
              )}
            </td>
            <td className="px-2 py-1.5 tabular-nums">{h.phone}</td>
            <td className="px-2 py-1.5">{h.names.join('、')}</td>
            <td className="px-2 py-1.5 font-mono text-xs text-gray-500">{h.id}</td>
            <td className="px-2 py-1.5 text-right">
              {/* 直接刪除家庭與成員（不是封存）；還有報名時會擋下 */}
              <DeleteButton
                title={`刪除 ${h.contact || h.id} 的家庭？`}
                description={`會直接刪除家庭資料與成員（${h.names.join('、') || '無'}），無法復原。`}
                action={() => deleteHousehold(h.id)}
              />
            </td>
          </tr>
        ))}
      </Table>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="alertdialog" aria-modal="true">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 text-left shadow-xl">
            <p className="text-lg font-bold">刪除勾選的 {chosen.length} 個家庭？</p>
            <p className="mt-2 text-sm text-gray-600">會直接刪除這些家庭資料與所有成員，無法復原。還有報名的家庭會略過不刪。</p>
            <ul className="mt-3 max-h-48 list-disc overflow-y-auto pl-5 text-sm text-gray-700">
              {chosen.map((h) => (
                <li key={h.id}>
                  {h.contact || h.id}
                  {h.names.length > 0 && <span className="text-gray-500">（{h.names.join('、')}）</span>}
                </li>
              ))}
            </ul>
            {error && (
              <div className="mt-3 text-sm">
                <Alert>{error}</Alert>
              </div>
            )}
            <div className="mt-6 flex justify-end gap-2">
              <Button variant="secondary" autoFocus onClick={() => setOpen(false)}>
                {error ? '關閉' : '返回'}
              </Button>
              {!error && (
                <Button variant="danger" onClick={run} disabled={pending || chosen.length === 0}>
                  {pending ? '刪除中…' : '確認刪除'}
                </Button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
