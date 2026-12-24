/* campEmpire · 货架上的 3D 小模型（2026-12-24 用户点名：商品要 3D 实物、车漆是带颜色的刷子、悬停有动画和声音）
   每件商品是单独做的模型，用下面这个几十行的小渲染器画在普通 2D 画布上：不占用主画面的 WebGL，也不多下载文件。
   平时只画一帧、缓存起来；鼠标停上去（手机点一下）才逐帧转。系统开了「减少动态效果」就不转。
   用法：shelfTag('fuel') 给一段 <canvas>，插进页面以后 G.Shelf.mount(容器) 画出来并接上悬停。 */
'use strict';
(function () {
  const M = G.M, hex = G.hex, TAU = Math.PI * 2, clamp = G.clamp, rnd = Math.random;
  const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

  /* ---------- 建模：倒角盒子、车削体、弯管。顶点 = 位置 3 + 法线 3 + 颜色 3 + 自发光 1 ---------- */
  class Kit {
    constructor() { this.d = []; this.m = null; }
    v(p, n, c, e) { if (this.m) { p = M.tp(this.m, p[0], p[1], p[2]); n = M.td(this.m, n[0], n[1], n[2]); } const l = Math.hypot(n[0], n[1], n[2]) || 1; this.d.push(p[0], p[1], p[2], n[0] / l, n[1] / l, n[2] / l, c[0], c[1], c[2], e || 0); }
    poly(P, c, e) { const a = P[0], b = P[1], q = P[2], u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [q[0] - a[0], q[1] - a[1], q[2] - a[2]], n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; for (let i = 1; i < P.length - 1; i++) for (const p of [P[0], P[i], P[i + 1]]) this.v(p, n, c, e); return this; }
    // 倒角盒子：r 倒角；tx / tz 顶面收分
    box(x, y, z, sx, sy, sz, c, r, o) {
      o = o || {}; const h = [sx / 2, sy / 2, sz / 2], e = o.e, tx = o.tx == null ? 1 : o.tx, tz = o.tz == null ? 1 : o.tz; r = Math.min(r == null ? 0.03 : r, h[0] * 0.9, h[1] * 0.9, h[2] * 0.9);
      const at = (ax, s) => { const p = [0, 1, 2].map(i => s[i] * (i === ax ? h[i] : h[i] - r)), k = (p[1] + h[1]) / (2 * h[1]); return [x + p[0] * (1 + (tx - 1) * k), y + p[1], z + p[2] * (1 + (tz - 1) * k)]; }, S = [-1, 1];
      for (let ax = 0; ax < 3; ax++) for (const s of S) { const b = (ax + 1) % 3, d = (ax + 2) % 3, q = (u, w) => { const t = []; t[ax] = s; t[b] = u; t[d] = w; return at(ax, t); }; this.poly(s > 0 ? [q(-1, -1), q(1, -1), q(1, 1), q(-1, 1)] : [q(-1, -1), q(-1, 1), q(1, 1), q(1, -1)], c, e); }
      const lit = mul(c, 1.1).map(k => Math.min(1, k));
      for (let ax = 0; ax < 3; ax++) { const b = (ax + 1) % 3, d = (ax + 2) % 3; for (const s of S) for (const u of S) { const t = (w) => { const a = []; a[ax] = s; a[b] = u; a[d] = w; return a; }, P = [at(ax, t(-1)), at(ax, t(1)), at(b, t(1)), at(b, t(-1))]; this.poly(s * u > 0 ? P : P.reverse(), lit, e); } }
      for (const a of S) for (const b of S) for (const d of S) { const P = [0, 1, 2].map(i => at(i, [a, b, d])); this.poly(a * b * d > 0 ? P : P.reverse(), lit, e); }
      return this;
    }
    // 车削体：prof = [[半径, 高度], …] 从下到上；竖轴在 (x, z)
    lathe(x, z, prof, c, seg, e) {
      seg = seg || 18; for (let k = 0; k < prof.length - 1; k++) { const [r0, y0, c0] = prof[k], [r1, y1] = prof[k + 1], ny = r0 - r1, nr = y1 - y0, col = c0 || c;
        for (let i = 0; i < seg; i++) { const a = i / seg * TAU, b = (i + 1) / seg * TAU, A = [Math.cos(a), Math.sin(a)], B = [Math.cos(b), Math.sin(b)], n = (q) => [q[0] * nr, ny, q[1] * nr], p = (q, r, y) => [x + q[0] * r, y, z + q[1] * r];
          for (const [q, r, y] of [[A, r0, y0], [A, r1, y1], [B, r1, y1], [A, r0, y0], [B, r1, y1], [B, r0, y0]]) this.v(p(q, r, y), n(q), col, e); } }
      return this;
    }
    ball(x, y, z, r, c, e, sq) { const P = []; for (let i = 0; i <= 8; i++) { const a = -Math.PI / 2 + i / 8 * Math.PI; P.push([Math.cos(a) * r, y + Math.sin(a) * r * (sq || 1)]); } return this.lathe(x, z, P, c, 14, e); }
    // 弯管：沿折线 pts，半径 r
    tube(pts, r, c, seg, e) {
      seg = seg || 10; const R = pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...t) || 1, T = t.map(k => k / l), up = Math.abs(T[1]) > 0.92 ? [1, 0, 0] : [0, 1, 0]; let U = [T[1] * up[2] - T[2] * up[1], T[2] * up[0] - T[0] * up[2], T[0] * up[1] - T[1] * up[0]]; const ul = Math.hypot(...U); U = U.map(k => k / ul); return { p, U, V: [T[1] * U[2] - T[2] * U[1], T[2] * U[0] - T[0] * U[2], T[0] * U[1] - T[1] * U[0]] }; });
      for (let i = 0; i < R.length - 1; i++) for (let k = 0; k < seg; k++) { const q = (o, a) => { const n = [0, 1, 2].map(j => o.U[j] * Math.cos(a) + o.V[j] * Math.sin(a)); return [n.map((v, j) => o.p[j] + v * r), n]; }, a = k / seg * TAU, b = (k + 1) / seg * TAU, A = q(R[i], a), B = q(R[i + 1], a), C = q(R[i + 1], b), D = q(R[i], b); for (const x of [A, B, C, A, C, D]) this.v(x[0], x[1], c, e); }
      return this;
    }
    at(m, fn) { const k = this.m; this.m = k ? M.mul(k, m) : m; fn(this); this.m = k; return this; }
  }

  /* ---------- 商品 ---------- */
  const RED = hex('#d6452c'), CREAM = hex('#f8ebcf'), ORANGE = hex('#ee7a35'), STEEL = hex('#c3cad0'), DARK = hex('#3a3d45'), BRASS = hex('#dcae55'), WOOD = hex('#c08a52'), WOODL = hex('#e0b078'), TEAL = hex('#3f9d96'), YEL = hex('#f7bd32'), AQUA = hex('#66c4d8');
  const arc = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
  const MODELS = {
    // 铁皮油桶：两面压出 X 筋、三道提手、黄铜油嘴
    fuel(k) {
      k.box(0, 0.8, 0, 1.16, 1.5, 0.52, RED, 0.12); k.box(0, 0.07, 0, 1.1, 0.14, 0.48, mul(RED, 0.62), 0.04);
      for (const s of [-1, 1]) { for (const a of [0.86, -0.86]) k.at(M.chain(M.trans(0, 0.74, s * 0.262), M.rotZ(a)), q => q.box(0, 0, 0, 1.12, 0.1, 0.05, mul(RED, 0.8), 0.022)); k.at(M.chain(M.trans(0, 0.74, s * 0.285), M.rotX(Math.PI / 2)), q => q.lathe(0, 0, [[0, -0.02], [0.2, -0.02], [0.2, 0.02], [0, 0.02]], CREAM, 20)); k.at(M.chain(M.trans(0, 0.74, s * 0.3)), q => q.box(0, -0.02, 0, 0.13, 0.2, 0.04, ORANGE, 0.04, { tx: 0.3 })); }
      for (const z of [-0.15, 0, 0.15]) k.tube([[-0.36, 1.52, z], [-0.33, 1.74, z], [0.1, 1.74, z], [0.14, 1.52, z]], 0.04, mul(RED, 0.72));
      k.at(M.chain(M.trans(0.42, 1.55, 0), M.rotZ(-0.5)), q => { q.lathe(0, 0, [[0.13, 0], [0.13, 0.14], [0.17, 0.14], [0.17, 0.26], [0, 0.26]], BRASS, 14); });
    },
    // 清水桶：半透明的蓝桶、箍、小水龙头和一滴水
    water(k) {
      const D = mul(AQUA, 0.72); k.lathe(0, 0, [[0, 0], [0.5, 0, D], [0.56, 0.08], [0.56, 0.42, D], [0.6, 0.46, D], [0.6, 0.54, D], [0.56, 0.58], [0.56, 0.92, D], [0.6, 0.96, D], [0.6, 1.04, D], [0.56, 1.08], [0.53, 1.3], [0.3, 1.52], [0.22, 1.56, CREAM], [0.25, 1.56, CREAM], [0.25, 1.74, CREAM], [0, 1.76, CREAM]], AQUA, 26);
      k.at(M.chain(M.trans(0, 0.28, 0.54), M.rotX(Math.PI / 2)), q => q.lathe(0, 0, [[0.09, 0], [0.09, 0.2], [0.07, 0.2], [0.07, 0.3], [0, 0.3]], BRASS, 12)); k.tube([[0, 0.28, 0.78], [0, 0.24, 0.86], [0, 0.12, 0.88]], 0.05, BRASS); k.box(0, 0.42, 0.72, 0.26, 0.06, 0.08, RED, 0.03); k.box(0, 0.35, 0.72, 0.05, 0.1, 0.05, BRASS, 0.01);
      k.box(0, 0.76, 0.55, 0.42, 0.3, 0.06, CREAM, 0.03); k.ball(0, 0.73, 0.59, 0.075, hex('#3b8fb4')); k.at(M.trans(0, 0.82, 0.59), q => q.lathe(0, 0, [[0.055, 0], [0, 0.09]], hex('#3b8fb4'), 10));
    },
    // 侧边帐：条纹篷布、荷叶边、两根撑杆，下面一把折叠椅和一盏灯
    awning(k) {
      const n = 7, w = 2 / n; for (let i = 0; i < n; i++) { const x0 = -1 + i * w, x1 = x0 + w, c = i % 2 ? CREAM : ORANGE; k.poly([[x0, 1.7, -0.6], [x0, 1.32, 0.62], [x1, 1.32, 0.62], [x1, 1.7, -0.6]], c); k.poly([[x0, 1.66, -0.6], [x1, 1.66, -0.6], [x1, 1.28, 0.62], [x0, 1.28, 0.62]], mul(c, 0.7));
        k.poly(arc(8, t => [x0 + w * t, 1.32 - Math.sin(t * Math.PI) * 0.16 - (t === 0 || t === 1 ? 0.05 : 0.05), 0.63]).concat([[x1, 1.33, 0.63], [x0, 1.33, 0.63]]), mul(c, 0.92)); }
      k.box(0, 1.68, -0.62, 2.1, 0.16, 0.16, STEEL, 0.05); for (const s of [-1, 1]) { k.tube([[s * 0.94, 1.3, 0.6], [s * 0.94, 0.03, 0.66]], 0.035, STEEL, 8); k.lathe(s * 0.94, 0.66, [[0.1, 0], [0.1, 0.05], [0, 0.06]], DARK, 10); k.tube([[s * 0.98, 1.6, -0.6], [s * 0.98, 0.03, -0.6]], 0.035, STEEL, 8); }
      k.box(0, 0.03, 0, 1.7, 0.05, 1.1, hex('#6f9d72'), 0.02);
      k.at(M.chain(M.trans(-0.3, 0.05, 0), M.rotY(0.35)), q => { q.box(0, 0.36, 0, 0.5, 0.06, 0.46, TEAL, 0.025); q.at(M.chain(M.trans(0, 0.62, -0.25), M.rotX(-0.2)), r => r.box(0, 0, 0, 0.5, 0.48, 0.05, TEAL, 0.025)); for (const s of [-1, 1]) { q.tube([[s * 0.24, 0.02, 0.24], [s * 0.24, 0.42, -0.24]], 0.022, WOODL, 6); q.tube([[s * 0.24, 0.02, -0.24], [s * 0.24, 0.42, 0.24]], 0.022, WOODL, 6); } });
      k.lathe(0.45, 0.12, [[0.13, 0.05, DARK], [0.13, 0.12, DARK], [0.1, 0.12]], DARK, 12); k.lathe(0.45, 0.12, [[0.1, 0.12], [0.12, 0.24], [0.09, 0.36]], hex('#ffd77e'), 12, 1); k.lathe(0.45, 0.12, [[0.13, 0.36], [0.05, 0.45], [0, 0.45]], DARK, 12);
    },
    // 升高悬挂：红弹簧套着黄减震筒
    susp(k) {
      k.lathe(0, 0, [[0, 0.16], [0.44, 0.16], [0.44, 0.26], [0.2, 0.3]], DARK, 20); k.lathe(0, 0, [[0.17, 0.26], [0.17, 1.02], [0.2, 1.02], [0.2, 1.1], [0.08, 1.12]], YEL, 18); k.lathe(0, 0, [[0.075, 1.1], [0.075, 1.6]], STEEL, 12); k.lathe(0, 0, [[0.2, 1.56], [0.44, 1.6], [0.44, 1.7], [0, 1.72]], DARK, 20);
      const T = 5; k.tube(arc(T * 16, t => [Math.cos(t * T * TAU) * 0.345, 0.32 + t * 1.24, Math.sin(t * T * TAU) * 0.345]), 0.062, RED, 8);
      for (const y of [0.08, 1.84]) k.at(M.chain(M.trans(0, y, 0), M.rotX(Math.PI / 2)), q => { q.lathe(0, 0, [[0.07, -0.12], [0.16, -0.12], [0.16, 0.12], [0.07, 0.12]], STEEL, 16); q.lathe(0, 0, [[0, -0.14], [0.08, -0.14], [0.08, 0.14], [0, 0.14]], BRASS, 12); });
    },
    // 涉水喉：弯管、带百叶的进气头，立在一小块水面上
    snorkel(k) {
      k.lathe(0, 0, [[0, 0], [0.8, 0, hex('#2f7f95')], [0.8, 0.09], [0.76, 0.12]], hex('#57b6cc'), 30); k.lathe(0, 0, [[0.76, 0.12], [0, 0.12]], hex('#7fd3e2'), 30); for (const [x, z, r] of [[-0.35, 0.3, 0.16], [0.42, -0.2, 0.12], [0.3, 0.42, 0.09]]) k.tube(arc(16, t => [x + Math.cos(t * TAU) * r, 0.13, z + Math.sin(t * TAU) * r]), 0.018, CREAM, 6);
      const P = [[-0.18, 0.1, 0], [-0.18, 1.12, 0]].concat(arc(8, t => [-0.18 + 0.26 * (1 - Math.cos(t * Math.PI / 2)), 1.12 + 0.3 * Math.sin(t * Math.PI / 2), 0])); k.tube(P, 0.15, DARK, 14); for (const y of [0.42, 0.92]) k.lathe(-0.18, 0, [[0.15, y], [0.19, y], [0.19, y + 0.09], [0.15, y + 0.09]], STEEL, 16);
      k.box(0.3, 1.46, 0, 0.5, 0.52, 0.5, mul(DARK, 1.25), 0.09); for (let i = 0; i < 4; i++) k.box(0.56, 1.3 + i * 0.1, 0, 0.05, 0.045, 0.36, CREAM, 0.012); k.box(0.3, 1.73, 0, 0.38, 0.05, 0.38, ORANGE, 0.02);
    },
    // 太阳能板：四乘三格电池片，撑着脚架，旁边一颗小太阳
    solar(k) {
      k.at(M.chain(M.trans(0, 0.78, 0), M.rotX(0.78)), q => { q.box(0, 0, 0, 1.9, 0.09, 1.3, STEEL, 0.035); q.box(0, 0.045, 0, 1.78, 0.03, 1.18, hex('#1e3a68'), 0.01); for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) q.box(-0.66 + i * 0.44, 0.068, -0.38 + j * 0.38, 0.4, 0.016, 0.34, (i + j) % 2 ? hex('#33609c') : hex('#3d70b0'), 0.02); for (let i = 0; i < 4; i++) q.box(-0.66 + i * 0.44, 0.08, 0, 0.012, 0.01, 1.12, hex('#a9c9ec'), 0.002); });
      for (const s of [-1, 1]) { k.tube([[s * 0.72, 1.14, -0.42], [s * 0.72, 0.04, -0.72]], 0.035, STEEL, 8); k.tube([[s * 0.72, 0.38, 0.4], [s * 0.72, 0.04, 0.44]], 0.035, STEEL, 8); k.tube([[s * 0.72, 0.05, 0.44], [s * 0.72, 0.05, -0.72]], 0.03, DARK, 8); }
      k.ball(0.86, 1.62, -0.2, 0.17, YEL, 1); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; k.tube([[0.86 + Math.cos(a) * 0.23, 1.62 + Math.sin(a) * 0.23, -0.2], [0.86 + Math.cos(a) * 0.32, 1.62 + Math.sin(a) * 0.32, -0.2]], 0.028, YEL, 6, 1); }
    },
    // 车顶架：钢管架上绑着皮箱、睡袋、青色小箱和一捆柴
    rack(k) {
      for (const z of [-0.55, 0.55]) { k.tube([[-1, 0.42, z], [1, 0.42, z]], 0.04, DARK, 8); k.tube([[-1, 0.16, z], [1, 0.16, z]], 0.04, DARK, 8); } for (const x of [-1, -0.34, 0.34, 1]) { k.tube([[x, 0.16, -0.55], [x, 0.16, 0.55]], 0.032, DARK, 8); for (const z of [-0.55, 0.55]) k.tube([[x, 0, z], [x, 0.42, z]], 0.032, DARK, 8); } for (const x of [-1, 1]) k.tube([[x, 0.42, -0.55], [x, 0.42, 0.55]], 0.04, DARK, 8);
      k.box(-0.42, 0.5, 0.02, 0.92, 0.56, 0.72, WOOD, 0.07); for (const x of [-0.68, -0.16]) k.box(x, 0.5, 0.02, 0.09, 0.58, 0.74, mul(WOOD, 0.55), 0.02); k.box(-0.42, 0.56, 0.39, 0.16, 0.1, 0.05, BRASS, 0.02); k.tube([[-0.56, 0.78, 0.02], [-0.54, 0.88, 0.02], [-0.3, 0.88, 0.02], [-0.28, 0.78, 0.02]], 0.028, mul(WOOD, 0.5), 8);
      k.box(0.52, 0.38, 0.05, 0.72, 0.36, 0.8, TEAL, 0.06); k.box(0.52, 0.5, 0.46, 0.2, 0.07, 0.04, CREAM, 0.015);
      k.at(M.chain(M.trans(0.52, 0.74, 0.02), M.rotX(Math.PI / 2)), q => { q.lathe(0, 0, [[0, -0.5], [0.16, -0.5, CREAM], [0.2, -0.46], [0.2, 0.46], [0.16, 0.5, CREAM], [0, 0.5]], ORANGE, 18); for (const y of [-0.24, 0.24]) q.lathe(0, 0, [[0.205, y - 0.04], [0.215, y], [0.205, y + 0.04]], DARK, 18); });
      for (const [x, y] of [[-0.6, 0.93], [-0.42, 0.95], [-0.51, 1.06]]) k.at(M.chain(M.trans(x + 0.1, y - 0.03, -0.18), M.rotX(Math.PI / 2)), q => q.lathe(0, 0, [[0, -0.34], [0.085, -0.34, WOODL], [0.085, 0.34, mul(WOOD, 0.7)], [0, 0.34, WOODL]], WOODL, 9));
    },
    // 牛栏杠：粗钢管护杠，两盏亮着的雾灯
    bullbar(k) {
      const U = (w, h, z) => [[-w, 0.06, z - 0.1], [-w, h - 0.22, z]].concat(arc(6, t => [-w + 0.22 * (1 - Math.cos(t * Math.PI / 2)), h - 0.22 + 0.22 * Math.sin(t * Math.PI / 2), z]), arc(6, t => [w - 0.22 + 0.22 * Math.sin(t * Math.PI / 2), h - 0.22 + 0.22 * Math.cos(t * Math.PI / 2), z]), [[w, 0.06, z - 0.1]]);
      k.tube(U(1.02, 1.12, 0), 0.075, STEEL, 12); k.tube(U(0.5, 1.4, 0.05), 0.065, STEEL, 12); k.tube([[-1.02, 0.42, 0], [1.02, 0.42, 0]], 0.07, STEEL, 12); k.box(0, 0.2, 0.02, 1.5, 0.22, 0.09, DARK, 0.04); for (let i = -3; i <= 3; i++) k.box(i * 0.2, 0.2, 0.07, 0.09, 0.12, 0.02, mul(DARK, 0.6), 0.01);
      for (const s of [-1, 1]) k.at(M.chain(M.trans(s * 0.56, 0.72, 0.12), M.rotX(Math.PI / 2)), q => { q.lathe(0, 0, [[0, -0.12], [0.16, -0.12], [0.25, 0.04], [0.25, 0.12, BRASS], [0.21, 0.13]], DARK, 20); q.lathe(0, 0, [[0.21, 0.12], [0.13, 0.17], [0, 0.18]], hex('#ffe6a0'), 20, 1); });
    },
    // 车顶探照灯：一根横杆架三盏圆灯，亮着
    search(k) {
      for (const s of [-1, 1]) { k.box(s * 0.78, 0.06, 0, 0.34, 0.1, 0.42, DARK, 0.03); k.tube([[s * 0.78, 0.08, 0], [s * 0.78, 0.46, 0]], 0.06, STEEL, 10); } k.tube([[-1.02, 0.46, 0], [1.02, 0.46, 0]], 0.075, STEEL, 12);
      for (const x of [-0.68, 0, 0.68]) { k.box(x, 0.56, 0, 0.12, 0.2, 0.12, DARK, 0.02); k.at(M.chain(M.trans(x, 0.92, 0.02), M.rotX(Math.PI / 2)), q => { q.lathe(0, 0, [[0, -0.26], [0.17, -0.24], [0.32, 0.02], [0.32, 0.14, BRASS], [0.27, 0.16]], DARK, 22); q.lathe(0, 0, [[0.27, 0.14], [0.16, 0.2], [0, 0.22]], hex('#f1f6ff'), 22, 1); }); }
    },
    // 下一版的货：封着胶带的纸箱，贴着问号
    soon(k) {
      const C = hex('#c99b62'); k.box(0, 0.62, 0, 1.3, 1.2, 1.1, C, 0.03); k.box(0, 1.225, 0, 1.31, 0.02, 0.2, CREAM, 0.004); for (const s of [-1, 1]) k.box(0, 1.08, s * 0.553, 0.2, 0.3, 0.012, CREAM, 0.004);
      const z = 0.575, q = arc(10, t => { const a = Math.PI * (1.02 - t * 1.45); return [Math.cos(a) * 0.17, 0.72 + Math.sin(a) * 0.17, z]; }).concat([[0, 0.5, z], [0, 0.42, z]]); k.tube(q, 0.045, hex('#7a4b22'), 8); k.ball(0, 0.28, z, 0.055, hex('#7a4b22')); k.at(M.rotY(Math.PI), r => { r.tube(q, 0.045, hex('#7a4b22'), 8); r.ball(0, 0.28, z, 0.055, hex('#7a4b22')); });
    },
    // 油漆刷：挂在钉子上，刷毛朝下，蘸满这一色，边上挂着一滴
    brush(k, col) {
      const c = hex(col), F = M.scale(1, 1, 0.52);
      k.at(F, q => q.lathe(0, 0, [[0.05, 2.86], [0.13, 2.8], [0.15, 2.62], [0.11, 2.3], [0.1, 1.9], [0.16, 1.62], [0.24, 1.5]], WOODL, 16)); k.at(M.chain(M.trans(0, 2.66, 0), M.rotX(Math.PI / 2)), q => q.lathe(0, 0, [[0, -0.083], [0.055, -0.083], [0.055, 0.083], [0, 0.083]], DARK, 12));
      k.box(0, 1.52, 0, 0.5, 0.1, 0.24, mul(WOOD, 0.8), 0.04); k.box(0, 1.28, 0, 0.98, 0.44, 0.3, STEEL, 0.04); for (const y of [1.14, 1.42]) k.box(0, y, 0, 1.0, 0.045, 0.32, mul(STEEL, 0.78), 0.012); for (const x of [-0.34, 0.34]) k.ball(x, 1.28, 0.15, 0.03, BRASS);
      k.box(0, 0.98, 0, 0.92, 0.2, 0.25, hex('#e9d3a4'), 0.02);
      const J = [0.02, -0.05, 0.03, -0.02, -0.07, 0.01, -0.03, 0.04]; for (let i = 0; i < 8; i++) { const x = -0.41 + i * 0.117, b = 0.3 + J[i] + Math.abs(i - 3.5) * 0.022, h = 0.95 - b; k.box(x, b + h / 2, 0, 0.124, h, 0.25 - (i % 2) * 0.025, mul(c, i % 2 ? 0.93 : 1.03).map(v => Math.min(1, v)), 0.035); }
      k.box(0, 0.86, 0, 0.95, 0.12, 0.28, mul(c, 1.06).map(v => Math.min(1, v)), 0.05); k.ball(0.24, 0.2, 0.02, 0.07, c, 0, 1.5); k.ball(-0.12, 0.76, 0.13, 0.06, c, 0, 1.8); k.ball(0.3, 0.72, 0.13, 0.05, c, 0, 2);
    }
  };
  const VIEW = { awning: { yaw: -0.45, pitch: 0.2 }, solar: { yaw: -0.4 }, rack: { yaw: -0.45, pitch: 0.34 }, bullbar: { yaw: -0.38 }, search: { yaw: -0.38, pitch: 0.12 }, susp: { yaw: -0.3 }, brush: { yaw: -0.3, pitch: 0.04 }, water: { yaw: -0.3 }, soon: { yaw: -0.5, pitch: 0.3 } };

  /* ---------- 渲染：正交投影 + 深度缓冲，一盏暖顶灯、一点冷补光、一点高光 ---------- */
  const mesh = {}, still = {};
  function get(id) {
    if (mesh[id]) return mesh[id]; const [name, col] = id.split(':'), k = new Kit(); MODELS[name](k, col); const d = new Float32Array(k.d); let y0 = 1e9, y1 = -1e9, r = 0;
    for (let i = 0; i < d.length; i += 10) { y0 = Math.min(y0, d[i + 1]); y1 = Math.max(y1, d[i + 1]); r = Math.max(r, Math.hypot(d[i], d[i + 2])); }
    return (mesh[id] = { d, y0, y1, r, v: Object.assign({ yaw: -0.5, pitch: 0.24 }, VIEW[name]) });
  }
  const KEY = [0.78, 0.72, 0.6], FIL = [0.1, 0.14, 0.2];
  let zb = new Float32Array(0), P = new Float32Array(0);
  function render(id, w, h, yaw, img) {
    const g = get(id), d = g.d, n = d.length / 10, cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(g.v.pitch), sp = Math.sin(g.v.pitch), H = (g.y1 - g.y0) * cp + 2 * g.r * sp, s = Math.min(w * 0.94 / (2 * g.r), h * 0.95 / H), ox = w / 2, oy = h * 0.975 - g.r * sp * s, px = img.data;
    if (zb.length < w * h) zb = new Float32Array(w * h); zb.fill(-1e9); px.fill(0); if (P.length < n * 7) P = new Float32Array(n * 7);
    for (let i = 0; i < n; i++) {
      const a = i * 10, x = d[a] * cy + d[a + 2] * sy, z = -d[a] * sy + d[a + 2] * cy, y = d[a + 1] - g.y0, nx = d[a + 3] * cy + d[a + 5] * sy, nz0 = -d[a + 3] * sy + d[a + 5] * cy; let ny = d[a + 4] * cp - nz0 * sp, nz = d[a + 4] * sp + nz0 * cp, ax = nx;
      if (nz < 0) { ax = -ax; ny = -ny; nz = -nz; }
      const key = Math.max(0, -0.42 * ax + 0.7 * ny + 0.58 * nz), fill = Math.max(0, 0.8 * ax + 0.1 * ny + 0.55 * nz), spec = Math.pow(Math.max(0, -0.24 * ax + 0.4 * ny + 0.885 * nz), 26) * 0.26, ao = 0.8 + 0.2 * Math.min(1, y / 0.5), e = d[a + 9], o = i * 7;
      P[o] = ox + x * s; P[o + 1] = oy - (y * cp - z * sp) * s; P[o + 2] = y * sp + z * cp;
      for (let k = 0; k < 3; k++) { const L = (0.46 + key * KEY[k] + fill * FIL[k]) * ao; P[o + 3 + k] = 255 * (e ? d[a + 6 + k] * 1.08 : d[a + 6 + k] * L + spec); }
    }
    for (let t = 0; t < n; t += 3) {
      const a = t * 7, b = a + 7, c = a + 14, x0 = P[a], y0 = P[a + 1], x1 = P[b], y1 = P[b + 1], x2 = P[c], y2 = P[c + 1], ar = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0); if (Math.abs(ar) < 1e-6) continue;
      const X0 = Math.max(0, Math.floor(Math.min(x0, x1, x2))), X1 = Math.min(w - 1, Math.ceil(Math.max(x0, x1, x2))), Y0 = Math.max(0, Math.floor(Math.min(y0, y1, y2))), Y1 = Math.min(h - 1, Math.ceil(Math.max(y0, y1, y2))), q = 1 / ar;
      const za = P[a + 2], zb2 = P[b + 2], zc = P[c + 2], du = -(y2 - y1) * q, dv = -(y0 - y2) * q, dr = -du - dv;
      for (let y = Y0; y <= Y1; y++) { const fy = y + 0.5;
        // 先算出这一行落在三角形里的一段（两头各放宽一格），不用把整个外框都试一遍
        const u0 = ((x2 - x1) * (fy - y1) + (y2 - y1) * x1) * q, v0 = ((x0 - x2) * (fy - y2) + (y0 - y2) * x2) * q, r0 = 1 - u0 - v0; let lo = X0, hi = X1, k;
        if (du > 1e-9) { k = -u0 / du - 1.6; if (k > lo) lo = Math.floor(k); } else if (du < -1e-9) { k = -u0 / du + 1.6; if (k < hi) hi = Math.ceil(k); }
        if (dv > 1e-9) { k = -v0 / dv - 1.6; if (k > lo) lo = Math.floor(k); } else if (dv < -1e-9) { k = -v0 / dv + 1.6; if (k < hi) hi = Math.ceil(k); }
        if (dr > 1e-9) { k = -r0 / dr - 1.6; if (k > lo) lo = Math.floor(k); } else if (dr < -1e-9) { k = -r0 / dr + 1.6; if (k < hi) hi = Math.ceil(k); }
        if (lo < X0) lo = X0; if (hi > X1) hi = X1;
        for (let x = lo; x <= hi; x++) {
        const fx = x + 0.5, u = ((x2 - x1) * (fy - y1) - (y2 - y1) * (fx - x1)) * q, v = ((x0 - x2) * (fy - y2) - (y0 - y2) * (fx - x2)) * q, r = 1 - u - v; if (u < -1e-4 || v < -1e-4 || r < -1e-4) continue;
        const z = u * za + v * zb2 + r * zc, i = y * w + x; if (z <= zb[i]) continue; zb[i] = z; const o = i * 4; px[o] = u * P[a + 3] + v * P[b + 3] + r * P[c + 3]; px[o + 1] = u * P[a + 4] + v * P[b + 4] + r * P[c + 4]; px[o + 2] = u * P[a + 5] + v * P[b + 5] + r * P[c + 5]; px[o + 3] = 255;
      } }
    }
  }
  let buf = null, bx = null, bi = null;
  // 按画布的两倍画，再缩回去，边缘就不带锯齿
  function paint(cv, id, yaw) {
    const w = cv.width * 2, h = cv.height * 2; if (!buf) { buf = document.createElement('canvas'); bx = buf.getContext('2d'); } if (buf.width !== w || buf.height !== h || !bi) { buf.width = w; buf.height = h; bi = bx.createImageData(w, h); }
    render(id, w, h, yaw, bi); bx.putImageData(bi, 0, 0); const x = cv.getContext('2d'); x.clearRect(0, 0, cv.width, cv.height); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(buf, 0, 0, cv.width, cv.height);
  }

  /* ---------- 声音：每件东西碰一下是什么响就是什么响。音量都很轻 ---------- */
  let lastK = '', lastT = 0;
  function sound(name) {
    const A = G.A, c = A && A.ctx, now = Date.now(); if (!c || c.state !== 'running' || G.S.mute || (name === lastK && now - lastT < 700) || now - lastT < 70) return false; lastK = name; lastT = now;
    const out = A.master, hush = (o) => A.hush(Object.assign({ out }, o)), T = (f, d, ty, v, w, s) => A.tone(f, d, ty, v, w, s);
    try {
      switch (name) {
        case 'fuel': T(196, 0.16, 'triangle', 0.09, 0, 150); hush({ dur: 0.22, f: 420, f1: 260, q: 1.2, vol: 0.09, when: 0.07, att: 0.04 }); T(392, 0.12, 'sine', 0.025, 0.02); break;   // 铁皮闷响 + 晃油
        case 'water': [620, 880, 740].forEach((f, i) => T(f, 0.1, 'sine', 0.05, i * 0.085, f * 1.7)); break;                                                                       // 咕嘟三声
        case 'awning': [0, 0.1].forEach((w, i) => hush({ dur: 0.13, f: 1500 - i * 500, f1: 500, q: 0.7, vol: 0.09, when: w, att: 0.02 })); break;                                  // 篷布抖两下
        case 'susp': T(150, 0.36, 'triangle', 0.1, 0, 460); T(460, 0.2, 'triangle', 0.035, 0.14, 300); break;                                                                      // 弹簧
        case 'snorkel': hush({ dur: 0.34, f: 380, f1: 1500, q: 2.4, vol: 0.09, att: 0.1 }); [300, 380].forEach((f, i) => T(f, 0.08, 'sine', 0.04, 0.26 + i * 0.08, f * 1.5)); break; // 吸一口气
        case 'solar': [1047, 1319, 1568].forEach((f, i) => T(f, 0.24, 'sine', 0.03, i * 0.06)); break;                                                                             // 一闪
        case 'rack': [0, 0.09].forEach((w, i) => { T(240 - i * 50, 0.09, 'triangle', 0.1, w, 120); hush({ dur: 0.05, f: 900, q: 0.8, vol: 0.05, when: w }); }); break;              // 木箱磕两下
        case 'bullbar': [880, 1427, 2093].forEach((f, i) => T(f, 0.4 - i * 0.08, 'sine', 0.035 - i * 0.008)); hush({ dur: 0.04, f: 3000, q: 0.8, vol: 0.05 }); break;               // 钢管叮一声
        case 'search': T(120, 0.3, 'sine', 0.05, 0.05, 240); hush({ dur: 0.03, f: 2400, q: 1, vol: 0.08 }); break;                                                                 // 咔哒，嗡一下亮起
        case 'soon': [0, 0.08, 0.16].forEach(w => hush({ dur: 0.06, f: 520, q: 1, vol: 0.08, when: w })); break;                                                                  // 摇摇纸箱
        case 'brush': hush({ dur: 0.2, f: 1900, f1: 900, q: 0.8, vol: 0.05, att: 0.05 }); hush({ dur: 0.18, f: 1100, f1: 2100, q: 0.8, vol: 0.04, when: 0.17, att: 0.05 }); break;   // 唰唰两笔
      }
    } catch (e) { return false; } return true;
  }

  const calm = () => { try { return matchMedia('(prefers-reduced-motion:reduce)').matches; } catch (e) { return false; } };
  const live = new Map(); let raf = 0, lt = 0;
  function loop(t) {
    raf = 0; const dt = Math.min(0.05, (t - lt) / 1000 || 0.016); lt = t;
    for (const [cv, s] of live) {
      if (!cv.isConnected) { live.delete(cv); continue; }
      s.t += dt; const base = get(s.id).v.yaw, sway = s.name === 'brush' || s.name === 'soon';
      if (sway) { s.k += ((s.on ? 1 : 0) - s.k) * Math.min(1, dt * 7); s.a = Math.sin(s.t * (s.name === 'soon' ? 17 : 7)) * (s.name === 'soon' ? 0.12 : 0.6) * s.k; }
      else if (s.on) { s.w += (2.3 - s.w) * Math.min(1, dt * 6); s.a += s.w * dt; } else { s.w = 0; s.a = Math.atan2(Math.sin(s.a), Math.cos(s.a)) * Math.exp(-7 * dt); }   // 松开后慢慢转回正面
      if (!s.on && Math.abs(s.a) < 0.012 && (!sway || s.k < 0.02)) { live.delete(cv); rest(cv, s.id); continue; }
      paint(cv, s.id, base + s.a);
    }
    if (live.size) raf = requestAnimationFrame(loop);
  }
  function rest(cv, id) { const key = id + '@' + cv.width; if (!still[key]) { const c = still[key] = document.createElement('canvas'); c.width = cv.width; c.height = cv.height; paint(c, id, get(id).v.yaw); } const x = cv.getContext('2d'); x.clearRect(0, 0, cv.width, cv.height); x.drawImage(still[key], 0, 0); }
  function hover(cv, id, on) {
    if (calm()) return; let s = live.get(cv); if (!s) { if (!on) return; live.set(cv, s = { id, name: id.split(':')[0], a: 0, w: 0, t: 0, k: 0 }); } s.on = on; if (!raf) { lt = performance.now(); raf = requestAnimationFrame(loop); }
  }

  // 第一次打开：一帧最多画 12 毫秒，一件件摆上货架，不卡住界面；之后都用缓存
  let queue = [], qf = 0;
  function stock() { qf = 0; const t = performance.now(); while (queue.length && performance.now() - t < 12) { const [cv, id] = queue.shift(); if (!cv.isConnected) continue; rest(cv, id); cv.classList.add('in'); } if (queue.length) qf = requestAnimationFrame(stock); }

  G.Shelf = {
    MODELS, get, paint, sound, live,
    // w、h：画布像素；页面上按 CSS 显示成一半大小，高清屏不糊
    tag(id, w, h) { return '<canvas class="m3" data-m="' + id + '" width="' + w + '" height="' + h + '" aria-hidden="true"></canvas>'; },
    brush(p, on) { return '<span class="brushy" aria-hidden="true"><svg class="stroke" viewBox="0 0 80 30"><path d="M8 11C20 4 32 7 42 9s20 0 28-3M11 19c12-5 26-1 36 0s16-1 22-3" fill="none" stroke="' + p.c + '" stroke-width="10" stroke-linecap="round" pathLength="100"/></svg>' + this.tag('brush:' + p.c, 104, 168) + '</span>'; },
    mount(root) {
      if (!root || !root.querySelectorAll) return; const born = Date.now();
      root.querySelectorAll('canvas.m3').forEach(cv => {
        const id = cv.dataset.m, box = cv.closest('.item,button') || cv; if (still[id + '@' + cv.width]) rest(cv, id); else { queue.push([cv, id]); if (!qf) qf = requestAnimationFrame(stock); }
        const go = (e) => { hover(cv, id, true); if (Date.now() - born > 160) sound(id.split(':')[0]); if (e && e.pointerType === 'touch') { clearTimeout(cv._t); cv._t = setTimeout(() => hover(cv, id, false), 1500); } }, off = () => hover(cv, id, false);
        box.addEventListener('pointerenter', go); box.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'touch') off(); }); box.addEventListener('focusin', () => { if (box.matches(':focus-visible') || box.querySelector(':focus-visible')) go(); }); box.addEventListener('focusout', off); if (box.matches(':hover')) hover(cv, id, true);   // 面板重画时鼠标正停在上面：接着转
      });
    }
  };
})();
