/* Vanilo · 你不在的时候：房车自己出门（#208 第 0 阶段，v0.10 第 1 项，主设计师定稿）
   规则版托管，纯前端、可复现。不调模型、不花钱、不催、不推送。
   - 时钟：行程按现实时间走（#208 设计首评选项 A）。营地追帧（G.catchUp，游戏内最多 48 小时）照旧，停车收入、铁皮罐一概不动。
   - 离开满 30 分钟就出门。v0.13.6（#320）起按办的事算时间：路上来回 30 分钟，每办一件 45 分钟，两件共约 2 小时（第一章只办一件，约 1 小时 15 分）；去 1～2 个现有地点。
     以前存下的行程（v: 1）照它自己的时间走完。开着不动、中途打开看到 TA 在外面，见 outing.js。去哪儿按一个小规则打分：想看的、还没盖章的、出发时段、油量、水电。
     云岭垭口、沙湾（#207）运行时有那两枚印章才算进来。麦田风车要过浅滩，装了涉水喉才去。
   - 油 < 15% 不出门，画册写「油不多了，就在营地看了一天云」。出门不耗油、不耗水电（不让托管间接花钱）。
   - 每趟 1～3 件事，只取游戏里真有的东西：一样纪念品（必有）、到点的景（日出坡的日出、镜湖的日落、松林的夜）、
     碰见来营地停过的露营者、爆胎后老秦来帮忙（修车厂营业时间里才有，不收钱）。没有天气系统，所以不写天气。
   - 全部由 lastSeen 和存档里的种子推出来：同一份存档重算，结果一字不差（G.Away.plan）。
   - 回来时：没出门 / 还在路上（家位空着，「去找它」）/ 已经回来（画册多一页「这趟出门」：路线、明信片、经历、纪念品）。
   - 统计：vl_return_<离开时长分档>、vl_trip_view、vl_souvenir_open、vl_go_find，走 functions/api/ev.js，只带匿名 ID、事件名、版本。
     v0.13（#312，用户 2026-12-27 定）：取消 A/B 分组，所有人的车都出门；沙盒里 ?away=0 可以关掉。
   - 前七章（story.js）：找回七页旧路书。一天最多一章，按「回来那天」算，所以隔天回来一定有下一章；断几天也从下一章接着来。第 7 章车不出门，收到一张明信片。
     引导没做完也能出门，只是不会让人碰上「车还在外面」（引导要用车）。
   - v0.13.6（#320，用户 2026-12-28）：切到后台满 30 分钟和关掉页面一样会出门，但仍不发 vl_return（首评：否则分母虚高）。 */
