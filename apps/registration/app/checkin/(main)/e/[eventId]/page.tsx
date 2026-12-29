import { CheckInBoard } from '@/modules/checkin/components/CheckInBoard';
import { requireSession } from '@kids/auth/next';
import { loadBoard } from '@/modules/checkin/lib/board';

export default async function CheckInPage({ params, searchParams }: { params: { eventId: string }; searchParams: { checkin?: string } }) {
  requireSession({ permission: 'checkin', eventId: params.eventId });
  // 現場報名完成後帶回來的報名ID：進到看板就直接幫這些孩子報到
  const autoCheckIn = (searchParams.checkin ?? '').split(',').filter((id) => /^R-\d{8}-[A-Z0-9]{6}$/.test(id)).slice(0, 20);
  // 報名可能是另一個服務實例寫入的，這裡的快取不會知道：剛報名回來時一律讀最新資料
  const board = await loadBoard(params.eventId, '', { fresh: autoCheckIn.length > 0 });
  return <CheckInBoard eventId={params.eventId} initial={board} autoCheckIn={autoCheckIn} />;
}
