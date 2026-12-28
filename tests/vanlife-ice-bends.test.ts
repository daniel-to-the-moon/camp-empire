// v0.13.3（用户 2026-12-28 试玩反馈）：圣诞雪谷里镜湖结冰、能开上去；盘山回头弯、沙湾急弯、东线路口的弯放大到半径 ≥ 10 m；弯道前自己收油。
// 逻辑在 world.js（W.gy / W.onIce / W.surface 的 'ice'、W.bendAhead）、drive.js（冰面手感、收油）、xmas.js（thaw）。画面在 scripts/e2e/vanlife-smoke.mjs 里截图。
import { describe, expect, it, vi } from 'vitest';
import { loadVanlife } from './helpers/vanlife';

type Any = any;
vi.setConfig({ testTimeout: 120_000 });
const DT = 1 / 30;
const inp = (o: Any = {}) => ({ th: 0, st: 0, brake: false, run: false, ...o });
// 每加载一次世界要好几秒、占一百多兆：同一组用例共用一个世界，每条开头用 world() 复位（雪关、车道保持开、开车状态）。撞树要动显卡缓冲，这里没有，换成空函数
let G0: Any = null;
function world(): Any {
  const G = (G0 ??= loadVanlife()); G.W.bumpTree = () => {}; if (G.Xmas.riding()) G.Xmas.dismount(true); G.Xmas.set(false); G.Xmas.setMount('sleigh'); G.S.assist = true; G.S.up.snorkel = 0; G.toasts.length = 0; G.UI.say = () => {};
  G.Me.mode = 'drive'; G.Me.sitAt = null; G.Me.tr = null; G.Cam.mode = 0; G.Cam.inside = 0; G.S.fuel = 100; const hp = G.W.pitches[0]; G.Car.place(hp.x, hp.z, hp.yaw); G.Car.zoneT = {}; G.Car.toastCool = 0; return G;
}
const drive = (G: Any, sec: number, o: Any = {}, each?: () => void) => { for (let t = 0; t < sec; t += DT) { G.Car.update(DT, inp(o), true); if (each) each(); } };
/** 镜湖东北岸上的一处空地（离水面 0.5 m 以上、3 m 内没有东西），车从这里朝湖心开 */
function bank(G: Any) {
  const W = G.W; let x = 0, z = 0;
  for (let d = 0; d < 60; d += 0.5) { x = W.LAKE.x + 0.6 * d; z = W.LAKE.z + 0.8 * d; if (W.h(x, z) > W.WATER + 0.5 && Math.hypot(...(W.push(x, z, 3) as number[])) < 0.01) break; }
  return { x, z, yaw: Math.atan2(W.LAKE.x - x, W.LAKE.z - z) };
}
/** 和 scratch 里量弯用的一样：沿线每 1 m 取前后 3 m 三个点的外接圆半径，返回最小值 */
function minRadius(c: number[][]) {
  const L = [0]; for (let i = 1; i < c.length; i++) L.push(L[i - 1] + Math.hypot(c[i][0] - c[i - 1][0], c[i][1] - c[i - 1][1]));
  const at = (s: number) => { for (let i = 1; i < L.length; i++) if (L[i] >= s) { const t = (s - L[i - 1]) / (L[i] - L[i - 1] || 1); return [c[i - 1][0] + (c[i][0] - c[i - 1][0]) * t, c[i - 1][1] + (c[i][1] - c[i - 1][1]) * t]; } return c[c.length - 1]; };
  const d = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]); let min = 1e9;
  for (let s = 3; s < L[L.length - 1] - 3; s += 1) { const p = at(s - 3), q = at(s), r = at(s + 3), A = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); if (Math.abs(A) > 1e-6) min = Math.min(min, Math.abs(d(p, q) * d(q, r) * d(p, r) / (2 * A))); }
  return min;
}
/** 一个最简单的司机：朝中心线前方 look 米的点打方向，油门踩到底。返回离中心线最远多少、撞了几次、弯里最慢多少、收油了几帧 */
function follow(G: Any, path: number[][], o: Any = {}) {
  const C = G.Car, look = o.look || 7; let i = 0, maxOff = 0, minV = 99, maxV = 0, hits = 0, t = 0, eased = 0, hard = 0;
  C.place(path[0][0], path[0][1], Math.atan2(path[4][0] - path[0][0], path[4][1] - path[0][1])); G.Me.mode = 'drive';
  while (i < path.length - 3 && t < 240) {
    let bd = 1e9; for (let k = Math.max(0, i - 3); k < Math.min(path.length, i + 30); k++) { const e = Math.hypot(path[k][0] - C.x, path[k][1] - C.z); if (e < bd) { bd = e; i = k; } }
    let off = 1e9; for (let k = Math.max(1, i - 2); k < Math.min(path.length, i + 3); k++) { const p = path[k - 1], q = path[k], dx = q[0] - p[0], dz = q[1] - p[1], u = Math.max(0, Math.min(1, ((C.x - p[0]) * dx + (C.z - p[1]) * dz) / (dx * dx + dz * dz))); off = Math.min(off, Math.hypot(C.x - p[0] - dx * u, C.z - p[1] - dz * u)); }
    maxOff = Math.max(maxOff, off);
    let j = i, s = 0; while (j < path.length - 1 && s < look) { s += Math.hypot(path[j + 1][0] - path[j][0], path[j + 1][1] - path[j][1]); j++; }
    const st = Math.max(-1, Math.min(1, G.angDiff(C.yaw, Math.atan2(path[j][0] - C.x, path[j][1] - C.z)) * 3)), v0 = C.v;
    C.update(DT, inp({ th: 1, st, run: !!o.run }), true); t += DT;
    if (C.easing) eased++; if (t > 3) minV = Math.min(minV, C.v); maxV = Math.max(maxV, C.v);
    if (C.v < v0 * 0.8 && v0 > 2) hits++;                      // 一帧掉两成车速：撞上东西了
    if (C.easing && (v0 - C.v) / DT > 3.6) hard++;             // 收油的减速度不该超过 3.4 m/s²（留一点坡道重力的余量）
  }
  return { done: i >= path.length - 3, maxOff, minV, maxV, hits, eased, hard, t };
}

