// 好友真实验收：两个互不相干的浏览器身份，对着真实服务端和真实 D1 把一次互访走完，不拨时钟、不拦 /api/mp/*。
// 同一时刻只开一个人的浏览器（本来就是你走我来，2 核的机器也跑得动）；车当着营主的面开走，由 mp-smoke.mjs 验。
//   甲（电脑，营主）生成链接 → 乙（手机，来客）打开链接、接受、允许房车出门 → 甲请车 → 乙关掉网页
//   → 满 10 分钟出发 → 30 分钟路程 → 停进 3 号位 → 乙回来召回 → 双方收据来访号一致、都读得到 → 删掉两个测试账号。
// 上线前：LOCAL=1，页面文件用本仓库 public/vanlife 的（素材没检出就取线上的），接口是线上的。上线后：不带 LOCAL，全用线上的。
// 一趟约 45 分钟，是真实等待，不在 CI 里跑：
//   LOCAL=1 E2E_ARTIFACTS=<目录> node scripts/e2e/mp-live.mjs [https://camp-empire.pages.dev/vanlife/]
// 每步做完存一次进度（<目录>/mp-live/progress.json，含测试账号的钥匙，跑完自动删；目录会公开上传时用 MP_PROGRESS 指到别处）。断网、机器卡住时退出码 3，账号留着，同一条命令加 RESUME=1 接着跑。
// 不进统计：两个身份都先关掉匿名统计，并拦住 /api/ev、/api/fb。中途失败也会删账号；删不掉时退出码为 2，并说明是谁。
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const MIN = 60_000, url = process.argv[2] || 'https://camp-empire.pages.dev/vanlife/', LOCAL = process.env.LOCAL === '1';
const root = fileURLToPath(new URL('../../public/vanlife/', import.meta.url)), base = new URL(url);
const out = join(process.env.E2E_ARTIFACTS || 'e2e-artifacts', 'mp-live'); mkdirSync(out, { recursive: true });
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json' };
const PROG = process.env.MP_PROGRESS || join(out, 'progress.json'), old = process.env.RESUME === '1' && existsSync(PROG) ? JSON.parse(readFileSync(PROG, 'utf8')) : null;
const t0 = old ? old.t0 : Date.now(), errors = [], calls = old ? old.calls : [], local = new Set(), assets = new Map();
const log = (s) => console.log('[' + ((Date.now() - t0) / MIN).toFixed(1) + ' 分] ' + s);
const expect = (c, msg) => { if (!c) throw new Error(msg); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright').then((m) => m.default || m);
const launch = () => chromium.launch({ ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}), args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });

/** 线上素材（图、模型、声音、字体）只下载一次，后面几次打开直接用；页面文件和接口从不走这里 */
async function asset(r) {
  const u = r.request().url();
  try {
    if (!assets.has(u)) { const x = await r.fetch({ timeout: 100000 }); if (x.status() !== 200) return await r.fulfill({ response: x }); assets.set(u, { contentType: x.headers()['content-type'] || '', body: await x.body() }); }
    await r.fulfill({ status: 200, ...assets.get(u) });
  } catch (e) { await r.abort().catch(() => {}); }
}
/** 断网、卡住这类和产品无关的失败：不算不通过，留着进度等续跑 */
class Infra extends Error {}

