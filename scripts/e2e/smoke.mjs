// 临时分支：只跑好友真实验收，不合并
import { spawnSync } from 'node:child_process';
const env = { ...process.env, LOCAL: '1', MP_PROGRESS: process.env.RUNNER_TEMP + '/mp-progress.json' };
let c = 3; for (let i = 0; i < 3 && c === 3; i++) c = spawnSync('node', ['scripts/e2e/mp-live.mjs', 'https://camp-empire.pages.dev/vanlife/'], { stdio: 'inherit', env: { ...env, RESUME: i ? '1' : '' } }).status;
process.exit(c ?? 1);
