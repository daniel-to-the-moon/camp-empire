/* Vanilo · 界面：浮层、便签、键帽、提示、气泡、小地图、路书画册、回访、补给站 */
'use strict';
(function () {
  const $ = (id) => document.getElementById(id), M = G.M;
  const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  /* 表情图标（按 GPT 主设方向，PR #181）：32 格，少量大块面 + 统一深暖棕线，奶米亮面、暖沙暗面；琥珀只给选中格，柿子红只点比心。自绘，不用 emoji 或图标库 */
  const EMO_ICON = {
    wave: '<path class="m" d="M10.6 17.2V8.4a1.75 1.75 0 0 1 3.5 0v6.4V6.4a1.75 1.75 0 0 1 3.5 0v8.4V7.6a1.75 1.75 0 0 1 3.5 0v8V10.4a1.75 1.75 0 0 1 3.5 0v8.2c0 4.8-3.2 8-7.6 8-2.9 0-4.9-1.2-6.5-3.6l-3-4.6a1.8 1.8 0 0 1 2.8-2.2z"/><path class="h" d="M11.4 16.4V8.6c0-.6.4-1 .9-1v9.6zM14.9 14.6V6.6c0-.6.4-1 .9-1v9z"/><path class="s" d="M24.4 18.6c0 4-2.6 7.2-6.4 7.6 2.6-1.6 4-4.2 4-7.4z"/><path class="o" d="M14.1 14.6V9.2M17.6 14.6V9.6M21.1 15.4v-4.4M26.6 4.6l1.6-1.8M28 8.2l2.2-.8"/>',
    like: '<path class="m" d="M4 14.4h5.4v12.4H4z"/><path class="m" d="M9.4 14.4l4.6-7.8c.6-1 1.8-1.4 2.8-.9 1.2.6 1.7 2 1.3 3.2l-1.2 4.1h6.6c1.8 0 3.1 1.7 2.6 3.4l-2.1 7.6c-.3 1.3-1.5 2.1-2.8 2.1H9.4z"/><path class="h" d="M10.4 15l4.4-7.4c.4-.6 1-.9 1.6-.8L11.4 25.8h-1z"/><path class="s" d="M5 15.4h1.6v10.4H5z"/><path class="o" d="M17.4 18.6h7M17 22.4h6.2"/>',
    laugh: '<path class="m" d="M16 4.8l6.6 2.2 4.1 5.6v7l-4.1 5.6-6.6 2.2-6.6-2.2-4.1-5.6v-7l4.1-5.6z"/><path class="h" d="M9.4 7.6L16 5.6v5.2l-9.8 2.4z"/><path class="s" d="M26 20l-3.8 5.1-6.2 2.1 3.2-5.6z"/><path class="o" d="M9.6 14l2.2-2 2.2 2M18 14l2.2-2 2.2 2"/><path class="k" d="M10.4 17.4h11.2a5.6 5.6 0 0 1-11.2 0z"/><path class="h" d="M11.6 18.3h8.8c-.2.8-.5 1.4-.9 1.9h-7c-.4-.5-.7-1.1-.9-1.9z"/>',
    thanks: '<path class="o" d="M5 28.2h22"/><path class="m" d="M10.4 18l4.2-.2-.2 10h-3.8z"/><path class="s" d="M12.8 18.6h1.6l-.1 8.6h-1.6z"/><path class="m" d="M10.4 16.6l7.6-8 4 3.8-7.6 8z"/><path class="h" d="M11.2 16.4l6.8-7.1 1.3 1.2-6.9 7.3z"/><path class="o" d="M20.6 11.8l-.8 7.6" style="stroke-width:2.4"/><circle class="m" cx="23.8" cy="15" r="3.1"/><path class="k" d="M21 13.4a3.1 3.1 0 0 1 5.4-.4l-1.6 1.6z"/>',
    jump: '<path class="s" d="M11.4 28.2a4.6 1.1 0 0 0 9.2 0 4.6 1.1 0 0 0-9.2 0z"/><path class="o" d="M6.6 28.2h18.8"/><path class="o" d="M13.2 10.8L9.4 5.8M18.8 10.8l3.8-5M14.4 17l-2.2 3.2 1.6 2.6M17.6 17l2.2 3.2-1.6 2.6" style="stroke-width:2.4"/><path class="m" d="M12.6 9.4h6.8l-1 8h-4.8z"/><path class="h" d="M13.4 10.1h2.6v6.6h-1.8z"/><circle class="m" cx="16" cy="5.6" r="2.8"/>',
    heart: '<path class="r" d="M16 13.5c-1.5-3-7.5-3.5-7.5.3 0 3.7 4.5 7 7.5 9.7 3-2.7 7.5-6 7.5-9.7 0-3.8-6-3.3-7.5-.3z"/><path class="m" d="M15.3 9.2C13.3 5 3.4 4.5 3.4 12.5c0 6.3 7.6 11.2 11.9 15.6v-4.8c-3-2.6-7.4-5.8-7.4-9.5 0-3.8 6-3.3 7.4-.3z"/><path class="m" d="M16.7 9.2c2-4.2 11.9-4.7 11.9 3.3 0 6.3-7.6 11.2-11.9 15.6v-4.8c3-2.6 7.4-5.8 7.4-9.5 0-3.8-6-3.3-7.4-.3z"/><path class="o" d="M11.2 22.6l1.6-1.6M20.8 22.6l-1.6-1.6"/>'
  };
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
  const UI = G.UI = {
    dirty: true, modal: null, hudT: 0, miniT: 0, bubbles: [], tags: [], promptKey: '', prompts: [], bookTab: 0, keyMode: '',
    icon(k, size) { return '<svg viewBox="0 0 24 24" width="' + (size || 26) + '" height="' + (size || 26) + '" aria-hidden="true">' + (ICON[k] || ICON.pin).replace(/(\d)\.(\d)00/g, '$1.$2') + '</svg>'; },
    stk(id, title, off) { return '<span class="stk' + (off ? ' off' : '') + '" role="img" aria-label="' + esc(title || '') + '" title="' + esc(title || '') + '">' + G.Stickers.svg(id, off) + '</span>'; },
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
    // 放一次动效：重复触发时从头来
    fx(el, c) { el.classList.remove(c); void el.offsetWidth; el.classList.add(c); el.addEventListener('animationend', () => el.classList.remove(c), { once: true }); },
    init() {
      if (typeof Image === 'function') { this.lgIm = new Image(); this.lgIm.src = 'img/logo.webp'; }   // 露营卡片画 logo 用；加载画面已经下过，走缓存
      document.addEventListener('pointerdown', (e) => { const b = e.target.closest && e.target.closest('#hud button,.go,.gtabs button,.tabs button'); if (b && !b.disabled) this.fx(b, 'rip'); });
      $('bBook').onclick = () => this.openBook(); $('bView').onclick = () => G.Cam.cycle(); $('bHelp').onclick = () => this.openHelp(); $('bNav').onclick = () => G.cycleNav(); $('mini').onclick = () => { G.A.init(); if (G.playing) G.cycleNav(); };
      $('bMute').onclick = () => { G.A.init(); G.A.setMute(!G.S.mute); this.toast(G.S.mute ? tt('声音已关', 'Sound off') : tt('声音已开', 'Sound on')); };
      $('bHome').onclick = () => G.goHome();
      $('bLang').onclick = () => G.setLang(G.EN ? 'zh' : 'en');
      // 右上角的「?」：鼠标移上去就展开整条导航，离开收起，点「?」是操作说明；手机和键盘是点开、再点收起。选了一项、点别处、按 Esc 都收起
      { const bs = $('btns'), bm = $('bMore'); let t = 0, mouse = false;
        const phone = () => matchMedia('(max-width:760px),(pointer:coarse) and (max-height:520px)').matches;
        const set = (v) => { clearTimeout(t); bs.classList.toggle('open', v); bm.textContent = v && phone() ? '×' : '?'; bm.setAttribute('aria-expanded', v); };
        bs.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse' && !phone()) set(true); });
        bs.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && !phone()) { clearTimeout(t); t = setTimeout(() => set(false), 350); } });
        bm.addEventListener('pointerdown', (e) => { mouse = e.pointerType === 'mouse'; });
        bm.onclick = (e) => { if (!phone() && (e.detail ? mouse : bs.classList.contains('open'))) this.openHelp(); else set(!bs.classList.contains('open')); };
        bs.addEventListener('click', (e) => { if (phone() && e.target.closest('.tb:not(#bMore)')) set(false); });
        document.addEventListener('pointerdown', (e) => { if (bs.classList.contains('open') && !bs.contains(e.target)) set(false); }, true); document.addEventListener('keydown', (e) => { if (e.key === 'Escape') set(false); }); }
      $('cJar').onclick = () => { if (G.W.inCamp(G.Car.x, G.Car.z) || (G.Me.mode !== 'drive' && G.W.inCamp(G.Me.x, G.Me.z))) G.collect(); else { G.setNav(G.W.pitches[0], tt('家位', 'Home pitch'), 'home'); this.toast(tt('罐子在营地，人或车回到营地才能收。导航已经指向家位。', 'The jar is at camp; you or the van must be back at camp to collect. The nav now points to the home pitch.')); } };
      // 点空白关面板；车厢面板（#186）背后是车厢画面：在空白处拖动是环顾车厢，松手时没怎么动才算「点空白 = 下车」
      { let dr = null; const md = $('modal');
        md.addEventListener('pointerdown', (e) => { if (e.target.id !== 'modal' || !this.modal || this.modal === 'start' || this.modal === 'return') return;
          if (this.modal !== 'rv') { this.close(); return; } dr = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, id: e.pointerId, moved: false }; md.setPointerCapture(e.pointerId); });
        md.addEventListener('pointermove', (e) => { if (!dr || e.pointerId !== dr.id) return; if (Math.hypot(e.clientX - dr.x, e.clientY - dr.y) > 6) dr.moved = true; if (dr.moved) G.Cam.drag(e.clientX - dr.lx, e.clientY - dr.ly); dr.lx = e.clientX; dr.ly = e.clientY; });
        const up = (e) => { if (!dr || e.pointerId !== dr.id) return; const tap = !dr.moved && e.type === 'pointerup'; dr = null; if (tap && this.modal === 'rv') this.close(); };
        md.addEventListener('pointerup', up); md.addEventListener('pointercancel', up); }
      this.buildMini();
      // 世界里的小标签
      const W = G.W, mk = (text, fn, r) => { const el = document.createElement('div'); el.className = 'tag'; el.textContent = text; el.style.display = 'none'; $('bubbles').appendChild(el); this.tags.push({ el, fn, r: r || 30 }); };
      mk(tt('补给站　B', 'Supply stop  B'), () => [W.SHOP.x, W.h(W.SHOP.x, W.SHOP.z) + 3.4, W.SHOP.z - 2.6], 42);
      mk(tt('山口修车厂', 'Hillfoot Garage'), () => G.Gar.tagPos(), 70);
      mk(tt('铁皮罐', 'Tin jar'), () => [W.JAR.x, W.h(W.JAR.x, W.JAR.z) + 2.2, W.JAR.z], 22);
      mk(tt('火塘', 'Fire pit'), () => [W.FIRE.x, W.FIRE.y + 1.9, W.FIRE.z], 30);
      mk(tt('你的家位', 'Your home pitch'), () => G.Away && G.Away.out() ? G.Away.pitchPos() : [W.pitches[0].x + 4.3, W.h(9, 6) + 2.2, W.pitches[0].z + 1.6], 34); this.homeTag = this.tags[this.tags.length - 1];   // v0.10 打磨（#218）：房车出门时，标签挪到空车位正上方（away.js 改字）
      for (let i = 0; i < 4; i++) { mk(tt('想一起做点什么', 'Fancy doing something together?'), () => { const e = G.Guests.list[i]; return e && e.st === 'parked' && e.invite && !e.act && !(e.inviteCool > 0) && e.cx != null ? [e.cx, (e.cyy || 0) + 2.2, e.cz] : null; }, 12);   // v0.11 打磨（#228）：走到 12 m 内才挂标签，远看先看到 TA 手上在做的事
        const t = this.tags[this.tags.length - 1]; t.edge = 1; t.base = t.el.textContent; t.who = () => G.Guests.list[i]; }   // #187：邀请的人不在画面里（背后、被镜头切掉）时，标签钉在屏幕边上指过去
      // v0.9（#203）：接了邀请后要站过去的发光处也挂一枚标签；光点在镜头外时同样钉在屏幕边上、带箭头
      { mk(tt('走到这儿', 'Walk here'), () => { const A = G.Act; return A && A.ph === 'gather' && !A.placed && A.pm && G.Me.mode === 'walk' ? [A.pm.x, G.W.h(A.pm.x, A.pm.z) + 1.2, A.pm.z] : null; }, 60);
        const t = this.tags[this.tags.length - 1]; t.edge = 1; t.spot = 1; t.base = t.el.textContent; t.el.classList.add('spot'); }
      mk(tt('爱心车位', 'Kindness pitch'), () => [W.pitches[4].x + 4.3, W.h(9, -6) + 2.2, W.pitches[4].z + 1.6], 26);
      mk(tt('路口　往东：旧镇补给站　往西：日出坡', 'Junction  East: Old Town Supply  West: Sunrise Hill'), () => [0, W.h(0, -44) + 3.2, -44], 36);
      mk(tt('路口　往北：营地　往东：旧镇补给站', 'Junction  North: Camp  East: Old Town Supply'), () => [70, W.h(70, -58) + 3.2, -58], 36);
      // #204 新路口
      mk(tt('路口　往南：盘山公路 · 云岭垭口', 'Junction  South: Switchbacks · Cloud Ridge Pass'), () => [46, W.h(46, -58) + 3.2, -58], 36);
      mk(tt('路口　往西北：沙地 · 沙湾', 'Junction  Northwest: Sand track · Sand Cove'), () => [-32, W.h(-32, 62) + 3.2, 62], 36);
      mk(tt('临崖公路　往东上云岭', 'Cliff road  East up to Cloud Ridge'), () => [-77, W.h(-77, -64) + 3.2, -64], 30);
      mk(tt('长椅　朝东看日出', 'Bench  Sunrise to the east'), () => [W.HILL.x - 3.5, W.h(W.HILL.x - 3.5, W.HILL.z - 1.5) + 1.9, W.HILL.z - 1.5], 26);
      mk(tt('栈桥　朝西看日落', 'Pier  Sunset to the west'), () => [W.PIER_END.x, W.PIER.y + 1.7, W.PIER_END.z], 30);
      mk(tt('浅滩', 'The Ford'), () => [W.FORD.x, W.WATER + 2.4, W.FORD.z], 40);
      for (const s of W.STAMPS) mk(s.name + tt(' 印章亭', ' stamp hut'), () => G.S.stamps[s.id] ? null : [s.x, W.h(s.x, s.z) + 2.6, s.z], 34);
    },
    // 通知（#155）：桌面和触屏都是一条半透明通知栏，不接收点击。同样的话不重复堆，同时最多留 2 条（v0.9 #203，原来 3 条）
    /* 手机屏幕小，消息只留「你刚做的事的结果」和「现在要处理的事」；来往、贴纸、路书这类记录不弹，
       「?」和「路书」上亮一个小点，想看再看。同一句话 30 秒内不重复说。（用户 2026-12-25：弹幕太打扰） */
    quiet(text, kind, log) {
      if (!G.touchUI()) return false;
      if (log || kind === 'quest' || kind === 'leaf') { if (log) this.dot(true); return true; }
      const m = this.said || (this.said = {}), now = Date.now(); if (now - (m[text] || -1e9) < 30000) return true;
      for (const k in m) if (now - m[k] > 30000) delete m[k]; m[text] = now; return false;
    },
    dot(on) { for (const k of ['bMore', 'bBook']) { const b = $(k); if (b) b.classList.toggle('dot', on); } },
    toast(text, kind, log) {
      const box = $('plist'), wrap = $('toasts'); if (this.quiet(text, kind, log)) return;
      for (const o of [...box.children]) if (o.textContent === text) o.remove();
      const el = document.createElement('div'); el.className = 'toast ' + (kind || ''); el.textContent = text; box.appendChild(el);
      while (box.children.length > 2) box.removeChild(box.firstChild);
      wrap.classList.add('has');
      setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); if (!box.children.length) wrap.classList.remove('has'); }, G.touchUI() ? Math.min(5000, 1800 + text.length * 70) : kind === 'story' ? 7500 : 4200);
    },
    // #187：同一类的通知（路书记了一笔、多了一枚贴纸）在上一条还没消失时并成一条，不再一条条叠起来
    toastMerge(key, head, item, sep, kind) {
      const g = this.tg || (this.tg = {}), now = Date.now(); let o = g[key];
      if (!o || !o.el || !o.el.parentNode || now > o.until) o = g[key] = { items: [] };
      if (o.items.indexOf(item) < 0) o.items.push(item); if (o.items.length > 4) o.items.shift();
      if (o.el && o.el.parentNode) o.el.remove();
      this.toast(head + o.items.join(sep || ''), kind == null ? 'story' : kind, true); o.el = G.touchUI() ? null : $('plist').lastElementChild; o.until = now + 7000;
    },
    /* —— 表情轮（#158）：长按 F 或长按触屏「招手」。六格扇形，点一格或按数字键；不开轮盘时 F+数字 直接触发 —— */
    openWheel() {
      if (G.Me.mode === 'drive' || G.Me.mode === 'ride' || this.modal || !G.playing) return; this.closeWheel();
      const E = G.EMOTES, N = E.length, R = 140, r = 58, gap = 1.6, rad = (d) => d * Math.PI / 180, pt = (d, q) => [(Math.sin(rad(d)) * q).toFixed(1), (-Math.cos(rad(d)) * q).toFixed(1)];
      const sec = (a0, a1) => { const [x0, y0] = pt(a0, R), [x1, y1] = pt(a1, R), [x2, y2] = pt(a1, r), [x3, y3] = pt(a0, r); return `M${x0} ${y0}A${R} ${R} 0 0 1 ${x1} ${y1}L${x2} ${y2}A${r} ${r} 0 0 0 ${x3} ${y3}Z`; };
      let h = '';
      E.forEach((e, i) => {
        const a = i * 360 / N, [cx, cy] = pt(a, 93), [kx, ky] = pt(a, R + 1), [dx, dy] = pt(a, 7);
        h += `<g class="sec" data-e="${e.k}" data-n="${i + 1}" role="button" tabindex="0" aria-label="${esc(e.name)}（${i + 1}）" style="--dx:${dx}px;--dy:${dy}px;--i:${i}">`
          + `<path class="bg" d="${sec(a - 180 / N + gap, a + 180 / N - gap)}"/>`
          + `<g class="ic" transform="translate(${cx - 19.5} ${cy - 36}) scale(1.22)">${EMO_ICON[e.k] || ''}</g>`
          + `<text class="nm" x="${cx}" y="${+cy + 19}">${esc(e.name)}</text>`
          + `<circle class="kb" cx="${kx}" cy="${ky}" r="9.5"/><text class="kn" x="${kx}" y="${+ky + 3.8}">${i + 1}</text></g>`;
      });
      const el = document.createElement('div'); el.id = 'wheel';
      el.innerHTML = `<svg viewBox="-150 -150 300 300" aria-label="${tt('表情', 'Emotes')}"><circle class="hub" r="${r - 6}"/>${h}`
        + `<text class="ttl" y="-2">${tt('表情', 'Emotes')}</text><text class="sub" y="17">F + 1–${N}</text></svg>`;
      $('hud').appendChild(el);
      const ttl = el.querySelector('.ttl'), sub = el.querySelector('.sub'), def = [ttl.textContent, sub.textContent];
      el.addEventListener('pointerover', (ev) => { const g = ev.target.closest('[data-e]'); if (g) { ttl.textContent = E[g.dataset.n - 1].name; sub.textContent = 'F + ' + g.dataset.n; } });
      el.addEventListener('pointerout', (ev) => { if (!ev.relatedTarget || !el.contains(ev.relatedTarget) || !ev.relatedTarget.closest('[data-e]')) { [ttl.textContent, sub.textContent] = def; } });
      el.addEventListener('focusin', (ev) => { const g = ev.target.closest('[data-e]'); if (g) { ttl.textContent = E[g.dataset.n - 1].name; sub.textContent = 'F + ' + g.dataset.n; } });
      el.onclick = (ev) => { const b = ev.target.closest('[data-e]'); if (b) G.Me.emote(b.dataset.e); this.closeWheel(); };
      this.wheel = el; this.wheelT = setTimeout(() => this.closeWheel(), 7000);
    },
    // 键盘操作轮盘（Codex）：Tab / Shift+Tab 在六格间循环，Enter / 空格选中
    wheelKey(k, back) {
      const el = this.wheel; if (!el) return; const gs = [...el.querySelectorAll('[data-e]')], i = gs.indexOf(document.activeElement && document.activeElement.closest && document.activeElement.closest('[data-e]'));
      clearTimeout(this.wheelT); this.wheelT = setTimeout(() => this.closeWheel(), 7000);
      if (k === 'Tab') gs[i < 0 ? (back ? gs.length - 1 : 0) : (i + (back ? -1 : 1) + gs.length) % gs.length].focus();
      else if (i >= 0) { G.Me.emote(gs[i].dataset.e); this.closeWheel(); }
    },
    closeWheel() { if (this.wheel) { const f = this.wheel.contains(document.activeElement); this.wheel.remove(); this.wheel = null; clearTimeout(this.wheelT); if (f) $('stage').focus(); } },
    flash() { const el = document.createElement('div'); el.className = 'flash'; $('hud').appendChild(el); setTimeout(() => el.remove(), 700); },
    leaf(day) { this.toast(tt('第 ', 'Day ') + day + tt(' 天', ''), 'leaf'); },
    /* now：玩家自己说的、或刚点了 TA 得到的回应，手机上也直接显示；其余在手机上先是头顶一个小符号（marks.js） */
    sayAt(fn, text, sec, now) { const el = document.createElement('div'); el.className = 'bubble'; el.textContent = text; $('bubbles').appendChild(el); const b = { el, fn, t: sec || 1.5 }; if (!now && G.Marks && G.Marks.quiet()) { b.quiet = 1; b.t = Math.max(8, b.t); } this.bubbles.push(b); },
    say(who, text, sec) {
      this.bubbles = this.bubbles.filter(b => { if (b.who === who) { b.el.remove(); return false; } return true; });
      this.sayAt(() => { const C = G.Car, Me = G.Me; if (Me.mode === 'drive') return C.driverM ? M.tp(C.driverM, 0, 1.75, 0) : null; return Me.baseM ? M.tp(Me.baseM, 0, 1.75, 0) : null; }, text, sec, true);
      this.bubbles[this.bubbles.length - 1].who = who;
    },
    setPrompts(list) {
      const key = list.map(p => p.k + p.t).join('|'); this.prompts = list;
      // 触屏大按钮：只在眼前有事可做时出现，写上那件事；没有就藏起来（位置留着），不摆一个光秃秃的「E」（#228）
      { const main = list[0] && !list[0].tf ? list[0] : null, te = $('tE'), lb = main ? (main.s || (G.EN ? main.t.split(' ')[0] : main.t.slice(0, 2))) : '', vis = lb ? '' : 'hidden'; if (te.textContent !== lb) te.textContent = lb; if (te.style.visibility !== vis) te.style.visibility = vis; }
      if (key === this.promptKey) return; this.promptKey = key;
      const box = $('prompt'); box.innerHTML = '';
      for (const p of list) { const b = document.createElement('button'); b.className = 'pr' + (p.hint ? ' hint' : '') + (p.tf ? ' tf' : ''); b.innerHTML = '<span class="kc" data-k="' + esc(p.k.toLowerCase()) + '">' + esc(p.k) + '</span>' + esc(p.t); G.press(b, () => p.fn()); box.appendChild(b); }
    },
    /* —— 键帽引导：跟着当前状态换说明，按下时键帽会陷下去 —— */
    renderKeys() {
      const driving = G.Me.mode === 'drive', sit = G.Me.mode === 'sit', ride = G.Me.mode === 'ride', deer = G.Me.mode === 'deer', fly = deer && G.Xmas.flying(), off = (G.S.ui || {}).hints !== 1, mode = (driving ? 'd' : sit ? 's' : ride ? 'r' : fly ? 'f' : deer ? 'g' : 'w') + (G.S.up.awning ? 'a' : '') + (G.S.up.search ? 'u' : '') + (off ? 'x' : ''); if (mode === this.keyMode) return; this.keyMode = mode;
      document.body.classList.toggle('hints', !off);
      if (off) { const b = $('keys'); b.className = 'off'; b.innerHTML = '<button id="keysOn" aria-expanded="false" aria-label="' + tt('展开按键提示', 'Show key hints') + '" title="' + tt('按键提示（/）', 'Key hints (/)') + '"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="6" width="19" height="12.5" rx="2.6"/><path d="M6 10h.01M9 10h.01M12 10h.01M15 10h.01M18 10h.01M6 14.5h.01M18 14.5h.01M9.2 14.5h5.6"/></svg><i class="kc" data-k="/">/</i></button>'; $('keysOn').onclick = () => this.toggleKeys(); return; }
      const kc = (k, label) => '<span class="kc" data-k="' + k + '">' + label + '</span>';
      const item = (k, label, text, opt) => '<button class="kitem' + (opt ? ' opt' : '') + '" data-act="' + k + '">' + kc(k, label) + '<span class="kl">' + text + '</span></button>';
      let h = '<div class="kgrp"><div class="kwasd">' + kc('w', 'W') + kc('a', 'A') + kc('s', 'S') + kc('d', 'D') + '</div><span class="kl">' + (driving ? tt('油门 · 转向 · 倒车', 'Throttle · Steer · Reverse') : sit ? tt('动一下就起身', 'Move to stand up') : ride ? tt('坐稳，看风景', 'Sit back, enjoy the view') : fly ? tt('前进 · 转向 · S 降落', 'Go · Turn · S to land') : deer ? tt('快慢 · 转向 · 停', 'Pace · Turn · Stop') : tt('走路', 'Walk')) + '</span></div><div class="kact">';
      if (driving) h += item(' ', tt('空格', 'Space'), tt('刹车', 'Brake')) + item('shift', 'Shift', tt('加速挡', 'Boost')) + item('e', 'E', tt('下车', 'Get out')) + item('h', 'H', tt('喇叭', 'Horn')) + item('v', 'V', tt('第一人称', 'First person')) + item('l', 'L', tt('大灯', 'Lights'), 1) + (G.S.up.search ? item('u', 'U', tt('探照灯', 'Searchlight'), 1) : '') + (G.S.up.awning ? item('t', 'T', tt('侧边帐', 'Side awning'), 1) : '') + item('r', 'R', tt('后视', 'Rear view'), 1) + item('n', 'N', tt('导航', 'Nav'), 1) + item('j', 'J', tt('路书', 'Logbook'), 1);
      else if (ride) h += item('e', 'E', tt('到站下车', 'Get out at the stop')) + item('v', 'V', tt('副驾视角', 'Passenger view')) + item('k', 'K', tt('我的车在哪', 'Where’s my van')) + item('n', 'N', tt('导航', 'Nav'), 1) + item('j', 'J', tt('路书', 'Logbook'), 1);
      else if (fly) h += item('shift', 'Shift', tt('飞快些', 'Faster')) + item(' ', tt('空格', 'Space'), tt('升高', 'Climb')) + item('e', 'E', tt('丢礼物', 'Drop gift')) + item('h', 'H', 'HO HO HO') + item('v', 'V', tt('第一人称', 'First person')) + item('l', 'L', tt('鼻子灯', 'Nose light'), 1);
      else if (deer) h += item('shift', 'Shift', tt('奔驰', 'Gallop')) + item(' ', tt('空格', 'Space'), tt('跳 · 按住飞', 'Jump · hold to fly')) + item('h', 'H', 'HO HO HO') + item('e', 'E', tt('下来', 'Get off')) + item('f', 'F', tt('招手', 'Wave')) + item('v', 'V', tt('第一人称', 'First person')) + item('l', 'L', tt('鼻子灯', 'Nose light'), 1) + item('n', 'N', tt('导航', 'Nav'), 1) + item('j', 'J', tt('路书', 'Logbook'), 1);
      else h += item('shift', 'Shift', tt('奔跑', 'Run')) + item(' ', tt('空格', 'Space'), sit ? tt('起身', 'Stand up') : tt('跳', 'Jump')) + item('e', 'E', sit ? tt('起身', 'Stand up') : tt('互动', 'Interact')) + item('f', 'F', tt('招手 · F+数字 表情', 'Wave · F+1–6 emote')) + item('k', 'K', tt('钥匙找车', 'Find van')) + item('v', 'V', tt('第一人称', 'First person')) + item('n', 'N', tt('导航', 'Nav'), 1) + item('j', 'J', tt('路书', 'Logbook'), 1);
      h += tt('</div><button class="kx" id="keysX" aria-label="收起按键提示" title="收起（/ 键再打开）">×</button>', '</div><button class="kx" id="keysX" aria-label="Hide key hints" title="Hide (press / to show again)">×</button>'); const box = $('keys'); box.className = ''; box.innerHTML = h; $('keysX').onclick = () => this.toggleKeys();
      box.querySelectorAll('[data-act]').forEach(b => b.onclick = () => { const k = b.dataset.act; if (k === ' ' && !driving && !deer) { G.Me.jump(); return; } if (k === ' ' || k === 'shift') return; window.dispatchEvent(new KeyboardEvent('keydown', { key: k })); window.dispatchEvent(new KeyboardEvent('keyup', { key: k })); });
    },
    toggleKeys() { const ui = G.S.ui = G.S.ui || {}; ui.hints = ui.hints === 1 ? 0 : 1; G.A.play('tick'); this.renderKeys(); if (G.save) G.save(); },
    keyVis(k, on) {
      const m = { arrowup: 'w', arrowdown: 's', arrowleft: 'a', arrowright: 'd' }, id = (m[String(k).toLowerCase()] || String(k).toLowerCase());
      document.querySelectorAll('.kc[data-k="' + (id === '"' ? '' : id) + '"]').forEach(el => el.classList.toggle('down', on));
    },
    /* —— 小地图底图 —— */
    buildMini() {
      const W = G.W, c = document.createElement('canvas'); c.width = c.height = 300; const x = c.getContext('2d'), S = 300 / 264; this.miniS = S;
      const col = { road: '#c9a071', dirt: '#e4cb98', grass: '#b9c77e', sand: '#eddfb6', wheat: '#e0bb66', water: '#79b3b8', asphalt: '#9a958f', gravel: '#c9bca6' };
      const lo = document.createElement('canvas'); lo.width = lo.height = 100; const lx = lo.getContext('2d');   // 先画 100×100 的小图，再平滑放大：岸线、田界是圆润的，不是一格一格的
      for (let j = 0; j < 100; j++) for (let i = 0; i < 100; i++) { const wx = (150 - (i * 3 + 1.5)) / S, wz = (150 - (j * 3 + 1.5)) / S; lx.fillStyle = col[W.surface(wx, wz).type]; lx.fillRect(i, j, 1, 1); }
      x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(lo, 0, 0, 300, 300);
      x.strokeStyle = '#a97f55'; x.lineWidth = 4; x.lineCap = 'round'; x.lineJoin = 'round';
      // #204：盘山沥青画灰色、临崖碎石画浅灰、沙地车辙画沙色
      const RC = { dirt: ['#a97f55', '#f0dcb4'], mtn: ['#5f5c64', '#9d9aa2'], cliff: ['#8f8373', '#d6cbb8'], sand: ['#c9ad78', '#f3e6c4'] };
      for (const L of [0, 1]) W.roads.forEach((r, ri) => { const k = (W.roadKinds && W.roadKinds[ri]) || 'dirt'; x.strokeStyle = RC[k][L]; x.lineWidth = L ? 2 : 4; x.beginPath(); r.forEach((p, i) => { const px = 150 - p[0] * S, py = 150 - p[1] * S; if (i) x.lineTo(px, py); else x.moveTo(px, py); }); x.stroke(); });
      this.miniBase = c;
    },
    drawMini() {
      const W = G.W, S = this.miniS, cv = $('mini'), x = cv.getContext('2d'), P = G.Me.mode === 'drive' ? G.Car : G.Me;
      const Z = 1.6, px = 150 - P.x * S, py = 150 - P.z * S;
      x.save(); x.clearRect(0, 0, 300, 300); x.beginPath(); x.arc(150, 150, 150, 0, 6.3); x.clip();
      x.fillStyle = '#9fb38a'; x.fillRect(0, 0, 300, 300);
      x.translate(150, 150); x.scale(Z, Z); x.translate(-px, -py); x.drawImage(this.miniBase, 0, 0);
      const dot = (wx, wz, c, r) => { x.fillStyle = c; x.strokeStyle = '#fff'; x.lineWidth = 1.4; x.beginPath(); x.arc(150 - wx * S, 150 - wz * S, r, 0, 6.3); x.fill(); x.stroke(); };
      for (const s of W.STAMPS) dot(s.x, s.z, G.S.stamps[s.id] ? '#ee6a30' : '#8b968e', 3.2);
      dot(W.SHOP.x, W.SHOP.z, '#3f8f8b', 4); dot(W.GAR.x, W.GAR.z, '#f0b43c', 4); dot(W.pitches[0].x, W.pitches[0].z, '#f2a93c', 4.4);
      for (const e of G.Guests.list) if (e.st !== 'empty') dot(e.x, e.z, '#1b241f', 2.4);
      if (G.Me.mode !== 'drive') dot(G.Car.x, G.Car.z, G.PAINTS.find(p => p.id === G.S.paint).c, 3.6);
      const t = G.navTarget();
      if (t) { const tx = 150 - t.x * S, ty = 150 - t.z * S, k = 4 + Math.sin(Date.now() / 220) * 1.5; x.strokeStyle = '#e5713a'; x.lineWidth = 2.4; x.beginPath(); x.arc(tx, ty, k + 2, 0, 6.3); x.stroke(); }
      x.restore();
      if (t) { const dx = -(t.x - P.x) * S * Z, dy = -(t.z - P.z) * S * Z, d = Math.hypot(dx, dy); if (d > 138) { x.fillStyle = '#e5713a'; x.strokeStyle = '#fff'; x.lineWidth = 3; x.beginPath(); x.arc(150 + dx / d * 138, 150 + dy / d * 138, 8, 0, 6.3); x.fill(); x.stroke(); } }
      const yaw = G.Me.mode === 'drive' ? G.Car.yaw : G.Me.yaw, turn = (a) => Math.atan2(-Math.sin(a), Math.cos(a)), Cp = G.Cam.pos, Ct = G.Cam.target, look = Math.atan2(Ct[0] - Cp[0], Ct[2] - Cp[2]);
      // 扇形是镜头看的方向（绕着车看时和车头不一样），箭头是人或车的朝向
      x.save(); x.translate(150, 150); x.rotate(turn(look)); x.fillStyle = 'rgba(238,106,48,.22)'; x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, 62, -2.05, -1.09); x.closePath(); x.fill(); x.restore();
      x.save(); x.translate(150, 150); x.rotate(turn(yaw)); x.fillStyle = '#ee6a30'; x.strokeStyle = '#fff'; x.lineWidth = 5; x.lineJoin = 'round'; x.beginPath(); x.moveTo(0, -17); x.lineTo(12, 12); x.lineTo(0, 5); x.lineTo(-12, 12); x.closePath(); x.stroke(); x.fill(); x.restore();   // 你和你看的方向
      x.fillStyle = '#1b241f'; x.beginPath(); x.arc(150, 24, 15, 0, 6.3); x.fill(); x.fillStyle = '#fff'; x.font = '700 18px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('N', 150, 25);   // 北在上
    },
    /* —— 便签：第一天是引导，之后是今天想做的事 —— */
    renderNote() {
      const S = G.S, q = G.quest(), el = $('note'); let h; const ui = S.ui = S.ui || {};
      const phone = !!(window.matchMedia && matchMedia('(max-width:760px)').matches);   // 手机屏幕小：便签默认收成一行纸签，点了才展开。v0.9（#203）：第一天的引导也一样，收起时写着这一步要做什么
      const min = ui.note === 0 || (ui.note !== 2 && (phone || !q));   // 引导过后默认只露一枚纸签（#288），点了才展开
      document.body.classList.toggle('notemin', min);
      if (min) {   /* 收起：只留一枚小纸签，点一下再翻开 */
        const w = S.wish || { list: [], done: {} }, n = w.list.filter(id => w.done[id]).length;
        el.className = 'min'; el.innerHTML = tt('<button class="tab" id="noteOpen" title="翻开便签">', '<button class="tab" id="noteOpen" title="Open the note">') + (q ? tt('引导 ', 'Guide ') + (S.quest + 1) + ' / ' + G.GUIDE.length + (phone ? ' · ' + esc(q.t) : '') : tt('今天想做的事 ', 'Today ') + n + ' / ' + w.list.length) + '</button>';
        $('noteOpen').onclick = () => { ui.note = 2; G.A.play('tick'); this.renderNote(); G.save && G.save(); }; return;
      }
      el.className = '';
      if (q) {
        const pr = q.prog ? q.prog(S.qp) : null;
        h = tt('<p class="sub2">第一天 · 学着开车和安家</p><h2>', '<p class="sub2">Day one · learning to drive and settle in</p><h2>') + esc(q.t) + '</h2><p class="sub2">' + esc(G.touchUI() && q.hintT || q.hint) + '<span id="qProg">' + (pr ? tt('　', '  ') + pr.join(' / ') : '') + '</span></p>' +
          '<div class="dots">' + G.GUIDE.map((g, i) => '<i class="' + (i < S.quest ? 'on' : '') + '"></i>').join('') + tt('</div><div class="foot"><span>只有第一天有引导</span><button id="skipGuide">跳过</button></div>', '</div><div class="foot"><span>The guide is for day one only</span><button id="skipGuide">Skip</button></div>');
      } else {
        const w = S.wish || { list: [], done: {} };
        h = tt('<h2>今天想做的事</h2>', '<h2>Today, if you like</h2>') + w.list.map(id => { const x = G.WISHES.find(v => v.id === id); return x ? '<button class="wish' + (w.done[id] ? ' done' : '') + (G.navTo && G.navTo.k === 'w_' + id ? ' nav' : '') + '" data-w="' + id + '"' + (x.target && !w.done[id] ? tt(' title="点一下，让导航指过去"', ' title="Tap to point the nav there"') : '') + '><i></i><span>' + esc(x.t) + '</span></button>' : ''; }).join('') +
          tt('<div class="foot"><span>做不做都行，明天会换</span><button id="newWish">换几件</button></div>', '<div class="foot"><span>All optional; new ones tomorrow</span><button id="newWish">Shuffle</button></div>');
      }
      el.innerHTML = h + tt('<button class="x" id="noteX" aria-label="收起便签" title="收起">×</button>', '<button class="x" id="noteX" aria-label="Fold the note" title="Fold">×</button>');
      $('noteX').onclick = () => { ui.note = 0; G.A.play('tick'); this.renderNote(); G.save && G.save(); };
      const sk = $('skipGuide'); if (sk) sk.onclick = () => G.endGuide(true);
      const nw = $('newWish'); if (nw) nw.onclick = () => { G.rollWishes(true); G.A.play('pop'); };
      el.querySelectorAll('[data-w]').forEach(b => b.onclick = () => { const id = b.dataset.w, x = G.WISHES.find(v => v.id === id); if (S.wish.done[id]) return; const t = x.target && x.target(); if (t) { if (G.navTo && G.navTo.k === 'w_' + id) G.setNav(null); else G.setNav(t, x.t, 'w_' + id); G.A.play('tick'); } else this.toast(tt('这件事不用去哪儿，想起来就做。', 'This one needs no destination. Do it whenever it comes to mind.')); });
    },
    update(dt, env) {
      const S = G.S, C = G.Car, R = G.R, driving = G.Me.mode === 'drive';
      const K = G.Marks, mk3 = !!K && K.on(); if (K) K.begin();
      this.bubbles = this.bubbles.filter(b => { b.t -= dt; if (b.t <= 0) { b.el.remove(); return false; } const p = b.fn(); if (b.quiet) { b.on = false; b.el.style.display = 'none'; b.p = this.modal ? null : p; return true; } const s = p && R.project(p[0], p[1], p[2]), vh = innerHeight, m = 60;
        // #200：在镜头外、或离镜头太远的人说的话不显示（以前会被收到屏幕边上）
        if (s && s[2] < 80 && s[0] > -m && s[0] < innerWidth + m && s[1] > -m && s[1] < vh + m) { b.el.style.display = ''; const hw = b.el.offsetWidth / 2 + 6, vw = innerWidth; b.x = hw * 2 < vw ? G.clamp(s[0], hw, vw - hw) : s[0]; b.el.style.left = b.x + 'px';   // 贴边的气泡往里收，别被屏幕边切掉（#188 手机竖屏）
 b.hw = hw; b.y = s[1] - 8; b.on = true; b.el.style.top = b.y + 'px'; } else { b.on = false; b.el.style.display = 'none'; } return true; });
      // v0.10 打磨（#218）：气泡、标签不互相压着。同一处接连说两句时，新的一句留在原位，旧的往上让一行；普通标签碰到气泡、通知栏或别的标签就先不显示
      const rects = [], hitR = (r) => rects.some(q => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1]);
      for (let i = this.bubbles.length - 1; i >= 0; i--) { const b = this.bubbles[i]; if (!b.on) continue; const h = b.el.offsetHeight || 30; let y = b.y, r;
        let k = 0; for (; k < 2; k++) { r = [b.x - b.hw, y - h, b.x + b.hw, y]; const q = rects.find(q => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1]); if (!q) break; y = q[1] - 3; }
        if (k > 1) { b.el.style.display = 'none'; continue; }   // 最多叠两行：再早的话先收起来，不摞成一串
        if (y !== b.y) b.el.style.top = y + 'px'; rects.push([b.x - b.hw, y - h, b.x + b.hw, y]); }
      { const tw = $('toasts'); if (tw.classList.contains('has')) { const q = $('plist').getBoundingClientRect(); if (q.height > 4) rects.push([q.left, q.top, q.right, q.bottom]); } }
      const plain = [];
      const P = driving ? C : G.Me;
      const pinN = [0, 0];   // 左右两边各钉了几枚邀请标签：往下错开，不叠在一起
      for (const t of this.tags) { const p = this.modal ? null : t.fn(); let show = false; if (p && Math.hypot(p[0] - P.x, p[2] - P.z) < t.r) { const s = R.project(p[0], p[1], p[2]);
          if (t.edge) {   // 邀请标签：在画面里就跟着人；在正前方但高出画面（镜头俯得深）就钉在上边；其余钉到左右边上。都带箭头
            const cw = R.canvas.clientWidth, ch = R.canvas.clientHeight, on = !!s && s[0] > 70 && s[0] < cw - 70 && s[1] > 60 && s[1] < ch - 40; let txt = t.base;
            if (on) { t.el.style.left = s[0] + 'px'; t.el.style.top = s[1] + 'px'; show = true;
              if (mk3 && !t.spot) { const e = t.who(); t.openT = Math.max(0, (t.openT || 0) - dt); txt = t.openT ? (G.inviteText && G.inviteText(e)) || t.base : t.base; show = t.openT > 0; if (show) t.el.style.top = s[1] - 40 + 'px'; K.add(t, 'bulb', p, txt, () => { t.openT = t.openT > 0 ? 0 : K.OPEN; }); } }
            else if (s && s[0] > 70 && s[0] < cw - 70) { const up = s[1] <= 60; txt = (up ? '↑ ' : '↓ ') + t.base; t.el.style.left = s[0] + 'px'; t.el.style.top = (up ? 124 : ch - 150) + 'px'; show = true; }
            else if (Math.hypot(p[0] - P.x, p[2] - P.z) < 16) {
              let left; if (s) left = s[0] < cw / 2; else { const m = R.project(2 * P.x - p[0], p[1], 2 * P.z - p[2]); left = m ? m[0] > cw / 2 : false; }   // 在背后：拿它关于玩家的对称点判断左右
              txt = left ? '← ' + t.base : t.base + ' →'; t.el.style.left = (left ? 120 : cw - 120) + 'px'; t.el.style.top = Math.round(ch * 0.44 + 26 * pinN[left ? 0 : 1]++) + 'px'; show = true; }
            if (t.txt !== txt) { t.txt = txt; t.el.textContent = txt; if (mk3 && !t.spot && !on) { t.el.innerHTML = txt.startsWith(t.base) ? K.svg + '→' : txt[0] + K.svg; t.el.setAttribute('aria-label', txt); } } t.off = show && !on;
            if (show) { const x = parseFloat(t.el.style.left), y = parseFloat(t.el.style.top); rects.push([x - 70, y - 24, x + 70, y + 2]); }
          } else if (s && s[0] > 0 && s[1] > 40) { t.el.style.left = s[0] + 'px'; t.el.style.top = s[1] + 'px'; t.sx = s[0]; t.sy = s[1]; plain.push(t); show = true; } } t.el.style.display = show ? '' : 'none'; }
      for (const t of plain) { const w = (t.w || (t.w = t.el.offsetWidth) || 90) / 2 + 3, r = [t.sx - w, t.sy - 23, t.sx + w, t.sy + 2]; if (hitR(r)) t.el.style.display = 'none'; else rects.push(r); }
      if (K) { for (const b of this.bubbles) if (b.quiet && b.p && Math.hypot(b.p[0] - P.x, b.p[2] - P.z) < 30) K.add(b, 'talk', b.p, b.el.textContent, () => K.openTalk(b, this.bubbles)); K.place(); }
      const cl = (id, on) => { const e = $(id); if (e._on !== on) { e._on = on; e.classList.toggle('on', on); } };
      cl('sigL', driving && C.sigL && C.blinkOn); cl('sigR', driving && C.sigR && C.blinkOn); cl('iBrake', driving && C.braking); cl('iLamp', C.headOn); cl('iBoost', driving && C.boost > 0.3);
      this.hudT -= dt; this.miniT -= dt;
      if (this.miniT <= 0) { this.miniT = 0.12; this.drawMini(); }
      if (this.hudT <= 0) {
        this.hudT = 0.15; this.renderKeys();
        const rv = G.Me.mode === 'ride' && G.Ride.on ? G.Ride.on.v || 0 : null, dv = driving ? C.v : rv;   // v0.9（#203）：坐在别人副驾上时，仪表显示那辆车的车速和挡位
        $('vSpeed').textContent = dv != null ? Math.round(Math.abs(dv) * 3.6) : Math.round(G.Me.sp * 3.6);
        $('speed').style.setProperty('--sp', Math.min(1, Math.abs(dv != null ? dv : G.Me.sp) * 3.6 / 100).toFixed(3));   // 圆表的指针弧：满格 100 km/h
        document.body.classList.toggle('cock', driving && G.Cam.mode === 1); document.body.classList.toggle('onfoot', dv == null); document.body.classList.toggle('afoot', !driving);   // 仪表盘是房车的：只有自己开车时出现，走路、坐着、骑驯鹿、坐雪橇、搭别人的车都收起
        $('gear').textContent = dv == null ? (G.Xmas && G.Xmas.flying() ? tt('飞', '↑') : tt('步', '–')) : dv < -0.05 ? 'R' : Math.abs(dv) < 0.05 ? 'P' : 'D';
        $('iLamp').textContent = C.searchOn() ? tt('探照灯 电 ', 'Beam · ') + Math.round(S.rv.batt) + '%' : tt('大灯 ', 'Lights ') + ({ auto: tt('自动', 'auto'), on: tt('常开', 'on'), off: tt('关', 'off') })[C.lightMode];
        const tf = $('tF'), tfl = driving ? tt('喇叭', 'Horn') : G.Me.mode === 'deer' ? 'HO HO' : tt('招手', 'Wave'); if (tf.textContent !== tfl) { tf.textContent = tfl; tf.setAttribute('aria-label', tfl); }
        const tb = $('tB'), tbl = driving ? tt('加速', 'Boost') : G.Me.mode === 'deer' ? tt('奔驰', 'Gallop') : tt('奔跑', 'Run'); if (tb.textContent !== tbl) tb.textContent = tbl;
        const tT = $('tT'), ttl = G.Me.mode === 'deer' ? (G.Xmas.flying() ? tt('升高', 'Climb') : tt('跳·飞', 'Hop·Fly')) : G.Me.mode === 'walk' || G.Me.mode === 'sit' ? tt('跳', 'Jump') : tt('帐子', 'Awning'); if (tT.textContent !== ttl) tT.textContent = ttl;
        for (const [id, v] of [['vGold', S.gold], ['vJar', S.pending], ['vWood', S.wood]]) { const e = $(id), t = String(v); if (e.textContent !== t) { const up = this.hudOn && +t > +e.textContent; e.textContent = t; if (up) this.fx(e, 'bump'); } } this.hudOn = true;
        const jar = $('cJar'); jar.classList.toggle('has', S.pending > 0); jar.classList.toggle('full', S.pending >= G.PENDING_CAP);
        const h = S.clock | 0, m = Math.floor((S.clock - h) * 6) * 10; $('vPart').textContent = G.Env.label(S.clock); $('vClock').textContent = (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
        if (this.dirty) { this.dirty = false; this.renderNote(); if (this.modal === 'book') this.openBook(this.bookTab); if (this.modal === 'shop') this.openShop(); if (this.modal === 'rv') this.openRV(); }
        const q = G.quest(), qp = $('qProg'); if (q && qp && q.prog) qp.textContent = tt('　', '  ') + q.prog(S.qp).join(' / ');
        // 导航条：方向和距离
        const t = G.navTarget(), way = $('way');
        if (t && G.playing) { const dx = t.x - P.x, dz = t.z - P.z, d = Math.hypot(dx, dz), cy = G.Cam.yaw, f = dx * Math.sin(cy) + dz * Math.cos(cy), l = dx * Math.cos(cy) - dz * Math.sin(cy); way.classList.add('on'); way.firstElementChild.style.transform = 'rotate(' + Math.atan2(-l, f).toFixed(2) + 'rad)'; $('wayT').textContent = (G.navTo ? G.navTo.label + ' ' : '') + Math.round(d) + tt(' 米', ' m'); }
        else way.classList.remove('on');
      }
    },
    /* —— 面板 —— */
    open(name, html, clear, bare) { this.closeWheel(); if (G.Book) G.Book.stop(); const sh = $('sheet'), top = this.modal === name && name !== 'start' ? sh.scrollTop : 0;   /* v0.12.2：同一个面板重画时留在原来的位置，换车漆不再跳回顶上 */ this.modal = name; sh.innerHTML = html; sh.classList.remove('garage', 'fold'); sh.onkeydown = null; sh.classList.toggle('bare', !!bare); sh.classList.toggle('pinned', name === 'book'); sh.classList.toggle('shopx', name === 'shop'); const m = $('modal'); m.hidden = false; m.classList.toggle('clear', !!clear); m.classList.toggle('rvin', name === 'rv'); m.classList.toggle('mem', !!bare); document.body.classList.toggle('memory', !!bare); sh.scrollTop = top; G.inp.th = G.inp.st = 0; },
    close(keep) { const was = this.modal; if (G.Book) { if (was === 'return') G.Book.shutAlbum(); else G.Book.stop(); } this.modal = null; $('modal').hidden = true; document.body.classList.remove('memory'); $('stage').focus(); if (was === 'rv' && !keep) G.rvLeave(); },   // 关车厢面板 = 下车关中门（#186）
    pickers() {
      const S = G.S, v = G.VAN.VARIANTS[S.variant];
      return tt('<h3>车型（顶高）</h3><div class="seg" id="segVar">', '<h3>Model (roof height)</h3><div class="seg" id="segVar">') + G.VAN.VARIANTS.map((x, i) => '<button data-i="' + i + '" class="' + (S.variant === i ? 'on' : '') + '">' + x.name + ' ' + x.H + ' m</button>').join('') + '</div><p class="note" style="margin:6px 0 0">' + v.d + '</p>' +
        tt('<h3>车漆</h3><div class="gpaints" id="rowPaint">', '<h3>Paint</h3><div class="gpaints" id="rowPaint">') + G.PAINTS.map(p => '<button class="gpaint' + (S.paint === p.id ? ' on' : '') + '" data-id="' + p.id + '" aria-pressed="' + (S.paint === p.id) + '">' + G.Shelf.brush(p) + '<em aria-hidden="true">✓</em><span>' + p.name + '</span></button>').join('') + '</div>';
    },
    bindPickers(redo) {
      document.querySelectorAll('#segVar button').forEach(b => b.onclick = () => { G.S.variant = +b.dataset.i; G.A.play('pop'); redo(); });
      document.querySelectorAll('#rowPaint button').forEach(b => b.onclick = () => { G.S.paint = b.dataset.id; G.A.play('pop'); redo(); });
    },
    // 出发页（营地车库，#213）在 start.js
    // 「重新开始」二次确认。v0.9（#203）：6 秒内没点第二次就收回，并写明「已取消」，免得看起来像点了没反应；开始页重画（换车型、车漆）时状态留着
    bindWipe() {
      const n = $('goNew'); if (!n) return; const w = this.wipe || (this.wipe = { on: false, msg: false, tm: 0 });
      const paint = () => { const b = $('goNew'); if (!b) return; b.textContent = w.on ? tt('再点一次，清空存档', 'Tap again to erase the save') : w.msg ? tt('已取消，再点需重新确认', 'Cancelled. Tap to confirm again') : tt('重新开始', 'Start over'); b.classList.toggle('sure', w.on); };
      n.onclick = () => {
        clearTimeout(w.tm); if (w.on) { G.resetSave(); return; }
        w.on = true; w.msg = false; paint();
        w.tm = setTimeout(() => { w.on = false; w.msg = true; paint(); w.tm = setTimeout(() => { w.msg = false; paint(); }, 4000); }, this.wipeMs || 6000);
      };
      paint();
    },
    /* —— 回访：在朦胧的回忆里翻开画册。左页是照片和贴纸，右页是手写的“你不在的时候” —— */
    openReturn(sum, gift) {
      const S = G.S, away = sum && sum.minutes > 3, L = [];
      const span = (min) => { const d = Math.floor(min / 1440), h = Math.floor(min % 1440 / 60); const hh = Math.max(1, h); return tt((d ? d + ' 天' : '') + (h || !d ? (d ? '零 ' : '') + hh + ' 个小时' : ''), (d ? d + (d > 1 ? ' days' : ' day') : '') + (h || !d ? (d ? ' and ' : '') + hh + (hh > 1 ? ' hours' : ' hour') : '')); };
      if (away) {
        L.push(tt('你不在的时候，山谷里又过了 ', 'While you were away, the valley went on for ') + span(sum.minutes) + tt('。', '. '));
        const ev = sum.events || [], rc = (sum.recent || ev).slice(0, 3);
        rc.forEach(e => L.push(e.name + tt('开着', ' came by in a ') + tt(e.van.replace('房车', ''), e.van) + tt('来过，', ' and rested ') + G.atPitch(e.pitch) + tt('歇了 ', ' for ') + e.hours + tt(' 小时', ' h') + (e.pitch === 'love' ? tt('，没收钱。', ', free of charge.') : tt('。', '. '))));
        if (ev.length > rc.length) L.push(tt('前前后后还有 ', 'Another ') + (ev.length - rc.length) + tt(' 辆车来了又走，名字都记在「来访」那一页。', ' vans came and went; their names are on the “Visitors” page.'));
        if (!ev.length && sum.arrivals) L.push(tt('有车刚停进来，人还没走。', 'A van has just pulled in; they are still here.'));
        if (!ev.length && !sum.arrivals && !(G.MP && G.MP.optIn)) L.push(tt('没有人来。营地安安静静的，只有风。', 'Nobody came. The camp was quiet, just the wind.'));
        if (sum.fireOut) L.push(tt('火塘的火自己灭了，灰还是温的。', 'The fire in the fire pit went out by itself; the ashes are still warm.'));
        if (sum.gold > 0) L.push(tt('铁皮罐里多了 ', 'The tin jar gained ') + sum.gold + tt(' 金，回营地时顺手收一下。', ' gold. Collect it when you are back at camp. ') + (sum.lost > 0 ? tt('罐子满了，就先不涨了。', 'The jar is full, so it has stopped growing for now.') : ''));
      } else L.push(tt('才离开一小会儿，山谷还是你走时的样子。', 'You were only gone a moment. The valley is just as you left it.'));
      const now = { late: tt('现在是深夜，串灯还亮着。', 'It is late at night now, and the string lights are still on.'), dawn: tt('现在是清晨，草上还有露水。', 'It is early morning now, with dew still on the grass.'), am: tt('现在是上午，太阳刚把车顶晒暖。', 'It is morning now; the sun has just warmed the roof.'), noon: tt('现在是中午，影子缩在车底下。', 'It is noon now; the shadows have shrunk under the van.'), pm: tt('现在是午后，风把帐子吹得一鼓一鼓。', 'It is afternoon now, and the wind keeps puffing the awning.'), dusk: tt('现在是黄昏，天边正在变成橘子色。', 'It is dusk now, and the sky is turning the colour of tangerines.'), eve: tt('天刚黑，该生火了。', 'It has just gone dark. Time to light a fire.') }[G.Env.part(S.clock)];
      L.push(now);
      const aw = G.Away ? G.Away.album(L) : '';   // #208：「这趟出门」/「去找它」
      const cars = (sum && (sum.recent || sum.events) || []).slice(0, 3).map(e => this.vanSvg(G.PAINTS.find(p => p.id === e.paint).c, e.variant, 62)).join('');
      const stickers = Object.keys(S.stickers).slice(-4).map(id => this.stk(id, (G.WISHES.find(w => w.id === id) || {}).t || tt('第一天', 'Day one'))).join('');
      let g = '';
      if (gift) g = tt('<div class="giftline"><p class="hand">连着第 ', '<div class="giftline"><p class="hand">Back for day ') + gift.day + tt(' 天回来，书页里夹着 ', ' in a row. Tucked between the pages: ') + gift.gold + tt(' 金。</p><div class="ladder">', ' gold.</p><div class="ladder">') + G.LADDER.map((n, i) => '<span class="' + (i + 1 === gift.day ? 'on' : i + 1 < gift.day ? 'past' : '') + '">' + (i + 1) + '<br>' + n + '</span>').join('') + tt('</div><p class="note">断了也没关系，只是从第 1 天重新数，拿到的不会少。</p></div>', '</div><p class="note">Missing a day is fine: the count just restarts from day 1, and nothing you got is taken away.</p></div>');
      const h = tt('<div class="album"><div class="pg l"><div class="daytag">第 ', '<div class="album"><div class="pg l"><div class="daytag">Day ') + S.day + tt(' 天', '') + (sum && sum.prevDay !== S.day ? tt('<small>上次翻到第 ', '<small>last opened on day ') + sum.prevDay + tt(' 天</small>', '</small>') : '') + '</div>' +
        tt('<div class="polaroid" style="width:min(290px,92%)"><span class="ph"><img id="memPhoto" alt=""></span><span>回来时的营地</span></div>', '<div class="polaroid" style="width:min(290px,92%)"><span class="ph"><img id="memPhoto" alt=""></span><span>The camp when you came back</span></div>') +
        '<div class="stkrow">' + this.myVan(104) + cars + '</div><div class="stkrow">' + stickers + '</div></div>' +
        tt('<div class="pg r"><h2>你不在的时候</h2>', '<div class="pg r"><h2>While you were away</h2>') +
        (G.MP && G.MP.optIn ? '<button class="sub mpPrimary" id="mpRead" hidden>' + tt('读好友来访新收据', 'Read new visit receipts') + '</button>' : '') +
        L.map(t => '<p class="hand">' + esc(t) + '</p>').join('') + aw + g + tt('<div class="row"><button class="go" id="goBack">合上画册，回营地</button></div></div>', '<div class="row"><button class="go" id="goBack">Close the album, back to camp</button></div></div>') +
        tt('<div class="cover"><div class="label"><b>' + this.logo() + '</b><span>暮色山谷 · 画册</span></div>', '<div class="cover"><div class="label"><b>' + this.logo() + '</b><span>Dusk Valley · Album</span></div>') + this.myVan(150) + '</div></div>';
      this.open('return', h, false, true); $('goBack').onclick = () => { G.A.init(); this.close(); };
      const read = $('mpRead');
      if (read) { G.MP.markUnread(); read.onclick = () => { G.A.init(); this.openBook(7); }; }
      if (G.Book) G.Book.openAlbum(); if (G.Away) G.Away.bindAlbum();   // 按钮的显隐先定好，再翻书：翻页用的是这一刻的页面
    },
    setMemoryPhoto(url) { const im = $('memPhoto'); if (im) im.src = url; },
    openShop() {
      const S = G.S; G.ev('shop');
      if (S.fuel == null) S.fuel = 100; const need = G.fuelNeed();
      // 补给站是一只木头陈列柜（2026-12-24 用户点名）：顶上条纹雨棚和招牌，三格一层的货架，每件是 3D 实物，下面夹着价签；柜子下半截是挂刷子的洞洞板
      const cell = (id, own, name, sub, desc, act) => '<div class="item pic' + (own ? ' owned' : '') + '"><div class="stage">' + (own ? '<i class="stampy">' + tt('已装上', 'Fitted') + '</i>' : '') + G.Shelf.tag(id, 300, 236) + '</div><div class="card"><h4>' + name + '<span class="tagline">' + sub + '</span></h4><p>' + desc + '</p><div class="act">' + act + '</div></div></div>';
      let h = '<div class="shtop"><div class="valance" aria-hidden="true"></div><div class="head"><h2>' + tt('旧镇补给站', 'Old Town Supply') + '</h2><span class="till"><i class="ic coin"></i><b>' + S.gold + '</b></span><button class="x" id="xClose" aria-label="' + tt('关闭', 'Close') + '">×</button></div></div>' +
        '<p class="chalk">' + tt('老板说：慢慢挑，不着急。装上的东西都看得见，也都有用。', 'The owner says: take your time, no rush. Everything you fit can be seen on the van, and everything does something.') + '</p><div class="shelves">' +
        cell('fuel', 0, tt('加油', 'Fuel'), tt('油量 ', 'Fuel ') + Math.round(S.fuel) + '%', tt('每 1% 油 0.5 金。钱不够，老板也会先给你加到 30%。', '0.5 gold per 1%. If you are short, the owner will still fill you to 30%.'), '<button class="sub" id="fuelBtn"' + (need < 1 ? ' disabled' : '') + '>' + (need < 1 ? tt('已加满', 'Tank full') : S.gold >= Math.ceil(need * 0.5) ? tt('加满 ', 'Fill up · ') + Math.ceil(need * 0.5) + tt(' 金', ' gold') : tt('钱不够：', 'Short on gold: fuel for ') + S.gold + tt(' 金加油', ' gold')) + '</button>') +
        cell('water', 0, tt('添清水', 'Fresh water'), tt('清水 ', 'Fresh ') + Math.round(S.rv.fresh) + ' L', tt('免费。墙边有个水龙头，老板说随便接。', 'Free. There is a tap by the wall; the owner says help yourself.'), '<button class="sub" id="waterBtn"' + (S.rv.fresh >= G.RV.FRESH ? ' disabled>' + tt('水箱满着', 'Tank full') : '>' + tt('添满', 'Fill up')) + '</button>');
      for (const u of G.UPGRADES) { const own = S.up[u.id]; h += cell(u.id, own, u.name, tt('装在', 'fits: ') + u.at, typeof u.desc === 'function' ? u.desc() : u.desc, own ? tt('<span class="note">在你车上了</span>', '<span class="note">On your van</span>') : '<button class="sub" data-buy="' + u.id + '"' + (S.gold < u.cost ? ' disabled' : '') + '>' + u.cost + tt(' 金</button>', ' gold</button>')); }
      h += cell('soon', 0, tt('下一批货', 'Next delivery'), tt('还没拆箱', 'unopened'), tt('升顶帐篷、背包箱、摩托车架。', 'Pop-top tent, backpack box, motorbike rack.'), tt('<span class="note">路上了</span>', '<span class="note">On its way</span>')) + '</div>' +
        '<div class="bench"><h2>' + tt('改装铺', 'Custom shop') + '<span class="tagline">' + tt('免费', 'free') + '</span></h2><div class="bvan">' + this.myVan(150) + '</div><p>' + tt('换顶高、换车漆不花钱。朋友是靠这些认出你的车的。', 'Changing roof height or paint costs nothing. It is how friends recognise your van.') + '</p>' + this.pickers() + '</div>';
      if (this.modal === 'shop' && this.shopH === h && document.querySelector('#sheet .shelves')) return; this.shopH = h;   // 内容没变就不重建，免得悬停着的商品停一下
      this.open('shop', h); G.Shelf.mount($('sheet')); $('xClose').onclick = () => this.close(); this.bindPickers(() => this.openShop());
      const fb = $('fuelBtn'); if (fb) fb.onclick = () => { const r = G.refuel(); if (r.gift > 0) this.toast(tt('老板说：先拿去开，下回再给。油加到 ', 'The owner says: take it for now, pay next time. Fuel topped up to ') + Math.round(r.fuel) + tt('%。', '%. ')); G.A.play('coin'); this.openShop(); };
      const wb = $('waterBtn'); if (wb) wb.onclick = () => { G.rvFill(true); this.toast(tt('清水添满了。', 'Fresh water tank filled.')); G.A.play('chime'); this.openShop(); };
      document.querySelectorAll('[data-buy]').forEach(b => b.onclick = () => { G.buy(b.dataset.buy); this.openShop(); });
    },
    /* —— 车厢面板（#186，接 #177）：开中门进车里才看得到；弹窗背后是车厢画面，读数仿照中门顶那块水电表。
       这里不再有直接花水电的按钮：能做的是「事」（洗澡、做饭），用了多少做完再看表 —— */
    openRV() {
      const r = G.S.rv, RV = G.RV, lampOn = G.rvLampOn(), L = G.rvLast;
      const st = r.plug ? tt('岸电接着，电瓶在慢慢充满。', 'Shore power is plugged in; the battery is slowly filling.') : G.rvSolar() ? tt('太阳能在晒着，白天给电瓶慢慢充。', 'The solar panel is soaking up the sun and slowly charging the battery.') : tt('现在用的是车上的电瓶。', 'Running on the van’s own battery for now.');
      const gauge = (name, v, max, unit, cls) => '<div class="gauge ' + cls + '"><span class="gl">' + name + '</span><span class="gb"><i style="width:' + Math.round(G.clamp(v / max, 0, 1) * 100) + '%"></i></span><span class="gv">' + Math.round(v) + unit + '</span></div>';
      const num = (v, u) => (v > 0 ? '+' : '−') + Math.abs(Math.round(v)) + u;
      const what = { shower: tt('刚洗完澡', 'After the shower'), cook: tt('刚做完饭', 'After cooking'), coffee: tt('火塘边煮咖啡', 'Coffee by the fire'), tea: tt('转椅上泡的茶', 'Tea in the swivel seat'), lamp: tt('今晚的暖灯', 'Tonight’s lamp') };
      const last = L && what[L.k] ? what[L.k] + tt('：', ': ') + [L.f ? tt('清水 ', 'fresh ') + num(L.f, ' L') : '', L.g ? tt('灰水 ', 'grey ') + num(L.g, ' L') : '', L.b ? tt('电 ', 'power ') + num(L.b, '%') : ''].filter(Boolean).join(tt('，', ', ')) + tt('。', '.') : tt('水电不会自己少，只在你做事的时候用：洗澡、做饭、火塘边煮咖啡、天黑亮灯。', 'Water and power never drain on their own. They are used when you do things: shower, cook, brew coffee by the fire, light the lamp at night.');
      const act = (k, name, about, btn) => '<div class="item"><h4>' + name + '</h4><p>' + about + '</p><div class="act"><button class="sub" data-rv="' + k + '">' + btn + '</button></div></div>';
      const h = tt('<div class="head"><h2>车厢里</h2><button class="x" id="xClose" aria-label="关闭">×</button></div>', '<div class="head"><h2>Inside the van</h2><button class="x" id="xClose" aria-label="Close">×</button></div>') +
        '<div class="rvdash"><div class="rvcap">' + tt('中门顶 · 水电表', 'Above the door · water and power') + '</div><div class="gauges">' +
        gauge(tt('清水', 'Fresh water'), r.fresh, RV.FRESH, ' L', 'fresh') + gauge(tt('灰水', 'Grey water'), r.grey, RV.GREY, ' L', 'grey') + gauge(tt('生活电', 'House battery'), r.batt, RV.BATT, '%', 'batt') +
        '</div><div class="rvcap" id="rvState">' + st + '</div></div>' +
        '<p class="lead" id="rvLast" style="margin-top:10px">' + last + '</p><div class="list">' +
        act('shower', tt('洗个热水澡', 'Take a hot shower'), r.fresh < 3 ? tt('水箱见底了，随车那桶水还够擦一把。', 'The tank is empty, but the spare jug is enough for a wash.') : r.batt < 2 ? tt('电不够烧热水，只能冲个凉。', 'Not enough power to heat water; it will be a cold rinse.') : tt('淋浴间就在中门后面，拉上帘子。', 'The shower is just behind the sliding door. Draw the curtain.'), tt('洗澡', 'Shower')) +
        act('cook', tt('煮点热的', 'Cook something warm'), r.batt < 3 ? tt('电不够，用卡式炉。', 'Not enough power; use the gas stove.') : tt('小厨台在对面，有水槽和电磁炉。', 'The kitchenette across the aisle has a sink and an induction hob.'), tt('煮碗面', 'Noodles')) +
        '</div><p class="note rvnote" style="margin-top:10px">' + (lampOn ? (r.lampK < 1 ? tt('今晚车里点着蜡烛灯。', 'A candle lantern is lit in the van tonight.') : tt('今晚的暖灯亮着。', 'Tonight’s warm lamp is on.')) : tt('天黑后车里的暖灯会自己亮。', 'The warm lamp comes on by itself after dark.')) + tt('家位的水电桩免费，旧镇也能添水。', ' The hookup post at the home pitch is free, and Old Town has water too.') + '</p>' +
        '<div class="row" style="margin-top:12px"><button class="go" id="rvOut">' + tt('下车', 'Step out') + '</button><button class="sub" id="rvDrive">' + tt('去驾驶座', 'To the driver’s seat') + '</button>' + (G.Sit && G.Sit.can() ? '<button class="sub" id="rvSit">' + tt('坐一会儿', 'Sit a while') + '</button>' : '') + '</div>';   // #219：副驾转过来坐一会儿
      this.open('rv', h); $('xClose').onclick = () => this.close(); $('rvOut').onclick = () => this.close();
      $('rvDrive').onclick = () => { this.close(true); G.rvLeave(); if (G.Me.mode !== 'drive') { G.Me.enterVan(); G.Cam.off = 0; } };
      document.querySelectorAll('[data-rv]').forEach(b => b.onclick = () => G.rvDo(b.dataset.rv));
      const sb = $('rvSit'); if (sb) sb.onclick = () => G.Sit.start();
    },
    // logo：用户给的立体字图（img/logo.webp）
    logo() { return '<span class="lg" role="img" aria-label="campEmpire"><img class="lgw" src="img/logo.webp" alt="" width="1040" height="241"></span>'; },
    verLine() { return '<p class="note ver" id="verLine">campEmpire ' + G.VERSION + tt(' · 暮色山谷体验版', ' · Dusk Valley preview') + '</p>'; },   // #187：版本原文
    openHelp() {
      const h = tt('<div class="head"><h2>怎么玩</h2><button class="x" id="xClose" aria-label="关闭">×</button></div>', '<div class="head"><h2>How to play</h2><button class="x" id="xClose" aria-label="Close">×</button></div>') +
        tt('<dl class="kv"><dt>开车</dt><dd>W / S 油门与倒车，A / D 转向，空格刹车，按住 Shift 加速挡。手机用左下角摇杆，「加速」按钮按住即可。</dd><dt>下车</dt><dd>停稳按 E。走路还是 W A S D，按住 Shift（手机按「奔跑」）奔跑，空格（手机点「跳」）跳，走回车旁按 E 上车。</dd><dt>互动</dt><dd>画面下方会出现能做的事：生火、坐下、收取、进补给站（B）。印章亭走近或开近就会盖上。</dd><dt>招手与喇叭</dt><dd>开车时 H（手机点「喇叭」）按喇叭；下车后 F（手机点「招手」）向 13 米内停好的露营者招手，路书会记次数。只是打招呼，不影响收入。</dd><dt>后视</dt><dd>两侧后视镜和车内流媒体后视镜都是实时画面。挂倒挡会自动弹出倒车影像（带辅助线和雷达距离），R 可以让后视画面一直开着。</dd><dt>车道保持</dt><dd>默认开：在路上松开方向时，车会顺着路走、往路中间靠。开车时按 K 开关（下车后的 K 是钥匙找车）。</dd><dt>灯</dt><dd>大灯天黑自动亮，L 切换。装了车顶探照灯按 U 开关，它用生活电，掉得快。转向灯打方向时自己闪，刹车灯、倒车灯也都是自动的。</dd><dt>视角</dt><dd>V 在跟随（车后上方）和驾驶位第一人称之间切换；下车后 V 是人物正后方的第一人称（A / D 转身），再按 V 回到跟随，之前拖好的角度会还原。拖动画面环绕，滚轮或双指缩放，C 复位；数字键 3 是远眺。</dd><dt>表情</dt><dd>下车后短按 F 招手，长按 F 打开表情轮（点一格或按数字）；按住 F 再按 1–6 直接做表情，不用等轮盘。</dd><dt>钥匙找车</dt><dd>下车后按 K：车灯会闪，小地图和光柱会标出车在哪。坐在别人的副驾上也能按。</dd><dt>搭车</dt><dd>露营者有时会开车去镜湖或旧镇转转。步行时朝开着的观光车按 F 招手，它会靠边等你；走到副驾门（车的右侧）按 E 坐上去，到了可以下车走走，再坐回来一起回营地。走远了按 R，随时搭便车回到自己车边。都不花钱。</dd><dt>拼车</dt><dd>有时露营者会走到路边举手，想搭你的车。把车开到 TA 身边停稳就算答应，开走就是婉拒，不捎也没关系。送到了停稳，TA 付一次车费，直接进金币。细则在路书「说明」页。</dd><dt>营地</dt><dd>露营者自己来、自己走，离开时把停车费放进铁皮罐，上限 ', '<dl class="kv"><dt>Driving</dt><dd>W / S for throttle and reverse, A / D to steer, Space to brake, hold Shift for the boost gear. On a phone, use the stick at the bottom left and hold the “Boost” button.</dd><dt>Get out</dt><dd>Stop and press E. Walk with W A S D, hold Shift (“Run” on a phone) to run, Space (“Jump” on a phone) to jump, and press E by the van to get back in.</dd><dt>Interact</dt><dd>Things you can do appear at the bottom of the screen: light a fire, sit, collect, enter the supply stop (B). Stamp huts stamp your logbook when you walk or drive up close.</dd><dt>Waving and horn</dt><dd>While driving, H (the “Horn” button on a phone) honks. On foot, F (the “Wave” button on a phone) waves to campers parked within 13 m, and the logbook keeps count. It is only a greeting and does not change your income.</dd><dt>Rear view</dt><dd>Both side mirrors and the streaming rear-view mirror show live images. Shifting into reverse brings up the reverse camera (with guide lines and radar distance); R keeps the rear view on.</dd><dt>Lane keeping</dt><dd>On by default: when you let go of the steering on a road, the van follows it and eases toward the middle. While driving, K toggles it (on foot, K is the key fob).</dd><dt>Lights</dt><dd>Headlights come on by themselves at dark; L switches modes. With a roof searchlight fitted, U switches it; it runs on the living battery and drains it fast. Indicators blink as you steer, and brake and reverse lights are automatic too.</dd><dt>View</dt><dd>V switches between follow (above and behind the van) and first person from the driver’s seat. On foot, V gives a first-person view from right behind your character (A / D to turn); press V again to return to follow with the angle you had dragged restored. Drag to orbit, scroll or pinch to zoom, C to reset; number key 3 is the far view.</dd><dt>Emotes</dt><dd>On foot, tap F to wave or hold F for the emote wheel (tap a slice or press a number). Hold F and press 1–6 to emote straight away.</dd><dt>Key fob</dt><dd>On foot, press K: the van’s lights flash, and the minimap and a beam mark where it is. It also works from someone else’s passenger seat.</dd><dt>Hitching</dt><dd>Campers sometimes drive out to Mirror Lake or Old Town for a look. On foot, press F to wave at a touring van on the move and it pulls over for you. Walk to the passenger door (the van’s right side) and press E to ride along; get out and stroll at the stop, then ride back to camp. Far from your van, press R any time to hitch a ride back to it. All free.</dd><dt>Carpooling</dt><dd>Sometimes a camper walks to the roadside and raises a hand for a lift in your van. Pull up beside them and stop to say yes, or drive on to decline; no hard feelings. Stop when you get there and they pay the fare once, straight into your gold. Details are on the logbook’s “About” page.</dd><dt>Camp</dt><dd>Campers come and go by themselves and drop the parking fee in the tin jar as they leave. The jar holds up to ') + G.PENDING_CAP + tt(' 金，满了就先不涨。没有倒计时，也不会扣钱。</dd><dt>小动物</dt><dd>营地里住着一只猫、一只狗，火塘北边的松林里有一只松鼠。走近猫按 E 摸摸它；狗在身边时按 E 扔根树枝，它会叼回来；在松林边捡颗松果，放下后退开几步，松鼠会下来叼走。车开过来、按喇叭，它们都会自己跑开。</dd><dt>水电</dt><dd>下车走到车右侧中门按 E，拉开中门进车里，门顶有一块水电表：清水、灰水和生活电。水电不会自己少，只在做事时用：车里洗澡、做饭，火塘边煮咖啡，天黑车里的暖灯自己亮；见底了也照样能做。把车停回家位，到车尾的水电桩按 E 接电、添水、倒灰水，都免费；旧镇补给站也能添水。</dd><dt>导航</dt><dd>按 N 或点小地图换目的地：补给站、家位、还没盖章的地方。车机屏、小地图和左下角的方向条会指路；在哪儿按 B 都能直接指向补给站。</dd><dt>时间</dt><dd>打开路书、补给站这些面板时，山谷的时间会停住。</dd><dt>卡住了</dt><dd>右上角「?」里的「回营地」把车送回家位。</dd><dt>画面卡</dt><dd>会自动先降分辨率、关阴影，再降低后视镜刷新；还卡就只在倒车时出影像。地址后加 ?mirror=0 可以关掉实时后视。</dd></dl>', ' gold and simply stops growing when full. No countdowns, and nothing is ever deducted.</dd><dt>Animals</dt><dd>A cat and a dog live in camp, and a squirrel lives in the pines north of the fire pit. Walk up to the cat and press E to pet it; with the dog beside you, press E to throw a stick and it brings it back; pick up a pine cone by the pines, put it down and step back, and the squirrel comes down for it. When a van drives up or you honk, they all get out of the way.</dd><dt>Water and power</dt><dd>On foot, press E at the sliding door on the van’s right side to slide it open and step in; the gauge above the door shows fresh water, grey water and the house battery. They never drain on their own, only when you do things: shower or cook in the van, brew coffee by the fire, and the warm lamp that comes on after dark. Everything still works when they run out. Park at the home pitch and press E at the hookup post behind the van to plug in, fill up and empty the grey tank, all free; Old Town Supply has water too.</dd><dt>Nav</dt><dd>Press N or tap the minimap to change destination: supply stop, home pitch, places not yet stamped. The dash screen, the minimap and the direction bar at the bottom left show the way; B points straight to the supply stop from anywhere.</dd><dt>Time</dt><dd>While panels such as the logbook or the supply stop are open, time in the valley stands still.</dd><dt>Stuck</dt><dd>“Camp”, under “?” at the top right, sends the van back to the home pitch.</dd><dt>Choppy</dt><dd>The game first lowers resolution and turns off shadows, then slows the mirror refresh; if it is still choppy, the camera shows only in reverse. Add ?mirror=0 to the address to turn live mirrors off.</dd></dl>') + tt('<p class="note" id="privLine">匿名统计跟主游戏同一个开关：在<a href="../">主游戏</a>的盾牌按钮「隐私与统计」里关掉，这里也不再发送（#208）。</p>', '<p class="note" id="privLine">Anonymous stats follow the main game\'s switch: turn them off under the shield button "Privacy &amp; stats" in the <a href="../">main game</a> and this page stops sending too (#208).</p>') + this.verLine();   // 「怎么玩」末尾印版本原文（#187）：main b8943f5 上这一行丢了、冒烟在这一项失败，v0.9 补回
      this.open('help', h); $('xClose').onclick = () => this.close();
    },
    /* —— 路书：一本画册。日记是手写的，照片是到一处盖章时自动拍的 —— */
    openBook(tab) { this.dot(false);
      const was = this.bookShown, old0 = G.Book && G.Book.shot(); const S = G.S, mpBook = !!(G.MP && G.MP.hasBook()); if (tab != null) this.bookTab = tab; if (this.bookTab === 7 && !mpBook) this.bookTab = 0; const T = this.bookTab, old = this.modal === 'book' && this.bookShown === T ? $('bookBody') : null, top = old ? old.scrollTop : 0; this.bookShown = T; const names = [tt('画册', 'Album'), tt('来访', 'Visitors'), tt('贴纸与印章', 'Stickers & stamps'), tt('技能卡', 'Skill cards'), tt('车型', 'Models'), tt('卡片', 'Card'), tt('说明', 'About')];
      if (mpBook) names.push(tt('好友来访', 'Friend visits'));   // #236：好友入口开着、或本机有好友来访收据时才有这一页
      let h = tt('<div class="head"><h2>路书</h2><button class="x" id="xClose" aria-label="关闭">×</button></div><div class="tabs">', '<div class="head"><h2>Logbook</h2><button class="x" id="xClose" aria-label="Close">×</button></div><div class="tabs">') + names.map((n, i) => '<button data-tab="' + i + '" class="' + (i === T ? 'on' : '') + '">' + n + '</button>').join('') + '</div><div class="scroll" id="bookBody">';
      if (T === 0) {
        const days = []; for (const n of S.diary) { let d = days.find(x => x.d === n.d); if (!d) days.push(d = { d: n.d, notes: [] }); d.notes.push(n); }
        if (!days.find(x => x.d === S.day)) days.push({ d: S.day, notes: [] });
        days.sort((a, b) => b.d - a.d);
        if (G.Away) h += G.Away.bookStrip();   // #208：这趟想看什么、这趟出门、纪念盒
        h += '<div class="diary">';
        for (const d of days.slice(0, 7)) {
          const st = Object.keys(S.stickers).filter(id => S.stickers[id] === d.d), ph = (S.photos || []).filter(p => p.d === d.d);
          h += tt('<div class="dpage"><div class="dhead"><span class="dnum">第 ', '<div class="dpage"><div class="dhead"><span class="dnum">Day ') + d.d + tt(' 天</span>', '</span>') + (d.d === S.day ? this.myVan(64) : '') + st.map(id => this.stk(id, (G.WISHES.find(w => w.id === id) || {}).t || tt('第一天', 'Day one'))).join('') + (ph.length ? '<button class="phhint" data-ph="' + d.d + '">' + tt('照片 ' + ph.length + ' 张 ↓', ph.length + (ph.length > 1 ? ' photos ↓' : ' photo ↓')) + '</button>' : '') + '</div>';
          if (!d.notes.length) h += tt('<p class="hand away">今天还什么都没写。不写也行。</p>', '<p class="hand away">Nothing written today yet. That is fine too.</p>');
          for (const n of d.notes) h += '<p class="hand ' + n.k + '">' + (n.k === 'stamp' ? tt('【', '[') + esc(n.p && n.p.id ? G.stampName(n.p.id) : n.x) + tt('】', '] ') : '') + esc(G.noteText(n)) + '</p>';
          if (ph.length) h += '<div class="photos" id="ph' + d.d + '">' + ph.map(p => '<div class="polaroid"><span class="ph"><img src="' + p.u + '" alt=""></span><span>' + esc((p.m ? G.say(p.m, p.p) : p.t) + (p.pet && G.Pets ? G.Pets.caption(p.pet) : '')) + '</span></div>').join('') + '</div>';
          h += '</div>';
        }
        h += tt('</div><p class="note">路书只记发生过的事，不排名，也不催你。累计开了 ', '</div><p class="note">The logbook only records what happened: no rankings, no nagging. So far you have driven ') + (S.stats.dist / 1000).toFixed(1) + tt(' 公里，来过 ', ' km and hosted ') + S.stats.guests + tt(' 位露营者，招手 ', ' campers, and waved ') + (S.stats.waves || 0) + tt(' 次（其中 ', ' times (') + S.stats.greets + tt(' 次有人回应）。</p>', ' answered).</p>');
      } else if (T === 1) {
        h += tt('<p>每一次来访都留一张收据：谁来过、停了多久、你有没有本人招手。没招手也一样收费。</p><div class="list">', '<p>Every visit leaves a receipt: who came, how long they stayed, and whether you waved in person. The fee is the same without a wave.</p><div class="list">');
        if (!S.receipts.length) h += tt('<p class="note">还没有人来过。回营地等一等。</p>', '<p class="note">Nobody has visited yet. Wait a little at camp.</p>');
        for (const r of S.receipts) h += '<div class="item"><h4>' + esc(G.nm(r.name)) + '<span class="tagline">' + G.pitchName(r.pitch) + tt(' · 第 ', ' · Day ') + r.day + tt(' 天</span></h4><p>停了 ', '</span></h4><p>Stayed ') + r.hours + tt(' 小时，', ' h, ') + (r.pitch === 'love' ? tt('爱心车位不收费，计入公益时长', 'the kindness pitch is free and counts as goodwill hours') : tt('留下 ', 'left ') + r.fee + tt(' 金', ' gold')) + tt('。', '. ') + (r.greeted ? tt('你本人招手迎接。', 'You waved them in yourself.') : tt('营地自己接待。', 'The camp hosted them.')) + (r.story ? '<br>' + esc(G.storyText(r.story)) : '') + '</p></div>';
        h += tt('</div><p class="note" style="margin-top:10px">爱心车位累计公益停靠 ', '</div><p class="note" style="margin-top:10px">Goodwill parking at the kindness pitch so far: ') + (S.love / 60).toFixed(1) + tt(' 小时。满 12 小时营地门口添两个花坛，满 36 小时立一根旗杆。</p>', ' h. At 12 h the camp gate gets two flower beds; at 36 h, a flagpole.</p>');
      } else if (T === 2) {
        h += tt('<h3>贴纸</h3><p>做过的事会变成一枚贴纸。贴纸没有用处，只是留个念想。</p><div class="stkgrid">', '<h3>Stickers</h3><p>Things you have done turn into stickers. Stickers do nothing; they are just keepsakes.</p><div class="stkgrid">') + [{ id: 'day1', t: tt('第一天', 'Day one') }].concat(G.WISHES).map(w => { const d = S.stickers[w.id]; return '<div>' + this.stk(w.id, w.t + (d ? tt('（第 ', ' (day ') + d + tt(' 天）', ')') : tt('（还没有）', ' (not yet)')), !d) + '<small>' + esc(w.t) + '</small></div>'; }).join('') + '</div>' +
          tt('<h3>印章</h3><p>每到一处，印章亭会给路书盖一枚章，再拍一张照片贴进画册。</p><div class="grid">', '<h3>Stamps</h3><p>At each place, the stamp hut stamps your logbook and a photo goes into the album.</p><div class="grid">');
        for (const s of G.W.STAMPS) h += '<div class="stampc ' + (S.stamps[s.id] ? 'on' : '') + '">' + s.name + '<small>' + (S.stamps[s.id] ? tt('第 ', 'Day ') + S.stamps[s.id] + tt(' 天', '') : tt('还没去', 'Not visited')) + '</small></div>';
        h += '</div>';
      } else if (T === 3) {
        h += tt('<p>出门带 0 到 3 张技能卡。你和露营者同在营地时，两边的卡会碰出一件一起做的事，记进路书。卡只改变你们一起做什么，不改变谁赚得多。</p><div class="list">', '<p>Take 0 to 3 skill cards with you. When you and a camper are both at camp, your cards spark something to do together, and it goes in the logbook. Cards only change what you do together, never who earns more.</p><div class="list">');
        for (const id in G.CARDS) { const c = G.CARDS[id], own = S.cards[id], eq = S.equip.includes(id); h += '<div class="item ' + (eq ? 'owned' : '') + '"><h4>' + c.name + (own ? '' : tt('<span class="tagline">未学会</span>', '<span class="tagline">Not learned</span>')) + '</h4><p>' + (own ? c.about : tt('怎么学：', 'How to learn: ') + c.how) + '</p><div class="act">' + (own ? '<button class="sub" data-eq="' + id + '">' + (eq ? tt('卸下', 'Unequip') : tt('装上', 'Equip')) + '</button>' : '') + '</div></div>'; }
        h += '</div>';
      } else if (T === 4) {
        const n = Object.keys(S.dex).length; h += tt('<p>来过营地的车会变成一张车贴，共 24 款（3 种顶高 × 8 种车漆）。已经认得 ', '<p>Vans that visit the camp become van stickers: 24 in all (3 roof heights × 8 paints). You know ') + n + tt(' 款。</p><div class="grid">', ' so far.</p><div class="grid">');
        G.VAN.VARIANTS.forEach((v, vi) => G.PAINTS.forEach(p => { const k = vi + '-' + p.id, c = S.dex[k]; h += '<div class="cell ' + (c ? 'on' : 'off') + '">' + this.vanSvg(c ? p.c : '#d9c7a3', vi, 70) + (c ? tt(p.name + v.name, p.name + ' ' + v.name.toLowerCase()) + tt('<br>来过 ', '<br>Seen ') + c + tt(' 次', '×') : tt('还没见过', 'Not seen yet')) + '</div>'; }));
        h += '</div>';
      } else if (T === 5) {
        h += tt('<p>给车和营地拍一张，留作纪念。卡片只是纪念，不给奖励，也不带任何链接。</p><div class="row"><button class="go" id="mkCard">拍一张</button></div><img id="snap" alt="露营卡片"', '<p>Take a picture of the van and the camp as a keepsake. The card is only a keepsake: no reward, and no links attached.</p><div class="row"><button class="go" id="mkCard">Take a picture</button></div><img id="snap" alt="Camping card"') + (this.snapURL ? ' src="' + this.snapURL + '"' : ' style="display:none"') + '><p class="note" id="snapNote" style="' + (this.snapURL ? '' : 'display:none;') + tt('margin-top:8px">长按或右键图片可以保存。</p>', 'margin-top:8px">Long-press or right-click the image to save it.</p>');
      } else if (T === 7) {
        h += G.MP.bookPage();   // #236：好友来访收据
      } else {
        h += tt('<h3>这游戏怎么过日子</h3><p>没有主线。第一天有九步引导，教会开车、生火、招手、收罐和去补给站，可以跳过。之后便签上每天写三件「今天想做的事」，做不做都行，做了只在路书里留一枚贴纸。</p>', '<h3>How life goes in this game</h3><p>There is no main quest. Day one has a nine-step guide that teaches driving, lighting a fire, waving, collecting the jar and visiting the supply stop; you can skip it. After that the note lists three things for today, every day. They are all optional, and doing one only leaves a sticker in the logbook.</p>') +
          tt('<p>金币有三个来处：露营者留在铁皮罐里的停车费、每天回来时书页里夹的见面礼，还有捎露营者去景点的拼车费。金币只有一个去处：给车添装备、加油。引导、印章、贴纸都不给金币。</p>', '<p>Gold comes from three places: parking fees campers leave in the tin jar, the welcome gift tucked in the pages each day you return, and carpool fares for driving campers to a sight. Gold goes to one place only: upgrades and fuel for the van. The guide, stamps and stickers give no gold.</p>') +
          tt('<h3>搭车与拼车</h3><p>露营者有时会开车去镜湖或旧镇转转。步行时朝开着的观光车按 F 招手，它会靠边打双闪等你；走到副驾门边按 E 坐上去，V 换副驾视角。到了可以下车走走，走之前它会按喇叭；没赶上也没关系，走远了随时按 R 搭便车回到自己的车门边。搭车不花钱。</p><p>有时露营者会走到路边举手，想搭你的车。把车停到 TA 身边 9 米内停稳，就算答应；开走就是婉拒，没有任何损失。送到景点停稳后，车费直接进金币：8 金起步，每 10 米加 1 金，单程最多 30 金；回程再捎一次再付一次。</p>', '<h3>Hitching and carpooling</h3><p>Campers sometimes drive out to Mirror Lake or Old Town for a look. On foot, press F to wave at a touring van on the move: it pulls over with its hazard lights on and waits. Walk to the passenger door and press E to ride along; V switches to the passenger view. You can get out and stroll at the stop, and the van honks before it leaves. If you miss it, press R any time you are far from your van to hitch a ride back to its door. Riding along is free.</p><p>Sometimes a camper walks to the roadside and raises a hand for a lift in your van. Stop within 9 m of them to say yes; drive on to decline, at no cost. Once you stop at the sight the fare goes straight into your gold: 8 gold to start, plus 1 per 10 m, at most 30 one way. Bring them back as well and they pay again.</p>') +
          tt('<h3>人车比例</h3><dl class="kv"><dt>人</dt><dd>高 1.4 米，头 0.56 米，约 2.5 头身的方块 Q 版。</dd><dt>车</dt><dd>长 5.6 × 宽 2.1 × 高 2.5 / 2.8 / 3.05 米，轴距 3.4 米，轮径 0.76 米。</dd><dt>关系</dt><dd>人高 : 车长 = 1 : 4，人高 : 车高 ≈ 1 : 2。</dd></dl>', '<h3>Scale of person and van</h3><dl class="kv"><dt>Person</dt><dd>1.4 m tall with a 0.56 m head: a blocky chibi figure about 2.5 heads tall.</dd><dt>Van</dt><dd>5.6 long × 2.1 wide × 2.5 / 2.8 / 3.05 m high, 3.4 m wheelbase, 0.76 m wheels.</dd><dt>Ratio</dt><dd>Person height : van length = 1 : 4, person height : van height ≈ 1 : 2.</dd></dl>') +
          tt('<h3>来自 camp-empire 讨论的做法</h3><p>开局 1000 金、侧边帐 800 金、停靠费 10 金/小时、单次 12 小时封顶、待收取上限 1300 金、7 日连登梯度、爱心车位只计公益时长、邀请与收据取代贴条和没收、技能卡规则表、放心离开和期待再见的回访。</p>', '<h3>Ideas taken from the camp-empire discussions</h3><p>1000 starting gold, an 800-gold side awning, a parking fee of 10 gold/hour capped at 12 hours per stay, a 1300-gold cap on uncollected fees, a 7-day return ladder, a kindness pitch that only counts goodwill hours, invitations and receipts instead of tickets and confiscation, a skill-card rule table, and return visits built on leaving at ease and looking forward to coming back.</p>') +
          tt('<h3>还没做的</h3><p>真人好友代客停靠还在内测（拿到邀请链接的人才看得到「好友」）；天气与「雨天搭帐」、更远的山路。你不在的时候房车自己出门已经有了第一步（一趟去一两处，带回一样纪念品和一张明信片，见路书「画册」页最上面）；出门时自己遇到更多事、带回更长的见闻还没做。</p><p class="note">所有数值都是提案值，等试玩后再定。山谷里 1 小时等于现实 20 秒；打开面板时时间会停。</p>', '<h3>Not built yet</h3><p>Real friends parking as guests is in closed testing (only people with an invite link see “Friends”); weather and the “Rain shelter” card, and mountain roads farther out. The van going out by itself while you are away has its first step (one or two stops per trip, one keepsake and one postcard brought back; see the top of the logbook’s Album page); meeting more along the way and bringing back longer stories is not built yet.</p><p class="note">All numbers are proposals, to be settled after playtests. One hour in the valley is 20 real seconds; time stops while a panel is open.</p>') + this.verLine();
      }
      h += '</div>';
      this.open('book', h); $('xClose').onclick = () => this.close(); if (top) $('bookBody').scrollTop = top; if (T === 7) G.MP.watchBook();
      const on = document.querySelector('#sheet .tabs .on'); if (on) on.parentNode.scrollLeft = Math.max(0, on.offsetLeft - on.parentNode.offsetLeft - 24);   // 手机上标签栏横向滚动，当前页签要露出来
      document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => this.openBook(+b.dataset.tab));
      if (old0 && was !== T) G.Book.turn(old0, T > was);   // 换页签：真的翻一页（只画动作，内容已经在下面）
      document.querySelectorAll('[data-ph]').forEach(b => b.onclick = () => { const el = $('ph' + b.dataset.ph), box = $('bookBody'); if (el && box) { box.scrollTop += el.getBoundingClientRect().top - box.getBoundingClientRect().top - 12; G.A.play('tick'); } });   // #187：照片在日记下面，点一下翻过去
      document.querySelectorAll('[data-eq]').forEach(b => b.onclick = () => { const id = b.dataset.eq, i = S.equip.indexOf(id); if (i >= 0) S.equip.splice(i, 1); else if (S.equip.length < 3) S.equip.push(id); else this.toast(tt('最多带 3 张。先卸下一张。', 'You can carry 3 at most. Unequip one first.')); G.A.play('pop'); this.openBook(3); });
      if (T === 0 && G.Away) G.Away.bindBook();
      const mk = $('mkCard'); if (mk) mk.onclick = () => { mk.disabled = true; G.snapReq = (cv) => { this.makeCard(cv); mk.disabled = false; }; };
    },
    // 把 logo 画到画布上（露营卡片用）：加载画面用的就是这张图，这时早已读好；h 是高度
    logoOn(x, left, top, h) { const b = this.lgIm; if (b && b.complete && b.naturalWidth) x.drawImage(b, left, top, h * b.naturalWidth / b.naturalHeight, h); },
    makeCard(src) {
      const S = G.S, c = document.createElement('canvas'); c.width = 720; c.height = 960; const x = c.getContext('2d');
      x.fillStyle = '#fbf2e0'; x.fillRect(0, 0, 720, 960);
      const sw = src.width, sh = src.height, ar = 680 / 520; let cw = sw, chh = sw / ar; if (chh > sh) { chh = sh; cw = sh * ar; }
      x.drawImage(src, (sw - cw) / 2, (sh - chh) / 2, cw, chh, 20, 20, 680, 520);
      x.strokeStyle = '#2a2530'; x.lineWidth = 4; x.strokeRect(20, 20, 680, 520); x.strokeRect(8, 8, 704, 944);
      const css = getComputedStyle(document.documentElement), disp = css.getPropertyValue('--display').trim() || 'serif', body = css.getPropertyValue('--body').trim() || 'sans-serif';
      this.logoOn(x, 30, 548, 78); x.fillStyle = '#2a2530'; x.font = '30px ' + disp; x.textAlign = 'right'; x.fillText(tt('露营卡片', 'Camping Card'), 684, 606); x.textAlign = 'left';
      const d = new Date(); x.font = '20px ' + body; x.fillStyle = '#5b5262';
      x.fillText(tt(d.getFullYear() + ' 年 ' + (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日　山谷第 ' + S.day + ' 天　', d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) + '  ·  Valley day ' + S.day + '  ·  ') + G.Env.label(S.clock), 36, 650);
      x.fillStyle = '#3f8f8b'; x.font = 'bold 22px ' + body; x.fillText(G.vanName({ paint: S.paint, variant: S.variant }) + tt('　已装 ', '  ·  ') + Object.keys(S.up).length + tt(' 件装备', ' upgrades fitted'), 36, 700);
      const rows = [[tt('行驶', 'Driven'), (S.stats.dist / 1000).toFixed(1) + tt(' 公里', ' km')], [tt('接待露营者', 'Campers hosted'), S.stats.guests + tt(' 位', '')], [tt('本人招手', 'Waved in person'), S.stats.greets + tt(' 次', '×')], [tt('印章', 'Stamps'), Object.keys(S.stamps).length + ' / ' + G.W.STAMPS.length], [tt('车型图鉴', 'Van guide'), Object.keys(S.dex).length + ' / 24'], [tt('公益停靠', 'Goodwill parking'), (S.love / 60).toFixed(1) + tt(' 小时', ' h')]];
      rows.forEach((r, i) => { const cx = 36 + (i % 3) * 222, cy = 760 + (i / 3 | 0) * 84; x.fillStyle = '#5b5262'; x.font = '17px ' + body; x.fillText(r[0], cx, cy); x.fillStyle = '#2a2530'; x.font = '30px ' + disp; x.fillText(r[1], cx, cy + 36); });
      x.fillStyle = '#e5713a'; x.font = '18px ' + body; x.fillText(tt('出门多远，都有地方回来。', 'However far you go, there is a place to come back to.'), 36, 928);
      const img = $('snap'); if (img) { try { img.src = this.snapURL = c.toDataURL('image/jpeg', 0.9); img.style.display = 'block'; $('snapNote').style.display = 'block'; G.ev('card'); G.A.play('stamp'); } catch (e) { this.toast(tt('这台设备暂时拍不了卡片。', 'This device cannot make the card right now.')); } }
    }
  };
})();
