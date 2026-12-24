// 下车步行：空格跳（public/vanlife/js/drive.js）。画面和仪表盘收起在 scripts/e2e/vanlife-smoke.mjs 里检查。
import { describe, expect, it } from 'vitest';
import { loadVanlife } from './helpers/vanlife';

type Any = any;
const DT = 1 / 60;
const foot = () => { const G = loadVanlife(), M = G.Me; M.mode = 'walk'; M.x = 4; M.z = 12; M.vel = 0; M.y = M.groundY(4, 12); return G; };
const run = (G: Any, sec: number, inp: Any = {}) => { let top = 0; for (let t = 0; t < sec; t += DT) { G.Me.update(DT, { th: 0, st: 0, run: false, brake: false, ...inp }); top = Math.max(top, G.Me.j || 0); } return top; };

describe('步行跳跃', () => {
  it('原地跳约 0.6 米，跑起来跳得更高，都会落回地面', () => {
    const G = foot(), M = G.Me;
    expect(M.jump()).toBe(true); const a = run(G, 1); expect(a).toBeGreaterThan(0.45); expect(a < 0.75).toBe(true); expect(M.j).toBe(0); expect(M.vj).toBe(0);
    run(G, 1, { th: 1, run: true }); M.jump(); const b = run(G, 1, { th: 1, run: true }); expect(b).toBeGreaterThan(a + 0.15); expect(b < 1.2).toBe(true); expect(M.j).toBe(0);
  });
  it('空中不能二段跳；快落地时再按会接着跳一次；早按不算', () => {
    const G = foot(), M = G.Me;
    M.jump(); run(G, 0.1); expect(M.jump()).toBe(false); run(G, 0.7); expect(M.j).toBe(0);
    M.jump(); run(G, 0.46); expect(M.jump()).toBe(false); run(G, 0.15); expect(M.j).toBeGreaterThan(0); run(G, 1); expect(M.j).toBe(0);
  });
  it('坐着按空格是起身；开车、上下车时不跳；上车后高度清零', () => {
    const G = foot(), M = G.Me;
    M.mode = 'sit'; M.sitAt = { h: 0.3 }; expect(M.jump()).toBe(false); expect(M.mode).toBe('walk'); expect(M.j > 0).toBe(false);
    M.jump(); run(G, 0.1); M.mode = 'drive'; run(G, 0.05); expect(M.j).toBe(0); expect(M.jump()).toBe(false);
  });
});
