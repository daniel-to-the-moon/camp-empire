// 圣诞地图包（public/vanlife/js/xmas.js）：默认关、开关可逆、摆放不挡路、骑驯鹿、送礼物。画面在 scripts/e2e/vanlife-smoke.mjs 里截图。
import { describe, expect, it, vi } from 'vitest';
import { loadVanlife } from './helpers/vanlife';

type Any = any;
vi.setConfig({ testTimeout: 60_000 });
const DT = 1 / 30;
const ride = (G: Any, sec: number, inp: Any) => { for (let t = 0; t < sec; t += DT) { G.Me.update(DT, { th: 0, st: 0, run: false, brake: false, ...inp }); G.Guests.update(DT); G.Xmas.collide(); G.Xmas.tick(DT, true); } };
/** 激活地图包、走到驯鹿旁边骑上去，再把驯鹿摆到空地 */
function mounted(at = [1, -14, 0], mount = 'deer') {
  const G = loadVanlife(), X = G.Xmas, D = X.deer;
  X.set(true); X.setMount(mount); G.Me.mode = 'walk'; G.Me.x = D.x + 1; G.Me.z = D.z;
  expect(X.mount()).toBe(true);
  D.x = at[0]; D.z = at[1]; D.yaw = at[2]; D.y = G.W.h(D.x, D.z);
  return G;
}

