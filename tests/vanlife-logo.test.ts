import { describe, expect, it } from 'vitest';
import html from '../public/vanlife/index.html?raw';
import ui from '../public/vanlife/js/ui.js?raw';

// logo 是图片：页面和脚本里写到的每一张都要真的在 public/vanlife/img 里，旧的矢量图形不能再被引用。
const files = Object.keys(import.meta.glob('../public/vanlife/img/*')).map((p) => p.split('/').pop());

describe('logo', () => {
  it('用到的图都在', () => {
    const used = [...(html + ui).matchAll(/img\/([\w-]+\.(?:webp|png))/g)].map((m) => m[1]);
    expect(new Set(used)).toEqual(new Set(['logo.webp', 'logo.png', 'icon.webp', 'favicon-32.png', 'favicon-64.png', 'apple-touch-icon.png']));
    for (const f of used) expect(files).toContain(f);
  });
  it('没有留下旧图形的引用', () => {
    expect(html + ui).not.toMatch(/lgCrown|lgWord|--lg-/);
  });
  it('游玩画面的顶栏里没有 logo（#288）', () => {
    const hud = html.slice(html.indexOf('<div id="hud">'), html.indexOf('<div id="modal"')); expect(hud).not.toMatch(/logo|brand/);
  });
});
