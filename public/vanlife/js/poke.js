/* campEmpire · 点一点：鼠标移到小动物、营地里的东西上，描一圈半透明的白边、写出能做什么；点一下，它先回应，人再走过去做这件事。
   手机没有「移上去」，直接点。按住拖动仍然是转视角：手没怎么动、很快松开才算点。
   只调用已有的互动（和走近按 E 是同一件事），不新增玩法、不改收入。 */
(function () {
  'use strict';
  const G = window.G, M = G.M;
  const FAR = 26, SLOP = 6, HOLD = 380;
  const dist = (t) => Math.hypot(t.x - G.Me.x, t.z - G.Me.z);
  const h = (x, z) => G.W.h(x, z);
  const say = (x, y, z, s) => G.UI.sayAt(() => [x, y, z], s, 1.6, true);
  const puff = (x, y, z, n, col, r) => { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, q = Math.random() * r; G.P.spawn({ x: x + Math.cos(a) * q, y: y + (Math.random() - 0.3) * r, z: z + Math.sin(a) * q, vx: Math.cos(a) * 0.5, vy: 0.4, vz: Math.sin(a) * 0.5, grav: 1.6, drag: 1, life: 1.2 + Math.random() * 0.6, s0: 0.09, s1: 0.04, col, a: 0.95, wob: 0.4 }); } };
  // 一个目标：x z 位置；y 离地多高是中心；rw rh 点得中的半宽半高；r top 描边的范围；label 能做什么；hi 点中时立刻的回应；reach + run 走多近、做什么
  const BUSY = { cat: ['pet', 'flee'], dog: ['fetch', 'tired', 'flee'] };   // 这些时候摸不了、扔不了（animals.js），就不描边，免得点了没反应
  function targets() {
    const W = G.W, S = G.S, Me = G.Me, L = [], on = (o) => L.push(o);
    if (G.Guitar && !G.Guitar.on) { const c = G.Guitar.crate(); on({ id: 'guitar', x: c.x, z: c.z, y: 0.55, rw: 0.6, rh: 0.6, r: 0.66, top: 1.5, label: tt('弹琴', 'Play guitar'), hi: () => G.Guitar.snd.pluck(196, 0, 0.5), reach: 2.2, run: () => G.Guitar.start() }); }
    if (G.Pets && G.Pets.ready() && !G.Pets.off) for (const a of G.Pets.LIST) {
      if (a.hide || a.h > 0.1 || BUSY[a.id] && BUSY[a.id].includes(a.st)) continue; const o = { id: a.id, x: a.x, z: a.z, y: 0.3, rw: 0.45, rh: 0.42, r: 0.75, top: 1.1 };
      if (a.id === 'cat') on(Object.assign(o, { label: tt('摸摸它', 'Pet the cat'), hi: () => { G.A.play('pop'); say(a.x, h(a.x, a.z) + 0.8, a.z, tt('喵？', 'Meow?')); }, reach: 1.5, run: () => G.Pets.pet() }));
      else if (a.id === 'dog') on(Object.assign(o, { y: 0.4, rw: 0.55, rh: 0.5, r: 0.95, top: 1.3, label: tt('扔根树枝', 'Throw a stick'), hi: () => { G.A.pet('bark', 0.5); say(a.x, h(a.x, a.z) + 1, a.z, tt('汪！', 'Woof!')); }, reach: 3.2, run: () => { Me.yaw = Math.atan2(a.x - Me.x, a.z - Me.z); return G.Pets.throwStick(); } }));
      else on(Object.assign(o, { y: 0.2, rw: 0.35, rh: 0.3, r: 0.5, top: 0.8, label: tt('打个招呼', 'Say hello'), hi: () => { G.A.pet('chitter', 0.5); say(a.x, h(a.x, a.z) + 0.6, a.z, tt('吱！', 'Chirp!')); } }));
    }
    const X = G.Xmas;
    if (X && X.on) {
      const D = X.deer, sl = X.sleigh(); on({ id: 'mount', x: D.x, z: D.z, y: 1, rw: sl ? 1.4 : 0.9, rh: 1.1, r: sl ? 2.9 : 1.5, top: 2.9, label: sl ? tt('坐雪橇', 'Ride the sleigh') : tt('骑驯鹿', 'Ride Jingle'), hi: () => G.A.play('pop'), reach: X.RIDE.near - 0.4, run: () => X.mount() });
      X.HERD.forEach((q, i) => on({ id: 'deer' + i, x: q.x, z: q.z, y: 1, rw: 0.8, rh: 1, r: 1.5, top: 2.7, label: tt('打个招呼', 'Say hello'), hi: () => { q.hi = 1.4; G.A.play('pop'); say(q.x, h(q.x, q.z) + 2.5, q.z, tt('哼～', 'Snort!')); } }));
      X.MEN.forEach((q, i) => on({ id: 'snowman' + i, x: q.x, z: q.z, y: 0.9, rw: 0.6, rh: 0.95, r: 1, top: 2.6, label: tt('拍拍雪人', 'Pat the snowman'), hi: () => { G.A.play('step'); puff(q.x, h(q.x, q.z) + 1.5, q.z, 22, [0.97, 0.98, 1], 0.6); say(q.x, h(q.x, q.z) + 2.4, q.z, tt('圣诞快乐', 'Merry Christmas')); } }));
      const T = X.TREE; on({ id: 'xtree', x: T.x, z: T.z, y: 3, rw: 1.6, rh: 3, r: 2.7, top: 8, label: tt('点亮圣诞树', 'Light up the tree'), hi: () => { G.A.play('chime'); for (let i = 0; i < 60; i++) { const a = Math.random() * 6.28, y = Math.random() * 5, r = 2 - y * 0.3; G.P.spawn({ x: T.x + Math.cos(a) * r, y: h(T.x, T.z) + 1 + y, z: T.z + Math.sin(a) * r, vy: 0.5, life: 1 + Math.random(), s0: 0.16, s1: 0.32, col: [1, 0.8, 0.45], a: 0.6, add: true }); } } });
    }
    for (const e of G.Guests.list) if (e.st === 'parked' && e.cx != null && !e.friend) on({ id: 'guest', key: e, x: e.cx, z: e.cz, y0: e.cyy || 0, y: 0.85, rw: 0.45, rh: 0.9, r: 0.8, top: 2, label: tt('打招呼', 'Say hi'), hi: () => { e.wave = 1.6; }, reach: 6, run: () => { Me.yaw = Math.atan2(e.cx - Me.x, e.cz - Me.z); Me.doWave(); } });
    const F = W.FIRE, lit = G.fireLit(); on({ id: 'fire', x: F.x, z: F.z, y: 0.4, rw: 0.9, rh: 0.6, r: 1.15, top: 1.1, label: lit ? tt('坐到火边', 'Sit by the fire') : tt('生火（要 3 捆柴）', 'Light a fire (3 bundles)'), hi: () => puff(F.x, h(F.x, F.z) + 0.4, F.z, 8, [1, 0.7, 0.3], 0.4), reach: 3.6, run: () => lit ? Me.sit(W.SEAT) : G.lightFire() });
    const J = W.JAR; on({ id: 'jar', x: J.x, z: J.z, y: 1.1, rw: 0.55, rh: 0.8, r: 0.6, top: 2.5, label: S.pending > 0 ? tt('收取 ', 'Collect ') + S.pending + tt(' 金', ' gold') : tt('铁皮罐', 'Tin jar'), hi: () => G.A.play('pop'), reach: 2.4, run: () => G.collect() });
    const H = W.HOOK; on({ id: 'hook', x: H.x, z: H.z, y: 0.7, rw: 0.4, rh: 0.8, r: 0.6, top: 1.8, label: G.hookPrompt().t, hi: () => G.A.play('step'), reach: 1.9, run: () => G.hookPrompt().fn() });
    const C = G.Car; on({ id: 'van', x: C.x, z: C.z, y: 1.3, rw: 1.7, rh: 1.3, r: 3.7, top: 4, label: tt('上车', 'Get in'), hi: () => G.A.play('pop'), reach: 3.3, run: () => { G.Cam.off = 0; return Me.enterVan(); } });
    return L;
  }
  const P = G.Poke = {
    at: null, hot: null, go: null, k: 0, flash: 0, FAR, targets,
    // 只在自己走着、坐着的时候：开车、骑鹿、开着面板、上下车途中都不描
    can() { const Me = G.Me; return G.playing && !G.UI.modal && !G.Cam.inside && !G.Act && !G.snapReq && !Me.tr && (Me.mode === 'walk' || (Me.mode === 'sit' && !Me.sitAt.guitar && !Me.sitAt.act)); },
    // 屏幕上这一点指着谁：离镜头最近的优先
    pick(sx, sy) {
      if (!this.can()) return null; let best = null, bd = 1e9;
      for (const t of targets()) {
        if (dist(t) > FAR) continue; const y = (t.y0 == null ? h(t.x, t.z) : t.y0) + t.y, a = G.R.project(t.x, y, t.z), b = G.R.project(t.x, y + 1, t.z); if (!a || !b) continue;
        const u = Math.max(4, Math.hypot(b[0] - a[0], b[1] - a[1])), rw = Math.max(16, t.rw * u * 1.1), rh = Math.max(16, t.rh * u * 1.1), q = ((sx - a[0]) / rw) ** 2 + ((sy - a[1]) / rh) ** 2;
        if (q <= 1 && a[2] < bd) { bd = a[2]; best = t; }
      }
      return best;
    },
    same: (a, b) => !!a && !!b && a.id === b.id && a.key === b.key,
    find(t) { return targets().find(q => this.same(q, t)) || null; },
    // 点中了：先回应，再走过去；坐着的先站起来
    act(t) {
      if (!t || !this.can()) return false; this.flash = 1; if (t.hi) t.hi();
      if (!t.run) return true; if (dist(t) <= t.reach) { this.go = null; this.stand(); t.run(); return true; }
      this.stand(); this.go = { t, best: dist(t), still: 0 }; return true;
    },
    stand() { if (G.Me.mode === 'sit') G.Me.stand(); },
    // 每帧：没在走就返回 null；在走就给出油门和方向（和摇杆同一套）。玩家自己一推方向就让开
    steer(dt, th, st) {
      const g = this.go; if (!g) return null; const Me = G.Me;
      if (th || st || !this.can() || Me.mode !== 'walk') { this.go = null; return null; }
      const t = this.find(g.t); if (!t) { this.go = null; return null; }   // 走到一半它不在了
      const d = dist(t); if (d <= t.reach) { this.go = null; t.run(); return null; }
      if (d < g.best - 0.05) { g.best = d; g.still = 0; } else if ((g.still += dt) > 1.6) { this.go = null; G.UI.toast(tt('这边过不去，绕近一点再点。', 'Something is in the way. Walk a bit closer and click again.')); return null; }
      const dx = (t.x - Me.x) / d, dz = (t.z - Me.z) / d;
      if (G.Cam.mode === 1) { const a = G.angDiff(Me.yaw, Math.atan2(dx, dz)); return { th: Math.abs(a) < 0.7 ? 1 : 0, st: Math.max(-1, Math.min(1, a * 2)), run: d > 9 }; }
      const y = G.Cam.yaw, s = Math.sin(y), c = Math.cos(y); return { th: dx * s + dz * c, st: dx * c - dz * s, run: d > 9 };
    },
    bind(cv) {
      let dn = null;
      cv.addEventListener('pointerdown', (e) => { dn = dn ? { n: 2 } : { n: 1, id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp }; });
      cv.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') this.at = e.buttons ? null : [e.clientX, e.clientY]; });
      cv.addEventListener('pointerleave', () => { this.at = null; });
      cv.addEventListener('pointercancel', () => { dn = null; });
      cv.addEventListener('pointerup', (e) => { const d = dn; dn = null; if (!d || d.n > 1 || d.id !== e.pointerId || Math.hypot(e.clientX - d.x, e.clientY - d.y) > SLOP || e.timeStamp - d.t > HOLD) return;
        const t = this.pick(e.clientX, e.clientY); if (t) { this.hot = t; this.act(t); } });
      this.cv = cv; this.el = document.getElementById('pokeTag');
    },
    // 每帧画之前：定下描谁；边和字都淡入淡出
    tick(dt) {
      const t = this.at ? this.pick(this.at[0], this.at[1]) : this.go ? this.find(this.go.t) : null, was = this.hot;
      if (t && !this.same(t, was)) this.k = Math.min(this.k, 0.25);
      if (t) this.hot = t; else if (was && this.can()) { const n = this.find(was); if (n) this.hot = n; }
      const want = t || this.flash > 0.02 ? 1 : 0; this.k += (want - this.k) * Math.min(1, dt * 14); this.flash = Math.max(0, this.flash - dt * 2.2);
      if (!this.can() || this.k < 0.02) { this.k = this.can() ? this.k : 0; if (!t) this.hot = null; }
      const o = this.hot, cv = this.cv; if (cv) { const c = this.at && t ? 'pointer' : ''; if (cv.style.cursor !== c) cv.style.cursor = c; }
      if (o && this.k > 0.02) { const y = o.y0 == null ? h(o.x, o.z) : o.y0; G.R.outline = { x: o.x, z: o.z, r: o.r, y0: y + 0.07, y1: y + o.top, a: Math.min(1, 0.72 * this.k + this.flash * 0.28), w: 1 + this.flash * 0.8 }; } else G.R.outline = null;
      const el = this.el; if (!el) return; const show = !!(this.at && t); el.classList.toggle('on', show); if (!show) return;
      if (el.textContent !== t.label) el.textContent = t.label; const p = G.R.project(t.x, (t.y0 == null ? h(t.x, t.z) : t.y0) + Math.min(t.top, t.y + t.rh + 0.35), t.z); if (p) el.style.transform = 'translate(-50%,-100%) translate(' + p[0].toFixed(1) + 'px,' + p[1].toFixed(1) + 'px)';
    }
  };
})();
