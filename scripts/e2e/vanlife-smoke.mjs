// vanlife 体验版冒烟验收：在真实 Chromium 里打开 /vanlife/，走开场 → 驾驶 → 夜间灯 → 下车 → 收取 → 存档，
// 再逐项回归 v0.2/v0.3 的行为（导航朝向、加油、来访车让行、后视镜与倒车影像、通知、手机布局等）。
// 用法：node scripts/e2e/vanlife-smoke.mjs [地址]，默认 http://127.0.0.1:4173/vanlife/
// 截图写到 E2E_ARTIFACTS/vanlife/，任一步失败或有页面错误则退出码非 0。
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const url = process.argv[2] || 'http://127.0.0.1:4173/vanlife/';
const out = join(process.env.E2E_ARTIFACTS || 'e2e-artifacts', 'vanlife');
mkdirSync(out, { recursive: true });
const errors = [], steps = [];
const browser = await chromium.launch({ ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}), args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(`console.error: ${m.text()}`); });
await page.route('**/fonts.googleapis.com/**', (r) => r.abort());
const shot = (n) => page.screenshot({ path: join(out, n + '.png') });
const ev = (fn, a) => page.evaluate(fn, a);
async function step(name, fn) { try { await fn(); steps.push('✓ ' + name); } catch (e) { steps.push('✗ ' + name + '：' + e.message); } }
const expect = (c, msg) => { if (!c) throw new Error(msg); };

