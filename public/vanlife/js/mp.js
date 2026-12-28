/* Vanilo · 好友（多人在线 M1 客户端，#236；设计规格 #231，接口见 docs/MULTIPLAYER_M1.md）
   - 身份：本机生成玩家 ID（vanilo.pid，32 位十六进制）和密钥；首次 hello 拿 12 位恢复码，存本机（vanilo.mp），好友面板里可查看、可凭它找回。
     玩家 ID 与匿名统计 ID（ce.analytics.aid）不同格式、不同键，任何请求都不带统计 ID。
   - 入口：内测期只有带 ?mp=1 或邀请链接 ?invite=<码> 打开过的人才会去连接口；首次连接失败时隐藏入口，临时故障保留上次同步状态，关闭服务或身份失效时收起，现有玩法不受影响。沙盒（?goto 等）一律不连。
   - 拉取：打开游戏一次；在营地里每 60 秒一次，开出营地后每 5 分钟一次；页面切回前台一次；做完一个动作一次。不做 10 秒轮询。429 时安静地等下一轮。
   - 好友来访：营主这边，来访停着时 3 号位（g3）停好友的车（game.js 的 G.Guests 按 slotHold / friendFor 处理），车尾挂三角旗，走近才出名字牌「托管中」。
     来客这边，拉取时服务端把途中的车当场叫回，收据按实际时长写；这里播一句很短的归来提示。
   - 收据：双方各一张、来访号相同，存本机 vanilo.mp.receipts（最多 50 张），路书「好友来访」页显示。 */
