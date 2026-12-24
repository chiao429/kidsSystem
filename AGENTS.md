# AGENTS.md — 接手前先讀這頁

兒童活動管理平台。npm workspaces monorepo，Next.js 14（App Router、Server Actions、Tailwind），5 個共用 package。介面與註解一律繁體中文。

> **合併進行中**（[計畫](docs/plans/staff-app-merge-plan.md)）：同工系統的程式已搬進 `apps/registration`（`app/<系統>/`＋`modules/<系統>/`），**功能修改一律改這裡**。`apps/{admin,checkin,rollcall,data-tools,smallgroups}` 是凍結的舊版，只留著切換與退回，重大問題才兩邊都改。各環境用 `MERGED_ZONES` 決定哪些系統已切換。

## 結構

| 路徑 | 埠 | 做什麼 |
|---|---|---|
| `apps/parents` | 3007 | **家長端**（獨立部署、自己的網址）：活動頁、報名、家長登入、報到 QR、問卷、隱私權條款 |
| `apps/registration` | 3001 | **同工端**（所有同工系統，下面五個的程式都已搬入；沒列在 `MERGED_ZONES` 的才用 rewrites 轉送到舊 app）：同工登入、同工入口、現場報名（/e/:id/onsite）、舊資料匯入；舊的家長頁網址轉到家長端 |
| `apps/checkin` | 3002 | 活動當天報到（QR 掃描 / 搜尋）、儀表板 |
| `apps/rollcall` | 3003 | 小隊／課程依時段點名、統計 |
| `apps/admin` | 3004 | 活動、帳號、角色、分組、時間表、問卷、報表、Sheet 同步 |
| `apps/data-tools` | 3005 | 自動分隊、Excel 匯出 |
| `apps/smallgroups` | 3006 | 小組（長期、跨活動）點名：出席、當天狀況、備註；自動帶入當天報到的孩子。網址前綴 `/groups` |
| `packages/schema` | | **資料契約**：所有表的欄位、owner、狀態值、ID、角色（`src/tables.ts` 是核心） |
| `packages/sheets-core` | | 資料存取 `SheetTable`（MongoDB / Google Sheets / 本機 JSON） |
| `packages/auth` | | 登入、cookie `kids_session`、`requireSession` |
| `packages/ui` | | 純外觀元件、`withBase()` |
| `packages/registration-core` | | 家長端與同工端共用的報名程式：資料表、報名送出、PIN 驗證、報名表元件、家長端樣式 |

同工系統的程式位置（`/groups` 的模組叫 `smallgroups`）：

```text
apps/registration/app/<網址>/        頁面、Route Handler
apps/registration/modules/<模組>/    lib/（tables.ts、actions.ts…）、components/、path.ts
```

## 硬規則（違反 CI 會擋或執行時丟錯）

1. **app 之間、模組之間不可互相 import**，共用的放 `packages/*`（`npm run check:boundaries`）。模組只能在自己的 `lib/tables.ts`、用自己的系統名稱建立資料表。
2. **app 之間不互相呼叫 API**，只透過共用資料表交換資料。
3. **寫入權限**：每張表有 owner（只有 owner 能新增/刪除列），其他 app 只能改 `updatableBy` 列出的欄位。定義在 `packages/schema/src/tables.ts`，`SheetTable` 寫入時強制檢查。要讓某 app 寫新欄位 → 改那裡。
4. 欄位一律用**中文標題名稱**存取、依 **ID** 更新；活動資料以 `eventId` 分範圍。
5. **表單 `name` 屬性必須是英文**（Next 14 Server Action 會把中文 name 解壞）。
6. 每個 Server Action / Route Handler / 頁面自己呼叫 `requireSession({ permission, eventId })` 檢查權限，而且在讀資料之前。**只在 layout 檢查擋不住**：頁面資料會夾在轉址的回應裡（`check:boundaries` 會檢查）。
7. 模組裡的站內路徑（`<Link>`、`<a>`、`redirect`、`revalidatePath`、表單 `action`）**一律用模組 `path.ts` 的函式**，例如 `rollcallPath('/e/…')`。漏掉前綴時 `/e/…` 會被轉到家長端，`revalidatePath` 則不報錯但畫面是舊的。連到家長端用 `parentUrl()`。

## 資料存取範例

```ts
// apps/registration/modules/<模組>/lib/tables.ts
export const checkIns = (eventId: string) => new SheetTable(eventId, CheckInTable, 'checkin', { ttlMs: 5_000 });

// 使用
await checkIns(eventId).all();
await checkIns(eventId).findById(id);
await checkIns(eventId).append([row]);
await checkIns(eventId).updateByIds([{ id, changes }]);
await checkIns(eventId).upsertByKey(['報名ID', '分組ID'], row); // 防重複
```

「先讀再決定怎麼寫」（名額、序號）要包在 `exclusively(key, fn)` 裡：同一個 key 一次只處理一筆、全部成功才生效；`fn` 可能重跑，裡面不要設定 cookie 或呼叫 `ensure()`。只是避免覆寫既有紀錄時，用 `upsertByKey(..., { unless })`。

新 ID 用 `newId('xxID')`，時間用 `nowString()`（皆來自 `@kids/schema`）。

## 資料模型重點

- 主資料（跨活動）：家庭、成員、帳號、角色、活動
- 活動資料（每場一份）：報名、報到、分組、分組成員、時間表、點名、問卷、問卷回覆、日誌
- **小隊與課程都是「分組」**（`分組.類型` = 小隊｜課程），人員歸屬在「分組成員」。報到、點名、時間表都用 `分組ID` 關聯。
- 正式後端是 MongoDB（`DATA_BACKEND=mongo`）；Google Sheets 只是 admin 推送的鏡像。

## 角色

`packages/schema/src/roles.ts`：admin（全部）、manager（指派的活動）、staff（報到 + 只點名自己負責的分組）。家長不需登入。

## 本機開發

```bash
npm install
npm run dev                # 同工端 http://localhost:3001、家長端 http://localhost:3007
npm run dev -- --separate  # 五個同工系統改用舊的獨立 app
```

每個 app 需要 `apps/<name>/.env.local`，本機設 `SHEETS_LOCAL_DIR=../../.local-sheets` 就不需要 Google/Mongo（`.local-sheets/*.json` 即資料）。完整變數見 README。

## 完成前必跑

```bash
npm run check:boundaries
npm run typecheck
npm run test:unit
npm run test:mongo         # 多實例同時寫入；改到 packages/sheets-core、報名、報到時要跑，需設定 TEST_MONGODB_URI（replica set，用完即刪的測試資料庫）
npm run test:e2e           # 會自己啟動 app，請先關掉 npm run dev；第一次要先 npx playwright install chromium
npm run test:e2e:separate  # 舊的獨立部署模式（改到 packages/ 或入口設定時要跑）
```

端對端測試（`tests/e2e`）使用自己的假資料（`tests/e2e/.data`），不會讀寫 `.local-sheets` 或資料庫。PR 與部署前都會自動執行（`.github/workflows/ci.yml`，用 `npm run test:e2e:prod`：先建置正式版再測，較省記憶體；合併與獨立兩種模式都跑）。

## 部署

push `main` → Cloud Run staging（只部署有變動的 app）；推 `v*` tag → production。見 `.github/workflows/deploy.yml`。

## 想知道更多

- `ARCHITECTURE.md`：完整讀寫權責表、資料流、容量設計
- `README.md`：環境變數、Sheet 鏡像、搬遷、部署
- `ROADMAP.md`：待辦
