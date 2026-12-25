import { describe, expect, it } from 'vitest';
import src from '../public/vanlife/js/book.js?raw';
import html from '../public/vanlife/index.html?raw';

const G: any = {};
new Function('G', 'window', 'document', src)(G, {}, {});

describe('翻书', () => {
  it('起止都平放，中途一直在书上面，不会穿过书页', () => {
    for (const s of [0, 0.25, 0.5, 0.75, 1]) {
      expect(G.Book.angle(0, s)).toBeCloseTo(0, 5);
      expect(G.Book.angle(1, s)).toBeCloseTo(180, 5);
      let prev = 0;
      for (let p = 0; p <= 1.0001; p += 0.02) { const a = G.Book.angle(Math.min(1, p), s); expect(a).toBeGreaterThanOrEqual(0); expect(a).toBeLessThanOrEqual(180); expect(a).toBeGreaterThanOrEqual(prev - 1e-6); prev = a; }
    }
  });
  it('纸是弯的：前半程外缘领先，后半程外缘落后', () => {
    expect(G.Book.angle(0.25, 1) - G.Book.angle(0.25, 0)).toBeGreaterThan(20);
    expect(G.Book.angle(0.75, 0) - G.Book.angle(0.75, 1)).toBeGreaterThan(20);
  });
  it('点不到翻页层；没有留下旧的封面淡出', () => {
    expect(html).toMatch(/\.bookfx\{[^}]*pointer-events:none/);
    expect(html).not.toMatch(/opencover/);
  });
  it('用到的录音都在', () => {
    const files = Object.keys(import.meta.glob('../public/vanlife/audio/*')).map((p) => p.split('/').pop());
    for (const f of ['page1.mp3', 'page2.mp3', 'page3.mp3', 'bookshut.mp3']) expect(files).toContain(f);
  });
});
