'use server';

import { revalidatePath } from 'next/cache';
import { requireSession } from '@kids/auth/next';
import { HouseholdTable, MemberTable, RegistrationStatus, isArchivedEvent, nowString } from '@kids/schema';
import type { FormResult } from '@kids/ui/client';
import { events, households, members, registrations } from './tables';
import { adminPath } from '@/modules/admin/path';

/** PIN 相關欄位不在表單上（只能用「重設 PIN」清空），否則儲存聯絡資料時會被當成空白而清掉 */
const PIN_FIELDS = ['PIN雜湊', 'PIN錯誤次數', 'PIN鎖定至'] as const;
const HOUSEHOLD_FIELDS = (HouseholdTable.updatableBy?.admin ?? []).filter((h) => h !== '更新時間' && !(PIN_FIELDS as readonly string[]).includes(h));
const MEMBER_FIELDS = (MemberTable.updatableBy?.admin ?? []).filter((h) => h !== '更新時間');

/** 表單欄位 name（必須是英文：Next 14 Server Action 會把中文 name 解壞，送來的值變空白） */
const HOUSEHOLD_FORM_NAMES: Record<string, string> = { 主要聯絡人: 'contact', 電話: 'phone', Email: 'email', 地址: 'address', 測試: 'test' };
const MEMBER_FORM_NAMES: Record<string, string> = {
  姓名: 'name', 性別: 'gender', 生日: 'birthday', 年級: 'grade', 學校: 'school', 類型: 'type', 特殊需求: 'needs',
};

/** 只送出有變動的欄位；表單沒有送出的欄位一律不動（避免被當成空白清掉） */
function diff<T extends string>(fields: readonly T[], formData: FormData, current: Record<string, string>, names: Record<string, string>) {
  const changes: Partial<Record<T | '更新時間', string>> = {};
  for (const f of fields) {
    const key = names[f];
    if (!key || !formData.has(key)) continue;
    const v = String(formData.get(key) ?? '').trim().slice(0, 200);
    if (v !== (current[f] ?? '')) changes[f] = v;
  }
  if (Object.keys(changes).length > 0) changes.更新時間 = nowString();
  return changes;
}

export async function saveHousehold(家庭ID: string, _: FormResult, formData: FormData): Promise<FormResult> {
  requireSession({ permission: 'families' });
  const current = await households().findById(家庭ID, { fresh: true });
  if (!current) return { error: '找不到此家庭' };
  const changes = diff(HOUSEHOLD_FIELDS, formData, current, HOUSEHOLD_FORM_NAMES);
  if (Object.keys(changes).length === 0) return { message: '沒有變更' };
  // 「測試」欄是後來加的，寫入前先確認欄位存在
  if ('測試' in changes) await households().ensure();
  await households().updateByIds([{ id: 家庭ID, changes }]);
  revalidatePath(adminPath(`/families/${家庭ID}`));
  return { message: '已儲存家庭資料' };
}

/** 重設 PIN：清空 PIN 與鎖定，家長下次用孩子的全名＋生日驗證後重新設定 */
export async function resetHouseholdPin(家庭ID: string) {
  requireSession({ permission: 'families' });
  await households().ensure();
  await households().updateByIds([{ id: 家庭ID, changes: { PIN雜湊: '', PIN錯誤次數: '0', PIN鎖定至: '', 更新時間: nowString() } }]);
  revalidatePath(adminPath(`/families/${家庭ID}`));
}

export async function saveMember(成員ID: string, _: FormResult, formData: FormData): Promise<FormResult> {
  requireSession({ permission: 'families' });
  const current = await members().findById(成員ID, { fresh: true });
  if (!current) return { error: '找不到此成員' };
  const changes = diff(MEMBER_FIELDS, formData, current, MEMBER_FORM_NAMES);
  if (Object.keys(changes).length === 0) return { message: '沒有變更' };
  await members().updateByIds([{ id: 成員ID, changes }]);
  revalidatePath(adminPath(`/families/${current.家庭ID}`));
  return { message: `已儲存 ${changes.姓名 ?? current.姓名}` };
}