'use strict';
(function () {
  const MIN = 60e3, HOUR = 3600e3;
  const GO_AFTER = 30 * MIN, ROAD = 30 * MIN, JOB = 45 * MIN, FUEL_MIN = 15, BOX_MAX = 60, CARDS_MAX = 8, SALT = 'vl208';
  const AID_KEY = 'ce.analytics.aid', OPT_OUT_KEY = 'ce.analytics.optout', ENDPOINT = '../api/ev';   // 与 src/shared/analytics.ts 同一套键和接口
  const AID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const h32 = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };   // FNV-1a

  /* ---------- 存档：S.away，老存档没有就补默认值 ---------- */
  const WANTS = { any: () => tt('随便走走', 'Just wander'), dawn: () => tt('看日出', 'See a sunrise'), water: () => tt('找个安静的水边', 'Find some quiet water') };
  function st() {
    const S = G.S; let a = S.away; if (!a || typeof a !== 'object') a = S.away = {};
    if (!(typeof a.seed === 'number' && (a.seed >>> 0) === a.seed)) a.seed = h32(SALT + ':' + (S.lastSeen || 0));   // 由存档推出来，不用随机数：老存档第一次重算也一样
    if (!WANTS[a.want]) a.want = 'any';
    if (!Array.isArray(a.box)) a.box = []; if (!Array.isArray(a.cards)) a.cards = [];
    if (a.trip === undefined) a.trip = null; if (a.last === undefined) a.last = null; a.n = a.n | 0;
    a.story = G.Story.fix(a.story);
    return a;
  }

  const dayKey = (ms) => { const d = new Date(ms); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
  /** 这次回来该给第几章；故事讲完了、今天已经给过就是 0 */
  const nextCh = (now) => { const s = st().story; return s.n < G.Story.LAST && s.day !== dayKey(now) ? s.n + 1 : 0; };

  /* ---------- 去哪儿 ---------- */
  const DEST = [
    { id: 'lake', water: 3, dusk: 2 }, { id: 'hill', dawn: 3 }, { id: 'woods', night: 1 }, { id: 'mill', need: () => !!G.S.up.snorkel }, { id: 'shop', day: 1 },
    { id: 'pass', dawn: 1 }, { id: 'dunes', water: 1 }   // #207 合入后才有这两枚印章
  ];
  const NAME = { shop: () => tt('旧镇', 'Old Town') };
  function spot(id) {
    const W = G.W, P = G.PLACES(), p = P[id];
    if (p && !p.foot) return { id, x: p.x, z: p.z, yaw: p.yaw, name: NAME[id] ? NAME[id]() : p.name };
    const s = (W.STAMPS || []).find(s => s.id === id); if (!s) return null;
    const r = W.route(0, -20, s.x, s.z); let x = s.x + 4, z = s.z, yaw = 0;
    if (r && r.length > 1) { const a = r[r.length - 2], b = r[r.length - 1]; x = b[0]; z = b[1]; yaw = Math.atan2(b[0] - a[0], b[1] - a[1]); }
    return { id, x, z, yaw, name: s.name };
  }
  const nm = (id) => { const s = spot(id); return s ? s.name : id; };

  /* ---------- 现实时段（行程用现实时间） ---------- */
  const partOf = (ms) => { const h = new Date(ms).getHours(); return h < 5 ? 'night' : h < 9 ? 'dawn' : h < 11 ? 'am' : h < 14 ? 'noon' : h < 17 ? 'pm' : h < 20 ? 'dusk' : 'night'; };
  const PART = { night: () => tt('夜里', 'at night'), dawn: () => tt('清晨', 'early in the morning'), am: () => tt('上午', 'in the morning'), noon: () => tt('中午', 'around noon'), pm: () => tt('下午', 'in the afternoon'), dusk: () => tt('傍晚', 'towards evening') };
  const hourOf = (ms) => { const d = new Date(ms); return d.getHours() + d.getMinutes() / 60; };
  const dateOf = (ms) => { const d = new Date(ms); return G.LANG === 'zh' ? (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日' : d.toLocaleDateString(G.LANG === 'en' ? 'en-GB' : G.LTAG, { day: 'numeric', month: 'short' }); };

  /* ---------- 纪念品：每处两样，都是那儿真有的东西 ---------- */
  const GIFTS = {
    lake: [['一颗被湖水磨圆的小石子', 'a pebble worn smooth by the lake'], ['一根野鸭掉下的羽毛', 'a feather a wild duck left behind']],
    hill: [['坡顶长椅边的一朵小野花，夹平了', 'a little wildflower from beside the hilltop bench, pressed flat'], ['一块晒得发暖的石片', 'a flake of stone, warm from the sun']],
    woods: [['一颗完整的松果', 'a whole pine cone'], ['一小截带松香的枯枝', 'a twig that still smells of resin']],
    mill: [['一小束麦穗', 'a small bunch of wheat ears'], ['风车底下捡的一角旧帆布', 'a corner of old sailcloth from under the windmill']],
    shop: [['补给站老板顺手给的一盒火柴', 'a box of matches the supply-stop owner handed over'], ['砖墙根捡的一枚旧瓶盖', 'an old bottle cap from the foot of a brick wall']],
    garage: [['老秦给的一颗旧螺母，擦得很亮', 'an old nut from Old Qin, polished bright'], ['一小块叠得整整齐齐的擦车布', 'a small polishing cloth, neatly folded']],
    pass: [['垭口风里落下的一束松针', 'a tuft of pine needles that fell in the wind at the pass'], ['一块云岭的碎石', 'a chip of stone from Cloud Ridge']],
    dunes: [['一小瓶沙湾的细沙', 'a little jar of fine sand from Sand Cove'], ['一截被风磨白的漂流木', 'a piece of driftwood bleached by the wind']]
  };
  const giftName = (b) => { const g = (GIFTS[b.at] || GIFTS.lake)[b.g] || GIFTS.lake[0]; return tt(g[0], g[1]); };
  const MOMENT = { hill: 'dawn', lake: 'dusk', woods: 'night' };   // 只有时段对上了才写这一句

  /* ---------- 规则版行程：纯函数，同一份存档 + 同一个 lastSeen（+ 第几章）→ 同一趟 ---------- */
  function plan(S, from, ch) {
    const a = st(), r = G.rng(h32(SALT + ':' + from + ':' + a.seed));
    const dep = from + GO_AFTER, fuel = S.fuel == null ? 100 : S.fuel;
    if (fuel < FUEL_MIN) return { v: 2, from, dep, stay: 'fuel' };
    const part = partOf(dep), pk = part === 'dawn' || part === 'dusk' || part === 'night' ? part : 'day', rv = S.rv || {}, low = rv.fresh < 15 || rv.batt < 20, cand = [];
    for (const d of DEST) {
      if (d.need && !d.need()) continue; if (!spot(d.id)) continue;
      let s = 1 + r() * 1.5;
      if (!S.stamps[d.id]) s += 1.5;
      if (a.want === 'dawn' && d.dawn) s += 3; if (a.want === 'water' && d.water) s += d.water;
      if (d[pk]) s += d[pk];
      cand.push({ id: d.id, s: Math.round(s * 1000) / 1000 });
    }
    cand.sort((x, y) => y.s - x.s || (x.id < y.id ? -1 : 1));
    const two = r() < 0.55, n = ch || fuel < 35 || low || cand.length < 2 || !two ? 1 : 2;   // 油少、水电低：只去一处，早点回来
    const stops = ch ? [G.Story.at(a.story, ch)] : cand.slice(0, n).map(c => c.id), m = stops.length, leg = ROAD / (m + 1), ev = [];
    const names = []; for (const x of S.receipts || []) if (x && x.name && !names.some(y => y.name === x.name)) names.push(x);
    // 两件事：一样纪念品（必有），另一件按这个先后挑真做得成的：到点的景 → 碰见来过营地的露营者 → 找印章亭（修车厂没有亭子，白天和老秦聊两句）。第一章只办一件，早点带回来
    const gi = m > 1 ? r() * 2 | 0 : 0, g = r() * 2 | 0, chat = r(), who = r(), bad = r(), oi = m > 1 ? 1 - gi : 0;
    const t0 = dep + leg * (oi + 1) + (oi || m === 1 ? JOB : 0), id = stops[oi], p = MOMENT[id]; let two2 = null;
    if (ch !== 1) {
      if (p && partOf(t0 + JOB / 2) === p) two2 = { k: 'scene' };
      else if (!ch && names.length && chat < 0.6) { const x = names[who * names.length | 0]; two2 = { k: 'meet', n: x.name, car: x.car || '' }; }
      else two2 = other(S, id, t0);
    }
    const slots = [{ k: 'gift', i: gi, g }]; if (two2) slots.push(Object.assign(two2, { i: oi })); slots.sort((x, y) => x.i - y.i || (x.k === 'gift' ? -1 : 1));
    const arr = []; let t = dep; for (let i = 0; i < m; i++) { t += leg; arr.push(t); for (const e of slots) if (e.i === i) { t += JOB; ev.push(Object.assign({ k: e.k, at: stops[i] }, e, { t })); } }
    // 小意外：去那儿的路上爆胎，老秦（营业时间 8–18 点）来帮忙，不收钱
    if (!ch && bad < 0.25) { const i = m - 1, tm = arr[i] - 3 * MIN; if (hourOf(tm) >= 8 && hourOf(tm) < 18) { ev.push({ k: 'flat', at: stops[i], i, t: tm }); ev.sort((x, y) => x.t - y.t); } }
    const out = { v: 2, from, dep, end: t + leg, arr, stops, ev, st: 'out', want: a.want }; if (ch) out.ch = ch; return out;
  }
  // 印章亭只是找到它：路书上的章留给玩家自己盖（s：盖过没有，决定那一句怎么写）
  const hutOf = (id) => (G.W.STAMPS || []).find(s => s.id === (id === 'shop' ? 'town' : id)) || null;
  const other = (S, id, t) => hutOf(id) ? { k: 'hut', s: S.stamps[id === 'shop' ? 'town' : id] ? 1 : 0 } : id === 'garage' && hourOf(t) >= 8 && hourOf(t + JOB) < 18 && hourOf(t + JOB) >= 8 ? { k: 'qin' } : null;
  const stopAt = (t, now) => t.arr ? Math.max(0, t.arr.filter(x => now >= x).length - 1) : Math.max(0, Math.min(t.stops.length - 1, Math.floor((now - t.dep) / ((t.end - t.dep) / t.stops.length))));

  /* ---------- 摆车和人 ---------- */
  function placeVan(id) { const s = spot(id); if (!s) return; G.Car.place(s.x, s.z, s.yaw); G.Car.awningOpen = false; }
  function homeVan() { const hp = G.W.pitches[0]; G.Car.place(hp.x, hp.z, hp.yaw); }
  // 车不在：人站在家位旁边，朝着空出来的车位
  function walkAtHome() {
    const W = G.W, Me = G.Me, hp = W.pitches[0]; let x = null, z = null;
    for (const k of [3.4, -3.4, 4.6, -4.6]) { const px = hp.x + k * Math.cos(hp.yaw), pz = hp.z - k * Math.sin(hp.yaw), q = W.push(px, pz, 0.4); if (Math.hypot(q[0], q[1]) < 0.3 && W.WATER - W.h(px, pz) < 0.2) { x = px; z = pz; break; } }
    if (x == null) { const f = G.PLACES().fire; x = f.x; z = f.z; }
    Me.tr = null; Me.hopPose = null; Me.mode = 'walk'; Me.sitAt = null; Me.emo = null; Me.vel = 0; Me.x = x; Me.z = z; Me.y = Me.groundY(x, z); Me.yaw = Math.atan2(hp.x - x, hp.z - z);
    G.Cam.mode = 0; G.Cam.yaw = Me.yaw; G.Cam.snap = true;
  }
  function driveAt() { const Me = G.Me; if (Me.sitAt) Me.stand(); Me.tr = null; Me.hopPose = null; Me.mode = 'drive'; Me.sitAt = null; G.Cam.off = 0; G.Cam.yaw = G.Car.yaw; G.Cam.snap = true; }

  /* ---------- 结束一趟：已经发生的照样带回来 ---------- */
  function finish(t, at, how, now = Date.now()) {
    const a = st(), s = a.story, c = nextCh(now); t.st = 'done';
    // 昨天出门时没轮到新的一章、今天才回来：顺路再去一处，把那页带回来
    if (!t.ch && how === 'home' && c && c < G.Story.LAST) { t.ch = c; t.stops.push(G.Story.at(s, c)); }
    if (t.ch) { s.n = t.ch; s.day = dayKey(now); } t.back = Math.min(at, t.end); t.how = how; t.ev = t.ev.filter(e => e.t <= t.back);
    t.seen = 0; t.no = a.n = a.n + 1; t.pcAt = how === 'home' ? t.stops[t.stops.length - 1] : t.stops[stopAt(t, t.back)];
    t.pcT = how === 'home' ? t.arr ? (t.arr[t.arr.length - 1] + t.end - ROAD / (t.arr.length + 1)) / 2 : Math.round(t.dep + (t.stops.length - 0.5) * (t.end - t.dep) / t.stops.length) : t.back; t.pcH = Math.round(hourOf(t.pcT) * 100) / 100;   // 明信片：它在那儿的时段
    for (const e of t.ev) if (e.k === 'gift') a.box.unshift({ g: e.g, at: e.at, t: e.t, no: t.no });
    if (a.box.length > BOX_MAX) a.box.length = BOX_MAX;
    a.last = t; a.trip = null; G.UI.dirty = true; return t;
  }

  /* ---------- 统计（与 src/shared/analytics.ts 同规则：本机地址、?dev、沙盒、关闭了统计都不发） ---------- */
  const q0 = (() => { try { return new URLSearchParams(location.search); } catch (e) { return new URLSearchParams(''); } })();
  function canSend() {
    try { if (G.SANDBOX || q0.has('dev')) return false; const h = location.hostname; if (!h || h === 'localhost' || h === '127.0.0.1' || h === '[::1]' || h.endsWith('.localhost')) return false; return localStorage.getItem(OPT_OUT_KEY) !== '1'; } catch (e) { return false; }
  }
  function uuid() { const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80; const h = [...b].map(x => x.toString(16).padStart(2, '0')).join(''); return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20); }
  // 匿名 ID：本机已有就用；没有时只在会发统计的情况下新建（和主游戏 getOrCreateAid 一样），不发统计就不造 ID
  function aid(create) {
    try { const cur = localStorage.getItem(AID_KEY); if (AID_RE.test(cur || '')) return cur; if (!create || !canSend()) return null; const id = uuid(); localStorage.setItem(AID_KEY, id); return localStorage.getItem(AID_KEY) === id ? id : null; } catch (e) { return null; }
  }
  const ver = () => ('vanlife-' + G.VERSION).toLowerCase().replace(/[^0-9a-z.-]/g, '').slice(0, 40) || 'unknown';
  function send(ev) {
    Away.sent.push(ev); if (!canSend()) return; const id = aid(true); if (!id) return;
    try { if (navigator.sendBeacon) navigator.sendBeacon(ENDPOINT, new Blob([JSON.stringify({ aid: id, ev, v: ver() })], { type: 'text/plain' })); } catch (e) { /* 统计失败不影响游戏 */ }
  }
  const bucket = (ms) => ms < 30 * MIN ? 'lt30m' : ms < 6 * HOUR ? '30m_6h' : ms < 24 * HOUR ? '6h_24h' : 'gt24h';

  /* ---------- 对外 ---------- */
  const Away = G.Away = {
    sent: [], ret: null, found: null, viewed: {}, boxOpened: false,
    plan, spot, bucket, st, send, canSend, ver,   // send：guitar.js（#154）、sit.js（#219 生活区）也走这一个口子发统计
    // v0.13 起不再分组：人人都是 B（出门）。沙盒 ?away=0 还能看「不出门」的样子
    group() { return G.SANDBOX && q0.get('away') === '0' ? 'A' : 'B'; },
    on() { return this.group() === 'B'; },
    // v0.10 打磨（#218）：房车这会儿在外面（家位空着）。空车位上方挂「你的家位 · 房车出门了」，合上画册后说一声，步行时 R 是「去找它」
    out() { const a = G.S && G.S.away, t = a && a.trip; return !!(t && t.st === 'out'); },
    k: { nm, partOf, PART, stopAt, finish, homeVan, placeVan, driveAt, nextCh, hutOf, other, esc, GO_AFTER, MIN },   // outing.js 用
    pitchPos() { const hp = G.W.pitches[0]; return [hp.x, G.W.h(hp.x, hp.z) + 1.7, hp.z]; },
    backText() { const t = st().trip, today = new Date(t.end).toDateString() === new Date().toDateString(); return tt('房车出门了，大概' + (today ? '' : '明天') + PART[partOf(t.end)]() + '回来。', 'The van has gone out and should be back ' + (today ? '' : tt('明天', 'tomorrow ')) + PART[partOf(t.end)]() + '.'); },
    walkPrompt(list) { if (G.Outing.on()) return; const C = G.Car, Me = G.Me; if (Me.tr || Math.hypot(C.x - Me.x, C.z - Me.z) < 30) return; list.push({ k: 'R', t: tt('去找它（房车出门了）', 'Go find it (the van is out)'), s: tt('去找它', 'Find it'), fn: () => this.goFind() }); },
    sync() {
      const o = this.out(), T = G.UI && G.UI.homeTag;
      if (T && T.out !== o) { T.out = o; T.w = 0; T.el.textContent = o ? tt('你的家位 · 房车出门了', 'Your home pitch · the van is out') : tt('你的家位', 'Your home pitch'); T.el.classList.toggle('spot', o); }
      if (!o) { this.told = false; return; }
      if (!this.told && G.playing && !G.UI.modal && !G.Outing.on()) { this.told = true; G.UI.toast(this.backText() + kb(tt('不去也行，它会自己回来；想去就按 R「去找它」。', ' No need to go: it will come back by itself. Press R to go find it if you like.'), tt('不去也行，它会自己回来；想去就点「去找它」。', ' No need to go: it will come back by itself. Tap “Find it” if you like.')), 'story'); }
    },
    // 回来（开页面读到存档时，G.comeBack 调用；在追帧之前，输入只有存档本身）
    // quiet：切到后台再回来，不算一次「回来」，只是不发统计
    onReturn(from, now, quiet) {
      const S = G.S; this.ret = null; if (!S.started) return null;
      const a = st(); if (!G.SANDBOX && !quiet) send('vl_return_' + bucket(now - from));
      let t = a.trip;
      if (t && t.st === 'out') {   // 上回出门还没回来（中途来过一次、没去找它）
        if (now >= t.end) { finish(t, t.end, 'home', now); homeVan(); this.ret = { k: 'back', t }; }
        else { if (t.v >= 2) G.Outing.view(t, now); else { placeVan(t.stops[stopAt(t, now)]); t.cur = stopAt(t, now); walkAtHome(); } this.ret = { k: 'out', t }; }
        return this.ret;
      }
      if (!this.on() || now - from < GO_AFTER) return null;   // 离开不到 30 分钟：照旧
      const ch = nextCh(now);
      if (ch === G.Story.LAST) {   // 最后一章：车没出门，来了一张明信片
        a.story.n = ch; a.story.day = dayKey(now); t = a.last = { v: 1, from, dep: from, st: 'done', stay: 'mail', ch }; this.ret = { k: 'mail', t }; return this.ret;
      }
      t = plan(S, from, ch);
      if (!S.guideDone && !t.stay && now < t.end) return null;   // 引导还没做完：车得在家，等下回再说
      if (t.stay) { t.st = 'done'; if (!a.last || a.last.stay) a.last = t; this.ret = { k: 'fuel', t }; return this.ret; }
      if (now < t.dep) return null;   // 还没来得及出门
      a.trip = t;
      if (now >= t.end) { finish(t, t.end, 'home', now); homeVan(); this.ret = { k: 'back', t }; }
      else {
        const r = S.rv; if (r && r.plug) { r.batt = 100; r.plug = false; }   // 出门前一直接着岸电：电是满的；车开走了，线收好
        G.Outing.view(t, now); this.ret = { k: 'out', t };
      }
      return this.ret;
    },
    // v0.12.2：停在开始页时切走又回来：只把已经在外面的那一趟推进到现在，不算一次新的「离开」
    resume(now) {
      const t = st().trip; if (!t || t.st !== 'out') return;
      if (now >= t.end) { finish(t, t.end, 'home', now); G.Outing.end(); homeVan(); this.ret = { k: 'back', t }; }
      else if (t.v >= 2) G.Outing.view(t, now);
      else { const i = stopAt(t, now); if (i !== t.cur) { placeVan(t.stops[i]); t.cur = i; } }
    },
    // 去找它：车出现在它这会儿在的地方，人坐进驾驶位，行程提前结束，已经发生的照样带回来
    goFind() {
      if (G.Outing.on()) { G.UI.close(); return G.Outing.take(); }
      const a = st(), t = a.trip; if (!t || t.st !== 'out') return false; const now = Date.now(), id = t.stops[stopAt(t, now)];
      send('vl_go_find'); placeVan(id); driveAt(); finish(t, now, 'found'); this.found = t; G.UI.close();
      G.UI.toast(tt('在', 'Found it at ') + nm(id) + tt('找到了它。这趟出门记在路书「画册」页最上面。', '. This trip is at the top of the logbook’s Album page.'), 'story'); G.A.play('chime'); G.save(); return true;
    },
    // 在线时：行程到点自己回家位；走过去上了车也算找到它；人不在跟前时，换到下一处
    tick() {
      const a = G.S.away, t = a && a.trip; if (!t || t.st !== 'out' || !G.playing || this.shooting || G.Outing.on()) return;
      const now = Date.now(), C = G.Car, Me = G.Me, near = Math.hypot(Me.x - C.x, Me.z - C.z) < 30;
      if (Me.mode === 'drive' && !Me.tr) { finish(t, now, 'found'); this.found = t; G.UI.toast(tt('找到它了。这趟出门记在路书「画册」页最上面。', 'Found it. This trip is at the top of the logbook’s Album page.'), 'story'); G.save(); return; }
      if (now >= t.end) {
        if (near) return;   // 你就在它旁边：等你上车
        finish(t, t.end, 'home'); homeVan(); G.UI.toast(tt('房车自己回来了，停回了家位。这趟出门记在路书「画册」页最上面。', 'The van came back by itself and is at the home pitch. This trip is at the top of the logbook’s Album page.'), 'story'); G.save(); return;
      }
      const i = stopAt(t, now); if (i !== t.cur && !near) { placeVan(t.stops[i]); t.cur = i; }
    },
    // 「你不在的时候」画册：往右页加几行；返回的按钮放进书外的行动栏（ui.js openReturn 调用）
    album(L) {
      const R = this.ret; if (!R) return ''; const t = R.t, put = (s) => L.splice(Math.min(1, L.length), 0, s);
      if (R.k === 'fuel') { put(!G.W.inCamp(G.Car.x, G.Car.z) ? tt('油不多了，车就停在原地看了一天云。', 'Fuel was low, so the van stayed where it was and watched the clouds all day.') : tt('油不多了，就在营地看了一天云。', 'Fuel was low, so it stayed at camp and watched the clouds all day.')); return ''; }
      if (R.k === 'out') {
        put(tt('不去找也行，它会自己回来。', 'No need to go looking; it will come back by itself.')); put(this.backText());
        return '<button class="sub" id="awFind">' + tt('去找它', 'Go find it') + '</button>';
      }
      if (R.k === 'mail') { put(tt('车今天没出门。营地收到一张明信片，是寄给它的。', 'The van stayed home today. A postcard came to the camp, addressed to it.')); return '<button class="sub" id="awTrip">' + tt('看看明信片 →', 'Read the postcard →') + '</button>'; }
      if (t.ch) put(t.ch === 1 ? tt('座位底下多了一页发黄的纸，不是你写的。', 'There is a yellowed page under the seat. You did not write it.') : tt('它又带回一页旧路书。', 'It brought back another page of the old logbook.'));
      put(tt('房车自己出门转了一趟，已经停回家位了。', 'The van went out for a trip on its own and is back at the home pitch.'));
      return '<button class="sub" id="awTrip">' + (t.ch ? tt('看它带回的那页 →', 'Read the page →') : tt('这趟出门 →', 'This trip →')) + '</button>';
    },
    bindAlbum() { const f = $('awFind'), p = $('awTrip'); if (f) f.onclick = () => this.goFind(); if (p) p.onclick = () => this.openTrip(); },
    // 路书「画册」页最上面一条：这趟想看什么（三选一）、这趟出门、纪念盒
    bookStrip() {
      const S = G.S, a = st(); if (!S.guideDone && !a.box.length) return ''; const on = this.on(), t = a.trip, L = a.last;
      if (!on && !L && !a.box.length) return '';
      let h = '<div class="awstrip">';
      const s = a.story, tale = on && s.n < G.Story.LAST;   // 故事没讲完时，去哪儿由故事定，不摆没用的选项
      if (s.n && tale) h += '<div class="awrow"><span class="hand">' + tt('旧路书找回了 ' + s.n + ' 页，还差 ' + (G.Story.LAST - s.n) + ' 页。', s.n + ' of ' + G.Story.LAST + ' old pages found.') + '</span></div>' + (t ? '' : this.pickRow());
      if (on && !tale) h += '<div class="awrow"><span class="hand">' + tt('这趟想看什么：', 'Next time, it would like to: ') + '</span><div class="seg" id="awWant">' + Object.keys(WANTS).map(k => '<button data-w="' + k + '" class="' + (a.want === k ? 'on' : '') + '">' + WANTS[k]() + '</button>').join('') + '</div></div>';
      if (t && t.st === 'out') h += '<div class="awrow"><span class="hand">' + tt('房车出门了，大概' + PART[partOf(t.end)]() + '回来。', 'The van is out and should be back ' + PART[partOf(t.end)]() + '.') + '</span>' + '<button class="sub" id="awFind2">' + (t.v >= 2 ? tt('我来开', 'I’ll drive') : tt('去找它', 'Go find it')) + '</button></div>';
      h += '<div class="awrow">' + (L && L.stay === 'mail' ? tt('<button class="sub" id="awTrip2">那张明信片</button>', '<button class="sub" id="awTrip2">The postcard</button>') : L && !L.stay ? tt('<button class="sub" id="awTrip2">这趟出门</button>', '<button class="sub" id="awTrip2">This trip</button>') : '') + tt('<button class="sub" id="awBox">纪念盒（', '<button class="sub" id="awBox">Keepsake box (') + a.box.length + tt('）</button>', ')</button>') + '</div></div>';
      return h;
    },
    // 一页旧路书；ends 为真时写上念想
    page(ch, hook) { const s = st().story, k = hook ? G.Story.hook(ch) : ''; return '<div class="awold" data-ch="' + ch + '"><small>' + (ch === G.Story.LAST ? tt('明信片 · 寄给这辆车', 'Postcard · to the van') : tt('旧路书 · 第 ' + ch + ' 页', 'Old logbook · page ' + ch)) + '</small><p class="hand">' + esc(G.Story.text(s, ch)) + '</p>' + (k ? '<p class="awhook">' + esc(k) + '</p>' : '') + '</div>'; },
    // 下一页往哪儿找：出发前都能改
    pickRow() { const s = st().story, P = G.Story.pick(s); if (!P) return ''; const v = G.Story.at(s, P.at); return '<div class="awrow awpick"><span class="hand">' + P.q() + '</span><div class="seg">' + P.o.map(o => '<button data-pick="' + o[0] + '" aria-pressed="' + (v === o[0]) + '" class="' + (v === o[0] ? 'on' : '') + '">' + o[1]() + '</button>').join('') + '</div></div>'; },
    bindPick() { const bs = [...document.querySelectorAll('.awpick [data-pick]')]; bs.forEach(b => b.onclick = () => { const s = st().story, P = G.Story.pick(s); if (!P) return; s.pick[P.at] = b.dataset.pick; bs.forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); }); G.A.play('pop'); G.save(); }); },
    read(ch) { const s = st().story; const bit = 1 << (ch - 1); if (!(s.rd & bit)) { s.rd |= bit; s.seen = Math.max(s.seen, ch); send('vl_story_' + ch); G.save(); } },
    // 第 7 章：左边是寄来的明信片，右边是留给你写的最后一页
    openMail() {
      const s = st().story; this.read(G.Story.LAST);
      const h = '<div class="album"><div class="pg l"><div class="daytag">' + tt('一张明信片', 'A postcard') + '</div>' + this.page(G.Story.LAST) + '</div><div class="pg r"><h2>' + tt('最后一页', 'The last page') + '</h2><div id="awEnd"></div></div></div>' +
        G.UI.albumBar('<button class="sub" id="awBox3">' + tt('打开纪念盒', 'Open the keepsake box') + '</button>', 'awClose');
      G.UI.open('trip', h, false, true); $('awClose').onclick = () => { G.A.init(); G.UI.close(); }; $('awBox3').onclick = () => this.openBox();
      const el = $('awEnd'), draw = () => {
        el.innerHTML = s.end >= 0 ? '<div class="awold"><p class="hand">' + esc(G.Story.ENDS[s.end]()) + '</p></div><p class="hand">' + tt('七页都齐了，收进了纪念盒。车还会自己出门，想回来看就回来看。', 'All seven pages are together in the keepsake box. The van will keep going out. Come back whenever you like.') + '</p>'
          : '<p class="hand">' + tt('他们留了一页空白。你想写哪一句？', 'They left a page blank. What would you like to write?') + '</p><div class="awends">' + G.Story.ENDS.map((f, i) => '<button class="sub" data-end="' + i + '">' + esc(f()) + '</button>').join('') + '</div>';
        el.querySelectorAll('[data-end]').forEach(b => b.onclick = () => { s.end = +b.dataset.end; send('vl_story_end'); G.A.play('chime'); G.save(); draw(); });
      };
      draw(); return true;
    },
    bindBook() {
      this.bindPick();
      document.querySelectorAll('#awWant [data-w]').forEach(b => b.onclick = () => { st().want = b.dataset.w; G.A.play('pop'); G.UI.openBook(0); });
      const f = $('awFind2'), p = $('awTrip2'), x = $('awBox'); if (f) f.onclick = () => this.goFind(); if (p) p.onclick = () => this.openTrip(); if (x) x.onclick = () => this.openBox();
    },
    // 「这趟出门」：左页路线和明信片，右页经历和纪念品
    openTrip() {
      const a = st(), t = a.last; if (t && t.stay === 'mail') return this.openMail(); if (!t || t.stay) return false; if (t.ch) this.read(t.ch);
      if (!this.viewed[t.from]) { this.viewed[t.from] = 1; send('vl_trip_view'); } t.seen = 1;
      const stops = t.stops.slice(0, t.how === 'home' ? t.stops.length : stopAt(t, t.back) + 1), route = [tt('家位', 'Home')].concat(stops.map(nm)).concat(t.how === 'home' ? [tt('家位', 'Home')] : []).join(' → ');
      const card = a.cards.find(c => c.id === t.from), lines = t.ev.map(e => this.line(e)), gifts = t.ev.filter(e => e.k === 'gift');
      const h = '<div class="album"><div class="pg l"><div class="daytag">' + tt('第 ' + t.no + ' 次出门', 'Trip ' + t.no) + '<small>' + dateOf(t.dep) + '</small></div>' +
        '<div class="polaroid" style="width:min(290px,92%)"><span class="ph"><img id="awPc" alt=""' + (card ? ' src="' + card.u + '"' : '') + '></span><span id="awPcCap">' + esc(nm(t.pcAt) + tt(' · ', ' · ') + PART[partOf(t.pcT)]()) + '</span></div>' +
        '<div class="awmap"><img id="awMap" alt="" src="' + this.mapURL(stops, t.how === 'home') + '"><span class="note">' + esc(route) + '</span></div></div>' +
        '<div class="pg r"><h2>' + tt('这趟出门', 'This trip') + '</h2>' + (t.ch ? this.page(t.ch, true) + (t.ch === a.story.n ? this.pickRow() : '') : '') + (lines.length ? lines.map(s => '<p class="hand">' + esc(s) + '</p>').join('') : t.ch ? '' : '<p class="hand">' + tt('刚出门不久，还没遇上什么事。', 'It had only just set off; nothing had happened yet.') + '</p>') + (!t.ch && a.story.end >= 0 && stops.includes('lake') ? '<p class="hand">' + tt('它又在湖边停了很久。', 'It stayed a long while by the lake again.') + '</p>' : '') +
        (gifts.length ? '<div class="awgifts"><p class="hand">' + tt('带回来的：', 'Brought back:') + '</p>' + gifts.map(e => '<p class="hand awgift">· ' + esc(giftName(e)) + '</p>').join('') + '<p class="note">' + tt('放进了纪念盒。纪念品没有金币价值，不能卖，也不改车和营地。', 'Into the keepsake box. Keepsakes have no gold value, cannot be sold, and change nothing about the van or the camp.') + '</p></div>' : '') +
        '<div class="row awrow" id="awPcRow"></div></div></div>' +
        G.UI.albumBar('<button class="sub" id="awBox3">' + tt('打开纪念盒', 'Open the keepsake box') + '</button>', 'awClose');   // 画册已经翻开，这一页不再演封面
      G.UI.open('trip', h, false, true);
      $('awClose').onclick = () => { G.A.init(); G.UI.close(); }; $('awBox3').onclick = () => this.openBox();
      this.pcRow(t); this.bindPick();
      if (!card && t.keep !== 0) this.shoot(t);
      return true;
    },
    // 明信片：默认留下；可以不留，不留了还能改主意
    pcRow(t) {
      const row = $('awPcRow'); if (!row) return; const kept = st().cards.some(c => c.id === t.from);
      row.innerHTML = kept ? tt('<span class="note">明信片留下了。</span><button class="sub" id="awDrop">不留这张</button>', '<span class="note">Postcard kept.</span><button class="sub" id="awDrop">Don’t keep it</button>')
        : t.keep === 0 ? tt('<span class="note">明信片没留。</span><button class="sub" id="awKeep">还是留下</button>', '<span class="note">Postcard not kept.</span><button class="sub" id="awKeep">Keep it after all</button>') : tt('<span class="note">正在冲洗明信片……</span>', '<span class="note">Developing the postcard…</span>');
      const d = $('awDrop'), k = $('awKeep');
      if (d) d.onclick = () => { const a = st(); a.cards = a.cards.filter(c => c.id !== t.from); t.keep = 0; const im = $('awPc'); if (im) im.removeAttribute('src'); G.A.play('pop'); this.pcRow(t); G.save(); };
      if (k) k.onclick = () => { t.keep = 1; this.pcRow(t); this.shoot(t); };
    },
    // 用游戏内相机在目的地实时拍一帧：车摆到那儿、时间拨到它在那儿的时段，拍完原样放回
    shoot(t) {
      const go = () => {
        if (G.snapReq || !G.playing) { requestAnimationFrame(go); return; }
        // v0.12.2：坐在车厢里翻到这一页时先不拍（拍照要挪车，会把人甩出车厢）；下车后再翻开就冲洗
        if (G.Cam.inside) { const row = $('awPcRow'); if (row) row.innerHTML = '<span class="note">' + tt('明信片等你下车后再翻开这页时冲洗。', 'The postcard will be developed when you open this page outside the van.') + '</span>'; return; }
        const sp = spot(t.pcAt); if (!sp) return; const C = G.Car, Me = G.Me, S = G.S, keep = { x: C.x, z: C.z, yaw: C.yaw, mode: Me.mode, sitAt: Me.sitAt, x0: Me.x, z0: Me.z, yaw0: Me.yaw, clock: S.clock, aw: C.awningOpen };
        this.shooting = true; C.place(sp.x, sp.z, sp.yaw); Me.mode = 'drive'; S.clock = t.pcH; G.snapHint = t.pcAt === 'shop' ? 'town' : t.pcAt;
        G.snapReq = (cv) => {
          let u = null;
          try { u = G.develop(cv, 420, 0.78); } catch (e) { /* 拍不了就不放 */ }
          C.place(keep.x, keep.z, keep.yaw); C.awningOpen = keep.aw; Me.mode = keep.mode; Me.sitAt = keep.sitAt; Me.x = keep.x0; Me.z = keep.z0; Me.yaw = keep.yaw0; S.clock = keep.clock; G.env = G.Env.compute(S.clock); G.Cam.snap = true; this.shooting = false;
          if (!u || t.keep === 0) return; const a = st(); a.cards = a.cards.filter(c => c.id !== t.from); a.cards.unshift({ id: t.from, at: t.pcAt, no: t.no, d: t.dep, u }); if (a.cards.length > CARDS_MAX) a.cards.length = CARDS_MAX;
          const im = $('awPc'); if (im && G.UI.modal === 'trip') im.src = u; this.pcRow(t); G.save();
        };
      };
      go();
    },
    // 纪念盒：每样一句来历；留下的明信片也在这里
    openBox() {
      const a = st(); if (!this.boxOpened) { this.boxOpened = true; send('vl_souvenir_open'); }
      let h = tt('<div class="head"><h2>纪念盒</h2><button class="x" id="xClose" aria-label="关闭">×</button></div><p>房车自己出门时带回来的小东西。没有金币价值，不能卖，也不改车和营地，只是留个念想。</p>', '<div class="head"><h2>Keepsake box</h2><button class="x" id="xClose" aria-label="Close">×</button></div><p>Little things the van brought back from trips on its own. No gold value, cannot be sold, and they change nothing about the van or the camp. Just keepsakes.</p>') + '<div class="list awbox">';
      if (!a.box.length) h += tt('<p class="note">还空着。房车自己出门时，会带点小东西回来。</p>', '<p class="note">Still empty. When the van goes out on its own, it brings little things back.</p>');
      if (a.story.n) { h += '<h3>' + tt('旧路书', 'The old logbook') + '</h3><div class="awpages">'; for (let i = 1; i <= a.story.n; i++) h += this.page(i); if (a.story.end >= 0) h += '<div class="awold"><small>' + tt('最后一页 · 你写的', 'The last page · yours') + '</small><p class="hand">' + esc(G.Story.ENDS[a.story.end]()) + '</p></div>'; h += '</div>' + (a.box.length ? '<h3>' + tt('小东西', 'Little things') + '</h3>' : ''); }
      for (const b of a.box) h += '<div class="item"><h4>' + esc(giftName(b)) + '</h4><p>' + esc(tf('第 {0} 次出门，{3}{2}在{1}捡的。', 'From trip {0}: picked up at {1} {2}, {3}.', b.no, nm(b.at), PART[partOf(b.t)](), dateOf(b.t))) + '</p></div>';
      h += '</div>';
      if (a.cards.length) h += tt('<h3>明信片</h3>', '<h3>Postcards</h3>') + '<div class="awcards">' + a.cards.map(c => '<div class="polaroid"><span class="ph"><img src="' + c.u + '" alt=""></span><span>' + esc(nm(c.at) + tt(' · 第 ' + c.no + ' 次出门', ' · trip ' + c.no)) + '</span></div>').join('') + '</div>';
      G.UI.open('box', h); $('xClose').onclick = () => G.UI.close(); this.watchPages();
      return true;
    },
    // 纪念盒里的旧页：露出八成、停够 1 秒才算读过；没翻到的、打开就关掉的不算
    watchPages() {
      if (typeof IntersectionObserver !== 'function') return; const timer = new Map();
      const io = new IntersectionObserver((es) => { for (const e of es) { const el = e.target; clearTimeout(timer.get(el)); if (e.isIntersecting && e.intersectionRatio >= 0.8) timer.set(el, setTimeout(() => { if (el.isConnected && G.UI.modal === 'box') { this.read(+el.dataset.ch); io.unobserve(el); } }, 1000)); } }, { threshold: [0, 0.8] });
      document.querySelectorAll('.awpages [data-ch]').forEach(el => io.observe(el));
    },
    // 只写真的发生过的事
    line(e) {
      const p = nm(e.at);
      if (e.k === 'gift') return tt('在' + p + '捡到' + giftName(e) + '。', 'Picked up ' + giftName(e) + ' at ' + p + '.');
      if (e.k === 'scene') return e.at === 'hill' ? tt('清晨到了日出坡，太阳从山谷那头升起来。', 'Reached Sunrise Hill early in the morning as the sun came up at the far end of the valley.')
        : e.at === 'lake' ? tt('傍晚停在镜湖边，太阳落进了山后面。', 'Parked by Mirror Lake towards evening while the sun dropped behind the hills.') : tt('夜里停在' + p + '，四周很静。', 'Stopped at ' + p + ' for the night. Everything was quiet.');
      if (e.k === 'meet') { const c = String(e.car || '').split('-'), van = c.length > 1 && G.VAN.VARIANTS[+c[0]] ? G.vanName({ variant: +c[0], paint: c.slice(1).join('-') }) : tt('房车', 'camper');
        return tt('在' + p + '碰见了来营地停过的' + G.nm(e.n) + '，还开着那辆' + van + '，停下来打了个招呼。', 'At ' + p + ' it ran into ' + G.nm(e.n) + ', who once parked at the camp, still in that ' + van + '. They stopped to say hello.'); }
      if (e.k === 'hut') return e.s ? tf('在{0}的印章亭歇了歇脚，亭子里那枚章还是老样子。', 'Took a rest at the stamp hut at {0}. The stamp in there is just as it was.', p) : tf('在{0}找到了印章亭。章没动，留着等你自己来盖。', 'Found the stamp hut at {0}, and left the stamp for you to press yourself.', p);
      if (e.k === 'look') return tf('在{0}四处转了转。', 'Had a look around {0}.', p);
      if (e.k === 'qin') return tt('在山口修车厂和老秦聊了几句。', 'Had a chat with Old Qin at the Hillfoot Garage.');
      if (e.k === 'flat') return tt('去' + p + '的路上爆了个胎。老秦开着拖车过来，帮忙换上了备胎，没收钱。', 'On the way to ' + p + ' a tyre blew. Old Qin came out with the tow truck and fitted the spare, free of charge.');
      return '';
    },
    // 路线：在小地图底图上画出去过的地方
    mapURL(stops, home) {
      const U = G.UI, base = U.miniBase, k = U.miniS, W = G.W; if (!base) return '';
      try {
        const c = document.createElement('canvas'); c.width = c.height = 300; const x = c.getContext('2d'), P = (wx, wz) => [150 - wx * k, 150 - wz * k], hp = W.pitches[0];
        x.drawImage(base, 0, 0, 300, 300);
        const pts = [[hp.x, hp.z]].concat(stops.map(id => { const s = spot(id); return [s.x, s.z]; })); if (home) pts.push([hp.x, hp.z]);
        x.strokeStyle = '#e5713a'; x.lineWidth = 3.2; x.lineCap = x.lineJoin = 'round'; x.setLineDash([7, 5]); x.beginPath();
        for (let i = 1; i < pts.length; i++) { const r = W.route(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]) || [pts[i - 1], pts[i]]; r.forEach((p, j) => { const q = P(p[0], p[1]); if (i === 1 && j === 0) x.moveTo(q[0], q[1]); else x.lineTo(q[0], q[1]); }); }
        x.stroke(); x.setLineDash([]);
        const dot = (wx, wz, col, r, label) => { const q = P(wx, wz); x.fillStyle = col; x.strokeStyle = '#2a2530'; x.lineWidth = 1.6; x.beginPath(); x.arc(q[0], q[1], r, 0, 6.3); x.fill(); x.stroke(); if (label) { x.fillStyle = '#fff'; x.font = 'bold 11px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(label, q[0], q[1] + 0.5); } };
        dot(hp.x, hp.z, '#f2a93c', 6); stops.forEach((id, i) => { const s = spot(id); dot(s.x, s.z, '#e5713a', 8, String(i + 1)); });
        return c.toDataURL('image/png');
      } catch (e) { return ''; }
    },
    // 沙盒快进：假装离开了 h 小时再回来（画册照常翻开）。已经在路上的那一趟也一起往前推 h 小时
    ff(h) {
      if (!G.SANDBOX || !G.playing || !(h >= 0)) return false; const S = G.S, a = st(), now = Date.now(), d = Math.round(h * HOUR);
      if (!S.guideDone) G.endGuide(true); a.story.day = '';   // 每快进一次算过了一天，好往下看故事
      const t = a.trip; if (t && t.st === 'out') { t.dep -= d; t.end -= d; if (t.arr) t.arr = t.arr.map(x => x - d); for (const e of t.ev) e.t -= d; }
      S.lastSeen = now - d; G.UI.close(); this.onReturn(now - d, now); const sum = G.catchUp(d / 1000); if (!G.Outing.on()) G.UI.openReturn(sum, null);
      return this.info();
    },
    info() { const a = st(); return { group: this.group(), ret: this.ret && this.ret.k, trip: a.trip, last: a.last, story: a.story, box: a.box.length, cards: a.cards.length, sent: this.sent.slice() }; },
    urlHook(q) { const g = q.get('gone'); if (g != null && G.SANDBOX && G.playing) this.ff(+g); }
  };

  // 本模块自己的几行样式（其余沿用画册、清单的样式）
  const css = document.createElement('style');
  css.textContent = '.awrow{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:8px 0 0}.awstrip{border-radius:10px;padding:10px 14px 12px;margin:2px 2px 16px;background:linear-gradient(180deg,#fffdf7,#fff7e6);box-shadow:var(--card)}.awstrip .awrow{margin:4px 0}' +
    '.awmap{display:flex;flex-direction:column;align-items:center;gap:4px;width:min(230px,80%)}.awmap img{width:100%;border-radius:50%;border:3px solid #fffdf6;box-shadow:0 4px 10px rgba(42,37,48,.28)}.awgifts{margin-top:10px;padding-top:8px;border-top:1.5px dashed var(--line)}.album .pg.r p.hand.awgift{margin:0 0 2px 6px}' +
    '.awold{position:relative;grid-column:1/-1;width:100%;box-sizing:border-box;margin:4px 0 12px;padding:12px 16px 13px;background:#f3e3bd;border-radius:3px 10px 4px 8px;box-shadow:0 1px 3px rgba(60,40,20,.25);color:#4a3520;text-align:left}.awold small{display:block;margin-bottom:4px;font-size:12px;color:#7a5f43}.album .pg .awold p.hand,.awold p.hand{margin:0;font-size:18px;line-height:1.55;color:#4a3520}.awold .awhook{margin:8px 0 0;font-size:14px;line-height:1.5;color:#6b5036}' +
    '.awpick{margin:0 0 12px}.awpick .seg button,.awends button{min-height:44px}.awends{display:flex;flex-direction:column;gap:10px;margin-top:10px}.awends button{white-space:normal;text-align:left}.awpages{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:4px 14px}' +
    '.awcards{display:flex;flex-wrap:wrap;gap:14px;margin-top:10px}.awcards .polaroid{width:190px}';
  document.head.appendChild(css);
  setInterval(() => { try { Away.tick(); Away.sync(); } catch (e) { console.error(e); } }, 1000);
  if (window.Vanilo) { window.Vanilo.away = (h) => Away.ff(h); window.Vanilo.trip = () => Away.info(); }
})();
