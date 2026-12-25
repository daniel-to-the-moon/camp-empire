/* Vanilo · 技能卡相遇演出来（#174）
   两边的卡对上后，露营者先招手邀请（头顶标签），你走过去按 E 接受；两人走到各自的位置，一起把那件事做一遍，
   做到第 3 秒才记进路书。走开、上车都算礼貌地「下次吧」，邀请还在。不给金币，不改收入。
   编排：车边（修车手 A4、老车迷 A4、A5）、火塘边煮咖啡（A6），其余（A1、A2、A8）走通用双人演出。 */
'use strict';
(function () {
  const M = G.M, clamp = G.clamp, rnd = Math.random;
  const STAND = { legL: 0, legR: 0, h: 0, handL: [0.31, 0.36, 0.02], handR: [-0.31, 0.36, 0.02], headPitch: 0, pitch: 0 };
  const CROUCH = { legL: -1.35, legR: -1.35, h: 0.05, pitch: 0.18, headPitch: 0.3, handL: [0.15, 0.3, 0.4], handR: [-0.15, 0.3, 0.4] };
  const SEAT = { legL: -1.35, legR: -1.35, handL: [0.2, 0.42, 0.28], handR: [-0.2, 0.42, 0.28] };
  const pose = (...ps) => Object.assign({}, ...ps);
  const like = (k) => ({ handR: [-0.3, 0.86 + k * 0.22, 0.3] });
  const thanks = (k) => ({ pitch: k * 0.62, headPitch: k * 0.3, handL: [0.1, 0.6, 0.16 + k * 0.2], handR: [-0.1, 0.6, 0.16 + k * 0.2] });
  const laugh = (t) => ({ bob: Math.abs(Math.sin(t * 17)) * 0.05, headPitch: -0.28, handL: [0.14, 0.52, 0.2], handR: [-0.14, 0.52, 0.2] });
  const waveP = (t) => ({ handR: [-0.44 + Math.sin(t * 14) * 0.1, 1.2, 0.05] });
  const sw = (t, a, b) => Math.sin(clamp((t - a) / (b - a), 0, 1) * Math.PI);   // a..b 之间起落一次

  // 车身本地坐标 → 世界：lx 往车的右侧，lz 往车头（和 Guests.charPos 同一约定）
  const vanPt = (v, lx, lz) => { const s = Math.sin(v.yaw), c = Math.cos(v.yaw); return [v.x + c * lx + s * lz, v.z - s * lx + c * lz]; };
  const yawTo = (ax, az, bx, bz) => Math.atan2(bx - ax, bz - az);

  // 每条规则（按 game.js RULES 下标）对应的演法。role(A) 返回谁持哪张卡：pFix / pFan 等
  const KIND = { A1: 'cups', A2: 'sky', A5: 'van', A6: 'fire', A8: 'sky', A4: 'van' };
  const verb = (A) => {
    const n = G.nm(A.e.g.name), r = G.RULES[A.r];
    if (r.id === 'A6') return tt('给 ' + n + ' 煮一杯咖啡', 'Brew a coffee for ' + n);
    if (r.id === 'A1') return tt('和 ' + n + ' 喝杯咖啡看日出', 'Coffee and sunrise with ' + n);
    if (r.id === 'A8' || r.id === 'A2') return tt('和 ' + n + ' 一起看星', 'Stargaze with ' + n);
    if (r.id === 'A5') return tt('和 ' + n + ' 一起看看这辆车', 'Look over the van with ' + n);
    if (r.one === 'fixer') return A.c === 3 ? tt('看看 ' + n + ' 的轮胎', 'Check ' + n + '’s tires') : tt('让 ' + n + ' 看看你的车', 'Let ' + n + ' look at your van');
    return A.c === 3 ? tt('聊聊 ' + n + ' 这辆车', 'Talk vans with ' + n) : tt('听 ' + n + ' 讲你这辆车', 'Hear ' + n + ' on your van');
  };
  G.inviteText = (e) => e && e.invite ? verb({ e, r: e.invite.r, c: e.invite.c }) : '';   // 手机上点开头顶灯泡看到的话（marks.js）

  const plan = (e, inv) => {
    const r = G.RULES[inv.r], kind = KIND[r.id] || 'sky', C = G.Car, Me = G.Me, W = G.W;
    const A = { e, r: inv.r, c: inv.c, id: r.id, kind, ph: 'gather', t: 0, gt: 0, noted: false, said: {}, props: [], placed: false };
    if (kind === 'van') {
      // A4 c=4：露营者来看你的车；其余看露营者的车
      const v = r.id === 'A4' && inv.c === 4 ? { x: C.x, z: C.z, yaw: C.yaw } : { x: e.x, z: e.z, yaw: e.yaw };
      const crouch = vanPt(v, -2.05, 1.95), stand = vanPt(v, -2.9, 2.75), face = v.yaw + Math.PI / 2;
      // 谁蹲：持修车手卡的那位；老车迷单卡时两人都站
      const youFix = r.id === 'A5' ? inv.c === 2 : r.one === 'fixer' && inv.c === 3, themFix = r.id === 'A5' ? inv.c === 1 : r.one === 'fixer' && inv.c === 4;
      const youFan = r.id === 'A5' ? inv.c === 1 : r.one === 'carfan' && inv.c === 3;
      A.youRole = youFix ? 'fix' : youFan ? 'fan' : 'owner'; A.themRole = themFix ? 'fix' : (r.id === 'A5' || (r.one === 'carfan' && inv.c === 4)) ? 'fan' : 'owner';
      const youSpot = youFix ? crouch : stand, themSpot = youFix ? stand : themFix ? crouch : vanPt(v, -2.2, 3.6);
      A.pm = { x: youSpot[0], z: youSpot[1], yaw: youFix ? face : yawTo(youSpot[0], youSpot[1], crouch[0], crouch[1]) + 0.3, h: 0, act: 1 };
      A.gm = { x: themSpot[0], z: themSpot[1], yaw: themFix ? face : yawTo(themSpot[0], themSpot[1], crouch[0], crouch[1]) - 0.3, h: 0 };
      if (!youFix && !themFix) { A.pm.yaw = face; A.gm.yaw = face; }
      A.van = v; A.wheel = vanPt(v, -1.1, 1.85); A.dur = r.id === 'A5' ? 14 : r.one === 'fixer' ? 12 : 10;
      A.take = youFix ? tt('蹲下看看', 'Crouch and look') : tt('站过来', 'Stand here');
    } else if (kind === 'fire') {
      const F = W.FIRE; A.pm = Object.assign({}, W.SEAT, { act: 1 }); A.gm = { x: F.x + 2.75, z: F.z + 0.6, yaw: -Math.PI / 2, h: 0.27 };
      A.dur = 14; A.take = tt('在火边坐下', 'Sit by the fire');
    } else {
      // 通用：就地，露营者走到你面前 1.6 m
      const a = yawTo(Me.x, Me.z, e.cx, e.cz); A.pm = { x: Me.x, z: Me.z, yaw: a, h: 0, act: 1 };
      A.gm = { x: Me.x + Math.sin(a) * 1.6, z: Me.z + Math.cos(a) * 1.6, yaw: a + Math.PI, h: 0 }; A.dur = 12; A.generic = 1;
      const sd = G.Env.compute(6.5).sunDir; A.east = Math.atan2(sd[0], sd[2]);   // 日出那一刻太阳的方位 = 东
    }
    return A;
  };

  /* ---------- 帐下喝茶（#188）：车友带侧边帐、停好了，走到帐下的椅子边按 E，两人隔桌坐下，喝一杯，聊几句 ----------
     不要技能卡、不给金币；茶是车友自己的，不动你车上的水电（#186）。桌椅位置和 models.js U.campSet 一致：
     桌子在车身本地 (−2.35, −0.65)，两把椅子沿车身前后各 0.75 m，椅面朝桌子。 */
  const TABLE = [-2.35, -0.65], CHAIR = 0.78, SEAT_H = 0.34;
  const TEAS = G.TEAS, FROM = G.TEA_FROM;
  const DEST = [['湖的北岸', 'the north shore of the lake'], ['更高的山里', 'the hills further up'], ['没去过的海边', 'a coast I’ve never seen']];
  const pick = (a) => a[rnd() * a.length | 0];
  G.teaSpot = (e) => vanPt(e, TABLE[0], TABLE[1]);
  G.teaOk = (e) => !!(e && e.st === 'parked' && e.g && e.g.up && e.g.up.awning && !e.act && !e.rb && e.cx != null && G.Routines.near(e));   // #200：人在自家车附近才请你喝茶
  // 对话：开场（倒茶）→ 此刻的天色 → 车 / 技能卡 / 路上 挑两个 → 道别。who：'them' 车友，'you' 你
  function teaLines(e, tea, from) {
    const g = e.g, clock = G.S.clock, L = [];
    L.push(['them', tt('这是从' + FROM[from][0] + '带的' + TEAS[tea][0] + '，你尝尝', 'Some ' + TEAS[tea][1] + ' from ' + FROM[from][1] + '. Try it')]);
    L.push(['you', pick([tt('好香，手心都暖了', 'Smells lovely. Warms my hands'), tt('喝一口，人就松下来了', 'One sip and I’m unwound')])]);
    const part = G.Env.part(clock);
    const now = { late: [tt('这么晚还醒着，睡不着？', 'Still up this late? Can’t sleep?'), tt('听听虫子叫，就不困了', 'I listen to the crickets. Keeps me awake')], dawn: [tt('起这么早，来看日出的吧', 'Up this early? Here for the sunrise?'), tt('想看看太阳从哪边出来', 'Wanted to see which side it comes up')], am: [tt('上午的风最舒服', 'The morning breeze is the best part'), tt('太阳也刚刚好', 'And the sun is just right')], noon: [tt('中午的太阳把车顶都晒烫了', 'The noon sun has baked the roof'), tt('还好帐子底下凉快', 'Good thing it’s cool under here')], pm: [tt('午后最适合发呆', 'Afternoons are made for doing nothing'), tt('那就一起发会儿呆', 'Then let’s do nothing together')], dusk: [tt('这个点的天最好看', 'This is the sky’s best hour'), tt('像橘子汽水的颜色', 'Like orange soda')], eve: [tt('天黑了，火塘那边亮起来了', 'It’s dark now. The fire pit is glowing'), tt('一会儿去那边坐坐', 'Let’s sit over there later')] }[part] || [tt('今天过得慢慢的', 'Today went by slowly'), tt('慢一点挺好', 'Slow is good')];
    L.push(['them', now[0]], ['you', now[1]]);
    const dest = rnd() * DEST.length | 0, van = G.vanName(g), card = g.cards && g.cards[0];
    const topics = [
      [['them', tt('这辆' + van + '跟了我好些年了', 'This ' + van + ' and I go back years')], ['you', tt('看得出来，被照顾得很好', 'You can tell it’s well looked after')]],
      [['them', tt('下一站想去' + DEST[dest][0], 'Next I want to see ' + DEST[dest][1])], ['you', pick([tt('路上遇见了，记得按喇叭', 'If we pass on the road, honk'), tt('到了给我寄张明信片', 'Send me a postcard when you get there')])]],
      [['them', tt('其实停在哪儿都行，有人一起喝茶就好', 'Anywhere’s fine to park, really, as long as someone’s there for tea')], ['you', tt('那今天这儿就挺好', 'Then here is pretty good today')]]
    ];
    const byCard = { coffee: [tt('平时我更爱喝咖啡，今天换换口味', 'Usually I’m a coffee person. A change today'), tt('那明早我请你一杯', 'Then coffee’s on me tomorrow')], sunrise: [tt('明早要不要一起去坡上看日出？', 'Want to catch the sunrise on the hill tomorrow?'), tt('好，叫上我', 'Yes, wake me')], stars: [tt('等天黑了，我教你认几颗星', 'Once it’s dark I’ll show you a few stars'), tt('我只认得北斗', 'I only know the Big Dipper')], fixer: [tt('你的车要是有怪声，喊我一声', 'If your van makes a funny noise, just shout'), tt('那我放心多了', 'That’s a weight off')], carfan: [tt('你那辆车的颜色挑得真好', 'You picked a lovely colour for your van'), tt('被你一夸，它都亮了', 'It’s practically glowing now')] }[card];
    if (byCard) topics.push([['them', byCard[0]], ['you', byCard[1]]]);
    for (let k = 0; k < 2 && topics.length; k++) L.push(...topics.splice(rnd() * topics.length | 0, 1)[0]);
    L.push(['them', pick([tt('茶凉了，就聊到这儿吧', 'The tea’s gone cold. Let’s leave it there'), tt('下次换你请我', 'Next time, it’s your treat'), tt('谢谢你陪我坐会儿', 'Thanks for sitting with me')])], ['you', tt('谢谢你的茶', 'Thank you for the tea')]);
    return L;
  }
  const POUR = 4.2, BEAT = 2.7;
  function teaPlan(e) {
    const Me = G.Me, v = { x: e.x, z: e.z, yaw: e.yaw };
    const a = vanPt(v, TABLE[0], TABLE[1] + CHAIR), b = vanPt(v, TABLE[0], TABLE[1] - CHAIR);
    const aNear = Math.hypot(a[0] - Me.x, a[1] - Me.z) < Math.hypot(b[0] - Me.x, b[1] - Me.z);
    const mine = aNear ? a : b, theirs = aNear ? b : a, myYaw = v.yaw + (aNear ? Math.PI : 0), theirYaw = v.yaw + (aNear ? 0 : Math.PI);
    const tea = rnd() * TEAS.length | 0, from = rnd() * FROM.length | 0, lines = teaLines(e, tea, from);
    const A = { e, kind: 'tea', tea: 1, ph: 'gather', t: 0, gt: 0, noted: false, said: {}, props: [], placed: true, van: v, myNear: aNear,
      pm: { x: mine[0], z: mine[1], yaw: myYaw, h: SEAT_H, act: 1, tea: 1 }, gm: { x: theirs[0], z: theirs[1], yaw: theirYaw, h: SEAT_H },
      lines, teaI: tea, fromI: from, dur: POUR + (lines.length - 2) * BEAT + 2.2 };
    return A;
  }
  // 桌面上的点（campSet 本地：x 朝车身，z 沿车身往车头）
  const onTable = (A, x, z, y) => { const p = vanPt(A.van, TABLE[0] + x, TABLE[1] + z); return [p[0], G.W.h(p[0], p[1]) + (y || 0.645), p[1]]; };
  const POT = [{ o: [0, 0.08, 0], s: [0.17, 0.15, 0.17], c: [0.42, 0.58, 0.55] }, { o: [0, 0.17, 0], s: [0.09, 0.03, 0.09], c: [0.33, 0.47, 0.45] }, { o: [0, 0.21, 0], s: [0.03, 0.03, 0.03], c: [0.95, 0.9, 0.8] }, { o: [0, 0.1, 0.12], s: [0.035, 0.035, 0.1], c: [0.42, 0.58, 0.55] }, { o: [0, 0.1, -0.11], s: [0.03, 0.1, 0.04], c: [0.33, 0.47, 0.45] }];
  const CUP = { s: [0.075, 0.075, 0.075], c: [0.96, 0.93, 0.86] };
  const SIP = (k) => ({ handR: [-0.1, 0.62 + k * 0.28, 0.3 - k * 0.06], headPitch: -0.12 * k });
  function teaBeats(A, t) {
    const props = A.props = [], sgn = A.myNear ? 1 : -1;   // sgn：我这边在 campSet 本地 z 的正负
    let gp = pose(SEAT), pp = pose(SEAT, { headPitch: 0.05 });
    // 车友看着你，你看着车友，偶尔看看别处
    gp.headYaw = Math.sin(t * 0.6) * 0.15; pp.headYaw = Math.sin(t * 0.45 + 1) * 0.2;
    // 倒茶：0.4–3.4 秒车友提壶，往你那只杯子里倒
    const pour = t > 0.4 && t < 3.4, k = sw(t, 0.4, 3.4);
    const myCup = onTable(A, -0.1, sgn * 0.2, 0.68), theirCup = onTable(A, -0.1, -sgn * 0.2, 0.68);
    if (pour) {
      gp.handR = [-0.12, 0.68 + k * 0.12, 0.5 + k * 0.1]; gp.pitch = 0.12 * k;
      const hp = M.tp(A.e.baseM || M.trans(A.gm.x, 0, A.gm.z), -0.12, 0.72 + k * 0.12, 0.6 + k * 0.1);
      props.push({ p: hp, yaw: A.gm.yaw + Math.PI / 2, rx: -0.5 * k, parts: POT });
      say(A, 'p0', 'them', A.lines[0][1], BEAT + 1.2);
      if (k > 0.5 && rnd() < 0.5) G.P.spawn({ x: myCup[0], y: myCup[1] + 0.05, z: myCup[2], vy: 0.35, life: 0.8, s0: 0.04, s1: 0.14, col: [1, 1, 1], a: 0.4, drag: 0.6 });
    } else props.push({ p: onTable(A, 0.3, 0, 0.645), yaw: A.van.yaw, parts: POT });
    // 对话：倒完茶以后每 BEAT 秒一句，轮流说
    if (t >= 3.4) say(A, 'p1', 'you', A.lines[1][1], BEAT);
    const i = 2 + Math.floor((t - POUR) / BEAT);
    if (t >= POUR && i < A.lines.length) { const L = A.lines[i]; say(A, 'p' + i, L[0], L[1], BEAT); const lk = (t - POUR) % BEAT;
      // 说话的一方手上比划一下，听的一方点点头；最后两句前笑一下
      const sp = L[0] === 'you' ? pp : gp, li = L[0] === 'you' ? gp : pp;
      sp.handL = [0.22, 0.5 + Math.max(0, Math.sin(lk * 3)) * 0.08, 0.35]; li.headPitch = 0.1 + Math.max(0, Math.sin(lk * 4)) * 0.08;
      if (i === A.lines.length - 3 && lk < 1.2) Object.assign(gp, laugh(t));
    }
    // 喝一口：各自隔一阵端杯，杯子跟着手；平时放在桌上
    const sipMe = t > 3.6 && ((t - 3.6) % 6.5) < 1.6, sipThem = t > 4.4 && ((t - 1.1) % 7.3) < 1.5 && !pour;
    if (sipMe) Object.assign(pp, SIP(sw((t - 3.6) % 6.5, 0, 1.6)));
    if (sipThem) Object.assign(gp, SIP(sw((t - 1.1) % 7.3, 0, 1.5)));
    props.push(sipMe ? Object.assign({ hand: 'you' }, CUP) : Object.assign({ p: myCup }, CUP));
    props.push(sipThem ? Object.assign({ hand: 'them' }, CUP) : Object.assign({ p: theirCup }, CUP));
    if (t > 3 && rnd() < 0.18) { const c = rnd() < 0.5 ? myCup : theirCup; G.P.spawn({ x: c[0], y: c[1] + 0.06, z: c[2], vx: (rnd() - 0.5) * 0.05, vy: 0.22, vz: (rnd() - 0.5) * 0.05, life: 1.3, s0: 0.03, s1: 0.12, col: [1, 1, 1], a: 0.32, drag: 0.4 }); }
    if (t > A.dur - 1.6) Object.assign(gp, thanks(sw(t, A.dur - 1.6, A.dur)));
    A.gpose = gp; A.ppose = pp;
  }
  G.teaNote = function (e, A) {
    const p = { n: e.g.name, tea: A.teaI, from: A.fromI }; A.logged = !e.teaed; if (!e.teaed) { e.teaed = true; G.note('tea', 'tea', p); } G.A.play('chime'); G.UI.dirty = true; return p;
  };
  G.teaStart = function (e) {
    if (G.Act || !G.teaOk(e)) return false;
    const A = G.Act = teaPlan(e); e.act = A; e.hx = e.cx; e.hz = e.cz; e.hyaw = e.cy || 0; e.walkT = 0;
    G.Me.sit(A.pm); G.A.play('step');
    G.UI.sayAt(() => [e.hx, (e.cyy || 0) + 1.75, e.hz], pick([tt('坐坐坐，水刚开', 'Sit, sit. The water just boiled'), tt('来得正好，我去拿杯子', 'Perfect timing. I’ll grab the cups'), tt('请坐，喝杯茶再走', 'Have a seat. Stay for a cup')]), 1.8);
    return true;
  };

  G.Act = null;
  G.actStart = function (e) {
    if (G.Act || !e.invite || e.st !== 'parked') return false;
    const A = G.Act = plan(e, e.invite); e.act = A;
    if (A.kind === 'fire') for (const o of G.Guests.list) if (o !== e && o.act && o.act.listen && o.act.ph !== 'home' && Math.hypot(o.act.gm.x - A.gm.x, o.act.gm.z - A.gm.z) < 0.8) G.Guitar.home(o, o.act, ''); else if (o !== e && o.st === 'parked' && !o.act && !o.rb && o.rt && o.rt.g === o.g && o.rt.q.slice(o.rt.i).some(s => s.what === 'fire' && Math.hypot(s.x - A.gm.x, s.z - A.gm.z) < 0.8)) G.Routines.force(o, 'home');   // v0.12.2：那个座位上原来的人先让一让
    e.hx = e.cx; e.hz = e.cz; e.hyaw = e.cy || 0; e.walkT = 0;
    // v0.9（#203）：台词带上去处（哪辆车的哪一侧、火塘边），不再只说「过来看看」
    const mine = A.id === 'A4' && A.c === 4;
    const lines = { van: mine ? tt('走，去你车的右前轮那边看看', 'Come on, let’s look at your van’s front right wheel') : tt('来，到我车的右前轮这边看看', 'Come over to my van’s front right wheel'), fire: tt('走，去火塘边坐', 'Come on, let’s sit by the fire pit'), sky: tt('这儿没树挡着', 'No trees in the way here'), cups: tt('壶里还有', 'There’s more in the pot') };
    G.UI.sayAt(() => [e.hx, (e.cyy || 0) + 1.75, e.hz], lines[A.kind], A.generic ? 1.8 : 3.2); G.A.play('pop');
    if (A.generic) G.Me.sit(A.pm), A.placed = true;
    return true;
  };
  G.actTake = function () { const A = G.Act; if (!A || A.placed) return; G.Me.sit(A.pm); A.placed = true; G.A.play('step'); };
  G.actCancel = function (soft) {
    const A = G.Act; if (!A || A.ph === 'home') return;
    if (A.tea && !A.noted) G.UI.sayAt(() => [A.e.hx, (A.e.cyy || 0) + 1.75, A.e.hz], tt('那下次再喝', 'Next time, then'), 1.6);
    else if (!A.noted) { A.e.inviteCool = 20; G.UI.sayAt(() => [A.e.hx, (A.e.cyy || 0) + 1.75, A.e.hz], tt('下次吧', 'Another time'), 1.6); }
    A.ph = 'home'; A.props = []; A.e.gpose = null; A.e.wBest = null;
    if (G.Me.sitAt && G.Me.sitAt.act && !soft) { A.ph = 'home'; G.Me.stand(); }
  };
  // 玩家起身：do 的前 3 秒算没开始，回到 gather 等；之后起身就提前收尾
  G.actOnStand = function () {
    const A = G.Act; if (!A || A.ph === 'home' || A.ph === 'wrap') return;
    if (A.tea) { if (A.ph === 'do' && A.noted) { A.ph = 'wrap'; A.t = 0; } else G.actCancel(true); return; }
    if (A.ph === 'do' && A.noted) { A.ph = 'wrap'; A.t = 0; return; }
    if (A.generic) { G.actCancel(true); return; }
    A.ph = 'gather'; A.t = 0; A.placed = false; A.props = [];
  };

  const say = (A, key, who, text, sec) => { if (A.said[key]) return; A.said[key] = 1;
    if (who === 'you') G.UI.say('driver', text, sec || 1.8); else { const U = G.UI; U.bubbles = U.bubbles.filter(b => { if (b.who === 'act') { b.el.remove(); return false; } return true; });   // 同一个人只留最新一句
      U.sayAt(() => [A.e.hx, (A.e.cyy || 0) + 1.75, A.e.hz], text, sec || 1.8); U.bubbles[U.bubbles.length - 1].who = 'act'; } };

  // 每拍写 A.gpose / A.ppose / A.props；t 是 do 阶段的秒数
  function beats(A, t) {
    const e = A.e, T = t, props = A.props = [];
    let gp = pose(A.gm.h > 0.1 ? SEAT : STAND), pp = pose(A.pm.h > 0.1 ? SEAT : STAND);
    if (A.kind === 'van') {
      const fixer = A.youRole === 'fix' ? 'you' : A.themRole === 'fix' ? 'them' : null, fan = A.youRole === 'fan' ? 'you' : A.themRole === 'fan' ? 'them' : null;
      const P = { you: pp, them: gp };
      if (fixer) {
        const fp = P[fixer] = pose(CROUCH); const knock = t > 1.5 && t < A.dur - 4;
        if (knock) { const k = Math.sin(T * 9); fp.handL = [0.15, 0.32 + Math.max(0, k) * 0.12, 0.42]; fp.handR = [-0.15, 0.32 + Math.max(0, -k) * 0.12, 0.42];
          if (((T * 9 / Math.PI) | 0) !== A.lastK) { A.lastK = (T * 9 / Math.PI) | 0; G.A.play('step'); for (let i = 0; i < 2; i++) G.P.spawn({ x: A.wheel[0], y: G.W.h(A.wheel[0], A.wheel[1]) + 0.45, z: A.wheel[1], vx: (rnd() - 0.5), vy: 0.9, vz: (rnd() - 0.5), life: 0.5, s0: 0.06, s1: 0.02, col: [1, 0.85, 0.4], a: 0.9, add: true }); } }
        if (t > A.dur - 4 && t < A.dur - 1.5) { Object.assign(fp, { pitch: 0.2, headPitch: -0.2 }, like(sw(t, A.dur - 4, A.dur - 1.5))); say(A, 'ok', fixer, tt('胎没问题', 'Tires look good')); }
        // 工具箱放在蹲点旁边
        const tb = vanPt(A.van, -2.2, 1.3); props.push({ p: [tb[0], G.W.h(tb[0], tb[1]) + 0.08, tb[1]], yaw: A.van.yaw, s: [0.3, 0.16, 0.16], c: [0.78, 0.22, 0.18] });
        if (t > 0.2) say(A, 'tb', fixer, tt('我看看', 'Let me see'), 1.4);
      }
      if (fan) {
        const fp = P[fan] = pose(STAND), k = sw(t, 1, 5);
        if (k > 0) fp.handR = [-0.36, 0.9 + Math.abs(Math.sin(T * 6)) * 0.08 * k, 0.45];   // 拍车身
        if (t > 1.5) say(A, 'know', fan, tt('这款我认得', 'I know this model'));
        if (t > A.dur - 3) Object.assign(fp, like(sw(t, A.dur - 3, A.dur)));
      }
      // 车主：站着看，听到故事时笑一下，最后鞠躬
      for (const w of ['you', 'them']) if ((w === 'you' ? A.youRole : A.themRole) === 'owner') {
        const op = P[w] = pose(STAND, { headPitch: 0.25 + Math.sin(T * 1.3) * 0.08 });
        if (fan && t > 5 && t < 7.5) { Object.assign(op, laugh(T)); say(A, 'mine', w, tt('自己改的', 'I built it myself')); }
        if (t > A.dur - 2.5) Object.assign(op, thanks(sw(t, A.dur - 2.5, A.dur)));
      }
      if (fixer && fan && t > 7 && t < 9) { P[fixer].headPitch = -0.3; P[fan].headPitch = 0.3; }
      pp = P.you; gp = P.them;
    } else if (A.kind === 'fire') {
      const F = G.W.FIRE, kx = F.x - 0.9, kz = F.z + 0.4, ky = F.y + 0.3;
      if (t > 0.3) { props.push({ p: [kx, ky, kz], s: [0.22, 0.2, 0.22], c: [0.28, 0.3, 0.32] }, { p: [kx + 0.16, ky + 0.06, kz], s: [0.1, 0.04, 0.04], c: [0.28, 0.3, 0.32] }); say(A, 'pot', 'you', tt('等水开', 'Waiting for the boil')); }
      if (t > 2 && t < 8 && rnd() < 0.3) G.P.spawn({ x: kx, y: ky + 0.2, z: kz, vx: (rnd() - 0.5) * 0.2, vy: 0.4, vz: (rnd() - 0.5) * 0.2, life: 1.2, s0: 0.08, s1: 0.3, col: [1, 1, 1], a: 0.45, drag: 0.5 });
      if (t > 2 && t < 7) { pp.handL = [0.16, 0.55, 0.42]; pp.handR = [-0.16, 0.55, 0.42]; }
      const cup = { s: [0.09, 0.1, 0.09], c: [0.95, 0.9, 0.8] };
      if (t > 7 && t < 9) { pp.handR = [-0.2, 0.62, 0.55]; A.cupOn = 'you'; }
      if (t >= 9) { A.cupOn = 'them'; const k = Math.max(0, Math.sin((t - 9) * 2.4)); gp.handR = [-0.15, 0.6 + k * 0.2, 0.3 + k * 0.05]; if (t > 9.5) say(A, 'nice', 'them', tt('好香', 'Smells great')); }
      if (t > A.dur - 1.5) Object.assign(gp, thanks(sw(t, A.dur - 1.5, A.dur)));
      if (A.cupOn) props.push(Object.assign({ hand: A.cupOn }, cup));
    } else {
      // 通用：发起方比划，两人看同一处
      const sky = A.kind === 'sky', you = A.c === 1 || A.c === 3;
      const lead = you ? pp : gp, other = you ? gp : pp, who = you ? 'you' : 'them';
      if (A.kind === 'cups') { for (const w of ['you', 'them']) props.push({ hand: w, s: [0.09, 0.1, 0.09], c: [0.95, 0.9, 0.8] });
        const k = Math.max(0, Math.sin(t * 1.6)); pp.handR = [-0.15, 0.6 + k * 0.18, 0.3]; gp.handR = [-0.15, 0.6 + Math.max(0, Math.sin(t * 1.6 + 2)) * 0.18, 0.3]; }
      if (t > 3 && t < 9) {
        lead.handL = sky ? [0.25, 1.42, 0.25] : [0.4, 1.15, 0.3]; say(A, 'pt', who, sky ? tt('那三颗连起来', 'Those three, in a line') : tt('看那边坡上', 'Look, over the hill'));
        for (const p of [lead, other]) { if (sky) p.headPitch = -0.5; else p.headYaw = clamp(G.angDiff(you ? A.pm.yaw : A.gm.yaw, A.east), -1.2, 1.2); }
        if (sky && rnd() < 0.12) { const a = A.pm.yaw + (rnd() - 0.5), x = A.pm.x + Math.sin(a) * 6, z = A.pm.z + Math.cos(a) * 6; G.P.spawn({ x, y: G.W.h(x, z) + 5 + rnd() * 1.5, z, life: 0.9, s0: 0.12, s1: 0.04, col: [1, 1, 0.95], a: 1, add: true }); }
      }
      if (t > 9.5) Object.assign(other, like(sw(t, 9.5, 12)));
    }
    A.gpose = gp; A.ppose = pp;
  }

  function walkTo(e, tx, tz, dt) {
    const dx = tx - e.hx, dz = tz - e.hz, d = Math.hypot(dx, dz); if (d < 0.08) { e.wBest = null; return true; }
    // 被车或建筑卡住：3 秒没走近 0.5 m 就直接到位，别让人原地踏步
    if (e.wBest == null || d < e.wBest - 0.5) { e.wBest = d; e.wT = 0; } else if ((e.wT += dt) > 3) { e.hx = tx; e.hz = tz; e.wBest = null; G.A.play('pop'); return true; }
    const sp = d > 20 ? 4.5 : 3, st = Math.min(d, sp * dt); let nx = e.hx + dx / d * st, nz = e.hz + dz / d * st;
    if (d > 1.2) {   // 快到了就别推，免得被落点旁的车身推开
      const p = G.W.push(nx, nz, 0.36); nx += p[0]; nz += p[1];
      for (const c of G.dynCircles) { const ex = nx - c.x, ez = nz - c.z, dd = Math.hypot(ex, ez), m = 0.36 + c.r; if (dd < m && dd > 1e-4) { nx += ex / dd * (m - dd); nz += ez / dd * (m - dd); } }
    }
    e.hyaw += G.angDiff(e.hyaw, Math.atan2(dx, dz)) * Math.min(1, dt * 10); e.hx = nx; e.hz = nz; e.walkT += dt * 9; return false;
  }

  let sayCool = 0;
  G.actTick = function (dt) {
    const Me = G.Me, S = G.S;
    // #187：邀请要留得住。你在附近（步行 16 m / 开车 20 m 内）时一直续着，离开后至少还留 20 秒；nearT 让露营者先别开走（game.js）
    { const P = Me.mode === 'drive' ? G.Car : Me, R = Me.mode === 'drive' ? 20 : 16;
      for (const e of G.Guests.list) { e.inviteCool = Math.max(0, (e.inviteCool || 0) - dt); e.invHold = Math.max(0, (e.invHold || 0) - dt);
        if (e.invite && e.st === 'parked' && e.cx != null && Math.hypot(P.x - e.cx, P.z - e.cz) < R) { e.invHold = Math.max(e.invHold, 20); e.nearT = 1; } } }
    // 邀请：步行到 16 m 内说一句，开车进 20 m 喊你停车过来
    sayCool -= dt;
    if (!G.Act && sayCool <= 0) for (const e of G.Guests.list) {
      if (!e.invite || e.st !== 'parked' || e.cx == null || e.inviteCool > 0) continue;
      const P = Me.mode === 'drive' ? G.Car : Me, d = Math.hypot(P.x - e.cx, P.z - e.cz);
      // #187：步行时只在底部确实挂着这位露营者的 E 提示时才开口，免得「来呀，一起」却没有 E 可按；气泡多停一会儿，隔 9 秒再招呼一次
      if (Me.mode === 'drive' ? d < 20 && !e.calledCar : d < 16 && (G.UI.prompts || []).some(p => p.inv === e)) { if (Me.mode === 'drive') e.calledCar = 1; sayCool = Me.mode === 'drive' ? 15 : 9; e.wave = 3.6;
        G.UI.sayAt(() => [e.cx, (e.cyy || 0) + 1.75, e.cz], Me.mode === 'drive' ? tt('停好车过来呀', 'Park and come over!') : tt('来呀，一起', 'Come join me'), 3.6); break; }
    }
    const A = G.Act; if (!A) return;
    const e = A.e; A.t += dt;
    // v0.12.2：切到后台再回来时营地会追帧，这位露营者可能已经走了、车位换了新来的人（arrive 会清掉 e.act）：这一场就此收掉，不和新来的人接着演、也不记到他头上
    if (e.st !== 'parked' || e.act !== A) { G.Act = null; if (e.act === A) e.act = null; if (Me.sitAt && Me.sitAt.act) Me.stand(); return; }
    if (A.ph === 'gather') {
      A.gt += dt; const there = walkTo(e, A.gm.x, A.gm.z, dt);
      if (there) e.hyaw += G.angDiff(e.hyaw, A.gm.yaw) * Math.min(1, dt * 6);
      else if (A.gt > 25) { e.hx = A.gm.x; e.hz = A.gm.z; }   // 被什么卡住了：直接到位
      A.gArr = there;
      if (!A.placed && !A.generic && (A.nudge = (A.nudge || 0) + dt) > 9) { A.nudge = 0; G.UI.sayAt(() => [e.hx, (e.cyy || 0) + 1.75, e.hz], tt('这边，发光的地方', 'Over here, at the glowing spot'), 2.6); }   // v0.9（#203）：人没过来就再招呼一声
      if (!A.placed && rnd() < dt * 12) { const a = rnd() * 6.28; G.P.spawn({ x: A.pm.x + Math.cos(a) * 0.55, y: G.W.h(A.pm.x, A.pm.z) + 0.05, z: A.pm.z + Math.sin(a) * 0.55, vy: 0.25, life: 0.9, s0: 0.1, s1: 0.04, col: [1, 0.75, 0.4], a: 0.8, add: true }); }
      const P = Me.mode === 'drive' ? G.Car : Me;
      if (Me.mode === 'drive' || Math.hypot(P.x - e.hx, P.z - e.hz) > 40 || !G.W.inCamp(P.x, P.z)) { G.actCancel(); return; }
      if (A.placed && there) { A.ph = 'do'; A.t = 0; A.said = {}; }
      A.gpose = pose(STAND); A.ppose = null; A.props = [];
    } else if (A.ph === 'do') {
      e.hx += (A.gm.x - e.hx) * Math.min(1, dt * 8); e.hz += (A.gm.z - e.hz) * Math.min(1, dt * 8); e.hyaw += G.angDiff(e.hyaw, A.gm.yaw) * Math.min(1, dt * 6);
      if (A.tea) { teaBeats(A, A.t); if (!A.noted && A.t >= POUR) { A.noted = true; A.note = G.teaNote(e, A); } }
      else beats(A, A.t);
      if (!A.tea && !A.noted && A.t >= 3) { A.noted = true; G.meetNote(e, { r: A.r, c: A.c }); if (A.kind === 'fire' || A.kind === 'cups') G.rvAct('coffee'); }   // 煮咖啡的水从车上接（#186）
      if (A.t >= A.dur) { A.ph = 'wrap'; A.t = 0; }
    } else if (A.ph === 'wrap') {
      if (A.t < dt * 1.5) {
        if (Me.sitAt && Me.sitAt.act) Me.stand();
        e.wave = 2.4;
        if (A.tea) { if (A.logged) G.UI.toastMerge('log', tt('记进路书 · ', 'In the logbook · '), G.say('tea', A.note), tt('', ' '));
          if (A.noted && !S.teaPhoto && !G.snapReq) { S.teaPhoto = S.day; G.snapDuo = { ax: Me.x, az: Me.z, bx: e.hx, bz: e.hz }; G.takePhoto('phTea', A.note); } }
        else { G.UI.toastMerge('log', tt('记进路书 · ', 'In the logbook · '), G.say('why', e.story), tt('', ' '));   // #187：同时的几条并成一条
        const mr = S.metRules = S.metRules || {}, rid = G.RULES[A.r].id + (G.RULES[A.r].one || '');
        if (!mr[rid] && !G.snapReq) { mr[rid] = S.day; G.snapDuo = { ax: Me.x, az: Me.z, bx: e.hx, bz: e.hz }; G.takePhoto('phMeet', e.story); } }
      }
      A.props = []; A.gpose = A.t < 1.6 ? pose(STAND, waveP(A.t)) : pose(STAND); A.ppose = null;
      if (A.t > 2.5) { A.ph = 'home'; A.t = 0; e.wBest = null; }
    } else if (A.ph === 'home') {
      A.props = []; A.gpose = null; A.ppose = null;
      const cp = G.Guests.charPos(e); if (walkTo(e, cp[0], cp[1], dt) || A.t > 40) { e.act = null; G.Act = null; if (A.noted && !A.tea) e.invite = null; }
    }
  };

  // 提示：邀请（16 m 内按 E，和露营者开口招呼的距离一致；4.5 m 外排在别的就近互动后面，#187）和落点（2 m 内按 E）
  G.actPrompts = function (cand) {
    const Me = G.Me, A = G.Act;
    if (A) { if (A.ph === 'gather' && !A.placed) { const d = Math.hypot(A.pm.x - Me.x, A.pm.z - Me.z); if (d < 2) cand.push([d - 3, { k: 'E', t: A.take, s: tt('就位', 'Here'), fn: () => G.actTake() }]);
      // v0.9（#203）：还没走到落点时，提示栏写明往哪走（屏幕边另有「走到这儿」箭头标签，ui.js）
      else { const tip = tt('走到发光处 · ', 'Walk to the glowing spot · ') + A.take; cand.push([0.6 + d * 0.01, { k: 'E', t: tip + tt('（还有 ', ' (') + Math.round(d) + tt(' 米）', ' m)'), s: tt('去那', 'Go'), hint: 1, go: 1, fn: () => G.UI.toast(tt('发光的地方就是位置，屏幕边的箭头指着它。走到了', 'The glowing spot is the place; the arrow at the screen edge points to it. Once there, ') + kb(tt('再按 E。', 'press E again.'), tt('再点一次这个按钮。', 'tap this button again.'))) }]); } } return; }
    for (const e of G.Guests.list) {
      if (e.friend) continue;   // #236：好友车主托管中，不能一起喝茶、不能对话
      // 车友正邀请你一起做技能卡上的事时，先让那件事（E 只有一个），喝茶等做完再说
      if (G.teaOk(e) && !(e.invite && !(e.inviteCool > 0))) { const tp = G.teaSpot(e), d = Math.hypot(tp[0] - Me.x, tp[1] - Me.z); if (d < 2.3) cand.push([d - 1.5, { k: 'E', t: tt('和 ' + G.nm(e.g.name) + ' 坐下喝杯茶', 'Sit down for tea with ' + G.nm(e.g.name)), s: tt('喝茶', 'Tea'), fn: () => G.teaStart(e) }]); }
      if (!e.invite || e.st !== 'parked' || e.cx == null || e.inviteCool > 0) continue;
      if (G.RULES[e.invite.r].id === 'A4' && e.invite.c === 4 && !(G.W.inCamp(G.Car.x, G.Car.z) && Math.abs(G.Car.v) < 0.4)) continue;
      const d = Math.hypot(e.cx - Me.x, e.cz - Me.z); if (d < 16) cand.push([d < 4.5 ? d - 1.2 : 3.3 + d * 0.01, { k: 'E', t: verb({ e, r: e.invite.r, c: e.invite.c }), s: tt('一起', 'Join'), inv: e, fn: () => G.actStart(e) }]);
    }
  };

  // 画露营者（演出中）和道具；Guests.draw 发现 e.act 就交给这里
  G.actDrawGuest = function (e, ch, night) {
    const A = e.act, walking = A.ph === 'gather' && !A.gArr || A.ph === 'home';
    const fy = G.W.h(e.hx, e.hz); let p;
    if (walking) { const w = Math.sin(e.walkT); p = { legL: w * 0.6, legR: -w * 0.6, bob: Math.abs(Math.cos(e.walkT)) * 0.03, handL: [0.31, 0.36, w * 0.18], handR: [-0.31, 0.36, -w * 0.18] }; }
    else p = A.gpose || pose(STAND);
    const h = walking ? 0 : (p.h != null ? p.h : A.ph === 'do' ? A.gm.h : 0);
    const base = M.chain(M.trans(e.hx, fy + h, e.hz), M.rotY(e.hyaw)); e.baseM = base;
    G.drawChar(ch, base, p, night * 0.15); e.cx = e.hx; e.cz = e.hz; e.cyy = fy;
    if (A.ph === 'do') for (const q of A.props) {
      let at = q.p; if (q.hand) { const m = q.hand === 'you' ? G.Me.baseM : base, hp = (q.hand === 'you' ? A.ppose : A.gpose) || {}; if (!m) continue; const hr = hp.handR || [-0.2, 0.5, 0.3]; at = M.tp(m, hr[0], hr[1] + 0.04, hr[2] + 0.04); }
      if (q.parts) { const m0 = M.chain(M.trans(at[0], at[1], at[2]), M.rotY(q.yaw || 0), M.rotX(q.rx || 0)); for (const pt of q.parts) G.R.draw(G.MD.unit, M.chain(m0, M.trans(pt.o[0], pt.o[1], pt.o[2]), M.scale(pt.s[0], pt.s[1], pt.s[2])), { tint: pt.c }); continue; }
      G.R.draw(G.MD.unit, M.chain(M.trans(at[0], at[1], at[2]), M.rotY(q.yaw || 0), M.scale(q.s[0], q.s[1], q.s[2])), { tint: q.c });
    }
  };
  G.actPlayerPose = () => { const A = G.Act; return A && A.ph === 'do' && G.Me.sitAt && G.Me.sitAt.act ? A.ppose : A && A.ph === 'gather' && G.Me.sitAt && G.Me.sitAt.act ? (A.pm.h > 0.1 ? null : STAND) : null; };
})();
