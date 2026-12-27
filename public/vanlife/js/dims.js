/* Vanilo · 出发页「尺寸」的数值与侧视图几何（#213，主设计师 2026-12-11 冻结的规格）
   - 车长 5.0–6.4 m / 0.1 m，车高 2.5–3.05 m / 0.05 m，轴距 3.0–3.8 m / 0.1 m；轴距 ≤ 车长 − 1.9 m。
   - 1.9 m 的推演：前悬（车头到前轴）固定 1.05 m（= 车长一半 2.8 − 前轴 1.75，驾驶舱不变）+ 后悬至少 0.85 m（基线 1.15 m 的约 3/4）。
     后悬下限 0.85 m 是提案值，待建模方核对门窗 / 尾梯锚点。
   - 车长、轴距只在这里和面板里存在，不写 G.S、不改 G.VAN（驾驶、碰撞、车位仍按 5.6 m / 3.4 m）。
   - 车高松手吸附到最近的一档（G.VAN.VARIANTS），档位写入 G.S.variant，这是出发页换顶高的入口。
   这个文件不碰 DOM，tests/vanlifeDims.test.ts 用假的 G 直接跑。 */
'use strict';
(function () {
  const VAN = G.VAN;
  const R = {
    L: { min: 5.0, max: 6.4, step: 0.1 },
    H: { min: 2.5, max: 3.05, step: 0.05 },
    WB: { min: 3.0, max: 3.8, step: 0.1 }
  };
  const FRONT = 1.05, MIN_REAR = 0.85, GAP = FRONT + MIN_REAR;   // 1.9 m
  const r2 = (v) => Math.round(v * 100) / 100;
  const snap = (k, v) => { const o = R[k]; return r2(o.min + Math.round((v - o.min) / o.step) * o.step); };
  const lim = (k, v, lo, hi) => Math.min(Math.min(R[k].max, hi), Math.max(Math.max(R[k].min, lo), v));
  const D = G.Dims = {
    R, GAP, FRONT,
    // 默认：标准车长、当前档位的车高、标准轴距
    defaults(variant) { return { L: VAN.L, H: VAN.VARIANTS[variant | 0].H, WB: VAN.WB }; },
    /* 把某一项设成 v：先按步长取整、夹在范围里，再按「轴距 ≤ 车长 − 1.9」停住（两根滑杆都停，不去推另一根）。返回新的 {L,H,WB}，不改 d */
    set(d, k, v) {
      const n = { L: d.L, H: d.H, WB: d.WB };
      if (!R[k] || !isFinite(v)) return n;
      let x = snap(k, v);
      if (k === 'WB') x = lim(k, x, -Infinity, r2(n.L - GAP));
      else if (k === 'L') x = lim(k, x, r2(n.WB + GAP), Infinity);
      else x = lim(k, x, -Infinity, Infinity);
      n[k] = r2(x); return n;
    },
    // 方向键：±1 步；Shift：±5 步
    nudge(d, k, dir, big) { return D.set(d, k, d[k] + (dir < 0 ? -1 : 1) * (big ? 5 : 1) * R[k].step); },
    // 这一项在当前组合下实际能拖到的范围（滑杆停住的位置），面板用来画灰掉的那一段、写原因
    span(d, k) {
      if (k === 'WB') return { min: R.WB.min, max: Math.min(R.WB.max, r2(d.L - GAP)) };
      if (k === 'L') return { min: Math.max(R.L.min, r2(d.WB + GAP)), max: R.L.max };
      return { min: R[k].min, max: R[k].max };
    },
    // 车高吸附：最近的一档；正好在两档中间时取低的那档
    nearest(H) { let b = 0; VAN.VARIANTS.forEach((v, i) => { if (Math.abs(v.H - H) < Math.abs(VAN.VARIANTS[b].H - H) - 1e-9) b = i; }); return b; },
    isDefault(d, variant) { const z = D.defaults(variant); return d.L === z.L && d.WB === z.WB && d.H === z.H; },
    /* 侧视几何（米，车头朝 +x，地面 y = 0）：前悬固定，轮组跟着轴距走，轮拱跟着轮子；车身只在后段变长，不整体拉伸 */
    geom(d) {
      const front = d.L / 2, fa = front - FRONT, ra = fa - d.WB, rear = -d.L / 2, arch = VAN.R + 0.1;
      // 中门（models.js VAN.SLIDE）锚在车头：基线车头在 +2.8 m，门洞 z0..z1 换算成离车头的距离
      const door0 = front - (VAN.L / 2 - VAN.SLIDE.z0), door1 = front - (VAN.L / 2 - VAN.SLIDE.z1);
      return { front, rear, fa, ra, H: d.H, R: VAN.R, rearOver: r2(ra - rear), arch, door0, door1, doorHit: ra + arch > door0 + 1e-9 };
    },
    fmt(v) { return (Math.round(v * 100) / 100).toFixed(2).replace(/0$/, ''); }   // 5.6 → "5.6"、2.85 → "2.85"、3 → "3.0"
  };
})();
