/* Vanilo · 场景链接（#159 第一步，主设计师定稿）
   ?scene=<id>：读 scenes/<id>.json，把这一局摆成那个样子（地点、时间、第几天、金币、引导步骤、来访车……）。
     一律是沙盒（game.js 的 G.SANDBOX 认 scene 参数）：不读也不写正式存档 manmankai.save.v1。顶部一行「场景试玩 · 不会存档」，旁边「回到我的营地」。
     场景带 seed：G.random 换成 G.rng(seed) 后再摆来访车，同一条链接打开两次，摆出来的一样。
     找不到或格式不对：顶部说一声，留在一局不存档的普通开局，存档照样不碰。
   ?nav=<地点 id>：正式存档也能用，只把导航标到那儿（G.setNav），不传送、不改任何数值。
   地点 id 用 main.js 的 G.PLACES()；引导步骤 id 用 game.js 的 G.GUIDE[i].id（v0.10 起定义在那边）。
   本文件也能在 node 里跑（没有 G 时只导出校验器），scripts/gen-agent-json.mjs 用它生成 /vanlife/agent.json。 */
'use strict';
(function () {
  const FREE = 'free';   // 引导已经过完：只有「今天想做的事」
  const PITCHES = ['g1', 'g2', 'g3'];   // visitors 依次停进这三个车位；爱心车位不摆
  const VIEWS = ['follow', 'first', 'far'];
  // 场景 v1 的字段：req 必填。说明会原样写进 agent.json
  const FIELDS = {
    id: { req: 1, zh: '场景 id，和文件名一致；小写字母、数字、连字符', en: 'Scene id, same as the file name; lowercase letters, digits, hyphens' },
    title: { req: 1, zh: '标题，{ "zh": "…", "en": "…" }', en: 'Title, { "zh": "…", "en": "…" }' },
    desc: { req: 1, zh: '一两句说明：你在哪、可以做什么，{ "zh", "en" }', en: 'One or two lines: where you are and what you can do, { "zh", "en" }' },
    place: { req: 1, zh: '地点 id（见 places）', en: 'Place id (see places)' },
    quest: { req: 1, zh: '引导步骤 id（见 quests），或 "free" 表示引导已过完', en: 'Guide step id (see quests), or "free" for after the guide' },
    time: { req: 1, zh: '山谷时间 "HH:MM"，24 小时制', en: 'Valley time "HH:MM", 24-hour' },
    day: { req: 1, zh: '山谷第几天，1–365', en: 'Valley day, 1–365' },
    seed: { req: 1, zh: '随机种子，0–4294967295；来访车、今天想做的事都按它摆', en: 'Random seed, 0–4294967295; visitors and today’s wishes are drawn from it' },
    gold: { zh: '金币，0–99999，默认 1000', en: 'Gold, 0–99999, default 1000' },
    wood: { zh: '柴火捆数，0–12，默认 0', en: 'Firewood bundles, 0–12, default 0' },
    visitors: { zh: '已经停在营地的来访车，0–3，依次停进 1、2、3 号位', en: 'Visiting campers already parked, 0–3, filling pitches 1, 2, 3' },
    upgrades: { zh: '已装的升级件 id 列表（见 upgrades）', en: 'Installed upgrade ids (see upgrades)' },
    awning: { zh: 'true：侧边帐支开（需要 upgrades 里有 awning）', en: 'true: side awning open (needs awning in upgrades)' },
    fire: { zh: 'true：火塘已经点着', en: 'true: the fire pit is lit' },
    view: { zh: '镜头：follow 跟随 / first 座舱 / far 远眺', en: 'Camera: follow / first (cockpit) / far' },
    carpool: { zh: '{ "pitch": "g1|g2|g3", "sight": "lake|town" }：这个车位的露营者走到路边，想搭你的车去景点（车位要在 visitors 里）', en: '{ "pitch": "g1|g2|g3", "sight": "lake|town" }: that pitch’s camper walks to the roadside and asks for a lift (pitch must be within visitors)' }
  };
  const isInt = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
  const isText = (v) => !!v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === 2 && typeof v.zh === 'string' && v.zh.trim() !== '' && typeof v.en === 'string' && v.en.trim() !== '';
  const ID_RE = /^[a-z0-9][a-z0-9-]{0,39}$/;
  /* 严格校验：多一个字段、少一个必填、类型或取值不对都算错。ids = { places, quests, upgrades, sights }，返回错误列表（空 = 通过） */
  function validate(d, ids, expectId) {
    const err = [];
    if (!d || typeof d !== 'object' || Array.isArray(d)) return ['not an object'];
    for (const k of Object.keys(d)) if (!FIELDS[k]) err.push('unknown field: ' + k);
    for (const k in FIELDS) if (FIELDS[k].req && d[k] === undefined) err.push('missing: ' + k);
    if (d.id !== undefined && !(typeof d.id === 'string' && ID_RE.test(d.id))) err.push('bad id');
    if (expectId != null && d.id !== expectId) err.push('id does not match file name');
    for (const k of ['title', 'desc']) if (d[k] !== undefined && !isText(d[k])) err.push('bad ' + k);
    if (d.place !== undefined && !ids.places.includes(d.place)) err.push('unknown place: ' + d.place);
    if (d.quest !== undefined && d.quest !== FREE && !ids.quests.includes(d.quest)) err.push('unknown quest: ' + d.quest);
    if (d.time !== undefined && !(typeof d.time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(d.time))) err.push('bad time');
    if (d.day !== undefined && !isInt(d.day, 1, 365)) err.push('bad day');
    if (d.seed !== undefined && !isInt(d.seed, 0, 4294967295)) err.push('bad seed');
    if (d.gold !== undefined && !isInt(d.gold, 0, 99999)) err.push('bad gold');
    if (d.wood !== undefined && !isInt(d.wood, 0, 12)) err.push('bad wood');
    if (d.visitors !== undefined && !isInt(d.visitors, 0, PITCHES.length)) err.push('bad visitors');
    if (d.upgrades !== undefined && !(Array.isArray(d.upgrades) && d.upgrades.every(u => ids.upgrades.includes(u)) && new Set(d.upgrades).size === d.upgrades.length)) err.push('bad upgrades');
    for (const k of ['awning', 'fire']) if (d[k] !== undefined && typeof d[k] !== 'boolean') err.push('bad ' + k);
    if (d.awning === true && !(Array.isArray(d.upgrades) && d.upgrades.includes('awning'))) err.push('awning needs the awning upgrade');
    if (d.view !== undefined && !VIEWS.includes(d.view)) err.push('bad view');
    if (d.carpool !== undefined) {
      const c = d.carpool;
      if (!c || typeof c !== 'object' || Array.isArray(c) || Object.keys(c).length !== 2 || !PITCHES.includes(c.pitch) || !ids.sights.includes(c.sight)) err.push('bad carpool');
      else if (PITCHES.indexOf(c.pitch) >= (d.visitors || 0)) err.push('carpool pitch is not among visitors');
    }
    return err;
  }
  const api = { FREE, PITCHES, VIEWS, FIELDS, validate };
  if (typeof G === 'undefined') { globalThis.VaniloScene = api; return; }   // node：只要校验器和字段说明

  if (G.GUIDE.some(q => !q.id) || new Set(G.GUIDE.map(q => q.id)).size !== G.GUIDE.length) console.warn('scene.js: G.GUIDE 有步骤没写 id 或 id 重复');

  // status 一开始就按地址栏定：带 scene 参数就是 'loading'。main.js 的 boot（?auto=1）比下面的 run 先跑，G.begin 靠它知道这一局归场景管，不发见面礼（v0.10）
  const asked = (() => { try { return new URLSearchParams(location.search).has('scene'); } catch (e) { return false; } })();
  const SC = G.Scene = Object.assign(api, { id: null, status: asked ? 'loading' : 'none', errors: [], def: null, snap: null });
  SC.ids = () => ({ places: Object.keys(G.PLACES()), quests: G.GUIDE.map(q => q.id), upgrades: G.UPGRADES.map(u => u.id), sights: Object.keys(G.SIGHTS) });
  SC.questId = () => { const q = G.quest(); return q ? q.id : FREE; };
  const pick = (t) => tt(t.zh, t.en);

  function bar(msg) {
    let el = document.getElementById('sceneBar');
    if (!el) {
      el = document.createElement('div'); el.id = 'sceneBar';
      el.style.cssText = 'position:fixed;top:10px;left:50%;transform:translateX(-50%);z-index:9;display:flex;gap:10px;align-items:center;max-width:94vw;padding:6px 8px 6px 14px;border-radius:11px;background:var(--enamel);color:var(--cream);font-size:14px;line-height:1.3;box-shadow:var(--enamel-in),var(--rim),var(--drop);pointer-events:auto';
      const t = document.createElement('span'); t.id = 'sceneMsg'; t.style.cssText = 'white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0';
      const b = document.createElement('button'); b.id = 'sceneHome'; b.type = 'button'; b.textContent = tt('回到我的营地', 'Back to my camp');
      b.style.cssText = 'flex:none;border:0;border-radius:8px;padding:6px 12px;background:var(--glaze);box-shadow:var(--glaze-in);color:#fff;font:inherit;font-weight:600;cursor:pointer';
      b.onclick = () => { location.href = location.pathname; };   // 去掉所有参数重载：回到正式存档
      el.append(t, b); document.body.appendChild(el);
      // v0.11 打磨（#228）：窄屏上这一条自己占一行，顶栏、便签和通知整体往下让 44px，不再盖住金币和铁皮罐
      const st = document.createElement('style'); st.textContent = '@media (max-width:760px){body.scenebar #top{top:54px}body.scenebar #note,body.scenebar #note.min{top:136px}body.scenebar #toasts{top:270px}body.scenebar.notemin #toasts{top:184px}}';
      document.head.appendChild(st); document.body.classList.add('scenebar');
    }
    const chip = document.getElementById('cSand'); if (chip) chip.style.display = 'none';   // 和顶部条说的是一回事，免得叠在一起
    document.getElementById('sceneMsg').textContent = tt('场景试玩 · 不会存档', 'Scene preview · not saved') + (msg ? ' · ' + msg : '');
  }

  // 把这一局摆成场景的样子。全部同步做完，同一个种子摆出来的东西一样
  function apply(d) {
    if (!G.playing) G.begin();
    const S = G.S, C = G.Car, [h, m] = d.time.split(':').map(Number);
    G.random = G.rng(d.seed >>> 0);
    S.day = d.day; S.clock = h + m / 60; G.env = G.Env.compute(S.clock);
    S.gold = d.gold != null ? d.gold : 1000; S.wood = d.wood || 0;
    S.up = {}; for (const u of d.upgrades || []) S.up[u] = 1;
    S.fireUntil = d.fire ? G.now() + 10 : 0;
    S.pitches = {}; G.Guests.init();
    for (const id of PITCHES.slice(0, d.visitors || 0)) {
      const e = G.Guests.list.find(x => x.p.id === id); if (!e) continue;
      G.Guests.arrive(e); e.st = 'parked'; e.x = e.p.x; e.z = e.p.z; e.yaw = e.p.yaw; e.pop = 1;
    }
    S.qp = {};
    if (d.quest === FREE) { S.guideDone = true; S.quest = G.GUIDE.length; G.rollWishes(true); }
    else { S.guideDone = false; S.quest = G.GUIDE.findIndex(q => q.id === d.quest); S.guideDay = S.day; }   // guideDay：引导按这一天算，不会因为 day 大于 1 被马上收起
    G.goto(d.place);
    if (d.awning) { C.awningOpen = true; C.awning = 1; }
    if (d.view) window.Vanilo.view(d.view);
    const q = G.quest(); if (q && q.start) q.start();
    if (d.carpool) window.Vanilo.carpool(d.carpool.pitch, d.carpool.sight);
    G.UI.dirty = true; G.save();   // 沙盒键
    const P = G.Me.mode === 'drive' ? C : G.Me;
    SC.snap = { id: d.id, place: d.place, mode: G.Me.mode, x: +P.x.toFixed(2), z: +P.z.toFixed(2), day: S.day, clock: +S.clock.toFixed(3), gold: S.gold, wood: S.wood, quest: SC.questId(), up: Object.keys(S.up),
      fire: G.fireLit(), awning: !!C.awningOpen, ride: !!(G.Ride && G.Ride.b), wishes: S.guideDone ? S.wish.list.slice() : [],
      visitors: G.Guests.list.filter(e => e.st !== 'empty').map(e => ({ pitch: e.p.id, st: e.st, name: e.g.name, variant: e.g.variant, paint: e.g.paint, cards: e.g.cards.slice(), stay: Math.round(e.g.stay) })) };
  }

  function fail(why) {
    SC.status = 'error'; SC.errors = why;
    console.warn('scene', SC.id, why.join('; '));
    bar(tt('没找到能用的场景「' + String(SC.id).slice(0, 40) + '」，先在一局普通开局里逛逛', 'Could not load scene “' + String(SC.id).slice(0, 40) + '”; here is an ordinary new game instead'));
  }

  function navHook(q) {
    const id = q.get('nav'); if (id == null) return;
    const p = G.PLACES()[id];
    if (p) { G.setNav(p, p.name, 'p_' + id); G.UI.toast(tt('导航标到了「', 'Nav set to “') + p.name + tt('」。只放了标记，存档里什么都没改。', '”. Only a marker; nothing in your save changed.')); }
    else G.UI.toast(tt('没有叫「' + String(id).slice(0, 40) + '」的地点，导航没变。', 'There is no place called “' + String(id).slice(0, 40) + '”; nav unchanged.'));
  }

  function run() {
    if (!G.W || !G.W.STAMPS) { SC.status = 'none'; return; }   // WebGL 开不起来时 boot 没建世界，什么都不做
    let q; try { q = new URLSearchParams(location.search); } catch (e) { SC.status = 'none'; return; }
    if (!q.has('scene')) { navHook(q); return; }
    SC.id = q.get('scene'); SC.status = 'loading'; bar(tt('正在摆场景…', 'Setting up the scene…'));
    if (!ID_RE.test(SC.id)) { fail(['bad scene id']); navHook(q); SC.ready = Promise.resolve(SC.status); return; }
    SC.ready = fetch('scenes/' + SC.id + '.json', { cache: 'no-cache' })
      .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(d => {
        const errs = validate(d, SC.ids(), SC.id); if (errs.length) return fail(errs);
        SC.def = d; apply(d); SC.status = 'ok'; bar(''); document.getElementById('sceneBar').title = pick(d.title);   // 标题放在提示里，条子保持短，不挡顶栏的时钟
        G.UI.toast(pick(d.title) + tt('：', ': ') + pick(d.desc), 'story');
      })
      .catch(e => fail([String(e && e.message || e)]))
      .then(() => { navHook(q); return SC.status; });
  }
  // main.js 的 boot 先注册，所以这里一定在 boot 之后跑
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
})();
