/* Vanilo · 养成：存档、时钟、露营者停靠与待收取、升级、第一天引导、今天想做的事、路书日记、技能卡、图鉴、印章
   v0.4：没有主线。引导只有第一天、可跳过、不给金币；之后只有可做可不做的小事。金币只来自铁皮罐和每日礼物，只用来买装备。
   #178（用户拍板）：金币多了第三个来处：捎露营者去景点的拼车费（ride.js：8 金起步 + 每 10 m 1 金，单程封顶 30 金，到达才付，直接加金币）。
   数值全部是提案值；结构沿用 camp-empire 的讨论：开局 1000 金、停靠费 10 金/小时、12 小时封顶、
   离开后进“待收取”、上限 1300 金、7 日连登梯度、不没收不催促。游戏内 1 小时 = 现实 20 秒。 */
'use strict';
(function () {
  const W = () => G.W;
  G.GAME_HOUR = 20;
  G.VERSION = 'v0.13.6';   // 开始页、「怎么玩」、路书「说明」末尾都印这一行（#187）
  /* 带 goto / time / skip / auto / view / sandbox 参数打开的是沙盒（#159 三方意见一致的部分）：
     每次从新档开始，只写沙盒键，不读也不写正式存档 */
  G.SANDBOX = (() => { try { const q = new URLSearchParams(location.search); return ['sandbox', 'goto', 'time', 'skip', 'auto', 'view', 'scene'].some(k => q.has(k)); } catch (e) { return false; } })();
  const KEY = G.SANDBOX ? 'manmankai.sandbox.v1' : 'manmankai.save.v1';
  G.SEARCH_DRAIN = 12;   // 车顶探照灯每山谷小时耗电（%）：满电约够照一整夜
  G.UPGRADES = [
    { id: 'awning', name: tt('侧边帐', 'Side awning'), cost: 800, at: tt('侧围', 'side panel'), desc: tt('营地停稳后按 T 支开，帐下多一套桌椅。露营者来得更勤：空位等待时间减半。', 'Park at camp and press T to open it; a table and chairs appear underneath. Campers come more often: the wait for an empty pitch is halved.') },
    { id: 'susp', name: tt('升高悬挂', 'Lifted suspension'), cost: 600, at: tt('底盘', 'chassis'), desc: () => tt('离地更高，弹簧更软。草地限速 ', 'More ground clearance and softer springs. Grass speed limit ') + Math.round(G.VMAX.grass * 3.6) + ' → ' + Math.round(G.SUSP_GRASS * 3.6) + tt(' km/h（普通挡，平地实测略低），过坑更柔。', ' km/h (normal gear; slightly lower measured on the flat), and bumps feel gentler.') },
    { id: 'snorkel', name: tt('涉水喉', 'Snorkel'), cost: 700, at: tt('右前翼子板', 'front right fender'), desc: tt('进气口抬到车顶。能开过浅滩，去河对岸的麦田。', 'The air intake moves up to the roof. You can cross the ford to the wheat fields over the river.') },
    { id: 'solar', name: tt('太阳能板', 'Solar panel'), cost: 900, at: tt('车顶', 'roof'), desc: tt('白天给生活电慢慢充。夜里营地有电有灯，露营者愿意多付一点：停靠费 +2 金/小时。', 'Slowly charges the living battery during the day. The camp has power and light at night, and campers are glad to pay a little more: parking fee +2 gold/hour.') },
    { id: 'rack', name: tt('车顶架', 'Roof rack'), cost: 500, at: tt('车顶', 'roof'), desc: tt('多带行李。柴火携带上限 6 → 12 捆。', 'Carry more luggage. Firewood capacity 6 → 12 bundles.') },
    { id: 'bullbar', name: tt('牛栏杠', 'Bull bar'), cost: 400, at: tt('车头', 'front'), desc: tt('护杠加两盏雾灯。夜里照得更宽，蹭到东西掉速更少。', 'Two fog lamps on the bar. A wider beam at night, and less speed lost when you bump something.') },
    { id: 'search', name: tt('车顶探照灯', 'Roof searchlight'), cost: 750, at: tt('车顶前沿', 'roof front'), desc: () => tt('开车时按 U 打开，比大灯亮得多、照得远，还跟着方向转。很费电：每小时用掉生活电 ', 'Press U while driving. Much brighter and longer than the headlights, and it turns with the wheel. Power hungry: uses ') + G.SEARCH_DRAIN + tt('%，没电就自己熄，大灯不受影响。', '% of the living battery per hour. It goes out when the battery is flat; the headlights keep working.') }
  ];
  G.EMOTES = [
    { k: 'wave', name: tt('招手', 'Wave'), say: tt('嗨～', 'Hi~'), back: tt('你好呀', 'Hello!'), dur: 1.6 }, { k: 'like', name: tt('点赞', 'Thumbs up'), say: tt('真不错', 'Nice one'), back: tt('嘿嘿', 'Hehe'), dur: 1.6 }, { k: 'laugh', name: tt('大笑', 'Laugh'), say: tt('哈哈哈', 'Hahaha'), back: tt('哈哈', 'Haha'), dur: 1.8 },
    { k: 'thanks', name: tt('谢谢', 'Thanks'), say: tt('谢谢你', 'Thank you'), back: tt('不客气', 'Anytime'), dur: 1.5 }, { k: 'jump', name: tt('跳一下', 'Jump'), say: tt('耶', 'Yay'), back: tt('哇', 'Wow'), dur: 1.2 }, { k: 'heart', name: tt('比心', 'Heart'), say: '♥', back: '♥', dur: 2 }
  ];
  G.CARDS = {
    coffee: { name: tt('手冲咖啡', 'Pour-over coffee'), about: tt('随身带手冲壶和一小袋豆子，喜欢给早起的人煮咖啡。', 'Carries a pour-over kettle and a small bag of beans, and likes brewing for early risers.'), how: tt('起始卡', 'Starter card') },
    sunrise: { name: tt('早起看日出', 'Sunrise chaser'), about: tt('总比别人早醒，知道哪个坡看日出最好，爱叫人一起去。', 'Always up before everyone else, knows which hill has the best sunrise, and loves bringing people along.'), how: tt('清晨 5 点到 8 点半之间上日出坡', 'Reach Sunrise Hill between 5:00 and 8:30 in the morning') },
    stars: { name: tt('夜里看星', 'Stargazer'), about: tt('认得几个星座，夜里会把椅子搬到空地。', 'Knows a few constellations and carries a chair out to the clearing at night.'), how: tt('夜里在点着的火塘边坐下', 'Sit by the lit fire pit at night') },
    fixer: { name: tt('修车手', 'Tinkerer'), about: tt('手痒，看见别人的车就想看看轮胎和挂点。', 'Itchy hands: sees someone’s van and wants to check the tires and mounting points.'), how: tt('装上第一件升级件', 'Fit your first upgrade') },
    carfan: { name: tt('老车迷', 'Old-van buff'), about: tt('能认出各种车的来历，爱听车主讲改装的故事。', 'Can tell where any van came from, and loves hearing owners talk about their builds.'), how: tt('有 5 款不同的车来过营地', 'Have 5 different van models visit the camp') },
    rain: { name: tt('雨天搭帐', 'Rain shelter'), about: tt('会用侧帐在雨里搭出能坐两个人的干地方。', 'Can rig the side awning in the rain into a dry spot for two.'), how: tt('下一版随天气系统开放', 'Coming with the weather system in the next version'), locked: true }
  };
  /* 露营者的名字：两种语言对照着存，换语言后老存档里的名字也能对上 */
  const NAMEP = [ttb('阿树', 'Tree'), ttb('小满', 'Xiaoman'), ttb('老周', 'Old Zhou'), ttb('南枝', 'Nanzhi'), ttb('可颂', 'Croissant'), ttb('山猫', 'Lynx'), ttb('七月', 'July'), ttb('豆包', 'Bun'), ttb('阿澄', 'Cheng'), ttb('麦子', 'Barley'), ttb('晚晚', 'Wanwan'), ttb('大刘', 'Big Liu'), ttb('青柠', 'Lime'), ttb('阿梨', 'Pear')], NAMES = NAMEP.map(G.pk);
  G.nm = (n) => { const p = NAMEP.find(x => x.split('\u001f').includes(n)); return p ? G.pk(p) : n; };
  const LADDER = G.LADDER = [30, 40, 50, 60, 70, 80, 120];
  G.PENDING_CAP = 1300; G.FEE = 10; G.STAY_CAP_H = 12;

  const fresh = () => ({
    v: 1, started: false, gold: 1000, pending: 0, lastSeen: Date.now(), clock: 16.4, day: 1, variant: 1, paint: 'mist',
    up: {}, wood: 0, fireUntil: 0, quest: 0, qp: {}, stamps: {}, cards: { coffee: true }, equip: ['coffee'], dex: {}, receipts: [], love: 0,
    gift: { last: '', streak: 0 }, fuel: 100, stats: { dist: 0, guests: 0, earned: 0, greets: 0, waves: 0 }, pitches: {}, pos: null, mute: false, woodGone: {}, total: 0, assist: true, ui: { note: 1, keys: 1 },
    first: {},   // 第一次停好车 / 第一次收罐子上报过没有（#252）：每份存档各一次
    guideDone: false, photos: [], diary: [], stickers: {}, today: {}, did: {}, wish: { day: 0, list: [], done: {} },
    rv: { fresh: 100, grey: 0, batt: 100, plug: false, lampDay: 0, lampK: 1, log: [] },   // 房车水电（#177，B 邀请版）
    pack: '', xmas: null,   // 地图包（xmas.js）：'' 平日，'xmas' 圣诞雪谷；xmas = { suit, art, gifts, rode }
    away: null   // 你不在的时候自己出门（#208）：种子、行程、纪念盒；默认值由 away.js 补，老存档也一样
  });
  G.S = fresh();
  G.load = function () {
    if (G.SANDBOX) return false;
    try { const raw = localStorage.getItem(KEY); if (raw) { const s = JSON.parse(raw); if (s && s.v === 1) { G.S = Object.assign(fresh(), s); if (s.started && !s.first) G.S.first = { park: 1, collect: 1 }; /* #252：老存档不补发「第一次」，免得把老玩家算成新玩家 */ G.S.rv = Object.assign(fresh().rv, G.S.rv); if (G.S.quest >= 9) G.S.guideDone = true; for (const k in G.S.pitches) { const g = G.S.pitches[k].g; if (g) g.name = G.nm(g.name); } return true; } } } catch (e) { /* 没有存档也能玩 */ }
    return false;
  };
  let wiping = false;   // 清空存档后到页面重载之间不再写：否则 pagehide 的 G.save() 会把旧档写回去
  G.save = function () { if (wiping) return; try { G.S.lastSeen = Date.now(); if (G.Car && G.S.started) G.S.pos = { x: G.Car.x, z: G.Car.z, yaw: G.Car.yaw }; G.Guests.store(); localStorage.setItem(KEY, JSON.stringify(G.S)); } catch (e) { /* 存不了就算了 */ } };
  G.resetSave = function () { wiping = true; try { localStorage.removeItem(KEY); } catch (e) { } location.reload(); };
  // 按钟点问好（#200 设计评审：上午不说「晚上好」）
  G.dayHello = () => { const h = G.S.clock; return h >= 4.5 && h < 11 ? tt('早上好', 'Morning!') : h >= 11 && h < 13.5 ? tt('中午好', 'Good afternoon') : h >= 13.5 && h < 18 ? tt('下午好', 'Good afternoon') : tt('晚上好', 'Good evening'); };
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
  /* NPC 观光（#178）：车位 → 景点 → 车位。出入车位复用 arcPath 的弧线，中间沿路网走，按营地的靠右分道偏 LANE */
  G.SIGHTS = {
    lake: { name: () => tt('镜湖', 'Mirror Lake'), at: () => { const s = W().STAMPS.find(s => s.id === 'lake'); return { x: s.x, z: s.z }; } },
    town: { name: () => tt('旧镇', 'Old Town'), at: () => ({ x: W().SHOP.x, z: W().SHOP.z }) }
  };
  const laneOf = (pts) => pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; return [p[0] - dz / l * LANE, p[1] + dx / l * LANE, 0]; });
  function tourPaths(p, id) {
    const sg = G.SIGHTS[id]; if (!sg) return null; const at = sg.at(), w = W();
    const go = w.route(0, p.z + 1.5, at.x, at.z), back = go && w.route(go[go.length - 1][0], go[go.length - 1][1], 0, p.z - 5); if (!go || !back || go.length < 4) return null;
    // 停车点：路边朝景点一侧挪出去，不进水、不撞房子
    const L = go[go.length - 1], vx = at.x - L[0], vz = at.z - L[1], vl = Math.hypot(vx, vz) || 1; let park = [L[0], L[1]];
    for (const k of [3.6, 2.4]) { const x = L[0] + vx / vl * k, z = L[1] + vz / vl * k, q = w.push(x, z, 1.3); if (!q[0] && !q[1] && w.surface0(x, z).type !== 'water') { park = [x, z]; break; } }
    const out = arcPath(p, true).slice(0, -1).concat(laneOf(go).slice(1, -1), [[park[0], park[1], 0]]);
    const ret = [[park[0], park[1], 0]].concat(laneOf(back).slice(1), arcPath(p, false).slice(1));
    return { out, ret, len: go.reduce((s, q, i) => i ? s + Math.hypot(q[0] - go[i - 1][0], q[1] - go[i - 1][1]) : 0, 0) };
  }
  const TOURING = { touring: 1, sight: 1, returning: 1 };
  G.Guests = {
    list: [],
    init() {
      const S = G.S; this.list = [];
      for (const p of G.W.pitches) {
        if (p.id === 'home') continue;
        const sv = S.pitches[p.id], e = { p, st: 'empty', t: expRand(waitMean()), g: null, x: p.x, z: p.z, yaw: p.yaw, v: 0, spin: 0, wave: 0, greeted: false, met: false, pop: 1, tw: rnd() * 9 };
        if (sv && sv.st === 'parked' && sv.g) { e.st = 'parked'; e.t = sv.t; e.g = sv.g; e.greeted = !!sv.greeted; e.met = !!sv.met; e.teaed = !!sv.teaed; if (sv.xg) e.xg = e.g; /* 圣诞礼物这次来访已经送过 */ e.story = sv.story || ''; } else if (sv) e.t = sv.t || e.t;
        this.list.push(e);
      }
    },
    store() { const S = G.S; S.pitches = {}; for (const e of this.list) S.pitches[e.p.id] = e.friend ? { st: 'empty', t: expRand(waitMean()) } : (e.st === 'parked' || e.st === 'arriving' || TOURING[e.st]) ? { st: 'parked', t: e.t, g: e.g, greeted: e.greeted, met: e.met, teaed: !!e.teaed, xg: e.xg && e.xg === e.g ? 1 : 0, story: e.story || '' } : { st: 'empty', t: Math.max(1, e.st === 'leaving' ? expRand(waitMean()) : e.t) }; },
    hours(e) { return Math.round(Math.min(e.g.stay, G.STAY_CAP_H * 60) / 6) / 10; },
    fee(e) { return Math.round(this.hours(e) * (G.FEE + (G.S.up.solar ? 2 : 0))); },
    settle(e, sum) {
      const S = G.S, g = e.g, hours = this.hours(e); let fee = 0;
      if (e.p.id === 'love') { S.love += Math.round(hours * 60); if (sum) sum.love += hours; }
      else { fee = this.fee(e); const room = Math.max(0, G.PENDING_CAP - S.pending), got = Math.min(room, fee); S.pending += got; if (sum) { sum.gold += got; sum.lost += fee - got; } }
      S.receipts.unshift({ name: g.name, pitch: e.p.id, hours, fee, car: g.variant + '-' + g.paint, greeted: e.greeted, story: e.story || '', day: S.day });
      const p = { n: g.name, paint: g.paint, variant: g.variant, pitch: e.p.id, h: hours, g: e.greeted ? 1 : 0 };
      if (sum) sum.events.push({ name: g.name, van: G.vanName(g), paint: g.paint, variant: g.variant, pitch: e.p.id, hours, fee, p }); else G.note('guest', 'guest', p);
      if (S.receipts.length > 24) S.receipts.length = 24;
    },
    arrive(e, sum) {
      const S = G.S; e.g = newGuest(); e.t = e.g.stay; e.greeted = false; e.met = false; e.teaed = false; e.story = ''; e.invite = null; e.act = null; e.rb = null; e.hold = null; e.asked = false; e.calledCar = 0; e.goT = 0; e.meT = 0; e.invHold = 0; e.heldT = 0; e.nearT = 0; e.tourAt = e.g.stay * (0.6 + rnd() * 0.2); e.toured = false;
      const k = e.g.variant + '-' + e.g.paint; const isNew = !S.dex[k]; S.dex[k] = (S.dex[k] || 0) + 1; S.stats.guests++;
      if (sum) sum.arrivals++; if (isNew && !sum && S.diary.filter(n => n.d === S.day && n.k === 'dex').length < 2) G.note('dex', 'dex', { paint: e.g.paint, variant: e.g.variant });   // 一天最多记两款新车，免得日记被刷屏
      if (Object.keys(S.dex).length >= 5 && !S.cards.carfan) G.grantCard('carfan');
      return isNew;
    },
    // 离线回放：不演动画，只按事件推进
    sim(minutes) {
      const sum = { arrivals: 0, gold: 0, love: 0, lost: 0, minutes, events: [] };
      for (const e of this.list) {
        const held = !!(G.MP && G.MP.slotHold(e.p.id)); if (e.friend || (e.st === 'empty' && held)) continue;   // #236：好友车和留给好友的车位不参与离线回放；原来停着的照常走完，之后不再来新的
        let left = minutes;
        while (left > 0) {
          if (e.st === 'arriving' || TOURING[e.st]) { e.st = 'parked'; e.x = e.p.x; e.z = e.p.z; e.yaw = e.p.yaw; }   // 离线不模拟观光
          if (e.st === 'leaving') { e.st = 'empty'; e.t = expRand(waitMean()); if (held) break; }
          const d = Math.min(left, e.t); e.t -= d; left -= d;
          if (e.t > 0.001) break;
          if (e.st === 'empty') { this.arrive(e, sum); e.st = 'parked'; e.x = e.p.x; e.z = e.p.z; e.yaw = e.p.yaw; }
          else if (e.st === 'parked') { this.settle(e, sum); e.st = 'empty'; e.g = null; e.t = expRand(waitMean()); if (held) break; }
        }
      }
      // 每个车位只把最后一位记进日记，免得一回来满页都是流水账
      sum.recent = this.list.map(e => sum.events.filter(v => v.pitch === e.p.id).pop()).filter(Boolean);
      for (const v of sum.recent) G.note('away', 'guest', v.p);
      return sum;
    },
    /* #236 好友来访：来访停着时把好友的车停到好友位（g3）。不收费、不观光、不发技能卡邀请、不能招手对话；车主照 #200 日程各忙各的。
       停多久由服务端定：e.t 一直留得很大，来访结束（拉取时不再是 parked）才归零，人走回车边后开走，不写本地收据 */
    // 你回来时好友的车早就到了：画面还没露出来，直接停在位上；占着位的本地车先结账离开（2026-12-25 真实验收发现：面板写「已停好」，位上却是别人）
    seatFriend(slot, v) {
      const e = this.list.find(q => q.p.id === slot); if (!e || e.friend === v.vid || e.act) return false;
      if (e.g && !e.friend) this.settle(e); if (e.rt) G.Routines.reset(e);
      this.friendArrive(e, v, true); return true;
    },
    friendArrive(e, v, seated) {
      e.g = G.MP.guestOf(v); e.friend = v.vid; e.t = 1e5; e.greeted = false; e.met = false; e.teaed = false; e.story = ''; e.invite = null; e.act = null; e.rb = null; e.hold = null; e.asked = false; e.calledCar = 0; e.goT = 0; e.meT = 0; e.invHold = 0; e.heldT = 0; e.nearT = 0; e.tourAt = -1; e.toured = true;
      if (!seated && G.playing && !document.hidden) { e.st = 'arriving'; e.path = arcPath(e.p, false); e.pi = 0; e.x = -LANE; e.z = -47; e.yaw = 0; e.pop = 0; G.UI.toast(tt('「' + e.g.name + '」的车到了，往' + (/^\d/.test(G.pitchName(e.p.id)) ? ' ' : '') + G.pitchName(e.p.id) + '去。', e.g.name + ' has arrived, heading to ' + G.pitchName(e.p.id) + '.'), 'good', true); }
      else { e.st = 'parked'; e.x = e.p.x; e.z = e.p.z; e.yaw = e.p.yaw; e.v = 0; }
    },
    forceArrive() { let best = null; for (const e of this.list) if (e.st === 'empty' && e.p.id !== 'love' && !(G.MP && G.MP.slotHold(e.p.id)) && (!best || e.t < best.t)) best = e; if (best) best.t = Math.min(best.t, 1.5); },
    hurryLeave() { let best = null; for (const e of this.list) if (e.st === 'parked' && e.p.id !== 'love' && !e.friend && (!best || e.t < best.t)) best = e; if (best) { best.g.stay = Math.max(best.g.stay, 180); best.t = Math.min(best.t, 30); } else this.forceArrive(); },
    // 只让「正前方、同一车道走廊里」的车挡住自己；两车互相挡（对头）时，出营的先走，同为出/进按车位号让行
    ahead(e, nx, nz, o) {
      const hx = nx - e.x, hz = nz - e.z, hl = Math.hypot(hx, hz); if (hl < 1e-6) return false;
      const rx = o.x - e.x, rz = o.z - e.z, fwd = (rx * hx + rz * hz) / hl, lat = Math.abs(rx * hz - rz * hx) / hl;
      return fwd > 0 && fwd < 7.5 && lat < 2.3;
    },
    nextStep(o) { const t = o.path && o.path[o.pi + 1]; if (!t) return null; const dx = t[0] - o.x, dz = t[1] - o.z, d = Math.hypot(dx, dz) || 1; return [o.x + dx / d * 0.5, o.z + dz / d * 0.5]; },
    blocked(e, nx, nz) {
      const C = G.Car, M = G.Me;
      // #320：TA 自己开的时候，和别的来访车一样各走各道：只让正前方的，不会两边对着等
      if (G.Outing && G.Outing.on() && M.mode === 'drive') { if (this.ahead(e, nx, nz, C)) return true; }
      else if (Math.hypot(C.x - nx, C.z - nz) < 4.6 && Math.hypot(C.x - e.x, C.z - e.z) > Math.hypot(C.x - nx, C.z - nz) - 0.01) return true;
      // 坐在副驾上的你不会拦住载你的车（#178）。v0.9（#203）：按车身三个圆判断，车头不再顶着人往前拱；「我先走啦」之后（goT）慢慢开走，不再被站在旁边的人一直拦着
      if (M.mode !== 'drive' && M.mode !== 'ride' && !(e.goT > 0) && !(G.Xmas && G.Xmas.flying())) { const s = Math.sin(e.yaw), c = Math.cos(e.yaw); for (const o of [-1.7, 0, 1.7]) if (Math.hypot(M.x - nx - s * o, M.z - nz - c * o) < 1.75) { e.meBlk = true; return true; } }
      // #200：走路的露营者在车头前：停车等人过去；等了 12 秒还没让开（人站在路上做事），就像对你一样说一声慢慢开过去
      if (!(e.goT > 0) && G.Routines.blocks(e, nx, nz)) { e.pedBlk = true; return true; }
      if (!(e.goT > 0) && G.Pets && G.Pets.blocks(e, nx, nz)) { e.pedBlk = true; return true; }   // #162：车头前有小动物也停下等；等久了慢慢开过去，动物自己跑开
      for (const o of this.list) if (o.act && Math.hypot(o.hx - nx, o.hz - nz) < 2.6) return true;
      for (const o of this.list) {
        if (o === e || o.st === 'empty' || o.st === 'parked' || o.st === 'sight') continue;
        if (!this.ahead(e, nx, nz, o)) continue;
        const on = this.nextStep(o), mutual = on && this.ahead(o, on[0], on[1], e);
        if (!mutual) return true;
        const out = (x) => x.st === 'leaving' || x.st === 'touring' ? 0 : 1, pe = out(e), po = out(o);   // 往外走的先走
        if (pe > po || (pe === po && e.p.id > o.p.id)) return true;   // 让对方先走
      }
      return false;
    },
    // v0.9（#203）：车落位（离线回来、读档、回到车位）或开过来时，人正好在车身范围里：把人挪到车身外最近的一侧，不卡进车里
    unstick(e) {
      const Me = G.Me; if (Me.mode !== 'walk' || Me.tr) return false;
      const c = Math.cos(e.yaw), s = Math.sin(e.yaw), dx = Me.x - e.x, dz = Me.z - e.z, lx = dx * c - dz * s, lz = dx * s + dz * c;
      if (Math.abs(lx) > 1.1 || Math.abs(lz) > 2.9) return false;
      const Wd = W(), sd = lx < 0 ? -1 : 1;
      for (const k of [sd, -sd]) { const x = e.x + k * 1.75 * c + lz * s, z = e.z - k * 1.75 * s + lz * c, p = Wd.push(x, z, 0.36); if (Math.hypot(p[0], p[1]) < 0.3 && Wd.WATER - Wd.h(x, z) < 0.2) { Me.x = x + p[0]; Me.z = z + p[1]; Me.y = Me.groundY(Me.x, Me.z); Me.vel = 0; return true; } }
      return false;
    },
    update(dt) {
      const S = G.S, dm = dt / G.GAME_HOUR * 60, held = !!(G.Outing && G.Outing.claims());   // #320：TA 正在进出营地，别的车晚点再动身
      G.dynCircles.length = 0;
      for (const e of this.list) {
        e.tw += dt; e.wave = Math.max(0, e.wave - dt); e.pop = Math.min(1, e.pop + dt * 2.5);
        if (e.st === 'empty' && G.MP && G.MP.slotHold(e.p.id)) { const fv = G.MP.friendFor(e.p.id); if (fv) this.friendArrive(e, fv); else e.t = Math.max(e.t, 2); }   // #236：好友位这阵子留给好友，不生成本地 NPC 车
        else if (e.st === 'empty') { e.t -= dm; if (e.t <= 0 && held) e.t = 2; if (e.t <= 0 && this.list.some(o => o !== e && (o.st === 'arriving' || o.st === 'leaving' || TOURING[o.st]) && Math.hypot(o.x, o.z + 47) < 16)) e.t = 2; if (e.t <= 0) { const isNew = this.arrive(e); e.st = 'arriving'; e.path = arcPath(e.p, false); e.pi = 0; e.x = -LANE; e.z = -47; e.yaw = 0; e.pop = 0; G.UI.toastMerge('arr', '', (isNew ? tt('新车型！', 'New model! ') : '') + e.g.name + tt(' 的', '’s ') + G.vanName(e.g) + tt('到了，往' + (/^\d/.test(G.pitchName(e.p.id)) ? ' ' : ''), ' has arrived, heading to ') + G.pitchName(e.p.id) + tt('去', '.'), tt('；', ' '), isNew ? 'good' : '');   /* v0.9（#203）：接连到的几辆并成一条 */ if (isNew) G.ev('dex'); } }
        else if (e.st === 'arriving' || e.st === 'leaving' || e.st === 'touring' || e.st === 'returning') {
          if (TOURING[e.st]) e.t -= dm;   // 观光时车位照样留着、照样计时；到点了回到车位再结算
          const tgt = e.path[e.pi + 1]; if (!tgt) { if (e.st === 'arriving' || e.st === 'returning') { e.st = 'parked'; e.v = 0; e.x = e.p.x; e.z = e.p.z; e.yaw = e.p.yaw; G.A.play('pop'); } else if (e.st === 'touring') { e.st = 'sight'; e.v = 0; e.tourT = 25 + rnd() * 15; } else { e.st = 'empty'; e.g = null; e.friend = null; e.t = expRand(waitMean()); } continue; }
          if (e.goT > 0) e.goT -= dt; e.meBlk = false; e.pedBlk = false;
          const rev = e.path[e.pi][2] === 1 && tgt[2] === 1, sp = e.goT > 0 ? 1.6 : rev ? 2.2 : TOURING[e.st] && !W().inCamp(e.x, e.z) ? 7 : 4.2, dx = tgt[0] - e.x, dz = tgt[1] - e.z, d = Math.hypot(dx, dz);
          const step = sp * dt, nx = e.x + dx / (d || 1) * Math.min(step, d), nz = e.z + dz / (d || 1) * Math.min(step, d);
          if (e.hold && G.Ride.holdTick(e, dt)) { /* 靠边打双闪等搭车的人（ride.js） */ }
          else if (this.blocked(e, nx, nz)) { e.v = 0; e.brake = true;
            // v0.9（#203）：被站着的人拦了 20 秒：说一声，慢慢开过去（goT 期间不再被人拦，人会被车身挤到一边，挤不开就由 unstick 挪出来）
            if (e.pedBlk && (e.pedT = (e.pedT || 0) + dt) > 12) { e.pedT = 0; e.goT = 4; }
            if (e.meBlk && (e.meT = (e.meT || 0) + dt) > 20) { e.meT = 0; e.goT = 6; G.Ride.sayVan(e, e.st === 'arriving' ? tt('借过一下', 'Excuse me, coming through') : tt('借过一下，我先走啦', 'Excuse me, I’ll be on my way'), 2.4); } }
          else {
            e.meT = 0; e.pedT = 0; e.brake = false; e.v = rev ? -sp : sp; e.rev = rev;
            if (d > 0.01) { const want = Math.atan2(dx, dz) + (rev ? Math.PI : 0); e.yaw += G.angDiff(e.yaw, want) * Math.min(1, dt * 6); }
            e.x = nx; e.z = nz; e.spin += e.v * dt / G.VAN.R; if (d <= step + 0.01) e.pi++;
            if (rnd() < dt * 5) { const s = G.W.surface(e.x, e.z); if (s.type !== 'water') G.P.spawn({ x: e.x - Math.sin(e.yaw) * 2 * Math.sign(e.v), y: G.W.h(e.x, e.z) + 0.2, z: e.z - Math.cos(e.yaw) * 2 * Math.sign(e.v), vx: (rnd() - 0.5), vy: 0.5 + rnd() * 0.5, vz: (rnd() - 0.5), life: 1.1, s0: 0.3, s1: 1.1, col: [0.86, 0.75, 0.6], a: 0.35, drag: 1 }); }
          }
        }
        else if (e.st === 'sight') { e.t -= dm; e.v = 0; e.tourT -= dt; if (e.tourT <= 0) { e.st = 'returning'; e.path = e.backPath; e.pi = 0; } }
        else if (e.st === 'parked') {
          if (e.tourAt == null) e.tourAt = e.t * 0.8;
          // #236：好友车停多久听服务端的；本地 NPC 车碰上好友来访，提前收拾离开，把好友位让出来
          if (e.friend) { const fv = G.MP && G.MP.friendFor(e.p.id); if (fv && fv.vid === e.friend) e.t = 1e5; else e.t = Math.min(e.t, 0); }
          else if (G.MP && G.MP.friendFor(e.p.id)) e.t = Math.min(e.t, 3);
          // #200：停好车以后各忙各的（routines.js）。人还在外面做事时，先不去观光、不开走；到点前他们会自己走回来
          G.Routines.tick(e, dt); const away = G.Routines.away(e);
          // #187：邀请还挂着、你就在旁边时，先不开走也不去观光，最多多等 120 秒；停车费按原定时长算，不变
          e.nearT = Math.max(0, (e.nearT || 0) - dt); const wait = !e.act && !!e.invite && e.nearT > 0 && (e.heldT || 0) < 120; if (wait) e.heldT = (e.heldT || 0) + dt;
          if (!e.toured && !held && !e.act && !e.rb && !wait && !away && e.t <= e.tourAt) { e.toured = true; if (rnd() < 0.35 && e.t >= 300 && !G.isNight()) this.startTour(e); }
          if (!e.act && !wait) e.t -= dm; if (held && !e.friend) e.t = Math.max(e.t, 0.5); e.v = 0;   // 一起做事的时候不会开走
          if (e.t <= 0 && e.friend && !away) { e.st = 'leaving'; e.path = arcPath(e.p, true); e.pi = 0; G.UI.toast(tt('「' + e.g.name + '」的车开走了。', e.g.name + ' has driven off.'), '', true); G.UI.dirty = true; }
          else if (e.t <= 0 && !e.act && !wait && !away && !G.Ride.busy(e)) { this.settle(e); e.st = 'leaving'; e.path = arcPath(e.p, true); e.pi = 0; if (e.p.id === 'love') G.UI.toast(e.g.name + tt(' 离开了爱心车位，公益停靠 +', ' left the kindness pitch. Goodwill parking +') + Math.round(Math.min(e.g.stay, 720) / 6) / 10 + tt(' 小时', ' h'), '', true); else G.UI.toastMerge('dep', '', e.g.name + tt(' 出发了，停车费进了铁皮罐', ' has set off; the parking fee is in the tin jar'), tt('；', '; '), ''); G.UI.dirty = true; }
        }
        if (e.st !== 'parked' && e.rt) G.Routines.reset(e);
        if (e.st !== 'empty') { const s = Math.sin(e.yaw), c = Math.cos(e.yaw); for (const o of [-1.7, 0, 1.7]) G.dynCircles.push({ x: e.x + s * o, z: e.z + c * o, r: 1.15 }); this.unstick(e); }
      }
      G.Routines.afterMove();   // #200：所有车都动完以后，再把被开着的车拱到的露营者挤到车身外
    },
    // 开车去营地附近转一圈；全场同时只放一辆出去
    startTour(e, id) {
      if (e.st !== 'parked' || e.act || G.Ride.busy(e) || this.list.some(o => TOURING[o.st])) return false; e.hold = null;
      if (!id) { const dusk = G.S.clock > 16.8 && G.S.clock < 19.7; id = rnd() < (dusk ? 0.75 : 0.5) ? 'lake' : 'town'; }
      const tp = tourPaths(e.p, id); if (!tp) return false;
      e.st = 'touring'; e.path = tp.out; e.pi = 0; e.backPath = tp.ret; e.tour = { id, len: tp.len }; e.toured = true; e.invite = null;
      if (e.cx != null) G.UI.sayAt(() => [e.x, G.W.h(e.x, e.z) + 2.6, e.z], tt('去', 'Off to ') + G.SIGHTS[id].name() + tt('转转', ' for a look'), 2);
      return true;
    },
    charPos(e) { const s = Math.sin(e.yaw), c = Math.cos(e.yaw); return [e.x - c * 2.6 + s * 1.5, e.z + s * 2.6 + c * 1.5]; },
    draw(env) {
      const M = G.M, night = env.night;
      for (const e of this.list) {
        if (e.st === 'empty') continue; G.R.grp = e; const g = e.g, moving = e.st !== 'parked' && e.st !== 'sight', home = e.st === 'parked';
        const hy = G.W.h(e.x, e.z), k = e.pop < 1 ? 0.6 + 0.4 * e.pop : 1;
        const bob = moving ? Math.sin(e.tw * 9) * 0.012 : 0;
        const v = { x: e.x, y: hy, z: e.z, yaw: e.yaw, bodyY: bob + (k - 1) * 0.4, pitch: 0, roll: moving ? Math.sin(e.tw * 5) * 0.006 : 0, spin: e.spin, steer: 0, variant: g.variant, paint: G.paintOf(g.paint), up: g.up, awning: home ? 1 : 0, campSet: home, night,
          lights: { head: moving && night > 0.35, tail: moving && night > 0.35, brake: moving && e.brake, rev: moving && e.rev && !e.brake, tl: !!e.hold && moving && Math.sin(e.tw * 9) > 0, tr: !!e.hold && moving && Math.sin(e.tw * 9) > 0, dome: !moving && night > 0.5 ? 1 : 0 } };
        G.drawVan(v); e.bodyM = v.bodyM; if (home) G.Routines.vanProps(e, v);   // 折叠椅、晾衣绳（#200）
        if (G.Ride.on === e) G.Ride.drawRider(v.bodyM, night);   // 搭车的你坐在副驾（#178）
        const ch = G.MD.chars[g.ch];
        if (moving) { G.drawChar(ch, M.chain(v.bodyM, M.trans(0.45, 0.58, 0.85)), { legL: -1.4, legR: -1.4, handL: [0.2, 0.8, 0.55], handR: [-0.2, 0.8, 0.55] }, 0.12 + night * 0.2); }
        else if (e.act) G.actDrawGuest(e, ch, night);
        else if (e.rb) G.Ride.drawGuest(e, ch, night);   // 想搭你车的露营者：走到路边、上你的副驾（#178）
        else if (G.Routines.draw(e, ch, night)) { /* 停好车以后在做自己的事（#200，routines.js） */ }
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
  G.vanName = (g) => { const p = (G.PAINTS.find(p => p.id === g.paint) || G.PAINTS[0]).name, v = G.VAN.VARIANTS[g.variant].name; const low = G.LAT && G.LANG !== 'de'; return tf('{0}{1}房车', '{0} {1} camper', low && G.LANG !== 'en' ? p.toLowerCase() : p, low ? v.toLowerCase() : v); };
  G.pitchName = (id) => ({ home: tt('家位', 'the home pitch'), g1: tt('1 号位', 'pitch 1'), g2: tt('2 号位', 'pitch 2'), g3: tt('3 号位', 'pitch 3'), love: tt('爱心车位', 'the kindness pitch') })[id];
  G.atPitch = (id) => tt('在' + (/^\d/.test(G.pitchName(id)) ? ' ' : '') + G.pitchName(id), 'at ' + G.pitchName(id));

  /* ---------- 技能卡相遇：规则对照组（事由可归因，不改收益） ---------- */
  const pos = (s) => s === tt('你', 'you') ? tt('你的', 'your') : tt(s + '的', s + '’s');   // 英文里的「谁的」
  const RULES = [
    { id: 'A1', two: ['coffee', 'sunrise'], when: () => G.isDawn(), text: (a, b) => tt(`清晨，${a}煮了一壶咖啡，${b}带路去坡上看了日出。`, `at dawn, ${a} brewed a pot of coffee and ${b} led the way up the hill to watch the sunrise.`) },
    { id: 'A2', two: ['sunrise', 'stars'], when: () => G.isDawn() || G.isNight(), text: (a, b) => tt(`${a}知道哪里视野最好，${b}在那儿认出了几颗星。`, `${a} knew where the view was best, and ${b} picked out a few stars from there.`) },
    { id: 'A5', two: ['carfan', 'fixer'], when: () => true, text: (a, b) => tt(`${a}讲起这辆车的来历，${b}蹲下去比划着看了看挂点。`, `${a} told the story of this van while ${b} crouched down to study the mounting points.`) },
    { id: 'A6', one: 'coffee', mine: true, when: () => G.fireLit(), text: (a, b) => tt(`火塘边，${a}给来访的${b}煮了一杯。`, `by the fire pit, ${a} brewed a cup for ${b}, who was visiting.`) },
    { id: 'A8', one: 'stars', when: () => G.isNight(), text: (a, b) => tt(`夜里，${a}把椅子搬到空地上看星，${b}也坐了过来。`, `at night, ${a} carried a chair out to the clearing to watch the stars, and ${b} came to sit too.`) },
    { id: 'A4', one: 'fixer', when: () => true, text: (a, b) => tt(`${a}手痒，凑过去看了看${b}的轮胎和挂点。`, `${a} couldn’t resist and went over to look at ${pos(b)} tires and mounting points.`) },
    { id: 'A4', one: 'carfan', when: () => true, text: (a, b) => tt(`${a}认出了${b}这辆车的来历，两个人聊了一会儿改装。`, `${a} recognized where ${pos(b)} van came from, and the two of you talked mods for a while.`) }
  ];
  let meetT = 6;
  G.encounters = function (dt) {
    meetT -= dt; if (meetT > 0) return; meetT = 7;
    const S = G.S, P = G.Me.mode === 'drive' ? G.Car : G.Me; if (!G.W.inCamp(P.x, P.z)) return;
    const mine = S.equip;
    for (const e of G.Guests.list) {
      if (e.st !== 'parked' || e.met || !e.g || e.friend) { e.invite = null; continue; }   // #236：好友车主托管中，不发技能卡邀请
      if (e.act || e.rb) continue;   // 正在一起做，别换题；搭你车的时候也不邀请
      if (e.invite && e.invHold > 0) { e.wave = Math.max(e.wave, 2); continue; }   // #187：发出去的邀请先留着，不因为天亮了、火灭了就换题或收回（acts.js 里你在附近时一直续）
      const theirs = e.g.cards; let inv = null;
      for (const r of RULES) {
        if (!r.when()) continue; let c = 0;   // 1 你的卡 × 对方的卡，2 对方的卡 × 你的卡，3 只因为你的卡，4 只因为对方的卡
        if (r.two) {
          const [x, y] = r.two;
          if (mine.includes(x) && theirs.includes(y)) c = 1; else if (mine.includes(y) && theirs.includes(x)) c = 2;
        } else if (mine.includes(r.one)) c = 3;
        else if (!r.mine && theirs.includes(r.one)) c = 4;
        if (c) {
          // A4 c=4：露营者要来看你的车，车得停在营地里
          if (r.id === 'A4' && c === 4 && !(G.W.inCamp(G.Car.x, G.Car.z) && Math.abs(G.Car.v) < 0.4)) continue;
          inv = { r: RULES.indexOf(r), c }; break;
        }
      }
      // #174：不再直接结算。先招手邀请，你走过去按 E，两个人一起做完才记进路书（acts.js）
      const was = e.invite; e.invite = inv;
      if (inv) { e.wave = 2; if (!was || was.r !== inv.r) { e.invHold = 90; G.A.play('chime'); for (let k = 0; k < 8; k++) G.P.spawn({ x: (e.cx || e.x) + (rnd() - 0.5), y: (e.cyy || 0) + 1.6, z: (e.cz || e.z) + (rnd() - 0.5), vy: 0.8 + rnd() * 0.6, life: 1.6, s0: 0.14, s1: 0.05, col: [1, 0.55, 0.6], a: 0.9, add: true, wob: 0.6 }); } }
    }
  };
  G.RULES = RULES;
  // 两人一起做完（演到第 3 秒）才记：和以前的结算一样写 met / story / 路书
  G.meetNote = function (e, inv) { const p = { r: inv.r, c: inv.c, n: e.g.name }; e.met = true; e.story = p; G.note('meet', 'meet', p); G.A.play('chime'); G.UI.dirty = true; return p; };
  G.grantCard = function (id) {
    const S = G.S; if (S.cards[id]) return; S.cards[id] = true; if (S.equip.length < 3) S.equip.push(id);
    G.UI.toast(tt('学会技能卡「', 'Learned the skill card “') + G.CARDS[id].name + tt('」。', '”. ') + (S.equip.includes(id) ? tt('已装上，路书里可以换。', 'It is equipped; you can swap it in the logbook.') : tt('去路书里装上它。', 'Equip it in the logbook.')), 'good'); G.A.play('chime'); G.UI.dirty = true;
  };

  /* ---------- 路书日记：发生过的事，一行手写字 ---------- */
  /* 日记、照片说明、收据里的故事都按「哪句话 + 参数」存，显示时再按当前语言写出来；
     这样换了语言，以前记下的也跟着换。老存档里存的是整句（t / x），照原样显示。 */
  const up = (id) => G.UPGRADES.find(u => u.id === id) || { name: id }, cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  G.stampName = (id) => (G.W.STAMPS.find(s => s.id === id) || { name: id }).name;
  G.MSG = {
    guest: (p) => G.nm(p.n) + tt('的', '’s ') + G.vanName(p) + tt('走了，', ' has left after resting ') + G.atPitch(p.pitch) + tt('歇了 ', ' for ') + p.h + tt(' 小时。', ' h. ') + (p.g ? tt('我招过手。', 'I waved.') : ''),
    dex: (p) => tt('第一次见到', 'First time seeing a ') + G.vanName(p) + tt('。', '. '),
    meet: (p) => { const r = RULES[p.r], n = G.nm(p.n), you = tt('你', 'you'); return r ? cap(p.c === 1 || p.c === 3 ? r.text(you, n) : r.text(n, you)) : ''; },
    why: (p) => { const r = RULES[p.r], n = G.nm(p.n), c = (id) => G.CARDS[id].name; if (!r) return '';
      return p.c === 1 ? tt(`因为你的「${c(r.two[0])}」和 ${n} 的「${c(r.two[1])}」`, `Your “${c(r.two[0])}” met ${n}’s “${c(r.two[1])}”`)
        : p.c === 2 ? tt(`因为 ${n} 的「${c(r.two[0])}」和你的「${c(r.two[1])}」`, `${n}’s “${c(r.two[0])}” met your “${c(r.two[1])}”`)
        : p.c === 3 ? tt(`因为你的「${c(r.one)}」`, `Thanks to your “${c(r.one)}”`) : tt(`因为 ${n} 的「${c(r.one)}」`, `Thanks to ${n}’s “${c(r.one)}”`); },
    moment: (p) => MOMENTS[p.id] || '',
    day1: (p) => p.skip ? tt('没等人教，自己摸着就开走了。', 'Nobody taught me; I felt my way and just drove off.') : tt('第一天过完了。车认得了路，我认得了火塘和铁皮罐。', 'The first day is done. The van knows the road now, and I know the fire pit and the tin jar.'),
    gear: (p) => tt('在旧镇给车装了', 'In Old Town I fitted the van with: ') + up(p.id).name + tt('。', '. '),
    stamp: (p) => { const s = G.W.STAMPS.find(s => s.id === p.id); return s ? G.stampLine(s, p.pt) : ''; },
    fireout: () => tt('火塘的火自己灭了，灰还是温的。', 'The fire in the fire pit went out by itself; the ashes are still warm.'),
    start: (p) => tt('把', 'Parked my ') + G.vanName(p) + tt('停进了暮色山谷的家位。', ' at the home pitch in Dusk Valley.'),
    phStamp: (p) => tt('在', 'At ') + G.stampName(p.id),
    phFirst: () => tt('第一天的家位', 'The home pitch, day one'),
    phMeet: (p) => G.say('meet', p),
    // 帐下喝茶（#188）：存茶和产地的下标，显示时按当前语言拼
    tea: (p) => { const n = G.nm(p.n), t = G.TEAS[p.tea] || G.TEAS[0], f = G.TEA_FROM[p.from] || G.TEA_FROM[0]; return tt(`坐在${n}的侧边帐下，喝了一杯从${f[0]}带来的${t[0]}，聊了会儿天。`, `Sat under ${n}’s side awning with a cup of ${t[1]} from ${f[1]}, and talked for a while.`); },
    phTea: (p) => tt('和 ' + G.nm(p.n) + ' 在帐下喝茶', 'Tea with ' + G.nm(p.n) + ' under the awning')
  };
  G.TEAS = [['白茶', 'white tea'], ['大麦茶', 'barley tea'], ['桂花乌龙', 'osmanthus oolong'], ['姜枣茶', 'ginger-and-date tea'], ['薄荷茶', 'mint tea']];
  G.TEA_FROM = [['海边的小镇', 'a little town by the sea'], ['北边的林场', 'the forest farm up north'], ['山那边的集市', 'the market over the hills'], ['一个下雨的渡口', 'a ferry landing in the rain'], ['老家的院子', 'my family’s yard back home']];
  G.say = (m, p) => G.MSG[m] ? G.MSG[m](p || {}) : '';
  G.noteText = (n) => n.m ? G.say(n.m, n.p) : (n.t || '');
  G.storyText = (s) => !s ? '' : typeof s === 'string' ? s : G.say('why', s) + tt('：', ': ') + G.say('meet', s);
  G.note = function (k, m, p) { const S = G.S; S.diary.push({ d: S.day, h: Math.round(S.clock * 10) / 10, k, m, p: p || {} }); if (S.diary.length > 160) S.diary.splice(0, S.diary.length - 160); G.UI.dirty = true; };
  /* 冲洗成拍立得：从画面中间裁 7:5，亮部偏奶油、暗部带一点青、颜色更饱满，四角微暗，左上漏一点暖光，再撒细颗粒。
     直接算在照片里，不用 CSS 滤镜，分享出去也是这个样子 */
  G.tone = function (d, w, h, seed) {
    let q = seed || 11, m = 0, c = 0; for (let i = 0; i < d.length; i += 44) { m += d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11; c++; }   // 先测光：暗的画面提亮，亮的不动
    m = Math.max(0.02, m / c / 255); const gam = Math.max(0.6, Math.min(1, Math.log(0.47) / Math.log(Math.min(0.98, m)))), cx = w / 2, cy = h / 2, R2 = cx * cx + cy * cy, S = (v) => { v = Math.pow(v / 255, gam); return v + (v * v * (3 - 2 * v) - v) * 0.6; };
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
      let r = S(d[i]), g = S(d[i + 1]), b = S(d[i + 2]); const l = r * 0.3 + g * 0.59 + b * 0.11, sat = 1.32;
      r = l + (r - l) * sat; g = l + (g - l) * sat; b = l + (b - l) * sat;
      r = 0.035 + r * 0.99 + l * 0.02; g = 0.045 + g * 0.955 + l * 0.008; b = 0.075 + b * 0.87;
      const dx = x - cx, dy = y - cy, v = 1 - 0.26 * Math.pow((dx * dx + dy * dy) / R2, 1.6), lk = Math.max(0, 1 - Math.hypot(x / w, y / h * 0.8) / 0.55), k = lk * lk * 0.2;
      q = (q * 16807) % 2147483647; const n = (q / 2147483647 - 0.5) * 0.028;
      d[i] = (r * v + k + n) * 255; d[i + 1] = (g * v + k * 0.5 + n) * 255; d[i + 2] = (b * v + k * 0.14 + n) * 255;
    }
    return d;
  };
  G.develop = function (cv, w, q) {
    const h = Math.round(w / 1.4), c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); let sw = cv.width, sh = sw / 1.4; if (sh > cv.height) { sh = cv.height; sw = sh * 1.4; }
    x.drawImage(cv, (cv.width - sw) / 2, (cv.height - sh) / 2, sw, sh, 0, 0, w, h); const im = x.getImageData(0, 0, w, h); G.tone(im.data, w, h, 11); x.putImageData(im, 0, 0); return c.toDataURL('image/jpeg', q);
  };
  // 拍一张贴进画册：到一处盖章、第一天出发时自动拍，最多留 8 张
  // #162：拍照时营地狗 / 猫在车旁 16 m 内，照片带上 pet，明信片说明多一句（G.Pets.caption）
  G.takePhoto = function (m, p) {
    if (G.snapReq || !G.playing) return;
    G.snapHint = p && p.id;   // 盖章照：拿那一处当背景
    G.snapReq = (cv) => { try { const S = G.S; const pet = G.Pets && G.Pets.inShot ? G.Pets.inShot() : null; S.photos.push(Object.assign({ d: S.day, m, p: p || {}, u: G.develop(cv, 420, 0.74) }, pet ? { pet } : {})); if (S.photos.length > 8) S.photos.shift(); G.UI.flash(); G.A.play('step'); G.UI.dirty = true; } catch (e) { /* 拍不了就算了 */ } };
  };
  G.sticker = function (id) { const S = G.S; if (S.stickers[id]) return false; S.stickers[id] = S.day; return true; };
  const MOMENTS = {
    fire: tt('把火生起来了，柴是路上捡的。', 'Got the fire going with wood I picked up along the road.'), greet: tt('有人来停车，我招了招手，对方也招了招手。', 'Someone came to park. I waved, and they waved back.'), sitfire: tt('在火边坐了一会儿，什么也没想。', 'Sat by the fire for a while, thinking of nothing.'),
    sitpier: tt('栈桥的木板被太阳晒得发暖，坐了一会儿。', 'The pier boards were warm from the sun. Sat there a while.'), dawnhill: tt('赶在太阳出来之前到了坡顶，朝东看它从山谷那头升起来。', 'Reached the hilltop before the sun did, and faced east to watch it rise from the far end of the valley.'), duskpier: tt('在栈桥上朝西坐着，看太阳掉进镜湖后面的山里。', 'Sat on the pier facing west and watched the sun drop behind the hills past Mirror Lake.'), ford: tt('车头推着水花过了浅滩。', 'Pushed a bow wave across the ford.'), awn: tt('侧边帐支起来了，帐下多了一小块阴凉。', 'The side awning is up: a small patch of shade underneath.'), settle: tt('回到家位，接上电，添满水。今晚哪儿也不去。', 'Back at the home pitch: plugged in, tank filled. Not going anywhere tonight.'), card: tt('给车和营地拍了一张。', 'Took a picture of the van and the camp.')
  };
  // 首访统计（#252）：每份存档各发一次，发完马上存档，刷新不重发。走 away.js 的 send（关了统计、本机、沙盒都不发）
  G.firstTime = function (k) { const f = G.S.first || (G.S.first = {}); if (f[k]) return; f[k] = 1; try { if (G.Away) G.Away.send('vl_first_' + k); } catch (e) { /* 统计失败不影响游戏 */ } G.save(); };
  G.ev = function (type, n) {
    if (G.Outing && G.Outing.on()) return;   // TA 自己出门时按的喇叭、开的路，不替玩家做今天的事
    const q = G.S.qp, d = G.S.today || (G.S.today = {});
    if (type === 'dist') { q.d = (q.d || 0) + n; d.d = (d.d || 0) + n; }
    else if (type === 'wood') { q.w = (q.w || 0) + 1; d.w = (d.w || 0) + 1; }
    else { q[type] = true; (G.S.did || (G.S.did = {}))[type] = 1; if (!d[type]) { d[type] = true; if (MOMENTS[type]) G.note('moment', 'moment', { id: type }); } }
  };

  /* ---------- 导航：手动选的目的地优先，其次是引导这一步要去的地方 ---------- */
  const campT = () => ({ x: 6, z: 6 }), shopT = () => G.W.SHOP;
  const stampT = (id) => () => G.W.STAMPS.find(s => s.id === id);
  G.navList = function () {
    const W = G.W, S = G.S, hp = W.pitches[0], L = [{ k: 'shop', name: tt('补给站', 'Supply stop'), x: W.SHOP.x, z: W.SHOP.z }, { k: 'home', name: tt('家位', 'Home pitch'), x: hp.x, z: hp.z }];
    for (const s of W.STAMPS) if (!S.stamps[s.id]) L.push({ k: 's_' + s.id, name: s.name, x: s.x, z: s.z });
    return L;
  };
  // N 或点小地图：补给站 → 家位 → 还没盖章的地方 → 关。存的是 main 的 G.navTo（见文件末尾 G.setNav）
  G.cycleNav = function () {
    const L = G.navList(), i = G.navTo ? L.findIndex(x => x.k === G.navTo.k) : -1, n = L[i + 1], P = G.Me.mode === 'drive' ? G.Car : G.Me;
    if (n) { G.setNav(n, n.name, n.k); G.UI.toast(tt('导航：去', 'Nav: ') + n.name + tt('，还有 ', ', ') + Math.round(Math.hypot(n.x - P.x, n.z - P.z)) + tt(' 米。再按一次换下一个。', ' m to go. Press again for the next one.')); }
    else { G.setNav(null); G.UI.toast(tt('导航已关。', 'Nav off.')); }
    G.A.play('tick');
  };

  /* ---------- 新手引导：只有第一天，可以跳过，不给金币 ---------- */
  // #187：这一步以前实际做过（比如在别的步骤里就生了火、招了手），轮到它时直接算学会，重载后也不会跳回已经做过的步骤。
  // 老存档没有 did，就翻路书日记和招手次数。
  const ever = (id) => { const S = G.S; return !!((S.did && S.did[id]) || (id === 'greet' && S.stats && S.stats.greets > 0) || (S.diary || []).some(n => n.k === 'moment' && n.p && n.p.id === id)); };
  // 每步的 id 是稳定的名字：场景链接（scene.js 的 quest 字段）和 agent.json 用它，改文案、调顺序都别改 id（v0.10 从 scene.js 挪过来）
  G.GUIDE = [
    { id: 'drive', t: tt('拧钥匙，出发', 'Turn the key and go'), hint: tt('按住 W 或 ↑，从家位开出去 40 米', 'Hold W or ↑ and drive 40 m out from the home pitch'), hintT: tt('往上推左下角的摇杆，从家位开出去 40 米', 'Push the stick at the bottom left upward and drive 40 m out from the home pitch'), prog: (q) => [Math.min(40, q.d | 0), 40], done: (q) => (q.d || 0) >= 40 },
    { id: 'steer', t: tt('打一把方向', 'Turn the wheel'), hint: tt('A / D 各打一次，停着打也算。转向灯会闪，司机会跟着扭头', 'Press A and D once each; it counts even when parked. The indicators blink and the driver turns to look'), hintT: tt('摇杆往左、往右各推一次，停着推也算。转向灯会闪，司机会跟着扭头', 'Push the stick left and right once each; it counts even when parked. The indicators blink and the driver turns to look'), prog: (q) => [(q.l ? 1 : 0) + (q.r ? 1 : 0), 2], done: (q) => q.l && q.r },
    { id: 'horn', t: tt('按一声喇叭', 'Honk the horn'), hint: tt('按 H。路边的人会回头，鸟会飞起来', 'Press H. People by the road turn around, and birds take off'), hintT: tt('点右下角的「喇叭」。路边的人会回头，鸟会飞起来', 'Tap “Horn” at the bottom right. People by the road turn around, and birds take off'), done: (q) => q.horn || ever('horn') },   // v0.9（#203）：之前按过喇叭也算，和生火、招手同一规则
    { id: 'wood', t: tt('捡三捆柴火', 'Pick up three bundles of firewood'), hint: tt('柴火放在路肩上，会发光，开过去就能捡', 'Firewood sits on the road shoulder and glows; drive over it to pick it up'), prog: (q) => [Math.min(3, q.w | 0), 3], done: (q) => (q.w || 0) >= 3, target: () => G.nearestWood(), start: () => { G.S.qp.w = Math.min(3, G.S.wood); } },
    { id: 'home', t: tt('回家位停好', 'Park back at the home pitch'), hint: tt('营地里橙色牌子的车位是你的。开进去，停稳', 'The pitch with the orange sign is yours. Drive in and come to a stop'), done: (q) => !!q.home || (G.Car.atHome && Math.abs(G.Car.v) < 0.2 && !(G.Car.tele > 0)), target: campT },   // q.home：按「回营地」被送回家位也算（#187）
    { id: 'fire', t: tt('下车生火', 'Get out and light a fire'), hint: tt('停稳后按 E 下车，走到营地北边的火塘再按 E（用 3 捆柴）', 'Stop, press E to get out, walk to the fire pit north of camp and press E again (uses 3 bundles)'), hintT: tt('停稳后点右下角的大按钮下车，走到营地北边的火塘再点一次（用 3 捆柴）', 'Stop, tap the big button at the bottom right to get out, walk to the fire pit north of camp and tap it again (uses 3 bundles)'), done: (q) => q.fire || G.fireLit() || ever('fire'), target: () => G.W.FIRE },
    { id: 'greet', t: tt('向露营者招手', 'Wave to a camper'), hint: tt('有车来了。走近一点，按 F 招手。招不招手，停车费都一样', 'A van has arrived. Walk closer and press F to wave. The parking fee is the same whether you wave or not'), hintT: tt('有车来了。走近一点，点「招手」。招不招手，停车费都一样', 'A van has arrived. Walk closer and tap “Wave”. The parking fee is the same whether you wave or not'), done: (q) => q.greet || ever('greet'), target: campT, start: () => { if (!ever('greet')) G.Guests.forceArrive(); } },
    { id: 'jar', t: tt('看看铁皮罐', 'Check the tin jar'), hint: tt('露营者离开时会把停车费放进罐子。人或车在营地里时，走到罐子旁按 E，或点左上角的罐子', 'Campers drop the parking fee in the jar when they leave. While you or the van are in camp, walk to the jar and press E, or tap the jar at the top left'), hintT: tt('露营者离开时会把停车费放进罐子。人或车在营地里时，走到罐子旁点右下角的大按钮，或点左上角的罐子', 'Campers drop the parking fee in the jar when they leave. While you or the van are in camp, walk to the jar and tap the big button at the bottom right, or tap the jar at the top left'), done: (q) => q.collect || ever('collect'), target: () => G.W.JAR, start: () => { if (!ever('collect')) G.Guests.hurryLeave(); } },
    { id: 'shop', t: tt('去旧镇补给站看看', 'Visit Old Town Supply'), hint: tt('在哪儿按 B 都会把补给站标进导航。装备和加油都在砖房门口，到了再按 B 进去', 'Press B anywhere to mark the supply stop on the nav. Upgrades and fuel are at the brick house door; press B again when you get there'), hintT: tt('点顶栏的「导航」，把补给站标进导航。装备和加油都在砖房门口，到了点「进补给站」', 'Tap “Nav” on the top bar to mark the supply stop. Upgrades and fuel are at the brick house door; tap “Enter supply” when you get there'), done: (q) => q.shop || ever('shop'), target: shopT }
  ];
  G.QUESTS = G.GUIDE;   // 旧名字留着：回归测试和别处还在用
  G.quest = () => G.S.guideDone ? null : (G.GUIDE[G.S.quest] || null);
  G.endGuide = function (skipped, late) {
    const S = G.S; if (S.guideDone) return; S.guideDone = true; S.quest = G.GUIDE.length; S.qp = {};
    G.sticker('day1'); G.note('moment', 'day1', { skip: skipped ? 1 : 0 });
    G.UI.toast(late ? tt('第一天过完了，引导收起来了。没学到的，右上角「?」里都写着。往后没有必须做的事。', 'Day one is over, so the guide is put away. Anything it did not get to is under “?” at the top right. From here on nothing is required.') : tt('引导到这儿就结束了。往后没有必须做的事：想生火就生火，想出门就出门。', 'That is the end of the guide. From here on nothing is required: light a fire if you feel like it, head out if you feel like it.'), 'story'); G.rollWishes(true); G.UI.dirty = true; G.save();
  };

  /* ---------- 常态：今天想做的事（做不做都行，没有奖励，只在路书里留一枚贴纸和一行字） ---------- */
  // 要生火的事：火没着、柴又不够，就先指去最近的柴
  const lowWood = () => !G.fireLit() && G.S.wood < 3, fireT = () => (lowWood() && G.nearestWood()) || G.W.FIRE;
  const woodHint = () => lowWood() ? tt('先捡 3 捆柴，现在有 ' + G.S.wood + ' 捆', 'First pick up 3 bundles of wood (you have ' + G.S.wood + ')') : '';
  // 捡柴、兜风是攒数的：今天的数（S.today 的 p 那一项）加上前几天留下来的（S.wish.pre，旧存档没有）
  const got = (id, k, d) => (d[k] || 0) + ((G.S.wish && G.S.wish.pre || {})[id] || 0), woodFull = () => G.S.wood >= G.woodCap();
  // hint：便签上那件事下面的小字，只在「现在还做不了」或有进度时写下一步
  G.WISHES = [
    { id: 'fire', t: tt('生一堆火', 'Light a fire'), done: (d) => d.fire, target: fireT, hint: () => G.fireLit() ? tt('火还着着，等它灭了再生', 'It is still burning; light it again once it goes out') : woodHint() },
    { id: 'greet', t: tt('跟来停车的人招招手', 'Wave to someone who came to park'), done: (d) => d.greet, target: campT },
    { id: 'sit', t: tt('在火边坐一会儿', 'Sit by the fire for a while'), done: (d) => d.sitfire, target: fireT, hint: woodHint },
    { id: 'pier', t: tt('去镜湖的栈桥坐坐', 'Sit on the pier at Mirror Lake'), done: (d) => d.sitpier, target: () => G.W.PIER_END },
    // 柴带满了捡不起来：先指去火塘把柴用掉
    { id: 'wood', t: tt('顺路捡几捆柴', 'Pick up some firewood on the way'), p: 'w', done: (d) => got('wood', 'w', d) >= 3, target: () => woodFull() ? G.W.FIRE : G.nearestWood(),
      hint: (d) => { const n = got('wood', 'w', d); return woodFull() ? (G.fireLit() ? tt('柴带满了，等火灭了再生一堆', 'You are carrying all you can; light another fire once this one goes out') : tt('柴带满了，先去火塘生火用掉 3 捆', 'You are carrying all you can; light a fire first to use 3 bundles')) : n ? tt('捡了 ' + n + ' / 3 捆', n + ' / 3 bundles') : ''; } },
    { id: 'drive', t: tt('出门兜一圈风', 'Go out for a drive'), p: 'd', done: (d) => got('drive', 'd', d) > 500, hint: (d) => { const m = Math.floor(got('drive', 'd', d) / 100) * 100; return m ? tt('开了 ' + m + ' / 500 米', m + ' / 500 m driven') : ''; } },
    { id: 'settle', t: tt('回家位接上水电，安顿下来', 'Hook up water and power at the home pitch and settle in'), done: (d) => d.settle, target: () => G.W.HOOK },
    { id: 'dawn', t: tt('清晨上日出坡，朝东看日出', 'Climb Sunrise Hill at dawn and watch the sunrise to the east'), done: (d) => d.dawnhill, target: () => G.W.HILL, hint: () => G.isDawn() ? '' : tt('清晨 5 点到 8 点半去', 'Go between 5 am and 8:30 am') },
    { id: 'dusk', t: tt('黄昏去栈桥，朝西看日落', 'Go to the pier at dusk and watch the sunset to the west'), done: (d) => d.duskpier, target: () => G.W.PIER_END, hint: () => G.S.clock > 16.8 && G.S.clock < 19.7 ? '' : tt('下午 5 点到晚上 7 点半去', 'Go between 5 pm and 7:30 pm') },
    { id: 's_lake', once: 1, t: tt('去镜湖盖一枚印章', 'Get a stamp at Mirror Lake'), done: () => !!G.S.stamps.lake, target: stampT('lake') },
    { id: 's_hill', once: 1, t: tt('上日出坡盖一枚印章', 'Get a stamp on Sunrise Hill'), done: () => !!G.S.stamps.hill, target: stampT('hill') },
    { id: 's_woods', once: 1, t: tt('去松林空地盖一枚印章', 'Get a stamp at Pine Clearing'), done: () => !!G.S.stamps.woods, target: stampT('woods') },
    { id: 's_mill', once: 1, t: tt('过河去麦田风车', 'Cross the river to the Wheatfield Windmill'), done: () => !!G.S.stamps.mill, target: stampT('mill') },
    { id: 'awning', once: 1, t: tt('添一顶侧边帐，回家位支开', 'Add a side awning and open it at the home pitch'), done: (d) => d.awn, target: () => (G.S.up.awning ? campT() : G.W.SHOP), hint: () => G.S.up.awning ? '' : tt('先去补给站买', 'Buy one at the supply stop first') },
    { id: 'ford', once: 1, t: tt('装上涉水喉，开过浅滩', 'Fit the snorkel and drive across the ford'), done: (d) => d.ford, target: () => (G.S.up.snorkel ? G.W.FORD : G.W.SHOP), hint: () => G.S.up.snorkel ? '' : tt('先去补给站买', 'Buy one at the supply stop first') },
    { id: 'card', once: 1, t: tt('给车和营地拍一张卡片', 'Take a card photo of the van and the camp'), done: (d) => d.card },
    { id: 'dex6', once: 1, t: tt('认出 6 款来过营地的车', 'Spot 6 van models that visited the camp'), done: () => Object.keys(G.S.dex).length >= 6, target: campT }
  ];
  // swap：点了「换几件」——做完的留着，只把没做的换成别的
  G.rollWishes = function (keepToday, swap) {
    const S = G.S, w0 = S.wish || {}, born = w0.born || {}, age = (id) => S.day - (born[id] || w0.day), t0 = S.today || {}, pre0 = w0.pre || {}, wish = (id) => G.WISHES.find(w => w.id === id) || {};
    // 没做完的不过夜作废，留到第三天（一天只有 8 分钟，三个 agent 试玩都做不完，#299）
    const carry = !keepToday && w0.day && w0.day !== S.day ? w0.list.filter(id => !w0.done[id] && age(id) < 3 && !(S.stickers[id] && wish(id).once)) : [];
    const stale = !keepToday && w0.day === S.day - 1 ? w0.list.filter(id => !w0.done[id] && !carry.includes(id)) : [];   // 刚满三天撤下的，今天不马上又抽回来
    if (!keepToday) { S.today = {}; }   /* 便签收着就收着，第二天不自己翻出来（#288） */
    const pick = (arr, n) => { const a = arr.slice(), out = []; while (a.length && out.length < n) out.push(a.splice(rnd() * a.length | 0, 1)[0]); return out; };
    const once = G.WISHES.filter(w => w.once && !S.stickers[w.id] && !w.done(S.today)), daily = G.WISHES.filter(w => !w.once && !w.done(S.today));
    const old = swap && S.wish && S.wish.day === S.day ? S.wish : { list: [], done: {} }, kept = carry.concat(old.list.filter(id => old.done[id])), n = 3 - kept.length;
    const other = (arr) => arr.filter(w => !old.list.includes(w.id) && !carry.includes(w.id) && !stale.includes(w.id)), one = pick(other(once), kept.some(id => wish(id).once) ? 0 : Math.min(1, n));
    const list = kept.concat(one.concat(pick(other(daily), n - one.length)).map(w => w.id));
    for (const id of old.list) if (list.length < 3 && !list.includes(id)) list.push(id);   // 别的不够换，就留下原来的
    // 攒了一半的数跟着这件事过夜（不并进 S.today.d：卡片上「今天开了几公里」只算今天）；换掉的不留
    const pre = {}; for (const id of list) { const v = carry.includes(id) ? (pre0[id] || 0) + (t0[wish(id).p] || 0) : old.list.includes(id) ? pre0[id] : 0; if (v) pre[id] = v; }
    S.wish = { day: S.day, list, pre, done: Object.fromEntries(kept.filter(id => old.done[id]).map(id => [id, true])), born: Object.fromEntries(list.map(id => [id, (carry.includes(id) || old.list.includes(id)) && (born[id] || w0.day) || S.day])) }; G.UI.dirty = true;
    const k = G.navTo && G.navTo.k || ''; if (/^w_/.test(k) && !list.includes(k.slice(2))) G.setNav(null);   // 换掉、过期的事，导航不再指着
  };
  let questCool = 0, hintKey = '', dayT = 0, lastDay = 0, stkT = 0;
  // #187：贴纸按「做过」发，不再只认便签上那三件，也不等引导结束。便签上还没勾的那几件留给下面勾掉时一起说。
  const stickerScan = function (dt) {
    stkT -= dt; if (stkT > 0) return; stkT = 0.5;
    const S = G.S, d = S.today || (S.today = {}), w0 = S.guideDone && S.wish && S.wish.day === S.day ? S.wish : null;
    for (const w of G.WISHES) {
      if (S.stickers[w.id] || !w.done(d)) continue;
      if (w0 && w0.list.includes(w.id) && !w0.done[w.id]) continue;
      G.sticker(w.id); G.UI.toastMerge('stk', tt('路书里多了贴纸：', 'New logbook sticker: '), w.t, tt('、', '; ')); G.A.play('chime'); G.UI.dirty = true;
    }
  };
  G.questTick = function (dt) {
    const S = G.S; let q = G.quest();
    if (lastDay && S.day !== lastDay) G.UI.leaf(S.day); lastDay = S.day;
    // #187：引导只属于第一天。过了第一夜、天亮（5 点）就收起来，便签换成「今天想做的事」；隔了一天以上回来的直接收
    if (q) { const d0 = S.guideDay || 1; if (S.day > d0 + 1 || (S.day > d0 && S.clock >= 5)) { G.endGuide(false, true); q = null; } }
    stickerScan(dt);
    if (q) {
      if (questCool > 0) { questCool -= dt; return; }
      if (q.done(S.qp)) {
        G.UI.toast(tt('学会了：', 'Learned: ') + q.t, 'quest'); G.A.play('quest'); S.quest++; S.qp = {}; questCool = 1.2; const nq = G.GUIDE[S.quest];
        if (nq && nq.start) nq.start(); if (!nq) G.endGuide(false);
        G.UI.dirty = true; G.save();
      }
      return;
    }
    dayT -= dt; if (dayT > 0) return; dayT = 0.5;
    if (!S.wish || S.wish.day !== S.day || !S.wish.list.length) G.rollWishes(S.wish && S.wish.day === S.day);
    const hk = S.wish.list.map(id => { const w = G.WISHES.find(x => x.id === id); return w && w.hint ? w.hint(S.today) : ''; }).join('|'); if (hk !== hintKey) { hintKey = hk; G.UI.dirty = true; }   // 小字变了才重画便签
    for (const id of S.wish.list) {
      if (S.wish.done[id]) continue; const w = G.WISHES.find(x => x.id === id); if (!w || !w.done(S.today)) continue;
      S.wish.done[id] = true; const fresh = G.sticker(id); if (G.navTo && G.navTo.k === 'w_' + id) G.setNav(null);
      if (fresh) G.UI.toastMerge('stk', tt('路书里多了贴纸：', 'New logbook sticker: '), w.t, tt('、', '; ')); else G.UI.toast(tt('今天做了：', 'Done today: ') + w.t, 'story', true); G.A.play('chime'); G.UI.dirty = true;
    }
  };
  G.nearestWood = function () { let best = null, bd = 1e9; const P = G.Me.mode === 'drive' ? G.Car : G.Me; for (const w of G.W.woodSpots) { if (w.gone) continue; const d = Math.hypot(w.x - P.x, w.z - P.z); if (d < bd) { bd = d; best = w; } } return best; };

  /* ---------- 动作 ---------- */
  G.collect = function () {
    const S = G.S; if (S.pending <= 0) { G.UI.toast(tt('罐子还是空的。露营者离开时才会留下停车费。', 'The jar is still empty. Campers leave the parking fee only when they go.')); return; }
    const n = S.pending; S.pending = 0; G.addGold(n); G.ev('collect'); G.firstTime('collect'); G.A.play('coin'); G.UI.toast(tt('收取 ', 'Collected ') + n + tt(' 金', ' gold'), 'good'); G.UI.dirty = true;
    const J = G.W.JAR, y = G.W.h(J.x, J.z) + 1.7; for (let k = 0; k < 14; k++) G.P.spawn({ x: J.x, y, z: J.z, vx: (rnd() - 0.5) * 2, vy: 2 + rnd() * 2, vz: (rnd() - 0.5) * 2, grav: 6, life: 0.9, s0: 0.12, s1: 0.06, col: [1, 0.82, 0.3], a: 1, add: true });
    G.save();
  };
  G.buy = function (id) {
    const S = G.S, u = G.UPGRADES.find(x => x.id === id); if (!u || S.up[id]) return;
    if (S.gold < u.cost) { G.UI.toast(tt('还差 ', 'You are ') + (u.cost - S.gold) + tt(' 金。回营地收一收停车费再来。', ' gold short. Collect some parking fees at camp and come back.')); return; }
    S.gold -= u.cost; S.up[id] = 1; G.A.play('quest'); G.UI.toast(tt('装上了', 'Fitted: ') + u.name + tt('。看看车上多了什么。', '. Take a look at what is new on the van.'), 'good'); G.note('gear', 'gear', { id });
    if (!S.cards.fixer) G.grantCard('fixer');
    G.UI.dirty = true; G.save();
  };
  G.lightFire = function () {
    const S = G.S; if (G.fireLit()) return false;
    if (S.wood < 3) { G.UI.toast(tt('柴火不够，还差 ', 'Not enough firewood: ') + (3 - S.wood) + tt(' 捆。路肩上有。', ' more bundles needed. Look along the road shoulder.')); return false; }
    S.wood -= 3; S.fireUntil = G.now() + 10; G.ev('fire'); G.A.play('fire'); G.UI.toast(tt('火点着了，能烧十个小时。', 'The fire is lit and will burn for ten hours.'), 'good'); G.UI.dirty = true; return true;
  };
  // v0.9（#203）：印章那句话按盖章的时段写，不在中午说晚霞。pt：am 清晨到上午 / day 中午到午后 / dusk 黄昏 / night 入夜以后；老日记没有 pt，照旧用默认句
  G.stampPart = (h) => { const p = G.Env.part(h); return p === 'dawn' || p === 'am' ? 'am' : p === 'noon' || p === 'pm' ? 'day' : p === 'dusk' ? 'dusk' : 'night'; };
  G.stampLine = (st, pt) => (st.lines && pt && st.lines[pt]) || st.line || '';
  G.stamp = function (st) {
    const S = G.S; if (S.stamps[st.id]) return; const pt = G.stampPart(S.clock); S.stamps[st.id] = S.day; G.note('stamp', 'stamp', { id: st.id, pt }); if (G.navTo && G.navTo.k === 's_' + st.id) G.setNav(null); setTimeout(() => G.takePhoto('phStamp', { id: st.id }), 900);
    G.UI.toast(tt('路书盖上了印章「', 'Logbook stamped: “') + st.name + tt('」。', '”. ') + G.stampLine(st, pt), 'story'); G.A.play('stamp'); G.UI.dirty = true;
    const y = G.W.h(st.x, st.z) + 1.6; for (let k = 0; k < 18; k++) { const a = k / 18 * 6.28; G.P.spawn({ x: st.x, y, z: st.z, vx: Math.cos(a) * 1.6, vy: 1.2 + rnd(), vz: Math.sin(a) * 1.6, life: 1.4, s0: 0.16, s1: 0.04, col: [1, 0.78, 0.4], a: 1, add: true, drag: 1.5 }); }
    G.dawnCheck(st);
    G.save();
  };
  // 日出卡：在清晨到日出坡就给，不论以前有没有盖过章（Codex：先在白天盖章会让这张卡永远拿不到）
  G.dawnCheck = function (st) { if (st.id === 'hill' && G.isDawn() && !G.S.cards.sunrise) G.grantCard('sunrise'); };
  // 加油（#137）：钱够就加满；钱不够先把钱全换成油，再由老板补到至少 30%，一次完成，不会降低原有油量
  G.fuelNeed = () => { const n = 100 - G.S.fuel; return n < 0.5 ? 0 : Math.ceil(n); };   // 面板上的「加满」和 refuel 同一条线
  G.refuel = function () {
    const S = G.S; if (S.fuel == null) S.fuel = 100;
    const need = 100 - S.fuel; if (need < 0.5) return { paid: 0, fuel: S.fuel, gift: 0 };
    const cost = Math.ceil(need * 0.5);
    if (S.gold >= cost) { S.gold -= cost; S.fuel = 100; return { paid: cost, fuel: 100, gift: 0 }; }
    const paid = S.gold, bought = Math.min(100, S.fuel + paid * 2), fuel = Math.max(bought, 30, S.fuel);
    S.gold = 0; S.fuel = fuel; return { paid, fuel, gift: fuel - bought };
  };
  /* ---------- 房车水电（#177，B 邀请版）：只有玩家按下的动作才扣，充电只加不减，归零也不禁用任何东西 ---------- */
  G.RV = { FRESH: 100, GREY: 80, BATT: 100 };
  const rvLow = (k, r) => k === 'plug' ? r.batt < 30 : k === 'drain' ? r.grey > 68 : r.fresh < 15;
  // 补给动机日志（不进界面）：这一项已在低量区记 low，否则 want
  G.rvLog = function (k) { const S = G.S, r = S.rv; r.log.push({ d: S.day, h: Math.round(S.clock * 10) / 10, k, f: Math.round(r.fresh), g: Math.round(r.grey), b: Math.round(r.batt), why: rvLow(k, r) ? 'low' : 'want' }); if (r.log.length > 60) r.log.splice(0, r.log.length - 60); };
  G.rvStats = function () { const L = G.S.rv.log; return { visits: L.length, want: L.filter(x => x.why === 'want').length, low: L.filter(x => x.why === 'low').length, rows: L.slice() }; };
  // 一次性计量（火塘煮咖啡等以后从别处调，如 G.rvUse(-1, 1, 0)）：返回哪一项不够或满了，文案据此换，数值停在边界
  G.rvUse = function (dF, dG, dB) {
    const r = G.S.rv, o = { dry: dF < 0 && r.fresh + dF < 0, full: dG > 0 && r.grey + dG > G.RV.GREY, flat: dB < 0 && r.batt + dB < 0 };
    r.fresh = G.clamp(r.fresh + (dF || 0), 0, G.RV.FRESH); r.grey = G.clamp(r.grey + (dG || 0), 0, G.RV.GREY); r.batt = G.clamp(r.batt + (dB || 0), 0, G.RV.BATT); G.UI.dirty = true; return o;
  };
  G.rvNight = () => G.S.clock < 5 ? G.S.day : G.S.day + 1;   // 一夜记作它天亮那天：5 点到次日 5 点算同一夜，不会撞上默认值 0
  G.rvLampOn = () => G.S.rv.lampDay === G.rvNight();
  G.rvSolar = () => !!G.S.up.solar && G.S.clock >= 5 && G.S.clock < 20;
  // 在线充电：h 为山谷小时。唯一持续耗电的是玩家自己打开的车顶探照灯，没电只是它熄掉
  G.rvTick = function (h) { const r = G.S.rv; let add = 0; G.Car.searchTick(h); if (r.plug) add += 20 * h; if (G.rvSolar()) add += 2 * h; if (add > 0 && r.batt < 100) r.batt = Math.min(100, r.batt + add); };
  // 离线：接着岸电直接满；太阳能按白天小时折算，只加不减
  G.rvAway = function (c0, h) {
    const r = G.S.rv; if (r.plug) { r.batt = 100; return; } if (!G.S.up.solar) return;
    let sun = 0; for (let t = 0; t < h; t += 0.25) { const c = (c0 + t) % 24; if (c >= 5 && c < 20) sun += Math.min(0.25, h - t); }
    r.batt = Math.min(100, r.batt + 2 * sun);
  };
  G.rvSettled = () => { const r = G.S.rv; return r.plug && r.fresh >= G.RV.FRESH && r.grey <= 0; };
  const rvCheck = () => { if (G.rvSettled() && !(G.S.today || {}).settle) { G.ev('settle'); G.UI.toast(tt('都接好了，今晚住下。', 'All hooked up. Staying put tonight.'), 'story'); } };   // 当天第一次三件齐
  // 家位三件事：数值按下即结算，动画只是演出
  G.rvPlug = function () { const r = G.S.rv; if (r.plug) return; G.rvLog('plug'); r.plug = true; G.UI.dirty = true; rvCheck(); };
  G.rvFill = function (shop) { G.rvLog(shop ? 'tap' : 'fill'); G.S.rv.fresh = G.RV.FRESH; G.UI.dirty = true; if (!shop) rvCheck(); };
  G.rvDrain = function () { G.rvLog('drain'); G.S.rv.grey = 0; G.UI.dirty = true; rvCheck(); };
  G.rvUnplug = function () { const r = G.S.rv; if (!r.plug) return; r.plug = false; G.UI.toast(tt('电缆收好了。', 'Cable stowed.')); G.A.play('pop'); G.UI.dirty = true; };
  /* 水电用在「事」上（#186）：不再有「洗杯子 / 烧水 / 开灯」这种直接花水电的按钮。
     车厢里：洗个热水澡、在小厨台煮点热的；游戏里：火塘边煮咖啡（技能卡演出）用壶里的清水，天黑后车里的暖灯自己亮、一晚算一次。
     都永不卡人：见底了换个做法、换句文案，数值停在边界。G.rvLast 记最近一次用了多少，车厢面板里给玩家看。 */
  G.rvLast = null;
  const rvSpend = (k, dF, dG, dB) => { const r = G.S.rv, f = r.fresh, g = r.grey, b = r.batt, o = G.rvUse(dF, dG, dB); G.rvLast = { k, f: r.fresh - f, g: r.grey - g, b: r.batt - b, d: G.S.day, h: G.S.clock }; return o; };
  G.rvAct = function (k) {
    let t;
    if (k === 'shower') { const o = rvSpend(k, -12, 12, -2); t = o.dry ? tt('水箱见底了，用随车那桶水擦了把澡，也挺清爽。', 'The tank ran dry, so you washed down with the spare jug. Still refreshing.') : o.full ? tt('洗完了。灰水箱满了，下回到家位记得倒一倒。', 'All clean. The grey tank is full; empty it next time you are home.') : o.flat ? tt('电不够烧热水，冲了个凉，一下就醒了。', 'Not enough power to heat the water, so a cold rinse. Wide awake now.') : tt('洗了个热水澡，头发还冒着热气。', 'A hot shower. Your hair is still steaming.'); G.A.play('splash'); }
    else if (k === 'cook') { const o = rvSpend(k, -2, 1, -3); t = o.flat ? tt('电不够，换卡式炉煮了碗面，一样香。', 'Not enough power, so the gas stove did the noodles. Just as good.') : o.dry ? tt('用随车那桶水煮了碗面。', 'Noodles, cooked with the spare jug.') : tt('煮了一碗热汤面，车里都是香味。', 'A bowl of hot noodle soup. The whole van smells of it.'); G.A.play('chime'); }
    else if (k === 'coffee') { rvSpend(k, -1, 1, 0); }   // 火塘边煮咖啡：壶里的水从车上接，洗杯子的水进灰水；不出通知，演出本身就是反馈
    else if (k === 'lamp') {   // 天黑自动：一晚只算一次，电不够就是蜡烛灯
      const r = G.S.rv; if (G.rvLampOn()) return null;
      if (r.batt < 4) { r.lampDay = G.rvNight(); r.lampK = 0.35; t = tt('天黑了，电不多，车里点了一盏蜡烛灯。', 'Night has fallen. Power is low, so a candle lantern glows in the van.'); }
      else { rvSpend(k, 0, 0, -4); r.lampDay = G.rvNight(); r.lampK = 1; t = tt('天黑了，车里的暖灯亮了。', 'Night has fallen; the warm lamp in the van is on.'); }
    }
    G.UI.dirty = true; if (t) G.UI.toast(t); return t;
  };
  // 天黑后人在车边（50 m 内）或在车上，车里的暖灯自己亮
  G.rvAutoLamp = function () { const C = G.Car, Me = G.Me; if (!G.isNight() || G.rvLampOn()) return; if (Me.mode === 'drive' || Math.hypot(C.x - Me.x, C.z - Me.z) < 50) G.rvAct('lamp'); };

  /* 开中门进车厢（#186）：门滑开、镜头进车里，面板在车厢画面上打开；关面板就下车、关门 */
  G.rvIn = null;
  G.rvEnter = function () {
    const C = G.Car; if (G.Cam.inside) return;
    C.openSlide(); G.Cam.inside = 1; document.body.classList.add('invan'); G.Cam.look = 0; G.Cam.lookP = 0; G.rvIn = { t: 0, open: 0.4, busy: null };
  };
  G.rvLeave = function () { document.body.classList.remove('invan'); if (!G.Cam.inside) return; G.Cam.inside = 0; G.Cam.snap = true; G.Car.closeSlide(); G.rvIn = null; };
  // 车厢里做一件事：面板先收起，看着它做完（几秒），读数更新后面板再打开
  G.rvDo = function (k) { if (!G.rvIn) { G.rvAct(k); if (G.UI.modal === 'rv') G.UI.openRV(); return; } if (G.rvIn.busy) return; G.UI.close(true); G.rvIn.busy = { k, t: 0, dur: k === 'shower' ? 3.2 : 2.4 }; G.A.play(k === 'shower' ? 'splash' : 'pop'); };
  const STEAM = { shower: [-0.24, 1.75, -1.08], cook: [0.62, 1.55, -0.2] };   // 淋浴的水汽从帘子外沿往上冒
  G.rvInsideTick = function (dt) {
    const I = G.rvIn; if (!I) return; I.t += dt;
    if (I.open && I.t >= I.open) { I.open = 0; G.UI.openRV(); }
    const B = I.busy, b = G.Car.rs && G.Car.rs.bodyM; if (!B) return; B.t += dt;
    if (b && Math.random() < dt * (B.k === 'shower' ? 16 : 8)) { const sp = STEAM[B.k], p = G.M.tp(b, sp[0] + (Math.random() - 0.5) * 0.3, sp[1], sp[2] + (Math.random() - 0.5) * 0.2);
      G.P.spawn({ x: p[0], y: p[1], z: p[2], vx: (Math.random() - 0.5) * 0.15, vy: 0.22, vz: (Math.random() - 0.5) * 0.15, life: 1.3, s0: 0.08, s1: 0.3, col: [1, 1, 1], a: 0.4, drag: 0.6 }); }
    if (B.k === 'shower' && ((B.t * 3) | 0) !== ((B.t - dt) * 3 | 0)) G.A.play('splash');
    if (B.t >= B.dur) { I.busy = null; G.rvAct(B.k); G.UI.openRV(); }
  };
  // 把一段现实时间折成游戏内分钟并回放营地（最多 48 小时）。关掉再开、切到后台再回来都走这里
  G.catchUp = function (sec) {
    const S = G.S, min = Math.min(48 * 60, Math.max(0, sec) / G.GAME_HOUR * 60);
    let sum = { arrivals: 0, gold: 0, love: 0, lost: 0, minutes: 0, events: [] };
    const prevDay = S.day, wasLit = G.fireLit();
    if (min > 3) { const h = min / 60; G.rvAway(S.clock, h); S.clock += h; while (S.clock >= 24) { S.clock -= 24; S.day++; } sum = G.Guests.sim(min); }
    sum.realMin = Math.round(sec / 60); sum.prevDay = prevDay; sum.fireOut = wasLit && !G.fireLit();
    if (sum.fireOut) G.note('away', 'fireout');
    return sum;
  };
  // 离线回来：把离开的时间折成游戏内分钟（最多 48 小时）
  // #208：先按存档（追帧之前）推出这趟有没有出门、去了哪儿（away.js），再照旧追帧；托管不碰金币、铁皮罐和 48 小时上限
  G.comeBack = function () { const now = Date.now(); if (G.Away) G.Away.onReturn(G.S.lastSeen, now); return G.catchUp((now - G.S.lastSeen) / 1000); };
  // 临时导航（#142）：没有任务指向时，也能把补给站等地点标到小地图、车机和光柱上；开到跟前自动取消
  G.navTo = null;
  G.navTarget = function () { if (G.navTo) return G.navTo; const q = G.quest(); return q && q.target ? q.target() : null; };
  G.setNav = function (t, label, k) { G.navTo = t ? { x: t.x, z: t.z, label, k: k || (label === tt('补给站', 'Supply stop') ? 'shop' : ''), spot: G.W.woodSpots && G.W.woodSpots.includes(t) ? t : null } : null; G.UI.dirty = true; };
  // 每帧看一次：到了就收起（步行走到 4 米内，开车 12 米）。便签上的事跟着下一步走：柴捡掉一捆就指下一捆，够了就指火塘
  G.navTick = function (P, walking) {
    const n = G.navTo; if (!n) return;
    if (n.spot) {   // 指着柴：捡掉了、带满了、或者路上已经捡够，就换成这件事的下一步
      const w = /^w_/.test(n.k) && G.WISHES.find(x => 'w_' + x.id === n.k), t = w && w.target();
      if (!n.spot.gone && (!w || (t && G.W.woodSpots.includes(t)))) return;
      G.setNav(t || null, n.label, n.k); return;
    }
    if (Math.hypot(n.x - P.x, n.z - P.z) < (walking ? 4 : 12)) G.setNav(null);
  };
})();