await page.goto(url); await page.waitForTimeout(1500);
await step('开场面板与 WebGL2', async () => { expect(await page.locator('#goStart').isVisible(), '没有开场按钮'); expect(await ev(() => !!G.R.gl), 'WebGL2 未初始化'); await shot('01-start'); });
await step('出发', async () => { await page.click('#goStart'); await page.waitForTimeout(500); expect(await ev(() => G.playing), '未进入游戏'); });
await step('驾驶 40 m 完成第一步主线', async () => {
  const r = await ev(() => { const C = G.Car; for (let i = 0; i < 260; i++) { C.update(0.033, { th: 1, st: 0, brake: false }, true); G.questTick(0.033); } return { q: G.S.quest, v: C.v }; });
  expect(r.q >= 1, '主线没推进'); expect(r.v > 5, '车速过低 ' + r.v);
  await page.keyboard.down('w'); await page.waitForTimeout(1500); await page.keyboard.up('w'); await shot('02-follow');
});
await step('转向灯随方向闪', async () => { const on = await ev(() => { const C = G.Car; let seen = false; for (let i = 0; i < 60; i++) { C.update(0.033, { th: 1, st: 1, brake: false }, true); if (C.sigL && C.blinkOn) seen = true; } return seen; }); expect(on, '左转向灯没亮'); });
await step('夜间大灯自动亮', async () => { const on = await ev(() => { G.S.clock = 22; G.env = G.Env.compute(22); const C = G.Car; for (let i = 0; i < 10; i++) C.update(0.033, { th: 1, st: 0, brake: false }, true); return C.headOn; }); expect(on, '大灯未亮'); await page.waitForTimeout(400); await shot('03-night'); });
await step('座舱视角', async () => { await ev(() => { G.S.clock = 10; G.goHome(); }); await page.keyboard.press('v'); await page.waitForTimeout(500); expect(await ev(() => G.Cam.mode === 1), '未切到座舱'); await shot('04-cockpit'); await page.keyboard.press('v'); await page.keyboard.press('v'); });
await step('下车、收取铁皮罐', async () => {
  const r = await ev(() => { const C = G.Car; for (let i = 0; i < 30; i++) C.update(0.033, { th: 0, st: 0, brake: true }, true); G.Me.exitVan(); G.S.pending = 120; const g0 = G.S.gold; G.collect(); return { mode: G.Me.mode, d: G.S.gold - g0 }; });
  expect(r.mode === 'walk', '没下车'); expect(r.d === 120, '收取金额不对 ' + r.d); await page.waitForTimeout(400); await shot('05-onfoot');
});
await step('存档写入', async () => { expect(await ev(() => { G.save(); return !!localStorage.getItem('manmankai.save.v1'); }), '无存档'); });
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
    const keep = Math.random; Math.random = G.rng(7); const C = G.Car, cx = C.x, cz = C.z; C.place(G.W.SHOP.x, G.W.SHOP.z, 0); const meMode = G.Me.mode; G.Me.mode = 'drive';
    const L = G.Guests.list; for (const e of L) { e.st = 'empty'; e.g = null; e.t = 0.1 + L.indexOf(e) * 0.3; }
    let worst = 0, arrivals = 0, leaves = 0; const still = new Map();
    for (let i = 0; i < 12000; i++) {
      const before = L.map(e => e.st); G.Guests.update(0.1);
      L.forEach((e, k) => { if (before[k] === 'empty' && e.st === 'arriving') arrivals++; if (before[k] === 'leaving' && e.st === 'empty') leaves++; const mv = e.st === 'arriving' || e.st === 'leaving'; const t = mv && e.v === 0 ? (still.get(e) || 0) + 0.1 : 0; still.set(e, t); worst = Math.max(worst, t); });
    }
    Math.random = keep; C.place(cx, cz, C.yaw); G.Me.mode = meMode; return { worst, arrivals, leaves };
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
  const ok = await ev(() => { G.UI.snapURL = 'data:image/gif;base64,R0lGODlhAQABAAAAACw='; G.UI.openBook(5); G.UI.openBook(5); const im = document.getElementById('snap'); const r = !!im && im.src.startsWith('data:image') && im.style.display !== 'none'; G.UI.close(); G.UI.snapURL = null; return r; });
  expect(ok, '卡片被刷新清掉');
});
await step('通知进右上角手机（#147 桌面）', async () => {
  await ev(() => G.UI.toast('测试通知：桌面手机'));
  const r = await ev(() => { const b = document.getElementById('toasts').getBoundingClientRect(); return { has: document.getElementById('toasts').classList.contains('has'), right: innerWidth - b.right, w: b.width, pe: getComputedStyle(document.getElementById('toasts')).pointerEvents }; });
  expect(r.has && r.right < 40 && r.w < 300 && r.pe === 'none', JSON.stringify(r)); await shot('06-phone-toast');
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
await step('挂倒挡弹出倒车影像，松开后收起', async () => {
  await page.keyboard.down('s'); await page.waitForTimeout(900);
  const on = await ev(() => ({ vis: !document.getElementById('rearPip').hidden, pip: !!G.R.rear.pip, rev: G.Dash.rev }));
  await shot('08-reverse-cockpit');
  await page.keyboard.up('s'); await ev(() => { const C = G.Car; for (let i = 0; i < 40; i++) C.update(0.033, { th: 0, st: 0, brake: true }, true); });
  await page.waitForTimeout(600);
  const off = await ev(() => document.getElementById('rearPip').hidden);
  expect(on.vis && on.pip && on.rev, '倒车影像没出现 ' + JSON.stringify(on)); expect(off, '倒车影像没收起');
  await ev(() => { G.Cam.mode = 2; G.Cam.cycle(); });
});
await step('倒车雷达能测到车尾障碍', async () => {
  const d = await ev(() => { const C = G.Car; C.place(0, -10, 0); const keep = G.dynCircles.slice(); G.dynCircles.length = 0; G.dynCircles.push({ x: 0, z: -10 - 2.85 - 1.5, r: 0.5 }); const d = G.Dash.scanRear(); G.dynCircles.length = 0; keep.forEach(o => G.dynCircles.push(o)); return d; });
  expect(d > 0.5 && d < 1.4, '雷达读数 ' + d);
});
await step('步行起停与奔跑', async () => {
  const r = await ev(() => { const Me = G.Me, C = G.Car; C.place(0, -10, 0); Me.mode = 'walk'; Me.x = 4; Me.z = -10; Me.vel = 0; for (let i = 0; i < 30; i++) Me.update(0.033, { th: 1, st: 0, run: false }); const walk = Me.sp; for (let i = 0; i < 40; i++) Me.update(0.033, { th: 1, st: 0, run: true }); const run = Me.sp; for (let i = 0; i < 40; i++) Me.update(0.033, { th: 0, st: 0, run: false }); const stop = Me.sp; Me.mode = 'drive'; return { walk, run, stop }; });
  expect(r.walk > 2 && r.run > 5.5 && r.stop < 0.1, JSON.stringify(r));
});
await step('补给站说明与限速参数一致（#139）', async () => {
  const t = await ev(() => G.UPGRADES.find(u => u.id === 'susp').desc());
  expect(t.includes(Math.round(10.5 * 3.6) + ' → ' + Math.round(13 * 3.6)), t);
});
await step('手机竖屏：单条半透明通知、喇叭/招手键名、座舱数字车速不被按钮盖住（#136 #138 #147）', async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const m = await ctx.newPage(); m.on('pageerror', (e) => errors.push(`pageerror(mobile): ${e.message}`));
  await m.goto(url); await m.waitForTimeout(1500); await m.click('#goStart'); await m.waitForTimeout(500);
  const r = await m.evaluate(async () => {
    G.UI.close(); G.UI.toast('第一条'); G.UI.toast('第二条'); G.UI.toast('新车型！测试的湖青低顶房车到了', 'good');
    const vis = [...document.querySelectorAll('#plist .toast')].filter(t => getComputedStyle(t).display !== 'none').length;
    const bg = getComputedStyle(document.querySelector('#plist .toast:last-child')).backgroundColor;
    G.Me.mode = 'drive'; G.Cam.mode = 0; G.Cam.cycle(); G.UI.hudT = 0; await new Promise(r => setTimeout(r, 400));
    const tf = document.getElementById('tF').textContent, sp = document.getElementById('vSpeed').getBoundingClientRect(), g = document.getElementById('gear').getBoundingClientRect();
    const hit = (el, r) => { const h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!h && (h === el || el.contains(h) || h.closest('#dash') != null); };
    return { vis, bg, tf, speed: hit(document.getElementById('vSpeed'), sp), gear: hit(document.getElementById('gear'), g) };
  });
  await m.screenshot({ path: join(out, '09-mobile-cockpit.png') }); await ctx.close();
  expect(r.vis === 1, '手机同时显示 ' + r.vis + ' 条'); expect(/rgba\(.*0\.\d+\)/.test(r.bg), '通知不是半透明 ' + r.bg); expect(r.tf === '喇叭', '驾车时按钮写 ' + r.tf); expect(r.speed && r.gear, '车速或挡位被盖住 ' + JSON.stringify(r));
});
await step('帧时间可读', async () => { const f = await ev(() => G.fps); expect(Number.isFinite(f) && f > 0, 'fps 无效'); steps.push('  软件渲染 fps≈' + f.toFixed(1) + '（仅供参考，非真机）'); });

console.log(steps.join('\n'));
if (errors.length) console.log('页面错误：\n' + errors.join('\n'));
await browser.close();
process.exit(steps.some((s) => s.startsWith('✗')) || errors.length ? 1 : 0);
