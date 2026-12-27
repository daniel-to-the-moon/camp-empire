import { describe, expect, it, vi } from 'vitest';
import { loadVanlife } from './helpers/vanlife';
import game from '../public/vanlife/js/game.js?raw';

vi.setConfig({ testTimeout: 60_000 });
// 「换几件」：做完的留着，只换没做的；导航不再指着换掉的事。取 game.js 里的真函数来跑。
const from = game.indexOf('  G.rollWishes = ');
const body = game.slice(from, game.indexOf('  let questCool', from));
type Wish = { day: number; list: string[]; done: Record<string, boolean>; born?: Record<string, number>; pre?: Record<string, number> };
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
    const d6 = next({ ...d5, list: ['pier', 'drive', 'wood'], born: { pier: 3, drive: 4, wood: 5 } }, 6); expect(d6.list.slice(0, 2)).toEqual(['drive', 'wood']); expect(d6.list).not.toContain('pier');   // 栈桥满三天，换掉，当天不再抽回来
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
    // 指着柴走到半路，别处已经捡够了：不等这一捆捡起来就改指火塘
    S.wood = 1; const t2 = of('sit').target(); G.setNav(t2, 'x', 'w_sit'); S.wood = 3; G.navTick({ x: 0, z: 0 }, true); expect(G.navTo.x).toBe(W.FIRE.x); G.setNav(null);
  });
  it('柴带满了：捡柴那件事改指火塘、写明先用掉，导航能收起', () => {
    const G = loadVanlife(), S = G.S, W = G.W, wood = G.WISHES.find((x: { id: string }) => x.id === 'wood');
    S.fireUntil = -1; S.wood = 2; S.today = {}; S.wish = { day: S.day, list: ['wood', 'pier', 'greet'], done: {} };
    const t = wood.target(); expect(W.woodSpots).toContain(t); G.setNav(t, 'x', 'w_wood');
    S.wood = G.woodCap(); G.navTick({ x: t.x, z: t.z }, true);   // 站在柴跟前也捡不起来
    expect(G.navTo.spot).toBe(null); expect(G.navTo.x).toBe(W.FIRE.x); expect(wood.target()).toBe(W.FIRE); expect(wood.hint(S.today)).toContain('柴带满了，先去火塘生火');
    G.navTick({ x: W.FIRE.x + 2, z: W.FIRE.z }, true); expect(G.navTo).toBe(null);
    S.fireUntil = G.now() + 5; expect(wood.hint(S.today)).toContain('等火灭了');
    S.wood -= 3; expect(W.woodSpots).toContain(wood.target()); expect(wood.hint(S.today)).toBe('');
  });
  it('攒了一半的捡柴、兜风跟着过夜；卡片上的「今天开了几公里」只算今天', () => {
    const G = loadVanlife(), S = G.S, of = (id: string) => G.WISHES.find((x: { id: string }) => x.id === id);
    S.day = 4; S.today = { w: 2, d: 300 }; S.wish = { day: 4, list: ['wood', 'drive', 'greet'], done: {}, born: { wood: 4, drive: 4, greet: 4 } };
    S.day = 5; G.rollWishes(); let w = S.wish as Wish;
    expect(w.list).toEqual(['wood', 'drive', 'greet']); expect(w.pre).toEqual({ wood: 2, drive: 300 }); expect(S.today).toEqual({});
    expect(of('wood').hint(S.today)).toContain('2 / 3'); expect(of('drive').hint(S.today)).toContain('300 / 500'); expect(of('wood').done(S.today)).toBe(false);
    G.ev('dist', 150); G.rollWishes(true, true); w = S.wish as Wish;   // 同一天「换几件」：三件都没做完又不够换时留下的，进度还在
    for (const id of w.list) expect(w.pre![id] || 0).toBe(id === 'wood' ? 2 : id === 'drive' ? 300 : 0);
    S.wish = { day: 5, list: ['wood', 'drive', 'greet'], done: {}, born: { wood: 4, drive: 4, greet: 4 }, pre: { wood: 2, drive: 300 } };
    G.ev('wood'); expect(of('wood').done(S.today)).toBe(true); G.ev('dist', 100); expect(S.today.d).toBe(250); expect(of('drive').done(S.today)).toBe(true);
    S.today = { w: 0, d: 150 }; S.day = 6; G.rollWishes(); w = S.wish as Wish; expect(w.pre).toEqual({ wood: 2, drive: 450 });   // 第三天接着攒；捡柴昨天没动，数不丢
    S.wish = { day: 6, list: ['wood', 'drive', 'greet'], done: {}, born: { wood: 4, drive: 4, greet: 4 }, pre: { wood: 2, drive: 450 } }; S.day = 7; G.rollWishes(); w = S.wish as Wish;
    expect(w.list).not.toContain('wood'); expect(w.pre).toEqual({});   // 满三天撤下，进度一起清
    // 旧存档没有 pre：照样留下，今天的数从昨天那份接上
    S.today = { w: 1 }; S.wish = { day: 7, list: ['wood', 'pier', 'greet'], done: {} }; S.day = 8; G.rollWishes(); expect((S.wish as Wish).pre).toEqual({ wood: 1 });
  });
});
