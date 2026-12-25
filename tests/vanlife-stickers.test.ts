import { describe, expect, it } from 'vitest';
import src from '../public/vanlife/js/stickers.js?raw';
import game from '../public/vanlife/js/game.js?raw';
import html from '../public/vanlife/index.html?raw';

const load = (en: boolean) => { const G: any = {}; const doc = { getElementById: () => ({}) }; new Function('G', 'tt', 'document', src)(G, (a: string, b: string) => (en ? b : a), doc); return G.Stickers; };

describe('复古贴纸', () => {
  it('每件会发贴纸的事都有自己的一枚，画面各不相同', () => {
    const S = load(false), ids = ['day1', ...[...game.slice(game.indexOf('G.WISHES = ['), game.indexOf('G.rollWishes = ')).matchAll(/\{ id: '(\w+)',(?: once: 1,)? t: tt\(.*done: /g)].map((m) => m[1])];
    expect(ids).toHaveLength(18);
    expect([...S.keys].sort()).toEqual([...ids].sort());
    expect(new Set(ids.map((k) => S.svg(k))).size).toBe(18);
  });
  it('英文版没有中文，还没拿到的只有虚线框', () => {
    const S = load(true);
    for (const k of S.keys) { expect(S.svg(k)).not.toMatch(/[\u4e00-\u9fff]/); expect(S.svg(k)).not.toMatch(/NaN|undefined/); expect(S.svg(k, true)).toContain('stroke-dasharray'); expect(S.svg(k, true)).not.toContain('<text'); }
  });
  it('手机不让系统自己放大字，画册高度跟着可见屏幕走', () => {
    expect(html).toContain('-webkit-text-size-adjust:100%'); expect(html).toContain('max-height:calc(100dvh - 20px)');
  });
});