/** 一个人：自己的浏览器、自己的存档。关掉网页 = 整个浏览器关掉，存档留在 state 里，下次原样带回来 */
class Person {
  constructor(name, opts) { this.name = name; this.opts = opts; this.state = undefined; this.pid = ''; this.gone = false; }
  async open(q) {
    for (let i = 1; ; i++) {
      try { return await this.tryOpen(q); }
      catch (e) { this.state = await this.ctx?.storageState().catch(() => this.state); await this.browser?.close().catch(() => {}); this.page = null; if (i === 4) throw new Infra(this.name + '打不开页面：' + e.message.split('\n')[0]); log('  ' + this.name + '第 ' + i + ' 次没打开，重试：' + e.message.split('\n')[0]); await sleep(8000); }
    }
  }
  async tryOpen(q) {
    this.browser = await launch(); this.ctx = await this.browser.newContext({ locale: 'zh-CN', ...this.opts, storageState: this.state });
    await this.ctx.addInitScript(() => { try { localStorage.setItem('ce.analytics.optout', '1'); } catch (e) { /* 无痕 */ } });
    await this.ctx.route(/\/api\/(ev|fb)\b/, (r) => r.abort());
    if (LOCAL) await this.ctx.route((u) => u.host === base.host && u.pathname.startsWith(base.pathname), (r) => {
      const rel = decodeURIComponent(new URL(r.request().url()).pathname.slice(base.pathname.length)) || 'index.html', f = normalize(join(root, rel));
      if (!f.startsWith(root) || !existsSync(f)) return asset(r);
      local.add(rel); return r.fulfill({ status: 200, contentType: TYPES[extname(f)] || 'application/octet-stream', body: readFileSync(f) });
    });
    const p = this.page = await this.ctx.newPage(); p.setDefaultTimeout(120000);
    p.on('pageerror', (e) => errors.push(this.name + '：' + e.message));
    p.on('response', (r) => { const u = new URL(r.url()); if (u.pathname.startsWith('/api/mp/')) calls.push({ who: this.name, m: r.request().method(), path: u.pathname.slice(8), s: r.status(), ray: !!r.headers()['cf-ray'] }); });
    await p.goto(url + q, { waitUntil: 'commit', timeout: 60000 });
    await p.waitForFunction(() => typeof G !== 'undefined' && !!document.getElementById('goStart'), null, { timeout: 120000 });
    await p.waitForFunction(() => G.MP && G.MP.on && G.MP.data, null, { timeout: 120000 });
    this.pid = await p.evaluate(() => G.MP.pid());
    return p;
  }
  async start() { await this.page.click('#goStart', { timeout: 120000 }); await sleep(800); }
  async leave() { this.state = await this.ctx.storageState(); await this.browser.close(); this.page = null; save(); }
  async friends() {
    const p = this.page;
    if (this.opts.isMobile) { if (!(await p.locator('#bFriends').isVisible())) await p.click('#bMore'); } else { await p.mouse.move(5, 400); await p.hover('#bMore'); await sleep(600); }
    await p.click('#bFriends');
  }
  refresh() { return this.page.evaluate(() => G.MP.pull()); }
  mp() { return this.page.evaluate(() => ({ now: G.MP.data.now, visits: G.MP.data.visits, friends: G.MP.data.friends.length, rc: G.MP.local().receipts, unread: !!G.MP.local().unread })); }
  shot(n) { return this.page.screenshot({ path: join(out, n + '.png') }).catch((e) => log('  截图没拍成 ' + n + '：' + e.message.split('\n')[0])); }
}
const A = new Person('甲', { viewport: { width: 1280, height: 800 } }), B = new Person('乙', { viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true });
let failed = '', infra = false;
const done = old ? old.done : []; const step = async (name, fn) => { if (done.some((d) => d.startsWith('✓ ' + name))) return; try { const note = await fn(); done.push('✓ ' + name + (note ? '（' + note + '）' : '')); log(done.at(-1)); save(); } catch (e) { log('✗ ' + name + '：' + e.message); if (!(e instanceof Infra)) done.push('✗ ' + name + '：' + e.message); throw e; } };