describe('圣诞地图包', () => {
  it('点「出发」直接骑上选中的坐骑；地图包没开、或车停在远处时照旧从车上开始', () => {
    for (const k of ['deer', 'sleigh']) { const G = loadVanlife(), X = G.Xmas; G.Me.mode = 'drive'; expect(X.start()).toBe(false); X.set(true); X.setMount(k); expect(X.start()).toBe(true); expect(G.Me.mode).toBe('deer'); expect(X.sleigh()).toBe(k === 'sleigh'); expect(X.dismount()).toBe(true); }
    const G = loadVanlife(), X = G.Xmas; X.set(true); G.Me.mode = 'drive'; G.Car.x = 200; expect(X.start()).toBe(false); expect(G.Me.mode).toBe('drive');
  });
  it('点「出发」后圣诞树挡在镜头前就淡出，骑远了恢复；地图包没开时不动', () => {
    for (const k of ['deer', 'sleigh']) {
      const G = loadVanlife(), X = G.Xmas; G.R.canvas = { clientWidth: 1280, clientHeight: 800 }; G.Me.mode = 'drive'; X.set(true); X.setMount(k); X.start();
      const look = (sec: number) => { let c = null as Any; for (let t = 0; t < sec; t += DT) { c = G.Cam.update(DT); X.treeCut(c, DT); } return c; };
      const c = look(1.5), T = X.TREE, near = Math.hypot(c.pos[0] - T.x, c.pos[2] - T.z); expect(near).toBeLessThan(5); expect(c.cut.k).toBeGreaterThan(0.95); expect(c.cut.c.length).toBe(1); expect(c.cut.c[0].slice(0, 2)).toEqual([T.x, T.z]); expect(c.cut.g).toBe(undefined);
      X.deer.x = 0.8; X.deer.z = -40; G.Me.x = 0.8; G.Me.z = -40; G.Cam.snap = true; expect(look(1.5).cut === undefined).toBe(true);
    }
    const G = loadVanlife(); G.R.canvas = { clientWidth: 1280, clientHeight: 800 }; const c = G.Cam.update(DT); G.Xmas.treeCut(c, DT); expect(c.cut === undefined).toBe(true);
    // 冒烟里拍照用的摆法：车头背着树，跟随镜头隔着树看车
    const T = G.Xmas.TREE; G.Xmas.set(true); G.playing = true; G.Car.place(T.x - 6.4, T.z - 1, Math.atan2(-6.4, -1)); G.Me.mode = 'drive'; G.Cam.mode = 0; G.Cam.reset(); G.Cam.dist = 11; G.Cam.pitch = 0.3; G.Cam.snap = true; let v = null as Any; for (let i = 0; i < 40; i++) { v = G.Cam.update(DT); G.Xmas.treeCut(v, DT); } expect(v.cut.k).toBeGreaterThan(0.9);
  });
  it('红鼻子大灯：骑着时天黑自己亮、朝前照；L 换常亮和关；白天、没骑、关掉都不亮；飞高了往下照', () => {
    for (const k of ['deer', 'sleigh']) {
      const G = mounted([1, -14, 0.6], k), X = G.Xmas, lit = (night: number) => { const e = { ...G.env, night, spotOn: 0, spotDir: [0, 0, 1], spotPos: [0, -100, 0] }; X.draw(e); return e; };
      expect(X.opt().nose).toBe('auto'); const a = lit(1), D = X.deer; expect(a.spotOn).toBeGreaterThan(1);
      expect(a.spotDir[0] * Math.sin(D.yaw) + a.spotDir[2] * Math.cos(D.yaw)).toBeGreaterThan(0.9); expect(a.spotDir[1]).toBeLessThan(0);
      expect(Math.hypot(a.spotPos[0] - D.x, a.spotPos[2] - D.z)).toBeLessThan(2.2); expect(lit(0).spotOn).toBe(0);
      expect(X.cycleNose()).toBe('on'); expect(lit(0).spotOn).toBeGreaterThan(0.2); expect(X.cycleNose()).toBe('off'); expect(lit(1).spotOn).toBe(0); expect(X.cycleNose()).toBe('auto');
      D.y += 10; expect(lit(1).spotDir[1]).toBeLessThan(a.spotDir[1] - 0.3); D.y -= 10;
      G.env = { ...G.env, night: 1 }; const list: Any[] = []; X.ridePrompts(list); expect(list[0].k).toBe('E'); expect(list[1].k).toBe('L'); list[1].fn(); expect(lit(1).spotOn).toBe(0);
      X.opt().nose = 'auto'; G.Me.mode = 'walk'; expect(lit(1).spotOn).toBe(0);
    }
  });
  it('默认关：没有雪、没有驯鹿入口、天色不变；激活再收起后回到原样', () => {
    const G = loadVanlife(), X = G.Xmas, plain = G.MD.chars[0], cand: Any[] = [];
    X.apply();
    G.Me.mode = 'walk'; G.Me.x = X.deer.x; G.Me.z = X.deer.z;
    const same = () => { const e = G.Env.compute(12), a = JSON.stringify(e); return JSON.stringify(X.env(e)) === a; };
    X.prompts(cand);
    expect(G.S.pack).toBe(''); expect(X.on).toBe(false); expect(X.snowK()).toBe(0); expect(cand.length).toBe(0); expect(same()).toBe(true);
    X.set(true); X.prompts(cand);
    expect(G.S.pack).toBe('xmas'); expect(X.snowK()).toBe(1); expect(cand.length).toBe(1); expect(same()).toBe(false); expect(G.MD.chars[0] === plain).toBe(false);
    G.S.xmas.suit = 0; X.apply(); expect(G.MD.chars[0] === plain).toBe(true);
    G.S.xmas.suit = 1; X.set(false);
    expect(X.snowK()).toBe(0); expect(G.MD.chars[0] === plain).toBe(true); expect(same()).toBe(true);
  });
  it('圣诞树、驯鹿、雪橇、雪人不压车位和路，也不和原来的东西叠在一起', () => {
    const G = loadVanlife(), X = G.Xmas, W = G.W;
    for (const [p, r] of [[X.TREE, X.TREE.r], [X.HOME, 0.9], [{ x: X.HOME.x + X.HITCH, z: X.HOME.z }, 1], [X.SLEIGH, 1.1], ...X.HERD.map((h: Any) => [h, 0.6]), ...X.MEN.map((m: Any) => [m, 0.5]), ...X.CANES.map((c: Any) => [{ x: c[0], z: c[1] }, 0.2])] as Any[]) {
      expect(Math.hypot(...(W.push(p.x, p.z, r) as [number, number]))).toBe(0);
      expect(W.roadDist(p.x, p.z) - r).toBeGreaterThan(W.ROADHW);
      for (const q of W.pitches) expect(Math.hypot(Math.max(0, Math.abs(q.x - p.x) - 3.7), Math.max(0, Math.abs(q.z - p.z) - 1.75)) - r).toBeGreaterThan(0.3);
    }
  });
  it('骑驯鹿：慢跑约 6 m/s，奔驰更快；松手会停；跳起来再落地', () => {
    const G = mounted([40, 14, Math.PI / 2]), D = G.Xmas.deer;
    D.x = -30; D.z = -20; D.yaw = 0;
    ride(G, 2, { th: 1 }); expect(D.v).toBeGreaterThan(5.5); expect(D.v > 6.3).toBe(false); expect(G.Me.x).toBe(D.x); expect(G.Me.mode).toBe('deer');
    D.x = -30; D.z = -20; D.yaw = 0; ride(G, 1.4, { th: 1, run: true }); expect(D.v).toBeGreaterThan(10);
    ride(G, 0.1, { th: 1, run: true, brake: true }); expect(D.j).toBeGreaterThan(0.2);
    ride(G, 1.2, { th: -1 }); expect(D.j).toBe(0);
    ride(G, 3, {}); expect(Math.abs(D.v) < 0.05).toBe(true);
  });
  it('不穿车、不进深水、不出地图', () => {
    const G = mounted(), D = G.Xmas.deer, W = G.W, C = G.Car;
    D.x = C.x; D.z = C.z - 5; D.yaw = 0; ride(G, 2, { th: 1, run: true });
    for (const o of [-1.75, 0, 1.75]) expect(Math.hypot(C.x + Math.sin(C.yaw) * o - D.x, C.z + Math.cos(C.yaw) * o - D.z)).toBeGreaterThan(1.5);
    // v0.13.3：雪谷里镜湖结了冰，驯鹿能跑上去、站在冰面的高度（不沉到湖底）；河不冻，深水照旧不进
    D.x = W.LAKE.x + 32; D.z = W.LAKE.z; D.yaw = -Math.PI / 2; ride(G, 3, { th: 1, run: true }); expect(W.onIce(D.x, D.z)).toBe(true);   // 3 秒跑到湖中间（6 秒就从对岸上去了）
    expect(W.WATER - W.h(D.x, D.z) > 0.8).toBe(true); expect(Math.abs(D.y - W.ICE)).toBeLessThan(0.02);
    D.x = 30; D.z = 62; D.yaw = Math.PI / 2; D.y = W.h(D.x, D.z); ride(G, 6, { th: 1, run: true }); expect(W.riverDist(D.x, D.z)).toBeLessThan(12); expect(W.WATER - W.h(D.x, D.z) > 0.8).toBe(false); expect(W.across(D.x, D.z)).toBe(false);
    D.x = 100; D.z = -100; D.yaw = Math.PI / 2; ride(G, 6, { th: 1, run: true }); expect(Math.abs(D.x) > W.LIMIT).toBe(false);
  });
  it('下来站在旁边的空地上；浅水里不让下；回家位和收起地图包时不会卡在骑乘状态', () => {
    const G = mounted(), X = G.Xmas, D = X.deer, W = G.W;
    expect(X.dismount()).toBe(true); expect(G.Me.mode).toBe('walk'); expect(Math.hypot(G.Me.x - D.x, G.Me.z - D.z)).toBeGreaterThan(1);
    X.mount(); D.x = W.FORD.x; D.z = W.FORD.z; expect(X.dismount()).toBe(false); expect(G.Me.mode).toBe('deer');
    G.goHome(); X.tick(DT, true); expect(G.Me.mode).toBe('drive'); expect(D.v).toBe(0);
    for (let i = 0; i < 300; i++) X.tick(DT, true);
    expect(Math.hypot(D.x - X.HOME.x, D.z - X.HOME.z) < 0.1).toBe(true);   // 离得远，自己回营地
    G.Me.mode = 'walk'; G.Me.x = D.x + 1; G.Me.z = D.z; X.mount(); X.set(false); expect(G.Me.mode).toBe('walk');
  });
  it('默认坐骑是驯鹿雪橇，不用解锁：人坐在雪橇上，雪橇跟在驯鹿后面，拐弯和急停都不脱开、不穿车', () => {
    const G = loadVanlife(), X = G.Xmas, D = X.deer, S = X.sl, C = G.Car;
    X.set(true); expect(X.sleigh()).toBe(true); X.home(); G.Me.mode = 'walk'; G.Me.x = S.x; G.Me.z = S.z - 1.5; const cand: Any[] = []; X.prompts(cand); expect(cand.length).toBe(1);
    expect(X.mount()).toBe(true); D.x = -30; D.z = -20; D.yaw = 0; S.x = -30; S.z = -22.75; S.yaw = 0;
    const gap = () => Math.hypot(D.x - S.x, D.z - S.z);
    ride(G, 1.5, { th: 1, run: true }); expect(D.v).toBeGreaterThan(9); expect(Math.abs(gap() - X.HITCH) < 0.3).toBe(true); expect(Math.hypot(G.Me.x - S.x, G.Me.z - S.z) < 0.7).toBe(true);
    D.x = 0; D.z = -14; S.x = 0; S.z = -16.75; D.yaw = 0; D.v = 6;
    for (let i = 0; i < 6; i++) { ride(G, 0.3, { th: 1, st: i % 2 ? 1 : -1 }); expect(gap() > X.HITCH + 0.8).toBe(false); expect(Math.abs(Math.atan2(Math.sin(S.yaw - D.yaw), Math.cos(S.yaw - D.yaw))) < 1.3).toBe(true); }
    D.x = C.x; D.z = C.z - 7; D.yaw = 0; S.x = D.x; S.z = D.z - 2.75; ride(G, 3, { th: 1, run: true, st: 0.3 });
    for (const o of [-1.75, 0, 1.75]) expect(Math.hypot(C.x + Math.sin(C.yaw) * o - S.x, C.z + Math.cos(C.yaw) * o - S.z)).toBeGreaterThan(1.3);
    D.x = 0; D.z = -14; S.x = 0; S.z = -16.75; D.v = 0; expect(X.dismount()).toBe(true); expect(Math.hypot(G.Me.x - S.x, G.Me.z - S.z)).toBeGreaterThan(1);
  });
  it('雪橇倒车和转向：直着倒不跑偏，打方向走弧线，不横滑、不折叠；停着只踏步转一点；顶住东西就停', () => {
    const G = loadVanlife(), X = G.Xmas, D = X.deer, S = X.sl, C = G.Car, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
    X.set(true); X.home(); G.Me.mode = 'walk'; G.Me.x = S.x; G.Me.z = S.z - 1.5; expect(X.mount()).toBe(true);
    const put = (x: number, z: number, fold: number) => { S.x = x; S.z = z; S.yaw = 0; D.x = x; D.z = z + X.HITCH; D.yaw = fold; D.v = D.w = 0; };
    // 每一帧量雪橇横着滑了多少、最大折角
    const run = (sec: number, inp: Any) => { let slip = 0, fold = 0, path = 0; for (let t = 0; t < sec; t += DT) { const x = S.x, z = S.z, y = S.yaw; ride(G, DT / 2, inp); const dx = S.x - x, dz = S.z - z, m = (y + S.yaw) / 2; slip += Math.abs(dx * Math.cos(m) - dz * Math.sin(m)); path += Math.hypot(dx, dz); fold = Math.max(fold, Math.abs(wrap(D.yaw - S.yaw))); } return { slip, fold, path }; };
    put(-30, -10, 0.4); const a = run(4, { th: -1 });   // 一开始歪着 0.4 弧度，也要自己摆正
    expect(a.path).toBeGreaterThan(4); expect(Math.abs(wrap(D.yaw - S.yaw)) < 0.03).toBe(true); expect(a.fold < 0.42).toBe(true); expect(a.slip < a.path * 0.06).toBe(true);
    for (const st of [1, -1]) { put(-30, -10, 0); const b = run(4, { th: -1, st }); expect(b.fold < 0.65).toBe(true); expect(b.slip < b.path * 0.08).toBe(true); expect(-S.yaw * st).toBeGreaterThan(0.4); }   // 和开车倒车同一个方向
    put(-30, -20, 0); const c = run(2.5, { th: 1, st: 1 }); expect(c.fold < 1).toBe(true); expect(c.slip < c.path * 0.12).toBe(true); expect(S.yaw).toBeGreaterThan(1);
    put(-30, -20, 0); const d = run(3, { st: 1 }); expect(d.fold < 0.7).toBe(true); expect(d.path < 0.05).toBe(true); expect(D.yaw).toBeGreaterThan(0.4);
    put(C.x, C.z + 6, 0); run(5, { th: -1 }); expect(Math.abs(D.v) < 0.2).toBe(true); expect(Math.hypot(D.x - S.x, D.z - S.z)).toBeGreaterThan(X.HITCH - 0.15); expect(S.z - C.z).toBeGreaterThan(1.6);   // 车是横着停的
  });
  it('降落：营地附近按 S 不会再弹起来，离地近了松手也落完；落地还按着 S 不倒车；按 W 能反悔', () => {
    const G = mounted([1, -14, 0], 'sleigh'), X = G.Xmas, D = X.deer, S = X.sl, W = G.W; G.park('g2'); G.park('g3');
    let r = 7, n = 0; const rand = () => (r = (r * 16807) % 2147483647) / 2147483647, move = (th: number) => G.Me.update(DT, { th, st: 0, run: false, brake: false });
    const up = (x: number, z: number, yaw: number, h: number) => { Object.assign(D, { x, z, yaw, y: W.h(x, z), v: 10, j: 0.2, fly: 0 }); Object.assign(S, { x: x - Math.sin(yaw) * X.HITCH, z: z - Math.cos(yaw) * X.HITCH, yaw }); X.takeoff(); D.fy = S.fy = D.y + h; D.auto = D.vy = 0; };
    while (n < 14) {
      const x = (rand() - 0.5) * 70, z = (rand() - 0.5) * 70; if (W.inMtn(x, z) || W.WATER > W.h(x, z)) continue; n++;
      up(x, z, rand() * 6.28, 13); let low = 99, rise = 0, near = false;
      for (let t = 0; t < 25 && D.fly; t += DT) { move(near && n % 2 ? 0 : -1); const h = D.fy - G.Me.groundY(D.x, D.z); if (h < 2.5) near = true; low = Math.min(low, h); if (low < 5) rise = Math.max(rise, h - low); }
      expect(!!D.fly, `没落地 ${x},${z}`).toBe(false); expect(rise, `又弹起来 ${x},${z}`).toBeLessThan(1.5); expect(X.landable(D.x, D.z)).toBe(true);
      let back = 0; for (let i = 0; i < 45; i++) { move(-1); back = Math.min(back, D.v); } expect(back).toBeGreaterThan(-0.05);
    }
    move(0); for (let i = 0; i < 30; i++) move(-1); expect(D.v).toBeLessThan(-0.3);   // 松开再按 S 才倒车
    up(0.8, -30, 0, 6); for (let i = 0; i < 20; i++) move(-1); expect(D.set).toBe(1); for (let i = 0; i < 40; i++) move(1); expect(D.set).toBe(0); expect(X.flying()).toBe(true);
  });
  it('飞：奔驰时按住空格升空，轻点只是跳；乱飞不穿树和房子、不出地图；按住 S 能落回空地', () => {
    const G = mounted([-30, -20, 0], 'sleigh'), X = G.Xmas, D = X.deer, S = X.sl, W = G.W, put = () => { D.x = -30; D.z = -20; D.yaw = 0; D.v = 0; S.x = -30; S.z = -22.75; S.yaw = 0; };
    put(); ride(G, 0.5, { brake: true }); expect(!!D.fly).toBe(false); ride(G, 1, {});   // 停着按住：只跳一下
    put(); ride(G, 1.6, { th: 1, run: true }); expect(D.v).toBeGreaterThan(14); ride(G, 0.1, { th: 1, run: true, brake: true }); ride(G, 1.2, { th: 1 }); expect(!!D.fly).toBe(false); expect(D.j).toBe(0);   // 轻点：跳
    ride(G, 0.5, { th: 1, run: true, brake: true }); expect(X.flying()).toBe(true); ride(G, 2.5, { th: 1, run: true }); expect(D.j).toBeGreaterThan(5); expect(D.v).toBeGreaterThan(18);
    expect(X.dismount()).toBe(false); expect(G.Me.y).toBeGreaterThan(W.h(S.x, S.z) + 4);
    let r = 7, low = 9, out = 0; const rand = () => (r = (r * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 60; i++) { const inp = { th: rand() < 0.75 ? 1 : -1, st: Math.floor(rand() * 3) - 1, run: rand() < 0.5, brake: rand() < 0.15 }; for (let k = 0; k < 10; k++) { ride(G, 0.1, inp); if (!D.fly) { D.v = 9; X.jump(); D.j = 0.2; X.takeoff(); } out = Math.max(out, Math.abs(D.x), Math.abs(D.z)); const p = W.push(D.x, D.z, 0.4); if (Math.abs(p[0]) + Math.abs(p[1]) > 0.01) low = Math.min(low, D.fy - W.h(D.x, D.z)); } }
    expect(out < W.LIMIT).toBe(true); expect(low).toBeGreaterThan(4.5); expect(Number.isFinite(D.x + D.fy + S.x + S.j)).toBe(true);
    let t = 0; while (D.fly && t < 40) { ride(G, 0.2, { th: -1 }); t += 0.2; } expect(!!D.fly).toBe(false); expect(X.landable(D.x, D.z)).toBe(true); ride(G, 2, {}); expect(X.dismount()).toBe(true); expect(D.j + S.j).toBe(0);
  });
  it('在天上丢礼物：路上开着的房车也接得到，每位只记一份、不给金币；没人的地方落在雪地上', () => {
    const G = mounted([-30, -20, 0], 'sleigh'), X = G.Xmas, D = X.deer, S = X.sl, W = G.W, e = G.park('g2'), gold = G.S.gold, up = (x: number, z: number) => { D.x = S.x = x; D.z = z; S.z = z - X.HITCH; D.yaw = 0; D.v = 9; D.j = 0.2; D.fly = 0; X.takeoff(); D.fy = S.fy = W.h(x, z) + 12; D.auto = 0; ride(G, DT / 2, {}); X.coolT = 0; };
    const tour = () => { G.Me.mode = 'deer'; e.st = 'parked'; e.x = e.p.x; e.z = e.p.z; return G.Guests.startTour(e, 'lake'); };
    expect(tour()).toBe(true); for (let i = 0; i < 300; i++) G.Guests.update(DT); expect(Math.abs(e.v)).toBeGreaterThan(1);   // 倒出车位、上了路
    up(e.x + 4, e.z - 4); expect(X.target() === e).toBe(true); const list: Any[] = []; X.ridePrompts(list); expect(list.length).toBe(1); list[0].fn(); expect(X.drops.length).toBe(1);
    ride(G, 3, {}); expect(X.drops.length).toBe(0); expect(G.S.xmas.gifts).toBe(1); expect(e.xg === e.g).toBe(true);
    up(e.x, e.z - 4); X.drop(); ride(G, 3, {}); expect(G.S.xmas.gifts).toBe(1); expect(G.S.gold).toBe(gold);   // 再丢一次：接得到，不重复记
    up(-60, 60); for (const o of G.Guests.list) if (Math.hypot(o.x + 60, o.z - 60) < 25) o.st = 'empty'; X.drop(); ride(G, 3, {}); expect(X.drops.length).toBe(1); expect(X.drops[0].y < W.h(X.drops[0].x, X.drops[0].z) + 1.4).toBe(true); ride(G, 24, {}); expect(X.drops.length).toBe(0);
    expect(X.hoho()).toBe(true); expect(X.hoho()).toBe(false);   // 一声没完不叠第二声
  });
  it('送礼物：每位停好的露营者每次来访一份，不给金币；换了客人再送', () => {
    const G = mounted(), X = G.Xmas, D = X.deer, e = G.park('g2'), gold = G.S.gold;
    D.x = e.cx + 3; D.z = e.cz; X.tick(DT, true); X.tick(DT, true);
    expect(G.S.xmas.gifts).toBe(1); expect(G.S.gold).toBe(gold);
    G.Guests.store(); G.Guests.init(); const back = G.Guests.list.find((x: Any) => x.p.id === 'g2'); expect(back.xg === back.g).toBe(true);   // 送完刷新页面，同一位客人不再送第二份
    e.g = { ...e.g }; G.Guests.list = G.Guests.list.map((x: Any) => x === back ? e : x); X.tick(DT, true); expect(G.S.xmas.gifts).toBe(2);
  });

  it('圣诞老人弹《Jingle Bells》：旋律、节拍对得上，默认地图和脱掉装扮后弹原来的', () => {
    const G = loadVanlife(), X = G.Xmas, Gt = G.Guitar, mel = Gt.SONG.ev.filter((e: Any) => e.k === 'm');
    // 副歌开头「Jingle bells, jingle bells, jingle all the way」：3 3 3 | 3 3 3 | 3 5 1 2 | 3
    expect(mel.slice(0, 11).map((e: Any) => e.n).join(' ')).toBe('B B B B B B B D G A B');
    expect(mel.slice(0, 11).map((e: Any) => e.at).join(' ')).toBe('0 1 2 4 5 6 8 9 10 11.5 12');
    expect(Gt.SONG.len).toBe(128);
    expect(Gt.SONG.ev.every((e: Any) => e.at < 128 && (e.f || [1]).every((x: number) => x > 0))).toBe(true);
    const play = () => { const got: Any[] = [], c = Gt.crate(), pl = Gt.snd.pluck; G.Me.mode = 'walk'; G.Me.x = c.x + 0.7; G.Me.z = c.z - 0.7; Gt.snd.pluck = (f: number) => { got.push(f); };
      expect(Gt.start()).toBe(true); for (let i = 0; i < 1000; i++) Gt.music(0.05); const song = !!Gt.song; G.Me.stand(); Gt.stop(); Gt.snd.pluck = pl; return { song, got }; };
    const a = play(); expect(a.song).toBe(false); expect(a.got.includes(440)).toBe(false);
    X.set(true); const b = play(); expect(b.song).toBe(true); expect(b.got.includes(440)).toBe(true); expect(b.got.length).toBeGreaterThan(200);
    G.S.xmas.suit = 0; X.apply(); expect(play().song).toBe(false);
  });
});
