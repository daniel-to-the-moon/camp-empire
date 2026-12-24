// #213 出发页「尺寸（仅预览）」：public/vanlife/js/dims.js 的范围、步长、约束、吸附与侧视几何
import { loadVanlife } from './helpers/vanlife';
import { describe, expect, it } from 'vitest';
import models from '../public/vanlife/js/models.js?raw';
import dimsSrc from '../public/vanlife/js/dims.js?raw';

const num = (re: RegExp) => Number((models.match(re) || [])[1]);
// 假的 G.VAN：数值从 models.js 原文里读，和游戏里的基线保持一致
const VAN = {
  L: num(/VAN = G\.VAN = \{ L: ([\d.]+)/), WB: num(/WB: ([\d.]+)/), R: num(/ R: ([\d.]+), SILL/),
  SLIDE: { z0: num(/SLIDE = VAN\.SLIDE = \{ z0: (-?[\d.]+)/), z1: num(/SLIDE = VAN\.SLIDE = \{ z0: -?[\d.]+, z1: (-?[\d.]+)/) },
  VARIANTS: [...models.matchAll(/\{ id: '(low|high|brow)'.*?H: ([\d.]+)/g)].map((m: RegExpMatchArray) => ({ id: m[1], H: Number(m[2]) }))
};
const G: any = { VAN };
new Function('G', dimsSrc)(G);   // 和浏览器里一样：经典脚本，只认全局 G
const D = G.Dims;

describe('vanlife 出发页尺寸预览（#213）', () => {
  it('基线从 models.js 读到：5.6 m / 3.4 m / 三档 2.5、2.8、3.05', () => {
    expect([VAN.L, VAN.WB, VAN.R]).toEqual([5.6, 3.4, 0.38]);
    expect(VAN.VARIANTS.map((v: { H: number }) => v.H)).toEqual([2.5, 2.8, 3.05]);
    expect(VAN.SLIDE).toEqual({ z0: -0.86, z1: 0.27 });
  });

  it('默认值：标准车长、当前档的车高、标准轴距；恢复默认后 isDefault 成立', () => {
    for (let i = 0; i < 3; i++) {
      const d = D.defaults(i);
      expect(d).toEqual({ L: 5.6, H: VAN.VARIANTS[i].H, WB: 3.4 });
      expect(D.isDefault(d, i)).toBe(true);
    }
    expect(D.isDefault(D.set(D.defaults(1), 'L', 6), 1)).toBe(false);
  });

  it('范围与步长：越界夹住，中间值按步长取整，不出现 0.30000000000000004 这类尾巴', () => {
    const d = D.defaults(0);
    expect(D.set(d, 'L', 9).L).toBe(6.4);
    expect(D.set(d, 'L', 1).L).toBe(5.3);   // 车长下限被轴距 3.4 + 1.9 挡住，不是 5.0
    expect(D.set({ ...d, WB: 3.0 }, 'L', 1).L).toBe(5.0);
    expect(D.set(d, 'L', 5.94).L).toBe(5.9);
    expect(D.set(d, 'H', 2.66).H).toBe(2.65);
    expect(D.set(d, 'H', 99).H).toBe(3.05);
    expect(D.set(d, 'H', 0).H).toBe(2.5);
    expect(D.set({ ...d, L: 6.4 }, 'WB', 3.77).WB).toBe(3.8);
    expect(D.set(d, 'WB', 2).WB).toBe(3.0);
    expect(D.set(d, 'WB', NaN)).toEqual(d);
    expect(D.set(d, 'nope', 1)).toEqual(d);
  });

  it('轴距 ≤ 车长 − 1.9：两根滑杆都停住，不去推另一根', () => {
    let d = D.defaults(1);                       // 5.6 / 3.4，正好在线上（5.6 − 1.9 = 3.7 ≥ 3.4）
    d = D.set(d, 'WB', 3.8); expect(d).toMatchObject({ L: 5.6, WB: 3.7 });
    d = D.set(d, 'L', 5.0); expect(d).toMatchObject({ L: 5.6, WB: 3.7 });   // 车长停在 3.7 + 1.9
    expect(D.span(d, 'L')).toEqual({ min: 5.6, max: 6.4 });
    expect(D.span(d, 'WB')).toEqual({ min: 3.0, max: 3.7 });
    d = D.set(d, 'L', 6.4); d = D.set(d, 'WB', 3.8); expect(d).toMatchObject({ L: 6.4, WB: 3.8 });
    // 穷举所有合法格点：约束永远成立，后悬不少于 0.85 m
    for (let L = 5.0; L <= 6.4001; L += 0.1) for (let W = 3.0; W <= 3.8001; W += 0.1) {
      const x = D.set(D.set(D.defaults(0), 'WB', 3.0), 'L', L), y = D.set(x, 'WB', W);
      expect(y.WB).toBeLessThanOrEqual(Math.round((y.L - 1.9) * 100) / 100 + 1e-9);
      expect(D.geom(y).rearOver).toBeGreaterThanOrEqual(0.85 - 1e-9);
    }
  });

  it('方向键 ±1 步，Shift ±5 步', () => {
    const d = D.defaults(1);
    expect(D.nudge(d, 'L', 1, false).L).toBe(5.7);
    expect(D.nudge(d, 'L', 1, true).L).toBe(6.1);
    expect(D.nudge(d, 'WB', -1, true).WB).toBe(3.0);
    expect(D.nudge(d, 'H', 1, false).H).toBe(2.85);
    expect(D.nudge({ ...d, L: 6.4 }, 'L', 1, true).L).toBe(6.4);
  });

  it('车高吸附到最近一档；两档正中取低的', () => {
    expect([2.5, 2.6, 2.65, 2.7, 2.8, 2.9, 2.95, 3.0, 3.05].map(D.nearest)).toEqual([0, 0, 0, 1, 1, 1, 2, 2, 2]);
  });

  it('侧视几何：基线和 models.js 的前后轴一致；轴距只挪轮组、车头和中门不动，车身往后长', () => {
    const g = D.geom(D.defaults(1));
    expect(g.fa).toBeCloseTo(1.75); expect(g.ra).toBeCloseTo(-1.65); expect(g.rearOver).toBeCloseTo(1.15);
    expect(g.door0).toBeCloseTo(-0.86); expect(g.door1).toBeCloseTo(0.27); expect(g.doorHit).toBe(false);
    const a = D.geom({ L: 6.0, H: 2.8, WB: 3.4 }), b = D.geom({ L: 6.0, H: 2.8, WB: 3.8 });
    expect(b.front - b.fa).toBeCloseTo(a.front - a.fa);          // 前轴到车头不变
    expect(a.fa - a.ra).toBeCloseTo(3.4); expect(b.fa - b.ra).toBeCloseTo(3.8);
    expect(b.front - b.door0).toBeCloseTo(a.front - a.door0);    // 中门锚在车头
    expect(a.front - a.rear).toBeCloseTo(6.0);
    // 轴距 3.0 时后轮拱碰到中门：面板上要说明「只能看看」
    expect(D.geom({ L: 5.6, H: 2.5, WB: 3.0 }).doorHit).toBe(true);
    expect(D.geom({ L: 5.6, H: 2.5, WB: 3.1 }).doorHit).toBe(false);
  });

  it('读数格式', () => {
    expect([5.6, 2.85, 3, 3.05, 6.4].map(D.fmt)).toEqual(['5.6', '2.85', '3.0', '3.05', '6.4']);
  });
});

describe('出发页的 3D 预览车（models.js previewVan）', () => {
  it('车尾按车长走、车头不动，后轮拱跟着轴距；车高照实；重做时释放上一辆', () => {
    const G = loadVanlife(), freed: unknown[] = []; G.R.mesh = (d: Float32Array) => ({ d }); G.R.free = (m: unknown) => freed.push(m);
    const box = (d: Float32Array, k: number) => { let a = 1e9, b = -1e9; for (let i = k; i < d.length; i += 10) { a = Math.min(a, d[i]!); b = Math.max(b, d[i]!); } return [a, b]; };
    const base = G.previewVan({ L: 5.6, H: 2.8, WB: 3.4 }), long = G.previewVan({ L: 6.4, H: 3.05, WB: 3.8 }, base), short = G.previewVan({ L: 5, H: 2.5, WB: 3 }, long);
    const z = (v: any) => box(v.paint.d, 2);
    expect(z(long)[1]).toBeCloseTo(z(base)[1]!, 5); expect(z(base)[0]! - z(long)[0]!).toBeCloseTo(0.8, 4); expect(z(short)[0]! - z(base)[0]!).toBeCloseTo(0.6, 4);
    expect([base.ra, long.ra, short.ra].map((x: number) => Math.round(x * 100) / 100)).toEqual([-1.65, -2.05, -1.25]);
    // 轮拱是最后加进固定件的两块：中心就在后轴上
    for (const v of [base, long, short]) { const d = v.fixed.d.slice(-360 * 2), r = box(d, 2); expect((r[0]! + r[1]!) / 2).toBeCloseTo(v.ra, 2); }
    expect(long.H).toBe(3.05); expect(freed).toHaveLength(10);
  });
});
