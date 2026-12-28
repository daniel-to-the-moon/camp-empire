/* Vanilo · 搭车与拼车（#178 PR-B）
   方向 a：步行时朝开着的观光车招手（F），它靠边打双闪等你；走到副驾门边按 E 坐上去，去景点再回营地。免费，不改任何收入。
   方向 b：停着的露营者走到路边举手，想搭你的车去景点；把车停到 9 m 内停稳 1 秒就算答应，开走就是婉拒。
           到景点停稳后付一次拼车费，逛 30 秒再问回程，回营地再付一次。
   拼车费：8 金起步 + 每 10 m 加 1 金，单程封顶 30 金，到达才付，直接加金币（不进铁皮罐）。
   R：走远了随时搭便车回到自己车门边，免费、不限次。自己的车从不被挪动。
   状态都只在内存里：存档时观光中的车按停着存（game.js store），搭车与拼车不进存档，离线不产生车费。 */
'use strict';
(function () {
  const M = G.M, clamp = G.clamp, lerp = G.lerp, rnd = Math.random;
  const SEAT = [-0.45, 0.58, 0.85], DOOR = [-1.9, 0.6];   // 副驾座位 = 驾驶座 x 取反（滑门一侧）；DOOR 是副驾门外的站位（车身坐标 x, z）
  const loc = (v, lx, lz) => { const c = Math.cos(v.yaw), s = Math.sin(v.yaw); return [v.x + lx * c + lz * s, v.z - lx * s + lz * c]; };
  const toLoc = (v, x, z) => { const dx = x - v.x, dz = z - v.z, c = Math.cos(v.yaw), s = Math.sin(v.yaw); return [dx * c - dz * s, dx * s + dz * c]; };
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const sight = (id) => G.SIGHTS[id] ? G.SIGHTS[id].name() : '';
  const SIT = { legL: -1.42, legR: -1.42, handL: [0.2, 0.62, 0.3], handR: [-0.2, 0.62, 0.3] };
  const FARE = { base: 8, per: 10, cap: 30 }, REACH = 9;   // REACH：车停到露营者多少米内算答应拼车（v0.9 #203：8 → 9）
  /* 闲聊：上车、过半、到达各一句。按露营者的第一张技能卡说（两个方向都说得通），没有卡片台词时用通用句；通用的过半句带名字 */
  const LINES = {
    coffee: [(s) => tt('我带了一小袋豆子，到' + s + '煮给你喝', 'I brought a small bag of beans. I’ll brew you some at ' + s), () => tt('闻到了吗？早上现磨的', 'Smell that? Ground fresh this morning'), (s) => tt(s + '到了，水烧开就能冲一杯', 'Here’s ' + s + '. A cup as soon as the water boils')],
    sunrise: [(s) => tt('我每天比太阳起得早，' + s + '的光最好看', 'I’m up before the sun every day. The light at ' + s + ' is the best'), () => tt('明早日出坡见？我叫你', 'Sunrise Hill tomorrow morning? I’ll wake you'), (s) => tt(s + '到了，朝东站一会儿', 'Here’s ' + s + '. Stand facing east for a moment')],
    stars: [(s) => tt('白天去' + s + '，夜里回营地看星', s + ' by day, stars back at camp by night'), () => tt('昨晚北斗的勺柄正指着这条路', 'Last night the Dipper’s handle pointed right down this road'), (s) => tt(s + '到了，天黑后这儿星星更多', 'Here’s ' + s + '. Even more stars out here after dark')],
    fixer: [() => tt('出发前我看了一眼轮胎，气压正好', 'I checked the tires before we left. Pressure is just right'), () => tt('听这悬挂，一点异响都没有', 'Listen to that suspension: not a single rattle'), (s) => tt(s + '到了，回头帮你看看挂点', 'Here’s ' + s + '. I’ll look at your mounting points later')],
    carfan: [() => tt('这款车我认得，老底盘，耐跑', 'I know this model: old chassis, runs forever'), () => tt('这条路上我数过十一种房车', 'I’ve counted eleven kinds of campers on this road'), (s) => tt(s + '到了，给两台车合个影吧', 'Here’s ' + s + '. These two vans deserve a photo together')]
  };
  const GEN = {
    a: [(s) => tt('系好安全带，去' + s, 'Buckle up, we’re off to ' + s), (s, n) => tt('我是 ' + n + '，这条路我熟', 'I’m ' + n + '. I know this road well'), (s) => tt(s + '到了，慢慢逛，走之前我按喇叭', 'Here’s ' + s + '. Take your time, I’ll honk before we leave')],
    b: [(s, n) => tt('谢啦，我是 ' + n + '，去' + s, 'Thanks! I’m ' + n + ', heading to ' + s), (s, n) => tt(n + ' 坐你的车真稳', n + ' here: your van rides so smoothly'), () => tt('到啦，车费放你杯架上了', 'Here we are. I left the fare in your cup holder')]
  };
  const line = (e, dir, i, id) => { const n = G.nm(e.g.name), s = sight(id), c = LINES[e.g.cards && e.g.cards[0]]; return (i === 1 || !c || (dir === 'b' && i === 2) ? GEN[dir][i] : c[i])(s, n); };
  // 路书：只存名字、景点、方向、车费，显示时按当前语言拼
  G.MSG.ride = (p) => { const n = G.nm(p.n), s = sight(p.s);
    if (p.d === 'b') return p.w === 2 ? tt(`把 ${n} 从${s}捎回了营地，收了 ${p.f} 金车费。`, `Drove ${n} back to camp from ${s} and got ${p.f} gold for the fare.`) : tt(`捎 ${n} 去了${s}，收了 ${p.f} 金车费。`, `Gave ${n} a lift to ${s} and got ${p.f} gold for the fare.`);
    return p.w === 1 ? tt(`搭 ${n} 的车去了${s}。`, `Hitched a ride to ${s} in ${n}’s van.`) : p.w === 2 ? tt(`搭 ${n} 的车从${s}回了营地。`, `Hitched a ride back to camp from ${s} in ${n}’s van.`) : tt(`搭 ${n} 的车去了${s}，又被送回营地。`, `Hitched a ride to ${s} in ${n}’s van and was dropped back at camp.`); };
  const routeLen = (ax, az, bx, bz) => { const r = G.W.route(ax, az, bx, bz), st = Math.hypot(bx - ax, bz - az); if (!r) return st; let s = 0; for (let i = 1; i < r.length; i++) s += Math.hypot(r[i][0] - r[i - 1][0], r[i][1] - r[i - 1][1]); return Math.max(s, st); };
  // 露营者步行（方向 b）：朝目标走，绕开建筑、来访车和你的车；3 秒没走近就直接到位（同 acts.js 的做法）
  function walk(e, tx, tz, dt, sp) {
    const dx = tx - e.hx, dz = tz - e.hz, d = Math.hypot(dx, dz); if (d < 0.1) { e.wBest = null; return true; }
    if (e.wBest == null || d < e.wBest - 0.5) { e.wBest = d; e.wT = 0; } else if ((e.wT += dt) > 3) { e.hx = tx; e.hz = tz; e.wBest = null; return true; }
    const st = Math.min(d, (sp || 3) * dt); let nx = e.hx + dx / d * st, nz = e.hz + dz / d * st;
    if (d > 1.2) {
      const p = G.W.push(nx, nz, 0.36); nx += p[0]; nz += p[1];
      const C = G.Car, c = Math.cos(C.yaw), s = Math.sin(C.yaw);
      for (const q of G.dynCircles.concat([-1.75, 0, 1.75].map(o => ({ x: C.x + s * o, z: C.z + c * o, r: 1.05 })))) { const ex = nx - q.x, ez = nz - q.z, dd = Math.hypot(ex, ez), m = 0.36 + q.r; if (dd < m && dd > 1e-4) { nx += ex / dd * (m - dd); nz += ez / dd * (m - dd); } }
    }
    e.hyaw += G.angDiff(e.hyaw, Math.atan2(dx, dz)) * Math.min(1, dt * 10); e.hx = nx; e.hz = nz; e.walkT += dt * 9; e.moving = true; return false;
  }
  // 走到你车的副驾门：人在驾驶侧时先绕过车头或车尾，不穿车身
  function doorTarget(e) {
    const C = G.Car, l = toLoc(C, e.hx, e.hz), ze = l[1] >= 0 ? 3.7 : -3.7;
    if (l[0] > 0 && Math.abs(l[1]) < 3.5) return loc(C, 1.9, ze);
    if (l[0] > -1.6 && Math.abs(l[1]) >= 3.3) return loc(C, -1.9, ze);
    return loc(C, DOOR[0], DOOR[1]);
  }
  const R = G.Ride = {
    on: null,      // 我正坐在谁的副驾上（Guests.list 里的 e）
    a: null,       // 方向 a 这一趟：{ e, s 景点, w 0 往返 / 1 只去 / 2 只回, off 在景点下了车, wait, said }
    b: null,       // 方向 b 这一趟：{ e, s, ph, leg 1 去 / 2 回, len, ... }，同时挂在 e.rb 上
    cool: 0, askT: 10, lift: null, hop: null, still: 0, q: [],
    auto: !G.SANDBOX || /[?&]carpool=1/.test(location.search),   // 沙盒里露营者不会自己来问（免得打断复现），用 Vanilo.carpool() 或地址栏加 carpool=1
    FARE,
    fare(len) { return Math.min(FARE.cap, FARE.base + Math.floor(len / FARE.per)); },
    busy(e) { return !!e.rb || this.on === e; },
    after(sec, fn) { this.q.push([sec, fn]); },
    sayVan(e, text, sec) { G.UI.sayAt(() => [e.x, G.W.h(e.x, e.z) + 2.6, e.z], text, sec || 2.2, true); },
    sayNpc(e, text, sec) { G.UI.sayAt(() => e.rb && e.baseM ? M.tp(e.baseM, 0, e.rb.ph === 'in' ? 1.5 : 1.75, 0) : [e.hx, G.W.h(e.hx, e.hz) + 1.75, e.hz], text, sec || 2.2, true); },

    /* ---------- 方向 a：我搭露营者的车 ---------- */
    hailTarget() {
      const Me = G.Me; if (Me.mode !== 'walk') return null; let best = null, bd = 18;
      for (const e of G.Guests.list) { if (!e.g || e.hold || e.friend || !(e.st === 'touring' || e.st === 'returning' || e.st === 'leaving' || e.st === 'arriving')) continue; const d = Math.hypot(e.x - Me.x, e.z - Me.z); if (d < bd) { bd = d; best = e; } }
      return best;
    },
    // 招手时调用（drive.js doWave）：返回 1 = 有车为你靠边，2 = 有车回了话但不载，0 = 附近没有开着的车
    hail(names) {
      const e = this.hailTarget(); if (!e) return 0;
      if (e.st === 'leaving') { this.sayVan(e, tt('我要赶路啦，下次见', 'I’ve got to hit the road. Next time!')); return 2; }
      if (e.st === 'arriving') { this.sayVan(e, tt('我先去停车，一会儿见', 'Let me park first. See you in a bit')); return 2; }
      this.pull(e, 15); e.greeted = true; if (names) names.push(G.nm(e.g.name));
      this.sayVan(e, tt('上来吧，前面停', 'Hop in, I’ll pull over just ahead')); G.A.play('pop'); return 1;
    },
    // 靠边：沿路再往前 4.5 m，朝右（路肩一侧，也是副驾一侧）挪出去最多 1.3 m；不安全就原地停。正在倒车出车位时也原地停
    pull(e, sec) {
      const W = G.W, P = e.path, h = { ph: 'wait', t: sec, pi: e.pi, yaw: e.yaw, stuck: 0 };
      let rem = 4.5, x = e.x, z = e.z, i = e.pi + 1, ux = 0, uz = 0;
      if (!(P[e.pi] && P[e.pi][2] === 1)) for (; i < P.length; i++) { const q = P[i]; if (q[2] === 1) break; const dx = q[0] - x, dz = q[1] - z, d = Math.hypot(dx, dz); if (d < 1e-3) continue; ux = dx / d; uz = dz / d; if (d >= rem) { x += ux * rem; z += uz * rem; rem = 0; break; } rem -= d; x = q[0]; z = q[1]; }
      if (rem === 0) for (const k of [1.3, 0.7, 0]) { const tx = x - uz * k, tz = z + ux * k, p = W.push(tx, tz, 1.3); if (!p[0] && !p[1] && W.surface0(tx, tz).type !== 'water') { Object.assign(h, { ph: 'pull', tx, tz, pi: i - 1, yaw: Math.atan2(ux, uz) }); break; } }
      e.hold = h;
    },
    // Guests.update 里每帧调用：返回 true 表示这辆车这一帧由「靠边等人」接管
    holdTick(e, dt) {
      const h = e.hold; if (!h) return false;
      e.brake = true; e.rev = false;
      if (h.ph === 'pull') {
        const dx = h.tx - e.x, dz = h.tz - e.z, d = Math.hypot(dx, dz), st = Math.min(d, 3.2 * dt);
        if (d < 0.05 || h.stuck > 1) { h.ph = 'wait'; e.pi = Math.max(e.pi, h.pi); }
        else {
          const nx = e.x + dx / d * st, nz = e.z + dz / d * st;
          if (G.Guests.blocked(e, nx, nz)) { h.stuck += dt; e.v = 0; }
          else { e.x = nx; e.z = nz; e.v = 3.2; e.spin += st / G.VAN.R; e.yaw += G.angDiff(e.yaw, Math.atan2(dx, dz)) * Math.min(1, dt * 5); }
          return true;
        }
      }
      e.v = 0; e.yaw += G.angDiff(e.yaw, h.yaw) * Math.min(1, dt * 3); h.t -= dt;
      // v0.9（#203）：等够了还没人上车：说一声再慢慢开走（goT 期间不被站在旁边的人拦住），不再一直停着
      if (h.t <= 0) { e.hold = null; if (this.on !== e && G.Me.mode === 'walk' && Math.hypot(e.x - G.Me.x, e.z - G.Me.z) < 14) { e.goT = 6; this.sayVan(e, tt('我先走啦，下次再捎你', 'I’ll head off, then. Next time!'), 2.4); } return false; }
      return true;
    },
    canBoard(e) { return !!(e.g && e.tour && (e.st === 'sight' || (e.hold && e.hold.ph === 'wait' && (e.st === 'touring' || e.st === 'returning')))); },
    board(e) {
      const Me = G.Me; if (Me.mode !== 'walk' || this.on || !this.canBoard(e)) return false;
      this.hop = { t: 0, from: [Me.x, Me.y, Me.z] };
      Me.mode = 'ride'; Me.sitAt = null; Me.emo = null; Me.vel = 0; Me.sp = 0; Me.tr = null; Me.hopPose = null; Me.wave = 0;
      this.on = e; this.still = 0;
      if (!this.a || this.a.e !== e) this.a = { e, s: e.tour.id, w: e.st === 'touring' ? 0 : 2, at: e.st === 'sight' ? 1 : 0, wait: 0, said: {} };
      const a = this.a; a.off = false;
      if (e.hold) e.hold.t = Math.min(e.hold.t, 0.8);
      G.Cam.off = 0; G.A.play('doorShut'); this.sync();
      const n = G.nm(e.g.name);
      G.UI.toast(kb(tt('坐上了 ' + n + ' 的副驾。V 换副驾视角，拖动画面可以左右看。', 'You are riding shotgun with ' + n + '. V switches to the passenger view; drag to look around.'), tt('坐上了 ' + n + ' 的副驾。点「视角」换副驾视角，拖动画面可以左右看。', 'You are riding shotgun with ' + n + '. Tap “View” for the passenger view; drag to look around.')));
      if (e.st === 'touring') this.after(0.9, () => { if (this.on === e) this.sayVan(e, line(e, 'a', 0, a.s), 2.6); });
      else this.after(0.9, () => { if (this.on === e) this.sayVan(e, tt('坐稳，回营地', 'Hold on, back to camp we go')); });
      G.UI.dirty = true; return true;
    },
    exit(force) {
      const e = this.on, Me = G.Me, W = G.W; if (!e) return false;
      if (!force && Math.abs(e.v) > 0.1) { G.UI.toast(tt('等车停稳了再下。', 'Wait for the van to stop before getting out.')); return false; }
      let out = null;
      for (const sd of [-1, 1]) { const o = loc(e, sd * 1.9, DOOR[1]), p = W.push(o[0], o[1], 0.4); if (Math.hypot(p[0], p[1]) < 0.3 && W.WATER - W.h(o[0], o[1]) < 0.2) { out = [o[0] + p[0], o[1] + p[1]]; break; } }
      if (!out) { if (!force) { G.UI.toast(tt('这一侧下不了车，等车挪一挪。', 'No room to get out here. Wait for the van to move.')); return false; } out = loc(e, DOOR[0], DOOR[1]); }
      this.on = null; this.hop = null; Me.mode = 'walk'; Me.sitAt = null; Me.vel = 0; Me.sp = 0; Me.x = out[0]; Me.z = out[1]; Me.y = Me.groundY(Me.x, Me.z); Me.yaw = Math.atan2(out[0] - e.x, out[1] - e.z);
      if (G.Cam.mode !== 1) G.Cam.yaw = Me.yaw; G.Cam.snap = true; G.A.play('doorShut');
      const a = this.a;
      if (a && a.e === e) {
        if (e.st === 'sight') { a.off = true; G.UI.toast(kb(tt(G.nm(e.g.name) + ' 走之前会按喇叭。回到副驾门边按 E 一起回去；K 看我的车在哪。', G.nm(e.g.name) + ' will honk before leaving. Press E by the passenger door to ride back; K shows where my van is.'), tt(G.nm(e.g.name) + ' 走之前会按喇叭。回到副驾门边点「搭车」一起回去；点「钥匙找车」看我的车在哪。', G.nm(e.g.name) + ' will honk before leaving. Tap “Ride” by the passenger door to ride back; tap “Find van” to see where my van is.'))); }
        else this.a = null;
      }
      G.UI.dirty = true; return true;
    },
    sync() { const e = this.on, Me = G.Me, p = loc(e, SEAT[0], SEAT[2]); Me.x = p[0]; Me.z = p[1]; Me.y = G.W.h(e.x, e.z); Me.yaw = e.yaw; Me.sp = 0; },
    noteA(a, w) { const p = { n: a.e.g.name, s: a.s, d: 'a', w }; G.note('ride', 'ride', p); G.UI.toast(tt('记进路书 · ', 'In the logbook · ') + G.say('ride', p), 'story', true); G.A.play('chime'); },
    // 坐在副驾上的我：由 Guests.draw 在画完那辆车之后画，用的是当帧的车身矩阵
    drawRider(body, night) {
      const Me = G.Me, h = this.hop, e = this.on; let base = M.chain(body, M.trans(SEAT[0], SEAT[1], SEAT[2])), legs = -1.42;
      if (h && h.t < 0.3) { const k = h.t / 0.3, kk = k * k * (3 - 2 * k), s = M.tp(body, SEAT[0], SEAT[1], SEAT[2]); base = M.chain(M.trans(lerp(h.from[0], s[0], kk), lerp(h.from[1], s[1], kk) + Math.sin(kk * Math.PI) * 0.14, lerp(h.from[2], s[2], kk)), M.rotY(e.yaw)); legs *= kk; }
      const pose = { legL: legs, legR: legs, handL: SIT.handL, handR: SIT.handR, headYaw: Math.sin(Me.t * 0.5) * 0.3, headPitch: -0.04, blink: Me.blink > 0, noHead: G.Cam.mode === 1 && !G.snapReq && G.playing };
      Me.baseM = base; G.drawChar(G.MD.chars[0], base, pose, 0.14 + night * 0.3);
    },
    ridePrompts(list) {
      const e = this.on; if (!e) return;
      const out = (t) => list.push({ k: 'E', t, s: tt('下车', 'Out'), fn: () => this.exit() });
      if (e.st === 'sight') out(tt('下车走走', 'Get out and stroll')); else if (e.st === 'parked') out(tt('下车', 'Get out')); else if (this.still > 4) out(tt('就在这儿下车', 'Get out here'));
      list.push({ k: 'V', t: G.Cam.mode === 1 ? tt('跟随视角', 'Follow view') : tt('副驾视角', 'Passenger view'), s: tt('视角', 'View'), fn: () => G.Cam.cycle() });
      list.push({ k: 'K', t: tt('我的车在哪', 'Where’s my van'), s: tt('找车', 'Van'), fn: () => G.Car.fob() });
    },
    walkPrompts(cand, list) {
      const Me = G.Me, W = G.W, C = G.Car; if (this.lift) return;
      for (const e of G.Guests.list) {
        if (!this.canBoard(e)) continue;
        const dp = loc(e, DOOR[0], DOOR[1]), d = Math.hypot(dp[0] - Me.x, dp[1] - Me.z), n = G.nm(e.g.name), s = sight(e.tour.id);
        if (d > 3) {   // v0.9（#203）：人在驾驶侧（或车头车尾）够不着副驾门：提示绕过去，不再什么都不说
          const l = toLoc(e, Me.x, Me.z);
          if (l[0] > -0.6 && l[0] < 4.5 && Math.abs(l[1]) < 5) { const tip = tt(`绕到另一侧上车（${n} 的副驾门在车的右边）`, `Walk round to the other side (${n}’s passenger door is on the right)`); cand.push([0.2, { k: 'E', t: tip, s: tt('绕过去', 'Round'), hint: 1, side: 1, fn: () => G.UI.toast(tip) }]); }
          continue;
        }
        cand.push([d - 3, { k: 'E', t: e.st === 'touring' ? tt(`坐上 ${n} 的副驾（去${s}，再送你回营地）`, `Ride shotgun with ${n} (to ${s}, then back to camp)`) : tt(`坐上 ${n} 的副驾（回营地）`, `Ride shotgun with ${n} (back to camp)`), s: tt('搭车', 'Ride'), fn: () => this.board(e) }]);
      }
      if (G.Away && G.Away.out()) G.Away.walkPrompt(list);   // v0.10 打磨（#218）：房车自己出门了，不说「搭便车回到车边」，换成「去找它」
      else if (this.canLift()) list.push({ k: 'R', t: W.inCamp(C.x, C.z) ? tt('搭便车回营地', 'Hitch a ride back to camp') : tt('搭便车回到车边', 'Hitch a ride back to my van'), fn: () => this.liftStart() });
      else if (this.canLiftHome()) list.push(this.homePrompt());
    },
    /* ---------- R：搭便车回到自己车门边 ---------- */
    canLift() { const Me = G.Me, C = G.Car, W = G.W; return Me.mode === 'walk' && !Me.tr && !this.lift && (!W.inCamp(Me.x, Me.z) || !W.inCamp(C.x, C.z)) && Math.hypot(C.x - Me.x, C.z - Me.z) > 30; },
    liftStart() { if (!this.canLift()) return false; this.lift = { t: 0, done: false }; G.A.play('pop'); return true; },
    // v0.9（#203）：没油停在营地外时，可以把车留在原地，自己搭便车回营地；之后在营地按 R 再搭回车边，上车叫救援
    canLiftHome() { const Me = G.Me, C = G.Car, W = G.W; return G.Gar.stranded() && !G.Gar.tow && !this.lift && !Me.tr && !W.inCamp(C.x, C.z) && !G.Gar.atGarage(C.x, C.z) && (Me.mode === 'drive' ? Math.abs(C.v) < 0.4 : Me.mode === 'walk' && !W.inCamp(Me.x, Me.z)); },
    homePrompt() { return { k: 'R', t: tt('搭便车回营地（车留在这儿）', 'Hitch a ride back to camp (the van stays here)'), s: tt('回营地', 'Camp'), fn: () => this.liftHome() }; },
    liftHome() { if (!this.canLiftHome()) return false; this.lift = { t: 0, done: false, home: 1 }; G.A.play('pop'); return true; },
    liftTick(dt) {
      const L = this.lift; if (!L) return; const Me = G.Me, C = G.Car, W = G.W; L.t += dt;
      if (!this.fadeEl) { const f = document.createElement('div'); f.id = 'rideFade'; f.style.cssText = 'position:fixed;inset:0;background:#221d26;opacity:0;pointer-events:none;z-index:40;transition:none'; document.body.appendChild(f); this.fadeEl = f; }
      if (L.t >= 0.3 && !L.done) {
        L.done = true; let at = null;
        if (L.home) {   // 人到家位的空车位上，车不动
          const hp = W.pitches[0], p = W.push(hp.x, hp.z, 0.4);
          Me.mode = 'walk'; Me.tr = null; Me.sitAt = null; Me.emo = null; C.v = 0; Me.x = hp.x + p[0]; Me.z = hp.z + p[1]; Me.y = Me.groundY(Me.x, Me.z); Me.vel = 0; Me.sp = 0; Me.yaw = hp.yaw; G.Cam.off = 0; if (G.Cam.mode !== 1) G.Cam.yaw = Me.yaw + 0.5; G.Cam.snap = true;
          G.UI.toast(tt('搭上一辆顺路的车，回到了营地。车还留在原地：', 'A passing van gave you a lift back to camp. Your van is still where it stopped: ') + kb(tt('按 R 搭便车回到车边，上车就能叫道路救援。', 'press R to hitch a ride back to it, then call roadside rescue from the driver’s seat.'), tt('点「搭便车回到车边」回去，上车就能叫道路救援。', 'tap “Hitch a ride back to my van”, then call roadside rescue from the driver’s seat.')), 'story'); G.A.play('doorShut'); G.UI.dirty = true;
        } else {
        for (const sd of [1, -1]) { const o = loc(C, sd * 1.85, 0.3), p = W.push(o[0], o[1], 0.4); if (Math.hypot(p[0], p[1]) < 0.3 && W.WATER - W.h(o[0], o[1]) < 0.2) { at = [o[0] + p[0], o[1] + p[1]]; break; } }
        if (!at) at = loc(C, 1.85, 0.3);
        if (Me.mode === 'walk') { Me.x = at[0]; Me.z = at[1]; Me.y = Me.groundY(Me.x, Me.z); Me.vel = 0; Me.sp = 0; Me.yaw = Math.atan2(C.x - Me.x, C.z - Me.z); if (G.Cam.mode !== 1) G.Cam.yaw = Me.yaw + 0.5; G.Cam.snap = true;
          G.UI.toast(W.inCamp(C.x, C.z) ? tt('搭上一辆顺路的车，回到了营地，就在你的车门边。', 'A passing van gave you a lift back to camp, right to your van door.') : tt('搭上一辆顺路的车，回到了你的车门边。', 'A passing van gave you a lift back to your van door.')); G.A.play('doorShut'); }
        }
      }
      const o = L.t < 0.2 ? L.t / 0.2 : L.t < 0.4 ? 1 : clamp(1 - (L.t - 0.4) / 0.2, 0, 1);
      if (L.t >= 0.6) this.lift = null;
      this.fadeEl.style.opacity = (this.lift ? o : 0).toFixed(3);
    },

    /* ---------- 方向 b：露营者搭我的车 ---------- */
    ask(e, id) {
      if (this.b || !e || e.st !== 'parked' || e.act || !e.g || G.Me.mode === 'ride') return false;
      if (!id) { const dusk = G.S.clock > 16.8 && G.S.clock < 19.7; id = rnd() < (dusk ? 0.75 : 0.5) ? 'lake' : 'town'; }
      if (!G.SIGHTS[id]) return false;
      G.Routines.release(e);   // #200：人在湖边钓鱼或在车里时，先回到车边再来问
      const cp = G.Guests.charPos(e);
      const b = this.b = e.rb = { e, s: id, ph: 'ask', leg: 1, t: 0, grace: 0, hint: '', hintT: 0, stop: 0, out: 0, sayT: 0, hand: 0, spot: [e.p.side * 3.8, cp[1]], said: {}, paid: 0 };
      e.hx = e.cx != null ? e.cx : cp[0]; e.hz = e.cz != null ? e.cz : cp[1]; e.hyaw = e.cy || 0; e.walkT = 0; e.wBest = null; e.asked = true; e.toured = true; e.invite = null;
      const n = G.nm(e.g.name);
      G.UI.toast(tt(n + ' 想搭你的车去' + sight(id) + '：把车停到 TA 身边就算答应，开走就是婉拒，不捎也没关系。', n + ' would like a lift to ' + sight(id) + ': park beside them to say yes, or just drive on. No hard feelings either way.'));
      G.A.play('chime'); return b;
    },
    endB() { const b = this.b; if (!b) return; if (b.ph === 'board' || b.ph === 'hop') G.Car.closeDoor(1); if (b.e.rb === b) b.e.rb = null; b.e.wBest = null; this.b = null; this.cool = 6 * G.GAME_HOUR; if (G.navTo && G.navTo.k === 'ride') G.setNav(null); },
    // 从车上下到副驾门外（挤不下就换驾驶侧）
    stepOut(b) { const e = b.e, C = G.Car, W = G.W; let at = loc(C, DOOR[0], DOOR[1]); for (const sd of [-1, 1]) { const o = loc(C, sd * 1.9, DOOR[1]), p = W.push(o[0], o[1], 0.4); if (Math.hypot(p[0], p[1]) < 0.3 && W.WATER - W.h(o[0], o[1]) < 0.2) { at = [o[0] + p[0], o[1] + p[1]]; break; } } e.hx = at[0]; e.hz = at[1]; e.hyaw = Math.atan2(at[0] - C.x, at[1] - C.z); e.wBest = null; G.A.play('doorShut'); },
    walkBack(b, text) { const e = b.e, W = G.W, cp = G.Guests.charPos(e); b.ph = 'walkback'; b.t = 0; b.hand = 0; b.path = (W.inCamp(e.hx, e.hz) ? [] : (W.route(e.hx, e.hz, 0, e.p.z) || [])).concat([[cp[0], cp[1]]]); b.pi = 0; if (text) this.sayNpc(e, text); if (G.navTo && G.navTo.k === 'ride') G.setNav(null); },
    pay(b) {
      const e = b.e, fare = this.fare(b.len), p = { n: e.g.name, s: b.s, d: 'b', w: b.leg === 1 ? 1 : 2, f: fare };
      G.addGold(fare); b.paid += fare; G.note('ride', 'ride', p); G.A.play('coin');
      this.stepOut(b);
      this.sayNpc(e, b.leg === 1 ? line(e, 'b', 2, b.s) : tt('到家啦，车费还是放杯架上', 'Home again. The fare is in the cup holder, same as before'), 2.8);
      G.UI.toast(tt('拼车费 +', 'Carpool fare +') + fare + tt(' 金 · ', ' gold · ') + G.say('ride', p), 'good');
      if (G.navTo && G.navTo.k === 'ride') G.setNav(null);
      b.t = 0; b.stop = 0; b.out = 0; G.UI.dirty = true;
      if (b.leg === 1) {   // 逛一会儿：朝景点走几步，站着看
        const at = G.SIGHTS[b.s].at(), W = G.W, dx = at.x - e.hx, dz = at.z - e.hz, d = Math.hypot(dx, dz) || 1; b.ph = 'look'; b.look = [e.hx, e.hz]; b.lookYaw = Math.atan2(dx, dz);
        for (const k of [Math.min(5, d - 1.5), 2.5]) { if (k < 0.5) continue; const x = e.hx + dx / d * k, z = e.hz + dz / d * k, q = W.push(x, z, 0.5); if (!q[0] && !q[1] && W.WATER - W.h(x, z) < 0.05) { b.look = [x, z]; break; } }
      } else b.ph = 'home';
    },
    tickB(dt) {
      const b = this.b; if (!b) return; const e = b.e, C = G.Car, Me = G.Me, W = G.W;
      if (e.st !== 'parked' || !e.g || e.rb !== b) { this.endB(); return; }
      b.t += dt; e.moving = false;
      const drv = Me.mode === 'drive', still = Math.abs(C.v) < (b.ph === 'ask' ? 0.6 : 0.3), P = drv ? C : Me, dCar = Math.hypot(C.x - e.hx, C.z - e.hz), n = G.nm(e.g.name);
      if (b.ph === 'ask') {
        const there = walk(e, b.spot[0], b.spot[1], dt);
        if (there) {
          b.hand = 1; e.hyaw += G.angDiff(e.hyaw, Math.atan2(P.x - e.hx, P.z - e.hz)) * Math.min(1, dt * 5); b.sayT -= dt;
          if (b.sayT <= 0) { b.sayT = 14; this.sayNpc(e, b.leg === 1 ? tt('能捎我去' + sight(b.s) + '吗？', 'Could you give me a lift to ' + sight(b.s) + '?') : tt('回去也捎我一程？', 'A lift back as well?'), 2.8); }
        }
        // v0.9（#203）：答应的判定放宽（8 → 9 m，车速 0.6 m/s 以内就算停稳），靠近时露营者会说「再靠近一点 / 停稳就算答应」；
        // 你正开车往这边来（25 m 内）时不计等待时间（最多宽限 60 秒），也不因为车头探出营地一点就当成婉拒
        const near = dCar < REACH, dP = Math.hypot(P.x - e.hx, P.z - e.hz);
        if (drv && dCar < 25 && b.grace < 60) { b.grace += dt; b.t -= dt; }
        const hint = !there ? '' : drv && !near && dCar < 14 ? 'closer' : drv && near && !still ? 'stop' : !drv && b.leg === 1 && dP < 7 ? 'drive' : '';
        b.hintT -= dt; if (hint && (hint !== b.hint || b.hintT <= 0)) { b.hintT = 7; b.sayT = Math.max(b.sayT, 5); this.sayNpc(e, hint === 'closer' ? tt('再靠近一点，停我旁边就行', 'A little closer. Just pull up beside me') : hint === 'stop' ? tt('就这儿，停稳就算答应', 'Right here. Come to a stop and it’s a yes') : tt('把车开过来，停我旁边就行', 'Bring the van over and pull up beside me'), 2.8); }
        b.hint = hint;
        // #216：人走到路边、举起手（there）之后才开始算「停稳 = 答应」。以前不看这个：露营者（#200 起会在路肩上走动）开口问的时候
        // 正好从你停着的车旁边走过，没等走到路边举手，1 秒后就当你答应了、直接上车，玩家根本没机会「开走婉拒」
        b.stop = there && drv && still && near ? b.stop + dt : 0;
        if (b.stop >= 1) { b.ph = 'board'; b.t = 0; b.hand = 0; b.hint = ''; e.wBest = null; this.sayNpc(e, tt('谢谢，这就来', 'Thank you, coming!'), 1.6); G.UI.toast(tt('答应了：' + n + ' 正走过来上车。', 'That’s a yes: ' + n + ' is walking over to hop in.')); }
        else if (b.leg === 1 ? (b.t > 75 || (!W.inCamp(P.x, P.z) && dP > 30)) : (b.t > 45 || dCar > 40)) {
          if (b.leg === 1) { b.ph = 'home'; b.t = 0; b.hand = 0; this.sayNpc(e, tt('没关系，下次吧', 'No worries, another time')); }
          else this.walkBack(b, tt('那我自己走回去，营地见', 'I’ll walk back then. See you at camp'));
        }
      } else if (b.ph === 'board') {
        if (!drv || Math.abs(C.v) > 0.8 || dCar > 14) { C.closeDoor(1); b.ph = 'ask'; b.stop = 0; b.spot = [e.hx, e.hz]; b.sayT = 6; return; }
        const tg = doorTarget(e), door = loc(C, DOOR[0], DOOR[1]), atDoor = Math.hypot(tg[0] - door[0], tg[1] - door[1]) < 0.01;
        if (Math.hypot(door[0] - e.hx, door[1] - e.hz) < 1.6) C.openDoor(1);
        if (walk(e, tg[0], tg[1], dt, 3.4) && atDoor) { C.openDoor(1); b.ph = 'hop'; b.t = 0; b.from = [e.hx, W.h(e.hx, e.hz), e.hz, e.hyaw]; }
      } else if (b.ph === 'hop') {
        if (b.t >= 0.35) {
          const leg1 = b.leg === 1, at = leg1 ? G.SIGHTS[b.s].at() : { x: 0, z: e.p.z };
          b.ph = 'in'; b.t = 0; b.stop = 0; b.out = 0; b.said = {}; C.closeDoor(1); b.px = C.x; b.pz = C.z; b.dest = at; b.len = routeLen(C.x, C.z, at.x, at.z); b.d0 = Math.hypot(C.x - at.x, C.z - at.z);
          if (leg1) G.setNav(at, sight(b.s), 'ride'); else G.setNav(W.pitches[0], tt('家位', 'Home pitch'), 'ride');
          this.after(0.5, () => { if (this.b === b && b.ph === 'in') this.sayNpc(e, leg1 ? line(e, 'b', 0, b.s) : tt('走吧，回营地', 'Off we go, back to camp'), 2.6); });
          G.UI.toast(leg1 ? tt(n + ' 上车了。导航已标到' + sight(b.s) + '，到了停稳就行。', n + ' is on board. Nav is set to ' + sight(b.s) + '; just come to a stop when you get there.') : tt(n + ' 上车了。开回营地停稳就行。', n + ' is on board. Drive back to camp and come to a stop.'));
        }
      } else if (b.ph === 'in') {
        const jump = Math.hypot(C.x - b.px, C.z - b.pz); b.px = C.x; b.pz = C.z;
        const sp = loc(C, SEAT[0], SEAT[2]); e.hx = sp[0]; e.hz = sp[1];
        if (jump > 15) { G.UI.toast(tt(n + ' 自己回营地了。', n + ' made their own way back to camp.')); this.endB(); return; }   // 车被传送走了（回家位、拖车）：不算到达，不付费
        const d = Math.hypot(C.x - b.dest.x, C.z - b.dest.z), arrived = b.leg === 1 ? d < 14 : W.inCamp(C.x, C.z);
        if (!b.said.half && d < b.d0 * 0.5 && !arrived) { b.said.half = 1; this.sayNpc(e, line(e, 'b', 1, b.s), 2.6); }
        b.stop = arrived && still ? b.stop + dt : 0; b.out = drv || arrived ? 0 : b.out + dt;
        if (b.stop > 0.6) this.pay(b);
        else if (b.out > 25) { this.stepOut(b); this.walkBack(b, tt('那我在这儿下吧', 'I’ll get out here, then')); G.UI.toast(tt(n + ' 在这儿下车了，没付车费。', n + ' got out here. No fare this time.')); }
      } else if (b.ph === 'look') {
        if (walk(e, b.look[0], b.look[1], dt, 2.4)) e.hyaw += G.angDiff(e.hyaw, b.lookYaw) * Math.min(1, dt * 5);
        if (b.t > 30) { b.ph = 'ask'; b.leg = 2; b.t = 0; b.grace = 0; b.hint = ''; b.stop = 0; b.sayT = 0; b.spot = [e.hx, e.hz]; e.wBest = null; }
      } else if (b.ph === 'walkback') {
        const q = b.path[b.pi];
        if (!q || b.t > 150 || Math.hypot(P.x - e.hx, P.z - e.hz) > 70) { const cp = G.Guests.charPos(e); e.hx = cp[0]; e.hz = cp[1]; this.endB(); return; }   // 走出视线就直接回到车位
        const dx = q[0] - e.hx, dz = q[1] - e.hz, dd = Math.hypot(dx, dz), st = 4.2 * dt;
        if (dd <= st) { e.hx = q[0]; e.hz = q[1]; b.pi++; } else { e.hx += dx / dd * st; e.hz += dz / dd * st; e.hyaw += G.angDiff(e.hyaw, Math.atan2(dx, dz)) * Math.min(1, dt * 10); }
        e.walkT += dt * 11; e.moving = true;
      } else if (b.ph === 'home') {
        const cp = G.Guests.charPos(e); if (walk(e, cp[0], cp[1], dt, Math.hypot(cp[0] - e.hx, cp[1] - e.hz) > 20 ? 4.5 : 3) || b.t > 40) this.endB();
      }
    },
    // 画方向 b 的露营者：走路 / 路边举手 / 跨进副驾 / 坐在我车的副驾上
    drawGuest(e, ch, night) {
      const b = e.rb, C = G.Car, W = G.W, body = C.rs && C.rs.bodyM; let base, p;
      if (b.ph === 'in' && body) { base = M.chain(body, M.trans(SEAT[0], SEAT[1], SEAT[2])); p = Object.assign({}, SIT, { headYaw: -0.35 + Math.sin(e.tw * 0.6) * 0.45, headPitch: -0.04, bob: Math.sin(e.tw * 2.2) * 0.006 }); }
      else if (b.ph === 'hop' && body && b.from) {
        const k = clamp(b.t / 0.35, 0, 1), kk = k * k * (3 - 2 * k), s = M.tp(body, SEAT[0], SEAT[1], SEAT[2]);
        base = M.chain(M.trans(lerp(b.from[0], s[0], kk), lerp(b.from[1], s[1], kk) + Math.sin(kk * Math.PI) * 0.14, lerp(b.from[2], s[2], kk)), M.rotY(b.from[3] + G.angDiff(b.from[3], C.yaw) * kk));
        p = Object.assign({}, SIT, { legL: -1.42 * kk, legR: -1.42 * kk });
      } else {
        const fy = W.h(e.hx, e.hz);
        if (e.moving) { const w = Math.sin(e.walkT); p = { legL: w * 0.6, legR: -w * 0.6, bob: Math.abs(Math.cos(e.walkT)) * 0.03, handL: [0.31, 0.36, w * 0.18], handR: [-0.31, 0.36, -w * 0.18] }; }
        else { p = { bob: Math.sin(e.tw * 2.2) * 0.012, headYaw: b.ph === 'look' ? Math.sin(e.tw * 0.5) * 0.5 : 0, handL: [0.31, 0.36, 0.02], handR: [-0.31, 0.36, 0.02] }; if (b.hand) p.handR = [-0.42 + Math.sin(e.tw * 5) * 0.06, 1.26, 0.06]; }
        base = M.chain(M.trans(e.hx, fy, e.hz), M.rotY(e.hyaw));
      }
      e.baseM = base; G.drawChar(ch, base, p, night * 0.15); e.cx = e.hx; e.cz = e.hz; e.cyy = W.h(e.hx, e.hz); e.cy = e.hyaw;
    },

    /* ---------- 每帧 ---------- */
    tick(dt) {
      const Me = G.Me, W = G.W, list = G.Guests.list;
      for (let i = this.q.length - 1; i >= 0; i--) if ((this.q[i][0] -= dt) <= 0) this.q.splice(i, 1)[0][1]();
      this.liftTick(dt);
      // 坐在车上的我：别处把人挪走（回家位、传送、拖车）或这辆车没了，就算下车
      let e = this.on;
      if (e && Me.mode !== 'ride') { this.on = null; this.hop = null; if (this.a && this.a.e === e) this.a = null; e = null; }
      if (e && (!e.g || e.st === 'empty' || e.st === 'leaving')) { this.exit(true); this.a = null; e = null; }
      if (!e && Me.mode === 'ride') Me.mode = 'walk';
      if (e) { this.sync(); if (this.hop) this.hop.t += dt; this.still = Math.abs(e.v) < 0.01 ? this.still + dt : 0; }
      const a = this.a;
      if (a) {
        const v = a.e, on = this.on === v;
        if (!v.g || v.st === 'empty' || v.st === 'leaving' || v.st === 'arriving') this.a = null;
        else if (v.st === 'touring') {
          if (!on) this.a = null;
          else if (!a.said.half && v.pi > v.path.length * 0.5) { a.said.half = 1; this.sayVan(v, line(v, 'a', 1, a.s), 2.6); }
        } else if (v.st === 'sight') {
          if (!a.at) { a.at = 1; v.tourT = 30; this.sayVan(v, line(v, 'a', 2, a.s), 2.8); G.UI.toast(tt('到' + sight(a.s) + '了。', 'You’ve reached ' + sight(a.s) + '. ') + kb(tt('E 下车走走；', 'Press E to get out and stroll; '), tt('点「下车」下车走走；', 'Tap “Out” to get out and stroll; ')) + G.nm(v.g.name) + tt(' 大约 30 秒后回营地，走之前会按喇叭。', ' heads back to camp in about 30 seconds and will honk first.')); }
          if (!a.honk && v.tourT <= 12) { a.honk = 1; G.A.play('horn'); this.sayVan(v, tt('要回去啦', 'Time to head back!'), 2.6); if (a.off) G.UI.toast(kb(tt(G.nm(v.g.name) + ' 要回营地了：回到副驾门边按 E。赶不上也没关系，按 R 可以搭便车回去。', G.nm(v.g.name) + ' is about to head back: press E by the passenger door. If you miss it, press R to hitch a ride back.'), tt(G.nm(v.g.name) + ' 要回营地了：回到副驾门边点「搭车」。赶不上也没关系，点「搭便车」就能回去。', G.nm(v.g.name) + ' is about to head back: tap “Ride” by the passenger door. If you miss it, tap “Hitch a ride” to get back.'))); }
          if (a.off && !on && v.tourT < 1 && a.wait < 90) { v.tourT = 1; a.wait += dt; }   // 没赶上：最多多等 90 秒
        } else if (v.st === 'returning') {
          if (!on && !v.hold) { if (a.w === 0 && a.at) this.noteA(a, 1); G.UI.toast(G.nm(v.g.name) + tt(' 先回营地了。', ' has headed back to camp. ') + kb(tt('按 R 可以搭便车回去。', 'Press R to hitch a ride back.'), tt('点「搭便车」可以回去。', 'Tap “Hitch a ride” to get back.'))); this.a = null; }
          else if (on && !a.said.back) { a.said.back = 1; if (a.w === 0) this.sayVan(v, tt('坐稳，回营地', 'Hold on, back to camp we go')); }
        } else if (v.st === 'parked') {
          if (!on) this.a = null;
          else if (!a.done) { a.done = 1; this.noteA(a, a.w); }
        }
      }
      // 正要出发去观光、而我就站在旁边：先问一句，等 12 秒
      for (const g of list) {
        if (g.st === 'parked') g.offered = false;
        else if (g.st === 'touring' && !g.offered) { g.offered = true;
          if (g.pi === 0 && !g.hold && !this.a && g.tour && Me.mode === 'walk' && Math.hypot(g.x - Me.x, g.z - Me.z) < 14) { g.hold = { ph: 'wait', t: 12, pi: 0, yaw: g.yaw, stuck: 0 }; this.after(1.9, () => { if (g.hold && g.st === 'touring') this.sayVan(g, tt('我正要去' + sight(g.tour.id) + '，一起？', 'I’m just off to ' + sight(g.tour.id) + '. Coming along?'), 2.8); }); } }
      }
      // 方向 b：隔一会儿看看有没有人想搭车；一位露营者一次停靠最多问一次，问过之后冷却 6 山谷时
      this.cool = Math.max(0, this.cool - dt); this.askT -= dt;
      if (this.askT <= 0) {
        this.askT = 8; const P = Me.mode === 'drive' ? G.Car : Me;
        if (this.auto && !this.b && !this.a && this.cool <= 0 && !G.Act && !G.isNight() && !G.quest() && Me.mode !== 'ride' && W.inCamp(P.x, P.z))
          for (const g of list) if (g.st === 'parked' && g.g && !g.act && !g.invite && !g.asked && g.t > 240 && g.cx != null && G.Routines.askable(g)) { g.asked = true; if (rnd() < 0.4 && this.ask(g)) break; }
      }
      this.tickB(dt);
    }
  };
})();
