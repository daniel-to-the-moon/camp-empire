// 点一点（public/vanlife/js/poke.js）：点中谁、走过去、走到才做事。描边画面在 scripts/e2e/vanlife-smoke.mjs。
import { describe, expect, it } from 'vitest';
import { loadVanlife } from './helpers/vanlife';

type Any = any;
const DT = 1 / 60;
const at = (x: number, z: number) => { const G = loadVanlife(), M = G.Me; M.mode = 'walk'; M.sitAt = null; M.tr = null; M.x = x; M.z = z; M.vel = 0; M.y = M.groundY(x, z); G.Pets.reset(1); return G; };
const find = (G: Any, id: string) => G.Poke.targets().find((t: Any) => t.id === id);
const walk = (G: Any, sec: number, th = 0) => { let t = 0; for (; t < sec && G.Poke.go; t += DT) { const p = G.Poke.steer(DT, th, 0); G.Me.update(DT, { th: p ? p.th : th, st: p ? p.st : 0, run: !!(p && p.run), brake: false }); } return t; };

describe('点一点', () => {
  it('近处点吉他，直接坐下弹', () => {
    const G = at(0, 21), c = G.Guitar.crate(); G.Me.x = c.x - 1.2; G.Me.z = c.z - 1.2;
    expect(G.Poke.act(find(G, 'guitar'))).toBe(true); expect(G.Guitar.on).toBe(true); expect(G.Me.mode).toBe('sit');
  });
  for (const yaw of [0, 1.6, 3.1, -1.6]) it(`远处点吉他，自己走过去再弹（镜头朝向 ${yaw}）`, () => {   // 每个朝向单独一条：搭一次地图约 1 秒
    const G = at(-9, 14); G.Cam.mode = 0; G.Cam.yaw = yaw; G.Poke.act(find(G, 'guitar')); expect(G.Guitar.on).toBe(false);
    const t = walk(G, 12); expect(G.Guitar.on).toBe(true); expect(t).toBeLessThan(10);
  });
  it('第一人称下也走得到', () => {
    const G = at(-9, 14); G.Cam.mode = 1; G.Me.yaw = 2.5; G.Poke.act(find(G, 'guitar')); walk(G, 14); expect(G.Guitar.on).toBe(true);
  });
  it('走到一半推方向就让开，不再自己走', () => {
    const G = at(-9, 14); G.Poke.act(find(G, 'guitar')); walk(G, 0.4); expect(G.Poke.go !== null).toBe(true);
    walk(G, 0.1, 1); expect(G.Poke.go).toBe(null); expect(G.Guitar.on).toBe(false);
  });
  it('点猫：先应一声，走到跟前才摸', () => {
    const G = at(0, 14), c = G.Pets.LIST.find((a: Any) => a.id === 'cat'); c.st = 'sit'; c.dur = 99; c.t = 0; G.Me.x = c.x + 1; G.Me.z = c.z;
    G.Poke.act(find(G, 'cat')); expect(G.UI.bubbles.length).toBeGreaterThan(0); expect(c.st).toBe('pet');
  });
  it('猫正被摸或逃开、狗在捡树枝或累了：点了没用的时候不描边', () => {
    const G = at(0, 14), get = (id: string) => G.Pets.LIST.find((a: Any) => a.id === id), c = get('cat'), d = get('dog'); c.hide = d.hide = false; c.h = d.h = 0;
    for (const [a, st, on] of [[c, 'sit', 1], [c, 'pet', 0], [c, 'flee', 0], [d, 'sit', 1], [d, 'fetch', 0], [d, 'tired', 0], [d, 'flee', 0]] as [Any, string, number][]) { a.st = st; expect([a.id, st, !!find(G, a.id)]).toEqual([a.id, st, !!on]); }
  });
  it('铁皮罐：点一下收取，金币只加一次', () => {
    const G = at(4.6, 13.4), g = G.S.gold; G.S.pending = 60; G.Poke.act(find(G, 'jar')); expect(G.S.gold).toBe(g + 60); G.Poke.act(find(G, 'jar')); expect(G.S.gold).toBe(g + 60);
  });
  it('开车、开着面板时点不动', () => {
    const G = at(0, 20); G.Me.mode = 'drive'; expect(G.Poke.can()).toBe(false); expect(G.Poke.act(find(G, 'jar'))).toBe(false);
    G.Me.mode = 'walk'; G.UI.modal = 'book'; expect(G.Poke.can()).toBe(false);
  });
  it('屏幕上点哪个就是哪个；空地不算', () => {
    const G = at(0, 16); G.R.canvas = { clientWidth: 1000, clientHeight: 700 }; G.R.VP = G.M.mul(G.M.persp(0.82, 1000 / 700, 0.3, 520), G.M.lookAt([0, 9, 6], [0, 1, 20], [0, 1, 0]));
    const j = find(G, 'jar'), p = G.R.project(j.x, G.W.h(j.x, j.z) + j.y, j.z); expect(G.Poke.pick(p[0], p[1]).id).toBe('jar'); expect(G.Poke.pick(5, 5)).toBe(null);
  });
});
