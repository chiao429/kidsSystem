# 同工端合併計畫：7 個部署變 2 個

- 狀態：階段 1–6 的程式已完成，等待各環境切換；production 尚未發布階段 0
- 日期：2026-12-23
- 範圍：把 6 個同工系統合成一個 app（內部分模組），家長端 `apps/parents` 維持獨立

## 摘要

以現有的統一入口 `apps/registration` 為基底，把其他 5 個系統一次一個搬進來，網址、資料庫、登入 cookie 都不變。搬進來的程式先跟著部署但不啟用，確認後才切換；切換後舊服務仍保留，出問題可以退回。

順序：`data-tools` → `rollcall` → `smallgroups` → `checkin` → `admin`。

## 目前進度

| 項目 | 程式 | staging | production |
|---|---|---|---|
| 階段 0：測試、快取、CI | 完成 | 已部署 | 尚未發布 |
| 階段 1：入口可容納模組 | 完成 | 未部署 | 未部署 |
| 階段 2–6：五個系統 | 完成 | 未切換 | 未切換 |
| 階段 7：收尾 | 要等切換與觀察結束 | — | — |

程式一次搬完，但**切換仍要一個一個來**：`MERGED_ZONES` 沒設定時，行為與合併前相同（全部轉送到舊服務）。CI 對兩種模式都跑完整測試。

### 切換一個系統的步驟

1. 選沒有活動和聚會的時段。
2. GitHub → Settings → Environments → 該環境 → `MERGED_ZONES` 加上系統名稱，依序為 `data-tools`、`rollcall`、`groups`、`checkin`、`admin`。
3. 部署 registration：staging 在 Actions 手動執行 `deploy`；production 推 `v*` tag。
4. 登入後實際操作一輪。有問題就到 Cloud Run 把 `kids-<env>-registration` 的流量切回上一個修訂版本，再把變數改回來。

切換時正開著舊畫面的人，按按鈕可能失敗，重新整理即可。

## 為什麼合併

| 觀察 | 數字 |
|---|---|
| 動到共用部分、會觸發全部 app 重新部署的 commit | 42 / 70（60%） |
| 同時改到兩個以上 app 的 commit | 29 / 70（41%） |
| 重複的登入、改密碼、無權限頁 | 18 頁（6 個系統各 3 頁） |

另外，跨系統要整頁重新載入，轉送的請求會在入口與目的服務各計一次費用，而且只有入口常駐，其他系統閒置後有冷啟動。

### 不做的事

- 不改資料表、不搬資料
- 不合併家長端：它對外公開，登入方式不同，也要避免報名尖峰影響現場報到
- 不順便改版畫面、不升級 Next.js

## 目標結構

```text
apps/
  parents/                    家長端（不變）
  registration/               同工端（資料夾與 Cloud Run 服務名稱都先不改）
    app/
      login/ password/ forbidden/ staff/ (staff)/import/ (onsite)/e/[eventId]/onsite/
      admin/                  原 apps/admin/app
      checkin/                原 apps/checkin/app
      rollcall/               原 apps/rollcall/app
      data-tools/             原 apps/data-tools/app
      groups/                 原 apps/smallgroups/app
    modules/
      <模組>/lib/  <模組>/components/
packages/                     不變
```

**為什麼沿用 `kids-<env>-registration` 這個服務：** 自訂網域、Cloud Scheduler（Sheet 同步與 staging 的 LINE 推播）和 Apps Script 都指向它，沿用就不必改外部設定。資料夾要改名成 `apps/staff`，等全部完成後再決定。

### 模組規則（取代「app 之間不可互相 import」）

1. `modules/A` 不可 import `modules/B`，`app/<A>` 只能用自己的模組；共用的東西放 `packages/`。
2. 各模組保留自己的 `lib/tables.ts` 和原本的系統名稱（`SystemName`）。這樣 `SheetTable` 的寫入權責檢查照舊有效。
3. 每個頁面、Server Action、Route Handler 仍各自呼叫 `requireSession`。
4. 由 `npm run check:boundaries` 強制檢查，包含「模組只能用自己的系統名稱建立資料表」。

## 主要風險

前三項型別檢查都抓不到，每搬一個系統都要特別檢查。

