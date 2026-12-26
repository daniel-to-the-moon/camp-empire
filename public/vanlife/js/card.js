/* campEmpire · 露营明信片（路书「卡片」页）：正面是刚拍的真画面，背面写今天在山谷里真做过的事，贴邮票、盖邮戳，留一句好回答的话。
   参考 Muse 的明信片 No.001（#273）。文字全从当天日记里取，不调模型；两面都画在画布上，存下来、发出去就是看到的样子。 */
'use strict';
(function () {
  const W = 1200, H = 860, INK = '#2b3a35', SOFT = '#6f6152', PAPER = '#fbf3e0', RED = '#b8432f', LINE = 'rgba(110,80,48,.38)';
  const $ = (id) => document.getElementById(id);
  const ASK = [['你在哪片营地？', 'Which camp are you at?'], ['你那边天黑了吗？', 'Is it dark where you are?'], ['最近去了哪儿？', 'Where have you been lately?'], ['今晚吃什么？', 'What is for dinner tonight?']];
  // 断行：中文逐字、英文逐词；句读不放在行首
  const wrap = (x, s, w) => {
    const out = []; let line = '';
    for (const t of s.match(/[A-Za-z0-9’'.,:;!?“”()\-]+\s*|\s+|[^]/gu) || []) {
      if (line && x.measureText((line + t).trimEnd()).width > w && !/^[，。、；：！？」）…]/.test(t)) { out.push(line.trimEnd()); line = t.trimStart(); } else line += t;
    }
    if (line.trim()) out.push(line.trimEnd()); return out;
  };
  const load = (src) => new Promise((ok) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = src; });
  const paper = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.fillStyle = PAPER; x.fillRect(0, 0, W, H); return [c, x]; };

  G.Card = {
    W, H, wrap,
    /** 今天的事：日记里今天那几条，去重，取最后三条；拍卡片这件事本身不算 */
    lines() {
      const S = G.S, seen = new Set(), out = [];
      for (const n of S.diary || []) { if (n.d !== S.day || (n.p && n.p.id === 'card')) continue; const t = String(G.noteText(n) || '').replace(/<[^>]*>/g, '').trim(); if (t && !seen.has(t)) { seen.add(t); out.push(t); } }
      if (out.length) return out.slice(-3);
      const d = (S.today && S.today.d) || 0;
      return [d > 500 ? tt('今天开了 ' + (d / 1000).toFixed(1) + ' 公里，走走停停。', 'Drove ' + (d / 1000).toFixed(1) + ' km today, stopping here and there.') : tt('今天没有赶着做什么。', 'No rush to do anything today.')];
    },
    place() { return G.S.pack === 'xmas' ? tt('圣诞雪谷', 'Christmas Valley') : tt('山谷营地', 'The Valley Camp'); },
    ask() { const q = ASK[G.S.day % ASK.length]; return tt(q[0], q[1]); },
    /** 邮票：最近盖过章的一处（S.stamps 按盖章先后排，同一天盖几处也分得出）；还没盖过就用镜湖 */
    stampId() { const ids = Object.keys(G.S.stamps || {}).map(k => 's_' + k).filter(k => /^s_(lake|hill|woods|mill)$/.test(k)); return ids[ids.length - 1] || 's_lake'; },
    // 贴纸的裁切形状放在页面里，单独当图片用时要带上
    stampSrc() {
      const s = G.Stickers.svg(this.stampId()), cp = $('skc-stamp');
      return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="212" height="214" ').replace('>', '><defs>' + (cp ? cp.outerHTML : '') + '</defs>'));
    },
    front(photo, F) {
      const [c, x] = paper(), S = G.S, ph = 704, sh = photo.width * ph / (W - 80);
      x.drawImage(photo, 0, (photo.height - sh) / 2, photo.width, sh, 40, 40, W - 80, ph);
      x.fillStyle = INK; x.textBaseline = 'alphabetic'; x.font = '700 54px ' + F.disp; x.fillText(this.place(), 42, 816);
      x.fillStyle = SOFT; x.font = '40px ' + F.hand; x.textAlign = 'right'; x.fillText(tt('第 ' + S.day + ' 天 · ', 'Day ' + S.day + ' · ') + G.Env.label(S.clock), W - 44, 812);
      return c;
    },
    back(stamp, F) {
      const [c, x] = paper(), S = G.S, d = new Date(), L = 60, mid = 752, R = 796, right = W - 56;
      x.textBaseline = 'alphabetic'; x.fillStyle = INK; x.font = '700 40px ' + F.disp; x.fillText(tt('明信片', 'POSTCARD'), L, 96);
      x.strokeStyle = LINE; x.lineWidth = 2; x.beginPath(); x.moveTo(mid, 60); x.lineTo(mid, H - 60); x.stroke();
      // 正文：字太多就缩一号，再放不下从最早的一条删起
      const say = this.lines(), ask = this.ask(); let size = 46, rows;
      for (;;) {
        x.font = size + 'px ' + F.hand; rows = say.map(t => wrap(x, t, mid - L - 44));
        if (rows.reduce((n, r) => n + r.length, 0) * size * 1.42 + (rows.length - 1) * 18 <= 500) break;
        if (size > 38) size -= 4; else if (say.length > 1) say.shift(); else { rows[0] = rows[0].slice(0, 9); break; }
      }
      let y = 178; x.fillStyle = INK; for (const r of rows) { for (const t of r) { x.fillText(t, L, y); y += size * 1.42; } y += 18; }
      x.fillStyle = RED; x.font = '46px ' + F.hand; const q = wrap(x, ask, mid - L - 44); q.forEach((t, i) => x.fillText(t, L, H - 72 - (q.length - 1 - i) * 58));
      // 邮票和邮戳：邮戳压住邮票一角
      if (stamp) { x.save(); x.translate(right - 104, 160); x.rotate(0.035); x.drawImage(stamp, -110, -111, 220, 222); x.restore(); }
      x.save(); x.translate(right - 262, 208); x.rotate(-0.2); x.globalAlpha = 0.8; x.strokeStyle = x.fillStyle = '#3d5560'; x.lineWidth = 4;
      x.beginPath(); x.arc(0, 0, 84, 0, 7); x.stroke(); x.lineWidth = 2; x.beginPath(); x.arc(0, 0, 74, 0, 7); x.stroke();
      x.lineWidth = 4; for (let i = -1; i < 2; i++) { x.beginPath(); for (let k = 0; k <= 60; k++) { const px = 86 + k * 2, py = i * 24 + Math.sin(k / 60 * 12.57) * 6; k ? x.lineTo(px, py) : x.moveTo(px, py); } x.stroke(); }
      x.textAlign = 'center'; const fit = (t, y0, s0, f) => { let s = s0; do { x.font = '700 ' + s + 'px ' + f; s -= 2; } while (x.measureText(t).width > 128 && s > 12); x.fillText(t, 0, y0); };
      fit(this.place(), -20, 28, F.body); fit(d.getFullYear() + '.' + (d.getMonth() + 1) + '.' + d.getDate(), 14, 28, F.body); fit(tt('第 ' + S.day + ' 天', 'DAY ' + S.day), 46, 24, F.body); x.restore();
      // 收件栏：留空让人自己写；落款是自己的车
      x.textAlign = 'left'; const row = (yy, k, v) => { x.fillStyle = SOFT; x.font = '26px ' + F.body; x.fillText(k, R, yy); const kw = x.measureText(k).width + 18; if (v) { x.fillStyle = INK; let s = 40; do { x.font = s + 'px ' + F.hand; s -= 2; } while (x.measureText(v).width > right - R - kw && s > 22); x.fillText(v, R + kw, yy); } x.strokeStyle = LINE; x.lineWidth = 2; x.beginPath(); x.moveTo(R, yy + 18); x.lineTo(right, yy + 18); x.stroke(); };
      row(446, tt('寄给', 'To'), ''); row(536, tt('寄自', 'From'), G.vanName({ paint: S.paint, variant: S.variant }));
      G.UI.logoOn(x, right - 219, H - 204, 152);   // 右下角；新字标接近方形（约 1.44:1），收件栏下面正好放得下
      return c;
    },
    /** 拍好的画面 → 两张图 { front, back }（JPEG data URL） */
    async make(src) {
      const css = getComputedStyle(document.documentElement), v = (k, d) => css.getPropertyValue(k).trim() || d, F = { disp: v('--display', 'serif'), body: v('--body', 'sans-serif'), hand: v('--hand', 'serif') };
      const url = G.develop(src, 1120, 0.92);   // 画面要在这一帧里先取走，后面才能等
      const fonts = document.fonts ? Promise.race([document.fonts.load('46px ' + F.hand, this.lines().join('') + this.ask()), new Promise(r => setTimeout(r, 1500))]).catch(() => 0) : 0;
      const [photo, stamp] = await Promise.all([load(url), load(this.stampSrc()), fonts]); if (!photo) throw new Error('photo');
      return { front: this.front(photo, F).toDataURL('image/jpeg', 0.9), back: this.back(stamp, F).toDataURL('image/jpeg', 0.92) };
    },
    page() {
      const c = this.cur, b = (id, t, k) => '<button id="' + id + '"' + (k ? ' class="' + k + '"' : '') + '>' + t + '</button>';
      return '<div class="pcard">' + (c ? '<button class="pcflip' + (this.flipped ? ' over' : '') + '" id="pcFlip" aria-label="' + tt('翻面', 'Turn over') + '"><img src="' + c.front + '" alt="' + tt('明信片正面：', 'Postcard front: ') + this.place() + '"><img src="' + c.back + '" alt="' + tt('明信片背面：', 'Postcard back: ') + this.lines().join(' ').replace(/[<>"&]/g, '') + '"></button>'
        : '<div class="pcnew"><span>' + tt('拍一张，寄给想念的人', 'Take one for someone you miss') + '</span></div>') +
        '<div class="row">' + (c ? b('pcTurn', tt('翻面', 'Turn over')) + b('pcSave', this.canShare() ? tt('发给朋友', 'Send to a friend') : tt('存下来', 'Save'), 'go') + b('mkCard', tt('重拍', 'Retake')) : b('mkCard', tt('拍一张', 'Take a picture'), 'go')) + '</div>' +
        (c ? '<p class="note">' + tt('长按或右键图片也能保存。卡片上没有链接。', 'You can also long-press or right-click to save. There are no links on the card.') + '</p>' : '') + '</div>';
    },
    file(k) { const s = atob(this.cur[k].split(',')[1]), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return new File([a], 'campempire-day' + G.S.day + '-' + k + '.jpg', { type: 'image/jpeg' }); },
    // 只在手机上走系统分享（里面也有「存到相册」）；电脑直接下载
    canShare() { try { return matchMedia('(pointer:coarse)').matches && !!navigator.canShare && navigator.canShare({ files: [new File([''], 'a.jpg', { type: 'image/jpeg' })] }); } catch (e) { return false; } },
    async save() {
      const fs = [this.file('front'), this.file('back')];
      if (this.canShare()) { try { await navigator.share({ files: fs }); } catch (e) { if (e && e.name !== 'AbortError') G.UI.toast(tt('没发出去。长按图片可以保存。', 'Could not send it. Long-press the image to save it.')); } return; }
      fs.forEach((f, i) => setTimeout(() => { const a = document.createElement('a'), u = URL.createObjectURL(f); a.href = u; a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); }, i * 400));
    },
    turn() { this.flipped = !this.flipped; const f = $('pcFlip'); if (f) f.classList.toggle('over', this.flipped); if (G.Book) G.Book.page(this.flipped ? 0 : 1); },
    bind() {
      const mk = $('mkCard'), fl = $('pcFlip'), tn = $('pcTurn'), sv = $('pcSave');
      if (fl) fl.onclick = () => this.turn(); if (tn) tn.onclick = () => this.turn(); if (sv) sv.onclick = () => this.save();
      if (mk) mk.onclick = () => { mk.disabled = true; G.snapReq = (cv) => {
        this.make(cv).then((c) => { this.cur = c; this.flipped = false; G.ev('card'); G.A.play('stamp'); if (G.UI.modal === 'book' && G.UI.bookTab === 5) G.UI.openBook(5); })
          .catch(() => { mk.disabled = false; G.UI.toast(tt('这台设备暂时拍不了卡片。', 'This device cannot make the card right now.')); });
      }; };
    }
  };
})();
