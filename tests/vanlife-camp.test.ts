// 布置营地（public/vanlife/js/camp.js）：哪些能挪、哪里不能放、存档、串灯和柴堆跟着走。画面在 scripts/e2e/vanlife-smoke.mjs。
import { describe, expect, it, vi } from 'vitest';
import { loadVanlife } from './helpers/vanlife';

type Any = any;
vi.setConfig({ testTimeout: 60_000 });
// 搭一次地图要一两秒：同一张反复用，每条测试前全部放回原位
let one: Any = null;
const foot = (x = 12, z = 19, fresh = false) => { const G = fresh ? loadVanlife() : (one ??= loadVanlife()), M = G.Me; M.mode = 'walk'; M.sitAt = null; M.tr = null; M.x = x; M.z = z; M.y = M.groundY(x, z); G.R.canvas = { clientWidth: 1280, clientHeight: 800 }; G.Pets.reset(1); if (!fresh) { G.Camp.stop(); G.Camp.reset(); if (G.S.camp !== null || G.W.PROPS.table.x !== 15) G.Camp.reset(); G.Camp.start('table'); G.Camp.stop(); } return G; };
const P = (G: Any, id: string) => G.W.PROPS[id];
const free = (G: Any, id: string, near: number[]) => { const p = P(G, id); let b = null as Any, bd = 1e9; for (let x = -24; x <= 24; x += 0.5) for (let z = -20; z <= 34; z += 0.5) { const d = Math.hypot(x - near[0], z - near[1]); if (d < bd && Math.hypot(x - p.x, z - p.z) > 2 && !G.Camp.why(p, x, z)) { bd = d; b = [x, z]; } } return b; };
const move = (G: Any, id: string, at: number[]) => { const p = P(G, id); G.Camp.grab(p, [p.x, p.z]); G.Camp.drag(at[0], at[1]); return G.Camp.drop(); };

