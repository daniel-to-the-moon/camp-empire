/* Vanilo · 养成：存档、时钟、露营者停靠与待收取、升级、第一天引导、今天想做的事、路书日记、技能卡、图鉴、印章
   v0.4：没有主线。引导只有第一天、可跳过、不给金币；之后只有可做可不做的小事。金币只来自铁皮罐和每日礼物，只用来买装备。
   数值全部是提案值；结构沿用 camp-empire 的讨论：开局 1000 金、停靠费 10 金/小时、12 小时封顶、
   离开后进“待收取”、上限 1300 金、7 日连登梯度、不没收不催促。游戏内 1 小时 = 现实 20 秒。 */
'use strict';
(function () {
  const W = () => G.W;
  G.GAME_HOUR = 20;
  /* 带 goto / time / skip / auto / view / sandbox 参数打开的是沙盒（#159 三方意见一致的部分）：
     每次从新档开始，只写沙盒键，不读也不写正式存档 */
  G.SANDBOX = (() => { try { const q = new URLSearchParams(location.search); return ['sandbox', 'goto', 'time', 'skip', 'auto', 'view'].some(k => q.has(k)); } catch (e) { return false; } })();
  const KEY = G.SANDBOX ? 'manmankai.sandbox.v1' : 'manmankai.save.v1';
  G.UPGRADES = [
    { id: 'awning', name: '侧边帐', cost: 800, at: '侧围', desc: '营地停稳后按 T 支开，帐下多一套桌椅。露营者来得更勤：空位等待时间减半。' },
    { id: 'susp', name: '升高悬挂', cost: 600, at: '底盘', desc: () => '离地更高，弹簧更软。草地限速 ' + Math.round(G.VMAX.grass * 3.6) + ' → ' + Math.round(G.SUSP_GRASS * 3.6) + ' km/h（普通挡，平地实测略低），过坑更柔。' },
    { id: 'snorkel', name: '涉水喉', cost: 700, at: '右前翼子板', desc: '进气口抬到车顶。能开过浅滩，去河对岸的麦田。' },
    { id: 'solar', name: '太阳能板', cost: 900, at: '车顶', desc: '夜里营地有电有灯，露营者愿意多付一点：停靠费 +2 金/小时。' },
    { id: 'rack', name: '车顶架', cost: 500, at: '车顶', desc: '多带行李。柴火携带上限 6 → 12 捆。' },
    { id: 'bullbar', name: '牛栏杠', cost: 400, at: '车头', desc: '护杠加两盏雾灯。夜里照得更宽，蹭到东西掉速更少。' }
  ];
  G.EMOTES = [
    { k: 'wave', name: '招手', say: '嗨～', back: '你好呀', dur: 1.6 }, { k: 'like', name: '点赞', say: '真不错', back: '嘿嘿', dur: 1.6 }, { k: 'laugh', name: '大笑', say: '哈哈哈', back: '哈哈', dur: 1.8 },
    { k: 'thanks', name: '谢谢', say: '谢谢你', back: '不客气', dur: 1.5 }, { k: 'jump', name: '跳一下', say: '耶', back: '哇', dur: 1.2 }, { k: 'heart', name: '比心', say: '♥', back: '♥', dur: 2 }
  ];
  G.CARDS = {
    coffee: { name: '手冲咖啡', about: '随身带手冲壶和一小袋豆子，喜欢给早起的人煮咖啡。', how: '起始卡' },
    sunrise: { name: '早起看日出', about: '总比别人早醒，知道哪个坡看日出最好，爱叫人一起去。', how: '清晨 5 点到 8 点半之间上日出坡' },
    stars: { name: '夜里看星', about: '认得几个星座，夜里会把椅子搬到空地。', how: '夜里在点着的火塘边坐下' },
    fixer: { name: '修车手', about: '手痒，看见别人的车就想看看轮胎和挂点。', how: '装上第一件升级件' },
    carfan: { name: '老车迷', about: '能认出各种车的来历，爱听车主讲改装的故事。', how: '图鉴点亮 5 款' },
    rain: { name: '雨天搭帐', about: '会用侧帐在雨里搭出能坐两个人的干地方。', how: '下一版随天气系统开放', locked: true }
  };
  const NAMES = ['阿树', '小满', '老周', '南枝', '可颂', '山猫', '七月', '豆包', '阿澄', '麦子', '晚晚', '大刘', '青柠', '阿梨'];
  const LADDER = G.LADDER = [30, 40, 50, 60, 70, 80, 120];
  G.PENDING_CAP = 1300; G.FEE = 10; G.STAY_CAP_H = 12;

  const fresh = () => ({
    v: 1, started: false, gold: 1000, pending: 0, lastSeen: Date.now(), clock: 16.4, day: 1, variant: 1, paint: 'mist',
    up: {}, wood: 0, fireUntil: 0, quest: 0, qp: {}, stamps: {}, cards: { coffee: true }, equip: ['coffee'], dex: {}, receipts: [], love: 0,
    gift: { last: '', streak: 0 }, fuel: 100, stats: { dist: 0, guests: 0, earned: 0, greets: 0, waves: 0 }, pitches: {}, pos: null, mute: false, woodGone: {}, total: 0, assist: true, ui: { note: 1, keys: 1 },
    guideDone: false, photos: [], diary: [], stickers: {}, today: {}, wish: { day: 0, list: [], done: {} }
  });
  G.S = fresh();
  G.load = function () {
    if (G.SANDBOX) return false;
    try { const raw = localStorage.getItem(KEY); if (raw) { const s = JSON.parse(raw); if (s && s.v === 1) { G.S = Object.assign(fresh(), s); if (G.S.quest >= 9) G.S.guideDone = true; return true; } } } catch (e) { /* 没有存档也能玩 */ }
    return false;
  };
  G.save = function () { try { G.S.lastSeen = Date.now(); if (G.Car && G.S.started) G.S.pos = { x: G.Car.x, z: G.Car.z, yaw: G.Car.yaw }; G.Guests.store(); localStorage.setItem(KEY, JSON.stringify(G.S)); } catch (e) { /* 存不了就算了 */ } };
  G.resetSave = function () { try { localStorage.removeItem(KEY); } catch (e) { } location.reload(); };
  G.now = () => (G.S.day - 1) * 24 + G.S.clock;       // 游戏内累计小时
  G.isNight = () => G.S.clock >= 20 || G.S.clock < 5;
  G.isDawn = () => G.S.clock >= 5 && G.S.clock < 8.5;
  G.fireLit = () => G.now() < G.S.fireUntil;
  G.paintOf = (id) => G.hex((G.PAINTS.find(p => p.id === id) || G.PAINTS[0]).c);
  G.addGold = (n) => { G.S.gold += n; G.S.stats.earned += n; };
  G.woodCap = () => G.S.up.rack ? 12 : 6;

  /* ---------- 每日礼物：7 日梯度，断签只回到第 1 天 ---------- */
  const dayKey = (d) => d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  G.dailyGift = function () {
    const S = G.S, today = dayKey(new Date()); if (S.gift.last === today) return null;
    const y = new Date(Date.now() - 864e5);
    S.gift.streak = (S.gift.last === dayKey(y)) ? S.gift.streak + 1 : 1; S.gift.last = today;
    const n = LADDER[(S.gift.streak - 1) % 7]; G.addGold(n);
    return { day: ((S.gift.streak - 1) % 7) + 1, gold: n, next: LADDER[S.gift.streak % 7] };
  };

  /* ---------- 露营者 ---------- */
  // 随机源可注入：测试用 G.random = G.rng(种子) 重放（Codex：加载时存下 Math.random 会让种子无效）
  G.random = Math.random;
  const rnd = () => G.random();
  const expRand = (mean) => -Math.log(1 - rnd() * 0.999) * mean;
  function newGuest() {
    const pool = ['coffee', 'sunrise', 'stars', 'fixer', 'carfan'], cards = [pool[rnd() * 5 | 0]]; if (rnd() < 0.45) { const c = pool[rnd() * 5 | 0]; if (c !== cards[0]) cards.push(c); }
    const up = {}; if (rnd() < 0.55) up.awning = 1; if (rnd() < 0.4) up.rack = 1; if (rnd() < 0.35) up.solar = 1; if (rnd() < 0.25) up.bullbar = 1; if (rnd() < 0.2) up.snorkel = 1;
    return { name: NAMES[rnd() * NAMES.length | 0], variant: rnd() * 3 | 0, paint: G.PAINTS[rnd() * G.PAINTS.length | 0].id, ch: 1 + (rnd() * 4 | 0), cards, up, stay: 120 + rnd() * 600 };
  }
  const waitMean = () => 60 * (G.S.up.awning ? 0.5 : 1);
  const LANE = G.GUEST_LANE = 1.4;
  function arcPath(p, leaving) {
    const s = p.side, pts = [], pz = p.z;
    // 进出营地共用一条土路，靠右分道：进来的走 x = −LANE，出去的走 x = +LANE，对向不会顶牛（Codex P1）
    if (!leaving) {
      pts.push([-LANE, -47, 0], [-LANE, pz - 5, 0]);
      for (let k = 1; k <= 8; k++) { const a = k / 8 * Math.PI / 2; pts.push([s * 5 * (1 - Math.cos(a)), pz - 5 + 5 * Math.sin(a), 0]); }
      pts.push([p.x, pz, 0]);
    } else {
      pts.push([p.x, pz, 1], [s * 5, pz, 1]);
      for (let k = 7; k >= 0; k--) { const a = k / 8 * Math.PI / 2; pts.push([s * 5 * (1 - Math.cos(a)), pz + 5 - 5 * Math.sin(a), 1]); }
      pts.push([LANE, pz + 4.5, 0], [LANE, -47, 0]);
    }
    return pts;
  }
  G.Guests = {
    list: [],
    init() {
      const S = G.S; this.list = [];
      for (const p of G.W.pitches) {
        if (p.id === 'home') continue;
        const sv = S.pitches[p.id], e = { p, st: 'empty', t: expRand(waitMean()), g: null, x: p.x, z: p.z, yaw: p.yaw, v: 0, spin: 0, wave: 0, greeted: false, met: false, pop: 1, tw: rnd() * 9 };
        if (sv && sv.st === 'parked' && sv.g) { e.st = 'parked'; e.t = sv.t; e.g = sv.g; e.greeted = !!sv.greeted; e.met = !!sv.met; } else if (sv) e.t = sv.t || e.t;
        this.list.push(e);
      }
    },
    store() { const S = G.S; S.pitches = {}; for (const e of this.list) S.pitches[e.p.id] = (e.st === 'parked' || e.st === 'arriving') ? { st: 'parked', t: e.t, g: e.g, greeted: e.greeted, met: e.met } : { st: 'empty', t: Math.max(1, e.st === 'leaving' ? expRand(waitMean()) : e.t) }; },
    hours(e) { return Math.round(Math.min(e.g.stay, G.STAY_CAP_H * 60) / 6) / 10; },
    fee(e) { return Math.round(this.hours(e) * (G.FEE + (G.S.up.solar ? 2 : 0))); },
    settle(e, sum) {
      const S = G.S, g = e.g, hours = this.hours(e); let fee = 0;
      if (e.p.id === 'love') { S.love += Math.round(hours * 60); if (sum) sum.love += hours; }
      else { fee = this.fee(e); const room = Math.max(0, G.PENDING_CAP - S.pending), got = Math.min(room, fee); S.pending += got; if (sum) { sum.gold += got; sum.lost += fee - got; } }
      S.receipts.unshift({ name: g.name, pitch: e.p.id, hours, fee, car: g.variant + '-' + g.paint, greeted: e.greeted, story: e.story || '', day: S.day });
      const line = g.name + '的' + G.vanName(g) + '走了，' + G.atPitch(e.p.id) + '歇了 ' + hours + ' 小时。' + (e.greeted ? '我招过手。' : '');
      if (sum) sum.events.push({ name: g.name, van: G.vanName(g), paint: g.paint, variant: g.variant, pitch: e.p.id, hours, fee, line }); else G.note('guest', line);
      if (S.receipts.length > 24) S.receipts.length = 24;
    },
    arrive(e, sum) {
      const S = G.S; e.g = newGuest(); e.t = e.g.stay; e.greeted = false; e.met = false; e.story = '';
      const k = e.g.variant + '-' + e.g.paint; const isNew = !S.dex[k]; S.dex[k] = (S.dex[k] || 0) + 1; S.stats.guests++;
      if (sum) sum.arrivals++; if (isNew && !sum) G.note('dex', '第一次见到' + G.vanName(e.g) + '。');
      if (Object.keys(S.dex).length >= 5 && !S.cards.carfan) G.grantCard('carfan');
      return isNew;
    },
    // 离线回放：不演动画，只按事件推进
    sim(minutes) {
      const sum = { arrivals: 0, gold: 0, love: 0, lost: 0, minutes, events: [] };
      for (const e of this.list) {
        let left = minutes;
        while (left > 0) {
          if (e.st === 'arriving') { e.st = 'parked'; e.x = e.p.x; e.z = e.p.z; e.yaw = e.p.yaw; }
          if (e.st === 'leaving') { e.st = 'empty'; e.t = expRand(waitMean()); }
          const d = Math.min(left, e.t); e.t -= d; left -= d;
          if (e.t > 0.001) break;
          if (e.st === 'empty') { this.arrive(e, sum); e.st = 'parked'; e.x = e.p.x; e.z = e.p.z; e.yaw = e.p.yaw; }
          else if (e.st === 'parked') { this.settle(e, sum); e.st = 'empty'; e.g = null; e.t = expRand(waitMean()); }
        }
      }
      // 每个车位只把最后一位记进日记，免得一回来满页都是流水账
      sum.recent = this.list.map(e => sum.events.filter(v => v.pitch === e.p.id).pop()).filter(Boolean);
      for (const v of sum.recent) G.note('away', v.line);
      return sum;
    },
    forceArrive() { let best = null; for (const e of this.list) if (e.st === 'empty' && e.p.id !== 'love' && (!best || e.t < best.t)) best = e; if (best) best.t = Math.min(best.t, 1.5); },
    hurryLeave() { let best = null; for (const e of this.list) if (e.st === 'parked' && e.p.id !== 'love' && (!best || e.t < best.t)) best = e; if (best) { best.g.stay = Math.max(best.g.stay, 180); best.t = Math.min(best.t, 30); } else this.forceArrive(); },
    // 只让「正前方、同一车道走廊里」的车挡住自己；两车互相挡（对头）时，出营的先走，同为出/进按车位号让行
    ahead(e, nx, nz, o) {
      const hx = nx - e.x, hz = nz - e.z, hl = Math.hypot(hx, hz); if (hl < 1e-6) return false;
      const rx = o.x - e.x, rz = o.z - e.z, fwd = (rx * hx + rz * hz) / hl, lat = Math.abs(rx * hz - rz * hx) / hl;
      return fwd > 0 && fwd < 7.5 && lat < 2.3;
    },
    nextStep(o) { const t = o.path && o.path[o.pi + 1]; if (!t) return null; const dx = t[0] - o.x, dz = t[1] - o.z, d = Math.hypot(dx, dz) || 1; return [o.x + dx / d * 0.5, o.z + dz / d * 0.5]; },
    blocked(e, nx, nz) {
      const C = G.Car, M = G.Me;
      if (Math.hypot(C.x - nx, C.z - nz) < 4.6 && Math.hypot(C.x - e.x, C.z - e.z) > Math.hypot(C.x - nx, C.z - nz) - 0.01) return true;
      if (M.mode !== 'drive' && Math.hypot(M.x - nx, M.z - nz) < 2.6) return true;
      for (const o of this.list) {
        if (o === e || o.st === 'empty' || o.st === 'parked') continue;
        if (!this.ahead(e, nx, nz, o)) continue;
        const on = this.nextStep(o), mutual = on && this.ahead(o, on[0], on[1], e);
        if (!mutual) return true;
        const pe = e.st === 'leaving' ? 0 : 1, po = o.st === 'leaving' ? 0 : 1;
        if (pe > po || (pe === po && e.p.id > o.p.id)) return true;   // 让对方先走
      }
      return false;
    },
    update(dt) {
      const S = G.S, dm = dt / G.GAME_HOUR * 60;
      G.dynCircles.length = 0;
      for (const e of this.list) {
        e.tw += dt; e.wave = Math.max(0, e.wave - dt); e.pop = Math.min(1, e.pop + dt * 2.5);
        if (e.st === 'empty') { e.t -= dm; if (e.t <= 0 && this.list.some(o => o !== e && (o.st === 'arriving' || o.st === 'leaving') && Math.hypot(o.x, o.z + 47) < 16)) e.t = 2; if (e.t <= 0) { const isNew = this.arrive(e); e.st = 'arriving'; e.path = arcPath(e.p, false); e.pi = 0; e.x = -LANE; e.z = -47; e.yaw = 0; e.pop = 0; G.UI.toast((isNew ? '新车型！' : '') + e.g.name + ' 的' + G.vanName(e.g) + '到了，往 ' + G.pitchName(e.p.id) + ' 去', isNew ? 'good' : ''); if (isNew) G.ev('dex'); } }
        else if (e.st === 'arriving' || e.st === 'leaving') {
          const tgt = e.path[e.pi + 1]; if (!tgt) { if (e.st === 'arriving') { e.st = 'parked'; e.v = 0; e.x = e.p.x; e.z = e.p.z; e.yaw = e.p.yaw; G.A.play('pop'); } else { e.st = 'empty'; e.g = null; e.t = expRand(waitMean()); } continue; }
          const rev = e.path[e.pi][2] === 1 && tgt[2] === 1, sp = rev ? 2.2 : 4.2, dx = tgt[0] - e.x, dz = tgt[1] - e.z, d = Math.hypot(dx, dz);
          const step = sp * dt, nx = e.x + dx / (d || 1) * Math.min(step, d), nz = e.z + dz / (d || 1) * Math.min(step, d);
          if (this.blocked(e, nx, nz)) { e.v = 0; e.brake = true; }
          else {
            e.brake = false; e.v = rev ? -sp : sp; e.rev = rev;
            if (d > 0.01) { const want = Math.atan2(dx, dz) + (rev ? Math.PI : 0); e.yaw += G.angDiff(e.yaw, want) * Math.min(1, dt * 6); }
            e.x = nx; e.z = nz; e.spin += e.v * dt / G.VAN.R; if (d <= step + 0.01) e.pi++;
            if (rnd() < dt * 5) { const s = G.W.surface(e.x, e.z); if (s.type !== 'water') G.P.spawn({ x: e.x - Math.sin(e.yaw) * 2 * Math.sign(e.v), y: G.W.h(e.x, e.z) + 0.2, z: e.z - Math.cos(e.yaw) * 2 * Math.sign(e.v), vx: (rnd() - 0.5), vy: 0.5 + rnd() * 0.5, vz: (rnd() - 0.5), life: 1.1, s0: 0.3, s1: 1.1, col: [0.86, 0.75, 0.6], a: 0.35, drag: 1 }); }
          }
        }
        else if (e.st === 'parked') {
          e.t -= dm; e.v = 0;
          if (e.t <= 0) { this.settle(e); e.st = 'leaving'; e.path = arcPath(e.p, true); e.pi = 0; if (e.p.id === 'love') G.UI.toast(e.g.name + ' 离开了爱心车位，公益停靠 +' + Math.round(Math.min(e.g.stay, 720) / 6) / 10 + ' 小时'); else G.UI.toast(e.g.name + ' 出发了，停车费进了铁皮罐'); G.UI.dirty = true; }
        }
        if (e.st !== 'empty') { const s = Math.sin(e.yaw), c = Math.cos(e.yaw); for (const o of [-1.7, 0, 1.7]) G.dynCircles.push({ x: e.x + s * o, z: e.z + c * o, r: 1.15 }); }
      }
    },
    charPos(e) { const s = Math.sin(e.yaw), c = Math.cos(e.yaw); return [e.x - c * 2.6 + s * 1.5, e.z + s * 2.6 + c * 1.5]; },
    draw(env) {
      const M = G.M, night = env.night;
      for (const e of this.list) {
        if (e.st === 'empty') continue; const g = e.g, moving = e.st !== 'parked';
        const hy = G.W.h(e.x, e.z), k = e.pop < 1 ? 0.6 + 0.4 * e.pop : 1;
        const bob = moving ? Math.sin(e.tw * 9) * 0.012 : 0;
        const v = { x: e.x, y: hy, z: e.z, yaw: e.yaw, bodyY: bob + (k - 1) * 0.4, pitch: 0, roll: moving ? Math.sin(e.tw * 5) * 0.006 : 0, spin: e.spin, steer: 0, variant: g.variant, paint: G.paintOf(g.paint), up: g.up, awning: moving ? 0 : 1, campSet: true, night,
          lights: { head: moving && night > 0.35, tail: moving && night > 0.35, brake: moving && e.brake, rev: moving && e.rev && !e.brake, tl: false, tr: false, dome: !moving && night > 0.5 ? 1 : 0 } };
        G.drawVan(v);
        const ch = G.MD.chars[g.ch];
        if (moving) { G.drawChar(ch, M.chain(v.bodyM, M.trans(0.45, 0.58, 0.85)), { legL: -1.4, legR: -1.4, handL: [0.2, 0.8, 0.55], handR: [-0.2, 0.8, 0.55] }, 0.12 + night * 0.2); }
        else {
          const cp = this.charPos(e), fy = G.W.h(cp[0], cp[1]); let yaw = e.yaw + Math.PI / 2 + Math.sin(e.tw * 0.3) * 0.5;
          const P = G.Me.mode === 'drive' ? G.Car : G.Me, dd = Math.hypot(P.x - cp[0], P.z - cp[1]);
          if (dd < 11) yaw = Math.atan2(P.x - cp[0], P.z - cp[1]);
          e.cy = e.cy == null ? yaw : e.cy + G.angDiff(e.cy, yaw) * 0.08;
          const pose = { bob: Math.sin(e.tw * 2.2) * 0.012, headYaw: Math.sin(e.tw * 0.7) * 0.25 };
          if (e.wave > 0) pose.handR = [-0.44 + Math.sin(e.tw * 14) * 0.1, 1.2, 0.05];
          G.drawChar(ch, M.chain(M.trans(cp[0], fy, cp[1]), M.rotY(e.cy)), pose, night * 0.15);
          e.cx = cp[0]; e.cz = cp[1]; e.cyy = fy;
        }
      }
    }
  };
  G.dynCircles = [];
  G.vanName = (g) => (G.PAINTS.find(p => p.id === g.paint) || G.PAINTS[0]).name + G.VAN.VARIANTS[g.variant].name + '房车';
  G.pitchName = (id) => ({ home: '家位', g1: '1 号位', g2: '2 号位', g3: '3 号位', love: '爱心车位' })[id];
  G.atPitch = (id) => '在' + (/^\d/.test(G.pitchName(id)) ? ' ' : '') + G.pitchName(id);

  /* ---------- 技能卡相遇：规则对照组（事由可归因，不改收益） ---------- */
  const RULES = [
    { id: 'A1', two: ['coffee', 'sunrise'], when: () => G.isDawn(), text: (a, b) => `清晨，${a}煮了一壶咖啡，${b}带路去坡上看了日出。` },
    { id: 'A2', two: ['sunrise', 'stars'], when: () => G.isDawn() || G.isNight(), text: (a, b) => `${a}知道哪里视野最好，${b}在那儿认出了几颗星。` },
    { id: 'A5', two: ['carfan', 'fixer'], when: () => true, text: (a, b) => `${a}讲起这辆车的来历，${b}蹲下去比划着看了看挂点。` },
    { id: 'A6', one: 'coffee', mine: true, when: () => G.fireLit(), text: (a, b) => `火塘边，${a}给来访的${b}煮了一杯。` },
    { id: 'A8', one: 'stars', when: () => G.isNight(), text: (a, b) => `夜里，${a}把椅子搬到空地上看星，${b}也坐了过来。` },
    { id: 'A4', one: 'fixer', when: () => true, text: (a, b) => `${a}手痒，凑过去看了看${b}的轮胎和挂点。` },
    { id: 'A4', one: 'carfan', when: () => true, text: (a, b) => `${a}认出了${b}这辆车的来历，两个人聊了一会儿改装。` }
  ];
  let meetT = 6;
  G.encounters = function (dt) {
    meetT -= dt; if (meetT > 0) return; meetT = 7;
    const S = G.S, P = G.Me.mode === 'drive' ? G.Car : G.Me; if (!G.W.inCamp(P.x, P.z)) return;
    const mine = S.equip;
    for (const e of G.Guests.list) {
      if (e.st !== 'parked' || e.met || !e.g) continue;
      const theirs = e.g.cards;
      for (const r of RULES) {
        if (!r.when()) continue; let txt = null, why = '';
        if (r.two) {
          const [x, y] = r.two;
          if (mine.includes(x) && theirs.includes(y)) { txt = r.text('你', e.g.name); why = `因为你的「${G.CARDS[x].name}」和 ${e.g.name} 的「${G.CARDS[y].name}」`; }
          else if (mine.includes(y) && theirs.includes(x)) { txt = r.text(e.g.name, '你'); why = `因为 ${e.g.name} 的「${G.CARDS[x].name}」和你的「${G.CARDS[y].name}」`; }
        } else if (mine.includes(r.one)) { txt = r.text('你', e.g.name); why = `因为你的「${G.CARDS[r.one].name}」`; }
        else if (!r.mine && theirs.includes(r.one)) { txt = r.text(e.g.name, '你'); why = `因为 ${e.g.name} 的「${G.CARDS[r.one].name}」`; }
        if (txt) {
          e.met = true; e.story = why + '：' + txt; e.wave = 2.5; G.note('meet', txt);
          G.UI.toast(why + '：' + txt, 'story'); G.A.play('chime');
          for (let k = 0; k < 8; k++) G.P.spawn({ x: e.cx + (rnd() - 0.5), y: (e.cyy || 0) + 1.6, z: e.cz + (rnd() - 0.5), vy: 0.8 + rnd() * 0.6, life: 1.6, s0: 0.14, s1: 0.05, col: [1, 0.55, 0.6], a: 0.9, add: true, wob: 0.6 });
          return;
        }
      }
    }
  };
  G.grantCard = function (id) {
    const S = G.S; if (S.cards[id]) return; S.cards[id] = true; if (S.equip.length < 3) S.equip.push(id);
    G.UI.toast('学会技能卡「' + G.CARDS[id].name + '」。' + (S.equip.includes(id) ? '已装上，路书里可以换。' : '去路书里装上它。'), 'good'); G.A.play('chime'); G.UI.dirty = true;
  };

  /* ---------- 路书日记：发生过的事，一行手写字 ---------- */
  G.note = function (k, t, x) { const S = G.S; S.diary.push({ d: S.day, h: Math.round(S.clock * 10) / 10, k, t, x: x || '' }); if (S.diary.length > 160) S.diary.splice(0, S.diary.length - 160); G.UI.dirty = true; };
  // 拍一张贴进画册：到一处盖章、第一天出发时自动拍，最多留 8 张
  G.takePhoto = function (cap) {
    if (G.snapReq || !G.playing) return;
    G.snapReq = (cv) => { try { const c = document.createElement('canvas'); c.width = 336; c.height = 240; const x = c.getContext('2d'), ar = 336 / 240; let sw = cv.width, sh = sw / ar; if (sh > cv.height) { sh = cv.height; sw = sh * ar; } x.drawImage(cv, (cv.width - sw) / 2, (cv.height - sh) / 2, sw, sh, 0, 0, 336, 240); const S = G.S; S.photos.push({ d: S.day, t: cap, u: c.toDataURL('image/jpeg', 0.72) }); if (S.photos.length > 8) S.photos.shift(); G.UI.flash(); G.A.play('step'); G.UI.dirty = true; } catch (e) { /* 拍不了就算了 */ } };
  };
  G.sticker = function (id) { const S = G.S; if (S.stickers[id]) return false; S.stickers[id] = S.day; return true; };
  const MOMENTS = {
    fire: '把火生起来了，柴是路上捡的。', greet: '有人来停车，我招了招手，对方也招了招手。', sitfire: '在火边坐了一会儿，什么也没想。',
    sitpier: '栈桥的木板被太阳晒得发暖，坐了一会儿。', dawnhill: '赶在太阳出来之前到了坡顶，朝东看它从山谷那头升起来。', duskpier: '在栈桥上朝西坐着，看太阳掉进镜湖后面的山里。', ford: '车头推着水花过了浅滩。', awn: '侧边帐支起来了，帐下多了一小块阴凉。', card: '给车和营地拍了一张。'
  };
  G.ev = function (type, n) {
    const q = G.S.qp, d = G.S.today || (G.S.today = {});
    if (type === 'dist') { q.d = (q.d || 0) + n; d.d = (d.d || 0) + n; }
    else if (type === 'wood') { q.w = (q.w || 0) + 1; d.w = (d.w || 0) + 1; }
    else { q[type] = true; if (!d[type]) { d[type] = true; if (MOMENTS[type]) G.note('moment', MOMENTS[type], type); } }
  };

  /* ---------- 导航：手动选的目的地优先，其次是引导这一步要去的地方 ---------- */
  const campT = () => ({ x: 6, z: 6 }), shopT = () => G.W.SHOP;
  const stampT = (id) => () => G.W.STAMPS.find(s => s.id === id);
  G.navList = function () {
    const W = G.W, S = G.S, hp = W.pitches[0], L = [{ k: 'shop', name: '补给站', x: W.SHOP.x, z: W.SHOP.z }, { k: 'home', name: '家位', x: hp.x, z: hp.z }];
    for (const s of W.STAMPS) if (!S.stamps[s.id]) L.push({ k: 's_' + s.id, name: s.name, x: s.x, z: s.z });
    return L;
  };
  // N 或点小地图：补给站 → 家位 → 还没盖章的地方 → 关。存的是 main 的 G.navTo（见文件末尾 G.setNav）
  G.cycleNav = function () {
    const L = G.navList(), i = G.navTo ? L.findIndex(x => x.k === G.navTo.k) : -1, n = L[i + 1], P = G.Me.mode === 'drive' ? G.Car : G.Me;
    if (n) { G.setNav(n, n.name, n.k); G.UI.toast('导航：去' + n.name + '，还有 ' + Math.round(Math.hypot(n.x - P.x, n.z - P.z)) + ' 米。再按一次换下一个。'); }
    else { G.setNav(null); G.UI.toast('导航已关。'); }
    G.A.play('tick');
  };

  /* ---------- 新手引导：只有第一天，可以跳过，不给金币 ---------- */
  G.GUIDE = [
    { t: '拧钥匙，出发', hint: '按住 W 或 ↑，从家位开出去 40 米', prog: (q) => [Math.min(40, q.d | 0), 40], done: (q) => (q.d || 0) >= 40 },
    { t: '打一把方向', hint: 'A / D 各打一次，停着打也算。转向灯会闪，司机会跟着扭头', prog: (q) => [(q.l ? 1 : 0) + (q.r ? 1 : 0), 2], done: (q) => q.l && q.r },
    { t: '按一声喇叭', hint: '按 H。路边的人会回头，鸟会飞起来', done: (q) => q.horn },
    { t: '捡三捆柴火', hint: '柴火放在路肩上，会发光，开过去就能捡', prog: (q) => [Math.min(3, q.w | 0), 3], done: (q) => (q.w || 0) >= 3, target: () => G.nearestWood(), start: () => { G.S.qp.w = Math.min(3, G.S.wood); } },
    { t: '回家位停好', hint: '营地里橙色牌子的车位是你的。开进去，停稳', done: () => G.Car.atHome && Math.abs(G.Car.v) < 0.2 && !(G.Car.tele > 0), target: campT },
    { t: '下车生火', hint: '停稳后按 E 下车，走到营地北边的火塘再按 E（用 3 捆柴）', done: (q) => q.fire, target: () => G.W.FIRE },
    { t: '向露营者招手', hint: '有车来了。走近一点，按 F 招手。招不招手，停车费都一样', done: (q) => q.greet, target: campT, start: () => G.Guests.forceArrive() },
    { t: '看看铁皮罐', hint: '露营者离开时会把停车费放进罐子。人或车在营地里时，走到罐子旁按 E，或点左上角的罐子', done: (q) => q.collect, target: () => G.W.JAR, start: () => G.Guests.hurryLeave() },
    { t: '去旧镇补给站看看', hint: '在哪儿按 B 都会把补给站标进导航。装备和加油都在砖房门口，到了再按 B 进去', done: (q) => q.shop, target: shopT }
  ];
  G.QUESTS = G.GUIDE;   // 旧名字留着：回归测试和别处还在用
  G.quest = () => G.S.guideDone ? null : (G.GUIDE[G.S.quest] || null);
  G.endGuide = function (skipped) {
    const S = G.S; if (S.guideDone) return; S.guideDone = true; S.quest = G.GUIDE.length; S.qp = {};
    G.sticker('day1'); G.note('moment', skipped ? '没等人教，自己摸着就开走了。' : '第一天过完了。车认得了路，我认得了火塘和铁皮罐。', 'day1');
    G.UI.toast('引导到这儿就结束了。往后没有必须做的事：想生火就生火，想出门就出门。', 'story'); G.rollWishes(true); G.UI.dirty = true; G.save();
  };

  /* ---------- 常态：今天想做的事（做不做都行，没有奖励，只在路书里留一枚贴纸和一行字） ---------- */
  G.WISHES = [
    { id: 'fire', t: '生一堆火', done: (d) => d.fire, target: () => G.W.FIRE },
    { id: 'greet', t: '跟来停车的人招招手', done: (d) => d.greet, target: campT },
    { id: 'sit', t: '在火边坐一会儿', done: (d) => d.sitfire, target: () => G.W.FIRE },
    { id: 'pier', t: '去镜湖的栈桥坐坐', done: (d) => d.sitpier, target: () => G.W.PIER_END },
    { id: 'wood', t: '顺路捡几捆柴', done: (d) => (d.w || 0) >= 3, target: () => G.nearestWood() },
    { id: 'drive', t: '出门兜一圈风', done: (d) => (d.d || 0) > 500 },
    { id: 'dawn', t: '清晨上日出坡，朝东看日出', done: (d) => d.dawnhill, target: () => G.W.HILL },
    { id: 'dusk', t: '黄昏去栈桥，朝西看日落', done: (d) => d.duskpier, target: () => G.W.PIER_END },
    { id: 's_lake', once: 1, t: '去镜湖盖一枚印章', done: () => !!G.S.stamps.lake, target: stampT('lake') },
    { id: 's_hill', once: 1, t: '上日出坡盖一枚印章', done: () => !!G.S.stamps.hill, target: stampT('hill') },
    { id: 's_woods', once: 1, t: '去松林空地盖一枚印章', done: () => !!G.S.stamps.woods, target: stampT('woods') },
    { id: 's_mill', once: 1, t: '过河去麦田风车', done: () => !!G.S.stamps.mill, target: stampT('mill') },
    { id: 'awning', once: 1, t: '添一顶侧边帐，回家位支开', done: (d) => d.awn, target: () => (G.S.up.awning ? campT() : G.W.SHOP) },
    { id: 'ford', once: 1, t: '装上涉水喉，开过浅滩', done: (d) => d.ford, target: () => (G.S.up.snorkel ? G.W.FORD : G.W.SHOP) },
    { id: 'card', once: 1, t: '给车和营地拍一张卡片', done: (d) => d.card },
    { id: 'dex6', once: 1, t: '认出 6 款来过营地的车', done: () => Object.keys(G.S.dex).length >= 6, target: campT }
  ];
  G.rollWishes = function (keepToday) {
    const S = G.S; if (!keepToday) { S.today = {}; (S.ui = S.ui || {}).note = 1; }   /* 收起的便签第二天会自己再翻出来 */
    const pick = (arr, n) => { const a = arr.slice(), out = []; while (a.length && out.length < n) out.push(a.splice(rnd() * a.length | 0, 1)[0]); return out; };
    const once = G.WISHES.filter(w => w.once && !S.stickers[w.id] && !w.done(S.today)), daily = G.WISHES.filter(w => !w.once && !w.done(S.today));
    const one = pick(once, 1); S.wish = { day: S.day, list: one.concat(pick(daily, 3 - one.length)).map(w => w.id), done: {} }; G.UI.dirty = true;
  };
  let questCool = 0, dayT = 0, lastDay = 0;
  G.questTick = function (dt) {
    const S = G.S, q = G.quest();
    if (lastDay && S.day !== lastDay) G.UI.leaf(S.day); lastDay = S.day;
    if (q) {
      if (questCool > 0) { questCool -= dt; return; }
      if (q.done(S.qp)) {
        G.UI.toast('学会了：' + q.t, 'quest'); G.A.play('quest'); S.quest++; S.qp = {}; questCool = 1.2; const nq = G.GUIDE[S.quest];
        if (nq && nq.start) nq.start(); if (!nq) G.endGuide(false);
        G.UI.dirty = true; G.save();
      }
      return;
    }
    dayT -= dt; if (dayT > 0) return; dayT = 0.5;
    if (!S.wish || S.wish.day !== S.day || !S.wish.list.length) G.rollWishes(S.wish && S.wish.day === S.day);
    for (const id of S.wish.list) {
      if (S.wish.done[id]) continue; const w = G.WISHES.find(x => x.id === id); if (!w || !w.done(S.today)) continue;
      S.wish.done[id] = true; const fresh = G.sticker(id); if (G.navTo && G.navTo.k === 'w_' + id) G.setNav(null);
      G.UI.toast((fresh ? '路书里多了一枚贴纸：' : '今天做了：') + w.t, 'story'); G.A.play('chime'); G.UI.dirty = true;
    }
  };
  G.nearestWood = function () { let best = null, bd = 1e9; const P = G.Me.mode === 'drive' ? G.Car : G.Me; for (const w of G.W.woodSpots) { if (w.gone) continue; const d = Math.hypot(w.x - P.x, w.z - P.z); if (d < bd) { bd = d; best = w; } } return best; };

  /* ---------- 动作 ---------- */
  G.collect = function () {
    const S = G.S; if (S.pending <= 0) { G.UI.toast('罐子还是空的。露营者离开时才会留下停车费。'); return; }
    const n = S.pending; S.pending = 0; G.addGold(n); G.ev('collect'); G.A.play('coin'); G.UI.toast('收取 ' + n + ' 金', 'good'); G.UI.dirty = true;
    const J = G.W.JAR, y = G.W.h(J.x, J.z) + 1.7; for (let k = 0; k < 14; k++) G.P.spawn({ x: J.x, y, z: J.z, vx: (rnd() - 0.5) * 2, vy: 2 + rnd() * 2, vz: (rnd() - 0.5) * 2, grav: 6, life: 0.9, s0: 0.12, s1: 0.06, col: [1, 0.82, 0.3], a: 1, add: true });
    G.save();
  };
  G.buy = function (id) {
    const S = G.S, u = G.UPGRADES.find(x => x.id === id); if (!u || S.up[id]) return;
    if (S.gold < u.cost) { G.UI.toast('还差 ' + (u.cost - S.gold) + ' 金。回营地收一收停车费再来。'); return; }
    S.gold -= u.cost; S.up[id] = 1; G.A.play('quest'); G.UI.toast('装上了' + u.name + '。看看车上多了什么。', 'good'); G.note('gear', '在旧镇给车装了' + u.name + '。', id);
    if (!S.cards.fixer) G.grantCard('fixer');
    G.UI.dirty = true; G.save();
  };
  G.lightFire = function () {
    const S = G.S; if (G.fireLit()) return false;
    if (S.wood < 3) { G.UI.toast('柴火不够，还差 ' + (3 - S.wood) + ' 捆。路肩上有。'); return false; }
    S.wood -= 3; S.fireUntil = G.now() + 10; G.ev('fire'); G.A.play('fire'); G.UI.toast('火点着了，能烧十个小时。', 'good'); G.UI.dirty = true; return true;
  };
  G.stamp = function (st) {
    const S = G.S; if (S.stamps[st.id]) return; S.stamps[st.id] = S.day; G.note('stamp', st.line, st.name); if (G.navTo && G.navTo.k === 's_' + st.id) G.setNav(null); setTimeout(() => G.takePhoto('在' + st.name), 900);
    G.UI.toast('路书盖上了印章「' + st.name + '」。' + st.line, 'story'); G.A.play('stamp'); G.UI.dirty = true;
    const y = G.W.h(st.x, st.z) + 1.6; for (let k = 0; k < 18; k++) { const a = k / 18 * 6.28; G.P.spawn({ x: st.x, y, z: st.z, vx: Math.cos(a) * 1.6, vy: 1.2 + rnd(), vz: Math.sin(a) * 1.6, life: 1.4, s0: 0.16, s1: 0.04, col: [1, 0.78, 0.4], a: 1, add: true, drag: 1.5 }); }
    G.dawnCheck(st);
    G.save();
  };
  // 日出卡：在清晨到日出坡就给，不论以前有没有盖过章（Codex：先在白天盖章会让这张卡永远拿不到）
  G.dawnCheck = function (st) { if (st.id === 'hill' && G.isDawn() && !G.S.cards.sunrise) G.grantCard('sunrise'); };
  // 加油（#137）：钱够就加满；钱不够先把钱全换成油，再由老板补到至少 30%，一次完成，不会降低原有油量
  G.refuel = function () {
    const S = G.S; if (S.fuel == null) S.fuel = 100;
    const need = 100 - S.fuel; if (need < 0.5) return { paid: 0, fuel: S.fuel, gift: 0 };
    const cost = Math.ceil(need * 0.5);
    if (S.gold >= cost) { S.gold -= cost; S.fuel = 100; return { paid: cost, fuel: 100, gift: 0 }; }
    const paid = S.gold, bought = Math.min(100, S.fuel + paid * 2), fuel = Math.max(bought, 30, S.fuel);
    S.gold = 0; S.fuel = fuel; return { paid, fuel, gift: fuel - bought };
  };
  // 把一段现实时间折成游戏内分钟并回放营地（最多 48 小时）。关掉再开、切到后台再回来都走这里
  G.catchUp = function (sec) {
    const S = G.S, min = Math.min(48 * 60, Math.max(0, sec) / G.GAME_HOUR * 60);
    let sum = { arrivals: 0, gold: 0, love: 0, lost: 0, minutes: 0, events: [] };
    const prevDay = S.day, wasLit = G.fireLit();
    if (min > 3) { const h = min / 60; S.clock += h; while (S.clock >= 24) { S.clock -= 24; S.day++; } sum = G.Guests.sim(min); }
    sum.realMin = Math.round(sec / 60); sum.prevDay = prevDay; sum.fireOut = wasLit && !G.fireLit();
    if (sum.fireOut) G.note('away', '火塘的火自己灭了，灰还是温的。');
    return sum;
  };
  // 离线回来：把离开的时间折成游戏内分钟（最多 48 小时）
  G.comeBack = function () { return G.catchUp((Date.now() - G.S.lastSeen) / 1000); };
  // 临时导航（#142）：没有任务指向时，也能把补给站等地点标到小地图、车机和光柱上；开到跟前自动取消
  G.navTo = null;
  G.navTarget = function () { if (G.navTo) return G.navTo; const q = G.quest(); return q && q.target ? q.target() : null; };
  G.setNav = function (t, label, k) { G.navTo = t ? { x: t.x, z: t.z, label, k: k || (label === '补给站' ? 'shop' : '') } : null; G.UI.dirty = true; };
})();
