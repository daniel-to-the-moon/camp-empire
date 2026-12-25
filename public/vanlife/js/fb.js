/* 反馈：玩满 5 分钟、手上没事的时候，从边上出一张小卡片问一次；「反馈」按钮随时能写。
   - 自动只问一次（每份存档）；关了统计、沙盒、本机都不自动问。没有奖励，不催。
   - 发送走 functions/api/fb.js，只在玩家点「发送」时发；不带统计 ID。每条有一个随机删除码，存在本机存档里，用来撤回。 */
(function () {
  'use strict';
  const $ = (i) => document.getElementById(i);
  const API = '../api/fb', AFTER = 300, IDLE = 60, SHOW = 30, MAX = 200;   // 秒、秒、秒、字
  const QS = [
    ['best', tt('最喜欢哪一刻？', 'What did you like most?'), [['drive', tt('开车兜风', 'Driving')], ['camp', tt('营地和篝火', 'Camp and campfire')], ['folk', tt('露营者和小动物', 'Campers and animals')], ['xmas', tt('圣诞雪谷', 'Christmas valley')], ['shop', tt('逛店改车', 'Shop and upgrades')], ['none', tt('还没有', 'Nothing yet')]]],
    ['quit', tt('哪里让你想关掉？', 'What made you want to quit?'), [['none', tt('没有', 'Nothing')], ['control', tt('不好操作', 'Controls')], ['lost', tt('不知道做什么', 'Not sure what to do')], ['slow', tt('卡顿', 'Lag')], ['dull', tt('有点无聊', 'A bit dull')], ['other', tt('别的', 'Something else')]]],
    ['miss', tt('要是以后不能玩了，你会？', 'If you could no longer play, you would be…'), [['very', tt('很失望', 'Very disappointed')], ['some', tt('有点失望', 'A little disappointed')], ['no', tt('无所谓', 'Fine with it')]]],
  ];
  const held = new Set();
  let calm = 0, lastInput = 0, left = 0, busy = false, src = 'menu', d = blank();
  function blank() { return { best: '', quit: '', miss: '', note: '', id: '' }; }
  const st = () => G.S.fb || (G.S.fb = { t: 0, seen: 0, ids: [] });
  const newId = () => [...crypto.getRandomValues(new Uint8Array(16))].map(x => x.toString(16).padStart(2, '0')).join('');
  const len = (s) => [...s].length;
  // 没存上就抛错；预览站没有接口，会回一张网页，所以要认 ok
  async function call(method, body) {
    const c = new AbortController(), t = setTimeout(() => c.abort(), 12000);
    try { const r = await fetch(API, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: c.signal }); if (!r.ok || (await r.json()).ok !== true) throw new Error('fb'); } finally { clearTimeout(t); }
  }

  const Fb = G.Fb = {
    // 手上没事：没开面板和表情轮、车停稳或站着坐着；开车、骑雪橇、搭车、弹吉他、跳在空中都不打扰
    calm() {
      const M = G.Me, U = G.UI; if (!G.playing || U.modal || U.wheel || M.tr || G.snapReq || (G.Away && G.Away.shooting) || (G.Cam && G.Cam.inside)) return false;
      if (M.mode === 'drive') return Math.abs(G.Car.v) < 0.3;
      return M.mode === 'sit' ? !(M.sitAt && M.sitAt.guitar) : M.mode === 'walk' && !(M.j > 0);
    },
    // 每秒一次。只数真在玩的时间：面板开着、切到后台、一分钟没碰过都不算
    tick() {
      if (left > 0 && (--left === 0 || G.UI.modal)) this.hide();
      if (!G.playing || document.hidden || G.UI.modal) { calm = 0; return; }
      const f = st(); if (f.seen) return; if (held.size) this.touch();
      if (Date.now() - lastInput < IDLE * 1000) f.t++;
      calm = this.calm() ? calm + 1 : 0;
      if (f.t >= AFTER && calm >= 3 && G.Away && G.Away.canSend()) this.ask();
    },
    touch() { lastInput = Date.now(); },
    ask() {
      st().seen = 1; G.save(); left = SHOW; const c = $('fbAsk'); c.style.top = window.innerWidth > 760 ? $('btns').getBoundingClientRect().bottom + 12 + 'px' : ''; c.hidden = false;   // 工具栏可能折成两行，卡片总在它下面
      if (G.Away) G.Away.send('vl_fb_show');
    },
    hide() { left = 0; $('fbAsk').hidden = true; },
    open(from) {
      this.hide(); src = from || 'menu'; const n = st().ids.length;
      G.UI.open('fb', '<div class="head"><h2>' + tt('说两句', 'Your feedback') + '</h2><button class="x" id="xClose" aria-label="' + tt('关闭', 'Close') + '">×</button></div>' +
        QS.map(q => '<h3 id="fq-' + q[0] + '">' + q[1] + '</h3><div class="fbq" role="group" aria-labelledby="fq-' + q[0] + '" data-q="' + q[0] + '">' + q[2].map(o => '<button class="fbo" data-v="' + o[0] + '" aria-pressed="' + (d[q[0]] === o[0]) + '">' + o[1] + '</button>').join('') + '</div>').join('') +
        '<h3><label for="fbNote">' + tt('还想说什么？（可以不写）', 'Anything else? (optional)') + '</label></h3><textarea id="fbNote" rows="3" placeholder="' + tt('一句话就好', 'One line is plenty') + '"></textarea>' +
        '<p class="note"><span id="fbLen"></span> · ' + tt('匿名。只存你选的、写的，加上游戏版本和时间，最多 180 天后删除。请不要写姓名、电话等个人信息。', 'Anonymous. We only store your answers, your words, the game version and the time, and delete them after 180 days at most. Please leave out names, phone numbers and other personal details.') + '</p>' +
        '<div class="row"><button class="go" id="fbSend">' + tt('发送', 'Send') + '</button>' + (n ? '<button class="sub" id="fbDel">' + tt('撤回我发过的 ' + n + ' 条', 'Delete what I sent (' + n + ')') + '</button>' : '') + '</div><p class="note" id="fbMsg" role="status"></p>');
      const ta = $('fbNote'); ta.value = d.note; $('xClose').onclick = () => G.UI.close();
      ta.oninput = () => { d.note = ta.value; this.sync(); };
      for (const b of document.querySelectorAll('.fbo')) b.onclick = () => { if (busy) return; const q = b.parentNode.dataset.q; d[q] = d[q] === b.dataset.v ? '' : b.dataset.v; for (const o of b.parentNode.children) o.setAttribute('aria-pressed', String(d[q] === o.dataset.v)); this.sync(); };
      $('fbSend').onclick = () => this.send(); const del = $('fbDel'); if (del) del.onclick = () => this.del(); this.sync();
    },
    ready() { return !busy && len(d.note.trim()) <= MAX && !!(d.best || d.quit || d.miss || d.note.trim()); },
    sync() {
      const n = len(d.note.trim()), b = $('fbSend'), l = $('fbLen'); if (!b || !l) return;
      l.textContent = n > MAX ? tt('多了 ' + (n - MAX) + ' 个字', (n - MAX) + ' characters too many') : n + ' / ' + MAX; l.className = n > MAX ? 'over' : ''; b.disabled = !this.ready(); $('fbNote').readOnly = busy;   /* 发送途中先不让改：发出去的是点发送那一刻的内容，改了会丢 */ const del = $('fbDel'); if (del) del.disabled = busy;
    },
    say(t) { const m = $('fbMsg'); if (G.UI.modal === 'fb' && m) m.textContent = t; else G.UI.toast(t); },
    async send() {
      if (!this.ready()) return false;
      const f = st(); if (!d.id) d.id = newId();   // 没发成再点一次，用同一个删除码，不会存两条
      if (!f.ids.includes(d.id)) { f.ids.push(d.id); G.save(); }   // 先记删除码再发：回音丢了也能撤回
      busy = true; this.sync(); this.say(tt('正在发送…', 'Sending…'));
      try {
        await call('POST', { id: d.id, v: G.Away.ver(), src, best: d.best, quit: d.quit, miss: d.miss, note: d.note.trim() });
        d = blank(); if (G.UI.modal === 'fb') G.UI.close(); G.UI.toast(tt('收到了，谢谢你。想撤回的话，再点「反馈」。', 'Got it, thank you. To take it back, open Feedback again.'), 'story'); return true;
      } catch (e) { this.say(tt('没发出去，你写的还在。过一会儿再点一次发送。', 'That did not go through. Your answers are still here; please try Send again in a moment.')); return false; } finally { busy = false; this.sync(); }
    },
    async del() {
      const f = st(); if (busy) return false; busy = true; this.sync();
      try { for (const id of [...f.ids]) { await call('DELETE', { id }); f.ids = f.ids.filter(x => x !== id); if (d.id === id) d.id = ''; } if ($('fbDel')) $('fbDel').remove(); this.say(tt('都删掉了。', 'All deleted.')); return true; } catch (e) { this.say(tt('还没删掉，过一会儿再试。', 'Not deleted yet. Please try again in a moment.')); return false; } finally { busy = false; G.save(); this.sync(); }
    },
  };
  $('bFb').onclick = () => Fb.open('menu'); $('fbYes').onclick = () => Fb.open('auto'); $('fbNo').onclick = () => Fb.hide();
  for (const e of ['keydown', 'pointerdown', 'pointermove']) window.addEventListener(e, () => Fb.touch(), true);
  // 手机上按住摇杆不松手，只在开头来一次 pointerdown：手指还按着就算在玩
  window.addEventListener('pointerdown', (e) => held.add(e.pointerId), true); for (const e of ['pointerup', 'pointercancel']) window.addEventListener(e, (v) => held.delete(v.pointerId), true);
  window.addEventListener('blur', () => held.clear());
  setInterval(() => { try { Fb.tick(); } catch (e) { console.error(e); } }, 1000);
})();