| 風險 | 會發生什麼 | 對策 |
|---|---|---|
| **連結漏加前綴** | 現在 `<Link href="/e/…">` 會自動補上 `/rollcall` 等前綴，合併後不會。漏改的 `/e/…` 還會被入口的轉址規則送到**家長端網站** | 各模組用自己的路徑函式產生連結；加一項檢查，禁止模組內直接寫 `/e/`、`/g/`、`/events/` 開頭的連結 |
| **`revalidatePath` 漏加前綴** | 不會報錯，但存檔後畫面還是舊資料。全專案共 64 處：`admin` 47、`smallgroups` 12、`data-tools` 5 | 同樣改用路徑函式，逐處測試「存檔後畫面有更新」 |
| **讀取快取互相影響** | 快取鍵只有「表＋活動」，有效時間由第一個讀取的人決定。合併後 `checkin` 把活動資料存 60 秒，`admin` 也可能讀到最舊 60 秒的資料（原本 2 秒） | 階段 0 先改 `cache.ts`：記錄讀取時間，由每個讀取者用自己的有效時間判斷 |
| **一個模組拖垮全部** | 大量匯出或同步可能讓報到變慢，嚴重時全部中斷 | 記憶體由 512Mi 提高到 1Gi，切換前做負載測試；活動當天不部署 |
| **機密集中** | 同步 token 與 LINE 金鑰會進到入口服務 | 各服務本來就共用同一個執行帳號，增加的風險有限；`MIGRATE_TOKEN` 仍只在搬遷時暫時加入 |
| **切換當下開著的頁面** | 舊畫面按按鈕可能失敗，要重新整理 | 選沒有活動和聚會的時段切換 |

合併也有附帶好處：每個執行個體的 MongoDB 連線池上限是 10，以每個服務最多 5 個執行個體計算，每個環境的連線上限從 350 降到 100。

## 切換與退回機制

入口的轉送規則（`beforeFiles`）優先於自己的頁面，所以可以先放程式、後切換：

1. **放入**：新程式跟著部署，但轉送規則還在，使用者仍用舊服務。
2. **切換**：在 GitHub Environment 變數 `MERGED_ZONES` 加入該系統（例如 `data-tools,rollcall`），重新部署入口後就不再轉送。staging 與 production 可以分開切。
3. **退回**：到 Cloud Run 把 `registration` 的流量切回上一個修訂版本。

> 轉送目的地是在 build 時寫入的，只改 Cloud Run 環境變數沒有作用。緊急時一律先切修訂版本，再把 `MERGED_ZONES` 改回來，否則下次部署會再切換一次。

兩邊讀寫同一個資料庫，所以退回不需要處理資料。前提是舊服務還在、版本也跟得上，因此觀察期內不可刪除舊服務，也不可做不相容的資料表修改。

## 階段

### 階段 0：準備（不影響使用者）

- [x] 處理本機未提交的自訂網域修改（`deploy.yml`、`gcp-setup.md`），並確認 staging 正常
- [ ] 把 `main` 目前的內容發布到 production，讓合併從一致的版本開始
- [x] 修改 `packages/sheets-core/src/cache.ts` 的有效時間判斷，並加單元測試
- [x] 建立瀏覽器自動測試（Playwright，搭配本機 JSON 資料），先涵蓋現況：
  - 登入、登出、改密碼、無權限
  - 報到、取消報到、重複報到
  - 點名、儲存後重新整理
  - 各角色只看得到自己的活動與分組
- [x] CI 加入上述測試，並讓 PR 也會跑檢查（目前只有 push 才會）

**完成條件：** 測試在現有 7 個 app 上全部通過。這份測試就是之後每一步的比對基準。

### 階段 1：入口變成可以容納模組

- [x] `next.config.js` 支援 `MERGED_ZONES`，`Dockerfile` 與 `deploy.yml` 一併傳入
- [x] 統一登入頁：`/login` 改為任何有效帳號都能登入，沒有 `next` 時回 `/staff`（目前只接受有「匯入」權限的帳號）
- [x] 一併修正：從 `/staff` 登入後沒有整頁重新載入，左側選單要等下次換頁才會固定顯示（既有問題，階段 0 測試時發現）
- [x] 關閉 Next 的 30 秒畫面沿用（`staleTimes`）：獨立部署時換系統會整頁重載，合併後只換內容，否則會看到剛才的舊資料
- [x] `Shell` 新增首頁連結參數；目前標題固定連到該系統的 `/`，合併後會變成入口首頁
- [x] 左側選單（`packages/ui/src/nav-group.tsx`）改為知道哪些系統已併入：已併入的只換內容，其餘維持整頁導向
- [x] `check-boundaries.mjs` 加入模組規則、連結前綴檢查，也要能抓到動態 `import()`
- [x] 補上模組需要的套件（例如 `jsqr`），Tailwind 掃描路徑加入 `modules/`

