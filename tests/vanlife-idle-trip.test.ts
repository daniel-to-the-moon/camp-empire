import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { loadVanlife } from './helpers/vanlife';

vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 });
// TA 自己出门（#320）：30 分钟没动才走、走得到才走、出了营地才算；中途打开能接手；便条照真实行程写
type Any = any;
const MIN = 60e3, H = 60 * MIN, D0 = new Date(2027, 0, 4, 9, 0, 0).getTime();
let G: Any, now = D0;
const at = (ms: number) => { now = ms; vi.setSystemTime(ms); };
beforeAll(() => { vi.useFakeTimers({ toFake: ['Date'], now: D0 }); G = loadVanlife(); });
afterAll(() => { vi.useRealTimers(); });

const inp = { th: 0, st: 0, brake: false, run: false };
/** 和 main.js 的一帧同样的先后 */
const frame = (dt = 1 / 30) => {
  at(now + dt * 1000); Object.assign(inp, { th: 0, st: 0, brake: false, run: false });
  G.Outing.step(dt, inp, true); G.Auto.tick(dt, inp, !G.Cam.inside);
  const drive = G.Me.mode === 'drive'; G.Car.update(dt, inp, drive); if (!drive) G.Me.update(dt, inp); G.Outing.settle(); G.Guests.update(dt); G.Car.doorTick(dt);   // 车门在 draw3d 里走
};
const run = (sec: number, stop: () => Any, each?: () => void) => { let s = 0; for (; s < sec && !stop(); s += 1 / 30) { frame(); if (each) each(); } return s; };
/** 回到一个干净的开头：车在家位或指定的地方，人站在旁边 */
const fresh = (o: Any = {}) => {
  const C = G.Car, Me = G.Me, hp = G.W.pitches[0], S = G.S; G.Outing.end(); G.Auto.stop(); at(o.now ?? D0);
  const v = o.van ?? hp; C.place(v.x, v.z, v.yaw); C.awningOpen = false; S.fuel = 80; S.stats.dist = 5; S.guideDone = S.started = true; S.receipts = []; S.rv.plug = false; S.stamps = {};
  S.away = { seed: 7, story: { n: 7, day: '2026-1-1', pick: {}, seen: 7, end: 0 } }; S.lastSeen = now; G.UI.modal = null; G.Cam.inside = 0; G.Act = null; G.snapReq = null; G.toasts.length = 0; G.Away.ret = null; G.W.push && (G.dynCircles.length = 0);
  Me.tr = null; Me.vel = 0; const p = o.me; if (p === 'drive') Me.mode = 'drive'; else { Me.mode = 'walk'; Me.x = p ? p.x : 5.2; Me.z = p ? p.z : 1; Me.y = Me.groundY(Me.x, Me.z); }
  G.Outing.touch(); return C;
};
const away = () => G.S.away;

