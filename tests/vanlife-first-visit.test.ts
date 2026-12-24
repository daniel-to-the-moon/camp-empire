// #252 首访统计：第一次停好车、第一次收罐子，每份存档各一次；老存档不补发。真正发出的请求在 scripts/e2e/vanlife-smoke.mjs 里拦。
import { describe, expect, it, vi } from 'vitest';
import { loadVanlife } from './helpers/vanlife';

type Any = any;
vi.setConfig({ testTimeout: 60_000 });
const count = (G: Any, ev: string) => G.Away.sent.filter((x: string) => x === ev).length;
/** 开出家位再开回来：前半真的用油门，回程直接摆回车位（不走 place） */
function driveOutAndBack(G: Any) {
  const C = G.Car, hp = G.W.pitches[0];
  G.Me.mode = 'drive';
  for (let i = 0; i < 40 && Math.hypot(C.x - hp.x, C.z - hp.z) <= 6.5; i++) G.step(0.25, 1);
  expect(Math.hypot(C.x - hp.x, C.z - hp.z)).toBeGreaterThan(6);
  C.x = hp.x; C.z = hp.z; C.yaw = hp.yaw; C.v = 0; C.steer = 0;
  G.step(2);
}

describe('#252 首访统计', () => {
  it('停好车：新档停在家位不算，被「回营地」送回来不算，自己开回来算，只记一次', () => {
    const G = loadVanlife(), C = G.Car;
    G.Me.mode = 'drive'; G.step(3);
    expect(count(G, 'vl_first_park')).toBe(0);
    G.step(4, 1); G.goHome(); G.step(12);
    expect(C.atHome).toBe(true);
    expect(count(G, 'vl_first_park')).toBe(0);
    driveOutAndBack(G);
    expect(count(G, 'vl_first_park')).toBe(1);
    driveOutAndBack(G);
    expect(count(G, 'vl_first_park')).toBe(1);
  });
  it('收罐子：空罐不算，第一次收到金币算，只记一次', () => {
    const G = loadVanlife();
    G.S.pending = 0; G.collect();
    expect(count(G, 'vl_first_collect')).toBe(0);
    G.S.pending = 40; G.collect(); G.S.pending = 40; G.collect();
    expect(count(G, 'vl_first_collect')).toBe(1);
  });
});