'use strict';
(function () {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const API = '../api/mp/';   // 与 away.js 的 ../api/ev 同一写法：/vanlife/ → /api/mp/
  const PID_KEY = 'vanilo.pid', KEY = 'vanilo.mp';
  const FAR_POLL_S = 300;   // v0.12.2：开车离开营地时也要报到（间隔要短于服务端的 10 分钟），否则人还在玩，车就被当成「离开了」派去好友营地
  const POLL_S = 60;   // 规格：在营地里每 60 秒拉一次
  const MAX_RECEIPTS = 50;
  const PENDING = 'vanilo.pendingInvite'; // 仅当前标签页，刷新、切换语言可继续。名片以服务器为准。
  const validCode = (code) => /^[0-9A-HJKMNP-TV-Z]{10}$/.test(code);
  const transient = r => !r.status || r.status >= 500 || r.status === 429;
  const turnedBack = rc => rc.arrive === null || rc.arrive >= rc.end;

  /* ---------- 程序生成的营地名（名片里只有编号 0–9999，不收任何文字） ---------- */
  const NA = [['松风', 'Pinewind'], ['青石', 'Bluestone'], ['晚霞', 'Afterglow'], ['白桦', 'Birch'], ['野菊', 'Wild Daisy'], ['山茶', 'Camellia'], ['云杉', 'Spruce'], ['麦浪', 'Wheatwave'], ['星河', 'Starstream'], ['芦花', 'Reedbloom'],
    ['竹影', 'Bamboo Shade'], ['枫林', 'Maple'], ['雾岭', 'Mistridge'], ['小溪', 'Brookside'], ['落日', 'Sundown'], ['春泥', 'Spring Mud'], ['鹿鸣', 'Deer Call'], ['苔石', 'Mossrock'], ['橡果', 'Acorn'], ['槐花', 'Locust Bloom'],
    ['银杏', 'Ginkgo'], ['柳岸', 'Willowbank'], ['晴川', 'Clear River'], ['晓月', 'Dawn Moon'], ['萤火', 'Firefly']];
  const NB = [['坡', 'Slope'], ['湾', 'Cove'], ['谷', 'Vale'], ['岗', 'Knoll'], ['坪', 'Flat'], ['洲', 'Isle'], ['滩', 'Shoal'], ['岭', 'Ridge'], ['涧', 'Gully'], ['沟', 'Hollow'],
    ['坳', 'Saddle'], ['塘', 'Pond'], ['峪', 'Glen'], ['原', 'Plain'], ['屿', 'Islet'], ['汀', 'Sandbar'], ['崖', 'Bluff'], ['林', 'Wood'], ['甸', 'Meadow'], ['口', 'Mouth']];
  const NC = [['营地', 'Camp'], ['小站', 'Stop'], ['草场', 'Pasture'], ['驿站', 'Post'], ['歇脚处', 'Rest'], ['营盘', 'Lodge'], ['小院', 'Yard'], ['露营地', 'Campground'], ['车坪', 'Pitch'], ['野营点', 'Outpost'],
    ['山居', 'Hut'], ['小栈', 'Inn'], ['火塘', 'Hearth'], ['帐篷地', 'Tentfield'], ['停车场', 'Park'], ['小屋', 'Cabin'], ['渡口', 'Ferry'], ['牧场', 'Ranch'], ['角落', 'Corner'], ['后院', 'Backyard']];
  const pick = (L, i) => tt(L[i][0], L[i][1]);
  /** 0–9999 → 营地名：25 × 20 × 20 = 10000 种，一一对应 */
  function campName(n) {
    n = Math.max(0, Math.min(9999, n | 0));
    const a = n % 25, b = Math.floor(n / 25) % 20, c = Math.floor(n / 500) % 20;
    const p = [pick(NA, a), pick(NB, b), pick(NC, c)]; return tt('{0}{1}{2}', '{0} {1} {2}').replace(/\{(\d)\}/g, (m, i) => p[i]);   // 先后和要不要空格由各语言的词表定
  }
  /** 三角旗上的字：营地名首字（英文取首字母） */
  const flagChar = (n) => pick(NA, Math.max(0, Math.min(9999, n | 0)) % 25).replace(/^(?:de la |de l’|des |del |du |d[aeo] )/, '').charAt(0).toUpperCase();   // 「de la Niebla」取 N

  /* ---------- 名片 ↔ 本地车型 / 车漆 ---------- */
  const variantOf = (model) => { const i = G.VAN.VARIANTS.findIndex(v => v.id === model); return i < 0 ? 1 : i; };
  const paintOf = (k) => (G.PAINTS[k] || G.PAINTS[0]).id;
  const myCard = () => { const S = G.S; return { name: st.name, model: G.VAN.VARIANTS[S.variant] ? G.VAN.VARIANTS[S.variant].id : 'high', paint: Math.max(0, G.PAINTS.findIndex(p => p.id === S.paint)) }; };
  const chOf = (c) => 1 + (c.name % 4);   // 好友的样子由营地名编号定，和 TA 来营地时站在车边的是同一个人
  // 好友的样子和车：人物、车贴、车型和车漆的名字
  const whoHtml = (c) => { const pic = G.charPic ? G.charPic(chOf(c)) : ''; return '<div class="mpwho">' + (pic ? '<img src="' + pic + '" alt="" width="60" height="78">' : '') + cardSvg(c, 92) + '<small>' + esc(G.vanName({ variant: variantOf(c.model), paint: paintOf(c.paint) })) + '</small></div>'; };
  const cardSvg = (c, w) => G.UI.vanSvg((G.PAINTS[c.paint] || G.PAINTS[0]).c, variantOf(c.model), w);

  const TREATS = ['tea', 'chairs', 'fire', 'none'];
  const TREAT_HOST = { tea: () => tt('留一壶茶', 'Leave a pot of tea'), chairs: () => tt('椅子摆到侧帐下', 'Set chairs under the awning'), fire: () => tt('火塘先生好', 'Light the fire pit first'), none: () => tt('什么都不准备', 'Nothing special') };
  // 来客那边看到的：「<营主> 给你留了一壶茶」
  const TREAT_GUEST = { tea: () => tt('给你留了一壶茶', 'left you a pot of tea'), chairs: () => tt('把椅子摆到了侧帐下', 'set chairs out under the awning'), fire: () => tt('先把火塘生好了', 'had the fire pit going'), none: () => tt('什么都没特意准备', 'kept it simple') };
  // 明信片：和服务端 functions/_mp/core.js 的 POSTCARDS 同一组 id、同一句中文
  const POSTCARDS = {
    tea1: ['茶还温着，我多坐了一会儿。', 'The tea was still warm, so I stayed a bit longer.'], tea2: ['你留的那壶茶，我喝到见底了。', 'I drank the pot of tea you left right to the bottom.'],
    chairs1: ['侧帐下的椅子刚好对着山。', 'The chairs under the awning faced the hills just right.'], chairs2: ['椅子摆好了，我在下面打了个盹。', 'The chairs were out, so I napped under the awning.'],
    fire1: ['火塘一直没灭，晚上很暖。', 'The fire pit kept going; the evening was warm.'], fire2: ['借你的火塘烤了个馒头。', 'I toasted a bun on your fire pit.'],
    none1: ['你的营地很安静，我很喜欢。', 'Your camp is quiet. I liked it.'], none2: ['在你这儿停了一阵，看了会儿云。', 'Parked at yours for a while and watched the clouds.'],
    short1: ['路上有点事，先回了，下次多待会儿。', 'Something came up, so I headed back. Longer next time.'], short2: ['只停了一小会儿，营地我记住了。', 'Only a short stop, but I will remember your camp.'],
    long1: ['一不留神待了大半天。', 'Before I knew it, I had stayed most of the day.'], long2: ['在你这儿看完了一整轮日头。', 'Watched the sun go all the way round at yours.']
  };
  const postcardText = (id) => { const p = POSTCARDS[id]; return p ? tt(p[0], p[1]) : ''; };
  const REASON = {
    done: () => tt('到点离开', 'left on schedule'), guest_back: () => tt('车主回来了，车提前回家', 'the owner came back, so the van went home early'),
    unfriend: () => tt('删了好友，车提前离开', 'unfriended, so the van left early'), block: () => tt('拉黑了，车提前离开', 'blocked, so the van left early'),
    not_allowed: () => tt('来客关了「允许我的车去好友营地」，车提前回家', 'the guest switched off visits, so the van went home early'), gone: () => tt('一方删除了在线数据，车提前离开', 'one side deleted their online data, so the van left early')
  };
  // 半路折返的收据：没到过营地，就不说「提前回家」
  const TURN = {
    guest_back: () => tt('车主回来了，车在半路掉头回家', 'the owner came back, so the van turned around on the way'),
    not_allowed: () => tt('来客关了「允许我的车去好友营地」，车在半路掉头回家', 'the guest switched off visits, so the van turned around on the way'),
    unfriend: () => tt('删了好友，车在半路掉头回家', 'unfriended, so the van turned around on the way'), block: () => tt('拉黑了，车在半路掉头回家', 'blocked, so the van turned around on the way'),
    gone: () => tt('一方删除了在线数据，车在半路掉头回家', 'one side deleted their online data, so the van turned around on the way')
  };
  const ERR = {
    slot_busy: () => tt('这阵子好友位有人了，改个时间再请。', 'Your friend pitch is taken for now. Try another time.'),
    guest_busy: () => tt('他的车正在别处，改个时间再请。', 'Their van is somewhere else right now. Try another time.'),
    not_allowed: () => tt('他还没打开「允许我的车去好友营地」。', 'They have not switched on “Let my van visit friends’ camps”.'),
    not_friends: () => tt('你们已经不是好友了。', 'You are no longer friends.'),
    pair_limit: () => tt('今天已经请过他两次了，明天再请。', 'You have invited them twice today. Try tomorrow.'),
    invite_limit: () => tt('最多同时有 3 条没用的邀请链接。先撤回一条。', 'At most 3 unused invite links at once. Withdraw one first.'),
    friend_limit: () => tt('好友满 30 个了。', 'The 30-friend limit is reached.'),
    invite_gone: () => tt('这个邀请已经用过、撤回或过期了。', 'This invite was already used, withdrawn or has expired.'),
    self: () => tt('这是你自己的邀请链接。', 'This is your own invite link.'),
    bad_code: () => tt('恢复码不对。12 位，字母和数字。', 'That recovery code is not right. It has 12 letters and digits.'),
    rate: () => tt('点得太快了，稍等一下再试。', 'Too fast. Wait a moment and try again.')
  };
  const errText = (r) => (r.body && ERR[r.body.error] ? ERR[r.body.error]() : tt('连不上好友服务，稍后再试。', 'Cannot reach the friends service. Try again later.'));

  /* ---------- 本机存储 ---------- */
  const hex = (n) => { const b = crypto.getRandomValues(new Uint8Array(n)); let s = ''; for (const x of b) s += x.toString(16).padStart(2, '0'); return s; };
  const blank = () => ({ secret: '', recovery: '', name: Math.floor(Math.random() * 10000), allow: false, since: 0, receipts: [], statV: 1 });   // statV：这份记录从 #252 起按收据记「看过」
  const stat = (ev) => { try { if (G.Away) G.Away.send(ev); } catch (e) { /* 统计失败不影响好友功能 */ } };   // 只有事件名，不带玩家 ID
  let pid = '', st = blank();
  function loadLocal() {
    try { pid = localStorage.getItem(PID_KEY) || ''; const raw = localStorage.getItem(KEY); if (raw) { const o = JSON.parse(raw); st = Object.assign(blank(), o); if (!o.statV) for (const r of st.receipts) r.viewed = 1; /* 以前的收据不补发 */ } } catch (e) { /* 存不了就当没有 */ }
    if (!/^[0-9a-f]{32}$/.test(pid) || !/^[0-9a-f]{64}$/.test(st.secret)) { pid = ''; }
  }
  function saveLocal() { try { if (pid) localStorage.setItem(PID_KEY, pid); localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* 存不了就算了 */ } }

  /* ---------- 接口 ---------- */
  // 非 JSON 的 200（静态托管回了网页）也当作「没有接口」
  async function call(method, path, body, noAuth) {
    const headers = { 'Content-Type': 'application/json' };
    if (!noAuth) headers.Authorization = 'Mp ' + pid + ':' + st.secret;
    const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 12000);
    try {
      const r = await fetch(API + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), cache: 'no-store', credentials: 'same-origin', signal: controller.signal });
      const j = /application\/json/.test(r.headers.get('content-type') || '') && await r.json();
      if (j && typeof j === 'object' && !Array.isArray(j)) return { status: r.status, body: j };
    } catch (e) { /* 断网或超时，交给面板提示重试 */ }
    finally { clearTimeout(timer); }
    return { status: 0, body: null };
  }

  const MP = G.MP = {
    on: false,          // 接口可用：只有这时才显示「好友」入口
    optIn: false,       // 带 ?mp=1 / ?invite= 打开过，或本机已经有玩家 ID
    data: null,         // 最近一次 GET state
    invite: null,       // 待处理的邀请 { code, card? }，card 需经服务器核实
    busy: false, pollT: 0, lastPull: 0, reqs: 0,
    campName, flagChar, variantOf, paintOf, postcardText, POSTCARDS,
    pid: () => pid,
    local: () => st,
    async boot() {
      if (G.SANDBOX) return;
      let q; try { q = new URLSearchParams(location.search); } catch (e) { return; }
      loadLocal();
      let code = (q.get('invite') || '').toUpperCase().replace(/[\s-]/g, '');
      if (q.has('invite')) {
        try {
          if (validCode(code)) sessionStorage.setItem(PENDING, code);
          else sessionStorage.removeItem(PENDING);
          const u = new URL(location.href); u.searchParams.delete('invite'); u.searchParams.delete('c'); history.replaceState(null, '', u.href);
        } catch (e) { /* 禁用会话存储时保留原链接 */ }
        if (!validCode(code)) this.startHint(tt('邀请链接不完整，请朋友重新分享。', 'Incomplete invite. Ask your friend for a new link.'));
      } else {
        try { code = sessionStorage.getItem(PENDING) || ''; } catch (e) { /* 无痕 */ }
      }
      if (validCode(code)) {
        this.invite = { code };
        this.startHint(tt('收到一份好友邀请。进入营地后再决定是否接受。', 'A friend invited you. Review the invite after entering camp.'));
      }
      this.optIn = !!pid || q.get('mp') === '1' || !!this.invite;
      try { if (q.get('mp') === '1') localStorage.setItem('vanilo.mpOpt', '1'); else if (localStorage.getItem('vanilo.mpOpt') === '1') this.optIn = true; } catch (e) { /* 记不住就下次再带 ?mp=1 */ }
      if (!this.optIn) return;
      document.addEventListener('visibilitychange', () => { if (!document.hidden && this.on && !this.writing) this.pull(); });
      setInterval(() => this.tick(1), 1000);
      await this.hello();
    },
    startHint(msg) {
      const el = document.querySelector('#sheet.garage .lead');
      if (el) { el.textContent = msg; el.classList.add('mpLead'); }
      else if (G.playing) G.UI.toast(msg);
    },
    clearInvite() {
      this.invite = null;
      try { sessionStorage.removeItem(PENDING); } catch (e) { /* 无痕 */ }
    },
    async preview() {
      const inv = this.invite;
      if (!inv || inv.card) return;
      const r = await call('POST', 'preview', { code: inv.code }); this.reqs++;
      if (this.invite !== inv) return;
      if (r.status === 200 && r.body.card) {
        inv.card = r.body.card;
        if (!G.playing) this.startHint(tt('「' + campName(inv.card.name) + '」邀请你做好友。进入营地后查看。', campName(inv.card.name) + ' invited you. Review in camp.'));
      } else if (['invite_gone', 'self'].includes(r.body && r.body.error)) {
        this.clearInvite();
        this.inviteError = errText(r);
        if (!G.playing) this.startHint(this.inviteError);
      } else this.offline = true;
    },
    async hello(extra) {
      if (this.connecting) return;
      this.connecting = true;
      try {
        const fresh = !pid;
        if (fresh) { pid = hex(16); st.secret = hex(32); st.recovery = ''; }
        const body = Object.assign({ card: myCard() }, extra || {});
        if (fresh) body.allowVisit = false;
        const r = await call('POST', 'hello', body); this.reqs++;
        this.pollT = 0;
        if (r.status !== 200) {
          if (fresh) pid = '';
          this.retryBoot = !this.on && transient(r);
          this.failed(r);
          if (!this.on && this.invite) this.startHint(tt('暂时无法查看邀请，可先单人游玩，稍后重试。', 'Invite unavailable. Play solo for now and try again later.'));
          return r;
        }
        this.retryBoot = false;
        this.sentCard = body.card;
        if (r.body.created && r.body.recovery) st.recovery = r.body.recovery;
        if (extra && 'allowVisit' in extra) st.allow = extra.allowVisit;
        saveLocal();
        await this.pull();
        return r;
      } finally { this.connecting = false; }
    },
    failed(r) {
      if (!transient(r)) { this.retryBoot = false; st.hold = null; saveLocal(); this.setOn(false); return; }
      this.offline = true;
      if (this.on && !this.writing && G.UI.modal === 'friends') this.open();
    },
    setOn(v) {
      if (this.on === v) return; this.on = v;
      let b = $('bFriends');
      if (v) this.buildTags();
      if (v && !b) { b = document.createElement('button'); b.className = 'tb x2'; b.id = 'bFriends'; b.textContent = tt('好友', 'Friends'); b.onclick = () => this.open(); $('btns').insertBefore(b, $('bView')); }
      if (!v && b) b.remove();
      // 「?」旁边单独的邀请入口（用户 2026-12-27）：平时就看得见，菜单展开时让开
      let c = $('bInvite');
      if (v && !c) { c = document.createElement('button'); c.id = 'bInvite'; c.innerHTML = '<span>' + tt('邀请好友', 'Invite') + '</span>'; c.title = tt('邀请好友', 'Invite a friend'); c.setAttribute('aria-label', c.title); c.onclick = () => { G.A.init(); this.open(); }; $('btns').after(c); }
      if (!v && c) c.remove();
      document.body.classList.toggle('mpOn', v);
      this.markUnread();
      if (!v && G.UI.modal === 'friends') G.UI.close();
      G.UI.dirty = true;
    },
    // 每秒一次：在营地里满 60 秒拉一次；有待处理的邀请链接且已出发、没开别的面板时打开好友面板
    tick(dt) {
      if (document.hidden || this.writing || this.connecting) return;
      this.pollT += dt;
      if (!this.on) {
        if (this.retryBoot && this.pollT >= POLL_S) this.hello();
        return;
      }
      if (G.playing && !this.offline && this.sentCard) {
        const c = myCard();
        // 第一次 hello 在车库选车之前，出发后只同步实际变更过的车型和车漆。
        if (c.model !== this.sentCard.model || c.paint !== this.sentCard.paint) { this.hello(); return; }
      }
      if (!this.prompted && (this.invite || this.inviteError) && G.playing && !G.UI.modal) {
        this.prompted = true; this.open();
      }
      const at = (o) => !!o && G.W.inCamp(o.x, o.z), inCamp = at(G.Car) || (G.Me && G.Me.mode !== 'drive' && at(G.Me));   // 人或车有一个在营地就算在
      if (this.pollT >= (inCamp || this.offline ? POLL_S : FAR_POLL_S)) this.pull();
    },
    // 一个同步在途时，操作后的刷新必须等它结束再读，不能被旧响应覆盖或直接跳过。
    async pull() {
      if (!pid) return;
      if (this.busy) {
        await this.syncing;
        if (!pid || !this.on) return;
        if (this.busy) return this.syncing;
      }
      this.busy = true;
      this.syncing = this.sync();
      try { await this.syncing; } finally { this.busy = false; }
    },
    async sync() {
      this.pollT = 0;
      const owner = pid, current = st;
      const r = await call('GET', 'state?since=' + (st.since || 0)); this.reqs++;
      if (owner !== pid || current !== st) return;
      if (r.status !== 200) {
        this.retryBoot = !this.on && transient(r);
        this.failed(r); return;
      }
      this.offline = false;
      await this.preview();
      if (owner !== pid || current !== st) return;
      this.setOn(true); this.data = r.body; this.lastPull = Date.now(); st.allow = !!r.body.me.allowVisit;
      const hv = this.hostVisit('g3'), dNow = r.body.now;
      // 没出发的最晚 24 小时取消，出发后最长 30 分钟路程加停 6 小时；按两边各自的钟差换算，不受本机时间不准影响
      st.hold = hv ? { slot: 'g3', until: Date.now() + (hv.until ? hv.until - dNow : 30.5 * 3600e3) } : null;
      if (hv && hv.state === 'parked' && (!G.playing || G.UI.modal === 'return') && G.Guests) G.Guests.seatFriend('g3', hv);
      const got = [];
      for (const rc of r.body.receipts || []) {
        st.since = Math.max(st.since || 0, rc.ts || 0);
        if (st.receipts.some(x => x.vid === rc.vid && x.role === rc.role)) continue;
        st.receipts.unshift(rc); got.push(rc);
      }
      if (st.receipts.length > MAX_RECEIPTS) st.receipts.length = MAX_RECEIPTS;
      if (got.length) st.unread = true;
      saveLocal();
      if (got.length) this.announce(got[got.length - 1]);
      this.markUnread();
      if (!this.writing && G.UI.modal === 'friends') this.open();
      if (G.UI.modal === 'book' && got.length) G.UI.dirty = true;
    },
    markUnread() {
      const read = $('mpRead');
      if (read) read.hidden = !st.unread;
      for (const id of ['bFriends', 'bMore', 'bInvite']) {
        const b = $(id);
        if (b) b.classList.toggle('mpUnread', !!(this.on && st.unread));
      }
    },
    said: [],   // 播过的提示（冒烟核对用；通知栏只留两条，会被别的通知挤掉）
    announce(rc) {
      const dur = this.dur(rc.stayMin || 0); let text, kind = 'story';
      if (turnedBack(rc)) {
        const n = campName((rc.role === 'guest' ? rc.hostCard : rc.guestCard).name);
        text = tt('与「' + n + '」的这次来访途中折返，未到达。', 'The van turned back before reaching camp on the visit with ' + n + '.');
      } else if (rc.role === 'guest') {
        const n = campName(rc.hostCard.name);
        if (rc.reason === 'guest_back') text = tt('你的车刚从「' + n + '」回来', 'Your van just got back from ' + n) + tt('，在那儿停了 ' + dur + '。', ', after ' + dur + ' there.');
        else text = tt('你的车去「' + n + '」坐了 ' + dur + '，回来了。', 'Your van spent ' + dur + ' at ' + n + ' and is home again.');
      } else { const n = campName(rc.guestCard.name); text = tt('「' + n + '」来坐了 ' + dur + '，收据在路书「好友来访」。', n + ' stayed ' + dur + '. The receipt is in the logbook under “Friend visits”.'); kind = 'good'; }
      this.said.push(text); if (this.said.length > 20) this.said.shift();
      G.UI.toast(text, kind); if (G.A) G.A.play('chime');
    },
    dur(m) { if (!m) return tt('不到 1 分钟', 'under 1 min'); const h = Math.floor(m / 60), mm = m % 60; return ((h ? tt(h + ' 小时', h + ' h ') : '') + (mm || !h ? tt(mm + ' 分钟', mm + ' min') : '')).trim(); },

    /* —— 营主这边的好友位（game.js 调用） —— */
    hostVisit(slot) { const d = this.on && this.data; if (!d) return null; return (d.visits || []).find(v => v.role === 'host' && (v.slot || 'g3') === slot) || null; },
    /** 这个车位这阵子留给好友：不生成本地 NPC 车 */
    slotHold(slot) {
      if (this.on && this.data) return !!this.hostVisit(slot);
      // 刚打开、还没连上：离线那段的回放比第一次拉取早，先按上次记下的预留算，不然位子会被本地车占掉
      if (G.SANDBOX) return false; if (!pid && !this.peeked) { this.peeked = true; loadLocal(); }
      const h = st.hold; return !!pid && !!h && h.slot === slot && Date.now() < h.until;
    },
    /** 来访正停着：返回要停上去的好友车 */
    friendFor(slot) { const v = this.hostVisit(slot); return v && v.state === 'parked' ? v : null; },
    guestOf(v) {
      const c = v.card, n = campName(c.name);
      return { name: n, flag: flagChar(c.name), variant: variantOf(c.model), paint: paintOf(c.paint), ch: chOf(c), cards: [], up: { awning: 1 }, stay: 1e5, friend: v.vid };
    },

    /* —— 动作 —— */
    async perform(fn) {
      if (this.writing) return;
      if (this.connecting) { this.open(); G.UI.toast(tt('正在同步名片，请稍候。', 'Updating your card. Please wait.')); return; }
      this.writing = true;
      this.error = this.welcome = '';
      const box = $('mpBody');
      if (box) { box.inert = true; box.setAttribute('aria-busy', 'true'); }
      try { await fn(); }
      finally {
        this.writing = false;
        if (G.UI.modal === 'friends') {
          this.open();
          if (this.error || this.welcome) $('sheet').scrollTop = 0;
        }
      }
    },
    async act(method, path, body, okMsg) {
      if (!this.on) return null;
      const r = await call(method, path, body); this.reqs++;
      if (r.status === 200) {
        if (okMsg) G.UI.toast(okMsg, 'good');
        await this.pull();
      }
      else {
        this.error = errText(r); G.UI.toast(this.error);
        if (r.status === 401 || (r.body && r.body.error === 'off')) this.setOn(false);
        else if (transient(r)) this.failed(r);
        else if (r.status === 409 || r.status === 403) await this.pull();
      }
      return r;
    },
    async makeInvite() {
      const r = await this.act('POST', 'invite', {});
      if (r && r.status === 200) { stat('vl_mp_invite'); this.showLinks = true; }
    },
    linkOf(code) { const c = myCard(); let base = location.origin + location.pathname; return base + '?invite=' + code + '&c=' + c.name + '.' + c.model + '.' + c.paint; },
    async accept() {
      const inv = this.invite; if (!inv || !inv.card) return;
      // 记下第一次点接受之前的好友：回包丢了再试，服务端回 already，但这仍是一次新结的好友，要计一次（#252）
      if (!this.tried || this.tried.code !== inv.code) this.tried = { code: inv.code, had: ((this.data && this.data.friends) || []).map(f => f.pid), lost: false };
      const tried = this.tried, r = await this.act('POST', 'accept', { code: inv.code });
      if (!r) return;
      if (transient(r)) tried.lost = true;
      if (r.status === 200 || ['invite_gone', 'self'].includes(r.body && r.body.error)) this.clearInvite();
      if (r.status === 200) {
        if (!r.body.already || (tried.lost && !tried.had.includes(r.body.friend))) stat('vl_mp_accept');
        const name = campName(inv.card.name);
        this.welcome = tt('已和「' + name + '」成为好友。', 'You and ' + name + ' are now friends.');
        G.UI.toast(this.welcome, 'good');
      }
    },
    async visit(friend, treat) {
      const vid = hex(16); let r = await this.act('POST', 'visit', { vid, friend, treat });
      if (r && r.status === 0) r = await this.act('POST', 'visit', { vid, friend, treat });   // 网络断了：同一来访号再试一次，服务端只算一次
      if (r && r.status === 200) {
        this.error = '';
        G.UI.toast(tt('请好了。他离开游戏 10 分钟后车出发，路上 30 分钟，到了停在 3 号位。', 'Invited. Their van sets off 10 min after they leave the game, takes 30 min on the road, then parks at pitch 3.'), 'good');
      }
    },
    // 出门开关：「好友」面板和路书「好友来访」页共用
    permit() {
      return '<section class="mpPermit"><label class="mpchk"><input type="checkbox" id="mpAllow"' + (st.allow ? ' checked' : '') + '> ' + tt('允许我的车去好友营地', 'Let my van visit friends’ camps') + '</label><p class="note">' +
        tt('默认关闭。开启后，好友可以请你的车。离线满 10 分钟才出发，路上 30 分钟，停留 2–6 小时。回来玩时会立即召回。', 'Off by default. If invited, your van sets off after 10 min offline, travels for 30 min and stays 2–6 hours. Open the game to call it home.') + '</p></section>';
    },
    async setAllow(v) {
      const r = await this.hello({ allowVisit: v });
      if (!r) return;
      if (r.status !== 200) { this.error = errText(r); G.UI.toast(this.error); }
      else G.UI.toast(v ? tt('好友可以请你的车去坐坐了。', 'Friends can now invite your van over.') : tt('你的车不会再去好友营地。', 'Your van will no longer visit friends’ camps.'));
    },
    async recover(code) {
      const secret = hex(32); const r = await call('POST', 'recover', { code: String(code || '').toUpperCase().replace(/[\s-]/g, ''), secret }, true); this.reqs++;
      if (r.status !== 200) { this.error = errText(r); G.UI.toast(this.error); return r; }
      pid = r.body.pid; st = Object.assign(blank(), { secret, recovery: String(code).toUpperCase().replace(/[\s-]/g, ''), name: r.body.card.name });
      this.data = null; this.showCode = false; this.sureDel = false; this.sentCard = r.body.card;
      if (this.invite) this.invite = { code: this.invite.code };
      const ri = $('mpRecIn'); if (ri) ri.value = '';   // 找回了：输入框清空，下面重画面板时不再放回去
      saveLocal(); G.UI.toast(tt('找回来了。好友和收据都还在。', 'Recovered. Your friends and receipts are back.'), 'good'); await this.pull(); for (const x of st.receipts) x.viewed = 1; saveLocal(); /* 换设备找回的旧收据不再算一次 */ return r;
    },
    async deleteMe() {
      const r = await call('DELETE', 'me', {}); this.reqs++;
      if (r.status !== 200) { this.error = errText(r); G.UI.toast(this.error); return r; }
      // 本机的玩家 ID、密钥、恢复码一并删掉；已经收到的收据是本机的记录，留着
      const keep = st.receipts; pid = ''; st = Object.assign(blank(), { receipts: keep }); this.data = null;
      try { localStorage.removeItem(PID_KEY); localStorage.removeItem('vanilo.mpOpt'); localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* 存不了就算了 */ }
      this.clearInvite(); this.optIn = false; this.retryBoot = false; this.setOn(false); G.UI.toast(tt('你的在线数据删掉了。想再用好友功能，重新打开邀请链接就行。', 'Your online data is deleted. Open an invite link again to use Friends.'));
      return r;
    },

    /* —— 好友面板 —— */
    treatFor: '', menuFor: '',
    open() {
      if (!this.on) return;
      this.prompted = true;
      const samePanel = G.UI.modal === 'friends', scroll = samePanel ? $('sheet').scrollTop : 0;
      if (!samePanel) {
        clearTimeout(this.confirmTimer);
        this.showCode = this.sureDel = false;
        this.treatFor = this.menuFor = this.error = this.welcome = '';
      }
      // #216：拉取（打开游戏那一次、每 60 秒、做完动作后）回来时面板开着就重画一遍；以前输入框里正在填的恢复码会被清空，
      // 接着点「用恢复码找回」发出去的是空码（bad_code）。重画前记下输入框的内容、焦点和光标，画完放回去
      const ri = G.UI.modal === 'friends' ? $('mpRecIn') : null, keepIn = ri && ri.value ? { v: ri.value, f: document.activeElement === ri, a: ri.selectionStart, b: ri.selectionEnd } : null;
      const d = this.data || { friends: [], visits: [], invites: [] }, me = myCard();
      let h = tt('<div class="head"><h2>好友</h2><button class="x" id="xClose" aria-label="关闭">×</button></div>', '<div class="head"><h2>Friends</h2><button class="x" id="xClose" aria-label="Close">×</button></div>');
      h += '<div id="mpBody">';
      if (this.welcome) h += '<p class="mpvis" role="status">' + esc(this.welcome) + '</p>';
      if (this.inviteError) h += '<p class="mpnotice" role="status">' + esc(this.inviteError) + '</p>';
      if (this.offline || this.error) h += '<p class="mpnotice" role="alert">' + esc(this.error || tt('同步中断，暂时显示上次的记录。请点刷新。', 'Sync paused. Showing the last update. Tap Refresh.')) + '</p>';
      if (this.invite) {
        const c = this.invite.card;
        h += '<section class="mpinv">' + (c ? '<div class="mpme">' + cardSvg(c, 90) + '<div><small>' + tt('好友邀请', 'Friend invitation') + '</small><h4>' + esc(campName(c.name)) + '</h4></div></div>' : '') +
          '<p>' + (c ? tt('加为好友后，你们可以互看营地名片。是否让房车出门，由车主自己决定。', 'Friends can see each other’s camp cards. You decide whether your van can visit.') : tt('暂时无法核对邀请，请刷新后重试。', 'Could not check this invite. Refresh to try again.')) + '</p><div class="mprow">' +
          (c ? '<button class="sub mpPrimary" id="mpAccept">' + tt('接受邀请', 'Accept invite') + '</button>' : '') +
          '<button class="sub" id="mpDecline">' + tt('谢绝', 'Decline') + '</button></div></section>';
      }
      h += '<div class="mprow mpTools"><button class="sub" id="mpBook">' + (st.unread ? tt('新收据', 'New receipts') : tt('来访收据', 'Receipts')) + ' · ' + st.receipts.length + '</button>' +
        '<button class="sub" id="mpRefresh">' + tt('刷新', 'Refresh') + '</button></div>' +
        '<div class="mpme">' + cardSvg(me, 78) + '<div><small>' + tt('我的营地', 'My camp') + '</small><b>' + esc(campName(me.name)) + '</b></div></div>' +
        this.permit();
      h += tt('<h3 id="mpInvH">邀请链接</h3>', '<h3 id="mpInvH">Invite links</h3>') + tt('<p class="note">只能用一次，72 小时后过期，可以撤回。最多同时 3 条。</p>', '<p class="note">Single use, expires after 72 hours, can be withdrawn. At most 3 at a time.</p>');
      for (const iv of d.invites || []) h += '<div class="mprow mplink"><input readonly value="' + esc(this.linkOf(iv.code)) + '" aria-label="' + tt('邀请链接', 'Invite link') + '"><button class="sub" data-copy="' + iv.code + '">' + tt('复制', 'Copy') + '</button><button class="sub" data-revoke="' + iv.code + '">' + tt('撤回', 'Withdraw') + '</button></div>';
      h += '<p><button class="sub" id="mpInvite"' + ((d.invites || []).length >= 3 ? ' disabled' : '') + '>' + tt('生成邀请链接', 'Make an invite link') + '</button></p>';
      for (const v of d.visits) {
        const n = esc(campName(v.card.name)), host = v.role === 'host';
        const remaining = time => this.dur(Math.max(1, Math.ceil((time - d.now) / 60000)));
        const status = v.state === 'pending'
          ? (host ? tt('等车主离线满 10 分钟，24 小时内未出发则取消。', 'Waiting for 10 min offline. Expires after 24 hours.') : tt('离线满 10 分钟后出发。', 'Leave the game for 10 min to set off.'))
          : v.state === 'travel' ? tt('在路上，约 ' + remaining(v.arrive) + ' 后到达。', 'On the road. Arrives in about ' + remaining(v.arrive) + '.')
          : tt('已停好，预计再停 ' + remaining(v.until) + '。', 'Parked for about ' + remaining(v.until) + ' more.');
        h += '<section class="mpvis" data-vstate="' + v.state + '"><b>' + (host ? tt('3 号位 · ' + n, 'Pitch 3 · ' + n) : tt('我的车去「' + n + '」', 'My van to ' + n)) +
          '</b><p>' + status + (host ? ' · ' + TREAT_HOST[v.treat]() : '') + '</p></section>';
      }
      h += tt('<h3>好友</h3>', '<h3>Friends</h3>') + '<div class="list" id="mpFriends">';
      if (!d.friends.length) h += tt('<p class="note">还没有好友。生成一条邀请链接发给朋友。</p>', '<p class="note">No friends yet. Make an invite link and send it to a friend.</p>');
      for (const f of d.friends) {
        const why = this.hostVisit('g3') ? tt('3 号位已预留', 'Pitch 3 reserved') : !f.allowVisit ? tt('已经是好友了。等 TA 在「好友」里打开「允许我的车去好友营地」，就能请来坐坐。', 'You are friends now. Once they turn on “Let my van visit friends’ camps” under Friends, you can invite them over.') : '';
        h += '<div class="item mpf" data-pid="' + esc(f.pid) + '"><h4>' + esc(campName(f.card.name)) + '</h4>' + whoHtml(f.card) + (why ? '<p>' + esc(why) + '</p>' : '') + '<div class="act">' +
          '<button class="sub" data-visit="' + esc(f.pid) + '"' + (why ? ' disabled' : '') + '>' + tt('请来坐坐', 'Invite over') + '</button> <button class="sub" data-more="' + esc(f.pid) + '" aria-label="' + tt('更多', 'More') + '">⋯</button></div>';
        if (!why && this.treatFor === f.pid) h += '<div class="mprow">' + tt('准备点什么？', 'What will you prepare?') + TREATS.map(t => '<button class="sub" data-treat="' + t + '" data-for="' + esc(f.pid) + '">' + TREAT_HOST[t]() + '</button>').join('') + '</div>';
        if (this.menuFor === f.pid) h += '<div class="mprow"><button class="sub" data-unfriend="' + esc(f.pid) + '">' + tt('删好友', 'Unfriend') + '</button><button class="sub" data-block="' + esc(f.pid) + '">' + tt('拉黑', 'Block') + '</button>' +
          tt('<span class="note">举报：</span>', '<span class="note">Report: </span>') + [['harass', tt('骚扰', 'Harassment')], ['cheat', tt('作弊', 'Cheating')], ['other', tt('其他', 'Other')]].map(([k, t]) => '<button class="sub" data-report="' + k + '" data-for="' + esc(f.pid) + '">' + t + '</button>').join('') + '</div>';
        h += '</div>';
      }
      h += '</div>';
      h += tt('<h3>设置</h3>', '<h3>Settings</h3>') +
        '<p>' + tt('恢复码：', 'Recovery code: ') + '<b id="mpCode" class="num">' + (this.showCode ? esc(st.recovery || '—') : '••••••••••••') + '</b> <button class="sub" id="mpShow">' + (this.showCode ? tt('收起', 'Hide') : tt('查看', 'Show')) + '</button><br><span class="note">' + tt('换设备或清了缓存，用它找回好友和收据。抄下来，别发给别人。', 'Use it to get your friends and receipts back on a new device or after clearing data. Write it down; do not share it.') + '</span></p>' +
        '<p class="mprow"><input id="mpRecIn" maxlength="16" placeholder="' + tt('输入恢复码', 'Recovery code') + '" aria-label="' + tt('恢复码', 'Recovery code') + '"><button class="sub" id="mpRecover">' + tt('用恢复码找回', 'Recover') + '</button></p>' +
        '<p><button class="sub" id="mpDelete">' + (this.sureDel ? tt('再点一次：确定删除', 'Tap again to confirm') : tt('删除我的在线数据', 'Delete my online data')) + '</button></p>';
      h += tt('<h3>存了什么</h3><p class="note mppriv">第一次打开邀请链接时，服务器会给你建一份记录，只存：一个随机玩家 ID、密钥和恢复码的哈希、你的营地名片（程序起的营地名编号、车型、车漆）、「允许我的车去好友营地」的开关（好友可见）、注册时间和最后在线时间（用来算车什么时候出发）、邀请码、好友和拉黑关系、来访记录和收据、举报记录、每分钟请求次数（防刷）。不存邮箱、手机号、真名，也不存 IP 或设备信息；和匿名统计的 ID 分开，从不一起发。恢复码在上面「查看」，抄下来就是导出。「删除我的在线数据」会从服务器删掉这些，只留两样：别人手里的收据（里面有你的名片快照），和别人举报你的记录（随机玩家 ID、原因、时间）。本机的收据也留着。</p>',
        '<h3>What is stored</h3><p class="note mppriv">The first time you open an invite link, the server creates a record for you. It only keeps: a random player ID, hashes of your key and recovery code, your camp card (generated name number, model, paint), your “Let my van visit friends’ camps” setting (visible to friends), when you joined and were last online (to work out when your van sets off), invite codes, friend and block links, visits and receipts, reports, and a per-minute request count (to stop abuse). No email, phone number or real name, no IP or device info; it is kept apart from the anonymous analytics ID and never sent together. Show the recovery code above and write it down to export. “Delete my online data” removes these from the server, except two things: receipts others hold (with a snapshot of your camp card) and reports others made about you (random player ID, reason, time). Receipts on this device stay too.</p>');
      G.UI.open('friends', h + '</div>');
      $('mpBody').inert = !!this.writing;
      $('sheet').scrollTop = scroll;
      if (this.showLinks) { this.showLinks = false; $('mpInvite').scrollIntoView({ block: 'nearest' }); }
      $('xClose').onclick = () => G.UI.close();
      if (keepIn) { const ni = $('mpRecIn'); if (ni) { ni.value = keepIn.v; if (keepIn.f) { ni.focus(); try { ni.setSelectionRange(keepIn.a, keepIn.b); } catch (e) { /* 不支持就算了 */ } } } }
      const on = (sel, fn) => document.querySelectorAll(sel).forEach(b => b.onclick = () => fn(b));
      const action = (sel, fn) => on(sel, b => this.perform(() => fn(b)));
      action('#mpAccept', () => this.accept());
      on('#mpDecline', () => { this.clearInvite(); this.error = ''; this.open(); });
      on('#mpBook', () => G.UI.openBook(7));
      action('#mpRefresh', () => this.pull());
      action('#mpInvite', () => this.makeInvite());
      on('[data-copy]', async b => {
        const input = b.previousElementSibling;
        let msg;
        try { await navigator.clipboard.writeText(input.value); msg = tt('已复制，可以发给朋友了。', 'Copied. Send it to a friend.'); }
        catch (e) { input.focus(); input.select(); msg = tt('已选中链接，请手动复制。', 'Link selected. Copy it manually.'); }
        if (!b.isConnected) return;
        const hint = b.parentNode.querySelector('[role=status]') || document.createElement('span');
        hint.className = 'note'; hint.setAttribute('role', 'status'); hint.textContent = msg;
        b.parentNode.appendChild(hint);
      });
      action('[data-revoke]', b => this.act('DELETE', 'invite', { code: b.dataset.revoke }, tt('邀请撤回了。', 'Invite withdrawn.')));
      on('[data-visit]', (b) => { this.treatFor = this.treatFor === b.dataset.visit ? '' : b.dataset.visit; this.menuFor = ''; this.open(); });
      on('[data-more]', (b) => { this.menuFor = this.menuFor === b.dataset.more ? '' : b.dataset.more; this.treatFor = ''; this.open(); });
      action('[data-treat]', b => { this.treatFor = ''; return this.visit(b.dataset.for, b.dataset.treat); });
      action('[data-unfriend]', b => { this.menuFor = ''; return this.act('POST', 'unfriend', { friend: b.dataset.unfriend }, tt('删好友了。', 'Unfriended.')); });
      action('[data-block]', b => { this.menuFor = ''; return this.act('POST', 'block', { target: b.dataset.block }, tt('拉黑了。对方不会再出现在你的好友里。', 'Blocked. They will not appear in your friends again.')); });
      action('[data-report]', b => { this.menuFor = ''; return this.act('POST', 'report', { target: b.dataset.for, reason: b.dataset.report }, tt('举报收到了。', 'Report received.')); });
      this.bindAllow();
      on('#mpShow', () => { this.showCode = !this.showCode; this.open(); });
      action('#mpRecover', () => this.recover(($('mpRecIn') || {}).value));
      on('#mpDelete', () => {
        clearTimeout(this.confirmTimer);
        if (this.sureDel) { this.sureDel = false; this.perform(() => this.deleteMe()); return; }
        this.sureDel = true; this.open();
        this.confirmTimer = setTimeout(() => {
          this.sureDel = false;
          if (G.UI.modal === 'friends' && !this.writing) this.open();
        }, 6000);
      });
    },

    /* —— 路书「好友来访」页 —— */
    // 存好以后重画当前这一页：没存成时勾选要退回真实状态
    bindAllow() {
      const al = $('mpAllow'); if (!al) return;
      al.onchange = () => { al.disabled = true; this.perform(() => this.setAllow(al.checked)).finally(() => { if (G.UI.modal === 'book' && G.UI.bookTab === 7) G.UI.openBook(7); }); };
    },
    hasBook() { return this.on || st.receipts.length > 0; },
    bookPage() {
      if (st.unread) { st.unread = false; saveLocal(); this.markUnread(); }
      let h = this.on ? this.permit() + '<div class="mprow"><button class="sub mpPrimary" id="mpGo">' + tt('请朋友来坐坐', 'Invite a friend over') + '</button></div>' : '';
      h += tt('<p>好友的车来坐过、你的车去坐过，双方各留一张收据，来访号相同。不收钱，也不排名。</p><div class="list" id="mpReceipts">', '<p>When a friend’s van stays at yours or yours at theirs, both of you get a receipt with the same visit number. No fees, no rankings.</p><div class="list" id="mpReceipts">');
      if (!st.receipts.length) h += tt('<p class="note">还没有好友来访。点上面「请朋友来坐坐」，发一条邀请链接。</p>', '<p class="note">No friend visits yet. Tap “Invite a friend over” above to send an invite link.</p>');
      for (const r of st.receipts) {
        const host = r.role === 'host', card = host ? r.guestCard : r.hostCard, who = whoHtml(card), other = esc(campName(card.name)), when = new Date(r.end).toLocaleString(G.LTAG, { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
        if (turnedBack(r)) {
          h += '<div class="item mprc" data-vid="' + esc(r.vid) + '"><h4>' + other + tt(' · 途中折返，未到达', ' · Turned back before arrival') +
            '</h4>' + who + '<p>' + esc(when) + (TURN[r.reason] ? ' · ' + TURN[r.reason]() : '') + '<br>' + tt('来访号 ', 'Visit no. ') + esc(String(r.vid).slice(0, 8)) + '</p></div>';
          continue;
        }
        h += '<div class="item mprc" data-vid="' + esc(r.vid) + '"><h4>' + (host ? tt('「' + other + '」来坐了坐', other + ' came over') : tt('你的车去了「' + other + '」', 'Your van visited ' + other)) + '<span class="tagline">' + G.pitchName(r.slot || 'g3') + ' · ' + esc(when) + '</span></h4>' + who + '<p>' +
          tt('停了 ', 'Stayed ') + this.dur(r.stayMin || 0) + tt('，', ', ') + (REASON[r.reason] ? REASON[r.reason]() : '') + tt('。', '. ') +
          (host ? tt('你准备了：', 'You prepared: ') + TREAT_HOST[r.treat]() : tt('「' + other + '」', other + ' ') + TREAT_GUEST[r.treat]()) + tt('。', '.') +
          '<br><span class="note">' + tt('来访号 ', 'Visit no. ') + esc(String(r.vid).slice(0, 8)) + '</span></p>' + (r.postcard ? '<div class="act"><div class="mppc" title="' + tt('明信片', 'Postcard') + '"><span>' + esc(postcardText(r.postcard)) + '</span><i>' + esc(flagChar((host ? r.guestCard : r.hostCard).name)) + '</i></div></div>' : '') + '</div>';
      }
      return h + '</div>';
    },
    // #252：收据真的露在屏幕里才算看过（一张只记一次）；清单可以滚动，下面没翻到的先不算
    watchBook() {
      const box = $('bookBody'); if (!box) return;
      this.bindAllow(); const go = $('mpGo'); if (go) go.onclick = () => this.open();
      const seen = () => { const b = box.getBoundingClientRect(); let n = 0;
        box.querySelectorAll('[data-vid]').forEach(el => { const r = st.receipts.find(x => String(x.vid) === el.dataset.vid); if (!r || r.viewed) return; const q = el.getBoundingClientRect(), mid = (q.top + q.bottom) / 2; if (q.height > 0 && mid > b.top && mid < b.bottom) { r.viewed = 1; n++; stat('vl_mp_receipt_view'); } });
        if (n) saveLocal(); };
      seen(); box.onscroll = seen;
    },

    /* —— 世界里的三角旗与名字牌（占位：正式造型另开 gpt-design） —— */
    friendCar() { return G.Guests.list.find(e => e.friend && e.st !== 'empty') || null; },
    buildTags() {
      const box = $('bubbles'); if (!box || this.flag) return;
      const mk = (cls, fn, r) => { const el = document.createElement('div'); el.className = cls; el.style.display = 'none'; box.appendChild(el); const t = { el, fn, r }; G.UI.tags.unshift(t); return t; };   // 排在最前：先占位，别的普通标签碰到它才让开
      const tail = (e, up) => { const H = G.MD.vans[e.g.variant].H, s = Math.sin(e.yaw), c = Math.cos(e.yaw); return [e.x - s * 2.55 + c * 0.75, G.W.h(e.x, e.z) + H + up, e.z - c * 2.55 - s * 0.75]; };
      this.flag = mk('tag pennant', () => { const e = this.friendCar(); if (!e) return null; this.label(e); return tail(e, 0.05); }, 70);   // 旗杆脚落在车顶后角（旗杆由 CSS 画，占位）
      this.flag.el.innerHTML = '<b></b>';
      this.plate = mk('tag', () => { const e = this.friendCar(); return e && e.st === 'parked' ? [e.x, G.W.h(e.x, e.z) + G.MD.vans[e.g.variant].H + 0.55, e.z] : null; }, 12);   // 名字牌在车顶正中，不压着车尾的旗
    },
    label(e) {
      if (this.flagFor === e.g) return; this.flagFor = e.g;
      this.flag.el.firstChild.textContent = e.g.flag || e.g.name.charAt(0); this.flag.w = 0;
      this.plate.el.textContent = e.g.name + tt(' · 托管中', ' · in our care'); this.plate.w = 0;
    }
  };
})();