describe('布置营地', () => {
  it('登记了 11 件；都在原位时每一件都算放得下，顶点原样写回', () => {
    const G = foot(), L = Object.values(G.W.PROPS) as Any[]; expect(L.map(p => p.id).sort()).toEqual(['logs', 'pole0', 'pole1', 'pole2', 'pole3', 'table', 'tree0', 'tree1', 'tree2', 'tree3', 'tree4']);
    for (const p of L) { expect([p.id, G.Camp.why(p, p.x, p.z, false)]).toEqual([p.id, '']); expect(p.v1).toBeGreaterThan(p.v0); expect(p.circles.length).toBe(1); expect(!!p.tree).toBe(p.kind === 'tree'); }
    expect(G.W.BULBV[2].length).toBe((G.W.BULBV[1] - G.W.BULBV[0]) * 10); expect(G.W.bulbs.length).toBe(28); expect(G.W.BULBV[2].length % 28).toBe(0);
  });
  it('进出：走在营地里才进得来；进去后时间停住、不能同时点别的；摆好了就退出', () => {
    const G = foot(); expect(G.Camp.start('table')).toBe(true); expect(G.Poke.can()).toBe(false); expect(G.Camp.start('table')).toBe(false); G.Camp.key('Escape'); expect(G.Camp.on).toBe(false); expect(G.Poke.can()).toBe(true);
    G.Me.x = 60; expect(G.Camp.start('table')).toBe(false); G.Me.x = 12; G.Me.mode = 'drive'; expect(G.Camp.start('table')).toBe(false);
  });
  it('挪桌子：顶点和碰撞一起走，旧地方空出来；存档只记挪过的；重新打开还在', () => {
    const G = foot(), p = P(G, 'table'), was = [p.x, p.z]; G.Camp.start('table'); const at = free(G, 'table', [-14, 24]); expect(at).toBeTruthy(); expect(move(G, 'table', at)).toBe(true); G.Camp.stop();
    expect(Math.hypot(p.x - at[0], p.z - at[1])).toBeLessThan(0.01); expect(Math.hypot(...(G.W.push(was[0], was[1], 0.4) as [number, number]))).toBe(0); expect(Math.hypot(...(G.W.push(at[0] + 0.2, at[1], 0.4) as [number, number]))).toBeGreaterThan(0.1);
    let mx = 0, mz = 0; for (let i = 0; i < p.now.length; i += 10) { mx += p.now[i]; mz += p.now[i + 2]; } const n = p.now.length / 10; expect(Math.hypot(mx / n - at[0], mz / n - at[1])).toBeLessThan(0.4);
    expect(Object.keys(G.S.camp)).toEqual(['table']);
    const H = foot(12, 19, true); H.S.camp = JSON.parse(JSON.stringify(G.S.camp)); H.Camp.boot(); expect(P(H, 'table').x).toBeCloseTo(p.x, 1); expect(P(H, 'logs').x).toBe(-7.5);
  });
  it('不能放：路上、车位里、火塘边、收款罐上、营地外、你站的地方；松手退回原位', () => {
    const G = foot(), p = P(G, 'table'); G.Camp.start('table');
    for (const [x, z] of [[0, 0], [9.5, 6], [-9.5, -1], [0, 25], [2.5, 28], [4.6, 15], [40, 40], [13.8, 4.4], [12, 19]]) { expect([x, z, G.Camp.why(p, x, z) !== '']).toEqual([x, z, true]); expect(move(G, 'table', [x, z])).toBe(false); expect([p.x, p.z]).toEqual([15, 15]); }
    expect(G.S.camp == null).toBe(true); expect(Math.hypot(...(G.W.push(15.2, 15, 0.4) as [number, number]))).toBeGreaterThan(0.5);
  });
  it('灯杆：串灯跟着重新连，灯绳不横过车道和车位、不超长', () => {
    const G = foot(), p = P(G, 'pole2'); G.Camp.start('table'); const b = JSON.stringify(G.W.bulbs), at = free(G, 'pole2', [9, 29]); expect(move(G, 'pole2', at)).toBe(true); expect(JSON.stringify(G.W.bulbs) === b).toBe(false);
    const q = P(G, 'pole1'), m = G.W.bulbs[7 + 3]; expect(Math.hypot(m[0] - (p.x + q.x) / 2, m[2] - (p.z + q.z) / 2)).toBeLessThan(0.05);
    for (let x = -24; x <= 24; x += 1.5) for (let z = -20; z <= 34; z += 1.5) if (!G.Camp.why(p, x, z)) for (const o of [P(G, 'pole1'), P(G, 'pole3')]) { expect(Math.hypot(o.x - x, o.z - z)).toBeLessThan(15.01); for (let i = 0; i <= 10; i++) { const u = x + (o.x - x) * i / 10, v = z + (o.z - z) * i / 10; expect(Math.abs(u) < 3 && v < 18).toBe(false); } }
  });
  it('柴堆挪走后，露营者去新地方抱柴，站的位置是空的', () => {
    const G = foot(), p = P(G, 'logs'); G.Camp.start('logs'); expect(G.Camp.woodSpot()).toBe(null); expect(move(G, 'logs', free(G, 'logs', [14, 26]))).toBe(true); const s = G.Camp.woodSpot();
    expect(Math.hypot(s.x - p.x, s.z - p.z)).toBeLessThan(1.7); expect(Math.hypot(...(G.W.push(s.x, s.z, 0.34) as [number, number]))).toBe(0);
  });
  it('挪树：树表跟着走，撞得到新位置；转一下、恢复原样（要点两次）', () => {
    const G = foot(), p = P(G, 'tree1'), n = G.W.TREES.length; G.Camp.start('table'); const at = free(G, 'tree1', [-20, 20]); expect(move(G, 'tree1', at)).toBe(true); expect(G.W.TREES.length).toBe(n);
    expect(G.W.treesNear(at[0], at[1], 0.6)).toContain(p.tree); expect(G.W.treesNear(19, 27, 0.6)).not.toContain(p.tree); G.Camp.sel = P(G, 'table'); expect(G.Camp.turn()).toBe(true); expect(P(G, 'table').rot).toBeGreaterThan(0.3);
    expect(G.Camp.reset()).toBe(false); expect(p.x === 19).toBe(false); expect(G.Camp.reset()).toBe(true); expect([p.x, p.z, P(G, 'table').rot]).toEqual([19, 27, 0]); expect(G.S.camp).toBe(null); expect(G.W.treesNear(19, 27, 0.6)).toContain(p.tree);
    let e = 0; for (let i = 0; i < p.data.length; i++) e = Math.max(e, Math.abs(p.data[i] - p.now[i])); expect(e).toBeLessThan(1e-4);
  });
  it('坏存档不炸：编号不认识、数字不对、放不下的都回原位', () => {
    const G = foot(); for (const c of [5, 'x', { nope: [1, 2, 3] }, { table: [NaN, 1, 0] }, { table: [0, 0, 0] }, { table: [1, 2] }, { table: [900, 900, 0], logs: [9.5, 6, 0] }]) { G.S.camp = c; G.Camp.boot(); expect([P(G, 'table').x, P(G, 'table').z, P(G, 'logs').x]).toEqual([15, 15, -7.5]); }
  });
  it('屏幕和地面对得上：地上一点投到屏幕，再点回去还是它；手机竖屏也一样', () => {
    for (const [w, h] of [[1280, 800], [390, 844]]) { const G = foot(); G.R.canvas = { clientWidth: w, clientHeight: h }; G.Camp.start('table'); const c = G.Camp.view(0.016); G.R.VP = G.M.mul(G.M.persp(c.fov, w / h, c.near, 520), G.M.lookAt(c.pos, c.target, [0, 1, 0]));
      for (const id of w < h ? ['table'] : ['table', 'logs', 'pole0', 'pole1', 'pole2', 'pole3']) { const p = P(G, id), q = G.R.project(p.x, G.W.h(p.x, p.z) + G.Camp.KIND[p.kind].y, p.z); expect([w, id, q[0] > 12 && q[0] < w - 12 && q[1] > 12 && q[1] < h - 150]).toEqual([w, id, true]); }
      for (const [x, z] of [[2, 12], [-4, 20], [5, 8]]) { const q = G.R.project(x, G.W.h(x, z), z), g = G.Camp.ground(q[0], q[1]); expect(Math.hypot(g[0] - x, g[1] - z)).toBeLessThan(0.05); } }
  });
  it('满营地乱挪一通，露营者照样走得到车边、火塘、水电桩，猫狗的路也通', () => {
    const G = foot(); G.Camp.start('table'); let seed = 9; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647, L = Object.values(G.W.PROPS) as Any[]; let done = 0;
    for (let i = 0; i < 400; i++) { const p = L[(r() * L.length) | 0]; if (move(G, p.id, [r() * 60 - 30, r() * 60 - 24])) done++; } expect(done).toBeGreaterThan(20);
    const clear = (x: number, z: number, q: number) => L.every(p => p.circles.every((o: Any) => Math.hypot(o.x - x, o.z - z) >= o.r + q));
    for (const s of [-3.3, 3.3]) for (let z = -26; z <= 17; z++) expect(clear(s, z, 0.3)).toBe(true); for (let a = 0; a < 6.28; a += 0.2) expect(clear(Math.sin(a) * 4.2, 25 + Math.cos(a) * 4.2, 0.3)).toBe(true);
    for (const [a, b] of G.Pets.EDGES) { const u = G.Pets.NODES[a], v = G.Pets.NODES[b]; for (let i = 0; i <= 8; i++) expect(clear(u[0] + (v[0] - u[0]) * i / 8, u[1] + (v[1] - u[1]) * i / 8, 0.2)).toBe(true); }
    for (const q of G.W.pitches) for (let x = -3.7; x <= 3.7; x += 0.5) for (let z = -1.75; z <= 1.75; z += 0.5) expect(clear(q.x + x, q.z + z, 1.1)).toBe(true);
  });
});

