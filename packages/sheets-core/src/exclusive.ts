import { invalidate } from './cache';
import { currentTx, txStorage, type TxContext } from './context';
import { getDb, getMongoClient } from './mongo';
import { dataBackend } from './table';

const g = globalThis as unknown as { __kidsQueues?: Map<string, Promise<unknown>> };
const queues = (g.__kidsQueues ??= new Map());

/** 同一個程序內，同一個 key 依序執行 */
async function queued<R>(key: string, fn: () => Promise<R>): Promise<R> {
  const run = (queues.get(key) ?? Promise.resolve()).then(fn);
  const settled = run.catch(() => undefined);
  queues.set(key, settled);
  try {
    return await run;
  } finally {
    if (queues.get(key) === settled) queues.delete(key);
  }
}

/**
 * 「先讀再決定怎麼寫」的流程（名額、序號）用這個包起來：同一個 key 一次只有一個在執行，
 * 而且 fn 裡對資料表的讀寫全部成功才生效。
 *
 * - MongoDB：每次先更新 locks 裡 key 的那一筆，不同服務實例同時執行時會衝突，後到的自動重來並讀到最新資料。
 *   所以 fn 可能執行不只一次：不要在裡面改外部的變數、設定 cookie 或呼叫外部服務。ensure() 也要先在外面做完。
 * - Google Sheets／本機 JSON：沒有交易，只保證同一個程序內依序執行。
 */
export function exclusively<R>(key: string, fn: () => Promise<R>): Promise<R> {
  if (currentTx()) throw new Error('exclusively 不可巢狀使用');
  return queued(key, async () => {
    if (dataBackend() !== 'mongo') return fn();
    const locks = (await getDb()).collection<{ _id: string; n: number }>('locks');
    const session = (await getMongoClient()).startSession();
    try {
      const { result, touched } = await session.withTransaction(async () => {
        const tx: TxContext = { session, tail: Promise.resolve(), touched: new Set() };
        await locks.updateOne({ _id: key }, { $inc: { n: 1 } }, { upsert: true, session });
        return { result: await txStorage.run(tx, fn), touched: tx.touched };
      });
      for (const k of touched) invalidate(k);
      return result;
    } finally {
      await session.endSession();
    }
  });
}
