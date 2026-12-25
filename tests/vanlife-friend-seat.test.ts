// 好友位（#236）：甲不在时留给好友的 3 号位，离线回放不再塞本地车；甲回来时好友车已经到了，就直接停在位上（2026-12-25 真实验收发现）
import { describe, expect, it } from 'vitest';
import { loadVanlife } from './helpers/vanlife';

const VISIT = { vid: 'a'.repeat(32), state: 'parked', slot: 'g3', card: { name: 1, model: 'low', paint: 0 } };
const mp = (hold: boolean) => ({ slotHold: (s: string) => hold && s === 'g3', friendFor: () => null, guestOf: (v: any) => ({ name: '乙', variant: 0, paint: 'mist', ch: 1, cards: [], up: {}, stay: 1e5, friend: v.vid }) });

describe('留给好友的车位', () => {
  it('离开两天：原来停着的走完就空着；没有预留时照旧有车来往', () => {
    for (const hold of [true, false]) {
      const G = loadVanlife(); G.MP = mp(hold); const e = G.park('g3'); e.t = 60;
      const sum = G.catchUp(48 * G.GAME_HOUR), n = sum.events.filter((v: any) => v.pitch === 'g3').length;
      if (hold) { expect(e.st).toBe('empty'); expect(n).toBe(1); } else expect(n).toBeGreaterThan(1);
      expect(sum.events.some((v: any) => v.pitch === 'g1')).toBe(true);
    }
  });
  it('位上还有本地车时，好友车直接停好，本地车的停车费照收一次', () => {
    const G = loadVanlife(); G.MP = mp(true); const e = G.park('g3'), n = G.S.receipts.length;
    expect(G.Guests.seatFriend('g3', VISIT)).toBe(true);
    expect([e.st, e.friend, e.x, e.z]).toEqual(['parked', VISIT.vid, e.p.x, e.p.z]);
    expect(G.S.receipts.length).toBe(n + 1);
    expect(G.Guests.seatFriend('g3', VISIT)).toBe(false); expect(G.S.receipts.length).toBe(n + 1);
  });
});
