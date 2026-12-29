interface Entry {
  value: unknown;
  loadedAt: number;
}

// Next.js 會把這個模組打包成好幾份（頁面、Server Action 各一份），放在 globalThis 才是同一份：
// 否則 Server Action 寫入後只清掉自己那份，頁面仍讀到舊資料
const g = globalThis as unknown as { __kidsCache?: { store: Map<string, Entry>; inflight: Map<string, Promise<unknown>> } };
const { store, inflight } = (g.__kidsCache ??= { store: new Map(), inflight: new Map() });

/**
 * 讀取快取：同一 key 在 TTL 內只打一次 API，同時間的重複請求會共用同一個 Promise。
 *
 * 有效時間由「這次讀取的人」決定，不是由第一個放進快取的人決定：同一個程序裡，
 * 報到可以接受 60 秒前的活動資料，後台仍只接受 2 秒內的。
 */
export async function cached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const hit = store.get(key);
  if (hit && Date.now() - hit.loadedAt < ttlMs) return hit.value as T;

  const pending = inflight.get(key);
  if (pending) return pending as Promise<T>;

  const p: Promise<T> = load()
    .then((value) => {
      // 讀取途中資料被改過（invalidate）：這份可能是舊的，不放進快取
      if (inflight.get(key) === p) store.set(key, { value, loadedAt: Date.now() });
      return value;
    })
    .finally(() => {
      if (inflight.get(key) === p) inflight.delete(key);
    });
  inflight.set(key, p);
  return p;
}

/** 清掉快取；進行中的讀取也不再共用，之後的讀取一定會重新載入 */
export function invalidate(keyPrefix: string): void {
  for (const map of [store, inflight]) {
    for (const key of map.keys()) if (key.startsWith(keyPrefix)) map.delete(key);
  }
}
