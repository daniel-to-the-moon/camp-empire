// 车顶探照灯（public/vanlife/js/drive.js 的 toggleSearch / searchTick）：买了才有、U 开关、耗生活电、没电自己熄、不影响大灯。画面在 scripts/e2e/vanlife-smoke.mjs 里截图。
import { describe, expect, it } from 'vitest';
import { loadVanlife } from './helpers/vanlife';

type Any = any;
const night = (G: Any) => { G.env = { ...G.env, night: 1 }; G.Me.mode = 'drive'; G.S.clock = 23; G.S.rv.plug = false; };
const lit = (G: Any) => { const e = { ...G.env, night: 1, spotOn: 0, spotDir: [0, 0, 1], spotPos: [0, -100, 0] }; G.Car.draw(e, false); return e; };

describe('车顶探照灯', () => {
  it('没买打不开；补给站花 750 金装上，钱不够不扣', () => {
    const G = loadVanlife(), C = G.Car; night(G); C.toggleSearch(); expect(C.searchOn()).toBe(false);
    G.S.gold = 700; G.buy('search'); expect(!!G.S.up.search).toBe(false); expect(G.S.gold).toBe(700);
    G.S.gold = 800; G.buy('search'); expect(G.S.up.search).toBe(1); expect(G.S.gold).toBe(50); C.toggleSearch(); expect(C.searchOn()).toBe(true);
  });
  it('比大灯亮、从车顶照出去，跟着方向转；关掉后还给大灯', () => {
    const G = loadVanlife(), C = G.Car; night(G); G.S.up.search = 1; C.headOn = true; C.yaw = 0; C.steer = 0; const head = lit(G);
    C.toggleSearch(); const a = lit(G); expect(a.spotOn).toBeGreaterThan(head.spotOn * 2); expect(a.spotPos[1]).toBeGreaterThan(head.spotPos[1] + 1); expect(a.spotDir[1]).toBeLessThan(0);
    C.steer = 0.5; expect(lit(G).spotDir[0]).toBeGreaterThan(a.spotDir[0] + 0.2); C.steer = 0; C.toggleSearch(); expect(lit(G).spotOn).toBeCloseTo(head.spotOn);
  });
  it('耗电：开着每小时 12%，关着和下车后不耗；没电自己熄，大灯照亮，空电再开也打不开', () => {
    const G = loadVanlife(), C = G.Car, r = G.S.rv; night(G); G.S.up.search = 1; r.batt = 100; G.rvTick(1); expect(r.batt).toBe(100);
    C.toggleSearch(); for (let i = 0; i < 10; i++) G.rvTick(0.1); expect(r.batt).toBeCloseTo(88); G.Me.mode = 'walk'; G.rvTick(1); expect(r.batt).toBeCloseTo(88); expect(C.search).toBe(false);
    G.Me.mode = 'drive'; C.toggleSearch(); for (let i = 0; i < 80; i++) G.rvTick(0.1); expect(r.batt).toBe(0); expect(C.searchOn()).toBe(false); C.toggleSearch(); expect(C.searchOn()).toBe(false);
    C.headOn = true; expect(lit(G).spotOn).toBeGreaterThan(1);
  });
});
