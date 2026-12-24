import { Card, Field, Input } from '@kids/ui';
import { SubmitButton } from '@kids/ui/client';
import { requireSession } from '@kids/auth/next';
import { isDate, today } from '@/modules/smallgroups/lib/data';
import { lineConfigured, lineGroupId } from '@/modules/smallgroups/lib/line';
import { buildReport } from '@/modules/smallgroups/lib/report';
import { ReportActions } from '@/modules/smallgroups/components/ReportActions';

export const dynamic = 'force-dynamic';

/** LINE 統計：預覽某天的小組人數（推播格式）、複製、立即推送（推播群組由機器人加入 LINE 群組時自動記下） */
export default async function ReportPage({ searchParams }: { searchParams: { date?: string } }) {
  const session = requireSession({ permission: 'smallgroups' });
  const canManage = session.permissions.includes('smallgroup-settings');
  const date = isDate(searchParams.date) ? searchParams.date! : today();
  const [report, groupId] = await Promise.all([buildReport(date), lineGroupId()]);
  return (
    <>
      <h1 className="text-2xl font-bold">LINE 統計</h1>
      <Card title="小組人數統計">
        <form className="mb-3 flex flex-wrap items-end gap-2">
          <Field label="日期">
            <Input type="date" name="date" defaultValue={date} />
          </Field>
          <SubmitButton size="sm" variant="secondary">
            查看
          </SubmitButton>
        </form>
        <pre className="whitespace-pre-wrap rounded-2xl bg-gray-50 p-4 text-sm leading-6">{report.text}</pre>
        <ReportActions date={date} text={report.text} canPush={canManage && !!groupId && lineConfigured()} />
        <p className="mt-2 text-xs text-gray-500">
          每週日 11:40 自動推送當天的統計到 LINE 群組。週日人數來自點名（新朋友＝第一次在該小組出席；同工＝負責人人數），線上人數由組長在點名頁填寫；其他未統計到＝當天有報到但沒有小組的孩子。
        </p>
      </Card>
    </>
  );
}
