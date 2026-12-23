import { Card, Empty, Table } from '@kids/ui';
import { requireSession } from '@kids/auth/next';
import { getEvent } from '@/modules/admin/lib/events';
import { logs } from '@/modules/admin/lib/tables';

export default async function LogsPage({ params }: { params: { eventId: string } }) {
  requireSession({ permission: 'admin', eventId: params.eventId });
  const event = await getEvent(params.eventId);
  const rows = (await logs(event.活動ID).all()).slice(-300).reverse();
  return (
    <Card title="操作日誌（最近 300 筆）">
      {rows.length === 0 ? (
        <Empty>尚無紀錄</Empty>
      ) : (
        <Table head={['時間', '系統', '操作者', '動作', '對象', '內容']}>
          {rows.map((r) => (
            <tr key={r.日誌ID}>
              <td className="whitespace-nowrap px-2 py-1.5 text-gray-500">{r.時間}</td>
              <td className="px-2 py-1.5">{r.系統}</td>
              <td className="px-2 py-1.5">{r.操作者}</td>
              <td className="px-2 py-1.5">{r.動作}</td>
              <td className="max-w-[12rem] truncate px-2 py-1.5 font-mono text-xs">{r.對象ID}</td>
              <td className="px-2 py-1.5">{r.內容}</td>
            </tr>
          ))}
        </Table>
      )}
    </Card>
  );
}
