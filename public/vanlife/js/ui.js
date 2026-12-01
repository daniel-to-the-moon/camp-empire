/* Vanilo · 界面：浮层、便签、键帽、提示、气泡、小地图、路书画册、回访、补给站 */
'use strict';
(function () {
  const $ = (id) => document.getElementById(id), M = G.M;
  const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  // 贴纸上的小图标（24×24）
  const ICON = {
    fire: '<path d="M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-4-1-6 1-9z" fill="#e5713a"/><path d="M12 13c1 1 2 2 2 3.5a2 2 0 0 1-4 0c0-1.500 1-2.500 2-3.500z" fill="#f2c14e"/>',
    hand: '<path d="M8 21c-2-2-3-5-3-8l2-1 1 3V5.500a1.300 1.300 0 0 1 2.600 0V11h.800V4a1.300 1.300 0 0 1 2.600 0v7h.800V5.500a1.300 1.300 0 0 1 2.600 0V15c0 3-1 5-2 6z" fill="#f2b48a" stroke="#2a2530" stroke-width="1"/>',
    star: '<path d="M12 3l2.600 5.600 6.100.700-4.500 4.200 1.200 6L12 16.500 6.600 19.500l1.200-6L3.300 9.300l6.100-.700z" fill="#f2c14e" stroke="#2a2530" stroke-width="1"/>',
    sun: '<circle cx="12" cy="13" r="5" fill="#f2a93c"/><path d="M12 3v3M4 13H1.500M22.500 13H20M5.500 6.500l1.800 1.800M18.500 6.500l-1.800 1.800" stroke="#e5713a" stroke-width="2" stroke-linecap="round"/><path d="M2 19h20" stroke="#3f8f8b" stroke-width="2" stroke-linecap="round"/>',
    water: '<path d="M2 9c2.500-2.500 4.500 2.500 7 0s4.500 2.500 7 0 4 1.500 6 0M2 15c2.500-2.500 4.500 2.500 7 0s4.500 2.500 7 0 4 1.500 6 0" fill="none" stroke="#3f8f8b" stroke-width="2.200" stroke-linecap="round"/>',
    log: '<rect x="3" y="8" width="18" height="8" rx="4" fill="#b98556" stroke="#2a2530" stroke-width="1"/><ellipse cx="18" cy="12" rx="3" ry="4" fill="#e8c08a" stroke="#2a2530" stroke-width="1"/>',
    wheel: '<circle cx="12" cy="12" r="8" fill="#2e2b32"/><circle cx="12" cy="12" r="4" fill="#c5c8cc"/><circle cx="12" cy="12" r="1.500" fill="#e5713a"/>',
    tent: '<path d="M3 19L12 5l9 14z" fill="#e5713a" stroke="#2a2530" stroke-width="1" stroke-linejoin="round"/><path d="M12 5v14M9 19l3-6 3 6z" fill="#fbf2e0" stroke="#2a2530" stroke-width="1" stroke-linejoin="round"/>',
    cam: '<rect x="3" y="7" width="18" height="12" rx="2.500" fill="#5b5262"/><rect x="8" y="4.500" width="6" height="3.500" rx="1" fill="#5b5262"/><circle cx="12" cy="13" r="3.600" fill="#cfeef2" stroke="#fbf2e0" stroke-width="1.400"/>',
    key: '<circle cx="8" cy="12" r="4.500" fill="none" stroke="#f2a93c" stroke-width="2.600"/><path d="M12.500 12H21M18 12v3.500M15 12v2.500" stroke="#f2a93c" stroke-width="2.600" stroke-linecap="round"/>',
    pin: '<path d="M12 21s6-6.500 6-11a6 6 0 0 0-12 0c0 4.500 6 11 6 11z" fill="#e5713a" stroke="#2a2530" stroke-width="1"/><circle cx="12" cy="10" r="2.200" fill="#fbf2e0"/>',
    van: '<rect x="3" y="7" width="18" height="10" rx="3" fill="#6a98b8" stroke="#2a2530" stroke-width="1"/><rect x="5.500" y="9" width="5" height="3.500" rx="1" fill="#cfeef2"/><rect x="12.500" y="9" width="5" height="3.500" rx="1" fill="#cfeef2"/><circle cx="8" cy="17.500" r="2.200" fill="#2e2b32"/><circle cx="16.500" cy="17.500" r="2.200" fill="#2e2b32"/>'
  };
  const STK = { day1: 'key', fire: 'fire', greet: 'hand', sit: 'star', pier: 'water', wood: 'log', drive: 'wheel', dawn: 'sun', dusk: 'sun', s_lake: 'pin', s_hill: 'pin', s_woods: 'pin', s_mill: 'pin', awning: 'tent', ford: 'water', card: 'cam', dex6: 'van' };
  const UI = G.UI = {
    dirty: true, modal: null, hudT: 0, miniT: 0, bubbles: [], tags: [], promptKey: '', prompts: [], bookTab: 0, keyMode: '',
    icon(k, size) { return '<svg viewBox="0 0 24 24" width="' + (size || 26) + '" height="' + (size || 26) + '" aria-hidden="true">' + (ICON[k] || ICON.pin).replace(/(\d)\.(\d)00/g, '$1.$2') + '</svg>'; },
    stk(k, title, off) { return '<span class="stk' + (off ? ' off' : '') + '" title="' + esc(title || '') + '">' + this.icon(k, 28) + '</span>'; },
    // 车贴纸：侧面的小房车，颜色和顶高跟实车走
    vanSvg(color, variant, w) {
      const t = 28 - variant * 7, body = 'M12 62V' + (t + 8) + 'q0-8 8-8h62q8 0 12 7l9 15 8 4q3 2 3 6v10z';
      return '<svg class="vstk" viewBox="0 0 126 84" width="' + (w || 120) + '" aria-hidden="true"><g stroke-linejoin="round">' +
        '<path d="' + body + '" fill="#fff" stroke="#fff" stroke-width="11"/><circle cx="36" cy="64" r="11" fill="#fff" stroke="#fff" stroke-width="8"/><circle cx="92" cy="64" r="11" fill="#fff" stroke="#fff" stroke-width="8"/>' +
        (variant === 2 ? '<path d="M70 ' + (t + 1) + 'h22q8 0 11 9l2 6H70z" fill="#f6ead2" stroke="#2a2530" stroke-width="2.500"/>' : '') +
        '<path d="' + body + '" fill="' + color + '" stroke="#2a2530" stroke-width="2.500"/>' +
        '<path d="M14 ' + (t + 2) + 'h66v-2q0-8-8-8H20q-6 0-6 8z" fill="#f6ead2" opacity=".9"/>' +
        '<rect x="20" y="' + (t + 10) + '" width="22" height="13" rx="3" fill="#cfeef2" stroke="#2a2530" stroke-width="2"/><rect x="48" y="' + (t + 10) + '" width="22" height="13" rx="3" fill="#cfeef2" stroke="#2a2530" stroke-width="2"/>' +
        '<path d="M77 ' + (t + 10) + 'h10l9 14H77z" fill="#cfeef2" stroke="#2a2530" stroke-width="2"/><rect x="12" y="47" width="102" height="3.500" fill="#ea7a3c"/>' +
        '<circle cx="36" cy="64" r="9.500" fill="#2e2b32"/><circle cx="36" cy="64" r="4" fill="#c5c8cc"/><circle cx="92" cy="64" r="9.500" fill="#2e2b32"/><circle cx="92" cy="64" r="4" fill="#c5c8cc"/></g></svg>';
    },
    myVan(w) { const S = G.S; return this.vanSvg(G.PAINTS.find(p => p.id === S.paint).c, S.variant, w); },
    init() {
      $('bBook').onclick = () => this.openBook(); $('bView').onclick = () => G.Cam.cycle(); $('bHelp').onclick = () => this.openHelp(); $('bNav').onclick = () => G.cycleNav(); $('mini').onclick = () => { G.A.init(); if (G.playing) G.cycleNav(); };
      $('bMute').onclick = () => { G.A.init(); G.A.setMute(!G.S.mute); this.toast(G.S.mute ? '声音已关' : '声音已开'); };
      $('bHome').onclick = () => G.goHome();
      $('cJar').onclick = () => { if (G.W.inCamp(G.Car.x, G.Car.z) || (G.Me.mode !== 'drive' && G.W.inCamp(G.Me.x, G.Me.z))) G.collect(); else { G.setNav(G.W.pitches[0], '家位', 'home'); this.toast('罐子在营地，人或车回到营地才能收。导航已经指向家位。'); } };
      $('modal').addEventListener('pointerdown', (e) => { if (e.target.id === 'modal' && this.modal && this.modal !== 'start' && this.modal !== 'return') this.close(); });
      this.buildMini();
      // 世界里的小标签
      const W = G.W, mk = (text, fn, r) => { const el = document.createElement('div'); el.className = 'tag'; el.textContent = text; el.style.display = 'none'; $('bubbles').appendChild(el); this.tags.push({ el, fn, r: r || 30 }); };
      mk('补给站　B', () => [W.SHOP.x, W.h(W.SHOP.x, W.SHOP.z) + 3.4, W.SHOP.z - 2.6], 42);
      mk('铁皮罐', () => [W.JAR.x, W.h(W.JAR.x, W.JAR.z) + 2.2, W.JAR.z], 22);
      mk('火塘', () => [W.FIRE.x, W.FIRE.y + 1.9, W.FIRE.z], 30);
      mk('你的家位', () => [W.pitches[0].x + 4.3, W.h(9, 6) + 2.2, W.pitches[0].z + 1.6], 34);
      mk('爱心车位', () => [W.pitches[4].x + 4.3, W.h(9, -6) + 2.2, W.pitches[4].z + 1.6], 26);
      mk('路口　往东：旧镇补给站　往西：日出坡', () => [0, W.h(0, -44) + 3.2, -44], 36);
      mk('路口　往北：营地　往东：旧镇补给站', () => [70, W.h(70, -58) + 3.2, -58], 36);
      mk('长椅　朝东看日出', () => [W.HILL.x - 3.5, W.h(W.HILL.x - 3.5, W.HILL.z - 1.5) + 1.9, W.HILL.z - 1.5], 26);
      mk('栈桥　朝西看日落', () => [W.PIER_END.x, W.PIER.y + 1.7, W.PIER_END.z], 30);
      mk('浅滩', () => [W.FORD.x, W.WATER + 2.4, W.FORD.z], 40);
      for (const s of W.STAMPS) mk(s.name + ' 印章亭', () => G.S.stamps[s.id] ? null : [s.x, W.h(s.x, s.z) + 2.6, s.z], 34);
    },
    // 通知（#155）：桌面和触屏都是一条半透明通知栏，不接收点击。同样的话不重复堆，最多留 3 条
    toast(text, kind) {
      const box = $('plist'), wrap = $('toasts');
      for (const o of [...box.children]) if (o.textContent === text) o.remove();
      const el = document.createElement('div'); el.className = 'toast ' + (kind || ''); el.textContent = text; box.appendChild(el);
      while (box.children.length > 3) box.removeChild(box.firstChild);
      wrap.classList.add('has');
      setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); if (!box.children.length) wrap.classList.remove('has'); }, kind === 'story' ? 7500 : 4200);
    },
    /* —— 表情轮（#158）：长按 F 或长按触屏「招手」。点一个，或按数字键 —— */
    openWheel() {
      if (G.Me.mode === 'drive' || this.modal || !G.playing) return; this.closeWheel();
      const el = document.createElement('div'); el.id = 'wheel';
      el.innerHTML = '<div class="ring">' + G.EMOTES.map((e, i) => '<button style="--a:' + i * 60 + 'deg" data-e="' + e.k + '"><span class="kc">' + (i + 1) + '</span>' + e.name + '</button>').join('') + '<i>表情</i></div>';
      $('hud').appendChild(el); el.onclick = (ev) => { const b = ev.target.closest('[data-e]'); if (b) G.Me.emote(b.dataset.e); this.closeWheel(); };
      this.wheel = el; this.wheelT = setTimeout(() => this.closeWheel(), 7000);
    },
    closeWheel() { if (this.wheel) { this.wheel.remove(); this.wheel = null; clearTimeout(this.wheelT); } },
    flash() { const el = document.createElement('div'); el.className = 'flash'; $('hud').appendChild(el); setTimeout(() => el.remove(), 700); },
    leaf(day) { this.toast('第 ' + day + ' 天', 'leaf'); },
    sayAt(fn, text, sec) { const el = document.createElement('div'); el.className = 'bubble'; el.textContent = text; $('bubbles').appendChild(el); this.bubbles.push({ el, fn, t: sec || 1.5 }); },
    say(who, text, sec) {
      this.bubbles = this.bubbles.filter(b => { if (b.who === who) { b.el.remove(); return false; } return true; });
      this.sayAt(() => { const C = G.Car, Me = G.Me; if (Me.mode === 'drive') return C.driverM ? M.tp(C.driverM, 0, 1.75, 0) : null; return Me.baseM ? M.tp(Me.baseM, 0, 1.75, 0) : null; }, text, sec);
      this.bubbles[this.bubbles.length - 1].who = who;
    },
    setPrompts(list) {
      const key = list.map(p => p.k + p.t).join('|'); this.prompts = list; if (key === this.promptKey) return; this.promptKey = key;
      const box = $('prompt'); box.innerHTML = '';
      for (const p of list) { const b = document.createElement('button'); b.className = 'pr'; b.innerHTML = '<span class="kc" data-k="' + esc(p.k.toLowerCase()) + '">' + esc(p.k) + '</span>' + esc(p.t); b.onclick = () => { G.A.init(); p.fn(); }; box.appendChild(b); }
      const main = list[0]; $('tE').textContent = main ? (main.s || main.t.slice(0, 2)) : 'E';
    },
    /* —— 键帽引导：跟着当前状态换说明，按下时键帽会陷下去 —— */
    renderKeys() {
      const driving = G.Me.mode === 'drive', sit = G.Me.mode === 'sit', off = (G.S.ui || {}).keys === 0, mode = (driving ? 'd' : sit ? 's' : 'w') + (G.S.up.awning ? 'a' : '') + (off ? 'x' : ''); if (mode === this.keyMode) return; this.keyMode = mode;
      if (off) { const b = $('keys'); b.className = 'off'; b.innerHTML = '<button class="kitem" id="keysOn" title="显示按键提示"><span class="kc" data-k="/">/</span><span class="kl">按键</span></button>'; $('keysOn').onclick = () => this.toggleKeys(); return; }
      const kc = (k, label) => '<span class="kc" data-k="' + k + '">' + label + '</span>';
      const item = (k, label, text, opt) => '<button class="kitem' + (opt ? ' opt' : '') + '" data-act="' + k + '">' + kc(k, label) + '<span class="kl">' + text + '</span></button>';
      let h = '<div class="kgrp"><div class="kwasd">' + kc('w', 'W') + kc('a', 'A') + kc('s', 'S') + kc('d', 'D') + '</div><span class="kl">' + (driving ? '油门 · 转向 · 倒车' : sit ? '动一下就起身' : '走路') + '</span></div><div class="kact">';
      if (driving) h += item(' ', '空格', '刹车') + item('shift', 'Shift', '加速挡') + item('e', 'E', '下车') + item('h', 'H', '喇叭') + item('v', 'V', '第一人称') + item('l', 'L', '大灯', 1) + (G.S.up.awning ? item('t', 'T', '侧边帐', 1) : '') + item('r', 'R', '后视', 1) + item('n', 'N', '导航', 1) + item('j', 'J', '路书', 1);
      else h += item('shift', 'Shift', '奔跑') + item('e', 'E', sit ? '起身' : '互动') + item('f', 'F', '招手 · 长按表情') + item('k', 'K', '钥匙找车') + item('n', 'N', '导航', 1) + item('j', 'J', '路书', 1);
      h += '</div><button class="kx" id="keysX" aria-label="收起按键提示" title="收起（/ 键再打开）">×</button>'; const box = $('keys'); box.className = ''; box.innerHTML = h; $('keysX').onclick = () => this.toggleKeys();
      box.querySelectorAll('[data-act]').forEach(b => b.onclick = () => { const k = b.dataset.act; if (k === ' ' || k === 'shift') return; window.dispatchEvent(new KeyboardEvent('keydown', { key: k })); window.dispatchEvent(new KeyboardEvent('keyup', { key: k })); });
    },
    toggleKeys() { const ui = G.S.ui = G.S.ui || {}; ui.keys = ui.keys === 0 ? 1 : 0; G.A.play('tick'); this.renderKeys(); if (G.save) G.save(); },
    keyVis(k, on) {
      const m = { arrowup: 'w', arrowdown: 's', arrowleft: 'a', arrowright: 'd' }, id = (m[String(k).toLowerCase()] || String(k).toLowerCase());
      document.querySelectorAll('.kc[data-k="' + (id === '"' ? '' : id) + '"]').forEach(el => el.classList.toggle('down', on));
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
      if (t) { const dx = -(t.x - P.x) * S * Z, dy = -(t.z - P.z) * S * Z, d = Math.hypot(dx, dy); if (d > 138) { x.fillStyle = '#e5713a'; x.strokeStyle = '#2a2530'; x.lineWidth = 2; x.beginPath(); x.arc(150 + dx / d * 138, 150 + dy / d * 138, 8, 0, 6.3); x.fill(); x.stroke(); } }
      const yaw = G.Me.mode === 'drive' ? G.Car.yaw : G.Me.yaw; x.save(); x.translate(150, 150); x.rotate(Math.atan2(-Math.sin(yaw), Math.cos(yaw)));
      x.fillStyle = '#2a2530'; x.beginPath(); x.moveTo(0, -15); x.lineTo(10, 11); x.lineTo(0, 5); x.lineTo(-10, 11); x.closePath(); x.fill(); x.strokeStyle = '#fbf2e0'; x.lineWidth = 2; x.stroke(); x.restore();
    },
    /* —— 便签：第一天是引导，之后是今天想做的事 —— */
    renderNote() {
      const S = G.S, q = G.quest(), el = $('note'); let h; const ui = S.ui = S.ui || {};
      if (ui.note === 0) {   /* 收起：只留一枚小纸签，点一下再翻开 */
        const w = S.wish || { list: [], done: {} }, n = w.list.filter(id => w.done[id]).length;
        el.className = 'min'; el.innerHTML = '<button class="tab" id="noteOpen" title="翻开便签">' + (q ? '引导 ' + (S.quest + 1) + ' / ' + G.GUIDE.length : '今天想做的事 ' + n + ' / ' + w.list.length) + '</button>';
        $('noteOpen').onclick = () => { ui.note = 1; G.A.play('tick'); this.renderNote(); G.save && G.save(); }; return;
      }
      el.className = '';
      if (q) {
        const pr = q.prog ? q.prog(S.qp) : null;
        h = '<p class="sub2">第一天 · 学着开车和安家</p><h2>' + esc(q.t) + '</h2><p class="sub2">' + esc(q.hint) + '<span id="qProg">' + (pr ? '　' + pr.join(' / ') : '') + '</span></p>' +
          '<div class="dots">' + G.GUIDE.map((g, i) => '<i class="' + (i < S.quest ? 'on' : '') + '"></i>').join('') + '</div><div class="foot"><span>只有第一天有引导</span><button id="skipGuide">跳过</button></div>';
      } else {
        const w = S.wish || { list: [], done: {} };
        h = '<h2>今天想做的事</h2>' + w.list.map(id => { const x = G.WISHES.find(v => v.id === id); return x ? '<button class="wish' + (w.done[id] ? ' done' : '') + (G.navTo && G.navTo.k === 'w_' + id ? ' nav' : '') + '" data-w="' + id + '"' + (x.target && !w.done[id] ? ' title="点一下，让导航指过去"' : '') + '><i></i><span>' + esc(x.t) + '</span></button>' : ''; }).join('') +
          '<div class="foot"><span>做不做都行，明天会换</span><button id="newWish">换几件</button></div>';
      }
      el.innerHTML = h + '<button class="x" id="noteX" aria-label="收起便签" title="收起">×</button>';
      $('noteX').onclick = () => { ui.note = 0; G.A.play('tick'); this.renderNote(); G.save && G.save(); };
      const sk = $('skipGuide'); if (sk) sk.onclick = () => G.endGuide(true);
      const nw = $('newWish'); if (nw) nw.onclick = () => { G.rollWishes(true); G.A.play('pop'); };
      el.querySelectorAll('[data-w]').forEach(b => b.onclick = () => { const id = b.dataset.w, x = G.WISHES.find(v => v.id === id); if (S.wish.done[id]) return; const t = x.target && x.target(); if (t) { if (G.navTo && G.navTo.k === 'w_' + id) G.setNav(null); else G.setNav(t, x.t, 'w_' + id); G.A.play('tick'); } else this.toast('这件事不用去哪儿，想起来就做。'); });
    },
    update(dt, env) {
      const S = G.S, C = G.Car, R = G.R, driving = G.Me.mode === 'drive';
      this.bubbles = this.bubbles.filter(b => { b.t -= dt; if (b.t <= 0) { b.el.remove(); return false; } const p = b.fn(); const s = p && R.project(p[0], p[1], p[2]); if (s) { b.el.style.display = ''; b.el.style.left = s[0] + 'px'; b.el.style.top = (s[1] - 8) + 'px'; } else b.el.style.display = 'none'; return true; });
      const P = driving ? C : G.Me;
      for (const t of this.tags) { const p = this.modal ? null : t.fn(); let show = false; if (p && Math.hypot(p[0] - P.x, p[2] - P.z) < t.r) { const s = R.project(p[0], p[1], p[2]); if (s && s[0] > 0 && s[1] > 40) { t.el.style.left = s[0] + 'px'; t.el.style.top = s[1] + 'px'; show = true; } } t.el.style.display = show ? '' : 'none'; }
      const cl = (id, on) => { const e = $(id); if (e._on !== on) { e._on = on; e.classList.toggle('on', on); } };
      cl('sigL', driving && C.sigL && C.blinkOn); cl('sigR', driving && C.sigR && C.blinkOn); cl('iBrake', driving && C.braking); cl('iLamp', C.headOn); cl('iBoost', driving && C.boost > 0.3);
      this.hudT -= dt; this.miniT -= dt;
      if (this.miniT <= 0) { this.miniT = 0.12; this.drawMini(); }
      if (this.hudT <= 0) {
        this.hudT = 0.15; this.renderKeys();
        $('vSpeed').textContent = driving ? Math.round(Math.abs(C.v) * 3.6) : Math.round(G.Me.sp * 3.6);
        document.body.classList.toggle('cock', driving && G.Cam.mode === 1);
        $('gear').textContent = !driving ? '步' : C.v < -0.05 ? 'R' : Math.abs(C.v) < 0.05 ? 'P' : 'D';
        $('iLamp').textContent = '大灯 ' + ({ auto: '自动', on: '常开', off: '关' })[C.lightMode];
        const tf = $('tF'), tfl = driving ? '喇叭' : '招手'; if (tf.textContent !== tfl) { tf.textContent = tfl; tf.setAttribute('aria-label', tfl); }
        const tb = $('tB'), tbl = driving ? '加速' : '奔跑'; if (tb.textContent !== tbl) tb.textContent = tbl;
        $('vGold').textContent = S.gold; $('vJar').textContent = S.pending; $('vWood').textContent = S.wood;
        const jar = $('cJar'); jar.classList.toggle('has', S.pending > 0); jar.classList.toggle('full', S.pending >= G.PENDING_CAP);
        const h = S.clock | 0, m = Math.floor((S.clock - h) * 6) * 10; $('vPart').textContent = G.Env.label(S.clock); $('vClock').textContent = (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
        if (this.dirty) { this.dirty = false; this.renderNote(); if (this.modal === 'book') this.openBook(this.bookTab); if (this.modal === 'shop') this.openShop(); }
        const q = G.quest(), qp = $('qProg'); if (q && qp && q.prog) qp.textContent = '　' + q.prog(S.qp).join(' / ');
        // 导航条：方向和距离
        const t = G.navTarget(), way = $('way');
        if (t && G.playing) { const dx = t.x - P.x, dz = t.z - P.z, d = Math.hypot(dx, dz), cy = G.Cam.yaw, f = dx * Math.sin(cy) + dz * Math.cos(cy), l = dx * Math.cos(cy) - dz * Math.sin(cy); way.classList.add('on'); way.firstElementChild.style.transform = 'rotate(' + Math.atan2(-l, f).toFixed(2) + 'rad)'; $('wayT').textContent = (G.navTo ? G.navTo.label + ' ' : '') + Math.round(d) + ' 米'; }
        else way.classList.remove('on');
      }
    },
    /* —— 面板 —— */
    open(name, html, clear, bare) { this.modal = name; const sh = $('sheet'); sh.innerHTML = html; sh.classList.toggle('bare', !!bare); const m = $('modal'); m.hidden = false; m.classList.toggle('clear', !!clear); m.classList.toggle('mem', !!bare); document.body.classList.toggle('memory', !!bare); sh.scrollTop = 0; G.inp.th = G.inp.st = 0; },
    close() { this.modal = null; $('modal').hidden = true; document.body.classList.remove('memory'); $('stage').focus(); },
    pickers() {
      const S = G.S, v = G.VAN.VARIANTS[S.variant];
      return '<h3>车型（顶高）</h3><div class="seg" id="segVar">' + G.VAN.VARIANTS.map((x, i) => '<button data-i="' + i + '" class="' + (S.variant === i ? 'on' : '') + '">' + x.name + ' ' + x.H + ' m</button>').join('') + '</div><p class="note" style="margin:6px 0 0">' + v.d + '</p>' +
        '<h3>车漆</h3><div class="row" id="rowPaint">' + G.PAINTS.map(p => '<button class="swatch ' + (S.paint === p.id ? 'on' : '') + '" data-id="' + p.id + '" title="' + p.name + '" aria-label="' + p.name + '" style="background:' + p.c + '"></button>').join('') + '</div>';
    },
    bindPickers(redo) {
      document.querySelectorAll('#segVar button').forEach(b => b.onclick = () => { G.S.variant = +b.dataset.i; G.A.play('pop'); redo(); });
      document.querySelectorAll('#rowPaint button').forEach(b => b.onclick = () => { G.S.paint = b.dataset.id; G.A.play('pop'); redo(); });
    },
    openStart(hasSave) {
      const html = '<h1>Vanilo</h1><p class="lead">开一辆自己的小房车，在暮色山谷里安一个家位。有人来停车，你就招招手。出门多远，都有地方回来。</p>' + this.pickers() +
        '<p class="note" style="margin-top:12px">没有主线，也没有倒计时。第一天有几步引导，之后想做什么都行。</p>' +
        '<div class="row" style="margin-top:16px"><button class="go" id="goStart">' + (hasSave ? '翻开画册' : '出发') + '</button>' + (hasSave ? '<button class="sub" id="goNew">重新开始</button>' : '') + '</div>';
      this.open('start', html, true); this.bindPickers(() => this.openStart(hasSave));
      $('goStart').onclick = () => G.begin(); const n = $('goNew'); if (n) n.onclick = () => { if (n.dataset.sure) G.resetSave(); else { n.dataset.sure = 1; n.textContent = '再点一次，清空存档'; } };
    },
    /* —— 回访：在朦胧的回忆里翻开画册。左页是照片和贴纸，右页是手写的“你不在的时候” —— */
    openReturn(sum, gift) {
      const S = G.S, away = sum && sum.minutes > 3, L = [];
      const span = (min) => { const d = Math.floor(min / 1440), h = Math.floor(min % 1440 / 60); return (d ? d + ' 天' : '') + (h || !d ? (d ? '零 ' : '') + Math.max(1, h) + ' 个小时' : ''); };
      if (away) {
        L.push('你不在的时候，山谷里又过了 ' + span(sum.minutes) + '。');
        const ev = sum.events || [], rc = (sum.recent || ev).slice(0, 3);
        rc.forEach(e => L.push(e.name + '开着' + e.van.replace('房车', '') + '来过，' + G.atPitch(e.pitch) + '歇了 ' + e.hours + ' 小时' + (e.pitch === 'love' ? '，没收钱。' : '。')));
        if (ev.length > rc.length) L.push('前前后后还有 ' + (ev.length - rc.length) + ' 辆车来了又走，名字都记在「来访」那一页。');
        if (!ev.length && sum.arrivals) L.push('有车刚停进来，人还没走。');
        if (!ev.length && !sum.arrivals) L.push('没有人来。营地安安静静的，只有风。');
        if (sum.fireOut) L.push('火塘的火自己灭了，灰还是温的。');
        if (sum.gold > 0) L.push('铁皮罐里多了 ' + sum.gold + ' 金，回营地时顺手收一下。' + (sum.lost > 0 ? '罐子满了，就先不涨了。' : ''));
      } else L.push('才离开一小会儿，山谷还是你走时的样子。');
      const now = { '深夜': '现在是深夜，串灯还亮着。', '清晨': '现在是清晨，草上还有露水。', '上午': '现在是上午，太阳刚把车顶晒暖。', '中午': '现在是中午，影子缩在车底下。', '午后': '现在是午后，风把帐子吹得一鼓一鼓。', '黄昏': '现在是黄昏，天边正在变成橘子色。', '入夜': '天刚黑，该生火了。' }[G.Env.label(S.clock)];
      L.push(now);
      const cars = (sum && (sum.recent || sum.events) || []).slice(0, 3).map(e => this.vanSvg(G.PAINTS.find(p => p.id === e.paint).c, e.variant, 62)).join('');
      const stickers = Object.keys(S.stickers).slice(-4).map(id => this.stk(STK[id] || 'pin', '')).join('');
      let g = '';
      if (gift) g = '<div class="giftline"><p class="hand">连着第 ' + gift.day + ' 天回来，书页里夹着 ' + gift.gold + ' 金。</p><div class="ladder">' + G.LADDER.map((n, i) => '<span class="' + (i + 1 === gift.day ? 'on' : i + 1 < gift.day ? 'past' : '') + '">' + (i + 1) + '<br>' + n + '</span>').join('') + '</div><p class="note">断了也没关系，只是从第 1 天重新数，拿到的不会少。</p></div>';
      const h = '<div class="album"><div class="pg l"><div class="daytag">第 ' + S.day + ' 天' + (sum && sum.prevDay !== S.day ? '<small>上次翻到第 ' + sum.prevDay + ' 天</small>' : '') + '</div>' +
        '<div class="polaroid" style="width:min(290px,92%)"><span class="ph"><img id="memPhoto" alt=""></span><span>回来时的营地</span></div>' +
        '<div class="stkrow">' + this.myVan(104) + cars + '</div><div class="stkrow">' + stickers + '</div></div>' +
        '<div class="pg r"><h2>你不在的时候</h2>' + L.map(t => '<p class="hand">' + esc(t) + '</p>').join('') + g + '<div class="row"><button class="go" id="goBack">合上画册，回营地</button></div></div>' +
        '<div class="cover"><div class="label"><b>Vanilo</b><span>暮色山谷 · 画册</span></div>' + this.myVan(150) + '</div></div>';
      this.open('return', h, false, true); $('goBack').onclick = () => { G.A.init(); this.close(); };
    },
    setMemoryPhoto(url) { const im = $('memPhoto'); if (im) im.src = url; },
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
        '<dl class="kv"><dt>开车</dt><dd>W / S 油门与倒车，A / D 转向，空格刹车，按住 Shift 加速挡。手机用左下角摇杆，「加速」按钮按住即可。</dd><dt>下车</dt><dd>停稳按 E。走路还是 W A S D，按住 Shift（手机按「加速」）奔跑，走回车旁按 E 上车。</dd><dt>互动</dt><dd>画面下方会出现能做的事：生火、坐下、收取、进补给站（B）。印章亭走近或开近就会盖上。</dd><dt>招手与喇叭</dt><dd>开车时 H（手机点「喇叭」）按喇叭；下车后 F（手机点「招手」）向 13 米内停好的露营者招手，路书会记次数。只是打招呼，不影响收入。</dd><dt>后视</dt><dd>两侧后视镜和车内流媒体后视镜都是实时画面。挂倒挡会自动弹出倒车影像（带辅助线和雷达距离），R 可以让后视画面一直开着。</dd><dt>车道保持</dt><dd>默认开：在路上松开方向时，车会顺着路走、往路中间靠。K 开关。</dd><dt>导航</dt><dd>任务目标会在小地图、车机和橙色光柱上标出。想去补给站时在任何地方按 B，或点一下小地图。</dd><dt>灯</dt><dd>大灯天黑自动亮，L 切换。转向灯打方向时自己闪，刹车灯、倒车灯也都是自动的。</dd><dt>视角</dt><dd>V 在跟随（车后上方）和驾驶位第一人称之间切换。拖动画面环绕，滚轮或双指缩放，C 复位；数字键 3 是远眺。</dd><dt>表情与找车</dt><dd>下车后短按 F 招手，长按 F 打开表情轮；按 K 用钥匙找车，车灯会闪，小地图和光柱会标出来。</dd><dt>营地</dt><dd>露营者自己来、自己走，离开时把停车费放进铁皮罐，上限 ' + G.PENDING_CAP + ' 金，满了就先不涨。没有倒计时，也不会扣钱。</dd><dt>导航</dt><dd>按 N 或点小地图换目的地：补给站、家位、还没盖章的地方。车机屏、小地图和左下角的方向条会指路；在哪儿按 B 都能直接指向补给站。</dd><dt>时间</dt><dd>打开路书、补给站这些面板时，山谷的时间会停住。</dd><dt>卡住了</dt><dd>右上角「回营地」把车送回家位。</dd><dt>画面卡</dt><dd>会自动先降分辨率、关阴影，再降低后视镜刷新；还卡就只在倒车时出影像。地址后加 ?mirror=0 可以关掉实时后视。</dd></dl>';
      this.open('help', h); $('xClose').onclick = () => this.close();
    },
    /* —— 路书：一本画册。日记是手写的，照片是到一处盖章时自动拍的 —— */
    openBook(tab) {
      const S = G.S; if (tab != null) this.bookTab = tab; const T = this.bookTab, names = ['画册', '来访', '贴纸与印章', '技能卡', '车型', '卡片', '说明'];
      let h = '<div class="head"><h2>路书</h2><button class="x" id="xClose" aria-label="关闭">×</button></div><div class="tabs">' + names.map((n, i) => '<button data-tab="' + i + '" class="' + (i === T ? 'on' : '') + '">' + n + '</button>').join('') + '</div>';
      if (T === 0) {
        const days = []; for (const n of S.diary) { let d = days.find(x => x.d === n.d); if (!d) days.push(d = { d: n.d, notes: [] }); d.notes.push(n); }
        if (!days.find(x => x.d === S.day)) days.push({ d: S.day, notes: [] });
        days.sort((a, b) => b.d - a.d);
        h += '<div class="diary">';
        for (const d of days.slice(0, 7)) {
          const st = Object.keys(S.stickers).filter(id => S.stickers[id] === d.d), ph = (S.photos || []).filter(p => p.d === d.d);
          h += '<div class="dpage"><div class="dhead"><span class="dnum">第 ' + d.d + ' 天</span>' + (d.d === S.day ? this.myVan(64) : '') + st.map(id => this.stk(STK[id] || 'pin', (G.WISHES.find(w => w.id === id) || {}).t || '第一天')).join('') + '</div>';
          if (!d.notes.length) h += '<p class="hand away">今天还什么都没写。不写也行。</p>';
          for (const n of d.notes) h += '<p class="hand ' + n.k + '">' + (n.k === 'stamp' ? '【' + esc(n.x) + '】' : '') + esc(n.t) + '</p>';
          if (ph.length) h += '<div class="photos">' + ph.map(p => '<div class="polaroid"><span class="ph"><img src="' + p.u + '" alt=""></span><span>' + esc(p.t) + '</span></div>').join('') + '</div>';
          h += '</div>';
        }
        h += '</div><p class="note">路书只记发生过的事，不排名，也不催你。累计开了 ' + (S.stats.dist / 1000).toFixed(1) + ' 公里，来过 ' + S.stats.guests + ' 位露营者，招手 ' + (S.stats.waves || 0) + ' 次（其中 ' + S.stats.greets + ' 次有人回应）。</p>';
      } else if (T === 1) {
        h += '<p>每一次来访都留一张收据：谁来过、停了多久、你有没有本人招手。没招手也一样收费。</p><div class="list">';
        if (!S.receipts.length) h += '<p class="note">还没有人来过。回营地等一等。</p>';
        for (const r of S.receipts) h += '<div class="item"><h4>' + esc(r.name) + '<span class="tagline">' + G.pitchName(r.pitch) + ' · 第 ' + r.day + ' 天</span></h4><p>停了 ' + r.hours + ' 小时，' + (r.pitch === 'love' ? '爱心车位不收费，计入公益时长' : '留下 ' + r.fee + ' 金') + '。' + (r.greeted ? '你本人招手迎接。' : '营地自己接待。') + (r.story ? '<br>' + esc(r.story) : '') + '</p></div>';
        h += '</div><p class="note" style="margin-top:10px">爱心车位累计公益停靠 ' + (S.love / 60).toFixed(1) + ' 小时。满 12 小时营地门口添两个花坛，满 36 小时立一根旗杆。</p>';
      } else if (T === 2) {
        h += '<h3>贴纸</h3><p>做过的事会变成一枚贴纸。贴纸没有用处，只是留个念想。</p><div class="row" style="gap:12px">' + [{ id: 'day1', t: '第一天' }].concat(G.WISHES).map(w => this.stk(STK[w.id] || 'pin', w.t + (S.stickers[w.id] ? '（第 ' + S.stickers[w.id] + ' 天）' : '（还没有）'), !S.stickers[w.id])).join('') + '</div>' +
          '<h3>印章</h3><p>每到一处，印章亭会给路书盖一枚章，再拍一张照片贴进画册。</p><div class="grid">';
        for (const s of G.W.STAMPS) h += '<div class="stampc ' + (S.stamps[s.id] ? 'on' : '') + '">' + s.name + '<small>' + (S.stamps[s.id] ? '第 ' + S.stamps[s.id] + ' 天' : '还没去') + '</small></div>';
        h += '</div>';
      } else if (T === 3) {
        h += '<p>出门带 0 到 3 张技能卡。你和露营者同在营地时，两边的卡会碰出一件一起做的事，记进路书。卡只改变你们一起做什么，不改变谁赚得多。</p><div class="list">';
        for (const id in G.CARDS) { const c = G.CARDS[id], own = S.cards[id], eq = S.equip.includes(id); h += '<div class="item ' + (eq ? 'owned' : '') + '"><h4>' + c.name + (own ? '' : '<span class="tagline">未学会</span>') + '</h4><p>' + (own ? c.about : '怎么学：' + c.how) + '</p><div class="act">' + (own ? '<button class="sub" data-eq="' + id + '">' + (eq ? '卸下' : '装上') + '</button>' : '') + '</div></div>'; }
        h += '</div>';
      } else if (T === 4) {
        const n = Object.keys(S.dex).length; h += '<p>来过营地的车会变成一张车贴，共 24 款（3 种顶高 × 8 种车漆）。已经认得 ' + n + ' 款。</p><div class="grid">';
        G.VAN.VARIANTS.forEach((v, vi) => G.PAINTS.forEach(p => { const k = vi + '-' + p.id, c = S.dex[k]; h += '<div class="cell ' + (c ? 'on' : 'off') + '">' + this.vanSvg(c ? p.c : '#d9c7a3', vi, 70) + (c ? p.name + v.name + '<br>来过 ' + c + ' 次' : '还没见过') + '</div>'; }));
        h += '</div>';
      } else if (T === 5) {
        h += '<p>给车和营地拍一张，留作纪念。卡片只是纪念，不给奖励，也不带任何链接。</p><div class="row"><button class="go" id="mkCard">拍一张</button></div><img id="snap" alt="露营卡片"' + (this.snapURL ? ' src="' + this.snapURL + '"' : ' style="display:none"') + '><p class="note" id="snapNote" style="' + (this.snapURL ? '' : 'display:none;') + 'margin-top:8px">长按或右键图片可以保存。</p>';
      } else {
        h += '<h3>这游戏怎么过日子</h3><p>没有主线。第一天有九步引导，教会开车、生火、招手、收罐和去补给站，可以跳过。之后便签上每天写三件「今天想做的事」，做不做都行，做了只在路书里留一枚贴纸。</p>' +
          '<p>金币只有两个来处：露营者留在铁皮罐里的停车费，和每天回来时书页里夹的见面礼。金币只有一个去处：给车添装备、加油。引导、印章、贴纸都不给金币。</p>' +
          '<h3>人车比例</h3><dl class="kv"><dt>人</dt><dd>高 1.4 米，头 0.56 米，约 2.5 头身的方块 Q 版。</dd><dt>车</dt><dd>长 5.6 × 宽 2.1 × 高 2.5 / 2.8 / 3.05 米，轴距 3.4 米，轮径 0.76 米。</dd><dt>关系</dt><dd>人高 : 车长 = 1 : 4，人高 : 车高 ≈ 1 : 2。</dd></dl>' +
          '<h3>来自 camp-empire 讨论的做法</h3><p>开局 1000 金、侧边帐 800 金、停靠费 10 金/小时、单次 12 小时封顶、待收取上限 1300 金、7 日连登梯度、爱心车位只计公益时长、邀请与收据取代贴条和没收、技能卡规则表、放心离开和期待再见的回访。</p>' +
          '<h3>还没做的</h3><p>真人好友代客停靠与双方收据、托管中的自己继续旅行并带回见闻、天气与「雨天搭帐」、更远的山路。</p><p class="note">所有数值都是提案值，等试玩后再定。山谷里 1 小时等于现实 20 秒；打开面板时时间会停。</p>';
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
