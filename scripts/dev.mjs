#!/usr/bin/env node
/**
 * 啟動同工端（http://localhost:3001）與家長端（http://localhost:3007）。
 *
 *   npm run dev
 *   npm run dev -- --only registration
 *   npm run dev -- --separate          # 五個同工系統改用獨立的舊 app（與切換前的部署方式相同）
 *
 * 不包含搬遷、同步或任何初始化資料的動作。
 */
import { spawn } from 'node:child_process';
import { parseArgs } from 'node:util';

/** 舊的獨立 app → 在入口裡的路徑名稱（MERGED_ZONES） */
const ZONES = { checkin: 'checkin', rollcall: 'rollcall', admin: 'admin', 'data-tools': 'data-tools', smallgroups: 'groups' };
const APPS = ['registration', 'parents', ...Object.keys(ZONES)];
const COLORS = [32, 95, 34, 33, 35, 36, 92];

const { values } = parseArgs({ options: { only: { type: 'string' }, separate: { type: 'boolean' } } });
const selected = values.only ? values.only.split(',').map((s) => s.trim()).filter(Boolean) : values.separate ? APPS : ['registration', 'parents'];
const unknown = selected.filter((a) => !APPS.includes(a));
if (unknown.length) {
  console.error(`未知的 app：${unknown.join(', ')}（可用：${APPS.join(', ')}）`);
  process.exit(1);
}

// 有啟動舊 app 的系統才轉送過去，其餘由入口自己處理
const MERGED_ZONES = Object.keys(ZONES).filter((a) => !selected.includes(a)).map((a) => ZONES[a]).join(',');

const children = new Map();
const tails = new Map();
let stopping = false;

function stopAll(code) {
  if (stopping) return;
  stopping = true;
  for (const child of children.values()) if (child.exitCode === null) child.kill('SIGTERM');
  setTimeout(() => process.exit(code), 1500).unref();
}

for (const [i, app] of selected.entries()) {
  const prefix = `\x1b[${COLORS[APPS.indexOf(app) % COLORS.length]}m[${app}]\x1b[0m `;
  const child = spawn('npm', ['run', 'dev', '-w', `@kids/${app}`], { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, MERGED_ZONES } });
  children.set(app, child);
  tails.set(app, []);
  const onData = (buf) => {
    for (const line of buf.toString().split(/\r?\n/)) {
      if (!line) continue;
      process.stdout.write(prefix + line + '\n');
      const t = tails.get(app);
      t.push(line);
      if (t.length > 20) t.shift();
    }
  };
  child.stdout.on('data', onData);
  child.stderr.on('data', onData);
  child.on('exit', (code, signal) => {
    if (stopping) return;
    console.error(`\n${prefix}已結束（exit code ${code ?? signal}）。最後輸出：\n${tails.get(app).join('\n')}\n`);
    stopAll(code || 1);
  });
  if (i === 0) console.log(`啟動：${selected.join(', ')}（Ctrl+C 結束全部）`);
}

process.on('SIGINT', () => stopAll(0));
process.on('SIGTERM', () => stopAll(0));
