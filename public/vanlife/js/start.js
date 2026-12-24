/* Vanilo · 出发页「营地车库」（#213，主设计师 2026-12-11 冻结的第 1 刀）
   左边（手机是下面的抽屉）一张路书纸：页签「选车｜车漆｜尺寸（仅预览）」，主按钮固定在纸的底部。
   - 选车、车漆照旧写 G.S（和以前一样存档）；
   - 尺寸页的车长、轴距只在 UI.gar.d 里，刷新就回到默认，不写存档、不改驾驶；车高松手吸附到最近一档 = 换「选车」。
   - 尺寸页的 3D 车跟着三根滑杆实时变（startVan → models.js G.previewVan），挡在镜头前的树、车、雪橇淡出（main.js cam.cut）。
   - 车只在尺寸页转到侧视（main.js 开场机位读 UI.startSide()），背景、镜头不重启。 */
'use strict';
(function () {
  const $ = (id) => document.getElementById(id), UI = G.UI, D = G.Dims;
  const TABS = [
    { id: 'car', zh: '选车', en: 'Van', ic: '<path d="M3 16V8.5Q3 6 5.5 6h9q1.6 0 2.5 1.3l2.7 3.9 1.2.5q1.1.5 1.1 1.7V16z"/><circle cx="7.5" cy="16.5" r="2"/><circle cx="17" cy="16.5" r="2"/>' },
    { id: 'paint', zh: '车漆', en: 'Paint', ic: '<path d="M12 3.5c3 4 6 7.2 6 10.4a6 6 0 0 1-12 0C6 10.7 9 7.5 12 3.5z"/><path d="M9.4 14.6a2.8 2.8 0 0 0 2.4 2.6"/>' },
    { id: 'dims', zh: '尺寸', en: 'Size', ic: '<rect x="2.5" y="8" width="19" height="8" rx="1.5"/><path d="M6 8v3.5M9.5 8v2.2M13 8v3.5M16.5 8v2.2M20 8v3.5"/>' },
    { id: 'map', zh: '地图', en: 'Map', ic: '<path d="M12 3l4.2 5.5h-2.4l3.7 5h-2.8l3.3 4.5H6l3.3-4.5H6.5l3.7-5H7.8z"/><path d="M12 18v3"/>' }
  ];
  // 地图包：默认「平日」。选中就生效，后面的场景当场换过去
  const PACKS = [
    { id: '', zh: '暮色山谷 · 平日', en: 'Dusk Valley · Everyday', dz: '原来的样子：麦田、湖和晚霞。', de: 'The valley as you know it: wheat, lake and sunsets.', sky: ['#f0c79a', '#a8c468', '#4d9066'] },
    { id: 'xmas', zh: '圣诞雪谷', en: 'Christmas Valley', dz: '下雪了。选好坐骑，点「出发」就骑着它在营地里奔驰、送礼物。房车停在旁边。', de: 'It is snowing. Pick your mount and Set off already riding it: race around camp and drop off gifts. The van is parked close by.', sky: ['#a9bdd6', '#f4f7fd', '#2f7a50'] }
  ];
  const packSvg = (p) => '<svg viewBox="0 0 74 46" width="74" height="46" aria-hidden="true"><rect width="74" height="46" rx="7" fill="' + p.sky[0] + '"/><path d="M0 30Q18 22 38 29T74 26V39a7 7 0 0 1-7 7H7a7 7 0 0 1-7-7z" fill="' + p.sky[1] + '"/><path d="M52 9l8 12h-4l7 10H41l7-10h-4z" fill="' + p.sky[2] + '"/>' + (p.id ? '<path d="M52 4l1.4 3 3.2.3-2.4 2.1.8 3.1-3-1.7-3 1.7.8-3.1-2.4-2.1 3.2-.3z" fill="#f6c945"/><g fill="#d2392f"><circle cx="48" cy="20" r="1.6"/><circle cx="56" cy="26" r="1.6"/><circle cx="47" cy="28" r="1.6"/></g><g fill="#fff"><circle cx="9" cy="9" r="1.6"/><circle cx="21" cy="15" r="1.3"/><circle cx="31" cy="7" r="1.6"/><circle cx="67" cy="12" r="1.4"/><circle cx="15" cy="22" r="1.2"/></g>' : '<circle cx="18" cy="14" r="5" fill="#fff3da"/>') + '</svg>';
  const SL = [
    { k: 'L', zh: '车长', en: 'Length' },
    { k: 'H', zh: '车高', en: 'Height' },
    { k: 'WB', zh: '轴距', en: 'Wheelbase' }
  ];
  const reduced = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const icon = (s) => '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round">' + s + '</svg>';

  Object.assign(UI, {
    gar: null,
    // 开场机位要不要转到侧视：只在尺寸页
    startSide() { return this.modal === 'start' && !!this.gar && this.gar.tab === 'dims'; },
    // 预览车：按 gar.d 现做，三个数没变就用上一辆；和当前车型一模一样时不用做
    startVan() {
      const g = this.gar; if (this.modal !== 'start' || !g || D.isDefault(g.d, G.S.variant)) return null;
      const d = g.d, p = this.pvan; if (p && p.L === d.L && p.H === d.H && p.WB === d.WB) return p;
      return (this.pvan = G.previewVan(d, p));
    },
    // 「地图」页签开着圣诞雪谷时，镜头去看选中的坐骑
    startMount() { return this.modal === 'start' && !!this.gar && this.gar.tab === 'map' && !!(G.Xmas && G.Xmas.on); },
    garState() {
      const S = G.S;
      if (!this.gar) this.gar = { tab: 'car', fold: false, act: '', d: D.defaults(S.variant) };
      return this.gar;
    },
    openStart(hasSave) {
      const g = this.garState(), S = G.S;
      const tabs = TABS.map((t, i) => '<button role="tab" id="gt-' + t.id + '" data-t="' + t.id + '" aria-controls="gp-' + t.id + '" aria-selected="' + (g.tab === t.id) + '" tabindex="' + (g.tab === t.id ? 0 : -1) + '" class="' + (g.tab === t.id ? 'on' : '') + '" style="--i:' + i + '">' + icon(t.ic) + '<span>' + tt(t.zh, t.en) + '</span>' + (t.id === 'dims' ? tt('<small>仅预览</small>', '<small>preview</small>') : t.id === 'map' && S.pack !== 'xmas' ? '<i class="gdot" aria-hidden="true"></i>' : '') + '</button>').join('');
      const car = '<div class="gcars" id="segVar">' + G.VAN.VARIANTS.map((v, i) => '<button data-i="' + i + '" aria-pressed="' + (S.variant === i) + '" class="gcar' + (S.variant === i ? ' on' : '') + '">' + this.vanSvg(G.PAINTS.find(p => p.id === S.paint).c, i, 74) + '<span><b>' + v.name + ' <span class="num">' + v.H + ' m</span></b><small>' + v.d + '</small></span><i class="tick" aria-hidden="true">✓</i></button>').join('') + '</div>';
      const paint = '<div class="gpaints" id="rowPaint">' + G.PAINTS.map(p => '<button class="gpaint' + (S.paint === p.id ? ' on' : '') + '" data-id="' + p.id + '" aria-pressed="' + (S.paint === p.id) + '">' + G.Shelf.brush(p) + '<em aria-hidden="true">✓</em><span>' + p.name + '</span></button>').join('') + '</div>';
      const map = '<div class="gcars" id="rowPack">' + PACKS.map(p => '<button data-id="' + p.id + '" aria-pressed="' + ((S.pack || '') === p.id) + '" class="gcar' + ((S.pack || '') === p.id ? ' on' : '') + '">' + packSvg(p) + '<span><b>' + tt(p.zh, p.en) + '</b><small>' + tt(p.dz, p.de) + '</small></span><i class="tick" aria-hidden="true">✓</i></button>').join('') + '</div>' +
        '<div class="gopts" id="gXmas"' + (S.pack === 'xmas' ? '' : ' hidden') + '><div class="gmount" role="radiogroup" aria-label="' + tt('坐骑', 'Mount') + '"><b>' + tt('坐骑', 'Mount') + '</b>' + [['sleigh', '驯鹿雪橇', 'Reindeer sleigh'], ['deer', '单骑驯鹿', 'Ride a reindeer']].map(o => '<label><input type="radio" name="gmount" value="' + o[0] + '"' + (G.Xmas.opt().mount === o[0] ? ' checked' : '') + '><span>' + tt(o[1], o[2]) + '</span></label>').join('') + '</div>' + [['suit', '圣诞老人装扮', 'Santa outfit'], ['art', '车身涂鸦和彩灯', 'Van doodles and lights'], ['music', '圣诞音乐', 'Christmas music']].map(o => '<label><input type="checkbox" data-k="' + o[0] + '"' + (G.Xmas.opt()[o[0]] ? ' checked' : '') + '><span>' + tt(o[1], o[2]) + '</span></label>').join('') + '</div>';
      const dims = '<div class="gblue" id="gBlue"></div>' +
        SL.map(s => '<label class="gsl" data-k="' + s.k + '"><span class="gl">' + tt(s.zh, s.en) + '</span><input type="range" id="gs' + s.k + '" min="' + D.R[s.k].min + '" max="' + D.R[s.k].max + '" step="' + D.R[s.k].step + '" aria-label="' + tt(s.zh, s.en) + '"><b class="num gv" id="gv' + s.k + '"></b></label>').join('') +
        '<p class="note gwhy" id="gWhy" aria-live="polite"></p>' +
        tt('<p class="note gpre">后面的房车会跟着变。车长和轴距只在这里看看，不存档；上路仍按标准车长 5.6 m。车高松手会落到最近的一档车型。</p>', '<p class="note gpre">The van behind changes as you drag. Length and wheelbase are a preview only and are not saved; on the road the van stays the standard 5.6 m. Height settles on the nearest model when you let go.</p>') +
        '<button class="txt" id="gReset">' + tt('恢复默认', 'Reset to default') + '</button>';
      const html = '<button class="gfold" id="gFold" aria-expanded="' + !g.fold + '" aria-label="' + tt('收起或展开面板', 'Collapse or expand the panel') + '"><i></i></button>' +
        tt('<h1>' + this.logo() + '</h1><p class="lead">开一辆自己的小房车，在暮色山谷里安一个家。有人来停车就招招手，出门多远都有地方回来。</p>', '<h1>' + this.logo() + '</h1><p class="lead">Drive a little camper of your own and make a home in Dusk Valley. Wave when someone parks; however far you go, there is a place to come back to.</p>') +
        '<div class="gtabs" role="tablist" aria-label="' + tt('选车页签', 'Van setup tabs') + '">' + tabs + '<i class="gmark" aria-hidden="true"></i></div>' +
        '<div class="gbody">' +
        '<section role="tabpanel" id="gp-car" aria-labelledby="gt-car"' + (g.tab === 'car' ? '' : ' hidden') + '>' + car + '</section>' +
        '<section role="tabpanel" id="gp-paint" aria-labelledby="gt-paint"' + (g.tab === 'paint' ? '' : ' hidden') + '>' + paint + '</section>' +
        '<section role="tabpanel" id="gp-dims" aria-labelledby="gt-dims"' + (g.tab === 'dims' ? '' : ' hidden') + '>' + dims + '</section>' +
        '<section role="tabpanel" id="gp-map" aria-labelledby="gt-map"' + (g.tab === 'map' ? '' : ' hidden') + '>' + map + '</section>' +
        '</div>' +
        '<div class="gfoot"><button class="go" id="goStart">' + (hasSave ? tt('翻开画册', 'Open the album') : tt('出发', 'Set off')) + '</button>' +
        '<div class="gsub">' + (hasSave ? tt('<button class="txt" id="goNew">重新开始</button>', '<button class="txt" id="goNew">Start over</button>') : '') + '<button class="txt" id="goLang">' + tt('English', '中文') + '</button></div>' + this.verLine() + '</div>';
      this.open('start', html, true); G.Shelf.mount($('sheet'));
      const sh = $('sheet'); sh.classList.add('garage'); sh.classList.toggle('fold', g.fold); sh.style.setProperty('--tab', TABS.findIndex(t => t.id === g.tab));
      this.bindStart(hasSave);
      this.drawDims();
    },
    bindStart(hasSave) {
      const g = this.gar, sh = $('sheet');
      sh.querySelectorAll('.gtabs [role=tab]').forEach(b => {
        b.onclick = () => this.startTab(b.dataset.t, true);
        b.onkeydown = (e) => {
          const i = TABS.findIndex(t => t.id === g.tab), n = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
          if (!n) return; e.preventDefault(); e.stopPropagation(); const t = TABS[(i + n + TABS.length) % TABS.length].id; this.startTab(t, true); $('gt-' + t).focus();
        };
      });
      sh.querySelectorAll('#segVar button').forEach(b => b.onclick = () => this.pickVariant(+b.dataset.i));
      sh.querySelectorAll('#rowPaint button').forEach(b => b.onclick = () => { G.S.paint = b.dataset.id; G.A.play('pop'); this.refreshPicks(); });
      sh.querySelectorAll('#rowPack button').forEach(b => b.onclick = () => this.pickPack(b.dataset.id));
      sh.querySelectorAll('#gXmas [type=radio]').forEach(b => b.onchange = () => { G.Xmas.setMount(b.value); G.A.play('pop'); });
      sh.querySelectorAll('#gXmas [type=checkbox]').forEach(b => b.onchange = () => { G.Xmas.opt()[b.dataset.k] = b.checked ? 1 : 0; G.Xmas.apply(); G.A.play('pop'); });
      for (const s of SL) {
        const el = $('gs' + s.k);
        el.oninput = () => { g.act = s.k; g.d = D.set(g.d, s.k, +el.value); this.drawDims(); };
        el.onchange = () => { if (s.k === 'H') this.pickVariant(D.nearest(g.d.H)); g.act = ''; this.drawDims(); };
        el.onkeydown = (e) => {
          const dir = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0;
          if (!dir) return; e.preventDefault(); e.stopPropagation(); g.act = s.k;
          if (s.k === 'H') { const v = G.S.variant + (e.shiftKey ? dir * 5 : dir); this.pickVariant(Math.max(0, Math.min(G.VAN.VARIANTS.length - 1, v))); }   // 车高只有三档：方向键直接换档
          else { g.d = D.nudge(g.d, s.k, dir, e.shiftKey); this.drawDims(); }
        };
        el.onblur = () => { if (g.act === s.k) { g.act = ''; this.drawDims(); } };
      }
      // 空格：main.js 在窗口上拦掉了空格的默认动作（开车用），这里替按钮补上
      sh.onkeydown = (e) => { if (e.key === ' ' && e.target.tagName === 'BUTTON' && sh.contains(e.target)) { e.preventDefault(); e.target.click(); } };
      $('gReset').onclick = () => { g.d = D.defaults(G.S.variant); g.act = ''; G.A.play('pop'); this.drawDims(); };
      $('gFold').onclick = () => { g.fold = !g.fold; sh.classList.toggle('fold', g.fold); $('gFold').setAttribute('aria-expanded', String(!g.fold)); };
      $('goLang').onclick = () => G.setLang(G.EN ? 'zh' : 'en');
      $('goStart').onclick = () => G.begin(); this.bindWipe();
    },
    startTab(t, sound) {
      const g = this.gar; if (!g || !TABS.some(x => x.id === t)) return;
      const sh = $('sheet'), was = g.tab; g.tab = t; g.fold = false; sh.classList.remove('fold');
      sh.style.setProperty('--tab', TABS.findIndex(x => x.id === t));
      sh.querySelectorAll('.gtabs [role=tab]').forEach(b => { const on = b.dataset.t === t; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; if (on && was !== t && !reduced()) { b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); } });
      for (const x of TABS) $('gp-' + x.id).hidden = x.id !== t;
      if (sound && was !== t) G.A.play('pop');
      this.drawDims();
    },
    // 激活 / 收起地图包：场景当场换，选择跟着存档走
    pickPack(id) {
      if ((G.S.pack || '') !== id) { G.Xmas.set(id === 'xmas'); G.A.play(id ? 'chime' : 'pop'); if (G.S.started) G.save(); }
      document.querySelectorAll('#rowPack button').forEach(b => { const on = b.dataset.id === id; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
      $('gXmas').hidden = id !== 'xmas'; const dot = document.querySelector('#gt-map .gdot'); if (dot) dot.hidden = id === 'xmas';
    },
    pickVariant(i) {
      const g = this.gar, S = G.S, ch = S.variant !== i; S.variant = i; g.d = D.set(g.d, 'H', G.VAN.VARIANTS[i].H);
      if (ch) G.A.play('pop'); this.refreshPicks(); this.drawDims();
    },
    // 换车型 / 车漆：只改这几块，不整页重画（焦点、页签和「重新开始」的确认状态都留着）
    refreshPicks() {
      const S = G.S, c = G.PAINTS.find(p => p.id === S.paint).c;
      document.querySelectorAll('#segVar button').forEach(b => { const i = +b.dataset.i, on = S.variant === i; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); const v = b.querySelector('svg'); if (v) v.outerHTML = this.vanSvg(c, i, 74); });
      document.querySelectorAll('#rowPaint button').forEach(b => { const on = S.paint === b.dataset.id; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
    },
    // 滑杆、读数、侧视图和「为什么停住」那一行，一次全部按 gar.d 重画，保证数值和标线一致
    drawDims() {
      const g = this.gar, box = $('gBlue'); if (!g || !box) return; const d = g.d;
      for (const s of SL) {
        const el = $('gs' + s.k), sp = D.span(d, s.k), o = D.R[s.k], pct = (x) => ((x - o.min) / (o.max - o.min) * 100).toFixed(1) + '%';
        el.value = d[s.k]; $('gv' + s.k).textContent = D.fmt(d[s.k]) + ' m';
        el.setAttribute('aria-valuetext', D.fmt(d[s.k]) + tt(' 米', ' m'));
        el.style.setProperty('--lo', pct(sp.min)); el.style.setProperty('--hi', pct(sp.max));
        el.closest('.gsl').classList.toggle('on', g.act === s.k);
      }
      const why = [];
      if (d.WB >= D.span(d, 'WB').max && D.span(d, 'WB').max < D.R.WB.max) why.push(tt('轴距停在 ' + D.fmt(d.WB) + ' m：轴距最多是车长减 1.9 m（车头 1.05 m + 车尾至少 0.85 m）。先把车拉长，轴距才能再加。', 'Wheelbase stops at ' + D.fmt(d.WB) + ' m: it can be at most the length minus 1.9 m (1.05 m nose + at least 0.85 m tail). Lengthen the van first.'));
      if (d.L <= D.span(d, 'L').min && D.span(d, 'L').min > D.R.L.min) why.push(tt('车长停在 ' + D.fmt(d.L) + ' m：再短车尾就盖不住后轮。先把轴距缩短。', 'Length stops at ' + D.fmt(d.L) + ' m: any shorter and the tail would not cover the rear wheels. Shorten the wheelbase first.'));
      if (D.geom(d).doorHit) why.push(tt('轴距这么短，后轮拱会碰到中门，只能看看。', 'With a wheelbase this short the rear wheel arch runs into the sliding door, so this is a look only.'));
      $('gWhy').textContent = why.join(' ');
      box.innerHTML = this.blueprint(d, g.act);
    },
    /* 侧视图（米 → 像素，车头朝右）。车身后段随车长变，前悬 / 驾驶舱 / 中门锚在车头；轮组和轮拱跟轴距走 */
    blueprint(d, act) {
      const K = 44, X0 = 4.6, Y0 = 3.7, gm = D.geom(d), brow = D.nearest(d.H) === 2;
      const X = (x) => ((x - gm.front + 3.4 + X0) * K).toFixed(1), Y = (y) => ((Y0 - y) * K).toFixed(1), W = 8.3 * K, Hh = 4.55 * K;
      const f = gm.front, r = gm.rear, H = gm.H, c = G.PAINTS.find(p => p.id === G.S.paint).c;
      const body = 'M' + X(r) + ' ' + Y(0.5) + 'V' + Y(H - 0.12) + 'Q' + X(r) + ' ' + Y(H) + ' ' + X(r + 0.12) + ' ' + Y(H) +
        (brow ? 'H' + X(f - 0.3) + 'Q' + X(f - 0.15) + ' ' + Y(H) + ' ' + X(f - 0.15) + ' ' + Y(H - 0.2) + 'V' + Y(2.42) + 'H' + X(f - 0.55) + 'L' + X(f - 0.2) + ' ' + Y(1.4)
          : 'H' + X(f - 1.05) + 'Q' + X(f - 0.85) + ' ' + Y(H) + ' ' + X(f - 0.7) + ' ' + Y(H - 0.25) + 'L' + X(f - 0.2) + ' ' + Y(1.4)) +
        'Q' + X(f) + ' ' + Y(1.3) + ' ' + X(f) + ' ' + Y(1.05) + 'V' + Y(0.5) + 'Z';
      const arch = (x) => '<path d="M' + X(x - gm.arch) + ' ' + Y(0.5) + 'A' + (gm.arch * K).toFixed(1) + ' ' + (gm.arch * K).toFixed(1) + ' 0 0 1 ' + X(x + gm.arch) + ' ' + Y(0.5) + 'Z" fill="#35313a"/>';
      const wheel = (x) => '<circle cx="' + X(x) + '" cy="' + Y(gm.R) + '" r="' + (gm.R * K).toFixed(1) + '" fill="#2e2b32"/><circle cx="' + X(x) + '" cy="' + Y(gm.R) + '" r="' + (gm.R * K * 0.42).toFixed(1) + '" fill="#c5c8cc"/>';
      // 车窗：驾驶舱侧窗锚在车头；生活区窗在中门和车尾之间按长度排
      let win = '<rect x="' + X(f - 1.7) + '" y="' + Y(Math.min(2.15, H - 0.25)) + '" width="' + (0.8 * K).toFixed(1) + '" height="' + ((Math.min(2.15, H - 0.25) - 1.45) * K).toFixed(1) + '" rx="3" fill="#cfeef2" stroke="#2a2530" stroke-width="1.5"/>';
      const ws = r + 0.35, we = gm.door0 - 0.25, n = Math.max(1, Math.floor((we - ws) / 1.25)), gap = (we - ws) / n;
      for (let i = 0; i < n; i++) win += '<rect x="' + X(ws + i * gap + (gap - 0.75) / 2) + '" y="' + Y(Math.min(2.15, H - 0.3)) + '" width="' + (0.75 * K).toFixed(1) + '" height="' + (0.5 * K).toFixed(1) + '" rx="3" fill="#cfeef2" stroke="#2a2530" stroke-width="1.5"/>';
      const door = '<rect x="' + X(gm.door0) + '" y="' + Y(2.22) + '" width="' + ((gm.door1 - gm.door0) * K).toFixed(1) + '" height="' + ((2.22 - 0.55) * K).toFixed(1) + '" rx="2" fill="none" stroke="#2a2530" stroke-width="1.4" stroke-dasharray="4 3"/>';
      const cls = (k) => 'dim' + (act === k ? ' on' : '');
      const tk = (x1, y1, x2, y2) => '<path d="M' + x1 + ' ' + y1 + 'L' + x2 + ' ' + y2 + '"/>';
      const lenY = H + 0.32, wbY = -0.32, hX = r - 0.35;
      const dimL = '<g class="' + cls('L') + '">' + tk(X(r), Y(lenY), X(f), Y(lenY)) + tk(X(r), Y(lenY - 0.15), X(r), Y(lenY + 0.15)) + tk(X(f), Y(lenY - 0.15), X(f), Y(lenY + 0.15)) +
        '<text x="' + X((r + f) / 2) + '" y="' + Y(lenY + 0.1) + '" text-anchor="middle">' + tt('车长 ', 'L ') + D.fmt(d.L) + ' m</text></g>';
      const dimH = '<g class="' + cls('H') + '">' + tk(X(hX), Y(0), X(hX), Y(H)) + tk(X(hX - 0.15), Y(H), X(hX + 0.15), Y(H)) + tk(X(hX - 0.15), Y(0), X(hX + 0.15), Y(0)) +
        '<text x="' + X(hX - 0.12) + '" y="' + Y(H / 2) + '" text-anchor="end">' + tt('车高', 'H') + '</text><text x="' + X(hX - 0.12) + '" y="' + Y(H / 2 - 0.36) + '" text-anchor="end">' + D.fmt(d.H) + ' m</text></g>';
      const dimWB = '<g class="' + cls('WB') + '">' + tk(X(gm.ra), Y(gm.R), X(gm.ra), Y(wbY - 0.12)) + tk(X(gm.fa), Y(gm.R), X(gm.fa), Y(wbY - 0.12)) + tk(X(gm.ra), Y(wbY), X(gm.fa), Y(wbY)) +
        '<text x="' + X((gm.ra + gm.fa) / 2) + '" y="' + Y(wbY - 0.42) + '" text-anchor="middle">' + tt('轴距 ', 'WB ') + D.fmt(d.WB) + ' m</text></g>';
      return '<svg viewBox="0 0 ' + W.toFixed(0) + ' ' + Hh.toFixed(0) + '" role="img" aria-label="' + tt('侧视尺寸图', 'Side view with dimensions') + '" data-l="' + d.L + '" data-h="' + d.H + '" data-wb="' + d.WB + '" data-fa="' + X(gm.fa) + '" data-ra="' + X(gm.ra) + '">' +
        '<path d="M0 ' + Y(0) + 'H' + W.toFixed(0) + '" stroke="#b98556" stroke-width="2"/>' +
        '<path d="' + body + '" fill="' + c + '" stroke="#2a2530" stroke-width="2" stroke-linejoin="round"/>' +
        '<rect x="' + X(r) + '" y="' + Y(1.05) + '" width="' + ((f - r) * K).toFixed(1) + '" height="4" fill="#ea7a3c"/>' + win + door +
        arch(gm.fa) + arch(gm.ra) + wheel(gm.fa) + wheel(gm.ra) +
        '<g class="dims">' + dimL + dimH + dimWB + '</g></svg>';
    }
  });
})();
