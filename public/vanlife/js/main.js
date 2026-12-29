/* Vanilo · 主循环：输入、互动、场景里会动的东西、自适应画质 */
'use strict';
(function () {
  const $ = (id) => document.getElementById(id), M = G.M, clamp = G.clamp, lerp = G.lerp, rnd = Math.random;
  const inp = G.inp = { th: 0, st: 0, brake: false, run: false };
  const keys = {}, stick = { on: false, x: 0, y: 0, id: -1 };
  let fHeld = false, fTimer = 0, hiddenSim = 0, last = 0, time = 0, saveT = 6, comeBackSum = null, fpsEma = 16, frames = 0, woodCool = 0, showT = 0, showSide = 0, showMount = 0;
  let PIER_SEAT = null, fireAcc = 0;
  G.playing = false; G.snapReq = null;

  function boot() {
    const cv = $('stage');
    let ok = false; try { ok = G.R.init(cv); } catch (e) { ok = false; console.error(e); }
    if (!ok) { if (window.BOOT) window.BOOT.done(); const el = $('err'); el.style.display = 'flex'; el.textContent = tt('这台设备的浏览器不支持 WebGL2，画面开不起来。换一个新一点的浏览器再试试。', 'This device’s browser does not support WebGL2, so the game cannot draw. Please try a newer browser.'); return; }
    G.W.build(); G.W.buildDynamic(); G.buildModels(); G.Gar.build();
    const had = G.load() && G.S.started;
    if (!G.SANDBOX && G.Away) G.Away.send('vl_session_start');   // #252：每次打开页面一次
    if (G.Camp) G.Camp.boot();   // 挪过的桌子、树、灯杆先摆好，再放露营者和小动物
    G.Guests.init(); G.Birds.init();
    const S = G.S, hp = G.W.pitches[0];
    if (had && S.pos) G.Car.place(S.pos.x, S.pos.z, S.pos.yaw); else G.Car.place(hp.x, hp.z, hp.yaw);
    G.Cam.yaw = G.Car.yaw; if (G.Xmas) G.Xmas.apply();
    if (had) comeBackSum = G.comeBack();
    G.env = G.Env.compute(S.clock);
    G.UI.init(); G.Dash.init(); bindInput(cv);
    document.body.classList.add('pre'); G.UI.openStart(had); urlHooks();
    if (G.MP) G.MP.boot();   // #236 好友（多人在线 M1）：只有带 ?mp=1 / 邀请链接打开过的人才连接口；接口不可用时什么都不显示
    if (window.BOOT) window.BOOT.set(90);
    requestAnimationFrame(loop);
  }
  const awayToast = (sum) => { if (sum.arrivals > 0 || sum.gold > 0) G.UI.toast(tt('你离开的这 ', 'In the ') + Math.max(1, sum.realMin) + tt(' 分钟：来了 ', ' min you were away, ') + sum.arrivals + tt(' 位露营者，铁皮罐多了 ', ' campers came and the tin jar gained ') + sum.gold + tt(' 金。', ' gold.'), 'good'); };
  const takeOver = () => { if (G.Outing && G.Outing.on()) { G.Outing.touch(); G.Outing.take(); } };   // 玩家自己要去别处：TA 先停手
  G.begin = function () {
    G.A.init(); const S = G.S, first = !S.started; S.started = true; G.playing = true; document.body.classList.remove('pre'); G.UI.close(); G.Cam.snap = true; G.Cam.reset(); if (G.R.free && G.UI.pvan) { for (const k of ['paint', 'fixed', 'glass', 'tl', 'tr']) G.R.free(G.UI.pvan[k]); G.UI.pvan = null; }
    const scene = !!(G.Scene && G.Scene.status === 'loading');   // v0.10：场景链接正在摆（scene.js apply 调的 begin，或场景还没读完就点了「出发」）：金币由场景定，不发见面礼、不弹那条通知
    const gift = scene ? null : G.dailyGift();
    const rides = !scene && !!(G.Xmas && G.Xmas.start());   // 圣诞雪谷：直接骑在选中的坐骑上
    if (first) {
      G.note('moment', 'start', { paint: S.paint, variant: S.variant }); setTimeout(() => G.takePhoto('phFirst'), 1500);
      if (!scene) G.UI.toast(tt('欢迎来到暮色山谷。第一天的见面礼：', 'Welcome to Dusk Valley. Your day-one welcome gift: ') + (gift ? gift.gold : 30) + tt(' 金。', ' gold.'), 'good');
      // v0.10（#211）：触屏开场只留第一句；「视角」那句等第一次开出去再停下时说（viewTip）。键盘版不变
      (S.ui = S.ui || {}).viewTip = 1;
      if (!scene && !rides) setTimeout(() => G.UI.toast(kb(tt('按住 W 出发。拖动画面可以绕着车看，V 换到座舱视角。', 'Hold W to set off. Drag to look around the van; V switches to the cockpit view.'), tt('往上推左下角的摇杆出发。', 'Push the stick at the bottom left upward to set off.'))), 2600);   // v0.9（#203）：触屏上不教键盘
    } else if (G.Outing && G.Outing.on()) {   // #320：TA 还在外面，画面直接到 TA 那边，不翻画册、不让人选
      const sum = comeBackSum; comeBackSum = null; if (sum) awayToast(sum);
      if (gift) G.UI.toast(tf('今天的见面礼：{0} 金。', 'Today’s gift: {0} gold.', gift.gold), 'good');
    } else if (gift || (comeBackSum && comeBackSum.minutes > 3)) {
      // 回访：先拍一张“回来时的营地”，再翻开日历
      const sum = comeBackSum; comeBackSum = null; G.UI.openReturn(sum, gift, null);
      G.snapReq = (cv) => { try { G.UI.setMemoryPhoto(G.develop(cv, 560, 0.84)); } catch (e) { /* 拍不了就不放照片 */ } };
    }
    G.UI.dirty = true; G.save();
  };
  // v0.10（#211）：触屏新档第一次开出去再停下时，提示一次怎么看车、怎么换视角。viewTip：1 = 等开动，2 = 开动过、等停下；说完就删。老存档没有这个字段，不会补弹
  G.viewTipTick = function () {
    const ui = G.S.ui, C = G.Car; if (!ui || !ui.viewTip || G.Me.mode !== 'drive') return;
    if (ui.viewTip === 1) { if (Math.abs(C.v) > 2) ui.viewTip = 2; return; }
    if (Math.abs(C.v) > 0.3) return;
    delete ui.viewTip;
    if (G.touchUI()) G.UI.toast(tt('拖动画面可以绕着车看；点右上角的「?」，用「视角」换到座舱视角。', 'Drag to look around the van; tap “?” at the top right and use “View” to switch to the cockpit view.'));
  };
  G.goHome = function () {
    if (!G.playing) return; takeOver();
    // v0.12.2：拖车在路上时不能回家位（以前车先回家，十几秒后又被拽回路边拖走）
    if (G.Gar.busy()) { G.UI.toast(tt('拖车已经在路上了，等它把车送到修车厂。', 'The tow truck is on its way. Let it take the van to the garage first.')); return; }
    if (G.Me.sitAt) G.Me.stand();   // v0.12.2：正坐着喝茶 / 一起做事时先起身收尾，否则那一场演完会把你从驾驶座上拽下来
    const hp = G.W.pitches[0]; G.Car.place(hp.x, hp.z, hp.yaw); G.Car.tele = 8; G.Me.mode = 'drive'; G.Cam.off = 0; G.Cam.snap = true; G.Car.awningOpen = false; G.UI.toast(tt('回到家位了。', 'Back at the home pitch.')); G.A.play('pop');
    { const q = G.quest(); if (q && q.id === 'home') G.S.qp.home = true; }   // #187：引导正好在「回家位停好」这一步，被送回来也算
  };

  // 不在补给站门口按 B：把补给站标进导航，告诉玩家方向和距离（#142）
  G.navShop = function () {
    const W = G.W, P = G.Me.mode === 'drive' ? G.Car : G.Me, d = Math.round(Math.hypot(W.SHOP.x - P.x, W.SHOP.z - P.z));
    if (G.navTo && G.navTo.label === tt('补给站', 'Supply stop')) { G.setNav(null); G.UI.toast(tt('导航：已取消补给站', 'Nav: supply stop cancelled')); return; }
    G.setNav(W.SHOP, tt('补给站', 'Supply stop')); G.UI.toast(tt('补给站在旧镇，还有 ', 'The supply stop is in Old Town, ') + d + tt(' 米。已标在小地图和车机上，跟着橙色光柱开。到门口再按 B（手机点「进补给站」）。', ' m away. It is marked on the minimap and the dash screen; follow the orange beam. Press B at the door (tap “Enter supply” on a phone).'));
  };
  /* ---------- 给 agent 和试玩复现用的直达入口（#159 讨论中的提案，结论出来前随时可以改或撤）----------
     沙盒：地址栏带参数打开，例如 /vanlife/?auto=1&skip=1&goto=hill&time=6&view=first
       每次从新档开始，只写沙盒键，不碰正式存档；HUD 上有「沙盒」标记。auto=1 跳过开场面板。
       控制台：Vanilo.goto('lake') 直接到达 / Vanilo.time(6) / Vanilo.view('first') / Vanilo.skipGuide()
     正式存档：Vanilo.places() 和 Vanilo.state() 只读；Vanilo.goto('lake') 只把导航标到那儿，不传送；time 和 skipGuide 不生效。 */
  // #207 的云岭垭口、沙湾（#208 主设计师定：也进 G.PLACES）：停在离印章亭最近的那段新路上，车头顺着路
  const roadAt = (W, id, ri) => { const s = W.STAMPS.find(s => s.id === id), r = W.roads[ri]; let i = 0, d = 1e9; r.forEach((p, k) => { const e = Math.hypot(p[0] - s.x, p[1] - s.z); if (e < d) { d = e; i = k; } }); const a = r[Math.max(0, i - 1)], b = r[Math.min(r.length - 1, i + 1)]; return [r[i][0], r[i][1], Math.atan2(b[0] - a[0], b[1] - a[1])]; };
  G.PLACES = () => { const W = G.W, hp = W.pitches[0], st = (id) => W.STAMPS.find(s => s.id === id), pa = roadAt(W, 'pass', W.NR1), du = roadAt(W, 'dunes', W.NR1 + 2); return {
    home: { x: hp.x, z: hp.z, yaw: hp.yaw, name: tt('家位', 'Home pitch') }, shop: { x: 78, z: -65.5, yaw: Math.PI, name: tt('旧镇补给站', 'Old Town Supply') }, gate: { x: 0, z: -38, yaw: 0, name: tt('营地大门', 'Camp gate') },
    lake: { x: st('lake').x + 4, z: st('lake').z - 3, yaw: -1.9, name: tt('镜湖', 'Mirror Lake') }, hill: { x: W.HILL.x + 2, z: W.HILL.z + 2, yaw: Math.PI / 2, name: tt('日出坡', 'Sunrise Hill') },
    woods: { x: W.WOODS.x, z: W.WOODS.z - 4, yaw: 0, name: tt('松林空地', 'Pine Clearing') }, mill: { x: W.MILL.x - 5, z: W.MILL.z - 3, yaw: 0.6, name: tt('麦田风车', 'Wheatfield Windmill') }, ford: { x: W.FORD.x - 8, z: W.FORD.z - 13, yaw: 0.55, name: tt('浅滩', 'The Ford') },
    pass: { x: pa[0], z: pa[1], yaw: pa[2], name: tt('云岭垭口', 'Cloud Ridge Pass') }, dunes: { x: du[0], z: du[1], yaw: du[2], name: tt('沙湾', 'Sand Cove') },
    garage: { x: W.GAR.x + 11.5, z: W.GAR.z, yaw: -Math.PI / 2, name: tt('山口修车厂', 'Hillfoot Garage') }, garagein: { x: W.GAR.x + 3.5, z: W.GAR.z + 0.5, yaw: -Math.PI / 2, name: tt('修车厂车间里', 'Inside the garage'), foot: true },
    fire: { x: W.FIRE.x + 2.4, z: W.FIRE.z - 2.4, yaw: -0.8, name: tt('火塘', 'Fire pit'), foot: true }, jar: { x: W.JAR.x + 1.4, z: W.JAR.z, yaw: -1.57, name: tt('铁皮罐', 'Tin jar'), foot: true } }; };
  G.goto = function (id) {
    const p = G.PLACES()[id]; if (!p || !G.playing) return false; const C = G.Car, Me = G.Me;
    if (!G.SANDBOX) { G.setNav(p, p.name, 'p_' + id); return 'nav'; }
    takeOver(); Me.tr = null; Me.hopPose = null;
    if (p.foot) { if (Me.mode === 'drive') { const hp = G.W.pitches[0]; C.place(hp.x, hp.z, hp.yaw); } Me.mode = 'walk'; Me.sitAt = null; Me.x = p.x; Me.z = p.z; Me.yaw = p.yaw; Me.vel = 0; G.Cam.mode = 0; G.Cam.yaw = p.yaw; }
    else { Me.mode = 'drive'; Me.sitAt = null; C.place(p.x, p.z, p.yaw); C.tele = 8; C.awningOpen = false; G.Cam.off = 0; }
    G.Cam.snap = true; G.UI.dirty = true; return true;
  };
  /** 自己开过去 / 走过去（#299）：没给目的地就去导航指着的地方；正在走就停下 */
  G.autoGo = function (t) {
    takeOver(); const A = G.Auto; if (A.on && !t) { A.stop('stop'); return false; }
    t = t || G.navTo; if (A.on) A.stop('stop'); if (A.start(t)) return true;
    if (A.why === 'noroad') G.UI.toast(tt('没有路通到那儿。河对岸要先装涉水喉，自己从浅滩过去。', 'No road goes there. To cross the river, fit a snorkel and drive through the ford yourself.'));
    else if (A.why === 'fuel') G.UI.toast(tt('没油了，先叫道路救援。', 'Out of fuel. Call roadside help first.'));
    return false;
  };
  // agent 用的动作（#299）：正式存档里也能用。只替人按已经摆在屏幕上的键，不传送、不改数值、不跳过任何一步
  // id 的规矩：不带前缀先当地点（G.PLACES），没有这个地点才当便签上的事；「wish:fire」只当便签上的事。fire、ford 两边都有：go('fire') 去火塘，go('wish:fire') 去做「生一堆火」的下一步（缺柴时是柴）
  const dest = G.goDest = (id) => { id = String(id); const wid = id.replace(/^wish:/, ''), p = wid === id && G.PLACES()[id], w = !p && G.WISHES.find(x => x.id === wid); if (p) return [p, p.name, 'p_' + id]; if (!w) return null; const t = w.target && w.target(); return t ? [t, w.t, 'w_' + wid] : false; };
  const ready = () => G.playing && !G.UI.modal;
  window.Vanilo = {
    go: (id) => { if (!ready()) return { ok: false, why: G.playing ? 'panel_open' : 'not_started' }; const d = id == null ? null : dest(id); if (id != null && !d) return { ok: false, why: d === false ? 'no_place' : 'unknown' };
      if (d) G.setNav(d[0], d[1], d[2]); if (!G.navTo) return { ok: false, why: 'no_target' }; const ok = G.autoGo(G.navTo); return ok ? { ok } : { ok, why: G.Auto.why }; },
    stop: () => { const on = G.Auto.on; G.Auto.stop('stop'); return on; },
    actions: () => (ready() ? G.UI.prompts : []).map(p => ({ key: p.k, text: p.t })),
    act: (key) => { const p = ready() && G.UI.prompts.find(x => x.k === String(key).toUpperCase()); if (!p) return false; p.fn(); return true; },
    sandbox: G.SANDBOX,
    places: () => Object.entries(G.PLACES()).map(([id, p]) => id + tt('：', ': ') + p.name),
    goto: (id) => G.goto(id),
    time: (h) => { if (!G.SANDBOX) return false; G.S.clock = ((+h % 24) + 24) % 24; return G.Env.label(G.S.clock); },
    view: (v) => { G.Cam.mode = v === 'first' ? 1 : v === 'far' ? 2 : 0; G.Cam.snap = true; return G.Cam.names[G.Cam.mode]; },
    skipGuide: () => { if (!G.SANDBOX) return false; G.endGuide(true); return true; },
    // #178：让某个车位的露营者马上开车去观光（沙盒）；车位空着就先让一位停进来
    tour: (pitch, sight) => { if (!G.SANDBOX) return false; const e = G.Guests.list.find(e => e.p.id === pitch); if (!e) return false;
      if (e.st !== 'parked') { G.Guests.arrive(e); e.st = 'parked'; e.x = e.p.x; e.z = e.p.z; e.yaw = e.p.yaw; e.pop = 1; } return G.Guests.startTour(e, sight); },
    // #178 PR-B：让某个车位的露营者马上来问能不能搭你的车（沙盒；沙盒里他们不会自己来问，除非地址栏带 carpool=1）
    carpool: (pitch, sight) => { if (!G.SANDBOX) return false; const e = G.Guests.list.find(e => e.p.id === pitch); if (!e) return false;
      if (e.st !== 'parked') { G.Guests.arrive(e); e.st = 'parked'; e.x = e.p.x; e.z = e.p.z; e.yaw = e.p.yaw; e.pop = 1; } return !!G.Ride.ask(e, sight); },
    // #200：营地里每位露营者此刻在做什么（只读）；busy(秒)：沙盒里快进，量「在自家车旁静止超过 60 秒」的比例（不站桩口径：不超过 1/3）
    routines: () => G.Guests.list.filter(e => e.st === 'parked' && e.g).map(e => Object.assign({ pitch: e.p.id, name: G.nm(e.g.name) }, G.Routines.state(e) || { what: null })),
    busy: (sec) => { if (!G.SANDBOX) return false; const r = G.Routines.measure(+sec || 600); delete r.log; delete r.before; return r; },
    state: () => { const S = G.S, P = G.Me.mode === 'drive' ? G.Car : G.Me, q = G.quest(); return { sandbox: G.SANDBOX, playing: G.playing, mode: G.Me.mode, x: +P.x.toFixed(1), z: +P.z.toFixed(1), kmh: Math.round(Math.abs(G.Car.v) * 3.6), day: S.day, clock: +S.clock.toFixed(2), gold: S.gold, jar: S.pending, wood: S.wood, fuel: Math.round(S.fuel), guide: q ? q.t : null, wishes: (S.wish.list || []).map(id => (G.WISHES.find(w => w.id === id) || {}).t + (S.wish.done[id] ? ' ✓' : '')), wishIds: (S.wish.list || []).slice(), hints: (S.wish.list || []).map(id => { const w = G.WISHES.find(x => x.id === id); return !S.wish.done[id] && w && w.hint ? w.hint(S.today || {}) : ''; }), nav: G.navTo && G.navTo.label, auto: { on: G.Auto.on, left: G.Auto.on ? Math.round(G.Auto.left()) : 0, why: G.Auto.why }, actions: window.Vanilo.actions(), modal: G.UI.modal, rv: { fresh: Math.round(S.rv.fresh), grey: Math.round(S.rv.grey), batt: Math.round(S.rv.batt), plug: S.rv.plug } }; }
  };
  function urlHooks() {
    if (!G.SANDBOX) return; const q = new URLSearchParams(location.search);
    const chip = document.createElement('span'); chip.className = 'chip sand'; chip.id = 'cSand'; chip.title = tt('从带参数的链接打开：从新档开始，不读也不写你的正式存档', 'Opened from a link with parameters: starts from a new save and never reads or writes your real save'); chip.textContent = tt('沙盒 · 不动存档', 'Sandbox · save untouched'); document.getElementById('stats').appendChild(chip);
    if (q.get('auto') === '1' && !G.playing) G.begin();
    if (!G.playing) return;
    if (q.get('skip') === '1') G.endGuide(true); if (q.get('time') != null) window.Vanilo.time(q.get('time'));
    if (q.get('goto')) G.goto(q.get('goto')); if (q.get('view')) window.Vanilo.view(q.get('view'));
    if (G.Away) G.Away.urlHook(q);   // #208：&gone=3 假装离开 3 小时再回来（&away=1 / 0 指定分组）
  }
  /* ---------- 输入 ---------- */
  function bindInput(cv) {
    // v0.12.2：面板里焦点在按钮、勾选框、输入框上时，空格和方向键归它们自己用（以前被全局拦下，空格按不动按钮、恢复码框里光标移不了）
    const awning = () => { if (G.Me.mode === 'drive') G.Car.toggleAwning(); else G.UI.toast(tt('回车上再支帐子。', 'Get back in the van to open the awning.')); };   // 键盘 T 和触屏「帐子」同一条规则
    const uiKey = (e, k) => { const t = e.target; if (!G.UI.modal || !t || !t.closest || !t.closest('#sheet')) return false; return t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || (k === ' ' && t.tagName === 'BUTTON'); };
    window.addEventListener('keydown', (e) => {
      if (e.isComposing) return;   // 输入法选字时的空格、回车、Esc 归输入法
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; const onUI = uiKey(e, k); if (e.repeat && k !== 'Shift') { keys[k] = true; if (!onUI && [' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(k)) e.preventDefault(); return; }
      keys[k] = true; G.A.init(); G.UI.keyVis(k, true);
      if (!onUI && [' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(k)) e.preventDefault();
      const UI = G.UI;
      if (UI.wheel && ['Shift', 'Control', 'Alt', 'Meta'].includes(k)) return;   // 只按修饰键不关轮盘（Shift+Tab 反向选，Codex）
      if (UI.wheel && !UI.modal && (k === 'Tab' || k === 'Enter' || k === ' ')) { e.preventDefault(); UI.wheelKey(k, e.shiftKey); return; }
      if (UI.wheel) { const n = +k; if (n >= 1 && n <= G.EMOTES.length) G.Me.emote(G.EMOTES[n - 1].k); UI.closeWheel(); if (n >= 1 || k === 'Escape' || k === 'f') return; }
      if (keys.f && /^[1-9]$/.test(k) && +k <= G.EMOTES.length && !UI.modal && G.playing && G.Me.mode !== 'drive') { fHeld = false; clearTimeout(fTimer); G.Me.emote(G.EMOTES[+k - 1].k); UI.closeWheel(); return; }   // F+数字：直接做表情，松开 F 不再招手
      // #213：出发页焦点在页签、色块、滑杆上时，回车是按那个按钮，不是出发
      if (UI.modal) { if (k === 'Escape' && UI.modal !== 'start' && UI.modal !== 'return') UI.close(); else if (k === 'j' && UI.modal === 'book') UI.close(); else if (k === 'b' && UI.modal === 'shop') UI.close(); else if (k === 'Enter' && UI.modal === 'start' && !(document.activeElement && document.activeElement.closest('#sheet') && document.activeElement.closest('button:not(#goStart),input'))) G.begin(); else if (k === 'Enter' && UI.modal === 'return') { const f = document.activeElement; if (!(f && f.closest('#sheet') && f.closest('button:not(#goBack)'))) UI.close(); } else if (k === 'r' && UI.modal === 'stranded') { const b = document.getElementById('garHitch'); if (b) b.click(); } return; }
      if (!G.playing) return;
      if (G.Camp && G.Camp.on) { G.Camp.key(k); return; }
      if (G.Outing && G.Outing.key(k)) return;
      const driving = G.Me.mode === 'drive';
      if (k === ' ' && !driving) G.Me.jump();
      else if (k === 'e') { const p = UI.prompts.find(x => x.k === 'E'); if (p) p.fn(); }
      else if (k === 'b') { const p = UI.prompts.find(x => x.k === 'B'); if (p) p.fn(); else G.navShop(); }
      else if (k === 'n') G.cycleNav();
      else if (k === '/' || k === '?') UI.toggleKeys();
      else if (k === 'h') { if (driving) G.Car.horn(); else if (G.Me.mode === 'deer') G.Xmas.hoho(); }
      else if (k === 'f') { if (driving) G.Car.horn(); else { fHeld = true; clearTimeout(fTimer); fTimer = setTimeout(() => { if (fHeld) { fHeld = false; UI.openWheel(); } }, 380); } }   // 短按招手，长按表情轮（#158）
      else if (k === 'l') { if (G.Me.mode === 'deer') G.Xmas.cycleNose(); else G.Car.cycleLights(); }
      else if (k === 'u') { if (driving) G.Car.toggleSearch(); }
      else if (k === 't') awning();
      else if (k === 'v') G.Cam.cycle();
      else if (k === 'r') { const p = UI.prompts.find(x => x.k === 'R'); if (p) p.fn(); else if (driving) G.Dash.togglePip(); }   // 步行：R 搭便车回到车边（#178）
      else if (k === 'c') { G.Cam.reset(); G.Cam.yaw = G.Car.yaw; }
      else if (k === '1') { G.Cam.mode = 1; G.Cam.cycle(); } else if (k === '2') { G.Cam.mode = 0; G.Cam.cycle(); } else if (k === '3') { G.Cam.mode = 2; G.Cam.snap = true; UI.toast(kb(tt('视角：远眺（按 V 回到跟随）', 'View: far (press V for follow)'), tt('视角：远眺（点「视角」回到跟随）', 'View: far (tap “View” for follow)'))); }
      else if (k === 'j') UI.openBook();
      else if (k === 'k' && !driving) G.Car.fob();
      else if (k === 'k') { G.S.assist = !G.S.assist; UI.toast(G.S.assist ? tt('车道保持：开（松开方向时帮你沿着路走）', 'Lane keeping: on (follows the road when you let go of the steering)') : tt('车道保持：关', 'Lane keeping: off')); }
      else if (k === 'm') { G.A.setMute(!G.S.mute); UI.toast(G.S.mute ? tt('声音已关', 'Sound off') : tt('声音已开', 'Sound on')); }
    });
    window.addEventListener('keyup', (e) => { const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; keys[k] = false; G.UI.keyVis(k, false); if (k === 'f' && fHeld) { fHeld = false; clearTimeout(fTimer); if (G.playing && !G.UI.modal && G.Me.mode !== 'drive') G.Me.doWave(); } });
    window.addEventListener('blur', () => { for (const k in keys) { keys[k] = false; G.UI.keyVis(k, false); } });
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
    if (G.Camp) G.Camp.bind(cv);   // 布置营地：拿起、拖动、放下
    if (G.Poke) G.Poke.bind(cv);   // 点小动物、点东西
    // 触屏摇杆
    const st = $('stick'), knob = st.firstElementChild;
    const mv = (e) => { const r = st.getBoundingClientRect(); let x = (e.clientX - r.left - r.width / 2) / (r.width / 2), y = (e.clientY - r.top - r.height / 2) / (r.height / 2); const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } stick.x = x; stick.y = y; knob.style.transform = 'translate(' + x * 34 + 'px,' + y * 34 + 'px)'; };
    st.addEventListener('pointerdown', (e) => { if (stick.on) return; st.setPointerCapture(e.pointerId); stick.on = true; stick.id = e.pointerId; G.A.init(); mv(e); });
    st.addEventListener('pointermove', (e) => { if (stick.on && e.pointerId === stick.id) mv(e); });
    const su = (e) => { if (e.pointerId !== stick.id) return; stick.on = false; stick.id = -1; stick.x = stick.y = 0; knob.style.transform = ''; stick.free(); };
    st.addEventListener('pointerup', su); st.addEventListener('pointercancel', su);
    // 触屏按键一律按下就生效、各跟各的手指（G.press）：左手推着摇杆，右手照样能丢礼物、跳、按喇叭
    G.press($('tE'), () => { const p = G.UI.prompts[0]; if (p && !p.tf) p.fn(); });
    { let lp = 0, long = false; G.press($('tF'), () => { const md = G.Me.mode; long = false; if (md === 'drive') G.Car.horn(); else if (md === 'deer') G.Xmas.hoho(); else lp = setTimeout(() => { long = true; G.UI.openWheel(); }, 420); }, (ok) => { clearTimeout(lp); if (ok && !long && G.Me.mode !== 'drive' && G.Me.mode !== 'deer') G.Me.doWave(); }); }
    G.press($('tT'), () => { const md = G.Me.mode; if (md === 'deer') stick.up = true; else if (md === 'walk' || md === 'sit') G.Me.jump(); else awning(); }, () => { stick.up = false; });   // 骑着驯鹿：点一下跳，按住升空；下车后是「跳」
    // 加速 / 奔驰 / 奔跑：按住就快；推着摇杆轻点一下会锁住，腾出拇指按别的，再点一下或松开摇杆就解除
    { const tb = $('tB'); let was = false; const lock = (v) => { stick.lock = v; tb.classList.toggle('lk', v); }; stick.free = () => { if (stick.lock) { lock(false); stick.boost = false; } };
      G.press(tb, () => { was = !!stick.lock; stick.boost = true; }, (ok, ms) => { const keep = ok && !was && stick.on && ms < 260; lock(keep); stick.boost = keep; }); }
    // 切到后台：浏览器会停掉动画帧，营地时间也跟着停。回来时把这段时间补回放（Codex：否则切后台的停车费会丢）
    let hiddenAt = 0;
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { G.save(); hiddenAt = Date.now(); hiddenSim = 0; return; }
      last = 0; if (!hiddenAt) return;
      // v0.12.2：有存档、还停在开始页时切走再回来，这段时间也补上，并进「你不在的时候」那一页（以前被 G.save 更新的 lastSeen 吞掉）
      if (!G.playing) {
        const sec = (Date.now() - hiddenAt) / 1000; hiddenAt = 0; const a = comeBackSum; if (!a) return;
        if (G.Away) G.Away.resume(Date.now()); const b = G.catchUp(sec); for (const k of ['arrivals', 'gold', 'love', 'lost', 'minutes', 'realMin']) b[k] = (b[k] || 0) + (a[k] || 0);
        b.events = (a.events || []).concat(b.events || []); b.recent = (b.recent || []).concat((a.recent || []).filter(v => !(b.recent || []).some(w => w.pitch === v.pitch)));
        b.prevDay = a.prevDay; b.fireOut = a.fireOut || b.fireOut; comeBackSum = b; G.UI.dirty = true; G.save(); return;
      }
      const sec = (Date.now() - hiddenAt) / 1000 - hiddenSim, trip = G.Outing ? G.Outing.wake(hiddenAt, Date.now()) : null; hiddenAt = 0;   // #320：切走满 30 分钟和关掉页面一样，TA 会出门
      const sum = G.catchUp(sec); if (trip && (trip.k === 'back' || trip.k === 'mail') && !G.UI.modal) G.UI.openReturn(sum, null); else awayToast(sum);
      G.UI.dirty = true; G.save();
    });
    window.addEventListener('pagehide', () => G.save());
  }
  function readInput() {
    if (G.UI.modal || !G.playing || G.Cam.inside || (G.Camp && G.Camp.on)) { inp.th = inp.st = 0; inp.brake = false; inp.run = false; return; }
    let th = (keys.w || keys.ArrowUp ? 1 : 0) - (keys.s || keys.ArrowDown ? 1 : 0), st = (keys.a || keys.ArrowLeft ? 1 : 0) - (keys.d || keys.ArrowRight ? 1 : 0);
    if (stick.on) { const dz = (v) => Math.abs(v) < 0.18 ? 0 : (v - Math.sign(v) * 0.18) / 0.82; th = -dz(stick.y); st = -dz(stick.x); }
    const pk = G.Poke && G.Poke.steer(1 / 60, th, st); if (pk) { th = pk.th; st = pk.st; }   // 点了远处的东西：自己走过去
    inp.th = th; inp.st = st; inp.brake = !!keys[' '] || !!stick.up; inp.run = !!keys.Shift || !!stick.boost || !!(pk && pk.run);
  }

  /* ---------- 互动 ---------- */
  // 家位水电桩（#177）：一次只出一个 E，顺序：未接电 → 清水不满 → 灰水 > 0 → 已安顿；车不在家位停稳时只提示
  function hookPrompt() {
    const r = G.S.rv, C = G.Car, Me = G.Me;
    if (!(C.atHome && Math.abs(C.v) < 0.3)) { const t = tt('把车停回家位，就能接上水电', 'Park the van at the home pitch to hook up water and power'); return { k: 'E', t, s: tt('水电', 'Hookup'), fn: () => G.UI.toast(t) }; }
    if (!r.plug) return { k: 'E', t: tt('接上岸电', 'Plug in shore power'), s: tt('接电', 'Plug in'), fn: () => { G.rvPlug(); Me.ritual('plug'); } };
    if (r.fresh < G.RV.FRESH) return { k: 'E', t: tt('添满清水', 'Fill the fresh tank'), s: tt('添水', 'Fill'), fn: () => { G.rvFill(); Me.ritual('fill'); } };
    if (r.grey > 0) return { k: 'E', t: tt('倒灰水', 'Empty the grey tank'), s: tt('倒水', 'Empty'), fn: () => { G.rvDrain(); Me.ritual('drain'); } };
    return { k: 'E', t: tt('都好了', 'All set'), s: tt('都好了', 'All set'), fn: () => G.UI.toast(tt('都接好了，今晚住下。', 'All hooked up. Staying put tonight.'), 'story') };
  }
  G.hookPrompt = hookPrompt;
  function interactions(dt) {
    const S = G.S, W = G.W, C = G.Car, Me = G.Me, driving = Me.mode === 'drive', P = driving ? C : Me, list = [];
    woodCool -= dt;
    if (G.Xmas && G.Xmas.flying()) { G.Xmas.ridePrompts(list); G.UI.setPrompts(G.UI.modal || !G.playing ? [] : list); return; }   // 在天上：不捡柴、不盖章，只丢礼物
    // 柴火：开过去或走过去就捡
    const now = G.now();
    for (const w of W.woodSpots) {
      if (w.gone) { if (now > w.back) w.gone = false; continue; }
      if (Math.hypot(w.x - P.x, w.z - P.z) < (driving ? 2.5 : 1.8)) {
        if (S.wood >= G.woodCap()) { if (woodCool <= 0) { woodCool = 5; G.UI.toast(tt('柴火带满了（', 'Firewood is full (') + G.woodCap() + tt(' 捆）。', ' bundles). ') + (S.up.rack ? '' : tt('装了车顶架能多带。', 'A roof rack lets you carry more.'))); } continue; }
        w.gone = true; w.back = now + 9; S.wood++; G.ev('wood'); G.A.play('wood'); G.UI.dirty = true;
        const y = W.h(w.x, w.z) + 0.5; for (let k = 0; k < 10; k++) G.P.spawn({ x: w.x, y, z: w.z, vx: (rnd() - 0.5) * 3, vy: 1.5 + rnd() * 2, vz: (rnd() - 0.5) * 3, grav: 5, life: 0.8, s0: 0.14, s1: 0.04, col: [1, 0.85, 0.45], a: 1, add: true });
      }
    }
    // 印章亭：靠近就盖
    for (const s of W.STAMPS) if (Math.hypot(s.x - P.x, s.z - P.z) < (driving ? 4.6 : 2.8)) { if (!S.stamps[s.id]) G.stamp(s); else G.dawnCheck(s); }
    G.navTick(P, G.Me.mode === 'walk');
    if (G.isDawn() && !S.today.dawnhill && Math.hypot(W.HILL.x - P.x, W.HILL.z - P.z) < 13) G.ev('dawnhill');
    if (W.inTown(P.x, P.z) && Math.hypot(W.SHOP.x - P.x, W.SHOP.z - P.z) < 12) { G.ev('shop'); list.push({ k: 'B', t: tt('进补给站', 'Enter supply'), s: tt('进站', 'Shop'), fn: () => G.UI.openShop() }); }
    if (driving) {
      if (Math.abs(C.v) < 0.4) list.unshift({ k: 'E', t: tt('下车', 'Get out'), s: tt('下车', 'Out'), fn: () => Me.exitVan() });
      G.Gar.prompts(list, null);   // #191：没油停下时「叫道路救援」排第一
      if (S.up.search && (C.search || (G.env && G.env.night > 0.35))) list.push({ k: 'U', t: (C.search ? tt('关探照灯 · 电 ', 'Searchlight off · ') : tt('开探照灯 · 电 ', 'Searchlight on · ')) + Math.round(S.rv.batt) + '%', s: C.search ? tt('关探照灯', 'Beam off') : tt('探照灯', 'Beam'), fn: () => C.toggleSearch() });
      if (S.up.awning && Math.abs(C.v) < 0.3) list.push({ k: 'T', t: C.awningOpen ? tt('收起侧边帐', 'Fold the side awning') : tt('支开侧边帐', 'Open the side awning'), fn: () => C.toggleAwning() });
    } else if (Me.mode === 'deer') { G.Xmas.ridePrompts(list);   // 骑着驯鹿（xmas.js）
    } else if (Me.mode === 'ride') { G.Ride.ridePrompts(list);   // 坐在别人的副驾上（#178）
    } else if (Me.mode === 'sit') {
      list.push(Me.sitAt.guitar ? G.Guitar.standPrompt() : Me.sitAt.act ? { k: 'E', t: tt('先走了', 'Head off'), s: tt('先走', 'Go'), fn: () => Me.stand() } : { k: 'E', t: tt('起身', 'Stand up'), s: tt('起身', 'Up'), fn: () => Me.stand() });
      if (Me.sitAt === W.SEAT && G.fireLit()) { if (!S.today.sitfire) G.ev('sitfire'); if (G.isNight()) { G.ev('sit'); if (!S.cards.stars) G.grantCard('stars'); } }
      else if (Me.sitAt.pier) { if (!S.today.sitpier) G.ev('sitpier'); if (!S.today.duskpier && S.clock > 16.8 && S.clock < 19.7) G.ev('duskpier'); }
    } else {
      const cand = [];
      const dv = Math.hypot(C.x - Me.x, C.z - Me.z); if (dv < 3.4) cand.push([dv - 0.8, { k: 'E', t: tt('上车', 'Get in'), s: tt('上车', 'In'), fn: () => { Me.enterVan(); G.Cam.off = 0; } }]);
      // 中门：站在滑门外（车身本地 lx −1.45、lz −0.2）1.1 m 内，E 先开水电面板，排在「上车」前面
      { const c = Math.cos(C.yaw), s = Math.sin(C.yaw), dd = Math.hypot(C.x - 1.45 * c - 0.2 * s - Me.x, C.z + 1.45 * s - 0.2 * c - Me.z); if (dd < 1.1) cand.push([dd - 1, { k: 'E', t: tt('拉开中门进车里', 'Slide the door open and step in'), s: tt('中门', 'Door'), fn: () => G.rvEnter() }]); }
      const dk = Math.hypot(W.HOOK.x - Me.x, W.HOOK.z - Me.z); if (dk < 2.2) cand.push([dk - 2, hookPrompt()]);
      const df = Math.hypot(W.FIRE.x - Me.x, W.FIRE.z - Me.z);
      if (df < 4.2) { if (!G.fireLit()) cand.push([df - 1.5, { k: 'E', t: tt('生火（用 3 捆柴，现有 ', 'Light a fire (uses 3 bundles, you have ') + S.wood + tt('）', ')'), s: tt('生火', 'Light fire'), fn: () => G.lightFire() }]); else cand.push([df - 1.5, { k: 'E', t: tt('在火边坐下', 'Sit by the fire'), s: tt('坐下', 'Sit'), fn: () => Me.sit(W.SEAT) }]); }
      const dj = Math.hypot(W.JAR.x - Me.x, W.JAR.z - Me.z); if (dj < 2.8) cand.push([dj - 1, { k: 'E', t: S.pending > 0 ? tt('收取 ', 'Collect ') + S.pending + tt(' 金', ' gold') : tt('看看铁皮罐', 'Check the tin jar'), s: S.pending > 0 ? tt('收取', 'Collect') : tt('罐子', 'Jar'), fn: () => G.collect() }]);
      const dp = Math.hypot(W.PIER_END.x - Me.x, W.PIER_END.z - Me.z); if (dp < 2.2) cand.push([dp, { k: 'E', t: tt('在栈桥边朝西坐下', 'Sit on the pier facing west'), s: tt('坐下', 'Sit'), fn: () => Me.sit(PIER_SEAT || (PIER_SEAT = { x: W.PIER_END.x, z: W.PIER_END.z, yaw: W.PIER.rot, h: -0.28, pier: 1 })) }]);
      const dh = Math.hypot(W.HILL.x - 3.5 - Me.x, W.HILL.z - 1.5 - Me.z); if (dh < 2.6) cand.push([dh, { k: 'E', t: tt('在长椅上朝东坐下', 'Sit on the bench facing east'), s: tt('坐下', 'Sit'), fn: () => Me.sit({ x: W.HILL.x - 3.5, z: W.HILL.z - 1.5, yaw: 2.2, h: 0.47, hill: 1 }) }]);
      G.actPrompts(cand); if (G.Guitar) G.Guitar.prompts(cand); if (G.Pets) G.Pets.prompts(cand); if (G.Xmas) G.Xmas.prompts(cand); if (G.Camp) G.Camp.prompts(cand);   // #162 小动物：摸猫、扔树枝、松果
      G.Gar.prompts(list, cand); G.Ride.walkPrompts(cand, list);
      if (dv > 14) list.push({ k: 'K', t: tt('钥匙找车', 'Find van'), fn: () => C.fob() });
      cand.sort((a, b) => a[0] - b[0]); if (cand.length) list.unshift(cand[0][1]);
      let near = false; for (const e of G.Guests.list) if (e.st === 'parked' && e.cx != null && !e.friend && Math.hypot(e.cx - Me.x, e.cz - Me.z) < 16) near = true;   // #236：好友车主托管中，不提示招手
      const hl = G.Ride.hailTarget();
      if (hl && (hl.st === 'touring' || hl.st === 'returning')) list.push({ k: 'F', t: tt('招手搭车', 'Wave for a ride'), s: tt('搭车', 'Ride'), fn: () => Me.doWave() });
      else if (near) list.push({ k: 'F', t: tt('招手', 'Wave'), tf: 1, fn: () => Me.doWave() });   // tf：和触屏常驻的「招手」键是同一件事，手机上不再多摆一个（#228）
    }
    G.UI.setPrompts(G.UI.modal || !G.playing || Me.tr || G.Gar.busy() ? [] : G.Cam.inside ? list.filter(p => p.k === 'U' && C.search) : list);   // 上下车动作那半秒里不给按钮，免得连按
  }

  /* ---------- 场景里会动的东西 ---------- */
  function drawWorld(env, dt) {
    const R = G.R, W = G.W, D = W.dyn, S = G.S, night = env.night, P = G.Me.mode === 'drive' ? G.Car : G.Me;
    const glow = G.smooth(0.2, 0.7, night);
    R.draw(W.mesh, null, { emitMul: glow, snow: G.Xmas ? G.Xmas.snowK() : 0 });
    R.draw(W.waterMesh, M.trans(0, Math.sin(time * 0.8) * 0.025, 0), { pass: 'a', water: true, shadow: false, order: -1e9 });
    // 镜湖：平时是水（和河同一个起伏）；圣诞雪谷里冻成冰，不透明、不起浪，河照旧流（v0.13.3）
    const iced = W.iced();
    if (iced) R.draw(W.iceMesh, null, { shadow: false, snow: G.Xmas.snowK() }); else R.draw(W.lakeMesh, M.trans(0, Math.sin(time * 0.8) * 0.025, 0), { pass: 'a', water: true, shadow: false, order: -1e9 });
    // 风车：转子在塔身外、挂在帽子伸出来的风轴上；轴口朝 −z 并往上仰一点，叶片下端离塔身有余量；面对转子看是逆时针转，帆布在桨杆的后缘
    const WM = W.WINDMILL; R.draw(D.blades, M.chain(M.trans(WM.hub[0], WM.hub[1], WM.hub[2]), M.rotY(Math.PI), M.rotX(-WM.tilt), M.rotZ(time * 0.55 + Math.sin(time * 0.13) * 0.6)));
    W.updateTrees(dt); W.drawTrees();
    // 火塘
    const F = W.FIRE, lit = G.fireLit();
    R.draw(D.fireLogs, M.trans(F.x, F.y + 0.08, F.z));
    if (lit) {
      const fl = 0.85 + Math.sin(time * 17) * 0.08 + Math.sin(time * 29.3) * 0.07 + Math.sin(time * 43.7) * 0.04;
      R.draw(D.flame, M.chain(M.trans(F.x, F.y + 0.1, F.z), M.rotY(time * 1.3), M.scale(fl * 0.62, 0.45 + fl * 0.3, fl * 0.62)), { shadow: false });
      env.fire = [F.x, F.y + 0.9, F.z, (0.5 + night * 1.5) * fl];
      const near = Math.hypot(P.x - F.x, P.z - F.z) < 60, sp = G.P.spawn.bind(G.P);
      if (near) {
        // 火苗三层：芯（亮黄，矮）、身（橙）、梢（红，高而细），都往上收尖；软边圆片叠出火焰的形
        fireAcc += dt * 46; while (fireAcc >= 1) {
          fireAcc -= 1; const a = rnd() * 6.283, r0 = rnd() * rnd() * 0.42, layer = rnd();
          const col = layer < 0.3 ? [1, 0.93, 0.62] : layer < 0.75 ? [1, 0.6, 0.2] : [0.95, 0.3, 0.12];
          sp({ x: F.x + Math.cos(a) * r0, y: F.y + 0.22 + rnd() * 0.15, z: F.z + Math.sin(a) * r0, vx: -Math.cos(a) * r0 * 0.9, vy: (layer < 0.3 ? 1.2 : layer < 0.75 ? 1.9 : 2.6) + rnd() * 0.6, vz: -Math.sin(a) * r0 * 0.9, life: (layer < 0.3 ? 0.42 : 0.6) + rnd() * 0.25, s0: (layer < 0.3 ? 0.3 : 0.26) + rnd() * 0.1, s1: 0.04, col, a: layer < 0.3 ? 0.75 : 0.6, add: true, wob: 0.25 });
        }
        // 炭火：贴着柴的一团暖光，跟着火苗一起呼吸
        if (rnd() < dt * 12) sp({ x: F.x + (rnd() - 0.5) * 0.5, y: F.y + 0.2, z: F.z + (rnd() - 0.5) * 0.5, life: 0.5, s0: 0.55, s1: 0.75, col: [1, 0.42, 0.14], a: 0.28 * fl, add: true });
        // 火星：偶尔噼啪一下蹦出一小串，打着旋往上飘，飘高了才灭
        if (rnd() < dt * 7) sp({ x: F.x + (rnd() - 0.5) * 0.5, y: F.y + 0.8, z: F.z + (rnd() - 0.5) * 0.5, vx: (rnd() - 0.5) * 0.7, vy: 1.4 + rnd() * 1.6, vz: (rnd() - 0.5) * 0.7, life: 1.8 + rnd() * 1.6, s0: 0.055, s1: 0.012, col: [1, 0.72, 0.3], a: 1, add: true, wob: 1.1, drag: 0.25 });
        if (rnd() < dt * 0.7) for (let i = 0; i < 7; i++) sp({ x: F.x, y: F.y + 0.5, z: F.z, vx: (rnd() - 0.5) * 2.4, vy: 2 + rnd() * 2.4, vz: (rnd() - 0.5) * 2.4, grav: 2.2, life: 0.9 + rnd() * 0.9, s0: 0.05, s1: 0.01, col: [1, 0.8, 0.4], a: 1, add: true, wob: 0.6, drag: 0.6 });
        if (rnd() < dt * 4) sp({ x: F.x, y: F.y + 1.5, z: F.z, vx: 0.25, vy: 1.0, vz: 0.1, life: 3.4, s0: 0.3, s1: 1.5, col: [0.78, 0.76, 0.8], a: 0.12, wob: 0.35 });
      }
    }
    if (G.Outing) G.Outing.draw();   // #320：家位木牌上的便条
    // 柴火、印章亭光柱、任务光柱
    for (const w of W.woodSpots) { if (w.gone) continue; const d = Math.hypot(w.x - P.x, w.z - P.z); if (d > 70) continue; R.draw(D.wood, M.chain(M.trans(w.x, W.h(w.x, w.z) + 0.35 + Math.sin(time * 2.4 + w.x) * 0.1, w.z), M.rotY(time * 0.9 + w.z)), { emitAdd: 0.15 }); if (d < 40 && rnd() < dt * 1.5) G.P.spawn({ x: w.x + (rnd() - 0.5) * 0.6, y: W.h(w.x, w.z) + 0.6, z: w.z + (rnd() - 0.5) * 0.6, vy: 0.7, life: 1, s0: 0.07, s1: 0.02, col: [1, 0.9, 0.5], a: 0.9, add: true }); }
    const shot = !!G.snapReq;   // v0.10 打磨（#218）：拍照的这一帧不画光柱（明信片里有一道导航光柱竖在车前）
    for (const s of W.STAMPS) if (!shot && !S.stamps[s.id] && Math.hypot(s.x - P.x, s.z - P.z) < 90) R.draw(D.beacon, M.trans(s.x, W.h(s.x, s.z) + 2, s.z), { pass: 'add', tint: [1, 0.78, 0.45], alpha: 0.55 + Math.sin(time * 2) * 0.15 });
    const t = G.playing ? G.navTarget() : null;
    if (t && !shot && Math.hypot(t.x - P.x, t.z - P.z) > 7) R.draw(D.beacon, M.chain(M.trans(t.x, W.h(t.x, t.z), t.z), M.scale(1.5, 2.2, 1.5)), { pass: 'add', tint: [1, 0.5, 0.25], alpha: 0.6 + Math.sin(time * 3) * 0.2 });
    // 罐子里有钱：金币转起来
    if (S.pending > 0) R.draw(D.coin, M.chain(M.trans(W.JAR.x, W.h(W.JAR.x, W.JAR.z) + 2.0 + Math.sin(time * 3) * 0.08, W.JAR.z), M.rotY(time * 2.5)), { shadow: false });
    // 水电桩顶灯：接电后常亮；电缆从插座垂到地上再接到车尾右角
    { const H = W.HOOK, hy = W.h(H.x, H.z), on = S.rv.plug; R.draw(G.MD.unit, M.chain(M.trans(H.x, hy + 1.43, H.z), M.scale(0.2, 0.14, 0.2)), { tint: on ? [1, 0.86, 0.55] : [0.62, 0.6, 0.56], emitAdd: on ? 1 : 0, shadow: false });
      const C = G.Car; if (on && C.rs && C.rs.bodyM) { const a = [H.x - 0.19, hy + 1.04, H.z], b = M.tp(C.rs.bodyM, -0.98, 0.72, -2.55), mx = (a[0] + b[0]) / 2, mz = (a[2] + b[2]) / 2, m = [mx, W.h(mx, mz) + 0.05, mz];
        for (const q of [[a, m], [m, b]]) R.draw(G.MD.unit, M.seg(q[0], q[1], 0.045, 0.045), { tint: [0.2, 0.19, 0.22] }); } }
    // 公益时长换来的公共装饰
    if (S.love >= 720) R.draw(D.planters, M.trans(0, W.h(5, -18) - 0.25, 0));
    if (S.love >= 2160) { R.draw(D.flagPole, M.trans(0, W.h(-5.6, -24), 0)); R.draw(D.flag, M.chain(M.trans(-5.6, W.h(-5.6, -24) + 5.6, -24), M.rotY(Math.sin(time * 1.4) * 0.25))); }
    // 鸭子
    W.DUCKS.forEach((d, i) => { const a = time * 0.18 + i * 2.1, x = d[0] + Math.cos(a) * 3, z = d[1] + Math.sin(a) * 3; R.draw(D.duck, iced ? M.chain(M.trans(x, W.ICE, z), M.rotY(Math.atan2(-Math.sin(a), Math.cos(a))), M.rotZ(Math.sin(time * 5 + i) * 0.1)) : M.chain(M.trans(x, W.WATER - 0.05 + Math.sin(time * 2 + i) * 0.02, z), M.rotY(Math.atan2(-Math.sin(a), Math.cos(a))))); });   // 结冰时鸭子站在冰上，一摇一摆地走
    // 氛围粒子：夜里的萤火虫、白天的飞絮、湖面的碎光
    if (night > 0.5 && rnd() < dt * 9 * night) { const a = rnd() * 6.28, r = 4 + rnd() * 24, x = P.x + Math.cos(a) * r, z = P.z + Math.sin(a) * r; if (W.surface(x, z).type === 'grass') G.P.spawn({ x, y: W.h(x, z) + 0.4 + rnd() * 1.8, z, vy: 0.08, life: 3.5 + rnd() * 2.5, s0: 0.08, s1: 0.06, col: [0.85, 1, 0.45], a: 1, add: true, wob: 0.9 }); }
    if (night < 0.4 && rnd() < dt * 2.2) { const a = rnd() * 6.28, r = 5 + rnd() * 22; G.P.spawn({ x: P.x + Math.cos(a) * r, y: W.h(P.x, P.z) + 1 + rnd() * 4, z: P.z + Math.sin(a) * r, vx: 0.5, vy: 0.05, vz: 0.25, life: 6, s0: 0.05, s1: 0.05, col: [1, 1, 0.94], a: 0.75, wob: 0.6 }); }
    if (night < 0.6 && rnd() < dt * 7) { const x = P.x + (rnd() - 0.5) * 70, z = P.z + (rnd() - 0.5) * 70; if (W.WATER - W.h(x, z) > 0.2 && !W.onIce(x, z)) G.P.spawn({ x, y: W.WATER + 0.06, z, life: 0.9, s0: 0.05, s1: 0.22, col: [1, 0.97, 0.85], a: 0.8, add: true }); }
    // 太阳能营地：串灯下多几粒暖光
    if (S.up.solar && night > 0.5 && rnd() < dt * 3) { const b = W.bulbs[rnd() * W.bulbs.length | 0]; G.P.spawn({ x: b[0], y: b[1], z: b[2], life: 1.2, s0: 0.3, s1: 0.5, col: [1, 0.85, 0.5], a: 0.35, add: true }); }
  }

  function loop(ts) {
    requestAnimationFrame(loop);
    if (!last) last = ts; const raw = (ts - last) / 1000; last = ts; const dt = clamp(raw, 0.001, 0.05); time += dt;
    const S = G.S, C = G.Car, Me = G.Me;
    const live = G.playing && !G.UI.modal && !(G.Camp && G.Camp.on);   // 打开路书、补给站、画册时，山谷的时间停住
    if (live) { S.clock += dt / G.GAME_HOUR; if (S.clock >= 24) { S.clock -= 24; S.day++; } }
    if (G.playing && document.hidden) hiddenSim += dt;
    const env = G.env = G.Env.compute(S.clock); if (G.Xmas) G.Xmas.env(env);
    readInput(); if (G.Outing) G.Outing.step(dt, inp, live); if (G.Auto) G.Auto.tick(dt, inp, live && !G.Cam.inside);
    const driving = Me.mode === 'drive';
    // 高速时拆成小步，防止穿过细柱子
    { const act = driving && G.playing && !G.UI.modal && !G.Gar.busy(), n = Math.max(1, Math.ceil(Math.abs(C.v) * dt / 0.45)); for (let i = 0; i < n; i++) C.update(dt / n, inp, act); }
    // 速度线：越快越密，从车两侧往后掠过
    if (!driving && Me.sp > 6) { const f = Math.sin(Me.yaw), g = Math.cos(Me.yaw); if (Math.random() < dt * 14) { const side = (Math.random() - 0.5) * 2, ahead = 6 + Math.random() * 6, x = Me.x + f * ahead + g * side * (1.5 + Math.random() * 3), z = Me.z + g * ahead - f * side * (1.5 + Math.random() * 3); G.P.spawn({ x, y: Me.y + 0.3 + Math.random() * 1.8, z, vx: -f * 14, vz: -g * 14, life: 0.35, s0: 0.04, s1: 0.02, col: [1, 1, 0.96], a: 0.45, add: true }); } }
    if (driving && Math.abs(C.v) > 11) { const k = (Math.abs(C.v) - 11) / 10 + (C.boost || 0); const cp = G.Cam.pos, f = Math.sin(C.yaw), g = Math.cos(C.yaw);
      for (let i = 0, nn = Math.floor(k * 3 + Math.random()); i < nn; i++) { const side = (Math.random() - 0.5) * 2, up = Math.random() * 3.2, ahead = 14 + Math.random() * 10; const x = C.x + f * ahead + g * side * (3 + Math.random() * 5), z = C.z + g * ahead - f * side * (3 + Math.random() * 5);
        G.P.spawn({ x, y: C.rootY + 0.3 + up, z, vx: -f * C.v * 1.6, vy: 0, vz: -g * C.v * 1.6, life: 0.45, s0: 0.05, s1: 0.03, col: [1, 1, 0.96], a: 0.5 * Math.min(1, k), add: true }); } }
    if (G.playing) G.Gar.tick(dt, live);   // #191：拖车、师傅、淡出淡入
    if (!driving) Me.update(dt, inp);
    if (G.Outing) G.Outing.settle();
    // 水电（#177）：只有充电随时间走；接着电时车一动就自动拔线，不罚
    if (live) { G.rvTick(dt / G.GAME_HOUR); G.rvAutoLamp(); }
    if (G.playing) G.rvInsideTick(dt);   // 车厢里（#186）：开门后打开面板、洗澡做饭的几秒演出
    if (G.playing && S.rv.plug && !(G.Away && G.Away.shooting) && (Math.abs(C.v) > 0.5 || !C.atHome)) G.rvUnplug();
    if (live) { G.Guests.update(dt); G.Ride.tick(dt); G.Gar.collide(); if (G.Xmas) G.Xmas.collide(); if (!(G.Outing && G.Outing.on())) G.encounters(dt); G.actTick(dt); if (G.Guitar) G.Guitar.tick(dt); if (G.Pets) G.Pets.tick(dt); G.questTick(dt); G.viewTipTick(); if (G.Outing && G.Outing.on()) G.UI.setPrompts([]); else interactions(dt); } else G.UI.setPrompts([]);
    if (G.Xmas) G.Xmas.tick(dt, live);
    // 开着补给站、路书、说明时，山谷停住、压暗在后面：背景四帧重画一次，把时间留给面板（拍照那一帧照常画）
    const back = G.playing && !G.snapReq && !G.Cam.snap && (G.UI.modal === 'shop' || G.UI.modal === 'book' || G.UI.modal === 'help');
    if (back && ++backN % 4) { backT += dt; tail(raw, dt, env, driving); return; }
    const fdt = dt; { const d = Math.min(0.2, dt + backT); backT = 0; if (!back) backN = 0; draw3d(d, env, driving); }
    tail(raw, fdt, env, driving);
    if (window.BOOT && ++booted === 2) window.BOOT.done();   // 画过两帧（第一帧要编译着色器）才收起加载画面
  }
  let backN = 0, backT = 0, booted = 0;
  /** 站在 p 看车 v：哪些东西挡在中间。c = 按圆柱圈的（树、圣诞摆设）[x, z, 半径, 离地高度]，g = 整件算的来访车；没有返回 null。一件东西要么整件进来，要么不进来 */
  G.blockers = function (p, v) {
    const W = G.W, dx = v.x - p[0], dz = v.z - p[2], D = Math.hypot(dx, dz) || 1, c = [], X = G.Xmas;
    const hit = (x, z, r) => { const a = ((x - p[0]) * dx + (z - p[2]) * dz) / D, l = Math.abs((x - p[0]) * dz - (z - p[2]) * dx) / D; return a > -r && a < D - 1.2 && l < 3.6 * clamp(a / D, 0, 1) + r; };
    const add = (x, z, r) => { if (!hit(x, z, r)) return; let y = W.h(x, z); for (let k = 0; k < 4; k++) y = Math.max(y, W.h(x + Math.sin(k * 1.5708) * r, z + Math.cos(k * 1.5708) * r)); c.push([x, z, r, y + 0.12]); };
    for (const t of W.TREES) if (Math.abs(t.x - p[0]) < 24 && Math.abs(t.z - p[2]) < 24) add(t.x, t.z, t.r + 0.7);
    if (X && X.on) { add(X.TREE.x, X.TREE.z, 2.4); for (const q of [X.deer, X.sl, ...X.HERD, X.SLEIGH]) add(q.x, q.z, 1.5); for (const q of X.MEN) add(q.x, q.z, 0.8); }
    const g = G.Guests.list.filter(e => e.st !== 'empty' && hit(e.x, e.z, 3)), far = (q) => Math.hypot(q[0] - p[0], q[1] - p[2]);
    return c.length || g.length ? { c: c.sort((a, b) => far(a) - far(b)).slice(0, 8), g } : null;
  };
  function draw3d(dt, env, driving) {
    const C = G.Car, Me = G.Me;
    G.Dash.update(dt, driving && G.playing);
    G.P.update(dt);
    drawWorld(env, dt); C.doorTick(dt); G.Gar.draw(env); G.R.grp = 'me'; C.draw(env, Me.mode === 'drive'); Me.draw(env); G.R.grp = null; G.Guests.draw(env); G.R.grp = null; if (G.Pets) G.Pets.draw(env); if (G.Guitar) G.Guitar.draw(env); G.Birds.draw(dt, env); if (G.Xmas) G.Xmas.draw(env);
    let cam = G.Cam.update(dt); if (G.Camp && G.Camp.on) cam = G.Camp.view(dt); if (G.Marks) G.Marks.draw(dt, cam);
    if (G.Xmas) G.Xmas.treeCut(cam, dt);   // 圣诞树挡在镜头前时淡出
    G.Dash.rearPlan(driving && G.playing && !G.snapReq);
    if (G.snapReq) cam = G.photoCam();   // 拍卡片 / 画册照片：车 + 营地，机位做遮挡检测（drive.js G.photoCam，#167）
    else if (!G.playing) {
      // 开场展示：绕着车的前侧方
      // #213：出发页切到「尺寸」时，机位顺着同一条圆弧转到正侧面（车头朝右，和纸上的侧视图一致），不切镜头；减少动态效果时直接到位
      const want = G.UI.startSide && G.UI.startSide() ? 1 : 0, still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
      showSide = still ? want : showSide + (want - showSide) * (1 - Math.exp(-dt * 6));
      // 手机竖屏（#213）：面板是下面的抽屉，车放在上半屏——机位退远一点、朝车下方看，整辆车落在画面上部
      const wide = innerWidth > 760, tall = !wide && innerHeight > innerWidth * 1.2;
      const wantM = G.UI.startMount && G.UI.startMount() ? 1 : 0; showMount = still ? wantM : showMount + (wantM - showMount) * (1 - Math.exp(-dt * 5));
      const pv = C.rs && C.rs.pv, back = pv ? -pv.dL / 2 * showSide : 0, X = G.Xmas, m0 = X && X.on ? (X.sleigh() ? [(X.deer.x + X.sl.x) / 2, (X.deer.z + X.sl.z) / 2] : [X.deer.x, X.deer.z]) : [C.x, C.z];
      const cx = lerp(C.x + Math.sin(C.yaw) * back, m0[0], showMount), cz = lerp(C.z + Math.cos(C.yaw) * back, m0[1], showMount), cy = lerp(C.rootY, G.W.h(m0[0], m0[1]), showMount);   // 看着哪儿：车（尺寸页取预览车的正中），或选中的坐骑
      showT += dt * (1 - showSide); const a0 = C.yaw + 0.9 + Math.sin(showT * 0.25) * 0.5, a = a0 + G.angDiff(a0, C.yaw - Math.PI / 2) * showSide, r = lerp(tall ? 19 : 12, tall ? 13 : 8, showMount), px = cx + Math.sin(a) * r, pz = cz + Math.cos(a) * r;
      const rx = Math.cos(a), rz = -Math.sin(a), sh = wide ? lerp(-3.2, -2.1, showMount) : 0;
      cam = { pos: [px, Math.max(cy, G.W.h(px, pz)) + 4.2 - 2 * showSide - 1.4 * showMount, pz], target: [cx + rx * sh, cy + 1.3 - 0.2 * showSide - (tall ? lerp(3.6, 2.4, showMount) : 0), cz + rz * sh], fov: 0.8, near: 0.3, focus: [cx, cy, cz], shadowExt: 46 };
      // 尺寸页：镜头和车之间的树、别人的车整件淡出，留着轮廓
      if (showSide > 0.01) { const o = G.blockers(cam.pos, C); if (o) cam.cut = { k: clamp(showSide * 1.4 - 0.4, 0, 1), c: o.c, g: o.g }; }
    }
    if (G.Poke) G.Poke.tick(dt);
    if (G.Camp && G.Camp.on) G.Camp.mark();
    G.R.flush(cam, env, G.P, time);
    if (G.snapReq) { const cb = G.snapReq; G.snapReq = null; try { cb(G.R.canvas); } catch (e) { console.error(e); } }
  }
  function tail(raw, dt, env, driving) {
    const C = G.Car, Me = G.Me;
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
