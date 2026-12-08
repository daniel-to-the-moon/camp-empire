/* Vanilo · 坐进房车生活区（#219 第 1 步）
   规格：issue #219 正文 + 修订评论（坐标）+ 用户 2026-12-07 拍板（第三人称、车里过夜不给奖励、串门不在这一步）。
   - 入口：中门进车厢（#186）后面板里的「坐一会儿」。只在停着、熄火（人不在驾驶位）时能坐。
   - 只有副驾转 180°（先转椅、再放桌；起身时先收桌、再转回，转动扫掠和小桌不会同时占地方）。
   - 坐着时营地照常跑（不是面板，山谷时间不停），镜头是第三人称：主驾座椅上方朝左后看中门。
   - 能做的事（手机最多 3 个按钮）：泡杯茶（清水 −1 L、灰水 +1 L、生活电 −1%，桌上一杯冒热气的茶）/ 夜里躺下、关上或拉开中门、起身；
     电脑上多「翻画册」（手机用右上角的路书），夜里「泡杯茶」也在。
   - 夜里躺下：画面渐暗，catchUp 一次推进到早上 6 点（同 garage.js waitOpen 的先例），来访车照常进出、照常结算，不发任何额外奖励。
   - 关上中门：车里亮暖灯，外面的声音闷一点。下雨天开着门坐（天气系统上线后由 G.raining() 告诉这里）只说一句「雨飘进来了」，不扣东西。
   - 不碰金币。统计：vl_sit_start、vl_sit_lt1m / vl_sit_1to5m / vl_sit_gt5m（坐了多久，分档写进事件名）、vl_sit_tea，走 away.js 的发送规则。 */