**完成條件：** 使用者看不出任何改變，階段 0 的測試全部通過。

### 階段 2 到 6：逐一搬移

| 階段 | 系統 | 程式行數 | 為什麼排在這裡 | 特別注意 |
|---|---|---|---|---|
| 2 | `data-tools` | 998 | 小，且不在活動現場使用，適合試做 | Excel 匯出、5 處 `revalidatePath` |
| 3 | `rollcall` | 783 | 最小，但活動現場會用 | 小隊長只能點自己負責的分組、CSV 匯出 |
| 4 | `smallgroups` | 1,839 | 獨立性高 | 網址是 `/groups`；LINE 的 webhook 與推播、第一次使用時建表 |
| 5 | `checkin` | 1,724 | 現場最關鍵，等流程熟練再搬 | 相機掃 QR、報到與現場報名之間的來回跳轉 |
| 6 | `admin` | 5,286 | 最大，也被其他功能依賴 | 47 處 `revalidatePath`、`/admin/api/sync/*`、課程範本下載、同步逾時設定 |

每個系統都照同一份清單做：

1. [x] 把 `app/`、`lib/`、`components/` 複製到新位置，舊資料夾先不動
2. [x] 改 import 路徑：`@/lib/…` → `@/modules/<模組>/lib/…`
3. [x] 補上連結、`redirect`、`router.push`、`withBase`、`revalidatePath` 的前綴
4. [x] 移除該系統的登入、改密碼、無權限頁；切換後把舊網址（如 `/rollcall/login`）轉到共用頁，並保留 `next`
5. [x] 保留該系統的版面權限檢查、頁面標題與主題色
6. [x] 把該系統專用的機密加到入口服務的部署設定
7. [x] 跑 `check:boundaries`、`typecheck`、自動測試
8. [ ] staging 切換，實際操作一輪，並演練一次退回
9. [ ] production 切換，觀察到至少一次實際使用（活動或小組聚會）沒有問題，才搬下一個

> **關於舊程式：** 觀察期內舊服務要能繼續部署，所以舊 app 資料夾要凍結保留，只修重大問題，且兩邊都要改。觀察期結束後，再用一個 commit 刪除舊資料夾。舊服務停留在最後一次部署的版本，仍可用來退回，直到階段 7 才刪除。

### 階段 7：收尾

- [ ] 移除轉送規則、`*_ORIGIN`、`MERGED_ZONES`、`SITE_HOST` 中不再需要的部分
- [ ] 確認 5 個舊 app 資料夾都已刪除，清理 `package.json`、`Dockerfile`、`dev.mjs`、`deploy.yml`
- [ ] 評估入口的記憶體、最大執行個體數與常駐數（本機以假資料、30 個同時連線量測：尖峰約 634 MB，已設為 1Gi；切換後再用 Cloud Run 的實際數字確認）
- [ ] 更新 `AGENTS.md`、`ARCHITECTURE.md`、`README.md`、`docs/gcp-setup.md`
- [ ] 確認舊服務沒有流量後，刪除 staging 與 production 共 10 個 Cloud Run 服務（**無法復原，執行前需要你確認**）
- [ ] 決定是否把資料夾改名為 `apps/staff`；Cloud Run 服務名稱建議不改

### 搬移時的發現

- 後台「報表」的下載在獨立部署時會 404（表單網址少了 `/admin`），新舊兩邊都已修正並加上測試。
- LINE Developers 的 Webhook 網址要確認是入口（`…registration…/groups/api/line/webhook`）；如果填的是舊的 smallgroups 服務，刪除舊服務前必須改掉。

## 什麼時候停下來

- 階段 2 試做後，如果問題明顯多於預期，就停在這裡重新評估。只搬一個系統也能正常運作，不會卡在半途。
- 切換後出現報到或點名資料錯誤、權限外洩，立即退回，查清原因前不繼續。
- 如果之後會由不同團隊各自負責不同系統，應重新考慮是否還要合併。

## 開始前需要決定

1. **近期的活動日期**：切換要避開活動與小組聚會。建議活動前一週起不切換。
2. **觀察期長度**：建議以「至少一次實際使用」為準，而不是固定天數。
3. **LINE 推播何時上 production**：目前只有 staging 啟用（`LINE_ENABLED` 與每週日 11:40 的排程）。建議不要和階段 4 同時進行，出問題才分得清原因。
