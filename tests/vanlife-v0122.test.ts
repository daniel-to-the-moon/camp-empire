// v0.12.2 修的缺陷：每条都先在 v0.12.1 上复现过。
import { describe, expect, it, vi } from 'vitest';
import { loadVanlife } from './helpers/vanlife';

type Any = any;
vi.setConfig({ testTimeout: 60_000 });   // 每条都要重建一次山谷，再推进几十秒游戏时间

describe('v0.12.2 回营地', () => {
  it('喝茶时点「回营地」：茶局收掉，之后一直坐在驾驶座上', () => {
    const G = loadVanlife(), e = G.park('g1', 1);
    G.Me.mode = 'walk'; G.Me.x = e.cx + 1; G.Me.z = e.cz;
    G.S.rv.fresh = 100;
    G.teaOk = () => true;
    expect(G.teaStart(e)).toBe(true);
    G.step(3);
    expect(G.Me.mode).toBe('sit');
    G.goHome();
    for (let i = 0; i < 60; i++) { G.step(1); expect(G.Me.mode).toBe('drive'); }
    expect(G.Act).toBe(null);
  });
  it('拖车在路上时不能回家位，最后停在修车厂', () => {
    const G = loadVanlife(), C = G.Car;
    C.place(0, -60, 0); G.S.fuel = 0; G.Me.mode = 'drive'; G.step(0.1);
    expect(G.Gar.call()).toBe(true);
    G.step(1); G.goHome(); G.step(0.1);
    expect(Math.hypot(C.x, C.z + 60)).toBeLessThan(2);
    for (let i = 0; i < 120 && G.Gar.busy(); i++) G.step(1);
    expect(G.Gar.busy()).toBe(false);
    expect(G.Gar.atGarage(C.x, C.z)).toBe(true);
  });
});

describe('v0.12.2 露营者', () => {
  it('一起做事时切到后台、车位换了人：这一场收掉，不记到新来的人头上', () => {
    const G = loadVanlife(), e = G.park('g1', 1);
    G.Me.mode = 'walk'; G.Me.x = e.cx + 1; G.Me.z = e.cz;
    G.teaOk = () => true; G.teaStart(e); G.step(1);
    const teas = () => G.S.diary.filter((n: Any) => n.k === 'tea').length, was = teas(), old = e.g;
    for (let i = 0; i < 40 && !(e.st === 'parked' && e.g !== old); i++) G.catchUp(60);
    expect(e.g).not.toBe(old);
    G.step(30);
    expect(G.Act).toBe(null);
    expect(G.Me.mode).toBe('walk');
    expect(teas()).toBe(was);
  });
  it('一起做过的事在重开页面后仍写进来访收据', () => {
    const G = loadVanlife(), e = G.park('g1');
    e.met = true; e.story = { r: 0, c: 1, n: e.g.name };
    G.Guests.store(); G.S = JSON.parse(JSON.stringify(G.S)); G.Guests.init();
    const f = G.Guests.list.find((x: Any) => x.p.id === 'g1');
    G.Guests.settle(f);
    expect(G.S.receipts[0].story).toEqual({ r: 0, c: 1, n: f.g.name });
  });
  it('同一位露营者第二次喝茶：路书没写，就不说「记进路书」', () => {
    const G = loadVanlife(), e = G.park('g1', 1);
    const tea = () => { G.toasts.length = 0; e.t = 600; G.Me.mode = 'walk'; G.teaOk = () => true; expect(G.teaStart(e)).toBe(true); for (let i = 0; i < 90 && G.Act; i++) G.step(1); return G.toasts.some((t: string) => t.startsWith('记进路书')); };
    expect(tea()).toBe(true);
    expect(tea()).toBe(false);
  });
  it('放下吉他、听众还没走时接了火边的邀请：占着那个座位的听众先回去', () => {
    const G = loadVanlife(), a = G.park('g1'), b = G.park('g2'), F = G.W.FIRE, Gt = G.Guitar;
    G.Me.mode = 'walk'; G.Me.x = F.x; G.Me.z = F.z + 4;
    expect(Gt.join(a)).toBe(true);
    Object.assign(a.act, { ph: 'do', leaveT: 30 }); a.hx = a.act.gm.x; a.hz = a.act.gm.z;
    b.invite = { r: G.RULES.findIndex((r: Any) => r.id === 'A6'), c: 3 };
    expect(G.actStart(b)).toBe(true);
    expect(G.Act.kind).toBe('fire');
    expect(a.act.ph).toBe('home');
  });
  it('弹吉他时，听众不会坐到已经有人的火塘座位上', () => {
    let overlap = 0;
    for (let s = 0; s < 4; s++) {
      const G = loadVanlife(100 + s), F = G.W.FIRE, M = G.Me, c = G.Guitar.crate();
      G.S.clock = 18.5; G.S.fireUntil = G.now() + 10;
      for (const p of ['g1', 'g2', 'g3', 'love']) G.park(p, s % 2);
      M.mode = 'walk'; M.x = c.x + 0.8; M.z = c.z - 0.6;
      G.step(30); G.Guitar.start();
      const seated = (e: Any) => { if (e.act) return e.act.listen && e.act.ph === 'do'; const q = e.rt && e.rt.q[e.rt.i]; return q && q.k === 'do' && q.pose === 'sit'; };
      for (let i = 0; i < 60; i++) {
        G.step(1);
        const L = G.Guests.list.filter((e: Any) => e.st === 'parked' && seated(e) && Math.hypot(e.hx - F.x, e.hz - F.z) < 4);
        for (const a of L) for (const b of L) if (a !== b && Math.hypot(a.hx - b.hx, a.hz - b.hz) < 0.6) overlap++;
      }
    }
    expect(overlap).toBe(0);
  });
});

