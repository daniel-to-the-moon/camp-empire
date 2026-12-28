/* 慢慢开 · 座舱屏幕：仪表（速度、油量、指示灯）与中控车机（导航 / 倒车雷达）
   两块屏都用 2D 画布实时绘制，再作为贴图贴到座舱里的四边形上，所以会被方向盘和手正常遮挡。 */
'use strict';
(function () {
  const M = G.M, clamp = G.clamp, damp = G.damp;
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const FONT = ({ 'zh-Hant': '"PingFang TC","Microsoft JhengHei","Noto Sans TC","Noto Sans CJK TC",', ja: '"Hiragino Sans","Yu Gothic UI","Meiryo","Noto Sans JP","Noto Sans CJK JP",', ko: '"Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR","Noto Sans CJK KR",' }[G.LANG] || '"PingFang SC","Microsoft YaHei","Noto Sans SC","Noto Sans CJK SC",') + 'sans-serif';
  const D = G.Dash = {
    t: 0, beepT: 0, radar: 99,
    init() {
      this.cl = mk(512, 192); this.nv = mk(384, 256); this.clTex = G.R.canvasTex(this.cl); this.nvTex = G.R.canvasTex(this.nv);
      try { const q = new URLSearchParams(location.search).get('mirror'); if (q === '0') G.R.rear.off = true; } catch (e) { /* 没有地址参数也行 */ }
    },
    /* —— 后视画面：外后视镜、流媒体内后视镜、倒车影像 ——
       什么时候渲、多久渲一次在这里定；怎么渲在 core.js 的 G.R.rear。
       tier：0 正常，1 吃力（降分辨率、关阴影后仍慢）→ 频率减半，2 很卡 → 镜子停用，只在倒车时出影像 */
    pipOn: false, tier: 0, mirrorsLive: false,
    rearPlan(driving) {
      const RV = G.R.rear, C = G.Car, Cam = G.Cam;
      const fps = G.fps || 60; this.tier = (G.R.scale <= 0.62 && !G.R.shadowOn) ? (fps < 22 ? 2 : 1) : 0;
      const near = Math.hypot(Cam.pos[0] - C.x, Cam.pos[2] - C.z) < 18;
      // #149：没有独立小窗。倒车或按 R 时，画面只出现在中控屏上，所以要离座舱够近才渲
      const pip = driving && !G.UI.modal && (this.rev || this.pipOn) && (Cam.mode === 1 || near);
      this.screenRear = pip;
      const mirrors = driving && this.tier < 2 && (Cam.mode === 1 || (Cam.mode === 0 && near));
      this.mirrorsLive = mirrors && !RV.off;
      RV.every = (pip || Cam.mode === 1 ? 2 : 4) * (this.tier ? 2 : 1);
      RV.pip = null;
      if (!(pip || mirrors) || RV.off || !C.rs || !C.rs.bodyM) { RV.cam = null; return; }
      // 车尾牌照上方的摄像头：平时平视（给后视镜），倒车时往下压，看得见车尾地面
      this.camPitch = damp(this.camPitch == null ? -0.08 : this.camPitch, this.rev ? -0.42 : -0.08, 4, 1 / 60);
      const b = C.rs.bodyM, p = this.camPitch, pos = M.tp(b, 0, 1.35, -2.9), tgt = M.tp(b, 0, 1.35 + Math.sin(p) * 10, -2.9 - Math.cos(p) * 10);
      RV.cam = { pos, target: tgt, fov: this.rev ? 1.15 : 0.92, near: 0.1 };
    },
    togglePip() { this.pipOn = !this.pipOn; G.UI.toast(this.pipOn ? tt('中控屏：一直显示后视画面（R 换回导航）', 'Dash screen: rear view always on (R for nav)') : tt('中控屏：导航，倒车时自动换成倒车影像', 'Dash screen: nav, switching to the reverse camera in reverse')); },
    // 倒车雷达：从车尾往后扫，返回最近障碍的距离（米）
    scanRear() {
      const C = G.Car, W = G.W, s = Math.sin(C.yaw), c = Math.cos(C.yaw); let best = 99;
      for (const lat of [-0.85, 0, 0.85]) for (let d = 0.2; d <= 4.2 && d < best; d += 0.2) {
        const x = C.x - s * (2.85 + d) + c * lat, z = C.z - c * (2.85 + d) - s * lat;
        let hit = W.WATER - W.gy(x, z) > 0.3;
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
      dial(394, 100, 78, fuel / 100, ['E', '¼', '½', '¾', 'F'], fuel < 15 ? '#ff5a3c' : '#9cc36b', tt('油量 ', 'Fuel ') + Math.round(fuel) + '%');
      // 中间指示灯
      const lamp = (cx, cy, on, col, draw) => { x.globalAlpha = on ? 1 : 0.18; x.fillStyle = col; x.strokeStyle = col; draw(cx, cy); x.globalAlpha = 1; };
      const arrow = (dir) => (cx, cy) => { x.beginPath(); x.moveTo(cx + dir * 14, cy); x.lineTo(cx - dir * 2, cy - 11); x.lineTo(cx - dir * 2, cy - 4); x.lineTo(cx - dir * 14, cy - 4); x.lineTo(cx - dir * 14, cy + 4); x.lineTo(cx - dir * 2, cy + 4); x.lineTo(cx - dir * 2, cy + 11); x.closePath(); x.fill(); };
      lamp(226, 40, C.sigL && C.blinkOn, '#5fe27a', arrow(-1)); lamp(286, 40, C.sigR && C.blinkOn, '#5fe27a', arrow(1));
      lamp(256, 82, C.headOn, '#7fb4ff', (cx, cy) => { x.beginPath(); x.arc(cx + 2, cy, 10, -Math.PI / 2, Math.PI / 2); x.closePath(); x.fill(); for (let i = -1; i <= 1; i++) x.fillRect(cx - 18, cy + i * 6 - 1.5, 10, 3); });
      lamp(226, 122, fuel < 15 && (this.t * 2 % 1 < 0.6), '#ffb13d', (cx, cy) => { x.fillRect(cx - 8, cy - 10, 12, 20); x.fillRect(cx + 5, cy - 6, 4, 12); });
      lamp(286, 122, C.boost > 0.3, '#ffb13d', (cx, cy) => { x.font = 'bold 16px ' + FONT; x.textAlign = 'center'; x.fillText(tt('加速', 'Boost'), cx, cy); });
      x.fillStyle = '#fff3da'; x.font = 'bold 26px ' + FONT; x.textAlign = 'center'; x.fillText(C.v < -0.05 ? 'R' : Math.abs(C.v) < 0.05 ? 'P' : 'D', 256, 166);
      G.R.updateTex(this.clTex, this.cl);
    },
    drawNav() {
      const x = this.nv.getContext('2d'), W = 384, H = 256, C = G.Car;
      const showCam = (this.rev || this.pipOn) && this.camLive;
      x.clearRect(0, 0, W, H); x.fillStyle = '#101418'; if (!showCam) x.fillRect(0, 0, W, H);
      if (showCam && !this.rev) {
        // R 常开的后视画面：只有标签，没有辅助线
        x.fillStyle = 'rgba(16,20,24,.72)'; x.fillRect(0, 0, W, 36); x.fillStyle = '#c9d6d6'; x.font = '16px ' + FONT; x.textAlign = 'left'; x.textBaseline = 'middle'; x.fillText(tt('后视画面　R 换回导航', 'Rear view   R: nav'), 14, 19);
      } else if (showCam) {
        // 倒车影像叠层：贴图底下是实时车尾画面，这里只画辅助线、距离和标签（透明底）
        const d = this.radar, zone = d < 0.6 ? 3 : d < 1.4 ? 2 : d < 2.4 ? 1 : 0, cols = ['#5fe27a', '#ffd25a', '#ff5a3c'];
        const st = clamp(-C.steer / 0.62, -1, 1) * 46;   // 辅助线随方向盘弯
        x.lineWidth = 5; x.lineCap = 'round';
        for (let i = 0; i < 3; i++) {
          const y0 = H - 10 - i * 52, y1 = y0 - 52, w0 = 150 - i * 34, w1 = 150 - (i + 1) * 34, b0 = st * (i / 3) * (i / 3), b1 = st * ((i + 1) / 3) * ((i + 1) / 3);
          x.strokeStyle = cols[2 - i]; x.globalAlpha = zone >= 3 - i ? 1 : 0.55;
          for (const s of [-1, 1]) { x.beginPath(); x.moveTo(W / 2 + s * w0 + b0, y0); x.lineTo(W / 2 + s * w1 + b1, y1); x.stroke(); }
          x.beginPath(); x.moveTo(W / 2 - w1 + b1, y1); x.lineTo(W / 2 - w1 + b1 + 16, y1); x.moveTo(W / 2 + w1 + b1, y1); x.lineTo(W / 2 + w1 + b1 - 16, y1); x.stroke();
        }
        x.globalAlpha = 1; x.fillStyle = 'rgba(16,20,24,.72)'; x.fillRect(0, 0, W, 40);
        x.fillStyle = zone ? cols[zone - 1] : '#fff3da'; x.font = 'bold 24px ' + FONT; x.textAlign = 'right'; x.textBaseline = 'middle'; x.fillText(d < 4.2 ? d.toFixed(1) + ' m' : tt('无障碍', 'Clear'), W - 14, 21);
        x.fillStyle = '#c9d6d6'; x.font = '16px ' + FONT; x.textAlign = 'left'; x.fillText(tt('倒车影像', 'Reverse camera'), 14, 21);
      } else if (this.rev) {
        // 倒车雷达：车尾俯视 + 三档距离弧
        x.fillStyle = '#1c2a2c'; x.fillRect(0, 0, W, H);
        x.fillStyle = '#d9d2c2'; x.fillRect(W / 2 - 46, 14, 92, 70); x.fillStyle = '#e5483c'; x.fillRect(W / 2 - 46, 78, 18, 6); x.fillRect(W / 2 + 28, 78, 18, 6);
        const d = this.radar, zone = d < 0.6 ? 3 : d < 1.4 ? 2 : d < 2.4 ? 1 : 0, cols = ['#5fe27a', '#ffd25a', '#ff5a3c'];
        for (let i = 0; i < 3; i++) { const lit = zone >= 3 - i; x.strokeStyle = lit ? cols[2 - i] : '#2f3e40'; x.lineWidth = 14; x.beginPath(); x.arc(W / 2, 34, 70 + i * 30, Math.PI * 0.28, Math.PI * 0.72); x.stroke(); }
        x.fillStyle = '#fff3da'; x.font = 'bold 30px ' + FONT; x.textAlign = 'center'; x.textBaseline = 'middle';
        x.fillText(d < 4.2 ? d.toFixed(1) + ' m' : tt('后方无障碍', 'Clear behind'), W / 2, 196);
        x.fillStyle = '#8fa3a3'; x.font = '15px ' + FONT; x.textAlign = 'left'; x.fillText(tt('倒车雷达', 'Parking radar'), 14, 22);
      } else {
        // 导航：车头朝上的小地图 + 去当前任务目标的方向线
        const base = G.UI.miniBase, S = G.UI.miniS, Z = 2.4;
        x.save(); x.translate(W / 2, H * 0.62); x.rotate(G.Dash.navRot(C.yaw)); x.scale(Z, Z); x.translate(-(150 - C.x * S), -(150 - C.z * S));
        x.globalAlpha = 0.92; x.drawImage(base, 0, 0); x.globalAlpha = 1;
        const q = G.quest(), t = G.navTarget();
        if (t) { x.strokeStyle = '#ff8a3c'; x.lineWidth = 2.2 / Z * 2; x.setLineDash([3, 2]); x.beginPath(); x.moveTo(150 - C.x * S, 150 - C.z * S); x.lineTo(150 - t.x * S, 150 - t.z * S); x.stroke(); x.setLineDash([]); x.fillStyle = '#ff8a3c'; x.beginPath(); x.arc(150 - t.x * S, 150 - t.z * S, 3, 0, 7); x.fill(); }
        x.restore();
        x.fillStyle = '#2a2530'; x.beginPath(); x.moveTo(W / 2, H * 0.62 - 13); x.lineTo(W / 2 + 10, H * 0.62 + 10); x.lineTo(W / 2, H * 0.62 + 4); x.lineTo(W / 2 - 10, H * 0.62 + 10); x.closePath(); x.fill(); x.strokeStyle = '#fff3da'; x.lineWidth = 2; x.stroke();
        x.fillStyle = 'rgba(16,20,24,.82)'; x.fillRect(0, 0, W, 46);
        x.fillStyle = '#fff3da'; x.font = 'bold 19px ' + FONT; x.textAlign = 'left'; x.textBaseline = 'middle';
        const name = t && t.label ? tt('去', 'To ') + t.label : q ? q.t : tt('随便开开', 'Just cruising'); x.fillText(name.length > 12 ? name.slice(0, 12) + '…' : name, 14, 24);
        if (t) { const dd = Math.hypot(t.x - C.x, t.z - C.z); x.textAlign = 'right'; x.fillStyle = '#ffb13d'; x.fillText(dd > 999 ? (dd / 1000).toFixed(1) + ' km' : Math.round(dd) + ' m', W - 14, 24); }
        const h = G.S.clock | 0, m = Math.floor((G.S.clock - h) * 60); x.fillStyle = '#8fa3a3'; x.font = '14px ' + FONT; x.textAlign = 'right'; x.fillText((h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m, W - 12, H - 14);
      }
      G.R.updateTex(this.nvTex, this.nv);
    },
    // 导航「车头朝上」：小地图坐标是 (150 - x·S, 150 - z·S)，车头方向 (sin yaw, cos yaw) 在画布上是 (−sin, −cos)，
    // 要把它转到正上方 (0, −1)，画布顺时针转 +yaw 即可（#135）
    navRot(yaw) { return yaw; },
    draw(body, night) {
      if (!this.clTex) return;
      const RV = G.R.rear, live = RV.ok && RV.renders > 0, VN = G.VAN.NAV, MR = G.VAN.MIR, T = G.MD.vans[G.S.variant].H - 0.08;
      this.camLive = live && RV.cam != null;
      // 后视镜：镜面贴实时后视画面（左右镜像；左镜取画面外侧左半，右镜取右半），没开时保留原来的玻璃色
      if (live && this.mirrorsLive) {
        for (const s of [1, -1]) G.R.drawTex(RV.tex, M.chain(body, M.trans(s * MR.x, MR.y, MR.z - 0.007), M.rotY(Math.PI), M.scale(MR.w, MR.h, 1)), 0.92, s > 0 ? [0.98, 0.9, -0.36, -0.8] : [0.38, 0.9, -0.36, -0.8]);
        const my = Math.min(T - 0.17, 2.24);
        G.R.drawTex(RV.tex, M.chain(body, M.trans(0, my, 1.331), M.rotY(Math.PI), M.scale(0.34, 0.09, 1)), 0.95, [1, 0.85, -1, -0.545]);
      }
      const close = G.Cam.mode === 1, far = !close && Math.hypot(G.Cam.pos[0] - G.Car.x, G.Cam.pos[2] - G.Car.z) > 26;
      if (far) return;
      this.f = (this.f || 0) + 1;
      if (close || this.f % 3 === 0) { this.drawCluster(); this.drawNav(); }
      const br = 0.95 + night * 0.1, sa = Math.sin(VN.a), ca = Math.cos(VN.a);
      G.R.drawTex(this.clTex, M.chain(body, M.trans(0.45, 1.49, 1.655), M.rotY(Math.PI), M.rotX(0.1), M.scale(0.54, 0.19, 1)), br);
      // 屏面贴在边框朝后的那一面：边框绕 Y 转 a，朝后的法线是 (−sin a, 0, −cos a)
      const nav = M.chain(body, M.trans(VN.x - sa * 0.027, VN.y, VN.z - ca * 0.027), M.rotY(Math.PI + VN.a), M.scale(0.45, 0.3, 1));
      if ((this.rev || this.pipOn) && this.camLive) { G.R.drawTex(RV.tex, nav, 1, [0.875, 1, -0.75, -1]); G.R.drawTex(this.nvTex, M.chain(nav, M.trans(0, 0, 0.002)), 1, null, true); }
      else G.R.drawTex(this.nvTex, nav, br);
    }
  };
})();
