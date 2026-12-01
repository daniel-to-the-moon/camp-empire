// vanlife 体验版冒烟验收：在真实 Chromium 里打开 /vanlife/，走开场 → 驾驶 → 夜间灯 → 下车 → 收取 → 存档。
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
await step('帧时间可读', async () => { const f = await ev(() => G.fps); expect(Number.isFinite(f) && f > 0, 'fps 无效'); steps.push('  软件渲染 fps≈' + f.toFixed(1) + '（仅供参考，非真机）'); });

console.log(steps.join('\n'));
if (errors.length) console.log('页面错误：\n' + errors.join('\n'));
await browser.close();
process.exit(steps.some((s) => s.startsWith('✗')) || errors.length ? 1 : 0);
