import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { ALL_TABLES, EVENT_TABLES, MASTER_TABLES } from '../../packages/schema/src';
import { hashPassword } from '../../packages/auth/src/crypto';

/** 測試專用的資料夾；不會碰到開發用的 .local-sheets */
export const DATA_DIR = path.resolve(__dirname, '.data');

/** 只在測試資料裡有效的帳號 */
export const PASSWORD = 'e2e-Password-1';
export const ACCOUNTS = {
  admin: 'e2e-admin',
  manager: 'e2e-manager',
  /** 只負責紅隊 */
  staff: 'e2e-staff',
  disabled: 'e2e-disabled',
  /** 第一次登入要改密碼 */
  newcomer: 'e2e-newcomer',
} as const;

export const EVENT = { id: 'e2e-a', name: '測試活動甲' };
/** manager、staff 沒有權限的活動 */
export const OTHER_EVENT = { id: 'e2e-b', name: '測試活動乙' };
/** 報名已截止的活動；staff 沒有權限 */
export const CLOSED_EVENT = { id: 'e2e-c', name: '測試活動丙' };
export const RED = { id: 'G-RED', name: '紅隊' };
/** 測試小組；組員由測試加入 */
export const SMALL_GROUP = { id: 'SG-A', name: '測試小組' };
export const BLUE = { id: 'G-BLUE', name: '藍隊' };

/** 每位孩子只給一個測試用，測試之間互不影響 */
export const KIDS = {
  checkInAndCancel: '測試報到',
  duplicate: '測試重複',
  waitlist: '測試備取',
  absent: '測試缺席',
  rollA: '測試點名甲',
  rollB: '測試點名乙',
  move: '測試換隊',
  smallGroup: '測試組員',
} as const;
const TEAM_OF: Partial<Record<keyof typeof KIDS, string>> = { rollA: RED.id, rollB: RED.id, absent: BLUE.id };

type Row = Record<string, string>;
type Book = Record<string, string[][]>;

function book(defs: readonly { tab: string; headers: readonly string[] }[], data: Record<string, Row[]>): Book {
  for (const tab of Object.keys(data)) if (!defs.some((d) => d.tab === tab)) throw new Error(`沒有「${tab}」這張表`);
  return Object.fromEntries(
    defs.map((d) => [
      d.tab,
      [
        [...d.headers],
        ...(data[d.tab] ?? []).map((row) => {
          for (const h of Object.keys(row)) if (!d.headers.includes(h)) throw new Error(`「${d.tab}」沒有欄位「${h}」`);
          return d.headers.map((h) => row[h] ?? '');
        }),
      ],
    ]),
  );
}

/** 重建整份測試資料 */
export function seed() {
  rmSync(DATA_DIR, { recursive: true, force: true });
  mkdirSync(DATA_DIR, { recursive: true });
  const save = (id: string, b: Book) => writeFileSync(path.join(DATA_DIR, `${id}.json`), JSON.stringify(b, null, 1));

  const password = hashPassword(PASSWORD);
  const account = (帳號: string, 名稱: string, 角色: string, extra: Row = {}): Row => ({ 帳號, 名稱, 角色, 密碼雜湊: password, 啟用: 'Y', ...extra });
  const event = (e: { id: string; name: string }): Row => ({
    活動ID: e.id, 名稱: e.name, 版本: '兒童', 活動試算表: e.id, 開始日期: '2026-01-01', 結束日期: '2099-12-31', 狀態: '開放報名',
    報名規則: JSON.stringify({ groupTypes: ['小隊'], autoAccept: true }),
  });
  const kids = Object.entries(KIDS).map(([key, 姓名], i) => ({ key: key as keyof typeof KIDS, 姓名, no: i + 1 }));

  save('master', book(MASTER_TABLES, {
    帳號: [
      account(ACCOUNTS.admin, '測試管理員', 'admin', { 可管理活動: '*' }),
      account(ACCOUNTS.manager, '測試領袖', 'manager', { 可管理活動: EVENT.id }),
      account(ACCOUNTS.staff, '測試同工', 'staff', { 可管理活動: EVENT.id }),
      account(ACCOUNTS.disabled, '停用帳號', 'staff', { 啟用: 'N' }),
      account(ACCOUNTS.newcomer, '新同工', 'staff', { 可管理活動: EVENT.id, 需改密碼: 'Y' }),
    ],
    活動: [event(EVENT), event(OTHER_EVENT), { ...event(CLOSED_EVENT), 報名截止: '2026-01-01T00:00' }],
    小組: [{ 小組ID: SMALL_GROUP.id, 名稱: SMALL_GROUP.name, 基地: '思麥特', 排序: '1', 負責人: ACCOUNTS.staff, 狀態: '啟用' }],
    家庭: kids.map((k) => ({ 家庭ID: `H-${k.no}`, 主要聯絡人: `家長${k.no}`, 電話: `090000000${k.no}` })),
    成員: kids.map((k) => ({ 成員ID: `M-${k.no}`, 家庭ID: `H-${k.no}`, 姓名: k.姓名, 性別: '男', 年級: '二年級', 類型: '兒童' })),
  }));

  save(EVENT.id, book(EVENT_TABLES, {
    報名: kids.map((k) => ({
      報名ID: `R-${k.no}`, 序號: String(k.no), 成員ID: `M-${k.no}`, 家庭ID: `H-${k.no}`, 姓名: k.姓名, 年級: '二年級',
      報名類型: '一般報名', 狀態: k.key === 'waitlist' ? '備取' : '正取', 來源: '線上',
    })),
    分組: [RED, BLUE].map((g, i) => ({ 分組ID: g.id, 類型: '小隊', 名稱: g.name, 排序: String(i + 1) })),
    分組成員: [
      { 分組成員ID: 'GM-L', 分組ID: RED.id, 類型: '小隊', 成員ID: ACCOUNTS.staff, 姓名: '測試同工', 角色: '小隊長' },
      ...kids
        .filter((k) => TEAM_OF[k.key])
        .map((k) => ({ 分組成員ID: `GM-${k.no}`, 分組ID: TEAM_OF[k.key]!, 類型: '小隊', 成員ID: `M-${k.no}`, 姓名: k.姓名, 報名ID: `R-${k.no}`, 角色: '隊員' })),
    ],
  }));
  save(OTHER_EVENT.id, book(EVENT_TABLES, {}));
  save(CLOSED_EVENT.id, book(EVENT_TABLES, {}));
}

/** 直接讀儲存的資料，確認真的寫進去（不只是畫面有變） */
export function rowsOf(fileId: string, tab: (typeof ALL_TABLES)[number]['tab']): Row[] {
  const [head = [], ...rows] = (JSON.parse(readFileSync(path.join(DATA_DIR, `${fileId}.json`), 'utf8')) as Book)[tab] ?? [];
  return rows.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
}
