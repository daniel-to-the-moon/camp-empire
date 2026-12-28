/* Vanilo · 不同路况（#204）：盘山公路、临崖公路、林荫道、沙湾
   地形和路网在 world.js（云岭、沙丘、削路基、W.roadKind / W.surface）；这里只摆东西：路面缎带、护栏、路牌、回头弯的诱导标、行道树、山上的松树和石头、垭口和沙湾两枚印章。
   W.build 最后才调这里，前面所有摆放用的随机数一个不动。 */
'use strict';
(function () {
  const M = G.M, hex = G.hex, smooth = G.smooth;

  G.Roads = {
    avenue: [],   // 林荫道的行道树（W.TREES 里的同一批对象），开过去时从这里落叶
    chevrons: [],   // 回头弯外侧的诱导标（v0.13.3）：位置和箭头朝向，测试用
    build(g, H) {
      const W = G.W, C = H.C, hw = W.ROADHW, rr = H.rr, rng = H.rng;
      const R = W.roads, MR = R[W.NR1], CR = R[W.NR1 + 1], SR = R[W.NR1 + 2];
      const norm = (r, i) => { const a = r[Math.max(0, i - 1)], b = r[Math.min(r.length - 1, i + 1)], tx = b[0] - a[0], tz = b[1] - a[1], l = Math.hypot(tx, tz) || 1; return [-tz / l, tx / l]; };
      const tang = (r, i) => { const n = norm(r, i); return [n[1], -n[0]]; };
      const P = (p, n, s, off) => { const x = p[0] + n[0] * s, z = p[1] + n[1] * s; return [x, W.h(x, z) + off, z]; };
      const ribbon = (r, cuts, col, off) => {
        for (let i = 0; i < r.length - 1; i++) {
          const a = r[i], b = r[i + 1], na = norm(r, i), nb = norm(r, i + 1);
          for (let k = 0; k < cuts.length - 1; k++) { const c = col(i, k); if (c) g.quad(P(a, na, cuts[k], off), P(a, na, cuts[k + 1], off), P(b, nb, cuts[k + 1], off), P(b, nb, cuts[k], off), c, -0.02); }
        }
      };

      /* —— 路面 —— */
      // 盘山：灰沥青，两侧白边线，中间黄色虚线
      ribbon(MR, [-hw, -hw + 0.3, -hw + 0.45, -0.07, 0.07, hw - 0.45, hw - 0.3, hw], (i, k) => [C.asphE, C.lineW, C.asph, i % 4 < 2 ? C.lineY : C.asph, C.asph, C.lineW, C.asphE][k], 0.09);
      // 临崖：碎石，两道车辙颜色深一点
      ribbon(CR, [-hw, -1.3, -0.65, 0.65, 1.3, hw], (i, k) => [C.gravel, C.gravelR, C.gravel, C.gravelR, C.gravel][k], 0.08);
      // 沙地：只画两道车辙，中间露沙
      ribbon(SR, [-1.3, -0.62, 0.62, 1.3], (i, k) => k === 1 ? null : C.rut, 0.04);

      /* —— 护栏：路外侧 3.6 m 处比路面低 1.1 m 以上就装（回头弯外侧、之字下坡侧、临崖侧）。每个采样点一个碰撞圆，车钻不过去 —— */
      const rail = (r, skip0, skip1) => {
        const last = [null, null];
        for (let i = skip0; i < r.length - skip1; i++) {
          const p = r[i], n = norm(r, i), y = W.h(p[0], p[1]);
          for (const sd of [1, -1]) {
            const k = sd > 0 ? 0 : 1, drop = y - W.h(p[0] + n[0] * sd * (hw + 3.6), p[1] + n[1] * sd * (hw + 3.6));
            if (drop < 1.1) { last[k] = null; continue; }
            const x = p[0] + n[0] * sd * (hw + 0.45), z = p[1] + n[1] * sd * (hw + 0.45), yy = W.h(x, z);
            W.addCircle(x, z, 0.28);
            if (i % 2) continue;
            g.box(x, yy + 0.4, z, 0.13, 0.8, 0.13, C.lineW); g.box(x, yy + 0.66, z, 0.14, 0.12, 0.14, C.red);
            if (last[k]) { const q = last[k]; g.m = M.seg([q[0], q[1] + 0.58, q[2]], [x, yy + 0.58, z], 0.06, 0.24); g.box(0, 0, 0, 1, 1, 1, C.stone); g.m = null; }
            last[k] = [x, yy, z];
          }
        }
      };
      rail(MR, 7, 2); rail(CR, 2, 6);

      /* —— 路牌：朝着开过来的车 —— */
      const sign = (r, i, sd, icon) => {
        const p = r[i], n = norm(r, i), t = tang(r, i), x = p[0] + n[0] * sd * (hw + 1.2), z = p[1] + n[1] * sd * (hw + 1.2);
        H.at(x, z, Math.atan2(-t[0], -t[1])); H.post(0, 0, 0, 1.95, C.stone, 0.1);
        g.box(0, 2.25, 0, 0.92, 0.92, 0.06, C.yellow, { m: M.rotZ(Math.PI / 4) }); g.box(0, 2.25, -0.01, 1.04, 1.04, 0.05, C.dark, { m: M.rotZ(Math.PI / 4) });
        icon(); H.end(); W.addCircle(x, z, 0.22);
      };
      const D = C.dark;
      // 连续弯路：之字三笔
      sign(MR, 6, 1, () => { g.box(-0.12, 2.48, 0.04, 0.34, 0.07, 0.03, D, { m: M.rotZ(0.5) }); g.box(0.02, 2.27, 0.04, 0.34, 0.07, 0.03, D, { m: M.rotZ(-0.5) }); g.box(-0.08, 2.05, 0.04, 0.34, 0.07, 0.03, D, { m: M.rotZ(0.5) }); });
      // 临崖：左边是崖，一道竖线 + 一道横线（崖的剖面）
      sign(CR, 5, -1, () => { g.box(0.05, 2.2, 0.04, 0.07, 0.5, 0.03, D); g.box(-0.13, 2.43, 0.04, 0.36, 0.07, 0.03, D); g.box(0.2, 1.98, 0.04, 0.3, 0.07, 0.03, D); });
      // 沙地：三道波纹
      sign(SR, 6, 1, () => { for (let k = 0; k < 3; k++) g.box(0, 2.08 + k * 0.17, 0.04, 0.44, 0.06, 0.03, D, { m: M.rotZ(k % 2 ? 0.15 : -0.15) }); });

      /* —— 回头弯外侧的线形诱导标（v0.13.3，「开车反应不过来」）：黄底黑箭头，朝着开过来的车、指向弯里，上山下山各两块，老远就看得出前面要拐。
         立在护栏外沿；碰撞圆和路牌一样大，比护栏的圆靠外，车先碰到的还是护栏 —— */
      const chevron = (r, i, sd, back) => {   // back：给反方向（采样序号递减）来的车看
        const p = r[i], n = norm(r, i), x = p[0] + n[0] * sd * (hw + 0.75), z = p[1] + n[1] * sd * (hw + 0.75), q = r[Math.max(0, Math.min(r.length - 1, i + (back ? 9 : -9)))], dir = back ? sd : -sd;
        g.m = M.chain(M.trans(x, Math.max(W.h(p[0], p[1]), W.h(x, z)), z), M.rotY(Math.atan2(q[0] - x, q[1] - z)));   // 靠山一侧地面比路面高，牌子立在土坎上
        g.box(0, 0.35, 0, 0.1, 2.3, 0.1, C.stone); g.box(0, 1.62, 0, 1.3, 0.62, 0.06, C.yellow); g.box(0, 1.62, -0.01, 1.42, 0.74, 0.05, D);
        for (const cx of [-0.3, 0.2]) for (const s of [1, -1]) g.box(cx, 1.62 + s * 0.125, 0.04, 0.38, 0.09, 0.03, D, { m: M.rotZ(-s * dir * 0.72) });   // 两个 ">"：上一笔往下斜、下一笔往上斜，尖朝 dir
        g.m = null; W.addCircle(x, z, 0.22); this.chevrons.push({ x, z, dir });
      };
      for (const c of W.BENDS) {
        const idx = []; MR.forEach((p, i) => { if (Math.abs(Math.hypot(p[0] - c[0], p[1] - c[1]) - c[2]) < 0.5) idx.push(i); });
        const at = (f) => idx[Math.round((idx.length - 1) * f)], i0 = at(0.5), n0 = norm(MR, i0), sd = n0[0] * (MR[i0][0] - c[0]) + n0[1] * (MR[i0][1] - c[1]) > 0 ? 1 : -1;
        chevron(MR, at(0.2), sd, false); chevron(MR, at(0.42), sd, false); chevron(MR, at(0.58), sd, true); chevron(MR, at(0.8), sd, true);
      }

      /* —— 林荫道：东线 x 6–41，两排行道树，树冠往路中间探，阴影落在路面 —— */
      const av = R[1], leafs = [C.leafs[0], C.leafs[2], C.leafs[1]];
      for (let i = 2; i < av.length; i += 4) {
        const p = av[i]; if (p[0] < 6 || p[0] > 41) continue;
        const n = norm(av, i);
        for (const sd of [1, -1]) {
          const x = p[0] + n[0] * sd * (hw + 1.7), z = p[1] + n[1] * sd * (hw + 1.7), s = rr(1.02, 1.16), y = W.h(x, z), v0 = g.d.length, lx = -n[0] * sd, lz = -n[1] * sd;
          const col = H.jc(leafs[(i / 4 | 0) % 3], 0.05);
          g.m = M.trans(x, y, z);
          g.cyl(0, 1.8 * s, 0, 0.25 * s, 0.17 * s, 3.6 * s, 6, C.trunk);
          g.m = M.chain(M.trans(x, y, z), M.seg([0, 3.2 * s, 0], [lx * 1.0 * s, 4.3 * s, lz * 1.0 * s], 0.13 * s, 0.13 * s)); g.box(0, 0, 0, 1, 1, 1, C.trunk); g.m = M.trans(x, y, z);   // 枝干：段矩阵要叠在树的位置上
          const blob = (bx, by, bz, w, h, c) => { const m = M.rotY(rr(0, 1.5)); g.box(bx, by - h * 0.3, bz, w, h * 0.4, w, G.mul3(c, 0.9), { bx: 0.62, bz: 0.62, m }); g.box(bx, by + h * 0.2, bz, w, h * 0.6, w, c, { tx: 0.5, tz: 0.5, m }); };
          blob(lx * 1.1 * s, 5.0 * s, lz * 1.1 * s, 3.4 * s, 2.2 * s, col);
          blob(lx * 0.2 * s, 5.5 * s, lz * 0.2 * s, 2.6 * s, 1.9 * s, G.mul3(col, 1.05));
          blob(lx * 1.9 * s, 4.7 * s, lz * 1.9 * s, 2.0 * s, 1.5 * s, G.mul3(col, 0.95));
          g.m = null;
          H.tagTree(x, z, v0, 6.2 * s, 2.0 * s, col, false); this.avenue.push(W.TREES[W.TREES.length - 1]); W.addCircle(x, z, 0.42);
        }
      }

      /* —— 云岭：松树长在坡上，崖面和陡坎上散些石头；路两边、垭口留空 —— */
      const PASS = { x: MR[MR.length - 1][0], z: MR[MR.length - 1][1] };
      let n = 0;
      for (let k = 0; k < 1400 && n < 95; k++) {
        const x = rr(-78, 62), z = rr(-108, -57);
        if (!W.inMtn(x, z) || W.newRoadDist(x, z) < 5.6 || W.roadDist(x, z) < 5.6 || W.normal(x, z)[1] < 0.55 || Math.hypot(x - PASS.x, z - PASS.z) < 9 || Math.hypot(x - W.HILL.x, z - W.HILL.z) < 11) continue;
        H.pine(x, z, rr(0.8, 1.35)); W.addCircle(x, z, 0.55); n++;
      }
      for (let k = 0; k < 900; k++) {
        const x = rr(-78, 62), z = rr(-108, -57), ny = W.normal(x, z)[1];
        if (!W.inMtn(x, z) || ny > 0.8 || W.newRoadDist(x, z) < 4.2) continue;
        const rs = rr(0.9, 1.8) * (ny < 0.5 ? 1.3 : 1); H.rock(x, z, rs); W.addCircle(x, z, 0.6 * rs);
      }

      /* —— 垭口观景点：路的南侧（靠山）一座印章亭、一条长椅、一架投币望远镜，都朝北看山谷 —— */
      { const i = MR.length - 3, p = MR[i], nn = norm(MR, i), y0 = W.h(p[0], p[1]), up = W.h(p[0] + nn[0] * 6, p[1] + nn[1] * 6) > y0 ? 1 : -1;
        const sx = p[0] + nn[0] * up * 3.3, sz = p[1] + nn[1] * up * 3.3;
        H.addStamp('pass', tt('云岭垭口', 'Cloud Ridge Pass'), sx, sz, 0.2, tt('盘山路一圈一圈绕上来，整个山谷摊在脚下。下山走临崖那条，慢一点。', 'The road coils up, bend after bend, and the whole valley lies at your feet. Take the cliff road down, and take it slow.'));
        const q = MR[i - 5], qn = norm(MR, i - 5), bx = q[0] + qn[0] * up * 3.2, bz = q[1] + qn[1] * up * 3.2;
        H.bench(bx, bz, 0);
        const tq = MR[i - 9], tn = norm(MR, i - 9), tx = tq[0] + tn[0] * up * 3.3, tz = tq[1] + tn[1] * up * 3.3;
        H.at(tx, tz, 0); H.post(0, 0, 0, 1.1, C.stone, 0.12); g.box(0, 1.25, 0.05, 0.28, 0.24, 0.55, C.tealD, { m: M.rotX(-0.25) }); g.box(0, 1.3, 0.38, 0.2, 0.2, 0.08, C.dark); g.box(0, 1.06, -0.12, 0.2, 0.12, 0.16, C.yellow); H.end(); W.addCircle(tx, tz, 0.25);
      }

      /* —— 沙湾：干草丛、几根漂流木、一座印章亭 —— */
      const dry = hex('#cdb878'), dry2 = hex('#b9a565');
      for (let k = 0; k < 220; k++) {
        const a = rr(0, 6.283), r = Math.sqrt(rr(0, 1)), x = W.DUNE.x + Math.cos(a) * r * W.DUNE.rx * 1.05, z = W.DUNE.z + Math.sin(a) * r * W.DUNE.rz * 1.05;
        if (W.newRoadDist(x, z) < 2.6) continue;
        const c = rng() < 0.5 ? dry : dry2, y = W.h(x, z);
        g.box(x, y + 0.2, z, 0.3, 0.42, 0.3, c, { tx: 0.2, tz: 0.2 }); if (rng() < 0.5) g.box(x + 0.25, y + 0.14, z + 0.1, 0.2, 0.3, 0.2, c, { tx: 0.2, tz: 0.2 });
      }
      for (let k = 0; k < 7; k++) {
        const x = W.DUNE.x + rr(-18, 18), z = W.DUNE.z + rr(-12, 12); if (W.newRoadDist(x, z) < 4 || !W.inDunes(x, z)) continue;
        H.at(x, z, rr(0, 3.1), 0.08); g.cyl(0, 0.12, 0, 0.16, 0.12, rr(1.6, 2.6), 6, hex('#c9b69a'), { axis: 'x', cap: hex('#e0d2bb') }); H.end(); W.addCircle(x, z, 0.4);
      }
      { let bi = 0, bd = 1e9; SR.forEach((p, i) => { const d = Math.hypot(p[0] + 92, p[1] - 92); if (d < bd) { bd = d; bi = i; } });
        const p = SR[bi], nn = norm(SR, bi), out = Math.hypot(p[0] + nn[0] * 3 - W.DUNE.x, p[1] + nn[1] * 3 - W.DUNE.z) > Math.hypot(p[0] - W.DUNE.x, p[1] - W.DUNE.z) ? 1 : -1;
        H.addStamp('dunes', tt('沙湾', 'Sand Cove'), p[0] + nn[0] * out * 3.4, p[1] + nn[1] * out * 3.4, 1.2, tt('车轮陷进沙里一点点。风把车辙抹平，像没人来过。', 'The wheels sink into the sand a little. The wind smooths the tracks away, as if no one had come.'));
      }
    }
  };
})();
