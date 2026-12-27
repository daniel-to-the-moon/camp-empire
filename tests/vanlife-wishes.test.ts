import { describe, expect, it, vi } from 'vitest';
import { loadVanlife } from './helpers/vanlife';
import game from '../public/vanlife/js/game.js?raw';

vi.setConfig({ testTimeout: 60_000 });
// 「换几件」：做完的留着，只换没做的；导航不再指着换掉的事。取 game.js 里的真函数来跑。
const from = game.indexOf('  G.rollWishes = ');
const body = game.slice(from, game.indexOf('  let questCool', from));
type Wish = { day: number; list: string[]; done: Record<string, boolean>; born?: Record<string, number> };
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
  it('没做完的留到第三天，做完的换新；放久了再回来全部重来', () => {
    const G = loadVanlife(), next = (wish: Wish, day: number) => { G.S.day = day; G.S.wish = wish; G.rollWishes(); return G.S.wish as Wish; };
    const w: Wish = { day: 4, list: ['pier', 'greet', 'drive'], done: { greet: true }, born: { pier: 3, greet: 4, drive: 4 } };
    const d5 = next(w, 5); expect(d5.list.slice(0, 2)).toEqual(['pier', 'drive']); expect(new Set(d5.list).size).toBe(3); expect(d5.done).toEqual({}); expect(d5.born!.pier).toBe(3); expect(d5.born![d5.list[2]]).toBe(5);
    const d6 = next({ ...d5, list: ['pier', 'drive', 'wood'], born: { pier: 3, drive: 4, wood: 5 } }, 6); expect(d6.list.slice(0, 2)).toEqual(['drive', 'wood']);   // 栈桥满三天，换掉
    expect(next({ ...w, born: undefined }, 5).list.slice(0, 2)).toEqual(['pier', 'drive']);   // 旧存档没有 born
    expect(Object.values(next(w, 9).born!)).toEqual([9, 9, 9]);
  });
  it('还做不了的写出下一步；导航跟着下一步走，走到跟前才收起', () => {
    const G = loadVanlife(), S = G.S, W = G.W, of = (id: string) => G.WISHES.find((x: { id: string }) => x.id === id), hint = (id: string) => of(id).hint(S.today);
    S.fireUntil = -1; S.wood = 1; S.today = {}; expect(hint('sit')).toContain('先捡 3 捆柴'); expect(W.woodSpots).toContain(of('sit').target());
    S.clock = 12; expect(hint('dusk')).not.toBe(''); S.clock = 18; expect(hint('dusk')).toBe('');
    const t = of('sit').target(); G.setNav(t, 'x', 'w_sit'); G.navTick({ x: t.x, z: t.z }, true); expect(G.navTo.x).toBe(t.x);   // 柴还没捡起来，不收
    t.gone = 1; G.navTick({ x: t.x, z: t.z }, true); expect(W.woodSpots).toContain(G.navTo.spot); expect(G.navTo.spot).not.toBe(t);
    G.navTo.spot.gone = 1; S.wood = 3; G.navTick({ x: t.x, z: t.z }, true); expect(G.navTo.x).toBe(W.FIRE.x); expect(hint('sit')).toBe('');
    G.navTick({ x: W.FIRE.x + 8, z: W.FIRE.z }, true); expect(G.navTo).not.toBe(null); G.navTick({ x: W.FIRE.x + 8, z: W.FIRE.z }, false); expect(G.navTo).toBe(null);
    G.setNav(W.FIRE, 'x', 'w_sit'); G.navTick({ x: W.FIRE.x + 3, z: W.FIRE.z }, true); expect(G.navTo).toBe(null);
  });
});
