#!/usr/bin/env node
/**
 * gpt-discuss.yml 的触发判定：这次事件要不要让 GPT 在讨论 issue 下发言。由 discuss-gate.test.mjs 覆盖。
 *
 * 规则（控制费用：只在明确时机发言，不是每条评论都跑）：
 * - issue 被打上 discussion / proposal 标签 → 首次评审（mode=first）。带标签新建 issue 时 GitHub 也会为每个标签发
 *   labeled 事件，所以不再处理 opened（否则同一次创建会发言两次）；多个 labeled 事件由 discuss-build.mjs 去重。
 * - 在带这两个标签的 issue（不是 PR）下评论里写 @gpt → 回答这条评论（mode=mention，带评论 id）；机器人、GPT 自己的评论不触发
 * - 手动触发（workflow_dispatch，输入 issue 编号）→ mode=manual
 *
 * 同一套判定也给 grok-discuss.yml 用（--agent grok）：点名词换成 @grok、跳过以「执行者：Grok」开头的评论；
 * 首次评审只在打上 `grok` 标签时触发（不随 discussion / proposal 自动跑，控制费用），点名在带讨论标签或 `grok` 标签的 issue 下有效。
 *
 * 体验帖（AGENTS 第八节「体验 vanlife vX.Y」，`acceptance` 标签且标题以「体验 」开头）：GPT、Grok 都在打上 `acceptance` 时首评一次，
 * 帖下点名也有效。别的 `acceptance` issue（Muse 提的验收问题等）不触发，控制费用。错过事件的由 discuss-patrol.mjs 每天补一次。
 *
 * 用法：node discuss-gate.mjs <事件名> <事件 JSON 路径> [--agent gpt|grok]；结果写到 $GITHUB_OUTPUT（run=true|false、issue=<编号>、reason=…）
 */
import { appendFileSync, readFileSync } from 'node:fs';

export const DISCUSS_LABELS = ['discussion', 'proposal'];
export const PLAYTEST_LABEL = 'acceptance';

/** 各讨论方的触发口径。gpt 的行为与拆分前完全一致 */
export const AGENTS = {
  gpt: { name: 'GPT', mention: /(^|[^\w@])@gpt\b/i, firstLabels: DISCUSS_LABELS, mentionLabels: DISCUSS_LABELS },
  grok: { name: 'Grok', mention: /(^|[^\w@])@grok\b/i, firstLabels: ['grok'], mentionLabels: [...DISCUSS_LABELS, 'grok'] },
};
export const labelNames = (issue) => (issue?.labels ?? []).map((l) => (typeof l === 'string' ? l : l.name));

/** 体验帖：带 acceptance 标签且标题以「体验 」开头（AGENTS 第八节的固定标题） */
export const isPlaytest = (issue) => labelNames(issue).includes(PLAYTEST_LABEL) && /^体验\s/.test(String(issue?.title ?? ''));

/** 这个标签能不能让该讨论方在这个 issue 上首评：讨论方自己的首评标签，或体验帖的 acceptance */
export function firstLabelOk(issue, label, agent = 'gpt') {
  const a = AGENTS[agent];
  if (!a) throw new Error(`未知讨论方：${agent}`);
  return a.firstLabels.includes(label) || (label === PLAYTEST_LABEL && isPlaytest(issue));
}

/** 该讨论方能不能在这个 issue 上首评（巡查用：看 issue 现有的全部标签） */
export const firstEligible = (issue, agent = 'gpt') => labelNames(issue).some((l) => firstLabelOk(issue, l, agent));

export function gate(eventName, event, agent = 'gpt') {
  const a = AGENTS[agent];
  if (!a) throw new Error(`未知讨论方：${agent}`);
  const no = (reason) => ({ run: false, issue: null, mode: null, comment: null, reason });
  const yes = (issue, mode, reason, comment = null) => ({ run: true, issue, mode, comment, reason });
  if (eventName === 'workflow_dispatch') {
    const n = String(event?.inputs?.issue ?? '');
    return /^[1-9]\d*$/.test(n) ? yes(Number(n), 'manual', '手动触发') : no(`编号无效：${n}`);
  }
  const issue = event?.issue;
  if (!issue || issue.pull_request) return no('不是 issue');
  if (eventName === 'issues') {
    if (event.action === 'labeled') {
      return firstLabelOk(issue, event.label?.name, agent) ? yes(issue.number, 'first', `打上 ${event.label.name} 标签`) : no('打的不是讨论标签');
    }
    return no(`不处理 issues.${event.action}`);
  }
  if (eventName === 'issue_comment') {
    if (event.action !== 'created') return no('不是新评论');
    if (!labelNames(issue).some((l) => a.mentionLabels.includes(l)) && !isPlaytest(issue)) return no('issue 不带讨论标签');
    const c = event.comment ?? {};
    if (c.user?.type === 'Bot' || /\[bot\]$/.test(c.user?.login ?? '')) return no('机器人评论');
    const body = String(c.body ?? '');
    if (body.startsWith(`执行者：${a.name}`)) return no(`${a.name} 自己的评论`);
    const at = `@${agent}`;
    return a.mention.test(body) ? yes(issue.number, 'mention', `评论里点名 ${at}`, c.id ?? null) : no(`评论未点名 ${at}`);
  }
  return no(`不处理事件 ${eventName}`);
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const [eventName, path] = process.argv.slice(2);
  const i = process.argv.indexOf('--agent');
  const r = gate(eventName, JSON.parse(readFileSync(path, 'utf8')), i > 0 ? process.argv[i + 1] : 'gpt');
  const out = `run=${r.run}\nissue=${r.issue ?? ''}\nmode=${r.mode ?? ''}\ncomment=${r.comment ?? ''}\nreason=${r.reason}\n`;
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, out);
  process.stdout.write(out);
}