let link = '', nameA = '', nameB = '', vid = '', left = 0, arrive = 0, rcB = null;
const save = () => writeFileSync(PROG, JSON.stringify({ t0, done: done.filter((d) => d[0] === '✓'), calls, link, nameA, nameB, vid, left, arrive, rcB, A: [A.pid, A.state], B: [B.pid, B.state] }), { mode: 0o600 });
if (old) { ({ link, nameA, nameB, vid, left, arrive, rcB } = old); [A.pid, A.state] = old.A; [B.pid, B.state] = old.B; log('接着上次跑，已完成 ' + done.length + ' 步'); }
try {
  await step('甲第一次打开，真实注册，生成邀请链接', async () => {
    await A.open('?mp=1'); await A.start(); await A.friends(); await A.page.click('#mpInvite'); await A.page.waitForSelector('.mplink input', { timeout: 120000 });
    link = await A.page.inputValue('.mplink input'); nameA = await A.page.evaluate(() => G.MP.campName(G.MP.local().name)); await A.shot('01-host-invite');
    expect(link.startsWith(url + '?invite='), '链接不对 ' + link); await A.leave(); return nameA;
  });
  await step('乙用手机打开链接，看到是谁邀请的，接受，打开「允许我的车去好友营地」', async () => {
    const p = await B.open(new URL(link).search); expect((await p.locator('#sheet.garage .lead').textContent()).includes(nameA), '出发页没说是谁邀请的');
    await B.start(); await p.waitForSelector('#mpAccept', { timeout: 120000 }); await B.shot('02-guest-invite'); await p.click('#mpAccept');
    await p.waitForFunction(() => !G.MP.writing && G.MP.data.friends.length === 1, null, { timeout: 120000 });
    expect(!(await p.isChecked('#mpAllow')), '允许出门默认不是关的'); await p.click('#mpAllow'); await p.waitForFunction(() => !G.MP.writing && G.MP.data.me.allowVisit === true, null, { timeout: 120000 });
    expect(B.pid !== A.pid, '两个人是同一个玩家 ID'); nameB = await p.evaluate(() => G.MP.campName(G.MP.local().name)); await B.shot('03-guest-allow'); await B.refresh(); left = Date.now(); await B.leave(); return nameB;
  });
  await step('乙关掉网页；甲回来，请乙的车来坐坐，备一壶茶', async () => {
    await A.open(''); await A.start(); if (await A.page.locator('#goBack').isVisible()) await A.page.click('#goBack'); await A.friends(); await A.page.click('#mpRefresh'); await A.page.waitForSelector('[data-visit]:enabled', { timeout: 120000 }); await A.page.click('[data-visit]:enabled'); await A.page.click('[data-treat="tea"]');
    await A.page.waitForSelector('[data-vstate="pending"]', { timeout: 120000 }); const v = (await A.mp()).visits[0]; vid = v.vid; expect(v.treat === 'tea' && v.role === 'host', JSON.stringify(v)); await A.shot('04-host-pending');
    await A.leave();
  });
  await step('离开满 10 分钟，车自己出发', async () => {
    await sleep(left + 7 * MIN - Date.now()); await A.open(''); const early = (await A.mp()).visits[0]; expect(early && early.state === 'pending', '不到 10 分钟就出发了 ' + JSON.stringify(early)); await A.leave();
    await sleep(left + 10.7 * MIN - Date.now()); await A.open(''); const v = (await A.mp()).visits[0]; expect(v && v.state === 'travel', '过了 10 分钟还没出发 ' + JSON.stringify(v));
    arrive = v.arrive; expect(arrive - v.depart === 30 * MIN && Math.abs(v.depart - left - 10 * MIN) < MIN, '出发或到达时间不对 ' + JSON.stringify(v)); await A.leave(); return '7 分钟时还没走';
  });
  await step('路上 30 分钟后到达，乙的车停在甲的 3 号位', async () => {
    await sleep(arrive + 0.5 * MIN - Date.now()); await A.open(''); const v = (await A.mp()).visits[0]; expect(v && v.state === 'parked' && v.vid === vid, '到点没停好 ' + JSON.stringify(v));
    expect(v.until - v.arrive >= 120 * MIN && v.until - v.arrive <= 360 * MIN, '停留时长不在 2–6 小时'); await A.start();
    if (await A.page.locator('#goBack').isVisible()) { await sleep(3000); await A.shot('05-host-album'); await A.page.click('#goBack'); }
    await A.page.waitForFunction(() => { const e = G.Guests.list.find((e) => e.p.id === 'g3'); return e.st === 'parked' && e.friend; }, null, { timeout: 30000 });
    const g = await A.page.evaluate(() => G.Guests.list.find((e) => e.p.id === 'g3').g.name); expect(g === nameB, '停的不是乙的车 ' + g); await A.friends(); await A.page.waitForSelector('[data-vstate="parked"]'); await A.shot('06-host-parked'); await A.leave();
  });
  await step('车停了 2 分钟，乙回来：车被叫回，手机画册的底栏里有「读好友来访新收据」，点开就是这次来访', async () => {
    await sleep(arrive + 2.2 * MIN - Date.now()); const p = await B.open(''); await p.waitForFunction(() => G.MP.local().receipts.length === 1, null, { timeout: 120000 }); await B.start();
    const r = (await B.mp()).rc[0]; expect(r.vid === vid && r.role === 'guest' && r.reason === 'guest_back' && r.arrive && r.end > r.arrive && r.stayMin >= 2, '乙的收据不对 ' + JSON.stringify(r));
    await p.waitForSelector('#mpRead', { state: 'visible', timeout: 120000 }); await sleep(3500); await B.shot('07-guest-album');
    const g = await p.evaluate(() => { const R = (s) => document.querySelector(s).getBoundingClientRect(), a = R('.album'), b = R('.albar'), go = R('#goBack'); return { gap: b.top - a.bottom, under: innerHeight - go.bottom, inBook: !!document.querySelector('.album button') }; });
    expect(g.gap >= 0 && g.under >= 0 && g.under <= 24 && !g.inBook, '底栏不在书外、不贴底 ' + JSON.stringify(g));
    await p.click('#mpRead'); const t = await p.locator('#mpReceipts').textContent(); expect(t.includes(nameA) && t.includes(vid.slice(0, 8)), '乙的收据页不对 ' + t); await sleep(1200); await B.shot('08-guest-receipt'); rcB = r; await B.leave(); return '停了 ' + r.stayMin + ' 分钟';
  });
  await step('甲回来也拿到同一来访号的收据，读得到；3 号位空出来了', async () => {
    await A.open(''); await A.page.waitForFunction(() => G.MP.local().receipts.length === 1); const m = await A.mp(), a = m.rc[0], b = rcB; expect(m.rc.length === 1 && a.vid === vid && a.role === 'host' && a.treat === 'tea' && a.postcard === b.postcard && a.stayMin === b.stayMin && !m.visits.length, '甲的收据不对 ' + JSON.stringify(m));
    await A.start(); if (await A.page.locator('#goBack').isVisible()) await A.page.click('#goBack'); await A.friends(); await A.page.click('#mpBook'); const t = await A.page.locator('#mpReceipts').textContent(); expect(t.includes(nameB) && t.includes(vid.slice(0, 8)), '甲的收据页不对 ' + t); await sleep(1200); await A.shot('09-host-receipt'); expect(await A.page.evaluate(() => !G.MP.slotHold('g3')), '3 号位还占着');
  });
} catch (e) { failed = e.message; infra = e instanceof Infra; for (const x of [A, B]) if (x.page) await x.shot('99-fail-' + (x === A ? 'host' : 'guest')).catch(() => {}); }