describe('多久没动才出门', () => {
  it('开着没动：29 分钟不走，30 分钟走；动一下重新算', () => {
    fresh(); at(D0 + 29 * MIN); G.Outing.watch(); expect(G.Outing.on()).toBe(false);
    at(D0 + 30 * MIN); G.Outing.watch(); expect(G.Outing.on()).toBe(true); expect(away().trip).toBe(null);
    G.Outing.touch(); expect(G.Outing.on()).toBe(false); at(now + 29 * MIN); G.Outing.watch(); expect(G.Outing.on()).toBe(false); at(now + MIN); G.Outing.watch(); expect(G.Outing.on()).toBe(true); G.Outing.touch();
  });
  it('切到后台、关掉页面：同样 29 分钟不走、30 分钟走', () => {
    for (const how of ['hidden', 'closed']) for (const [m, k] of [[29, null], [30, 'out']] as const) {
      fresh(); at(D0 + m * MIN); const r = how === 'hidden' ? G.Outing.wake(D0, now) : G.Away.onReturn(D0, now);
      expect([how, m, r && r.k]).toEqual([how, m, k]); expect(!!away().trip).toBe(!!k); if (k) expect(away().trip.dep).toBe(D0 + 30 * MIN);
    }
    expect(G.Away.sent.filter((e: string) => /^vl_return/.test(e)).length).toBe(0);   // 沙盒不发；切后台也不算一次回来
  });
  it('开车、骑鹿、搭车、弹琴、一起做事、拍照、自己开、在面板里打字：都不算没动', () => {
    const idle = (set: () => void, undo: () => void) => { fresh(); set(); at(D0 + 31 * MIN); G.Outing.watch(); const on = G.Outing.on(); undo(); G.Outing.watch(); return on || G.Outing.on(); };
    const Me = G.Me, back = () => { Me.mode = 'walk'; };
    expect(idle(() => { Me.mode = 'drive'; G.Car.v = 5; }, () => { back(); G.Car.v = 0; })).toBe(false);
    for (const m of ['deer', 'ride']) expect(idle(() => { Me.mode = m; }, back)).toBe(false);
    expect(idle(() => { G.Act = {}; }, () => { G.Act = null; })).toBe(false); expect(idle(() => { G.Guitar.on = true; }, () => { G.Guitar.on = false; })).toBe(false);
    expect(idle(() => { G.snapReq = () => {}; }, () => { G.snapReq = null; })).toBe(false); expect(idle(() => { G.Auto.on = true; }, () => { G.Auto.on = false; })).toBe(false);
  });
  it('油不够、引导没做完、已经有一趟在外面：不走', () => {
    for (const set of [() => { G.S.fuel = 14; }, () => { G.S.guideDone = false; }, () => { away().trip = { v: 1, st: 'out', stops: ['lake'], ev: [], dep: 0, end: 1e15 }; }]) { fresh(); G.Away.st(); set(); at(D0 + 40 * MIN); G.Outing.watch(); expect(G.Outing.on()).toBe(false); }
  });
});

describe('一趟多久', () => {
  it('办两件事约 2 小时；第一章只办一件；事情都落在行程里，同一份存档算两次一样', () => {
    fresh(); const kinds = new Set<string>();
    for (let i = 0; i < 60; i++) {
      const t = G.Away.plan(G.S, D0 + i * 47 * MIN, 0), jobs = t.ev.filter((e: Any) => e.k !== 'flat'); expect((t.end - t.dep) / MIN).toBe(120); expect(jobs.length).toBe(2); expect(jobs.filter((e: Any) => e.k === 'gift').length).toBe(1);
      for (const e of t.ev) { kinds.add(e.k); expect(e.t).toBeGreaterThan(t.dep); expect(e.t).toBeLessThan(t.end); expect(G.Away.line(e).length).toBeGreaterThan(4); }
      expect(JSON.stringify(G.Away.plan(G.S, D0 + i * 47 * MIN, 0))).toBe(JSON.stringify(t));
    }
    expect(kinds.has('hut')).toBe(true); const one = G.Away.plan(G.S, D0, 1); expect((one.end - one.dep) / MIN).toBe(75); expect(one.ev.length).toBe(1);
  });
  it('看日出、看日落、听林子：按真正办那件事的时段算，只去一处时也要先算上找小东西的 45 分钟（#324 审查）', () => {
    fresh(); const part: Any = { hill: 'dawn', lake: 'dusk', woods: 'night' }; let one = 0;
    for (let i = 0; i < 400; i++) {
      const t = G.Away.plan(G.S, D0 + i * 47 * MIN, 0), e = t.ev.find((x: Any) => x.k !== 'flat' && x.k !== 'gift'), g = t.ev.find((x: Any) => x.k === 'gift'); const i2 = e ? e.i : t.stops.length > 1 ? 1 - g.i : 0;
      const end = e ? e.t : t.arr[i2] + (t.stops.length > 1 ? 45 : 90) * MIN, hit = part[t.stops[i2]] === G.Away.k.partOf(end - 22.5 * MIN);
      expect([i, t.stops[i2], !!e && e.k === 'scene']).toEqual([i, t.stops[i2], hit]); if (hit && t.stops.length === 1) one++;
    }
    expect(one).toBeGreaterThan(3);
  });
  it('以前存下、还在路上的行程：照自己的时间走，人在家位边上，时间到了回来', () => {
    fresh(); const t = { v: 1, from: D0 - H, dep: D0 - 0.5 * H, end: D0 + 3 * H, stops: ['lake', 'hill'], ev: [{ k: 'gift', at: 'lake', i: 0, g: 0, t: D0 }], st: 'out', want: 'any' };
    away().trip = JSON.parse(JSON.stringify(t)); at(D0 + MIN); expect(G.Away.onReturn(D0, now).k).toBe('out'); expect(G.Outing.on()).toBe(false); expect(G.Me.mode).toBe('walk'); expect(away().trip.end).toBe(t.end);
    expect(G.Outing.noteText()).toContain('镜湖'); at(D0 + 3 * H + 1); expect(G.Away.onReturn(D0 + MIN, now).k).toBe('back'); expect(away().last.stops).toEqual(['lake', 'hill']); expect(away().last.ev.length).toBe(1); expect(G.Outing.noteText()).toBe('');
  });
});

