// 表情轮验收截图：桌面（长按 F 打开）与手机竖屏，各拍默认和选中第 2 格（同机位）。
// 用法：node scripts/e2e/emote-wheel-shots.mjs [地址] [输出目录] [前缀]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
const url = process.argv[2] || 'http://127.0.0.1:4173/vanlife/';
const out = process.argv[3] || 'e2e-artifacts/emote-wheel'; const pre = process.argv[4] || '';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
async function run(name, ctxOpt, open) {
  const page = await browser.newPage(ctxOpt);
  await page.route('**/fonts.googleapis.com/**', (r) => r.abort());
  await page.goto(url + '?skip=1'); await page.waitForTimeout(1200);
  await page.click('#goStart').catch(() => {}); await page.waitForTimeout(600);
  await page.evaluate(() => { G.endGuide && G.endGuide(true); const C = G.Car; for (let i = 0; i < 20; i++) C.update(0.033, { th: 0, st: 0, brake: true }, true); G.Me.exitVan(); G.S.clock = 15; });
  await page.waitForTimeout(500); await open(page); await page.waitForTimeout(450);
  await page.evaluate(() => { clearTimeout(G.UI.wheelT); });
  const box = await page.evaluate(() => { const r = document.querySelector('#wheel').getBoundingClientRect(); return { x: r.x - 40, y: r.y - 40, width: r.width + 80, height: r.height + 80 }; });
  await page.screenshot({ path: join(out, pre + name + '.png'), clip: box });
  await page.screenshot({ path: join(out, pre + name + '-full.png') });
  const b = await page.evaluate(() => { const r = document.querySelectorAll('#wheel [data-e]')[1].getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  await page.mouse.move(b[0], b[1]); await page.waitForTimeout(300);
  await page.screenshot({ path: join(out, pre + name + '-sel.png'), clip: box });
  await page.screenshot({ path: join(out, pre + name + '-sel-full.png') });
  await page.close();
}
await run('desktop', { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2, locale: 'zh-CN' }, async (p) => {
  await p.keyboard.down('f'); await p.waitForFunction(() => !!G.UI.wheel); await p.keyboard.up('f');
});
await run('mobile', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: 'zh-CN' }, async (p) => {
  await p.evaluate(() => G.UI.openWheel());
});
await browser.close();