/** 成員ID → 在還沒封存的活動中有進行中報名的活動名稱（刪除前檢查用） */
async function activeEventsByMember(成員IDs: string[]): Promise<Map<string, string[]>> {
  const ids = new Set(成員IDs);
  const result = new Map<string, string[]>();
  if (ids.size === 0) return result;
  const list = (await events().all()).filter((e) => !isArchivedEvent(e));
  await Promise.all(
    list.map(async (e) => {
      const regs = await registrations(e.活動ID).all({ fresh: true }).catch(() => []);
      for (const r of regs) {
        if (!ids.has(r.成員ID) || r.狀態 === RegistrationStatus.Cancelled) continue;
        const names = result.get(r.成員ID) ?? [];
        if (!names.includes(e.名稱)) names.push(e.名稱);
        result.set(r.成員ID, names);
      }
    }),
  );
  return result;
}

/** 在還沒封存的活動有進行中報名的活動名稱（刪除前檢查用） */
async function activeEventsOf(成員IDs: string[]): Promise<string[]> {
  return [...new Set([...(await activeEventsByMember(成員IDs)).values()].flat())];
}

/**
 * 直接刪除成員（不是封存，無法復原）。
 * 在還沒封存的活動有進行中的報名時不能刪，請先到該活動的「報名」把報名取消；已取消的報名紀錄保留姓名供查詢。
 */
export async function deleteMember(成員ID: string): Promise<{ error?: string }> {
  requireSession({ permission: 'families' });
  const current = await members().findById(成員ID, { fresh: true });
  if (!current) return { error: '找不到此成員' };
  const active = await activeEventsOf([成員ID]);
  if (active.length) return { error: `${current.姓名} 在「${active.join('」、「')}」還有報名，請先到該活動的「報名」取消後再刪除` };
  await members().deleteByIds([成員ID]);
  revalidatePath(adminPath(`/families/${current.家庭ID}`));
  revalidatePath(adminPath('/families'));
  return {};
}

/** 直接刪除家庭與所有成員（無法復原）；任何成員還有進行中的報名時不能刪 */
export async function deleteHousehold(家庭ID: string): Promise<{ error?: string }> {
  requireSession({ permission: 'families' });
  const current = await households().findById(家庭ID, { fresh: true });
  if (!current) return { error: '找不到此家庭' };
  const mm = (await members().all({ fresh: true })).filter((m) => m.家庭ID === 家庭ID);
  const active = await activeEventsOf(mm.map((m) => m.成員ID));
  if (active.length) return { error: `這個家庭在「${active.join('」、「')}」還有報名，請先到該活動的「報名」取消後再刪除` };
  await members().deleteByIds(mm.map((m) => m.成員ID));
  await households().deleteByIds([家庭ID]);
  revalidatePath(adminPath('/families'));
  return {};
}

/**
 * 一次刪除多個家庭與其所有成員（無法復原）。
 * 有成員還有進行中報名的家庭會略過（其他照常刪除），並在 error 列出被略過的家庭。
 */
export async function deleteHouseholds(家庭IDs: string[]): Promise<{ error?: string; deleted: number }> {
  requireSession({ permission: 'families' });
  const wanted = new Set(家庭IDs.map((id) => String(id)).filter(Boolean));
  if (wanted.size === 0) return { error: '請先勾選要刪除的家庭', deleted: 0 };
  const [hh, allMembers] = await Promise.all([households().all({ fresh: true }), members().all({ fresh: true })]);
  const targets = hh.filter((h) => wanted.has(h.家庭ID));
  const mm = allMembers.filter((m) => wanted.has(m.家庭ID));
  const active = await activeEventsByMember(mm.map((m) => m.成員ID));

  const blocked: string[] = [];
  const okHouseholds: string[] = [];
  const okMembers: string[] = [];
  for (const h of targets) {
    const own = mm.filter((m) => m.家庭ID === h.家庭ID);
    const evs = [...new Set(own.flatMap((m) => active.get(m.成員ID) ?? []))];
    if (evs.length) {
      blocked.push(`${h.主要聯絡人 || h.家庭ID}（${evs.join('、')}）`);
      continue;
    }
    okHouseholds.push(h.家庭ID);
    okMembers.push(...own.map((m) => m.成員ID));
  }
  if (okMembers.length) await members().deleteByIds(okMembers);
  if (okHouseholds.length) await households().deleteByIds(okHouseholds);
  revalidatePath(adminPath('/families'));
  if (blocked.length) {
    return {
      deleted: okHouseholds.length,
      error: `${okHouseholds.length ? `已刪除 ${okHouseholds.length} 個家庭；` : ''}以下家庭還有報名，未刪除，請先到該活動的「報名」取消：${blocked.join('；')}`,
    };
  }
  return { deleted: okHouseholds.length };
}
