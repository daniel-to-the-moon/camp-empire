import { describe, expect, it } from 'vitest';
import src from '../public/vanlife/js/card.js?raw';
import html from '../public/vanlife/index.html?raw';

const load = (en: boolean, S: any) => {
  const G: any = { S, noteText: (n: any) => n.t }; new Function('G', 'tt', 'document', src)(G, (a: string, b: string) => (en ? b : a), { getElementById: () => null }); return G.Card;
};
const px = { measureText: (t: string) => ({ width: t.length * 10 }) };

describe('露营明信片', () => {
  it('只写今天真发生的事：不要昨天的、不重复、不写拍卡片本身，最多三条', () => {
    const n = (d: number, t: string, id = t) => ({ d, t, p: { id } });
    const C = load(false, { day: 3, diary: [n(2, '昨天'), n(3, '一'), n(3, '二'), n(3, '二'), n(3, '三'), n(3, '四'), n(3, '拍了一张', 'card')] });
    expect(C.lines()).toEqual(['二', '三', '四']);
  });
  it('今天没有日记时不编故事', () => {
    expect(load(false, { day: 1, diary: [], today: { d: 1200 } }).lines()).toEqual(['今天开了 1.2 公里，走走停停。']);
    expect(load(true, { day: 1, diary: [] }).lines()).toEqual(['No rush to do anything today.']);
  });
  it('断行：不丢字、不超宽，句读不放行首，英文不拆词', () => {
    const C = load(false, { day: 1 }), zh = C.wrap(px, '一二三四五，六七八', 50);
    expect(zh).toEqual(['一二三四五，', '六七八']);
    const en = C.wrap(px, 'warm from the sun', 100); expect(en).toEqual(['warm from', 'the sun']);
  });
  it('邮票用最近盖过章的地方，没有就用镜湖', () => {
    expect(load(false, { day: 9, stamps: { mill: 7, lake: 9, hill: 9, town: 9 } }).stampId()).toBe('s_hill');
    expect(load(false, { day: 9, stamps: {} }).stampId()).toBe('s_lake');
  });
  it('英文版没有中文；脚本在 ui.js 之前加载', () => {
    const C = load(true, { day: 1, diary: [], pack: 'xmas' }); expect(C.place() + C.ask() + C.page()).not.toMatch(/[\u4e00-\u9fff]/);
    expect(html.indexOf('js/card.js')).toBeGreaterThan(0); expect(html.indexOf('js/card.js')).toBeLessThan(html.indexOf('js/ui.js'));
  });
});
