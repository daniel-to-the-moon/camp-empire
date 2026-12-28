/* campEmpire · 自己开过去 / 自己走过去（#299）
   只替人推摇杆：每帧改 G.inp，车和人仍走原来的物理。不瞬移、不超过手动的速度、照样烧油；到了只是停下，事情还要自己做。
   玩家一碰方向、油门或刹车就停手。车沿路网（W.route）走；人离得近直接走，远就沿路走。走不通就说一声，不硬闯。 */
'use strict';
(function () {
  const clamp = G.clamp, D = Math.hypot, CRUISE = 10;
  const Auto = G.Auto = {
    quiet: false, hold: false,   // TA 自己出门时（outing.js）：quiet 不说话、走路的人也让；hold 先停着等
    on: false, to: null, path: [], i: 0, why: '',
    who() { return G.Me.mode === 'drive' ? G.Car : G.Me; },
    /** 去 t{ x, z, name }；现在去不了返回 false，原因在 why */
    start(t) {
      const mode = G.Me.mode, P = this.who(); this.why = '';
      if (!t || !G.playing || (mode !== 'drive' && mode !== 'walk') || G.Me.tr || (G.Gar && G.Gar.busy())) { this.why = 'busy'; return false; }
      if (G.Cam.inside) { this.why = 'inside'; return false; }   // 人在车厢里：先出来，不然看着像在走、其实没动
      if (mode === 'drive' && G.S.fuel != null && G.S.fuel <= 0) { this.why = 'fuel'; return false; }
      const far = D(t.x - P.x, t.z - P.z), r = mode === 'drive' || far > 45 ? G.W.route(P.x, P.z, t.x, t.z) : [];
      if (!r) { this.why = 'noroad'; return false; }
      // 车和来访、观光的车一样靠右走（偏 G.GUEST_LANE）：对向来车被你的车挡着会一直等（Guests.blocked），所以这边不占它的道
      this.path = r.map((p, i) => { if (mode !== 'drive') return [p[0], p[1]]; const a = r[Math.max(0, i - 1)], b = r[Math.min(r.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = D(dx, dz) || 1; return [p[0] - dz / l * G.GUEST_LANE, p[1] + dx / l * G.GUEST_LANE]; });
      if (mode === 'walk' || t.spot) this.path.push([t.x, t.z]);   // 柴在路肩上，车也要开到跟前才捡得到
      if (!this.path.length) { this.why = 'noroad'; return false; }
      this.to = t; this.nav = t === G.navTo; this.mode = mode; this.i = 0; this.on = true; this.best = 1e9; this.slow = 0; this.back = 0; this.tries = 0; this.side = 1; this.wait = 0; G.UI.dirty = true; return true;
    },
    stop(why) { if (!this.on) return; this.on = false; this.why = why || 'stop'; G.UI.dirty = true; if (this.quiet) { if (this.why === 'blocked') this.why = 'stuck'; return; } if (this.why === 'arrive') G.UI.say('driver', tt('到了', 'Here we are'), 1.8); else if (this.why === 'stuck') G.UI.toast(tt('这儿过不去，你来开一段吧。', 'It is stuck here. Take over for a bit.'));
      else if (this.why === 'blocked') { this.why = 'stuck'; G.UI.toast(tt('前面一直有人有车，没让开。你来开一段吧。', 'Someone is still in the way. Take over for a bit.')); } },
    left() { const P = this.who(); let s = 0, a = [P.x, P.z]; for (let k = this.i; k < this.path.length; k++) { s += D(this.path[k][0] - a[0], this.path[k][1] - a[1]); a = this.path[k]; } return s; },
    /** readInput 之后、物理之前调用；live 为 false（开着面板）时不动 */
    tick(dt, inp, live) {
      if (!this.on || !live) return;
      if (Math.abs(inp.th) > 0.1 || Math.abs(inp.st) > 0.1 || inp.brake) { this.stop('hand'); return; }
      if (G.Me.mode !== this.mode) { this.stop('mode'); return; }
      const car = this.mode === 'drive', t = this.to, n = G.navTo;
      if (car && G.S.fuel != null && G.S.fuel <= 0) { this.stop('fuel'); return; }   // 半路没油、被拖车拖走：不再推油门，免得当成卡住倒来倒去
      if (car && G.Gar && G.Gar.busy()) { this.stop('busy'); return; }
      const P = this.who();
      // 跟着导航出发的（this.nav），导航变了要跟着变。直接给了目的地的（G.autoGo(t)）不看导航
      if (this.nav && n !== t) {
        const done = /^w_/.test(t.k || '') && G.S.wish && G.S.wish.done[t.k.slice(2)];
        if (n && n.k && n.k === t.k) {   // 同一件事换了下一步（柴捡掉一捆指下一捆、够了指火塘）：跟着改道
          if (n.x === t.x && n.z === t.z) this.to = n; else { this.on = false; if (!this.start(n)) G.UI.dirty = true; }
          return;
        }
        // 导航没了：快到时是 G.navTick 自己收起的（车 12 米、人 4 米，看日出 13 米），照样开到；指着柴时是这件事做完了；其余是玩家取消
        if (!n && !t.spot && D(t.x - P.x, t.z - P.z) < (car ? 14 : 5)) this.nav = false;
        else { this.stop(!n && done ? 'arrive' : 'stop'); return; }   // 另选了目的地也停：选导航不等于让车出发，要去再点一次「自己开」
      }
      if (this.hold) { inp.brake = car; this.slow = 0; return; }
      const L = this.path, last = L.length - 1;
      const reach = car ? 5 : 1.6; while (this.i < last && D(L[this.i][0] - P.x, L[this.i][1] - P.z) < reach) this.i++;
      // 抄近：下一个路点已经比这个近，就直接看下一个
      while (this.i < last && D(L[this.i + 1][0] - P.x, L[this.i + 1][1] - P.z) < D(L[this.i][0] - P.x, L[this.i][1] - P.z)) this.i++;
      const left = this.left(), end = D(L[last][0] - P.x, L[last][1] - P.z);
      if (this.i === last && end < (car ? (t.spot ? 1.5 : 3.5) : 1.3)) { inp.brake = car; if (!car || Math.abs(P.v) < 0.3) this.stop('arrive'); return; }
      // 前进得了没有：剩下的路 2 秒没变短就算卡住
      if (left < this.best - 0.4) { this.best = left; this.slow = 0; } else if (!this.wait) this.slow += dt;
      if (!car && this.i === last && end < 3 && this.slow > 0.5) { this.stop('arrive'); return; }   // 火塘、水电桩这类实心的东西走不进 1.3 米：贴到跟前也算到
      if (car) this.drive(dt, inp, L, last, left, end); else this.walk(dt, inp, L);
    },
    drive(dt, inp, L, last, left, end) {
      const C = G.Car, camp = this.quiet && C.z > -52 && Math.abs(C.x) < 16 && C.z < 20, ahead = camp ? 4 : clamp(Math.abs(C.v) * 0.8, 4.5, 11);   // TA 自己进出营地：慢慢开、贴着自己那条道，好和来访的车错开
      let k = this.i, a = L[k]; while (k < last && D(L[k][0] - C.x, L[k][1] - C.z) < ahead) a = L[++k];
      const off = G.angDiff(C.yaw, Math.atan2(a[0] - C.x, a[1] - C.z));
      // 车头、车尾各看一段：有人有车就踩住刹车，绝不顶上去
      const s = Math.sin(C.yaw), c = Math.cos(C.yaw), gap = 4 + Math.abs(C.v) * 0.9; let block = false, rear = false;
      for (const q of G.dynCircles) { const x = q.x - C.x, z = q.z - C.z, f = x * s + z * c, l = x * c - z * s; if (Math.abs(l) >= 1.2 + q.r) continue; if (f > 1.5 && f < gap + 2.5) block = true; if (f < -1.5 && f > -gap - 2.5) rear = true; }
      if (this.quiet && !block) for (let d = 0.6; d < gap && !block; d += 1.4) block = G.Routines.blocks(C, C.x + s * d, C.z + c * d);
      if (this.back > 0) { this.back -= dt; if (rear) inp.brake = true; else { inp.th = -0.8; inp.st = -Math.sign(off || 1) * this.side; } if (this.back <= 0) { this.slow = 0; this.best = left; } return; }
      if (this.slow > 2.2) { if (++this.tries > 6) { this.stop('stuck'); return; } this.back = 1.6 + this.tries * 0.25; this.side = this.tries % 3 ? 1 : -1; return; }
      // 弯前慢、终点前慢；前面有车或人就停下等
      const b = L[Math.min(last, k + 3)], bend = Math.abs(G.angDiff(Math.atan2(a[0] - C.x, a[1] - C.z), Math.atan2(b[0] - a[0], b[1] - a[1]))) * (k + 1 < last ? 1 : 0);
      let want = Math.min(camp ? 5 : CRUISE, CRUISE / (1 + bend * 1.6 + Math.abs(off) * 2.4), 1.6 + left * 0.45); want = Math.max(want, 2.2);
      // 前面有人有车就一直踩住刹车，绝不顶上去；就差几步的算到了；等了 15 秒还不让开就交还给玩家
      // （来访的车被你的车挡着会一直等，Guests.blocked，两边顶住时等下去也没用）
      this.wait = block ? this.wait + dt : 0;
      if (block) { inp.brake = true; if (Math.abs(C.v) < 0.3 && left < 10) this.stop('arrive'); else if (this.wait > 15) this.stop('blocked'); return; }
      inp.st = clamp(off * 2.6, -1, 1); inp.th = C.v > want + 1 ? -0.5 : clamp((want - C.v) * 0.7, 0, 1);
    },
    walk(dt, inp, L) {
      const M = G.Me, a = L[this.i], fp = G.Cam.mode === 1; let h = Math.atan2(a[0] - M.x, a[1] - M.z);
      if (this.back > 0) { this.back -= dt; h += this.side * 1.35; if (this.back <= 0) { this.slow = 0; this.best = this.left(); } }
      else if (this.slow > 0.9) { if (++this.tries > 10) { this.stop('stuck'); return; } this.side = -this.side; this.back = 0.5 + this.tries * 0.22; }
      if (fp) { const o = G.angDiff(M.yaw, h); inp.st = clamp(o * 2, -1, 1); inp.th = Math.abs(o) < 0.7 ? 1 : 0; } else { const o = h - G.Cam.yaw; inp.th = Math.cos(o); inp.st = Math.sin(o); }
      inp.run = this.left() > 14;
    }
  };
})();