describe('走出营地', () => {
  /** 开到出营地为止，顺便量：一步多远、车身离别人的车和走路的人多近、有没有进树里 */
  const leave = () => {
    const C = G.Car, Me = G.Me; let step = 0, board = 0, van = 99, man = 99, solid = 0, px = 0, pz = 0, pm = '';
    const s = run(300, () => !G.Outing.on() || G.Outing.out(), () => {
      const P = Me.mode === 'drive' ? C : Me; const mv = Math.hypot(P.x - px, P.z - pz); if (pm === Me.mode) { if (Me.tr) board = Math.max(board, mv); else step = Math.max(step, mv); }   // 上车那一跳是原来的动作，另量 px = P.x; pz = P.z; pm = Me.mode; if (Me.mode !== 'drive') return;
      for (const o of [-1.7, 0, 1.7]) { const x = C.x + Math.sin(C.yaw) * o, z = C.z + Math.cos(C.yaw) * o, q = G.W.push(x, z, 0.9); solid = Math.max(solid, Math.hypot(q[0], q[1]));
        for (const c of G.dynCircles) van = Math.min(van, Math.hypot(c.x - x, c.z - z) - c.r - 1.05);
        for (const e of G.Guests.list) if (e.st === 'parked' && e.rt && e.hx != null) man = Math.min(man, Math.hypot(e.hx - x, e.hz - z)); }
    });
    return { s, step, board, van, man, solid };
  };
  it('营地里停着三辆车、有人走动：走到车边、收帐子拔电、开出去，一路连续，不碰人不碰车不碰树；油和里程不变', () => {
    for (const id of ['g1', 'g2', 'g3']) G.park(id);
    const C = fresh(); G.S.rv.plug = true; C.awningOpen = true; let horn = 0; const h = C.horn; C.horn = () => { horn++; }; at(D0 + 30 * MIN); G.Outing.watch();
    const r = leave(); C.horn = h; expect(G.Outing.out()).toBe(true); expect(G.W.inCamp(C.x, C.z)).toBe(false); expect(horn).toBe(1); expect(C.awningOpen).toBe(false); expect(G.S.rv.plug).toBe(false);
    expect(r.step).toBeLessThan(0.45); expect(r.board).toBeLessThan(0.7); expect(r.van).toBeGreaterThan(0); expect(r.man).toBeLessThan(99); expect(r.man).toBeGreaterThan(1.3); expect(r.solid).toBeLessThan(0.05); expect(G.S.fuel).toBe(80); expect(G.S.stats.dist).toBe(5);
    const t = away().trip; expect(Math.abs(t.dep - now)).toBeLessThan(100); expect(t.end - t.dep).toBe(120 * MIN);
  });
  it('出营地前一动就接着玩，不算出门；出了营地动键盘不算，点「我来开」立刻交还，车不挪位置', () => {
    const C = fresh({ me: 'drive' }); at(D0 + 30 * MIN); G.Outing.watch(); run(6, () => false); expect(G.Outing.on()).toBe(true); G.Outing.touch();
    expect(G.Outing.on()).toBe(false); expect(G.Auto.on).toBe(false); expect(away().trip).toBe(null); expect(away().last).toBe(null);
    fresh({ me: 'drive' }); at(D0 + 30 * MIN); G.Outing.watch(); leave(); run(3, () => false); G.Outing.touch(); expect(G.Outing.key('w')).toBe(true); expect(G.Outing.out()).toBe(true);
    const x = C.x, z = C.z, v = C.v; expect(G.Outing.key('e')).toBe(true); expect(G.Outing.on()).toBe(false); expect([C.x, C.z, C.v]).toEqual([x, z, v]); expect(G.Auto.on).toBe(false); expect(away().trip).toBe(null); expect(away().last.how).toBe('found');
  });
  it('车停在镜湖、旧镇、云岭垭口：人从营地走得到，开得走', () => {
    for (const id of ['lake', 'shop', 'pass']) {
      const p = G.PLACES()[id]; fresh({ van: p, me: { x: 1, z: 2 } }); at(D0 + 30 * MIN); G.Outing.watch(); const r = leave();
      expect([id, G.Outing.out()]).toEqual([id, true]); expect(r.step).toBeLessThan(0.45); expect(r.board).toBeLessThan(0.7);
    }
  });
  it('有人在车前：停下等，让开了接着走；一直不让就不出门，车留在原地', () => {
    const C = fresh({ me: 'drive' }), R = G.Routines, b = R.blocks; at(D0 + 30 * MIN); G.Outing.watch(); run(20, () => Math.abs(C.v) > 2); expect(Math.abs(C.v)).toBeGreaterThan(2);
    R.blocks = () => true; run(5, () => false); expect(Math.abs(C.v)).toBeLessThan(0.1); expect(G.Outing.on()).toBe(true); R.blocks = b; run(60, () => G.Outing.out()); expect(G.Outing.out()).toBe(true);
    fresh({ me: 'drive' }); at(D0 + 30 * MIN); R.blocks = () => true; G.Outing.watch(); run(200, () => !G.Outing.on()); R.blocks = b; expect(G.Outing.on()).toBe(false); expect(away().trip).toBe(null); expect(Math.hypot(C.x - G.W.pitches[0].x, C.z - G.W.pitches[0].z)).toBeLessThan(3);
    expect(G.toasts.join()).not.toMatch(/卡住|过不去|没让开/);
  });
  it('走不到车边（隔着河）：不出门，人和车都不动', () => {
    const m = G.PLACES().mill, C = fresh({ van: m, me: { x: 1, z: 2 } }); at(D0 + 30 * MIN); G.Outing.watch(); run(300, () => !G.Outing.on());
    expect(G.Outing.on()).toBe(false); expect(away().trip).toBe(null); expect(Math.hypot(C.x - m.x, C.z - m.z)).toBeLessThan(0.1);
  });
});

