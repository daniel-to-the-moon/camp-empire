#!/usr/bin/env node
/**
 * discuss-patrol.yml 的挑选逻辑：每天巡查一次，给错过事件的 issue 补一次 GPT / Grok 首评。由 discuss-patrol.test.mjs 覆盖。
 *
 * 为什么要巡查：GPT、Grok 平时由标签事件触发（discuss-gate.mjs）。事件会错过——key 没配或余额用完时跑失败、
 * 先开帖后补 key、标签打早了等——这里每天兜底一次。Muse 收不到事件，另由它自己巡查（docs/AUTOMATION.md 第四节）。
 *
 * 规则（控制费用）：
 * - 只看开放 issue（不含 PR），且是近 MAX_AGE_DAYS 天内创建的；更早的不补，避免一次性补评一堆旧讨论。
 * - 该讨论方能首评（discuss-gate.mjs firstEligible：自己的首评标签，或体验帖），且帖里还没有它的云端评审标记
 *   （discuss-build.mjs alreadyReviewed：github-actions[bot] 发出且带标记）。
 * - 每个讨论方每次最多 CAP 个，按创建时间从新到旧。
 *
 * 用法：node discuss-patrol.mjs <owner/repo> --agents gpt,grok   → 每行一个「<agent> <issue 编号>」，由工作流逐个 gh workflow run
 * 读仓库用 gh api（GH_TOKEN）。
 */
import { execFileSync } from 'node:child_process';
import { alreadyReviewed, reviewMarker } from './discuss-build.mjs';
import { AGENTS, PLAYTEST_LABEL, firstEligible } from './discuss-gate.mjs';

export const MAX_AGE_DAYS = 7;
export const CAP = 3;

/** 要扫的标签：各讨论方的首评标签 + acceptance（体验帖），去重 */
export const scanLabels = (agents) => [...new Set([...agents.flatMap((a) => AGENTS[a].firstLabels), PLAYTEST_LABEL])];

/**
 * @param issues   开放 issue（GitHub issues API 的形状，含 labels / created_at / pull_request）
 * @param comments issue 编号 → 评论数组（含 user.login / user.type / body）
 * @returns [{ agent, issue }]
 */
export function pickTargets({ issues, comments, agents, now = Date.now(), maxAgeDays = MAX_AGE_DAYS, cap = CAP }) {
  const fresh = issues
    .filter((i) => !i.pull_request && i.state !== 'closed')
    .filter((i) => now - Date.parse(i.created_at) <= maxAgeDays * 86_400_000)
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  const out = [];
  for (const agent of agents) {
    if (!AGENTS[agent]) throw new Error(`未知讨论方：${agent}`);
    let n = 0;
    for (const i of fresh) {
      if (n >= cap) break;
      if (!firstEligible(i, agent)) continue;
      if (alreadyReviewed(comments[i.number] ?? [], reviewMarker(agent))) continue;
      out.push({ agent, issue: i.number });
      n += 1;
    }
  }
  return out;
}

const ghJson = (args) => {
  const txt = execFileSync('gh', ['api', '--paginate', ...args], { encoding: 'utf8', maxBuffer: 64 << 20 });
  return txt.split('\n').filter(Boolean).map((l) => JSON.parse(l));
};

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const repo = process.argv[2];
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo ?? '')) throw new Error(`仓库名无效：${repo}`);
  const i = process.argv.indexOf('--agents');
  const agents = String(i > 0 ? process.argv[i + 1] : '').split(',').filter(Boolean);
  if (!agents.length) process.exit(0);
  const since = new Date(Date.now() - MAX_AGE_DAYS * 86_400_000).toISOString();
  const byNum = new Map();
  for (const label of scanLabels(agents)) {
    for (const it of ghJson([`repos/${repo}/issues?state=open&labels=${encodeURIComponent(label)}&since=${since}&per_page=100`, '--jq', '.[] | {number, title, state, created_at, pull_request, labels: [.labels[].name]}'])) {
      byNum.set(it.number, it);
    }
  }
  const issues = [...byNum.values()];
  const comments = {};
  for (const it of issues) {
    if (it.pull_request || Date.now() - Date.parse(it.created_at) > MAX_AGE_DAYS * 86_400_000) continue;
    comments[it.number] = ghJson([`repos/${repo}/issues/${it.number}/comments?per_page=100`, '--jq', '.[] | {body, user: {login: .user.login, type: .user.type}}']);
  }
  for (const t of pickTargets({ issues, comments, agents })) process.stdout.write(`${t.agent} ${t.issue}\n`);
}
