import { describe, expect, it, vi } from 'vitest';
import { loadVanlife } from './helpers/vanlife';

vi.setConfig({ testTimeout: 60_000 });
// 自己开过去（#299）：只推摇杆，走原来的物理；真的开到、走到，不瞬移、不比手动快
describe('vanlife 自己开过去 / 走过去', () => {
  const boot = () => { const G: any = loadVanlife(), hp = G.W.pitches[0]; G.playing = true; G.UI.modal = null; G.S.fuel = 100; G.Me.tr = null; G.Me.mode = 'drive'; G.Car.place(hp.x, hp.z, hp.yaw); G.Car.v = 0; return G; };
  const run = (G: any, max: number, each?: () => void) => {
    const inp = { th: 0, st: 0, brake: false, run: false }, A = G.Auto, P = A.who(); let s = 0, top = 0, step = 0;
    while (A.on && s < max) { Object.assign(inp, { th: 0, st: 0, brake: false, run: false }); const x = P.x, z = P.z; A.tick(1 / 30, inp, true); if (G.Me.mode === 'drive') G.Car.update(1 / 30, inp, true); else G.Me.update(1 / 30, inp); step = Math.max(step, Math.hypot(P.x - x, P.z - z)); top = Math.max(top, Math.abs(G.Car.v)); if (each) each(); s += 1 / 30; }
    return { s, top, step };
  };
  it('从家位开到镜湖再走两步：一路连续，到了就停', () => {
    const G = boot(), at = G.PLACES().lake, f = G.S.fuel; expect(G.autoGo(at)).toBe(true); const r = run(G, 120);
    expect(G.Auto.why).toBe('arrive'); expect(Math.hypot(G.Car.x - at.x, G.Car.z - at.z)).toBeLessThan(12); expect(r.top).toBeLessThan(12); expect(r.step).toBeLessThan(0.6); expect(G.S.fuel).toBeLessThan(f);
    G.Me.mode = 'walk'; G.Me.x = G.Car.x + Math.cos(G.Car.yaw) * 1.9; G.Me.z = G.Car.z - Math.sin(G.Car.yaw) * 1.9; G.autoGo(at); run(G, 40); expect(G.Auto.why).toBe('arrive'); expect(Math.hypot(G.Me.x - at.x, G.Me.z - at.z)).toBeLessThan(1.6);
  });
  it('一碰方向就交还；开着面板不动；没油、没路说明原因', () => {
    const G = boot(), at = G.PLACES().lake, go = () => ({ th: 0, st: 0, brake: false, run: false }); G.autoGo(at);
    const idle = go(); G.Auto.tick(0.03, idle, false); expect(idle.th).toBe(0); expect(G.Auto.on).toBe(true);
    G.Auto.tick(0.03, { ...go(), st: 1 }, true); expect(G.Auto.on).toBe(false); expect(G.Auto.why).toBe('hand');
    expect(G.autoGo(G.PLACES().mill)).toBe(false); expect(G.Auto.why).toBe('noroad'); G.S.fuel = 0; expect(G.autoGo(at)).toBe(false); expect(G.Auto.why).toBe('fuel');
    G.S.fuel = 100; G.autoGo(at); G.S.fuel = 0; G.Auto.tick(0.03, go(), true); expect(G.Auto.on).toBe(false); expect(G.Auto.why).toBe('fuel');   // 半路没油：停手，不当成卡住
    G.S.fuel = 100; G.Me.mode = 'deer'; expect(G.autoGo(at)).toBe(false); expect(G.Auto.why).toBe('busy');   // 骑着驯鹿不接手
  });
  it('捡柴：车开到柴跟前，捡掉一捆跟着导航去下一捆，捡够就停；火塘走不进去，贴到跟前也算到', () => {
    const G = boot(), S = G.S, W = G.W, A = G.Auto, wood = G.WISHES.find((x: any) => x.id === 'wood');
    // main.js interactions 里的捡柴、导航和便签，照着跑一遍
    const each = () => { const P = A.who(), drive = G.Me.mode === 'drive'; for (const w of W.woodSpots) if (!w.gone && Math.hypot(w.x - P.x, w.z - P.z) < (drive ? 2.5 : 1.8)) { w.gone = true; S.wood++; G.ev('wood'); } G.navTick(P, !drive); G.questTick(1 / 30); };
    S.wood = 0; S.fireUntil = -1; S.today = {}; S.wish = { day: S.day, list: ['wood', 'pier', 'greet'], done: {} };
    G.setNav(wood.target(), wood.t, 'w_wood'); expect(G.navTo.spot).not.toBe(null); expect(G.autoGo()).toBe(true); run(G, 150, each);
    expect(S.wood).toBe(3); expect(S.wish.done.wood).toBe(true); expect(A.on).toBe(false); expect(A.why).toBe('arrive'); expect(G.navTo).toBe(null);
    G.Me.mode = 'walk'; G.Me.x = W.FIRE.x + 9; G.Me.z = W.FIRE.z - 6; G.setNav(W.FIRE, 'x', 'w_sit'); expect(G.autoGo()).toBe(true); run(G, 40, each);
    expect(A.why).toBe('arrive'); expect(Math.hypot(G.Me.x - W.FIRE.x, G.Me.z - W.FIRE.z)).toBeLessThan(3);
  });
});
