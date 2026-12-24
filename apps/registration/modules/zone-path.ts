/**
 * 產生「本模組路徑 → 完整站內路徑」的函式。模組沒有 basePath，<Link>、redirect、revalidatePath、
 * 原生 <a> 都不會自動補前綴，一律用各模組 path.ts 匯出的函式（npm run check:boundaries 會檢查）。
 */
export const zonePath =
  (prefix: string) =>
  (path: string): string => {
    if (path === '/') return prefix;
    return prefix + (path.startsWith('/?') ? path.slice(1) : path);
  };
