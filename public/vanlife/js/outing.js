/* campEmpire · TA 自己出门（#320，用户 2026-12-28）
   开着游戏 30 分钟没动：角色自己走到车边、上车、收好帐子和水电、打灯按喇叭，沿出营的路开走；没出营地前一动就不走了。
   出了营地才记成一趟（S.away.trip，和关掉页面、切到后台是同一份记录、同一套规则，见 away.js）。
   中途打开：镜头直接在 TA 那边，能看见正在办哪件；「我来开」立刻交还，不点就一路看到车开回家位。
   只推摇杆（G.Auto），走原来的物理：开着页面时不瞬移；走不到车边、开不出去就不算出门。出门不耗油、不记里程、不替玩家做今天的事。 */
'use strict';
(function () {
  const $ = (id) => document.getElementById(id), D = Math.hypot, Away = G.Away, K = Away.k, MIN = K.MIN, LEAD = 2 * MIN, NEAR = 3.3;
  const SIGN = () => { const p = G.W.pitches[0]; return { x: p.x + p.side * 4.3, z: p.z + 1.6 }; };   // 家位木牌（world.js）
  let act = Date.now(), armed = true;
  const Out = G.Outing = {
    go: null,
    /** TA 正在动（包括还没出营地的时候） */
    on() { return !!this.go; },
    out() { return !!(this.go && this.go.out); },
    /* ---------- 多久没动 ---------- */
    touch() { act = Date.now(); armed = true; if (this.go && !this.go.out) this.cancel(); },
    idleFor() { return Date.now() - act; },
    // 这些时候不算「没动」
    busy() {
      const Me = G.Me, f = document.activeElement;
      return !!((G.Camp && G.Camp.on) || (G.Gar && G.Gar.busy()) || Me.mode === 'deer' || Me.mode === 'ride' || Me.tr || (G.Xmas && G.Xmas.flying()) || (G.Guitar && G.Guitar.on) || G.Act || G.snapReq || Away.shooting ||
        (G.Auto && G.Auto.on) || (Me.mode === 'drive' && Math.abs(G.Car.v) > 0.5) || (G.UI.modal && f && (f.tagName === 'INPUT' || f.tagName === 'TEXTAREA')));
    },
    // 每秒看一次
    watch() {
      if (!G.playing || document.hidden || this.go) return;
      if (this.busy()) { act = Date.now(); return; }
      if (armed && this.idleFor() >= K.GO_AFTER && !this.begin()) act = Date.now();   // 现在走不了：过 30 分钟再看
    },
    // 人和车之间：45 米内直接走，中间不能隔着水；远了要有路
    reach() { const Me = G.Me, C = G.Car, W = G.W, d = D(C.x - Me.x, C.z - Me.z); if (Me.mode === 'drive') return true; if (d > 45) return !!W.route(Me.x, Me.z, C.x, C.z);
      for (let k = 2; k < d - 2; k++) { const x = Me.x + (C.x - Me.x) * k / d, z = Me.z + (C.z - Me.z) * k / d; if (W.surface0(x, z).type === 'water' && W.WATER - W.gy(x, z) > 0.3) return false; } return true; },
    // 开着时亲眼看得见：营地外的露营者、老秦的拖车其实没有来，就不写；碰见人换成找印章亭
    real(t, now) { t.ev = t.ev.filter(e => e.k !== 'flat' || e.t <= now).map(e => e.k === 'meet' && e.t > now ? Object.assign(K.other(G.S, e.at, e.t - 45 * MIN) || { k: 'look' }, { at: e.at, i: e.i, t: e.t }) : e); return t; },
    begin() {
      const S = G.S, now = Date.now(), a = Away.st(); if (!Away.on() || !S.guideDone || a.trip || !this.reach()) return false;
      let ch = K.nextCh(now); if (ch === G.Story.LAST) ch = 0;   // 最后那张明信片等下次回来再给
      const t = Away.plan(S, now - K.GO_AFTER, ch), s = !t.stay && Away.spot(t.stops[0]); if (!s || !G.W.route(G.Car.x, G.Car.z, s.x, s.z)) return false;
      if (G.UI.modal) G.UI.close(); if (G.Cam.inside) G.rvLeave(); if (G.Me.mode === 'sit') G.Me.stand();
      this.go = { t: this.real(t, now), out: false, i: 0, ph: 'walk', T: 0, fails: 0, rest: 0 }; this.paint(); return true;
    },
    // 还没出营地就动了：不算出门，人和车在哪儿就从哪儿接着玩
    cancel() { this.end(); G.Car.v *= 0.5; },
    end() { if (!this.go) return; this.go = null; if (G.Auto) { G.Auto.stop('stop'); G.Auto.quiet = G.Auto.hold = false; } act = Date.now(); this.paint(); G.UI.dirty = true; },
    // 出了营地：这才记成一趟，各个时间从现在算起
    depart() {
      const g = this.go, t = g.t, d = Date.now() - t.dep; t.from += d; t.dep += d; t.end += d; t.arr = t.arr.map(x => x + d); for (const e of t.ev) e.t += d;
      g.out = true; g.said = Date.now(); Away.st().trip = t; G.UI.dirty = true; this.paint(); G.save();
    },
    // 打开时 TA 已经在外面：车在它这会儿该在的地方，接着办
    view(t, now) {
      const i = K.stopAt(t, now); if (this.go && this.go.t === t && this.go.i === i) return;
      this.end(); K.placeVan(t.stops[i]); t.cur = i; K.driveAt(); this.go = { t: this.real(t, now), out: true, i, ph: 'at', T: 0, fails: 0, rest: 0, said: now }; this.paint();
    },
    // 切到后台又回来（main.js）：满 30 分钟和关掉页面一样算
    wake(from, now) {
      const t = Away.st().trip; if (this.go && !this.go.out) this.cancel(); act = now; armed = true;
      if (t && t.st === 'out') { if (t.v < 2) return null; if (now >= t.end) { const was = !!this.go; this.end(); const r = Away.onReturn(from, now, true); if (was) K.driveAt(); return r; } this.view(t, now); return { k: 'out', t }; }
      if (now - from < K.GO_AFTER || this.busy() || !this.reach()) return null;
      const r = Away.onReturn(from, now, true); if (r && r.k !== 'fuel' && G.UI.modal) G.UI.close(); return r;
    },
    /** 我来开：人和车都不动位置，马上归玩家；已经办完的照样记下 */
    take() {
      const g = this.go; if (!g || !g.out) return false; const v = G.Car.v; this.end(); G.Car.v = v; if (G.Me.mode === 'sit') G.Me.stand();
      Away.send('vl_go_find'); K.finish(g.t, Date.now(), 'found'); Away.found = g.t; armed = true;
      G.UI.toast(tt('交给你了。这趟办完的事记在路书「画册」页最上面。', 'Over to you. What got done is at the top of the logbook’s Album page.'), 'story'); G.save(); return true;
    },
    back() { const g = this.go; this.end(); armed = false; K.finish(g.t, Date.now(), 'home'); G.UI.toast(tt('房车自己回来了，停回了家位。这趟出门记在路书「画册」页最上面。', 'The van came back by itself and is at the home pitch. This trip is at the top of the logbook’s Album page.'), 'story'); G.save(); },
    // 开不动了：没出营地就算了；在外面就停在原地交还，不把车变回家
    stuck() {
      const g = this.go; if (!g.out) { this.end(); armed = false; return; }
      this.end(); armed = false; K.finish(g.t, Date.now(), 'found'); Away.found = g.t; G.UI.toast(tt('前面过不去，车先停在这儿了，等你来开。', 'The way ahead is blocked, so the van has stopped here. It is yours to drive.'), 'story'); G.save();
    },
    /* ---------- 每帧：读完输入之后、G.Auto 之前 ---------- */
    step(dt, inp, live) {
      const g = this.go; if (!g) return; inp.th = inp.st = 0; inp.brake = inp.run = false; if (G.Auto) G.Auto.quiet = true;
      g.fuel = G.S.fuel; g.dist = G.S.stats.dist; if (!live) return;
      const now = Date.now(), t = g.t; g.T += dt; g.rest = Math.max(0, g.rest - dt);
      if (g.out) for (const e of t.ev) if (e.t <= now && e.t > g.said) { G.UI.toast(Away.line(e), 'story'); g.sig = null; }
      if (g.out) g.said = now;
      this[g.ph](dt, inp, now); if (this.go) this.paint();
    },
    // 物理之后：出门不耗油、不记里程；TA 停回家位，不算玩家第一次自己停好
    settle() { const g = this.go; if (g && g.fuel !== undefined) { G.S.fuel = g.fuel; G.S.stats.dist = g.dist; G.Car.leftHome = false; } },
    set(ph) { const g = this.go; g.ph = ph; g.T = 0; g.fails = 0; g.rest = 0; g.sent = 0; },
    /* 营地里只有一条进出的路。一次只走一边：有来访的车在路上，TA 先在外面（或车位里）等；TA 占着路时，来访的车晚点再动身（game.js 问 claims） */
    zone: (x, z) => Math.abs(x) < 9.5 && z > -48 && z < 20,
    lane() { return G.Guests.list.some(e => (e.st === 'arriving' || e.st === 'leaving' || e.st === 'touring' || e.st === 'returning') && this.zone(e.x, e.z)); },
    claims() { const g = this.go, C = G.Car; return !!g && G.Me.mode === 'drive' && (g.ph === 'pack' || g.ph === 'drive' || g.ph === 'park') && C.z > -60 && C.z < 20 && Math.abs(C.x) < 18; },
    // 用 G.Auto 去一个地方：到了返回 true；走不通歇 3 秒再试，试够次数返回 false；还在路上返回 null
    head(to, max) {
      const g = this.go, A = G.Auto; if (A.on) return null; if (g.sent) { g.sent = 0; if (A.why === 'arrive') return true; if (++g.fails >= max) return false; g.rest = 3; }
      if (g.rest > 0) return null; if (!A.start(to)) { if (++g.fails >= max) return false; g.rest = 3; return null; } g.sent = 1; return null;
    },
    // 走到车边，上车用的是玩家按 E 的同一个动作
    walk(dt, inp, now) {
      const g = this.go, Me = G.Me, C = G.Car; if (Me.mode === 'drive') { this.set('pack'); return; } if (Me.tr) return; if (Me.mode === 'sit') Me.stand();
      if (g.T > 240) { this.stuck(); return; }
      const c = Math.cos(C.yaw), s = Math.sin(C.yaw), sd = (Me.x - C.x) * c - (Me.z - C.z) * s < 0 ? -1 : 1, p = Me.vl(sd * 1.85, 0.3), door = D(p[0] - Me.x, p[1] - Me.z);
      const r = door < 1.4 ? true : this.head({ x: p[0], z: p[1], name: '' }, 4); if (r === null) return;
      // 走到车门跟前才上；车门那儿站不下，贴着车身也行（和玩家按 E 上车的距离一样）
      if (door < 1.4 || D(C.x - Me.x, C.z - Me.z) < NEAR) { G.Auto.stop('stop'); g.sent = 0; g.in = (g.in || 0) + 1; if (g.in > 5) { this.stuck(); return; } Me.enterVan(); G.Cam.off = 0; return; }
      if (r === false || ++g.fails >= 4) this.stuck();
    },
    next() { const t = this.go.t, i = this.go.to; return i < t.stops.length ? Away.spot(t.stops[i]) : { x: 0, z: G.W.pitches[0].z + 6.5, home: 1 }; },
    // 收帐子、拔水电、打灯、短按一声喇叭
    pack(dt, inp) {
      const g = this.go, C = G.Car; if (g.to == null) g.to = g.out ? g.i + 1 : 0;
      if (!g.packed) { g.packed = 1; if (C.awningOpen) { C.awningOpen = false; G.A.play('pop'); } G.rvUnplug(); }
      const to = this.next(), r = G.W.route(C.x, C.z, to.x, to.z), p = r && (r.find(q => D(q[0] - C.x, q[1] - C.z) > 7 && D(q[0] - to.x, q[1] - to.z) < D(C.x - to.x, C.z - to.z)) || r[r.length - 1]), off = p ? G.angDiff(C.yaw, Math.atan2(p[0] - C.x, p[1] - C.z)) : 0;
      if (g.T < 1.8) { inp.st = off < 0 ? -0.3 : 0.3; inp.brake = true; return; }
      if (this.zone(C.x, C.z) && this.lane() && g.T < 90) { inp.brake = true; return; }
      if (!g.out) C.horn(); g.packed = 0; g.in = 0; this.set('drive');
    },
    drive(dt, inp, now) {
      const g = this.go, C = G.Car, to = this.next();
      if (!g.out && !G.W.inCamp(C.x, C.z) && Math.abs(C.v) > 0.5) this.depart();
      G.Auto.hold = !!to.home && !this.zone(C.x, C.z) && Math.abs(C.x) < 17 && C.z > -58 && C.z < 20 && this.lane();
      if (G.Auto.hold && now > g.t.end + 5 * MIN) { this.stuck(); return; }   // 路一直不通：停在外面交还，不变回家
      const r = this.head(to, g.out ? 8 : 3); if (r === false) { this.stuck(); return; }
      if (r === null) { if (!G.Auto.on) inp.brake = true; return; }
      if (!g.out) this.depart();   // 目的地就在营地边上
      if (to.home) { g.to = null; this.set('park'); this.curve(); } else { g.i = g.to; g.to = null; g.t.cur = g.i; this.set('at'); }
    },
    // 在那儿办事：下车，走到办这件事的地方；快到出发的时候走回车上
    at(dt, inp, now) {
      const g = this.go, t = g.t, Me = G.Me, e = this.now(now), last = g.i >= t.stops.length - 1, leave = (last ? t.end : t.arr[g.i + 1]) - LEAD;
      if (now >= leave && !Me.tr) { G.Auto.stop('stop'); this.set('walk'); return; }
      if (Me.mode === 'drive') { inp.brake = true; if (!g.stay && !Me.tr && Math.abs(G.Car.v) < 0.3 && g.T > 0.8) { Me.exitVan(); if (!Me.tr) g.stay = 1; } return; }
      if (Me.tr || Me.mode === 'sit') { if (Me.mode === 'sit' && g.job !== e) Me.stand(); return; }
      if (g.job !== e) { g.job = e; g.fails = 0; g.sent = 0; g.rest = 0; g.k = 0; G.Auto.stop('stop'); g.pts = this.places(e); }
      if (!g.pts.length || g.fails >= 3) return; const p = g.pts[g.k % g.pts.length], r = this.head(p, 3);
      if (r) { if (p.sit) Me.sit(p.sit); else { Me.yaw = Math.atan2(p.fx - Me.x, p.fz - Me.z); g.k++; g.rest = 9 + g.k % 3 * 4; } }
    },
    // 办每件事时人在哪儿：看日出坐长椅，看日落坐栈桥，其余在印章亭和车之间慢慢找
    places(e) {
      const W = G.W, id = this.go.t.stops[this.go.i], h = K.hutOf(id), C = G.Car, L = [];
      if (e && e.k === 'scene' && id === 'hill') { const x = W.HILL.x - 3.5, z = W.HILL.z - 1.5; return [{ x, z, fx: x, fz: z, sit: { x, z, yaw: 2.2, h: 0.47, hill: 1 } }]; }
      if (e && e.k === 'scene' && id === 'lake') { const q = W.PIER_END; return [{ x: q.x, z: q.z, fx: q.x, fz: q.z, sit: { x: q.x, z: q.z, yaw: W.PIER.rot, h: -0.28, pier: 1 } }]; }
      const o = h && D(h.x - C.x, h.z - C.z) < 24 ? h : { x: C.x, z: C.z }, r = o === h ? 2.6 : 4.4;
      for (let k = 0; k < 8; k++) { const a = C.yaw + k * 2.4, x = o.x + Math.sin(a) * (r + k % 2 * 1.6), z = o.z + Math.cos(a) * (r + k % 2 * 1.6), q = W.push(x, z, 0.4); if (D(q[0], q[1]) < 0.05 && W.surface0(x, z).type !== 'water' && D(x - C.x, z - C.z) > 3.6) L.push({ x, z, fx: o.x, fz: o.z }); }
      return L.slice(0, 4);
    },
    // 回家：在路上开过家位一点，再倒进去，车头朝外（和平时停的一样）
    curve() { const C = G.Car, hp = G.W.pitches[0], a = [C.x, C.z], k = 9, m0 = [-Math.sin(C.yaw) * k, -Math.cos(C.yaw) * k], m1 = [-Math.sin(hp.yaw) * k, -Math.cos(hp.yaw) * k], L = [];
      for (let i = 0; i <= 60; i++) { const u = i / 60, u2 = u * u, u3 = u2 * u, f = (j, p) => (2 * u3 - 3 * u2 + 1) * a[j] + (u3 - 2 * u2 + u) * m0[j] + (3 * u2 - 2 * u3) * p + (u3 - u2) * m1[j]; L.push([f(0, hp.x), f(1, hp.z)]); } this.go.L = L; this.go.j = 0; },
    park(dt, inp) {
      const g = this.go, C = G.Car, L = g.L, hp = G.W.pitches[0]; inp.brake = true; if (g.T < 0.8) return;
      let left = 1.9 * dt, x = C.x, z = C.z, yaw = C.yaw;
      while (left > 0 && g.j < L.length - 1) { const p = L[g.j + 1], d = D(p[0] - x, p[1] - z); if (d > 1e-3) yaw = Math.atan2(x - p[0], z - p[1]); if (d > left) { x += (p[0] - x) / d * left; z += (p[1] - z) / d * left; left = 0; } else { x = p[0]; z = p[1]; left -= d; g.j++; } }
      // 后面有人有车就等；等了 40 秒还不让开，就停在这儿，不顶上去
      const s = Math.sin(yaw), c = Math.cos(yaw), hit = G.dynCircles.some(q => [-1.7, 0, 1.7].some(o => D(q.x - x - s * o, q.z - z - c * o) < q.r + 1.25)) || G.Routines.blocks({ yaw, rev: true }, x, z);
      if (hit) { if ((g.wait = (g.wait || 0) + dt) > 40) this.stuck(); return; }
      g.wait = 0; C.v = 0; C.spin -= D(x - C.x, z - C.z) / G.VAN.R; C.x = x; C.z = z; C.yaw += G.angDiff(C.yaw, yaw) * Math.min(1, dt * 8); C.reversing = true;
      if (g.j >= L.length - 1) { C.yaw = hp.yaw; this.back(); }
    },
    /* ---------- 正在办什么 ---------- */
    now(now) { const g = this.go; return g.t.ev.find(e => e.i === g.i && e.t > now && e.k !== 'flat') || null; },
    job(e) { return !e ? tt('歇一会儿', 'taking a break') : e.k === 'gift' ? tt('找一样小东西带回去', 'looking for a keepsake') : e.k === 'scene' ? e.at === 'hill' ? tt('看日出', 'watching the sunrise') : e.at === 'lake' ? tt('看日落', 'watching the sunset') : tt('听夜里的林子', 'listening to the woods at night') : e.k === 'hut' ? tt('看看印章亭', 'visiting the stamp hut') : e.k === 'qin' ? tt('和老秦聊两句', 'chatting with Old Qin') : tt('四处转转', 'having a look around'); },
    status() {
      const g = this.go; if (!g) return ''; if (!g.out) return tt('TA 想出去转转。动一下就不走了。', 'Off for a little trip. Do anything to stay.');
      if (g.ph === 'park' || (g.ph !== 'at' && (g.to == null ? g.i + 1 : g.to) >= g.t.stops.length)) return tt('在回家的路上', 'Heading home');
      if (g.ph !== 'at') return tf('在去{0}的路上', 'On the way to {0}', K.nm(g.t.stops[g.to == null ? g.i + 1 : g.to]));
      return tf('在{0}：{1}', 'At {0}: {1}', K.nm(g.t.stops[g.i]), this.job(this.now(Date.now())));
    },
    /* ---------- 家位木牌上的便条：从真实行程现写，回来就收起，不另存 ---------- */
    noteTrip() { const a = G.S && G.S.away; return (this.go && this.go.ph !== 'walk' && this.go.t) || (a && a.trip && a.trip.st === 'out' ? a.trip : null); },
    noteText() {
      const t = this.noteTrip(); if (!t) return ''; const w = K.PART[K.partOf(t.end)]();
      return t.stops.length > 1 ? tf('去{0}和{1}转转，{2}回来。', 'Off to {0} and {1}. Back {2}.', K.nm(t.stops[0]), K.nm(t.stops[1]), w) : tf('去{0}转转，{1}回来。', 'Off to {0}. Back {1}.', K.nm(t.stops[0]), w);
    },
    openNote() { const s = this.noteText(); if (!s) return false; G.UI.open('awnote', '<div class="awnote"><button class="x" id="xClose" aria-label="' + tt('关闭', 'Close') + '">×</button><p class="hand">' + K.esc(s) + '</p></div>', false, true); $('xClose').onclick = () => G.UI.close(); return true; },
    poke(on) { if (!this.noteTrip()) return; const p = SIGN(); on({ id: 'awnote', x: p.x, z: p.z, y: 1.45, rw: 0.45, rh: 0.35, r: 0.5, top: 1.8, label: tt('看便条', 'Read the note'), hi: () => G.A.play('pop'), reach: 6, run: () => this.openNote() }); },
    draw() {
      if (!this.noteTrip()) return; const p = SIGN(), y = G.W.h(p.x, p.z) + 1.46, R = G.R, M = G.M, u = G.MD.unit, box = (dx, dy, w, h, d, tint) => R.draw(u, M.chain(M.trans(p.x + dx, y + dy, p.z), M.rotZ(0.05), M.scale(w, h, d)), { tint, shadow: false });
      box(0, 0, 0.46, 0.36, 0.13, [1, 0.97, 0.86]); for (const [dy, w] of [[0.08, 0.34], [0, 0.36], [-0.08, 0.2]]) box(-(0.36 - w) / 2, dy, w, 0.018, 0.136, [0.36, 0.28, 0.22]);
    },
    /* ---------- 边上那一小条 ---------- */
    paint() {
      const g = this.go, sig = g ? this.status() + g.out : ''; if (sig === this.sig) return; this.sig = sig;
      const el = $('awTa'); document.body.classList.toggle('taout', !!(g && g.out)); if (!el) return; el.hidden = !g; if (!g) return;
      $('awTaT').textContent = this.status(); $('awTake').hidden = $('awTaN').hidden = !g.out;
    },
    // 出了营地以后，键盘只留看的和「我来开」；返回 true 表示这个键到此为止
    key(k) { if (!this.out()) return false; if (k === 'e') { this.take(); return true; } return !['Escape', 'j', 'm', 'v', 'c', '1', '2', '3', '/', '?'].includes(k); },
    // 沙盒：当作已经 min 分钟没动
    idle(min) { if (!G.SANDBOX) return false; act = Date.now() - min * MIN; armed = true; this.watch(); return this.on(); }
  };

  const el = document.createElement('div'); el.id = 'awTa'; el.hidden = true;
  el.innerHTML = '<span id="awTaT" role="status"></span><button type="button" id="awTaN"></button><button type="button" id="awTake"></button>'; (document.getElementById('hud') || document.body).appendChild(el);
  { const n = $('awTaN'), b = $('awTake'); if (n) { n.textContent = tt('便条', 'Note'); n.onclick = () => Out.openNote(); } if (b) { b.textContent = tt('我来开', 'I’ll drive'); b.onclick = () => Out.take(); } }
  const css = document.createElement('style');
  css.textContent = '#awTa{position:absolute;right:14px;top:46%;z-index:5;display:flex;flex-direction:column;align-items:flex-end;gap:6px;max-width:min(230px,56vw);pointer-events:none}#awTa[hidden],#awTa [hidden]{display:none}#awTaT{padding:6px 11px;border-radius:3px;background:rgba(253,245,227,.92);color:var(--ink);font:500 15px/1.35 var(--hand);box-shadow:var(--card);text-align:right;text-wrap:balance}' +
    '#awTa button{pointer-events:auto;min-height:44px;padding:0 14px;border:0;border-radius:10px;background:rgba(251,245,231,.95);color:#2c4537;font:600 13px/1.2 var(--body);cursor:pointer;box-shadow:0 1px 0 rgba(92,62,32,.16)}#awTa #awTake{color:#b44d1c}#awTa button:focus-visible{outline:2px solid #b44d1c;outline-offset:2px}' +
    'body.taout #stick,body.taout #tbtns,body.taout #prompt,body.taout #bAuto{display:none!important}' +
    '.awnote{position:relative;width:min(420px,86vw);margin:auto;box-sizing:border-box;padding:46px 30px 40px;background:#fdf3cf;border-radius:3px 12px 4px 9px;transform:rotate(-1.2deg);box-shadow:0 6px 18px rgba(42,30,18,.3);color:#3d2f22}.awnote p.hand{margin:0;font:500 26px/1.5 var(--hand);overflow-wrap:anywhere}.awnote .x{position:absolute;right:6px;top:4px;min-width:44px;min-height:44px}';
  document.head.appendChild(css);
  for (const ev of ['keydown', 'pointerdown', 'wheel', 'touchstart']) window.addEventListener(ev, () => Out.touch(), { capture: true, passive: true });
  window.addEventListener('pointermove', () => { if (Out.go) return; act = Date.now(); armed = true; }, { capture: true, passive: true });   // 鼠标动了说明人在；TA 正往外走时，碰到鼠标不打断
  setInterval(() => { try { Out.watch(); } catch (e) { console.error(e); } }, 1000);
  if (window.Vanilo) { const V = window.Vanilo; V.idle = (min) => Out.idle(min); for (const k of ['go', 'stop', 'act', 'goto']) { const f = V[k]; if (f) V[k] = function () { Out.touch(); return f.apply(this, arguments); }; } }   // agent 在操作，也不算没动
})();