describe('中途打开', () => {
  it('画面在 TA 那边，看得见在办哪件；办完一件记一句；到点自己开回家位停好', () => {
    const C = fresh(), hp = G.W.pitches[0]; at(D0 + 40 * MIN); const r = G.Away.onReturn(D0, now), t = r.t; expect(r.k).toBe('out'); expect(G.Outing.out()).toBe(true); expect(Math.hypot(C.x - hp.x, C.z - hp.z)).toBeGreaterThan(20);
    at(t.arr[0] + MIN); expect(G.Outing.status()).toMatch(/^在.+：.+/); run(30, () => G.Me.mode === 'walk' && !G.Me.tr); expect(G.Me.mode).toBe('walk');
    const e = t.ev.find((x: Any) => x.k !== 'flat'); at(e.t - 500); run(2, () => false); expect(G.toasts.join()).toContain(G.Away.line(e));
    // 直接跳到最后一站快回家的时候：切走再回来那样重摆一次
    const first = vi.fn(), f0 = G.firstTime; G.firstTime = first;
    G.Outing.wake(now, t.end - 2.2 * MIN); at(t.end - 2.2 * MIN); let step = 0, x = C.x, z = C.z; const s = run(400, () => !G.Outing.on(), () => { step = Math.max(step, Math.hypot(C.x - x, C.z - z)); x = C.x; z = C.z; });
    G.firstTime = f0; expect(first).not.toHaveBeenCalled(); expect(s).toBeLessThan(400); expect(step).toBeLessThan(0.6); expect(away().last.how).toBe('home'); expect(away().trip).toBe(null); expect(Math.hypot(C.x - hp.x, C.z - hp.z)).toBeLessThan(0.6); expect(Math.abs(G.angDiff(C.yaw, hp.yaw))).toBeLessThan(0.1);
    expect(away().last.ev.length).toBe(t.ev.length); expect(away().box.length).toBe(1); expect(G.S.fuel).toBe(80);
    at(now + 60 * MIN); G.Outing.watch(); expect(G.Outing.on()).toBe(false);   // 一直没人动：一次离开只出一趟，和关掉页面一样
  });
  it('回来时营地里正有车进出：先在外面等，不顶牛、不擦碰，最后都停得回家位', () => {
    const L = G.Guests.list, keep = G.random; let near = 99, waited = 0;
    ['lake', 'hill', 'woods', 'shop'].forEach((id, n) => {
      G.random = G.rng(300 + n); for (const g of ['g1', 'g2', 'g3']) G.park(g).t = 500; const e = L[n % 3]; e.t = 9 * n;
      const C = fresh(); G.Away.st(); away().trip = { v: 2, from: D0, dep: D0, end: D0 + 7 * MIN, arr: [D0 + 1], stops: [id], ev: [{ k: 'gift', at: id, i: 0, g: 0, t: D0 + 2 }], st: 'out' }; at(D0 + 5.2 * MIN); G.Outing.view(away().trip, now);
      run(250, () => !G.Outing.on(), () => { if (G.Auto.hold) waited++; if (G.Me.mode === 'drive') for (const c of G.dynCircles) for (const k of [-1.7, 0, 1.7]) near = Math.min(near, Math.hypot(C.x + Math.sin(C.yaw) * k - c.x, C.z + Math.cos(C.yaw) * k - c.z) - c.r); });
      expect([id, away().last && away().last.how]).toEqual([id, 'home']); expect(Math.hypot(C.x - G.W.pitches[0].x, C.z - G.W.pitches[0].z)).toBeLessThan(0.6);
    });
    G.random = keep; expect(near).toBeGreaterThan(1.05);
  });
  it('切走时在外面、回来时已经到点：停回家位，人在车上', () => {
    fresh(); at(D0 + 60 * MIN); const t = G.Away.onReturn(D0, now).t; run(20, () => false); at(t.end + 5 * MIN); expect(G.Outing.wake(D0 + 61 * MIN, now).k).toBe('back');
    expect(G.Outing.on()).toBe(false); expect(G.Me.mode).toBe('drive'); expect(Math.hypot(G.Car.x - G.W.pitches[0].x, G.Car.z - G.W.pitches[0].z)).toBeLessThan(0.1);
  });
});

describe('家位木牌上的便条', () => {
  it('地点和时段跟着这趟走，没出门就没有；点木牌能放大', () => {
    fresh(); expect(G.Outing.noteText()).toBe(''); expect(G.Poke.targets().some((q: Any) => q.id === 'awnote')).toBe(false);
    for (const h of [0, 5, 8, 12, 15, 21]) { fresh({ now: D0 + h * H }); const from = now; at(from + 45 * MIN); const t = G.Away.onReturn(from, now).t, s = G.Outing.noteText(); for (const id of t.stops) expect(s).toContain(G.Away.spot(id).name); expect(s).toContain(G.Away.k.PART[G.Away.k.partOf(t.end)]()); }
    expect(G.Poke.targets().some((q: Any) => q.id === 'awnote')).toBe(true); let html = ''; const o = G.UI.open; G.UI.open = (_: string, x: string) => { html = x; }; G.Outing.openNote(); G.UI.open = o; expect(html).toContain(G.Outing.noteText());
    G.Outing.take(); expect(G.Outing.noteText()).toBe('');
  });
});
