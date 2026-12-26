import { describe, expect, it } from 'vitest';
import game from '../public/vanlife/js/game.js?raw';

// 「换几件」：做完的留着，只换没做的；导航不再指着换掉的事。取 game.js 里的真函数来跑。
const from = game.indexOf('  G.rollWishes = ');
const body = game.slice(from, game.indexOf('  let questCool', from));
type Wish = { day: number; list: string[]; done: Record<string, boolean> };
function roll(wish: Wish, nav: string, swap: boolean, ids = 'abcdef', onceIds = 'xyz') {
  let cleared = 0;
  const G = {
    S: { day: 2, today: {}, stickers: {}, wish }, UI: {}, navTo: { k: nav }, setNav: () => { cleared++; },
    WISHES: [...[...ids].map((id) => ({ id, done: () => false })), ...[...onceIds].map((id) => ({ id, once: 1, done: () => false }))],
    rollWishes: (_keep: boolean, _swap: boolean) => {},
  };
  new Function('G', 'rnd', body)(G, Math.random);
  G.rollWishes(true, swap);
  return { wish: G.S.wish, cleared };
}

describe('今天想做的事', () => {
  it('换几件：做完的留着勾，没做的都换掉，导航跟着清', () => {
    for (let i = 0; i < 200; i++) {
      const r = roll({ day: 2, list: ['x', 'a', 'b'], done: { a: true } }, 'w_b', true);
      expect(r.wish.list[0]).toBe('a'); expect(new Set(r.wish.list).size).toBe(3);
      expect(r.wish.list).not.toContain('b'); expect(r.wish.list).not.toContain('x');
      expect(r.wish.done).toEqual({ a: true }); expect(r.cleared).toBe(1);
    }
  });
  it('三件都做完就不动；自己选的导航不清', () => {
    const r = roll({ day: 2, list: ['x', 'a', 'b'], done: { x: true, a: true, b: true } }, 'shop', true);
    expect(r.wish.list).toEqual(['x', 'a', 'b']); expect(r.cleared).toBe(0);
  });
  it('可换的不够时留下原来的，仍是三件', () => {
    const r = roll({ day: 2, list: ['a', 'b', 'c'], done: {} }, '', true, 'abcd', '');
    expect(r.wish.list[0]).toBe('d'); expect(new Set(r.wish.list).size).toBe(3);
  });
  it('新的一天全部重来', () => {
    const r = roll({ day: 1, list: ['x', 'a', 'b'], done: { a: true } }, '', false);
    expect(r.wish.done).toEqual({}); expect(r.wish.list.length).toBe(3);
  });
});
