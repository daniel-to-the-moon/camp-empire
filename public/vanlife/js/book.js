/* Vanilo · 翻书：一张纸切成若干竖条首尾相连，每条各转一点，纸就会弯。
   前半程手捏着外缘先走，后半程外缘被空气托着慢半拍；每条按自己的朝向受光，底下的页面有跟着走的影子。
   只画动作：真正的页面一直在下面，随时能点；减少动态效果时整段不播。 */
'use strict';
(function () {
  const $ = (id) => document.getElementById(id);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = (p) => p * p * (3 - 2 * p), RAD = Math.PI / 180, PERSP = 1900;
  const el = (cls, css) => { const d = document.createElement('div'); d.className = cls; if (css) d.style.cssText = css; return d; };
  const B = G.Book = {
    now: null,
    // 纸上某处（s：0 书脊，1 外缘）在进度 p 时的朝向，0 平放在右边，180 平放在左边
    angle(p, s, top) { return (top || 180) * ease(clamp(p + (top ? 0.1 : 0.155) * Math.sin(2 * Math.PI * p) * (2 * s - 1), 0, 1)); },   // top：活页本绕过书脊还要往背后收，转到 270
    calm() { return !window.matchMedia || matchMedia('(prefers-reduced-motion:reduce)').matches; },
    copy(node) {
      const c = node.cloneNode(true); c.removeAttribute('id'); c.querySelectorAll('[id]').forEach(e => e.removeAttribute('id'));
      c.querySelectorAll('button,a,input,textarea,select').forEach(e => { e.tabIndex = -1; }); return c;
    },
    /* 一张纸：书脊在 x=0，向右宽 w。front / back 是两面的内容（会各复制 n 份，每条只露自己那一截）；n = 1 就是硬封面 */
    leaf(st, o) {
      const n = o.n, sw = o.w / n, ov = o.top ? 1.8 : 0.7, L = { box: el(n === 1 ? 'lf hard' : 'lf'), strips: [], o, w: o.w }; let host = L.box;
      for (let i = 0; i < n; i++) {
        const s = el('lfs', 'left:' + (i ? sw : 0) + 'px;width:' + sw + 'px'), F = [];
        for (const side of ['front', 'back']) {
          const f = el('lff ' + side, 'width:' + (sw + (i < n - 1 ? ov : 0)) + 'px'), src = o[side], inn = el('lfi ' + (o.cls || ''), 'width:' + o.w + 'px;left:' + (side === 'front' ? -i * sw : -(o.w - (i + 1) * sw) + (i < n - 1 ? ov : 0)) + 'px');
          if (src) { inn.appendChild(src.cloneNode(true)); if (o.scroll && side === (o.scrollSide || 'front')) inn.firstChild.style.marginTop = -o.scroll + 'px'; }
          const sh = el('lfsh'); f.appendChild(inn); f.appendChild(sh); s.appendChild(f); F.push(sh, f);
        }
        host.appendChild(s); L.strips.push({ s, f: F[0], F: F[1], b: F[2], B: F[3] }); host = s;
      }
      st.appendChild(L.box); return L;
    },
    pose(L, p, z) {
      const n = L.strips.length, sw = L.w / n, eye = this.now ? innerWidth / 2 - this.now.spine : 0; let prev = 0, x = 0, h = z;
      const dark = (a, k) => k * Math.pow(Math.max(0, Math.sin(a * RAD)), 1.3);
      L.strips.forEach((k, i) => {
        const hard = n === 1, a = hard ? (L.a = 180 * ease(p)) : this.angle(p, (i + 0.5) / n, L.o.top), c = Math.cos(a * RAD), s = Math.sin(a * RAD);
        // 这一条哪面朝着眼睛：自己算，不靠 backface-visibility（各家浏览器在嵌套 3D 里表现不一）
        const front = -s * (eye - x) + c * (PERSP - h) > 0; x += c * sw; h += s * sw;
        k.s.style.transform = 'rotateY(' + (prev - a).toFixed(2) + 'deg)'; prev = a;
        if (k.on !== front) { k.on = front; k.F.style.visibility = front ? 'visible' : 'hidden'; k.B.style.visibility = front ? 'hidden' : 'visible'; }
        // 明暗在条与条之间接得上，看不出是拼的
        const a0 = hard ? a : this.angle(p, i / n, L.o.top), a1 = hard ? a : this.angle(p, (i + 1) / n, L.o.top), q = front ? 0.3 : 0.34, col = (v) => 'rgba(122,76,34,' + dark(v, q).toFixed(3) + ')';
        (front ? k.f : k.b).style.background = 'linear-gradient(' + (front ? 90 : 270) + 'deg,' + col(a0) + ',' + col(a1) + ')';
      });
      L.box.style.transform = 'translateZ(' + z.toFixed(2) + 'px) rotateZ(' + (n === 1 ? 0 : -0.7 * Math.sin(Math.PI * p)).toFixed(2) + 'deg)'; L.edge = x; L.lift = Math.sin(Math.PI * clamp(p, 0, 1)); return x;
    },
    stage(r, cls) {
      this.stop(); const root = el('bookfx ' + (cls || '')), st = el('lfst', 'left:' + r.left + 'px;top:' + r.top + 'px;width:' + r.width + 'px;height:' + r.height + 'px');
      root.setAttribute('aria-hidden', 'true'); root.appendChild(st); $('modal').parentNode.appendChild(root); return this.now = { root, st, raf: 0, done: null, spine: r.left };
    },
    stop() { const R = this.now; if (!R) return; this.now = null; cancelAnimationFrame(R.raf); if (R.done) R.done(); R.root.remove(); },
    // 按真实时间走，掉帧不会拖长
    run(R, ms, frame, done) {
      R.done = done; let t0 = 0; const cue = {};
      const once = (k, fn) => { if (!cue[k]) { cue[k] = 1; fn(); } };
      const go = (t) => { if (this.now !== R) return; if (!t0) t0 = t; const d = t - t0; if (d >= ms) { frame(ms, once); this.stop(); return; } frame(d, once); R.raf = requestAnimationFrame(go); };
      frame(0, once); R.raf = requestAnimationFrame(go);
    },
    page(i, vol) { G.A.sample(['page1', 'page2', 'page3'][i % 3], (vol || 1) * [0.5, 0.65, 0.8][i % 3], 0.94 + Math.random() * 0.12); },
    strips() { return matchMedia('(pointer:coarse)').matches ? 8 : 12; },
    // 一页往日的日记，翻过去时一晃而过
    past(d) {
      const S = G.S, p = el('pg r'), t = el('daytag'); if (d < 1) return p; t.textContent = tt('第 ' + d + ' 天', 'Day ' + d); p.appendChild(t);
      const ph = (S.photos || []).find(q => q.d === d); if (ph) { const b = el('polaroid'), s = document.createElement('span'), im = document.createElement('img'); s.className = 'ph'; im.src = ph.u; im.alt = ''; s.appendChild(im); b.appendChild(s); b.appendChild(document.createElement('span')); p.appendChild(b); }
      S.diary.filter(q => q.d === d).slice(0, ph ? 3 : 7).forEach(q => { const e = document.createElement('p'); e.className = 'hand'; e.textContent = G.noteText(q); p.appendChild(e); }); return p;
    },
    /* 回来时的画册：合着的书放到桌上，封面翻开，跟着翻过两页往日，停在今天 */
    openAlbum() {
      const al = document.querySelector('#sheet .album'), cover = al && al.querySelector('.cover'); if (!cover) return; cover.remove(); this.album = cover; if (this.calm()) return;
      al.style.animation = 'none'; const r = al.getBoundingClientRect(); if (r.width < 80) return;
      const one = getComputedStyle(al).gridTemplateColumns.split(' ').length < 2, H = Math.min(r.height, innerHeight - r.top), w = one ? r.width : r.width / 2, pad = 13, R = this.stage({ left: r.left + (one ? 0 : w), top: r.top, width: w, height: H }), st = R.st;
      const pw = w - pad, left = al.querySelector('.pg.l'), right = al.querySelector('.pg.r'), n = this.strips(), day = G.S.day;
      const inner = el('lfst in', 'left:0;top:' + pad + 'px;width:' + pw + 'px;height:' + (H - pad * (al.scrollHeight > H + 4 ? 1 : 2)) + 'px'), shR = el('lfcast r'), shL = el('lfcast l');
      const drop = el('lfdrop'); if (!one) st.appendChild(drop); const cv = this.leaf(st, { n: 1, w, front: this.copy(cover), back: el('endp') }); st.appendChild(inner); inner.appendChild(shR); inner.appendChild(shL);
      const today = one ? el('pg l') : this.copy(left); today.style.height = '100%'; if (!one && left.scrollTop) today.scrollTop = left.scrollTop;
      const leaves = [this.leaf(inner, { n, w: pw, cls: 'album', front: this.past(day - 2), back: el('pg l') }), this.leaf(inner, { n, w: pw, cls: 'album', front: this.past(day - 1), back: today })];
      const T0 = 420, COV = 1000, at = [T0 + 620, T0 + 1000], len = [820, 1080], end = at[1] + len[1];
      ['bookshut', 'page1', 'page2'].forEach(k => G.A.sample(k, 0));
      this.run(R, end, (t, once) => {
        const come = clamp(t / T0, 0, 1), pc = clamp((t - T0) / COV, 0, 1), k = 1 - Math.pow(1 - come, 3), sx = one ? 0 : -w / 2 * (1 - ease(pc)), tr = 'translate(' + sx.toFixed(1) + 'px,' + ((1 - k) * 46).toFixed(1) + 'px) rotate(' + ((1 - k) * -2.2).toFixed(2) + 'deg)';
        R.spine = r.left + (one ? 0 : w) + sx; st.style.transform = al.style.transform = tr; st.style.opacity = al.style.opacity = k.toFixed(3); al.style.transformOrigin = one ? '' : '75% 50%';
        al.style.clipPath = one ? '' : 'inset(-90px -90px -90px 50%)'; this.pose(cv, pc, pc > 0.5 ? 0.2 : 3); drop.style.opacity = clamp(pc * 2 - 1, 0, 1).toFixed(3); cv.box.style.visibility = one && pc >= 1 ? 'hidden' : '';
        let e = 0, up = 0; leaves.forEach((L, i) => { const p = clamp((t - at[i]) / len[i], 0, 1); this.pose(L, p, p > 0.5 ? 0.8 + i * 0.6 : 2 - i * 0.6); if (one) L.box.style.visibility = p >= 1 ? 'hidden' : ''; if (p > 0 && p < 1 && L.lift > up) { up = L.lift; e = L.edge; } });
        this.cast(shR, shL, e, up, pw);
        if (pc > 0) once('c', () => G.A.sample('page2', 0.3, 0.72)); if (pc > 0.9) once('d', () => G.A.sample('bookshut', 0.22, 0.8));
        at.forEach((a, i) => { if (t > a + 90) once('p' + i, () => this.page(i)); });
      }, () => { al.style.transform = al.style.opacity = al.style.clipPath = al.style.transformOrigin = ''; });
    },
    /* 合上画册：左半本连封面盖回来，闷的一声，书放下 */
    shutAlbum() {
      const al = document.querySelector('#sheet .album'); if (!al || this.calm()) return; this.stop(); const r = al.getBoundingClientRect(); if (r.width < 80) return;
      const one = getComputedStyle(al).gridTemplateColumns.split(' ').length < 2, w = one ? r.width : r.width / 2, top = Math.max(0, r.top), H = Math.min(r.bottom, innerHeight) - top, body = this.copy(al), cover = this.album; if (!cover) return;
      const R = this.stage({ left: r.left + (one ? 0 : w), top, width: w, height: H }, 'shut'), base = el('lfbase', one ? '' : 'clip-path:inset(0 0 0 50%)'); body.style.cssText = 'animation:none;position:absolute;left:' + (one ? 0 : -w) + 'px;top:' + (r.top - top) + 'px;width:' + r.width + 'px;height:' + r.height + 'px;' + (one ? '' : 'clip-path:inset(0 0 0 50%)'); base.style.cssText = ''; base.appendChild(body); R.st.appendChild(base);
      const lp = el('halfl'); if (!one) { const l = this.copy(al.querySelector('.pg.l')); l.style.cssText = 'position:absolute;left:13px;top:13px;bottom:13px;right:0;max-height:none'; const a = el('album', 'display:block;position:absolute;inset:0;animation:none;max-height:none;border-radius:12px 0 0 12px'); a.appendChild(l); lp.appendChild(a); }
      const cv = this.leaf(R.st, { n: 1, w, cls: '', front: this.copy(cover), back: one ? el('endp') : lp });
      this.run(R, 860, (t, once) => {
        const p = clamp(t / 560, 0, 1), q = p * p, out = clamp((t - 620) / 240, 0, 1), o = out * out; R.spine = r.left + (one ? 0 : w / 2 * (2 - q)); this.pose(cv, 1 - q, 2);
        R.st.style.transform = 'translate(' + (one ? 0 : -w / 2 * q).toFixed(1) + 'px,' + (o * 60).toFixed(1) + 'px) scale(' + (1 - o * 0.06).toFixed(3) + ')'; R.st.style.opacity = (1 - o).toFixed(3);
        if (t > 150) once('p', () => G.A.sample('page3', 0.35, 0.85)); if (p > 0.93) once('s', () => G.A.sample('bookshut', 0.6, 0.92));
      });
    },
    // 底下两页上的影子：跟着纸的外缘走
    cast(r, l, x, up, w) { r.style.width = clamp(x * 1.06 + 14 * up, 0, w) + 'px'; r.style.opacity = x > 0 ? (0.5 * up).toFixed(3) : 0; l.style.width = clamp(-x * 1.06 + 14 * up, 0, w) + 'px'; l.style.opacity = x < 0 ? (0.5 * up).toFixed(3) : 0; },
    /* 路书换页签：路书是活页本，一次翻一整张纸——连标题带便签，从外缘掀起、绕过书脊、收到本子背后；
       往回翻就倒过来，从背后绕回来落平。夹在这几张纸上的便签跟着纸走。 */
    paper() { const sh = $('sheet'), r = sh.getBoundingClientRect(); return { left: r.left + sh.clientLeft, top: r.top + sh.clientTop, width: sh.clientWidth, height: sh.clientHeight, edge: r.left }; },
    // 眼前这一整页的样子：标题和正文按量到的位置摆，正文停在滚到的地方
    face() {
      const P = this.paper(), d = el('lfpage'), b = $('bookBody'), cs = getComputedStyle(b);
      const at = (n, src, css) => { const r = src.getBoundingClientRect(); n.style.cssText = 'position:absolute;margin:0;box-sizing:border-box;left:' + (r.left - P.left) + 'px;top:' + (r.top - P.top) + 'px;width:' + r.width + 'px;height:' + r.height + 'px;' + (css || ''); d.appendChild(n); };
      at(this.copy($('sheet').querySelector('.head')), $('sheet').querySelector('.head'));
      const box = el(''), n = this.copy(b); n.style.cssText = 'box-sizing:border-box;width:' + b.clientWidth + 'px;height:auto;max-height:none;overflow:visible;margin:' + -b.scrollTop + 'px 0 0;padding:' + cs.padding; box.appendChild(n); at(box, b, 'overflow:hidden'); return d;
    },
    // 一排便签，只留 keep 挑中的几张
    notes(row, keep) { const c = row.cloneNode(true); [...c.children].forEach((b, i) => { b.tabIndex = -1; b.className = b.classList.contains('on') ? 'on' : ''; if (!keep(i)) b.style.visibility = 'hidden'; }); c.style.top = '0'; return c; },
    shot() { if (G.UI.modal !== 'book' || !$('bookBody') || this.calm()) return null; return { page: this.face(), row: document.querySelector('#sheet .tabs').cloneNode(true) }; },
    turn(old, from, to) {
      const row = document.querySelector('#sheet .tabs'); if (!old || !row) return; const P = this.paper(); if (P.width < 80) return;
      const fwd = to > from, tz = P.top - row.getBoundingClientRect().top, fly = (i) => i >= Math.min(from, to) && i < Math.max(from, to), now = this.face(), w = P.width;
      const x = $('xClose'), xr = x.getBoundingClientRect(), R = this.stage({ left: P.left, top: P.top - tz, width: w, height: P.height + tz }, 'log'), st = R.st; R.root.style.setProperty('--tz', tz + 'px');
      const sheet = (page, notes) => { const f = document.createDocumentFragment(); f.appendChild(page); if (notes) f.appendChild(notes); const d = el('lfside'); d.appendChild(f); return d; };
      if (!fwd) { const u = el('lfunder sheet pinned'); u.appendChild(sheet(old.page, this.notes(old.row, i => !fly(i)))); st.appendChild(u); }
      const back = sheet(el('lfpage lfblank'), this.notes(fwd ? old.row : row, fly)); back.classList.add('rev');
      const shR = el('lfcast r'), shL = el('lfcast l'); st.appendChild(shR);
      const L = this.leaf(st, { n: this.strips(), w, cls: 'sheet pinned', top: 270, front: sheet(fwd ? old.page : now, this.notes(fwd ? old.row : row, fly)), back }), n = L.strips.length;
      const xc = this.copy(x); xc.style.cssText = 'position:absolute;left:' + xr.left + 'px;top:' + xr.top + 'px'; R.root.appendChild(xc);   // 关闭键不是印在纸上的，不跟着翻
      const gone = [...row.children].filter((b, i) => !fwd || fly(i)); gone.forEach(b => b.classList.add('away'));
      this.flip = (this.flip || 0) + 1; this.page(this.flip);
      this.run(R, 900, (t) => {
        const k = clamp(t / 900, 0, 1), p = fwd ? k : 1 - k; this.pose(L, p, 1.5);
        const a = this.angle(p, 0.5, 270), low = Math.min(this.angle(p, 0.5 / n, 270), this.angle(p, 1 - 0.5 / n, 270)); L.lift = Math.max(0, Math.sin(a * RAD)); this.cast(shR, shL, L.edge, L.lift, w);
        R.root.style.clipPath = low >= 180 ? 'inset(0 calc(100% - ' + P.edge.toFixed(1) + 'px) 0 0)' : '';   // 过了 180 度就在本子背后了，只看得到书脊左边露出来的
        xc.style.visibility = low >= 180 ? 'hidden' : '';
      }, () => gone.forEach(b => { b.classList.remove('away'); if (fwd) b.classList.add('back'); }));
    }
  };
})();
