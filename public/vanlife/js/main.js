/* Vanilo · 主循环：输入、互动、场景里会动的东西、自适应画质 */
'use strict';
(function () {
  const $ = (id) => document.getElementById(id), M = G.M, clamp = G.clamp, rnd = Math.random;
  const inp = G.inp = { th: 0, st: 0, brake: false, run: false };
  const keys = {}, stick = { on: false, x: 0, y: 0, id: -1 };
  let hiddenSim = 0, last = 0, time = 0, saveT = 6, comeBackSum = null, fpsEma = 16, frames = 0, woodCool = 0, showT = 0;
  G.playing = false; G.snapReq = null;

  function boot() {
    const cv = $('stage');
    let ok = false; try { ok = G.R.init(cv); } catch (e) { ok = false; console.error(e); }
    if (!ok) { const el = $('err'); el.style.display = 'flex'; el.textContent = '这台设备的浏览器不支持 WebGL2，画面开不起来。换一个新一点的浏览器再试试。'; return; }
    G.W.build(); G.W.buildDynamic(); G.buildModels();
    const had = G.load() && G.S.started;
    G.Guests.init(); G.Birds.init();
    const S = G.S, hp = G.W.pitches[0];
    if (had && S.pos) G.Car.place(S.pos.x, S.pos.z, S.pos.yaw); else G.Car.place(hp.x, hp.z, hp.yaw);
    G.Cam.yaw = G.Car.yaw;
    if (had) comeBackSum = G.comeBack();
    G.env = G.Env.compute(S.clock);
    G.UI.init(); G.Dash.init(); bindInput(cv);
    document.body.classList.add('pre'); G.UI.openStart(had);
    requestAnimationFrame(loop);
  }
  G.begin = function () {
    G.A.init(); const S = G.S, first = !S.started; S.started = true; G.playing = true; document.body.classList.remove('pre'); G.UI.close(); G.Cam.snap = true; G.Cam.reset();
    const gift = G.dailyGift();
    if (!first && (gift || (comeBackSum && comeBackSum.minutes > 3))) G.UI.openReturn(comeBackSum, gift);
    else if (first) { G.UI.toast('欢迎来到暮色山谷。第一天的见面礼：' + (gift ? gift.gold : 30) + ' 金。', 'good'); setTimeout(() => G.UI.toast('按住 W 出发。拖动画面可以绕着车看，V 换到座舱视角。'), 2600); }
    G.UI.dirty = true; G.save();
  };
  G.goHome = function () {
    if (!G.playing) return; const hp = G.W.pitches[0]; G.Car.place(hp.x, hp.z, hp.yaw); G.Me.mode = 'drive'; G.Cam.off = 0; G.Cam.snap = true; G.Car.awningOpen = false; G.UI.toast('回到家位了。'); G.A.play('pop');
  };

  // 不在补给站门口按 B：把补给站标进导航，告诉玩家方向和距离（#142）
  G.navShop = function () {
    const W = G.W, P = G.Me.mode === 'drive' ? G.Car : G.Me, d = Math.round(Math.hypot(W.SHOP.x - P.x, W.SHOP.z - P.z));
    if (G.navTo && G.navTo.label === '补给站') { G.setNav(null); G.UI.toast('导航：已取消补给站'); return; }
    G.setNav(W.SHOP, '补给站'); G.UI.toast('补给站在旧镇，还有 ' + d + ' 米。已标在小地图和车机上，跟着橙色光柱开。到门口再按 B（手机点「进补给站」）。');
  };
  /* ---------- 输入 ---------- */
  function bindInput(cv) {
    window.addEventListener('keydown', (e) => {
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; if (e.repeat && k !== 'Shift') { keys[k] = true; if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(k)) e.preventDefault(); return; }
      keys[k] = true; G.A.init();
      if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(k)) e.preventDefault();
      const UI = G.UI;
      if (UI.modal) { if (k === 'Escape' && UI.modal !== 'start' && UI.modal !== 'return') UI.close(); else if (k === 'j' && UI.modal === 'book') UI.close(); else if (k === 'b' && UI.modal === 'shop') UI.close(); else if (k === 'Enter' && UI.modal === 'start') G.begin(); else if (k === 'Enter' && UI.modal === 'return') UI.close(); return; }
      if (!G.playing) return;
      const driving = G.Me.mode === 'drive';
      if (k === 'e') { const p = UI.prompts.find(x => x.k === 'E'); if (p) p.fn(); }
      else if (k === 'b') { const p = UI.prompts.find(x => x.k === 'B'); if (p) p.fn(); else G.navShop(); }
      else if (k === 'h') { if (driving) G.Car.horn(); }
      else if (k === 'f') { if (driving) G.Car.horn(); else G.Me.doWave(); }
      else if (k === 'l') G.Car.cycleLights();
      else if (k === 't') { if (driving) G.Car.toggleAwning(); else UI.toast('回车上再支帐子。'); }
      else if (k === 'v') G.Cam.cycle();
      else if (k === 'r') { if (driving) G.Dash.togglePip(); }
      else if (k === 'c') { G.Cam.reset(); G.Cam.yaw = G.Car.yaw; }
      else if (k === '1' || k === '2' || k === '3') { G.Cam.mode = (+k + 1) % 3; G.Cam.cycle(); }
      else if (k === 'j') UI.openBook();
      else if (k === 'k') { G.S.assist = !G.S.assist; UI.toast(G.S.assist ? '车道保持：开（松开方向时帮你沿着路走）' : '车道保持：关'); }
      else if (k === 'm') { G.A.setMute(!G.S.mute); UI.toast(G.S.mute ? '声音已关' : '声音已开'); }
    });
    window.addEventListener('keyup', (e) => { const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; keys[k] = false; });
    window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
    // 拖动环绕、滚轮与双指缩放
    const pts = new Map(); let pinch = 0;
    cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); pinch = 0; G.A.init(); });
    cv.addEventListener('pointermove', (e) => {
      const p = pts.get(e.pointerId); if (!p) return;
      if (pts.size === 1) G.Cam.drag(e.clientX - p[0], e.clientY - p[1]);
      p[0] = e.clientX; p[1] = e.clientY;
      if (pts.size === 2) { const a = [...pts.values()], d = Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]); if (pinch > 0) G.Cam.zoom(pinch / d); pinch = d; }
    });
    const up = (e) => { pts.delete(e.pointerId); pinch = 0; };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', (e) => { e.preventDefault(); G.Cam.zoom(e.deltaY > 0 ? 1.1 : 0.91); }, { passive: false });
    cv.addEventListener('dblclick', () => { G.Cam.reset(); });
    // 触屏摇杆
    const st = $('stick'), knob = st.firstElementChild;
    const mv = (e) => { const r = st.getBoundingClientRect(); let x = (e.clientX - r.left - r.width / 2) / (r.width / 2), y = (e.clientY - r.top - r.height / 2) / (r.height / 2); const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } stick.x = x; stick.y = y; knob.style.transform = 'translate(' + x * 34 + 'px,' + y * 34 + 'px)'; };
    st.addEventListener('pointerdown', (e) => { st.setPointerCapture(e.pointerId); stick.on = true; G.A.init(); mv(e); });
    st.addEventListener('pointermove', (e) => { if (stick.on) mv(e); });
    const su = () => { stick.on = false; stick.x = stick.y = 0; knob.style.transform = ''; };
    st.addEventListener('pointerup', su); st.addEventListener('pointercancel', su);
    $('tE').onclick = () => { G.A.init(); const p = G.UI.prompts[0]; if (p) p.fn(); };
    $('tF').onclick = () => { G.A.init(); if (G.Me.mode === 'drive') G.Car.horn(); else G.Me.doWave(); };
    $('tT').onclick = () => G.Car.toggleAwning(); const tb = $('tB'); tb.addEventListener('pointerdown', () => { stick.boost = true; }); for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) tb.addEventListener(ev, () => { stick.boost = false; });
    // 切到后台：浏览器会停掉动画帧，营地时间也跟着停。回来时把这段时间补回放（Codex：否则切后台的停车费会丢）
    let hiddenAt = 0;
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { G.save(); hiddenAt = Date.now(); hiddenSim = 0; return; }
      last = 0; if (!hiddenAt || !G.playing) return;
      const sec = (Date.now() - hiddenAt) / 1000 - hiddenSim; hiddenAt = 0;
      const sum = G.catchUp(sec); if (sum.arrivals > 0 || sum.gold > 0) G.UI.toast('你离开的这 ' + Math.max(1, sum.realMin) + ' 分钟：来了 ' + sum.arrivals + ' 位露营者，铁皮罐多了 ' + sum.gold + ' 金。', 'good');
      G.UI.dirty = true; G.save();
    });
    window.addEventListener('pagehide', () => G.save());
  }
  function readInput() {
    if (G.UI.modal || !G.playing) { inp.th = inp.st = 0; inp.brake = false; inp.run = false; return; }
    let th = (keys.w || keys.ArrowUp ? 1 : 0) - (keys.s || keys.ArrowDown ? 1 : 0), st = (keys.a || keys.ArrowLeft ? 1 : 0) - (keys.d || keys.ArrowRight ? 1 : 0);
    if (stick.on) { const dz = (v) => Math.abs(v) < 0.18 ? 0 : (v - Math.sign(v) * 0.18) / 0.82; th = -dz(stick.y); st = -dz(stick.x); }
    inp.th = th; inp.st = st; inp.brake = !!keys[' ']; inp.run = !!keys.Shift || !!stick.boost;
  }

  /* ---------- 互动 ---------- */
  function interactions(dt) {
    const S = G.S, W = G.W, C = G.Car, Me = G.Me, driving = Me.mode === 'drive', P = driving ? C : Me, list = [];
    woodCool -= dt;
    // 柴火：开过去或走过去就捡
    const now = G.now();
    for (const w of W.woodSpots) {
      if (w.gone) { if (now > w.back) w.gone = false; continue; }
      if (Math.hypot(w.x - P.x, w.z - P.z) < (driving ? 2.5 : 1.8)) {
        if (S.wood >= G.woodCap()) { if (woodCool <= 0) { woodCool = 5; G.UI.toast('柴火带满了（' + G.woodCap() + ' 捆）。' + (S.up.rack ? '' : '装了车顶架能多带。')); } continue; }
        w.gone = true; w.back = now + 9; S.wood++; G.ev('wood'); G.A.play('wood'); G.UI.dirty = true;
        const y = W.h(w.x, w.z) + 0.5; for (let k = 0; k < 10; k++) G.P.spawn({ x: w.x, y, z: w.z, vx: (rnd() - 0.5) * 3, vy: 1.5 + rnd() * 2, vz: (rnd() - 0.5) * 3, grav: 5, life: 0.8, s0: 0.14, s1: 0.04, col: [1, 0.85, 0.45], a: 1, add: true });
      }
    }
    // 印章亭：靠近就盖
    for (const s of W.STAMPS) if (Math.hypot(s.x - P.x, s.z - P.z) < (driving ? 4.6 : 2.8)) { if (!S.stamps[s.id]) G.stamp(s); else G.dawnCheck(s); }
    if (G.navTo && Math.hypot(G.navTo.x - P.x, G.navTo.z - P.z) < 12) { G.setNav(null); }
    if (W.inTown(P.x, P.z) && Math.hypot(W.SHOP.x - P.x, W.SHOP.z - P.z) < 12) { G.ev('shop'); list.push({ k: 'B', t: '进补给站', fn: () => G.UI.openShop() }); }
    if (driving) {
      if (Math.abs(C.v) < 0.4) list.unshift({ k: 'E', t: '下车', fn: () => Me.exitVan() });
      if (S.up.awning && Math.abs(C.v) < 0.3) list.push({ k: 'T', t: C.awningOpen ? '收起侧边帐' : '支开侧边帐', fn: () => C.toggleAwning() });
    } else if (Me.mode === 'sit') {
      list.push({ k: 'E', t: '起身', fn: () => Me.stand() });
      if (Me.sitAt === W.SEAT && G.fireLit() && G.isNight()) { G.ev('sit'); if (!S.cards.stars) G.grantCard('stars'); }
    } else {
      const cand = [];
      const dv = Math.hypot(C.x - Me.x, C.z - Me.z); if (dv < 3.4) cand.push([dv - 0.8, { k: 'E', t: '上车', fn: () => { Me.enterVan(); G.Cam.off = 0; } }]);
      const df = Math.hypot(W.FIRE.x - Me.x, W.FIRE.z - Me.z);
      if (df < 4.2) { if (!G.fireLit()) cand.push([df - 1.5, { k: 'E', t: '生火（用 3 捆柴，现有 ' + S.wood + '）', fn: () => G.lightFire() }]); else cand.push([df - 1.5, { k: 'E', t: '在火边坐下', fn: () => Me.sit(W.SEAT) }]); }
      const dj = Math.hypot(W.JAR.x - Me.x, W.JAR.z - Me.z); if (dj < 2.8) cand.push([dj - 1, { k: 'E', t: S.pending > 0 ? '收取 ' + S.pending + ' 金' : '看看铁皮罐', fn: () => G.collect() }]);
      const dp = Math.hypot(W.PIER_END.x - Me.x, W.PIER_END.z - Me.z); if (dp < 2.2) cand.push([dp, { k: 'E', t: '在栈桥边坐下', fn: () => Me.sit({ x: W.PIER_END.x, z: W.PIER_END.z, yaw: W.PIER.rot, h: -0.28 }) }]);
      cand.sort((a, b) => a[0] - b[0]); if (cand.length) list.unshift(cand[0][1]);
      let near = false; for (const e of G.Guests.list) if (e.st === 'parked' && e.cx != null && Math.hypot(e.cx - Me.x, e.cz - Me.z) < 13) near = true;
      if (near) list.push({ k: 'F', t: '招手', fn: () => Me.doWave() });
    }
    G.UI.setPrompts(G.UI.modal || !G.playing ? [] : list);
  }

  /* ---------- 场景里会动的东西 ---------- */
  function drawWorld(env, dt) {
    const R = G.R, W = G.W, D = W.dyn, S = G.S, night = env.night, P = G.Me.mode === 'drive' ? G.Car : G.Me;
    const glow = G.smooth(0.2, 0.7, night);
    R.draw(W.mesh, null, { emitMul: glow });
    R.draw(W.waterMesh, M.trans(0, Math.sin(time * 0.8) * 0.025, 0), { pass: 'a', alpha: 0.7, shadow: false, order: -1e9 });
    R.draw(D.clouds, M.trans(Math.sin(time * 0.012) * 70, 0, Math.cos(time * 0.009) * 40), { tint: env.cloud, emitAdd: 0.5, fog: 0.22, shadow: false });
    R.draw(D.blades, M.chain(M.trans(W.WINDMILL.hub[0], W.WINDMILL.hub[1], W.WINDMILL.hub[2]), M.rotZ(time * 0.55)));
    // 火塘
    const F = W.FIRE, lit = G.fireLit();
    R.draw(D.fireLogs, M.trans(F.x, F.y + 0.08, F.z));
    if (lit) {
      const fl = 0.85 + Math.sin(time * 17) * 0.08 + Math.sin(time * 29.3) * 0.07;
      R.draw(D.flame, M.chain(M.trans(F.x, F.y + 0.12, F.z), M.rotY(time * 1.3), M.scale(fl, 0.8 + fl * 0.35, fl)), { shadow: false });
      env.fire = [F.x, F.y + 0.9, F.z, (0.5 + night * 1.5) * fl];
      if (rnd() < dt * 10) G.P.spawn({ x: F.x + (rnd() - 0.5) * 0.5, y: F.y + 0.7, z: F.z + (rnd() - 0.5) * 0.5, vx: (rnd() - 0.5) * 0.5, vy: 1.2 + rnd() * 1.3, vz: (rnd() - 0.5) * 0.5, life: 1.3, s0: 0.07, s1: 0.02, col: [1, 0.65, 0.25], a: 1, add: true, wob: 0.7 });
      if (rnd() < dt * 4) G.P.spawn({ x: F.x, y: F.y + 1.2, z: F.z, vx: 0.2, vy: 0.9, vz: 0.1, life: 3.2, s0: 0.25, s1: 1.3, col: [0.8, 0.78, 0.8], a: 0.16, wob: 0.3 });
    }
    // 柴火、印章亭光柱、任务光柱
    for (const w of W.woodSpots) { if (w.gone) continue; const d = Math.hypot(w.x - P.x, w.z - P.z); if (d > 70) continue; R.draw(D.wood, M.chain(M.trans(w.x, W.h(w.x, w.z) + 0.35 + Math.sin(time * 2.4 + w.x) * 0.1, w.z), M.rotY(time * 0.9 + w.z)), { emitAdd: 0.15 }); if (d < 40 && rnd() < dt * 1.5) G.P.spawn({ x: w.x + (rnd() - 0.5) * 0.6, y: W.h(w.x, w.z) + 0.6, z: w.z + (rnd() - 0.5) * 0.6, vy: 0.7, life: 1, s0: 0.07, s1: 0.02, col: [1, 0.9, 0.5], a: 0.9, add: true }); }
    for (const s of W.STAMPS) if (!S.stamps[s.id] && Math.hypot(s.x - P.x, s.z - P.z) < 90) R.draw(D.beacon, M.trans(s.x, W.h(s.x, s.z) + 2, s.z), { pass: 'add', tint: [1, 0.78, 0.45], alpha: 0.55 + Math.sin(time * 2) * 0.15 });
    const t = G.playing ? G.navTarget() : null;
    if (t && Math.hypot(t.x - P.x, t.z - P.z) > 7) R.draw(D.beacon, M.chain(M.trans(t.x, W.h(t.x, t.z), t.z), M.scale(1.5, 2.2, 1.5)), { pass: 'add', tint: [1, 0.5, 0.25], alpha: 0.6 + Math.sin(time * 3) * 0.2 });
    // 罐子里有钱：金币转起来
    if (S.pending > 0) R.draw(D.coin, M.chain(M.trans(W.JAR.x, W.h(W.JAR.x, W.JAR.z) + 2.0 + Math.sin(time * 3) * 0.08, W.JAR.z), M.rotY(time * 2.5)), { shadow: false });
    // 公益时长换来的公共装饰
    if (S.love >= 720) R.draw(D.planters, M.trans(0, W.h(5, -18) - 0.25, 0));
    if (S.love >= 2160) { R.draw(D.flagPole, M.trans(0, W.h(-5.6, -24), 0)); R.draw(D.flag, M.chain(M.trans(-5.6, W.h(-5.6, -24) + 5.6, -24), M.rotY(Math.sin(time * 1.4) * 0.25))); }
    // 鸭子
    W.DUCKS.forEach((d, i) => { const a = time * 0.18 + i * 2.1, x = d[0] + Math.cos(a) * 3, z = d[1] + Math.sin(a) * 3; R.draw(D.duck, M.chain(M.trans(x, W.WATER - 0.05 + Math.sin(time * 2 + i) * 0.02, z), M.rotY(Math.atan2(-Math.sin(a), Math.cos(a))))); });
    // 氛围粒子：夜里的萤火虫、白天的飞絮、湖面的碎光
    if (night > 0.5 && rnd() < dt * 9 * night) { const a = rnd() * 6.28, r = 4 + rnd() * 24, x = P.x + Math.cos(a) * r, z = P.z + Math.sin(a) * r; if (W.surface(x, z).type === 'grass') G.P.spawn({ x, y: W.h(x, z) + 0.4 + rnd() * 1.8, z, vy: 0.08, life: 3.5 + rnd() * 2.5, s0: 0.08, s1: 0.06, col: [0.85, 1, 0.45], a: 1, add: true, wob: 0.9 }); }
    if (night < 0.4 && rnd() < dt * 2.2) { const a = rnd() * 6.28, r = 5 + rnd() * 22; G.P.spawn({ x: P.x + Math.cos(a) * r, y: W.h(P.x, P.z) + 1 + rnd() * 4, z: P.z + Math.sin(a) * r, vx: 0.5, vy: 0.05, vz: 0.25, life: 6, s0: 0.05, s1: 0.05, col: [1, 1, 0.94], a: 0.75, wob: 0.6 }); }
    if (night < 0.6 && rnd() < dt * 7) { const x = P.x + (rnd() - 0.5) * 70, z = P.z + (rnd() - 0.5) * 70; if (W.WATER - W.h(x, z) > 0.2) G.P.spawn({ x, y: W.WATER + 0.06, z, life: 0.9, s0: 0.05, s1: 0.22, col: [1, 0.97, 0.85], a: 0.8, add: true }); }
    // 太阳能营地：串灯下多几粒暖光
    if (S.up.solar && night > 0.5 && rnd() < dt * 3) { const b = W.bulbs[rnd() * W.bulbs.length | 0]; G.P.spawn({ x: b[0], y: b[1], z: b[2], life: 1.2, s0: 0.3, s1: 0.5, col: [1, 0.85, 0.5], a: 0.35, add: true }); }
  }

  function loop(ts) {
    requestAnimationFrame(loop);
    if (!last) last = ts; const raw = (ts - last) / 1000; last = ts; const dt = clamp(raw, 0.001, 0.05); time += dt;
    const S = G.S, C = G.Car, Me = G.Me;
    if (G.playing) { S.clock += dt / G.GAME_HOUR; if (S.clock >= 24) { S.clock -= 24; S.day++; } if (document.hidden) hiddenSim += dt; }
    const env = G.env = G.Env.compute(S.clock);
    readInput();
    const driving = Me.mode === 'drive';
    // 高速时拆成小步，防止穿过细柱子
    { const act = driving && G.playing && !G.UI.modal, n = Math.max(1, Math.ceil(Math.abs(C.v) * dt / 0.45)); for (let i = 0; i < n; i++) C.update(dt / n, inp, act); }
    // 速度线：越快越密，从车两侧往后掠过
    if (!driving && Me.sp > 6) { const f = Math.sin(Me.yaw), g = Math.cos(Me.yaw); if (Math.random() < dt * 14) { const side = (Math.random() - 0.5) * 2, ahead = 6 + Math.random() * 6, x = Me.x + f * ahead + g * side * (1.5 + Math.random() * 3), z = Me.z + g * ahead - f * side * (1.5 + Math.random() * 3); G.P.spawn({ x, y: Me.y + 0.3 + Math.random() * 1.8, z, vx: -f * 14, vz: -g * 14, life: 0.35, s0: 0.04, s1: 0.02, col: [1, 1, 0.96], a: 0.45, add: true }); } }
    if (driving && Math.abs(C.v) > 11) { const k = (Math.abs(C.v) - 11) / 10 + (C.boost || 0); const cp = G.Cam.pos, f = Math.sin(C.yaw), g = Math.cos(C.yaw);
      for (let i = 0, nn = Math.floor(k * 3 + Math.random()); i < nn; i++) { const side = (Math.random() - 0.5) * 2, up = Math.random() * 3.2, ahead = 14 + Math.random() * 10; const x = C.x + f * ahead + g * side * (3 + Math.random() * 5), z = C.z + g * ahead - f * side * (3 + Math.random() * 5);
        G.P.spawn({ x, y: C.rootY + 0.3 + up, z, vx: -f * C.v * 1.6, vy: 0, vz: -g * C.v * 1.6, life: 0.45, s0: 0.05, s1: 0.03, col: [1, 1, 0.96], a: 0.5 * Math.min(1, k), add: true }); } }
    if (!driving) Me.update(dt, inp);
    if (G.playing) { G.Guests.update(dt); G.encounters(dt); G.questTick(dt); interactions(dt); } else G.UI.setPrompts([]);
    G.Dash.update(dt, driving && G.playing);
    G.P.update(dt);
    drawWorld(env, dt); C.draw(env, driving); Me.draw(env); G.Guests.draw(env); G.Birds.draw(dt, env);
    let cam = G.Cam.update(dt);
    G.Dash.rearPlan(driving && G.playing && !G.snapReq);
    if (!G.playing || G.snapReq) {
      // 开场展示 / 拍卡片：绕着车的前侧方
      showT += dt; const a = G.snapReq ? C.yaw + 0.75 : C.yaw + 0.9 + Math.sin(showT * 0.25) * 0.5, r = G.snapReq ? 10.5 : 12, px = C.x + Math.sin(a) * r, pz = C.z + Math.cos(a) * r;
      const wide = innerWidth > 760 && !G.snapReq, rx = Math.cos(a), rz = -Math.sin(a), sh = wide ? -3.2 : 0;
      cam = { pos: [px, Math.max(C.rootY, G.W.h(px, pz)) + (G.snapReq ? 3.4 : 4.2), pz], target: [C.x + rx * sh, C.rootY + 1.3, C.z + rz * sh], fov: 0.8, near: 0.3, focus: [C.x, C.rootY, C.z], shadowExt: 46 };
    }
    G.R.flush(cam, env, G.P, time);
    if (G.snapReq) { const cb = G.snapReq; G.snapReq = null; try { cb(G.R.canvas); } catch (e) { console.error(e); } }
    G.UI.update(dt, env);
    const nf = G.fireLit() ? clamp(1 - Math.hypot((driving ? C.x : Me.x) - G.W.FIRE.x, (driving ? C.z : Me.z) - G.W.FIRE.z) / 14, 0, 1) : 0;
    G.A.update(dt, C, driving && G.playing, env, nf);
    saveT -= dt; if (saveT <= 0 && G.playing) { saveT = 8; G.save(); }
    // 自适应画质：帧时间长了先降分辨率，再关阴影
    fpsEma += (raw * 1000 - fpsEma) * 0.05; frames++;
    if (frames % 150 === 0) {
      if (fpsEma > 27) { if (G.R.scale > 0.62) G.R.scale = Math.max(0.6, G.R.scale - 0.15); else if (G.R.shadowOn) G.R.shadowOn = false; }
      else if (fpsEma < 15 && G.R.scale < 1 && G.R.shadowOn) G.R.scale = Math.min(1, G.R.scale + 0.1);
    }
    G.fps = 1000 / fpsEma;
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
