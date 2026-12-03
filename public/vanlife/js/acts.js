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

  G.Act = null;
  G.actStart = function (e) {
    if (G.Act || !e.invite || e.st !== 'parked') return false;
    const A = G.Act = plan(e, e.invite); e.act = A; e.hx = e.cx; e.hz = e.cz; e.hyaw = e.cy || 0; e.walkT = 0;
    const lines = { van: tt('来，过来看看', 'Come have a look'), fire: tt('走，去火塘', 'To the fire pit'), sky: tt('这儿没树挡着', 'No trees in the way here'), cups: tt('壶里还有', 'There’s more in the pot') };
    G.UI.sayAt(() => [e.hx, (e.cyy || 0) + 1.75, e.hz], lines[A.kind], 1.8); G.A.play('pop');
    if (A.generic) G.Me.sit(A.pm), A.placed = true;
    return true;
  };
  G.actTake = function () { const A = G.Act; if (!A || A.placed) return; G.Me.sit(A.pm); A.placed = true; G.A.play('step'); };
  G.actCancel = function (soft) {
    const A = G.Act; if (!A || A.ph === 'home') return;
    if (!A.noted) { A.e.inviteCool = 20; G.UI.sayAt(() => [A.e.hx, (A.e.cyy || 0) + 1.75, A.e.hz], tt('下次吧', 'Another time'), 1.6); }
    A.ph = 'home'; A.props = []; A.e.gpose = null; A.e.wBest = null;
    if (G.Me.sitAt && G.Me.sitAt.act && !soft) { A.ph = 'home'; G.Me.stand(); }
  };
  // 玩家起身：do 的前 3 秒算没开始，回到 gather 等；之后起身就提前收尾
  G.actOnStand = function () {
    const A = G.Act; if (!A || A.ph === 'home' || A.ph === 'wrap') return;
    if (A.ph === 'do' && A.noted) { A.ph = 'wrap'; A.t = 0; return; }
    if (A.generic) { G.actCancel(true); return; }
    A.ph = 'gather'; A.t = 0; A.placed = false; A.props = [];
  };

  const say = (A, key, who, text, sec) => { if (A.said[key]) return; A.said[key] = 1;
    if (who === 'you') G.UI.say('driver', text, sec || 1.8); else G.UI.sayAt(() => [A.e.hx, (A.e.cyy || 0) + 1.75, A.e.hz], text, sec || 1.8); };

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
    for (const e of G.Guests.list) e.inviteCool = Math.max(0, (e.inviteCool || 0) - dt);
    // 邀请：步行到 16 m 内说一句，开车进 20 m 喊你停车过来
    sayCool -= dt;
    if (!G.Act && sayCool <= 0) for (const e of G.Guests.list) {
      if (!e.invite || e.st !== 'parked' || e.cx == null || e.inviteCool > 0) continue;
      const P = Me.mode === 'drive' ? G.Car : Me, d = Math.hypot(P.x - e.cx, P.z - e.cz);
      if (Me.mode === 'drive' ? d < 20 && !e.calledCar : d < 16) { if (Me.mode === 'drive') e.calledCar = 1; sayCool = 15; e.wave = 2.2;
        G.UI.sayAt(() => [e.cx, (e.cyy || 0) + 1.75, e.cz], Me.mode === 'drive' ? tt('停好车过来呀', 'Park and come over!') : tt('来呀，一起', 'Come join me'), 2); break; }
    }
    const A = G.Act; if (!A) return;
    const e = A.e; A.t += dt;
    if (e.st !== 'parked') { G.Act = null; e.act = null; return; }
    if (A.ph === 'gather') {
      A.gt += dt; const there = walkTo(e, A.gm.x, A.gm.z, dt);
      if (there) e.hyaw += G.angDiff(e.hyaw, A.gm.yaw) * Math.min(1, dt * 6);
      else if (A.gt > 25) { e.hx = A.gm.x; e.hz = A.gm.z; }   // 被什么卡住了：直接到位
      A.gArr = there;
      if (!A.placed && rnd() < dt * 12) { const a = rnd() * 6.28; G.P.spawn({ x: A.pm.x + Math.cos(a) * 0.55, y: G.W.h(A.pm.x, A.pm.z) + 0.05, z: A.pm.z + Math.sin(a) * 0.55, vy: 0.25, life: 0.9, s0: 0.1, s1: 0.04, col: [1, 0.75, 0.4], a: 0.8, add: true }); }
      const P = Me.mode === 'drive' ? G.Car : Me;
      if (Me.mode === 'drive' || Math.hypot(P.x - e.hx, P.z - e.hz) > 40 || !G.W.inCamp(P.x, P.z)) { G.actCancel(); return; }
      if (A.placed && there) { A.ph = 'do'; A.t = 0; A.said = {}; }
      A.gpose = pose(STAND); A.ppose = null; A.props = [];
    } else if (A.ph === 'do') {
      e.hx += (A.gm.x - e.hx) * Math.min(1, dt * 8); e.hz += (A.gm.z - e.hz) * Math.min(1, dt * 8); e.hyaw += G.angDiff(e.hyaw, A.gm.yaw) * Math.min(1, dt * 6);
      beats(A, A.t);
      if (!A.noted && A.t >= 3) { A.noted = true; G.meetNote(e, { r: A.r, c: A.c }); if (A.kind === 'fire' || A.kind === 'cups') G.rvAct('coffee'); }   // 煮咖啡的水从车上接（#186）
      if (A.t >= A.dur) { A.ph = 'wrap'; A.t = 0; }
    } else if (A.ph === 'wrap') {
      if (A.t < dt * 1.5) {
        if (Me.sitAt && Me.sitAt.act) Me.stand();
        e.wave = 2.4; G.UI.toast(tt('记进路书 · ', 'In the logbook · ') + G.say('why', e.story), 'story');
        const mr = S.metRules = S.metRules || {}, rid = G.RULES[A.r].id + (G.RULES[A.r].one || '');
        if (!mr[rid] && !G.snapReq) { mr[rid] = S.day; G.snapDuo = { ax: Me.x, az: Me.z, bx: e.hx, bz: e.hz }; G.takePhoto('phMeet', e.story); }
      }
      A.props = []; A.gpose = A.t < 1.6 ? pose(STAND, waveP(A.t)) : pose(STAND); A.ppose = null;
      if (A.t > 2.5) { A.ph = 'home'; A.t = 0; e.wBest = null; }
    } else if (A.ph === 'home') {
      A.props = []; A.gpose = null; A.ppose = null;
      const cp = G.Guests.charPos(e); if (walkTo(e, cp[0], cp[1], dt) || A.t > 40) { e.act = null; G.Act = null; if (A.noted) e.invite = null; }
    }
  };

  // 提示：邀请（4.5 m 内按 E）和落点（2 m 内按 E）
  G.actPrompts = function (cand) {
    const Me = G.Me, A = G.Act;
    if (A) { if (A.ph === 'gather' && !A.placed) { const d = Math.hypot(A.pm.x - Me.x, A.pm.z - Me.z); if (d < 2) cand.push([d - 3, { k: 'E', t: A.take, s: tt('就位', 'Here'), fn: () => G.actTake() }]); } return; }
    for (const e of G.Guests.list) {
      if (!e.invite || e.st !== 'parked' || e.cx == null || e.inviteCool > 0) continue;
      if (G.RULES[e.invite.r].id === 'A4' && e.invite.c === 4 && !(G.W.inCamp(G.Car.x, G.Car.z) && Math.abs(G.Car.v) < 0.4)) continue;
      const d = Math.hypot(e.cx - Me.x, e.cz - Me.z); if (d < 4.5) cand.push([d - 1.2, { k: 'E', t: verb({ e, r: e.invite.r, c: e.invite.c }), s: tt('一起', 'Join'), fn: () => G.actStart(e) }]);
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
      G.R.draw(G.MD.unit, M.chain(M.trans(at[0], at[1], at[2]), M.rotY(q.yaw || 0), M.scale(q.s[0], q.s[1], q.s[2])), { tint: q.c });
    }
  };
  G.actPlayerPose = () => { const A = G.Act; return A && A.ph === 'do' && G.Me.sitAt && G.Me.sitAt.act ? A.ppose : A && A.ph === 'gather' && G.Me.sitAt && G.Me.sitAt.act ? (A.pm.h > 0.1 ? null : STAND) : null; };
})();