describe('结冰的镜湖（圣诞雪谷）', () => {
  it('雪关着：冲湖照旧被挡回来，位置和 v0.13.2 一位不差；雪开着：平顺开上冰面、停在冰面高度、司机说一句；河不冻', () => {
    const G = world(), W = G.W, C = G.Car, X = G.Xmas, b = bank(G), says: string[] = []; G.UI.say = (_w: string, t: string) => says.push(t); G.S.assist = false;
    expect(W.iced()).toBe(false); expect(W.gy(W.LAKE.x, W.LAKE.z)).toBe(W.h(W.LAKE.x, W.LAKE.z)); expect(W.surface(W.LAKE.x, W.LAKE.z).type).toBe('water'); expect(W.onIce(W.LAKE.x, W.LAKE.z)).toBe(false);
    C.place(b.x, b.z, b.yaw); drive(G, 8, { th: 1 });
    // 这几个数是 v0.13.2 的代码同样开 8 秒的结果（scratch 里新旧两份代码逐位对过）
    expect(C.x).toBeCloseTo(-53.636632722, 6); expect(C.z).toBeCloseTo(59.468193375, 6); expect(C.yaw).toBeCloseTo(-2.594383439, 6); expect(C.rootY).toBeCloseTo(-1.276378766, 6);
    expect(G.toasts[G.toasts.length - 1]).toMatch(/水太深/); expect(C.slip || 0).toBe(0); expect(says.length).toBe(0);

    X.set(true); G.toasts.length = 0;
    expect(W.iced()).toBe(true); expect(W.surface(W.LAKE.x, W.LAKE.z)).toMatchObject({ type: 'ice', zone: 'ice' }); expect(W.gy(W.LAKE.x, W.LAKE.z)).toBe(W.ICE); expect(W.ICE - W.WATER).toBeCloseTo(0.03, 6);
    expect(W.surface0(W.LAKE.x, W.LAKE.z).type).toBe('water');   // NPC、小动物、寻路看的还是水
    C.place(b.x, b.z, b.yaw); let prev = C.v, jump = 0, back = 0, py: number | null = null, onIce = 0, low = 9;
    drive(G, 4.5, { th: 1 }, () => { if (C.v < prev - 0.6) back++; prev = C.v; if (py != null) jump = Math.max(jump, Math.abs(C.s.abs - py)); py = C.s.abs; if (C.surf === 'ice') { onIce++; low = Math.min(low, C.rootY); } });
    expect(onIce).toBeGreaterThan(60); expect(back).toBe(0); expect(jump).toBeLessThan(0.1);            // 没被弹回、车身没跳
    expect(C.surf).toBe('ice'); expect(Math.hypot(C.x - W.LAKE.x, C.z - W.LAKE.z)).toBeLessThan(20);   // 开到了湖中间（湖底在水面下 3.6 m）
    expect(Math.abs(C.rootY - W.ICE)).toBeLessThan(0.03); expect(low).toBeGreaterThan(W.ICE - 0.05);   // 四个轮子都在冰面上，没陷下去
    for (const y of C.wheelY) expect(Math.abs(y - G.VAN.R)).toBeLessThan(0.03);
    expect(G.toasts.length).toBe(0); expect(says.filter(s => /湖面冻住了/.test(s)).length).toBe(1);
    expect(G.VMAX.ice).toBe(12.5); expect(C.v).toBeLessThanOrEqual(G.VMAX.ice * 1.03);
    // 河不冻：浅滩照旧是水，没装涉水喉照旧过不去
    expect(W.surface(W.FORD.x, W.FORD.z).type).toBe('water'); expect(W.gy(W.FORD.x, W.FORD.z)).toBe(W.h(W.FORD.x, W.FORD.z)); expect(W.onIce(W.FORD.x, W.FORD.z)).toBe(false);
    C.place(60, 24, Math.atan2(8, 13)); drive(G, 6, { th: 1 }); expect(G.toasts[G.toasts.length - 1]).toMatch(/涉水喉/); expect(W.across(C.x, C.z)).toBe(false);
  });

  it('冰面手感：刹车距离是土路的两倍多、起步慢一点、满舵不打转，侧滑角封顶并且离开冰面归零', () => {
    const G = world(), W = G.W, C = G.Car; G.Xmas.set(true); G.S.assist = false;
    const stop = (x: number, z: number, yaw: number, o: Any) => { C.place(x, z, yaw); C.v = 10; let t = 0; while (Math.abs(C.v) > 0.05 && t < 30) { C.update(DT, inp(o), true); t += DT; } return Math.hypot(C.x - x, C.z - z); };
    const iceS = stop(W.LAKE.x - 14, W.LAKE.z, Math.PI / 2, { th: -1 }), roadS = stop(0, -8, Math.PI, { th: -1 });
    expect(iceS / roadS).toBeGreaterThan(1.8); expect(iceS / roadS).toBeLessThan(3.2); expect(iceS).toBeLessThan(16);   // 10 m/s 踩刹车：土路约 5 m，冰面约 12 m
    const iceH = stop(W.LAKE.x - 14, W.LAKE.z, Math.PI / 2, { brake: true }); expect(iceH).toBeGreaterThan(8); expect(iceH).toBeLessThan(14);
    const iceC = stop(W.LAKE.x - 14, W.LAKE.z, Math.PI / 2, {}), roadC = stop(0, -8, Math.PI, {}); expect(iceC).toBeGreaterThan(roadC * 2); expect(Math.hypot(C.x, C.z)).toBeGreaterThan(0);
    C.place(W.LAKE.x, W.LAKE.z, 0); drive(G, 3, { th: 1 }); const v3 = C.v; C.place(0, -8, Math.PI); drive(G, 3, { th: 1 }); expect(v3).toBeGreaterThan(7); expect(v3).toBeLessThan(C.v);
    // 满舵满油转 6 秒：侧滑角不超过约 13°，角速度有限（不打转），车速不超冰面限速
    C.place(W.LAKE.x - 12, W.LAKE.z - 4, 0); let slip = 0, w = 0, on = 0, vm = 0; drive(G, 6, { th: 1, st: 1 }, () => { if (C.surf !== 'ice') return; on++; slip = Math.max(slip, Math.abs(C.slip)); w = Math.max(w, Math.abs(C.yawRate)); vm = Math.max(vm, C.v); });
    expect(on).toBeGreaterThan(150); expect(slip).toBeGreaterThan(0.1); expect(slip).toBeLessThanOrEqual(0.2301); expect(w).toBeLessThan(1.6); expect(vm).toBeLessThanOrEqual(G.VMAX.ice * 1.03);
    // 回到湖心直着开 2 秒，侧滑收回来、车不再转
    C.place(W.LAKE.x - 14, W.LAKE.z, Math.PI / 2); C.v = 8; C.slip = 0.2; drive(G, 2, { th: 0.3 }); expect(C.surf).toBe('ice'); expect(Math.abs(C.slip)).toBeLessThan(0.02); expect(Math.abs(C.yawRate)).toBeLessThan(0.01);
    // 土路上打方向没有侧滑
    C.place(0, -8, Math.PI); drive(G, 3, { th: 1, st: 1 }); expect(C.slip || 0).toBe(0);
  });

  it('下车、走路、驯鹿和雪橇都站在冰面上；倒车雷达不把冰面当障碍', () => {
    const G = world(), W = G.W, C = G.Car, Me = G.Me, X = G.Xmas, D = X.deer; X.set(true);
    C.place(W.LAKE.x, W.LAKE.z, 0); expect(G.Dash.scanRear()).toBeGreaterThan(4);
    Me.exitVan(); for (let t = 0; t < 2; t += DT) Me.update(DT, inp()); expect(Me.mode).toBe('walk'); expect(Me.y).toBeCloseTo(W.ICE, 6); expect(W.onIce(Me.x, Me.z)).toBe(true);
    const x0 = Me.x, z0 = Me.z; G.Cam.mode = 1; Me.yaw = Math.PI / 2; for (let t = 0; t < 3; t += DT) Me.update(DT, inp({ th: 1, run: true })); expect(Math.hypot(Me.x - x0, Me.z - z0)).toBeGreaterThan(12); expect(Me.y).toBeCloseTo(W.ICE, 6); G.Cam.mode = 0;
    // 码头照旧高出水面 0.62 m，从冰上走到码头下面就站上码头
    expect(Me.groundY(W.PIER_END.x, W.PIER_END.z)).toBeCloseTo(W.WATER + 0.62, 6);
    for (const k of ['deer', 'sleigh']) {
      X.setMount(k); Me.mode = 'walk'; Me.x = D.x + 1; Me.z = D.z; expect(X.mount()).toBe(true);
      D.x = W.LAKE.x + 32; D.z = W.LAKE.z; D.yaw = -Math.PI / 2; D.y = W.h(D.x, D.z); if (k === 'sleigh') Object.assign(X.sl, { x: D.x + X.HITCH, z: D.z, yaw: D.yaw });
      for (let t = 0; t < 4; t += DT) { Me.update(DT, inp({ th: 1, run: true })); X.collide(); X.tick(DT, true); }
      expect(W.onIce(D.x, D.z)).toBe(true); expect(W.WATER - W.h(D.x, D.z)).toBeGreaterThan(0.8); expect(Math.abs(D.y - W.ICE)).toBeLessThan(0.02);
      if (k === 'sleigh') { expect(W.onIce(X.sl.x, X.sl.z)).toBe(true); expect(Math.abs(X.sl.y - W.ICE)).toBeLessThan(0.05); expect(Math.abs(X.sl.tilt)).toBeLessThan(0.05); }
      D.v = 0; expect(X.dismount()).toBe(true); expect(Me.y).toBeCloseTo(W.ICE, 6);
    }
  });

  it('解冻：停在冰上关掉地图包，或读到停在冰上的档而雪是关着的：车、人、驯鹿都挪到干岸上，不留在深水里', () => {
    const G = world(), W = G.W, C = G.Car, Me = G.Me, X = G.Xmas, D = X.deer;
    const dry = (x: number, z: number) => W.WATER - W.h(x, z) < 0, vanDry = () => [-2, 0, 2].every(o => dry(C.x + Math.sin(C.yaw) * o, C.z + Math.cos(C.yaw) * o));
    // 1）开着车停在湖心，关掉地图包
    X.set(true); Me.mode = 'drive'; C.place(W.LAKE.x, W.LAKE.z, 1); X.set(false);
    expect(vanDry()).toBe(true); expect(Math.hypot(...(W.push(C.x, C.z, 3) as number[]))).toBeLessThan(0.01); expect(Math.hypot(C.x - W.LAKE.x, C.z - W.LAKE.z)).toBeLessThan(48); expect(C.yaw).toBe(1); expect(C.v).toBe(0);
    { const x = C.x, z = C.z; drive(G, 1.5, { th: 1 }); if (Math.hypot(C.x - x, C.z - z) < 1) drive(G, 1.5, { th: -1 }); expect(Math.hypot(C.x - x, C.z - z)).toBeGreaterThan(1); }   // 挪过去以后开得走
    // 2）人下了车站在冰上、驯鹿也在冰上，关掉地图包
    X.set(true); C.place(W.LAKE.x + 6, W.LAKE.z - 8, 0.4); Me.mode = 'walk'; Me.x = W.LAKE.x - 10; Me.z = W.LAKE.z + 5; Me.y = Me.groundY(Me.x, Me.z); D.x = W.LAKE.x; D.z = W.LAKE.z + 12; X.set(false);
    expect(vanDry()).toBe(true); expect(dry(Me.x, Me.z)).toBe(true); expect(Me.y).toBeCloseTo(W.h(Me.x, Me.z), 6); expect(Math.hypot(...(W.push(Me.x, Me.z, 0.5) as number[]))).toBeLessThan(0.01);
    expect(D.x).toBe(X.HOME.x); expect(D.z).toBe(X.HOME.z);
    // 3）骑着雪橇在冰上关掉：先下来，再挪上岸
    X.set(true); X.setMount('sleigh'); Me.mode = 'walk'; Me.x = D.x + 1; Me.z = D.z; expect(X.mount()).toBe(true); D.x = W.LAKE.x; D.z = W.LAKE.z; Object.assign(X.sl, { x: D.x, z: D.z - X.HITCH, yaw: 0 }); Me.x = D.x; Me.z = D.z; X.set(false);
    expect(Me.mode).toBe('walk'); expect(dry(Me.x, Me.z)).toBe(true); expect(D.x).toBe(X.HOME.x);
    // 4）读档：存档里车在湖心、雪关着。main.js 开局的顺序是先 Car.place(S.pos) 再 Xmas.apply()，第一帧之前就挪好
    Me.mode = 'drive'; G.S.pack = ''; G.S.pos = { x: W.LAKE.x - 3, z: W.LAKE.z + 2, yaw: 2 }; C.place(G.S.pos.x, G.S.pos.z, G.S.pos.yaw); X.apply();
    expect(vanDry()).toBe(true); const at = [C.x, C.z]; drive(G, 0.1); expect(Math.hypot(C.x - at[0], C.z - at[1])).toBeLessThan(0.05);
    // 5）雪关着、车本来就在岸上或浅水边：不动
    C.place(0, -8, Math.PI); X.apply(); expect(C.x).toBe(0); expect(C.z).toBe(-8);
    const b = bank(G); C.place(b.x, b.z, b.yaw); X.apply(); expect(C.x).toBe(b.x); expect(C.z).toBe(b.z);
  });

  it('NPC 的路不变：去镜湖、去旧镇的寻路有没有雪都一样；小动物和找停车点照旧把冰面当水', () => {
    const G = world(), W = G.W, X = G.Xmas, key = (id: string) => { const at = G.SIGHTS[id].at(); return JSON.stringify(W.route(0, -1, at.x, at.z)); };
    X.set(true); const on = [key('lake'), key('town')];   // 先在有雪时算（路网图是第一次用时建好存下的）
    X.set(false); expect([key('lake'), key('town')]).toEqual(on); expect(JSON.parse(on[0]).length).toBeGreaterThan(10);
    X.set(true); expect(W.surface0(W.LAKE.x, W.LAKE.z).type).toBe('water'); expect(W.surface0(0, -8)).toEqual(W.surface(0, -8));
  });
});

