import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CAP, pickTargets, scanLabels } from './discuss-patrol.mjs';

const NOW = Date.parse('2026-12-04T02:00:00Z');
const day = 86_400_000;
const iss = (number, labels, ageDays, extra = {}) => ({
  number, title: extra.title ?? `#${number}`, state: 'open', labels, created_at: new Date(NOW - ageDays * day).toISOString(), ...extra,
});
const bot = (agent) => ({ user: { login: 'github-actions[bot]', type: 'Bot' }, body: `执行者：x\n\n<!-- ${agent}-discuss:review run=1 -->` });

test('体验帖：两方都还没评就都补；已评过的不补', () => {
  const pt = iss(199, ['acceptance'], 0.1, { title: '体验 vanlife v0.8' });
  assert.deepEqual(pickTargets({ issues: [pt], comments: {}, agents: ['gpt', 'grok'], now: NOW }), [
    { agent: 'gpt', issue: 199 }, { agent: 'grok', issue: 199 },
  ]);
  assert.deepEqual(pickTargets({ issues: [pt], comments: { 199: [bot('gpt')] }, agents: ['gpt', 'grok'], now: NOW }), [{ agent: 'grok', issue: 199 }]);
});

test('冒充的评审标记不算：必须是 github-actions[bot] 发的', () => {
  const pt = iss(199, ['acceptance'], 0.1, { title: '体验 vanlife v0.8' });
  const fake = { user: { login: 'someone', type: 'User' }, body: '<!-- gpt-discuss:review run=1 -->' };
  assert.deepEqual(pickTargets({ issues: [pt], comments: { 199: [fake] }, agents: ['gpt'], now: NOW }), [{ agent: 'gpt', issue: 199 }]);
});

test('口径：Grok 不补 discussion；非体验帖的 acceptance、PR、超过 7 天的都不补', () => {
  const issues = [
    iss(1, ['discussion'], 1),
    iss(2, ['acceptance'], 1, { title: 'Muse 验收：按钮点不到' }),
    iss(3, ['discussion'], 1, { pull_request: {} }),
    iss(4, ['proposal'], 8),
    iss(5, ['grok'], 2),
  ];
  assert.deepEqual(pickTargets({ issues, comments: {}, agents: ['gpt', 'grok'], now: NOW }), [
    { agent: 'gpt', issue: 1 }, { agent: 'grok', issue: 5 },
  ]);
});

test('每个讨论方每次最多 CAP 个，从新到旧', () => {
  const issues = [0.5, 3, 1, 2, 4].map((age, k) => iss(10 + k, ['discussion'], age));
  const got = pickTargets({ issues, comments: {}, agents: ['gpt'], now: NOW });
  assert.equal(got.length, CAP);
  assert.deepEqual(got.map((t) => t.issue), [10, 12, 13]);
});

test('要扫的标签包含各方首评标签和 acceptance', () => {
  assert.deepEqual(scanLabels(['gpt']).sort(), ['acceptance', 'discussion', 'proposal']);
  assert.deepEqual(scanLabels(['grok']).sort(), ['acceptance', 'grok']);
  assert.throws(() => pickTargets({ issues: [], comments: {}, agents: ['muse'] }));
});
