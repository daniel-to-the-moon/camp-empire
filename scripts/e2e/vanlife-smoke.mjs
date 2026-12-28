// vanlife 体验版冒烟验收：在真实 Chromium 里打开 /vanlife/，走开场 → 驾驶 → 夜间灯 → 下车 → 收取 → 存档，
// 再逐项回归 v0.2/v0.3 的行为（导航朝向、加油、来访车让行、后视镜与倒车影像、通知、手机布局等）。
// 用法：node scripts/e2e/vanlife-smoke.mjs [地址]，默认 http://127.0.0.1:4173/vanlife/
// 截图写到 E2E_ARTIFACTS/vanlife/，任一步失败或有页面错误则退出码非 0。
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { mpSmoke } from './mp-smoke.mjs';

const url = process.argv[2] || 'http://127.0.0.1:4173/vanlife/';
const out = join(process.env.E2E_ARTIFACTS || 'e2e-artifacts', 'vanlife');
mkdirSync(out, { recursive: true });
const errors = [], steps = [];
const browser = await chromium.launch({ ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}), args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, locale: 'zh-CN' });   // 断言按中文写；英文版在后面单独走一遍
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(`console.error: ${m.text()}`); });
await page.route('**/fonts.googleapis.com/**', (r) => r.abort());
const mpCalls = []; page.on('request', (r) => { if (/\/api\/mp\//.test(r.url())) mpCalls.push(r.url()); });   // #236：不带 ?mp=1 / 邀请链接打开时，一个好友请求都不该发
const shot = (n) => page.screenshot({ path: join(out, n + '.png') });
const ev = (fn, a) => page.evaluate(fn, a);
async function step(name, fn) { try { await fn(); steps.push('✓ ' + name); } catch (e) { steps.push('✗ ' + name + '：' + e.message); } }
const expect = (c, msg) => { if (!c) throw new Error(msg); };
const G_ang = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const G_fmt = (v) => (Math.round(v * 100) / 100).toFixed(2).replace(/0$/, '');   // 和 public/vanlife/js/dims.js 的 fmt 一样

// —— #213 出发页「营地车库」：页签、车漆、三根尺寸滑杆（车长 / 轴距仅预览，车高换档并写存档）、键盘、恢复默认、手机抽屉、减少动态效果。独立上下文，放在主页面打开之前跑：主页面一开就在渲染，几个上下文同时渲会把它的自适应画质压到最低档（只降不升），后面的后视镜一项就会失败 ——
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'zh-CN' }), p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(`pageerror(#213): ${e.message}`));
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(`console.error(#213): ${m.text()}`); });
  await p.route('**/fonts.googleapis.com/**', (r) => r.abort());
  const pe = (fn, a) => p.evaluate(fn, a);
  await p.goto(url); await p.waitForFunction(() => typeof G !== 'undefined' && G.UI && G.UI.modal === 'start', null, { timeout: 30000 });
  let k0 = '';
  await step('出发页（#213）：电脑上左侧路书纸不超过 460 px，三个页签，「出发」是唯一的橙色大按钮，「English」是文字按钮', async () => {
    const r = await pe(() => { const sh = document.getElementById('sheet').getBoundingClientRect(), go = document.getElementById('goStart').getBoundingClientRect();
      return { w: sh.width, right: sh.right, garage: document.getElementById('sheet').classList.contains('garage'), tabs: [...document.querySelectorAll('.gtabs [role=tab]')].map(b => b.id), gos: document.querySelectorAll('#sheet .go').length, lang: document.getElementById('goLang').className, goIn: go.bottom <= sh.bottom && go.top >= sh.top, sel: document.querySelector('.gtabs [aria-selected=true]').id, gone: !document.getElementById('gt-car') && !document.getElementById('segVar') }; });
    expect(r.garage && r.w >= 320 && r.w <= 462 && r.right < 640, '面板尺寸不对 ' + JSON.stringify(r));
    expect(r.tabs.join() === 'gt-paint,gt-dims,gt-map' && r.sel === 'gt-paint' && r.gone, '页签不对 ' + JSON.stringify(r));
    expect(r.gos === 1 && r.lang === 'txt' && r.goIn, '按钮层级不对 ' + JSON.stringify(r));
    expect(await pe(() => G.R.drawCalls > 20 && G.R.opaque.length < 5000), '出发页没有画出 3D 画面'); expect(!errors.length, '出发页有报错 ' + errors[0]);
    k0 = await pe(() => Object.keys(G.S).sort().join());
    await p.screenshot({ path: join(out, '213-01-garage-paint.png') });
  });
  await step('出发页（#213）：点「车漆」页签；选中靠勾号和 aria-pressed，不只靠颜色', async () => {
    await p.click('#gt-paint'); await p.click('#rowPaint [data-id="sage"]');
    const a = await pe(() => ({ paint: G.S.paint, vis: ['paint', 'dims', 'map'].map(t => !document.getElementById('gp-' + t).hidden), sel: document.getElementById('gt-paint').getAttribute('aria-selected'), pressed: document.querySelector('#rowPaint [data-id="sage"]').getAttribute('aria-pressed'), tick: getComputedStyle(document.querySelector('#rowPaint [data-id="sage"] em')).visibility, side: G.UI.startSide() }));
    expect(a.paint === 'sage' && a.vis.join() === 'true,false,false' && a.sel === 'true' && a.pressed === 'true' && a.tick === 'visible' && !a.side, '车漆页不对 ' + JSON.stringify(a));
    await p.screenshot({ path: join(out, '213-02-garage-paint.png') });
  });
  await step('出发页（#213）：「尺寸」页车转到侧视；拖车长到 6.4 m，读数、侧视图和标线一致；轴距只挪轮组', async () => {
    await p.click('#gt-dims'); await p.waitForTimeout(1500);
    expect(await pe(() => G.UI.startSide()), '尺寸页没要求侧视');
    const box = await p.locator('#gsL').boundingBox(); await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await p.mouse.down(); await p.mouse.move(box.x + box.width - 1, box.y + box.height / 2, { steps: 6 }); await p.mouse.up();
    const r = await pe(() => { const s = document.querySelector('#gBlue svg'); return { d: G.UI.gar.d, gv: document.getElementById('gvL').textContent, svgL: +s.dataset.l, txt: s.textContent, wbPx: +s.dataset.fa - +s.dataset.ra }; });
    expect(r.d.L === 6.4 && r.gv === '6.4 m' && r.svgL === 6.4 && r.txt.includes('车长 6.4 m'), '拖车长后读数不一致 ' + JSON.stringify(r));
    expect(Math.abs(r.wbPx - r.d.WB * 44) < 0.5 && r.txt.includes('轴距 ' + G_fmt(r.d.WB) + ' m'), '轴距标线和读数不一致 ' + JSON.stringify(r));
    await p.screenshot({ path: join(out, '213-03-garage-dims.png') });
  });
  await step('出发页（#213）：键盘细调——Shift+方向键 5 步；轴距 ≤ 车长 − 1.9 两边都停住并写原因；车高方向键直接换档', async () => {
    await p.focus('#gsWB'); await p.keyboard.press('Shift+ArrowRight'); await p.keyboard.press('Shift+ArrowRight');
    await p.focus('#gsL'); for (let i = 0; i < 3; i++) await p.keyboard.press('Shift+ArrowLeft');
    const a = await pe(() => ({ d: G.UI.gar.d, why: document.getElementById('gWhy').textContent, focus: document.activeElement.id, ring: getComputedStyle(document.activeElement).outlineStyle }));
    expect(a.d.WB === 3.8 && a.d.L === 5.7 && /车长停在 5\.7 m/.test(a.why), '约束没停住 ' + JSON.stringify(a));
    expect(a.focus === 'gsL' && a.ring !== 'none', '焦点看不见 ' + JSON.stringify(a));
    await p.focus('#gsH'); await p.keyboard.press('ArrowRight');
    const b = await pe(() => ({ v: G.S.variant, h: G.UI.gar.d.H, name: document.getElementById('gVar').textContent, playing: G.playing }));
    expect(b.v === 2 && b.h === 3.05 && /眉檐/.test(b.name) && !b.playing, '车高方向键没换到眉檐 ' + JSON.stringify(b));
    await p.keyboard.press('ArrowLeft');
    const c = await pe(() => ({ v: G.S.variant, h: G.UI.gar.d.H, name: document.getElementById('gVar').textContent, playing: G.playing }));
    expect(c.v === 1 && c.h === 2.8 && /高顶/.test(c.name) && !c.playing, '车高方向键没换到高顶 ' + JSON.stringify(c));
    await p.keyboard.press('Enter'); expect(!(await pe(() => G.playing)), '焦点在滑杆上按回车就出发了');
    await p.screenshot({ path: join(out, '213-04-garage-limit.png') });
  });
  await step('出发页（#213）：拖车高松手吸附到最近一档并写入存档车型', async () => {
    const box = await p.locator('#gsH').boundingBox(), y = box.y + box.height / 2; await p.mouse.move(box.x + box.width * 0.55, y); await p.mouse.down(); await p.mouse.move(box.x + box.width * 0.08, y, { steps: 5 }); await p.mouse.up();
    const r = await pe(() => ({ v: G.S.variant, h: G.UI.gar.d.H, gv: document.getElementById('gvH').textContent, name: document.getElementById('gVar').textContent }));
    expect(r.v === 0 && r.h === 2.5 && r.gv === '2.5 m' && /低顶/.test(r.name), '车高没吸附到低顶 ' + JSON.stringify(r));
  });
  await step('出发页：3D 车跟着三根滑杆实时变，后轮跟轴距走；尺寸页挡在镜头前的东西淡出，离开就恢复', async () => {
    await p.click('#gt-dims'); await p.waitForTimeout(1200);
    const seen = (fn) => pe(fn), rear = () => pe(() => { const R = G.R, o = R.draw, z = []; const C = G.Car; R.draw = (m, M, q) => { if (m === G.MD.wheel) z.push(+((M[12] - C.x) * Math.sin(C.yaw) + (M[14] - C.z) * Math.cos(C.yaw)).toFixed(2)); }; C.draw(G.env || { night: 0 }, false); R.draw = o; return z.slice(0, 4); });
    const set = async (L, H, WB) => { await pe(([L, H, WB]) => { const g = G.UI.gar, D = G.Dims; g.d = D.defaults(G.S.variant); g.d = D.set(g.d, L >= 5.6 ? 'L' : 'WB', L >= 5.6 ? L : WB); g.d = D.set(g.d, L >= 5.6 ? 'WB' : 'L', L >= 5.6 ? WB : L); g.d = D.set(g.d, 'H', H); G.UI.drawDims(); }, [L, H, WB]); await p.waitForTimeout(500); };
    await set(6.4, 3.05, 3.8); let z = await rear(); expect(z.length === 4 && Math.abs(z[0] - 1.75) < 0.03 && Math.abs(z[2] + 2.05) < 0.03, '3D 后轮没跟着轴距走 ' + JSON.stringify(z)); await p.screenshot({ path: join(out, '120-dims-long.png') });
    await set(5, 2.5, 3); z = await rear(); expect(Math.abs(z[2] + 1.25) < 0.03, '3D 后轮没跟着轴距走（短）' + JSON.stringify(z)); await p.screenshot({ path: join(out, '121-dims-short.png') });
    const cut = await seen(() => new Promise(res => { const o = G.R.flush; G.R.flush = function (cam) { G.R.flush = o; res({ k: cam.cut ? cam.cut.k : 0, want: !!G.blockers(cam.pos, G.Car), err: G.R.gl.getError() }); return o.apply(this, arguments); }; })); expect(cut.err === 0 && (cut.want ? cut.k > 0.9 : cut.k === 0), '尺寸页没有淡出遮挡 ' + JSON.stringify(cut));
    await p.click('#gt-paint'); await p.waitForTimeout(1500); const off = await seen(() => new Promise(res => { const o = G.R.flush; G.R.flush = function (cam) { G.R.flush = o; res(cam.cut ? cam.cut.k : 0); return o.apply(this, arguments); }; })); expect(off < 0.05, '离开尺寸页没有恢复 ' + off);
  });
  await step('出发页（#213）：尺寸只预览——G.S 没有新字段，存档里没有车长 / 轴距；「恢复默认」回到 5.6 / 当前档 / 3.4；刷新后也回到默认', async () => {
    const r = await pe(() => { G.save(); const raw = localStorage.getItem('manmankai.save.v1') || ''; return { keys: Object.keys(G.S).sort().join(), raw: /"(L|WB|gar|dims)"/.test(raw), vanL: G.VAN.L, vanWB: G.VAN.WB }; });
    expect(r.keys === k0, 'G.S 字段变了 ' + r.keys);
    expect(!r.raw && r.vanL === 5.6 && r.vanWB === 3.4, '尺寸写进了存档或改了车 ' + JSON.stringify(r));
    await p.click('#gt-dims'); await p.click('#gReset'); const d = await pe(() => G.UI.gar.d); expect(d.L === 5.6 && d.H === 2.5 && d.WB === 3.4, '恢复默认不对 ' + JSON.stringify(d));
    await pe(() => { const g = G.UI.gar; g.d = G.Dims.set(G.Dims.set(g.d, 'L', 6.2), 'WB', 3.8); });
    await p.reload(); await p.waitForFunction(() => typeof G !== 'undefined' && G.UI && G.UI.modal === 'start', null, { timeout: 30000 });
    const e = await pe(() => ({ d: G.UI.gar.d, tab: G.UI.gar.tab, v: G.S.variant, paint: G.S.paint }));
    expect(e.d.L === 5.6 && e.d.WB === 3.4 && e.tab === 'paint', '刷新后尺寸没回到默认 ' + JSON.stringify(e));
    expect(e.v === 0 && e.paint === 'sage', '刷新后车型 / 车漆丢了（G.save 写过）' + JSON.stringify(e));
  });
  await ctx.close();
  const m = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'zh-CN', reducedMotion: 'reduce' }), q = await m.newPage();
  q.on('pageerror', (e) => errors.push(`pageerror(#213 手机): ${e.message}`)); await q.route('**/fonts.googleapis.com/**', (r) => r.abort());
  await q.goto(url); await q.waitForFunction(() => typeof G !== 'undefined' && G.UI && G.UI.modal === 'start', null, { timeout: 30000 }); await q.waitForTimeout(600);
  await step('出发页（#213）手机竖屏 390×844：下面是抽屉（不高于 56%），上面看车；抽屉能收起，主按钮一直在屏内；减少动态效果时没有过渡和弹跳', async () => {
    const r = await q.evaluate(() => { const sh = document.getElementById('sheet').getBoundingClientRect(), go = document.getElementById('goStart').getBoundingClientRect(); return { top: sh.top, bottom: sh.bottom, w: sh.width, go: [go.top, go.bottom] }; });
    expect(Math.abs(r.bottom - 844) < 2 && r.top >= 844 * 0.44 && r.w >= 388, '手机抽屉位置不对 ' + JSON.stringify(r));
    expect(r.go[0] > r.top && r.go[1] <= 844, '主按钮不在屏内 ' + JSON.stringify(r));
    await q.screenshot({ path: join(out, '213-05-mobile-paint.png') });
    await q.tap('#gt-dims'); await q.waitForTimeout(300);
    const box = await q.locator('#gsWB').boundingBox(); await q.locator('#gsWB').scrollIntoViewIfNeeded();
    const b2 = await q.locator('#gsWB').boundingBox(); await q.touchscreen.tap(b2.x + 3, b2.y + b2.height / 2);   // 手指点卷尺最左端
    const a = await q.evaluate(() => { const bl = document.getElementById('gBlue').getBoundingClientRect(), sh = document.getElementById('sheet').getBoundingClientRect(); return { wb: G.UI.gar.d.WB, gv: document.getElementById('gvWB').textContent, blue: bl.bottom > sh.top && bl.top < 844, mark: getComputedStyle(document.querySelector('.gtabs .gmark')).transitionDuration, anim: getComputedStyle(document.querySelector('#gt-dims svg')).animationName, side: G.UI.startSide() }; });
    expect(box && a.wb === 3.0 && a.gv === '3.0 m' && a.side, '手机上拖轴距不对 ' + JSON.stringify(a));
    expect(a.blue, '手机上拖滑杆时看不到侧视图 ' + JSON.stringify(a));
    expect(a.mark === '0s' && a.anim === 'none', '减少动态效果时还有动画 ' + JSON.stringify(a));
    await q.screenshot({ path: join(out, '213-06-mobile-dims.png') });
    await q.tap('#gFold'); await q.waitForTimeout(150);
    const f = await q.evaluate(() => { const sh = document.getElementById('sheet').getBoundingClientRect(), go = document.getElementById('goStart').getBoundingClientRect(); return { h: sh.height, body: getComputedStyle(document.querySelector('.gbody')).display, go: go.bottom <= 844 && go.height > 30, exp: document.getElementById('gFold').getAttribute('aria-expanded') }; });
    expect(f.body === 'none' && f.h < 844 * 0.3 && f.go && f.exp === 'false', '抽屉收不起来 ' + JSON.stringify(f));
    await q.screenshot({ path: join(out, '213-07-mobile-fold.png') });
    await q.tap('#gt-paint'); expect(await q.evaluate(() => getComputedStyle(document.querySelector('.gbody')).display !== 'none'), '点页签没把抽屉展开');
  });
  await m.close();
  // #252：首访竖屏不截断。中文、英文各看两个尺寸：介绍完整、「出发」在屏内；中文「车漆」页不用滚动，选中色块看得全
  for (const [w, h] of [[390, 844], [360, 640]]) for (const loc of ['zh-CN', 'en-US']) await step(`出发页竖屏 ${w}×${h} ${loc}：介绍不截断、「出发」在屏内（#252）`, async () => {
    const c = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, locale: loc, reducedMotion: 'reduce' }), v = await c.newPage();
    try {
      await v.route('**/fonts.googleapis.com/**', (r) => r.abort());
      await v.goto(url); await v.waitForFunction(() => typeof G !== 'undefined' && G.UI && G.UI.modal === 'start', null, { timeout: 30000 }); await v.waitForTimeout(300);
      const r = await v.evaluate(() => { const q = (s) => document.querySelector(s), l = q('.sheet .lead'), b = q('.gbody'), bb = b.getBoundingClientRect(), on = q('#rowPaint .gpaint.on').getBoundingClientRect(), go = q('#goStart').getBoundingClientRect(), tb = q('.gtabs').getBoundingClientRect();
        return { lead: [l.clientHeight, l.scrollHeight], leadEnd: l.getBoundingClientRect().bottom, tabs: tb.top, body: [b.clientHeight, b.scrollHeight], on: on.top >= bb.top && on.bottom <= bb.bottom, go: [go.top, go.bottom], top: q('#sheet').getBoundingClientRect().top, tabsN: document.querySelectorAll('.gtabs [role=tab]').length, gone: !document.getElementById('gt-car') }; });
      expect(r.lead[1] <= r.lead[0] + 1 && r.leadEnd <= r.tabs, '开头介绍被截断 ' + JSON.stringify(r));
      expect(r.go[0] > 0 && r.go[1] <= h, '「出发」不在屏内 ' + JSON.stringify(r)); expect(r.top >= h * 0.36, '抽屉太高，看不到车 ' + JSON.stringify(r));
      expect(r.tabsN === 3 && r.gone, '页签不是三个 ' + JSON.stringify(r));
      expect(r.on, '选中车漆没露全 ' + JSON.stringify(r)); if (loc === 'zh-CN') expect(r.body[1] <= r.body[0] + 4, '「车漆」页要滚动才看得全 ' + JSON.stringify(r));
      await v.screenshot({ path: join(out, `252-start-${w}x${h}-${loc}.png`) });
    } finally { await c.close(); }
  });
}
// —— 圣诞地图包（public/vanlife/js/xmas.js）：出发页「地图」页签里激活，场景当场换；骑驯鹿；关掉回到原样。独立上下文，跑完就关 ——
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'zh-CN' }), p = await ctx.newPage(), pe = (fn, a) => p.evaluate(fn, a), ps = (n) => p.screenshot({ path: join(out, n + '.png') });
  p.on('pageerror', (e) => errors.push(`pageerror(圣诞): ${e.message}`));
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(`console.error(圣诞): ${m.text()}`); });
  await p.route('**/fonts.googleapis.com/**', (r) => r.abort());
  const ready = (q) => q.waitForFunction(() => typeof G !== 'undefined' && G.UI && G.UI.modal === 'start', null, { timeout: 30000 });
  await p.goto(url); await ready(p);
  await step('圣诞地图包：默认关；点「地图 → 圣诞雪谷」后雪景、装扮、涂鸦马上生效，两个开关可单独关', async () => {
    const a = await pe(() => ({ on: G.Xmas.on, pack: G.S.pack, dot: !!document.querySelector('#gt-map .gdot') }));
    expect(!a.on && a.pack === '' && a.dot, '默认就开了，或页签没有提示点 ' + JSON.stringify(a));
    await p.click('#gt-map'); await p.click('#rowPack [data-id="xmas"]'); await p.waitForTimeout(900);
    const b = await pe(() => ({ on: G.Xmas.on, pack: G.S.pack, opts: !document.getElementById('gXmas').hidden, santa: G.MD.chars[0] === G.Xmas.ms.santa, mount: document.querySelector('#gXmas [name=gmount]:checked').value, pressed: document.querySelector('#rowPack [data-id="xmas"]').getAttribute('aria-pressed'), over: (() => { const t = document.querySelector('.gtabs'); return [...t.querySelectorAll('button')].some(x => x.scrollWidth > x.clientWidth + 1); })() }));
    expect(b.on && b.pack === 'xmas' && b.opts && b.santa && b.mount === 'sleigh' && b.pressed === 'true', '激活没生效 ' + JSON.stringify(b)); expect(!b.over, '三个页签的字放不下 ' + JSON.stringify(b));
    await ps('90-xmas-start');
    await p.click('#gXmas [data-k="suit"]'); expect(await pe(() => G.MD.chars[0] === G.Xmas.plain && G.S.xmas.suit === 0), '装扮关不掉'); await p.click('#gXmas [data-k="suit"]');
    await p.click('#gXmas [value="deer"]'); await p.waitForTimeout(1200); await ps('122-xmas-pick-deer'); await p.click('#gt-dims'); await p.waitForTimeout(1200); await ps('123-xmas-dims-clear'); await p.click('#gt-map');
  });
  await step('圣诞地图包：选单骑驯鹿，点「出发」就骑在驯鹿上；默认是雪橇', async () => {
    // 每种坐骑一个全新的上下文：同一个上下文第二次打开算回访，会先翻开「你不在的时候」，画册开着时没有操作提示
    for (const k of ['deer', 'sleigh']) { const c = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'zh-CN' }); try { const v = await c.newPage(); await v.route('**/fonts.googleapis.com/**', (r) => r.abort()); await v.goto(url); await ready(v); await v.evaluate(() => { localStorage.clear(); }); await v.click('#gt-map'); await v.click('#rowPack [data-id="xmas"]'); if (k === 'deer') await v.click('#gXmas [value="deer"]'); else await v.click('#gXmas [value="sleigh"]'); await v.click('#goStart'); await v.waitForFunction(() => G.playing && G.UI.prompts.length > 0, null, { timeout: 15000 }).catch(() => {}); await v.waitForTimeout(700);   // 机器慢时一帧要很久：等提示真的出来，不靠固定时间
      const r = await v.evaluate(() => ({ mode: G.Me.mode, mount: G.S.xmas.mount, p: G.UI.prompts.map(x => x.t).join() })); expect(r.mode === 'deer' && r.mount === k && (k === 'deer' ? /从驯鹿上下来/ : /从雪橇上下来/).test(r.p), '出发后没骑在选的坐骑上 ' + JSON.stringify(r)); expect(await v.evaluate(() => getComputedStyle(document.getElementById('dash')).display === 'none'), '骑着坐骑还有仪表盘'); await v.waitForTimeout(700); await v.screenshot({ path: join(out, `124-xmas-begin-${k}.png`) }); const hid = await v.evaluate(() => { const T = G.Xmas.TREE, p = G.Cam.pos, F = G.Cam.focus, dx = F[0] - p[0], dz = F[2] - p[2], n = Math.hypot(dx, dz), a = ((T.x - p[0]) * dx + (T.z - p[2]) * dz) / n, l = Math.abs((T.x - p[0]) * dz - (T.z - p[2]) * dx) / n; return { block: a < n - 0.5 && a > -1 && l < 1.5, k: G.Xmas.cutK }; }); expect(!hid.block || hid.k > 0.9, '圣诞树挡着镜头 ' + JSON.stringify(hid)); } finally { await c.close(); } }
    await p.click('#gXmas [value="sleigh"]');
  });
  await step('圣诞地图包：下来以后走到驯鹿雪橇旁按 E 再坐上去（默认坐骑），W + Shift 奔驰，空格跳，再按 E 下来', async () => {
    await p.click('#gFold').catch(() => {}); await pe(() => G.begin()); await p.waitForTimeout(400);
    await pe(() => { const Me = G.Me, D = G.Xmas.deer; G.S.guideDone = true; G.S.clock = 14; G.UI.close(); Me.tr = null; Me.mode = 'walk'; Me.x = D.x + 1.6; Me.z = D.z + 1.7; Me.y = G.W.h(Me.x, Me.z); Me.yaw = 0.8; G.Cam.mode = 0; G.Cam.yaw = 0.6; G.Cam.dist = 9; G.Cam.snap = true; });
    await p.waitForFunction(() => G.UI.prompts.some(x => x.k === 'E' && /驯鹿雪橇/.test(x.t)), null, { timeout: 15000 }).catch(() => {}); await p.waitForTimeout(500); expect(await pe(() => G.UI.prompts.some(x => x.k === 'E' && /驯鹿雪橇/.test(x.t))), '走到驯鹿雪橇旁没有提示 ' + JSON.stringify(await pe(() => G.UI.prompts.map(x => x.t)))); await ps('91-xmas-camp');
    await p.keyboard.press('e'); await p.waitForTimeout(500); expect(await pe(() => G.Me.mode === 'deer'), '按 E 没骑上');
    await pe(() => { const D = G.Xmas.deer; D.x = 0.8; D.z = -24; D.y = G.W.h(D.x, D.z); D.yaw = 0; Object.assign(G.Xmas.sl, { x: 0.8, z: -26.75, yaw: 0 }); G.Cam.snap = true; });
    await p.keyboard.down('Shift'); await p.keyboard.down('w'); let top = 0; for (let i = 0; i < 12; i++) { await p.waitForTimeout(120); top = Math.max(top, await pe(() => G.Xmas.deer.v)); if (i === 6) await ps('92-xmas-gallop'); }
    await pe(() => { G.Xmas.jump(); }); let air = 0; for (let i = 0; i < 4; i++) { await p.waitForTimeout(60); air = Math.max(air, await pe(() => G.Xmas.deer.j)); } await p.keyboard.up('w'); await p.keyboard.up('Shift');
    expect(top > 6.5, '奔驰不够快 ' + top); expect(air > 0.05, '没跳起来 ' + air);
    // 倒车打方向：走弧线，不横着甩，不折叠（2026-12-24 试玩反馈）
    await pe(() => { const D = G.Xmas.deer; D.v = 0; D.j = D.vj = 0; D.x = 0.8; D.z = 2; D.yaw = 0; Object.assign(G.Xmas.sl, { x: 0.8, z: -0.75, yaw: 0, j: 0 }); G.Cam.pitch = 0.45; G.Cam.dist = 9; G.Cam.off = 0.7; G.Cam.snap = true; });
    await p.keyboard.down('s'); await p.keyboard.down('a'); await p.waitForTimeout(1500); await ps('92b-xmas-reverse'); const rv = await pe(() => { const D = G.Xmas.deer, S = G.Xmas.sl; return { v: D.v, fold: Math.abs(G.angDiff(S.yaw, D.yaw)), z: S.z }; }); await p.keyboard.up('a'); await p.keyboard.up('s'); await pe(() => G.Cam.reset());
    expect(rv.v < -0.3 && rv.z < -0.85 && rv.fold < 0.7, '雪橇倒车不对 ' + JSON.stringify(rv));
    await pe(() => { const D = G.Xmas.deer; D.v = 0; D.j = D.vj = 0; D.x = 1; D.z = 14; D.y = G.W.h(1, 14); D.yaw = 2.6; Object.assign(G.Xmas.sl, { x: -0.4, z: 16.4, yaw: 2.6 }); G.S.clock = 20.8; G.Cam.snap = true; }); await p.waitForTimeout(700); await ps('93-xmas-night');
    await pe(() => { const D = G.Xmas.deer; G.S.clock = 11; D.v = 9; D.run = 1; D.ph = 1; D.x = 1; D.z = -10; D.yaw = 0; Object.assign(G.Xmas.sl, { x: 1, z: -12.75, yaw: 0 }); G.Cam.off = 1.35; G.Cam.pitch = 0.2; G.Cam.dist = 7; G.Cam.snap = true; }); await p.waitForTimeout(150); await ps('94-xmas-ride-side'); await pe(() => { G.Cam.reset(); G.Xmas.deer.v = 0; });
    await p.waitForTimeout(700); await p.keyboard.press('e'); await p.waitForTimeout(200); expect(await pe(() => G.Me.mode === 'walk'), '按 E 没下来');
  });
  await step('圣诞地图包：奔驰时按住空格飞起来，往房车丢礼物，H 是 HO HO HO，按住 S 降落', async () => {
    await pe(() => { const Me = G.Me, X = G.Xmas, D = X.deer; G.UI.close(); G.S.clock = 15; Me.tr = null; Me.mode = 'walk'; Me.x = D.x + 1; Me.z = D.z; X.mount(); D.x = 0.8; D.z = -30; D.y = G.W.h(0.8, -30); D.yaw = 0; D.v = 10; Object.assign(X.sl, { x: 0.8, z: -32.75, yaw: 0 }); G.Cam.reset(); G.Cam.snap = true; });
    await p.keyboard.down('Shift'); await p.keyboard.down('w'); await p.keyboard.down(' '); let fly = false; for (let i = 0; i < 25 && !fly; i++) { await p.waitForTimeout(80); fly = await pe(() => G.Xmas.flying()); } expect(fly, '按住空格没飞起来 ' + JSON.stringify(await pe(() => ({ v: G.Xmas.deer.v, j: G.Xmas.deer.j, hold: G.Xmas.deer.hold })))); await p.keyboard.up(' ');
    await pe(() => { const E = { th: 1, st: 0, run: true, brake: false }; for (let i = 0; i < 24; i++) G.Me.update(0.033, E); G.Cam.snap = true; }); await p.waitForTimeout(300); await ps('100-xmas-fly'); await p.keyboard.up('w'); await p.keyboard.up('Shift');
    // 飞到一辆停着的房车上空，按 E 丢礼物
    await pe(() => { const X = G.Xmas, D = X.deer; let e = G.Guests.list.find(e => e.st === 'parked' && !e.friend); if (!e) { e = G.Guests.list.find(e => e.p.id === 'g2'); G.Guests.arrive(e); e.st = 'parked'; e.x = e.p.x; e.z = e.p.z; e.yaw = e.p.yaw; e.pop = 1; } e.xg = null; e.t = 9000; window.__fe = e; window.__fg = G.S.xmas.gifts; D.x = e.x; D.z = e.z - 5; D.yaw = 0; D.v = 7; D.fly = 1; D.fy = G.W.h(e.x, e.z) + 10; Object.assign(X.sl, { x: D.x, z: D.z - 2.75, yaw: 0, fy: D.fy }); X.coolT = 0; G.Cam.pitch = 0.6; G.Cam.dist = 12; G.Cam.snap = true; });
    await p.waitForTimeout(250); const pr = await pe(() => (G.UI.prompts[0] || {}).t || ''); expect(/丢.*给/.test(pr), '房车上空没有丢礼物的提示 ' + pr); await p.keyboard.press('e'); await p.waitForTimeout(250); await ps('101-xmas-drop');
    const got = await pe(() => { for (let i = 0; i < 120 && G.Xmas.drops.length; i++) G.Xmas.falling(0.033); return { n: G.S.xmas.gifts - window.__fg, xg: window.__fe.xg === window.__fe.g }; }); expect(got.n === 1 && got.xg, '礼物没落到房车上 ' + JSON.stringify(got));
    await p.keyboard.press('h'); await p.waitForTimeout(250); expect(await pe(() => G.UI.bubbles.some(b => /HO HO HO/.test(b.el.textContent))), '按 H 没有 HO HO HO'); await ps('102-xmas-hoho');
    const land = await pe(() => { for (let i = 0; i < 1200 && G.Xmas.deer.fly; i++) G.Me.update(0.033, { th: -1, st: 0, run: false, brake: false }); return { fly: G.Xmas.deer.fly, j: G.Xmas.deer.j }; }); expect(!land.fly && land.j === 0, '按住 S 没落地 ' + JSON.stringify(land));
    await pe(() => { G.Xmas.dismount(true); G.Xmas.home(); G.Cam.reset(); });
  });
  await step('圣诞地图包：车身两侧和车尾的涂鸦、车顶彩灯；坐进车里看不到雪', async () => {
    const view = async (off, n) => { await pe((o) => { const Me = G.Me, C = G.Car; Me.tr = null; Me.mode = 'drive'; C.v = 0; G.S.clock = 11; G.Cam.mode = 0; G.Cam.off = o; G.Cam.pitch = 0.2; G.Cam.dist = 8; G.Cam.snap = true; }, off); await p.waitForTimeout(350); await ps(n); };
    await view(1.45, '95-xmas-van-a'); await view(-1.45, '95-xmas-van-b'); await view(0.35, '95-xmas-van-rear');
    const n = await pe(() => { G.Cam.reset(); G.Cam.mode = 1; G.Cam.snap = true; const C = G.Car, a = new Float32Array(2400 * 8), k = G.Xmas.fill(a, 0, 2400, G.R && [C.x, C.rootY + 2, C.z]); let bad = 0; for (let i = 0; i < k; i++) { const x = a[i * 8] - C.x, z = a[i * 8 + 2] - C.z, c = Math.cos(C.yaw), s = Math.sin(C.yaw); if (Math.abs(x * c - z * s) < 1 && Math.abs(x * s + z * c) < 2.8 && a[i * 8 + 1] < C.rootY + 2.6) bad++; } return { k, bad }; });
    expect(n.k > 200 && n.bad === 0, '雪片数不对或飘进车里 ' + JSON.stringify(n)); await p.waitForTimeout(400); await ps('96-xmas-cockpit');
  });
  await step('圣诞地图包：选择跟着存档；重新打开还在，切回「平日」就恢复原样', async () => {
    await pe(() => G.save()); await p.reload(); await ready(p); const a = await pe(() => ({ on: G.Xmas.on, mode: G.Me.mode })); expect(a.on && a.mode === 'drive', '重新打开后地图包没了 ' + JSON.stringify(a));
    await p.click('#gt-map'); await p.click('#rowPack [data-id=""]'); await p.waitForTimeout(400);
    const b = await pe(() => ({ on: G.Xmas.on, k: G.Xmas.snowK(), me: G.MD.chars[0] === G.Xmas.plain, saved: JSON.parse(localStorage.getItem('manmankai.save.v1')).pack, opts: document.getElementById('gXmas').hidden })); expect(!b.on && b.k === 0 && b.me && b.saved === '' && b.opts, '切回平日没恢复 ' + JSON.stringify(b)); await ps('97-xmas-off');
  });
  await ctx.close();
  for (const [w, h, loc] of [[390, 844, 'zh-CN'], [360, 640, 'en-US']]) await step(`圣诞地图包手机竖屏 ${w}×${h} ${loc}：页签放得下、「出发」在屏内；触屏驾雪橇有「奔驰」和「跳」`, async () => {
    const c = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, locale: loc }), v = await c.newPage(); v.on('pageerror', (e) => errors.push(`pageerror(圣诞手机): ${e.message}`));
    try {
      await v.route('**/fonts.googleapis.com/**', (r) => r.abort()); await v.goto(url); await ready(v);
      await v.tap('#gt-map'); await v.tap('#rowPack [data-id="xmas"]'); await v.waitForTimeout(700);
      const r = await v.evaluate(() => { const go = document.getElementById('goStart').getBoundingClientRect(); return { over: [...document.querySelectorAll('.gtabs button')].filter(x => x.scrollWidth > x.clientWidth + 1).map(x => x.id), go: [go.top, go.bottom], wide: document.documentElement.scrollWidth }; });
      expect(!r.over.length && r.go[0] > 0 && r.go[1] <= h && r.wide <= w, '页签溢出或「出发」不在屏内 ' + JSON.stringify(r)); await v.screenshot({ path: join(out, `98-xmas-start-${w}.png`) });
      await v.tap('#goStart'); await v.waitForTimeout(400); await v.evaluate(() => { const Me = G.Me, D = G.Xmas.deer; G.S.guideDone = true; Me.tr = null; Me.mode = 'walk'; Me.x = D.x - 1; Me.z = D.z; G.Xmas.mount(); D.x = 0.8; D.z = -14; D.yaw = 0; D.v = 8; Object.assign(G.Xmas.sl, { x: 0.8, z: -16.75, yaw: 0 }); G.Cam.snap = true; }); await v.waitForTimeout(500);
      const t = await v.evaluate(() => ({ run: document.getElementById('tB').textContent, up: document.getElementById('tT').textContent, ho: document.getElementById('tF').textContent, p: G.UI.prompts.map(x => x.s || x.t), touch: G.touchUI() })); expect(t.touch && /奔驰|Gallop/.test(t.run) && /飞|升高|Fly|Climb/.test(t.up) && t.ho === 'HO HO', '触屏骑乘按钮不对 ' + JSON.stringify(t)); await v.screenshot({ path: join(out, `99-xmas-ride-${w}.png`) });
      // 两根手指：左手一直推着摇杆，右手依次按「奔驰」（轻点锁住）、HO HO、升空、丢礼物，每一下都要生效，摇杆不能断
      const cdp = await c.newCDPSession(v), at = (id) => v.evaluate((i) => { const b = document.getElementById(i).getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; }, id);
      const s0 = await at('stick'), L = { x: s0.x, y: s0.y - 50, id: 1 }, touch = (type, pts, ts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts, ...(ts ? { timestamp: ts } : {}) });
      const st = () => v.evaluate(() => ({ th: G.inp.th, run: G.inp.run, lk: document.getElementById('tB').classList.contains('lk'), fly: G.Xmas.flying(), drops: G.Xmas.drops.length, ho: G.UI.bubbles.some(b => /HO HO HO/.test(b.el.textContent)), e: document.getElementById('tE').textContent }));
      const tap = async (id, ms) => { const q = { ...(await at(id)), id: 2 }; const t0 = Date.now() / 1000; await touch('touchStart', [L, q], t0); await v.waitForTimeout(ms); await touch('touchEnd', [q], t0 + ms / 1000); await v.waitForTimeout(120); return st(); };   // 只抬第二根：touchEnd 里写它；touchMove 里漏掉它并不会松开
      await touch('touchStart', [L]); await v.waitForTimeout(250); const r1 = await tap('tB', 60), r2 = await tap('tF', 60), r3 = await tap('tT', 900), r4 = await tap('tE', 60);
      expect([r1, r2, r3, r4].every(q => q.th > 0.5) && r1.lk && r1.run && r2.ho && r3.fly && r4.drops > 0, '两根手指同时操作不行 ' + JSON.stringify([r1, r2, r3, r4])); await v.screenshot({ path: join(out, `130-two-thumbs-${w}.png`) });
      await touch('touchEnd', []); await v.waitForTimeout(250); const r5 = await st(); expect(!r5.lk && !r5.run && Math.abs(r5.th) < 0.01, '松开后还在跑 ' + JSON.stringify(r5));
      // 手机菜单：每一项够大、不出屏，点别处就收起；横屏也一样
      for (const [vw, vh] of [[w, h], [844, 390]]) {
        await v.setViewportSize({ width: vw, height: vh }); await v.waitForTimeout(400); await v.tap('#bMore'); await v.waitForTimeout(100); await v.waitForFunction(() => document.getElementById('btns').getAnimations({ subtree: true }).every(x => x.playState === 'finished'), null, { timeout: 8000 });   // 等展开动画真的停下再量
        const q = await v.evaluate(() => [...document.querySelectorAll('#btns .tb')].map(b => { const k = b.getBoundingClientRect(); return [b.id, k.width, k.height, k.left, k.right, k.bottom, b.scrollWidth > b.clientWidth + 1]; })); expect(q.length >= 7 && q.every(k => k[1] >= 44 && k[2] >= 40 && k[3] >= 0 && k[4] <= vw && k[5] <= vh && !k[6]), '手机菜单放不下 ' + JSON.stringify(q));
        await v.screenshot({ path: join(out, `131-phone-menu-${vw}.png`) }); { // 字和底色的对比度：每个菜单按钮都要读得清（WCAG 4.5）
          const lo = await v.evaluate(() => { const P = (c) => { const m = c.match(/[\d.]+/g).map(Number); return m.length < 4 ? [...m, 1] : m; }, over = (t, b) => [0, 1, 2].map(i => t[i] * t[3] + b[i] * (1 - t[3])), L = (c) => { const q = c.map(x => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return q[0] * 0.2126 + q[1] * 0.7152 + q[2] * 0.0722; };
            const base = over(P(getComputedStyle(document.getElementById('btns')).backgroundColor), [128, 128, 128]); return [...document.querySelectorAll('#btns .tb')].filter(e => e.offsetWidth).map(e => { const s = getComputedStyle(e), b = L(over(P(s.backgroundColor), base)), t = L(P(s.color).slice(0, 3)); return [e.id, +((Math.max(b, t) + 0.05) / (Math.min(b, t) + 0.05)).toFixed(1)]; }).filter(x => x[1] < 4.5); });
          expect(!lo.length, '手机菜单的字看不清 ' + JSON.stringify(lo)); } await v.touchscreen.tap(vw / 2 - 60, vh - 60); await v.waitForTimeout(150); expect(await v.evaluate(() => !document.getElementById('btns').classList.contains('open')), '点别处菜单没收起'); await v.screenshot({ path: join(out, `132-phone-${vw}.png`) });
      }
    } finally { await c.close(); }
  });
}
// 首次加载：慢网下先看到开车动画，进度只增不减，画面出来就收起；脚本没下到时能点重试
await step('首次加载：慢网有动画和真实进度，画面出来才收起；缺脚本时给重试；字体连不上也不白屏', async () => {
  for (const [w, h, loc] of [[1280, 800, 'zh-CN'], [390, 844, 'zh-CN'], [844, 390, 'en-US']]) {
    const c = await browser.newContext({ viewport: { width: w, height: h }, locale: loc }), v = await c.newPage(), seen = [];
    try {
      await v.route('**/fonts.googleapis.com/**', () => { /* 一直不回：模拟连不上 */ });
      let k = 0; await v.route('**/vanlife/js/*.js', async (r) => { const d = 60 * k++; await new Promise(z => setTimeout(z, d)); await r.continue().catch(() => {}); });
      v.goto(url).catch(() => {}); await v.waitForSelector('#boot .bvan', { timeout: 8000 });
      for (let i = 0; i < 60; i++) { const p = await v.evaluate(() => { const b = document.getElementById('boot'); return b ? +b.getAttribute('aria-valuenow') : -1; }).catch(() => null); if (p === null) continue; if (p < 0) break; seen.push(p); if (i === 5) await v.screenshot({ path: join(out, `140-loading-${w}.png`) }); await v.waitForTimeout(100); }
      expect(new Set(seen).size >= 4 && seen.every((p, i) => !i || p >= seen[i - 1]), '进度没有往前走 ' + seen); await v.waitForFunction(() => !document.getElementById('boot') && G.UI.modal === 'start', null, { timeout: 30000 });
    } finally { await c.close(); }
  }
  const c = await browser.newContext({ locale: 'zh-CN' }), v = await c.newPage(); try { await v.route('**/js/world.js', (r) => r.abort()); v.goto(url).catch(() => {}); await v.waitForSelector('#bootR', { timeout: 15000 }); expect(/再试/.test(await v.textContent('#bootR')), '缺脚本没给重试'); } finally { await c.close(); }
});
await page.goto(url); await page.waitForTimeout(1500);
await step('开场面板与 WebGL2', async () => { expect(await page.locator('#goStart').isVisible(), '没有开场按钮'); expect(await ev(() => !!G.R.gl), 'WebGL2 未初始化'); expect(await ev(() => (document.getElementById('verLine') || {}).textContent || '').then(t => t.includes('v0.13.6')), '开始页末尾没有版本号（#187）'); await shot('01-start'); });
await step('定稿 logo 和标签图标能加载，出发页字标按新图比例显示', async () => {
  const r = await ev(async () => {
    const img = document.querySelector('.sheet.garage .lg img');
    if (img && !img.complete) await new Promise((ok) => { img.onload = img.onerror = ok; });
    const hrefs = [...document.querySelectorAll('link[rel="icon"],link[rel="apple-touch-icon"]')].map((l) => l.getAttribute('href'));
    const box = img ? img.getBoundingClientRect() : { width: 0, height: 0 };
    return { nw: img && img.naturalWidth, nh: img && img.naturalHeight, src: img && (img.currentSrc || img.src), hrefs, w: box.width, h: box.height };
  });
  expect(r.nw === 840 && r.nh === 583, '出发页 logo 没有换成定稿图 ' + JSON.stringify(r));
  expect(r.hrefs.some((h) => /favicon-32\.png/.test(h)) && r.hrefs.some((h) => /apple-touch-icon\.png/.test(h)), '标签图标没换 ' + JSON.stringify(r.hrefs));
  expect(r.h >= 70 && r.w / r.h > 1.3 && r.w / r.h < 1.6, '出发页 logo 比例或高度不对 ' + JSON.stringify(r));
  await shot('01b-start-logo');
});
await step('出发', async () => { await page.click('#goStart'); await page.waitForTimeout(500); expect(await ev(() => G.playing), '未进入游戏'); });
await step('驾驶 40 m 完成第一步主线', async () => {
  const r = await ev(() => { const C = G.Car; for (let i = 0; i < 260; i++) { C.update(0.033, { th: 1, st: 0, brake: false }, true); G.questTick(0.033); } return { q: G.S.quest, v: C.v }; });
  expect(r.q >= 1, '主线没推进'); expect(r.v > 5, '车速过低 ' + r.v);
  await page.keyboard.down('w'); await page.waitForTimeout(1500); await page.keyboard.up('w'); await shot('02-follow');
});
await step('转向灯随方向闪', async () => { const on = await ev(() => { const C = G.Car; let seen = false; for (let i = 0; i < 60; i++) { C.update(0.033, { th: 1, st: 1, brake: false }, true); if (C.sigL && C.blinkOn) seen = true; } return seen; }); expect(on, '左转向灯没亮'); });
await step('夜间大灯自动亮', async () => { const on = await ev(() => { G.S.clock = 22; G.env = G.Env.compute(22); const C = G.Car; for (let i = 0; i < 10; i++) C.update(0.033, { th: 1, st: 0, brake: false }, true); return C.headOn; }); expect(on, '大灯未亮'); await page.waitForTimeout(400); await shot('03-night'); });
await step('座舱视角', async () => { await ev(() => { G.S.clock = 10; G.goHome(); }); await page.keyboard.press('v'); await page.waitForTimeout(500); expect(await ev(() => G.Cam.mode === 1), '未切到座舱'); await shot('04-cockpit'); await page.keyboard.press('v'); expect(await ev(() => G.Cam.mode === 0), 'V 没有切回跟随（#152）'); });
await step('下车、收取铁皮罐', async () => {
  const r = await ev(() => { const C = G.Car; for (let i = 0; i < 30; i++) C.update(0.033, { th: 0, st: 0, brake: true }, true); G.Me.exitVan(); G.S.pending = 120; const g0 = G.S.gold; G.collect(); return { mode: G.Me.mode, d: G.S.gold - g0 }; });
  expect(r.mode === 'walk', '没下车'); expect(r.d === 120, '收取金额不对 ' + r.d); await page.waitForTimeout(400); await shot('05-onfoot');
});
await step('存档写入', async () => { expect(await ev(() => { G.save(); return !!localStorage.getItem('manmankai.save.v1'); }), '无存档'); });
// —— #159 第一步：场景链接 ?scene=、导航链接 ?nav=、agent.json（独立的浏览器上下文，不影响上面这局）——
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'zh-CN' }), p = await ctx.newPage(), KEY = 'manmankai.save.v1';
  p.on('pageerror', (e) => errors.push(`pageerror(场景): ${e.message}`));
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(`console.error(场景): ${m.text()}`); });
  await p.route('**/fonts.googleapis.com/**', (r) => r.abort());
  await p.route('**/scenes/broken.json', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ id: 'broken', place: 'moon', time: '25:00' }) }));
  const open = async (q) => { await p.goto(url + q); await p.waitForFunction(() => typeof G !== 'undefined' && G.Scene && G.Scene.status !== 'loading', null, { timeout: 30000 }); };
  const saved = () => p.evaluate((k) => localStorage.getItem(k), KEY);
  let raw = null;
  await step('场景（#159）：先有一份正式存档', async () => {
    await open(''); await p.click('#goStart'); await p.waitForTimeout(300);
    await p.evaluate(() => { Object.assign(G.S, { day: 4, gold: 1234, clock: 9.5 }); G.S.stamps.lake = 2; G.save(); });
  });
  await step('场景（#159）：agent.json 与 G.PLACES / G.GUIDE / G.UPGRADES 同步，每个场景按 JSON 摆好、顶部有「不会存档」条', async () => {
    await open('?scene=dusk-camp'); raw = await saved();
    expect(raw && JSON.parse(raw).gold === 1234, '正式存档没写进去 ' + raw);
    const agent = await p.evaluate(async () => (await fetch('agent.json', { cache: 'no-cache' })).json());
    const sync = await p.evaluate((a) => {
      const P = G.PLACES(), bad = [], ids = (l) => l.map(x => x.id).join();
      if (Object.keys(P).join() !== ids(a.places)) bad.push('places ' + Object.keys(P).join());
      for (const x of a.places) if (P[x.id] && (P[x.id].name !== x.zh || !!P[x.id].foot !== x.onFoot)) bad.push('place ' + x.id);
      if (G.GUIDE.map(q => q.id).join() !== ids(a.quests.filter(q => q.id !== 'free'))) bad.push('quests ' + G.GUIDE.map(q => q.id).join());
      G.GUIDE.forEach((q, i) => { if (!a.quests[i] || a.quests[i].zh !== q.t) bad.push('quest ' + q.id); });
      // v0.10：引导步骤 id 定义在 game.js 的 G.GUIDE 里，scene.js 不再按位置补；已发出去的场景链接在用这九个 id
      if (G.GUIDE.map(q => q.id).join() !== 'drive,steer,horn,wood,home,fire,greet,jar,shop' || 'QUEST_IDS' in G.Scene) bad.push('guide ids ' + G.GUIDE.map(q => q.id).join());
      if (G.UPGRADES.map(u => u.id).join() !== ids(a.upgrades)) bad.push('upgrades');
      if (Object.keys(G.SIGHTS).join() !== ids(a.sights)) bad.push('sights');
      return bad;
    }, agent);
    expect(!sync.length, 'agent.json 和代码不同步（node scripts/gen-agent-json.mjs）：' + sync.join('；'));
    expect(agent.scenes.length >= 5, '场景不到 5 个');
    const bad = [];
    for (const s of agent.scenes) {
      await open('?scene=' + s.id);
      const r = await p.evaluate(async (id) => {
        const d = await (await fetch('scenes/' + id + '.json', { cache: 'no-cache' })).json(), sn = G.Scene.snap || {}, P = G.PLACES()[d.place], [h, m] = d.time.split(':').map(Number);
        return { st: G.Scene.status, err: G.Scene.errors, sandbox: G.SANDBOX, playing: G.playing, bar: (document.getElementById('sceneMsg') || {}).textContent || '', btn: !!document.getElementById('sceneHome'),
          ok: { place: Math.hypot(sn.x - P.x, sn.z - P.z) < 0.5, foot: !!P.foot === (sn.mode === 'walk'), time: Math.abs(sn.clock - (h + m / 60)) < 0.01, day: sn.day === d.day, gold: sn.gold === (d.gold != null ? d.gold : 1000),
            quest: sn.quest === d.quest, visitors: (sn.visitors || []).filter(v => v.st === 'parked').length === (d.visitors || 0), wood: sn.wood === (d.wood || 0), fire: sn.fire === !!d.fire, awning: sn.awning === !!d.awning, carpool: !d.carpool || sn.ride,
            gift: G.S.gift.last === '' && G.S.gift.streak === 0 && G.S.gold === sn.gold, giftToast: ![...document.querySelectorAll('#plist .toast')].some(x => /见面礼/.test(x.textContent)) } };   // v0.10：场景不发第一天见面礼、不弹那条通知，金币就是场景写的数
      }, s.id);
      const miss = Object.entries(r.ok).filter(([, v]) => !v).map(([k]) => k);
      if (r.st !== 'ok' || !r.sandbox || !r.playing || !r.bar.includes('场景试玩 · 不会存档') || !r.btn || miss.length) bad.push(s.id + ' ' + JSON.stringify({ st: r.st, err: r.err, miss, bar: r.bar }));
      if (s.id === 'first-campfire') { await p.waitForTimeout(700); await p.screenshot({ path: join(out, '61-scene-first-campfire.png') }); }
      if (s.id === 'carpool') { await p.waitForTimeout(1500); await p.screenshot({ path: join(out, '61-scene-carpool.png') }); }
    }
    expect(!bad.length, bad.join(' ｜ '));
    // v0.10：带 auto=1 时 boot 先于场景开局，也不发见面礼
    await open('?scene=first-campfire&auto=1');
    const au = await p.evaluate(() => ({ st: G.Scene.status, last: G.S.gift.last, gold: G.S.gold, want: (G.Scene.snap || {}).gold }));
    expect(au.st === 'ok' && au.last === '' && au.gold === au.want, '?scene=…&auto=1 发了见面礼 ' + JSON.stringify(au));
    // v0.11 打磨（#228）：手机竖屏，「场景试玩」那一条自己占一行，不盖住金币、铁皮罐、时钟和右上角按钮
    await p.setViewportSize({ width: 390, height: 844 }); await open('?scene=dusk-camp'); await p.waitForTimeout(500);
    const pv = await p.evaluate(() => { const b = document.getElementById('sceneBar').getBoundingClientRect(), hit = [];
      for (const el of document.querySelectorAll('#stats .chip, #btns .tb')) { if (el.offsetParent === null) continue; const r = el.getBoundingClientRect(); if (r.width > 0 && r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top) hit.push(el.id || el.textContent.trim().slice(0, 8)); }
      return { bar: [b.left, b.top, b.right, b.bottom].map(Math.round), hit }; });
    await p.screenshot({ path: join(out, '61-scene-portrait.png') }); await p.setViewportSize({ width: 1280, height: 800 });
    expect(!pv.hit.length && pv.bar[0] >= 0 && pv.bar[2] <= 390, '手机竖屏场景条盖住了顶栏 ' + JSON.stringify(pv));
  });
  await step('场景（#159）：同一条链接打开两次，地点、时间、金币、任务、来访车都一样', async () => {
    const a = []; for (let i = 0; i < 2; i++) { await open('?scene=dusk-camp'); a.push(await p.evaluate(() => JSON.stringify(G.Scene.snap))); }
    expect(a[0] === a[1], '两次不一样：' + a[0] + ' ≠ ' + a[1]);
    expect(JSON.parse(a[0]).visitors.length === 3, '来访车不是 3 辆 ' + a[0]);
    // v0.10 打磨（#218）：场景开局不弹「按住 W 出发」（新档开局 2.6 秒后才弹，这里等过了再看）
    await p.evaluate(() => { window.__toasts = [...document.querySelectorAll('#plist .toast')].map(e => e.textContent); const t0 = G.UI.toast; G.UI.toast = function (t, k) { window.__toasts.push(t); return t0.call(this, t, k); }; });
    await p.waitForTimeout(3300); const ts = await p.evaluate(() => window.__toasts);
    expect(!ts.some(t => /按住 W 出发|摇杆出发/.test(t)), '场景模式弹了「按住 W 出发」 ' + JSON.stringify(ts));
    await p.screenshot({ path: join(out, '60-scene-dusk-camp.png') });
  });
  await step('场景（#159）：逛完场景正式存档一个字没变；?nav=lake 只放导航标记、不改数值', async () => {
    expect((await saved()) === raw, '场景改了正式存档');
    await open('?nav=lake');
    const r = await p.evaluate(() => ({ sandbox: G.SANDBOX, nav: G.navTo && G.navTo.k, nx: G.navTo && G.navTo.x, nz: G.navTo && G.navTo.z, px: G.PLACES().lake.x, pz: G.PLACES().lake.z, gold: G.S.gold, day: G.S.day, stamps: Object.keys(G.S.stamps).join(), quest: G.S.quest, guideDone: G.S.guideDone, playing: G.playing, bar: !!document.getElementById('sceneBar') }));
    const s0 = JSON.parse(raw);
    expect(!r.sandbox && r.nav === 'p_lake' && r.nx === r.px && r.nz === r.pz && r.gold === 1234 && r.day === 4 && r.stamps === 'lake' && r.quest === s0.quest && r.guideDone === s0.guideDone && !r.playing && !r.bar, JSON.stringify(r));
  });
  await step('自己开过去（#299）：导航条上出现「自己开」，点了真的动，再点停下；Vanilo.go 同一套，不瞬移', async () => {
    const at = () => ev(() => ({ x: G.Car.x, z: G.Car.z, on: G.Auto.on, hid: document.getElementById('bAuto').hidden, h: document.getElementById('bAuto').offsetHeight }));
    const keep = await ev(() => { const C = G.Car, k = { x: C.x, z: C.z, yaw: C.yaw, mode: G.Me.mode, fuel: G.S.fuel, note: G.S.guideDone, me: [G.Me.x, G.Me.z] }, hp = G.W.pitches[0]; G.UI.close(); G.S.guideDone = true; G.Me.tr = null; G.Me.mode = 'drive'; G.S.fuel = 100; C.place(hp.x, hp.z, hp.yaw); C.v = 0; const t = G.PLACES().lake; G.setNav(t, t.name, 'p_lake'); return k; });
    await page.waitForFunction(() => !document.getElementById('bAuto').hidden, null, { timeout: 20000 }); const a = await at(); expect(a.h >= 44, '「自己开」点按区不足 44px：' + a.h);
    await page.click('#bAuto'); await page.waitForFunction((a) => G.Auto.on && Math.hypot(G.Car.x - a.x, G.Car.z - a.z) > 3, a, { timeout: 60000 }); await shot('90-auto-drive');
    await page.click('#bAuto'); expect(!(await at()).on, '再点一次没有停下');
    const r = await ev((k) => { const x = G.Car.x, z = G.Car.z, g = window.Vanilo.go('lake'), st = window.Vanilo.state(), jump = Math.hypot(G.Car.x - x, G.Car.z - z), bad = window.Vanilo.go('nowhere'), no = window.Vanilo.act('不存在'); window.Vanilo.stop(); G.setNav(null); G.Car.place(k.x, k.z, k.yaw); G.Car.v = 0; G.Me.mode = k.mode; G.Me.x = k.me[0]; G.Me.z = k.me[1]; G.S.fuel = k.fuel; G.S.guideDone = k.note; return { g, on: st.auto.on, jump, bad, no, acts: Array.isArray(st.actions), ids: st.wishIds.length }; }, keep);
    expect(r.g.ok && r.on && r.jump === 0 && r.bad.why === 'unknown' && r.no === false && r.acts, 'Vanilo.go / act：' + JSON.stringify(r));
  });
  await step('场景（#159）：找不到、id 不合法、内容不合格的场景都退回不存档的普通开局', async () => {
    const bad = [];
    for (const q of ['?scene=nope', '?scene=..%2Fagent', '?scene=', '?scene=broken']) {
      await open(q);
      const r = await p.evaluate(() => ({ st: G.Scene.status, sandbox: G.SANDBOX, playing: G.playing, start: !!document.getElementById('goStart'), bar: (document.getElementById('sceneMsg') || {}).textContent || '', btn: !!document.getElementById('sceneHome'), gold: G.S.gold, day: G.S.day }));
      if (r.st !== 'error' || !r.sandbox || r.playing || !r.start || !r.btn || !r.bar.includes('不会存档') || !r.bar.includes('没找到') || r.gold !== 1000 || r.day !== 1) bad.push(q + ' ' + JSON.stringify(r));
      if (q === '?scene=nope') await p.screenshot({ path: join(out, '62-scene-invalid.png') });
    }
    const s = JSON.parse(await saved());
    expect(!bad.length && s.gold === 1234 && s.day === 4, bad.join(' ｜ ') + ' 存档：' + s.gold + '/' + s.day);
  });
  await ctx.close();
}
// —— v0.3：行为回归（对应 PR #134 审核意见与 #135–#147）——
await step('导航车头朝上：四个正向与斜向，正前方目标都在箭头上方（#135）', async () => {
  const bad = await ev(() => {
    const out = [];
    for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2, Math.PI / 4, -3 * Math.PI / 4]) {
      const th = G.Dash.navRot(yaw), rot = (dx, dy) => [dx * Math.cos(th) - dy * Math.sin(th), dx * Math.sin(th) + dy * Math.cos(th)];
      const f = rot(-Math.sin(yaw), -Math.cos(yaw)), b = rot(Math.sin(yaw), Math.cos(yaw)), l = rot(-Math.cos(yaw), Math.sin(yaw));
      if (!(f[1] < -0.99 && b[1] > 0.99 && l[0] < -0.99)) out.push(yaw.toFixed(2));
    }
    return out;
  });
  expect(!bad.length, '朝向错误：' + bad.join(','));
});
await step('加油保底一次到位（#137）', async () => {
  const r = await ev(() => {
    const S = G.S, s0 = { gold: S.gold, fuel: S.fuel }, cases = [[0, 5], [1, 0], [1, 5], [10, 5], [30, 5], [999, 5], [0, 50], [2, 99]], res = [];
    for (const [g, f] of cases) { S.gold = g; S.fuel = f; const o = G.refuel(); res.push([g, f, S.gold, Math.round(S.fuel), o.paid]); }
    S.gold = s0.gold; S.fuel = s0.fuel; return res;
  });
  const want = { '0,5': [0, 30], '1,0': [0, 30], '1,5': [0, 30], '10,5': [0, 30], '30,5': [0, 65], '999,5': [951, 100], '0,50': [0, 50], '2,99': [1, 100] };
  for (const x of r) { const w = want[x[0] + ',' + x[1]]; expect(x[2] === w[0] && x[3] === w[1], '金 ' + x[0] + ' 油 ' + x[1] + '% → 金 ' + x[2] + ' 油 ' + x[3] + '%，应为 ' + w.join('/')); }
});
await step('旧存档补默认值（油量、车道保持）', async () => {
  const r = await ev(() => { const keep = localStorage.getItem('manmankai.save.v1'), S0 = G.S; localStorage.setItem('manmankai.save.v1', JSON.stringify({ v: 1, started: true, gold: 5 })); G.load(); const o = { fuel: G.S.fuel, assist: G.S.assist, gold: G.S.gold }; G.S = S0; if (keep) localStorage.setItem('manmankai.save.v1', keep); return o; });
  expect(r.fuel === 100 && r.assist === true && r.gold === 5, JSON.stringify(r));
});
await step('来访车对向不卡死（Codex P1，种子 7、玩家不在营地、1200 秒）', async () => {
  const r = await ev(() => {
    const keep = G.random; G.random = G.rng(7); const C = G.Car, cx = C.x, cz = C.z; C.place(G.W.SHOP.x, G.W.SHOP.z, 0); const meMode = G.Me.mode; G.Me.mode = 'drive';
    const L = G.Guests.list; for (const e of L) { e.st = 'empty'; e.g = null; e.t = 0.1 + L.indexOf(e) * 0.3; }
    let worst = 0, arrivals = 0, leaves = 0; const still = new Map();
    for (let i = 0; i < 12000; i++) {
      const before = L.map(e => e.st); G.Guests.update(0.1);
      L.forEach((e, k) => { if (before[k] === 'empty' && e.st === 'arriving') arrivals++; if (before[k] === 'leaving' && e.st === 'empty') leaves++; const mv = e.st === 'arriving' || e.st === 'leaving'; const t = mv && e.v === 0 ? (still.get(e) || 0) + 0.1 : 0; still.set(e, t); worst = Math.max(worst, t); });
    }
    G.random = keep; C.place(cx, cz, C.yaw); G.Me.mode = meMode; return { worst, arrivals, leaves };
  });
  expect(r.worst < 30 && r.leaves >= 4, '最长停住 ' + r.worst.toFixed(1) + ' 秒，到达 ' + r.arrivals + '，离开 ' + r.leaves);
});
await step('任务前捡的柴计入（#143）、停着打方向也算（#140）', async () => {
  const r = await ev(() => {
    const S = G.S, k = { q: S.quest, qp: S.qp, wood: S.wood }; const iw = G.QUESTS.findIndex(q => q.t === '捡三捆柴火'), is = G.QUESTS.findIndex(q => q.t === '打一把方向');
    S.quest = iw; S.qp = {}; S.wood = 2; G.QUESTS[iw].start(); const w = G.QUESTS[iw].prog(S.qp)[0];
    S.quest = is; S.qp = {}; const C = G.Car; C.v = 0; for (let i = 0; i < 15; i++) C.update(0.033, { th: 0, st: 1, brake: false }, true); for (let i = 0; i < 15; i++) C.update(0.033, { th: 0, st: -1, brake: false }, true);
    const steer = !!(S.qp.l && S.qp.r); S.quest = k.q; S.qp = k.qp; S.wood = k.wood; return { w, steer };
  });
  expect(r.w === 2, '已有 2 捆却记 ' + r.w); expect(r.steer, 'P 档打方向没计入');
});
await step('招手有反馈并计数（#141）、日出卡可补拿、补给站导航（#142）、切后台回补（Codex）', async () => {
  const r = await ev(() => {
    const S = G.S, out = {};
    G.Guests.sim(240); const e = G.Guests.list.find(x => x.st === 'parked' && x.p.id !== 'love') || G.Guests.list.find(x => x.st === 'parked');
    const Me = G.Me, g0 = S.stats.greets; e.cx = e.x + 2; e.cz = e.z; Me.mode = 'walk'; Me.wave = 0; Me.x = e.cx + 1; Me.z = e.cz; Me.doWave(); out.greet = S.stats.greets - g0;
    out.toast = [...document.querySelectorAll('#plist .toast')].some(t => t.textContent.includes('招了招手')); Me.mode = 'drive';
    const hill = G.W.STAMPS.find(s => s.id === 'hill'); S.stamps.hill = 1; delete S.cards.sunrise; const c0 = S.clock; S.clock = 6; G.dawnCheck(hill); out.sunrise = !!S.cards.sunrise; S.clock = c0;
    G.setNav(null); G.Car.place(0, 0, 0); G.navShop(); const t = G.navTarget(); out.nav = t && t.x === G.W.SHOP.x && t.z === G.W.SHOP.z; G.setNav(null);
    out.catchUp = G.catchUp(600).minutes;
    return out;
  });
  expect(r.greet === 1 && r.toast, '招手未计数或无提示 ' + JSON.stringify(r)); expect(r.sunrise, '日出卡没补上'); expect(r.nav, '补给站没进导航'); expect(Math.round(r.catchUp) === 1800, '回补游戏分钟数 ' + r.catchUp + '（600 秒 = 30 游戏小时）');
});
await step('拍好的卡片在路书刷新后还在（Codex）', async () => {
  const u = 'data:image/gif;base64,R0lGODlhAQABAAAAACw=';
  const ok = await ev((u) => { G.Card.cur = { front: u, back: u }; G.UI.openBook(5); G.UI.openBook(5); const im = [...document.querySelectorAll('#pcFlip img')]; const r = im.length === 2 && im.every(i => i.src === u && i.getClientRects().length > 0); G.UI.close(); G.Card.cur = null; return r; }, u);
  expect(ok, '卡片被刷新清掉');
});
await step('桌面通知是半透明通知栏，没有手机外壳，不接收点击（#155）', async () => {
  await ev(() => G.UI.toast('测试通知：半透明通知栏'));
  const r = await ev(() => { const w = document.getElementById('toasts'), t = document.querySelector('#plist .toast:last-child'); return { has: w.classList.contains('has'), phone: !!document.querySelector('#toasts .phone'), bg: getComputedStyle(t).backgroundColor, pe: getComputedStyle(w).pointerEvents }; });
  expect(r.has && !r.phone && /rgba\(.*0\.\d+\)/.test(r.bg) && r.pe === 'none', JSON.stringify(r)); await shot('06-toast-bar');
});
await step('后视镜实时画面（座舱）', async () => {
  await ev(() => { G.UI.close(); G.Me.mode = 'drive'; G.Car.place(0, -10, 0); G.S.clock = 11; G.Cam.mode = 0; G.Cam.cycle(); });
  await page.waitForTimeout(1200);
  const r = await ev(() => {
    const R = G.R, RV = R.rear, gl = R.gl; if (!RV.ok) return { ok: false };
    gl.bindFramebuffer(gl.FRAMEBUFFER, RV.fb); const px = new Uint8Array(RV.w * RV.h * 4); gl.readPixels(0, 0, RV.w, RV.h, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    let m = 0, m2 = 0; const n = px.length / 4; for (let i = 0; i < px.length; i += 4) { const y = px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11; m += y; m2 += y * y; }
    m /= n; return { ok: true, renders: RV.renders, sd: Math.sqrt(Math.max(0, m2 / n - m * m)), live: G.Dash.mirrorsLive, w: RV.w };
  });
  expect(r.ok && r.renders > 0 && r.live && r.sd > 8, '后视画面没出来 ' + JSON.stringify(r)); steps.push('  后视贴图 ' + r.w + '×' + r.w / 2 + '，已渲 ' + r.renders + ' 次');
  await shot('07-cockpit-mirrors');
});
await step('挂倒挡：倒车影像只在中控屏上，没有独立小窗；松开后换回导航（#149）', async () => {
  await page.keyboard.down('s'); await page.waitForTimeout(900);
  const on = await ev(() => ({ pipEl: !!document.getElementById('rearPip'), pip: !!G.R.rear.pip, rev: G.Dash.rev, screen: !!G.Dash.screenRear, cam: !!G.Dash.camLive, straight: G.VAN.NAV.a === 0 && G.VAN.NAV.x + 0.225 < 0.45 - 0.27 }));
  await shot('08-reverse-cockpit');
  await page.keyboard.up('s'); await ev(() => { const C = G.Car; for (let i = 0; i < 40; i++) C.update(0.033, { th: 0, st: 0, brake: true }, true); });
  await page.waitForTimeout(600);
  const off = await ev(() => !G.Dash.screenRear);
  expect(!on.pipEl && !on.pip && on.rev && on.screen && on.cam, '倒车影像不在中控屏或小窗还在 ' + JSON.stringify(on)); expect(on.straight, '中控屏没有摆正或还压着仪表'); expect(off, '松开后中控屏没有换回导航');
  await ev(() => { G.Cam.mode = 2; G.Cam.cycle(); });
});
await step('倒车雷达能测到车尾障碍', async () => {
  const d = await ev(() => { const C = G.Car; C.place(0, -10, 0); const keep = G.dynCircles.slice(); G.dynCircles.length = 0; G.dynCircles.push({ x: 0, z: -10 - 2.85 - 1.5, r: 0.5 }); const d = G.Dash.scanRear(); G.dynCircles.length = 0; keep.forEach(o => G.dynCircles.push(o)); return d; });
  expect(d > 0.5 && d < 1.4, '雷达读数 ' + d);
});
await step('E 上下车：开舱门、进出、关门，整段不拖沓，推摇杆可提前接管', async () => {
  const r = await ev(() => {
    const C = G.Car, Me = G.Me, idle = { th: 0, st: 0, run: false }, dt = 1 / 60; C.place(0, -10, 0); Me.mode = 'drive';
    Me.exitVan(); const mode0 = Me.mode; let t = 0, open = 0, ctrl = null, shut = null;
    for (let i = 0; i < 90; i++) { t += dt; Me.update(dt, idle); C.doorTick(dt); open = Math.max(open, C.door[0]); if (ctrl == null && !Me.tr) ctrl = t; if (shut == null && ctrl != null && C.door[0] === 0) shut = t; }
    const outD = Math.hypot(Me.x - C.x, Me.z - C.z);
    Me.enterVan(); let t2 = 0, open2 = 0, drive = null, shut2 = null;
    for (let i = 0; i < 120; i++) { t2 += dt; if (Me.mode !== 'drive') Me.update(dt, idle); C.doorTick(dt); open2 = Math.max(open2, C.door[0]); if (drive == null && Me.mode === 'drive') drive = t2; if (shut2 == null && drive != null && C.door[0] === 0) shut2 = t2; }
    Me.exitVan(); let t3 = 0; while (t3 < 0.32) { t3 += dt; Me.update(dt, idle); C.doorTick(dt); } Me.update(dt, { th: 1, st: 0, run: false }); const early = !Me.tr && Me.mode === 'walk';
    for (let i = 0; i < 60; i++) C.doorTick(dt); const shut3 = C.door[0] === 0;
    C.place(0, -10, 0); Me.mode = 'drive'; return { mode0, open, ctrl, shut, outD, open2, drive, shut2, early, shut3 };
  });
  expect(r.mode0 === 'walk', '按 E 后没进入下车');
  expect(r.open > 0.95 && r.open2 > 0.95, '上下车时舱门没有完全打开 ' + r.open + ' / ' + r.open2);
  expect(r.ctrl < 0.6, '下车太拖沓：' + r.ctrl.toFixed(2) + ' s 才交还操作');
  expect(r.shut != null && r.shut < 0.95, '下车后舱门没关上或太慢');
  expect(r.outD > 1.6, '下车站位离车太近，会被门扫到 ' + r.outD.toFixed(2));
  expect(r.drive != null && r.drive < 0.8, '上车太拖沓：' + r.drive + ' s 才坐进驾驶位');
  expect(r.shut2 != null && r.shut2 < 1.1, '上车后舱门没关上或太慢');
  expect(r.early && r.shut3, '跨出车门后推摇杆不能立刻接管，或门没关');
});
await step('步行起停与奔跑', async () => {
  const r = await ev(() => { const Me = G.Me, C = G.Car; C.place(0, -10, 0); Me.mode = 'walk'; Me.x = 4; Me.z = -10; Me.vel = 0; for (let i = 0; i < 30; i++) Me.update(0.033, { th: 1, st: 0, run: false }); const walk = Me.sp; for (let i = 0; i < 40; i++) Me.update(0.033, { th: 1, st: 0, run: true }); const run = Me.sp; for (let i = 0; i < 40; i++) Me.update(0.033, { th: 0, st: 0, run: false }); const stop = Me.sp; Me.mode = 'drive'; return { walk, run, stop }; });
  expect(r.walk > 2 && r.run > 5.5 && r.stop < 0.1, JSON.stringify(r));
});
await step('补给站说明与限速参数一致（#139）', async () => {
  const t = await ev(() => G.UPGRADES.find(u => u.id === 'susp').desc());
  expect(t.includes(Math.round(10.5 * 3.6) + ' → ' + Math.round(13 * 3.6)), t);
});
await step('界面润色：圆表指针跟着车速走；下车、坐下时整块仪表收起；补给站每件都有图；手机上仪表不压小地图', async () => {
  const r = await ev(async () => {
    const C = G.Car, sp = () => +document.getElementById('speed').style.getPropertyValue('--sp'), vis = (id) => document.getElementById(id).offsetParent !== null, o = {}, keep = [G.Me.mode, G.Cam.mode, C.v];
    G.UI.close(); G.Cam.mode = 0; G.Me.mode = 'drive'; C.v = 0; G.UI.hudT = 0; G.UI.update(0.016, G.env); o.s0 = sp(); C.v = 12.5; G.UI.hudT = 0; G.UI.update(0.016, G.env); o.s1 = sp(); o.driveLamp = vis('iLamp') && vis('sigL');
    C.v = 0; G.Me.mode = 'walk'; G.UI.hudT = 0; G.UI.update(0.016, G.env); o.footLamp = vis('iLamp') || vis('sigL'); o.speed = vis('vSpeed'); G.Me.mode = 'sit'; G.UI.hudT = 0; G.UI.update(0.016, G.env); o.sitDash = vis('vSpeed');
    G.UI.openShop(); o.pics = document.querySelectorAll('#sheet .item.pic canvas.m3').length; o.want = G.UPGRADES.length + 3; G.UI.close(); [G.Me.mode, G.Cam.mode, C.v] = keep; G.UI.hudT = 0; return o; });
  expect(r.s0 === 0 && Math.abs(r.s1 - 0.45) < 0.02 && r.driveLamp && !r.footLamp && !r.speed && !r.sitDash && r.pics === r.want, JSON.stringify(r));
  await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(300);
  const m = await ev(() => { document.body.classList.remove('afoot'); const b = (id) => document.getElementById(id).getBoundingClientRect(), a = b('mini'), d = b('dash'), s = b('stats'), t = b('btns'); return { gap: d.left - a.right, right: d.right, top: t.left - s.right }; });
  await page.setViewportSize({ width: 1280, height: 800 }); expect(m.gap >= 0 && m.right <= 390 && m.top >= 0, '手机上 HUD 叠在一起 ' + JSON.stringify(m));
});
await step('手机竖屏：单条半透明通知、喇叭/招手键名、座舱数字车速不被按钮盖住（#136 #138 #147）', async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'zh-CN' });
  const m = await ctx.newPage(); m.on('pageerror', (e) => errors.push(`pageerror(mobile): ${e.message}`));
  await m.goto(url); await m.waitForTimeout(1500); await m.click('#goStart'); await m.waitForTimeout(500);
  const r = await m.evaluate(async () => {
    G.UI.close(); G.UI.toast('第一条'); G.UI.toast('第二条'); G.UI.toast('新车型！测试的湖青低顶房车到了', 'good');
    const vis = [...document.querySelectorAll('#plist .toast')].filter(t => getComputedStyle(t).display !== 'none').length;
    const bg = getComputedStyle(document.querySelector('#plist .toast:last-child')).backgroundColor;
    G.Me.mode = 'drive'; G.Cam.mode = 0; G.Cam.cycle(); G.UI.hudT = 0; await new Promise(r => setTimeout(r, 400));
    const tf = document.getElementById('tF').textContent, sp = document.getElementById('vSpeed').getBoundingClientRect(), g = document.getElementById('gear').getBoundingClientRect();
    const hit = (el, r) => { const h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!h && (h === el || el.contains(h) || h.closest('#dash') != null); };
    // 手机消息：来往和贴纸不弹，只亮小点；打开路书小点就灭；同一句话不重复
    const P = document.getElementById('plist'), M = document.getElementById('bMore'); P.innerHTML = ''; G.UI.said = {}; G.UI.dot(false); const quiet = {};
    G.UI.toast('甲的车到了', 'good', true); G.UI.toastMerge('stk', '贴纸：', '生火', ''); quiet.n = P.children.length; quiet.dot = M.classList.contains('dot'); G.UI.toast('收取 64 金', 'good'); G.UI.toast('收取 64 金', 'good'); quiet.act = P.children.length; P.innerHTML = ''; G.UI.toast('收取 64 金', 'good'); quiet.rep = P.children.length;
    G.UI.openBook(2); quiet.off = !M.classList.contains('dot'); quiet.stk = document.querySelectorAll('.stkgrid .stk svg').length; quiet.over = document.querySelector('#sheet').scrollWidth > document.querySelector('#sheet').clientWidth + 1; G.UI.close();
    return { quiet, vis, bg, tf, speed: hit(document.getElementById('vSpeed'), sp), gear: hit(document.getElementById('gear'), g) };
  });
  await m.screenshot({ path: join(out, '09-mobile-cockpit.png') }); await ctx.close();
  expect(r.quiet.n === 0 && r.quiet.dot && r.quiet.act === 1 && r.quiet.rep === 0 && r.quiet.off && r.quiet.stk === 18 && !r.quiet.over, '手机消息或贴纸页不对 ' + JSON.stringify(r.quiet));
  expect(r.vis === 1, '手机同时显示 ' + r.vis + ' 条'); expect(/rgba\(.*0\.\d+\)/.test(r.bg), '通知不是半透明 ' + r.bg); expect(r.tf === '喇叭', '驾车时按钮写 ' + r.tf); expect(r.speed && r.gear, '车速或挡位被盖住 ' + JSON.stringify(r));
});
// —— v0.4：没有主线、路书画册、回访、以及 #149–#161 里这版做了的 ——
await step('引导不发金币，可跳过；之后是今天想做的事', async () => {
  const r = await ev(() => { const S = G.S, g0 = S.gold; S.guideDone = false; S.guideDay = S.day; S.quest = 2; S.qp = { horn: true }; for (let i = 0; i < 80; i++) G.questTick(0.033); const adv = S.quest; const same = S.gold === g0; G.endGuide(true); for (let i = 0; i < 4; i++) G.questTick(0.6); return { adv, same, done: S.guideDone, wishes: S.wish.list.length, note: !!document.querySelector('#note') }; });
  expect(r.adv === 3 && r.same, '引导推进或金币不对 ' + JSON.stringify(r)); expect(r.done && r.wishes === 3, '没有换成今天想做的事 ' + JSON.stringify(r));
});
await step('心愿做了只留贴纸，不给金币', async () => {
  const r = await ev(() => { const S = G.S, g0 = S.gold; S.wish = { day: S.day, list: ['fire'], done: {} }; delete S.stickers.fire; S.today = {}; G.ev('fire'); for (let i = 0; i < 4; i++) G.questTick(0.6); return { done: !!S.wish.done.fire, stk: !!S.stickers.fire, gold: S.gold - g0, diary: S.diary.some(d => d.p && d.p.id === 'fire') }; });
  expect(r.done && r.stk && r.gold === 0 && r.diary, JSON.stringify(r));
});
// —— v0.8 体验修整（#187）——
await step('引导：按「回营地」算回家位停好；做过的步骤不重学；过了第一夜天亮就收；重载不跳回做过的步骤（#187）', async () => {
  const r = await ev(() => {
    const S = G.S, out = {}, ih = G.GUIDE.findIndex(q => q.id === 'home'), tick = (n) => { for (let i = 0; i < n; i++) G.questTick(0.1); };
    const keep = { day: S.day, clock: S.clock, did: S.did, diary: S.diary, fire: S.fireUntil, greets: S.stats.greets, mode: G.Me.mode };
    S.guideDone = false; S.guideDay = S.day; S.quest = ih; S.qp = {}; S.did = {}; S.diary = []; S.fireUntil = 0; S.stats.greets = 0;
    G.Me.mode = 'drive'; G.Car.place(60, -60, 0); tick(20); out.before = S.quest - ih;
    G.goHome(); out.tele = G.Car.tele > 0; tick(20); out.afterHome = S.quest - ih;
    S.did = { fire: 1, greet: 1, collect: 1 }; tick(60); out.skip = S.quest - ih; out.stillGuide = !S.guideDone;
    S.day += 1; S.clock = 3; tick(5); out.night = S.guideDone; S.clock = 6; tick(5); out.dawn = S.guideDone; out.wishes = S.wish.list.length; out.noteIsWish = !G.quest();
    S.day = keep.day; S.clock = keep.clock; S.did = keep.did; S.diary = keep.diary; S.fireUntil = keep.fire; S.stats.greets = keep.greets;
    // 重载：老存档（没有 did 字段）停在「下车生火」，日记里已经生过火、招过手
    const key = 'manmankai.save.v1', raw = localStorage.getItem(key), S0 = G.S, load = (o) => { localStorage.setItem(key, JSON.stringify(Object.assign({ v: 1, started: true }, o))); G.load(); tick(60); };
    load({ day: 1, clock: 18, quest: ih + 1, qp: {}, did: { collect: 1 }, diary: [{ d: 1, h: 17, k: 'moment', m: 'moment', p: { id: 'fire' } }], stats: { dist: 0, guests: 0, earned: 0, greets: 1, waves: 1 } });
    out.reload = G.S.quest - ih; out.reloadGuide = !G.S.guideDone;
    load({ day: 3, clock: 9, quest: ih, qp: {} }); out.day3 = G.S.guideDone;   // Grok 那份档：第 3 天还停在引导
    G.S = S0; if (raw == null) localStorage.removeItem(key); else localStorage.setItem(key, raw);
    S0.guideDone = true; S0.quest = G.GUIDE.length; S0.qp = {}; G.Me.mode = keep.mode; G.UI.dirty = true; tick(8);
    return out;
  });
  expect(r.before === 0 && r.tele && r.afterHome === 1, '「回营地」没算回家位停好 ' + JSON.stringify(r));
  expect(r.skip === 4 && r.stillGuide, '做过的步骤（生火、招手、收罐）没有直接算学会 ' + JSON.stringify(r));
  expect(!r.night && r.dawn && r.wishes === 3 && r.noteIsWish, '过了第一夜引导没收起来，或没换成今天想做的事 ' + JSON.stringify(r));
  expect(r.reload === 4 && r.reloadGuide && r.day3, '重载后跳回做过的步骤，或第 3 天的档还在引导 ' + JSON.stringify(r));
  await page.waitForTimeout(400);
  const note = await ev(() => { (G.S.ui = G.S.ui || {}).note = 2; G.UI.renderNote(); return 0; }).then(() => ev(() => ({ h: (document.querySelector('#note h2') || {}).textContent || '', wish: document.querySelectorAll('#note .wish').length, list: G.S.wish.list.length, ids: G.S.wish.list, miss: G.S.wish.list.filter(id => !G.WISHES.find(w => w.id === id)) })));   // 先同步重画一次：慢机器上 400 ms 内主循环未必轮到 UI 刷新
  // 条数跟当前存档的清单走：今天已经做过的事不会再进清单，测试做了很多事以后可能不足 3 条（换天那一刻满 3 条已在上面的 r.wishes 断言）
  expect(note.h === '今天想做的事' && note.wish >= 1 && note.wish === note.list, '便签不是今天想做的事 ' + JSON.stringify(note)); await shot('36-guide-retired-note');
});
await step('贴纸按做过的事发：引导期间、不在便签上也给，同时几枚并成一条通知（#187）', async () => {
  const r = await ev(() => {
    const S = G.S, out = {}, keep = { today: S.today, wish: S.wish, diary: S.diary.slice() }, tick = (n) => { for (let i = 0; i < n; i++) G.questTick(0.2); };
    document.getElementById('plist').innerHTML = '';
    S.guideDone = false; S.guideDay = S.day; S.quest = 0; S.qp = {}; S.today = {}; S.stickers = {}; const st0 = { ...S.stamps }; S.stamps = {};
    G.ev('fire'); G.ev('greet'); G.ev('sitfire'); tick(6);
    out.during = ['fire', 'greet', 'sit'].filter(id => S.stickers[id]).length;
    const T = [...document.querySelectorAll('#plist .toast')].filter(t => t.textContent.includes('路书里多了贴纸')); out.toasts = T.length; out.text = T[0] ? T[0].textContent : '';
    S.guideDone = true; S.quest = G.GUIDE.length; S.wish = { day: S.day, list: ['drive'], done: {} }; const g0 = S.gold; G.ev('sitpier'); G.ev('card'); S.stamps = { lake: S.day }; tick(6);
    out.offList = !!S.stickers.pier && !!S.stickers.s_lake && !!S.stickers.card; out.gold = S.gold - g0;
    G.UI.openBook(2); out.on = document.querySelectorAll('#sheet .stk:not(.off)').length; out.off = document.querySelectorAll('#sheet .stk.off').length;
    S.today = keep.today; S.wish = keep.wish; S.diary = keep.diary; S.stamps = st0; return out;
  });
  expect(r.during === 3, '引导期间做过的事没变成贴纸 ' + JSON.stringify(r));
  expect(r.toasts === 1 && r.text.includes('生一堆火') && r.text.includes('招招手'), '几枚贴纸没并成一条通知 ' + JSON.stringify(r));
  expect(r.offList && r.gold === 0 && r.on >= 6 && r.off > 0, '不在便签上的事没给贴纸，或路书贴纸页没亮 ' + JSON.stringify(r));
  await page.waitForTimeout(300); await shot('37-stickers-earned'); await ev(() => G.UI.close());
});
await step('路书通知并成一条；顶栏罐子写明是铁皮罐；「怎么玩」也停时间并印版本；画册页眉有照片提示（#187）', async () => {
  const t = await ev(() => { const U = G.UI, box = document.getElementById('plist'); box.innerHTML = '';
    U.toastMerge('log', '记进路书 · ', '因为你的「手冲咖啡」，甲来喝了一杯。', ''); U.toastMerge('log', '记进路书 · ', '因为你的「修车手」，乙的轮胎看过了。', ''); U.toast('小满 的雾蓝高顶房车到了，往 3 号位去');
    const L = [...box.querySelectorAll('.toast')]; return { n: L.length, log: L.filter(x => x.textContent.includes('记进路书')).length, both: L.some(x => x.textContent.includes('甲') && x.textContent.includes('乙')) }; });
  expect(t.n === 2 && t.log === 1 && t.both, '两条路书通知没有并成一条 ' + JSON.stringify(t));
  const jar = await ev(() => { const el = document.getElementById('cJar'); return { text: el.innerText.replace(/\s+/g, ' '), title: el.title }; });
  expect(/罐里/.test(jar.text) && /1300 金/.test(jar.text) && /停车费/.test(jar.title), '顶栏罐子没有写明是什么 ' + JSON.stringify(jar));
  await ev(() => { G.Me.mode = 'drive'; G.UI.openHelp(); }); const a = await ev(() => G.S.clock); await page.waitForTimeout(700);
  const h = await ev(() => ({ clock: G.S.clock, ver: (document.getElementById('verLine') || {}).textContent || '' })); await ev(() => G.UI.close());
  expect(h.clock === a, '打开「怎么玩」时山谷时间没有停住'); expect(h.ver.includes('v0.13.6'), '「怎么玩」末尾没有版本号 ' + h.ver);
  expect(await ev(() => { G.UI.openHelp(); const t = (document.getElementById('privLine') || {}).textContent || ''; G.UI.close(); return /隐私与统计/.test(t); }), '「怎么玩」没有写统计跟主游戏的开关（#208）');
  const b = await ev(() => { const S = G.S; S.photos.push({ d: S.day, m: 'phFirst', p: {}, u: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=' }); for (let i = 0; i < 12; i++) G.note('moment', 'moment', { id: 'sitfire' });
    G.UI.openBook(0); const btn = document.querySelector('.phhint'), body = document.getElementById('bookBody'); if (!btn) return { btn: false };
    const br = btn.getBoundingClientRect(), bo = body.getBoundingClientRect(), ph = document.getElementById('ph' + S.day); const before = ph.getBoundingClientRect().top > bo.bottom - 40;
    btn.click(); const after = ph.getBoundingClientRect(); return { btn: true, text: btn.textContent, inView: br.top >= bo.top && br.bottom <= bo.bottom, before, seen: after.top < bo.bottom - 60, scroll: body.scrollTop }; });
  expect(b.btn && /照片 \d+ 张/.test(b.text) && b.inView, '画册页眉没有照片提示 ' + JSON.stringify(b)); expect(b.seen && (!b.before || b.scroll > 0), '点了提示没有翻到照片 ' + JSON.stringify(b));
  await page.waitForTimeout(300); await shot('38-album-photo-hint');
  await ev(() => { const S = G.S; S.photos.pop(); S.diary.splice(-12); });
  // 用户 2026-12-28：路书去掉「车型」「说明」；旧编号打开也落回画册
  const bk = await ev(() => { G.UI.openBook(6); const o = { tab: G.UI.bookTab, names: [...document.querySelectorAll('#sheet .tabs button')].map(b => b.textContent).join() }; G.UI.close(); return o; }); expect(bk.tab === 0 && bk.names === '画册,来访,贴纸,技能卡,卡片', '路书页签不对 ' + JSON.stringify(bk));
});
await step('导航轮换从补给站开始，罐子在营地外点会指回家位', async () => {
  const r = await ev(() => { G.setNav(null); G.cycleNav(); const a = G.navTo && G.navTo.k; G.cycleNav(); const b = G.navTo && G.navTo.k; G.setNav(null); return { a, b }; });
  expect(r.a === 'shop' && r.b === 'home', JSON.stringify(r));
});
await step('翻书：画册翻开、合上，路书前后翻页，纸有弯度，播完收干净', async () => {
  // 把动作定在某一刻截图；定格时不看钟，慢机器也稳
  const at = (T, how) => ev(([T, how]) => { const B = G.Book, run = B.run; B.run = (R, ms, f, done) => { R.done = done; for (let t = 0; t < T; t += 16) f(t, () => {}); f(T, () => {}); }; try { how === 'open' ? G.UI.openReturn(G.catchUp(900), null) : how === 'shut' ? G.UI.close() : G.UI.openBook(how); } finally { B.run = run; }
    const a = [...document.querySelectorAll('.bookfx .lfs')].map(e => +(/rotateY\((-?[\d.]+)/.exec(e.style.transform) || [0, 0])[1]); return { n: a.length, bent: a.filter(v => Math.abs(v) > 0.5).length, hit: getComputedStyle(document.querySelector('.bookfx')).pointerEvents }; }, [T, how]);
  const left = () => ev(() => { const al = document.querySelector('.album'); return { fx: document.querySelectorAll('.bookfx').length, clip: al ? al.style.clipPath + al.style.transform : '' }; });
  await ev(() => G.UI.close()); const o = await at(1500, 'open'); await shot('190-album-turn'); expect(o.n >= 17 && o.bent > 8 && o.hit === 'none', '画册没有翻页 ' + JSON.stringify(o));
  await ev(() => G.Book.stop()); let l = await left(); expect(l.fx === 0 && l.clip === '', '翻完没收干净 ' + JSON.stringify(l));
  await at(330, 'shut'); await shot('191-album-shut'); expect(await ev(() => G.UI.modal === null), '合上时面板没关'); await ev(() => { G.Book.stop(); G.UI.openBook(0); });
  const f = await at(230, 2); await shot('192-logbook-turn'); expect(f.bent > 5 && await ev(() => G.UI.bookTab === 2), '路书没有往后翻 ' + JSON.stringify(f)); await ev(() => G.Book.stop());
  const b = await at(330, 0); await shot('193-logbook-back'); expect(b.bent > 5 && await ev(() => G.UI.bookTab === 0), '路书没有往前翻 ' + JSON.stringify(b)); await ev(() => G.Book.stop());
  // 用户 2026-12-25：翻的是整张纸（连页眉和便签），要绕过书脊放平，不能停在半空
  const w = await ev(() => { const B = G.Book, run = B.run, o = {}; B.run = (R, ms, f, done) => { R.done = done; const lows = []; for (let t = 0; t <= ms; t += 15) { f(t, () => {}); if (t === 0) { const p = document.querySelector('.bookfx .lf .lff.front').getBoundingClientRect(), s = document.getElementById('sheet').getBoundingClientRect(); o.h = p.height / s.height; } lows.push(B.now.root.style.clipPath ? 180 : 0); } o.over = lows.includes(180); o.lost = [...document.querySelectorAll('#sheet .tabs button')].filter(b => b.classList.contains('away')).length; };
    try { G.UI.openBook(2); } finally { B.run = run; } const root = B.now.root; o.head = !!root.querySelector('.lfpage .head'); B.stop(); o.back = document.querySelectorAll('#sheet .tabs .away').length; return o; });
  expect(w.h > 0.95 && w.over && w.head && w.lost === 2 && w.back === 0, '路书没有整页翻过去 ' + JSON.stringify(w));
  await page.waitForFunction(() => document.querySelector('#sheet .tabs').getAnimations({ subtree: true }).every(a => a.playState === 'finished'), null, { timeout: 8000 });   // 收到背后的便签要冒出来 0.2 秒，落定了再量
  const nt = await ev(() => { const s = document.getElementById('sheet').getBoundingClientRect(); return [...document.querySelectorAll('#sheet .tabs button')].map(b => { const r = b.getBoundingClientRect(); return { up: s.top - r.top, top: r.top, cut: b.scrollWidth > b.clientWidth, hit: document.elementFromPoint((r.left + r.right) / 2, r.top + 8) === b }; }); });
  expect(nt.length === 5 && nt.every(n => n.up > 20 && n.top >= 0 && !n.cut && n.hit), '便签没有夹在书的顶部外面 ' + JSON.stringify(nt)); await ev(() => G.UI.openBook(0));
  await ev(() => G.UI.openBook(2)); await page.waitForFunction(() => !document.querySelector('.bookfx'), null, { timeout: 8000 }); await ev(() => G.UI.close()); expect((await left()).fx === 0, '关掉路书还留着翻页');
});
await step('打开面板时山谷时间停住', async () => { await ev(() => { G.Me.mode = 'drive'; G.UI.openBook(0); }); const a = await ev(() => G.S.clock); await page.waitForTimeout(700); const b = await ev(() => G.S.clock); await shot('10-book-album'); await ev(() => G.UI.close()); expect(a === b, '时间还在走'); });
await step('露营明信片：真点「拍一张」，两面都有画面，能翻面、能重拍，手机竖屏横屏都整张看得见（用户 2026-12-26）', async () => {
  for (const [w, h, loc] of [[1280, 800, 'zh-CN'], [390, 664, 'zh-CN'], [844, 390, 'en-US']]) {
    const c = await browser.newContext({ viewport: { width: w, height: h }, isMobile: w < 1000, hasTouch: w < 1000, locale: loc, reducedMotion: 'reduce' }), v = await c.newPage(); v.on('pageerror', (e) => errors.push(`pageerror(明信片): ${e.message}`));
    await v.goto(url); await v.waitForTimeout(1200); await v.click('#goStart'); await v.waitForTimeout(400);
    await v.evaluate(() => { G.S.guideDone = true; G.UI.close(); G.note('moment', 'moment', { id: 'fire' }); G.note('moment', 'moment', { id: 'greet' }); G.UI.openBook(5); });
    await v.click('#mkCard'); await v.waitForFunction(() => !!document.getElementById('pcFlip'), null, { timeout: 30000 });
    const q = await v.evaluate(async () => {
      const f = document.getElementById('pcFlip').getBoundingClientRect(), b = document.getElementById('bookBody').getBoundingClientRect(), s = document.getElementById('pcSave').getBoundingClientRect(), out = { fits: f.top >= b.top - 6 && f.bottom <= b.bottom + 2 && f.left >= b.left && f.right <= b.right, save: s.bottom <= b.bottom + 1, kinds: [] };
      for (const k of ['front', 'back']) { const im = new Image(); im.src = G.Card.cur[k]; await im.decode(); const x = document.createElement('canvas').getContext('2d'); x.drawImage(im, 0, 0, 60, 43); const d = x.getImageData(0, 0, 60, 43).data, t = new Set(); for (let i = 0; i < d.length; i += 4) t.add((d[i] >> 4) + ',' + (d[i + 1] >> 4) + ',' + (d[i + 2] >> 4)); out.kinds.push(im.naturalWidth === 1200 && im.naturalHeight === 860 ? t.size : -1); } return out; });
    expect(q.fits && q.save && q.kinds.every(n => n > 8), '明信片出屏或有一面是空的 ' + JSON.stringify(q));
    await v.screenshot({ path: join(out, `210-postcard-front-${w}.png`) }); await v.click('#pcFlip'); expect(await v.evaluate(() => document.getElementById('pcFlip').classList.contains('over')), '点明信片没有翻面'); await v.waitForTimeout(150); await v.screenshot({ path: join(out, `211-postcard-back-${w}.png`) });
    await v.click('#mkCard'); await v.waitForFunction(() => { const f = document.getElementById('pcFlip'); return !!f && !f.classList.contains('over'); }, null, { timeout: 30000 }); await c.close();
  }
});
await step('手机画册：竖屏、横屏都不出屏；按钮都在书外、贴着屏幕底边，不压书；没有小房车贴纸，旅行贴纸和正文都在（用户 2026-12-25）', async () => {
  for (const [w, h, loc] of [[390, 664, 'zh-CN'], [360, 560, 'en-US'], [844, 340, 'zh-CN']]) {
    const c = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, locale: loc, reducedMotion: 'reduce' }), v = await c.newPage(); v.on('pageerror', (e) => errors.push(`pageerror(手机画册): ${e.message}`));
    await v.goto(url); await v.waitForTimeout(1200); await v.click('#goStart'); await v.waitForTimeout(400);
    const q = await v.evaluate(async () => { G.UI.close(); for (const k of ['fire', 'greet', 's_lake', 'drive']) G.S.stickers[k] = 1; G.UI.openReturn(G.catchUp(3600 * 9), { day: 2, gold: 40 }); await new Promise(r => setTimeout(r, 300));
      const R = (s) => { const b = document.querySelector(s).getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom].map(Math.round); }, b = document.getElementById('goBack').getBoundingClientRect(), hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
      const pg = document.querySelector('.album .pg.r'), l = document.querySelector('.album .pg.l'); const bar = document.querySelector('.albar').getBoundingClientRect(); return { inBook: document.querySelectorAll('.album button').length, gap: Math.round(bar.top - document.querySelector('.album').getBoundingClientRect().bottom), under: Math.round(innerHeight - b.bottom), vans: document.querySelectorAll('.album .stkrow > svg').length, al: R('.album'), go: R('#goBack'), hit: !!hit && hit.id === 'goBack', stk: document.querySelectorAll('.album .stk svg').length, text: pg.clientHeight, lx: l.scrollWidth - l.clientWidth, ly: l.scrollHeight - l.clientHeight }; });
    await v.screenshot({ path: join(out, `200-album-phone-${w}.png`) }); await v.evaluate(() => { G.UI.close(); G.UI.openBook(2); }); await v.waitForTimeout(200); await v.evaluate(() => document.querySelector('.stkgrid').scrollIntoView()); await v.screenshot({ path: join(out, `201-stickers-phone-${w}.png`) }); await c.close();
    expect(q.al[0] >= 0 && q.al[1] >= 0 && q.al[2] <= w && q.al[3] <= h && q.go[3] <= h && q.hit && q.stk === 4 && q.text >= 120 && q.lx <= 1 && !q.inBook && q.gap >= 6 && q.under >= 0 && q.under <= 24 && !q.vans, '手机画册没适配 ' + w + ' ' + JSON.stringify(q));
  }
});
await step('手机 NPC：头上是立体灯泡 / 对话泡，点一下才出字，几秒收回；电脑上照旧是文字（用户 2026-12-25）', async () => {
  const c = await browser.newContext({ viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true, locale: 'zh-CN', reducedMotion: 'reduce' }), v = await c.newPage(); v.on('pageerror', (e) => errors.push(`pageerror(手机NPC): ${e.message}`));
  try {
    await v.goto(url + '?auto=1&skip=1&goto=home'); await v.waitForFunction(() => typeof G !== 'undefined' && G.playing, null, { timeout: 30000 }); await v.waitForTimeout(300);
    const id = await v.evaluate(() => { G.UI.close(); if (G.endGuide) G.endGuide(true); const L = G.Guests.list, S = G.S; S.clock = 10; if (!S.equip.includes('coffee')) S.equip = ['coffee'].concat(S.equip).slice(0, 3);
      const e = L.find(q => q.p.id === 'g2') || L[0]; if (e.st !== 'parked') { G.Guests.arrive(e); e.st = 'parked'; e.x = e.p.x; e.z = e.p.z; e.yaw = e.p.yaw; } e.act = null; e.t = 900; e.inviteCool = 0; e.met = false; const cp = G.Guests.charPos(e); e.cx = cp[0]; e.cz = cp[1]; e.cyy = G.W.h(cp[0], cp[1]); e.invite = { r: 0, c: 0 }; window.__e = e;
      const Me = G.Me; Me.mode = 'walk'; Me.tr = null; Me.x = e.cx - Math.sin(e.yaw) * 5; Me.z = e.cz - Math.cos(e.yaw) * 5; Me.vel = 0; const a = Math.atan2(e.cx - Me.x, e.cz - Me.z); Me.yaw = a; G.Cam.mode = 0; G.Cam.yaw = a; G.Cam.pitch = 0.3; G.Cam.dist = 7; G.Cam.snap = true; return e.p.id; });
    const vis = () => v.evaluate(() => { const on = (e) => e.style.display !== 'none', b = [...document.querySelectorAll('.mk3')].filter(on), t = G.UI.tags.find(t => t.who && t.who() === window.__e); return { n: b.length, kinds: b.map(e => e.m.kind), w: b[0] ? b[0].offsetWidth : 0, tag: !!t && on(t.el) ? t.el.textContent : '', say: G.UI.bubbles.filter(q => on(q.el)).map(q => q.el.textContent) }; });
    await v.waitForFunction(() => { window.__e.invite = window.__e.invite || { r: 0, c: 0 }; return [...document.querySelectorAll('.mk3')].some(e => e.style.display !== 'none' && e.m && e.m.kind === 'bulb'); }, null, { timeout: 15000 }); await v.screenshot({ path: join(out, '202-npc-bulb.png') });
    const a = await vis(); await v.evaluate(() => [...document.querySelectorAll('.mk3')].find(e => e.m && e.m.kind === 'bulb').click()); await v.waitForTimeout(250); const b = await vis(); await v.screenshot({ path: join(out, '203-npc-bulb-open.png') });
    expect(a.w >= 44 && !a.tag && b.tag.length > 4, id + ' 灯泡或点开的字不对 ' + JSON.stringify({ a, b }));
    const t = await v.evaluate(async () => { const e = window.__e, G0 = G; e.invite = null; e.inviteCool = 99; for (const b of G0.UI.bubbles) b.el.remove(); G0.UI.bubbles = []; G0.UI.sayAt(() => [e.cx, (e.cyy || 0) + 1.75, e.cz], '今晚火塘见', 2); const b = G0.UI.bubbles[G0.UI.bubbles.length - 1]; await new Promise(r => setTimeout(r, 300)); const hid = b.el.style.display === 'none', m = [...document.querySelectorAll('.mk3')].find(q => q.style.display !== 'none' && q.m && q.m.text === '今晚火塘见'); return { hid, m: !!m }; });
    await v.screenshot({ path: join(out, '204-npc-talk.png') }); const o = await v.evaluate(async () => { const m = [...document.querySelectorAll('.mk3')].find(q => q.m && q.m.text === '今晚火塘见'); if (m) m.click(); await new Promise(r => setTimeout(r, 250)); return G.UI.bubbles.some(b => b.el.textContent === '今晚火塘见' && b.el.style.display !== 'none'); });
    expect(t.hid && t.m && o, '对话泡没有先收着、点开才显示 ' + JSON.stringify({ t, o }));
    // 连说两句：符号上是后说的那句，点开后旧的不再冒出来
    const two = await v.evaluate(async () => { const e = window.__e, wait = (ms) => new Promise(r => setTimeout(r, ms)), up = () => [...document.querySelectorAll('.mk3')].filter(q => q.style.display !== 'none' && q.m && /^第[一二]句$/.test(q.m.text)); for (const b of G.UI.bubbles) b.el.remove(); G.UI.bubbles = []; for (const s of ['第一句', '第二句']) G.UI.sayAt(() => [e.cx, (e.cyy || 0) + 1.75, e.cz], s, 2);
      await wait(300); const before = up().map(q => q.m.text); if (up()[0]) up()[0].click(); await wait(300); return { before, after: up().map(q => q.m.text), shown: G.UI.bubbles.filter(b => b.el.style.display !== 'none').map(b => b.el.textContent) }; });
    expect(two.before.join() === '第二句' && !two.after.length && two.shown.includes('第二句') && !two.shown.includes('第一句'), '连说两句时没有显示后一句 ' + JSON.stringify(two));
    // 手机、夜里、座舱视角：停着和开着都要有看得见、按得动的探照灯按钮（PR #290 评审提的疑问）
    await v.evaluate(() => { const S = G.S, C = G.Car; S.up.search = 1; S.rv.plug = false; S.rv.batt = 90; S.clock = 23; C.search = false; G.Me.tr = null; G.Me.sitAt = null; G.Me.mode = 'drive'; C.place(0.8, -14, Math.PI); C.v = 0; G.Cam.mode = 1; G.Cam.snap = true; });
    const lampBtn = () => v.evaluate(() => { const b = [document.getElementById('tE'), ...document.querySelectorAll('#prompt .pr')].find(q => /探照灯/.test(q.textContent) && q.checkVisibility({ visibilityProperty: true })); if (!b) return null; const r = b.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2; return { x, y, h: r.height, hit: b.contains(document.elementFromPoint(x, y)) }; });
    const seen = [];
    for (const speed of [0, 6]) {
      await v.waitForFunction((s) => { G.Car.v = s; return G.Cam.mode === 1 && G.env.night > 0.8 && G.UI.prompts.some(x => x.k === 'U') && G.UI.prompts.some(x => x.k === 'E') === (s === 0); }, speed, { timeout: 15000 });
      const b = await lampBtn(); if (b && b.hit) await v.touchscreen.tap(b.x, b.y); await v.waitForTimeout(250); seen.push({ speed, b, on: await v.evaluate(() => G.Car.search) }); if (!speed) await v.screenshot({ path: join(out, '205-phone-cockpit-beam.png') });
      await v.evaluate(() => { G.Car.search = false; G.Car.v = 0; });
    }
    expect(seen.every(q => q.b && q.b.hit && q.on), '手机座舱视角没有能按的探照灯按钮 ' + JSON.stringify(seen));
  } finally { await c.close(); }
  expect(await ev(() => !G.Marks.on() && !document.querySelector('.mk3')), '电脑上也出现了小符号');
});
await step('回访翻开画册，手写「你不在的时候」', async () => {
  const n = await ev(() => { const sum = G.catchUp(900); G.UI.openReturn(sum, { day: 2, gold: 40, next: 50 }); return { lines: document.querySelectorAll('.album .pg.r p.hand').length, ev: (sum.events || []).length, memory: document.body.classList.contains('memory') }; });
  await page.waitForTimeout(2800); expect(await page.locator('.albar #goBack').isVisible(), '画册没打开'); expect(n.lines >= 2 && n.memory, JSON.stringify(n)); await shot('11-album-return');
  await page.click('#goBack'); expect(await ev(() => G.UI.modal === null && !document.body.classList.contains('memory')), '画册没合上');
});
await step('钥匙找车：灯闪并标进导航（#157）', async () => {
  const r = await ev(() => { const C = G.Car, Me = G.Me; C.place(0, -10, 0); Me.mode = 'walk'; Me.x = 30; Me.z = -10; C.fob(); const o = { t: C.fobT > 0, nav: G.navTo && G.navTo.k === 'car' && G.navTo.x === C.x }; G.setNav(null); C.fobT = 0; Me.mode = 'drive'; return o; });
  expect(r.t && r.nav, JSON.stringify(r));
});
await step('表情轮：长按 F 打开，数字键选表情（#158）', async () => {
  await ev(() => { const C = G.Car, Me = G.Me; C.place(0, -10, 0); Me.mode = 'walk'; Me.x = 4; Me.z = -10; });
  await page.keyboard.down('f'); await page.waitForFunction(() => !!G.UI.wheel, null, { timeout: 8000 }).catch(() => {}); const open = await ev(() => !!G.UI.wheel && document.querySelectorAll('#wheel [data-e]').length); await shot('12-emote-wheel');
  await page.keyboard.up('f'); await page.keyboard.press('5'); const r = await ev(() => ({ emo: G.Me.emo && G.Me.emo.k, closed: !G.UI.wheel })); await ev(() => { G.Me.emo = null; G.Me.mode = 'drive'; });
  expect(open === 6, '表情轮没打开 ' + open); expect(r.emo === 'jump' && r.closed, JSON.stringify(r));
});
await step('表情轮是六格扇形；F+数字不开轮盘直接做表情，松开 F 不再招手', async () => {
  await ev(() => { const C = G.Car, Me = G.Me; C.place(0, -10, 0); Me.mode = 'walk'; Me.x = 4; Me.z = -10; Me.emo = null; Me.wave = 0; G.UI.closeWheel(); });
  await page.keyboard.down('f'); await page.keyboard.press('3'); const a = await ev(() => ({ emo: G.Me.emo && G.Me.emo.k, wheel: !!G.UI.wheel, cam: G.Cam.mode }));
  await page.waitForTimeout(500); const b = await ev(() => !!G.UI.wheel); await page.keyboard.up('f'); const c = await ev(() => ({ wave: G.Me.wave }));
  const s = await ev(() => { G.UI.openWheel(); const n = document.querySelectorAll('#wheel .sec path.bg').length, ic = document.querySelectorAll('#wheel .sec .ic path, #wheel .sec .ic circle').length; G.UI.closeWheel(); return { n, ic }; });
  await ev(() => { G.Me.emo = null; G.UI.openWheel(); }); await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); await page.keyboard.press('Enter'); const kb = await ev(() => ({ emo: G.Me.emo && G.Me.emo.k, closed: !G.UI.wheel }));
  await ev(() => { G.Me.emo = null; G.Me.mode = 'drive'; });
  expect(kb.emo === 'like' && kb.closed, 'Tab/Enter 选不了表情 ' + JSON.stringify(kb));
  await ev(() => { G.Me.mode = 'walk'; G.Me.emo = null; G.UI.openWheel(); }); await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Enter'); const back = await ev(() => G.Me.emo && G.Me.emo.k);
  expect(back === 'heart', 'Shift+Tab 反向选不到最后一格 ' + back);
  const hit = await ev(() => { G.Me.mode = 'walk'; G.Me.emo = null; G.UI.openWheel(); const c = document.querySelector('#wheel [data-n="3"] .kb').getBoundingClientRect(), x = c.right - 2, y = c.top + c.height / 2, t = document.elementFromPoint(x, y); const ok = !!(t && t.closest('[data-e]')); G.UI.open('help', '<p>x</p>'); const closed = !G.UI.wheel; G.UI.close(); G.Me.mode = 'drive'; return { ok, closed }; });
  expect(hit.ok, '数字徽标外半圈点不中表情（Codex）'); expect(hit.closed, '打开面板时表情轮没关（Codex）');
  expect(a.emo === 'laugh' && !a.wheel && a.cam !== 2, 'F+3 没触发大笑 ' + JSON.stringify(a)); expect(!b, 'F+数字后轮盘还是弹出来了'); expect(!(c.wave > 0), 'F+数字后松开 F 又招手了');
  expect(s.n === 6 && s.ic >= 6, '扇形或图标缺失 ' + JSON.stringify(s));
});
await step('风车：四片叶绕轴心摆开、转子在塔身外面，转起来叶尖不扫进塔（#168）', async () => {
  const r = await ev(() => {
    const W = G.W, WM = W.WINDMILL, M = G.M; let minGap = 1e9, maxOff = 0;
    for (let k = 0; k < 24; k++) {   // 转一圈，取叶片网格每个顶点的世界坐标，量离塔轴的水平距离与该高度塔身半径之差
      const m = M.chain(M.trans(WM.hub[0], WM.hub[1], WM.hub[2]), M.rotY(Math.PI), M.rotX(-WM.tilt), M.rotZ(k / 24 * 6.283));
      for (const p of W.dyn.bladeVerts) { const q = M.tp(m, p[0], p[1], p[2]), y = q[1] - WM.y; if (y < 0 || y > 7.2) continue; const rad = 2.0 - 0.75 * y / 7.2, gap = Math.hypot(q[0] - WM.x, q[2] - WM.z) - rad; if (gap < minGap) minGap = gap; }
    }
    // 叶片的十字中心必须在轴心上：四根桨杆的平均位置 ≈ 原点
    for (const p of W.dyn.bladeVerts) maxOff = Math.max(maxOff, Math.hypot(p[0], p[1]));
    return { minGap, maxOff };
  });
  expect(r.minGap > 0.3, '叶片离塔身太近或扫进塔身：最小间隙 ' + r.minGap.toFixed(2) + ' m');
  expect(r.maxOff < 5.4, '叶片没有绕轴心摆开：最远顶点离轴 ' + r.maxOff.toFixed(2) + ' m');
});
await step('撞树：树晃、掉叶子，越高的树越明显（#169）', async () => {
  const r = await ev(() => {
    const W = G.W, C = G.Car, T = W.TREES.filter(t => !t.pine && Math.max(Math.abs(t.x), Math.abs(t.z)) < 100 && W.roadDist(t.x, t.z) > 7 && W.treesNear(t.x, t.z, 6).length === 1).sort((a, b) => a.h - b.h);
    const hitTree = (t) => { G.P.list.length = 0; C.place(t.x - 6, t.z, Math.PI / 2); let amp = 0; for (let i = 0; i < 90 && !t.sh; i++) C.update(0.033, { th: 1, st: 0, brake: false }, true); if (t.sh) amp = t.sh.amp; const leaves = G.P.list.filter(p => p.floor > -1e8).length; for (let i = 0; i < 200 && t.dyn; i++) W.updateTrees(0.05); return { amp, leaves, restored: !t.dyn && W.shaking.indexOf(t) < 0 }; };
    const lo = hitTree(T[0]), hi = hitTree(T[T.length - 1]); G.goHome(); return { lo, hi };
  });
  expect(r.lo.amp > 0 && r.hi.amp > 0, '撞上去树没晃 ' + JSON.stringify(r));
  expect(r.hi.amp > r.lo.amp * 1.5 && r.hi.leaves > r.lo.leaves * 1.5, '高树反馈没有明显大于矮树 ' + JSON.stringify(r));
  expect(r.lo.restored && r.hi.restored, '晃完没放回静态网格 ' + JSON.stringify(r));
});
await step('下车后 V 进人物第一人称，再按 V 回跟随并恢复拖好的角度（#170）', async () => {
  await ev(() => { const C = G.Car; C.v = 0; G.Me.exitVan(); G.Cam.mode = 0; G.Cam.drag(150, 50); G.Cam.zoom(1.2); });
  const before = await ev(() => ({ yaw: G.Cam.yaw, pitch: G.Cam.pitch, dist: G.Cam.dist, mode: G.Me.mode }));
  expect(before.mode === 'walk', '没下车');
  await page.keyboard.press('v'); await page.waitForTimeout(300);
  const fp = await ev(() => { const c = G.Cam.update(0.016), d = Math.hypot(c.pos[0] - G.Me.x, c.pos[2] - G.Me.z), f = [Math.sin(G.Me.yaw), Math.cos(G.Me.yaw)], v = [c.target[0] - c.pos[0], c.target[2] - c.pos[2]], l = Math.hypot(v[0], v[1]); return { mode: G.Cam.mode, d, dot: (v[0] * f[0] + v[1] * f[1]) / l }; });
  expect(fp.mode === 1 && fp.d < 0.8 && fp.dot > 0.95, '人物第一人称不在正后方朝前看 ' + JSON.stringify(fp));
  await page.keyboard.press('v'); await page.waitForTimeout(300);
  const after = await ev(() => ({ mode: G.Cam.mode, yaw: G.Cam.yaw, pitch: G.Cam.pitch, dist: G.Cam.dist }));
  expect(after.mode === 0 && Math.abs(after.pitch - before.pitch) < 1e-6 && Math.abs(after.dist - before.dist) < 1e-6 && Math.abs(G_ang(after.yaw - before.yaw)) < 1e-6, '回跟随后没恢复拖好的角度 ' + JSON.stringify({ before, after }));
  await ev(() => { G.Me.enterVan(); G.Cam.reset(); });
});
await step('下车步行：没有仪表盘；空格跳（走、跑、坐着起身），落地后停住；手机上「跳」键可用', async () => {
  await ev(() => { G.UI.close(); G.Cam.mode = 0; const M = G.Me; window.__m0 = [M.mode, M.x, M.z, G.Car.v]; G.Car.v = 0; M.tr = null; M.hopPose = null; M.mode = 'walk'; M.x = 4; M.z = 12; M.vel = 0; M.emo = null; G.UI.hudT = 0; }); await page.waitForTimeout(400);
  expect(await ev(() => document.getElementById('dash').offsetParent === null), '走路时还有仪表盘');
  const peak = () => ev(() => new Promise(r => { let p = 0, n = 0; const t0 = performance.now(), f = () => { p = Math.max(p, G.Me.j || 0); if (G.Me.j > 0) n++; if ((n && !(G.Me.j > 0)) || performance.now() - t0 > 6000) r({ p, end: G.Me.j || 0 }); else requestAnimationFrame(f); }; f(); }));
  const w = peak(); await page.keyboard.press('Space'); const a = await w; expect(a.p > 0.3 && a.p < 0.8 && a.end === 0, '站着跳 ' + JSON.stringify(a));
  await ev(() => { G.Me.running = 1; G.Me.jump(); G.Me.vj = 3; G.Me.j = 0.6; }); await shot('121-foot-jump'); await page.waitForFunction(() => !(G.Me.j > 0), null, { timeout: 8000 });
  await ev(() => { G.Me.mode = 'sit'; G.Me.sitAt = { h: 0.3 }; }); await page.keyboard.press('Space'); expect(await ev(() => G.Me.mode === 'walk' && !(G.Me.j > 0)), '坐着按空格没起身');
  const t = await ev(() => { G.UI.hudT = 0; G.UI.update(0.016, G.env); const b = document.getElementById('tT'); b.click(); return { t: b.textContent, up: G.Me.j > 0 }; }); expect(t.t === '跳' && t.up, '手机「跳」 ' + JSON.stringify(t));
  await ev(() => { const M = G.Me, k = window.__m0; M.j = M.vj = 0; M.mode = k[0]; M.x = k[1]; M.z = k[2]; G.Car.v = k[3]; G.UI.hudT = 0; });
});
await step('性能：不画镜头外的东西，画面和全画时逐像素相同；开着补给站时背景降频', async () => {
  const r = await ev(async () => {
    const R = G.R, gl = R.gl, f0 = R.flush, p0 = R.planes, M = G.Me, keep = [M.mode, M.x, M.z, G.Cam.yaw, G.Car.v], out = []; G.UI.close(); G.Car.v = 0; M.tr = null; M.mode = 'walk'; let want = false;
    R.flush = function (...a) {
      if (!want) return f0.apply(this, a); want = false; const L = [this.opaque.slice(), this.alpha.slice(), this.add.slice(), this.texList.slice()], d0 = gl.drawArrays; let tri = 0; gl.drawArrays = function (m, b, c) { tri += c / 3; return d0.call(gl, m, b, c); };
      const grab = () => { const W = R.canvas.width, H = R.canvas.height, d = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, d); return d; };
      R.planes = (m, o) => { o.fill(0); for (let i = 3; i < 24; i += 4) o[i] = 1; return o; }; f0.apply(this, a); const A = grab(), all = tri; tri = 0; R.planes = p0;
      this.opaque.push(...L[0]); this.alpha.push(...L[1]); this.add.push(...L[2]); this.texList.push(...L[3]); f0.apply(this, a); const B = grab(); delete gl.drawArrays; let diff = 0; for (let i = 0; i < A.length; i++) if (A[i] !== B[i]) diff++; out.push({ diff, all: Math.round(all), cut: Math.round(tri) });
    };
    for (const [x, z, y] of [[4, 12, 0.6], [4, 12, 3.6], [-30, -20, 2]]) { M.x = x; M.z = z; G.Cam.yaw = y; G.Cam.snap = true; await new Promise(r => setTimeout(r, 500)); want = true; for (let i = 0; i < 100 && want; i++) await new Promise(r => setTimeout(r, 50)); }
    let n = 0, t = 0; R.flush = function (...a) { n++; return f0.apply(this, a); }; const u0 = G.UI.update; G.UI.update = function (...a) { t++; return u0.apply(this, a); }; G.UI.openShop(); G.Cam.snap = false; await new Promise(r => setTimeout(r, 2500)); const shop = [n, t]; G.UI.close(); G.UI.update = u0; delete R.flush; if (R.flush !== f0) R.flush = f0;
    [M.mode, M.x, M.z, G.Cam.yaw, G.Car.v] = keep; G.Cam.snap = true; return { out, shop };
  });
  console.log('  每帧三角形（全画 → 剔除后）' + JSON.stringify(r.out) + '；补给站开着时 重画/总帧 ' + r.shop.join('/'));
  expect(r.out.length === 3 && r.out.every(o => o.diff === 0 && o.cut < o.all * 0.8), '剔除后画面变了，或没省下来 ' + JSON.stringify(r.out)); expect(r.shop[1] > 3 && r.shop[0] <= Math.ceil(r.shop[1] / 4) + 1, '背景没降频 ' + r.shop);
});
await step('太阳东升西落（#161）', async () => {
  const r = await ev(() => ({ rise: G.Env.compute(6.2).sunDir[0], set: G.Env.compute(18.6).sunDir[0], noonZ: G.Env.compute(12.4).sunDir[2] }));
  expect(r.rise > 0.5 && r.set < -0.5 && r.noonZ < -0.2, JSON.stringify(r));
});
await step('便签和按键提示可以收起再打开；收起的便签第二天不自己翻出来', async () => {
  await ev(() => { G.endGuide(true); G.S.ui = { note: 1, keys: 1 }; G.UI.renderNote(); if (document.getElementById('note').className !== 'min') throw new Error('便签默认没收成纸签'); document.getElementById('noteOpen').click(); G.UI.keyMode = ''; G.UI.renderKeys(); });
  const d0 = await ev(() => ({ k: document.getElementById('keys').className, on: document.getElementById('keysOn').getBoundingClientRect().width })); expect(d0.k === 'off' && d0.on > 40, '按键提示默认没收成悬浮按钮 ' + JSON.stringify(d0)); await page.keyboard.press('/'); await page.waitForTimeout(300); expect(await ev(() => !!document.getElementById('keysX')), '按 / 没展开'); await shot('120-keys-open');
  await page.click('#noteX'); await page.keyboard.press('/'); await page.waitForTimeout(200);
  const a = await ev(() => ({ n: document.getElementById('note').className, k: document.getElementById('keys').className, tab: !!document.getElementById('noteOpen'), on: !!document.getElementById('keysOn') }));
  expect(a.n === 'min' && a.k === 'off' && a.tab && a.on, '没收起 ' + JSON.stringify(a)); await shot('24-closed');
  await page.click('#keysOn'); const b = await ev(() => { G.rollWishes(); G.UI.renderNote(); if (document.getElementById('note').className !== 'min') throw new Error('第二天便签自己翻出来了'); document.getElementById('noteOpen').click(); return { ui: G.S.ui, x: !!document.getElementById('noteX'), kx: !!document.getElementById('keysX') }; });
  expect(b.ui.note === 2 && b.ui.hints === 1 && b.x && b.kx, '没再打开 ' + JSON.stringify(b)); await page.click('#keysX'); expect(await ev(() => document.getElementById('keys').className === 'off'), '点 × 没收起');
});
await step('直达入口（#159 提案）：正式存档只标导航，不传送、不改时间', async () => {
  const r = await ev(() => { const V = window.Vanilo, c0 = G.S.clock, x0 = G.Car.x, z0 = G.Car.z, g = V.goto('lake'), t = V.time(6), k = V.skipGuide(); const st = V.state(); G.setNav(null); return { sb: V.sandbox, g, t, k, nav: st.nav, moved: Math.hypot(G.Car.x - x0, G.Car.z - z0), dc: Math.abs(G.S.clock - c0), n: V.places().length, bad: V.goto('nowhere') }; });
  expect(r.sb === false && r.g === 'nav' && r.t === false && r.k === false && r.nav === '镜湖' && r.moved < 0.01 && r.dc < 0.01 && r.n >= 8 && r.bad === false, JSON.stringify(r));
});
await step('帧时间可读', async () => { const f = await ev(() => G.fps); expect(Number.isFinite(f) && f > 0, 'fps 无效'); steps.push('  软件渲染 fps≈' + f.toFixed(1) + '（仅供参考，非真机）'); });
// —— 房车水电 B 邀请版（#177）——
const rvSet = (o) => ev((o) => { G.UI.close(); Object.assign(G.S.rv, o); G.UI.dirty = true; }, o);
const rvGet = () => ev(() => ({ ...G.S.rv, log: G.S.rv.log.length }));
const parkHome = () => ev(() => { G.UI.close(); G.Me.mode = 'drive'; G.goHome(); const C = G.Car; C.tele = 0; for (let i = 0; i < 20; i++) C.update(0.033, { th: 0, st: 0, brake: true }, true); return C.atHome; });
const prompt0 = async () => { await page.waitForTimeout(180); return ev(() => (G.UI.prompts[0] || {}).t || ''); };
await step('水电 1：旧存档补默认值，rv 子字段浅合并（#177）', async () => {
  const r = await ev(() => { const K = 'manmankai.save.v1', keep = localStorage.getItem(K), S0 = G.S; localStorage.setItem(K, JSON.stringify({ v: 1, started: true, gold: 5 })); G.load(); const a = JSON.parse(JSON.stringify(G.S.rv));
    localStorage.setItem(K, JSON.stringify({ v: 1, started: true, rv: { fresh: 40 } })); G.load(); const b = JSON.parse(JSON.stringify(G.S.rv)); G.S = S0; if (keep) localStorage.setItem(K, keep); return { a, b }; });
  expect(r.a.fresh === 100 && r.a.grey === 0 && r.a.batt === 100 && r.a.plug === false && Array.isArray(r.a.log), '老存档没补满 ' + JSON.stringify(r.a));
  expect(r.b.fresh === 40 && r.b.grey === 0 && r.b.batt === 100 && r.b.lampDay === 0 && Array.isArray(r.b.log), '子字段没合并 ' + JSON.stringify(r.b));
});
await step('水电 2：驾驶 60 秒、开关路书、离线 9 小时，三项都不减（#177）', async () => {
  await rvSet({ fresh: 50, grey: 20, batt: 60, plug: false });
  const r = await ev(() => { const S = G.S, sol = S.up.solar, f0 = S.fuel; delete S.up.solar; G.Me.mode = 'drive'; const C = G.Car; C.place(0, -10, 0); S.clock = 13;
    for (let i = 0; i < 1800; i++) { C.update(0.033, { th: 1, st: i % 300 < 150 ? 0.4 : -0.4, brake: false }, true); G.rvTick(0.033 / G.GAME_HOUR); }
    G.UI.openBook(0); G.UI.close(); G.catchUp(9 * 3600); const o = { ...S.rv }; if (sol) S.up.solar = sol; S.fuel = f0; return o; });
  expect(r.fresh === 50 && r.grey === 20 && r.batt === 60, '自己变了 ' + JSON.stringify(r));
});
await step('水电 3：车厢里洗澡、做饭按事计量；火塘煮咖啡用清水；天黑车里暖灯自己亮、一晚只算一次（#186）', async () => {
  await rvSet({ fresh: 50, grey: 10, batt: 50, lampDay: 0 });
  const r = await ev(() => { const rv = G.S.rv, o = [], snap = () => o.push([rv.fresh, rv.grey, rv.batt]); G.S.clock = 15; G.rvAct('shower'); snap(); G.rvAct('cook'); snap(); G.rvAct('coffee'); snap();
    G.Me.mode = 'drive'; G.rvAutoLamp(); G.S.clock = 21; G.rvAutoLamp(); G.rvAutoLamp(); G.S.clock = 2; G.S.day++; G.rvAutoLamp(); G.S.day--; snap(); const last = G.rvLast; G.S.clock = 10; return { o, last: last && last.k }; });
  expect(JSON.stringify(r.o) === '[[38,22,48],[36,23,45],[35,24,45],[35,24,41]]' && r.last === 'lamp', JSON.stringify(r));
});
await step('水电 4：归零也不禁用：车厢里两件事都能做、按钮不写扣量、数值不越界、车照常开（#186）', async () => {
  await parkHome(); await rvSet({ fresh: 0, grey: 80, batt: 0, lampDay: 0 });
  await ev(() => { G.S.clock = 21; G.UI.openRV(); const o = G.UI.toast.bind(G.UI); window.__rvT = []; window.__rvToast = o; G.UI.toast = (t, k) => { window.__rvT.push(t); o(t, k); }; });
  const a = await ev(() => ({ n: document.querySelectorAll('[data-rv]').length, dis: document.querySelectorAll('[data-rv][disabled]').length, red: [...document.querySelectorAll('.gauge .gb i')].some(i => /rgb\(2[0-9]{2}, [0-9]{1,2}, /.test(getComputedStyle(i).backgroundColor)), nums: /[−+-]\s?\d/.test(document.querySelector('#sheet .list').textContent), cook: document.querySelector('[data-rv="cook"]').closest('.item').querySelector('p').textContent }));
  await shot('40-rv-empty');
  for (const k of ['shower', 'cook']) await page.click(`[data-rv="${k}"]`);
  await ev(() => G.rvAutoLamp());
  const b = await ev(() => ({ rv: { f: G.S.rv.fresh, g: G.S.rv.grey, b: G.S.rv.batt, k: G.S.rv.lampK }, t: window.__rvT.join('|'), open: G.UI.modal }));   // 软件渲染下点击慢，早的通知可能已经消失，改为记下发过的通知
  await ev(() => { G.UI.toast = window.__rvToast; });
  const c = await ev(() => { G.UI.close(); G.S.clock = 10; const C = G.Car; if (G.S.fuel < 20) G.S.fuel = 100; for (let i = 0; i < 60; i++) C.update(0.033, { th: 1, st: 0, brake: false }, true); const v = C.v; for (let i = 0; i < 40; i++) C.update(0.033, { th: 0, st: 0, brake: true }, true); return v; });
  expect(a.n === 2 && a.dis === 0 && !a.red && !a.nums, '按钮被禁用、用了红色或写了扣量 ' + JSON.stringify(a)); expect(a.cook === '电不够，用卡式炉。', '见底文案不对 ' + JSON.stringify(a));
  expect(b.rv.f === 0 && b.rv.g === 80 && b.rv.b === 0 && b.rv.k === 0.35 && b.open === 'rv', '越界或面板关了 ' + JSON.stringify(b));
  expect(/随车那桶水/.test(b.t) && /卡式炉/.test(b.t) && /蜡烛灯/.test(b.t), '到头的文案没出来 ' + b.t); expect(c > 3, '车开不动 ' + c);
});
await step('水电 5：家位水电桩按顺序：接电 → 添水 → 倒灰水 → 都好了；安顿进日记，开车自动拔线（#177）', async () => {
  expect(await parkHome(), '车没停进家位'); await rvSet({ fresh: 60, grey: 30, batt: 50, plug: false });
  await ev(() => { const S = G.S; S.today = {}; S.clock = 18.2; S.diary = S.diary.filter(n => !(n.p && n.p.id === 'settle')); const Me = G.Me, H = G.W.HOOK; G.Me.exitVan(); for (let k = 0; k < 200 && G.Me.tr; k++) G.Me.trTick(0.05, { th: 0, st: 0 }); Me.mode = 'walk'; Me.x = H.x - 0.9; Me.z = H.z - 0.45; Me.yaw = Math.PI / 2; Me.emo = null; G.Cam.reset(); G.Cam.yaw = -2.3; G.Cam.mode = 0; G.Cam.snap = true; });
  const seq = [];
  for (let i = 0; i < 4; i++) { seq.push(await prompt0()); await page.keyboard.press('e'); if (i === 1) { await page.waitForTimeout(500); await shot('41-rv-fill-crouch'); } }
  const r = await ev(() => ({ rv: { ...G.S.rv, log: G.S.rv.log.length }, settle: !!G.S.today.settle, diary: G.S.diary.some(n => n.p && n.p.id === 'settle' && G.noteText(n).includes('今晚哪儿也不去')), toast: [...document.querySelectorAll('#plist .toast')].some(t => t.textContent.includes('都接好了，今晚住下')) }));
  await page.waitForTimeout(1500); await shot('41-rv-hookup-dusk');
  expect(seq.join('|') === '接上岸电|添满清水|倒灰水|都好了', '顺序不对 ' + seq.join('|'));
  expect(r.rv.plug && r.rv.fresh === 100 && r.rv.grey === 0 && r.settle && r.diary && r.toast, JSON.stringify(r));
  const u = await ev(async () => { G.Me.enterVan(); for (let k = 0; k < 200 && G.Me.tr; k++) G.Me.trTick(0.05, { th: 0, st: 0 }); const C = G.Car; for (let i = 0; i < 30; i++) C.update(0.033, { th: 1, st: 0, brake: false }, true); await new Promise(r => setTimeout(r, 200)); return { plug: G.S.rv.plug, t: [...document.querySelectorAll('#plist .toast')].some(t => t.textContent.includes('电缆收好了')) }; });
  expect(!u.plug && u.t, '开车没自动拔线 ' + JSON.stringify(u));
});
await step('水电 6：车不在家位时，水电桩只提示、不改数值（#177）', async () => {
  await rvSet({ fresh: 60, grey: 30, batt: 50, plug: false });
  await ev(() => { const C = G.Car, Me = G.Me, H = G.W.HOOK; C.place(0, -10, 0); Me.mode = 'walk'; Me.x = H.x - 1.2; Me.z = H.z; });
  const t = await prompt0(); await page.keyboard.press('e'); const r = await rvGet();
  expect(t === '把车停回家位，就能接上水电', '提示不对 ' + t); expect(r.fresh === 60 && r.grey === 30 && !r.plug, '数值被改了 ' + JSON.stringify(r));
  await ev(() => { G.Me.mode = 'drive'; });
});
await step('水电 7：岸电在线 +20%/时、离线回来直接满；太阳能白天 +2%/时、夜里不涨、离线按白天折算（#177）', async () => {
  const r = await ev(() => { const S = G.S, r = S.rv, sol = S.up.solar, c0 = S.clock, o = {};
    r.plug = true; r.batt = 40; G.rvTick(1); o.shore = r.batt; r.batt = 10; G.catchUp(600); o.shoreAway = r.batt; r.plug = false;
    S.up.solar = 1; S.clock = 12; r.batt = 40; G.rvTick(1); o.day = r.batt; S.clock = 22; G.rvTick(1); o.night = r.batt;
    r.batt = 40; G.rvAway(22, 10); o.away = Math.round(r.batt * 10) / 10; r.batt = 40; delete S.up.solar; G.rvAway(8, 10); o.noSolar = r.batt;
    if (sol) S.up.solar = sol; S.clock = c0; r.batt = 70; return o; });
  expect(r.shore === 60 && r.shoreAway === 100 && r.day === 42 && r.night === 42 && r.away === 46 && r.noSolar === 40, JSON.stringify(r));
});
await step('水电 8：中门按 E：门滑开、镜头进车厢、面板在车厢画面上打开；洗澡后读数变；下车关门；去驾驶座能上车；车左侧 E 还是上车（#186）', async () => {
  await parkHome(); await rvSet({ fresh: 72, grey: 18, batt: 64 });
  await ev(() => { const C = G.Car, Me = G.Me, c = Math.cos(C.yaw), s = Math.sin(C.yaw); G.S.clock = 15; G.rvLast = null; Me.mode = 'walk'; Me.x = C.x - 1.45 * c - 0.2 * s; Me.z = C.z + 1.45 * s - 0.2 * c; });
  const t = await prompt0(); await page.keyboard.press('e'); await page.waitForFunction(() => G.UI.modal === 'rv', null, { timeout: 6000 }).catch(() => {}); await page.waitForTimeout(300);
  const inCam = () => { const C = G.Car, p = G.Cam.pos, c = Math.cos(C.yaw), s = Math.sin(C.yaw), dx = p[0] - C.x, dz = p[2] - C.z; return Math.abs(c * dx - s * dz) < 1.0 && Math.abs(s * dx + c * dz) < 2.7 && p[1] - C.rootY > 1 && p[1] - C.rootY < 2.4; };
  const m = await ev((f) => { const inCam = eval(f); return { modal: G.UI.modal, g: document.querySelectorAll('.gauge').length, w: document.getElementById('sheet').scrollWidth <= document.getElementById('sheet').clientWidth + 1, inside: G.Cam.inside, slide: G.Car.slide, gauge: !!(G.Car.rs && G.Car.rs.gauge), cam: inCam(), hud: getComputedStyle(document.getElementById('note')).display === 'none', prompts: G.UI.prompts.length }; }, '(' + inCam + ')');
  await shot('40-rv-panel');
  await page.click('[data-rv="shower"]'); await page.waitForTimeout(400); const mid = await ev(() => ({ modal: G.UI.modal, busy: !!(G.rvIn && G.rvIn.busy), inside: G.Cam.inside })); await shot('40-rv-shower');
  await page.waitForFunction(() => G.UI.modal === 'rv', null, { timeout: 30000 }).catch(() => {});
  const sh = await ev(() => ({ f: Math.round(G.S.rv.fresh), g: Math.round(G.S.rv.grey), b: Math.round(G.S.rv.batt), last: (document.getElementById('rvLast') || {}).textContent || '' }));
  await page.click('#rvOut'); await page.waitForTimeout(700); const out = await ev(() => ({ modal: G.UI.modal, inside: G.Cam.inside, tgt: G.Car.slideTgt, hud: getComputedStyle(document.getElementById('note')).display !== 'none' }));
  await page.keyboard.press('e'); await page.waitForFunction(() => G.UI.modal === 'rv', null, { timeout: 6000 }).catch(() => {});
  await page.click('#rvDrive'); await page.waitForFunction(() => G.Me.mode === 'drive', null, { timeout: 4000 }).catch(() => {}); const inVan = await ev(() => ({ modal: G.UI.modal, mode: G.Me.mode, inside: G.Cam.inside }));
  await ev(() => { const C = G.Car, Me = G.Me, c = Math.cos(C.yaw), s = Math.sin(C.yaw); Me.mode = 'walk'; Me.x = C.x + 1.6 * c + 0.85 * s; Me.z = C.z - 1.6 * s + 0.85 * c; });
  const left = await prompt0(); await ev(() => { G.Me.mode = 'drive'; });
  expect(t === '拉开中门进车里', '门边的 E 是 ' + t); expect(m.modal === 'rv' && m.g === 3 && m.w && m.inside && m.slide > 0.9 && m.gauge && m.cam && m.hud && m.prompts === 0, '没进车厢或面板不对 ' + JSON.stringify(m));
  expect(mid.modal === null && mid.busy && mid.inside, '洗澡时面板没收起 ' + JSON.stringify(mid));
  expect(sh.f === 60 && sh.g === 30 && sh.b === 62 && /刚洗完澡/.test(sh.last), '洗澡后读数不对 ' + JSON.stringify(sh));
  expect(out.modal === null && !out.inside && out.tgt === 0 && out.hud, '下车没关门或镜头没出来 ' + JSON.stringify(out));
  expect(inVan.modal === null && inVan.mode === 'drive' && !inVan.inside, '去驾驶座没用 ' + JSON.stringify(inVan)); expect(left === '上车', '车左侧的 E 是 ' + left);
});
await step('水电 9：补给动机日志按低量区记 low / want，上限 60 条（#177）', async () => {
  const r = await ev(() => { const r = G.S.rv; r.log = []; r.plug = false; r.batt = 20; G.rvPlug(); r.fresh = 90; G.rvFill(); r.grey = 70; G.rvDrain(); const s = G.rvStats(); r.plug = false; for (let i = 0; i < 70; i++) G.rvLog('fill'); const n = r.log.length; r.log = []; return { s: { visits: s.visits, want: s.want, low: s.low, ks: s.rows.map(x => x.k + ':' + x.why).join(',') }, n }; });
  expect(r.s.visits === 3 && r.s.low === 2 && r.s.want === 1 && r.s.ks === 'plug:low,fill:want,drain:low' && r.n === 60, JSON.stringify(r));
});
await step('补给站陈列柜：商品和油漆刷都是 3D 小模型，悬停会转、移开转回来；点刷子换车漆；手机一行两格不溢出', async () => {
  const ink = (sel) => ev((sel) => [...document.querySelectorAll(sel)].map(c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0, h = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 200) { n++; h = (h * 31 + d[i - 3] + d[i - 2] * 3 + d[i - 1] * 7) | 0; } return [n, h]; }), sel);
  await ev(() => { window.__g0 = G.S.gold; G.S.gold = 1500; G.UI.openShop(); }); await page.waitForTimeout(1500); await shot('110-shop-shelves');
  const a = await ink('#sheet .item canvas.m3'), b = await ink('#rowPaint canvas.m3'); expect(a.length === (await ev(() => G.UPGRADES.length)) + 3 && a.every(x => x[0] > 3000), '有商品没画出来 ' + JSON.stringify(a.map(x => x[0]))); expect(b.length === 8 && b.every(x => x[0] > 1500) && new Set(b.map(x => x[1])).size === 8, '刷子没画出来或颜色一样 ' + JSON.stringify(b));
  await page.hover('#sheet .item:nth-child(3) .stage'); await page.waitForTimeout(600); const c = await ink('#sheet .item:nth-child(3) canvas.m3'); expect(c[0][1] !== a[2][1], '悬停没有转'); await shot('111-shop-hover');
  await page.mouse.move(2, 2); await page.waitForFunction(() => G.Shelf.live.size === 0, null, { timeout: 15000 }); const d = await ink('#sheet .item:nth-child(3) canvas.m3'); expect(d[0][1] === a[2][1], '移开后没转回正面');
  await ev(() => { document.getElementById('sheet').scrollTop = 1e6; window.__p0 = G.S.paint; }); await page.click('#rowPaint [data-id="berry"]'); expect(await ev(() => G.S.paint === 'berry' && document.querySelector('#rowPaint [data-id="berry"]').getAttribute('aria-pressed') === 'true'), '点刷子没换车漆'); await page.waitForTimeout(600); await shot('112-shop-brushes');
  await page.setViewportSize({ width: 390, height: 844 }); await ev(() => { document.getElementById('sheet').scrollTop = 0; }); await page.waitForTimeout(300); const m = await ev(() => { const s = document.getElementById('sheet'); return { over: s.scrollWidth - s.clientWidth, cols: getComputedStyle(document.querySelector('.shelves')).gridTemplateColumns.split(' ').length }; }); await shot('113-shop-mobile'); await page.setViewportSize({ width: 1280, height: 800 });
  expect(m.over <= 0 && m.cols === 2, '手机货架溢出 ' + JSON.stringify(m)); await ev(() => { G.S.paint = window.__p0; G.S.gold = window.__g0; G.UI.close(); });
});
await step('水电 10：补给站添清水免费，不改金币（#177）', async () => {
  await rvSet({ fresh: 20 });
  const g0 = await ev(() => { G.UI.openShop(); return G.S.gold; }); await page.click('#waterBtn');
  const r = await ev(() => ({ f: G.S.rv.fresh, gold: G.S.gold, k: (G.S.rv.log[G.S.rv.log.length - 1] || {}).k, dis: document.getElementById('waterBtn').disabled })); await ev(() => G.UI.close());
  expect(r.f === 100 && r.gold === g0 && r.k === 'tap' && r.dis, JSON.stringify(r) + ' 金币原为 ' + g0);
});
await step('水电：手机竖屏面板不横向溢出（#177）', async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'zh-CN' });
  const m = await ctx.newPage(); m.on('pageerror', (e) => errors.push(`pageerror(mobile rv): ${e.message}`)); await m.route('**/fonts.googleapis.com/**', (r) => r.abort());
  await m.goto(url + '?sandbox=1'); await m.waitForTimeout(1500); await m.click('#goStart'); await m.waitForTimeout(400);
  const r = await m.evaluate(() => { Object.assign(G.S.rv, { fresh: 35, grey: 52, batt: 22 }); G.UI.openRV(); const sh = document.getElementById('sheet'), g = [...document.querySelectorAll('.gauge')].map(x => x.getBoundingClientRect().right); return { over: sh.scrollWidth - sh.clientWidth, g: Math.max(...g), w: innerWidth }; });
  await m.screenshot({ path: join(out, '40-rv-portrait.png') }); await ctx.close();
  expect(r.over <= 1 && r.g <= r.w, '竖屏溢出 ' + JSON.stringify(r));
});
await step('直达入口（#159 提案）：带参数的链接进沙盒，不读不写正式存档', async () => {
  const before = await ev(() => { G.save(); G.save = () => {}; return localStorage.getItem('manmankai.save.v1'); });   // 离开页面时不再写一次
  await page.goto(url + '?auto=1&skip=1&goto=hill&time=6&view=first'); await page.waitForTimeout(2500);
  const r = await ev(() => { const st = window.Vanilo.state(); G.save(); return { st, near: Math.hypot(st.x - (G.W.HILL.x + 2), st.z - (G.W.HILL.z + 2)) < 3, cam: G.Cam.mode, chip: !!document.getElementById('cSand'), formal: localStorage.getItem('manmankai.save.v1'), box: !!localStorage.getItem('manmankai.sandbox.v1') }; });
  await shot('25-sandbox-hill-dawn');
  expect(r.st.sandbox && r.st.playing && r.near && r.cam === 1 && r.st.clock >= 6 && r.st.clock < 6.3 && r.st.guide === null && r.chip && r.box, JSON.stringify(r.st) + ' cam ' + r.cam);
  expect(r.formal === before, '沙盒动了正式存档');
});

// —— v0.6：拍卡片机位（#167 第 1 点）——
await step('拍卡片：机位不落进车里，整台车和背景都在裁切框里（家位 / 补给站 / 镜湖 × 开车 / 下车，#167）', async () => {
  const { writeFileSync } = await import('node:fs');
  for (const vp of [{ width: 1280, height: 800 }, { width: 360, height: 740 }]) {
    await page.setViewportSize(vp); await page.waitForTimeout(400);
    for (const id of ['home', 'shop', 'lake']) for (const foot of [false, true]) {
      if (vp.width < 400 && (id !== 'home' || foot)) continue;   // 竖屏只拍家位开车一张
      const r = await ev(([id, foot]) => {
        G.UI.close && G.UI.close(); Vanilo.goto(id); const C = G.Car; for (let i = 0; i < 20; i++) C.update(0.033, { th: 0, st: 0, brake: true }, true);
        if (foot) {   // 复现原 bug：人在车旁约 6 m，朝向 +0.75 rad 正好指向车
          G.Me.exitVan(); for (let k = 0; k < 200 && G.Me.tr; k++) G.Me.trTick(0.05, { th: 0, st: 0 }); const a = C.yaw - 1.2, Me = G.Me; Me.x = C.x + Math.sin(a) * 6; Me.z = C.z + Math.cos(a) * 6;
          Me.yaw = Math.atan2(C.x - Me.x, C.z - Me.z) - 0.75;
        }
        const cam = G.photoCam(), H = G.MD.vans[G.S.variant].H, p = cam.pos, t = cam.target;
        const dx = p[0] - C.x, dz = p[2] - C.z, c = Math.cos(C.yaw), s = Math.sin(C.yaw), lx = dx * c - dz * s, lz = dx * s + dz * c;
        const inside = Math.abs(lx) <= 1.05 && Math.abs(lz) <= 2.8 && p[1] <= C.rootY + H;
        // 投影：裁切框 680:520，水平半角 0.5 rad
        let f = [t[0] - p[0], t[1] - p[1], t[2] - p[2]]; const fl = Math.hypot(...f); f = f.map(v => v / fl);
        let rr = [-f[2], 0, f[0]]; const rl = Math.hypot(...rr); rr = rr.map(v => v / rl); const up = [rr[1] * f[2] - rr[2] * f[1], rr[2] * f[0] - rr[0] * f[2], rr[0] * f[1] - rr[1] * f[0]];
        const tx = Math.tan(0.5), ty = tx / 1.31, out = [];
        const fx = Math.sin(C.yaw), fz = Math.cos(C.yaw), rx = Math.cos(C.yaw), rz = -Math.sin(C.yaw), pts = [];
        for (const a of [2.8, -2.8]) for (const b of [1.05, -1.05]) for (const y of [0.1, H]) pts.push([C.x + fx * a + rx * b, C.rootY + y, C.z + fz * a + rz * b]);
        if (id === 'home') pts.push([G.W.FIRE.x, G.W.FIRE.y + 0.3, G.W.FIRE.z]);
        for (const q of pts) { const v = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], d = v[0] * f[0] + v[1] * f[1] + v[2] * f[2], x = (v[0] * rr[0] + v[2] * rr[2]) / d, y = (v[0] * up[0] + v[1] * up[1] + v[2] * up[2]) / d;
          if (!(d > 0 && Math.abs(x) <= tx * 0.98 && Math.abs(y) <= ty * 0.98)) out.push(q.map(n => n.toFixed(1)).join(',')); }
        window.__ph = null; G.snapReq = (cv) => { window.__ph = cv.toDataURL('image/jpeg', 0.8); };
        return { tier: cam.tier, inside, out, pos: p.map(n => +n.toFixed(1)) };
      }, [id, foot]);
      await page.waitForFunction(() => window.__ph, null, { timeout: 5000 });
      const u = await ev(() => window.__ph); writeFileSync(join(out, `28-photo-${id}-${foot ? 'foot' : 'drive'}${vp.width < 400 ? '-portrait' : ''}.jpg`), Buffer.from(u.split(',')[1], 'base64'));
      const tag = `${id}/${foot ? '下车' : '开车'}/${vp.width}`;
      expect(!r.inside, tag + ' 机位在车里 ' + JSON.stringify(r.pos));
      expect(r.tier === 'anchor' || r.tier === 'van', tag + ' 掉到了 ' + r.tier);
      expect(!r.out.length, tag + ' 有点出框 ' + r.out.join(' ｜ '));
    }
  }
  await page.setViewportSize({ width: 1280, height: 800 });
});

// —— #174：技能卡相遇演出来 ——
await step('技能卡相遇：先邀请不结算，按 E 后两人走到位一起做，做到第 3 秒才记路书，金币不变（#174）', async () => {
  const setup = await ev(() => {
    const S = G.S; G.UI.close && G.UI.close(); Vanilo.goto('home'); const C = G.Car; for (let i = 0; i < 20; i++) C.update(0.033, { th: 0, st: 0, brake: true }, true); G.Me.exitVan(); for (let k = 0; k < 200 && G.Me.tr; k++) G.Me.trTick(0.05, { th: 0, st: 0 });
    G.Act = null; G.Cam.mode = 0; G.Cam.dist = 7; S.equip = ['coffee']; S.fireUntil = G.now() + 1e9; S.clock = 21; G.env = G.Env.compute(21);
    const L = G.Guests.list.filter(e => e.p.id !== 'love');
    for (const e of G.Guests.list) { if (e.st === 'parked') e.met = true; e.invite = null; e.act = null; }
    const prep = (e, cards) => { if (e.st !== 'parked') { G.Guests.arrive(e); e.st = 'parked'; e.x = e.p.x; e.z = e.p.z; e.yaw = e.p.yaw; } e.g.cards = cards; e.met = false; e.invite = null; e.act = null; e.t = 600; const cp = G.Guests.charPos(e); e.cx = cp[0]; e.cz = cp[1]; e.cyy = G.W.h(cp[0], cp[1]); };
    prep(L[0], ['fixer']); window.__g = L[0]; window.__g2 = L[1];
    window.__base = { gold: S.gold, pending: S.pending, meets: S.diary.filter(n => n.k === 'meet').length, photos: S.photos.length };
    G.encounters(10); const g = L[0];
    // #187：站到露营者旁边（沿车身方向 2.5 m），镜头从空地一侧朝车看，两个人并排在画面里
    const Me = G.Me, s = Math.sin(g.yaw), c = Math.cos(g.yaw); Me.x = g.cx - s * 2.5; Me.z = g.cz - c * 2.5; Me.vel = 0; Me.yaw = Math.atan2(g.cx - Me.x, g.cz - Me.z);
    window.__camBase = Math.atan2(g.x - g.cx, g.z - g.cz); G.Cam.yaw = window.__camBase; G.Cam.pitch = 0.5; G.Cam.snap = true; G.UI.hudT = 0;
    return { id: g.invite && G.RULES[g.invite.r].id, met: g.met, meets: S.diary.filter(n => n.k === 'meet').length - window.__base.meets };
  });
  expect(setup.id === 'A6' && !setup.met && setup.meets === 0, '邀请阶段就结算了或规则不对 ' + JSON.stringify(setup));
  // #187：机位绕着玩家试几个角度，取第一个「双方都在画面里、镜头到两人的连线不穿过车身、标签在头顶」的；都不行就留最后一个，下面的断言会报
  const frame = () => {
    const g = window.__g, R = G.R, Me = G.Me, C = G.Car, cw = R.canvas.clientWidth, ch = R.canvas.clientHeight, on = (p) => !!p && p[0] > 150 && p[0] < cw - 150 && p[1] > 80 && p[1] < ch - 80;
    const head = [g.cx, (g.cyy || 0) + 1.2, g.cz], a = R.project(head[0], head[1], head[2]), b = R.project(Me.x, G.W.h(Me.x, Me.z) + 0.9, Me.z), cam = G.Cam.pos;
    const inBox = (x, z, v) => { const dx = x - v.x, dz = z - v.z, cs = Math.cos(v.yaw), sn = Math.sin(v.yaw); return Math.abs(dx * cs - dz * sn) <= 1.1 && Math.abs(dx * sn + dz * cs) <= 2.9; };
    const vans = [C].concat(G.Guests.list.filter(e => e.st !== 'empty')); let blocked = 0;
    for (const q of [head, [Me.x, G.W.h(Me.x, Me.z) + 0.9, Me.z]]) for (let i = 1; i < 24; i++) { const t = i / 24, x = cam[0] + (q[0] - cam[0]) * t, y = cam[1] + (q[1] - cam[1]) * t, z = cam[2] + (q[2] - cam[2]) * t; if (y < 3.1 && vans.some(v => inBox(x, z, v))) blocked++; }
    const tag = [...document.querySelectorAll('#bubbles .tag')].find(el => el.style.display !== 'none' && el.textContent.includes('想一起做点什么'));
    return { guest: on(a), me: on(b), a: a && a.slice(0, 2).map(Math.round), b: b && b.slice(0, 2).map(Math.round), blocked, tag: tag ? tag.textContent : '', E: (G.UI.prompts || []).some(p => p.k === 'E' && p.inv === g) };
  };
  let fr = null;
  for (const off of [0.35, -0.35, 0.6, -0.6, 0, 0.9, -0.9]) { await ev((o) => { G.Cam.yaw = window.__camBase + o; G.Cam.snap = true; G.UI.hudT = 0; }, off); await page.waitForTimeout(250); fr = await ev(frame); fr.off = off; if (fr.guest && fr.me && !fr.blocked && fr.tag === '想一起做点什么' && fr.E) break; }
  await page.waitForTimeout(250); await shot('30-meet-invite');
  expect(fr.guest && fr.me, '邀请那一刻双方没有都在画面里（#187） ' + JSON.stringify(fr)); expect(fr.blocked === 0, '邀请者或玩家被车身挡住（#187） ' + JSON.stringify(fr));
  expect(fr.tag === '想一起做点什么' && fr.E, '邀请标签不在邀请者头顶，或没有 E 提示（#187） ' + JSON.stringify(fr));
  const pr = await ev(() => { const p = (G.UI.prompts || []).find(p => p.k === 'E' && /煮/.test(p.t)); if (p) p.fn(); return { t: p && p.t, ph: G.Act && G.Act.ph }; });
  expect(pr.t && pr.ph === 'gather', '没有「煮一杯」提示或没进入 gather ' + JSON.stringify(pr));
  const go = await ev(() => {
    const A = G.Act, g = window.__g, Me = G.Me; Me.x = A.pm.x; Me.z = A.pm.z; G.actTake();
    for (let i = 0; i < 300 && A.ph === 'gather'; i++) G.actTick(0.1);
    const cp = G.Guests.charPos(g);
    for (let i = 0; i < 40; i++) G.actTick(0.1);
    g.t = 0; G.Guests.update(0.1);
    return { ph: A.ph, dSeat: Math.hypot(g.hx - A.gm.x, g.hz - A.gm.z), dHome: Math.hypot(g.hx - cp[0], g.hz - cp[1]), met: g.met, meets: G.S.diary.filter(n => n.k === 'meet').length - window.__base.meets, props: A.props.length, sit: Me.mode, st: g.st };
  });
  expect(go.ph === 'do' && go.dSeat < 0.6 && go.dHome > 10, '露营者没走到火塘对面 ' + JSON.stringify(go));
  expect(go.met && go.meets === 1 && go.props > 0 && go.sit === 'sit', '做到第 3 秒没记路书或没道具 ' + JSON.stringify(go));
  expect(go.st === 'parked', '一起做事时露营者开走了');
  await ev(() => { G.Act.t = 6; G.Cam.yaw = G.Me.yaw + 0.5; G.Cam.snap = true; }); await page.waitForTimeout(500); await shot('31-meet-fire-coffee');
  const end = await ev(() => { const g = window.__g; for (let i = 0; i < 900 && G.Act; i++) G.actTick(0.1); g.t = 600; const cp = G.Guests.charPos(g), b = window.__base;
    return { act: G.Act, back: Math.hypot(g.hx - cp[0], g.hz - cp[1]), gold: G.S.gold - b.gold, pending: G.S.pending - b.pending, invite: g.invite }; });
  expect(end.act === null && end.back < 0.6 && end.gold === 0 && end.pending === 0 && !end.invite, '收尾不对 ' + JSON.stringify(end));
  await page.waitForTimeout(400);
  expect(await ev(() => G.S.photos.length - window.__base.photos) === 1, '第一次做完没有合影');
  // 取消无痕：车边修车（A4 c=3），在 gather 中走远
  const cancel = await ev(() => {
    const S = G.S, g = window.__g2; S.equip = ['fixer'];
    if (g.st !== 'parked') { G.Guests.arrive(g); g.st = 'parked'; g.x = g.p.x; g.z = g.p.z; g.yaw = g.p.yaw; } g.g.cards = ['stars']; g.met = false; g.invite = null; g.act = null; g.t = 600; const cp = G.Guests.charPos(g); g.cx = cp[0]; g.cz = cp[1];
    S.clock = 12; G.encounters(10); const id = g.invite && G.RULES[g.invite.r].id + G.RULES[g.invite.r].one; const m0 = S.diary.filter(n => n.k === 'meet').length;
    G.actStart(g); G.Me.x = g.cx + 50; G.Me.z = g.cz; G.actTick(0.1);
    const r = { id, ph: G.Act && G.Act.ph, invite: !!g.invite, met: g.met, meets: S.diary.filter(n => n.k === 'meet').length - m0 };
    for (let i = 0; i < 600 && G.Act; i++) G.actTick(0.1); r.cleared = G.Act === null; return r;
  });
  expect(cancel.id === 'A4fixer' && cancel.ph === 'home' && cancel.invite && !cancel.met && cancel.meets === 0 && cancel.cleared, '走开后不是礼貌取消 ' + JSON.stringify(cancel));
  // 再接受一次，看车边蹲下敲轮胎
  const van = await ev(() => { const g = window.__g2, Me = G.Me; g.inviteCool = 0; Me.x = g.cx + 2; Me.z = g.cz; G.actStart(g); const A = G.Act; Me.x = A.pm.x; Me.z = A.pm.z; G.actTake();
    for (let i = 0; i < 300 && A.ph === 'gather'; i++) G.actTick(0.1); for (let i = 0; i < 50; i++) G.actTick(0.1); G.Cam.yaw = Me.yaw + 1.1; G.Cam.snap = true; return { ph: A.ph, role: A.youRole, met: g.met }; });
  expect(van.ph === 'do' && van.role === 'fix' && van.met, '车边修车没演起来 ' + JSON.stringify(van));
  await page.waitForTimeout(500); await shot('32-meet-van-fixer');
  await ev(() => { for (let i = 0; i < 900 && G.Act; i++) G.actTick(0.1); });
  expect(await ev(() => G.RULES.every(r => !!r.id)), 'RULES 缺 id');
  const logT = await ev(() => [...document.querySelectorAll('#plist .toast')].filter(t => t.textContent.includes('记进路书')).length); expect(logT <= 1, '同屏叠了 ' + logT + ' 条「记进路书」（#187）');
});
// —— #188：和车友在帐下坐下喝杯茶、聊会天 ——
await step('帐下喝茶：带帐车友才有提示，两人隔桌坐下、倒茶、轮流聊天，记路书一次、首次合影，金币不变，起身礼貌收尾（#188）', async () => {
  const setup = await ev(() => {
    const S = G.S; G.UI.close && G.UI.close(); Vanilo.goto('home'); const C = G.Car; for (let i = 0; i < 20; i++) C.update(0.033, { th: 0, st: 0, brake: true }, true); G.Me.exitVan(); for (let k = 0; k < 200 && G.Me.tr; k++) G.Me.trTick(0.05, { th: 0, st: 0 });
    G.Act = null; G.Cam.mode = 0; S.clock = 16.5; G.env = G.Env.compute(16.5); S.teaPhoto = 0;
    const L = G.Guests.list.filter(e => e.p.id !== 'love');
    const prep = (e, awn) => { if (e.st !== 'parked') { G.Guests.arrive(e); e.st = 'parked'; e.x = e.p.x; e.z = e.p.z; e.yaw = e.p.yaw; } e.g.up.awning = awn; e.g.cards = ['stars']; e.invite = null; e.act = null; e.teaed = false; e.t = 600; const cp = G.Guests.charPos(e); e.cx = cp[0]; e.cz = cp[1]; e.cyy = G.W.h(cp[0], cp[1]); };
    for (const e of G.Guests.list) { e.invite = null; e.act = null; }
    prep(L[0], 1); prep(L[1], 0); window.__t = L[0]; window.__t2 = L[1];
    window.__tb = { gold: S.gold, pending: S.pending, teas: S.diary.filter(n => n.k === 'tea').length, photos: S.photos.length, rv: JSON.stringify(S.rv) };
    const has = (e) => { const tp = G.teaSpot(e), Me = G.Me; Me.x = tp[0] - 1; Me.z = tp[1] - 1; Me.vel = 0; const c = []; G.actPrompts(c); return c.some(x => /喝杯茶/.test(x[1].t)); };
    const no = has(L[1]), yes = has(L[0]); return { no, yes };
  });
  expect(setup.yes && !setup.no, '帐下喝茶提示不对（有帐 / 没帐）' + JSON.stringify(setup));
  await page.waitForTimeout(400);
  const go = await ev(() => {
    const p = (G.UI.prompts || []).find(p => p.k === 'E' && /喝杯茶/.test(p.t)); if (!p) return { none: (G.UI.prompts || []).map(p => p.t) };
    p.fn(); const A = G.Act, g = window.__t, Me = G.Me, sat = Me.mode;
    for (let i = 0; i < 300 && A.ph === 'gather'; i++) G.actTick(0.1);
    for (let i = 0; i < 50; i++) G.actTick(0.1);
    g.t = 0; G.Guests.update(0.1);
    const cups = A.props.filter(q => q.s && q.s[0] < 0.1).length, pot = A.props.some(q => q.parts);
    return { sat, ph: A.ph, dSeat: Math.hypot(g.hx - A.gm.x, g.hz - A.gm.z), across: Math.hypot(A.pm.x - A.gm.x, A.pm.z - A.gm.z), lines: A.lines.length, who: [...new Set(A.lines.map(l => l[0]))].join(), teas: G.S.diary.filter(n => n.k === 'tea').length - window.__tb.teas, cups, pot, st: g.st, sitAct: !!(Me.sitAt && Me.sitAt.act) };
  });
  expect(go.sat === 'sit' && go.sitAct && go.ph === 'do' && go.dSeat < 0.6 && go.across > 1.2 && go.across < 2, '两人没有隔桌坐下 ' + JSON.stringify(go));
  expect(go.lines >= 8 && go.who === 'them,you' && go.cups === 2 && go.pot, '没有茶具或对话 ' + JSON.stringify(go));
  expect(go.teas === 1 && go.st === 'parked', '没记路书或喝茶时车友开走了 ' + JSON.stringify(go));
  await ev(() => { const g = window.__t; G.Act.t = 7; G.Cam.yaw = g.yaw + Math.PI / 2 + 0.25; G.Cam.dist = 7; G.Cam.pitch = 0.05; G.Cam.snap = true; }); await page.waitForTimeout(600); await shot('33-tea-chat');
  await page.setViewportSize({ width: 390, height: 844 }); await ev(() => { G.Cam.snap = true; }); await page.waitForTimeout(600); await shot('34-tea-chat-mobile'); await page.setViewportSize({ width: 1280, height: 800 });
  const end = await ev(() => { const g = window.__t, b = window.__tb; for (let i = 0; i < 900 && G.Act; i++) G.actTick(0.1); g.t = 600; const cp = G.Guests.charPos(g);
    return { act: G.Act, back: Math.hypot(g.hx - cp[0], g.hz - cp[1]), gold: G.S.gold - b.gold, pending: G.S.pending - b.pending, rv: JSON.stringify(G.S.rv) === b.rv, mode: G.Me.mode, teas: G.S.diary.filter(n => n.k === 'tea').length - b.teas }; });
  expect(end.act === null && end.back < 0.6 && end.mode === 'walk', '收尾不对 ' + JSON.stringify(end));
  expect(end.gold === 0 && end.pending === 0 && end.rv, '喝茶改了金币或车上水电 ' + JSON.stringify(end));
  await page.waitForTimeout(400);
  expect(await ev(() => G.S.photos.length - window.__tb.photos) === 1, '第一次喝茶没有合影');
  // 再喝一次：路书不重复记；坐下就起身算「下次再喝」，车友走回原位
  const again = await ev(() => { const g = window.__t, tp = G.teaSpot(g), Me = G.Me; Me.x = tp[0] - 1; Me.z = tp[1] - 1; const ok = G.teaStart(g); for (let i = 0; i < 5; i++) G.actTick(0.1); Me.stand();
    const ph = G.Act && G.Act.ph; for (let i = 0; i < 600 && G.Act; i++) G.actTick(0.1); const cp = G.Guests.charPos(g);
    return { ok, ph, cleared: G.Act === null, back: Math.hypot(g.hx - cp[0], g.hz - cp[1]), teas: G.S.diary.filter(n => n.k === 'tea').length - window.__tb.teas }; });
  expect(again.ok && again.ph === 'home' && again.cleared && again.back < 0.6 && again.teas === 1, '起身收尾或路书去重不对 ' + JSON.stringify(again));
});
await step('篝火弹吉他：火塘边木箱按 E 坐下开弹；没有和弦按键、自己弹；M 静音对吉他生效；空闲露营者绕开火塘和车走来坐下听，停下后各自回去；金币、铁皮罐不变（#154）', async () => {
  const setup = await ev(() => {
    const S = G.S; G.UI.close && G.UI.close(); G.Act = null; if (G.Guitar.on) { G.Me.stand(); G.Guitar.stop(); }
    const C = G.Car; if (G.Me.mode === 'drive') { for (let i = 0; i < 20; i++) C.update(0.033, { th: 0, st: 0, brake: true }, true); G.Me.exitVan(); for (let k = 0; k < 200 && G.Me.tr; k++) G.Me.trTick(0.05, { th: 0, st: 0 }); }
    G.Me.mode = 'walk'; G.Me.sitAt = null; G.Cam.mode = 0; S.clock = 21; G.env = G.Env.compute(21); S.fireUntil = G.now() + 5; if (S.mute) G.A.setMute(false);
    for (const e of G.Guests.list) { e.invite = null; e.act = null; e.rb = null; e.hold = null; if (e.st === 'parked') e.t = 600; }
    const L = G.Guests.list.filter(e => e.p.id === 'g1' || e.p.id === 'g2');
    for (const e of L) { if (e.st !== 'parked') { G.Guests.arrive(e); e.st = 'parked'; e.x = e.p.x; e.z = e.p.z; e.yaw = e.p.yaw; } e.invite = null; e.act = null; e.t = 600; e.inviteCool = 999; const cp = G.Guests.charPos(e); e.cx = cp[0]; e.cz = cp[1]; e.cyy = G.W.h(cp[0], cp[1]); }
    window.__gm = G.Guests.list.map(e => [e.met, e.inviteCool || 0]); for (const e of G.Guests.list) { e.inviteCool = 999; e.met = true; }   // 别让技能卡邀请在测试中途冒出来抢 E、占住露营者
    const c = G.Guitar.crate(), Me = G.Me; Me.x = c.x + 0.7; Me.z = c.z - 0.7; Me.vel = 0;
    window.__gb = { gold: S.gold, pending: S.pending, notes: S.diary.filter(n => n.k === 'guitar').length, sent: G.Away.sent.length, cam: G.Cam.mode, idle: G.Guests.list.filter(e => G.isIdleCamper(e)).length };
    return window.__gb;
  });
  expect(setup.idle >= 2, '营地里没有空闲的露营者 ' + JSON.stringify(setup));
  await page.waitForTimeout(500);
  const pr = await ev(() => ((G.UI.prompts || []).find(p => p.k === 'E') || {}).t || '');
  expect(/弹一会儿吉他/.test(pr), '木箱边没有「弹一会儿吉他」提示：' + pr);
  await page.keyboard.press('e'); await page.waitForTimeout(250);
  const on = await ev(() => { const bar = document.getElementById('gtBar'); return { on: G.Guitar.on, mode: G.Me.mode, gt: !!(G.Me.sitAt && G.Me.sitAt.guitar), cls: document.body.classList.contains('guitar'), bar: !!bar, sent: G.Away.sent.slice(window.__gb.sent), audio: !!G.A.ctx, stand: ((G.UI.prompts || [])[0] || {}).t }; });
  expect(on.on && on.mode === 'sit' && on.gt && on.cls && !on.bar, '没有坐下抱起吉他 ' + JSON.stringify(on));
  expect(on.sent.includes('vl_guitar_start'), '没发 vl_guitar_start ' + JSON.stringify(on.sent));
  // 不按：分解和弦自己拨；静音时一个音都不排，取消静音后又有声音
  const snd = await ev(() => { const Gt = G.Guitar, s = Gt.snd, n0 = s.n; Gt.pressT = -99; Gt.arpT = 0; for (let i = 0; i < 40; i++) Gt.tick(0.05); const idle = s.n - n0;
    G.A.setMute(true); const n1 = s.n; Gt.strum(0); for (let i = 0; i < 40; i++) Gt.tick(0.05); const muted = s.n - n1, master = G.A.master ? G.A.master.gain.value : null;
    G.A.setMute(false); const n2 = s.n; Gt.strum(3); const back = s.n - n2; return { idle, muted, master, back, ctx: !!G.A.ctx }; });
  if (snd.ctx) { expect(snd.idle >= 4, '不按的时候没有自己拨 ' + JSON.stringify(snd)); expect(snd.muted === 0 && snd.master === 0, '静音后吉他还在响 ' + JSON.stringify(snd)); expect(snd.back >= 4, '取消静音后扫弦没声音 ' + JSON.stringify(snd)); }
  else steps.push('  （CI 浏览器没有 AudioContext，声音断言跳过）');
  await page.keyboard.press('m'); await page.waitForTimeout(60); const mk = await ev(() => G.S.mute); await page.keyboard.press('m'); await page.waitForTimeout(60);
  expect(mk === true && await ev(() => G.S.mute) === false, 'M 键没切换静音');
  // 夜里弹两分钟（游戏内逐帧推进）：至少一位空闲露营者走过来坐下；走路时不进火塘、不穿车
  const lis = await ev(() => {
    for (const e of G.Guests.list) e.invite = null; const Gt = G.Guitar, F = G.W.FIRE, C = G.Car; let minFire = 99, minVan = 99, sat = 0, steps = 0;
    for (let i = 0; i < 2400; i++) { Gt.tick(0.05); steps++;
      for (const e of Gt.ls) { const A = e.act; if (!A) continue; if (A.ph === 'gather' || A.ph === 'home') { minFire = Math.min(minFire, Math.hypot(e.hx - F.x, e.hz - F.z));
        const s = Math.sin(C.yaw), c = Math.cos(C.yaw); for (const q of G.dynCircles.concat([-1.75, 0, 1.75].map(o => ({ x: C.x + s * o, z: C.z + c * o, r: 1.05 })))) minVan = Math.min(minVan, Math.hypot(e.hx - q.x, e.hz - q.z) - q.r); } }
      sat = Gt.ls.filter(e => e.act && e.act.ph === 'do').length; if (sat >= 1 && i > 200) break; }
    const seats = Gt.spots(), who = Gt.ls.filter(e => e.act && e.act.ph === 'do').map(e => ({ n: e.g.name, d: Math.min(...seats.map(s => Math.hypot(e.hx - s.x, e.hz - s.z))), st: e.st, h: e.act.gpose && e.act.gpose.h }));
    window.__gl = Gt.ls.slice(); return { sat, steps, who, minFire: +minFire.toFixed(2), minVan: +minVan.toFixed(2), n: Gt.ls.length };
  });
  expect(lis.sat >= 1 && lis.n <= 3, '弹了两分钟没人来听 ' + JSON.stringify(lis));
  expect(lis.who.every(w => w.d < 0.3 && w.h > 0.2 && w.st === 'parked'), '听众没坐到原木上 ' + JSON.stringify(lis));
  expect(lis.minFire > 1.45 && lis.minVan > 0.2, '听众穿过了火塘或车 ' + JSON.stringify(lis));
  await ev(() => { const Me = G.Me; G.Cam.mode = 0; G.Cam.yaw = -2.0; G.Cam.dist = 15; G.Cam.pitch = 0.42; G.Cam.snap = true; Me.yaw = Me.sitAt.yaw; for (const b of G.UI.bubbles) b.t = 0; /* 机位在火塘东北、隔着火看你和听众 */ });
  await page.waitForTimeout(800); await shot('35-guitar-campfire');
  await page.setViewportSize({ width: 390, height: 844 }); await ev(() => { G.Cam.snap = true; }); await page.waitForTimeout(700);
  const mob = await ev(() => ({ bar: !!document.getElementById('gtBar'), vis: getComputedStyle(document.getElementById('tbtns')).display }));
  await shot('36-guitar-campfire-mobile'); await page.setViewportSize({ width: 1280, height: 800 });
  expect(!mob.bar && mob.vis !== 'none', '手机竖屏还有和弦按钮，或右下「起身」按钮不见了 ' + JSON.stringify(mob));
  // 动作打磨（用户 2026-12-12）：不按、自己拨 24 秒。左手至少停过 3 个不同的把位，而且是滑过去的（每 0.05 秒最多挪 0.1 m）；
  // 至少低头往左看过一次把位（头转过 0.45、低过 0.3 弧度），其余时间抬头朝前；上身左右在晃。然后拍两张近景：看把位、抬头
  const an = await ev(() => { const Gt = G.Guitar; Gt.pressT = -99; const rest = new Set(), n0 = Gt.an.n; let tt = G.Me.t || 0, px = null, maxStep = 0, yawMax = -9, pitchAt = 0, fwd = 0, n = 0, leanMin = 9, leanMax = -9, xMin = 9, xMax = -9;
    for (let i = 0; i < 480 && Gt.on; i++) { Gt.tick(0.05); tt += 0.05; const p = Gt.pose(tt), x = p.handL[0]; n++;
      if (px != null) maxStep = Math.max(maxStep, Math.abs(x - px)); px = x; xMin = Math.min(xMin, x); xMax = Math.max(xMax, x); if (Gt.an.sk >= 1) rest.add(Gt.an.g1.toFixed(3));
      if (p.headYaw > yawMax) { yawMax = p.headYaw; pitchAt = p.headPitch; } if (Gt.an.lk < 0.1 && Math.abs(p.headYaw) < 0.3) fwd++;
      leanMin = Math.min(leanMin, p.lean); leanMax = Math.max(leanMax, p.lean); }
    return { on: Gt.on, rest: [...rest], range: +(xMax - xMin).toFixed(3), maxStep: +maxStep.toFixed(3), glances: Gt.an.n - n0, yawMax: +yawMax.toFixed(2), pitchAt: +pitchAt.toFixed(2), fwd: +(fwd / n).toFixed(2), lean: +(leanMax - leanMin).toFixed(3) }; });
  steps.push('  吉他手动作 24 秒：' + JSON.stringify(an));
  expect(an.on && an.rest.length >= 3 && an.range > 0.12 && an.maxStep < 0.1, '左手没有换把位，或者是瞬移过去的 ' + JSON.stringify(an));
  expect(an.glances >= 1 && an.yawMax > 0.45 && an.pitchAt > 0.3, '24 秒里没有低头往左看把位 ' + JSON.stringify(an));
  expect(an.fwd > 0.4 && an.lean > 0.03, '没有抬头朝前的时候，或者上身不晃 ' + JSON.stringify(an));
  // #256：右手和小臂一直在琴面外。琴面外表面在人物本地 z ≈ 0.4133，琴桥最高 0.432；把手、肘到手的小臂采样点转回吉他本地，落在琴身轮廓里的都要在琴面前面
  const rh = await ev(() => { const Gt = G.Guitar, keep = [Gt.strumK, Gt.pickK]; let hand = 9, arm = 9, n = 0;
    for (const sk of [0, 0.25, 0.5, 0.75, 1]) for (const pk of [0, 0.5, 1]) for (let t = 0; t < 4; t += 0.5) { Gt.strumK = sk; Gt.pickK = pk; const p = Gt.pose(t), H = p.handR, E = p.elbowR; if (!E) return { miss: 1 };
      hand = Math.min(hand, H[2] - 0.06);
      for (let i = 0; i <= 20; i++) { const k = i / 20, q = [0, 1, 2].map(j => E[j] + (H[j] - E[j]) * k), dx = q[0] - 0.02, dy = q[1] - 0.5, c = Math.cos(0.22), s = Math.sin(0.22), gx = (dx * c + dy * s) / 1.7, gy = (dy * c - dx * s) / 1.7;
        if (gx > -0.225 - 0.04 && gx < 0.2 + 0.04 && Math.abs(gy) < 0.155 + 0.04) { arm = Math.min(arm, q[2] - 0.06); n++; } } }
    [Gt.strumK, Gt.pickK] = keep; return { hand: +hand.toFixed(3), arm: +arm.toFixed(3), n }; });
  expect(!rh.miss && rh.n > 0 && rh.hand > 0.432 && rh.arm > 0.4133, '弹吉他的右手或小臂陷进琴身 ' + JSON.stringify(rh));
  const cam0 = await ev(() => { const C = G.Cam, k = { yaw: C.yaw, dist: C.dist, pitch: C.pitch }; C.yaw = -0.64; C.dist = 4.2; C.pitch = 0.2; C.snap = true; G.Guitar.strum(0); G.Guitar.glance(5); for (const b of G.UI.bubbles) b.t = 0; return k; });
  await page.waitForTimeout(900); await shot('35b-guitar-look-hand');
  await ev(() => { const Gt = G.Guitar; Gt.strum(2); Gt.an.goal = 0; Gt.an.lT = 9; G.Cam.snap = true; for (const b of G.UI.bubbles) b.t = 0; });
  await page.waitForTimeout(900); await shot('35c-guitar-look-up');
  await ev((k) => { Object.assign(G.Cam, k); G.Cam.snap = true; }, cam0);
  // 起身：E 放下吉他；听众待一会儿各自回车边，路书记一行，统计按人数分档
  await page.waitForTimeout(200); await page.keyboard.press('e'); await page.waitForTimeout(150);
  const end = await ev(() => { const Gt = G.Guitar, b = window.__gb, L = window.__gl; for (let i = 0; i < 1400 && Gt.ls.length; i++) Gt.tick(0.05);
    const back = L.map(e => { const cp = G.Guests.charPos(e); return +Math.hypot(e.hx - cp[0], e.hz - cp[1]).toFixed(2); });
    const notes = G.S.diary.filter(n => n.k === 'guitar'), last = notes[notes.length - 1];
    return { on: Gt.on, mode: G.Me.mode, cls: document.body.classList.contains('guitar'), left: Gt.ls.length, acts: L.map(e => !!e.act), back, st: L.map(e => e.st), gold: G.S.gold - b.gold, pending: G.S.pending - b.pending, notes: notes.length - b.notes, line: last ? G.noteText(last) : '', sent: G.Away.sent.slice(b.sent) }; });
  expect(!end.on && end.mode === 'walk' && !end.cls, '起身后还在弹 ' + JSON.stringify(end));
  expect(end.left === 0 && end.acts.every(a => !a) && end.back.every(d => d < 0.6) && end.st.every(s => s === 'parked'), '听众没回到自己车边 ' + JSON.stringify(end));
  expect(end.gold === 0 && end.pending === 0, '弹吉他改了金币或铁皮罐 ' + JSON.stringify(end));
  expect(end.notes === 1 && /弹了一会儿吉他/.test(end.line) && /来听了/.test(end.line), '路书没记弹吉他 ' + JSON.stringify(end));
  expect(end.sent.some(s => /^vl_guitar_listeners_(1|2|3plus)$/.test(s)), '没发听众人数分档 ' + JSON.stringify(end.sent));
  await ev(() => { G.S.clock = 16.5; G.env = G.Env.compute(16.5); G.Guests.list.forEach((e, i) => { e.met = window.__gm[i][0]; e.inviteCool = window.__gm[i][1]; }); });
});
// 沙盒直达：?sandbox=1&auto=1&guitar=1&time=21，手机竖屏（真触屏）抱琴
await step('篝火弹吉他：沙盒 ?guitar=1 直接坐到火塘边开弹，手机竖屏没有和弦按钮；圣诞老人弹《Jingle Bells》（#154）', async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'zh-CN' });
  const m = await ctx.newPage(); m.on('pageerror', (e) => errors.push(`pageerror(guitar mobile): ${e.message}`)); await m.route('**/fonts.googleapis.com/**', (r) => r.abort());
  await m.goto(url + '?sandbox=1&auto=1&skip=1&guitar=1&time=21'); await m.waitForTimeout(1500);
  const s0 = await m.evaluate(() => ({ on: G.Guitar.on, sandbox: G.SANDBOX, saved: !!localStorage.getItem('manmankai.save.v1'), parked: G.Guests.list.filter(e => e.st === 'parked').length }));
  expect(s0.on && s0.sandbox && !s0.saved && s0.parked >= 1, '沙盒没直接开弹 ' + JSON.stringify(s0));
  const s1 = await m.evaluate(() => { const Gt = G.Guitar; for (const e of G.Guests.list) { e.invite = null; e.met = true; } for (let i = 0; i < 2400 && !Gt.ls.some(e => e.act && e.act.ph === 'do'); i++) Gt.tick(0.05); G.S.fireUntil = G.now() + 5; G.Cam.yaw = -2.0; G.Cam.dist = 12; G.Cam.pitch = 0.42; G.Cam.snap = true; return { bar: !!document.getElementById('gtBar'), song: !!Gt.song, sat: Gt.ls.filter(e => e.act && e.act.ph === 'do').length }; });
  expect(!s1.bar && !s1.song, '默认地图不该有和弦按钮，也不该弹圣诞歌 ' + JSON.stringify(s1)); expect(s1.sat >= 1, '沙盒里没人来听 ' + JSON.stringify(s1));
  await m.waitForTimeout(800); await m.screenshot({ path: join(out, '37-guitar-sandbox-mobile.png') });
  const s2 = await m.evaluate(() => { const Gt = G.Guitar; G.Me.stand(); Gt.stop(); G.Xmas.set(true); G.Xmas.apply(); const c = Gt.crate(); G.Me.x = c.x + 0.7; G.Me.z = c.z - 0.7; const ok = Gt.start(), n0 = Gt.snd.n; for (let i = 0; i < 120; i++) Gt.tick(0.05); G.Cam.snap = true; return { ok, song: Gt.song === Gt.SONG, i: Gt.songI, n: Gt.snd.n - n0, ctx: !!G.A.ctx }; });
  expect(s2.ok && s2.song && s2.i > 15 && (!s2.ctx || s2.n > 15), '圣诞老人没弹《Jingle Bells》 ' + JSON.stringify(s2));
  await m.waitForTimeout(900); await m.screenshot({ path: join(out, '37b-guitar-santa-jingle.png') }); await ctx.close();
});
await step('邀请留得住：16 m 外开口招呼时就有 E；天亮过了、停车到点了，你在旁边就不收回也不开走；人在背后时标签钉在屏幕边（#187）', async () => {
  // #216：这一步偶发「等『来呀』气泡超时」。露营者只在底部第一个 E 就是这份邀请时才开口（acts.js，#187），
  // 而 9 m 外的邀请排在 3.3 + 0.01 × 距离（约 3.4），比「就近互动」靠后。下面找到的站位（1 号位露营者东边约 (-2.3, -10.3)）离营地狗的路肩网点 w1 (-3.8, -12) 只有 2.3 m，
  // 狗溜达、趴在那一段时，4 m 内的「扔根树枝」（距离 − 1.2）就抢了第一个 E，露营者一直不开口（#234 加小动物以后才有）。这一步只测邀请：先让小动物歇着，结束后照原样打开
  await ev(() => { window.__petsOff = G.Pets.off; G.Pets.off = true; });
  try {
  const setup = await ev(() => {
    const S = G.S, W = G.W, C = G.Car, Me = G.Me, g = window.__g; G.UI.close && G.UI.close(); G.Act = null; if (Me.sitAt) Me.stand();
    for (const e of G.Guests.list) { if (e.st === 'parked') e.met = true; e.invite = null; e.act = null; e.inviteCool = 0; e.invHold = 0; e.heldT = 0; }
    if (g.st !== 'parked') { G.Guests.arrive(g); g.st = 'parked'; g.x = g.p.x; g.z = g.p.z; g.yaw = g.p.yaw; }
    S.equip = ['coffee']; S.fireUntil = 0; S.clock = 5.5; G.env = G.Env.compute(5.5); g.g.cards = ['sunrise']; g.met = false; g.t = 600; const cp = G.Guests.charPos(g); g.cx = cp[0]; g.cz = cp[1]; g.cyy = W.h(cp[0], cp[1]);
    // 找一个 9 m 外、旁边没有别的 E（车、火塘、罐子、水电桩）的站位
    let at = null, at2 = null; const vans = [C].concat(G.Guests.list.filter(e => e.st !== 'empty'));
    for (let k = 0; k < 72 && !at; k++) { const a = (k % 24) * Math.PI / 12, R9 = [9, 7.5, 11][k / 24 | 0], x = g.cx + Math.sin(a) * R9, z = g.cz + Math.cos(a) * R9, far = (o, r) => Math.hypot(o.x - x, o.z - z) > r;
      const inBox = (px, pz, v) => { const dx = px - v.x, dz = pz - v.z, cs = Math.cos(v.yaw), sn = Math.sin(v.yaw); return Math.abs(dx * cs - dz * sn) <= 1.2 && Math.abs(dx * sn + dz * cs) <= 3; };
      let seen = true; for (let i = 1; i < 20; i++) { const t = i / 20, px = x + (g.cx - x) * t, pz = z + (g.cz - z) * t; if (vans.some(v => inBox(px, pz, v))) seen = false; }   // 站位和露营者之间不隔着车
      if (W.inCamp(x, z) && vans.every(v => far(v, 5.2)) && far(W.FIRE, 5.5) && far(W.JAR, 4) && far(W.HOOK, 3.5)) { const p = W.push(x, z, 0.5); if (!p[0] && !p[1]) { if (seen) at = [x, z, a, 1]; else if (!at2) at2 = [x, z, a, 0]; } } }
    at = at || at2;   // 找不到看得见的站位就退回隔着车的：E 提示和气泡照样要有，只是截图里人被车挡着
    if (!at) return { at: null };
    Me.mode = 'walk'; Me.x = at[0]; Me.z = at[1]; Me.vel = 0; Me.yaw = at[2] + Math.PI; G.Cam.mode = 0; G.Cam.dist = 7; G.Cam.pitch = 0.12; G.Cam.yaw = at[2] + Math.PI + 0.3; G.Cam.snap = true;
    for (const b of G.UI.bubbles) b.el.remove(); G.UI.bubbles = []; document.getElementById('plist').innerHTML = '';   // 上一步留下的气泡和通知
    G.encounters(10); return { at, id: g.invite && G.RULES[g.invite.r].id, d: Math.hypot(Me.x - g.cx, Me.z - g.cz), hold: g.invHold };
  });
  expect(setup.at && setup.id === 'A1' && setup.d > 7, '没摆出 9 m 外的清晨邀请 ' + JSON.stringify(setup));
  await page.waitForFunction(() => [...document.querySelectorAll('#bubbles .bubble')].some(b => b.textContent.includes('来呀')), null, { timeout: 25000 }).catch(async (e) => {
    // 超时时把「为什么没开口」带出来：第一个 E 是谁、邀请还在不在、人离多远
    const why = await ev(() => { const g = window.__g, Me = G.Me, P = G.UI.prompts || []; return { top: P.map(p => p.k + ' ' + p.t).slice(0, 3), inv: P.some(p => p.inv === g), id: g.invite && G.RULES[g.invite.r].id, st: g.st, d: +Math.hypot(Me.x - g.cx, Me.z - g.cz).toFixed(1), mode: Me.mode, act: !!G.Act, modal: G.UI.modal || null, clock: +G.S.clock.toFixed(2) }; }).catch(() => null);
    throw new Error(e.message + ' ' + JSON.stringify(why));
  });
  const said = await ev(() => { const g = window.__g, P = G.UI.prompts || []; return { top: P[0] && P[0].k + ' ' + P[0].t, inv: !!P[0] && P[0].inv === g, tag: [...document.querySelectorAll('#bubbles .tag')].some(el => el.style.display !== 'none' && el.textContent === '想一起做点什么') }; });
  expect(said.inv && /日出/.test(said.top), '露营者说「来呀，一起」时底部没有对应的 E 提示 ' + JSON.stringify(said)); expect(said.tag, '邀请标签没在画面里');
  await shot('30b-invite-far-prompt');
  // 镜头俯得深、人高出画面：标签钉在上边，带 ↑
  await ev(() => { G.Cam.pitch = 0.75; G.Cam.snap = true; }); await page.waitForTimeout(400);
  const top = await ev(() => { const el = [...document.querySelectorAll('#bubbles .tag')].find(el => el.style.display !== 'none' && el.textContent.includes('想一起做点什么')); return el ? { t: el.textContent, y: parseFloat(el.style.top) } : null; });
  expect(top && (top.t === '想一起做点什么' || (/^↑ /.test(top.t) && top.y < 200)), '镜头俯得深时邀请标签没有留在画面里 ' + JSON.stringify(top));
  await ev(() => { G.Cam.pitch = 0.12; G.Cam.snap = true; });
  // 背对邀请者：标签钉到屏幕边上
  await ev(() => { window.__yaw0 = G.Cam.yaw; G.Cam.yaw += 2.1; G.Cam.snap = true; }); await page.waitForTimeout(500);
  const pin = await ev(() => { const el = [...document.querySelectorAll('#bubbles .tag')].find(el => el.style.display !== 'none' && el.textContent.includes('想一起做点什么')); return el ? { t: el.textContent, x: parseFloat(el.style.left) } : null; });
  expect(pin && /←|→/.test(pin.t) && (pin.x <= 130 || pin.x >= 1280 - 130), '背对邀请者时标签没有钉在屏幕边 ' + JSON.stringify(pin)); await shot('30c-invite-offscreen-tag');
  await ev(() => { G.Cam.yaw = window.__yaw0; G.Cam.snap = true; });
  const r = await ev(() => {
    const S = G.S, g = window.__g, Me = G.Me, out = {}, sim = (sec) => { for (let i = 0; i < sec * 10; i++) { G.Guests.update(0.1); G.encounters(0.1); G.actTick(0.1); } }, id = () => g.invite ? G.RULES[g.invite.r].id : null;
    const fee = G.Guests.fee(g);
    S.clock = 10; G.env = G.Env.compute(10); g.t = 0.5; sim(45); out.near = { st: g.st, id: id(), E: (() => { const c = []; G.actPrompts(c); return c.some(x => x[1].inv === g); })() };   // 清晨过了、停车到点了，你还在旁边
    out.fee = G.Guests.fee(g) === fee;
    g.t = 600; const x0 = Me.x, z0 = Me.z; Me.x = g.cx + 300; sim(15); out.away15 = { st: g.st, id: id() };   // 走开 15 秒：邀请还在
    g.t = 0.5; sim(5); out.leave = g.st;   // 走开后到点：照常开走，不会卡在车位上
    Me.x = x0; Me.z = z0; return out;
  });
  expect(r.near.st === 'parked' && r.near.id === 'A1' && r.near.E, '你在旁边时邀请被收回或露营者开走了 ' + JSON.stringify(r)); expect(r.fee, '多等一会儿改了停车费');
  expect(r.away15.st === 'parked' && r.away15.id === 'A1', '走开 15 秒邀请就没了 ' + JSON.stringify(r)); expect(r.leave !== 'parked', '走开并到点后露营者没有开走 ' + JSON.stringify(r));
  } finally { await ev(() => { G.Pets.off = !!window.__petsOff; }); }
});
// —— #178：NPC 营地观光 ——
await step('NPC 观光：沿路网去镜湖 / 旧镇再回车位，不涉水、不改停车费、存档按停着存（#178）', async () => {
  const r = await ev(() => {
    const W = G.W, out = {}; G.UI.close && G.UI.close(); Vanilo.goto('home'); const C = G.Car; for (let i = 0; i < 20; i++) C.update(0.033, { th: 0, st: 0, brake: true }, true);
    G.S.clock = 12; G.env = G.Env.compute(12);
    for (const e of G.Guests.list) if (e.st !== 'empty' && e.st !== 'parked') { e.st = 'empty'; e.g = null; e.t = 9999; }
    for (const e of G.Guests.list) if (e.st === 'empty') e.t = 9999;
    // 1 路网：去镜湖、旧镇都有路，路上的点都在路面内、不进水
    for (const id of ['lake', 'town']) { const at = G.SIGHTS[id].at(), p = W.route(0, -1, at.x, at.z); out['route_' + id] = !!p && p.length > 10 && p.every(q => W.roadDist(q[0], q[1]) < 1.0 && W.surface(q[0], q[1]).type !== 'water'); }
    // 2 往返：touring → sight → returning → parked，回到车位，停车时长不变
    const ok = Vanilo.tour('g2', 'lake'), e = G.Guests.list.find(e => e.p.id === 'g2'); e.t = 9000; const stay = e.g.stay, fee = G.Guests.fee(e), seen = [e.st];
    let wet = 0, offRoad = 0, saved = null;
    for (let i = 0; i < 6000 && !(e.st === 'parked' && seen.length > 1); i++) { G.Guests.update(0.1); if (seen[seen.length - 1] !== e.st) seen.push(e.st);
      if (W.surface(e.x, e.z).type === 'water') wet++; if (e.st === 'touring' && !W.inCamp(e.x, e.z) && W.roadDist(e.x, e.z) > 4.5) offRoad++;
      if (e.st === 'sight' && !saved) { G.Guests.store(); saved = G.S.pitches.g2 && G.S.pitches.g2.st; out.sightAt = [+e.x.toFixed(1), +e.z.toFixed(1)]; } }
    Object.assign(out, { ok, seen: seen.join('>'), back: Math.hypot(e.x - e.p.x, e.z - e.p.z), stay: e.g.stay === stay, fee: G.Guests.fee(e) === fee, wet, offRoad, saved });
    // 3 对头：一辆去旧镇，一辆同时进营地，120 秒内都到
    // #216：第 2 段模拟了几百分钟，别的车位（爱心车位、3 号位…）的车可能正好到点开走，或者走后又来了一辆；它在大门口 16 m 内时，
    // 游戏会让新来的车等 2 分钟再进（Guests.update 里的「门口有车」），下面的 b 就还是 empty。这一段只测 a、b 两辆对头，先把其它还在路上的车收掉，并记下门口有没有车
    for (const o of G.Guests.list) if (o.p.id !== 'g1' && o.p.id !== 'g2' && (o.st === 'arriving' || o.st === 'leaving')) { o.st = 'empty'; o.g = null; o.t = 9999; }
    const a = G.Guests.list.find(e => e.p.id === 'g1'), b = G.Guests.list.find(e => e.p.id === 'g3'); Vanilo.tour('g1', 'town'); a.t = 9000;
    out.gate = G.Guests.list.filter(o => o !== b && o.st !== 'empty' && o.st !== 'parked' && Math.hypot(o.x, o.z + 47) < 16).map(o => o.p.id + ':' + o.st).join();
    const toast0 = G.UI.toast, cap = []; G.UI.toast = function (t, k) { cap.push(t); return toast0.call(this, t, k); };
    b.st = 'empty'; b.t = 0; G.Guests.update(0.1); const sb = b.st; G.UI.toast = toast0; out.arrToast = cap.find(t => t.includes('到了')) || '';
    for (let i = 0; i < 1200 && !(b.st === 'parked' && a.st !== 'touring'); i++) G.Guests.update(0.1);
    Object.assign(out, { bArr: sb, bNow: b.st, aNow: a.st });
    // 4 离线回放：观光中的车按停着处理
    a.st = 'touring'; G.Guests.sim(1); out.simOk = !G.Guests.list.some(e => e.st === 'touring' || e.st === 'sight' || e.st === 'returning');
    return out;
  });
  expect(r.route_lake && r.route_town, '路网寻路不对 ' + JSON.stringify(r));
  expect(r.ok && r.seen === 'touring>sight>returning>parked' && r.back < 0.3, '观光往返不对 ' + JSON.stringify(r));
  expect(r.wet === 0 && r.offRoad === 0, '观光车下水或离开路面 ' + JSON.stringify(r));
  expect(r.stay && r.fee && r.saved === 'parked', '观光改了停车费或存档状态 ' + JSON.stringify(r));
  expect(r.bArr === 'arriving' && r.bNow === 'parked' && r.aNow !== 'touring', '对头卡住了 ' + JSON.stringify(r));
  expect(r.simOk, '离线回放后还有观光状态');
  expect(/往 3 号位去$/.test(r.arrToast), '到达通知文案不对（多了空格？#187）：' + r.arrToast);
  // 截图：镜湖停车点
  await ev(() => { const e = G.Guests.list.find(e => e.p.id === 'g2'); e.st = 'parked'; Vanilo.tour('g2', 'lake'); e.t = 9000; for (let i = 0; i < 3000 && e.st !== 'sight'; i++) G.Guests.update(0.1);
    const pi = Math.max(0, e.path.length - 8), q = e.path[pi]; G.Me.mode = 'walk'; G.Me.x = q[0]; G.Me.z = q[1]; G.Cam.mode = 0; G.Cam.dist = 9; G.Cam.yaw = Math.atan2(e.x - G.Me.x, e.z - G.Me.z); G.Cam.snap = true; });
  await page.waitForTimeout(600); await shot('35-npc-tour-lake');
});

// —— v0.5：字体与英文版 ——
await step('字体：标题换成思源宋体，不再加载旧的两款', async () => {
  const r = await ev(() => ({ d: getComputedStyle(document.documentElement).getPropertyValue('--display'), links: [...document.querySelectorAll('link[href*="fonts.googleapis"]')].map(l => l.href).join(' ') }));
  expect(/Noto Serif SC/.test(r.d) && /Noto\+Serif\+SC/.test(r.links) && !/ZCOOL|Long\+Cang/.test(r.d + r.links), JSON.stringify(r));
});
await step('以前记下的日记、名字和相遇故事按中文显示（英文在下面英文版那步查）', async () => {
  const r = await ev(() => { const n = { k: 'guest', m: 'guest', p: { n: '阿树', paint: 'mist', variant: 1, pitch: 'g1', h: 3, g: 1 } }, st = { r: 0, c: 1, n: '阿树' };
    const zh = [G.noteText(n), G.nm('Tree'), G.storyText(st), G.noteText({ t: '老存档里的整句' })]; return { zh }; });
  expect(/^阿树的.*走了，在 1 号位歇了 3 小时。我招过手。$/.test(r.zh[0]) && r.zh[1] === '阿树' && /阿树/.test(r.zh[2]) && r.zh[3] === '老存档里的整句', '中文 ' + JSON.stringify(r.zh));
});
// —— #191：偏远修车厂 + 道路救援 ——
await step('修车厂：营业时间 8:00–18:00 卷闸门开合，关着时门洞挡人、开着能进车间（#191）', async () => {
  const r = await ev(() => {
    const Gar = G.Gar, S = G.S, c0 = S.clock, k = (h) => Math.round(Gar.shutter(h) * 100) / 100;
    const ks = [k(7.5), k(8.1), k(12), k(17.9), k(19)], open = [Gar.isOpen(7.9), Gar.isOpen(8), Gar.isOpen(17.99), Gar.isOpen(18)];
    const walkIn = (h) => { S.clock = h; G.dynCircles.length = 0; Gar.collide(); const Me = G.Me; Me.tr = null; Me.mode = 'walk'; Me.sitAt = null; const a = Gar.toWorld(0.6, 9.5); Me.x = a[0]; Me.z = a[1]; Me.yaw = Gar.W().yaw + Math.PI; G.Cam.mode = 0; G.Cam.yaw = Me.yaw; for (let i = 0; i < 120; i++) Me.update(0.033, { th: 1, st: 0, run: false }); return Gar.inside(Me.x, Me.z); };
    const shut = walkIn(22), inn = walkIn(12); S.clock = c0; return { ks, open, shut, inn };
  });
  expect(r.ks[0] === 0 && r.ks[1] > 0.2 && r.ks[1] < 0.6 && r.ks[2] === 1 && r.ks[3] > 0.2 && r.ks[3] < 0.6 && r.ks[4] === 0, '卷闸门开度 ' + JSON.stringify(r.ks));
  expect(r.open.join() === 'false,true,true,false', '营业时间 ' + JSON.stringify(r.open));
  expect(!r.shut && r.inn, '门关着进去了或门开着进不去 ' + JSON.stringify(r));
  await ev(() => { G.S.clock = 10.5; const Me = G.Me, p = G.Gar.toWorld(0.5, 3.2); Me.x = p[0]; Me.z = p[1]; Me.yaw = G.Gar.W().yaw + Math.PI; G.Cam.mode = 0; G.Cam.yaw = Me.yaw - 0.5; G.Cam.pitch = 0.3; G.Cam.snap = true; });
  await page.waitForTimeout(900); await shot('41-garage-inside');
});
await step('没油：车走不动 → 卡片 → 叫道路救援 → 拖车开过来挂上 → 车到修车厂院子（#191）', async () => {
  const r0 = await ev(() => { const C = G.Car, S = G.S, Me = G.Me; G.UI.close(); Me.tr = null; Me.mode = 'drive'; Me.sitAt = null; S.clock = 14; C.place(0, -14, 0); S.fuel = 0.2;
    for (let i = 0; i < 120; i++) C.update(0.033, { th: 1, st: 0, brake: false }, true); const v1 = C.v; for (let i = 0; i < 160; i++) C.update(0.033, { th: 1, st: 0, brake: false }, true); return { fuel: S.fuel, v: C.v }; });
  expect(r0.fuel === 0 && Math.abs(r0.v) < 0.1, '油见底还在走 ' + JSON.stringify(r0));
  await page.waitForTimeout(800);
  expect(await ev(() => G.UI.modal) === 'stranded', '没弹「车走不动了」卡片');
  await page.click('#garCall'); await page.waitForTimeout(200);
  const run = (sec) => ev((sec) => { for (let t = 0; t < sec; t += 0.05) { G.Car.update(0.05, { th: 0, st: 0, brake: false }, false); G.Gar.tick(0.05, true); } return G.Gar.tow && G.Gar.tow.st; }, sec);
  let st = await ev(() => G.Gar.tow && G.Gar.tow.st); expect(st === 'come', '没叫上救援 ' + st);
  for (let k = 0; k < 40 && st !== 'load'; k++) st = await run(0.5);
  expect(st === 'load', '拖车没开到车头前 ' + st);
  const hooked = await ev(() => { const C = G.Car, T = G.Gar.truckState; return { gap: Math.hypot(C.x - T.x, C.z - T.z), dy: Math.abs(G.angDiff(C.yaw, T.yaw)) }; });
  st = await run(2.2); await ev(() => { G.Cam.off = 1.9; G.Cam.snap = true; }); await page.waitForTimeout(700); await shot('42-tow-loading');
  const c0 = await ev(() => G.S.clock); for (let k = 0; k < 20 && st; k++) st = await run(0.5);
  const r = await ev(() => { const C = G.Car, l = G.Gar.toLocal(C.x, C.z); return { lx: l[0], lz: l[1], lift: C.lift, mode: G.Me.mode, clock: G.S.clock, prompts: G.UI.prompts.map(p => p.t) }; });
  expect(hooked.gap < 9 && hooked.dy < 0.05, '挂车时拖车不在车头前 ' + JSON.stringify(hooked));
  expect(!st && Math.abs(r.lx) < 2 && r.lz > 8 && r.lz < 15 && r.lift === 0, '车没到修车厂院子 ' + JSON.stringify(r));
  expect(((r.clock - c0 + 24) % 24) > 0.9, '路上没走时间 ' + (r.clock - c0));
});
await step('找老秦师傅：钱不够也先加到 30%，加上油车就能开（#191）', async () => {
  const r = await ev(() => { const S = G.S, g0 = S.gold; S.gold = 0; S.clock = 11; G.Gar.openPanel(); document.getElementById('garFuel').click(); const f = S.fuel; G.UI.close();
    const C = G.Car; G.Me.mode = 'drive'; for (let i = 0; i < 40; i++) C.update(0.033, { th: -1, st: 0, brake: false }, true); const v = C.v; S.gold = g0; S.fuel = 100; return { f, v }; });
  expect(r.f >= 30 && r.v < -0.5, '加油后还是走不动 ' + JSON.stringify(r));
  await ev(() => G.goHome());
});
await step('英文版：开场、驾驶、路书各页、补给站、说明、回访里没有漏翻的中文', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'en-US' });
  const e = await ctx.newPage(); e.on('pageerror', (x) => errors.push(`pageerror(en): ${x.message}`)); await e.route('**/fonts.googleapis.com/**', (r) => r.abort());
  await e.goto(url); await e.waitForTimeout(1500);
  const cjk = /[㐀-鿿　-〿＀-￯]/, bad = [];
  const scan = async (where) => { const t = await e.evaluate(() => { const b = document.getElementById('bLang'), g = document.getElementById('goLang'), a = [document.title, document.body.innerText]; document.querySelectorAll('[title],[aria-label],[alt]').forEach(x => { if (x !== b && x !== g) a.push(x.getAttribute('title') || '', x.getAttribute('aria-label') || '', x.getAttribute('alt') || ''); }); return a.join('\n'); }); for (const l of t.split('\n')) if (cjk.test(l) && !/^🌐? ?简体中文$/.test(l.trim())) bad.push(where + '：' + l.slice(0, 60)); };
  expect(await e.evaluate(() => G.EN && document.documentElement.lang === 'en'), '没有按浏览器语言进英文'); await scan('开场'); await e.screenshot({ path: join(out, '26-en-start.png') });
  await e.click('#goStart'); await e.waitForTimeout(700);
  await e.evaluate(() => { const o = G.UI.toast.bind(G.UI); window.__t = []; G.UI.toast = (t, k) => { window.__t.push(t); o(t, k); };
    const C = G.Car, S = G.S; for (let i = 0; i < 200; i++) { C.update(0.033, { th: 1, st: i % 60 < 30 ? 1 : -1, brake: false }, true); G.questTick(0.033); } C.horn(); G.cycleNav(); G.navShop(); G.Cam.cycle(); G.Cam.cycle(); C.toggleAwning(); G.goHome();
    for (let i = 0; i < 20; i++) C.update(0.033, { th: 0, st: 0, brake: true }, true); G.endGuide(true); G.Me.exitVan(); S.wood = 5; S.clock = 20.5; G.lightFire(); S.pending = 90; G.collect(); G.collect(); S.gold = 5000; G.buy('awning'); G.grantCard('stars'); G.W.STAMPS.forEach(s => G.stamp(s)); C.fob(); G.Me.doWave(); G.Me.emote('like');
    for (const g of G.Guests.list) if (g.st === 'empty') g.t = 0; for (let i = 0; i < 300; i++) G.Guests.update(0.5); G.encounters(10); for (const g of G.Guests.list) if (g.invite) G.meetNote(g, g.invite); { const tg = G.Guests.list.find(g => g.g); if (tg) G.note('tea', 'tea', { n: tg.g.name, tea: 2, from: 1 }); } for (const g of G.Guests.list) if (g.st === 'parked') g.t = 0; for (let i = 0; i < 200; i++) G.Guests.update(0.5); G.rollWishes(); G.UI.dirty = true;
    Object.assign(S.rv, { fresh: 1, grey: 79, batt: 1, lampDay: 0 }); G.rvAct('shower'); G.rvAct('cook'); G.rvAct('coffee'); G.rvAct('lamp'); G.rvAct('lamp'); G.rvEnter(); G.rvLeave(); G.rvPlug(); G.rvFill(); G.rvDrain(); G.rvUnplug(); G.hookPrompt().fn(); });
  await e.waitForTimeout(500); await scan('画面'); await e.screenshot({ path: join(out, '27-en-hud.png') });
  for (const i of [0, 1, 2, 3, 5]) { await e.evaluate((i) => G.UI.openBook(i), i); await e.waitForTimeout(120); await scan('路书第 ' + (i + 1) + ' 页'); if (i === 0) await e.screenshot({ path: join(out, '28-en-album.png') }); }
  await e.evaluate(() => { G.UI.close(); G.UI.openShop(); }); await scan('补给站');
  await e.evaluate(() => { G.UI.close(); G.UI.openHelp(); }); await scan('说明');
  await e.evaluate(() => { G.UI.close(); G.Fb.ask(); }); await scan('反馈卡片'); await e.evaluate(() => { G.Fb.open('menu'); }); await scan('反馈表单'); await e.screenshot({ path: join(out, '110-fb-en.png') });
  await e.evaluate(() => { G.UI.close(); G.Gar.openPanel(); }); await scan('修车厂面板');
  await e.evaluate(() => { G.UI.close(); G.Gar.openClosed(); }); await scan('修车厂打烊');
  await e.evaluate(() => { G.UI.close(); G.Gar.strandedCard(); }); await scan('车走不动卡片'); await e.evaluate(() => G.UI.close());
  await e.evaluate(() => { G.UI.close(); Object.assign(G.S.rv, { fresh: 0, grey: 80, batt: 0, lampDay: 0 }); G.UI.openRV(); }); await scan('水电面板（见底）');
  await e.evaluate(() => { G.UI.close(); Object.assign(G.S.rv, { fresh: 64, grey: 12, batt: 81, plug: true }); G.UI.openRV(); }); await scan('水电面板'); await e.screenshot({ path: join(out, '40-rv-en.png') });
  await e.evaluate(() => { G.UI.close(); G.UI.openReturn(G.catchUp(3600 * 9), { day: 3, gold: 60 }); }); await e.waitForTimeout(300); await scan('回访'); await e.screenshot({ path: join(out, '29-en-return.png') });
  for (const t of await e.evaluate(() => window.__t)) if (cjk.test(t)) bad.push('通知：' + t.slice(0, 60));
  // 以前记下的日记、名字和相遇故事跟着换（语言在载入时就定了，所以在英文页里查）
  const old = await e.evaluate(() => { const n = { k: 'guest', m: 'guest', p: { n: '阿树', paint: 'mist', variant: 1, pitch: 'g1', h: 3, g: 1 } }; return [G.noteText(n), G.nm('阿树'), G.storyText({ r: 0, c: 1, n: '阿树' }), G.say('fireout')]; });
  expect(/^Tree’s .* has left after resting at pitch 1 for 3 h\. I waved\.$/.test(old[0]) && old[1] === 'Tree' && /Tree’s/.test(old[2]) && /ashes/.test(old[3]) && !/[㐀-鿿]/.test(old[3]), '英文 ' + JSON.stringify(old));
  const sw = await e.evaluate(() => { localStorage.setItem('vanilo.lang', 'zh'); return true; }); await e.reload(); await e.waitForTimeout(1200);
  const back = await e.evaluate(() => ({ en: G.EN, lang: document.documentElement.lang, btn: document.getElementById('bLang').textContent }));
  // 语言菜单（v0.13.5）：九种语言，方向键能走，Esc 关掉，选一种就换过去并记住
  await e.click('#goLang'); const menu = await e.evaluate(() => ({ n: document.querySelectorAll('#langs [role=menuitemradio]').length, on: document.activeElement.dataset.lang })); await e.keyboard.press('ArrowDown'); const down = await e.evaluate(() => document.activeElement.dataset.lang); await e.keyboard.press('Escape'); const shut = await e.evaluate(() => !document.getElementById('langs'));
  await e.click('#goLang'); await e.click('#langs [data-lang=ja]'); await e.waitForFunction(() => document.documentElement.lang === 'ja' && typeof G !== 'undefined' && G.UI && G.UI.modal === 'start', null, { timeout: 30000 });
  const ja = await e.evaluate(() => ({ kept: localStorage.getItem('vanilo.lang'), go: document.getElementById('goStart').textContent, btn: document.getElementById('goLang').textContent })); await ctx.close();
  expect(menu.n === 9 && menu.on === 'zh' && down === 'zh-Hant' && shut, '语言菜单不对 ' + JSON.stringify({ menu, down, shut })); expect(ja.kept === 'ja' && /アルバム|出発/.test(ja.go) && /日本語/.test(ja.btn), '换到日语没成 ' + JSON.stringify(ja));
  expect(!bad.length, '漏翻 ' + bad.length + ' 处：' + bad.slice(0, 6).join(' ｜ '));
  expect(sw && back.en === false && back.lang === 'zh-CN' && back.btn === '简体中文', '选过的语言没记住 ' + JSON.stringify(back));
});
await step('第一次来按 IP 所在国家选语言；/cdn-cgi/trace 不回话也照常开始，按浏览器语言', async () => {
  const go = async (locale, trace) => { const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale }), e = await ctx.newPage(); e.on('pageerror', (x) => errors.push(`pageerror(lang): ${x.message}`)); let asked = 0;
    await e.route('**/fonts.googleapis.com/**', (r) => r.abort()); await e.route('**/cdn-cgi/trace', (r) => { asked++; return trace ? r.fulfill({ contentType: 'text/plain', body: trace }) : undefined; });   // 不给 trace 就一直不回话
    await e.goto(url); await e.waitForFunction(() => localStorage.getItem('vanilo.langAuto'), null, { timeout: 15000 }); await e.waitForFunction(() => typeof G !== 'undefined' && VL.lang === localStorage.getItem('vanilo.langAuto') && G.UI && G.UI.modal === 'start', null, { timeout: 30000 });
    const r = await e.evaluate(() => ({ lang: G.LANG, html: document.documentElement.lang, hand: localStorage.getItem('vanilo.lang') })); await ctx.close(); return { ...r, asked }; };
  const de = await go('en-US', 'h=x\nloc=DE\ntls=x\n'), my = await go('fr-FR', 'loc=MY\n'), none = await go('ko-KR', '');
  expect(de.lang === 'de' && de.html === 'de' && !de.hand && de.asked === 1, '德国没进德语 ' + JSON.stringify(de)); expect(my.lang === 'fr', '没列的国家没按浏览器语言 ' + JSON.stringify(my)); expect(none.lang === 'ko', '等不到国家时不对 ' + JSON.stringify(none));
});

// —— #178 PR-B：搭车（a）、拼车（b）、R 搭便车、存档 ——
// 页面里的小工具：清场、按步推进、沿路网把自己的车「开」过去（每步 1 m，不触发传送判定）
const rideInit = () => {
  window.__ride = {
    reset() {
      const R = G.Ride; G.UI.close && G.UI.close(); Vanilo.goto('home'); const C = G.Car; for (let i = 0; i < 20; i++) C.update(0.033, { th: 0, st: 0, brake: true }, true);
      G.S.clock = 12; G.env = G.Env.compute(12); G.Act = null; G.setNav(null);
      for (const e of G.Guests.list) { e.act = null; e.rb = null; e.hold = null; e.invite = null; if (e.st !== 'empty' && e.st !== 'parked') { e.st = 'empty'; e.g = null; } if (e.st === 'empty') e.t = 9999; else e.t = 9000; }
      R.a = null; R.b = null; R.on = null; R.hop = null; R.lift = null; R.cool = 0; R.q.length = 0; G.Cam.mode = 0; G.Cam.off = 0;
      for (const b of G.UI.bubbles) b.t = 0;   // 上一段留下的气泡不带进下一张截图
    },
    tick(sec, until, dt) { dt = dt || 0.05; let t = 0; for (; t < sec && !(until && until()); t += dt) { G.Guests.update(dt); G.Ride.tick(dt); } return t; },
    loc(v, lx, lz) { const c = Math.cos(v.yaw), s = Math.sin(v.yaw); return [v.x + lx * c + lz * s, v.z - lx * s + lz * c]; },
    drive(bx, bz) {
      const C = G.Car, r = (G.W.route(C.x, C.z, bx, bz) || []).concat([[bx, bz]]); let n = 0, max = 0;
      for (const q of r) for (;;) { const dx = q[0] - C.x, dz = q[1] - C.z, d = Math.hypot(dx, dz); if (d < 0.05) break; const st = Math.min(1, d); C.x += dx / d * st; C.z += dz / d * st; C.yaw = Math.atan2(dx, dz); C.v = 8; max = Math.max(max, st); G.Guests.update(0.1); G.Ride.tick(0.1); n++; }
      C.v = 0; C.place(C.x, C.z, C.yaw); return n;
    },
    rideNotes: () => G.S.diary.filter(n => n.k === 'ride').map(n => G.noteText(n))
  };
};
await ev(rideInit);
await step('搭车 a-1：F 朝观光车招手 → 靠边停下等人 → 副驾门边出现 E；leaving 的车不载（#178）', async () => {
  const r = await ev(() => {
    const T = window.__ride, W = G.W, R = G.Ride, Me = G.Me, out = {}; T.reset(); Vanilo.goto('fire');
    out.ok = Vanilo.tour('g2', 'lake'); const e = G.Guests.list.find(e => e.p.id === 'g2'); e.offered = true; e.t = 9000; window.__e = e;
    Object.assign(out, { gold0: G.S.gold, greets0: G.S.stats.greets }); window.__goldA = G.S.gold;
    T.tick(120, () => !W.inCamp(e.x, e.z)); T.tick(2.5);
    // leaving 的车：只回一句话，不靠边
    e.st = 'leaving'; let p = T.loc(e, -4, 9); Me.x = p[0]; Me.z = p[1]; Me.wave = 0; out.leaving = R.hail([]); out.leavingHold = !!e.hold; e.st = 'touring';
    // #216：去镜湖钓鱼的露营者（#200）走的就是这条公路的路肩，正好在靠边的落点前面时车只挪 0.8 m 就停（Routines.blocks，游戏里这样是对的：不往人身上靠）。
    // 这一步验的是「路肩空着时靠边 2～7 m」，招手到停稳这几秒先让露营者回到各自车边（Routines.off），之后照常；walkers 留着，再失败时看得出路肩上有谁
    out.walkers = G.Guests.list.filter(o => o.st === 'parked' && o.rt && o.hx != null && Math.hypot(o.hx - e.x, o.hz - e.z) < 15).map(o => o.p.id + ':' + (o.rt.what || '') + '@' + o.hx.toFixed(1) + ',' + o.hz.toFixed(1));
    G.Routines.off = true;
    const before = [e.x, e.z]; Me.wave = 0; Me.doWave();
    out.hailed = !!e.hold; out.greets = G.S.stats.greets - out.greets0;
    out.pullT = T.tick(8, () => { if (e.pedBlk) out.pedBlk = 1; if (e.meBlk) out.meBlk = 1; return e.hold && e.hold.ph === 'wait'; }); T.tick(0.3);
    G.Routines.off = false;
    Object.assign(out, { ph: e.hold && e.hold.ph, v: e.v, moved: Math.hypot(e.x - before[0], e.z - before[1]), wet: W.surface(e.x, e.z).type === 'water' });
    const far = []; R.walkPrompts(far, []); out.farPrompt = far.length;
    p = T.loc(e, -2.5, 0.6); Me.x = p[0]; Me.z = p[1]; Me.y = Me.groundY(Me.x, Me.z); Me.yaw = Math.atan2(e.x - Me.x, e.z - Me.z);
    const cand = [], list = []; R.walkPrompts(cand, list); out.prompt = cand[0] && cand[0][1].t; out.name = G.nm(e.g.name);
    G.Cam.mode = 0; G.Cam.dist = 13; G.Cam.pitch = 0.45; G.Cam.yaw = e.yaw + 2.5; G.Cam.snap = true;
    return out;
  });
  expect(r.ok && r.leaving === 2 && !r.leavingHold, 'leaving 的车不该靠边 ' + JSON.stringify(r));
  expect(r.hailed && r.ph === 'wait' && r.v === 0 && r.moved > 2 && r.moved < 7 && !r.wet && r.greets === 1, '招手后没有靠边停稳，或招手多记了 ' + JSON.stringify(r));
  expect(r.farPrompt === 0 && r.prompt === `坐上 ${r.name} 的副驾（去镜湖，再送你回营地）`, '上车提示不对 ' + JSON.stringify(r));
  await page.waitForTimeout(700); await shot('50-ride-hail');
});
await step('搭车 a-2：E 坐上副驾，mode = ride，人跟着车走，V 是副驾第一人称；路上存档按停着存（#178）', async () => {
  const r = await ev(() => {
    const T = window.__ride, R = G.Ride, Me = G.Me, e = window.__e, out = {};
    const cand = []; R.walkPrompts(cand, []); cand[0][1].fn();
    Object.assign(out, { mode: Me.mode, on: R.on === e });
    T.tick(2.5); const p = T.loc(e, -0.45, 0.85);
    Object.assign(out, { v: e.v, hold: !!e.hold, seat: Math.hypot(Me.x - p[0], Me.z - p[1]), st: e.st, pedBlk: !!e.pedBlk, meBlk: !!e.meBlk, goT: +(e.goT || 0).toFixed(1),
      walkers: G.Guests.list.filter(o => o.st === 'parked' && o.rt && o.hx != null && Math.hypot(o.hx - e.x, o.hz - e.z) < 8).map(o => o.p.id + ':' + (o.rt.what || '') + '@' + o.hx.toFixed(1) + ',' + o.hz.toFixed(1)) });   // #216：再失败时看得出是谁拦的车
    // 坐在副驾上的我不会拦住这辆车；按 F 不招手、表情轮打不开
    const w0 = G.S.stats.waves || 0; Me.doWave(); G.UI.openWheel(); out.noWave = (G.S.stats.waves || 0) === w0 && !G.UI.wheel;
    const list = []; R.ridePrompts(list); out.keys = list.map(x => x.k).join('');
    G.save(); const sv = JSON.parse(localStorage.getItem('manmankai.sandbox.v1')), hp = G.W.pitches[0];
    out.saved = sv.pitches.g2 && sv.pitches.g2.st; out.savedPos = Math.hypot(sv.pos.x - hp.x, sv.pos.z - hp.z) < 1; out.savedKeys = Object.keys(sv.pitches.g2).sort().join(',');
    G.Cam.mode = 0; G.Cam.dist = 8.5; G.Cam.pitch = 0.3; G.Cam.off = 2.3; G.Cam.snap = true;   // 从副驾一侧的车头前方看：司机和副驾上的我都在画面里
    return out;
  });
  expect(r.mode === 'ride' && r.on && r.seat < 0.01 && r.st === 'touring' && r.v > 3 && !r.hold, '没坐上副驾或车没再走 ' + JSON.stringify(r));
  expect(r.noWave && r.keys === 'VK', '车上的按键不对 ' + JSON.stringify(r));
  expect(r.saved === 'parked' && r.savedPos && !/rb|hold|ride/.test(r.savedKeys), '搭车时的存档不对 ' + JSON.stringify(r));
  await page.waitForTimeout(900); await shot('50-ride-passenger');
  await page.keyboard.press('v'); await page.waitForTimeout(700);
  const cam = await ev(() => { const e = window.__e, c = G.Cam, b = e.bodyM; return { mode: c.mode, d: b ? Math.hypot(c.pos[0] - e.x, c.pos[2] - e.z) : -1, me: G.Me.mode }; });
  await shot('50-ride-first-person'); await page.keyboard.press('v');
  expect(cam.me === 'ride' && cam.mode === 1 && cam.d >= 0 && cam.d < 1.2, '副驾第一人称机位不在车里 ' + JSON.stringify(cam));
});
await step('搭车 a-3：到镜湖 E 下车走走 → 喇叭提醒 → E 坐回去 → 回到车位 E 下车；路书一条、金币不变（#178）', async () => {
  const r = await ev(() => {
    const T = window.__ride, W = G.W, R = G.Ride, Me = G.Me, e = window.__e, out = {}, seen = [e.st]; let wet = 0, gap = 0;
    const watch = () => { if (seen[seen.length - 1] !== e.st) seen.push(e.st); if (W.surface(e.x, e.z).type === 'water') wet++; if (Me.mode === 'ride') gap = Math.max(gap, Math.hypot(Me.x - e.x, Me.z - e.z)); return false; };
    T.tick(300, () => watch() || e.st === 'sight'); T.tick(0.2);
    Object.assign(out, { at: e.st, tourT: e.tourT, half: !!(R.a && R.a.said.half) });
    let list = []; R.ridePrompts(list); out.sightE = list[0] && list[0].t; list[0].fn();
    Object.assign(out, { offMode: Me.mode, off: !!(R.a && R.a.off), offWet: W.surface(Me.x, Me.z).type === 'water', offD: Math.hypot(Me.x - e.x, Me.z - e.z) });
    T.tick(19, () => watch()); out.honk = !!(R.a && R.a.honk); out.stillSight = e.st === 'sight';
    const cand = []; R.walkPrompts(cand, []); out.backE = cand[0] && cand[0][1].t; if (cand[0]) cand[0][1].fn(); out.reMode = Me.mode;
    T.tick(400, () => watch() || e.st === 'parked'); T.tick(0.3, watch);
    list = []; R.ridePrompts(list); out.homeE = list[0] && list[0].t; out.homeMode = Me.mode; if (list[0]) list[0].fn();
    Object.assign(out, { seen: seen.join('>'), wet, gap, endMode: Me.mode, a: !!R.a, on: !!R.on, back: Math.hypot(e.x - e.p.x, e.z - e.p.z), meBack: Math.hypot(Me.x - e.p.x, Me.z - e.p.z), notes: T.rideNotes(), name: G.nm(e.g.name), dGold: G.S.gold - window.__goldA, car: Math.hypot(G.Car.x - W.pitches[0].x, G.Car.z - W.pitches[0].z) });
    return out;
  });
  expect(r.at === 'sight' && r.tourT > 25 && r.half && r.sightE === '下车走走' && r.offMode === 'walk' && r.off && !r.offWet && r.offD < 4, '到景点下车不对 ' + JSON.stringify(r));
  expect(r.honk && r.stillSight && r.backE === `坐上 ${r.name} 的副驾（回营地）` && r.reMode === 'ride', '返程提醒或再上车不对 ' + JSON.stringify(r));
  expect(r.seen === 'touring>sight>returning>parked' && r.wet === 0 && r.gap < 1.2 && r.back < 0.3, '往返状态不对 ' + JSON.stringify(r));
  expect(r.homeE === '下车' && r.homeMode === 'ride' && r.endMode === 'walk' && !r.a && !r.on && r.meBack < 6 && r.car < 0.5, '回到车位下车不对，或自己的车被挪了 ' + JSON.stringify(r));
  expect(r.notes.length === 1 && r.notes[0] === `搭 ${r.name} 的车去了镜湖，又被送回营地。`, '路书不对 ' + JSON.stringify(r.notes));
  expect(r.dGold === 0, '搭车不该动金币 ' + r.dGold);
});
await step('搭车 a-4：没赶上返程，车自己回去，路书记「只去」；R 搭便车回到自己车门边，免费（#178）', async () => {
  const r = await ev(() => {
    const T = window.__ride, W = G.W, R = G.Ride, Me = G.Me, C = G.Car, out = {}; T.reset(); Vanilo.goto('fire'); G.S.diary = G.S.diary.filter(n => n.k !== 'ride');
    Vanilo.tour('g2', 'lake'); const e = G.Guests.list.find(e => e.p.id === 'g2'); e.offered = true; e.t = 9000;
    T.tick(120, () => !W.inCamp(e.x, e.z)); T.tick(2);
    let p = T.loc(e, -4, 9); Me.x = p[0]; Me.z = p[1]; Me.wave = 0; Me.doWave(); T.tick(8, () => e.hold && e.hold.ph === 'wait');
    p = T.loc(e, -2.5, 0.6); Me.x = p[0]; Me.z = p[1]; out.board = R.board(e);
    T.tick(300, () => e.st === 'sight'); T.tick(0.2); R.exit(); const g0 = G.S.gold;
    out.waited = T.tick(200, () => e.st === 'returning', 0.1); T.tick(0.3);
    Object.assign(out, { a: !!R.a, notes: T.rideNotes(), name: G.nm(e.g.name), mode: Me.mode });
    // R：人在镜湖，车在家位
    const list = []; R.walkPrompts([], list); out.rT = list.find(x => x.k === 'R') && list.find(x => x.k === 'R').t; out.can = R.canLift();
    const d0 = Math.hypot(C.x - Me.x, C.z - Me.z), car0 = [C.x, C.z]; list.find(x => x.k === 'R').fn(); out.lifting = !!R.lift; T.tick(0.25); out.midFade = +R.fadeEl.style.opacity; T.tick(0.6);
    Object.assign(out, { d0, d1: Math.hypot(C.x - Me.x, C.z - Me.z), lift: !!R.lift, fade: R.fadeEl.style.opacity, carMoved: Math.hypot(C.x - car0[0], C.z - car0[1]), gold: G.S.gold - g0, again: R.canLift(), mode2: Me.mode });
    return out;
  });
  expect(r.board && r.waited > 100 && r.waited < 135 && !r.a && r.notes.length === 1 && r.notes[0] === `搭 ${r.name} 的车去了镜湖。`, '没赶上的处理不对（应多等 90 秒再走）' + JSON.stringify(r));
  expect(r.can && r.rT === '搭便车回营地' && r.lifting && r.midFade > 0.9 && r.d0 > 60 && r.d1 < 3 && !r.lift && +r.fade === 0 && r.carMoved === 0 && r.gold === 0 && !r.again && r.mode2 === 'walk', 'R 搭便车不对 ' + JSON.stringify(r));
});
await step('拼车 b-1：露营者走到路边举手 → 车停到 8 m 内停稳 1 秒 → 自己走来上副驾，导航标到镜湖（#178）', async () => {
  const r = await ev(() => {
    const T = window.__ride, R = G.Ride, Me = G.Me, C = G.Car, out = {}; T.reset(); G.S.diary = G.S.diary.filter(n => n.k !== 'ride');
    out.ok = Vanilo.carpool('g2', 'lake'); const e = G.Guests.list.find(e => e.p.id === 'g2'), b = R.b; window.__e = e; window.__gold0 = G.S.gold; e.t = 9000;   // 车位空着时会新来一位，停靠时长拉满，免得中途到点
    out.tourBlocked = G.Guests.startTour(e, 'town') === false;
    T.tick(20, () => b.hand === 1); T.tick(0.5);
    Object.assign(out, { ph: b.ph, hand: b.hand, x: e.hx, z: e.hz, st: e.st, far: Math.hypot(C.x - e.hx, C.z - e.hz) });
    T.tick(3); out.notYet = b.ph === 'ask';   // 车还在家位，离得远：不算答应
    C.place(-1.4, e.hz - 9.5, 0); Me.mode = 'drive'; G.Cam.mode = 0; G.Cam.dist = 11; G.Cam.pitch = 0.42; G.Cam.off = 0; G.Cam.yaw = 0.25; G.Cam.snap = true;
    return out;
  });
  expect(r.ok && r.tourBlocked && r.ph === 'ask' && r.hand === 1 && Math.abs(Math.abs(r.x) - 3.8) < 0.3 && r.st === 'parked' && r.far > 8 && r.notYet, '举手请求不对 ' + JSON.stringify(r));
  await page.waitForTimeout(900); await shot('51-carpool-ask');
  const s = await ev(() => {
    const T = window.__ride, R = G.Ride, C = G.Car, e = window.__e, b = R.b, out = {};
    C.place(-1.4, e.hz - 1, 0); out.d = Math.hypot(C.x - e.hx, C.z - e.hz);
    T.tick(0.8); out.early = b.ph; T.tick(0.5); out.agreed = b.ph;
    out.boardT = T.tick(20, () => b.ph === 'in'); T.tick(0.7);
    const at = G.SIGHTS.lake.at();
    Object.assign(out, { ph: b.ph, nav: G.navTo && G.navTo.label, navAt: G.navTo && Math.hypot(G.navTo.x - at.x, G.navTo.z - at.z), len: b.len, gold: G.S.gold - window.__gold0, seat: Math.hypot(e.hx - T.loc(C, -0.45, 0.85)[0], e.hz - T.loc(C, -0.45, 0.85)[1]) });
    G.Cam.dist = 7; G.Cam.pitch = 0.3; G.Cam.off = 2.4; G.Cam.snap = true;
    return out;
  });
  expect(s.d < 8 && s.early === 'ask' && s.agreed !== 'ask' && s.ph === 'in' && s.boardT < 12 && s.seat < 0.05, '停过去后没上车 ' + JSON.stringify(s));
  expect(s.nav === '镜湖' && s.navAt < 1 && s.len > 60 && s.gold === 0, '导航或计费起点不对 ' + JSON.stringify(s));
  await page.waitForTimeout(900); await shot('51-carpool-seat');
  await page.keyboard.press('v'); await page.waitForTimeout(700); await shot('51-carpool-cockpit'); await page.keyboard.press('v');
});
await step('拼车 b-2：开到镜湖停稳才付，一趟只付一次，金额 = 8 + 每 10 m 1 金（封顶 30），直接进金币；路书一条（#178）', async () => {
  const r = await ev(() => {
    const T = window.__ride, R = G.Ride, C = G.Car, e = window.__e, b = R.b, out = {}, at = G.SIGHTS.lake.at(), pend = G.S.pending, earned = G.S.stats.earned;
    const half = (G.W.route(C.x, C.z, at.x, at.z) || [])[8]; if (half) T.drive(half[0], half[1]);
    T.tick(3); out.midGold = G.S.gold - window.__gold0; out.midPh = b.ph;   // 半路停车：不付
    T.drive(at.x + 4, at.z - 3); out.d = Math.hypot(C.x - at.x, C.z - at.z); out.halfSaid = !!b.said.half;
    T.tick(0.4); out.early = G.S.gold - window.__gold0; T.tick(0.6);
    const fare = G.S.gold - window.__gold0; T.tick(6);
    Object.assign(out, { fare, later: G.S.gold - window.__gold0, want: Math.min(30, 8 + Math.floor(b.len / 10)), len: b.len, ph: b.ph, pend: G.S.pending - pend, earned: G.S.stats.earned - earned, notes: T.rideNotes(), name: G.nm(e.g.name), npcWet: G.W.surface(e.hx, e.hz).type === 'water', npcD: Math.hypot(e.hx - C.x, e.hz - C.z), nav: G.navTo && G.navTo.k });
    window.__fare1 = fare; G.Cam.mode = 0; G.Cam.dist = 9; G.Cam.pitch = 0.4; G.Cam.off = 2.4; G.Cam.snap = true;
    return out;
  });
  expect(r.midGold === 0 && r.midPh === 'in' && r.d < 14 && r.early === 0, '没到就付了，或没停稳就付了 ' + JSON.stringify(r));
  expect(r.fare === r.want && r.fare >= 8 && r.fare <= 30 && r.later === r.fare && r.pend === 0 && r.earned === r.fare, '车费不对 ' + JSON.stringify(r));
  expect(r.ph === 'look' && !r.npcWet && r.npcD < 9 && r.halfSaid && r.nav !== 'ride', '下车后不对 ' + JSON.stringify(r));
  expect(r.notes.length === 1 && r.notes[0] === `捎 ${r.name} 去了镜湖，收了 ${r.fare} 金车费。`, '路书不对 ' + JSON.stringify(r.notes));
  await page.waitForTimeout(700); await shot('51-carpool-fare');
});
await step('拼车 b-3：逛 30 秒后问回程，车还停在旁边就上车；回营地停稳再付一次；之后冷却、不重复（#178）', async () => {
  const r = await ev(() => {
    const T = window.__ride, R = G.Ride, C = G.Car, e = window.__e, b = R.b, out = {};
    out.lookT = T.tick(40, () => b.ph !== 'look'); out.leg = b.leg; out.ph1 = b.ph;
    out.boardT = T.tick(25, () => b.ph === 'in'); T.tick(0.7); out.nav = G.navTo && G.navTo.label; const g1 = G.S.gold;
    T.drive(1.4, -12); T.tick(1.2);
    const fare2 = G.S.gold - g1; T.tick(5);
    Object.assign(out, { fare2, want: Math.min(30, 8 + Math.floor(b.len / 10)), total: G.S.gold - window.__gold0, fare1: window.__fare1, ph: b.ph, notes: T.rideNotes(), name: G.nm(e.g.name) });
    out.homeT = T.tick(60, () => !R.b); Object.assign(out, { rb: !!e.rb, cool: R.cool, st: e.st });
    // 婉拒：举手时把车开出营地，露营者自己回去，不付钱
    R.cool = 0; const g2 = G.S.gold; const e3 = G.Guests.list.find(x => x.p.id === 'g3' && x.st === 'parked') || e; e3.asked = false;
    // #216：开口问的那一刻人正从停着的车旁边走过（#200 起露营者会在路肩上走动，以前是随机碰上）——现在固定摆在车旁 3.5 m、朝路边举手处走；
    // 没走到路边举手之前，车停在旁边不算答应（以前 1 秒就上车了，这一段就成了「载着人开走」，R.b 一直不结束）
    { const cp = G.Guests.charPos(e3), sx = e3.p.side * 3.8, dx = sx - C.x, dz = cp[1] - C.z, dd = Math.hypot(dx, dz) || 1; e3.cx = C.x + dx / dd * 3.5; e3.cz = C.z + dz / dd * 3.5; }
    out.ask3 = !!R.ask(e3, 'town'); T.tick(4); out.ph3 = R.b && R.b.ph; T.drive(0, -60); T.tick(60, () => !R.b); out.declEnd = !R.b && !e3.rb; out.declGold = G.S.gold - g2;
    // 载着人被传送（回家位）：不算到达，不付费
    R.cool = 0; Vanilo.goto('home'); out.ask4 = !!R.ask(e, 'lake'); C.place(-1.4, e.p.z - 4, 0); T.tick(30, () => R.b && R.b.ph === 'in'); out.in4 = R.b && R.b.ph; const g3 = G.S.gold;
    T.drive(0, -70); G.goHome(); T.tick(2); out.tele = { b: !!R.b, gold: G.S.gold - g3 };
    Vanilo.goto('home');
    return out;
  });
  expect(r.lookT > 10 && r.lookT < 31 && r.leg === 2 && r.boardT < 20 && r.nav === '家位', '回程请求不对 ' + JSON.stringify(r));
  expect(r.fare2 === r.want && r.fare2 >= 8 && r.fare2 <= 30 && r.total === r.fare1 + r.fare2 && r.ph === 'home', '回程车费不对 ' + JSON.stringify(r));
  expect(r.notes.length === 2 && r.notes[1] === `把 ${r.name} 从镜湖捎回了营地，收了 ${r.fare2} 金车费。`, '回程路书不对 ' + JSON.stringify(r.notes));
  expect(r.homeT < 60 && !r.rb && r.cool > 100 && r.st === 'parked', '结束后没收尾 ' + JSON.stringify(r));
  expect(r.ask3 && r.ph3 === 'ask', '人还没走到路边举手，车停在旁边就算答应了（#216）' + JSON.stringify(r));
  expect(r.ask3 && r.declEnd && r.declGold === 0, '婉拒不该付钱 ' + JSON.stringify(r));
  expect(r.ask4 && r.in4 === 'in' && !r.tele.b && r.tele.gold === 0, '传送不该算到达 ' + JSON.stringify(r));
});
await step('搭车与拼车：英文版的提示、气泡、通知、路书、闲聊和按键提示里没有漏翻的中文（#178）', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'en-US' });
  const e = await ctx.newPage(); e.on('pageerror', (x) => errors.push(`pageerror(en-ride): ${x.message}`)); await e.route('**/fonts.googleapis.com/**', (r) => r.abort());
  await e.goto(url + '?auto=1&skip=1'); await e.waitForTimeout(1500); await e.evaluate(rideInit);
  const t = await e.evaluate(() => {
    const T = window.__ride, W = G.W, R = G.Ride, Me = G.Me, C = G.Car, out = [], P = (l) => l.forEach(x => out.push(x.t, x.s || ''));
    const o1 = G.UI.toast.bind(G.UI), o2 = G.UI.sayAt.bind(G.UI); G.UI.toast = (t, k) => { out.push(t); o1(t, k); }; G.UI.sayAt = (f, t, s) => { out.push(t); o2(f, t, s); };
    T.reset(); Vanilo.goto('fire'); Vanilo.tour('g2', 'lake'); const e = G.Guests.list.find(e => e.p.id === 'g2'); e.t = 9000;
    T.tick(3);   // 站在旁边：出发前先问「一起？」
    e.offered = true; e.hold = null; T.tick(120, () => !W.inCamp(e.x, e.z)); T.tick(2);
    let p = T.loc(e, -4, 9); Me.x = p[0]; Me.z = p[1];
    for (const st of ['leaving', 'arriving']) { e.st = st; R.hail([]); } e.st = 'touring'; Me.wave = 0; Me.doWave(); T.tick(8, () => e.hold && e.hold.ph === 'wait');
    p = T.loc(e, -2.5, 0.6); Me.x = p[0]; Me.z = p[1]; let c = [], l = []; R.walkPrompts(c, l); P(c.map(x => x[1])); R.board(e); T.tick(1.5); G.Cam.cycle(); G.Cam.cycle(); G.UI.keyMode = ''; const hk = (G.S.ui = G.S.ui || {}).hints; G.S.ui.hints = 1; G.UI.renderKeys(); out.push(document.getElementById('keys').innerText); G.S.ui.hints = hk; G.UI.keyMode = ''; G.UI.renderKeys();
    R.still = 9; l = []; R.ridePrompts(l); P(l); R.still = 0; R.exit();
    T.tick(300, () => e.st === 'sight'); T.tick(0.3); l = []; R.ridePrompts(l); P(l); R.exit(); T.tick(20); c = []; l = []; R.walkPrompts(c, l); P(c.map(x => x[1])); P(l);
    T.tick(200, () => e.st === 'returning', 0.1); T.tick(0.3); c = []; l = []; R.walkPrompts(c, l); P(l);
    Me.wave = 0; Me.doWave(); T.tick(8, () => e.hold && e.hold.ph === 'wait'); p = T.loc(e, -2.5, 0.6); Me.x = p[0]; Me.z = p[1]; R.board(e); T.tick(400, () => e.st === 'parked'); T.tick(0.5); l = []; R.ridePrompts(l); P(l); R.exit();
    Me.mode = 'walk'; Me.x = 20; Me.z = -60; C.place(70, -60, 0); l = []; R.walkPrompts([], l); P(l); R.liftStart(); T.tick(1);
    { const hp = W.pitches[0]; C.place(hp.x, hp.z, hp.yaw); Me.x = 60; Me.z = -60; l = []; R.walkPrompts([], l); P(l); R.liftStart(); T.tick(1); }
    // b：请求、婉拒、上车、中途下车、到达付费、回程、走回去
    T.reset(); Vanilo.carpool('g2', 'lake'); e.t = 9000; let b = R.b; T.tick(20, () => b.hand === 1); T.tick(1); b.t = 80; T.tick(0.2); T.tick(60, () => !R.b);
    R.cool = 0; e.asked = false; Vanilo.carpool('g2', 'lake'); b = R.b; C.place(-1.4, e.p.z - 4, 0); T.tick(30, () => b.ph === 'in'); T.tick(1); b.out = 30; Me.mode = 'walk'; Me.x = C.x + 3; Me.z = C.z; T.tick(0.2); T.tick(1); R.endB();
    for (const card of ['coffee', 'sunrise', 'stars', 'fixer', 'carfan', 'none']) { T.reset(); e.g.cards = [card]; Vanilo.carpool('g2', card === 'stars' ? 'town' : 'lake'); b = R.b; C.place(-1.4, e.p.z - 4, 0); T.tick(30, () => b.ph === 'in'); T.tick(1); const at = G.SIGHTS[b.s].at(); T.drive(at.x + 3, at.z - 3); T.tick(1.5);
      if (card === 'coffee') { T.tick(40, () => b.ph === 'ask'); T.tick(0.5); T.tick(30, () => b.ph === 'in'); T.tick(1); T.drive(1.4, -12); T.tick(2); }
      else if (card === 'sunrise') { T.tick(40, () => b.ph === 'ask'); T.tick(0.5); Me.mode = 'walk'; b.t = 50; T.tick(0.5); T.tick(3); Me.mode = 'drive'; }
      R.endB(); R.cool = 0;
      // a 方向的三句：直接走一趟观光
      Vanilo.goto('fire'); Vanilo.tour('g2', card === 'stars' ? 'town' : 'lake'); e.offered = true; T.tick(120, () => !W.inCamp(e.x, e.z)); T.tick(2); R.pull(e, 15); T.tick(8, () => e.hold && e.hold.ph === 'wait'); p = T.loc(e, -2.5, 0.6); Me.x = p[0]; Me.z = p[1]; R.board(e); T.tick(400, () => e.st === 'parked', 0.1); T.tick(0.5); R.exit(); }
    for (const p2 of [{ d: 'a', w: 0 }, { d: 'a', w: 1 }, { d: 'a', w: 2 }, { d: 'b', w: 1, f: 21 }, { d: 'b', w: 2, f: 22 }]) for (const s of ['lake', 'town']) out.push(G.say('ride', Object.assign({ n: '阿树', s }, p2)));
    for (const i of [0, 1, 2, 3, 5]) { G.UI.openBook(i); out.push(document.body.innerText); G.UI.close(); } G.UI.openHelp(); out.push(document.body.innerText); G.UI.close();
    // 截图：英文版的举手请求
    T.reset(); Vanilo.carpool('g2', 'lake'); b = R.b; T.tick(20, () => b.hand === 1); T.tick(0.5); C.place(-1.4, e.hz - 8.5, 0); Me.mode = 'drive'; G.Cam.mode = 0; G.Cam.dist = 10; G.Cam.pitch = 0.42; G.Cam.off = 0; G.Cam.snap = true;
    return out;
  });
  await e.waitForTimeout(900); await e.screenshot({ path: join(out, '52-ride-en.png') }); await ctx.close();
  const cjk = /[㐀-鿿　-〿＀-￯]/, bad = []; for (const x of t) for (const l of String(x).split('\n')) if (cjk.test(l) && !/^🌐? ?简体中文$/.test(l.trim())) bad.push(l.slice(0, 70));
  expect(t.length > 60, '英文扫描没跑到多少文字：' + t.length);
  expect(!bad.length, '漏翻 ' + bad.length + ' 处：' + bad.slice(0, 6).join(' ｜ '));
});

// —— v0.9：v0.8 体验修整（#203，来源 #199 / #202）——
await step('v0.9-1 接了邀请：台词带去处，提示栏写「走到发光处」，光点在镜头外时屏幕边有箭头标签（#203）', async () => {
  const r = await ev(() => {
    const T = window.__ride, S = G.S, Me = G.Me, W = G.W, C = G.Car, out = {}; T.reset(); Vanilo.goto('fire');
    for (const b of G.UI.bubbles) b.el.remove(); G.UI.bubbles = []; document.getElementById('plist').innerHTML = '';
    for (const e of G.Guests.list) { if (e.st === 'parked') e.met = true; e.invite = null; e.inviteCool = 0; e.invHold = 0; }
    const g = G.Guests.list.find(e => e.p.id === 'g2'); if (g.st !== 'parked') { G.Guests.arrive(g); g.st = 'parked'; g.x = g.p.x; g.z = g.p.z; g.yaw = g.p.yaw; g.pop = 1; }
    S.equip = ['fixer']; g.g.cards = ['stars']; g.met = false; g.t = 9000; const cp = G.Guests.charPos(g); g.cx = cp[0]; g.cz = cp[1]; g.cyy = W.h(cp[0], cp[1]); window.__g9 = g;
    Me.x = g.cx + 2; Me.z = g.cz; Me.vel = 0; G.encounters(10); out.id = g.invite && G.RULES[g.invite.r].id + G.RULES[g.invite.r].one;
    const said = [], o2 = G.UI.sayAt; G.UI.sayAt = function (f, t, s) { said.push(t); return o2.call(this, f, t, s); }; out.started = G.actStart(g); G.UI.sayAt = o2;
    const A = G.Act; if (!A) return out; out.line = said[0] || ''; out.name = G.nm(g.g.name);
    // 站到离落点 6 m、周围没有别的 E 的空地上，面朝落点
    const vans = [C].concat(G.Guests.list.filter(e => e.st !== 'empty')); let at = null;
    for (let k = 0; k < 48 && !at; k++) { const a = (k % 24) * Math.PI / 12, d = [6, 7][k / 24 | 0], x = A.pm.x + Math.sin(a) * d, z = A.pm.z + Math.cos(a) * d, far = (o, r) => Math.hypot(o.x - x, o.z - z) > r;
      if (W.inCamp(x, z) && vans.every(v => far(v, 5.2)) && far(W.FIRE, 5.5) && far(W.JAR, 4) && far(W.HOOK, 3.5)) { const p = W.push(x, z, 0.5); if (!p[0] && !p[1]) at = [x, z]; } }
    if (!at) return out; out.at = at;
    Me.x = at[0]; Me.z = at[1]; Me.y = Me.groundY(Me.x, Me.z); Me.vel = 0; Me.yaw = Math.atan2(A.pm.x - Me.x, A.pm.z - Me.z);
    const cand = []; G.actPrompts(cand); out.far = cand.length === 1 && !!cand[0][1].go && cand[0][1].t;
    G.Cam.mode = 0; G.Cam.dist = 7; G.Cam.pitch = 0.3; G.Cam.off = 0; G.Cam.yaw = Me.yaw; G.Cam.snap = true; G.UI.hudT = 0;
    return out;
  });
  expect(r.id === 'A4fixer' && r.started && r.at, '没摆出车边看轮胎的邀请 ' + JSON.stringify(r));
  expect(/右前轮/.test(r.line), '接受邀请时车友的台词没带去处 ' + JSON.stringify(r));
  expect(r.far && /^走到发光处 · 蹲下看看（还有 \d+ 米）$/.test(r.far), '离落点 6 m 时提示栏没有写往哪走 ' + JSON.stringify(r));
  await page.waitForTimeout(450);
  const on = await ev(() => { const el = [...document.querySelectorAll('#bubbles .tag')].find(el => el.style.display !== 'none' && el.textContent.includes('走到这儿')); return { tag: el ? el.textContent : '', bar: (G.UI.prompts || []).some(p => p.go && /走到发光处/.test(p.t)) }; });
  expect(on.tag && on.bar, '面朝落点时没有「走到这儿」标签，或提示栏没有去向 ' + JSON.stringify(on));
  await ev(() => { G.Cam.yaw += 2.1; G.Cam.snap = true; }); await page.waitForTimeout(500);
  const pin = await ev(() => { const el = [...document.querySelectorAll('#bubbles .tag')].find(el => el.style.display !== 'none' && el.textContent.includes('走到这儿')); return el ? { t: el.textContent, x: parseFloat(el.style.left) } : null; });
  expect(pin && /←|→/.test(pin.t) && (pin.x <= 130 || pin.x >= 1280 - 130), '光点在镜头外时没有钉在屏幕边的箭头 ' + JSON.stringify(pin)); await shot('60-v09-invite-where');
  const end = await ev(() => { const A = G.Act, Me = G.Me, out = {}; Me.x = A.pm.x; Me.z = A.pm.z; const cand = []; G.actPrompts(cand); out.take = cand.length === 1 && !cand[0][1].go && cand[0][1].t;
    G.actCancel(); for (let i = 0; i < 600 && G.Act; i++) G.actTick(0.1); out.cleared = G.Act === null; G.S.equip = []; window.__g9.invite = null; return out; });
  expect(end.take === '蹲下看看' && end.cleared, '走到落点后 E 不是「蹲下看看」 ' + JSON.stringify(end));
});
await step('v0.9-2 搭车站在驾驶侧：提示「绕到另一侧上车」；等够了车友说「我先走啦」，慢慢开走，不再被站着的人拦住，也不把人卡进车里（#203 第 2、9 点）', async () => {
  const r = await ev(() => {
    const T = window.__ride, W = G.W, R = G.Ride, Me = G.Me, out = {}; T.reset(); Vanilo.goto('fire');
    out.ok = Vanilo.tour('g2', 'lake'); const e = G.Guests.list.find(e => e.p.id === 'g2'); e.offered = true; e.t = 9000; window.__e9 = e;
    T.tick(120, () => !W.inCamp(e.x, e.z)); T.tick(2.5);
    let p = T.loc(e, -4, 9); Me.x = p[0]; Me.z = p[1]; Me.wave = 0; Me.doWave(); out.hailed = !!e.hold;
    T.tick(8, () => e.hold && e.hold.ph === 'wait'); T.tick(0.3); out.ph = e.hold && e.hold.ph;
    p = T.loc(e, 2.1, 0.6); Me.x = p[0]; Me.z = p[1]; Me.y = Me.groundY(Me.x, Me.z); Me.vel = 0; Me.yaw = Math.atan2(e.x - Me.x, e.z - Me.z);   // 驾驶侧 2 m
    const cand = []; R.walkPrompts(cand, []); out.n = cand.length; out.side = !!(cand[0] && cand[0][1].side); out.tip = cand[0] && cand[0][1].t; out.name = G.nm(e.g.name);
    G.Cam.mode = 0; G.Cam.dist = 10; G.Cam.pitch = 0.42; G.Cam.off = 0; G.Cam.yaw = e.yaw + Math.PI - 0.7; G.Cam.snap = true; G.UI.hudT = 0;
    return out;
  });
  expect(r.ok && r.hailed && r.ph === 'wait', '招手后车没有靠边等 ' + JSON.stringify(r));
  expect(r.n === 1 && r.side && r.tip === `绕到另一侧上车（${r.name} 的副驾门在车的右边）`, '站在驾驶侧没有「绕到另一侧上车」提示 ' + JSON.stringify(r));
  await page.waitForTimeout(700);
  expect(await ev(() => (G.UI.prompts || []).some(p => p.side)), '提示栏里没有「绕到另一侧上车」'); await shot('61-v09-driver-side');
  const s = await ev(() => {
    const T = window.__ride, Me = G.Me, e = window.__e9, out = {}, said = [], o2 = G.UI.sayAt; G.UI.sayAt = function (f, t, s) { said.push(t); return o2.call(this, f, t, s); };
    const inBox = () => { const l = T.loc({ x: 0, z: 0, yaw: -e.yaw }, Me.x - e.x, Me.z - e.z); return Math.abs(l[0]) < 1.1 && Math.abs(l[1]) < 2.9; };
    let p = T.loc(e, 0.3, 4.4); Me.x = p[0]; Me.z = p[1]; Me.y = Me.groundY(Me.x, Me.z);   // 换到车头正前方站着不动
    const p0 = [e.x, e.z]; out.waitT = T.tick(30, () => !e.hold); out.said = said.some(t => t.includes('我先走啦')); out.goT = e.goT;
    let vmax = 0, stuck = 0; for (let i = 0; i < 100; i++) { T.tick(0.05); vmax = Math.max(vmax, e.v); if (inBox()) stuck++; }
    Object.assign(out, { vmax, stuck, moved: Math.hypot(e.x - p0[0], e.z - p0[1]) }); T.tick(15); out.moved2 = Math.hypot(e.x - p0[0], e.z - p0[1]); out.st = e.st;
    G.UI.sayAt = o2; return out;
  });
  expect(s.waitT < 16 && s.said && s.goT > 0, '等够了没有说「我先走啦」 ' + JSON.stringify(s));
  expect(s.vmax > 1 && s.vmax < 1.7 && s.moved > 5 && s.moved2 > s.moved + 15, '说完没有慢慢开走（人还站在车头前） ' + JSON.stringify(s));
  expect(s.stuck === 0, '车开过去时人被卡进了车身 ' + JSON.stringify(s));
  // 第 9 点：停着的车正好落在人身上（离线回来、读档）→ 人被挪到车身外
  const u = await ev(() => { const T = window.__ride, Me = G.Me; T.reset(); Vanilo.goto('fire'); let e = G.Guests.list.find(e => e.st === 'parked'); if (!e) { e = G.Guests.list.find(e => e.p.id === 'g2'); G.Guests.arrive(e); e.st = 'parked'; e.x = e.p.x; e.z = e.p.z; e.yaw = e.p.yaw; }
    Me.x = e.x + 0.2; Me.z = e.z + 0.3; G.Guests.update(0.05); const c = Math.cos(e.yaw), s = Math.sin(e.yaw), dx = Me.x - e.x, dz = Me.z - e.z, lx = dx * c - dz * s, lz = dx * s + dz * c; return { lx, lz, mode: Me.mode }; });
  expect(u.mode === 'walk' && Math.abs(u.lx) > 1.5 && Math.abs(u.lx) < 2.4 && Math.abs(u.lz) < 2.9, '车落在人身上时没有把人挪到车身外 ' + JSON.stringify(u));
});
await step('v0.9-3/6 手机竖屏：引导和通知写按钮名、不教键盘；引导便签默认收成一行（#203）', async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'zh-CN' });
  const m = await ctx.newPage(); m.on('pageerror', (e) => errors.push(`pageerror(mobile v0.9): ${e.message}`)); await m.route('**/fonts.googleapis.com/**', (r) => r.abort());
  await m.goto(url); await m.waitForTimeout(1500);   // 新的浏览器上下文 = 新档
  await m.evaluate(() => { window.__t = []; const o = G.UI.toast; G.UI.toast = function (t, k) { window.__t.push(t); return o.call(this, t, k); }; });
  await m.click('#goStart'); await m.waitForFunction(() => window.__t.some(t => t.includes('摇杆')), null, { timeout: 20000 }).catch(() => {}); await m.waitForTimeout(400);   // 第二条开场通知 2.6 秒后才出
  const a = await m.evaluate(() => { G.UI.renderNote(); const n = document.getElementById('note'), tab = document.getElementById('noteOpen');
    return { touch: G.touchUI(), toasts: window.__t.slice(), cls: n.className, tab: tab ? tab.textContent : '', h: n.getBoundingClientRect().height, w: n.getBoundingClientRect().right, gold: G.S.gold }; });
  await m.screenshot({ path: join(out, '62-v09-mobile-note.png') });
  // v0.10（#211）：开场通知只留第一句；「视角」那句等第一次开出去再停下时说，只说一次
  const c = await m.evaluate(() => { const n0 = window.__t.length, C = G.Car, tips = () => window.__t.slice(n0).filter(t => t.includes('「视角」')), o = { pend: (G.S.ui || {}).viewTip, mode: G.Me.mode };
    G.viewTipTick(); o.still = tips().length; C.v = 3; G.viewTipTick(); o.moving = tips().length; C.v = 0; G.viewTipTick(); o.stop = tips().length; o.text = tips()[0] || '';
    C.v = 3; G.viewTipTick(); C.v = 0; G.viewTipTick(); o.again = tips().length; o.left = (G.S.ui || {}).viewTip; return o; });
  const b = await m.evaluate(() => { document.getElementById('noteOpen').click(); G.UI.renderNote(); const n = document.getElementById('note');
    const o = { cls: n.className, text: n.textContent, hints: G.GUIDE.map(q => q.hintT || q.hint) }; G.Cam.cycle(); o.view = window.__t[window.__t.length - 1]; G.Cam.cycle(); return o; });
  await ctx.close();
  const key = /按住 W|按 [A-Z]|[A-Z] 换|A \/ D|(^|[^A-Za-z])[WVEHFKBR]([^A-Za-z]|$)/;
  const start = a.toasts.find(t => t.includes('摇杆'));
  expect(a.touch && start && !a.toasts.some(t => key.test(t)), '手机开场通知还在教键盘 ' + JSON.stringify(a.toasts));
  expect(start === '往上推左下角的摇杆出发。' && !a.toasts.some(t => /视角/.test(t)), '手机开场通知不是只留第一句 ' + JSON.stringify(a.toasts));
  expect(c.mode === 'drive' && c.pend === 1 && c.still === 0 && c.moving === 0 && c.stop === 1 && c.again === 1 && c.left === undefined && /拖动画面/.test(c.text) && !key.test(c.text), '「视角」提示没有在第一次停车时说一次 ' + JSON.stringify(c));
  expect(a.cls === 'min' && /^引导 1 \/ \d+ · 拧钥匙，出发$/.test(a.tab) && a.h < 48 && a.w <= 390, '手机竖屏引导便签没有默认收成一行 ' + JSON.stringify(a));
  expect(a.gold === 1030, '新档开局顶栏不是 1030（1000 + 第一天见面礼 30） ' + a.gold);
  expect(b.cls === '' && /摇杆/.test(b.text) && !key.test(b.text), '展开后的引导还在教键盘 ' + b.text);
  expect(!b.hints.some(t => key.test(t)), '触屏引导里还有键盘按键 ' + JSON.stringify(b.hints.filter(t => key.test(t))));
  expect(/「视角」/.test(b.view) && !key.test(b.view), '手机切视角的通知还在教按 V ' + b.view);
});
await step('v0.9-4 拼车：靠近时说「再靠近一点」，没停稳说「停稳就算答应」；慢慢溜着也算停稳；正开车靠过去时不因超时被当成婉拒（#203）', async () => {
  const r = await ev(() => {
    const T = window.__ride, R = G.Ride, Me = G.Me, C = G.Car, out = {}, said = [], o2 = G.UI.sayAt; T.reset(); R.cool = 0;
    out.ok = Vanilo.carpool('g2', 'lake'); const e = G.Guests.list.find(e => e.p.id === 'g2'), b = R.b; if (!b) return out; e.t = 9000;
    T.tick(20, () => b.hand === 1); T.tick(0.5); G.UI.sayAt = function (f, t, s) { said.push(t); return o2.call(this, f, t, s); };
    Me.mode = 'drive'; C.place(-1.4, e.hz - 12, 0); C.v = 0; T.tick(0.3); out.h1 = b.hint; out.d1 = Math.hypot(C.x - e.hx, C.z - e.hz);   // 12 m 外停着：再靠近一点
    b.t = 74.9; T.tick(3); out.kept = R.b === b && b.ph === 'ask';   // 正靠过去：不超时
    C.place(-1.4, e.hz - 6, 0); C.v = 2; T.tick(0.3); out.h2 = b.hint; out.ph2 = b.ph;   // 6 m、还在走：停稳就算答应
    C.v = 0.5; T.tick(1.3); out.ph3 = b.ph; C.v = 0;   // 0.5 m/s 慢慢溜：算停稳
    G.UI.sayAt = o2; out.said = said; out.toast = [...document.querySelectorAll('#plist .toast')].some(t => t.textContent.includes('答应了'));
    T.reset(); R.cool = 0; return out;
  });
  expect(r.ok && r.h1 === 'closer' && r.d1 > 9 && r.said.some(t => t.includes('再靠近一点')), '12 m 外没有「再靠近一点」 ' + JSON.stringify(r));
  expect(r.kept, '正开车靠过去时被当成了婉拒 ' + JSON.stringify(r));
  expect(r.h2 === 'stop' && r.ph2 === 'ask' && r.said.some(t => t.includes('停稳就算答应')), '6 m 内没停稳时没有「停稳就算答应」 ' + JSON.stringify(r));
  expect(r.ph3 !== 'ask' && r.toast, '慢慢溜到身边没有算答应，或没有「答应了」反馈 ' + JSON.stringify(r));
});
await step('v0.9-7 印章文案按时段写：中午在镜湖不说晚霞，黄昏才说；路书里记的是盖章那一刻的句子（#203）', async () => {
  const r = await ev(() => {
    const T = window.__ride, S = G.S, st = G.W.STAMPS.find(s => s.id === 'lake'), out = {}, keep = S.stamps.lake; T.reset(); Vanilo.goto('lake'); document.getElementById('plist').innerHTML = '';
    const cap = [], o = G.UI.toast; G.UI.toast = function (t, k) { cap.push(t); return o.call(this, t, k); };
    delete S.stamps.lake; S.clock = 18; G.stamp(st); out.dusk = cap.pop(); out.duskNote = G.noteText(S.diary[S.diary.length - 1]);
    delete S.stamps.lake; S.clock = 22; G.stamp(st); out.night = cap.pop();
    document.getElementById('plist').innerHTML = ''; delete S.stamps.lake; S.clock = 12; G.env = G.Env.compute(12); G.stamp(st); out.noon = cap.pop(); out.noonNote = G.noteText(S.diary[S.diary.length - 1]);
    out.old = G.noteText({ d: 1, k: 'stamp', m: 'stamp', p: { id: 'lake' } });
    G.UI.toast = o; for (let i = 0; i < 3; i++) S.diary.pop(); if (keep) S.stamps.lake = keep; else delete S.stamps.lake; G.UI.dirty = true; G.Cam.snap = true;
    return out;
  });
  expect(/晚霞/.test(r.dusk) && /晚霞/.test(r.duskNote) && /星星/.test(r.night) && !/晚霞/.test(r.night), '黄昏 / 夜里的印章文案不对 ' + JSON.stringify(r));
  expect(/镜子/.test(r.noon) && !/晚霞/.test(r.noon) && /镜子/.test(r.noonNote), '中午的印章文案还在说晚霞 ' + JSON.stringify(r));
  expect(/晚霞/.test(r.old), '老存档里没有时段的印章日记读不出来 ' + r.old);
  await page.waitForTimeout(2300); await shot('63-v09-stamp-noon');   // 等盖章自动拍照的白闪过去再截
});
await step('v0.9-5 没油卡片：没有「下一版再做」，多一个「R 搭便车回营地（车留在这儿）」；人回营地、车不动，再按 R 回到车边（#203）', async () => {
  const r = await ev(() => {
    const R = G.Ride, C = G.Car, W = G.W, S = G.S, out = {}; G.UI.close && G.UI.close(); Vanilo.goto('lake'); C.v = 0; window.__fuel9 = S.fuel; S.fuel = 0; G.Gar.cardShown = true;
    out.inCamp = W.inCamp(C.x, C.z); out.can = R.canLiftHome(); G.Gar.strandedCard();
    Object.assign(out, { modal: G.UI.modal, text: document.getElementById('sheet').textContent, btn: (document.getElementById('garHitch') || {}).textContent || '' });
    return out;
  });
  expect(r.modal === 'stranded' && !r.inCamp && r.can, '没摆出营地外没油的卡片 ' + JSON.stringify(r));
  expect(!/下一版/.test(r.text) && r.btn === 'R 搭便车回营地（车留在这儿）', '没油卡片文案不对 ' + JSON.stringify(r));
  const s = await ev(() => {
    const T = window.__ride, R = G.Ride, Me = G.Me, C = G.Car, W = G.W, S = G.S, out = {}, car0 = [C.x, C.z], hp = W.pitches[0];
    document.getElementById('garHitch').click(); out.modal = G.UI.modal; out.lift = !!(R.lift && R.lift.home); T.tick(0.8);
    Object.assign(out, { mode: Me.mode, home: Math.hypot(Me.x - hp.x, Me.z - hp.z), carMoved: Math.hypot(C.x - car0[0], C.z - car0[1]), fuel: S.fuel, again: R.canLiftHome() });
    const list = []; R.walkPrompts([], list); const rr = list.find(x => x.k === 'R'); out.back = rr && rr.t; if (rr) rr.fn(); T.tick(0.8); out.d = Math.hypot(C.x - Me.x, C.z - Me.z);
    Me.mode = 'drive'; out.mode2 = Me.mode; const pl = []; G.Gar.prompts(pl, null); out.keys = pl.map(p => p.k).join('');
    S.fuel = window.__fuel9 || 100; G.Gar.cardShown = false; T.reset(); return out;
  });
  expect(!s.modal && s.lift && s.mode === 'walk' && s.home < 1.5 && s.carMoved === 0 && s.fuel === 0 && !s.again, '搭便车回营地不对 ' + JSON.stringify(s));
  expect(s.back === '搭便车回到车边' && s.d < 3 && s.mode2 === 'drive' && s.keys === 'ER', '回到车边后不能接着叫救援 ' + JSON.stringify(s));
});
await step('v0.9-8 搭车时仪表显示所乘车辆的车速和挡位，不再是「0 · 步」（#203）', async () => {
  const r = await ev(() => {
    const T = window.__ride, W = G.W, R = G.Ride, Me = G.Me, out = {}; T.reset(); Vanilo.goto('fire');
    // #216（main eb2f130 第 1 次运行失败：{"board":true,"v":0,"gear":"P"}）：这一步验的是「仪表跟着所乘的车」，不是路况。
    // 和搭车 a-1 同一个原因：去镜湖钓鱼的露营者（#200）走在这条公路的路肩上，靠边后要开走的车被 Routines.blocks 拦住，等 12 秒才慢慢开过去
    // （游戏里这样是对的），3 秒时采样就是 v = 0、挡位 P。露营者在哪儿取决于前面几步真实时间里跑了多少帧，所以时有时无。
    // 这一步里让露营者回到各自车边（Routines.off）、小动物停住不拦车（Pets.off；T.tick 不推进动物，停在车头前的会一直拦着），结束后还原；
    // 失败时带上 3 秒那一刻谁可能拦车（dg），再失败一眼看得出
    const rt0 = G.Routines.off, pet0 = G.Pets ? G.Pets.off : false; G.Routines.off = true; if (G.Pets) G.Pets.off = true;
    try {
      Vanilo.tour('g2', 'lake'); const e = G.Guests.list.find(e => e.p.id === 'g2'); e.offered = true; e.t = 9000;
      T.tick(120, () => !W.inCamp(e.x, e.z)); T.tick(2);
      let p = T.loc(e, -4, 9); Me.x = p[0]; Me.z = p[1]; Me.wave = 0; Me.doWave(); T.tick(8, () => e.hold && e.hold.ph === 'wait');
      p = T.loc(e, -2.5, 0.6); Me.x = p[0]; Me.z = p[1]; out.board = R.board(e); T.tick(3);
      const near = (x, z, r) => Math.hypot(x - e.x, z - e.z) < r, C = G.Car;
      out.dg = { st: e.st, pi: e.pi + '/' + (e.path ? e.path.length : 0), hold: e.hold ? e.hold.ph : null, goT: +(e.goT || 0).toFixed(1), pedBlk: !!e.pedBlk, meBlk: !!e.meBlk, pedT: +(e.pedT || 0).toFixed(1),
        on: R.on === e, mode: Me.mode, inCamp: W.inCamp(e.x, e.z), car: +Math.hypot(C.x - e.x, C.z - e.z).toFixed(1),
        vans: G.Guests.list.filter(o => o !== e && o.st !== 'empty' && o.st !== 'parked' && near(o.x, o.z, 15)).map(o => o.p.id + ':' + o.st),
        walkers: G.Guests.list.filter(o => o.st === 'parked' && o.rt && o.hx != null && near(o.hx, o.hz, 8)).map(o => o.p.id + ':' + (o.rt.what || '')),
        pets: G.Pets && G.Pets.LIST ? G.Pets.LIST.filter(a => a && !a.hide && near(a.x, a.z, 8)).map(a => a.id + ':' + a.st) : [] };
      G.UI.hudT = 0; G.UI.update(0.016, G.env); Object.assign(out, { v: e.v, speed: document.getElementById('vSpeed').textContent, gear: document.getElementById('gear').textContent, want: String(Math.round(Math.abs(e.v) * 3.6)) });
      R.exit(true); G.UI.hudT = 0; G.UI.update(0.016, G.env); out.footGear = document.getElementById('gear').textContent;
    } finally { G.Routines.off = rt0; if (G.Pets) G.Pets.off = pet0; }
    T.reset(); return out;
  });
  expect(r.board && r.v > 3 && r.speed === r.want && +r.speed > 10 && r.gear === 'D' && r.footGear === '步', '搭车时仪表不对 ' + JSON.stringify(r));
});
await step('v0.9-6/11/12 通知同时最多 2 条、接连到的车并成一条；「怎么玩」有搭车、拼车，K 的两种用法分开写；按过喇叭的引导直接算（#203）', async () => {
  const r = await ev(() => {
    const U = G.UI, S = G.S, box = document.getElementById('plist'), out = {}; U.close && U.close(); box.innerHTML = ''; U.tg = {};
    U.toast('甲'); U.toast('乙'); U.toast('丙'); out.cap = box.children.length; out.last = box.lastElementChild.textContent; box.innerHTML = '';
    U.toastMerge('arr', '', '甲 的雾蓝高顶房车到了，往 1 号位去', '；', ''); U.toastMerge('arr', '', '乙 的湖青低顶房车到了，往 2 号位去', '；', 'good');
    const L = [...box.querySelectorAll('.toast')]; out.arr = L.length; out.both = L.some(x => x.textContent.includes('甲') && x.textContent.includes('乙')); out.story = L.some(x => x.classList.contains('story')); box.innerHTML = '';
    U.openHelp(); const dt = [...document.querySelectorAll('#sheet dt')].map(x => x.textContent), dd = (t) => { const i = dt.indexOf(t); return i < 0 ? '' : document.querySelectorAll('#sheet dd')[i].textContent; };
    Object.assign(out, { dt, lane: dd('车道保持'), fob: dd('钥匙找车'), ride: dd('搭车'), pool: dd('拼车'), ver: (document.getElementById('verLine') || {}).textContent || '' }); U.close();
    const keep = { done: S.guideDone, quest: S.quest, qp: S.qp, did: S.did, day: S.guideDay, diary: S.diary };
    S.diary = S.diary.filter(n => !(n.k === 'moment' && n.p && n.p.id === 'horn')); S.guideDone = false; S.guideDay = S.day; S.quest = 2; S.qp = {}; S.did = {}; for (let i = 0; i < 30; i++) G.questTick(0.1); out.noHorn = S.quest;
    S.did = { horn: 1 }; for (let i = 0; i < 30; i++) G.questTick(0.1); out.horn = S.quest;
    S.guideDone = keep.done; S.quest = keep.quest; S.qp = keep.qp; S.did = keep.did; S.guideDay = keep.day; S.diary = keep.diary; box.innerHTML = ''; U.dirty = true; return out;
  });
  expect(r.cap === 2 && r.last === '丙', '同时显示的通知不是最多 2 条 ' + JSON.stringify(r)); expect(r.arr === 1 && r.both && !r.story, '接连到的两辆车没有并成一条 ' + JSON.stringify(r));
  expect(!r.dt.includes('表情与找车') && /开车时按 K/.test(r.lane) && /下车后按 K/.test(r.fob), '「怎么玩」里 K 的两种用法没有分开写 ' + JSON.stringify(r.dt));
  expect(/招手/.test(r.ride) && /副驾/.test(r.ride) && /按 R/.test(r.ride) && /停稳就算答应/.test(r.pool) && r.ver.includes('v0.13.6'), '「怎么玩」没补搭车 / 拼车 ' + JSON.stringify(r));
  expect(r.noHorn === 2 && r.horn >= 3, '按过喇叭的引导没有直接算 ' + JSON.stringify(r));
});

await step('重新开始：点两次清空存档，重载后只剩「出发」，不会被 pagehide 写回旧档；二次确认超时会提示「已取消」（#203 第 10 点）', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'zh-CN' }), p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(`pageerror(重新开始): ${e.message}`)); await p.route('**/fonts.googleapis.com/**', (r) => r.abort());
  await p.goto(url); await p.waitForTimeout(1200); await p.click('#goStart'); await p.waitForTimeout(400);
  await p.evaluate(() => { Object.assign(G.S, { day: 3, gold: 1709 }); G.S.stamps.dusk = 1; G.save(); });
  await p.reload(); await p.waitForTimeout(1200);
  const before = await p.evaluate(() => ({ start: document.getElementById('goStart').textContent, nw: !!document.getElementById('goNew') }));
  expect(before.nw, '有存档时没有「重新开始」 ' + JSON.stringify(before));
  // v0.9（#203）：点一次后不再点，超时收回并写明「已取消」，存档还在；之后要重新确认两次
  const sure = await p.evaluate(() => { G.UI.wipeMs = 300; const b = document.getElementById('goNew'); b.click(); return b.textContent; });
  // #216：CI 上软件渲染一帧 130 ms 以上，300 ms 的定时器会被推迟；等按钮真的变了再读（「已取消」会留 4 秒），不再固定等 700 ms
  await p.waitForFunction(() => document.getElementById('goNew').textContent !== '再点一次，清空存档', null, { timeout: 15000, polling: 50 }).catch(() => {});
  const lapsed = await p.evaluate(() => { G.UI.wipeMs = 0; return { text: document.getElementById('goNew').textContent, save: !!localStorage.getItem('manmankai.save.v1'), day: G.S.day }; });
  expect(sure === '再点一次，清空存档' && lapsed.text === '已取消，再点需重新确认' && lapsed.save && lapsed.day === 3, '二次确认超时后没有提示「已取消」，或存档被动了 ' + JSON.stringify({ sure, lapsed }));
  // #216：原来是两次 p.click 中间隔 150 ms，再等 load 事件。CI 机器慢的那两次（整段冒烟 22 分钟，平时 15 分钟），第二次点击落在 6 秒确认窗口之后，
  // 按钮只是重新进入「再点一次」，页面没有重载，load 一直等不到。现在两次点击在同一段脚本里连着点（不受机器快慢影响），再等新页面的开始页出来；
  // 真等不到时把「有没有重载、按钮上写的什么」写进报错
  const twice = await p.evaluate(() => { window.__old = 1; const b = document.getElementById('goNew'); b.click(); const mid = b.textContent; b.click(); return mid; });
  expect(twice === '再点一次，清空存档', '第一次点击后按钮没有变成「再点一次」：' + twice);
  try { await p.waitForFunction(() => !window.__old && typeof G !== 'undefined' && G.UI && G.UI.modal === 'start' && !!document.getElementById('goStart'), null, { timeout: 30000 }); }
  catch (e) { const d = await p.evaluate(() => ({ reloaded: !window.__old, ready: document.readyState, btn: (document.getElementById('goNew') || {}).textContent || '', save: !!localStorage.getItem('manmankai.save.v1') })).catch(x => ({ err: String(x) })); throw new Error('点两次后 30 秒内没回到开始页 ' + JSON.stringify(d)); }
  await p.waitForTimeout(300);
  const after = await p.evaluate(() => ({ start: document.getElementById('goStart').textContent, nw: !!document.getElementById('goNew'), day: G.S.day, gold: G.S.gold, stamps: Object.keys(G.S.stamps).length }));
  await ctx.close();
  expect(after.start === '出发' && !after.nw && after.day === 1 && after.gold === 1000 && after.stamps === 0, '存档没清掉 ' + JSON.stringify(after));
});

// —— #252：首访统计。本机地址不发统计，所以用一个假域名把请求转回本地服务，截下 sendBeacon 真正要发的请求体 ——
await step('首访统计（#252）：打开页面、第一次停好车、第一次收罐子各发一次；刷新后「第一次」不再发；老存档不补发；关掉统计一个都不发；请求体只有三项', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 }, locale: 'zh-CN' }), local = new URL(url), fake = 'http://vanilo.test' + local.pathname; let got = [];
  try {
    await ctx.exposeFunction('__beacon', (to, body) => { got.push({ to, body }); });
    await ctx.addInitScript(() => { navigator.sendBeacon = (to, b) => { b.text().then(t => window.__beacon(String(to), t)); return true; }; });
    await ctx.route('**/fonts.googleapis.com/**', (r) => r.abort());
    await ctx.route('http://vanilo.test/**', async (r) => { const u = new URL(r.request().url()); await r.fulfill({ response: await r.fetch({ url: local.origin + u.pathname + u.search }) }); });
    const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(`pageerror(#252): ${e.message}`));
    const open = async () => { got = []; await p.goto(fake); await p.waitForFunction(() => typeof G !== 'undefined' && !!document.getElementById('goStart'), null, { timeout: 30000 }); await p.click('#goStart'); await p.waitForTimeout(300); };
    const play = () => p.evaluate(() => {
      const C = G.Car, hp = G.W.pitches[0], go = (n, th) => { for (let i = 0; i < n; i++) C.update(1 / 30, { th, st: 0 }, true); };
      G.UI.close(); G.Me.mode = 'drive'; for (let k = 0; k < 2; k++) { C.place(hp.x, hp.z, hp.yaw); for (let i = 0; i < 300 && Math.hypot(C.x - hp.x, C.z - hp.z) <= 6.5; i++) go(1, 1); C.x = hp.x; C.z = hp.z; C.yaw = hp.yaw; C.v = 0; go(60, 0); G.S.pending = 40; G.collect(); }
    });
    // 事件要绕一圈才回到测试这边，机器忙时 400 ms 不够：先等到该有的那几条（最多 8 秒），再多等 400 ms 看有没有多发
    const names = async (want = 1) => { for (let i = 0; i < 80 && got.length < want; i++) await p.waitForTimeout(100); await p.waitForTimeout(400); return got.map(x => JSON.parse(x.body).ev); }, n = (a, e) => a.filter(x => x === e).length;
    await open(); await play(); let a = await names(3);
    expect(n(a, 'vl_session_start') === 1 && n(a, 'vl_first_park') === 1 && n(a, 'vl_first_collect') === 1, '新档 ' + JSON.stringify(a));
    for (const x of got) { const o = JSON.parse(x.body); expect(Object.keys(o).sort().join() === 'aid,ev,v' && x.to.endsWith('api/ev'), '请求体多了东西 ' + JSON.stringify(x)); }
    await open(); await play(); a = await names();
    expect(n(a, 'vl_session_start') === 1 && !a.some(e => e.startsWith('vl_first_')), '刷新后 ' + JSON.stringify(a));
    await p.evaluate(() => { G.save(); G.save = () => {}; const K = 'manmankai.save.v1', s = JSON.parse(localStorage.getItem(K)); delete s.first; localStorage.setItem(K, JSON.stringify(s)); });
    await open(); await play(); a = await names();
    expect(n(a, 'vl_session_start') === 1 && !a.some(e => e.startsWith('vl_first_')), '老存档 ' + JSON.stringify(a));
    await p.evaluate(() => { G.save = () => {}; localStorage.removeItem('manmankai.save.v1'); localStorage.setItem('ce.analytics.optout', '1'); });
    await open(); await play(); a = await names(0);
    expect(a.length === 0 && await p.evaluate(() => G.Away.sent.includes('vl_first_collect')), '关掉统计还在发 ' + JSON.stringify(a));
  } finally { await ctx.close(); }
});

// —— #208：你不在的时候自己出门（独立的浏览器上下文：正式存档里把 lastSeen 往前拨，再重载，模拟离开一段时间）——
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'zh-CN' }), p = await ctx.newPage(), KEY = 'manmankai.save.v1', AID = 'ce.analytics.aid';
  p.on('pageerror', (e) => errors.push(`pageerror(托管): ${e.message}`));
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(`console.error(托管): ${m.text()}`); });
  await p.route('**/fonts.googleapis.com/**', (r) => r.abort());
  let base = null, ids = null;
  // 同一份存档字符串写进正式存档键、写好匿名 ID，再重载；旧页面的 G.save 先关掉，免得 pagehide 把 lastSeen 改回现在
  const open = async (raw, aid) => {
    await p.evaluate(([K, raw, A, aid]) => { G.save = () => {}; localStorage.setItem(K, raw); localStorage.setItem(A, aid); }, [KEY, raw, AID, aid]);
    await p.reload(); await p.waitForFunction(() => typeof G !== 'undefined' && G.UI && G.UI.modal === 'start', null, { timeout: 30000 }); await p.waitForTimeout(300);
  };
  const raw = (min, mut) => { const s = JSON.parse(base); s.lastSeen = Date.now() - min * 60e3; delete s.away; Object.assign(s, mut || {}); return JSON.stringify(s); };   // 删掉 away：同时验证老存档补默认值
  const info = () => p.evaluate(() => { const C = G.Car, hp = G.W.pitches[0], a = G.S.away; return { ret: G.Away.ret && G.Away.ret.k, group: G.Away.group(), trip: a.trip, last: a.last, box: a.box.length, seed: typeof a.seed, sent: G.Away.sent.slice(), gold: G.S.gold, pending: G.S.pending, mode: G.Me.mode, home: Math.hypot(C.x - hp.x, C.z - hp.z), meHome: Math.hypot(G.Me.x - hp.x, G.Me.z - hp.z) }; });
  const albumText = () => p.evaluate(() => (document.querySelector('.album .pg.r') || {}).textContent || '');
  const start = async () => { await p.click('#goStart'); await p.waitForTimeout(500); };
  await step('托管（#208）：准备一份过完第一天的正式存档，写好匿名 ID', async () => {
    await p.goto(url); await p.waitForTimeout(1200); await p.click('#goStart'); await p.waitForTimeout(300);
    const r = await p.evaluate(([A]) => {
      const S = G.S, d = new Date(); G.endGuide(true); S.gift.last = d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();   // 今天的礼物已领：回来时不再加金币，好核对金币不变
      S.fuel = 80; S.receipts.unshift({ name: '阿树', pitch: 'g1', hours: 3, fee: 30, car: '1-mist', greeted: false, story: '', day: 1 }); G.save();
      const id = '00000000-0000-4000-8000-000000000001'; localStorage.setItem(A, id);
      return { ids: { B: id }, base: localStorage.getItem('manmankai.save.v1') };
    }, [AID]);
    base = r.base; ids = r.ids; expect(ids.B && base, '存档没准备好 ' + JSON.stringify(ids));
  });
  await step('托管（#208）：离开不到 30 分钟不出门，车还在家位；上报 vl_return_lt30m', async () => {
    await open(raw(20), ids.B); const r = await info();
    expect(!r.ret && !r.trip && !r.last && r.home < 1 && r.sent.includes('vl_return_lt30m') && r.seed === 'number', JSON.stringify(r));
    await start(); const t = await albumText(); expect(!/房车出门|出门转了一趟/.test(t), '画册里写了出门 ' + t);
  });
  let first = null;
  await step('托管（#208）：B 组离开 7 小时（一趟最长 50 分钟后出发 + 6 小时），行程已结束：车回家位，画册有「这趟出门」，明信片是游戏内实时拍的，纪念品进纪念盒，金币不变', async () => {
    const r3 = raw(420); await open(r3, ids.B); const r = await info(); first = { raw: r3, last: r.last };
    expect(r.group === 'B' && r.ret === 'back' && !r.trip && r.last && r.last.st === 'done' && r.last.how === 'home', '行程不对 ' + JSON.stringify(r));
    expect(r.last.stops.length >= 1 && r.last.stops.length <= 2 && r.last.ev.length >= 1 && r.last.ev.length <= 3 && r.last.ev.some(e => e.k === 'gift'), '地点或事件数不对 ' + JSON.stringify(r.last));
    const hrs = (r.last.end - r.last.dep) / 3600e3, wait = (r.last.dep - r.last.from) / 60e3; expect(hrs >= 1 && hrs <= 6 && wait >= 30, '时长 ' + hrs + ' 小时，出门前等了 ' + wait + ' 分钟');
    expect(r.box >= 1 && r.home < 1 && r.sent.includes('vl_return_6h_24h'), JSON.stringify(r));
    const g0 = JSON.parse(r3).gold; await start();
    const t = await albumText(); expect(t.includes('房车自己出门转了一趟') && !/快回来|\d+\s*分钟后|\d+\s*小时后/.test(t), '画册 ' + t);
    await p.click('#awTrip'); await p.waitForFunction(() => { const im = document.getElementById('awPc'); return im && /^data:image/.test(im.getAttribute('src') || ''); }, null, { timeout: 30000 });
    const v = await p.evaluate(() => ({ modal: G.UI.modal, map: /^data:image/.test(document.getElementById('awMap').getAttribute('src') || ''), lines: document.querySelectorAll('.album .pg.r > p.hand').length, gifts: document.querySelectorAll('.awgift').length, kept: G.S.away.cards.length, row: document.getElementById('awPcRow').textContent, gold: G.S.gold, sent: G.Away.sent.slice(), old: (document.querySelector('.awold') || {}).textContent || '', pick: document.querySelectorAll('.awpick [data-pick]').length }));
    expect(v.modal === 'trip' && v.map && v.lines >= 1 && v.lines <= 3 && v.gifts >= 1 && v.kept === 1 && v.row.includes('明信片留下了') && v.sent.includes('vl_trip_view') && v.sent.includes('vl_story_1') && v.old.includes('结果我们在这儿住了六天') && v.pick === 2, '这趟出门页 ' + JSON.stringify(v));
    expect(v.gold === g0, '金币变了 ' + g0 + ' → ' + v.gold);
    await p.waitForTimeout(1200); await p.screenshot({ path: join(out, '70-away-trip.png') });
    // 不留 / 还是留下
    await p.click('#awDrop'); const drop = await p.evaluate(() => ({ n: G.S.away.cards.length, src: !!document.getElementById('awPc').getAttribute('src') }));
    expect(drop.n === 0 && !drop.src, '不留没生效 ' + JSON.stringify(drop));
    await p.click('#awKeep'); await p.waitForFunction(() => G.S.away.cards.length === 1, null, { timeout: 30000 });
    await p.click('#awBox3'); await p.waitForTimeout(300);
    const b = await p.evaluate(() => ({ modal: G.UI.modal, items: document.querySelectorAll('.awbox .item').length, box: G.S.away.box.length, txt: document.getElementById('sheet').textContent, sent: G.Away.sent.slice(), gold: G.S.gold }));
    expect(b.modal === 'box' && b.items === b.box && b.items >= 1 && b.txt.includes('没有金币价值') && b.sent.includes('vl_souvenir_open') && b.gold === g0, '纪念盒 ' + JSON.stringify({ ...b, txt: b.txt.slice(0, 80) }));
    await p.screenshot({ path: join(out, '71-away-box.png') });
  });
  await step('托管（#208）：同一份存档重载再算一遍，行程、事件、纪念品一模一样；纯函数 plan 连算两次也一样', async () => {
    await open(first.raw, ids.B); const r = await info();
    expect(JSON.stringify(r.last) === JSON.stringify(first.last), '两次不一样：' + JSON.stringify(first.last) + ' ≠ ' + JSON.stringify(r.last));
    const same = await p.evaluate(() => { const f = Date.now() - 5 * 3600e3; return JSON.stringify(G.Away.plan(G.S, f)) === JSON.stringify(G.Away.plan(G.S, f)); }); expect(same, 'plan 两次结果不同');
  });
  // v0.13.6（#320）之前存下、还在路上的行程：照旧，人在家位边，「去找它」
  const old = () => { const n = Date.now(); return { away: { seed: 7, trip: { v: 1, from: n - 60 * 60e3, dep: n - 25 * 60e3, end: n + 80 * 60e3, stops: ['lake'], ev: [{ k: 'gift', at: 'lake', i: 0, g: 0, t: n - 5 * 60e3 }], st: 'out', want: 'any' } } }; };
  await step('托管（#208）：以前存下的行程还在路上：家位空着、人站在家位旁边，画册只写大概什么时候回来；「去找它」把车摆到它所在的地方、已经发生的事照样带回来', async () => {
    await open(raw(60, old()), ids.B); const r = await info();
    expect(r.ret === 'out' && r.trip && r.trip.st === 'out' && r.home > 15 && r.mode === 'walk' && r.meHome < 8, '中途回来不对 ' + JSON.stringify(r));
    await start(); const t = await albumText();
    expect(/房车出门了，大概.+回来/.test(t) && !/快回来|\d+\s*分钟后|\d+\s*小时后|倒计时/.test(t) && await p.locator('#awFind').isVisible(), '画册 ' + t);
    await p.click('#goBack');
    // v0.10 打磨（#218）：合上画册后说一声「房车出门了，大概…回来」；空车位正上方挂「你的家位 · 房车出门了」；步行时 R 是「去找它」，没有「搭便车回到车边」
    await p.waitForFunction(() => [...document.querySelectorAll('#plist .toast')].some(e => /房车出门了，大概.+回来/.test(e.textContent)), null, { timeout: 8000 });
    await p.waitForTimeout(600); await p.screenshot({ path: join(out, '72-away-empty-pitch.png') });
    const ep = await p.evaluate(() => { const T = G.UI.homeTag, hp = G.W.pitches[0], q = T.fn(), el = T.el, P = G.UI.prompts || [], cw = G.R.canvas.clientWidth, ch = G.R.canvas.clientHeight;
      return { tag: el.textContent, shown: el.style.display !== 'none', spot: el.classList.contains('spot'), d: Math.hypot(q[0] - hp.x, q[2] - hp.z), x: parseFloat(el.style.left) / cw, y: parseFloat(el.style.top) / ch,
        toast: [...document.querySelectorAll('#plist .toast')].map(e => e.textContent).join('｜'), R: (P.find(x => x.k === 'R') || {}).t || '', all: P.map(x => x.k + ' ' + x.t).join('｜') }; });
    expect(ep.tag === '你的家位 · 房车出门了' && ep.shown && ep.spot && ep.d < 0.5 && ep.x > 0.15 && ep.x < 0.85 && ep.y > 0.1 && ep.y < 0.9, '空家位的标签不在空车位上方、或不在画面中间 ' + JSON.stringify(ep));
    expect(/去找它/.test(ep.toast) && /去找它/.test(ep.R) && !/搭便车/.test(ep.all), '车出门时没有「去找它」，或还有「搭便车回到车边」 ' + JSON.stringify(ep));
    // 对照：按原来的规则（人在营地、车在营地外 30 m 以上）这里本来会出「搭便车回到车边」
    expect(await p.evaluate(() => G.Ride.canLift()), '对照：这里本来就不会出搭便车，上面那条没测到东西');
    await p.keyboard.press('r'); await p.waitForTimeout(400);
    const viaR = await p.evaluate(() => ({ trip: G.S.away.trip, how: G.S.away.last && G.S.away.last.how, mode: G.Me.mode, tag: G.UI.homeTag.el.textContent }));
    expect(!viaR.trip && viaR.how === 'found' && viaR.mode === 'drive', '按 R 没有去找它 ' + JSON.stringify(viaR));
    await p.waitForFunction(() => G.UI.homeTag.el.textContent === '你的家位' && !G.UI.homeTag.el.classList.contains('spot'), null, { timeout: 5000 });
    // 重新来一遍，走路书里的「去找它」
    await open(raw(60, old()), ids.B); await start(); await p.click('#goBack'); await p.waitForTimeout(300);
    const before = await p.evaluate(() => JSON.stringify(G.S.away.trip.ev));
    await p.evaluate(() => G.UI.openBook(0)); expect(await p.locator('#awFind2').isVisible(), '路书里没有「去找它」');
    await p.click('#awFind2'); await p.waitForTimeout(300);
    const f = await p.evaluate(() => { const a = G.S.away, L = a.last, s = G.Away.spot(L.pcAt); return { trip: a.trip, how: L.how, back: L.back, ev: L.ev, d: Math.hypot(G.Car.x - s.x, G.Car.z - s.z), mode: G.Me.mode, modal: G.UI.modal, sent: G.Away.sent.slice() }; });
    const kept = JSON.parse(before).filter(e => e.t <= f.back);
    expect(!f.trip && f.how === 'found' && f.d < 1 && f.mode === 'drive' && !f.modal && JSON.stringify(f.ev) === JSON.stringify(kept) && f.sent.includes('vl_go_find'), '去找它 ' + JSON.stringify(f));
  });
  await step('TA 自己出门（#320）：29 分钟不走、30 分钟走；走到车边开出营地；便条和「我来开」；中途打开直接看到 TA 在办事；手机上九种语言都放得下', async () => {
    // 逻辑按主循环的先后快进 sec 秒，免得在慢机器上等
    const fast = (sec, until) => p.evaluate(([sec, until]) => { const O = G.Outing, C = G.Car, Me = G.Me, i = G.inp; for (let t = 0; t < sec && !(until === 'out' ? O.out() : until === 'walk' ? Me.mode === 'walk' && !Me.tr : false); t += 1 / 30) { O.step(1 / 30, i, true); G.Auto.tick(1 / 30, i, true); const d = Me.mode === 'drive'; C.update(1 / 30, i, d); if (!d) Me.update(1 / 30, i); O.settle(); G.Guests.update(1 / 30); C.doorTick(1 / 30); }
      return { on: O.on(), out: O.out(), mode: Me.mode, trip: !!G.S.away.trip, camp: G.W.inCamp(C.x, C.z), fuel: G.S.fuel }; }, [sec, until]);
    const later = (min) => p.evaluate((min) => { const n = Date.now; Date.now = () => n() + min * 60e3; }, min);
    await open(raw(2), ids.B); await start(); await p.evaluate(() => { G.UI.close(); G.S.rv.plug = true; G.Me.mode = 'walk'; G.Me.x = 5; G.Me.z = 1.5; G.Cam.snap = true; G.Outing.touch(); });
    await later(29); await p.waitForTimeout(2500); expect(!(await p.evaluate(() => G.Outing.on())), '29 分钟就走了');
    await later(1); await p.waitForFunction(() => G.Outing.on(), null, { timeout: 8000 }); await p.waitForTimeout(500); await p.screenshot({ path: join(out, '205-outing-walk.png') });
    const a = await fast(240, 'out'); expect(a.out && a.trip && !a.camp && a.mode === 'drive' && a.fuel === 80, '没开出营地 ' + JSON.stringify(a)); await p.evaluate(() => { G.Cam.snap = true; }); await p.waitForTimeout(600); await p.screenshot({ path: join(out, '206-outing-road.png') });
    const b = await p.evaluate(() => { const q = document.getElementById('awTake').getBoundingClientRect(); return { h: q.height, txt: document.getElementById('awTaT').textContent, note: G.Outing.noteText() }; }); expect(b.h >= 44 && /在去.+的路上/.test(b.txt) && /^去.+回来。$/.test(b.note), '路上的字 ' + JSON.stringify(b));
    await p.click('#awTaN'); await p.waitForTimeout(400); expect((await p.locator('.awnote p').textContent()) === b.note, '便条放大后不一样'); { const m = await p.evaluate(() => { const q = document.querySelector('.awnote').getBoundingClientRect(); return (q.top + q.bottom) / 2 / innerHeight; }); expect(m > 0.4 && m < 0.6, '便条没有居中 ' + m); } await p.screenshot({ path: join(out, '207-outing-note.png') }); await p.keyboard.press('Escape');
    await p.click('#awTake'); const c = await p.evaluate(() => ({ on: G.Outing.on(), trip: G.S.away.trip, how: G.S.away.last.how, bar: document.getElementById('awTa').hidden })); expect(!c.on && !c.trip && c.how === 'found' && c.bar, '我来开 ' + JSON.stringify(c));
    // 中途打开：不弹画册，画面在 TA 那边
    const mid = raw(60); await open(mid, ids.B); await start(); const d = await p.evaluate(() => ({ modal: G.UI.modal, out: G.Outing.out(), txt: G.Outing.status(), camp: G.W.inCamp(G.Car.x, G.Car.z) })); expect(!d.modal && d.out && !d.camp && /^在.+：/.test(d.txt), '中途打开 ' + JSON.stringify(d));
    const w = await fast(30, 'walk'); expect(w.mode === 'walk', 'TA 没下车办事 ' + JSON.stringify(w)); await p.evaluate(() => { G.Cam.snap = true; }); await p.waitForTimeout(600); await p.screenshot({ path: join(out, '208-outing-errand.png') });
    await p.setViewportSize({ width: 390, height: 844 });
    try {
      for (const l of ['zh', 'zh-Hant', 'en', 'ja', 'ko', 'es', 'pt', 'fr', 'de']) {
        await p.evaluate(([K, raw]) => { G.save = () => {}; localStorage.setItem(K, raw); }, [KEY, mid]); await p.goto(url + '?lang=' + l); await p.waitForFunction(() => typeof G !== 'undefined' && G.UI && G.UI.modal === 'start', null, { timeout: 30000 }); await p.evaluate(() => G.begin());
        const f = await p.evaluate(() => { const g = G.Outing, bar = document.getElementById('awTa').getBoundingClientRect(); g.openNote(); const n = document.querySelector('.awnote'), q = n.getBoundingClientRect(), pp = n.querySelector('p'); return { bar: [bar.left, bar.right, bar.height], note: [q.left, q.right, q.top, q.bottom], over: pp.scrollWidth - pp.clientWidth, wide: document.documentElement.scrollWidth, t: pp.textContent, s: g.status() }; });
        expect(f.bar[0] >= 0 && f.bar[1] <= 391 && f.note[0] >= 0 && f.note[1] <= 391 && f.note[2] >= 0 && f.note[3] <= 844 && f.over <= 0 && f.wide <= 391, l + ' 放不下 ' + JSON.stringify(f)); if (l === 'de') await p.screenshot({ path: join(out, '209-outing-phone-de.png') });
      }
    } finally { await p.setViewportSize({ width: 1280, height: 800 }); await p.evaluate(() => { G.save = () => {}; localStorage.removeItem('vanilo.lang'); }); await p.goto(url + '?lang=zh'); await p.waitForFunction(() => typeof G !== 'undefined' && G.UI && G.UI.modal === 'start', null, { timeout: 30000 }); }
  });
  await step('七页旧路书（#312）：选了「往林子里找」，下一章就去松林；最后一章车不出门，收到明信片，写一句收进纪念盒；手机上不出横向滚动', async () => {
    const story = (n, pick) => ({ away: { seed: 7, story: { n, day: '2026-1-1', pick: pick || {}, seen: n, end: -1 } } });
    await open(raw(600, story(1, { 2: 'woods' })), ids.B); const a = await info(); expect(a.ret === 'back' && a.last.ch === 2 && a.last.stops.join() === 'woods', '选的去处没生效 ' + JSON.stringify(a.last));
    await p.setViewportSize({ width: 390, height: 844 }); await start(); await p.click('#awTrip'); await p.waitForFunction(() => /^data:image/.test((document.getElementById('awPc') || { getAttribute: () => '' }).getAttribute('src') || ''), null, { timeout: 30000 }); await p.waitForTimeout(900); await p.screenshot({ path: join(out, '312-page-390.png') });
    await open(raw(600, story(6)), ids.B); const m = await info(); expect(m.ret === 'mail' && !m.trip && m.home < 1, '最后一章 ' + JSON.stringify(m));
    await start(); expect((await albumText()).includes('一张明信片'), '画册没说有明信片'); await p.click('#awTrip'); await p.waitForTimeout(900); await p.screenshot({ path: join(out, '312-mail-390.png') });
    const wide = await p.evaluate(() => { const sh = document.getElementById('sheet'); return { over: sh.scrollWidth - sh.clientWidth, h: Math.min(...[...document.querySelectorAll('.awends button')].map(b => b.offsetHeight)), n: document.querySelectorAll('.awends button').length }; }); expect(wide.over <= 1 && wide.h >= 44 && wide.n === 3, '手机版最后一页 ' + JSON.stringify(wide));
    await p.setViewportSize({ width: 1280, height: 800 }); await p.waitForTimeout(400); await p.screenshot({ path: join(out, '312-mail.png') });
    await p.click('.awends [data-end="1"]'); await p.click('#awBox3'); await p.waitForTimeout(300);
    const b = await p.evaluate(() => ({ pages: document.querySelectorAll('.awpages .awold').length, txt: document.querySelector('.awpages').textContent, end: G.S.away.story.end, sent: G.Away.sent.slice() })); expect(b.pages === 8 && b.txt.includes('我们不赶时间') && b.end === 1 && b.sent.includes('vl_story_7') && b.sent.includes('vl_story_end'), '小册子 ' + JSON.stringify(b)); await p.screenshot({ path: join(out, '312-booklet.png') });
    // 纪念盒里补读：打开就关不算；看得见的停一会儿才算，没翻到的不算，翻到了再算
    await p.evaluate(() => { G.UI.close(); G.S.away.story.rd = 0; G.Away.openBox(); G.UI.close(); }); await p.waitForTimeout(1500); const rd = () => p.evaluate(() => G.S.away.story.rd); expect(await rd() === 0, '打开就关也算读过 ' + await rd());
    await p.evaluate(() => G.Away.openBox()); await p.waitForFunction(() => G.S.away.story.rd & 1, null, { timeout: 10000 }); expect(!(await rd() & 64), '没翻到的第 7 页也算读过 ' + await rd());
    await p.evaluate(() => document.querySelector('.awpages [data-ch="7"]').scrollIntoView({ block: 'center' })); await p.waitForFunction(() => G.S.away.story.rd & 64, null, { timeout: 10000 });
  });
  await step('托管（#208）：B 组没油就不出门，画册写「油不多了，就在营地看了一天云」', async () => {
    await open(raw(180, { fuel: 5 }), ids.B); const r = await info();
    expect(r.ret === 'fuel' && !r.trip && r.last && r.last.stay === 'fuel' && r.home < 1 && r.box === 0, JSON.stringify(r));
    await start(); const t = await albumText(); expect(t.includes('油不多了，就在营地看了一天云'), '画册 ' + t);
  });
  // —— v0.12.2 修的缺陷（逻辑部分在 tests/vanlife-v0122.test.ts，这里只测要真浏览器的）
  await step('v0.12.2：停在开始页时切走 2 小时再回来，这段时间照样补上，出发后写进「你不在的时候」', async () => {
    await open(raw(20), ids.B);
    const r = await p.evaluate(() => { const at = () => G.S.day * 24 + G.S.clock, t0 = at(), now = Date.now, vis = (h) => { Object.defineProperty(document, 'hidden', { value: h, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); };
      vis(true); Date.now = () => now() + 2 * 3600e3; vis(false); Date.now = now; delete document.hidden; return { h: at() - t0, want: Math.min(48, 7200 / G.GAME_HOUR), modal: G.UI.modal }; });
    expect(Math.abs(r.h - r.want) < 0.2 && r.modal === 'start', '开始页切走的时间没补上 ' + JSON.stringify(r));
    await start(); expect(await p.evaluate(() => G.UI.modal) === 'return', '出发后没有「你不在的时候」');
  });
  await step('v0.12.2：回来的画册上，焦点在「这趟出门」按回车是打开它，不是合上画册；拍明信片不会拔掉岸电；在车厢里翻开这页不会被甩出车厢', async () => {
    await open(first.raw, ids.B); await p.evaluate(() => { G.S.rv.plug = true; }); await start();
    await p.focus('#awTrip'); await p.keyboard.press('Enter'); await p.waitForTimeout(200);
    expect(await p.evaluate(() => G.UI.modal) === 'trip', '回车没有打开「这趟出门」');
    await p.waitForFunction(() => G.S.away.cards.length === 1 && !G.Away.shooting, null, { timeout: 30000 }); await p.waitForTimeout(400);
    const a = await p.evaluate(() => ({ plug: G.S.rv.plug, home: G.Car.atHome })); expect(a.plug && a.home, '拍完明信片岸电被拔了 ' + JSON.stringify(a));
    await p.evaluate(() => { G.S.away.cards = []; G.UI.close(); const hp = G.W.pitches[0]; G.Me.mode = 'walk'; G.Me.x = hp.x - 1.8; G.Me.z = hp.z; G.rvEnter(); }); await p.waitForTimeout(900);
    await p.evaluate(() => { G.UI.close(true); G.Away.openTrip(); }); await p.waitForTimeout(800);
    const b = await p.evaluate(() => { const o = { inside: G.Cam.inside, cards: G.S.away.cards.length, row: document.getElementById('awPcRow').textContent, plug: G.S.rv.plug }; G.UI.close(); G.rvLeave(); return o; });
    expect(b.inside && b.cards === 0 && b.row.includes('下车后') && b.plug, '车厢里翻开「这趟出门」 ' + JSON.stringify(b));
    await p.evaluate(() => G.Away.openTrip()); await p.waitForFunction(() => G.S.away.cards.length === 1, null, { timeout: 30000 });
    await p.evaluate(() => { G.UI.close(); G.S.rv.plug = false; });
  });
  await step('v0.12.2：面板重画时留在原来的位置；空格按得动面板里的按钮，方向键归输入框；步行时点触屏「帐子」不动帐子', async () => {
    await p.setViewportSize({ width: 390, height: 844 });
    const sc = await p.evaluate(() => { const sh = document.getElementById('sheet'), o = {}; G.UI.openShop(); sh.scrollTop = 1e6; o.a = sh.scrollTop; const b = [...document.querySelectorAll('#rowPaint button')].find(b => !b.classList.contains('on')); b.click(); o.b = sh.scrollTop; G.UI.close(); G.UI.openShop(); o.fresh = sh.scrollTop; G.UI.close();
      const body = () => document.getElementById('bookBody'); G.UI.openBook(2); body().scrollTop = 200; o.c = body().scrollTop; G.UI.openBook(2); o.d = body().scrollTop; G.UI.openBook(3); o.e = body().scrollTop; G.UI.close(); return o; });
    expect(sc.a > 100 && Math.abs(sc.a - sc.b) < 3 && sc.fresh === 0, '换车漆后面板跳了 ' + JSON.stringify(sc)); expect(sc.c > 100 && Math.abs(sc.c - sc.d) < 3 && sc.e === 0, '路书同一页重画后跳了，或换页没回到顶上 ' + JSON.stringify(sc));
    await p.evaluate(() => { G.UI.openShop(); document.getElementById('sheet').scrollTop = 1e6; document.querySelectorAll('#rowPaint button')[1].click(); }); await p.waitForTimeout(400); await p.screenshot({ path: join(out, '88-shop-scroll-mobile.png') });
    await p.setViewportSize({ width: 1280, height: 800 });
    const key = await p.evaluate(() => { const i = document.createElement('input'); i.id = 'tmpIn'; i.value = 'abcd'; document.getElementById('sheet').appendChild(i); i.focus(); i.setSelectionRange(4, 4); return true; }) && (await p.keyboard.press('ArrowLeft'), await p.keyboard.press('Space'), await p.evaluate(() => { const i = document.getElementById('tmpIn'), v = i.value; i.remove(); return v; }));
    expect(key === 'abc d', '输入框里方向键、空格被拦了 ' + key);
    await p.focus('#xClose'); await p.keyboard.press('Space'); await p.waitForTimeout(200); expect(await p.evaluate(() => !G.UI.modal), '空格按不动「关闭」');
    const aw = await p.evaluate(() => { const S = G.S, had = S.up.awning, C = G.Car; S.up.awning = 1; C.v = 0; C.awningOpen = false; G.Me.mode = 'walk'; document.getElementById('tT').click(); const walk = C.awningOpen; G.Me.mode = 'drive'; document.getElementById('tT').click(); const drive = C.awningOpen; C.awningOpen = false; S.up.awning = had; return { walk, drive }; });
    expect(!aw.walk && aw.drive, '触屏「帐子」 ' + JSON.stringify(aw));
  });
  await step('托管（#208）：沙盒快进 ?away=1&gone=7 不碰正式存档；?away=0 是 A 组', async () => {
    const keep = await p.evaluate((K) => { G.save = () => {}; return localStorage.getItem(K); }, KEY);   // 先关掉这一页的 G.save：离开页面时不再写正式存档
    await p.goto(url + '?auto=1&away=1&gone=7'); await p.waitForFunction(() => typeof G !== 'undefined' && G.playing, null, { timeout: 30000 }); await p.waitForTimeout(300);
    const r = await p.evaluate(() => ({ sb: G.SANDBOX, g: G.Away.group(), ret: G.Away.ret && G.Away.ret.k, modal: G.UI.modal }));
    await p.goto(url + '?auto=1&away=0'); await p.waitForFunction(() => typeof G !== 'undefined' && G.playing, null, { timeout: 30000 });
    const a = await p.evaluate(() => G.Away.group()), now = await p.evaluate((K) => localStorage.getItem(K), KEY);
    expect(r.sb && r.g === 'B' && r.ret === 'back' && r.modal === 'return' && a === 'A' && now === keep, JSON.stringify({ r, a, same: now === keep }));
  });
  await step('托管（#208）：云岭垭口、沙湾进了 G.PLACES：?goto 停在印章亭旁的新路上，托管出门也能去', async () => {
    const bad = [];
    for (const id of ['pass', 'dunes']) {
      await p.goto(url + '?auto=1&skip=1&goto=' + id); await p.waitForFunction(() => typeof G !== 'undefined' && G.playing, null, { timeout: 30000 }); await p.waitForTimeout(300);
      const r = await p.evaluate((id) => { const W = G.W, C = G.Car, P = G.PLACES()[id], s = W.STAMPS.find(s => s.id === id), sp = G.Away.spot(id);
        return { at: Math.hypot(C.x - P.x, C.z - P.z), road: W.newRoadDist ? W.newRoadDist(C.x, C.z) : W.roadDist(C.x, C.z), water: W.surface(C.x, C.z).type === 'water', stamp: Math.hypot(P.x - s.x, P.z - s.z), spot: !!sp && sp.name === P.name, stamped: !!G.S.stamps[id] }; }, id);
      if (!(r.at < 1.5 && r.road < 2.9 && !r.water && r.stamp < 8 && r.spot)) bad.push(id + ' ' + JSON.stringify(r));
    }
    expect(!bad.length, bad.join(' ｜ '));
  });
  await step('托管（#208）：云岭垭口、沙湾的明信片看得见车：机位不被松树、地形挡住（车身 9 个点至少 7 个露出来），不画光柱，机位不站在陡坡上（#218），截图两张', async () => {
    const bad = [], { writeFileSync } = await import('node:fs');
    for (const [id, h, n] of [['pass', 7, 73], ['dunes', 15, 74]]) {
      await p.goto(url + '?auto=1&skip=1&goto=home'); await p.waitForFunction(() => typeof G !== 'undefined' && G.playing, null, { timeout: 30000 }); await p.waitForTimeout(300);
      await p.evaluate(([id, h]) => { const pc = G.photoCam; window.__vis = null;
        // v0.10 打磨（#218）：导航标到这一处、印章也没盖：平时这里有两道光柱。拍明信片的那一帧一道都不画；机位和车差不多高（不站在陡坡上往下拍）
        const sp = G.Away.spot(id), dr = G.R.draw, B = G.W.dyn.beacon; delete G.S.stamps[id]; G.setNav({ x: sp.x + 20, z: sp.z }, 'x', 'p_test'); window.__bc = { snap: 0, live: 0 };
        G.R.draw = function (m) { if (m === B) window.__bc[G.snapReq ? 'snap' : 'live']++; return dr.apply(this, arguments); };
        G.photoCam = function () { const c = pc.apply(this, arguments); if (!G.Away.shooting) return c;   // 开局 1.5 秒那张「第一天」照片可能先拍：只记明信片这一张
          window.__vis = { tier: c.tier, wide: !!c.wide, vis: G.photoVis(c), pos: c.pos.map(n => +n.toFixed(1)), dy: +(c.pos[1] - G.Car.rootY - 2.2).toFixed(1) }; G.photoCam = pc; return c; };
        G.Away.shoot({ from: 1e12 + h, pcAt: id, pcH: h, no: 1, dep: Date.now() }); }, [id, h]);
      await p.waitForFunction((id) => window.__vis && G.S.away && G.S.away.cards.some(c => c.at === id), id, { timeout: 15000 });
      // 对照：把车摆回这一处、不拍照，光柱照常画
      await p.evaluate((id) => { const sp = G.Away.spot(id); window.__home = [G.Car.x, G.Car.z, G.Car.yaw]; window.__back = Math.hypot(G.Car.x - G.W.pitches[0].x, G.Car.z - G.W.pitches[0].z); window.__bc.live = 0; G.Car.place(sp.x - 14, sp.z, sp.yaw); }, id); await p.waitForFunction(() => window.__bc.live > 0, null, { timeout: 8000 }).catch(() => {});
      const r = await p.evaluate((id) => { const h = window.__home; G.Car.place(h[0], h[1], h[2]); G.setNav(null); return { ...window.__vis, bc: window.__bc, u: G.S.away.cards.find(c => c.at === id).u, back: window.__back }; }, id);
      writeFileSync(join(out, `${n}-away-pc-${id}.jpg`), Buffer.from(r.u.split(',')[1], 'base64'));
      console.log('  明信片 ' + id + ' ' + JSON.stringify({ ...r, u: undefined }));
      if (!(r.vis >= 7 / 9 && (r.tier === 'anchor' || r.tier === 'van') && r.back < 3)) bad.push(id + ' ' + JSON.stringify({ ...r, u: undefined }));
      if (!(r.bc.snap === 0 && r.bc.live > 0)) bad.push(id + ' 拍照那一帧画了光柱，或对照没画 ' + JSON.stringify(r.bc));
      if (!(r.wide ? r.dy >= 0.8 && r.dy <= 11.8 : Math.abs(r.dy) <= 2.6)) bad.push(id + ' 机位比车高（低）太多 ' + r.dy);
    }
    expect(!bad.length, '明信片里的车被挡住了 ' + bad.join(' ｜ '));
  });
  await ctx.close();
}

// —— #204：不同路况（盘山公路、临崖公路、林荫道、沙湾）——
const roadShot = async (n, ri, i, mode) => { await ev(({ ri, i, mode }) => { const C = G.Car, r = G.W.roads[ri], a = r[i], b = r[i + 1]; G.Me.mode = 'drive'; C.zoneT = {}; C.place(a[0], a[1], Math.atan2(b[0] - a[0], b[1] - a[1])); G.S.clock = 15.5; G.Cam.mode = mode || 0; G.Cam.dist = 10; G.Cam.pitch = 0.42; for (let k = 0; k < 15; k++) C.update(0.033, { th: 0.6, st: 0, brake: false }, true); G.Cam.snap = true; }, { ri, i, mode }); await page.waitForTimeout(900); await shot(n); };
await step('路况：林荫道 / 盘山沥青 / 临崖碎石 / 沙湾沙地各有类型和限速，原来的土路不变（#204）', async () => {
  const r = await ev(() => {
    const W = G.W, at = (ri, i) => { const p = W.roads[ri][i]; const s = W.surface(p[0], p[1]); return s.type + '/' + (s.zone || '-'); }, av = W.roads[1].findIndex(p => p[0] > 20);
    return { av: at(1, av), mtn: at(W.NR1, 60), cliff: at(W.NR1 + 1, 30), dunes: at(W.NR1 + 2, 45), camp: (() => { const s = W.surface(0, -24); return s.type + '/' + (s.zone || '-'); })(), dune0: W.surface(W.DUNE.x, W.DUNE.z).type,
      vmax: [G.VMAX.road, G.VMAX.asphalt, G.VMAX.gravel, G.VMAX.sand], kinds: W.roadKinds.slice(W.NR1), trees: G.Roads.avenue.length };
  });
  expect(r.av === 'road/avenue', '林荫道 ' + r.av); expect(r.mtn === 'asphalt/mtn', '盘山 ' + r.mtn); expect(r.cliff === 'gravel/cliff', '临崖 ' + r.cliff); expect(r.dunes === 'sand/dunes', '沙湾路 ' + r.dunes);
  expect(r.camp === 'road/-', '营地南路变了 ' + r.camp); expect(r.dune0 === 'sand', '沙湾中间不是沙地 ' + r.dune0);
  expect(r.vmax.join() === '19,20,12,9.5', '限速 ' + r.vmax.join()); expect(r.kinds.join() === 'mtn,cliff,sand', '路种 ' + r.kinds.join()); expect(r.trees >= 12, '行道树太少 ' + r.trees);
});
await step('路况：上坡比平路慢、下坡比平路快；沙地同样打方向转得少（#204）', async () => {
  const r = await ev(() => {
    const W = G.W, C = G.Car; G.Me.mode = 'drive'; G.S.fuel = 100;
    const run = (x, z, yaw, st, n) => { C.place(x, z, yaw); for (let k = 0; k < n; k++) C.update(0.033, { th: 1, st: st || 0, brake: false }, true); return C; };
    const m = W.roads[W.NR1], a = m[20], b = m[21];
    const up = run(a[0], a[1], Math.atan2(b[0] - a[0], b[1] - a[1]), 0, 25); const upV = up.v, upG = up.grade;
    const down = run(b[0], b[1], Math.atan2(a[0] - b[0], a[1] - b[1]), 0, 25); const downV = down.v, downG = down.grade;
    const flat = run(-30, -24.5, Math.PI / 2, 0, 25); const flatV = flat.v;   // 原来的平路段
    const y0 = run(-30, -24.5, Math.PI / 2, 0, 0).yaw; run(-30, -24.5, Math.PI / 2, 1, 20); const roadTurn = Math.abs(G.angDiff(y0, C.yaw));
    const s = W.roads[W.NR1 + 2][45], s1 = W.roads[W.NR1 + 2][46], sy = Math.atan2(s1[0] - s[0], s1[1] - s[1]); run(s[0], s[1], sy, 1, 20); const sandTurn = Math.abs(G.angDiff(sy, C.yaw));
    return { upV, downV, flatV, upG, downG, roadTurn, sandTurn };
  });
  expect(r.upG > 0.03 && r.downG < -0.03, '取样点不在坡上 ' + JSON.stringify(r));
  expect(r.upV < r.downV - 0.3, '上坡没比下坡慢 ' + JSON.stringify(r));
  expect(r.sandTurn < r.roadTurn * 0.95, '沙地打方向没变肉 ' + JSON.stringify(r));
});
await step('路况：云岭山坡太陡开不上去，护栏挡住不掉下崖；人从崖下也爬不上去（#204）', async () => {
  const r = await ev(() => {
    const W = G.W, C = G.Car; G.Me.mode = 'drive'; G.S.fuel = 100; G.UI.toastCool = 0;
    // v0.13.3：回头弯放大后取样点跟着换。往上开：东弯南侧，路是从山里削出来的，路边是 4 m 多的石壁；往下开：东弯北侧，路在填方上、外侧有护栏。
    // 注意：三段之字现在隔开 10 m 以上，中间露出几处原来的草坡（坡度约 0.28，不到 0.55 的挡坡线），那几处车开得上去，见 PLAYTEST v0.13.3
    const leg = W.roads[W.NR1], out = {}; let ty = 0;
    for (const [sd, i] of [[1, 124], [-1, 102]]) {
      const p = leg[i], q = leg[i + 1], y0 = W.h(p[0], p[1]), nrm = [-(q[1] - p[1]), q[0] - p[0]], l = Math.hypot(nrm[0], nrm[1]); nrm[0] /= l; nrm[1] /= l; ty = Math.atan2(q[0] - p[0], q[1] - p[1]);
      const upSide = W.h(p[0] + nrm[0] * 7, p[1] + nrm[1] * 7) > y0 ? 1 : -1; out[sd > 0 ? 'wall' : 'fill'] = +(W.h(p[0] + nrm[0] * 7 * sd * upSide, p[1] + nrm[1] * 7 * sd * upSide) - y0).toFixed(2);
      C.place(p[0], p[1], Math.atan2(nrm[0] * sd * upSide, nrm[1] * sd * upSide)); C.toastCool = 0; for (let k = 0; k < 120; k++) C.update(0.033, { th: 1, st: 0, brake: false }, true); out[sd > 0 ? 'up' : 'down'] = +(W.h(C.x, C.z) - y0).toFixed(2); out[sd > 0 ? 'upD' : 'downD'] = +Math.hypot(C.x - p[0], C.z - p[1]).toFixed(2); }
    const cl = W.roads[W.NR1 + 1], c = cl[22], c1 = cl[23], cn = [-(c1[1] - c[1]), c1[0] - c[0]], cL = Math.hypot(cn[0], cn[1]), cy = W.h(c[0], c[1]), drop = W.h(c[0] + cn[0] / cL * 7, c[1] + cn[1] / cL * 7) < cy ? 1 : -1;
    C.place(c[0], c[1], Math.atan2(cn[0] / cL * drop, cn[1] / cL * drop)); for (let k = 0; k < 120; k++) C.update(0.033, { th: 1, st: 0, brake: false }, true); out.cliff = +(W.h(C.x, C.z) - cy).toFixed(2); out.cliffDrop = +(cy - W.h(c[0] + cn[0] / cL * 7 * drop, c[1] + cn[1] / cL * 7 * drop)).toFixed(2);
    const Me = G.Me; C.place(c[0], c[1], ty); Me.mode = 'walk'; Me.x = c[0] + cn[0] / cL * drop * 8; Me.z = c[1] + cn[1] / cL * drop * 8; const my0 = Me.groundY(Me.x, Me.z);
    const cm = G.Cam.mode; G.Cam.mode = 1; Me.yaw = Math.atan2(-cn[0] / cL * drop, -cn[1] / cL * drop);   // 从崖下第一人称朝崖壁走
    for (let k = 0; k < 90; k++) Me.update(0.033, { th: 1, st: 0, run: true }); out.walk = +(Me.groundY(Me.x, Me.z) - my0).toFixed(2); G.Cam.mode = cm;
    Me.mode = 'drive'; return out;
  });
  expect(r.wall > 2 && r.fill < -1.1, '取样点不是石壁 / 填方 ' + JSON.stringify(r)); expect(r.up < 1.5, '开上了陡坡 ' + JSON.stringify(r)); expect(r.down > -1.5 && r.downD < 6, '冲下了陡坡 ' + JSON.stringify(r));
  expect(r.cliffDrop > 3, '临崖路边不够陡 ' + JSON.stringify(r)); expect(r.cliff > -1, '从临崖路掉下去了 ' + JSON.stringify(r)); expect(r.walk < 2.5, '人从崖下爬上了崖壁 ' + JSON.stringify(r));
  await page.waitForTimeout(300); await shot('60-road-steep');
});
await step('路况：营地能沿路网开到云岭垭口和沙湾，两枚新印章开过去就盖上（#204）', async () => {
  const r = await ev(() => {
    const W = G.W, pass = W.STAMPS.find(s => s.id === 'pass'), dunes = W.STAMPS.find(s => s.id === 'dunes');
    const a = W.route(0, -20, pass.x, pass.z), b = W.route(0, -20, dunes.x, dunes.z);
    delete G.S.stamps.pass; delete G.S.stamps.dunes; return { n: W.STAMPS.length, pass: !!pass, dunes: !!dunes, ra: a ? a.length : 0, rb: b ? b.length : 0, high: a ? Math.max(...a.map(p => W.h(p[0], p[1]))) : 0, end: a ? Math.hypot(a[a.length - 1][0] - pass.x, a[a.length - 1][1] - pass.z) : 99 };
  });
  expect(r.pass && r.dunes && r.n === 8, '印章 ' + JSON.stringify(r)); expect(r.ra > 40 && r.high > 9 && r.end < 6, '到垭口的路网不通 ' + JSON.stringify(r)); expect(r.rb > 40, '到沙湾的路网不通 ' + JSON.stringify(r));
  for (const id of ['pass', 'dunes']) {
    await ev((id) => { const s = G.W.STAMPS.find(s => s.id === id); G.Me.mode = 'drive'; G.Car.place(s.x + 1.5, s.z, 0); }, id); await page.waitForTimeout(700);
    expect(await ev((id) => !!G.S.stamps[id], id), id + ' 印章没盖上');
  }
});
await step('路况截图：林荫道、回头弯、临崖、垭口、沙湾、小地图（#204）', async () => {
  await ev(() => { G.UI.close && G.UI.close(); });
  const N = await ev(() => G.W.NR1), av = await ev(() => G.W.roads[1].findIndex(p => p[0] > 14)), mn = await ev(() => G.W.roads[G.W.NR1].length);   // v0.13.3：盘山路采样点变多了，回头弯和垭口的取样跟着换
  await roadShot('61-road-avenue', 1, av); await roadShot('62-road-hairpin', N, 44, 2); await roadShot('63-road-cliff', N + 1, 20); await roadShot('64-road-pass', N, mn - 7); await roadShot('65-road-dunes', N + 2, 40);
  const ok = await ev(() => { const c = document.getElementById('mini'); return !!c && c.width > 0; }); expect(ok, '小地图没画');
});

// —— v0.13.3：结冰的镜湖、放大的弯道（用户 2026-12-28 试玩反馈「雪天结冰湖面车开不上」「S 弯太小，反应不过来」）——
await step('冰湖与弯道：雪谷里车开得上镜湖、停在冰面上，河不冻；关掉地图包车回到岸上；所有弯半径 ≥ 10 m，回头弯外侧有诱导标（v0.13.3）', async () => {
  const r = await ev(() => {
    const W = G.W, C = G.Car, X = G.Xmas, out = {}; G.UI.close && G.UI.close(); G.Me.mode = 'drive'; G.S.fuel = 100; G.S.clock = 11; out.off = W.surface(W.LAKE.x, W.LAKE.z).type; out.pack0 = G.S.pack || '';
    X.set(true); out.on = W.surface(W.LAKE.x, W.LAKE.z).type; out.river = W.surface(W.FORD.x, W.FORD.z).type; out.mesh = !!(W.iceMesh && W.lakeMesh);
    C.zoneT = {}; C.place(W.LAKE.x + 14, W.LAKE.z + 5, -1.9); for (let k = 0; k < 60; k++) C.update(0.033, { th: 1, st: k > 30 ? 0.6 : 0, brake: false }, true);
    out.surf = C.surf; out.y = +(C.rootY - W.ICE).toFixed(3); out.v = +C.v.toFixed(1); out.slip = +Math.abs(C.slip || 0).toFixed(3); G.Cam.mode = 0; G.Cam.dist = 11; G.Cam.pitch = 0.5; G.Cam.snap = true; return out;
  });
  expect(r.off === 'water' && r.on === 'ice' && r.river === 'water' && r.mesh, '镜湖没结冰，或者河也冻了 ' + JSON.stringify(r));
  expect(r.surf === 'ice' && Math.abs(r.y) < 0.05 && r.v > 3 && r.slip > 0.02 && r.slip <= 0.2301, '车没开上冰面，或侧滑不对 ' + JSON.stringify(r));
  await page.waitForTimeout(900); await shot('66-ice-lake');
  const t = await ev(() => { const W = G.W, C = G.Car; C.v = 0; G.Xmas.set(false); G.Cam.snap = true; return { pack: G.S.pack, dry: [-2, 0, 2].every(o => W.WATER - W.h(C.x + Math.sin(C.yaw) * o, C.z + Math.cos(C.yaw) * o) < 0), type: W.surface(W.LAKE.x, W.LAKE.z).type, d: +Math.hypot(C.x - W.LAKE.x, C.z - W.LAKE.z).toFixed(1) }; });
  expect(t.pack === '' && t.dry && t.type === 'water' && t.d < 48, '关掉地图包后车还在湖里 ' + JSON.stringify(t)); expect(r.pack0 === '', '这一步开始前地图包不是关着的 ' + JSON.stringify(r));
  await page.waitForTimeout(600); await shot('67-ice-thaw-shore');
  const b = await ev(() => { const W = G.W, B = W.BENDS[0], MR = W.roads[W.NR1]; return { min: +Math.min(...W.roads.map((r, k) => Math.min(...W.roadRadius(k)))).toFixed(1), chev: G.Roads.chevrons.length, i: MR.findIndex(p => Math.hypot(p[0] - B[0], p[1] - B[1]) < B[2] + 0.4), n: MR.length }; });
  expect(b.min >= 10 && b.chev === 8 && b.i > 20, '弯道半径或诱导标不对 ' + JSON.stringify(b));
  await roadShot('68-bend-switchback-entry', await ev(() => G.W.NR1), b.i - 8); await roadShot('69-bend-switchback-top', await ev(() => G.W.NR1), b.i + 10, 2);
  // 收油：回头弯前 25 m、18 m/s、油门踩着，一帧里车速往下走但不到踩刹车的减速度
  const e = await ev((i) => { const W = G.W, C = G.Car, MR = W.roads[W.NR1], a = MR[i - 18], q = MR[i - 17], go = (run) => { C.place(a[0], a[1], Math.atan2(q[0] - a[0], q[1] - a[1])); C.v = 18; C.update(0.033, { th: 1, st: 0, brake: false, run }, true); return { ease: !!C.easing, dv: +((C.v - 18) / 0.033).toFixed(2) }; }; const on = go(false), sh = go(true), keep = G.S.assist; G.S.assist = false; const off = go(false); G.S.assist = keep; C.v = 0; return { on, sh, off, assist: keep }; }, b.i);
  expect(e.assist !== false && e.on.ease && e.on.dv < -1 && e.on.dv > -4.5 && !e.sh.ease && !e.off.ease, '弯道前收油不对 ' + JSON.stringify(e));
});

// —— #219 第 1 步：坐进房车生活区（副驾转椅 + 单腿小圆桌 + 第三人称坐姿机位）——
const sitRun = () => ev(() => { for (let k = 0; k < 300 && (G.Sit.phase || G.Sit.brew || G.Sit.lie); k++) G.Sit.tick(0.05); return { on: G.Sit.on, sw: G.Sit.sw, tb: G.Sit.tb, camK: G.Sit.camK }; });
// 坐姿画面取景（设计评审）：把门洞四角、小桌一圈、头的包围盒投到屏幕（0..1，左上为原点），门洞和小桌要整个在画面里，头的包围盒不能太大
const sitFrame = () => { const C = G.Car, b = C.rs.bodyM, cam = G.Cam, cv = G.R.canvas, asp = cv.clientWidth / cv.clientHeight, t = Math.tan(cam.fov / 2);
  const f = [cam.target[0] - cam.pos[0], cam.target[1] - cam.pos[1], cam.target[2] - cam.pos[2]], fl = Math.hypot(...f); f[0] /= fl; f[1] /= fl; f[2] /= fl;
  const r = [-f[2], 0, f[0]], rl = Math.hypot(...r); r[0] /= rl; r[2] /= rl; const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  const P = (x, y, z) => { const p = G.M.tp(b, x, y, z), d = [p[0] - cam.pos[0], p[1] - cam.pos[1], p[2] - cam.pos[2]], zz = d[0] * f[0] + d[1] * f[1] + d[2] * f[2]; return [0.5 + (d[0] * r[0] + d[1] * r[1] + d[2] * r[2]) / zz / t / asp / 2, 0.5 - (d[0] * u[0] + d[1] * u[1] + d[2] * u[2]) / zz / t / 2, zz]; };
  const box = (L) => { const xs = L.map(q => q[0]), ys = L.map(q => q[1]); return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)].map(v => +v.toFixed(3)); };
  const door = [[-0.86, 0.56], [-0.86, 2.22], [0.27, 0.56], [0.27, 2.22]].map(q => P(-1.05, q[1], q[0])), T = G.VAN.SIT.table, table = []; for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; table.push(P(T.x + Math.cos(a) * T.r, T.y, T.z + Math.sin(a) * T.r)); }
  const S0 = G.VAN.SIT.seat, head = []; for (const a of [-1, 1]) for (const c of [-1, 1]) for (const e of [-1, 1]) head.push(P(S0.x + a * 0.28, 1.62 + c * 0.25, S0.z + e * 0.26));
  const on = (L) => L.every(q => q[2] > 0 && q[0] >= 0 && q[0] <= 1 && q[1] >= 0 && q[1] <= 1), hb = box(head);
  return { door: box(door), doorOn: on(door), table: box(table), tableOn: on(table), head: hb, headOn: on(head), headH: +(hb[3] - hb[2]).toFixed(3), headA: +((hb[1] - hb[0]) * (hb[3] - hb[2])).toFixed(3), asp: +asp.toFixed(2), fov: +cam.fov.toFixed(2) }; };
const sitToasts = () => ev(() => (window.__sitT || []).join('|'));
await ev(() => { window.__sitT = []; const t0 = G.UI.toast; G.UI.__t0 = t0; G.UI.toast = function (t) { window.__sitT.push(t); return t0.apply(this, arguments); }; });
const toDoor = () => ev(() => { const C = G.Car, Me = G.Me, c = Math.cos(C.yaw), s = Math.sin(C.yaw); G.UI.close(); Me.mode = 'walk'; Me.sitAt = null; Me.tr = null; Me.x = C.x - 1.45 * c - 0.2 * s; Me.z = C.z + 1.45 * s - 0.2 * c; });
await step('生活区 1（#219）：开着车或车在动时转不了椅子，面板里也没有「坐一会儿」；停稳熄火从中门进去才有', async () => {
  await parkHome();
  const r = await ev(() => { const C = G.Car, Me = G.Me, o = {}; G.UI.toastCool = 0;
    Me.mode = 'drive'; G.rvEnter(); o.drive = G.Sit.start(); G.UI.openRV(); o.driveBtn = !!document.getElementById('rvSit'); G.UI.close(true); G.rvLeave();
    Me.mode = 'walk'; C.v = 2; G.rvEnter(); o.moving = G.Sit.start(); C.v = 0; G.rvLeave(); o.on = G.Sit.on; Me.mode = 'drive'; return o; });
  expect(!r.drive && !r.driveBtn && !r.moving && !r.on, '开车 / 车在动时也能坐 ' + JSON.stringify(r));
  await toDoor(); await prompt0(); await page.keyboard.press('e'); await page.waitForFunction(() => G.UI.modal === 'rv', null, { timeout: 8000 }).catch(() => {});
  expect(await page.locator('#rvSit').isVisible(), '停稳熄火进车厢后面板里没有「坐一会儿」');
});
await step('生活区 2（#219）：坐下：只转副驾、桌子放在过道、镜头落到第三人称坐姿；营地照常走、没有面板；转椅扫掠和小桌不穿模', async () => {
  const c0 = await ev(() => { G.S.clock = 15.5; G.Car.openSlide(); G.Away.sent.length = 0; return G.S.clock; });
  await page.click('#rvSit'); const st = await sitRun(); await page.waitForTimeout(900);
  const r = await ev(() => { const C = G.Car, p = G.Cam.pos, c = Math.cos(C.yaw), s = Math.sin(C.yaw), dx = p[0] - C.x, dz = p[2] - C.z, lx = c * dx - s * dz, lz = s * dx + c * dz, bar = document.getElementById('sitbar');
    const vis = [...bar.querySelectorAll('button')].filter(b => b.offsetParent !== null).map(b => b.textContent);
    return { modal: G.UI.modal, on: G.Sit.on, inside: G.Cam.inside, vis, sent: G.Away.sent.slice(), prompts: G.UI.prompts.length, rsSit: C.rs && C.rs.sit, cam: [+lx.toFixed(2), +(p[1] - C.rootY).toFixed(2), +lz.toFixed(2)], clock: G.S.clock, me: G.Me.mode }; });
  // #228 方案 A：坐稳以后，拉到底的中门门板不画（门洞照常是空的）
  await page.waitForFunction(() => G.Car.slide === 1 && G.Car.rs && G.Car.rs.slideHid === true, null, { timeout: 5000 }).catch(() => {});
  const dh = await ev(() => ({ slide: G.Car.slide, hid: G.Car.rs.slideHid, noDoor: G.Car.rs.sit && G.Car.rs.sit.noDoor }));
  expect(dh.slide === 1 && dh.hid === true && dh.noDoor === true, '坐着时拉开的中门门板还在画 ' + JSON.stringify(dh));
  await page.waitForFunction(() => Math.abs(G.Cam.fov - G.VAN.SIT.cam.fov) < 0.005, null, { timeout: 20000 }).catch(() => {});   // 视角宽度是阻尼过去的，等它到位
  await shot('80-sit-pc');
  const fr = await ev((f) => eval(f)(), '(' + sitFrame + ')');
  expect(fr.doorOn && fr.tableOn && fr.headH <= 0.22 && fr.headA <= 0.045, '电脑坐姿取景：门洞或小桌出画、头太大 ' + JSON.stringify(fr));
  // #228：门洞占画面宽约 1/3（按 models.js 验算是 0.33，原来 0.21），头整个在画面里、在门洞左边不挡门
  expect(fr.door[1] - fr.door[0] >= 0.3 && fr.headOn && fr.head[1] < fr.door[0], '电脑坐姿取景：门洞不到画面宽的 30%，或头出画 / 挡门 ' + JSON.stringify(fr));
  // 坐着时不弹开车提示（设计评审）：直接调一次开场那句，屏上不该出现
  const hint = await ev(() => { G.UI.toast('按住 W 出发。拖动画面可以绕着车看，V 换到座舱视角。'); G.UI.toast('往上推左下角的摇杆出发。'); return [...document.querySelectorAll('#plist .toast')].filter(x => /出发/.test(x.textContent)).length; });
  expect(hint === 0, '坐着时还弹了开车提示 ' + hint);
  // 不穿模：按 models.js 的坐标验算（车身本地，单位 m）。转椅占地：转轴前后 −0.34..+0.25、左右 ±0.26，扫一圈；小桌是放下后的圆
  const g = await ev(() => { const V = G.VAN.SIT, P = V.seat, T = V.table, rect = (x0, x1, z0, z1) => ({ x0, x1, z0, z1 }), K = rect(0.44, 1.0, -0.65, 0.25), DS = rect(0.19, 0.71, 0.52, 1.11), SH = rect(-1.0, -0.32, -1.28, -0.88);
    const dRect = (x, z, R) => Math.hypot(Math.max(R.x0 - x, 0, x - R.x1), Math.max(R.z0 - z, 0, z - R.z1));
    let kit = 9, dash = 9, drv = 9, wall = 9; const cs = [[-0.26, -0.34], [0.26, -0.34], [0.26, 0.25], [-0.26, 0.25]];
    for (let i = 0; i <= 60; i++) { const a = i / 60 * Math.PI, ca = Math.cos(a), sa = Math.sin(a); for (const q of cs) { const x = P.x + q[0] * ca + q[1] * sa, z = P.z - q[0] * sa + q[1] * ca; kit = Math.min(kit, dRect(x, z, K)); dash = Math.min(dash, 1.52 - z); drv = Math.min(drv, dRect(x, z, DS)); wall = Math.min(wall, x + 0.98); } }
    const seatEnd = rect(P.x - 0.26, P.x + 0.26, P.z - 0.25, P.z + 0.34);
    return { kit: +kit.toFixed(3), dash: +dash.toFixed(3), drv: +drv.toFixed(3), wall: +wall.toFixed(3), tSeat: +(dRect(T.x, T.z, seatEnd) - T.r).toFixed(3), tDrv: +(dRect(T.x, T.z, DS) - T.r).toFixed(3), tKit: +(dRect(T.x, T.z, K) - T.r).toFixed(3), tShower: +(dRect(T.x, T.z, SH) - T.r).toFixed(3) }; });
  expect(st.on && st.sw === 1 && st.tb === 1 && st.camK === 1, '转椅 / 小桌 / 镜头没到位 ' + JSON.stringify(st));
  expect(r.modal === null && r.on && r.inside && r.prompts === 0 && r.me === 'walk', '坐下后状态不对 ' + JSON.stringify(r));
  expect(r.rsSit && r.rsSit.sw > 0.99 && r.rsSit.tb === 1, '车上的转椅没转过来 ' + JSON.stringify(r.rsSit));
  expect(Math.abs(r.cam[0]) < 1.0 && r.cam[1] > 1.2 && r.cam[1] < 2.4 && Math.abs(r.cam[2]) < 2.7, '坐姿机位不在车厢里 ' + JSON.stringify(r.cam));
  expect(r.clock > c0, '坐着时营地时间停了 ' + r.clock + ' / ' + c0);
  expect(r.vis.length >= 3 && r.vis.length <= 4 && r.vis.some(t => /泡杯茶/.test(t)) && r.vis.some(t => /关上中门/.test(t)) && r.vis.some(t => /起身/.test(t)), '坐姿按钮 ' + JSON.stringify(r.vis));
  expect(r.sent.includes('vl_sit_start'), '没记 vl_sit_start ' + JSON.stringify(r.sent));
  expect(Object.values(g).every(v => v > 0), '穿模 ' + JSON.stringify(g));
});
await step('生活区 3（#219）：泡杯茶：清水 −1 L、灰水 +1 L、生活电 −1%，桌上一杯冒热气的茶；不动金币；车厢面板读得到', async () => {
  await ev(() => { Object.assign(G.S.rv, { fresh: 50, grey: 10, batt: 40 }); G.rvLast = null; G.UI.dirty = true; });
  const g0 = await ev(() => [G.S.gold, G.S.pending]); await page.click('#sitbar [data-s="tea"]'); const mid = await ev(() => !!G.Sit.brew);
  // 烧水时台面上不冒白汽（设计评审）；坐着时台面上的锅和菜收起来
  const fg = await ev(() => { const sp = G.P.spawn; let n = 0; G.P.spawn = function () { n++; return sp.apply(this, arguments); }; for (let k = 0; k < 20 && G.Sit.brew; k++) G.Sit.tick(0.05); G.P.spawn = sp; return { n, hide: !!(G.Car.rs.sit && G.Car.rs.sit.hide) }; });
  expect(fg.n === 0 && fg.hide, '烧水冒了白汽，或坐着时台面杂物没收 ' + JSON.stringify(fg));
  await sitRun();
  await page.waitForTimeout(800); await shot('80-sit-tea');
  const r = await ev(() => ({ f: G.S.rv.fresh, g: G.S.rv.grey, last: G.rvLast, tea: !!G.Sit.tea, gold: [G.S.gold, G.S.pending], sent: G.Away.sent.slice(), toast: (window.__sitT || []).join('|') }));
  expect(mid, '点了泡茶没有烧水'); expect(r.f === 49 && r.g === 11 && r.last && r.last.k === 'tea' && r.last.f === -1 && r.last.g === 1 && r.last.b === -1 && r.tea, '泡茶读数不对 ' + JSON.stringify(r));
  expect(r.gold[0] === g0[0], '泡茶动了金币 ' + JSON.stringify([g0, r.gold])); expect(r.sent.includes('vl_sit_tea'), '没记 vl_sit_tea'); expect(/泡了一杯茶/.test(r.toast), '没说泡了茶 ' + r.toast);
});
await step('生活区 4（#219）：关上中门车里亮暖灯，再拉开；下雨（假装）开着门坐只说一句「雨飘进来了」、不扣东西；画册在车厢画面上打开，合上还坐着', async () => {
  await page.click('#sitbar [data-s="door"]'); await page.waitForFunction(() => G.Car.slide < 0.05, null, { timeout: 10000 }).catch(() => {}); await page.waitForTimeout(300);
  const shut = await ev(() => ({ tgt: G.Car.slideTgt, slide: G.Car.slide, warm: G.Sit.warm(), dome: G.Car.rs.lights.dome, inside: G.Cam.inside, on: G.Sit.on, hid: G.Car.rs.slideHid, cap: document.querySelector('#sitbar .sitcap').textContent }));
  await shot('80-sit-door-shut');
  expect(shut.hid === false, '坐着关上中门后门板没画回来 ' + JSON.stringify(shut));
  await page.keyboard.press('o'); await page.waitForFunction(() => G.Car.slide > 0.95, null, { timeout: 10000 }).catch(() => {});
  await page.waitForFunction(() => G.Car.slide === 1 && G.Car.rs.slideHid === true, null, { timeout: 5000 }).catch(() => {});
  const reopen = await ev(() => ({ slide: G.Car.slide, hid: G.Car.rs.slideHid }));
  expect(reopen.slide === 1 && reopen.hid === true, '坐着再拉开中门，门板停稳后没藏 ' + JSON.stringify(reopen));
  const rv0 = await ev(() => { G.raining = () => true; G.Sit.rainSaid = false; G.UI.toastCool = 0; window.__sitT = []; return JSON.stringify([G.S.rv.fresh, G.S.rv.grey, G.S.gold]); });
  await page.waitForTimeout(600);
  const rain = await ev(() => { const c = () => window.__sitT.filter(x => /雨飘进来了/.test(x)).length, n = c(); G.Sit.tick(0.05); G.Sit.tick(0.05); const n2 = c(); delete G.raining; return { n, n2, rv: JSON.stringify([G.S.rv.fresh, G.S.rv.grey, G.S.gold]) }; });
  await page.keyboard.press('j'); await page.waitForTimeout(400); const book = await ev(() => ({ modal: G.UI.modal, inside: G.Cam.inside, on: G.Sit.on })); await shot('80-sit-album');
  await page.keyboard.press('Escape'); await page.waitForTimeout(200); const back = await ev(() => ({ modal: G.UI.modal, inside: G.Cam.inside, on: G.Sit.on, slide: G.Car.slideTgt }));
  expect(shut.tgt === 0 && shut.slide < 0.05 && shut.warm > 0 && shut.dome >= 0.55 && shut.inside && shut.on && /关着/.test(shut.cap), '关门没亮暖灯 ' + JSON.stringify(shut));
  expect(rain.n === 1 && rain.n2 === 1 && rain.rv === rv0, '雨天提示不对或扣了东西 ' + JSON.stringify(rain) + ' ' + rv0);
  expect(book.modal === 'book' && book.inside && book.on, '画册没在车厢里打开 ' + JSON.stringify(book)); expect(back.modal === null && back.inside && back.on && back.slide === 1, '合上画册后没还坐着 ' + JSON.stringify(back));
});
await step('生活区 5（#219）：夜里躺下 → 渐暗 → 早上 6 点醒来；来访车照常结算进铁皮罐，金币、卡片不多给', async () => {
  await ev(() => { G.S.clock = 22.5; G.env = G.Env.compute(22.5); G.Sit.tick(0.01); });
  await page.waitForTimeout(700); await shot('80-sit-night');
  // 躺下到醒来放在同一次 evaluate 里跑完，中间不插画面帧，铁皮罐的增量只来自这次 catchUp
  const { b, dark, a } = await ev(() => { const S = G.S, cards = () => Object.keys(S.cards).filter(k => S.cards[k]);
    S.pending = 0; { const e = G.Guests.list.find(e => e.p.id !== 'love'); if (e.st !== 'parked') { G.Guests.arrive(e); e.st = 'parked'; e.x = e.p.x; e.z = e.p.z; e.yaw = e.p.yaw; e.pop = 1; } e.t = 20; }   // 让夜里一定有车结算，铁皮罐的增量才有东西可比
    const b = { vis: [...document.querySelectorAll('#sitbar button')].filter(x => x.offsetParent !== null).map(x => x.textContent), day: S.day, gold: S.gold, jar: S.pending, cards: cards() }; window.__sitT = [];
    document.querySelector('#sitbar [data-s="lie"]').click(); const dark = { lie: !!G.Sit.lie, fade: document.getElementById('sitfade').classList.contains('on') };
    for (let k = 0; k < 300 && G.Sit.lie; k++) G.Sit.tick(0.05);
    const a = { clock: S.clock, day: S.day, gold: S.gold, jar: S.pending, cards: cards(), ls: G.Sit.lastSleep, on: G.Sit.on, fade: document.getElementById('sitfade').classList.contains('on'), toast: window.__sitT.join('|') }; return { b, dark, a }; });
  await page.waitForTimeout(1200); await shot('80-sit-morning');
  expect(b.vis.some(t => /躺下/.test(t)), '夜里没有「躺下」 ' + JSON.stringify(b.vis)); expect(dark.lie && dark.fade, '躺下没渐暗 ' + JSON.stringify(dark));
  expect(a.clock === 6 && a.day === b.day + 1 && a.on && !a.fade, '没在早上 6 点醒来 ' + JSON.stringify(a));
  expect(a.gold === b.gold && a.cards.filter(k => !b.cards.includes(k) && k !== 'carfan').length === 0 && (b.cards.includes('sunrise') || !a.cards.includes('sunrise')), '过夜多给了金币或卡片 ' + JSON.stringify([b, a]));   // carfan 是来访车凑满 5 款的正常结算，不算过夜奖励
  expect(a.ls && Math.abs(a.ls.h - 7.5) < 0.1 && a.ls.gold > 0 && a.jar - b.jar === a.ls.gold && a.ls.goldAfter === a.ls.goldBefore, '铁皮罐结算和 catchUp 对不上 ' + JSON.stringify([b, a]));
  expect(/天亮了/.test(a.toast), '早上没说天亮 ' + a.toast);
});
await step('生活区 6（#219）：起身：先收桌、再转椅，镜头回车外、中门关上；记坐了多久的分档；车能正常开走', async () => {
  await page.keyboard.press('e'); const mid = await ev(() => ({ ph: G.Sit.phase, tb: G.Sit.tb, sw: G.Sit.sw, noDoor: G.Sit.vis().noDoor, slide: G.Car.slide }));
  for (let k = 0; k < 30; k++) { const s = await ev(() => { G.Sit.tick(0.05); return { tb: G.Sit.tb, sw: G.Sit.sw }; }); if (s.tb > 0 && s.sw < 1) { mid.overlap = true; break; } if (s.sw === 0) break; }
  await sitRun(); await page.waitForTimeout(500);
  const r = await ev(() => ({ on: G.Sit.on, sw: G.Sit.sw, tb: G.Sit.tb, inside: G.Cam.inside, tgt: G.Car.slideTgt, rs: G.Car.rs.sit, hid: G.Car.rs.slideHid, bar: document.getElementById('sitbar').hidden, sent: G.Away.sent.slice(), hud: getComputedStyle(document.getElementById('note')).display !== 'none', cls: document.body.classList.contains('sitting') }));
  const d = await ev(() => { const C = G.Car, Me = G.Me; Me.enterVan(); for (let k = 0; k < 200 && Me.tr; k++) { C.doorTick(0.05); Me.trTick(0.05, { th: 0, st: 0 }); } const m = Me.mode, start = G.Sit.start(); for (let i = 0; i < 60; i++) C.update(0.033, { th: 1, st: 0, brake: false }, true); const v = C.v; for (let i = 0; i < 60; i++) C.update(0.033, { th: 0, st: 0, brake: true }, true); return { m, v, start, on: G.Sit.on }; });
  await page.waitForTimeout(300); await shot('80-sit-drive-away');
  expect(mid.ph === 'out' && !mid.overlap, '起身时桌子没先收 ' + JSON.stringify(mid));
  expect(mid.noDoor === false && r.hid === false && !r.rs.noDoor, '起身后中门门板没画回来 ' + JSON.stringify([mid, r.hid, r.rs]));
  expect(!r.on && r.sw === 0 && r.tb === 0 && !r.inside && r.tgt === 0 && r.rs && r.rs.sw === 0 && r.rs.tb === 0 && !r.rs.hide && r.bar && r.hud && !r.cls, '起身后没收好 ' + JSON.stringify(r));
  expect(r.sent.filter(e => /^vl_sit_(lt1m|1to5m|gt5m)$/.test(e)).length === 1, '坐了多久没记或记了不止一次 ' + JSON.stringify(r.sent));
  expect(d.m === 'drive' && d.v > 2 && !d.start && !d.on, '起身后车开不走，或开车时又坐下了 ' + JSON.stringify(d));
  await ev(() => { if (G.UI.__t0) G.UI.toast = G.UI.__t0; });
});
await step('生活区 7（#219）：手机竖屏坐姿：最多 3 个按钮、门框在上半屏（截图）', async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'zh-CN' });
  const m = await ctx.newPage(); m.on('pageerror', (e) => errors.push(`pageerror(mobile sit): ${e.message}`)); await m.route('**/fonts.googleapis.com/**', (r) => r.abort());
  await m.goto(url + '?sandbox=1'); await m.waitForTimeout(1500); await m.click('#goStart'); await m.waitForTimeout(400);
  await m.evaluate(() => { G.UI.close(); G.Me.mode = 'drive'; G.goHome(); const C = G.Car; C.tele = 0; for (let i = 0; i < 20; i++) C.update(0.033, { th: 0, st: 0, brake: true }, true); G.Me.exitVan(); for (let k = 0; k < 200 && G.Me.tr; k++) G.Me.trTick(0.05, { th: 0, st: 0 }); G.S.clock = 16; G.UI.close(); G.rvEnter(); });
  await m.waitForFunction(() => G.UI.modal === 'rv', null, { timeout: 8000 }).catch(() => {});
  await m.evaluate(() => { G.Sit.start(); for (let k = 0; k < 300 && G.Sit.phase; k++) G.Sit.tick(0.05); G.Cam.snap = true; });
  await m.waitForTimeout(2600);   // 开场第二条通知（触屏是「往上推左下角的摇杆出发。」）在出发后 2.6 秒弹，这时已经坐下了
  await m.waitForFunction(() => Math.abs(G.Cam.fov - G.VAN.SIT.tall.fov) < 0.005, null, { timeout: 20000 }).catch(() => {});
  const mfr = await m.evaluate((f) => eval(f)(), '(' + sitFrame + ')');
  const mhint = await m.evaluate(() => [...document.querySelectorAll('#plist .toast')].map(x => x.textContent).filter(t => /摇杆|出发|视角/.test(t)));
  await m.waitForFunction(() => G.Car.slide === 1 && G.Car.rs.slideHid === true, null, { timeout: 5000 }).catch(() => {});
  const r = await m.evaluate(() => { const bar = document.getElementById('sitbar'), vis = [...bar.querySelectorAll('button')].filter(b => b.offsetParent !== null), rb = bar.getBoundingClientRect();
    const C = G.Car, b = C.rs.bodyM, cam = G.Cam, proj = (p) => { const f = [cam.target[0] - cam.pos[0], cam.target[1] - cam.pos[1], cam.target[2] - cam.pos[2]], fl = Math.hypot(...f); f[0] /= fl; f[1] /= fl; f[2] /= fl; const u = [-f[0] * f[1], f[0] * f[0] + f[2] * f[2], -f[2] * f[1]], ul = Math.hypot(...u); u[0] /= ul; u[1] /= ul; u[2] /= ul;
      const d = [p[0] - cam.pos[0], p[1] - cam.pos[1], p[2] - cam.pos[2]], z = d[0] * f[0] + d[1] * f[1] + d[2] * f[2], y = d[0] * u[0] + d[1] * u[1] + d[2] * u[2], t = Math.tan(cam.fov / 2); return 0.5 - y / z / t / 2; };
    const door = G.M.tp(b, -1.05, 1.5, -0.3), top = G.M.tp(b, -1.05, 2.22, -0.3);
    return { n: vis.length, t: vis.map(x => x.textContent), hid: G.Car.rs.slideHid, slide: G.Car.slide, over: rb.right > innerWidth + 1 || rb.left < -1, doorY: +proj(door).toFixed(2), topY: +proj(top).toFixed(2), fov: cam.fov, on: G.Sit.on }; });
  await m.screenshot({ path: join(out, '81-sit-portrait.png') });
  await m.evaluate(() => { G.S.clock = 22; G.Car.closeSlide(); G.Sit.bar(); }); await m.waitForTimeout(1500); await m.screenshot({ path: join(out, '81-sit-portrait-night.png') });
  const n2 = await m.evaluate(() => [...document.querySelectorAll('#sitbar button')].filter(b => b.offsetParent !== null).length);
  await ctx.close();
  expect(r.on && r.n === 3 && n2 === 3 && !r.over, '手机按钮不是 3 个或溢出 ' + JSON.stringify(r) + ' 夜里 ' + n2);
  expect(r.doorY < 0.5 && r.topY < r.doorY, '门框没在上半屏 ' + JSON.stringify(r));
  expect(mfr.doorOn && mfr.tableOn && mfr.headH <= 0.22 && mfr.headA <= 0.045, '竖屏坐姿取景：门洞或小桌出画、头太大 ' + JSON.stringify(mfr));
  // #228：头的包围盒离画面左边至少 8%（原来 3%，头发和帽檐被裁掉）；拉到底的门板不画
  expect(mfr.headOn && mfr.head[0] >= 0.08 && mfr.head[1] < mfr.door[0], '竖屏坐姿取景：头贴着画面左边或挡门 ' + JSON.stringify(mfr));
  expect(r.slide === 1 && r.hid === true, '竖屏坐着时拉开的中门门板还在画 ' + JSON.stringify(r));
  expect(mhint.length === 0, '竖屏坐着时弹了开车 / 开场提示 ' + JSON.stringify(mhint));
});
// —— v0.10 打磨（#218）——
await step('v0.10 打磨：同一处接连两句气泡不叠在一起；普通标签碰到气泡就让开，气泡走了再出来（#218）', async () => {
  await ev(() => { G.UI.close && G.UI.close(); Vanilo.goto('home'); G.Cam.mode = 0; G.Cam.reset && G.Cam.reset(); G.Cam.snap = true; for (const b of G.UI.bubbles) b.el.remove(); G.UI.bubbles = []; document.getElementById('plist').innerHTML = ''; });
  let pre = null; for (const off of [0.5, -0.5, 1.2, -1.2, 2.2, -2.2, 3.1]) { await ev((o) => { G.Cam.yaw = G.Car.yaw + o; G.Cam.snap = true; }, off); await page.waitForTimeout(350);
    pre = await ev(() => { const T = G.UI.homeTag, cw = G.R.canvas.clientWidth, ch = G.R.canvas.clientHeight, x = parseFloat(T.el.style.left), y = parseFloat(T.el.style.top); return { shown: T.el.style.display !== 'none', x, y, ok: T.el.style.display !== 'none' && x > 160 && x < cw - 160 && y > 130 && y < ch - 60, txt: T.el.textContent }; }); if (pre.ok) break; }
  expect(pre && pre.ok, '对照：家位标签本来不在画面里 ' + JSON.stringify(pre));
  const r = await ev(() => { const U = G.UI, T = U.homeTag, box = (el) => { const q = el.getBoundingClientRect(); return [q.left, q.top, q.right, q.bottom]; }, hit = (a, b) => a[0] < b[2] - 1 && a[2] > b[0] + 1 && a[1] < b[3] - 1 && a[3] > b[1] + 1;
    U.sayAt(T.fn, '能捎我去镜湖吗？', 9); U.sayAt(T.fn, '我每天比太阳起得早，镜湖的光最好看', 9); U.sayAt(T.fn, '到啦，车费放你杯架上了', 9); U.update(0.001, G.env);
    const bs = U.bubbles.slice(-2).map(b => box(b.el)), o = { two: hit(bs[0], bs[1]), tag: T.el.style.display !== 'none', newLow: bs[1][3] >= bs[0][3], third: U.bubbles[U.bubbles.length - 3].el.style.display === 'none' };
    for (const b of U.bubbles) b.el.remove(); U.bubbles = []; U.update(0.001, G.env); o.tagBack = T.el.style.display !== 'none'; return o; });
  expect(!r.two && r.newLow && r.third, '两句气泡叠在一起了，新的一句没留在原位，或第三句没收起来 ' + JSON.stringify(r)); expect(!r.tag && r.tagBack, '标签没给气泡让开，或气泡走了标签没回来 ' + JSON.stringify(r));
});


// —— #200：NPC 不站桩（营地露营者各忙各的、老秦有工位日常）——
// 小工具：清场（所有车位空出来、关掉搭车 / 相遇），人站在营地西北角的空地上（不靠近任何车位），镜头摆好
const npcInit = () => {
  window.__npc = {
    clear() {
      const S = G.S, Me = G.Me; G.UI.close && G.UI.close(); G.Act = null; G.Ride.a = null; G.Ride.b = null; G.Ride.on = null; G.Ride.lift = null; G.setNav(null);
      Vanilo.goto('home'); const C = G.Car; for (let i = 0; i < 20; i++) C.update(0.033, { th: 0, st: 0, brake: true }, true); if (Me.mode === 'drive') Me.exitVan(); for (let k = 0; k < 200 && Me.tr; k++) Me.trTick(0.05, { th: 0, st: 0 });
      Me.mode = 'walk'; Me.sitAt = null; Me.x = -14; Me.z = 22; Me.vel = 0; S.equip = []; G.Routines.off = false; G.Cam.mode = 0;
      for (const b of G.UI.bubbles) b.el.remove(); G.UI.bubbles = [];
      for (const e of G.Guests.list) { e.act = null; e.rb = null; e.hold = null; e.invite = null; e.inviteCool = 0; e.invHold = 0; e.rt = null; e.rtStill = 0; e.st = 'empty'; e.g = null; e.t = 9999; }
    },
    fill(t) { for (const e of G.Guests.list) { G.Guests.arrive(e); e.st = 'parked'; e.x = e.p.x; e.z = e.p.z; e.yaw = e.p.yaw; e.pop = 1; e.t = t; e.cx = null; } },
    step(sec, dt) { dt = dt || 0.05; for (let t = 0; t < sec; t += dt) { G.S.clock += dt / G.GAME_HOUR; G.Guests.update(dt); G.Gar.tick(dt, true); } }
  };
};
await ev(npcInit);
await step('NPC 不站桩（#200）：快进 900 秒（清晨到第二天），停好车的露营者在自家车旁静止超过 60 秒的不超过 1/3；关掉日程对照', async () => {
  const r = await ev(() => {
    const N = window.__npc, S = G.S, keep = G.random, c0 = S.clock, d0 = S.day;
    const run = (off) => { N.clear(); G.Routines.off = off; G.random = G.rng(200); S.clock = 6.5; G.Guests.list.forEach((e, i) => { e.t = 0.2 + i * 3; }); const t0 = performance.now(); const m = G.Routines.measure(900); m.ms = Math.round(performance.now() - t0); return m; };
    const off = run(true), on = run(false); G.random = keep; S.clock = c0; S.day = d0;
    // 两位不同访客：在离自家车 8 m 以外的明确地点做过事 → 走回（不是被直接挪回）原车 → 开走
    const visits = new Map();
    for (const v of on.log) { const k = v.pitch + '|' + v.name; if (!visits.has(k)) visits.set(k, { name: v.name, pitch: v.pitch, far: [], home: 0, leave: 0, snapped: 0 }); const o = visits.get(k);
      if (v.k === 'did' && v.far >= 8) o.far.push(v.what + '@' + v.x + ',' + v.z); if (v.k === 'home' && v.walked && o.far.length) o.home++; if (v.k === 'snap') o.snapped++; if (v.k === 'leave' && o.home) o.leave++; }
    const good = [...visits.values()].filter(o => o.far.length && o.home && o.leave && !o.snapped);
    return { off: { max: off.maxRatio, mean: +off.meanRatio.toFixed(3), ms: off.ms }, on: { max: on.maxRatio, mean: +on.meanRatio.toFixed(3), ms: on.ms, samples: on.samples, parkedMax: on.parkedMax, arrivals: on.arrivals, leaves: on.leaves, did: on.did, snaps: on.snaps, walkedHome: on.walkedHome },
      ov: on.overlaps, ovl: on.ovl, ovOff: off.overlaps, good: good.slice(0, 4).map(o => o.name + '(' + o.pitch + ')：' + o.far.slice(0, 3).join(' / ')), names: new Set(good.map(o => o.name)).size, console: (() => { if (typeof Vanilo.busy !== 'function') return false; const sb = G.SANDBOX, b = Vanilo.busy(10); G.SANDBOX = false; const n = Vanilo.busy(10); G.SANDBOX = sb; N.clear(); return n === false && b && typeof b.maxRatio === 'number'; })() };
  });
  steps.push('  #200 静止超过 60 秒的比例：日程关 最大 ' + r.off.max.toFixed(2) + ' / 平均 ' + r.off.mean + '；日程开 最大 ' + r.on.max.toFixed(2) + ' / 平均 ' + r.on.mean + '（' + r.on.samples + ' 次采样，最多同时停 ' + r.on.parkedMax + ' 辆）');
  steps.push('  #200 900 秒里：到达 ' + r.on.arrivals + '、离开 ' + r.on.leaves + '、走回车边 ' + r.on.walkedHome + ' 次、直接挪回 ' + r.on.snaps + ' 次；做过的事 ' + JSON.stringify(r.on.did) + '；快进耗时 开 ' + r.on.ms + ' ms / 关 ' + r.off.ms + ' ms');
  steps.push('  #200 不靠近也做完一趟的访客：' + r.good.join('；'));
  steps.push('  #200 露营者站进车身（停着的、开着的、你的车）的次数：日程开 ' + r.ov + '（每 0.1 秒查一次）');
  expect(r.ov === 0, '有露营者和车重叠 ' + JSON.stringify(r.ovl));
  expect(r.on.samples > 600 && r.on.max <= 1 / 3, '日程开着时静止比例超过 1/3 ' + JSON.stringify(r.on));
  expect(r.off.mean > 0.5, '对照（日程关）量出来不像站桩，口径可能不对 ' + JSON.stringify(r.off));
  expect(r.names >= 2, '没有两位不同访客完整做完「去明确地点 → 走回原车 → 开走」 ' + JSON.stringify(r));
  expect(r.on.leaves >= 6 && r.on.arrivals >= 8, '快进里来去的车太少 ' + JSON.stringify(r.on));
  expect(r.console, '控制台 Vanilo.busy 在沙盒里应返回静止比例、正式存档里返回 false');
});
await step('NPC 不站桩（#200）：招手时停下回一句，说完接着做原来的事；离开时只结算一次', async () => {
  const r = await ev(() => {
    const N = window.__npc, S = G.S, Me = G.Me, out = {}; N.clear(); S.clock = 9; G.random = G.rng(7);
    const e = G.Guests.list.find(e => e.p.id === 'g2'); G.Guests.arrive(e); e.st = 'parked'; e.x = e.p.x; e.z = e.p.z; e.yaw = e.p.yaw; e.t = 600; e.pop = 1;
    G.Guests.update(0.05); G.Routines.force(e, 'water'); out.forced = e.rt.what;
    // 走到路肩上、离车 6 m 以外再招手
    for (let i = 0; i < 400 && !(e.rt.moving && Math.abs(e.hx + 3.3) < 0.3 && e.hz > -1); i++) N.step(0.05);
    Me.x = e.hx + 2.5; Me.z = e.hz + 1; const g0 = S.stats.greets, x0 = e.hx, z0 = e.hz; Me.wave = 0; Me.doWave(); out.greets = S.stats.greets - g0; out.greeted = e.greeted;
    N.step(1.0); out.paused = Math.hypot(e.hx - x0, e.hz - z0); out.whatMid = e.rt.what;
    Me.x = -14; Me.z = 22; N.step(4); out.resumed = Math.hypot(e.hx - x0, e.hz - z0); out.whatAfter = e.rt.what;
    // 到点：走回车边、开走，收据 / 罐子只记一次
    // #216：收据只留最近 24 张（game.js），冒烟跑到这里早已满了；新收据插到最前、挤掉最老的一张，被挤掉的若恰好同名，按名字前后相减会得 0。先清空再数
    S.receipts.length = 0;
    S.pending = 0; const name = e.g.name, rec0 = S.receipts.filter(x => x.name === name).length, pend0 = S.pending, love0 = S.love, fee = G.Guests.fee(e);
    e.t = 1; let t = 0; for (; t < 120 && e.st === 'parked'; t += 0.05) N.step(0.05); out.leftAfter = +t.toFixed(1); out.st = e.st;
    N.step(20); out.receipts = S.receipts.filter(x => x.name === name).length - rec0; out.pending = S.pending - pend0; out.fee = fee; out.greetedReceipt = (S.receipts.find(x => x.name === name) || {}).greeted;
    out.leaveLog = G.Routines.LOG.filter(v => v.k === 'leave' && v.name === name).slice(-1)[0];
    return out;
  });
  expect(r.forced === 'water' && r.greets === 1 && r.greeted, '招手没算上 ' + JSON.stringify(r));
  expect(r.paused < 0.25 && r.whatMid === 'water', '招手后没有停下回一句 ' + JSON.stringify(r));
  expect(r.resumed > 2 && r.whatAfter === 'water', '说完没有接着去打水 ' + JSON.stringify(r));
  expect(r.st !== 'parked' && r.receipts === 1 && r.pending === r.fee && r.greetedReceipt === true, '离开时结算不是恰好一次 ' + JSON.stringify(r));
  expect(r.leaveLog && !r.leaveLog.snapped, '不是自己走回车边再开走的 ' + JSON.stringify(r));
});
await step('NPC 不站桩（#200）：老秦在柜台 → 工具墙取扳手 → 举升机旁检查 → 工具墙归位之间循环；交谈等手上这下做完；加油照常', async () => {
  const r = await ev(() => {
    const N = window.__npc, Gar = G.Gar, S = G.S, Me = G.Me, out = {}; N.clear(); Me.mode = 'drive'; G.Car.place(0, -14, 0); S.clock = 7.9;
    const seq = [], spots = []; let last = '';
    for (let t = 0; t < 160; t += 0.05) { S.clock += 0.05 / G.GAME_HOUR; Gar.tick(0.05, true); const k = G.Routines.qinStep(); if (k !== last) { last = k; if (!/walk|roll|closed|work/.test(k)) { seq.push(k); const m = Gar.mechPos(), l = Gar.toLocal(m[0], m[1]); spots.push([+l[0].toFixed(1), +l[1].toFixed(1)]); } } }
    out.seq = seq.join('>'); out.kinds = [...new Set(seq)].sort().join(); let far = 0; for (const a of spots) for (const b of spots) far = Math.max(far, Math.hypot(a[0] - b[0], a[1] - b[1])); out.spread = +far.toFixed(1);
    // 走到举升机那一步旁边按 E：先说「稍等」，手上这下做完才打开面板
    for (let t = 0; t < 120 && G.Routines.qinStep() !== 'lift'; t += 0.05) { S.clock += 0.05 / G.GAME_HOUR; Gar.tick(0.05, true); }
    Gar.tick(0.05, true); const m = Gar.mechPos(); Me.mode = 'walk'; Me.sitAt = null; Me.x = m[0] + 1.6; Me.z = m[1]; const list = [], cand = []; Gar.prompts(list, cand); const p = cand.find(c => /老秦/.test(c[1].t));
    out.prompt = !!p; S.fuel = 20;   // 先缺油再开面板：油满时按钮是灰的（v0.12.2 起 99.5% 以上也算满）
    if (p) p[1].fn(); out.modal0 = G.UI.modal; let t2 = 0; for (; t2 < 5 && !G.UI.modal; t2 += 0.05) Gar.tick(0.05, true); out.wait = +t2.toFixed(2); out.modal = G.UI.modal;
    const g0 = S.gold; const fb = document.getElementById('garFuel'); out.fuelBtn = !!fb; if (fb) fb.click(); out.fuel = Math.round(S.fuel); out.paid = g0 - S.gold; G.UI.close(); S.fuel = 100;
    out.after = G.Routines.qinStep();
    return out;
  });
  steps.push('  #200 老秦 160 秒：' + r.seq + '（相距最远 ' + r.spread + ' m）');
  expect(['back', 'counter', 'lift', 'take'].every(k => r.kinds.includes(k)) && r.spread > 8, '老秦没有在至少 3 个可辨识的步骤、2 个工位之间循环 ' + JSON.stringify(r));
  expect(r.prompt && !r.modal0 && r.modal && r.wait > 0.3 && r.wait < 2.5, '交谈没有等手上这下做完再回应 ' + JSON.stringify(r));
  expect(r.fuelBtn && r.fuel === 100 && r.paid > 0, '找老秦加油不对 ' + JSON.stringify(r));
  await ev(() => { const Gar = G.Gar, S = G.S, Me = G.Me; S.clock = 9.2; for (const b of G.UI.bubbles) b.el.remove(); G.UI.bubbles = [];
    for (let t = 0; t < 120 && G.Routines.qinStep() !== 'lift'; t += 0.05) { S.clock += 0.05 / G.GAME_HOUR; Gar.tick(0.05, true); } for (let t = 0; t < 2.5; t += 0.05) Gar.tick(0.05, true);
    // 第一人称（不画你自己），站在车头前、老秦的斜前方约 3.4 m，看得到脸（v0.11 打磨 #228：原来站在他身后，截图里只有后脑勺）
    const m = Gar.mechPos(), l = Gar.toLocal(m[0], m[1]), p = Gar.toWorld(l[0] < 0 ? l[0] - 1.2 : l[0] + 1.2, l[1] + 3.2); Me.mode = 'walk'; Me.x = p[0]; Me.z = p[1]; Me.y = Me.groundY(Me.x, Me.z); Me.yaw = Math.atan2(m[0] - Me.x, m[1] - Me.z);
    G.Cam.mode = 1; G.Cam.look = 0; G.Cam.lookP = -0.12; G.Cam.snap = true; G.UI.hudT = 0; });
  const qp = await ev(() => G.Routines.qinStep() === 'lift' ? G.Routines.qinPose(0) : null);
  expect(!qp || (qp.headPitch > -0.4 && Math.abs(qp.headYaw) >= 0.4 && Math.max(qp.handL[1], qp.handR[1]) > 1.3 && Math.min(qp.handL[1], qp.handR[1]) < 0.9 && (qp.headYaw < 0 ? qp.handR[1] : qp.handL[1]) < 0.9), '老秦检查车底时靠门口的那只手还举在脸前，或头仰得太狠（#228） ' + JSON.stringify(qp));
  await page.waitForTimeout(700); await shot('83-qin-lift'); await ev(() => { G.Cam.mode = 0; G.Cam.snap = true; });
});
await step('NPC 不站桩（#200）：截图——上午的营地（电脑 / 手机竖屏）、镜湖边钓鱼；帧时对照', async () => {
  // 西边一排车位：g2 折叠椅喝咖啡、g1 晾衣服、g3 拎着桶打水回来；镜头站在营地主路上朝西看
  const setup = (mobile) => ev((mobile) => {
    const N = window.__npc, S = G.S, Me = G.Me; N.clear(); G.random = G.rng(31); S.clock = 9.3; N.fill(900);
    G.Guests.update(0.05); const L = G.Guests.list, by = (id) => L.find(e => e.p.id === id), kinds = { g1: 'laundry', g2: 'chair', love: 'wash' };
    const g3 = by('g3'); G.Routines.force(g3, 'water'); for (let t = 0; t < 90 && !((q => q && ((q.carry === 'bucket' && g3.hx < -6) || q.what === 'pour'))(g3.rt.q[g3.rt.i])); t += 0.1) { const q = g3.rt.q[g3.rt.i]; if (q && q.carry === 'bucket' && !g3.__f) { g3.__f = 1; for (const e of L) if (kinds[e.p.id]) G.Routines.force(e, kinds[e.p.id]); } N.step(0.1); } delete g3.__f; N.step(0.3);   // 拎着桶往回走时才给其他三位排上椅子 / 晾衣 / 洗漱，拍照时正在做
    for (const b of G.UI.bubbles) b.el.remove(); G.UI.bubbles = [];
    Me.mode = 'walk'; Me.x = 0.5; Me.z = mobile ? 4 : 1.5; Me.y = Me.groundY(Me.x, Me.z); Me.yaw = -Math.PI / 2;
    G.Cam.mode = 0; G.Cam.dist = mobile ? 16 : 12; G.Cam.pitch = 0.42; G.Cam.off = 0; G.Cam.yaw = -Math.PI / 2 + (mobile ? 0 : 0.12); G.Cam.snap = true; G.UI.hudT = 0;
    return G.Guests.list.map(e => e.p.id + ':' + (G.Routines.state(e) || {}).what + '/' + (G.Routines.state(e) || {}).pose + '@' + e.hx.toFixed(0) + ',' + e.hz.toFixed(0)).join(' ');
  }, mobile);
  const s1 = await setup(false); await page.waitForTimeout(800); await shot('80-npc-busy-camp');
  steps.push('  #200 截图时：' + s1);
  // 帧时：同一个画面，日程开 / 关各量 60 帧（软件渲染，只看相对变化）
  const frames = () => ev(() => new Promise(res => { const ts = []; const f = (t) => { ts.push(t); if (ts.length < 61) requestAnimationFrame(f); else { const d = ts.slice(1).map((v, i) => v - ts[i]).sort((a, b) => a - b); res({ mean: d.reduce((a, b) => a + b, 0) / d.length, p50: d[d.length >> 1] }); } }; requestAnimationFrame(f); }));
  const onF = await frames(); await ev(() => { G.Routines.off = true; }); const offF = await frames(); await ev(() => { G.Routines.off = false; });
  const cpu = await ev(() => { const L = G.Guests.list, t0 = performance.now(); for (let i = 0; i < 600; i++) G.Guests.update(1 / 60); const a = performance.now() - t0; G.Routines.off = true; const t1 = performance.now(); for (let i = 0; i < 600; i++) G.Guests.update(1 / 60); const b = performance.now() - t1; G.Routines.off = false; return { on: a / 600, off: b / 600 }; });
  steps.push('  #200 帧时（软件渲染，60 帧）：日程开 平均 ' + onF.mean.toFixed(1) + ' ms / 中位 ' + onF.p50.toFixed(1) + ' ms；日程关 平均 ' + offF.mean.toFixed(1) + ' ms / 中位 ' + offF.p50.toFixed(1) + ' ms；Guests.update 每帧 开 ' + cpu.on.toFixed(3) + ' ms / 关 ' + cpu.off.toFixed(3) + ' ms');
  expect(cpu.on < 1.5, '露营者日程每帧更新太慢 ' + JSON.stringify(cpu));
  await page.setViewportSize({ width: 390, height: 844 }); await setup(true); await page.waitForTimeout(900); await shot('81-npc-busy-camp-mobile');
  // v0.11 打磨（#228）：手机上「招手」只留一个键（常驻的那个），情境提示和大按钮不再重复
  const wv = await ev(() => { const P = G.UI.prompts || [], vis = (el) => el.offsetParent !== null && getComputedStyle(el).display !== 'none'; return { n: [...document.querySelectorAll('#tbtns button, #prompt .pr')].filter(el => vis(el) && /^F?招手$/.test(el.textContent.trim())).length, wave: P.some(p => p.tf), tE: document.getElementById('tE').textContent.trim(), tEvis: getComputedStyle(document.getElementById('tE')).visibility !== 'hidden' && document.getElementById('tE').offsetParent !== null, touch: getComputedStyle(document.getElementById('touch')).display }; });
  await page.setViewportSize({ width: 1280, height: 800 });
  expect(wv.touch !== 'none' && wv.n === 1, '手机竖屏「招手」键不是正好一个 ' + JSON.stringify(wv));
  expect(!wv.tEvis || (wv.tE !== '' && wv.tE !== 'E'), '手机竖屏橙色大按钮露着，却没写要做的事 ' + JSON.stringify(wv));
  // 镜湖边钓鱼
  const f = await ev(() => { const N = window.__npc, S = G.S, Me = G.Me; N.clear(); S.clock = 11; const e = G.Guests.list.find(e => e.p.id === 'g1'); G.Guests.arrive(e); e.st = 'parked'; e.x = e.p.x; e.z = e.p.z; e.yaw = e.p.yaw; e.t = 3000; G.Guests.update(0.05);
    const ok = G.Routines.force(e, 'fish'); let t = 0; for (; t < 400 && !(e.rt.q[e.rt.i] && e.rt.q[e.rt.i].pose === 'fish'); t += 0.1) N.step(0.1); N.step(3);
    const W = G.W, wet = W.surface(e.hx, e.hz).type === 'water', yaw = e.hyaw; Me.mode = 'walk'; Me.x = e.hx - Math.sin(yaw) * 3 + Math.cos(yaw) * 2.5; Me.z = e.hz - Math.cos(yaw) * 3 - Math.sin(yaw) * 2.5;
    G.Cam.mode = 0; G.Cam.dist = 11; G.Cam.pitch = 0.3; G.Cam.yaw = Math.atan2(e.hx - Me.x, e.hz - Me.z) + 0.3; G.Cam.snap = true; return { ok, t: +t.toFixed(1), wet, lake: e.rt.lake, what: e.rt.what, x: +e.hx.toFixed(1), z: +e.hz.toFixed(1) }; });
  steps.push('  #200 钓鱼：' + JSON.stringify(f));
  expect(f.ok && f.lake && !f.wet && f.what === 'fish' && f.t < 400, '没走到镜湖岸边钓鱼，或站进了水里 ' + JSON.stringify(f));
  await page.waitForTimeout(800); await shot('82-npc-fishing-lake');
  await ev(() => { window.__npc.clear(); G.Me.x = G.W.pitches[0].x - 3; G.Me.z = G.W.pitches[0].z; });
});
// —— #162 第 0 步：营地里的三只小动物（猫、狗、松鼠）——
const LOOK_DOWN = -0.35, LOOK_UP = -0.22;   // 第一人称截图的低头 / 抬头（G.Cam.lookP）
// 小工具：清场（同 #200 的 __npc.clear：车位空出来、来访车不来），动物从固定种子重新开始；按步推进；取某种动物的 E；摆好自己
await ev(() => {
  window.__pet = {
    clear(clock) { window.__npc.clear(); G.S.clock = clock; G.Pets.reset(162); G.Pets.off = false; },
    step(sec, dt) { dt = dt || 0.05; const Me = G.Me; for (let t = 0; t < sec; t += dt) { G.S.clock += dt / G.GAME_HOUR; G.Guests.update(dt); G.Pets.tick(dt); Me.update(dt, { th: 0, st: 0 }); } },
    prompt(kind) { if (G.Me.mode !== 'walk') return null; const c = []; G.Pets.prompts(c); const p = c.find(x => x[1].pet === kind); return p ? p[1] : null; },
    me(x, z, yaw) { const Me = G.Me; Me.mode = 'walk'; Me.sitAt = null; Me.emo = null; Me.x = x; Me.z = z; Me.y = Me.groundY(x, z); if (yaw != null) Me.yaw = yaw; Me.vel = 0; Me.sp = 0; },
    // 截图机位：第一人称（站着的你看过去），小动物在画面中间；lookP 抬头 / 低头
    eye(x, z, lookP) { const Me = G.Me; Me.yaw = Math.atan2(x - Me.x, z - Me.z); G.Cam.mode = 1; G.Cam.look = 0; G.Cam.lookP = lookP; G.Cam.snap = true; G.UI.hudT = 0; for (const b of G.UI.bubbles) b.el.remove(); G.UI.bubbles = []; },
    pets: (a) => G.S.diary.filter(n => n.k === 'pet' && (!a || n.p.a === a)).length
  };
});
await step('小动物：露营者正邀请你、你没面对着狗时，邀请排在「扔根树枝」前面；转向狗就先扔树枝；没有邀请时照旧（#241）', async () => {
  const r = await ev(() => { const T = window.__pet, P = G.Pets, Me = G.Me; T.clear(10); P.place('dog', -3.8, 4, 'lie');
    const top = (yaw, inv) => { T.me(-5.4, 4.5, yaw); const c = inv ? [[3.4, { k: 'E', t: 'inv', inv: {} }]] : []; P.prompts(c); c.sort((a, b) => a[0] - b[0]); return { n: c.length, top: c[0] ? (c[0][1].inv ? 'inv' : c[0][1].pet) : null }; };
    const to = Math.atan2(1.6, -0.5); return { away: top(to + Math.PI, 1), face: top(to, 1), alone: top(to + Math.PI, 0) }; });
  expect(r.away.n === 2 && r.away.top === 'inv' && r.face.top === 'dog' && r.alone.top === 'dog', '狗和邀请的先后不对 ' + JSON.stringify(r));
});
await step('小动物（#162）：快进 600 秒（清晨到第二天中午，来访车照常来去）：三只都在动，没有一只站进车身、被开着的车碰到；夜里松鼠不出现', async () => {
  const r = await ev(() => {
    const N = window.__npc, S = G.S, keep = G.random, c0 = S.clock, d0 = S.day;
    N.clear(); G.random = G.rng(162); S.clock = 6.5; G.Guests.list.forEach((e, i) => { e.t = 0.2 + i * 3; }); G.Pets.reset(162);
    const t0 = performance.now(), m = G.Pets.measure(600); m.ms = Math.round(performance.now() - t0);
    // 天黑以后：猫、狗在火塘边，松鼠回树上不出现
    window.__pet.clear(21); for (let t = 0; t < 60; t += 0.05) { S.clock += 0.05 / G.GAME_HOUR; G.Guests.update(0.05); G.Pets.tick(0.05); }
    const F = G.W.FIRE, st = (id) => G.Pets.state(id), night = { cat: +Math.hypot(st('cat').x - F.x, st('cat').z - F.z).toFixed(1), dog: +Math.hypot(st('dog').x - F.x, st('dog').z - F.z).toFixed(1), sq: st('squirrel').hide };
    G.random = keep; S.clock = c0; S.day = d0; N.clear(); return { m, night };
  });
  const m = r.m;
  steps.push('  #162 600 秒里走过的路（m）：' + JSON.stringify(m.moved) + '；状态帧数：' + JSON.stringify(m.states) + '；松鼠藏起来的帧 ' + (m.hidden.squirrel || 0) + '；兜底挪开 ' + JSON.stringify(m.snaps) + '；快进耗时 ' + m.ms + ' ms');
  steps.push('  #162 站进车身 ' + m.overlaps + ' 次、被开着的车碰到 ' + m.hits + ' 次（每 0.1 秒查一次）；21 点后一分钟：猫离火塘 ' + r.night.cat + ' m、狗 ' + r.night.dog + ' m、松鼠藏起来 ' + r.night.sq);
  expect(m.overlaps === 0 && m.hits === 0, '有动物站进车身或被车碰到 ' + JSON.stringify(m.ovl));
  for (const id of ['cat', 'dog', 'squirrel']) expect(m.moved[id] > 30, id + ' 600 秒里几乎没动 ' + JSON.stringify(m.moved));
  expect((m.hidden.squirrel || 0) > 100 && m.states.squirrel.hop > 100, '松鼠白天没在地上跳，或者夜里没藏起来 ' + JSON.stringify(m.states.squirrel));
  expect(r.night.cat < 7 && r.night.dog < 7 && r.night.sq === true, '天黑后猫、狗没去火塘边，或松鼠还在外面 ' + JSON.stringify(r.night));
});
await step('小动物（#162）：车以最高速 20 m/s 正面开过去（三种动物 × 路中间和偏一点 × 白天 / 夜里 × 直道 / 弯道），车身和动物最近距离始终大于 0.5 m，接触 0 次；喇叭一响 25 m 内立刻跑', async () => {
  const r = await ev(() => {
    window.__pet.clear(10); const P = G.Pets, C = G.Car, Me = G.Me, keep = { x: C.x, z: C.z, yaw: C.yaw }, runs = [];
    for (const id of ['dog', 'cat', 'squirrel']) for (const off of [0, 0.6, -0.6, 1.5]) for (const clock of [10, 22]) for (const curve of [0, 1]) runs.push({ id, off, clock, curve });
    let worst = 1e9, contacts = 0, fled = 0, snaps = 0; const near = [];
    for (const r of runs) {
      P.reset(7); G.S.clock = r.clock; Me.mode = 'drive'; const a = P.place(r.id, r.off, -8);
      C.x = 0; C.z = -45; C.yaw = 0; C.v = 20; let md = 1e9;
      for (let t = 0; t < 3.5; t += 1 / 60) {
        if (r.curve) C.yaw += 0.12 / 60 * Math.sin(t * 2);
        C.x += Math.sin(C.yaw) * C.v / 60; C.z += Math.cos(C.yaw) * C.v / 60; P.tick(1 / 60);
        if (a.hide || a.h > 0.5) continue;
        const dx = a.x - C.x, dz = a.z - C.z, c = Math.cos(C.yaw), s = Math.sin(C.yaw), lx = dx * c - dz * s, lz = dx * s + dz * c, d = Math.hypot(Math.max(0, Math.abs(lx) - 1), Math.max(0, Math.abs(lz) - 2.7));
        md = Math.min(md, d); if (d === 0) contacts++;
      }
      worst = Math.min(worst, md); snaps += a.snaps; if (a.carFlee) fled++; if (md < 1.5) near.push([r.id, r.off, r.clock, r.curve, +md.toFixed(2)].join(' '));
    }
    // 喇叭：车停在狗 12 m 外按一声
    P.reset(7); G.S.clock = 10; const d = P.place('dog', 4.2, 0, 'lie'); C.x = 0; C.z = -12; C.yaw = 0; C.v = 0; C.hornT = 0; C.horn(); const horn = { st: d.st, horned: d.horned || 0 };
    for (let t = 0; t < 1; t += 1 / 60) P.tick(1 / 60); horn.moved = +Math.hypot(d.x - 4.2, d.z).toFixed(1);
    C.x = keep.x; C.z = keep.z; C.yaw = keep.yaw; C.v = 0; Me.mode = 'walk'; window.__npc.clear();
    return { runs: runs.length, worst: +worst.toFixed(2), contacts, fled, snaps, near, horn };
  });
  steps.push('  #162 正面开过去 ' + r.runs + ' 次：最近距离 ' + r.worst + ' m、接触 ' + r.contacts + ' 次、提前跑开 ' + r.fled + ' 次、靠兜底挪开 ' + r.snaps + ' 次；1.5 m 内擦过：' + (r.near.join('；') || '无') + '；喇叭：' + JSON.stringify(r.horn));
  expect(r.contacts === 0 && r.worst > 0.5, '车和动物太近或接触 ' + JSON.stringify(r));
  expect(r.fled === r.runs, '有动物没提前跑开 ' + JSON.stringify(r));
  expect(r.horn.st === 'flee' && r.horn.horned === 1 && r.horn.moved > 1.5, '喇叭响了狗没跑 ' + JSON.stringify(r.horn));
});
await step('小动物（#162）：走近营地猫按 E「摸摸它」：蹲下、3 秒内打呼噜，路书多一行、同一天第二次不再写；跑着冲过去会把它吓跑；金币不变', async () => {
  const r = await ev(() => {
    const T = window.__pet, P = G.Pets, S = G.S; T.clear(10); const gold = S.gold, c = P.place('cat', 14.5, 3.6, 'lie'); T.me(13.4, 3.0, Math.atan2(1.1, 0.6));
    const p = T.prompt('cat'), n0 = T.pets('cat'), s0 = G.Away.sent.length; if (!p) return { p: null };
    p.fn(); const crouch = G.Me.emo && G.Me.emo.k; let purr = -1;
    for (let t = 0; t < 3; t += 0.05) { T.step(0.05); if (purr < 0 && G.UI.bubbles.some(b => /呼噜/.test(b.el.textContent))) purr = +t.toFixed(2); }
    T.step(0.5); const after = c.st, n1 = T.pets('cat'), text = G.noteText(S.diary.filter(n => n.k === 'pet').pop());
    P.place('cat', 14.5, 3.6, 'lie'); T.me(13.4, 3.0); T.prompt('cat').fn(); T.step(3.5); const n2 = T.pets('cat');
    // 跑着冲过去
    P.place('cat', 14.5, 3.6, 'lie'); T.me(10.5, 3.6, Math.PI / 2); let scared = false;   // 你按着 Shift 朝它跑（5.5 m/s）
    for (let t = 0; t < 1.5 && !scared; t += 0.05) { const Me = G.Me; Me.x += 5.5 * 0.05; Me.sp = 5.5; Me.running = 1; P.tick(0.05); scared = c.st === 'flee'; }
    return { p: p.t, crouch, purr, after, n: [n0, n1, n2], text, sent: G.Away.sent.slice(s0), gold: S.gold - gold, scared };
  });
  steps.push('  #162 摸猫：' + JSON.stringify(r));
  expect(r.p === '摸摸它' && r.crouch === 'pet', '没有「摸摸它」或没蹲下 ' + JSON.stringify(r));
  expect(r.purr >= 0 && r.purr < 3, '3 秒内没有呼噜气泡 ' + JSON.stringify(r));
  expect(r.n[1] === r.n[0] + 1 && r.n[2] === r.n[1] && /营地猫/.test(r.text), '路书没写一行，或同一天又写了 ' + JSON.stringify(r));
  expect(r.sent.includes('vl_pet_cat') && r.gold === 0 && r.after !== 'pet', '统计、金币或 3 秒后没走开 ' + JSON.stringify(r));
  expect(r.scared, '跑着冲过去猫没被吓跑');
});
await step('小动物（#162）：狗跟着你走一小段（不超过 20 m、不出营地）；按 E 扔树枝，树枝落在 6～8 m，狗叼回到你 2 m 以内；连扔 3 次后趴下喘气（截图：狗叼树枝）', async () => {
  const r = await ev(() => {
    const T = window.__pet, P = G.Pets, S = G.S, Me = G.Me; T.clear(10); const gold = S.gold;
    // 跟一小段：你沿西侧路肩往北走 30 m
    const g = P.place('dog', -3.8, -12, 'sniff'); g.cool = 0; T.me(-5.2, -14, 0); let fol = false, folMax = 0, x0 = Me.x, z0 = Me.z;
    for (let t = 0; t < 16; t += 0.05) { Me.z += 1.6 * 0.05; Me.sp = 1.6; Me.yaw = 0; P.tick(0.05); if (g.st === 'follow') { fol = true; folMax = Math.max(folMax, g.fd); } }
    const follow = { fol, walked: +Math.hypot(Me.x - x0, Me.z - z0).toFixed(1), fd: +folMax.toFixed(1), after: g.st, gap: +Math.hypot(Me.x - g.x, Me.z - g.z).toFixed(1) };
    // 扔树枝
    P.place('dog', -3.8, 4, 'sniff'); T.me(-5.4, 4.5, 0.15); const res = [], n0 = T.pets('dog');
    for (let i = 0; i < 3; i++) {
      const p = T.prompt('dog'); if (!p) { res.push('没有提示 ' + g.st); break; }
      const yaw0 = Me.yaw; p.fn(); const L = P.A.stick ? [P.A.stick.tx, P.A.stick.tz] : null, land = L ? +Math.hypot(L[0] - Me.x, L[1] - Me.z).toFixed(1) : -1, dyaw = +Math.abs(Math.atan2(Math.sin(Me.yaw - yaw0), Math.cos(Me.yaw - yaw0))).toFixed(2);
      let t = 0, far = 0; for (; t < 25 && g.st === 'fetch'; t += 0.05) { T.step(0.05); far = Math.max(far, Math.hypot(g.x - Me.x, g.z - Me.z)); }
      res.push({ land, dyaw, t: +t.toFixed(1), far: +far.toFixed(1), back: +Math.hypot(g.x - Me.x, g.z - Me.z).toFixed(2), st: g.st });
      if (i < 2) T.step(7);
    }
    const tired = T.prompt('dog');
    return { follow, res, tired: tired && tired.t, st: g.st, n: T.pets('dog') - n0, text: G.noteText(S.diary.filter(n => n.k === 'pet').pop()), gold: S.gold - gold };
  });
  steps.push('  #162 跟着走：' + JSON.stringify(r.follow) + '；扔树枝：' + JSON.stringify(r.res) + '；之后：' + r.st + ' / ' + r.tired + '；路书 +' + r.n);
  expect(r.follow.fol && r.follow.fd <= 21.5 && r.follow.after !== 'follow', '狗没跟上来，或跟了超过 20 m ' + JSON.stringify(r.follow));
  expect(r.res.length === 3 && r.res.every(x => x.land >= 5.9 && x.land <= 8.1 && x.back < 2 && x.far > 4), '有一次树枝没扔到 6～8 m，或狗没叼回到 2 m 内 ' + JSON.stringify(r.res));
  expect(r.res.every(x => x.dyaw <= 1.61), '扔树枝时人被转了超过 1.6 rad（找落点的方向没按扔之前的朝向算）' + JSON.stringify(r.res));
  expect(r.st === 'tired' && /累了/.test(r.tired || ''), '连扔 3 次后没趴下喘气 ' + JSON.stringify(r));
  expect(r.n === 1 && /营地狗/.test(r.text) && r.gold === 0, '路书没写一行（或写了多行）、金币变了 ' + JSON.stringify(r));
  // 截图：狗叼着树枝往回跑
  await ev((LOOK_DOWN) => { const T = window.__pet, P = G.Pets, Me = G.Me; T.clear(10); const g = P.place('dog', -3.8, 4, 'sniff'); T.me(-5.2, 2.2, 0.1); T.prompt('dog').fn();
    for (let t = 0; t < 20 && !(g.st === 'fetch' && g.ph === 'back' && Math.hypot(g.x - Me.x, g.z - Me.z) < 4); t += 0.05) T.step(0.05); T.eye(g.x, g.z, LOOK_DOWN); }, LOOK_DOWN);
  await page.waitForTimeout(250); await shot('84-pet-dog-stick'); await ev(() => { G.Cam.mode = 0; });
  // 狗叼着树枝往回跑时按喇叭：狗跑开，树枝掉在地上（不留在嘴里），过一会儿照常消失（Codex #234）
  const hs = await ev(() => { const T = window.__pet, P = G.Pets, Me = G.Me, g = P.A.dog, before = { st: g.st, ph: g.ph, stick: P.A.stick && P.A.stick.ph };
    P.horn(Me.x, Me.z); const after = { st: g.st, stick: P.A.stick && P.A.stick.ph }; T.step(12);
    return { before, after, later: P.A.stick ? P.A.stick.ph : null, dog: g.st }; });
  steps.push('  #162 叼树枝时按喇叭：' + JSON.stringify(hs));
  expect(hs.before.stick !== 'mouth' || ((hs.after.st !== 'flee' || hs.after.stick !== 'mouth') && hs.later !== 'mouth' && hs.dog !== 'fetch'), '狗叼着树枝时按喇叭，树枝还留在嘴里 ' + JSON.stringify(hs));
});
await step('小动物（#162）：白天走近松鼠，2 秒内窜上树，过几秒探头；捡松果、在松林边放下、退开，松鼠下来叼走带上树，路书一行；夜里松鼠不出现（截图：松鼠在树上探头）', async () => {
  const r = await ev(() => {
    const T = window.__pet, P = G.Pets, S = G.S, Me = G.Me; T.clear(10); const sq = P.sq(), g0 = sq.ground[0], s = P.place('squirrel', g0[0], g0[1], 'nibble');
    T.me(s.x + 3, s.z - 2.5); let up = -1; for (let t = 0; t < 2; t += 0.05) { T.step(0.05); if (up < 0 && s.st === 'up') up = +t.toFixed(2); }
    const tr = s.tree; T.me(tr.x + (Me.x > tr.x ? 4 : -4), tr.z); T.step(3.5); const peek = +(s.peek || 0).toFixed(2);   // 站在树下 4 m：它不下来
    // 松果
    const cn = sq.cones[0]; T.me(cn.x + 0.6, cn.z); const pick = T.prompt('cone'); if (!pick) return { up, peek, err: '没有捡松果的提示' }; pick.fn();
    const drop = T.prompt('squirrel'); if (!drop) return { up, peek, err: '拿着松果在松林边没有「放一颗松果」' }; drop.fn();
    const n0 = T.pets('squirrel'); T.me(Me.x + 6, Me.z + 3); let took = -1; for (let t = 0; t < 30; t += 0.05) { T.step(0.05); if (took < 0 && !sq.drop && s.st === 'up') took = +t.toFixed(1); }
    const n1 = T.pets('squirrel'), text = G.noteText(S.diary.filter(n => n.k === 'pet').pop());
    S.clock = 22; T.step(8); const night = { hide: s.hide, st: s.st };
    return { up, peek, pick: pick.t, drop: drop.t, took, n: n1 - n0, text, night, sent: G.Away.sent.filter(e => e === 'vl_pet_squirrel').length, trees: sq.trees.map(t => (t.pine ? '松' : '阔') + '@' + t.x.toFixed(0) + ',' + t.z.toFixed(0)) };
  });
  steps.push('  #162 松鼠：' + JSON.stringify(r));
  expect(r.up >= 0 && r.up < 2, '走近后 2 秒内没上树 ' + JSON.stringify(r));
  expect(r.peek > 0.5, '上树几秒后没探头 ' + JSON.stringify(r));
  expect(r.pick === '捡起一颗松果' && r.drop === '放一颗松果' && r.took >= 0 && r.n === 1 && /松鼠/.test(r.text) && r.sent >= 1, '松果没被叼走或路书没写 ' + JSON.stringify(r));
  expect(r.night.hide === true, '夜里松鼠还在外面 ' + JSON.stringify(r.night));
  // 截图：松鼠在树上探头（站在 6 m 外，它不下来）
  await ev((LOOK_UP) => { const T = window.__pet, P = G.Pets, Me = G.Me; T.clear(10.5); const sq = P.sq(), t0 = sq.trees[0], s = P.place('squirrel', sq.ground[0][0], sq.ground[0][1], 'nibble');
    T.me(s.x + 2.5, s.z - 2.5); for (let t = 0; t < 6; t += 0.05) T.step(0.05); const tr = s.tree || t0, a = Math.atan2(s.x - tr.x, s.z - tr.z);
    T.me(tr.x + Math.sin(a) * 2.3, tr.z + Math.cos(a) * 2.3); T.eye(tr.x, tr.z, LOOK_UP); }, LOOK_UP);
  await page.waitForTimeout(450); await shot('85-pet-squirrel-tree'); await ev(() => { G.Cam.mode = 0; });
});
await step('小动物动作（#162，用户 2026-12-12）：狗追树枝、猫被喇叭吓跑、松鼠在地上跳、狗闲逛——每帧速度变化不超过加 / 减速度上限，转向不超过角速度上限（跑得快时按侧向加速度收紧），步态相位按走过的距离推进；闲逛和松鼠跳的路上会停下来看一看（截图：狗奔跑、猫跑开）', async () => {
  const r = await ev(() => {
    const T = window.__pet, P = G.Pets, TAU = Math.PI * 2;
    // 逐帧盯一只动物：accK / brkK / turnK / latK 是「这一帧的变化 ÷ 允许的上限」，应当都不超过 1
    const watch = (a, sec, dt, until) => { const g = P.GAIT[a.id], m = { n: 0, vmax: 0, accK: 0, brkK: 0, turnK: 0, latK: 0, phErr: 0, odoErr: 0, skip: 0, dist: 0, cyc: 0, t4: -1, bank: 0, snaps: 0 };
      let v = a.v, yaw = a.yaw, x = a.x, z = a.z, ph = a.walkT, odo = a.odo, sn = a.snaps;
      for (let t = 0; t < sec; t += dt) { T.step(dt, dt); m.n++;
        const dv = a.v - v, dy = Math.abs(G.angDiff(yaw, a.yaw)), disp = Math.hypot(a.x - x, a.z - z), dph = a.walkT - ph, dodo = a.odo - odo, snap = a.snaps !== sn;
        m.accK = Math.max(m.accK, dv / (g.rush * dt)); m.brkK = Math.max(m.brkK, -dv / (g.brake * dt)); m.turnK = Math.max(m.turnK, dy / (g.pivot * dt));
        if (a.v > 1.5) m.latK = Math.max(m.latK, dy * a.v / (g.lat * P.RUSH_LAT * dt));
        m.phErr = Math.max(m.phErr, Math.abs(dph - TAU * dodo / P.stride(a.id, a.v)));
        if (snap) m.snaps++; else if (dodo > 0) m.odoErr = Math.max(m.odoErr, Math.abs(dodo - disp)); else if (disp > 1e-6) m.skip++;
        m.dist += dodo; m.cyc += dph / TAU; m.vmax = Math.max(m.vmax, a.v); m.bank = Math.max(m.bank, Math.abs(a.bank)); if (m.t4 < 0 && a.v >= 4) m.t4 = +t.toFixed(2);
        v = a.v; yaw = a.yaw; x = a.x; z = a.z; ph = a.walkT; odo = a.odo; sn = a.snaps; if (until && until()) break; }
      for (const k of ['vmax', 'accK', 'brkK', 'turnK', 'latK', 'dist', 'cyc', 'bank']) m[k] = +m[k].toFixed(3); m.phErr = +m.phErr.toFixed(6); m.odoErr = +m.odoErr.toFixed(6); m.pauses = a.pauses; m.st = a.st; return m; };
    const out = {};
    // 狗追树枝再叼回来
    T.clear(10); const g = P.place('dog', -3.8, 4, 'sniff'); T.me(-5.4, 4.5, 0.15); const pr = T.prompt('dog'); if (!pr) return { err: '没有扔树枝的提示' }; pr.fn();
    out.fetch = watch(g, 25, 1 / 60, () => g.st !== 'fetch');
    // 猫被喇叭吓跑
    T.clear(10); const c = P.place('cat', -3.8, 12, 'lie'); P.horn(0, 0); out.catSt = c.st;   // 你在 __npc.clear 摆的 (-14, 22)，离得远
    out.cat = watch(c, 5, 1 / 60, () => c.st !== 'flee' && c.v < 0.02);
    // 松鼠在地上跳 40 秒（你离得远，它不上树）
    T.clear(10); const sq = P.sq(), s = P.place('squirrel', sq.ground[0][0], sq.ground[0][1], 'nibble'); s.dur = 0.2; s.pauses = 0; T.me(-5.4, 4.5, 0.15);
    out.sq = watch(s, 40, 1 / 60, () => s.st === 'toTree' || s.h > 0);
    // 狗白天自己闲逛 120 秒（山谷里 10 点到 16 点）
    T.clear(10); const d2 = P.A.dog; d2.pauses = 0;
    out.roam = watch(d2, 120, 0.05);
    window.__npc.clear(); return out;
  });
  steps.push('  #162 动作：追树枝 ' + JSON.stringify(r.fetch) + '；猫被喇叭吓跑 ' + JSON.stringify(r.cat) + '；松鼠 ' + JSON.stringify(r.sq) + '；狗闲逛 ' + JSON.stringify(r.roam));
  expect(!r.err && r.catSt === 'flee', '没扔出树枝，或者喇叭没吓到猫 ' + JSON.stringify(r));
  for (const k of ['fetch', 'cat', 'sq', 'roam']) { const m = r[k];
    expect(m.accK <= 1.001 && m.brkK <= 1.001, k + '：速度一帧变得太多（超过加 / 减速度上限）' + JSON.stringify(m));
    expect(m.turnK <= 1.001 && m.latK <= 1.001, k + '：一帧转得太多（超过角速度上限）' + JSON.stringify(m));
    expect(m.phErr < 1e-6 && m.odoErr < 1e-6, k + '：步态相位没有按走过的距离推进 ' + JSON.stringify(m));
    expect(m.dist > 1 && m.cyc > m.dist / 2.2 && m.cyc < m.dist / 0.2, k + '：没走动，或者步数和路程对不上 ' + JSON.stringify(m)); }
  expect(r.fetch.vmax > 4.5 && r.fetch.t4 > 0.3 && r.fetch.st !== 'fetch', '狗追树枝没跑起来、一帧就到了全速，或者没叼回来 ' + JSON.stringify(r.fetch));
  expect(r.cat.vmax > 3 && r.cat.dist > 2, '猫被喇叭吓到后没跑开 ' + JSON.stringify(r.cat));
  expect(r.sq.pauses >= 1 && r.roam.pauses >= 1, '松鼠跳的路上或狗闲逛的路上一次都没停下来看 ' + JSON.stringify({ sq: r.sq.pauses, roam: r.roam.pauses }));
  // 截图：狗全速跑过（从主路上往西看，侧面）；猫跑开
  const run = (id, sp, dist) => ev(([id, sp, dist]) => { const T = window.__pet, P = G.Pets; T.clear(10); const a = P.place(id, -5.2, 3, 'flee'); a.yaw = 0; a.fx = -5.2; a.fz = 20; a.fsp = sp; a.t = 0;
    T.me(-5.2 + dist, 9.4, -Math.PI / 2); for (let t = 0; t < 3 && a.z < 8.2; t += 1 / 60) T.step(1 / 60, 1 / 60); T.eye(a.x, a.z + 1.3, -0.3); return { v: +a.v.toFixed(1), st: a.st, z: +a.z.toFixed(1) }; }, [id, sp, dist]);
  const dg = await run('dog', 6.5, 3.6); await page.waitForTimeout(180); await shot('88-pet-dog-gallop');
  const ct = await run('cat', 6, 2.6); await page.waitForTimeout(180); await shot('89-pet-cat-run'); await ev(() => { G.Cam.mode = 0; window.__npc.clear(); });
  steps.push('  #162 截图时：狗 ' + JSON.stringify(dg) + '；猫 ' + JSON.stringify(ct));
  expect(dg.v > 5 && ct.v > 4.5, '截图时狗 / 猫没跑起来 ' + JSON.stringify({ dg, ct }));
});
await step('宠物音效（#242）：拦截 G.A.pet——喇叭在猫附近响，「嘶」一次，6 秒内再按不重复、过了 6 秒才有第二次；车身 20 m 外、静音、页面在后台都不出声；车开向狗，起跑的那一帧先「汪汪」；放下树枝呼一口气，跑动时有爪子声；松鼠受惊「吱吱」；猫隔一阵「喵」，夜里间隔加倍、音量更低；八种声音的合成代码各跑一遍不抛错', async () => {
  const r = await ev(() => {
    const T = window.__pet, P = G.Pets, C = G.Car, Me = G.Me, A = G.A, keep = { x: C.x, z: C.z, yaw: C.yaw, v: C.v, mute: G.S.mute, pet: A.pet }, log = [], o = { fn: typeof A.pet };
    A.pet = (name, gain, id) => { const a = P.A[id]; log.push({ name, gain, id, st: a && a.st }); return true; };
    const n = (name) => log.filter(l => l.name === name).length, last = (name) => log.filter(l => l.name === name).pop() || {};
    const run = (sec) => { for (let t = 0; t < sec; t += 1 / 60) P.tick(1 / 60); };
    // 你的车停在 (0, cz)，猫趴在 (4.2, 0)，按一声喇叭
    const hornCat = (cz) => { Me.mode = 'drive'; const c = P.place('cat', 4.2, 0, 'lie'); c.meowN = 999; C.x = 0; C.z = cz; C.yaw = 0; C.v = 0; P.horn(C.x, C.z); return c; };
    try {
      A.setMute(false);
      // 喇叭 → 嘶；冷却
      T.clear(10); let c = hornCat(-12); o.hiss = { n1: n('hiss'), st: c.st, gain: last('hiss').gain };
      run(2); c = hornCat(-12); o.hiss.n2 = n('hiss'); o.hiss.st2 = c.st;        // 2 秒后再按：猫照跑，不再嘶
      run(4.5); hornCat(-12); o.hiss.n3 = n('hiss');                             // 离第一次 6.5 秒：可以再嘶
      // 车身离猫 21 m 多（车中心 24.4 m，还在喇叭 25 m 的惊吓范围里）：跑，但听不见
      T.clear(10); let h0 = n('hiss'); c = hornCat(-24); o.far = { n: n('hiss') - h0, st: c.st };
      // 静音
      T.clear(10); A.setMute(true); h0 = n('hiss'); c = hornCat(-12); o.mute = { n: n('hiss') - h0, st: c.st }; A.setMute(false);
      // 页面在后台
      T.clear(10); Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); h0 = n('hiss'); c = hornCat(-12); o.hidden = { n: n('hiss') - h0, st: c.st, was: document.hidden }; delete document.hidden; o.hidden.back = document.hidden;
      // 车以 20 m/s 开向狗，你站在狗旁边 5.6 m：起跑的那一帧先叫（叫的时候状态还不是 flee），一趟只叫一次
      T.clear(10); T.me(-5, -8, 0); const d = P.place('dog', 0.6, -8); C.x = 0; C.z = -45; C.yaw = 0; C.v = 20; let barkAt = -1, fleeAt = -1; const b0 = n('bark');
      for (let i = 0; i < 210; i++) { C.z += C.v / 60; P.tick(1 / 60); if (barkAt < 0 && n('bark') > b0) barkAt = i; if (fleeAt < 0 && d.st === 'flee') fleeAt = i; }
      o.bark = { n: n('bark') - b0, st: last('bark').st, gain: last('bark').gain, barkAt, fleeAt }; C.v = 0; C.x = keep.x; C.z = keep.z; C.yaw = keep.yaw;
      // 扔树枝：放下时呼一口气；跑的时候有爪子声，不密
      T.clear(10); const g = P.place('dog', -3.8, 4, 'sniff'); T.me(-5.4, 4.5, 0.15); const p = T.prompt('dog'), u0 = n('huff'), p0 = n('paw'); let ft = 0;
      if (p) { p.fn(); for (; ft < 25 && g.st === 'fetch'; ft += 0.05) T.step(0.05); }
      o.fetch = { p: !!p, huff: n('huff') - u0, gain: last('huff').gain, paw: n('paw') - p0, t: +ft.toFixed(1), st: g.st };
      // 松鼠：你走到 3 m 多
      T.clear(10); const sq = P.sq(), g0 = sq.ground[0], s = P.place('squirrel', g0[0], g0[1], 'nibble'), k0 = n('chitter'); T.me(s.x + 3, s.z - 2.5); T.step(0.2);
      o.sq = { n: n('chitter') - k0, st: s.st }; T.step(1.5); o.sq.n2 = n('chitter') - k0;
      // 猫：趴着，你站在 8 m 外；到点「喵」一声，6 秒内到点也不再叫；夜里（火塘边）下一次的间隔加倍、音量更低
      T.clear(10); c = P.place('cat', 14.5, 3.6, 'lie'); c.dur = 999; T.me(14.5, 11.6, 0); let m0 = n('meow'); c.meowN = 0.1; run(0.3);
      o.meow = { n1: n('meow') - m0, next: +c.meowN.toFixed(1), gain: last('meow').gain, st: c.st }; c.meowN = 0.1; run(0.3); o.meow.n2 = n('meow') - m0;
      T.clear(22); c = P.place('cat', 2.6, 28.4, 'lie'); c.dur = 999; Me.mode = 'walk'; Me.x = 2.6; Me.z = 36.4; m0 = n('meow'); c.meowN = 0.1; run(0.3);
      o.night = { is: G.isNight(), n: n('meow') - m0, next: +c.meowN.toFixed(1), gain: last('meow').gain, st: c.st };
      // 合成代码各跑一遍（不经过静音 / 解锁判断，写错了会在这里抛出来）；真的 G.A.pet 在静音时不播
      A.pet = keep.pet; A.init(); o.ctx = A.ctx ? A.ctx.state : 'none'; o.synth = [];
      if (A.ctx) for (const k of ['bark', 'woof', 'huff', 'paw', 'hiss', 'meow', 'mew', 'chitter']) { try { o.synth.push(A.petSynth(k, 0.5) === true ? 'ok' : k + ' 没有这个声音'); } catch (e) { o.synth.push(k + '：' + e.message); } }
      A.setMute(true); A.petT = {}; o.realMuted = A.pet('meow', 0.5); A.setMute(false);
    } finally { A.pet = keep.pet; A.setMute(keep.mute); delete document.hidden; C.x = keep.x; C.z = keep.z; C.yaw = keep.yaw; C.v = 0; Me.mode = 'walk'; window.__npc.clear(); }
    return o;
  });
  steps.push('  #242 宠物音效：' + JSON.stringify(r));
  expect(r.fn === 'function', '没有 G.A.pet');
  expect(r.hiss.n1 === 1 && r.hiss.st === 'flee' && r.hiss.gain > 0.2 && r.hiss.gain <= 1, '喇叭在猫附近响，没有「嘶」一次 ' + JSON.stringify(r.hiss));
  expect(r.hiss.n2 === 1 && r.hiss.st2 === 'flee', '6 秒内第二次按喇叭又嘶了一次（冷却没生效），或猫没跑 ' + JSON.stringify(r.hiss));
  expect(r.hiss.n3 === 2, '过了 6 秒再按喇叭没有嘶 ' + JSON.stringify(r.hiss));
  expect(r.far.n === 0 && r.far.st === 'flee', '20 m 外还有声音，或猫没跑 ' + JSON.stringify(r.far));
  expect(r.mute.n === 0 && r.mute.st === 'flee', '静音时还有宠物声音，或猫没跑 ' + JSON.stringify(r.mute));
  expect(r.hidden.was === true && r.hidden.n === 0 && r.hidden.back === false, '页面在后台时还有宠物声音 ' + JSON.stringify(r.hidden));
  expect(r.bark.n === 1 && r.bark.st !== 'flee' && r.bark.fleeAt >= 0 && r.bark.barkAt >= 0 && r.bark.barkAt <= r.bark.fleeAt && r.bark.gain > 0.2, '车开向狗：没有在起跑前叫一次 ' + JSON.stringify(r.bark));
  expect(r.fetch.p && r.fetch.huff === 1 && r.fetch.gain > 0.5 && r.fetch.st !== 'fetch', '狗放下树枝时没有呼一口气 ' + JSON.stringify(r.fetch));
  expect(r.fetch.paw > 0 && r.fetch.paw <= r.fetch.t * 10, '狗跑动时没有爪子声，或太密（每秒超过 10 下）' + JSON.stringify(r.fetch));
  expect(r.sq.n === 1 && r.sq.n2 === 1, '松鼠受惊上树没有「吱吱」一次 ' + JSON.stringify(r.sq));
  expect(r.meow.n1 === 1 && r.meow.n2 === 1 && r.meow.next >= 24 && r.meow.next <= 61, '猫到点没有「喵」，或 6 秒内又叫了，或下一次的间隔不在 25～60 秒 ' + JSON.stringify(r.meow));
  expect(r.night.is && r.night.n === 1 && r.night.next >= 49 && r.night.gain < r.meow.gain * 0.7, '夜里「喵」的间隔没有加倍，或音量没有降 ' + JSON.stringify({ day: r.meow, night: r.night }));
  if (r.ctx === 'none') steps.push('  （CI 浏览器没有 AudioContext，#242 合成代码没有跑到）');
  else expect(r.synth.length === 8 && r.synth.every(x => x === 'ok'), '合成代码抛错 ' + JSON.stringify({ ctx: r.ctx, synth: r.synth }));
  expect(r.realMuted === false, '静音时 G.A.pet 还返回 true');
});
await step('小动物（#162）：截图——营地猫在水电桩边晒太阳（电脑 / 手机竖屏）；每帧开销对照', async () => {
  const setup = (mobile) => ev(([mobile, lp]) => { const T = window.__pet, P = G.Pets; T.clear(10); const c = P.place('cat', 14.5, 3.6, 'lie'); c.dur = 999; c.yaw = -2.2; T.me(15.0, 1.2); T.eye(c.x, c.z, lp); }, [mobile, LOOK_DOWN]);
  await setup(false); await page.waitForTimeout(500); await shot('86-pet-cat-hook');
  await page.setViewportSize({ width: 390, height: 844 }); await setup(true); await page.waitForTimeout(600); await shot('87-pet-cat-hook-mobile'); await page.setViewportSize({ width: 1280, height: 800 }); await ev(() => { G.Cam.mode = 0; });
  const cpu = await ev(() => { window.__pet.clear(13); const P = G.Pets; for (let i = 0; i < 60; i++) P.tick(1 / 60); const t0 = performance.now(); for (let i = 0; i < 600; i++) P.tick(1 / 60); const a = (performance.now() - t0) / 600;
    const frames = () => new Promise(res => { const ts = []; const f = (t) => { ts.push(t); if (ts.length < 61) requestAnimationFrame(f); else { const d = ts.slice(1).map((v, i) => v - ts[i]).sort((x, y) => x - y); res(d[d.length >> 1]); } }; requestAnimationFrame(f); });
    return (async () => { const on = [], off = []; for (let k = 0; k < 2; k++) { P.off = true; off.push(await frames()); P.off = false; on.push(await frames()); } return { tick: +a.toFixed(3), on: +Math.min(...on).toFixed(1), off: +Math.min(...off).toFixed(1) }; })(); });
  steps.push('  #162 小动物每帧更新 ' + cpu.tick + ' ms；整帧中位（软件渲染，60 帧）：开 ' + cpu.on + ' ms / 关 ' + cpu.off + ' ms');
  expect(cpu.tick < 0.5, '小动物每帧更新太慢 ' + JSON.stringify(cpu));
  await ev(() => window.__npc.clear());
});
await step('反馈：卡片不挡按钮和摇杆；表单能打字、发送、失败保留、撤回；手机竖屏放得下', async () => {
  const got = []; let fail = false;
  await page.route('**/api/fb', async (r) => { got.push([r.request().method(), r.request().postDataJSON()]); await r.fulfill(fail ? { status: 503, contentType: 'application/json', body: '{"error":"off"}' } : { contentType: 'application/json', body: '{"ok":true}' }); });
  const clash = () => ev(() => { const box = (e) => e.getBoundingClientRect(), a = box(document.getElementById('fbAsk')), vis = (e) => { const b = box(e); return b.width > 0 && b.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
    const hit = [...document.querySelectorAll('#btns .tb,#stick,#tE,#tF,#tT,#tB,#dash,#mini,#keysOn,#prompt .pr')].filter(vis).filter(e => { const b = box(e); return b.left < a.right && b.right > a.left && b.top < a.bottom && b.bottom > a.top; }).map(e => e.id || e.className);
    return { hit, in: a.left >= 0 && a.right <= innerWidth && a.top >= 0 && a.bottom <= innerHeight, focus: document.activeElement && document.activeElement.id }; });
  await ev(() => { G.UI.close(); if (G.Me.mode !== 'walk') { G.Me.mode = 'walk'; } G.S.fb = undefined; G.Fb.ask(); }); await page.waitForTimeout(500); await shot('111-fb-ask');
  let c = await clash(); expect(!c.hit.length && c.in && c.focus !== 'fbYes', '卡片挡住了别的按钮、出屏或抢了焦点 ' + JSON.stringify(c));
  await page.click('#fbYes'); expect(await ev(() => G.UI.modal === 'fb' && document.getElementById('fbAsk').hidden && document.getElementById('fbSend').disabled), '点「说两句」没有打开表单，或没选就能发');
  await page.click('.fbq[data-q=best] [data-v=camp]'); await page.click('.fbq[data-q=miss] [data-v=very]'); await page.click('#fbNote'); await page.keyboard.type('nice wasd jbem 1 2'); await shot('112-fb-form');
  expect(await ev(() => G.UI.modal === 'fb' && document.getElementById('fbNote').value === 'nice wasd jbem 1 2'), '打字时按键被游戏抢走');
  fail = true; await page.click('#fbSend'); await page.waitForFunction(() => /没发出去/.test(document.getElementById('fbMsg').textContent)); expect(await ev(() => document.getElementById('fbNote').value !== ''), '发送失败后留言没了');
  fail = false; await page.click('#fbSend'); await page.waitForFunction(() => G.UI.modal === null);
  expect(got.length === 2 && got[0][1].id === got[1][1].id && got[1][1].src === 'auto' && got[1][1].best === 'camp' && got[1][1].quit === '' && !('aid' in got[1][1]), '发出的内容不对 ' + JSON.stringify(got));
  await page.setViewportSize({ width: 390, height: 844 }); await ev(() => G.Fb.ask()); await page.waitForTimeout(500); await shot('113-fb-ask-mobile'); c = await clash(); expect(!c.hit.length && c.in, '手机上卡片挡住了按钮或出屏 ' + JSON.stringify(c));
  await page.click('#fbNo'); await page.click('#bMore'); await page.click('#bFb'); await shot('114-fb-form-mobile');
  const m = await ev(() => { const s = document.getElementById('sheet'), b = s.getBoundingClientRect(); return { w: s.scrollWidth - s.clientWidth, l: b.left, r: b.right, reach: document.getElementById('fbSend').getBoundingClientRect().bottom <= b.bottom || s.scrollHeight > s.clientHeight }; });
  expect(m.w <= 1 && m.l >= 0 && m.r <= 390 && m.reach, '手机表单横向溢出或够不到发送 ' + JSON.stringify(m));
  await page.click('#fbDel'); await page.waitForFunction(() => /都删掉了/.test(document.getElementById('fbMsg').textContent)); expect(got[2][0] === 'DELETE' && got[2][1].id === got[0][1].id, '撤回的不是刚发的那条');
  await ev(() => G.UI.close()); await page.setViewportSize({ width: 1280, height: 800 }); await page.unroute('**/api/fb');
});
await step('红鼻子大灯：夜里骑驯鹿雪橇自己亮，前面的地变亮；按 L 能关；飞起来也照得到地（截图）', async () => {
  await ev(() => { G.UI.close(); G.S.guideDone = true; const X = G.Xmas; X.set(true); X.setMount('sleigh'); X.opt().nose = 'auto'; G.S.clock = 23; const Me = G.Me, D = X.deer; Me.tr = null; Me.sitAt = null; Me.mode = 'walk'; Me.x = D.x + 1; Me.z = D.z; X.mount(); D.x = 0.8; D.z = -14; D.y = G.W.h(0.8, -14); D.yaw = 0; D.v = 0; Object.assign(X.sl, { x: 0.8, z: -16.75, yaw: 0 }); G.Cam.mode = 0; G.Cam.reset(); G.Cam.snap = true; });
  await page.waitForFunction(() => G.env.night > 0.8 && G.UI.prompts.some(x => x.k === 'L'), null, { timeout: 15000 }); await page.waitForTimeout(500);
  // 鼻子前方 7 米那块地在屏幕上的亮度（截图里读）
  const lum = async (name) => { const p = await ev(() => { const D = G.Xmas.deer, x = D.x + Math.sin(D.yaw) * 7, z = D.z + Math.cos(D.yaw) * 7; return G.R.project(x, G.W.h(x, z), z); }); const b64 = (await page.screenshot({ path: join(out, name + '.png') })).toString('base64'); return ev(async ([b, x, y]) => { const i = new Image(); i.src = 'data:image/png;base64,' + b; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); const d = g.getImageData(Math.max(0, x - 20), Math.max(0, y - 10), 40, 20).data; let s = 0; for (let k = 0; k < d.length; k += 4) s += d[k] + d[k + 1] + d[k + 2]; return s / (d.length / 4) / 3; }, [b64, p[0], p[1]]); };
  const on = await lum('170-nose-on'); await page.keyboard.press('l'); await page.waitForTimeout(100); await page.keyboard.press('l'); await page.waitForTimeout(500); const off = await lum('171-nose-off');
  expect(await ev(() => G.Xmas.opt().nose === 'off') && on > off * 1.25, '鼻子灯没照亮前面 ' + JSON.stringify([on, off]));
  await ev(() => { const X = G.Xmas; X.opt().nose = 'auto'; }); await page.keyboard.down('Shift'); await page.keyboard.down('w'); await page.waitForTimeout(1500); await page.keyboard.down(' '); await page.waitForTimeout(1800); await shot('172-nose-fly'); await page.keyboard.up(' '); await page.keyboard.up('w'); await page.keyboard.up('Shift');
  await ev(() => { const X = G.Xmas; X.dismount(true); X.set(false); G.Me.tr = null; G.Me.mode = 'walk'; G.Me.x = 0; G.Me.z = 14; G.S.clock = 13; G.Cam.snap = true; G.save && 0; }); await page.waitForTimeout(400);
});
await step('车顶探照灯：货架上有；夜里按 U 打开，远处的地比只开大灯亮；电在掉、仪表上看得到；没电自己熄（截图）', async () => {
  const keep = await ev(() => { const S = G.S, C = G.Car, k = { up: S.up.search, batt: S.rv.batt, plug: S.rv.plug, lm: C.lightMode, clock: S.clock }; G.UI.close(); S.up.search = 0; G.UI.openShop(); document.querySelector('[data-buy="search"]').closest('.item').scrollIntoView({ block: 'center' }); return k; });
  await page.waitForTimeout(600); await shot('180-search-shop');
  await ev(() => { const S = G.S, C = G.Car; G.UI.close(); S.up.search = 1; S.rv.plug = false; S.rv.batt = 90; S.clock = 23; C.lightMode = 'on'; G.Me.tr = null; G.Me.sitAt = null; G.Me.mode = 'drive'; C.place(0.8, -14, Math.PI); C.v = 0; G.Cam.mode = 0; G.Cam.reset(); G.Cam.snap = true; });
  await page.waitForFunction(() => G.env.night > 0.8 && G.UI.prompts.some(x => x.k === 'U'), null, { timeout: 15000 }); await page.waitForTimeout(600);
  // 车头前方 18 米那块地在屏幕上的亮度
  const lum = async (name) => { const p = await ev(() => { const C = G.Car, x = C.x + Math.sin(C.yaw) * 18, z = C.z + Math.cos(C.yaw) * 18; return G.R.project(x, G.W.h(x, z), z); }); const b64 = (await page.screenshot({ path: join(out, name + '.png') })).toString('base64'); return ev(async ([b, x, y]) => { const i = new Image(); i.src = 'data:image/png;base64,' + b; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); const d = g.getImageData(Math.max(0, x - 20), Math.max(0, y - 6), 40, 12).data; let s = 0; for (let k = 0; k < d.length; k += 4) s += d[k] + d[k + 1] + d[k + 2]; return s / (d.length / 4) / 3; }, [b64, p[0], p[1]]); };
  await ev(() => { document.getElementById('toasts').style.visibility = 'hidden'; });   // 提示条正好盖着取样的那块地
  const head = await lum('181-search-off'); await page.keyboard.press('u'); await page.waitForTimeout(700); const beam = await lum('182-search-on');
  const m = await ev(() => ({ on: G.Car.searchOn(), batt: G.S.rv.batt, lamp: document.getElementById('iLamp').textContent }));
  expect(m.on && beam > head * 1.2 && m.batt < 90 && /\d+%/.test(m.lamp), '探照灯 ' + JSON.stringify([head, beam, m]));
  await ev(() => { G.S.rv.batt = 0.02; }); await page.waitForFunction(() => !G.Car.search && G.S.rv.batt === 0 && G.Car.headOn, null, { timeout: 8000 });
  await ev(() => { document.getElementById('toasts').style.visibility = ''; });
  await ev((k) => { const S = G.S, C = G.Car; if (k.up) S.up.search = k.up; else delete S.up.search; S.rv.batt = k.batt; S.rv.plug = k.plug; C.lightMode = k.lm; S.clock = 13; C.search = false; C.place(0, -10, 0); G.Me.mode = 'walk'; G.Me.x = 0; G.Me.z = 14; G.Cam.snap = true; }, keep); await page.waitForTimeout(400);
});
await step('右上角只有「?」：移上去展开、移开收起、点「?」是操作说明；顶栏一行放得下', async () => {
  await ev(() => { G.UI.close(); const c = document.getElementById('cSand'); if (c) c.style.display = 'none'; }); await page.setViewportSize({ width: 1280, height: 800 }); await page.mouse.move(640, 500); await page.waitForTimeout(800);   // 「沙盒」标签只有测试链接才有，量宽度时先收起
  const st = () => ev(() => { const b = document.getElementById('btns').getBoundingClientRect(), s = document.getElementById('stats').getBoundingClientRect(); return { w: b.width, l: b.left, sr: s.right, sh: s.height, vis: [...document.querySelectorAll('#btns .tb')].filter(e => getComputedStyle(e).visibility === 'visible' && e.offsetWidth).map(e => e.id), cut: [...document.querySelectorAll('#btns.open .tb')].filter(e => e.offsetWidth && e.scrollWidth > e.clientWidth + 1).map(e => e.id) }; });
  const a = await st(); await shot('150-nav-closed'); await page.hover('#bMore'); await page.waitForTimeout(600); const b = await st(); await shot('151-nav-open');
  expect(a.w < 60 && a.vis.join() === 'bMore' && a.sh < 60, '平时右上角不止一个「?」 ' + JSON.stringify(a)); expect(b.vis.length >= 8 && !b.cut.length && b.l >= b.sr, '导航没展开、字被截断或压住状态栏 ' + JSON.stringify(b));
  await page.click('#bView'); const cam = await ev(() => G.Cam.mode); await page.click('#bView'); expect(cam === 1, '展开后点「视角」没反应 ' + cam);
  await page.click('#bMore'); await page.waitForTimeout(200); const h = await ev(() => G.UI.modal); await ev(() => G.UI.close()); await page.mouse.move(640, 500); await page.waitForFunction(() => document.getElementById('btns').getBoundingClientRect().width < 60, null, { timeout: 8000 }).catch(() => {}); const c = await st(); expect(h && c.w < 60, '点「?」没打开说明，或移开后没收起 ' + JSON.stringify([h, c])); await ev(() => { const c = document.getElementById('cSand'); if (c) c.style.display = ''; });
});
await step('点一点：移到吉他上有半透明白边和「弹琴」，移开就没有；拖动不算点；点一下直接弹；点猫会回应', async () => {
  await ev(() => { G.Pets.off = true; G.UI.close(); G.S.guideDone = true; const Me = G.Me, c = G.Guitar.crate(); if (G.Guitar.on) G.Guitar.stop(); G.setClock ? G.setClock(11) : (G.S.clock = 11); Me.tr = null; Me.mode = 'walk'; Me.sitAt = null; Me.x = c.x - 3.4; Me.z = c.z - 3; Me.vel = 0; Me.yaw = 0.8; G.Cam.mode = 0; G.Cam.reset(); G.Cam.yaw = 0.8; G.Cam.dist = 8; G.Cam.snap = true; });
  await page.mouse.move(640, 60); await page.waitForTimeout(900);
  const spot = (id) => ev((i) => { const t = G.Poke.targets().find(q => q.id === i), y = G.W.h(t.x, t.z) + t.y, p = G.R.project(t.x, y, t.z); return [p[0], p[1]]; }, id);
  // 慢机器上镜头要好几帧才到位：连着两次量到同一处才算
  const where = async (id) => { let a = await spot(id); for (let k = 0; k < 20; k++) { await page.waitForTimeout(150); const b = await spot(id); if (k > 1 && Math.hypot(a[0] - b[0], a[1] - b[1]) < 3) return b; a = b; } return a; };
  // 剪影外一圈的白：读描边用的离屏图（全黑 = 剪影没画出来）
  const st = () => ev(() => ({ o: !!G.R.outline, a: G.R.outline ? G.R.outline.a : 0, cur: document.getElementById('stage').style.cursor, tag: document.getElementById('pokeTag').classList.contains('on') ? document.getElementById('pokeTag').textContent : '', err: G.R.gl.getError(), sil: (() => { const g = G.R.gl, S = G.R.sil; if (!S) return -1; const b = new Uint8Array(S.w * S.h * 4); g.bindFramebuffer(g.FRAMEBUFFER, S.fb); g.readPixels(0, 0, S.w, S.h, g.RGBA, g.UNSIGNED_BYTE, b); g.bindFramebuffer(g.FRAMEBUFFER, null); let n = 0; for (let i = 0; i < b.length; i += 4) if (b[i] > 127) n++; return n / (S.w * S.h); })() }));
  const a = await st(); let p = await where('guitar'); await page.mouse.move(p[0], p[1]); await page.waitForTimeout(600); const b = await st(); await shot('160-poke-guitar');
  expect(!a.o && !a.tag, '没指着东西也在描边 ' + JSON.stringify(a)); expect(b.o && b.a > 0.6 && b.cur === 'pointer' && b.tag && b.err === 0 && b.sil > 0.0004 && b.sil < 0.12, '指着吉他没有描边 / 提示，或描了一大片 ' + JSON.stringify(b));
  await page.mouse.down(); await page.mouse.move(p[0] + 60, p[1], { steps: 4 }); await page.mouse.up(); const drag = await ev(() => ({ on: G.Guitar.on, go: !!G.Poke.go })); expect(!drag.on && !drag.go, '拖动视角被当成点击 ' + JSON.stringify(drag));
  await page.waitForTimeout(500); p = await where('guitar'); await page.mouse.click(p[0], p[1]); await page.waitForFunction(() => G.Guitar.on, null, { timeout: 15000 }); await ev(() => { G.Guitar.stop(); G.Me.stand(); });
  // 上面查吉他时小动物先不算目标：猫会自己走到火塘边，正好在鼠标底下
  await ev(() => { G.Pets.off = false; const c = G.Pets.LIST.find(q => q.id === 'cat'); c.st = 'sit'; c.t = 0; c.dur = 99; c.path = null; G.Me.tr = null; G.Me.mode = 'walk'; G.Me.x = c.x - 2.5; G.Me.z = c.z - 2.5; G.Cam.snap = true; }); await page.waitForTimeout(500);
  p = await where('cat'); await page.mouse.move(p[0], p[1]); await page.waitForTimeout(400); await shot('161-poke-cat'); const n0 = await ev(() => G.Pets.count.cat); p = await where('cat'); await page.mouse.click(p[0], p[1]); await page.waitForFunction((n) => G.Pets.count.cat > n, n0, { timeout: 12000 }).catch(() => { throw new Error('点了猫没有摸到'); });
  // 找一处什么都没指着的地方移过去，再等它淡出（慢机器一帧要很久，不靠固定时间）
  const off = await ev(() => { for (let y = 160; y < 700; y += 45) for (let x = 340; x < 1200; x += 60) if (document.elementFromPoint(x, y) === G.Poke.cv && [[0, 0], [40, 0], [-40, 0], [0, 40], [0, -40]].every(d => !G.Poke.pick(x + d[0], y + d[1]))) return [x, y]; return null; }); expect(off, '画面上找不到空地');
  await page.mouse.move(off[0], off[1]); await page.waitForFunction(() => !G.R.outline, null, { timeout: 8000 }).catch(async () => { throw new Error('移开后描边没有消失 ' + JSON.stringify(await ev(() => ({ hot: G.Poke.hot && G.Poke.hot.id, go: !!G.Poke.go, k: G.Poke.k, flash: G.Poke.flash, at: G.Poke.at })))); });
});
await step('布置营地：点野餐桌进来，拖到空地放下、拖到路上退回；灯杆挪了串灯跟着走；手机上按钮放得下；恢复原样（v0.13.4）', async () => {
  await ev(() => { G.UI.close(); const Me = G.Me; if (G.Guitar.on) G.Guitar.stop(); Me.sitAt = null; Me.tr = null; Me.mode = 'walk'; Me.x = 12.4; Me.z = 17.6; Me.vel = 0; Me.yaw = 2.2; G.S.clock = 11; G.Cam.mode = 0; G.Cam.reset(); G.Cam.yaw = 2.2; G.Cam.snap = true; });
  await page.waitForTimeout(500); const ent = await ev(() => { const t = G.Poke.targets().find(q => q.id === 'camp-table'); if (!t) return null; const t0 = G.S.clock; t.run(); return { on: G.Camp.on, tag: t.label, t0 }; }); expect(ent && ent.on && ent.tag, '点野餐桌进不了布置 ' + JSON.stringify(ent));
  const scr = (x, z) => ev(([x, z]) => G.R.project(x, G.W.h(x, z), z).slice(0, 2), [x, z]);
  const ready = async () => { let a = await scr(0, 12); for (let k = 0; k < 40; k++) { await page.waitForTimeout(150); const b = await scr(0, 12); if (k > 1 && Math.hypot(a[0] - b[0], a[1] - b[1]) < 1) return; a = b; } };
  const drag = async (id, to, name) => { await ready(); const from = await ev((i) => { const p = G.W.PROPS[i], y = G.W.h(p.x, p.z); return G.R.project(p.x, y + G.Camp.KIND[p.kind].y, p.z).slice(0, 2); }, id), g0 = await ev((i) => [G.W.PROPS[i].x, G.W.PROPS[i].z], id), a = await scr(g0[0], g0[1]), b = await scr(to[0], to[1]); await page.mouse.move(from[0], from[1]); await page.mouse.down(); await page.mouse.move(from[0] + b[0] - a[0], from[1] + b[1] - a[1], { steps: 6 }); await page.waitForTimeout(250); if (name) await shot(name); await page.mouse.up(); await page.waitForTimeout(200); return ev((i) => { const p = G.W.PROPS[i]; return { x: p.x, z: p.z, tip: G.Camp.info().tip, sel: G.Camp.info().sel, err: G.R.gl.getError() }; }, id); };
  try {
    await ready(); expect(await ev(() => !!G.R.outline), '选中的桌子没有描边'); await shot('170-camp-edit'); const free = await ev(() => { const p = G.W.PROPS.table; for (let x = -12; x > -20; x -= 0.5) for (let z = 21; z < 27; z += 0.5) if (!G.Camp.why(p, x, z)) return [x, z]; return null; }); expect(free, '找不到能放桌子的空地');
    const bad = await drag('table', [0, 8], '171-camp-bad'); expect(bad.x === 15 && bad.z === 15 && bad.tip, '拖到路上没有退回 ' + JSON.stringify(bad));
    const ok = await drag('table', free); expect(ok.sel === 'table' && Math.hypot(ok.x - free[0], ok.z - free[1]) < 1.6 && ok.err === 0, '桌子没拖过去 ' + JSON.stringify([ok, free]));
    const pf = await ev(() => { const p = G.W.PROPS.pole2; for (let x = 11.5; x > 7; x -= 0.5) for (let z = 27; z < 33; z += 0.5) if (Math.hypot(x - p.x, z - p.z) > 1.5 && [[0, 0], [0.7, 0], [-0.7, 0], [0, 0.7], [0, -0.7]].every(d => !G.Camp.why(p, x + d[0], z + d[1]))) return [x, z]; return null; }); expect(pf, '找不到能放灯杆的空地'); const b0 = await ev(() => JSON.stringify(G.W.bulbs)); const po = await drag('pole2', pf); expect(Math.hypot(po.x - 6.5, po.z - 31) > 1 && await ev((b) => JSON.stringify(G.W.bulbs) !== b, b0), '灯杆或串灯没动 ' + JSON.stringify([po, pf]));
    await ready(); await shot('172-camp-moved'); expect(await ev((t) => G.S.clock - t < 0.02, ent.t0), '布置时时间没停');
    await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(500); const m = await ev(() => { const r = document.getElementById('campBar').getBoundingClientRect(); return { l: r.left, r: r.right, b: r.bottom, h: [...document.querySelectorAll('#campBar button')].map(b => b.getBoundingClientRect().height) }; }); await shot('173-camp-phone'); expect(m.l >= 0 && m.r <= 390 && m.b <= 844 && m.h.every(h => h >= 44), '手机上按钮出界或太小 ' + JSON.stringify(m)); await page.setViewportSize({ width: 1280, height: 800 });
    await page.click('#campDone'); await ev(() => { G.S.clock = 20.6; G.Me.x = 0; G.Me.z = 15.5; G.Me.yaw = 0; G.Cam.reset(); G.Cam.yaw = 0; G.Cam.dist = 11; G.Cam.pitch = 0.42; G.Cam.snap = true; }); await page.waitForTimeout(700); await shot('174-camp-night'); expect(await ev(() => !G.Camp.on && !!G.S.camp && !!G.S.camp.table), '退出后没存下来');
  } finally {
    await page.setViewportSize({ width: 1280, height: 800 }); await ev(() => { G.Camp.stop(); G.Camp.reset(); if (G.S.camp) G.Camp.reset(); G.S.clock = 13; G.Me.mode = 'walk'; G.Me.x = 0; G.Me.z = 14; G.Cam.reset(); G.Cam.snap = true; });
  }
  expect(await ev(() => G.S.camp === null && G.W.PROPS.table.x === 15 && G.W.PROPS.pole2.x === 6.5), '恢复原样没有放回去');
});
await step('挡在车前的圣诞树：里面淡到 10%，轮廓还在，旁边的车和帐子不被切掉', async () => {
  try {
    await ev(() => { const T = G.Xmas.TREE, C = G.Car; G.UI.close(); G.Xmas.set(true); G.S.clock = 11; C.place(T.x - 6.4, T.z - 1, Math.atan2(-6.4, -1)); G.Me.mode = 'drive'; G.Cam.mode = 0; G.Cam.reset(); G.Cam.dist = 11; G.Cam.pitch = 0.3; G.Cam.snap = true; });
    await page.waitForTimeout(1500); await shot('175-ghost-tree');
    const r = await ev(() => new Promise(res => { const R = G.R, f0 = R.flush, own = Object.prototype.hasOwnProperty.call(R, 'flush'); R.flush = function (cam) { const o = f0.apply(this, arguments); if (own) R.flush = f0; else delete R.flush; const g = R.gl, S = R.gst; if (!S || !cam.cut) { res({ k: cam.cut ? cam.cut.k : 0, sil: -1 }); return o; } const b = new Uint8Array(S.w * S.h * 4); g.bindFramebuffer(g.FRAMEBUFFER, S.fb); g.readPixels(0, 0, S.w, S.h, g.RGBA, g.UNSIGNED_BYTE, b); g.bindFramebuffer(g.FRAMEBUFFER, null); let n = 0; for (let i = 3; i < b.length; i += 4) if (b[i]) n++; res({ k: cam.cut.k, n: cam.cut.c.length, sil: n / (S.w * S.h), err: g.getError(), fill: R.GHOST.fill }); return o; }; }));
    expect(r.k > 0.9 && r.n === 1 && r.sil > 0.02 && r.sil < 0.9 && r.err === 0 && r.fill === 0.1, '挡住的树没有画成淡影和轮廓 ' + JSON.stringify(r));
  } finally { await ev(() => { G.Xmas.set(false); G.Car.place(0, -10, 0); G.Me.mode = 'walk'; G.Me.x = 0; G.Me.z = 14; G.S.clock = 13; G.Cam.reset(); G.Cam.snap = true; }); }
});
await step('天空和湖面：四个时辰各一张，云有明有暗，湖面映着天，昼夜分明', async () => {
  // 镜头钉住、时辰钉住再截；读像素看画面真有内容，不是一片纯色
  const look = async (name, hour, pos, to) => {
    const r = await ev(async ([hour, pos, to]) => { const R = G.R, gl = R.gl, f0 = R.flush, S = G.S, Y = (p) => [p[0], p[1] + Math.max(G.W.h(p[0], p[2]), G.W.WATER), p[2]]; G.UI.close(); let got = null, n = 0;
      if (window.__sky) R.flush = window.__sky; const base = window.__sky = R.flush; const eye = Y(pos), aim = [eye[0] + to[0], eye[1] + to[1], eye[2] + to[2]];
      R.flush = function (cam, env, parts, time) { S.clock = hour; const e = G.Env.compute(hour); for (const k of ['zen', 'hor', 'sun', 'sky', 'gnd', 'fog', 'cloud', 'sunDir', 'moonDir', 'lightDir', 'sunGlow', 'night', 'fogDen']) if (e[k] !== undefined) env[k] = e[k];
        base.call(this, Object.assign({}, cam, { pos: eye, target: aim, fov: 1, cut: null }), env, parts, 40);
        if (++n === 6) { const W = R.canvas.width, H = R.canvas.height, d = new Uint8Array(W * 4), g = (y) => { gl.readPixels(0, Math.round(H * y), W, 1, gl.RGBA, gl.UNSIGNED_BYTE, d); const L = []; for (let i = 0; i < d.length; i += 4) L.push(d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11); const m = L.reduce((p, q) => p + q, 0) / L.length; return [m, Math.max(...L) - Math.min(...L)]; }; got = { top: g(0.86), low: g(0.2), err: gl.getError() }; } };
      for (let i = 0; i < 200 && !got; i++) await new Promise(r => setTimeout(r, 50)); return got; }, [hour, pos, to]);
    await shot(name); return r;
  };
  try {
    const noon = await look('195-sky-noon', 11, [8, 3, 10], [-10, 3.4, 6]), dusk = await look('196-sky-dusk', 18.4, [8, 3, 10], [-10, 2.2, -4]), lake = await look('197-lake-late', 17.6, [-50, 3.2, 30], [-10, -0.4, 2]), night = await look('198-lake-night', 22.5, [-50, 3.2, 30], [-10, 0.6, 2]), dawn = await look('199-camp-dawn', 6.6, [-14, 5, 20], [10, 0.2, -9]);
    for (const [k, r] of Object.entries({ noon, dusk, lake, night, dawn })) expect(r && !r.err, k + ' 没画出来 ' + JSON.stringify(r));
    expect(noon.top[1] > 25 && dusk.top[1] > 18, '天上看不出云 ' + JSON.stringify({ noon, dusk })); expect(noon.top[0] > night.top[0] + 60, '昼夜没差别 ' + JSON.stringify({ noon, night }));
  } finally { await ev(() => { if (window.__sky) { delete G.R.flush; if (G.R.flush !== window.__sky) G.R.flush = window.__sky; delete window.__sky; } }); }
});
await step('好友（#236）：普通打开（不带 ?mp=1、没有邀请链接）不连好友接口，页面上没有「好友」入口，路书还是 5 页', async () => {
  const r = await ev(() => { G.UI.openBook(0); const tabs = document.querySelectorAll('#sheet .tabs button').length; G.UI.close(); return { btn: !!(document.getElementById('bFriends') || document.getElementById('bInvite')), on: G.MP.on, tabs }; });
  expect(!mpCalls.length && !r.btn && !r.on && r.tabs === 5, '没开好友也连了接口或出了入口 ' + JSON.stringify({ calls: mpCalls.slice(0, 3), ...r }));
});
// #236 好友：两个浏览器上下文当甲、乙，拦截 /api/mp/* 交给 functions/_mp/core.js（scripts/e2e/mp-smoke.mjs）
await mpSmoke({ browser, url, step, expect, errors, steps, out });
console.log(steps.join('\n'));
if (errors.length) console.log('页面错误：\n' + errors.join('\n'));
await browser.close();
process.exit(steps.some((s) => s.startsWith('✗')) || errors.length ? 1 : 0);
