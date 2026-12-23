import { spawn } from 'node:child_process';
import { SEPARATE, env } from './env';

/** 用測試的環境變數建置要測的 app（NEXT_PUBLIC_* 與轉送目的地在建置時就寫入程式） */
const queue = SEPARATE ? ['admin', 'checkin', 'registration', 'smallgroups', 'parents', 'rollcall', 'data-tools'] : ['registration', 'parents'];
const CONCURRENCY = 3;

function build(app: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const child = spawn('npm', ['run', 'build', '-w', `@kids/${app}`], { env: { ...process.env, ...env, NODE_ENV: 'production' }, stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    child.stdout.on('data', (d) => (output += d));
    child.stderr.on('data', (d) => (output += d));
    child.on('error', reject);
    child.on('exit', (code) => {
      if (code !== 0) return reject(new Error(`${app} 建置失敗\n${output}`));
      console.log(`${app} 建置完成（${Math.round((Date.now() - started) / 1000)} 秒）`);
      resolve();
    });
  });
}

async function worker() {
  for (let app = queue.shift(); app; app = queue.shift()) await build(app);
}

Promise.all(Array.from({ length: CONCURRENCY }, worker)).catch((e: Error) => {
  console.error(e.message);
  process.exit(1);
});
