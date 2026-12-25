import { describe, expect, it } from 'vitest';
import core from '../public/vanlife/js/core.js?raw';
import main from '../public/vanlife/js/main.js?raw';

const src = core.slice(core.indexOf('G.skyNoise = function'), core.indexOf('\n};', core.indexOf('G.skyNoise = function')) + 3);
const G: any = {};
new Function('G', src)(G);

describe('天空的噪声图', () => {
  const N = 64, a: Float32Array = G.skyNoise(N);
  it('每次算出来都一样，数值在 0 到 1 之间，云团和薄云都有起伏', () => {
    expect(Array.from(G.skyNoise(N) as Float32Array)).toEqual(Array.from(a));
    for (const ch of [0, 1]) {
      const v = Array.from(a).filter((_, i) => i % 2 === ch), lo = Math.min(...v), hi = Math.max(...v);
      expect(lo).toBeGreaterThanOrEqual(0); expect(hi).toBeLessThanOrEqual(1); expect(hi - lo).toBeGreaterThan(0.25);
    }
  });
  it('左右、上下接得上，天上没有接缝', () => {
    const at = (x: number, y: number) => a[(((y + N) % N) * N + ((x + N) % N)) * 2];
    let seam = 0, inner = 0;
    for (let i = 0; i < N; i++) { seam = Math.max(seam, Math.abs(at(N - 1, i) - at(0, i)), Math.abs(at(i, N - 1) - at(i, 0))); for (let x = 0; x < N - 1; x++) inner = Math.max(inner, Math.abs(at(x, i) - at(x + 1, i))); }
    expect(seam).toBeLessThanOrEqual(inner * 1.2);
  });
  it('方块云不再画', () => { expect(main).not.toMatch(/D\.clouds/); });
});