describe('v0.12.2 房车和存档', () => {
  it('停在开始页时那一趟出门到点了：算回家，不再写还在外面；没到点就不动', () => {
    const G = loadVanlife(), now = Date.now(), H = 3_600_000;
    G.S.fuel = 80; expect(G.Away.onReturn(now - H, now).k).toBe('out');
    const t = G.S.away.trip;
    G.Away.resume(now); expect(G.Away.ret.k).toBe('out');
    G.Away.resume(t.end + 1); expect(G.Away.ret.k).toBe('back');
    expect(G.S.away.trip).toBe(null); expect(G.S.away.last).toBe(t);
    expect(G.W.inCamp(G.Car.x, G.Car.z)).toBe(true);
  });
  it('停在河对岸读档，不算今天开过浅滩；真的开过去才算', () => {
    const G = loadVanlife(), m = G.W.STAMPS.find((s: Any) => s.id === 'mill');
    G.S.today = {}; G.Car.place(m.x, m.z, 0); G.Car.update(0.03, { th: 0, st: 0 }, false);
    expect(G.S.today.ford).toBeFalsy();
    G.Car.wasAcross = false; G.Car.update(0.03, { th: 0, st: 0 }, false);
    expect(G.S.today.ford).toBe(true);
  });
  it('油箱差不到 0.5% 时面板显示加满，和 refuel 一致', () => {
    const G = loadVanlife();
    G.S.fuel = 99.7; expect(G.fuelNeed()).toBe(0); expect(G.refuel().paid).toBe(0);
    G.S.fuel = 99.4; expect(G.fuelNeed()).toBe(1); expect(G.refuel().paid).toBe(1);
  });
  it('没油没出门，不抹掉上一趟的「这趟出门」', () => {
    const G = loadVanlife(), now = Date.now(), H = 3_600_000;
    G.S.fuel = 80; expect(G.Away.onReturn(now - 9 * H, now).k).toBe('back');
    const last = G.S.away.last;
    G.S.fuel = 5; expect(G.Away.onReturn(now - 9 * H, now).k).toBe('fuel');
    expect(G.S.away.last).toBe(last);
    expect(G.Away.bookStrip()).toContain('awTrip2');
  });
});