// 删测试账号：每次都做，走玩家自己的「删除我的在线数据」
for (const x of infra ? [] : [B, A]) {
  if (!x.pid) continue;
  for (let i = 0; i < 4 && !x.gone; i++) try {
    if (!x.page) await x.open('');
    const s = await x.page.evaluate(async () => { const r = await G.MP.deleteMe(); return { s: r.status, pid: localStorage.getItem('vanilo.pid') }; });
    if (s.s !== 200 || s.pid) throw new Error(JSON.stringify(s)); x.gone = true; log('已删除' + x.name + '的测试账号');
  } catch (e) { await sleep(5000); log('✗ 没删掉' + x.name + '的测试账号：' + e.message); }
  if (x.browser) await x.browser.close().catch(() => {});
}
if (infra) { for (const x of [A, B]) await x.browser?.close().catch(() => {}); console.log('\n没跑完（页面打不开，先查网络和机器，不算通过）：' + failed + '\n进度和测试账号都留着，加 RESUME=1 接着跑'); process.exit(3); }
if ([A, B].every((x) => !x.pid || x.gone)) rmSync(PROG, { force: true });
const bad = calls.filter((c) => c.s !== 200), dirty = [A, B].some((x) => x.pid && !x.gone);
if (bad.length) failed = failed || '接口有失败 ' + JSON.stringify(bad.slice(0, 5));
if (errors.length) failed = failed || '页面报错 ' + errors.slice(0, 3).join('；');
if (!calls.some((c) => c.ray)) failed = failed || '接口响应不是 Cloudflare 回的，没测到真实服务端';
if (LOCAL && !['index.html', 'js/ui.js', 'js/mp.js', 'js/away.js'].every((f) => local.has(f))) failed = failed || '没用上本仓库的页面文件';
console.log('\n' + done.join('\n') + '\n真实接口请求 ' + calls.length + ' 次，失败 ' + bad.length + ' 次；页面报错 ' + errors.length + ' 条' + (LOCAL ? '；本仓库页面文件 ' + local.size + ' 个' : '') + '\n' + (failed ? '不通过：' + failed : '通过'));
process.exit(dirty ? 2 : failed ? 1 : 0);
