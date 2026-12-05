// vanlife 的 agent.json 和代码同步（#159）。放在 scripts/devloop 下是因为 ci.yml 的 test 任务跑 node --test scripts/devloop/*.test.mjs。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');

test('public/vanlife/agent.json 由 gen-agent-json.mjs 生成且同步', () => {
  execFileSync(process.execPath, [join(root, 'scripts/gen-agent-json.mjs'), '--check'], { stdio: 'pipe' });
});

test('场景校验器：合法场景通过，多字段、错时间、未知地点、错种子都拒绝', () => {
  const ctx = {}; vm.runInNewContext(readFileSync(join(root, 'public/vanlife/js/scene.js'), 'utf8'), ctx);
  const SC = ctx.VaniloScene, a = JSON.parse(readFileSync(join(root, 'public/vanlife/agent.json'), 'utf8'));
  const ids = { places: a.places.map(p => p.id), quests: a.quests.map(q => q.id).filter(id => id !== SC.FREE), upgrades: a.upgrades.map(u => u.id), sights: a.sights.map(s => s.id) };
  const ok = { id: 'x', title: { zh: '甲', en: 'A' }, desc: { zh: '乙', en: 'B' }, place: 'home', quest: 'free', time: '18:30', day: 2, seed: 9 };
  assert.deepEqual([...SC.validate(ok, ids, 'x')], []);
  const bad = [{ extra: 1 }, { time: '18:3' }, { time: '24:00' }, { place: 'moon' }, { quest: '12' }, { seed: -1 }, { seed: 1.5 }, { day: 0 }, { title: 'x' }, { visitors: 4 },
    { awning: true }, { upgrades: ['awning', 'awning'] }, { carpool: { pitch: 'g2', sight: 'lake' } }, { id: 'X/../y' }];
  for (const b of bad) assert.ok(SC.validate({ ...ok, ...b }, ids).length > 0, JSON.stringify(b));
  assert.ok(SC.validate({ ...ok, id: 'y' }, ids, 'x').length > 0, 'id 和文件名不一致');
  const { place, ...noPlace } = ok; assert.ok(SC.validate(noPlace, ids).length > 0, '缺 place');
  assert.deepEqual([...SC.validate({ ...ok, visitors: 2, carpool: { pitch: 'g2', sight: 'lake' }, upgrades: ['awning'], awning: true }, ids)], []);
});

test('引导步骤 id 定义在 game.js 的 G.GUIDE 里，agent.json 照抄；scene.js 不再按位置另配一份', () => {
  const game = readFileSync(join(root, 'public/vanlife/js/game.js'), 'utf8'), scene = readFileSync(join(root, 'public/vanlife/js/scene.js'), 'utf8');
  const a = JSON.parse(readFileSync(join(root, 'public/vanlife/agent.json'), 'utf8'));
  const g = game.slice(game.indexOf('G.GUIDE = ['), game.indexOf('\n  ];', game.indexOf('G.GUIDE = [')));
  const ids = [...g.matchAll(/^\s*\{ id: '(\w+)', t: tt\(/gm)].map(m => m[1]);
  assert.deepEqual(ids, ['drive', 'steer', 'horn', 'wood', 'home', 'fire', 'greet', 'jar', 'shop']);   // 已经发出去的场景链接在用这些 id，不能改
  assert.deepEqual(a.quests.map(q => q.id), [...ids, 'free']);
  assert.ok(!/QUEST_IDS/.test(scene), 'scene.js 里还留着 QUEST_IDS');
});
