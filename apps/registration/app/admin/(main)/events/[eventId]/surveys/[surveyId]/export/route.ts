import { requireSession } from '@kids/auth/next';
import { parseQuestions, type Answers } from '@kids/schema';
import { csvResponse } from '@/modules/admin/lib/csv';
import { getEvent } from '@/modules/admin/lib/events';
import { surveyResponses, surveys } from '@/modules/admin/lib/tables';

export const dynamic = 'force-dynamic';

export async function GET(_req: Request, { params }: { params: { eventId: string; surveyId: string } }) {
  requireSession({ permission: 'admin', eventId: params.eventId });
  const event = await getEvent(params.eventId);
  const survey = await surveys(event.活動ID).findById(params.surveyId);
  if (!survey) return new Response('Not found', { status: 404 });
  const questions = parseQuestions(survey.題目JSON);
  const rows = (await surveyResponses(event.活動ID).all())
    .filter((r) => r.問卷ID === survey.問卷ID)
    .map((r) => {
      let a: Answers = {};
      try {
        a = JSON.parse(r.答案JSON);
      } catch {
        /* 壞掉的回覆留白 */
      }
      return [r.時間, r.家庭ID, ...questions.map((q) => (Array.isArray(a[q.id]) ? (a[q.id] as string[]).join('、') : a[q.id] ?? ''))];
    });
  return csvResponse([['時間', '家庭ID', ...questions.map((q) => q.title)], ...rows], `${survey.標題}_回覆.csv`);
}