'use strict';
(function () {
  const M = G.M, clamp = G.clamp, lerp = G.lerp, $ = (id) => document.getElementById(id);
  const SW_T = 1.0, TB_T = 0.8, TEA_T = 2.4, FADE_T = 1.0, HOT = 60;   // 转椅、放桌、烧水、渐暗（秒）；茶冒热气多久（秒）
  const TEA = [-1, 1, -1];
  const CUP = 1.8;   // 茶杯和热气画大一点（设计评审：原尺寸在坐姿机位里一眼看不出来）   // 泡茶：清水、灰水、生活电（洗澡 −12 / +12 / −2 的十分之一左右）
  const ease = (t) => t * t * (3 - 2 * t);
  const Sit = G.Sit = {
    on: false, sw: 0, tb: 0, phase: null, t0: 0, tea: null, brew: null, lie: null, rainSaid: false, lastSleep: null, camK: 0,
    // 停着、熄火、人在车厢里、没在上下车
    can() { const C = G.Car, Me = G.Me; return !!G.playing && Me.mode !== 'drive' && Me.mode !== 'ride' && !Me.tr && Math.abs(C.v) < 0.1 && !!G.Cam.inside && !G.Gar.busy(); },
    start() {
      if (this.on) return true;
      if (!this.can()) { G.UI.toast(G.Me.mode === 'drive' || Math.abs(G.Car.v) >= 0.1 ? tt('车停稳、熄了火才能转椅子。', 'Stop and switch off the engine before turning the seat.') : tt('先拉开中门进车里。', 'Slide the door open and step in first.')); return false; }
      if (G.UI.modal) G.UI.close(true);
      this.on = true; this.phase = 'in'; this.t0 = Date.now(); this.rainSaid = false; this.lie = null; G.Cam.look = 0; G.Cam.lookP = 0;
      document.body.classList.add('sitting'); clearHints(); send('vl_sit_start'); G.A.play('pop'); this.bar(); return true;
    },
    stand() {
      if (!this.on || this.phase === 'out' || this.lie) return;
      this.phase = 'out'; this.brew = null; G.A.play('pop'); this.bar();
    },
    // 起身动画走完、或被别的事打断（传送、回营地）：分档记一次坐了多久
    finish(instant) {
      if (!this.on) return; const s = (Date.now() - this.t0) / 1000;
      send(s < 60 ? 'vl_sit_lt1m' : s <= 300 ? 'vl_sit_1to5m' : 'vl_sit_gt5m');
      this.on = false; this.phase = null; this.lie = null; this.brew = null; this.tea = null; document.body.classList.remove('sitting'); this.fade(0);
      if (instant) { this.sw = 0; this.tb = 0; this.camK = 0; }
      this.bar();
    },
    toggleDoor() { const C = G.Car; if (!this.on || this.lie) return; if (C.slideTgt > 0.5) { C.closeSlide(); G.A.play('doorShut'); } else { C.openSlide(); this.rainSaid = false; } this.bar(); },
    makeTea() {
      if (!this.on || this.phase !== null || this.brew || this.lie) return false;
      this.brew = { t: 0 }; G.A.play('pop'); this.bar(); return true;
    },
    brewDone() {
      const r = G.S.rv, f = r.fresh, g = r.grey, b = r.batt, o = G.rvUse(TEA[0], TEA[1], TEA[2]);
      G.rvLast = { k: 'tea', f: r.fresh - f, g: r.grey - g, b: r.batt - b, d: G.S.day, h: G.S.clock };
      this.brew = null; this.tea = { t: 0 }; send('vl_sit_tea'); G.A.play('chime');
      G.UI.toast(o.flat ? tt('电不够，卡式炉烧的水。茶一样香。', 'Not enough power, so the gas stove boiled the water. The tea is just as good.') : o.dry ? tt('用随车那桶水泡了杯茶。', 'Tea, made with the spare jug.') : tt('泡了一杯茶，热气慢慢往上冒。', 'A cup of tea. The steam curls slowly up.'));
      this.bar(); G.UI.dirty = true;
    },
    // 夜里躺下：渐暗 → 一次推进到 6 点（来访车照常结算）→ 天亮
    lieDown() {
      if (!this.on || this.phase !== null || this.lie || !G.isNight()) return false;
      this.brew = null; this.lie = { t: 0, done: false }; this.fade(1); this.bar(); return true;
    },
    wake() {
      const S = G.S, h = ((6 - S.clock) % 24 + 24) % 24, g0 = S.gold;
      const sum = G.catchUp(h * G.GAME_HOUR); S.clock = 6; G.env = G.Env.compute(S.clock);
      this.lastSleep = { h, arrivals: sum.arrivals, gold: sum.gold, goldBefore: g0, goldAfter: S.gold };
      this.tea = null; this.lie.done = true;
      G.UI.toast(tt('天亮了。', 'Morning. ') + (sum.arrivals > 0 || sum.gold > 0 ? tt('夜里来了 ', 'In the night ') + sum.arrivals + tt(' 位露营者，铁皮罐多了 ', ' campers came and the tin jar gained ') + sum.gold + tt(' 金。', ' gold.') : tt('夜里很安静。', 'A quiet night.')), 'story');
      G.UI.dirty = true; G.save();
    },
    // 给 drive.js 画车用：转椅转了多少、小桌放下多少（只给玩家的车）
    vis() { return { sw: ease(this.sw), tb: this.tb }; },
    warm() { return this.on && G.Car.slide < 0.3 ? 0.55 : 0; },
    muffled() { return this.on && G.Car.slide < 0.3; },
    // 机位：站着的车厢机位和坐姿机位之间按 camK 过渡；没坐就返回 null，沿用 VAN.INSIDE
    cam(tall) {
      if (this.camK <= 0) return null;
      const A = tall ? G.VAN.INSIDE.tall : G.VAN.INSIDE, B = tall ? G.VAN.SIT.tall : G.VAN.SIT.cam, k = ease(this.camK), mix = (a, b) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
      return { pos: mix(A.pos, B.pos), tgt: mix(A.tgt, B.tgt), fov: lerp(A.fov, B.fov, k) };
    },
    tick(dt) {
      const C = G.Car, Me = G.Me;
      // 安全兜底：车动了、人去了驾驶位、出了车厢，立刻收好
      if (this.on && (Me.mode === 'drive' || Me.mode === 'ride' || Math.abs(C.v) > 0.3 || !G.Cam.inside)) { this.finish(true); return; }
      if (!this.on) { this.sw = Math.max(0, this.sw - dt / SW_T); this.tb = Math.max(0, this.tb - dt / TB_T); this.camK = 0; return; }
      if (this.phase === 'in') { if (this.sw < 1) this.sw = Math.min(1, this.sw + dt / SW_T); else { this.tb = Math.min(1, this.tb + dt / TB_T); if (this.tb >= 1) { this.phase = null; this.bar(); } } this.camK = Math.min(1, this.camK + dt / (SW_T + TB_T * 0.5)); }
      else if (this.phase === 'out') { if (this.tb > 0) this.tb = Math.max(0, this.tb - dt / TB_T); else { this.sw = Math.max(0, this.sw - dt / SW_T); this.camK = Math.max(0, this.camK - dt / SW_T); if (this.sw <= 0) { this.camK = 0; this.finish(); G.rvLeave(); return; } } }
      if (this.brew) { this.brew.t += dt; const b = C.rs && C.rs.bodyM; if (b && Math.random() < dt * 9) { const p = M.tp(b, 0.62 + (Math.random() - 0.5) * 0.12, 1.5, -0.2 + (Math.random() - 0.5) * 0.1); G.P.spawn({ x: p[0], y: p[1], z: p[2], vx: (Math.random() - 0.5) * 0.1, vy: 0.25, vz: (Math.random() - 0.5) * 0.1, life: 1.2, s0: 0.05, s1: 0.22, col: [1, 1, 1], a: 0.35, drag: 0.6 }); } if (this.brew.t >= TEA_T) this.brewDone(); }
      if (this.tea) { this.tea.t += dt; const b = C.rs && C.rs.bodyM; if (b && this.tea.t < HOT && Math.random() < dt * 8) { const c = this.cupLocal(), p = M.tp(b, c[0] + (Math.random() - 0.5) * 0.05, c[1] + CUP * 0.1, c[2] + (Math.random() - 0.5) * 0.05); G.P.spawn({ x: p[0], y: p[1], z: p[2], vx: (Math.random() - 0.5) * 0.06, vy: 0.16, vz: (Math.random() - 0.5) * 0.06, life: 1.8, s0: 0.045, s1: 0.2, col: [1, 1, 1], a: 0.4, drag: 0.5, wob: 0.18 }); } }
      if (this.lie) { this.lie.t += dt; if (!this.lie.done && this.lie.t >= FADE_T) this.wake(); if (this.lie.done && this.lie.t >= FADE_T + 0.6) { this.lie = null; this.fade(0); this.bar(); } }
      // 下雨天开着门坐：说一句，不扣东西（天气系统还没有；G.raining 由它以后提供）
      if (!this.rainSaid && C.slide > 0.5 && typeof G.raining === 'function' && G.raining()) { this.rainSaid = true; G.UI.toast(tt('雨飘进来了。', 'The rain is drifting in.')); }
      if (this.isNight !== G.isNight()) { this.isNight = G.isNight(); this.bar(); }
    },
    cupLocal() { const T = G.VAN.SIT.table; return [T.x - 0.07, T.y, T.z + 0.05]; },
    // 坐在转椅上的自己（第三人称看得见）和桌上的茶杯
    draw(body, env) {
      if (!(this.on || this.sw > 0) || !G.Cam.inside) return;
      const ST = G.VAN.SIT, night = env.night, t = performance.now() / 1000, a = ease(this.sw) * Math.PI, sit = this.tb >= 1 && this.phase !== 'out';
      const base = M.chain(body, M.trans(ST.seat.x, 0.58, ST.seat.z), M.rotY(a));
      const sip = this.tea && this.tea.t < HOT ? Math.max(0, Math.sin(this.tea.t * 0.5)) : 0;   // 时不时端起来喝一口
      const pose = { legL: -1.42, legR: -1.42, blink: (t % 3.7) < 0.12, headYaw: sit ? 0.42 + Math.sin(t * 0.35) * 0.18 : 0, headPitch: -0.08 + Math.sin(t * 0.6) * 0.03, bob: Math.sin(t * 1.4) * 0.006,
        handL: [0.17, 0.44, 0.26], handR: sit ? (sip > 0.92 ? [-0.1, 0.92, 0.28] : [-0.2, 0.64, 0.4]) : [-0.18, 0.44, 0.26] };
      G.drawChar(G.MD.chars[0], base, pose, 0.14 + night * 0.3);
      if (this.tea && this.tb > 0.98) {
        const c = this.cupLocal(), up = sip > 0.92 ? M.tp(base, -0.1, 0.86, 0.3) : null;
        G.R.draw(G.MD.cup, M.chain(up ? M.chain(M.trans(up[0], up[1], up[2]), M.rotY(Math.atan2(base[8], base[10]))) : M.chain(body, M.trans(c[0], c[1], c[2])), M.scale(CUP, CUP, CUP)), { emitAdd: 0.08 + night * 0.25 });
      }
    },
    /* —— 坐着时屏幕下方的按钮（不是面板，营地照常跑）。手机最多 3 个：泡茶或躺下 / 中门 / 起身 —— */
    bar() {
      let el = $('sitbar'); if (!el) { el = document.createElement('div'); el.id = 'sitbar'; el.setAttribute('role', 'group'); document.body.appendChild(el); el.addEventListener('click', (e) => { const b = e.target.closest('button[data-s]'); if (!b) return; G.A.init(); this.act(b.dataset.s); }); }
      el.hidden = !this.on; if (!this.on) { el.innerHTML = ''; return; }
      const busy = this.phase !== null || !!this.lie, night = G.isNight(), door = G.Car.slideTgt > 0.5, B = (k, key, t, cls) => '<button class="' + (cls || 'sub') + '" data-s="' + k + '"' + (busy && k !== 'stand' ? ' disabled' : '') + '>' + (key ? '<span class="kc">' + key + '</span>' : '') + t + '</button>';
      const tea = B('tea', 'T', this.brew ? tt('水快开了…', 'Kettle on…') : tt('泡杯茶', 'Make tea')), lie = B('lie', 'Z', tt('躺下睡到天亮', 'Lie down till morning'));
      el.innerHTML = '<p class="sitcap">' + (this.lie ? tt('躺在车尾的床上……', 'Lying on the bed at the back…') : door ? tt('坐在转椅上，门外是营地，车来来去去。', 'In the swivel seat. The camp goes on outside the door.') : tt('中门关着，车里暖暖的。', 'The door is shut and it is warm inside.')) + '</p><div class="sitrow">' +
        (night ? lie : tea) + B('door', 'O', door ? tt('关上中门', 'Close the door') : tt('拉开中门', 'Open the door')) + (night ? B('tea', 'T', tt('泡杯茶', 'Make tea'), 'sub opt') : '') + B('book', 'J', tt('翻画册', 'Album'), 'sub opt') + B('stand', 'E', tt('起身', 'Stand up'), 'go') + '</div>';
    },
    act(k) { if (k === 'tea') this.makeTea(); else if (k === 'lie') this.lieDown(); else if (k === 'door') this.toggleDoor(); else if (k === 'book') { if (this.phase === null && !this.lie) G.UI.openBook(0); } else if (k === 'stand') this.stand(); },
    fade(on) { let f = $('sitfade'); if (!f) { f = document.createElement('div'); f.id = 'sitfade'; document.body.appendChild(f); } f.classList.toggle('on', !!on); },
    reset() { if (this.on) this.finish(true); else { this.sw = 0; this.tb = 0; this.camK = 0; } }
  };
  function send(ev) { if (G.Away && G.Away.send) G.Away.send(ev); else (Sit.sent = Sit.sent || []).push(ev); }

  // 坐着或站在车厢里时不弹开车 / 开场提示（「往上推左下角的摇杆出发。」「按住 W 出发……」「拖动画面可以绕着车看……」）；进车厢时把已经在屏上的也收掉
  const DRIVE_HINT = /摇杆|按住 W|座舱视角|绕着车看|Push the stick|Hold W|cockpit view|look around the van/;
  Sit.hintOK = (t) => !(G.Cam && G.Cam.inside && DRIVE_HINT.test(String(t)));
  const toast0 = G.UI.toast; G.UI.toast = function (t) { if (!Sit.hintOK(t)) return; return toast0.apply(this, arguments); };
  const clearHints = () => { const box = $('plist'); if (box) for (const o of [...box.children]) if (DRIVE_HINT.test(o.textContent)) o.remove(); };
  const enter0 = G.rvEnter; G.rvEnter = function () { const r = enter0.apply(this, arguments); clearHints(); return r; };
  // 每帧跟在车厢演出后面走；出车厢（关面板、传送、回营地）先收好
  const inTick = G.rvInsideTick; G.rvInsideTick = function (dt) { inTick(dt); Sit.tick(dt); };
  const leave = G.rvLeave; G.rvLeave = function () { Sit.reset(); return leave.apply(this, arguments); };
  // 关上中门时外面的声音闷一点：主音量后面接一个低通
  const aUp = G.A.update; G.A.update = function () {
    aUp.apply(this, arguments); const c = this.ctx; if (!c || !this.master) return;
    if (!this.sitLP) { try { const lp = this.sitLP = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 20000; this.master.disconnect(); this.master.connect(lp); lp.connect(c.destination); } catch (e) { this.sitLP = { frequency: { setTargetAtTime() {} } }; } }
    const m = Sit.muffled(); this.sitLP.frequency.setTargetAtTime(m ? 700 : 20000, c.currentTime, 0.25); if (m && this.wind) this.wind.ng.gain.setTargetAtTime(0.006, c.currentTime, 0.25);
  };
  // 键盘：坐着时 E / Esc 起身、T 泡茶、Z 躺下、O 中门（J 画册沿用主键位）
  window.addEventListener('keydown', (e) => {
    if (!Sit.on || G.UI.modal || !G.playing || e.repeat) return; const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    const map = { e: 'stand', Escape: 'stand', t: 'tea', z: 'lie', o: 'door' }; if (!map[k]) return;
    e.preventDefault(); e.stopImmediatePropagation(); G.A.init(); Sit.act(map[k]);
  }, true);
})();