describe('挡在镜头和车之间的东西：整件淡出', () => {
  it('路中间的树整棵算、后面和旁边的不算；来访车整件算；你的车永远不淡；没有东西挡就不淡', () => {
    const G = foot(), t = G.W.PROPS.tree1.tree, van = { x: t.x, z: t.z + 7 }; const o = G.blockers([t.x, 4, t.z - 5], van); expect(o.c.some((q: Any) => q[0] === t.x && q[1] === t.z && q[2] > t.r)).toBe(true);
    const back = G.blockers([t.x, 4, t.z + 19], van); expect(!back || !back.c.some((q: Any) => q[0] === t.x && q[1] === t.z)).toBe(true);
    const keep = G.Guests.list; const e = { st: 'parked', x: 200, z: 5 }, f = { st: 'parked', x: 200, z: 20 }; G.Guests.list = [e, f, { st: 'empty', x: 200, z: 5 }]; const g = G.blockers([200, 4, 0], { x: 200, z: 12 }); G.Guests.list = keep; expect(g.g).toEqual([e]);
    expect(G.R.cutAll({ g: [e] }, e)).toBe(1); expect(G.R.cutAll({ g: [e] }, f)).toBe(0); expect(G.R.cutAll({ g: [e] }, 'me')).toBe(-1);
  });
});
