import Module from 'node:module';

/**
 * 並行測試的一個「服務實例」：由 race.test.ts 以獨立程序啟動，直接呼叫正式的 Server Action。
 * 不在 Next.js 裡執行，所以把 server-only 與 next/headers、next/navigation 換成最小的替代品。
 */
const jar = new Map<string, string>();
const stubs: Record<string, unknown> = {
  'server-only': {},
  'next/headers': {
    cookies: () => ({ get: (k: string) => (jar.has(k) ? { value: jar.get(k) } : undefined), set: () => {} }),
    headers: () => new Headers(),
  },
  'next/navigation': {
    redirect: (to: string) => {
      throw new Error(`redirect ${to}`);
    },
  },
};
const loader = Module as unknown as { _load: (request: string, ...rest: unknown[]) => unknown };
const load = loader._load;
loader._load = (request, ...rest) => (request in stubs ? stubs[request] : load.call(loader, request, ...rest));

/* eslint-disable @typescript-eslint/no-require-imports */
async function main() {
  const { encodeSession } = require('../../packages/auth/src/crypto') as typeof import('../../packages/auth/src/crypto');
  const registration = require('../../packages/registration-core/src/lib/actions') as typeof import('../../packages/registration-core/src/lib/actions');
  const checkin = require('../../apps/registration/modules/checkin/lib/actions') as typeof import('../../apps/registration/modules/checkin/lib/actions');
  const { getDb } = require('../../packages/sheets-core/src/mongo') as typeof import('../../packages/sheets-core/src/mongo');
  await getDb(); // 先連線，開始後才會真的同時送出

  process.on('message', async (job: { action: 'register' | 'changeCourses' | 'checkIn'; args: unknown[]; session?: Record<string, unknown> }) => {
    jar.clear();
    if (job.session) jar.set('kids_session', encodeSession({ exp: Date.now() + 60_000, ...job.session } as never, process.env.AUTH_SECRET!));
    try {
      const fn = { register: registration.submitRegistration, changeCourses: registration.changeCourses, checkIn: checkin.checkIn }[job.action] as (...a: unknown[]) => Promise<unknown>;
      process.send!({ result: await fn(...job.args) });
    } catch (e) {
      process.send!({ result: { error: `例外：${(e as Error).message}` } });
    }
  });
  process.send!('ready');
}
void main();
