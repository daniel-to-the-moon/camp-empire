/* campEmpire · 头顶的小符号（用户 2026-12-25）：手机上 NPC 不再挂文字，头上飘一个立体的小东西——
   灯泡：TA 想叫你一起做点什么；对话泡：TA 说了句话。点一下才翻出那句话，几秒后收回。
   电脑上照旧显示文字。这里只管画和点，话是谁说的、说什么都没有改。 */
'use strict';
(function () {
  const M = G.M, OPEN = 4, PX = 42, hex = (h) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  const K = G.Marks = {
    list: [], pool: [], t: 0, meshes: null,
    on() { return G.touchUI(); },
    // 玩家正跟 TA 一起做事、搭车时，话照常直接显示：那是对话，不是打扰
    quiet() { return this.on() && !G.Act && G.Me.mode !== 'ride' && G.Me.mode !== 'sit'; },
    // 模型都是 1 高、脚在 0
    build() {
      const Y = hex('#ffcf45'), L = hex('#ffe48f'), S = hex('#8b8f8c'), D = hex('#4a4f4c'), C = hex('#fff6e0'), I = hex('#2f5a49'), O = hex('#ee6c33'); let g = new G.Geo();
      g.cyl(0, 0.05, 0, 0.07, 0.12, 0.07, 10, D); g.cyl(0, 0.13, 0, 0.16, 0.16, 0.07, 10, S); g.cyl(0, 0.2, 0, 0.13, 0.13, 0.05, 10, D); g.cyl(0, 0.27, 0, 0.17, 0.17, 0.08, 10, S);
      g.cyl(0, 0.38, 0, 0.17, 0.27, 0.14, 10, Y, { e: 0.55 }); g.cyl(0, 0.52, 0, 0.27, 0.34, 0.14, 10, Y, { e: 0.6 }); g.cyl(0, 0.66, 0, 0.34, 0.33, 0.14, 10, Y, { e: 0.6 }); g.cyl(0, 0.79, 0, 0.33, 0.23, 0.12, 10, L, { e: 0.6 }); g.cyl(0, 0.89, 0, 0.23, 0.09, 0.08, 10, L, { e: 0.65 });
      const bulb = g.build();
      g = new G.Geo(); g.box(0, 0.6, 0, 0.98, 0.42, 0.3, C, { e: 0.35 }); g.box(0, 0.6, 0, 0.84, 0.6, 0.3, C, { e: 0.35 }); g.box(-0.2, 0.22, 0, 0.26, 0.22, 0.2, C, { e: 0.35, bx: 0.15, bz: 0.5 });
      for (const x of [-0.26, 0, 0.26]) g.box(x, 0.6, 0, 0.14, 0.14, 0.38, x ? I : O, { e: 0.2 });
      return { bulb, talk: g.build() };
    },
    // 每帧由 ui.js 报上来：key 是哪一个，p 是头顶位置，text 点开看到的话，open 点开
    begin() { this.list.length = 0; },
    add(key, kind, p, text, open) { const q = this.list.find(o => Math.hypot(o.p[0] - p[0], o.p[2] - p[2]) < 0.9); const m = { key, kind, p, text, open };
      // 又邀请又说话：只留灯泡，点开说正事。连说两句：ui.js 按先后报上来，留后说的那句
      if (!q) this.list.push(m); else if (q.kind === 'talk' && kind === 'talk') Object.assign(q, m); },
    // 点开新的一句，同一个人还没点开的旧话就作废（同一个人的话挂在同一点上，0.3 米内才算）；旁边别人的话留着，接着能点
    openTalk(b, all) { for (const o of all) if (o !== b && o.quiet && o.p && Math.hypot(o.p[0] - b.p[0], o.p[2] - b.p[2]) < 0.3) o.t = 0; b.quiet = 0; b.t = OPEN; },
    // 点得中的地方：至少 48 像素见方，盖在符号上，读屏也念得出来
    place() {
      const box = document.getElementById('bubbles'); let n = 0;
      for (const m of this.list) {
        const a = G.R.project(m.p[0], m.p[1], m.p[2]), b = a && G.R.project(m.p[0], m.p[1] + 1, m.p[2]); m.s = 0; if (!a || !b) continue;
        const u = Math.max(1, Math.hypot(b[0] - a[0], b[1] - a[1])); m.s = Math.min(3.2, Math.max(0.4, PX / u)); const h = m.s * u, y = a[1] - h / 2; if (a[0] < 20 || a[0] > innerWidth - 20 || y < 50 || y > innerHeight - 30) continue;
        let e = this.pool[n]; if (!e) { e = this.pool[n] = document.createElement('button'); e.className = 'mk3'; e.onclick = () => { const o = e.m; if (o) { G.A.play('pop'); o.open(); } }; box.appendChild(e); }
        n++; e.m = m; if (e.txt !== m.text) { e.txt = m.text; e.setAttribute('aria-label', m.text); } e.style.display = ''; e.style.left = a[0].toFixed(1) + 'px'; e.style.top = y.toFixed(1) + 'px';
      }
      for (let i = n; i < this.pool.length; i++) { this.pool[i].style.display = 'none'; this.pool[i].m = null; }
    },
    /* 顺着视线挪到镜头前 1.8 m、按比例缩小：画面上的位置和大小不变，但不会被帐子、车挡住。要用这一帧的镜头 */
    draw(dt, cam) {
      if (!this.list.length || G.snapReq) return; this.t += dt; const W = this.meshes || (this.meshes = this.build()), c = cam.pos;
      for (const m of this.list) { if (!m.s) continue; const bob = Math.sin(this.t * 2.6 + m.p[0]) * 0.05 * m.s, f = Math.min(1, 1.8 / Math.max(0.1, Math.hypot(m.p[0] - c[0], m.p[1] - c[1], m.p[2] - c[2]))), face = Math.atan2(c[0] - m.p[0], c[2] - m.p[2]);
        G.R.draw(W[m.kind], M.chain(M.trans(c[0] + (m.p[0] - c[0]) * f, c[1] + (m.p[1] + bob - c[1]) * f, c[2] + (m.p[2] - c[2]) * f), M.rotY(m.kind === 'bulb' ? this.t * 1.3 : face + Math.sin(this.t * 1.7) * 0.35), M.scale(m.s * f, m.s * f, m.s * f)), { shadow: false, fog: 0.2, emitMul: 1 }); }
    },
    OPEN,
    svg: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M12 3a6.500 6.500 0 0 0-3.700 11.800V17h7.400v-2.200A6.500 6.500 0 0 0 12 3Z" fill="#ffcf45" stroke="#2c4537" stroke-width="1.500"/><path d="M9.200 19.500h5.600M10.500 21.700h3" stroke="#2c4537" stroke-width="1.700" stroke-linecap="round"/></svg>'
  };
})();
