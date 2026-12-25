import { describe, expect, it } from 'vitest';
import { loadVanlife } from './helpers/vanlife';

describe('HO HO HO 的山谷回声', () => {
  const G = loadVanlife(), at = (x: number, z: number, yaw = 0) => G.A.echoes(x, z, G.W.h(x, z), yaw);
  it('远的山回得更晚、更轻、更闷，一声一声分得开', () => {
    for (const [x, z] of [[0, 2], [-60, 38], [76, -62], [84, 60]]) {
      const e = at(x, z); expect(e.length).toBeGreaterThan(1); expect(e.length).toBeLessThanOrEqual(4);
      for (let i = 1; i < e.length; i++) { expect(e[i].t - e[i - 1].t).toBeGreaterThan(0.25); expect(e[i].vol).toBeLessThan(e[i - 1].vol); expect(e[i].cut).toBeLessThan(e[i - 1].cut); }
    }
  });
  it('靠着山比在营地中间回得快；转身后换一边耳朵', () => {
    expect(at(0, -100)[0].t).toBeLessThan(at(0, 2)[0].t);
    expect(at(0, 2, 0)[0].pan).toBeCloseTo(-at(0, 2, Math.PI)[0].pan, 5);
  });
});
