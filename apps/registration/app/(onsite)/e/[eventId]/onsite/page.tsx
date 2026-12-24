import { notFound, redirect } from 'next/navigation';
import { getSession, requireSession } from '@kids/auth/next';
import { OnsiteFlow } from '@/components/OnsiteFlow';
import { getEvent } from '@kids/registration-core/lib/events';
import { formProps } from '@kids/registration-core/lib/form-props';
import { isStaff } from '@kids/registration-core/lib/family-auth';

/** 報到系統「＋ 現場報名」進來的頁面：限同工使用，報名完成後回到報到系統直接報到 */
export default async function OnsitePage({ params }: { params: { eventId: string } }) {
  const event = await getEvent(params.eventId);
  if (!event) notFound();
  if (!getSession()) redirect(`/login?next=${encodeURIComponent(`/e/${params.eventId}/onsite`)}`);
  // 已登入但沒有這場活動的權限：由 requireSession 導向說明頁
  if (!isStaff(event.活動ID)) requireSession({ permission: 'checkin', eventId: event.活動ID });
  return (
    <>
      <a href={`/checkin/e/${params.eventId}`} className="rb-back">
        <span aria-hidden>←</span> 回報到
      </a>
      <h1 className="text-xl font-bold">
        {event.名稱}｜<span className="text-amber-600">現場報名</span>
      </h1>
      <OnsiteFlow formProps={await formProps(event)} />
    </>
  );
}