describe('弯道放大（盘山、沙湾、东线路口）', () => {
  it('所有路的中心线半径 ≥ 10 m；路口坐标、垭口、临崖路不变；相邻两段隔开 ≥ 10 m；坡度不比原来陡', () => {
    const G = world(), W = G.W, R = W.roads as number[][][], MR = R[W.NR1], CR = R[W.NR1 + 1], SR = R[W.NR1 + 2];
    R.forEach((r, i) => { expect(minRadius(r), '路 ' + i).toBeGreaterThanOrEqual(10); expect(Math.min(...W.roadRadius(i)), '路 ' + i).toBeGreaterThanOrEqual(10); });
    expect(minRadius(MR)).toBeGreaterThan(10.4); expect(minRadius(SR)).toBeGreaterThan(10.8); expect(minRadius(R[3])).toBeGreaterThan(11.9);
    // 路口：两条路的采样点里都有一模一样的坐标（寻路图靠这个连起来）
    const has = (r: number[][], x: number, z: number) => r.some(p => p[0] === x && p[1] === z);
    for (const [a, b, x, z] of [[3, 1, 70, -58], [3, 5, 60, 24], [W.NR1, 1, 46, -58], [W.NR1, W.NR1 + 1, -10, -97.5], [W.NR1 + 1, 2, -77, -64], [W.NR1 + 2, 4, -32, 62], [W.NR1 + 2, 4, -12, 84], [W.NR1 + 2, 5, -12, 84]] as number[][]) { expect(has(R[a], x, z), `${a} ${x},${z}`).toBe(true); expect(has(R[b], x, z), `${b} ${x},${z}`).toBe(true); }
    expect(has(R[3], W.FORD.x, W.FORD.z)).toBe(true);
    expect(MR[0]).toEqual([46, -58]); expect(MR[MR.length - 1]).toEqual([-10, -97.5]); expect(W.MROAD[W.MROAD.length - 1][2]).toBe(11);
    expect(CR.length).toBe(62); expect(CR[0]).toEqual([-10, -97.5]); for (const [x, z] of [[-24, -96.5], [-38, -93.5], [-50, -89], [-60, -83], [-68, -75], [-74, -68.5]]) expect(has(CR, x, z)).toBe(true);   // 临崖路没动
    for (const r of R) for (const p of r) expect(Math.max(Math.abs(p[0]), Math.abs(p[1]))).toBeLessThan(108);
    // 盘山路：沿路隔开 38 m 以上的两点，直线距离至少 10 m（三段之字和两个回头弯互不挤）
    const L = [0]; for (let i = 1; i < MR.length; i++) L.push(L[i - 1] + Math.hypot(MR[i][0] - MR[i - 1][0], MR[i][1] - MR[i - 1][1]));
    let sep = 1e9; for (let i = 0; i < MR.length; i++) for (let j = i + 1; j < MR.length; j++) if (L[j] - L[i] > 38) sep = Math.min(sep, Math.hypot(MR[i][0] - MR[j][0], MR[i][1] - MR[j][1]));
    expect(sep).toBeGreaterThanOrEqual(10);
    // 盘山、沙湾和别的路不重叠（路口附近 14 m 除外）
    for (const [a, skipA, skipB] of [[W.NR1, 10, 12], [W.NR1 + 2, 10, 10]] as number[][]) R.forEach((r, i) => { if (i === a) return; let d = 1e9; for (let k = skipA; k < R[a].length - skipB; k++) for (const p of r) d = Math.min(d, Math.hypot(R[a][k][0] - p[0], R[a][k][1] - p[1])); expect(d, `${a} 对 ${i}`).toBeGreaterThan(8); });
    // 坡度：削过路基以后的实际地面，相邻采样点之间最陡不超过原来的 0.105
    let grade = 0; for (let i = 1; i < MR.length; i++) grade = Math.max(grade, Math.abs(W.h(MR[i][0], MR[i][1]) - W.h(MR[i - 1][0], MR[i - 1][1])) / Math.hypot(MR[i][0] - MR[i - 1][0], MR[i][1] - MR[i - 1][1]));
    expect(grade).toBeLessThan(0.105); expect(W.h(-10, -97.5)).toBeGreaterThan(10.5);
    // 路面上没有挡路的东西：行道树离盘山路中心线 3.9 m 以上（原来最近的一棵只有 2.6 m），新弯的路面 2.6 m 内没有碰撞体
    for (const t of G.Roads.avenue) expect(Math.min(...MR.map(p => Math.hypot(p[0] - t.x, p[1] - t.z)))).toBeGreaterThan(3.9);
    for (const r of [R[3], MR.slice(0, -12), SR.slice(0, -12)]) for (const p of r) expect(Math.hypot(...(W.push(p[0], p[1], 2.6) as number[])), p.join()).toBeLessThan(0.01);
    // 山谷里别的东西没被重新洗牌：改弯以外的树一棵不动（只少了新沙湾弯道上的那一棵）
    const valley = W.TREES.filter((t: Any) => t.z > -50 && !G.Roads.avenue.includes(t)); expect(valley.length).toBe(232 - G.Roads.avenue.filter((t: Any) => t.z > -50).length);
    expect(valley.some((t: Any) => Math.abs(t.x + 89.01) < 0.02 && Math.abs(t.z - 71.79) < 0.02)).toBe(false);
    for (const [x, z] of [[-66.86, -91.95]]) expect(W.TREES.some((t: Any) => Math.abs(t.x - x) < 0.02 && Math.abs(t.z - z) < 0.02)).toBe(false);   // 云岭的松树是跟着新路重摆的
    expect(W.STAMPS.map((s: Any) => s.id).join()).toBe('lake,hill,woods,mill,town,camp,pass,dunes'); const pass = W.STAMPS.find((s: Any) => s.id === 'pass'); expect(pass.x).toBeCloseTo(-8.1, 1); expect(pass.z).toBeCloseTo(-100.7, 1);
    // 回头弯外侧的诱导标：每个弯 4 块，立在路面外（离中心线 3.65 m，护栏的圆在 3.35 m），有碰撞圆；上山、下山各两块，箭头一左一右
    const ch = G.Roads.chevrons as Any[]; expect(ch.length).toBe(8);
    for (const c of ch) { expect(W.roadDist(c.x, c.z)).toBeGreaterThan(W.ROADHW + 0.5); expect(W.roadDist(c.x, c.z)).toBeLessThan(W.ROADHW + 1.2); expect(Math.hypot(...(W.push(c.x + 0.1, c.z, 0.1) as number[]))).toBeGreaterThan(0.15); expect((W.BENDS as number[][]).some(b => Math.abs(Math.hypot(c.x - b[0], c.z - b[1]) - b[2] - 3.65) < 0.4)).toBe(true); }
    expect(ch.filter(c => c.dir > 0).length).toBe(4);
  });

  it('收油开着：油门踩到底沿中心线开，两个回头弯、沙湾弯、东线路口两个方向都过得去，不出路面、不撞护栏，也没有急刹', () => {
    const G = world(), W = G.W, R = W.roads as number[][][], MR = R[W.NR1], SR = R[W.NR1 + 2].slice(0, -14), rev = (r: number[][]) => r.slice().reverse();
    expect(G.S.assist).toBe(true);   // 沙湾路最后 20 m 进松林，原来就有一个树桩贴着车辙（v0.13.2 也在），不在这次改的弯里，跟随器不开那一段
    for (const [name, path, lim] of [['盘山上山', MR, 1.5], ['盘山下山', rev(MR), 1.5], ['东线往南', R[3].slice(0, 80), 1.5], ['东线往北', rev(R[3].slice(30, 80)), 1.5], ['沙湾去', SR, 2.6], ['沙湾回', rev(SR), 2.6]] as [string, number[][], number][]) {
      const r = follow(G, path); expect(r.done, name).toBe(true); expect(r.maxOff, name).toBeLessThan(lim); expect(r.hits, name).toBe(0); expect(r.hard, name).toBe(0); expect(r.eased, name).toBeGreaterThan(10); expect(r.minV, name).toBeGreaterThanOrEqual(5.9);
    }
    // 盘山：回头弯里约 10 m/s（36 km/h），直道上照样能开到 15 m/s 以上
    const up = follow(G, MR); expect(up.minV).toBeGreaterThan(9.5); expect(up.minV).toBeLessThan(11.5); expect(up.maxV).toBeGreaterThan(15);
    expect(G.bendSpeed(10.9, 'asphalt')).toBeCloseTo(10.4, 0); expect(G.bendSpeed(100, 'asphalt')).toBe(99); expect(G.bendSpeed(5, 'sand')).toBe(G.BEND.min);
  });

  it('收油只在该管的时候管：关掉车道保持、按住 Shift、倒车、不在路上、直路上都不动油门', () => {
    const G = world(), W = G.W, C = G.Car, R = W.roads as number[][][], MR = R[W.NR1];
    G.S.assist = false; const off = follow(G, MR); expect(off.eased).toBe(0); expect(off.hits).toBeGreaterThan(0);   // 不收油：油门到底进回头弯会蹭护栏（这就是用户说的反应不过来）
    G.S.assist = true; const sh = follow(G, MR, { run: true }); expect(sh.eased).toBe(0); expect(sh.maxV).toBeGreaterThan(20);
    // 回头弯前 25 m：同一个位置、同一个车速，只有「开着、往前、在路上、没按 Shift」会收
    const i0 = MR.findIndex(p => Math.hypot(p[0] - 2, p[1] + 75) < 11.3) - 18, a = MR[i0], b = MR[i0 + 1], yaw = Math.atan2(b[0] - a[0], b[1] - a[1]);
    const probe = (o: Any, v: number, x = a[0], z = a[1], y = yaw) => { C.place(x, z, y); C.v = v; C.update(DT, inp(o), true); return { eased: !!C.easing, dv: (C.v - v) / DT }; };
    const on = probe({ th: 1 }, 18); expect(on.eased).toBe(true); expect(on.dv).toBeLessThan(-1); expect(on.dv).toBeGreaterThan(-4.2);   // 在收，但远不到踩刹车的 9.5
    expect(probe({ th: 1, run: true }, 18).eased).toBe(false);
    expect(probe({ th: -1 }, -4, a[0], a[1], yaw + Math.PI).eased).toBe(false);                   // 倒着进弯
    expect(probe({ th: 1 }, 5).eased).toBe(false);                                                // 本来就慢
    G.S.assist = false; expect(probe({ th: 1 }, 18).eased).toBe(false); G.S.assist = true;
    expect(W.bendAhead(a[0], a[1], yaw, 70, 2.4, (r: number) => G.bendSpeed(r, 'asphalt'))).toBeLessThan(18);
    expect(W.bendAhead(a[0], a[1], yaw + Math.PI / 2, 70, 2.4, (r: number) => G.bendSpeed(r, 'asphalt'))).toBe(Infinity);   // 横在路上
    expect(W.bendAhead(-20, 30, 0, 70, 2.4, (r: number) => G.bendSpeed(r, 'grass'))).toBe(Infinity);                        // 草地上
    // 营地南边的直路：开到最高速也不收
    C.place(0, 0, Math.PI); let eased = 0; drive(G, 4, { th: 1 }, () => { if (C.easing) eased++; }); expect(eased).toBe(0); expect(C.v).toBeGreaterThan(15);
    // 松了油门滑进弯：已经比收油减得快，就不再插手
    const coast = probe({}, 18); expect(coast.dv).toBeLessThan(-3);
  });
});
