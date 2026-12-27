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
  it('人在车厢里不出发，说明原因；出来就能走', () => {
    const G = boot(), at = G.PLACES().lake; G.Cam.inside = 1; expect(G.autoGo(at)).toBe(false); expect(G.Auto.why).toBe('inside'); expect(G.Auto.on).toBe(false);
    G.Cam.inside = 0; expect(G.autoGo(at)).toBe(true);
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
  it('前面有人有车：一直踩住不顶上去，让开了接着走，15 秒不让就交还；倒车时车尾有东西也不退', () => {
    const G = boot(), A = G.Auto, C = G.Car, at = G.PLACES().lake, inp = { th: 0, st: 0, brake: false, run: false };
    const step = (n: number, each?: () => void) => { for (let k = 0; k < n && A.on; k++) { Object.assign(inp, { th: 0, st: 0, brake: false, run: false }); A.tick(1 / 30, inp, true); C.update(1 / 30, inp, true); if (each) each(); } };
    G.autoGo(at); step(120); expect(A.on).toBe(true); expect(Math.abs(C.v)).toBeGreaterThan(2);
    const onPath = (r: number) => { const p = A.path.slice(A.i).find((q: number[]) => Math.hypot(q[0] - C.x, q[1] - C.z) > 10); return { x: p[0], z: p[1], r }; };   // 摆在要走的路上
    const ob = onPath(1.15); G.dynCircles.push(ob); let near = 99, push = 0;
    step(300, () => { const d = Math.hypot(ob.x - C.x, ob.z - C.z); near = Math.min(near, d); if (inp.th > 0 && d < 6) push++; });   // 10 秒
    expect(A.on).toBe(true); expect(push).toBe(0); expect(near).toBeGreaterThan(1.75 + 1.08 + 1.15); expect(Math.abs(C.v)).toBeLessThan(0.3);
    G.dynCircles.length = 0; step(60); expect(A.on).toBe(true); expect(C.v).toBeGreaterThan(1);   // 让开了，接着走
    const ob2 = onPath(0.4); G.dynCircles.push(ob2); push = 0; near = 99;
    step(600, () => { const d = Math.hypot(ob2.x - C.x, ob2.z - C.z); near = Math.min(near, d); if (inp.th > 0 && d < 6) push++; });
    expect(A.on).toBe(false); expect(A.why).toBe('stuck'); expect(push).toBe(0); expect(near).toBeGreaterThan(1.75 + 1.08 + 0.4);
    G.dynCircles.length = 0; G.autoGo(at); A.back = 1; G.dynCircles.push({ x: C.x - Math.sin(C.yaw) * 4.5, z: C.z - Math.cos(C.yaw) * 4.5, r: 0.4 }); step(1); expect(inp.th).toBe(0); expect(inp.brake).toBe(true);
  });
  it('跟着导航出发的：取消或另选目的地就停，快到时导航自己收起不算取消；直接给目的地的不看导航', () => {
    const G = boot(), A = G.Auto, P = G.PLACES(), go = () => ({ th: 0, st: 0, brake: false, run: false });
    G.setNav(P.lake, 'x', 'p_lake'); expect(G.autoGo()).toBe(true); G.setNav(null); A.tick(0.03, go(), true); expect(A.on).toBe(false); expect(A.why).toBe('stop');
    G.setNav(P.lake, 'x', 'p_lake'); G.autoGo(); G.setNav(P.shop, 'y', 'p_shop'); A.tick(0.03, go(), true); expect(A.on).toBe(false); expect(A.why).toBe('stop');
    G.setNav(P.lake, 'x', 'p_lake'); G.autoGo(); G.setNav(P.lake, 'x', 'p_lake'); A.tick(0.03, go(), true); expect(A.on).toBe(true);   // 同一个地方重设一次，不算改
    A.stop(); G.setNav(P.shop, 'y', 'p_shop'); expect(G.autoGo(P.lake)).toBe(true); G.setNav(null); A.tick(0.03, go(), true); G.setNav(P.gate, 'z', 'p_gate'); A.tick(0.03, go(), true); expect(A.on).toBe(true); expect(A.to).toBe(P.lake);
    A.stop(); G.setNav(P.gate, 'z', 'p_gate'); G.autoGo(); let cleared = 0; run(G, 60, () => { G.navTick(G.Car, false); if (!G.navTo && !cleared) cleared = Math.hypot(P.gate.x - G.Car.x, P.gate.z - G.Car.z); });
    expect(cleared).toBeGreaterThan(8); expect(A.why).toBe('arrive'); expect(Math.hypot(P.gate.x - G.Car.x, P.gate.z - G.Car.z)).toBeLessThan(cleared);
  });
  it('Vanilo.go 的 id：不带前缀先当地点，wish: 只当便签上的事；两边重名的只有 fire、ford', () => {
    const G = boot(), k = (id: string) => { const d = G.goDest(id); return d ? d[2] : d; };
    expect(Object.keys(G.PLACES()).filter((id) => G.WISHES.some((w: any) => w.id === id)).sort()).toEqual(['fire', 'ford']);
    G.S.wood = 0; G.S.fireUntil = -1; expect(k('fire')).toBe('p_fire'); expect(G.goDest('fire')[0].x).toBe(G.PLACES().fire.x); expect(k('wish:fire')).toBe('w_fire'); expect(G.W.woodSpots).toContain(G.goDest('wish:fire')[0]);
    expect(k('ford')).toBe('p_ford'); expect(k('wish:ford')).toBe('w_ford'); expect(k('lake')).toBe('p_lake'); expect(k('wood')).toBe('w_wood'); expect(k('wish:wood')).toBe('w_wood');
    expect(k('wish:lake')).toBe(null); expect(k('nowhere')).toBe(null); expect(k('drive')).toBe(false); expect(k('wish:card')).toBe(false);
  });
});
