/* 慢慢开 · 座舱屏幕：仪表（速度、油量、指示灯）与中控车机（导航 / 倒车雷达）
   两块屏都用 2D 画布实时绘制，再作为贴图贴到座舱里的四边形上，所以会被方向盘和手正常遮挡。 */
'use strict';
(function () {
  const M = G.M, clamp = G.clamp;
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const FONT = '"PingFang SC","Microsoft YaHei",sans-serif';
  const D = G.Dash = {
    t: 0, beepT: 0, radar: 99,
    init() { this.cl = mk(512, 192); this.nv = mk(384, 256); this.clTex = G.R.canvasTex(this.cl); this.nvTex = G.R.canvasTex(this.nv); },
    // 倒车雷达：从车尾往后扫，返回最近障碍的距离（米）
    scanRear() {
      const C = G.Car, W = G.W, s = Math.sin(C.yaw), c = Math.cos(C.yaw); let best = 99;
      for (const lat of [-0.85, 0, 0.85]) for (let d = 0.2; d <= 4.2 && d < best; d += 0.2) {
        const x = C.x - s * (2.85 + d) + c * lat, z = C.z - c * (2.85 + d) - s * lat;
        let hit = W.WATER - W.h(x, z) > 0.3;
        if (!hit) { const p = W.push(x, z, 0.45); hit = Math.hypot(p[0], p[1]) > 0.001; }
        if (!hit) for (const o of G.dynCircles) if (Math.hypot(x - o.x, z - o.z) < o.r) { hit = true; break; }
        if (hit) best = d;
      }
      return best;
    },
    update(dt, driving) {
      this.t += dt; const C = G.Car;
      this.rev = driving && (C.reversing || (G.inp.th < -0.1 && Math.abs(C.v) < 1.5));
      this.radar = this.rev ? this.scanRear() : 99;
      if (this.rev && this.radar < 2.4) { this.beepT -= dt; if (this.beepT <= 0) { this.beepT = this.radar < 0.5 ? 0.1 : 0.12 + this.radar * 0.22; G.A.tone(this.radar < 0.5 ? 1480 : 1180, 0.06, 'sine', 0.06); } } else this.beepT = 0;
    },
    drawCluster() {
      const x = this.cl.getContext('2d'), C = G.Car, S = G.S, W = 512, H = 192, kmh = Math.abs(C.v) * 3.6;
      x.fillStyle = '#16141c'; x.fillRect(0, 0, W, H);
      const dial = (cx, cy, r, frac, labels, col, title) => {
        const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25, a = a0 + (a1 - a0) * clamp(frac, 0, 1);
        x.lineWidth = 7; x.strokeStyle = '#2c2934'; x.beginPath(); x.arc(cx, cy, r, a0, a1); x.stroke();
        x.strokeStyle = col; x.beginPath(); x.arc(cx, cy, r, a0, a); x.stroke();
        x.fillStyle = '#c9c1b0'; x.font = '15px ' + FONT; x.textAlign = 'center'; x.textBaseline = 'middle';
        labels.forEach((t, i) => { const b = a0 + (a1 - a0) * i / (labels.length - 1); x.fillText(t, cx + Math.cos(b) * (r - 22), cy + Math.sin(b) * (r - 22)); x.fillRect(cx + Math.cos(b) * (r - 6) - 1.5, cy + Math.sin(b) * (r - 6) - 1.5, 3, 3); });
        x.strokeStyle = '#ff5a3c'; x.lineWidth = 4; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(a) * (r - 8), cy + Math.sin(a) * (r - 8)); x.stroke();
        x.fillStyle = '#ff5a3c'; x.beginPath(); x.arc(cx, cy, 6, 0, 7); x.fill();
        x.fillStyle = '#8a8296'; x.font = '13px ' + FONT; x.fillText(title, cx, cy + r * 0.62);
      };
      dial(118, 100, 78, kmh / 100, ['0', '20', '40', '60', '80', '100'], C.boost > 0.3 ? '#ffb13d' : '#7fd6c8', 'km/h');
      x.fillStyle = '#fff3da'; x.font = 'bold 30px ' + FONT; x.textAlign = 'center'; x.fillText(Math.round(kmh), 118, 128);
      const fuel = S.fuel == null ? 100 : S.fuel;
      dial(394, 100, 78, fuel / 100, ['E', '¼', '½', '¾', 'F'], fuel < 15 ? '#ff5a3c' : '#9cc36b', '油量 ' + Math.round(fuel) + '%');
      // 中间指示灯
      const lamp = (cx, cy, on, col, draw) => { x.globalAlpha = on ? 1 : 0.18; x.fillStyle = col; x.strokeStyle = col; draw(cx, cy); x.globalAlpha = 1; };
      const arrow = (dir) => (cx, cy) => { x.beginPath(); x.moveTo(cx + dir * 14, cy); x.lineTo(cx - dir * 2, cy - 11); x.lineTo(cx - dir * 2, cy - 4); x.lineTo(cx - dir * 14, cy - 4); x.lineTo(cx - dir * 14, cy + 4); x.lineTo(cx - dir * 2, cy + 4); x.lineTo(cx - dir * 2, cy + 11); x.closePath(); x.fill(); };
      lamp(226, 40, C.sigL && C.blinkOn, '#5fe27a', arrow(-1)); lamp(286, 40, C.sigR && C.blinkOn, '#5fe27a', arrow(1));
      lamp(256, 82, C.headOn, '#7fb4ff', (cx, cy) => { x.beginPath(); x.arc(cx + 2, cy, 10, -Math.PI / 2, Math.PI / 2); x.closePath(); x.fill(); for (let i = -1; i <= 1; i++) x.fillRect(cx - 18, cy + i * 6 - 1.5, 10, 3); });
      lamp(226, 122, fuel < 15 && (this.t * 2 % 1 < 0.6), '#ffb13d', (cx, cy) => { x.fillRect(cx - 8, cy - 10, 12, 20); x.fillRect(cx + 5, cy - 6, 4, 12); });
      lamp(286, 122, C.boost > 0.3, '#ffb13d', (cx, cy) => { x.font = 'bold 16px ' + FONT; x.textAlign = 'center'; x.fillText('加速', cx, cy); });
      x.fillStyle = '#fff3da'; x.font = 'bold 26px ' + FONT; x.textAlign = 'center'; x.fillText(C.v < -0.05 ? 'R' : Math.abs(C.v) < 0.05 ? 'P' : 'D', 256, 166);
      G.R.updateTex(this.clTex, this.cl);
    },
    drawNav() {
      const x = this.nv.getContext('2d'), W = 384, H = 256, C = G.Car;
      x.fillStyle = '#101418'; x.fillRect(0, 0, W, H);
      if (this.rev) {
        // 倒车雷达：车尾俯视 + 三档距离弧
        x.fillStyle = '#1c2a2c'; x.fillRect(0, 0, W, H);
        x.fillStyle = '#d9d2c2'; x.fillRect(W / 2 - 46, 14, 92, 70); x.fillStyle = '#e5483c'; x.fillRect(W / 2 - 46, 78, 18, 6); x.fillRect(W / 2 + 28, 78, 18, 6);
        const d = this.radar, zone = d < 0.6 ? 3 : d < 1.4 ? 2 : d < 2.4 ? 1 : 0, cols = ['#5fe27a', '#ffd25a', '#ff5a3c'];
        for (let i = 0; i < 3; i++) { const lit = zone >= 3 - i; x.strokeStyle = lit ? cols[2 - i] : '#2f3e40'; x.lineWidth = 14; x.beginPath(); x.arc(W / 2, 34, 70 + i * 30, Math.PI * 0.28, Math.PI * 0.72); x.stroke(); }
        x.fillStyle = '#fff3da'; x.font = 'bold 30px ' + FONT; x.textAlign = 'center'; x.textBaseline = 'middle';
        x.fillText(d < 4.2 ? d.toFixed(1) + ' m' : '后方无障碍', W / 2, 196);
        x.fillStyle = '#8fa3a3'; x.font = '15px ' + FONT; x.textAlign = 'left'; x.fillText('倒车雷达', 14, 22);
      } else {
        // 导航：车头朝上的小地图 + 去当前任务目标的方向线
        const base = G.UI.miniBase, S = G.UI.miniS, Z = 2.4;
        x.save(); x.translate(W / 2, H * 0.62); x.rotate(Math.atan2(Math.sin(C.yaw), -Math.cos(C.yaw)) + Math.PI); x.scale(Z, Z); x.translate(-(150 - C.x * S), -(150 - C.z * S));
        x.globalAlpha = 0.92; x.drawImage(base, 0, 0); x.globalAlpha = 1;
        const q = G.quest(), t = q && q.target ? q.target() : null;
        if (t) { x.strokeStyle = '#ff8a3c'; x.lineWidth = 2.2 / Z * 2; x.setLineDash([3, 2]); x.beginPath(); x.moveTo(150 - C.x * S, 150 - C.z * S); x.lineTo(150 - t.x * S, 150 - t.z * S); x.stroke(); x.setLineDash([]); x.fillStyle = '#ff8a3c'; x.beginPath(); x.arc(150 - t.x * S, 150 - t.z * S, 3, 0, 7); x.fill(); }
        x.restore();
        x.fillStyle = '#2a2530'; x.beginPath(); x.moveTo(W / 2, H * 0.62 - 13); x.lineTo(W / 2 + 10, H * 0.62 + 10); x.lineTo(W / 2, H * 0.62 + 4); x.lineTo(W / 2 - 10, H * 0.62 + 10); x.closePath(); x.fill(); x.strokeStyle = '#fff3da'; x.lineWidth = 2; x.stroke();
        x.fillStyle = 'rgba(16,20,24,.82)'; x.fillRect(0, 0, W, 46);
        x.fillStyle = '#fff3da'; x.font = 'bold 19px ' + FONT; x.textAlign = 'left'; x.textBaseline = 'middle';
        const name = q ? q.t : '自由旅行'; x.fillText(name.length > 12 ? name.slice(0, 12) + '…' : name, 14, 24);
        if (t) { const dd = Math.hypot(t.x - C.x, t.z - C.z); x.textAlign = 'right'; x.fillStyle = '#ffb13d'; x.fillText(dd > 999 ? (dd / 1000).toFixed(1) + ' km' : Math.round(dd) + ' m', W - 14, 24); }
        const h = G.S.clock | 0, m = Math.floor((G.S.clock - h) * 60); x.fillStyle = '#8fa3a3'; x.font = '14px ' + FONT; x.textAlign = 'right'; x.fillText((h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m, W - 12, H - 14);
      }
      G.R.updateTex(this.nvTex, this.nv);
    },
    draw(body, night) {
      if (!this.clTex) return;
      const close = G.Cam.mode === 1, far = !close && Math.hypot(G.Cam.pos[0] - G.Car.x, G.Cam.pos[2] - G.Car.z) > 26;
      if (far) return;
      this.f = (this.f || 0) + 1;
      if (close || this.f % 3 === 0) { this.drawCluster(); this.drawNav(); }
      const br = 0.95 + night * 0.1;
      G.R.drawTex(this.clTex, M.chain(body, M.trans(0.45, 1.49, 1.655), M.rotY(Math.PI), M.rotX(0.1), M.scale(0.54, 0.19, 1)), br);
      G.R.drawTex(this.nvTex, M.chain(body, M.trans(0.02 + Math.sin(0.42) * -0.03, 1.58, 1.66 - Math.cos(0.42) * 0.03), M.rotY(Math.PI + 0.42), M.scale(0.45, 0.3, 1)), br);
    }
  };
})();
