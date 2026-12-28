/* campEmpire · 语言：选语言、装词表、语言菜单。在加载画面之前跑，别的脚本运行时语言已经定了。
   先后：地址栏 ?lang= → 玩家自己选过的（vanilo.lang）→ 上次自动选的（vanilo.langAuto）→ 有存档的老玩家照旧（中文浏览器中文，其余英文）
   → 第一次来：按 IP 所在国家 → 浏览器语言 → 英文。
   国家来自本站 /cdn-cgi/trace 的 loc= 一行（Cloudflare 自带，不经过我们的服务器），只在浏览器里用来选语言，不上传、不保存；
   等不到（离线、别的平台、超过 0.8 秒）就用浏览器语言。先按浏览器语言开始加载，国家对不上才换语言重来一次，所以不挡加载。
   词表在 js/lang/<语言>.js，只有用到时才下载：t 按英文原句查，z 按「中文|英文」查（同一句英文在两处意思不同时用）；{0} 是代入的数或名字。没有的句子用英文。
   繁體按字转（zh-Hant.js），不逐句写。 */
'use strict';
(function () {
  const LIST = [['zh', '简体中文', 'zh-CN'], ['zh-Hant', '繁體中文', 'zh-TW'], ['en', 'English', 'en'], ['ja', '日本語', 'ja'], ['ko', '한국어', 'ko'], ['es', 'Español', 'es'], ['pt', 'Português', 'pt-BR'], ['fr', 'Français', 'fr'], ['de', 'Deutsch', 'de']];
  const KEY = 'vanilo.lang', AUTO = 'vanilo.langAuto', SAVES = ['manmankai.save.v1', 'vanilo.mp'], WAIT = 800;
  const has = (l) => LIST.some(x => x[0] === l);
  const BY = { CN: 'zh', TW: 'zh-Hant', HK: 'zh-Hant', MO: 'zh-Hant', JP: 'ja', KR: 'ko', BR: 'pt', PT: 'pt', AO: 'pt', MZ: 'pt', FR: 'fr', MC: 'fr', DE: 'de', AT: 'de' };
  for (const c of 'ES MX AR CO CL PE VE EC GT CU BO DO HN PY SV NI CR PA UY PR'.split(' ')) BY[c] = 'es';
  /** 国家 → 语言；说好几种语言的国家（马来西亚、新加坡、瑞士、加拿大……）和没列的国家返回空，交给浏览器语言 */
  const byCountry = (c) => BY[String(c || '').toUpperCase()] || '';
  /** 浏览器语言 → 我们有的语言；都没有返回空 */
  function byBrowser(list) {
    for (const x of list || []) {
      const l = String(x || '').toLowerCase(), p = l.split('-')[0];
      if (p === 'zh') return /hant|-tw|-hk|-mo/.test(l) ? 'zh-Hant' : 'zh';
      if (has(p)) return p;
    }
    return '';
  }
  const get = (k) => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } };
  const put = (k, v) => { try { localStorage.setItem(k, v); return localStorage.getItem(k) === v; } catch (e) { return false; } };
  /** 不问网络能不能定下来。{ lang, ask }：ask 为真是第一次来，还要看国家 */
  function decide(q, nav) {
    for (const l of [q, get(KEY), get(AUTO)]) if (has(l)) return { lang: l, ask: false };
    if (SAVES.some(get)) return { lang: /^zh\b/i.test(nav.language || '') ? 'zh' : 'en', ask: false };
    return { lang: byBrowser(nav.languages && nav.languages.length ? nav.languages : [nav.language]) || 'en', ask: true };
  }
  const country = (text) => { const m = /^loc=([A-Z]{2})\s*$/m.exec(String(text || '')); return m ? m[1] : ''; };
  /** 问国家。最多等 WAIT 毫秒，出任何错都当不知道 */
  function askCountry() {
    return new Promise((ok) => {
      const t = setTimeout(() => ok(''), WAIT), end = (v) => { clearTimeout(t); ok(v); };
      try { fetch('/cdn-cgi/trace', { credentials: 'omit', cache: 'no-store' }).then(r => r.ok ? r.text() : '').then(s => end(country(s)), () => end('')); } catch (e) { end(''); }
    });
  }

  /* ---------- 查词 ---------- */
  let T = null, pats = null, conv = null; const memo = new Map();
  const own = (o, k) => o && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined;
  // 带 {0} 的句子编成正则，字多的先试；{0#} 只认数字
  function compile() {
    pats = Object.keys(T.t).filter(k => /\{\d#?\}/.test(k)).map(k => {
      const ids = [], re = k.split(/(\{\d#?\})/).map(p => { const m = /^\{(\d)(#?)\}$/.exec(p); if (!m) return p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); ids.push(+m[1]); return m[2] ? '(\\d+)' : '([\\s\\S]*?)'; }).join('');
      return { k, ids, re: new RegExp('^' + re + '$'), n: k.replace(/\{\d#?\}/g, '').length };
    }).sort((a, b) => b.n - a.n);
  }
  function tr(zh, en) {
    if (conv) return conv(zh); if (!T) return en;
    let v = own(T.z, zh + '|' + en); if (v !== undefined) return v; v = own(T.t, en); if (v !== undefined) return v;
    v = memo.get(en); if (v !== undefined) return v;
    v = en; if (!pats) compile();
    for (const p of pats) { const m = p.re.exec(en); if (!m) continue; const a = []; p.ids.forEach((id, i) => { a[id] = own(T.t, m[i + 1]) || m[i + 1]; }); v = T.t[p.k].replace(/\{(\d)#?\}/g, (_, i) => a[i] === undefined ? '' : a[i]); break; }
    if (memo.size > 600) memo.clear(); memo.set(en, v); return v;
  }

  /* ---------- 语言菜单：每种语言写自己的名字。鼠标、手指、方向键都行 ---------- */
  let box = null, from = null;
  function close(back) { if (!box) return; box.remove(); box = null; document.removeEventListener('pointerdown', away, true); if (from) { from.setAttribute('aria-expanded', 'false'); if (back) from.focus(); } }
  function away(e) { if (box && !box.contains(e.target) && !(from && from.contains(e.target))) close(false); }
  function menu(btn, now, pick) {
    if (box) { close(true); return; }
    from = btn; btn.setAttribute('aria-haspopup', 'menu'); btn.setAttribute('aria-expanded', 'true');
    box = document.createElement('div'); box.id = 'langs'; box.setAttribute('role', 'menu'); box.setAttribute('aria-label', btn.getAttribute('title') || btn.textContent);
    for (const [id, name, tag] of LIST) { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'menuitemradio'); b.setAttribute('aria-checked', String(id === now)); b.lang = tag; b.dataset.lang = id; b.textContent = name; b.onclick = () => { close(false); if (id !== now) pick(id); }; box.appendChild(b); }
    const keys = (e) => {
      const L = [...box.children], i = L.indexOf(document.activeElement), to = { ArrowDown: i + 1, ArrowUp: i - 1, ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: L.length - 1 }[e.key];
      e.stopPropagation(); if (to !== undefined) { e.preventDefault(); L[(to + L.length) % L.length].focus(); } else if (e.key === 'Escape') { e.preventDefault(); close(true); } else if (e.key === 'Tab') close(true); else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (i >= 0) L[i].click(); }
    };
    box.addEventListener('keydown', keys); document.body.appendChild(box);
    const r = btn.getBoundingClientRect(), w = box.offsetWidth, h = box.offsetHeight, below = r.bottom + 8 + h <= innerHeight - 8;
    box.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px'; box.style.top = Math.max(8, below ? r.bottom + 8 : r.top - h - 8) + 'px';
    document.addEventListener('pointerdown', away, true); (box.querySelector('[aria-checked=true]') || box.firstChild).focus();
  }

  const VL = window.VL = { LIST, KEY, AUTO, WAIT, has, byCountry, byBrowser, decide, country, askCountry, tr, menu, close, lang: 'en', tag: (l) => (LIST.find(x => x[0] === l) || LIST[2])[2], name: (l) => (LIST.find(x => x[0] === l) || LIST[2])[1],
    /** 词表文件（js/lang/*.js）来报到 */
    table(l, t) { T = t; pats = null; memo.clear(); VL.has1 = l; },
    hant(f) { conv = f; } };
  let q = ''; try { q = new URLSearchParams(location.search).get('lang') || ''; } catch (e) { /* 没有就算了 */ }
  const d = decide(q, navigator); VL.lang = d.lang; VL.asked = d.ask;
  if (d.lang !== 'zh' && d.lang !== 'en' && document.write) document.write('<script src="js/lang/' + d.lang + '.js"></' + 'script>');   // 跟在本脚本后面、别的脚本前面，照顺序跑
  if (d.ask) VL.ready = askCountry().then((c) => { const l = byCountry(c) || d.lang; if (put(AUTO, l) && l !== d.lang && !(window.G && window.G.playing)) location.reload(); return l; });
})();
