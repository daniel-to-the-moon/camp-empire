// #236 好友（多人在线 M1）客户端的纯逻辑：营地名、明信片与服务端一致、名片 → 好友车。
// public/vanlife/js/mp.js 是浏览器里的普通脚本（挂在全局 G 上），这里用 node:vm 装一个最小的 G 跑它；联网与画面在 scripts/e2e/mp-smoke.mjs。
import { describe, expect, it } from 'vitest';
// @ts-expect-error functions/ 是纯 JS
import { POSTCARDS, pickPostcard } from '../functions/_mp/core.js';
import SRC from '../public/vanlife/js/mp.js?raw';
// @ts-expect-error 仓库不装 @types/node
import vm from 'node:vm';

type Any = any;

function load(en = false) {
  const G: Any = {
    EN: en,
    SANDBOX: false,
    VAN: { VARIANTS: [{ id: 'low' }, { id: 'high' }, { id: 'brow' }] },
    PAINTS: [{ id: 'mist', c: '#6a98b8' }, { id: 'sage', c: '#8fb08a' }, { id: 'persimmon', c: '#e58a4e' }],
    S: { variant: 2, paint: 'sage' },
  };
  const ctx = vm.createContext({ G, tt: (zh: string, e: string) => (en ? e : zh), crypto: globalThis.crypto, document: {}, localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, location: { search: '' } });
  vm.runInContext(SRC, ctx);
  return G.MP;
}

describe('#236 营地名（名片里只有 0–9999 的编号）', () => {
  it('10000 个编号对应 10000 个不同的中文营地名，英文也一样', () => {
    for (const en of [false, true]) {
      const MP = load(en);
      const names = new Set<string>();
      for (let n = 0; n < 10000; n++) names.add(MP.campName(n));
      expect(names.size).toBe(10000);
    }
  });
  it('同一编号名字固定；越界夹到范围内；三角旗是首字', () => {
    const MP = load();
    expect(MP.campName(1234)).toBe(MP.campName(1234));
    expect(MP.campName(-5)).toBe(MP.campName(0));
    expect(MP.campName(123456)).toBe(MP.campName(9999));
    expect(MP.flagChar(0)).toBe(MP.campName(0).charAt(0));
    expect(MP.campName(0)).toBe('松风坡营地');
  });
});

describe('#236 明信片与服务端同一组', () => {
  it('客户端的 12 句与 functions/_mp/core.js 的 POSTCARDS 同 id、同中文', () => {
    const MP = load();
    expect(Object.keys(MP.POSTCARDS).sort()).toEqual(Object.keys(POSTCARDS).sort());
    for (const k of Object.keys(POSTCARDS)) expect(MP.postcardText(k)).toBe(POSTCARDS[k]);
  });
  it('服务端可能挑出的每一张，客户端都有字', () => {
    const MP = load(true);
    for (const treat of ['tea', 'chairs', 'fire', 'none'])
      for (const stay of [10, 90, 5 * 60 + 1].map((m) => m * 60_000))
        for (const vid of ['0'.repeat(32), 'f'.repeat(32)]) expect(MP.postcardText(pickPostcard(vid, treat, stay))).not.toBe('');
  });
});

describe('#236 名片 → 好友车', () => {
  it('车型 id、车漆编号换成本地的车型序号和车漆 id；不认识的车型退回高顶', () => {
    const MP = load();
    const g = MP.guestOf({ vid: 'a'.repeat(32), card: { name: 7, model: 'brow', paint: 2 } });
    expect(g).toMatchObject({ name: MP.campName(7), variant: 2, paint: 'persimmon', friend: 'a'.repeat(32), cards: [] });
    expect(g.ch).toBeGreaterThanOrEqual(1);
    expect(g.ch).toBeLessThanOrEqual(4);
    expect(MP.variantOf('nope')).toBe(1);
    expect(MP.paintOf(200)).toBe('mist');
  });
  it('接口没开时不占车位：没有来访数据就不留好友位', () => {
    const MP = load();
    expect(MP.slotHold('g3')).toBe(false);
    MP.on = true;
    MP.data = { visits: [{ vid: 'b'.repeat(32), role: 'host', slot: 'g3', state: 'travel', card: { name: 1, model: 'high', paint: 0 } }] };
    expect(MP.slotHold('g3')).toBe(true);
    expect(MP.friendFor('g3')).toBe(null);
    MP.data.visits[0].state = 'parked';
    expect(MP.friendFor('g3').vid).toBe('b'.repeat(32));
    MP.data.visits[0].role = 'guest'; // 我是来客：我的营地不留位
    expect(MP.slotHold('g3')).toBe(false);
    MP.data.visits[0].role = 'host';
    MP.on = false; // 接口不可用：什么都不留
    expect(MP.slotHold('g3')).toBe(false);
  });
});

describe('v0.12.2 离开营地也要报到', () => {
  it('在营地里每 60 秒拉一次；开出营地后每 5 分钟一次，短于服务端判「离开」的 10 分钟；后台页面不拉', () => {
    const G: Any = { EN: false, SANDBOX: false, VAN: { VARIANTS: [] }, PAINTS: [], S: {}, UI: {}, playing: true, Me: { mode: 'drive' }, Car: { x: 0, z: 0 }, W: { inCamp: () => false } };
    const document: Any = { hidden: false };
    vm.runInContext(SRC, vm.createContext({ G, document, tt: (zh: string) => zh, crypto: globalThis.crypto, localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, location: { search: '' } }));
    const MP = G.MP;
    let n = 0;
    MP.pull = () => { n++; MP.pollT = 0; };
    MP.on = true;
    const run = (sec: number) => { n = 0; MP.pollT = 0; for (let i = 0; i < sec; i++) MP.tick(1); return n; };
    expect(run(599)).toBe(1);
    G.W.inCamp = () => true;
    expect(run(599)).toBe(9);
    // 人走出营地、车还停在营地里：照样每 60 秒
    G.Me = { mode: 'walk', x: 500, z: 0 };
    G.W.inCamp = (x: number) => x < 100;
    expect(run(599)).toBe(9);
    document.hidden = true;
    expect(run(900)).toBe(0);
  });
});
