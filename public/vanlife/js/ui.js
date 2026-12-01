/* Vanilo · 界面：浮层、任务条、提示、气泡、小地图、路书、补给站 */
'use strict';
(function () {
  const $ = (id) => document.getElementById(id), M = G.M;
  const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const UI = G.UI = {
    dirty: true, modal: null, hudT: 0, miniT: 0, bubbles: [], tags: [], promptKey: '', prompts: [], bookTab: 0,
    init() {
      $('bBook').onclick = () => this.openBook(); $('bView').onclick = () => G.Cam.cycle(); $('bHelp').onclick = () => this.openHelp();
      $('bMute').onclick = () => { G.A.init(); G.A.setMute(!G.S.mute); this.toast(G.S.mute ? '声音已关' : '声音已开'); };
      $('bHome').onclick = () => G.goHome(); $('cJar').onclick = () => { if (G.W.inCamp(G.Car.x, G.Car.z) || (G.Me.mode !== 'drive' && G.W.inCamp(G.Me.x, G.Me.z))) G.collect(); else this.toast('罐子在营地。人或车回到营地才能收。'); };
      $('modal').addEventListener('pointerdown', (e) => { if (e.target.id === 'modal' && this.modal && this.modal !== 'start' && this.modal !== 'return') this.close(); });
      $('keys').innerHTML = '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> 开车 / 走路　<kbd>空格</kbd> 刹车　<kbd>Shift</kbd> 加速<br><kbd>E</kbd> 上下车、互动　<kbd>H</kbd> 喇叭　<kbd>F</kbd> 招手<br><kbd>L</kbd> 大灯　<kbd>T</kbd> 侧边帐　<kbd>V</kbd> 视角　<kbd>R</kbd> 后视　<kbd>B</kbd> 去补给站';
      this.buildMini(); $('mini').onclick = () => { G.A.init(); if (G.playing) G.navShop(); };
      // 世界里的小标签
      const W = G.W, mk = (text, fn, r) => { const el = document.createElement('div'); el.className = 'tag'; el.textContent = text; el.style.display = 'none'; $('bubbles').appendChild(el); this.tags.push({ el, fn, r: r || 30 }); };
      mk('补给站　B', () => [W.SHOP.x, W.h(W.SHOP.x, W.SHOP.z) + 3.4, W.SHOP.z - 2.6], 42);
      mk('铁皮罐', () => [W.JAR.x, W.h(W.JAR.x, W.JAR.z) + 2.2, W.JAR.z], 22);
      mk('你的家位', () => [W.pitches[0].x + 4.3, W.h(9, 6) + 2.2, W.pitches[0].z + 1.6], 34);
      mk('爱心车位', () => [W.pitches[4].x + 4.3, W.h(9, -6) + 2.2, W.pitches[4].z + 1.6], 26);
      mk('浅滩', () => [W.FORD.x, W.WATER + 2.4, W.FORD.z], 40);
      mk('路口　往东：旧镇补给站　往西：日出坡', () => [0, W.h(0, -44) + 3.2, -44], 36);
      mk('路口　往北：营地　往东：旧镇补给站', () => [70, W.h(70, -58) + 3.2, -58], 36);
      for (const s of W.STAMPS) mk(s.name + ' 印章亭', () => G.S.stamps[s.id] ? null : [s.x, W.h(s.x, s.z) + 2.6, s.z], 34);
    },
    // 通知：桌面放进右上角的营地手机，触屏是一条半透明通知栏（CSS 决定外形）。同样的话不重复堆，最多留 3 条
    toast(text, kind) {
      const box = $('plist'), wrap = $('toasts');
      for (const o of [...box.children]) if (o.textContent === text) o.remove();
      const el = document.createElement('div'); el.className = 'toast ' + (kind || ''); el.textContent = text; box.appendChild(el);
      while (box.children.length > 3) box.removeChild(box.firstChild);
      wrap.classList.add('has'); const h = G.S.clock | 0, m = Math.floor((G.S.clock - h) * 60); $('pClock').textContent = (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
      setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); if (!box.children.length) wrap.classList.remove('has'); }, kind === 'story' ? 7500 : 4200);
    },
    sayAt(fn, text, sec) { const el = document.createElement('div'); el.className = 'bubble'; el.textContent = text; $('bubbles').appendChild(el); this.bubbles.push({ el, fn, t: sec || 1.5 }); },
    say(who, text, sec) {
      this.bubbles = this.bubbles.filter(b => { if (b.who === who) { b.el.remove(); return false; } return true; });
      this.sayAt(() => { const C = G.Car, Me = G.Me; if (Me.mode === 'drive') return C.driverM ? M.tp(C.driverM, 0, 1.75, 0) : null; return Me.baseM ? M.tp(Me.baseM, 0, 1.75, 0) : null; }, text, sec);
      this.bubbles[this.bubbles.length - 1].who = who;
    },
    setPrompts(list) {
      const key = list.map(p => p.k + p.t).join('|'); this.prompts = list; if (key === this.promptKey) return; this.promptKey = key;
      const box = $('prompt'); box.innerHTML = '';
      for (const p of list) { const b = document.createElement('button'); b.className = 'pr'; b.innerHTML = '<kbd>' + esc(p.k) + '</kbd>' + esc(p.t); b.onclick = () => { G.A.init(); p.fn(); }; box.appendChild(b); }
      const main = list[0]; $('tE').textContent = main ? main.k : 'E';
    },
    /* —— 小地图底图 —— */
    buildMini() {
      const W = G.W, c = document.createElement('canvas'); c.width = c.height = 300; const x = c.getContext('2d'), S = 300 / 264; this.miniS = S;
      const col = { road: '#c9a071', dirt: '#e2c58c', grass: '#b3c96d', sand: '#ecdcae', wheat: '#e2b85a', water: '#6fb7c4' };
      for (let j = 0; j < 100; j++) for (let i = 0; i < 100; i++) { const wx = (150 - (i * 3 + 1.5)) / S, wz = (150 - (j * 3 + 1.5)) / S; x.fillStyle = col[W.surface(wx, wz).type]; x.fillRect(i * 3, j * 3, 3, 3); }
      x.strokeStyle = '#a97f55'; x.lineWidth = 4; x.lineCap = 'round'; x.lineJoin = 'round';
      for (const r of W.roads) { x.beginPath(); r.forEach((p, i) => { const px = 150 - p[0] * S, py = 150 - p[1] * S; if (i) x.lineTo(px, py); else x.moveTo(px, py); }); x.stroke(); }
      x.strokeStyle = '#f0dcb4'; x.lineWidth = 2; for (const r of W.roads) { x.beginPath(); r.forEach((p, i) => { const px = 150 - p[0] * S, py = 150 - p[1] * S; if (i) x.lineTo(px, py); else x.moveTo(px, py); }); x.stroke(); }
      this.miniBase = c;
    },
    drawMini() {
      const W = G.W, S = this.miniS, cv = $('mini'), x = cv.getContext('2d'), P = G.Me.mode === 'drive' ? G.Car : G.Me;
      // 以玩家为中心，放大 1.6 倍
      const Z = 1.6, px = 150 - P.x * S, py = 150 - P.z * S;
      x.save(); x.clearRect(0, 0, 300, 300); x.beginPath(); x.arc(150, 150, 150, 0, 6.3); x.clip();
      x.fillStyle = '#9fb38a'; x.fillRect(0, 0, 300, 300);
      x.translate(150, 150); x.scale(Z, Z); x.translate(-px, -py); x.drawImage(this.miniBase, 0, 0);
      const dot = (wx, wz, c, r) => { x.fillStyle = c; x.strokeStyle = '#2a2530'; x.lineWidth = 1.2; x.beginPath(); x.arc(150 - wx * S, 150 - wz * S, r, 0, 6.3); x.fill(); x.stroke(); };
      for (const s of W.STAMPS) dot(s.x, s.z, G.S.stamps[s.id] ? '#e5713a' : '#fbf2e0', 3.2);
      dot(W.SHOP.x, W.SHOP.z, '#3f8f8b', 4); dot(W.pitches[0].x, W.pitches[0].z, '#f2a93c', 4.4);
      for (const e of G.Guests.list) if (e.st !== 'empty') dot(e.x, e.z, '#fff', 2.4);
      if (G.Me.mode !== 'drive') dot(G.Car.x, G.Car.z, G.PAINTS.find(p => p.id === G.S.paint).c, 3.6);
      const t = G.navTarget();
      if (t) { const tx = 150 - t.x * S, ty = 150 - t.z * S, k = 4 + Math.sin(Date.now() / 220) * 1.5; x.strokeStyle = '#e5713a'; x.lineWidth = 2.4; x.beginPath(); x.arc(tx, ty, k + 2, 0, 6.3); x.stroke(); }
      x.restore();
      // 目标在圈外：边缘指一下
      if (t) { const dx = -(t.x - P.x) * S * Z, dy = -(t.z - P.z) * S * Z, d = Math.hypot(dx, dy); if (d > 138) { x.fillStyle = '#e5713a'; x.strokeStyle = '#2a2530'; x.lineWidth = 2; x.beginPath(); x.arc(150 + dx / d * 138, 150 + dy / d * 138, 8, 0, 6.3); x.fill(); x.stroke(); } }
      // 玩家箭头
      const yaw = G.Me.mode === 'drive' ? G.Car.yaw : G.Me.yaw; x.save(); x.translate(150, 150); x.rotate(Math.atan2(-Math.sin(yaw), Math.cos(yaw)));
      x.fillStyle = '#2a2530'; x.beginPath(); x.moveTo(0, -15); x.lineTo(10, 11); x.lineTo(0, 5); x.lineTo(-10, 11); x.closePath(); x.fill(); x.strokeStyle = '#fbf2e0'; x.lineWidth = 2; x.stroke(); x.restore();
    },
    renderQuest() {
      const S = G.S, q = G.quest(), el = $('quest');
      if (!q) { el.innerHTML = '<div class="ch"><span>自由旅行</span></div><h2>想去哪儿都行</h2><p>主线走完了。继续接待露营者、攒印章和图鉴，更多章节在路上。</p>'; return; }
      const pr = q.prog ? q.prog(S.qp) : null;
      el.innerHTML = '<div class="ch"><span>' + esc(q.ch) + '</span><span>' + (S.quest + 1) + ' / ' + G.QUESTS.length + '</span></div><h2>' + esc(q.t) + '</h2><p>' + esc(q.hint) + '</p>' +
        (pr ? '<div class="bar"><i style="width:' + Math.round(pr[0] / pr[1] * 100) + '%"></i></div>' : '') + '<div class="way" id="qWay"></div>';
    },
    update(dt, env) {
      const S = G.S, C = G.Car, R = G.R, driving = G.Me.mode === 'drive';
      // 气泡与标签
      this.bubbles = this.bubbles.filter(b => { b.t -= dt; if (b.t <= 0) { b.el.remove(); return false; } const p = b.fn(); const s = p && R.project(p[0], p[1], p[2]); if (s) { b.el.style.display = ''; b.el.style.left = s[0] + 'px'; b.el.style.top = (s[1] - 8) + 'px'; } else b.el.style.display = 'none'; return true; });
      const P = driving ? C : G.Me;
      for (const t of this.tags) { const p = this.modal ? null : t.fn(); let show = false; if (p && Math.hypot(p[0] - P.x, p[2] - P.z) < t.r) { const s = R.project(p[0], p[1], p[2]); if (s && s[0] > 0 && s[1] > 40) { t.el.style.left = s[0] + 'px'; t.el.style.top = s[1] + 'px'; show = true; } } t.el.style.display = show ? '' : 'none'; }
      // 仪表：转向灯每帧跟
      const cl = (id, on) => { const e = $(id); if (e._on !== on) { e._on = on; e.classList.toggle('on', on); } };
      cl('sigL', driving && C.sigL && C.blinkOn); cl('sigR', driving && C.sigR && C.blinkOn); cl('iBrake', driving && C.braking); cl('iLamp', C.headOn); cl('iBoost', driving && C.boost > 0.3);
      this.hudT -= dt; this.miniT -= dt;
      if (this.miniT <= 0) { this.miniT = 0.12; this.drawMini(); }
      if (this.hudT <= 0) {
        this.hudT = 0.15;
        $('vSpeed').textContent = driving ? Math.round(Math.abs(C.v) * 3.6) : Math.round(G.Me.sp * 3.6);
        document.body.classList.toggle('cock', driving && G.Cam.mode === 1);
        const tf = $('tF'), tfl = driving ? '喇叭' : '招手'; if (tf.textContent !== tfl) { tf.textContent = tfl; tf.setAttribute('aria-label', tfl); }
        $('gear').textContent = !driving ? '步' : C.v < -0.05 ? 'R' : Math.abs(C.v) < 0.05 ? 'P' : 'D';
        $('iLamp').textContent = '大灯 ' + ({ auto: '自动', on: '常开', off: '关' })[C.lightMode];
        $('vGold').textContent = S.gold; $('vJar').textContent = S.pending; $('vWood').textContent = S.wood;
        const jar = $('cJar'); jar.classList.toggle('has', S.pending > 0); jar.classList.toggle('full', S.pending >= G.PENDING_CAP);
        const h = S.clock | 0, m = Math.floor((S.clock - h) * 6) * 10; $('vPart').textContent = G.Env.label(S.clock); $('vClock').textContent = (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
        if (this.dirty) { this.dirty = false; this.renderQuest(); if (this.modal === 'book') this.openBook(this.bookTab); if (this.modal === 'shop') this.openShop(); }
        // 任务进度与方向
        const q = G.quest(), way = $('qWay');
        if (q && way) {
          if (q.prog) { const pr = q.prog(S.qp), bar = document.querySelector('#quest .bar i'); if (bar) bar.style.width = Math.round(pr[0] / pr[1] * 100) + '%'; }
          const t = G.navTarget();
          if (t) { const dx = t.x - P.x, dz = t.z - P.z, d = Math.hypot(dx, dz), cy = G.Cam.yaw, f = dx * Math.sin(cy) + dz * Math.cos(cy), l = dx * Math.cos(cy) - dz * Math.sin(cy); way.innerHTML = '<i class="arrow" style="transform:rotate(' + Math.atan2(-l, f).toFixed(2) + 'rad)"></i>' + (G.navTo ? esc(G.navTo.label) + ' ' : '') + '还有 ' + Math.round(d) + ' 米' + (q.prog ? '　' + q.prog(S.qp).join(' / ') : ''); }
          else way.textContent = q.prog ? q.prog(S.qp).join(' / ') : '';
        }
      }
    },
    /* —— 面板 —— */
    open(name, html, clear) { this.modal = name; $('sheet').innerHTML = html; const m = $('modal'); m.hidden = false; m.classList.toggle('clear', !!clear); $('sheet').scrollTop = 0; G.inp.th = G.inp.st = 0; },
    close() { this.modal = null; $('modal').hidden = true; $('stage').focus(); },
    pickers() {
      const S = G.S;
      return '<h3>车型（顶高）</h3><div class="seg" id="segVar">' + G.VAN.VARIANTS.map((v, i) => '<button data-i="' + i + '" class="' + (S.variant === i ? 'on' : '') + '">' + v.name + ' ' + v.H + ' m</button>').join('') + '</div>' +
        '<h3>车漆</h3><div class="row" id="rowPaint">' + G.PAINTS.map(p => '<button class="swatch ' + (S.paint === p.id ? 'on' : '') + '" data-id="' + p.id + '" title="' + p.name + '" aria-label="' + p.name + '" style="background:' + p.c + '"></button>').join('') + '</div>';
    },
    bindPickers(redo) {
      document.querySelectorAll('#segVar button').forEach(b => b.onclick = () => { G.S.variant = +b.dataset.i; G.A.play('pop'); redo(); });
      document.querySelectorAll('#rowPaint button').forEach(b => b.onclick = () => { G.S.paint = b.dataset.id; G.A.play('pop'); redo(); });
    },
    openStart(hasSave) {
      const html = '<h1>Vanilo</h1><p class="lead">开一辆自己的小房车，在暮色山谷里安一个家位。有人来停车，你就招招手。出门多远，都有地方回来。</p>' + this.pickers() +
        '<p class="note" style="margin-top:14px">人高 1.4 米，车长 5.6 米，车高 ' + G.VAN.VARIANTS[G.S.variant].H + ' 米。车顶是一整块全景天窗，开车时看得见司机打方向。</p>' +
        '<div class="row" style="margin-top:16px"><button class="go" id="goStart">' + (hasSave ? '继续旅程' : '出发') + '</button>' + (hasSave ? '<button class="sub" id="goNew">重新开始</button>' : '') + '</div>';
      this.open('start', html, true); this.bindPickers(() => this.openStart(hasSave));
      $('goStart').onclick = () => G.begin(); const n = $('goNew'); if (n) n.onclick = () => { if (n.dataset.sure) G.resetSave(); else { n.dataset.sure = 1; n.textContent = '再点一次，清空存档'; } };
    },
    openReturn(sum, gift) {
      const S = G.S; let h = '<h2>欢迎回来</h2>';
      if (gift) h += '<p class="lead">连续第 ' + gift.day + ' 天回到山谷，收到 <b>' + gift.gold + ' 金</b>。明天来是 ' + gift.next + ' 金。</p><div class="ladder">' + G.LADDER.map((n, i) => '<span class="' + (i + 1 === gift.day ? 'on' : '') + '">第' + (i + 1) + '天<br>' + n + '</span>').join('') + '</div><p class="note">断了也没关系，只是从第 1 天重新数，已经拿到的不会少。</p>';
      if (sum && sum.minutes > 3) h += '<h3>你不在的时候</h3><p>山谷里过了 ' + (sum.minutes / 60).toFixed(1) + ' 个小时。来了 ' + sum.arrivals + ' 位露营者，铁皮罐里多了 ' + sum.gold + ' 金' + (sum.love > 0 ? '，爱心车位公益停靠 ' + sum.love.toFixed(1) + ' 小时' : '') + '。' + (sum.lost > 0 ? '罐子装满了（上限 ' + G.PENDING_CAP + ' 金），满了以后就先不涨。' : '') + '</p>';
      h += '<p class="note">罐里现在有 ' + S.pending + ' 金，回营地在罐子旁收取。</p><div class="row" style="margin-top:12px"><button class="go" id="goBack">继续旅程</button></div>';
      this.open('return', h, true); $('goBack').onclick = () => { G.A.init(); this.close(); };
    },
    openShop() {
      const S = G.S; G.ev('shop');
      if (S.fuel == null) S.fuel = 100; const need = Math.ceil(100 - S.fuel);
      let h = '<div class="head"><h2>旧镇补给站</h2><button class="x" id="xClose" aria-label="关闭">×</button></div><p>老板说：慢慢挑，不着急。装上的东西都看得见，也都有用。你有 <b>' + S.gold + ' 金</b>。</p>' +
        '<div class="item"><h4>加油<span class="tagline">油量 ' + Math.round(S.fuel) + '%</span></h4><p>每 1% 油 0.5 金。钱不够，老板也会先给你加到 30%（一次就够，不用再点）。</p><div class="act"><button class="sub" id="fuelBtn"' + (need < 1 ? ' disabled' : '') + '>' + (need < 1 ? '已加满' : S.gold >= Math.ceil(need * 0.5) ? '加满 ' + Math.ceil(need * 0.5) + ' 金' : '钱不够：' + S.gold + ' 金加油') + '</button></div></div><div class="list" style="margin-top:8px">';
      for (const u of G.UPGRADES) { const own = S.up[u.id]; h += '<div class="item ' + (own ? 'owned' : '') + '"><h4>' + u.name + '<span class="tagline">装在' + u.at + '</span></h4><p>' + (typeof u.desc === 'function' ? u.desc() : u.desc) + '</p><div class="act">' + (own ? '<span class="note">已装上</span>' : '<button class="sub" data-buy="' + u.id + '"' + (S.gold < u.cost ? ' disabled' : '') + '>' + u.cost + ' 金</button>') + '</div></div>'; }
      h += '</div><p class="note" style="margin-top:8px">下一版货架：升顶帐篷、背包箱、摩托车架。</p><h2 style="margin-top:14px">改装铺（免费）</h2><p>换顶高、换车漆不花钱。朋友是靠这些认出你的车的。</p>' + this.pickers();
      this.open('shop', h); $('xClose').onclick = () => this.close(); this.bindPickers(() => this.openShop());
      const fb = $('fuelBtn'); if (fb) fb.onclick = () => { const r = G.refuel(); if (r.gift > 0) this.toast('老板说：先拿去开，下回再给。油加到 ' + Math.round(r.fuel) + '%。'); G.A.play('coin'); this.openShop(); };
      document.querySelectorAll('[data-buy]').forEach(b => b.onclick = () => { G.buy(b.dataset.buy); this.openShop(); });
    },
    openHelp() {
      const h = '<div class="head"><h2>怎么玩</h2><button class="x" id="xClose" aria-label="关闭">×</button></div>' +
        '<dl class="kv"><dt>开车</dt><dd>W / S 油门与倒车，A / D 转向，空格刹车，按住 Shift 加速挡。手机用左下角摇杆，「加速」按钮按住即可。</dd><dt>下车</dt><dd>停稳按 E。走路还是 W A S D，按住 Shift（手机按「加速」）奔跑，走回车旁按 E 上车。</dd><dt>互动</dt><dd>画面下方会出现能做的事：生火、坐下、收取、进补给站（B）。印章亭走近或开近就会盖上。</dd><dt>招手与喇叭</dt><dd>开车时 H（手机点「喇叭」）按喇叭；下车后 F（手机点「招手」）向 13 米内停好的露营者招手，路书会记次数。只是打招呼，不影响收入。</dd><dt>后视</dt><dd>两侧后视镜和车内流媒体后视镜都是实时画面。挂倒挡会自动弹出倒车影像（带辅助线和雷达距离），R 可以让后视画面一直开着。</dd><dt>车道保持</dt><dd>默认开：在路上松开方向时，车会顺着路走、往路中间靠。K 开关。</dd><dt>导航</dt><dd>任务目标会在小地图、车机和橙色光柱上标出。想去补给站时在任何地方按 B，或点一下小地图。</dd><dt>灯</dt><dd>大灯天黑自动亮，L 切换。转向灯打方向时自己闪，刹车灯、倒车灯也都是自动的。</dd><dt>视角</dt><dd>V 在跟随、座舱、远眺之间换。拖动画面环绕，滚轮或双指缩放，C 复位。</dd><dt>营地</dt><dd>露营者自己来、自己走，离开时把停车费放进铁皮罐，上限 ' + G.PENDING_CAP + ' 金，满了就先不涨。没有倒计时，也不会扣钱。</dd><dt>卡住了</dt><dd>右上角「回营地」把车送回家位。</dd><dt>画面卡</dt><dd>会自动先降分辨率、关阴影，再降低后视镜刷新；还卡就只在倒车时出影像。地址后加 ?mirror=0 可以关掉实时后视。</dd></dl>';
      this.open('help', h); $('xClose').onclick = () => this.close();
    },
    openBook(tab) {
      const S = G.S; if (tab != null) this.bookTab = tab; const T = this.bookTab, names = ['任务', '收据', '印章', '技能卡', '图鉴', '卡片', '设计笔记'];
      let h = '<div class="head"><h2>路书</h2><button class="x" id="xClose" aria-label="关闭">×</button></div><div class="tabs">' + names.map((n, i) => '<button data-tab="' + i + '" class="' + (i === T ? 'on' : '') + '">' + n + '</button>').join('') + '</div>';
      if (T === 0) {
        let ch = ''; G.QUESTS.forEach((q, i) => { if (q.ch !== ch) { ch = q.ch; h += '<h3>' + ch + '</h3>'; } const st = i < S.quest ? 'done' : i === S.quest ? 'cur' : ''; h += '<div class="q ' + st + '"><i>' + (i < S.quest ? '✓' : i === S.quest ? '▸' : '·') + '</i><span>' + (i <= S.quest ? esc(q.t) : '？？？') + '</span><span class="note">' + (q.reward ? q.reward + ' 金' : '') + '</span></div>'; });
        h += '<p class="note" style="margin-top:12px">累计行驶 ' + (S.stats.dist / 1000).toFixed(1) + ' 公里，接待 ' + S.stats.guests + ' 位露营者，招手 ' + S.stats.greets + ' 次。</p>';
      } else if (T === 1) {
        h += '<p>每一次来访都留一张收据：谁来过、停了多久、你有没有本人招手。没招手也一样收费。</p><div class="list">';
        if (!S.receipts.length) h += '<p class="note">还没有人来过。回营地等一等。</p>';
        for (const r of S.receipts) h += '<div class="item"><h4>' + esc(r.name) + '<span class="tagline">' + G.pitchName(r.pitch) + ' · 第 ' + r.day + ' 天</span></h4><p>停了 ' + r.hours + ' 小时，' + (r.pitch === 'love' ? '爱心车位不收费，计入公益时长' : '留下 ' + r.fee + ' 金') + '。' + (r.greeted ? '你本人招手迎接。' : '营地自己接待。') + (r.story ? '<br>' + esc(r.story) : '') + '</p></div>';
        h += '</div><p class="note" style="margin-top:10px">爱心车位累计公益停靠 ' + (S.love / 60).toFixed(1) + ' 小时。满 12 小时营地门口添两个花坛，满 36 小时立一根旗杆。</p>';
      } else if (T === 2) {
        h += '<p>每到一处，印章亭会给路书盖一枚章，再给 50 金路费。</p><div class="grid">';
        for (const s of G.W.STAMPS) h += '<div class="stampc ' + (S.stamps[s.id] ? 'on' : '') + '">' + s.name + '<small>' + (S.stamps[s.id] ? '第 ' + S.stamps[s.id] + ' 天' : '还没去') + '</small></div>';
        h += '</div>';
      } else if (T === 3) {
        h += '<p>出门带 0 到 3 张技能卡。你和露营者同在营地时，两边的卡会碰出一件一起做的事，记进收据。卡只改变你们一起做什么，不改变谁赚得多。</p><div class="list">';
        for (const id in G.CARDS) { const c = G.CARDS[id], own = S.cards[id], eq = S.equip.includes(id); h += '<div class="item ' + (eq ? 'owned' : '') + '"><h4>' + c.name + (own ? '' : '<span class="tagline">未学会</span>') + '</h4><p>' + (own ? c.about : '怎么学：' + c.how) + '</p><div class="act">' + (own ? '<button class="sub" data-eq="' + id + '">' + (eq ? '卸下' : '装上') + '</button>' : '') + '</div></div>'; }
        h += '</div>';
      } else if (T === 4) {
        const n = Object.keys(S.dex).length; h += '<p>来过营地的车型会点亮在这里，共 24 款（3 种顶高 × 8 种车漆）。已点亮 ' + n + ' 款。</p><div class="grid">';
        G.VAN.VARIANTS.forEach((v, vi) => G.PAINTS.forEach(p => { const k = vi + '-' + p.id, c = S.dex[k]; h += '<div class="cell ' + (c ? 'on' : 'off') + '"><div class="dot" style="' + (c ? 'background:' + p.c + ';height:' + (16 + vi * 4) + 'px' : '') + '"></div>' + (c ? p.name + v.name + '<br>来过 ' + c + ' 次' : '？') + '</div>'; }));
        h += '</div>';
      } else if (T === 5) {
        h += '<p>给车和营地拍一张，留作纪念。卡片只是纪念，不给奖励，也不带任何链接。</p><div class="row"><button class="go" id="mkCard">拍一张</button></div><img id="snap" alt="露营卡片"' + (this.snapURL ? ' src="' + this.snapURL + '"' : ' style="display:none"') + '><p class="note" id="snapNote" style="' + (this.snapURL ? '' : 'display:none;') + 'margin-top:8px">长按或右键图片可以保存。</p>';
      } else {
        h += '<h3>人车比例</h3><dl class="kv"><dt>人</dt><dd>高 1.4 米，头 0.56 米，约 2.5 头身的方块 Q 版。</dd><dt>车</dt><dd>长 5.6 × 宽 2.1 × 高 2.5 / 2.8 / 3.05 米，轴距 3.4 米，轮径 0.76 米。</dd><dt>关系</dt><dd>人高 : 车长 = 1 : 4，人高 : 车高 ≈ 1 : 2。坐进驾驶位，肩在窗槛，头在侧窗正中。骨架按真车关系，可爱只做在表面。</dd></dl>' +
          '<h3>循环</h3><p>选车 → 主线任务 → 升级装备 → 经营车位 → 认车与分享。露营者自己来停，离开后停车费进铁皮罐，回营地才收，罐子有上限、没有倒计时。</p>' +
          '<h3>来自 camp-empire 讨论的做法</h3><p>开局 1000 金、侧边帐 800 金、停靠费 10 金/小时、单次 12 小时封顶、待收取上限 1300 金、7 日连登梯度、爱心车位只计公益时长、邀请与收据取代贴条和没收、六张起始技能卡与规则表、大灯自动、转向灯 1.5 Hz。</p>' +
          '<h3>这一版自己补的</h3><p>全景天窗座舱，让跟随视角也看得见司机；游戏内 1 小时等于现实 20 秒，方便一次坐下来看完昼夜；印章亭把主线和地图串起来；升级件各有一个看得见的玩法用途；公益时长换营地公共装饰。</p>' +
          '<h3>下一版想做</h3><p>真人好友代客停靠与来访收据同步、天气与「雨天搭帐」、升顶帐篷与背包箱、自动泊回家位、更远的山路。</p><p class="note">所有数值都是提案值，等试玩后再定。</p>';
      }
      this.open('book', h); $('xClose').onclick = () => this.close();
      document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => this.openBook(+b.dataset.tab));
      document.querySelectorAll('[data-eq]').forEach(b => b.onclick = () => { const id = b.dataset.eq, i = S.equip.indexOf(id); if (i >= 0) S.equip.splice(i, 1); else if (S.equip.length < 3) S.equip.push(id); else this.toast('最多带 3 张。先卸下一张。'); G.A.play('pop'); this.openBook(3); });
      const mk = $('mkCard'); if (mk) mk.onclick = () => { mk.disabled = true; G.snapReq = (cv) => { this.makeCard(cv); mk.disabled = false; }; };
    },
    makeCard(src) {
      const S = G.S, c = document.createElement('canvas'); c.width = 720; c.height = 960; const x = c.getContext('2d');
      x.fillStyle = '#fbf2e0'; x.fillRect(0, 0, 720, 960);
      const sw = src.width, sh = src.height, ar = 680 / 520; let cw = sw, chh = sw / ar; if (chh > sh) { chh = sh; cw = sh * ar; }
      x.drawImage(src, (sw - cw) / 2, (sh - chh) / 2, cw, chh, 20, 20, 680, 520);
      x.strokeStyle = '#2a2530'; x.lineWidth = 4; x.strokeRect(20, 20, 680, 520); x.strokeRect(8, 8, 704, 944);
      const disp = '"ZCOOL KuaiLe","PingFang SC","Microsoft YaHei",sans-serif', body = '"PingFang SC","Microsoft YaHei",sans-serif';
      x.fillStyle = '#2a2530'; x.font = '46px ' + disp; x.fillText('Vanilo · 露营卡片', 36, 612);
      const d = new Date(); x.font = '20px ' + body; x.fillStyle = '#5b5262';
      x.fillText(d.getFullYear() + ' 年 ' + (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日　山谷第 ' + S.day + ' 天　' + G.Env.label(S.clock), 36, 650);
      x.fillStyle = '#3f8f8b'; x.font = 'bold 22px ' + body; x.fillText(G.vanName({ paint: S.paint, variant: S.variant }) + '　已装 ' + Object.keys(S.up).length + ' 件装备', 36, 700);
      const rows = [['行驶', (S.stats.dist / 1000).toFixed(1) + ' 公里'], ['接待露营者', S.stats.guests + ' 位'], ['本人招手', S.stats.greets + ' 次'], ['印章', Object.keys(S.stamps).length + ' / ' + G.W.STAMPS.length], ['车型图鉴', Object.keys(S.dex).length + ' / 24'], ['公益停靠', (S.love / 60).toFixed(1) + ' 小时']];
      rows.forEach((r, i) => { const cx = 36 + (i % 3) * 222, cy = 760 + (i / 3 | 0) * 84; x.fillStyle = '#5b5262'; x.font = '17px ' + body; x.fillText(r[0], cx, cy); x.fillStyle = '#2a2530'; x.font = '30px ' + disp; x.fillText(r[1], cx, cy + 36); });
      x.fillStyle = '#e5713a'; x.font = '18px ' + body; x.fillText('出门多远，都有地方回来。', 36, 928);
      const img = $('snap'); if (img) { try { img.src = this.snapURL = c.toDataURL('image/jpeg', 0.9); img.style.display = 'block'; $('snapNote').style.display = 'block'; G.ev('card'); G.A.play('stamp'); } catch (e) { this.toast('这台设备暂时拍不了卡片。'); } }
    }
  };
})();
