import { AsyncLocalStorage } from 'node:async_hooks';
import type { ClientSession } from 'mongodb';

/** exclusively() 進行中的交易；資料表的讀寫會自動加入 */
export interface TxContext {
  session: ClientSession;
  /** 同一筆交易不能同時送出多個操作，依序執行 */
  tail: Promise<unknown>;
  /** 寫過的表，提交後才清快取 */
  touched: Set<string>;
}

// Next.js 會把這個模組打包進多個檔案，放在 globalThis 才是同一份
const g = globalThis as unknown as { __kidsTx?: AsyncLocalStorage<TxContext> };
export const txStorage = (g.__kidsTx ??= new AsyncLocalStorage<TxContext>());
export const currentTx = () => txStorage.getStore();

/** 執行資料庫操作：在交易中時帶入 session 並排隊 */
export function inTx<R>(op: (session?: ClientSession) => Promise<R>): Promise<R> {
  const tx = currentTx();
  if (!tx) return op();
  const next = tx.tail.then(() => op(tx.session));
  tx.tail = next.catch(() => undefined);
  return next;
}
