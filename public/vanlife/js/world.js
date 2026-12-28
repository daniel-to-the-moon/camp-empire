/* Vanilo · 山谷：昼夜环境、地形、道路、营地、旧镇、湖、山坡、麦田 */
'use strict';
(function () {
  const M = G.M, hex = G.hex, clamp = G.clamp, lerp = G.lerp, smooth = G.smooth;

  /* ---------- 昼夜 ---------- */
  const K = (h, zen, hor, sun, si, sky, gnd, fog, den, night, cloud) => ({ h, zen: hex(zen), hor: hex(hor), sun: G.mul3(hex(sun), si * 0.92), sky: G.mul3(hex(sky), 0.6), gnd: G.mul3(hex(gnd), 0.6), fog: hex(fog), den, night, cloud: hex(cloud) });
  const KEYS = [
    K(0, '#111a3c', '#2b3562', '#9fb4ee', 0.5, '#5c6aa6', '#39446e', '#252e56', 0.0058, 1, '#3d4874'),
    K(4.6, '#18224e', '#3c3a6a', '#9fb4ee', 0.46, '#5c6aa6', '#39446e', '#2b3258', 0.0058, 1, '#4a4f7c'),
    K(5.6, '#3a4a86', '#e59a84', '#ffb690', 0.45, '#6a6a96', '#4a4258', '#8a6f8a', 0.0068, 0.5, '#f0a79a'),
    K(6.8, '#6f8fc8', '#ffcfa6', '#ffd2a2', 0.95, '#a3a6c6', '#8c7a70', '#eebfa6', 0.0064, 0.04, '#ffd9c4'),
    K(9.5, '#62a3dc', '#cfe7ee', '#fff0d2', 0.9, '#b4c8dc', '#9c937a', '#cfe1e6', 0.0048, 0, '#ffffff'),
    K(14.5, '#5f9ede', '#d8eaee', '#fff2d8', 0.92, '#b8cbde', '#a0957a', '#d4e3e6', 0.0048, 0, '#ffffff'),
    K(16.8, '#7f93c4', '#f3cfa0', '#ffcd8c', 1.06, '#aaa2bc', '#a68a6e', '#eccaa4', 0.0056, 0, '#fbe3dc'),
    K(18.6, '#5d6aa8', '#f6a878', '#ff9a5c', 0.86, '#8d86aa', '#8a7064', '#dda088', 0.0062, 0.12, '#f2b3a8'),
    K(19.6, '#333f78', '#a8708c', '#c58aa8', 0.34, '#5a5c8c', '#3e3a56', '#5c5078', 0.0066, 0.62, '#a8809c'),
    K(20.6, '#151f48', '#313868', '#9fb4ee', 0.48, '#5c6aa6', '#39446e', '#272f58', 0.0058, 1, '#434c78'),
    K(24, '#111a3c', '#2b3562', '#9fb4ee', 0.5, '#5c6aa6', '#39446e', '#252e56', 0.0058, 1, '#3d4874')
  ];
  G.Env = {
    compute(hour) {
      let i = 0; while (i < KEYS.length - 2 && hour >= KEYS[i + 1].h) i++;
      const a = KEYS[i], b = KEYS[i + 1], t = clamp((hour - a.h) / (b.h - a.h), 0, 1);
      const e = {};
      for (const k of ['zen', 'hor', 'sun', 'sky', 'gnd', 'fog', 'cloud']) e[k] = G.mix3(a[k], b[k], t);
      e.fogDen = lerp(a.den, b.den, t); e.night = lerp(a.night, b.night, t); e.hour = hour;
      // 太阳：5.4 时升、19.4 时落
      const u = (hour - 5.4) / 14, el = Math.sin(Math.PI * clamp(u, 0, 1)) * 1.02, az = -0.3 - u * (Math.PI - 0.6);   // #161：+x 是东。太阳从东偏南升起，过正南（−z），在西偏南落下
      const elS = Math.max(el, -0.2);
      e.sunDir = [Math.cos(elS) * Math.cos(az), Math.sin(elS), Math.cos(elS) * Math.sin(az)];
      if (u < 0 || u > 1) e.sunDir = [Math.cos(az), -0.25, Math.sin(az)];
      const mu = ((hour + 5) % 24) / 12; const mel = 0.55 + 0.35 * Math.sin(Math.PI * clamp(mu, 0, 1));
      e.moonDir = [Math.cos(mel) * Math.cos(2.2 - mu), Math.sin(mel), Math.cos(mel) * Math.sin(2.2 - mu)];
      const day = (u > 0.02 && u < 0.98);
      let ld = day ? e.sunDir.slice() : e.moonDir.slice();
      if (ld[1] < 0.26) { ld[1] = 0.26; const l = Math.hypot(ld[0], ld[1], ld[2]); ld = [ld[0] / l, ld[1] / l, ld[2] / l]; }
      e.lightDir = ld; e.shadowK = 1;
      e.sunGlow = G.mul3(e.sun, day ? 0.9 : 0);
      const pl = 0.35 + 0.65 * (1 - e.night); e.partLight = [pl, pl, pl * (1 + e.night * 0.15)];
      e.spotPos = [0, -100, 0]; e.spotDir = [0, 0, 1]; e.spotCol = [1, 0.9, 0.7]; e.spotOn = 0; e.spotWide = 0.8; e.fire = [0, -100, 0, 0];
      return e;
    },
    part(h) { return h < 4.8 ? 'late' : h < 6.8 ? 'dawn' : h < 11 ? 'am' : h < 13.5 ? 'noon' : h < 16.5 ? 'pm' : h < 19.2 ? 'dusk' : h < 21 ? 'eve' : 'late'; },
    label(h) { return ({ late: tt('深夜', 'Late night'), dawn: tt('清晨', 'Early morning'), am: tt('上午', 'Morning'), noon: tt('中午', 'Noon'), pm: tt('午后', 'Afternoon'), dusk: tt('黄昏', 'Dusk'), eve: tt('入夜', 'Nightfall') })[this.part(h)]; }
  };

  /* ---------- 地形 ---------- */
  const W = G.W = { SIZE: 132, N: 120, CELL: 2.2, WATER: -1.2, LIMIT: 110 };
  const CAMP = W.CAMP = { x: 0, z: 2 }, TOWN = W.TOWN = { x: 76, z: -62 }, LAKE = W.LAKE = { x: -70, z: 38 }, HILL = W.HILL = { x: -80, z: -70 }, MILL = W.MILL = { x: 84, z: 76 }, WOODS = W.WOODS = { x: -12, z: 86 }, FORD = W.FORD = { x: 68, z: 37 };
  // 山口修车厂（#191）：地图最西边靠山脚。x/z 是车间中心，朝 +x 开门；f* 是整平圆心，r0 内全平、r1 外不动
  const GAR = W.GAR = { x: -95, z: -24, yaw: Math.PI / 2, fx: -91, fz: -24, r0: 16, r1: 23, R: 26 };
  // 修车厂这一圈：整平、换地面、散布植被里的东西不放进来（只删几何，不改随机数序列，别处的树一棵不动）
  W.inGarage = (x, z, m) => Math.hypot(x - GAR.fx, z - GAR.fz) < GAR.R + (m || 0);
  const gauss = (dx, dz, s) => Math.exp(-(dx * dx + dz * dz) / (2 * s * s));

  function catmull(pts, step) {
    const out = [], P = (i) => pts[clamp(i, 0, pts.length - 1)];
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
      const len = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]), n = Math.max(2, Math.ceil(len / step));
      for (let k = 0; k < n; k++) {
        const t = k / n, t2 = t * t, t3 = t2 * t;
        out.push([
          0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
          0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)]);
      }
    }
    out.push(pts[pts.length - 1].slice());
    return out;
  }
  const RIVER = catmull([[16, 132], [30, 92], [46, 60], [68, 37], [98, 29], [132, 24]], 3);
  function distPoly(poly, x, z) {
    let best = 1e9;
    for (let i = 0; i < poly.length - 1; i++) {
      const ax = poly[i][0], az = poly[i][1], bx = poly[i + 1][0], bz = poly[i + 1][1];
      const dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
      const d = Math.hypot(x - ax - dx * t, z - az - dz * t); if (d < best) best = d;
    }
    return best;
  }
  W.riverDist = (x, z) => (x < 0 || z < 0) ? 99 : distPoly(RIVER, x, z);
  W.across = (x, z) => {
    if (x < 16) return false;
    for (let i = 0; i < RIVER.length - 1; i++) { const a = RIVER[i], b = RIVER[i + 1]; if (x >= a[0] && x <= b[0]) { const t = (x - a[0]) / (b[0] - a[0] || 1); return z > a[1] + (b[1] - a[1]) * t; } }
    return false;
  };
  const flat = (h, cx, cz, r0, r1, target, x, z) => lerp(h, target, smooth(r1, r0, Math.hypot(x - cx, z - cz)));
  function rawH0(x, z) {
    let h = G.fbm(x * 0.013 + 3.1, z * 0.013 - 1.7) * 2.6 - 0.75;
    h += 5.6 * gauss(x - HILL.x, z - HILL.z, 14);
    h = flat(h, HILL.x, HILL.z, 5, 11, 5.6, x, z);
    h = flat(h, CAMP.x, CAMP.z + 6, 22, 34, 0.25, x, z);
    h = flat(h, TOWN.x + 4, TOWN.z - 6, 16, 26, 0.3, x, z);
    h = flat(h, MILL.x, MILL.z, 9, 18, 0.5, x, z);
    h = flat(h, WOODS.x, WOODS.z, 6, 14, 0.4, x, z);
    h -= 4.9 * gauss(x - LAKE.x, z - LAKE.z, 14.5);
    const dr = W.riverDist(x, z);
    if (dr < 16) {
      const fk = smooth(18, 5, Math.hypot(x - FORD.x, z - FORD.z));
      const bed = lerp(-2.2, -1.62, fk), k = smooth(lerp(10, 15, fk), 3, dr);
      h = Math.min(h, lerp(h, bed, k));
    }
    const d = Math.max(Math.abs(x), Math.abs(z));
    if (d > 104) h += Math.pow((d - 104) / 14, 2) * 10 * smooth(5, 14, dr);
    return h;
  }
  GAR.h = rawH0(GAR.fx, GAR.fz);

  /* ---------- 云岭与沙湾（#204）：南边起一座山，盘山公路、临崖公路；西北角一片沙丘 ----------
     原来的地形 rawH0 一点不改：山和沙丘只叠在 rawH 上，散布植被仍按 W.h0 判断，随机数序列不变（同 #191 修车厂）。 */
  // 带高度的 catmull：控制点 [x, z, y]，xz 和 catmull() 的算法一样；y 为 null 取原地形高度（路口，和原来的路接平）
  function catmull3(pts, step) {
    const P = pts.map(p => [p[0], p[1], p[2] == null ? rawH0(p[0], p[1]) : p[2]]), out = [], Q = (i) => P[clamp(i, 0, P.length - 1)];
    for (let i = 0; i < P.length - 1; i++) {
      const p0 = Q(i - 1), p1 = Q(i), p2 = Q(i + 1), p3 = Q(i + 2);
      const len = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]), n = Math.max(2, Math.ceil(len / step));
      for (let k = 0; k < n; k++) {
        const t = k / n, t2 = t * t, t3 = t2 * t;
        out.push([0, 1, 2].map(d => 0.5 * ((2 * p1[d]) + (-p0[d] + p2[d]) * t + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * t2 + (-p0[d] + 3 * p1[d] - 3 * p2[d] + p3[d]) * t3)));
      }
    }
    out.push(P[P.length - 1].slice());
    return out;
  }
  // 弯道按圆弧取控制点（v0.13.3）：圆心 (cx, cz)、半径 r，角度从 a0 转到 a1（度，atan2(z, x) 的方向），分 n 段；带 y0、y1 时高度匀着变（给 catmull3 用），不带就是平面点。
  // 每段不超过 20°，catmull 穿过去量出来的中心线半径约为 r × 0.96
  const bend = (cx, cz, r, a0, a1, y0, y1, n) => { if (n == null) { n = y0; y0 = null; } return Array.from({ length: n + 1 }, (_, k) => { const a = (a0 + (a1 - a0) * k / n) * Math.PI / 180, p = [cx + r * Math.cos(a), cz + r * Math.sin(a)]; if (y0 != null) p.push(lerp(y0, y1, k / n)); return p; }); };
  // 盘山公路（沥青）：从东线 (46,-58) 路口上山，三段之字、两个回头弯，到垭口约 11 m 高。
  // v0.13.3（用户 2026-12-28「S 弯太小，反应不过来」）：回头弯从半径 4～5 m 放大到 11 m 的圆弧（量出来 ≥ 10.5 m）。三段之字原来只隔 12 m，放不下直径 22 m 的弯，
  // 所以两个弯各往外鼓：西弯圆心 (2,-75)，东弯圆心 (35,-89)，中间一段斜着接两条公切线；相邻两段中心线至少隔 10 m。垭口前最后三个控制点不动
  const MROAD = W.MROAD = catmull3([[46, -58, null], ...bend(34.2, -55.9, 11.99, -10, -97, 0, 0.8, 5).slice(1), [25.4, -66.9, 1.1], [18, -65.9, 1.5], [10.7, -65, 1.8], ...bend(2, -75, 11, 83, 285, 2.1, 4.7, 11),
    [11.7, -83.8, 5.2], [18.5, -82, 5.6], [25.3, -80.2, 6.1], ...bend(35, -89, 11, 105, -99, 6.6, 9.1, 11), [26.2, -98.7, 9.3], [19.1, -97.6, 9.4], [12, -96.5, 9.6], [0, -97, 10.4], [-10, -97.5, 11]], 1.4);
  W.BENDS = [[2, -75, 11], [35, -89, 11]];   // 两个回头弯的圆心和半径：roads.js 在外侧立诱导标
  // 临崖公路（碎石）：从垭口沿山脊北缘往西，一侧石壁一侧悬崖，下到日出坡接回南线 (-77,-64)
  const CROAD = W.CROAD = catmull3([[-10, -97.5, 11], [-24, -96.5, 10.9], [-38, -93.5, 10.3], [-50, -89, 9.2], [-60, -83, 7.6], [-68, -75, 6.2], [-74, -68.5, 5.6], [-77, -64, null]], 1.4);
  // 沙地车辙路：湖东路 (-32,62) 往西北进沙湾，绕一圈从松林边回到 (-12,84)；贴着沙丘起伏，不削路基。v0.13.3：最西头的急弯（半径约 5 m）换成半径 11.5 m 的半圆
  const SROAD = W.SROAD = catmull([[-32, 62], [-46, 70], [-64, 75], [-72, 75.7], [-80, 76.4], ...bend(-87, 88.5, 11.5, -95, -270, 9), [-80, 100], [-73, 100], [-66, 100], [-48, 95], [-30, 92], [-12, 84]], 1.4);
  const pw = (T, v) => { if (v <= T[0][0]) return T[0][1]; for (let i = 1; i < T.length; i++) if (v <= T[i][0]) { const a = T[i - 1], b = T[i]; return lerp(a[1], b[1], (v - a[0]) / (b[0] - a[0])); } return T[T.length - 1][1]; };
  const CZ = CROAD.map(p => [p[0], p[1]]).reverse(), CY = CROAD.map(p => [p[0], p[2]]).reverse();   // 临崖路按 x 查 z、y（x 单调）
  const FACE = [[57, 0], [63, 0.4], [69, 2.4], [76, 4.2], [83, 6], [90, 8], [96, 10.2], [101, 14.5], [108, 18]];   // 云岭北坡：键是 −z，越往南越高
  function mtnShape(h, x, z) {
    if (z > -56 || x < -80 || x > 66) return h;
    const wc = smooth(-11, -21, x) * smooth(-78, -69, x);   // 0 = 盘山北坡，1 = 临崖段
    const face = pw(FACE, -z) * smooth(64, 44, x);
    let cl = 0;
    if (wc > 0) { const zr = pw(CZ, x), yr = pw(CY, x); cl = yr * smooth(zr + 6.5, zr + 3, z) + 7 * smooth(zr - 2, zr - 14, z) * smooth(4, 13, Math.hypot(x - HILL.x, z - HILL.z)); }
    return Math.max(h, lerp(face, cl, wc));
  }
  // 削路基：路面两侧 0.7 m 内削平到路面高度，再 2.3 m 过渡回山坡（上坡侧成土坎，下坡侧成陡坡）
  const CUT = MROAD.concat([[1e3, 1e3, 0]], CROAD), HW0 = 2.9;
  function carve(h, x, z) {
    if (z > -52) return h;
    let bd = 1e9, by = 0;
    for (let i = 0; i < CUT.length - 1; i++) {
      const a = CUT[i], b = CUT[i + 1]; if (b[0] > 999 || a[0] > 999) continue;
      if (Math.abs(x - a[0]) > 9 || Math.abs(z - a[1]) > 9) continue;
      const dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1), d = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
      if (d < bd) { bd = d; by = lerp(a[2], b[2], t); }
    }
    return bd > HW0 + 3 ? h : lerp(h, by, smooth(HW0 + 3, HW0 + 0.7, bd));
  }
  const DUNE = W.DUNE = { x: -78, z: 88, rx: 24, rz: 17 };
  W.duneK = (x, z) => Math.hypot((x - DUNE.x) / DUNE.rx, (z - DUNE.z) / DUNE.rz);
  W.inDunes = (x, z) => W.duneK(x, z) < 1;
  const dune = (x, z) => { const k = W.duneK(x, z); return k >= 1 ? 0 : smooth(1, 0.65, k) * 1.25 * (0.5 + 0.5 * Math.sin(x * 0.21 + z * 0.08 + Math.sin(z * 0.15) * 1.8)); };
  const rawH = (x, z) => carve(mtnShape(flat(rawH0(x, z), GAR.fx, GAR.fz, GAR.r0, GAR.r1, GAR.h, x, z), x, z), x, z) + dune(x, z);
  const N = W.N, CELL = W.CELL, SIZE = W.SIZE;
  const grid = (f) => { const A = new Float32Array((N + 1) * (N + 1)); for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) A[j * (N + 1) + i] = f(-SIZE + i * CELL, -SIZE + j * CELL); return A; };
  const sampler = (A) => (x, z) => {
    const fx = clamp((x + SIZE) / CELL, 0, N - 0.001), fz = clamp((z + SIZE) / CELL, 0, N - 0.001);
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, o = j * (N + 1) + i;
    return A[o] * (1 - u) * (1 - v) + A[o + 1] * u * (1 - v) + A[o + N + 1] * (1 - u) * v + A[o + N + 2] * u * v;
  };
  const HG = grid(rawH);
  W.h = sampler(HG);
  W.h0 = sampler(grid(rawH0));   // 没整平修车厂以前的地形：只给散布植被做判断用，保证别处的树、石头、花一样不变
  W.inMtn = (x, z) => z < -54 && W.h(x, z) - W.h0(x, z) > 0.4;   // 云岭范围：山叠上去的地方（#204）
  W.normal = (x, z) => { const e = 0.8, dx = W.h(x + e, z) - W.h(x - e, z), dz = W.h(x, z + e) - W.h(x, z - e); const l = Math.hypot(dx, 2 * e, dz); return [-dx / l, 2 * e / l, -dz / l]; };

  /* ---------- 道路 ---------- */
  const ROADS = [
    [[0, 18], [0, 0], [0, -26], [0, -44]],
    [[-66, -50], [-46, -57], [-22, -51], [0, -44], [22, -51], [46, -58], [70, -58]],
    [[-66, -50], [-72, -56], [-77, -64], [-80, -70]],
    [[70, -58], [80, -36], [78, -6], [70.2, 4.7], [62.44, 15.46], [60.97, 18.09], [60.14, 20.99], [60, 24], [60.51, 26.82], [61.64, 29.46], [63.31, 31.8], [68, 37], [77, 51], [82, 72]],   // v0.13.3：(60,24) 路口的急弯（半径约 7 m）改成过路口的一段半径 13 m 的圆弧，路口和浅滩两个点不动
    [[-66, -50], [-74, -24], [-60, 0], [-44, 16], [-41, 40], [-32, 62], [-12, 84]],
    [[-12, 84], [10, 72], [26, 46], [40, 29], [60, 24]],
    [[0, -26], [-20, -21], [-36, -4], [-44, 16]]
  ].map(r => catmull(r, 1.4));
  // 东线改弯以前的中心线：只给建场景时的摆放和随机数用（路面缎带的抖色、路边草、W.roadDist0/1），保证山谷里别的东西一样不变（同 #191、#204 的做法）
  const R3OLD = catmull([[70, -58], [80, -36], [78, -6], [60, 24], [68, 37], [77, 51], [82, 72]], 1.4), SCAT = ROADS.map((r, i) => i === 3 ? R3OLD : r);
  // 修车厂支路（#191）：从西线 (-74,-24) 的路口往西进院子。放在最后，路面缎带由 garage.js 画；原来的几条路照旧
  const NR0 = W.NR0 = ROADS.length; ROADS.push(catmull([[-74, -24], [-80, -24], [-86.5, -24]], 1.4));
  // #204：盘山、临崖、沙地三条新路接在最后；路口坐标和原路控制点完全一样，寻路图会自动连上
  const NR1 = W.NR1 = ROADS.length; ROADS.push(MROAD.map(p => [p[0], p[1]]), CROAD.map(p => [p[0], p[1]]), SROAD);
  W.roadKinds = ROADS.map((r, i) => i < NR1 ? 'dirt' : ['mtn', 'cliff', 'sand'][i - NR1]);
  W.roads = ROADS; W.ROADHW = 2.9;
  const DFN = 266;
  const distField = (list) => {
    const DF = new Float32Array(DFN * DFN).fill(99);
    for (const r of list) for (const p of r) {
      const ci = Math.round(p[0] + 133), cj = Math.round(p[1] + 133);
      for (let j = cj - 10; j <= cj + 10; j++) for (let i = ci - 10; i <= ci + 10; i++) {
        if (i < 0 || j < 0 || i >= DFN || j >= DFN) continue;
        const d = Math.hypot(i - 133 - p[0], j - 133 - p[1]); if (d < DF[j * DFN + i]) DF[j * DFN + i] = d;
      }
    }
    return (x, z) => {
      const fx = clamp(x + 133, 0, DFN - 1.001), fz = clamp(z + 133, 0, DFN - 1.001), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, o = j * DFN + i;
      return DF[o] * (1 - u) * (1 - v) + DF[o + 1] * u * (1 - v) + DF[o + DFN] * (1 - u) * v + DF[o + DFN + 1] * u * v;
    };
  };
  W.roadDist = distField(ROADS);
  W.roadDist0 = distField(SCAT.slice(0, NR0));   // 没有支路时的路距：同 W.h0，只给散布植被用
  W.roadDist1 = distField(SCAT.slice(0, NR0).concat(ROADS.slice(NR0, NR1)));   // #204 以前的全部路（含修车厂支路）：建场景时用，保证原来的摆放不变
  const DK = { mtn: distField([ROADS[NR1]]), cliff: distField([ROADS[NR1 + 1]]), sand: distField([ROADS[NR1 + 2]]) };
  W.newRoadDist = distField(ROADS.slice(NR1));
  // 这一点是哪种路：dirt（原来的土路）、mtn（沥青盘山）、cliff（碎石临崖）、sand（沙地车辙）
  W.roadKind = (x, z) => { if (W.newRoadDist(x, z) > 4) return 'dirt'; let k = 'dirt', b = W.roadDist1(x, z); for (const n in DK) { const d = DK[n](x, z); if (d < b) { b = d; k = n; } } return k; };
  // 林荫道：东线 x 5–42 这一段，两排行道树（#204）
  W.inAvenue = (x, z) => x > 4 && x < 43 && z < -41 && z > -62 && W.roadDist1(x, z) < W.ROADHW + 0.6;
  // 最近的路段：返回到路中心的距离、最近点和路的走向（车道保持用）
  W.roadDir = (x, z) => {
    if (W.roadDist(x, z) > 9) return null; let best = 1e9, out = null;
    for (const r of ROADS) for (let i = 1; i < r.length; i++) {
      const a = r[i - 1], b = r[i], dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1, t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / l2, 0, 1), px = a[0] + dx * t, pz = a[1] + dz * t, d = Math.hypot(x - px, z - pz);
      if (d < best) { best = d; out = { d, cx: px, cz: pz, yaw: Math.atan2(dx, dz) }; }
    }
    return out;
  };
  // NPC 观光的寻路（#178）：所有路的采样点连成一张图，坐标相同的点就是路口；涉水的点不走（浅滩自动排除）
  let RG = null;
  function roadGraph() {
    const pts = [], adj = [], key = new Map();
    const id = (p) => { const k = Math.round(p[0] * 100) + ',' + Math.round(p[1] * 100); if (key.has(k)) return key.get(k); key.set(k, pts.length); pts.push(p); adj.push([]); return pts.length - 1; };
    for (const r of ROADS) { let prev = -1; for (const p of r) { const i = id(p); if (W.surface0(p[0], p[1]).type === 'water') { prev = -1; continue; } if (prev >= 0 && prev !== i) { const d = Math.hypot(p[0] - pts[prev][0], p[1] - pts[prev][1]); adj[prev].push([i, d]); adj[i].push([prev, d]); } prev = i; } }
    return { pts, adj };
  }
  // 从离 a 最近的路点走到离 b 最近的路点，返回中心线点列 [[x,z]...]；走不通返回 null
  W.route = (ax, az, bx, bz) => {
    const g = RG || (RG = roadGraph()), n = g.pts.length, near = (x, z) => { let bi = -1, bd = 1e9; for (let i = 0; i < n; i++) { if (!g.adj[i].length) continue; const d = Math.hypot(g.pts[i][0] - x, g.pts[i][1] - z); if (d < bd) { bd = d; bi = i; } } return bi; };
    const s = near(ax, az), t = near(bx, bz); if (s < 0 || t < 0) return null;
    const dist = new Float64Array(n).fill(Infinity), from = new Int32Array(n).fill(-1), done = new Uint8Array(n); dist[s] = 0;
    for (;;) { let u = -1, ud = Infinity; for (let i = 0; i < n; i++) if (!done[i] && dist[i] < ud) { ud = dist[i]; u = i; } if (u < 0 || u === t) break; done[u] = 1; for (const [v, w] of g.adj[u]) if (ud + w < dist[v]) { dist[v] = ud + w; from[v] = u; } }
    if (!isFinite(dist[t])) return null; const out = []; for (let i = t; i >= 0; i = from[i]) { out.push(g.pts[i].slice()); if (i === s) break; } return out.reverse();
  };
  W.inWheat = (x, z) => W.across(x, z) && W.riverDist(x, z) > 8 && Math.max(Math.abs(x), Math.abs(z)) < 112 && Math.hypot(x - MILL.x, z - MILL.z) > 13;
  W.inCamp = (x, z) => Math.hypot(x - CAMP.x, z - CAMP.z - 6) < 27;
  W.inTown = (x, z) => Math.hypot(x - TOWN.x - 4, z - TOWN.z + 6) < 21;
  // 路面类型：决定扬尘、颠簸与速度。surface0 不看结冰（NPC、小动物、寻路用：有没有雪它们走的都一样）
  W.surface0 = (x, z) => {
    const depth = W.WATER - W.h(x, z);
    if (depth > 0.04) return { type: 'water', depth };
    if (W.roadDist(x, z) < W.ROADHW) {
      const k = W.roadKind(x, z);
      if (k === 'mtn') return { type: 'asphalt', depth, zone: 'mtn' };
      if (k === 'cliff') return { type: 'gravel', depth, zone: 'cliff' };
      if (k === 'sand') return { type: 'sand', depth, zone: W.inDunes(x, z) ? 'dunes' : 'sandroad' };
      return { type: 'road', depth, zone: W.inAvenue(x, z) ? 'avenue' : null };
    }
    if (W.inCamp(x, z) || W.inTown(x, z) || W.inGarage(x, z, -8)) return { type: 'dirt', depth };
    if (W.inDunes(x, z)) return { type: 'sand', depth, zone: 'dunes' };
    if (depth > -0.4) return { type: 'sand', depth };
    if (W.inWheat(x, z)) return { type: 'wheat', depth };
    return { type: 'grass', depth };
  };
  /* ---------- 结冰的镜湖（v0.13.3，用户 2026-12-28「雪天结冰湖面车开不上」）----------
     圣诞雪谷开着时只有镜湖冻上，河不冻（浅滩和涉水喉照旧有用）。冰面比水面高 3 cm，岸边和地面接平：车、人、驯鹿都站在冰上，不沉到湖底。
     判断只在这里：W.onIce 是不是冰面、W.gy 站立高度、W.surface 的 'ice'。地图包关着时 W.gy 就是 W.h、W.surface 就是 W.surface0，别处一点不变 */
  W.ICE = W.WATER + 0.03;
  W.iced = () => !!(G.Xmas && G.Xmas.on);
  W.inLake = (x, z) => Math.hypot(x - LAKE.x, z - LAKE.z) < 44;   // 镜湖的水全在这一圈里（最远约 27 m），河在 x > 0 那边
  W.onIce = (x, z) => W.iced() && W.inLake(x, z) && W.WATER - W.h(x, z) > 0.04;
  W.gy = (x, z) => { const h = W.h(x, z); return h < W.ICE && W.iced() && W.inLake(x, z) ? W.ICE : h; };
  W.surface = (x, z) => { const s = W.surface0(x, z); return s.type === 'water' && W.iced() && W.inLake(x, z) ? { type: 'ice', depth: 0, zone: 'ice' } : s; };
  // 解冻（关掉地图包，或读到的档停在冰面上而雪已经关了）：从原地一圈一圈往外找最近的一处干岸，r 米内没有障碍、没有水、不压着路；找不到返回 null
  W.shore = (x, z, r) => {
    for (let d = 0; d < 70; d += 1) for (let k = 0, n = d ? 16 : 1; k < n; k++) {
      const a = k / n * 6.2832 + d * 0.37, px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d, q = W.push(px, pz, r); if (Math.abs(q[0]) + Math.abs(q[1]) > 0.01 || W.roadDist(px, pz) < W.ROADHW + r || Math.max(Math.abs(px), Math.abs(pz)) > W.LIMIT - 4) continue;
      let dry = W.WATER - W.h(px, pz) < -0.1; for (let i = 0; i < 8 && dry; i++) dry = W.WATER - W.h(px + Math.cos(i * 0.785) * r, pz + Math.sin(i * 0.785) * r) < -0.05;
      if (dry && !(G.dynCircles || []).some(c => Math.hypot(c.x - px, c.z - pz) < c.r + r)) return [px, pz];
    }
    return null;
  };
  /* ---------- 前面的弯（v0.13.3，「开车反应不过来」）----------
     每条路的每个采样点先算好中心线半径（前后各 3 个点的外接圆）。W.bendAhead 从车的位置顺着行驶方向往前看 dist 米，
     对每个点用 safe(半径) 算出过弯车速 vs，再按「以 dec 匀减速刚好来得及」折回成现在最多能开多快：sqrt(vs² + 2·dec·距离)。返回其中最小的；不在路上返回 Infinity */
  let BR = null;
  const bendR = () => BR || (BR = ROADS.map(r => r.map((p, i) => {
    const a = r[Math.max(0, i - 3)], b = r[Math.min(r.length - 1, i + 3)], A = (p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0]);
    return Math.abs(A) < 1e-4 ? 999 : Math.min(999, Math.hypot(p[0] - a[0], p[1] - a[1]) * Math.hypot(b[0] - p[0], b[1] - p[1]) * Math.hypot(b[0] - a[0], b[1] - a[1]) / (2 * Math.abs(A)));
  })));
  W.roadRadius = (ri) => bendR()[ri];
  W.bendAhead = (x, z, yaw, dist, dec, safe) => {
    if (W.roadDist(x, z) > W.ROADHW) return Infinity;
    const RR = bendR(); let best = 1e9, bi = -1, bj = 0, bt = 0;
    for (let ri = 0; ri < ROADS.length; ri++) { const r = ROADS[ri]; for (let i = 1; i < r.length; i++) {
      const a = r[i - 1], b = r[i]; if (Math.abs(x - a[0]) > 6 || Math.abs(z - a[1]) > 6) continue;
      const dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1), d = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
      if (d < best) { best = d; bi = ri; bj = i; bt = t; }
    } }
    if (bi < 0 || best > W.ROADHW) return Infinity;
    const r = ROADS[bi], rr = RR[bi], a = r[bj - 1], b = r[bj], fwd = Math.sin(yaw) * (b[0] - a[0]) + Math.cos(yaw) * (b[1] - a[1]) > 0, st = fwd ? 1 : -1;
    if (Math.abs(G.angDiff(yaw, Math.atan2((b[0] - a[0]) * st, (b[1] - a[1]) * st))) > 1) return Infinity;   // 横在路上、正在掉头：不管
    let s = Math.hypot(b[0] - a[0], b[1] - a[1]) * (fwd ? 1 - bt : bt), cap = Infinity;
    for (let i = fwd ? bj : bj - 1; i >= 0 && i < r.length && s < dist; i += st) {
      const vs = safe(rr[i]), c = Math.sqrt(vs * vs + 2 * dec * s); if (c < cap) cap = c;
      const n = r[i + st]; if (n) s += Math.hypot(n[0] - r[i][0], n[1] - r[i][1]);
    }
    return cap;
  };

  /* ---------- 碰撞体 ---------- */
  const CG = new Map(), boxes = W.boxes = [], TG = new Map(); W.TREES = [];
  const ckey = (x, z) => (Math.floor(x / 10) + 50) * 100 + Math.floor(z / 10) + 50;
  W.addCircle = (x, z, r) => { const k = ckey(x, z); if (!CG.has(k)) CG.set(k, []); const o = { x, z, r }; CG.get(k).push(o); return o; };
  // 碰撞圆、树表换个地方（挪营地里的东西，js/camp.js）
  const rekey = (map, o, x, z) => { const a = map.get(ckey(o.x, o.z)), i = a ? a.indexOf(o) : -1; if (i >= 0) a.splice(i, 1); const k = ckey(x, z); if (!map.has(k)) map.set(k, []); map.get(k).push(o); };
  W.moveCircle = (o, x, z) => { rekey(CG, o, x, z); o.x = x; o.z = z; };
  W.moveTree = (t, x, z, y) => { rekey(TG, t, x, z); t.x = x; t.z = z; t.y = y; };
  W.dropCircle = (o) => { const a = CG.get(ckey(o.x, o.z)), i = a ? a.indexOf(o) : -1; if (i >= 0) a.splice(i, 1); }; W.keepCircle = (o) => rekey(CG, o, o.x, o.z);
  W.addBox = (x, z, hw, hd, rot) => boxes.push({ x, z, hw, hd, rot: rot || 0 });
  // 圆对静态碰撞体的推出；返回 [dx, dz] 推出量
  W.push = (px, pz, pr) => {
    let ox = 0, oz = 0;
    for (let gx = -1; gx <= 1; gx++) for (let gz = -1; gz <= 1; gz++) {
      const list = CG.get(ckey(px + gx * 10, pz + gz * 10)); if (!list) continue;
      for (const c of list) { const dx = px + ox - c.x, dz = pz + oz - c.z, d = Math.hypot(dx, dz), m = pr + c.r; if (d < m && d > 1e-4) { ox += dx / d * (m - d); oz += dz / d * (m - d); } }
    }
    for (const b of boxes) {
      const dx = px + ox - b.x, dz = pz + oz - b.z; if (Math.abs(dx) + Math.abs(dz) > b.hw + b.hd + pr + 2) continue;
      const c = Math.cos(b.rot), s = Math.sin(b.rot), lx = dx * c - dz * s, lz = dx * s + dz * c;
      const qx = clamp(lx, -b.hw, b.hw), qz = clamp(lz, -b.hd, b.hd); let ex = lx - qx, ez = lz - qz; let d = Math.hypot(ex, ez);
      if (d < pr) {
        if (d < 1e-4) { const px1 = b.hw - Math.abs(lx), pz1 = b.hd - Math.abs(lz); if (px1 < pz1) { ex = Math.sign(lx) || 1; ez = 0; d = -px1; } else { ex = 0; ez = Math.sign(lz) || 1; d = -pz1; } const pu = pr - d; ox += (ex * c + ez * s) * pu; oz += (-ex * s + ez * c) * pu; }
        else { const pu = (pr - d) / d; ox += (ex * c + ez * s) * pu; oz += (-ex * s + ez * c) * pu; }
      }
    }
    return [ox, oz];
  };

  /* ---------- 撞树：晃一晃，掉叶子 ----------
     树都烘在一张静态网格里。被撞的那棵：把它的顶点区间在静态网格里压成退化三角形，单独做一个小网格，
     以树根为支点按阻尼振荡往撞击方向点头；晃完把原顶点写回去。越高的树晃得越大、越慢，掉的叶子越多。 */
  W.treesNear = (x, z, r) => { const out = []; for (let gx = -1; gx <= 1; gx++) for (let gz = -1; gz <= 1; gz++) { const L = TG.get(ckey(x + gx * 10, z + gz * 10)); if (L) for (const t of L) if (Math.hypot(t.x - x, t.z - z) < r) out.push(t); } return out; };
  const shaking = W.shaking = [];
  const hideStatic = (t, hide) => { const gl = G.R.gl; gl.bindBuffer(gl.ARRAY_BUFFER, W.mesh.vbo); gl.bufferSubData(gl.ARRAY_BUFFER, t.v0 * 40, hide ? new Float32Array(t.data.length) : t.data); gl.bindBuffer(gl.ARRAY_BUFFER, null); };
  W.treeK = (t) => t.pine ? clamp((t.h - 4.6) / 3.3, 0, 1) : clamp((t.h - 4) / 2.3, 0, 1);   // 同一树种里 0 = 最矮，1 = 最高（阔叶 4–6.3 m，松 4.6–7.9 m）
  W.bumpTree = (t, dx, dz, speed) => {
    const hk = W.treeK(t), sk = clamp(speed / 7, 0.45, 1.4), l = Math.hypot(dx, dz) || 1;
    const amp = (0.05 + 0.1 * hk) * sk * (t.pine ? 0.8 : 1);
    if (t.sh && t.sh.t < 0.35) return;   // 刚撞过，别连着触发
    if (!t.dyn) {
      const d = t.data.slice(); for (let i = 0; i < d.length; i += 10) { d[i] -= t.x; d[i + 1] -= t.y; d[i + 2] -= t.z; }
      t.dyn = G.R.mesh(d); hideStatic(t, true); shaking.push(t);
    }
    t.sh = { t: 0, amp: Math.max(amp, t.sh ? t.sh.amp * Math.exp(-t.sh.t * 1.6) : 0), dir: Math.atan2(dx / l, dz / l), w: 7.5 / Math.sqrt(t.h / 4), trickle: 0 };
    // 落叶：颜色跟着这棵树走（秋色树掉橙黄叶，松树掉深绿针叶），越高越多
    const n = Math.round(((t.pine ? 6 : 10) + (t.pine ? 14 : 30) * hk) * sk), crownY = t.y + t.h * 0.62;
    for (let i = 0; i < n; i++) W.leaf(t, crownY, 1);
    G.A.play('rustle');
  };
  W.leaf = (t, crownY, burst) => {
    const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * t.r, x = t.x + Math.cos(a) * r, z = t.z + Math.sin(a) * r;
    const y = crownY + (Math.random() - 0.3) * t.h * 0.3, fy = W.h(x, z) + 0.04, k = 0.82 + Math.random() * 0.3, c = t.col;
    const col = [Math.min(1, c[0] * k), Math.min(1, c[1] * k), Math.min(1, c[2] * k)];
    G.P.spawn({ x, y, z, vx: Math.cos(a) * (0.4 + Math.random()) * burst, vy: burst * (0.3 + Math.random() * 0.8), vz: Math.sin(a) * (0.4 + Math.random()) * burst, grav: 2.2, drag: 1.6,
      wob: t.pine ? 0.5 : 1.3, life: Math.max(2.2, (y - fy) / 1.2 + 1.8 + Math.random()), s0: t.pine ? 0.11 : 0.19, s1: t.pine ? 0.1 : 0.16, col, a: 0.95, floor: fy });
  };
  W.updateTrees = (dt) => {
    for (let i = shaking.length - 1; i >= 0; i--) {
      const t = shaking[i], s = t.sh; s.t += dt;
      const env = Math.exp(-s.t * 1.6); t.ang = s.amp * env * Math.sin(s.t * s.w);
      s.trickle += dt * 10 * env * (0.4 + W.treeK(t)) * (t.pine ? 0.5 : 1); while (s.trickle >= 1) { s.trickle -= 1; W.leaf(t, t.y + t.h * 0.6, 0.2); }
      if (env * s.amp < 0.002) { hideStatic(t, false); const gl = G.R.gl; gl.deleteBuffer(t.dyn.vbo); gl.deleteVertexArray(t.dyn.vao); t.dyn = null; t.sh = null; t.ang = 0; shaking.splice(i, 1); }
    }
  };
  W.drawTrees = () => {
    for (const t of shaking) G.R.draw(t.dyn, M.chain(M.trans(t.x, t.y, t.z), M.rotY(t.sh.dir), M.rotX(t.ang), M.rotY(-t.sh.dir)), { snow: G.Xmas ? G.Xmas.snowK() : 0 });
  };

  /* ---------- 调色 ---------- */
  const C = {
    grassA: hex('#a8c468'), grassB: hex('#c3cf72'), grassC: hex('#8fb65e'), dry: hex('#cfc47a'), earth: hex('#e2c58c'), town: hex('#dcc89c'), sand: hex('#ecdcae'), bed: hex('#7fae9e'), bedDeep: hex('#5d9494'),
    wheatG: hex('#dcb65a'), forest: hex('#7fa860'), rock: hex('#b6ad9f'), rock2: hex('#a39b90'), road: hex('#cfa87a'), roadE: hex('#bd946a'), pad: hex('#efdcae'),
    alp: hex('#a7b56f'), dune: hex('#e2c68c'), shoulder: hex('#bcae98'), asph: hex('#7d7a82'), asphE: hex('#8e8a90'), lineY: hex('#f0c94e'), lineW: hex('#eee8da'), gravel: hex('#c2b5a0'), gravelR: hex('#a99b86'), rut: hex('#d6bc88'),
    trunk: hex('#8a6248'), pine1: hex('#3f7f5c'), pine2: hex('#4d9066'), pine3: hex('#62a474'), leafs: ['#7fb069', '#9cc36b', '#6aa35f', '#b5cf6e', '#e9a03b', '#dd7c3c', '#f0c24d'].map(hex),
    wood: hex('#b98556'), woodD: hex('#96694a'), woodL: hex('#d6a877'), cream: hex('#f4e6c8'), brick: hex('#c9694a'), brickL: hex('#dc8b68'), concrete: hex('#bdb6a8'), teal: hex('#5f9c9c'), tealD: hex('#4a7f84'),
    orange: hex('#ea7a3c'), red: hex('#d2523c'), blue: hex('#5b7fc0'), blueD: hex('#46669e'), green: hex('#6fae5a'), dark: hex('#3a3540'), glassLit: hex('#ffd98a'), white: hex('#f7f1e4'), pink: hex('#f2a0a8'), yellow: hex('#f3cf5a'), stone: hex('#c9c2b4')
  };
  W.C = C;
  const rng = G.rng(20261130), rr = (a, b) => a + (b - a) * rng();
  const jc = (c, a) => { const k = 1 + (rng() - 0.5) * 2 * a; return [Math.min(1, c[0] * k), Math.min(1, c[1] * k), Math.min(1, c[2] * k)]; };

  W.build = function () {
    const g = new Geo(), gw = new Geo(), gl = new Geo(), gi = new Geo();
    const rdFull = W.roadDist; W.roadDist = W.roadDist1;   // #204：原来的东西按原来的路网摆，新路的东西最后单独摆
    const at = (x, z, rot, yOff) => { g.m = M.chain(M.trans(x, W.h(x, z) + (yOff || 0), z), M.rotY(rot || 0)); };
    const end = () => { g.m = null; };

    /* 地面 */
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x0 = -SIZE + i * CELL, z0 = -SIZE + j * CELL, x1 = x0 + CELL, z1 = z0 + CELL, o = j * (N + 1) + i;
      const p00 = [x0, HG[o], z0], p10 = [x1, HG[o + 1], z0], p01 = [x0, HG[o + N + 1], z1], p11 = [x1, HG[o + N + 2], z1];
      const col = (cx, cz) => {
        const h = W.h(cx, cz), depth = W.WATER - h, n1 = G.vnoise(cx * 0.06 + 9, cz * 0.06 - 4), n2 = G.vnoise(cx * 0.21, cz * 0.21);
        let c;
        if (depth > 0.05) c = G.mix3(C.bed, C.bedDeep, clamp(depth / 1.6, 0, 1));
        else if (depth > -0.42) c = C.sand;
        else {
          c = G.mix3(C.grassA, C.grassB, n1); if (n2 > 0.62) c = G.mix3(c, C.grassC, 0.6);
          const wd = Math.hypot(cx - WOODS.x, cz - WOODS.z); if (wd < 46) c = G.mix3(c, C.forest, smooth(46, 22, wd) * 0.8);
          const hd = Math.hypot(cx - HILL.x, cz - HILL.z); if (hd < 20) c = G.mix3(c, C.dry, smooth(20, 6, hd));
          if (W.inWheat(cx, cz)) c = G.mix3(C.wheatG, C.dry, n2 * 0.4);
          const cd = Math.hypot(cx - CAMP.x, cz - CAMP.z - 6); if (cd < 30) c = G.mix3(c, C.earth, smooth(29 + n2 * 4, 21, cd));
          const td = Math.hypot(cx - TOWN.x - 4, cz - TOWN.z + 6); if (td < 26) c = G.mix3(c, C.town, smooth(24 + n2 * 4, 16, td));
          const md = Math.hypot(cx - MILL.x, cz - MILL.z); if (md < 15) c = G.mix3(c, C.earth, smooth(14, 8, md));
          const rd = W.roadDist(cx, cz); if (rd < 6) c = G.mix3(c, C.roadE, smooth(6, 3, rd) * 0.5);
          if (h > 3 && Math.max(Math.abs(cx), Math.abs(cz)) > 104) c = G.mix3(c, hex('#93ab7a'), clamp((h - 3) / 8, 0, 1));
          // #204 云岭：高山草甸，陡处露岩；沙湾：沙丘；新路两边的路肩
          const dm = h - W.h0(cx, cz);
          if (dm > 0.3 && cz < -54) { const ny = W.normal(cx, cz)[1]; c = G.mix3(c, C.alp, smooth(0.3, 2.5, dm) * 0.85); c = G.mix3(c, n2 > 0.5 ? C.rock : C.rock2, smooth(0.86, 0.6, ny)); }
          const dk = W.duneK(cx, cz); if (dk < 1.15) c = G.mix3(c, G.mix3(C.sand, C.dune, clamp(n1 * 0.5 + dm * 0.35, 0, 1)), smooth(1.15, 0.85, dk));
          const nd = W.newRoadDist(cx, cz); if (nd < 5.5) c = G.mix3(c, cz > 0 ? C.dune : C.shoulder, smooth(5.5, 3.2, nd) * 0.6);
        }
        return jc(c, 0.035);
      };
      if ((i + j) & 1) { g.tri(p00, p01, p11, col((x0 * 2 + x1) / 3, (z0 + z1 * 2) / 3)); g.tri(p00, p11, p10, col((x0 + x1 * 2) / 3, (z0 * 2 + z1) / 3)); }
      else { g.tri(p00, p01, p10, col((x0 * 2 + x1) / 3, (z0 * 2 + z1) / 3)); g.tri(p10, p01, p11, col((x0 + x1 * 2) / 3, (z0 + z1 * 2) / 3)); }
    }
    /* 路面缎带 */
    ROADS.slice(0, NR0).forEach((r, ri) => {
      const off = 0.07 + ri * 0.012, hw = W.ROADHW, n0 = SCAT[ri].length - 1; let cols;   // 抖色的随机数按改弯以前的段数取（东线多出来的几段沿用上一段的颜色），后面的随机数序列不变
      for (let i = 0; i < Math.max(r.length - 1, n0); i++) {
        if (i < n0 || !cols) cols = [jc(C.roadE, 0.03), jc(C.road, 0.03), jc(C.road, 0.03), jc(C.roadE, 0.03)];
        if (i >= r.length - 1) continue;
        const a = r[i], b = r[i + 1], pa = r[Math.max(0, i - 1)], nb = r[Math.min(r.length - 1, i + 2)];
        const ta = [b[0] - pa[0], b[1] - pa[1]], tb = [nb[0] - a[0], nb[1] - a[1]];
        const la = Math.hypot(ta[0], ta[1]) || 1, lb = Math.hypot(tb[0], tb[1]) || 1;
        const na = [-ta[1] / la, ta[0] / la], nbn = [-tb[1] / lb, tb[0] / lb];
        const P = (p, n, s) => { const x = p[0] + n[0] * s, z = p[1] + n[1] * s; return [x, Math.max(W.h(x, z), W.WATER - 0.5) + off, z]; };
        const cuts = [-hw, -hw * 0.5, 0, hw * 0.5, hw];
        for (let k = 0; k < 4; k++) g.quad(P(a, na, cuts[k]), P(a, na, cuts[k + 1]), P(b, nbn, cuts[k + 1]), P(b, nbn, cuts[k]), cols[k], -0.02);   // e −0.02：发光按 0 算，只用来告诉着色器「这是路面」（积雪薄一点）
      }
    });
    /* 水面 */
    const wc = hex('#6fb7c4');
    for (let j = 0; j < 12; j++) for (let i = 0; i < 12; i++) {
      const x0 = -SIZE + i * 22, z0 = -SIZE + j * 22; let wet = false;
      for (let a = 0; a <= 4 && !wet; a++) for (let b = 0; b <= 4; b++) if (W.h(x0 + a * 5.5, z0 + b * 5.5) < W.WATER) { wet = true; break; }
      if (wet) (x0 + 11 < -26 ? gl : gw).quad([x0, W.WATER, z0], [x0, W.WATER, z0 + 22], [x0 + 22, W.WATER, z0 + 22], [x0 + 22, W.WATER, z0], wc);   // 镜湖的水面单独一张（gl）：结冰时不画它，画冰
    }

    /* 道具 */
    // 每棵树记下自己在静态网格里的顶点区间：被车撞到时单独拎出来晃，晃完放回去（见 W.bumpTree）
    const tagTree = (x, z, v0, h, r, col, pine) => { const t = { x, z, y: W.h(x, z), h, r, col, pine, v0: v0 / 10, v1: g.d.length / 10 }; W.TREES.push(t); const k = ckey(x, z); if (!TG.has(k)) TG.set(k, []); TG.get(k).push(t); };
    const pine = (x, z, s) => { const v0 = g.d.length; at(x, z, rr(0, 6.28)); g.cyl(0, 0.6 * s, 0, 0.24 * s, 0.17 * s, 1.3 * s, 5, C.trunk); let y = 1.0 * s; const cols = [C.pine1, C.pine2, C.pine3]; for (let k = 0; k < 3; k++) { const r = (1.95 - 0.45 * k) * s, hh = 2.1 * s; g.cyl(0, y + hh / 2, 0, r, 0, hh, 6, jc(cols[k], 0.06), { phase: k * 0.5 }); y += 1.15 * s; } end(); tagTree(x, z, v0, 5.45 * s, 1.7 * s, C.pine2, true); };
    const tree = (x, z, s, ci) => {
      const v0 = g.d.length; at(x, z, rr(0, 6.28)); g.cyl(0, 0.9 * s, 0, 0.28 * s, 0.2 * s, 1.9 * s, 5, C.trunk);
      const c = C.leafs[ci == null ? (rng() < 0.72 ? (rng() * 4 | 0) : 4 + (rng() * 3 | 0)) : ci];
      const blob = (x, y, z, w, h, col) => { const m = M.rotY(rr(0, 1.5)); g.box(x, y - h * 0.3, z, w, h * 0.4, w, G.mul3(col, 0.9), { bx: 0.62, bz: 0.62, m }); g.box(x, y + h * 0.2, z, w, h * 0.6, w, col, { tx: 0.5, tz: 0.5, m }); };
      blob(0, 3.1 * s, 0, 2.9 * s, 2.6 * s, jc(c, 0.05));
      blob(rr(-1.1, 1.1) * s, 2.5 * s, rr(-1.1, 1.1) * s, 1.9 * s, 1.7 * s, jc(G.mul3(c, 0.94), 0.05));
      blob(rr(-0.7, 0.7) * s, 4.2 * s, rr(-0.7, 0.7) * s, 1.7 * s, 1.5 * s, jc(G.mul3(c, 1.06), 0.05));
      end(); tagTree(x, z, v0, 4.95 * s, 1.45 * s, c, false);
    };
    const rock = (x, z, s) => { at(x, z, rr(0, 6.28), -0.15 * s); g.box(0, 0.45 * s, 0, 1.3 * s, 0.95 * s, 1.0 * s, jc(C.rock, 0.06), { tx: 0.7, tz: 0.75, m: M.rotY(rr(0, 1)) }); if (rng() < 0.6) g.box(0.7 * s, 0.25 * s, 0.3 * s, 0.7 * s, 0.55 * s, 0.6 * s, jc(C.rock2, 0.06), { tx: 0.7, tz: 0.7, m: M.rotY(rr(0, 1)) }); end(); };
    const bush = (x, z, s) => { at(x, z, rr(0, 6.28)); g.box(0, 0.42 * s, 0, 1.4 * s, 0.85 * s, 1.2 * s, jc(C.leafs[rng() * 3 | 0], 0.07), { tx: 0.55, tz: 0.55, bx: 0.8, bz: 0.8 }); end(); };
    const post = (x, y, z, h, c, w) => g.box(x, y + h / 2, z, w || 0.16, h, w || 0.16, c);
    const lamp = (x, z, h) => { at(x, z, 0); post(0, 0, 0, h, C.dark, 0.14); g.box(0, h + 0.18, 0, 0.42, 0.36, 0.42, C.glassLit, { e: 1 }); g.box(0, h + 0.42, 0, 0.6, 0.1, 0.6, C.dark); end(); W.addCircle(x, z, 0.3); };
    const crate = (x, z, s, c, yy) => { at(x, z, rr(0, 1.5), yy || 0); g.box(0, s / 2, 0, s, s, s, jc(c, 0.05)); g.box(0, s / 2, 0, s * 1.03, s * 0.12, s * 1.03, G.mul3(c, 0.8)); g.box(0, s / 2, 0, s * 0.12, s * 1.03, s * 1.03, G.mul3(c, 0.8)); end(); if (!yy) W.addCircle(x, z, s * 0.62); };
    const barrel = (x, z, c) => { at(x, z, 0); g.cyl(0, 0.55, 0, 0.42, 0.42, 1.1, 8, jc(c, 0.05)); g.cyl(0, 0.55, 0, 0.45, 0.45, 0.12, 8, G.mul3(c, 0.75)); end(); W.addCircle(x, z, 0.5); };
    const stampPost = (x, z, rot) => { at(x, z, rot); post(0, 0, 0, 1.25, C.wood, 0.2); g.box(0, 1.5, 0, 0.8, 0.55, 0.5, C.cream); g.box(0, 1.86, 0, 1.05, 0.14, 0.75, C.red, { m: M.rotZ(0.0) }); g.box(0, 1.5, 0.26, 0.4, 0.3, 0.04, C.orange, { e: 0.6 }); end(); W.addCircle(x, z, 0.35); };
    const bench = (x, z, rot) => { at(x, z, rot); g.box(0, 0.45, 0, 1.9, 0.12, 0.55, C.woodL); g.box(0, 0.85, -0.25, 1.9, 0.5, 0.1, C.woodL, { m: M.rotX(-0.15) }); g.box(-0.8, 0.22, 0, 0.12, 0.45, 0.5, C.woodD); g.box(0.8, 0.22, 0, 0.12, 0.45, 0.5, C.woodD); end(); W.addCircle(x, z, 0.7); };
    const logSeat = (x, z, rot) => { at(x, z, rot); g.cyl(0, 0.3, 0, 0.3, 0.3, 1.8, 7, C.wood, { axis: 'x', cap: C.woodL }); end(); W.addCircle(x, z, 0.55); };
    const fence = (x0, z0, x1, z1) => { const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / 2.4)); for (let i = 0; i <= n; i++) { const x = lerp(x0, x1, i / n), z = lerp(z0, z1, i / n); at(x, z, 0); post(0, 0, 0, 1.05, C.wood, 0.18); end(); W.addCircle(x, z, 0.22); if (i < n) { const xb = lerp(x0, x1, (i + 1) / n), zb = lerp(z0, z1, (i + 1) / n); for (const hh of [0.45, 0.85]) { g.m = M.seg([x, W.h(x, z) + hh, z], [xb, W.h(xb, zb) + hh, zb], 0.09, 0.12); g.box(0, 0, 0, 1, 1, 1, C.woodL); g.m = null; } } } };
    const flowers = (x, z) => { const cs = [C.white, C.yellow, C.pink, hex('#f08a5a')]; const c = cs[rng() * 4 | 0]; for (let k = 0; k < 4; k++) { const fx = x + rr(-0.7, 0.7), fz = z + rr(-0.7, 0.7); g.box(fx, W.h(fx, fz) + 0.14, fz, 0.16, 0.16, 0.16, c); g.box(fx, W.h(fx, fz) + 0.05, fz, 0.05, 0.12, 0.05, C.grassC); } };
    const tuft = (x, z) => { g.box(x, W.h(x, z) + 0.16, z, 0.34, 0.36, 0.34, jc(C.grassC, 0.1), { tx: 0.15, tz: 0.15 }); };

    /* 散布植被 */
    // 修车厂（#191）：判断全用没整平、没支路时的地形和路距，随机数一个不多一个不少；落在修车厂一圈里的只把几何删掉
    const hNew = W.h, rdNew = W.roadDist; W.h = W.h0; W.roadDist = W.roadDist0;
    // #204：云岭（山叠上去或削过路基的地方）、沙湾、新路两边也一样只删几何
    // v0.13.3：东线 (60,24) 改弯后中心线最多挪了 1.8 m，新路面上和紧贴路边的也只删几何
    const cleared = (x, z) => W.inGarage(x, z, 2) || Math.abs(hNew(x, z) - W.h0(x, z)) > 0.12 || W.newRoadDist(x, z) < 5.5 || W.duneK(x, z) < 1.05 || (Math.hypot(x - 64, z - 16) < 26 && rdFull(x, z) < W.ROADHW + 0.7 && W.roadDist0(x, z) > W.ROADHW + 0.3);
    const gz = (x, z, f) => { const n = g.d.length; f(); if (cleared(x, z)) g.d.length = n; };
    const clearOf = (x, z, r) => Math.hypot(x - CAMP.x, z - CAMP.z - 6) > 29 + r && Math.hypot(x - TOWN.x - 4, z - TOWN.z + 6) > 23 + r && Math.hypot(x - MILL.x, z - MILL.z) > 15 + r && Math.hypot(x - WOODS.x, z - WOODS.z) > 9 && Math.hypot(x - HILL.x, z - HILL.z) > 9;
    let placed = 0;
    for (let k = 0; k < 5200 && placed < 430; k++) {
      const x = rr(-128, 128), z = rr(-128, 128), d = Math.max(Math.abs(x), Math.abs(z));
      if (W.roadDist(x, z) < 6.2 || W.riverDist(x, z) < 9 || W.WATER - W.h(x, z) > -0.5 || !clearOf(x, z, 0) || W.inWheat(x, z)) continue;
      const wd = Math.hypot(x - WOODS.x, z - WOODS.z), dens = G.vnoise(x * 0.035 + 20, z * 0.035 + 7);
      const inWoods = wd < 44, outer = d > 106;
      if (!inWoods && !outer && dens < 0.56) continue;
      if (inWoods && rng() > 0.75) continue;
      if (W.across(x, z) && !outer) continue;
      gz(x, z, () => { if (inWoods || outer || rng() < 0.3) pine(x, z, rr(0.85, 1.45)); else tree(x, z, rr(0.8, 1.25)); });
      if (!outer) W.addCircle(x, z, 0.55);
      placed++;
    }
    for (let k = 0; k < 260; k++) { const x = rr(-112, 112), z = rr(-112, 112); if (W.roadDist(x, z) < 4.6 || W.WATER - W.h(x, z) > -0.3 || !clearOf(x, z, -3) || W.inWheat(x, z)) continue; gz(x, z, () => { if (rng() < 0.35) { const s = rr(0.6, 1.3); rock(x, z, s); W.addCircle(x, z, 0.6 * s); } else bush(x, z, rr(0.7, 1.2)); }); }
    for (let k = 0; k < 520; k++) { const x = rr(-110, 110), z = rr(-110, 110); if (W.roadDist(x, z) < 3.2 || W.WATER - W.h(x, z) > -0.45 || W.inWheat(x, z) || W.inTown(x, z)) continue; gz(x, z, () => { if (rng() < 0.45) flowers(x, z); else tuft(x, z); }); }
    for (const r of SCAT) for (let i = 4; i < r.length; i += 5) { const p = r[i], s = rng() < 0.5 ? 1 : -1, q = r[i - 1], tx = p[0] - q[0], tz = p[1] - q[1], l = Math.hypot(tx, tz) || 1; const x = p[0] - tz / l * s * rr(3.3, 4.3), z = p[1] + tx / l * s * rr(3.3, 4.3); if (W.WATER - W.h(x, z) > -0.3 || W.inCamp(x, z)) continue; gz(x, z, () => { if (rng() < 0.5) tuft(x, z); else if (rng() < 0.3) flowers(x, z); }); }
    /* 麦田 */
    const wheatCols = ['#e4b656', '#eec466', '#d9a648', '#e9bd5c'].map(hex);
    for (let x = 34; x < 114; x += 2.6) for (let z = 26; z < 114; z += 1.3) {
      if (!W.inWheat(x, z) || W.roadDist(x, z) < 4.2 || W.riverDist(x, z) < 10) continue;
      const hh = rr(0.4, 0.66); g.box(x + rr(-0.1, 0.1), W.h(x, z) + hh / 2, z, 2.25, hh, 0.72, wheatCols[rng() * 4 | 0], { tx: 0.96, tz: 0.55 });
    }
    /* 芦苇 */
    for (let k = 0; k < 420; k++) { const a = rr(0, 6.28), r = rr(14, 30), x = LAKE.x + Math.cos(a) * r, z = LAKE.z + Math.sin(a) * r, dp = W.WATER - W.h(x, z); if (dp < -0.25 || dp > 0.3 || W.roadDist(x, z) < 4) continue; g.box(x, W.h(x, z) + 0.55, z, 0.08, 1.1, 0.08, C.grassC); g.box(x, W.h(x, z) + 1.15, z, 0.13, 0.3, 0.13, C.woodD); }

    W.h = hNew; W.roadDist = rdNew;
    // 修车厂一圈里被删掉几何的树、石头：碰撞圆和树表也一起去掉
    for (const [k, L] of CG) CG.set(k, L.filter(c => !cleared(c.x, c.z)));
    for (const [k, L] of TG) TG.set(k, L.filter(t => !cleared(t.x, t.z)));
    W.TREES = W.TREES.filter(t => !cleared(t.x, t.z));

    /* —— 营地 —— */
    W.pitches = [
      { id: 'home', x: 9.5, z: 6, yaw: -Math.PI / 2, side: 1 }, { id: 'g1', x: -9.5, z: -10, yaw: -Math.PI / 2, side: -1 },
      { id: 'g2', x: -9.5, z: -1, yaw: -Math.PI / 2, side: -1 }, { id: 'g3', x: -9.5, z: 8, yaw: -Math.PI / 2, side: -1 }, { id: 'love', x: 9.5, z: -6, yaw: Math.PI / 2, side: 1 }
    ];
    for (const p of W.pitches) {
      const y = W.h(p.x, p.z) + 0.1, c = p.id === 'home' ? hex('#f3dfae') : p.id === 'love' ? hex('#f3d2c4') : C.pad;
      g.quad([p.x - 3.7, y, p.z - 1.75], [p.x - 3.7, y, p.z + 1.75], [p.x + 3.7, y, p.z + 1.75], [p.x + 3.7, y, p.z - 1.75], c);
      for (const s of [-1, 1]) { g.m = M.trans(p.x, y, p.z + s * 1.95); g.cyl(0, 0.1, 0, 0.14, 0.14, 7.2, 6, C.wood, { axis: 'x', cap: C.woodL }); g.m = null; }
      const ex = p.x + p.side * 4.3; at(ex, p.z + 1.6, 0); post(0, 0, 0, 1.3, C.wood, 0.14);
      g.box(0, 1.45, 0, 0.7, 0.5, 0.1, p.id === 'home' ? C.orange : p.id === 'love' ? C.pink : C.cream); end(); W.addCircle(ex, p.z + 1.6, 0.25);
    }
    // 家位水电桩（#177）：家位牌的镜像位，木桩 + 米色电箱 + 橙色插座盖（朝车）+ 两个蓝色龙头；顶灯在 main.js 里按接电状态画
    const HOOK = W.HOOK = { x: 13.8, z: 4.4 }, DRAIN = W.DRAIN = { x: 13.8, z: 2.9 };
    at(HOOK.x, HOOK.z, 0); post(0, 0, 0, 1.3, C.wood, 0.18); g.box(0, 0.98, 0, 0.3, 0.46, 0.42, C.cream); g.box(-0.16, 1.04, 0, 0.04, 0.16, 0.2, C.orange); g.box(-0.17, 0.9, 0, 0.03, 0.05, 0.08, C.dark);
    for (const s of [-1, 1]) { g.box(-0.13, 0.55, s * 0.11, 0.12, 0.12, 0.1, C.blue); g.box(-0.22, 0.51, s * 0.11, 0.1, 0.04, 0.04, C.stone); }
    g.box(0, 1.33, 0, 0.36, 0.06, 0.36, C.dark); end(); W.addCircle(HOOK.x, HOOK.z, 0.25);
    // 灰水口：地面格栅 + 小牌
    at(DRAIN.x, DRAIN.z, 0); g.box(0, 0.03, 0, 0.6, 0.06, 0.6, C.dark); for (let k = -2; k <= 2; k++) g.box(0, 0.065, k * 0.11, 0.54, 0.02, 0.04, C.stone);
    post(0.42, 0, 0.32, 0.62, C.wood, 0.06); g.box(0.42, 0.66, 0.32, 0.04, 0.2, 0.3, C.blueD); g.box(0.4, 0.66, 0.32, 0.02, 0.05, 0.2, C.white); end();
    // 入口门架
    at(0, -31, 0); for (const s of [-1, 1]) { post(s * 4.4, 0, 0, 4.4, C.wood, 0.34); g.box(s * 4.4, 4.55, 0, 0.5, 0.3, 0.5, C.dark); g.box(s * 4.4, 4.2, 0.3, 0.3, 0.36, 0.3, C.glassLit, { e: 1 }); }
    g.box(0, 4.0, 0, 9.4, 0.3, 0.3, C.woodD); g.box(0, 3.35, 0, 5.2, 1.0, 0.16, C.cream); g.box(0, 3.35, 0.09, 4.6, 0.16, 0.04, C.orange); g.box(-1.5, 3.6, 0.09, 1.2, 0.14, 0.04, C.tealD); g.box(0.6, 3.6, 0.09, 2.2, 0.14, 0.04, C.tealD); g.box(0, 3.08, 0.09, 3.0, 0.12, 0.04, C.tealD); end();
    W.addCircle(-4.4, -31, 0.4); W.addCircle(4.4, -31, 0.4);
    fence(-5.5, -31, -17, -27); fence(5.5, -31, 17, -27); fence(15.5, -12, 15.5, 12); fence(-15.5, 14, -15.5, 22);
    // 火塘
    const FIRE = W.FIRE = { x: 0, z: 25 }; W.FIRE.y = W.h(FIRE.x, FIRE.z);
    at(FIRE.x, FIRE.z, 0); for (let k = 0; k < 9; k++) { const a = k / 9 * 6.28; g.box(Math.cos(a) * 1.0, 0.16, Math.sin(a) * 1.0, 0.5, 0.36, 0.42, jc(C.stone, 0.08), { m: M.rotY(-a), tx: 0.8, tz: 0.8 }); }
    g.cyl(0, 0.05, 0, 0.85, 0.85, 0.1, 9, hex('#5a4a44')); end(); W.addCircle(FIRE.x, FIRE.z, 1.25);
    logSeat(FIRE.x - 2.9, FIRE.z + 0.6, 1.45); logSeat(FIRE.x + 2.9, FIRE.z + 0.6, -1.45); logSeat(FIRE.x, FIRE.z + 3.1, 0);
    W.SEAT = { x: FIRE.x - 2.75, z: FIRE.z + 0.6, yaw: Math.PI / 2, h: 0.27 };
    // 能挪的东西（js/camp.js）：记下各自在静态网格里的顶点区间和碰撞圆，挪的时候直接改写那一段。摆放和随机数都照旧
    W.PROPS = {};
    const prop = (id, kind, x, z, fn) => { const v0 = g.d.length / 10, add = W.addCircle, cs = [], n = W.TREES.length; W.addCircle = (...q) => { const o = add(...q); cs.push(o); return o; }; fn(); W.addCircle = add; W.PROPS[id] = { id, kind, x, z, rot: 0, x0: x, z0: z, v0, v1: g.d.length / 10, circles: cs, tree: W.TREES[n] || null }; };
    // 串灯
    const poles = [[-6, 19], [6, 19], [6.5, 31], [-6.5, 31]];
    poles.forEach((p, i) => prop('pole' + i, 'pole', p[0], p[1], () => { at(p[0], p[1], 0); post(0, 0, 0, 3.4, C.woodD, 0.16); end(); W.addCircle(p[0], p[1], 0.25); }));
    const bulbs = ['#ffd98a', '#ffb37a', '#ffe9b0', '#f7a6a0'].map(hex);
    W.bulbs = []; const bulb0 = g.d.length / 10;
    for (let k = 0; k < 4; k++) { const a = poles[k], b = poles[(k + 1) % 4]; for (let i = 1; i < 8; i++) { const t = i / 8, x = lerp(a[0], b[0], t), z = lerp(a[1], b[1], t), y = lerp(W.h(a[0], a[1]), W.h(b[0], b[1]), t) + 3.3 - Math.sin(t * 3.14) * 0.6; g.box(x, y, z, 0.2, 0.22, 0.2, bulbs[(i + k) % 4], { e: 1 }); g.box(x, y + 0.16, z, 0.06, 0.12, 0.06, C.dark); W.bulbs.push([x, y, z]); } }
    W.BULBV = [bulb0, g.d.length / 10];
    // 收款罐、野餐桌、柴堆
    const JAR = W.JAR = { x: 4.6, z: 15 }; at(JAR.x, JAR.z, 0); post(0, 0, 0, 1.1, C.wood, 0.2); g.box(0, 1.14, 0, 0.6, 0.08, 0.6, C.woodL); g.cyl(0, 1.42, 0, 0.24, 0.24, 0.5, 8, hex('#9fb6b8'), { cap: hex('#c9d6d6') }); g.box(0, 1.5, 0.25, 0.3, 0.2, 0.02, C.orange); end(); W.addCircle(JAR.x, JAR.z, 0.4);
    prop('table', 'table', 15, 15, () => { at(15, 15, 0.3); g.box(0, 0.78, 0, 2.2, 0.1, 1.0, C.woodL); for (const s of [-1, 1]) { g.box(0, 0.45, s * 0.85, 2.2, 0.08, 0.35, C.woodL); g.box(s * 0.8, 0.4, 0, 0.1, 0.8, 1.9, C.woodD); } g.box(0.4, 0.92, 0.1, 0.22, 0.2, 0.22, C.red); g.box(-0.3, 0.88, -0.1, 0.4, 0.08, 0.3, C.cream); end(); W.addCircle(15, 15, 1.3); });
    prop('logs', 'logs', -7.5, 27, () => { at(-7.5, 27, 0.6); for (let k = 0; k < 5; k++) g.cyl((k % 3) * 0.36 - 0.36, 0.18 + (k > 2 ? 0.32 : 0), 0, 0.17, 0.17, 1.1, 6, jc(C.wood, 0.08), { axis: 'z', cap: C.woodL }); end(); W.addCircle(-7.5, 27, 0.8); });
    prop('tree0', 'tree', -18, 30, () => { tree(-18, 30, 1.25, 4); W.addCircle(-18, 30, 0.6); }); prop('tree1', 'tree', 19, 27, () => { tree(19, 27, 1.1, 1); W.addCircle(19, 27, 0.6); }); prop('tree2', 'tree', 21, -18, () => { pine(21, -18, 1.2); W.addCircle(21, -18, 0.6); }); prop('tree3', 'tree', -21, -16, () => { pine(-21, -16, 1.3); W.addCircle(-21, -16, 0.6); }); prop('tree4', 'tree', 22, 4, () => { tree(22, 4, 1.0, 5); W.addCircle(22, 4, 0.6); });

    /* —— 旧镇补给站 —— */
    const SHOP = W.SHOP = { x: 78, z: -71.2 };
    // 砖房
    at(78, -78, 0); g.box(0, 2.5, 0, 12, 5, 8, C.brick); g.box(0, 5.15, 0, 12.5, 0.3, 8.5, C.concrete); g.box(0, 4.3, 4.02, 12, 0.5, 0.06, C.brickL); g.box(0, 0.25, 4.05, 12.2, 0.5, 0.2, C.concrete);
    g.box(-1, 1.7, 4.03, 3.2, 3.4, 0.1, hex('#4a3a3a')); g.box(-1, 3.5, 4.5, 4.2, 0.14, 1.2, C.orange, { m: M.rotX(0.22) }); for (let k = -1; k <= 1; k++) g.box(-1 + k * 1.4, 3.52, 4.52, 0.7, 0.15, 1.2, C.cream, { m: M.rotX(0.22) });
    for (const wx of [-4.4, 3.2]) { g.box(wx, 2.4, 4.03, 1.8, 1.5, 0.08, C.glassLit, { e: 1 }); g.box(wx, 2.4, 4.08, 2.0, 0.16, 0.06, C.woodD); g.box(wx, 1.6, 4.08, 2.0, 0.16, 0.06, C.woodD); g.box(wx, 3.2, 4.08, 2.0, 0.16, 0.06, C.woodD); g.box(wx - 0.3, 2.4, 4.1, 0.3, 1.9, 0.05, C.woodL, { m: M.rotZ(0.5) }); }
    g.box(4.9, 2.6, 4.03, 0.9, 1.1, 0.08, C.glassLit, { e: 1 });
    g.box(0, 6.4, 3.6, 8.4, 1.8, 0.3, C.cream); g.box(0, 6.4, 3.78, 7.6, 0.2, 0.06, C.orange); for (let k = 0; k < 5; k++) g.box(-2.8 + k * 1.4, 6.85, 3.78, 0.9, 0.5, 0.06, k % 2 ? C.tealD : C.dark); g.box(0, 5.95, 3.78, 5.2, 0.16, 0.06, C.tealD);
    for (const sx of [-3.6, 3.6]) g.box(sx, 5.7, 3.6, 0.18, 1.0, 0.18, C.dark);
    g.box(4.2, 5.7, -1.5, 1.6, 0.9, 1.3, C.concrete); g.box(-4, 5.5, -2, 0.5, 1.4, 0.5, C.dark);
    end(); W.addBox(78, -78, 6.1, 4.2, 0);
    // 改装铺
    at(95, -64, -Math.PI / 2); g.box(0, 2.3, 0, 9, 4.6, 7, C.teal); for (let k = 0; k < 9; k++) g.box(-4 + k, 2.3, 3.52, 0.12, 4.6, 0.05, C.tealD); g.box(0, 4.75, 0, 9.6, 0.3, 7.6, hex('#8a8f92'), { m: M.rotZ(0.04) });
    g.box(-1.2, 1.8, 3.53, 4.2, 3.6, 0.08, hex('#3d3a44')); for (let k = 0; k < 5; k++) g.box(-1.2, 3.3 - k * 0.3, 3.58, 4.2, 0.08, 0.04, hex('#5a5762'));
    g.box(3, 2.6, 3.53, 1.3, 1.1, 0.08, C.glassLit, { e: 1 }); g.box(0, 5.4, 3.3, 4.6, 1.0, 0.2, C.cream); g.box(0, 5.4, 3.42, 3.8, 0.18, 0.05, C.red); g.box(0, 5.12, 3.42, 2.4, 0.12, 0.05, C.dark);
    for (let k = 0; k < 3; k++) g.cyl(3.6, 0.2 + k * 0.4, 4.4, 0.55, 0.55, 0.38, 9, C.dark, { cap: hex('#5a5762') });
    end(); W.addBox(95, -64, 3.7, 4.7, 0); W.addCircle(90.6, -67.6, 0.7);
    // 皮卡
    at(64, -72, 0.5); const pk = C.orange; g.box(0, 0.75, 0, 1.9, 0.7, 4.8, pk); g.box(0, 1.45, 0.5, 1.8, 0.75, 1.6, pk, { tx: 0.92, tz: 0.82 }); g.box(0, 1.5, 0.5, 1.84, 0.5, 1.2, hex('#3f4a5c'), { tx: 0.92, tz: 0.8 }); g.box(0, 1.2, -1.5, 1.9, 0.3, 1.8, G.mul3(pk, 0.9)); g.box(0, 1.25, -1.5, 1.6, 0.34, 1.5, hex('#5a4a44'));
    g.box(0, 0.7, 2.42, 1.7, 0.3, 0.1, C.concrete); for (const s of [-1, 1]) { g.box(s * 0.7, 0.95, 2.41, 0.3, 0.2, 0.06, C.glassLit, { e: 0.6 }); for (const zz of [1.5, -1.5]) g.cyl(s * 0.95, 0.4, zz, 0.4, 0.4, 0.28, 9, C.dark, { axis: 'x', cap: hex('#8a8f92') }); }
    end(); W.addBox(64, -72, 1.1, 2.5, 0.5);
    crate(70, -73.2, 1.1, C.green); crate(71.3, -73, 1.0, C.wood); crate(70.5, -73.1, 0.9, C.green, 1.1); crate(86.2, -72.8, 1.0, C.wood); barrel(87.6, -72.6, C.blue); barrel(88.5, -71.8, C.blueD); barrel(60.5, -66, C.blue);
    // 补给站外墙的装饰龙头（#177，添水在面板里点）
    at(83.5, -73.6, 0); g.box(0, 0.55, -0.3, 0.08, 1.1, 0.08, C.stone); g.box(0, 0.95, -0.17, 0.07, 0.07, 0.3, C.stone); g.box(0, 0.88, -0.04, 0.06, 0.12, 0.06, C.stone); g.box(0, 1.06, -0.2, 0.16, 0.05, 0.05, C.blue); g.box(0, 0.04, -0.05, 0.5, 0.08, 0.4, C.dark); end(); W.addCircle(83.5, -73.6, 0.25);
    at(85, -70.8, 0); g.cyl(0, 0.38, 0, 0.26, 0.06, 0.7, 7, C.orange); g.cyl(0, 0.42, 0, 0.2, 0.15, 0.16, 7, C.white); g.box(0, 0.04, 0, 0.6, 0.08, 0.6, C.orange); end(); W.addCircle(85, -70.8, 0.3);
    at(90, -55, 0.4); for (const s of [-1, 1]) { g.box(s * 0.9, 0.5, 0, 0.1, 1.0, 0.5, C.orange, { tx: 1, tz: 0.2 }); } g.box(0, 0.8, 0, 2.2, 0.22, 0.08, C.orange); g.box(-0.5, 0.8, 0.01, 0.4, 0.23, 0.08, C.white); g.box(0.5, 0.8, 0.01, 0.4, 0.23, 0.08, C.white); g.box(0, 0.45, 0, 2.2, 0.14, 0.08, C.orange); end(); W.addCircle(90, -55, 1.0);
    at(67, -79, 0); g.box(0, 0.45, 0, 2.6, 0.9, 1.8, C.blueD, { tx: 0.7, tz: 0.7 }); g.box(0.3, 0.95, 0, 1.4, 0.3, 1.1, C.blue, { tx: 0.6, tz: 0.6 }); end(); W.addCircle(67, -79, 1.3);
    at(62, -80, 0); post(0, 0, 0, 7, C.woodD, 0.3); g.box(0, 6.2, 0, 2.4, 0.16, 0.16, C.woodD); g.box(0, 5.4, 0, 1.2, 0.5, 0.5, C.dark); for (const s of [-1, 0, 1]) g.box(s * 0.5, 5.1, 0.3, 0.34, 0.34, 0.34, C.glassLit, { e: 1 }); end(); W.addCircle(62, -80, 0.4);
    lamp(86, -56, 4.2); lamp(68, -64, 4.2); lamp(92, -72, 4.2);
    for (let k = 0; k < 6; k++) { at(72 + k * 2.6, -84.5, 0); post(0, 0, 0, 2.2, hex('#8a8f92'), 0.1); g.box(1.3, 1.2, 0, 2.6, 1.9, 0.04, hex('#9aa3a6')); for (let q = 0; q < 4; q++) g.box(1.3, 0.5 + q * 0.5, 0.03, 2.6, 0.05, 0.03, hex('#7c8588')); end(); }
    W.addBox(79.8, -84.5, 8.2, 0.2, 0);
    for (let k = 0; k < 5; k++) { const x = rr(58, 96), z = rr(-86, -52); if (W.roadDist(x, z) < 5 || Math.hypot(x - 78, z + 66) < 9) continue; at(x, z, rr(0, 3), -0.05); g.box(0, 0.12, 0, rr(1, 2), 0.22, rr(0.8, 1.4), jc(C.concrete, 0.05), { m: M.rotZ(rr(-0.08, 0.08)) }); end(); }
    tree(60, -84, 1.2, 4); W.addCircle(60, -84, 0.6); tree(99, -76, 1.1, 5); W.addCircle(99, -76, 0.6); pine(100, -54, 1.2); W.addCircle(100, -54, 0.6);

    /* —— 镜湖 —— */
    let sx = LAKE.x, sz = LAKE.z; const ldx = 0.94, ldz = -0.34; for (let t = 0; t < 40; t += 0.5) { sx = LAKE.x + ldx * t; sz = LAKE.z + ldz * t; if (W.h(sx, sz) > W.WATER + 0.25) break; }
    const pierRot = Math.atan2(-ldx, -ldz); W.PIER = { x: sx - ldx * 6.5, z: sz - ldz * 6.5, hw: 1.0, hd: 7.5, rot: pierRot, y: W.WATER + 0.62 };
    g.m = M.chain(M.trans(W.PIER.x, W.PIER.y, W.PIER.z), M.rotY(pierRot));
    for (let k = 0; k < 15; k++) g.box(0, -0.06, -7 + k, 2.0, 0.12, 0.88, jc(C.woodL, 0.07)); for (let k = 0; k < 4; k++) for (const s of [-1, 1]) g.box(s * 0.95, -0.9, -6.5 + k * 4.2, 0.2, 2.2, 0.2, C.woodD);
    g.box(0.75, 0.45, 6.8, 0.14, 0.9, 0.14, C.woodD); g.box(0.75, 1.0, 6.8, 0.3, 0.3, 0.3, C.glassLit, { e: 1 });
    g.m = null;
    W.PIER_END = { x: W.PIER.x - ldx * 6.3, z: W.PIER.z - ldz * 6.3 };
    W.STAMPS = [];
    const addStamp = (id, name, x, z, rot, line, lines) => { stampPost(x, z, rot); W.STAMPS.push({ id, name, x, z, line, lines }); };   // lines：按时段换的句子（game.js stampLine），没有就用 line
    addStamp('lake', tt('镜湖', 'Mirror Lake'), sx + ldx * 4, sz + ldz * 4 + 3, 2.4, tt('水面把晚霞又放了一遍。坐一会儿再走也不迟。', 'The water plays the sunset back once more. No harm in sitting a while before you go.'), {
      am: tt('晨雾贴着水面，对岸的树一点一点清楚起来。坐一会儿再走也不迟。', 'Morning mist lies on the water, and the trees on the far shore come clear little by little. No harm in sitting a while before you go.'),
      day: tt('水面亮得像一面镜子，云走得很慢。坐一会儿再走也不迟。', 'The water is bright as a mirror, and the clouds take their time. No harm in sitting a while before you go.'),
      night: tt('水面暗下来了，星星一颗一颗落进湖里。坐一会儿再走也不迟。', 'The water has gone dark, and the stars drop into the lake one by one. No harm in sitting a while before you go.') });
    bench(sx + ldx * 3 - 3, sz + ldz * 3 - 4, pierRot + 3.14);
    // 小船
    g.m = M.chain(M.trans(W.PIER.x - ldx * 3 + 2.6, W.WATER + 0.12, W.PIER.z - ldz * 3 + 2.2), M.rotY(pierRot + 0.3)); g.box(0, 0.1, 0, 1.3, 0.5, 3.2, C.red, { tx: 1.15, tz: 1.1 }); g.box(0, 0.26, 0, 1.1, 0.24, 2.8, C.cream); g.box(0, 0.3, 0.3, 1.2, 0.08, 0.3, C.woodL); g.m = null;
    W.DUCKS = [[LAKE.x - 4, LAKE.z + 5], [LAKE.x + 3, LAKE.z - 6], [LAKE.x + 8, LAKE.z + 4]];
    /* —— 日出坡 —— */
    addStamp('hill', tt('日出坡', 'Sunrise Hill'), HILL.x + 3.5, HILL.z + 3, 0.8, tt('风从山谷底下一层一层吹上来。这里看得见整条来路。', 'The wind climbs up from the valley floor, layer by layer. From here you can see the whole road you came by.'));
    bench(HILL.x - 3.5, HILL.z - 1.5, 2.2); tree(HILL.x - 1, HILL.z - 6, 1.45, 4); W.addCircle(HILL.x - 1, HILL.z - 6, 0.6);
    at(HILL.x + 4.5, HILL.z - 4, 0); for (let k = 0; k < 4; k++) g.box(0, 0.2 + k * 0.36, 0, 0.9 - k * 0.18, 0.36, 0.8 - k * 0.15, jc(C.stone, 0.08), { m: M.rotY(k * 0.7) }); end(); W.addCircle(HILL.x + 4.5, HILL.z - 4, 0.6);
    /* —— 松林 —— */
    addStamp('woods', tt('松林空地', 'Pine Clearing'), WOODS.x + 4, WOODS.z + 3, -0.6, tt('松针踩上去是软的。天黑以后，这里会有萤火虫。', 'The pine needles are soft underfoot. After dark, the fireflies come out here.'), { night: tt('松针踩上去是软的。萤火虫已经出来了，一闪一闪。', 'The pine needles are soft underfoot. The fireflies are out already, blinking.') });
    at(WOODS.x - 4, WOODS.z + 2, 0); post(0, 0, 0, 2.6, C.woodD, 0.16); g.box(0.4, 2.5, 0, 0.9, 0.1, 0.1, C.woodD); g.box(0.75, 2.15, 0, 0.36, 0.46, 0.36, C.glassLit, { e: 1 }); g.box(0.75, 2.42, 0, 0.46, 0.08, 0.46, C.dark); end(); W.addCircle(WOODS.x - 4, WOODS.z + 2, 0.3);
    for (let k = 0; k < 5; k++) { const x = WOODS.x + rr(-9, 9), z = WOODS.z + rr(-9, 9); if (W.roadDist(x, z) < 4) continue; at(x, z, 0); g.cyl(0, 0.25, 0, 0.42, 0.36, 0.5, 7, C.wood, { cap: C.woodL }); end(); W.addCircle(x, z, 0.5); for (let q = 0; q < 2; q++) { const mx = x + rr(-1.2, 1.2), mz = z + rr(-1.2, 1.2); g.box(mx, W.h(mx, mz) + 0.1, mz, 0.08, 0.2, 0.08, C.cream); g.box(mx, W.h(mx, mz) + 0.24, mz, 0.26, 0.12, 0.26, C.red, { tx: 0.6, tz: 0.6 }); } }
    /* —— 麦田风车 —— */
    const WM = W.WINDMILL = { x: MILL.x + 5, z: MILL.z + 6 }; WM.y = W.h(WM.x, WM.z);
    // 塔身 7.2 m，帽子朝 −z 伸出一截「胸板」，风轴从胸板里穿出来、轴头略往上仰（真风车约 5–10°），转子挂在轴头上。
    // 叶片半径约 5 m：轴心 7.5 m 高、离塔心 2.15 m，最低的叶尖在 2.4 m 高处，离塔壁还有约 0.8 m，不会扫进塔身
    WM.tilt = 0.12; WM.hub = [WM.x, WM.y + 7.52, WM.z - 2.15];
    at(WM.x, WM.z, 0); g.cyl(0, 3.6, 0, 2.0, 1.25, 7.2, 8, C.cream); g.cyl(0, 7.9, 0, 1.55, 0.2, 1.6, 8, C.red); g.box(0, 1.1, 2.0, 1.0, 2.0, 0.2, C.woodD); g.box(0, 4.6, 1.62, 0.7, 0.8, 0.12, C.glassLit, { e: 1 });
    g.box(0, 7.45, -1.2, 1.3, 1.0, 0.9, G.mul3(C.red, 0.86), { tx: 0.8 }); g.box(0, 7.98, -1.2, 1.4, 0.12, 1.0, G.mul3(C.red, 0.7));
    end();
    // 风轴单独放：中心在胸板和轴头之间
    g.m = M.chain(M.trans(WM.x, WM.y + 7.47, WM.z - 1.75), M.rotX(WM.tilt)); g.cyl(0, 0, 0, 0.16, 0.16, 0.85, 8, C.woodD, { axis: 'z' }); end();
    W.addCircle(WM.x, WM.z, 2.3);
    at(MILL.x + 9, MILL.z - 8, 0.5); g.box(0, 1.6, 0, 5, 3.2, 4, C.red); g.box(0, 3.9, 0, 5.4, 1.5, 4.4, hex('#7a5a52'), { tx: 1, tz: 0.12 }); g.box(0, 1.2, 2.02, 1.8, 2.4, 0.08, C.cream); g.box(0, 1.2, 2.06, 0.12, 2.4, 0.05, C.red); end(); W.addBox(MILL.x + 9, MILL.z - 8, 2.6, 2.1, 0.5);
    for (const p of [[-5, 7], [-7, 4.5], [-3.6, 9.4]]) { at(MILL.x + p[0], MILL.z + p[1], rr(0, 3)); g.cyl(0, 0.6, 0, 0.6, 0.6, 1.3, 9, hex('#e6c468'), { axis: 'x', cap: hex('#d4ae52') }); end(); W.addCircle(MILL.x + p[0], MILL.z + p[1], 0.8); }
    at(MILL.x - 9, MILL.z - 4, 0.4); post(0, 0, 0, 2.0, C.woodD, 0.12); g.box(0, 1.45, 0, 1.7, 0.12, 0.12, C.woodD); g.box(0, 1.35, 0, 0.7, 0.8, 0.3, C.blue); g.box(0, 2.05, 0, 0.5, 0.5, 0.5, hex('#e8cf9a')); g.box(0, 2.38, 0, 0.9, 0.1, 0.9, hex('#d4ae52')); g.box(0, 2.5, 0, 0.5, 0.2, 0.5, hex('#d4ae52')); end(); W.addCircle(MILL.x - 9, MILL.z - 4, 0.4);
    addStamp('mill', tt('麦田风车', 'Wheatfield Windmill'), MILL.x - 2, MILL.z + 1, 0.3, tt('风车转得很慢。麦子被风按下去，又自己站起来。', 'The windmill turns slowly. The wind presses the wheat down, and it stands back up by itself.'));
    addStamp('town', tt('旧镇补给站', 'Old Town Supply'), 71.5, -66.5, 0.9, tt('旧招牌还亮着。老板说，慢慢挑，不着急。', 'The old sign is still lit. The owner says: take your time, no rush.'));
    addStamp('camp', tt('暮色营地', 'Dusk Camp'), -4.2, 16, -0.4, tt('这是你的家位。出门多远，都有地方回来。', 'This is your home pitch. However far you go, there is a place to come back to.'));
    // 浅滩路标
    for (const s of [-1, 1]) { const x = FORD.x - 0.55 * 12 * s + 3.4, z = FORD.z - 0.84 * 12 * s - 2.2; at(x, z, 0); post(0, 0, 0, 1.6, C.wood, 0.16); g.box(0, 1.5, 0, 0.9, 0.5, 0.08, C.cream); g.box(0, 1.5, 0.05, 0.6, 0.12, 0.03, C.blue); g.box(0, 1.34, 0.05, 0.4, 0.08, 0.03, C.blue); end(); W.addCircle(x, z, 0.25); }
    /* 远山 */
    W.peaks = [];   // 记下位置，照片的机位要避开（drive.js）
    for (let k = 0; k < 26; k++) { let yaw = 0; const a = k / 26 * 6.28 + rr(-0.05, 0.05), r = rr(190, 240), x = Math.cos(a) * r, z = Math.sin(a) * r, w = rr(60, 110), hh = rr(28, 60); g.box(x, hh / 2 - 6, z, w, hh, w * 0.8, jc(hex('#8fa58a'), 0.06), { tx: rr(0.15, 0.4), tz: rr(0.15, 0.4), m: M.rotY(yaw = rr(0, 3)) }); W.peaks.push({ x, z, yaw, hw: w / 2, hd: w * 0.4 }); }

    /* —— #204 新路：路面、护栏、路牌、林荫道、云岭的松树、垭口和沙湾（js/roads.js）。放在最后，前面的随机数一个不动 —— */
    W.roadDist = rdFull;
    G.Roads.build(g, { at, end, post, pine, rock, bench, tuft, flowers, tagTree, addStamp, jc, rr, rng, C });

    { const data = new Float32Array(g.d); W.mesh = G.R.mesh(data); for (const t of W.TREES) t.data = data.slice(t.v0 * 10, t.v1 * 10); for (const k in W.PROPS) { const p = W.PROPS[k]; p.data = data.slice(p.v0 * 10, p.v1 * 10); } W.BULBV.push(data.slice(W.BULBV[0] * 10, W.BULBV[1] * 10)); }
    W.waterMesh = gw.build(); W.lakeMesh = gl.build(); W.tris = g.d.length / 30;
    /* 冰面（v0.13.3）：镜湖上一层不透明的浅蓝冰，走普通地面的着色（有车和树的影子、不起浪）。颜色只用位置噪声算，不碰随机数；
       一格一格的深浅是冰色，大片发白的是积雪，几道细长的浅色条是冰裂 */
    { const iceA = hex('#bfe0ee'), iceB = hex('#a4cfe4'), iceS = hex('#eef5fa'), iceC = hex('#e4f3fa'), Y = W.ICE, c0 = 2.2;
      const icol = (x, z) => { const sn = G.vnoise(x * 0.07 + 31, z * 0.07 - 12), c = G.mix3(iceA, iceB, G.vnoise(x * 0.23 + 5, z * 0.23 + 8)); return G.mix3(c, iceS, smooth(0.52, 0.68, sn) * 0.9); };
      for (let x = LAKE.x - 44; x < LAKE.x + 44; x += c0) for (let z = LAKE.z - 44; z < LAKE.z + 44; z += c0) {
        if (Math.min(W.h(x, z), W.h(x + c0, z), W.h(x, z + c0), W.h(x + c0, z + c0)) > Y) continue;
        const p00 = [x, Y, z], p10 = [x + c0, Y, z], p01 = [x, Y, z + c0], p11 = [x + c0, Y, z + c0];
        gi.tri(p00, p01, p11, icol(x + c0 / 3, z + c0 * 2 / 3)); gi.tri(p00, p11, p10, icol(x + c0 * 2 / 3, z + c0 / 3));
      }
      const cr = G.rng(1228);   // 冰裂用自己的随机数，不动场景那一串
      for (let k = 0; k < 9; k++) { let a = cr() * 6.283, x = LAKE.x + (cr() - 0.5) * 34, z = LAKE.z + (cr() - 0.5) * 34;
        for (let i = 0, n = 4 + (cr() * 5 | 0); i < n; i++) { const l = 2.5 + cr() * 3.5, x1 = x + Math.sin(a) * l, z1 = z + Math.cos(a) * l, w = 0.035 + cr() * 0.03, nx = Math.cos(a) * w, nz = -Math.sin(a) * w;
          if (W.h(x, z) < W.WATER - 0.3 && W.h(x1, z1) < W.WATER - 0.3) gi.quad([x - nx, Y + 0.006, z - nz], [x1 - nx, Y + 0.006, z1 - nz], [x1 + nx, Y + 0.006, z1 + nz], [x + nx, Y + 0.006, z + nz], iceC);
          x = x1; z = z1; a += (cr() - 0.5) * 1.3; } }
      W.iceMesh = gi.build(); }

    /* 柴火点：沿路均匀撒在路肩内侧 */
    W.woodSpots = [];
    ROADS.slice(0, NR0).forEach((r, ri) => { for (let i = 12 + (ri * 7) % 9; i < r.length - 6; i += 22) { const p = r[i], q = r[i - 1], tx = p[0] - q[0], tz = p[1] - q[1], l = Math.hypot(tx, tz) || 1, s = (i / 22 | 0) % 2 ? 1 : -1; const x = p[0] - tz / l * s * 1.7, z = p[1] + tx / l * s * 1.7; if (W.inCamp(x, z) && Math.abs(x) < 6) continue; if (W.WATER - W.h(x, z) > -0.3) continue; W.woodSpots.push({ x, z }); } });
  };

  /* ---------- 动态小物件网格 ---------- */
  W.buildDynamic = function () {
    const D = W.dyn = {}; let g;
    // 风车叶片（绕 Z 轴转）
    // 本地坐标：+z 是转子正面（朝外），绕 +z 逆时针转。桨杆在最前，帆布框在后缘（+x 侧）、略靠塔一侧，框上三道横档
    g = new Geo(); const sail = hex('#efe2c4');
    // 注意：box 的 o.m 只转盒子自身、不转它的位置；四片叶要绕轴心摆开，得用 g.m 整体转（旧版就是这里错了：四根桨杆都只在原地转了个向，
    // 交叉点跑到轴心上方 2.6 m，转起来整个十字绕着一个偏心点甩、扫进塔身）
    for (let k = 0; k < 4; k++) { g.m = M.rotZ(k * Math.PI / 2); g.box(0, 2.6, 0.06, 0.18, 5.0, 0.14, C.woodD); g.box(0.58, 3.05, -0.04, 0.86, 3.5, 0.04, sail); g.box(1.02, 3.05, -0.02, 0.07, 3.6, 0.08, C.woodD); for (const yy of [1.6, 3.05, 4.5]) g.box(0.55, yy, 0.0, 0.94, 0.06, 0.06, C.woodD); } g.m = null;
    g.cyl(0, 0, 0.12, 0.34, 0.3, 0.42, 8, C.red, { axis: 'z' }); g.cyl(0, 0, 0.36, 0.14, 0.08, 0.1, 8, C.woodD, { axis: 'z' }); D.bladeVerts = []; for (let i = 0; i < g.d.length; i += 10) D.bladeVerts.push([g.d[i], g.d[i + 1], g.d[i + 2]]); D.blades = g.build();
    // 火焰
    g = new Geo(); g.cyl(0, 0.5, 0, 0.42, 0, 1.0, 5, hex('#ff9a3c'), { e: 1 }); g.cyl(0.12, 0.38, 0.1, 0.26, 0, 0.75, 5, hex('#ffd25a'), { e: 1 }); g.cyl(-0.15, 0.3, -0.1, 0.22, 0, 0.6, 5, hex('#ff6a3c'), { e: 1 }); D.flame = g.build();
    g = new Geo(); for (let k = 0; k < 3; k++) g.cyl(0, 0.16, 0, 0.11, 0.11, 1.1, 6, C.wood, { axis: 'x', cap: C.woodL, phase: k }), g.m = M.chain(M.rotY((k + 1) * 1.05), M.trans(0, 0.06 * (k + 1), 0)); g.m = null; D.fireLogs = g.build();
    // 柴火捆
    g = new Geo(); for (let k = 0; k < 3; k++) g.cyl((k - 1) * 0.2, 0.14 + (k === 1 ? 0.17 : 0), 0, 0.11, 0.11, 0.7, 6, k === 1 ? C.woodL : C.wood, { axis: 'z', cap: hex('#e8c08a') }); g.box(0, 0.2, 0, 0.66, 0.44, 0.07, C.red); D.wood = g.build();
    // 任务光柱 + 印章光点
    g = new Geo(); g.cyl(0, 6, 0, 0.5, 0.9, 12, 8, [1, 1, 1], { noCap: true }); for (let i = 0; i < g.d.length; i += 10) { g.d[i + 9] = clamp(1 - g.d[i + 1] / 12, 0, 1) * 0.55; } D.beacon = g.build();
    // 鸟
    g = new Geo(); g.box(0, 0, 0, 0.16, 0.14, 0.42, C.dark); D.birdBody = g.build();
    g = new Geo(); g.box(0.3, 0, 0, 0.6, 0.04, 0.26, C.dark); D.birdWing = g.build();
    // 鸭子
    g = new Geo(); g.box(0, 0.16, 0, 0.36, 0.3, 0.6, C.white, { tx: 0.8, tz: 0.8 }); g.box(0, 0.44, 0.24, 0.26, 0.28, 0.26, C.white); g.box(0, 0.42, 0.42, 0.14, 0.08, 0.16, C.orange); g.box(0.13, 0.5, 0.3, 0.02, 0.05, 0.05, C.dark); g.box(-0.13, 0.5, 0.3, 0.02, 0.05, 0.05, C.dark); D.duck = g.build();
    // 罐子里的金币
    g = new Geo(); g.cyl(0, 0, 0, 0.16, 0.16, 0.05, 8, hex('#f4c542'), { axis: 'z', e: 0.8 }); D.coin = g.build();
    // 公益花坛、旗杆
    g = new Geo(); for (let k = 0; k < 2; k++) { const zz = k ? -14 : -22; g.box(5.2, 0.5, zz, 1.0, 0.5, 3.2, C.woodL); g.box(5.2, 0.72, zz, 0.8, 0.14, 3.0, hex('#6a4a3a')); for (let q = 0; q < 6; q++) { g.box(5.0 + (q % 2) * 0.4, 0.92, zz - 1.2 + q * 0.48, 0.2, 0.2, 0.2, [C.pink, C.yellow, C.white][q % 3]); g.box(5.0 + (q % 2) * 0.4, 0.82, zz - 1.2 + q * 0.48, 0.06, 0.16, 0.06, C.grassC); } } D.planters = g.build();
    g = new Geo(); g.box(-5.6, 3.2, -24, 0.14, 6, 0.14, C.cream); g.box(-5.6, 6.3, -24, 0.26, 0.26, 0.26, C.yellow); D.flagPole = g.build();
    g = new Geo(); g.box(0.75, 0, 0, 1.5, 0.9, 0.05, C.orange); g.box(0.75, 0, 0.01, 1.5, 0.28, 0.05, C.cream); D.flag = g.build();
  };
})();
