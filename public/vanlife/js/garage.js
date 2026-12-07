/* Vanilo · 山口修车厂与道路救援（#191）
   车走不动（油见底）就只能叫道路救援：修车厂的拖车顺着公路开过来，把车挂上平板，淡出淡入后车已经在修车厂院子里。
   修车厂在地图最西边、靠山脚：一栋大车间，营业时间 8:00–18:00，老秦师傅早上把卷闸门拉上去就开张，晚上拉下来打烊。
   车间里两台举升机架着别的车手的车，四面墙是排得整整齐齐的工具挂板、轮胎架和配件货架。
   坐标：本地 x 横跨车间宽度（±9），本地 z 是进深（−7 后墙 … +7 正面卷闸门），本地 +z 朝外对着公路。 */
'use strict';
(function () {
  const M = G.M, clamp = G.clamp, lerp = G.lerp, hex = G.hex, smooth = G.smooth;
  const HW = 9, HD = 7, WALL = 6, DOOR_W = 4.5, DOOR_H = 4.2, LIFT = 1.6, BAYS = [-4.4, 4.4];
  const OPEN = 8, CLOSE = 18, ROLL = 0.25;   // 营业时间；卷闸门拉上 / 放下用 0.25 游戏小时（约 5 秒）
  const YARD = { lx: 0, lz: 11.5 }, TRUCK_HOME = { lx: -12.2, lz: 11.5 };
  // 架子上别的车手的车：车型、车漆、在修什么
  const LIFTED = [
    { variant: 2, paint: 'butter', who: ttb('山猫', 'Lynx'), job: ttb('换减震', 'new shock absorbers') },
    { variant: 1, paint: 'teal', who: ttb('七月', 'July'), job: ttb('补胎、换刹车片', 'a tyre patch and brake pads') }
  ];
  const pk = (s) => G.pk(s);

  const Gar = G.Gar = {
    tow: null, fade: 0, mech: { yaw: 0 }, chatDay: -1,
    /* —— 坐标 —— */
    W() { return G.W.GAR; },
    toWorld(lx, lz) { const A = G.W.GAR, c = Math.cos(A.yaw), s = Math.sin(A.yaw); return [A.x + lx * c + lz * s, A.z - lx * s + lz * c]; },
    toLocal(x, z) { const A = G.W.GAR, c = Math.cos(A.yaw), s = Math.sin(A.yaw), dx = x - A.x, dz = z - A.z; return [dx * c - dz * s, dx * s + dz * c]; },
    inside(x, z) { const l = this.toLocal(x, z); return Math.abs(l[0]) < HW - 0.1 && l[1] > -HD + 0.1 && l[1] < HD + 0.05; },
    near(x, z, r) { const A = G.W.GAR; return Math.hypot(x - A.fx, z - A.fz) < (r || 20); },
    base() { const A = G.W.GAR; return M.chain(M.trans(A.x, A.h, A.z), M.rotY(A.yaw)); },
    /* —— 营业时间与卷闸门 —— */
    isOpen(h) { h = h == null ? G.S.clock : h; return h >= OPEN && h < CLOSE; },
    shutter(h) { h = h == null ? G.S.clock : h; if (!this.isOpen(h)) return 0; return Math.min(clamp((h - OPEN) / ROLL, 0, 1), clamp((CLOSE - h) / ROLL, 0, 1)); },
    rolling(h) { const k = this.shutter(h); return this.isOpen(h) && k < 1; },
    hoursText() { return tt('营业时间 8:00–18:00', 'Open 8:00–18:00'); },
    stranded() { const S = G.S; return S.fuel != null && S.fuel <= 0; },
    busy() { return !!this.tow; },
    // 车已经在修车厂（车间里或院子里）：不用叫救援
    atGarage(x, z) { const y = this.toWorld(0, YARD.lz); return this.inside(x, z) || Math.hypot(x - y[0], z - y[1]) < 9; },
    // 离开门还要等多久（游戏小时）：7:57–8:00 之间不会绕一整天
    waitHours(h) { h = h == null ? G.S.clock : h; if (this.isOpen(h)) return 0; if (h < OPEN && h >= OPEN - 0.05) return 0; return ((OPEN - 0.05 - h) % 24 + 24) % 24; },

    /* ---------- 建模 ---------- */
    build() {
      const W = G.W, A = W.GAR, C = W.C, rg = G.rng(191191), rr = (a, b) => a + (b - a) * rg();
      const jc = (c, a) => { const k = 1 + (rg() - 0.5) * 2 * a; return [Math.min(1, c[0] * k), Math.min(1, c[1] * k), Math.min(1, c[2] * k)]; };
      const B = this.base(), Geo = G.Geo;
      const steel = hex('#a9b6bd'), steelD = hex('#8797a1'), rib = hex('#93a4ad'), band = hex('#a49d92'), trim = hex('#4a7f84'), roofC = hex('#6d7378'), floor = hex('#b8b2a6'), floorD = hex('#a39d92');
      const peg = hex('#cfae7f'), pegD = hex('#b08f62'), shadow = hex('#8e7150'), tool = hex('#b9c2c8'), toolD = hex('#7d878e'), red = hex('#c9483a'), redD = hex('#9e3a30'), blue = hex('#3f6fa8'), yellow = hex('#f0c23c');
      const tyre = hex('#2f2c33'), tyreS = hex('#46424c'), rim = hex('#c5c8cc'), rack = hex('#4b6f9e');
      let g = new Geo();
      const L = (m) => { g.m = m ? M.chain(B, m) : B; };
      L();
      /* 地坪与院子 */
      g.box(0, -0.12, 0, HW * 2 + 0.4, 0.3, HD * 2 + 0.4, floor);
      g.box(0, -0.13, HD + 4.3, HW * 2 + 1, 0.3, 8.4, hex('#c4bdb0'));   // 院子水泥地
      for (const bx of BAYS) {   // 举升机工位黄线
        for (const s of [-1, 1]) g.box(bx + s * 2.0, 0.035, -1.0, 0.1, 0.02, 7.2, yellow);
        for (const zz of [-4.6, 2.6]) g.box(bx, 0.035, zz, 4.1, 0.02, 0.1, yellow);
        for (let k = 0; k < 3; k++) { const x = bx + rr(-1, 1), z = rr(-3, 1); g.box(x, 0.034, z, rr(0.5, 1.1), 0.01, rr(0.4, 0.9), floorD, { m: M.rotY(rr(0, 3)) }); }   // 油渍
      }
      g.box(0, 0.035, HD - 0.4, DOOR_W * 2, 0.02, 0.12, yellow);
      /* 外墙：下面一圈水泥裙墙，上面竖楞波纹钢板，一道湖青腰线 */
      const wallBox = (x, z, sx, sz, y0, y1) => g.box(x, (y0 + y1) / 2, z, sx, y1 - y0, sz, steel);
      wallBox(0, -HD, HW * 2 + 0.25, 0.25, 0, WALL);                   // 后墙
      for (const s of [-1, 1]) wallBox(s * HW, 0, 0.25, HD * 2, 0, WALL); // 两侧
      for (const s of [-1, 1]) wallBox(s * (HW + DOOR_W) / 2, HD, HW - DOOR_W + 0.12, 0.25, 0, WALL);   // 正面门两边
      wallBox(0, HD, DOOR_W * 2, 0.25, DOOR_H, WALL);                  // 门楣
      // 山墙（前后）
      for (const zz of [-HD, HD]) { const o = zz > 0 ? 0.13 : -0.13; g.quad([-HW - 0.12, WALL, zz + o], [HW + 0.12, WALL, zz + o], [0, WALL + 1.7, zz + o], [0, WALL + 1.7, zz + o], steelD); g.quad([HW + 0.12, WALL, zz - o], [-HW - 0.12, WALL, zz - o], [0, WALL + 1.7, zz - o], [0, WALL + 1.7, zz - o], steelD); }
      // 竖楞、裙墙、腰线（外侧）
      const ribs = (x0, x1, z, nx, y0, y1) => { for (let x = x0 + 0.3; x < x1 - 0.1; x += 0.6) g.box(x, (y0 + y1) / 2, z + nx * 0.14, 0.12, y1 - y0, 0.05, rib); };
      ribs(-HW, HW, -HD, -1, 1.0, WALL); ribs(-HW, -DOOR_W - 0.2, HD, 1, 1.0, WALL); ribs(DOOR_W + 0.2, HW, HD, 1, 1.0, WALL); ribs(-DOOR_W, DOOR_W, HD, 1, DOOR_H + 0.55, WALL);
      for (const s of [-1, 1]) for (let z = -HD + 0.3; z < HD - 0.1; z += 0.6) if (Math.abs(z) > 0.01) g.box(s * (HW + 0.14), (1.0 + WALL) / 2, z, 0.05, WALL - 1.0, 0.12, rib);
      g.box(0, 0.5, -HD - 0.06, HW * 2 + 0.45, 1.0, 0.36, band); for (const s of [-1, 1]) { g.box(s * (HW + 0.06), 0.5, 0, 0.36, 1.0, HD * 2 + 0.2, band); g.box(s * (HW + DOOR_W) / 2, 0.5, HD + 0.06, HW - DOOR_W + 0.2, 1.0, 0.36, band); }
      g.box(0, 4.05, -HD - 0.18, HW * 2 + 0.5, 0.22, 0.06, trim); for (const s of [-1, 1]) { g.box(s * (HW + 0.18), 4.05, 0, 0.06, 0.22, HD * 2 + 0.4, trim); g.box(s * (HW + DOOR_W) / 2, 4.05, HD + 0.18, HW - DOOR_W + 0.25, 0.22, 0.06, trim); }
      // 两侧高窗（夜里透出暖光）
      for (const s of [-1, 1]) for (const z of [-4.2, -0.6, 3.0]) { g.box(s * (HW + 0.15), 4.95, z, 0.06, 0.8, 2.6, C.glassLit, { e: 1 }); g.box(s * (HW + 0.18), 4.95, z, 0.06, 0.08, 2.7, C.dark); g.box(s * (HW + 0.18), 4.95, z, 0.06, 0.86, 0.08, C.dark); }
      // 卷闸门框、卷筒箱、招牌、小门
      for (const s of [-1, 1]) g.box(s * (DOOR_W + 0.08), DOOR_H / 2, HD + 0.16, 0.18, DOOR_H, 0.14, steelD);
      g.box(0, DOOR_H + 0.28, HD + 0.32, DOOR_W * 2 + 0.4, 0.56, 0.42, steelD);
      g.box(0, WALL + 0.55, HD + 0.2, 7.6, 1.1, 0.16, C.cream); g.box(0, WALL + 0.55, HD + 0.3, 7.2, 0.86, 0.04, C.orange);
      // 招牌上的扳手 + 轮胎图形（不写字）
      g.box(-2.4, WALL + 0.55, HD + 0.34, 1.1, 0.14, 0.03, C.white, { m: M.rotZ(0.5) }); g.box(-2.85, WALL + 0.8, HD + 0.34, 0.3, 0.3, 0.03, C.white); g.box(-1.95, WALL + 0.3, HD + 0.34, 0.26, 0.26, 0.03, C.white);
      g.cyl(2.4, WALL + 0.55, HD + 0.34, 0.36, 0.36, 0.03, 10, C.white, { axis: 'z' }); g.cyl(2.4, WALL + 0.55, HD + 0.36, 0.17, 0.17, 0.03, 8, C.orange, { axis: 'z' });
      for (let k = -1; k <= 1; k++) g.box(k * 0.75 + 0.1, WALL + 0.55, HD + 0.34, 0.5, 0.5, 0.03, C.white);
      g.box(6.9, 1.05, HD + 0.14, 1.0, 2.1, 0.08, hex('#5c6b73')); g.box(6.9, 1.5, HD + 0.19, 0.6, 0.5, 0.03, C.glassLit, { e: 0.6 }); g.box(7.25, 1.0, HD + 0.2, 0.08, 0.08, 0.06, C.dark);   // 小门
      // 营业时间牌：钟面 + 两道横线
      g.box(DOOR_W + 1.0, 2.0, HD + 0.16, 0.9, 1.1, 0.05, C.cream); g.cyl(DOOR_W + 1.0, 2.2, HD + 0.2, 0.26, 0.26, 0.03, 10, C.white, { axis: 'z' }); g.box(DOOR_W + 1.0, 2.26, HD + 0.22, 0.03, 0.16, 0.02, C.dark); g.box(DOOR_W + 1.06, 2.2, HD + 0.22, 0.12, 0.03, 0.02, C.dark);
      g.box(DOOR_W + 1.0, 1.75, HD + 0.2, 0.6, 0.06, 0.02, trim); g.box(DOOR_W + 1.0, 1.62, HD + 0.2, 0.5, 0.06, 0.02, trim);

      /* —— 车间里：四面墙 —— */
      // 墙内侧板（浅色，免得里面全是钢板灰）
      g.box(0, WALL / 2, -HD + 0.14, HW * 2 - 0.1, WALL, 0.03, hex('#e2dccd'));
      for (const s of [-1, 1]) { g.box(s * (HW - 0.14), WALL / 2, 0, 0.03, WALL, HD * 2 - 0.1, hex('#e2dccd')); g.box(s * (HW + DOOR_W) / 2, (WALL + 0) / 2, HD - 0.14, HW - DOOR_W, WALL, 0.03, hex('#e2dccd')); }
      g.box(0, (WALL + DOOR_H) / 2, HD - 0.14, DOOR_W * 2, WALL - DOOR_H, 0.03, hex('#e2dccd'));
      // 屋架、吊灯杆（灯管本身另画，开门才亮）
      for (const zz of [-4.5, -1.5, 1.5, 4.5]) { g.box(0, WALL - 0.1, zz, HW * 2 - 0.2, 0.16, 0.14, steelD); for (const s of [-1, 1]) g.box(s * 4.5, WALL + 0.75, zz, 9.2, 0.12, 0.12, steelD, { m: M.rotZ(-s * 0.36) }); }
      // 墙框：每面墙的局部坐标里板子朝 +z
      const wallFrames = [M.chain(M.trans(0, 0, -HD + 0.16)), M.chain(M.trans(-HW + 0.16, 0, 0), M.rotY(Math.PI / 2)), M.chain(M.trans(HW - 0.16, 0, 0), M.rotY(-Math.PI / 2)), M.chain(M.trans(0, 0, HD - 0.16), M.rotY(Math.PI))];
      const hues = [red, yellow, blue, hex('#5fa36a')];
      // 工具挂板：每件工具后面画一个深色轮廓（「影子板」），排得整整齐齐
      const board = (x0, x1, y0, y1) => {
        const cx = (x0 + x1) / 2, w = x1 - x0;
        g.box(cx, (y0 + y1) / 2, 0.025, w, y1 - y0, 0.05, peg); g.box(cx, y1 + 0.03, 0.03, w + 0.08, 0.06, 0.06, pegD); g.box(cx, y0 - 0.03, 0.03, w + 0.08, 0.06, 0.06, pegD);
        // 第一排：扳手，从小到大
        let n = Math.floor((w - 0.3) / 0.17); for (let i = 0; i < n; i++) { const len = 0.18 + i / Math.max(1, n - 1) * 0.24, x = x0 + 0.2 + i * 0.17, ty = y1 - 0.14; g.box(x, ty - len / 2 + 0.02, 0.053, 0.08, len + 0.08, 0.004, shadow); g.box(x, ty - len / 2, 0.068, 0.035, len, 0.022, tool); g.box(x, ty + 0.02, 0.068, 0.085, 0.06, 0.024, tool); g.box(x, ty - len + 0.01, 0.068, 0.06, 0.05, 0.024, toolD); }
        // 第二排：螺丝刀，四色手柄轮着来
        const r2 = y1 - 0.68; n = Math.floor((w - 0.3) / 0.12); for (let i = 0; i < n; i++) { const x = x0 + 0.18 + i * 0.12; g.box(x, r2 - 0.08, 0.053, 0.07, 0.36, 0.004, shadow); g.box(x, r2, 0.07, 0.05, 0.14, 0.04, hues[i % 4]); g.box(x, r2 - 0.17, 0.068, 0.015, 0.2, 0.015, tool); }
        // 第三排：锤子和钳子
        const r3 = y0 + 0.24; n = Math.floor((w - 0.3) / 0.3); for (let i = 0; i < n; i++) { const x = x0 + 0.26 + i * 0.3; g.box(x, r3, 0.053, 0.24, 0.4, 0.004, shadow);
          if (i % 2) { g.box(x, r3 - 0.03, 0.07, 0.035, 0.3, 0.03, C.woodL); g.box(x, r3 + 0.13, 0.072, 0.2, 0.06, 0.04, toolD); }
          else { for (const s of [-1, 1]) g.box(x + s * 0.03, r3 - 0.06, 0.07, 0.035, 0.24, 0.03, red, { m: M.rotZ(s * 0.18) }); g.box(x, r3 + 0.1, 0.072, 0.06, 0.1, 0.03, toolD); } }
      };
      // 货架：蓝色立柱、四层板，每层一排同色零件盒
      const shelf = (x0, x1, depth, levels, fill) => {
        const cx = (x0 + x1) / 2, w = x1 - x0, top = 0.35 + levels * 0.55;
        for (const x of [x0 + 0.04, x1 - 0.04]) for (const z of [0.05, depth - 0.05]) g.box(x, top / 2, z, 0.06, top, 0.06, rack);
        for (let l = 0; l <= levels; l++) { const y = 0.3 + l * 0.55; g.box(cx, y, depth / 2, w, 0.04, depth, hex('#d4d7da')); if (l < levels) fill(l, y + 0.02, x0, x1, depth); }
      };
      const bins = (l, y, x0, x1, d) => { const c = hues[l % 4], n = Math.floor((x1 - x0) / 0.34); for (let i = 0; i < n; i++) { const x = x0 + 0.2 + i * 0.34; g.box(x, y + 0.13, d / 2, 0.3, 0.26, d * 0.8, c, { tx: 1, tz: 0.92 }); g.box(x, y + 0.18, d * 0.9, 0.12, 0.05, 0.02, C.white); } };
      const parts = (l, y, x0, x1, d) => {
        const n = Math.floor((x1 - x0) / 0.3);
        for (let i = 0; i < n; i++) { const x = x0 + 0.17 + i * 0.3;
          if (l === 0) g.cyl(x, y + 0.17, d / 2, 0.14, 0.14, 0.05, 10, toolD, { axis: 'z', cap: tool });   // 刹车盘，立着排
          else if (l === 1) { g.cyl(x, y + 0.11, d / 2, 0.08, 0.08, 0.22, 8, hex('#e3e0d6')); g.box(x, y + 0.11, d / 2 + 0.081, 0.12, 0.08, 0.01, blue); }   // 滤芯
          else g.box(x, y + 0.15, d / 2, 0.16, 0.3, 0.1, i % 2 ? hex('#3f8f6a') : yellow, { tx: 0.9, tz: 0.9 }); }   // 机油桶
      };
      // 轮胎架：两层，轮胎侧立一排
      const tyreRack = (x0, x1) => {
        const top = 2.1; for (const x of [x0, x1]) for (const z of [0.08, 0.62]) g.box(x, top / 2, z, 0.07, top, 0.07, rack);
        for (const y of [0.18, 1.18]) { g.box((x0 + x1) / 2, y, 0.08, x1 - x0, 0.06, 0.06, rack); g.box((x0 + x1) / 2, y, 0.62, x1 - x0, 0.06, 0.06, rack); }
        for (const y of [0.18, 1.18]) for (let x = x0 + 0.2; x < x1 - 0.1; x += 0.27) { g.cyl(x, y + 0.38, 0.35, 0.38, 0.38, 0.22, 12, jc(tyre, 0.06), { axis: 'x', cap: tyreS }); g.cyl(x, y + 0.38, 0.35, 0.2, 0.2, 0.235, 8, rim, { axis: 'x' }); }
      };
      const chest = (x, w) => {   // 红色工具车：一列抽屉
        g.box(x, 0.52, 0.3, w, 0.92, 0.56, red); for (let k = 0; k < 6; k++) { g.box(x, 0.18 + k * 0.14, 0.585, w - 0.08, 0.1, 0.02, redD); g.box(x, 0.2 + k * 0.14, 0.6, w * 0.5, 0.025, 0.03, tool); }
        g.box(x, 1.02, 0.3, w + 0.04, 0.08, 0.6, redD); g.box(x, 1.32, 0.12, w, 0.56, 0.24, red); for (let k = 0; k < 3; k++) g.box(x, 1.14 + k * 0.17, 0.245, w - 0.08, 0.12, 0.02, redD);
        for (const s of [-1, 1]) for (const z of [0.1, 0.5]) g.cyl(x + s * (w / 2 - 0.08), 0.05, z, 0.05, 0.05, 0.05, 6, C.dark, { axis: 'x' });
      };
      const bench = (x0, x1) => {   // 工作台：木台面、虎钳
        const cx = (x0 + x1) / 2, w = x1 - x0; g.box(cx, 0.92, 0.38, w, 0.07, 0.72, C.woodL); g.box(cx, 0.45, 0.38, w - 0.1, 0.05, 0.6, steelD);
        for (const x of [x0 + 0.08, x1 - 0.08]) for (const z of [0.08, 0.68]) g.box(x, 0.45, z, 0.07, 0.9, 0.07, steelD);
        g.box(x1 - 0.4, 1.06, 0.6, 0.22, 0.2, 0.2, blue); g.box(x1 - 0.4, 1.1, 0.75, 0.3, 0.08, 0.08, toolD);
        g.box(x0 + 0.5, 1.02, 0.3, 0.4, 0.14, 0.25, yellow); g.box(cx, 1.0, 0.2, 0.3, 0.1, 0.2, red);
      };
      // 后墙：整面挂板 + 两段工作台 + 两个工具车
      L(wallFrames[0]); board(-8.4, -0.4, 1.25, 2.75); board(0.4, 8.4, 1.25, 2.75); bench(-8.3, -4.6); bench(4.6, 8.3); chest(-3.6, 0.9); chest(-2.6, 0.9); chest(2.6, 0.9); chest(3.6, 0.9);
      for (let k = 0; k < 7; k++) g.box(-6 + k * 2, 3.4, 0.12, 1.5, 0.05, 0.24, hex('#d4d7da'));   // 上面一溜小搁板
      for (let k = 0; k < 7; k++) for (let q = 0; q < 3; q++) g.box(-6.45 + k * 2 + q * 0.45, 3.58, 0.12, 0.36, 0.3, 0.2, hues[(k + q) % 4]);
      // 左墙：两组轮胎架 + 上方挂板
      L(wallFrames[1]); tyreRack(-5.8, -2.0); tyreRack(-1.6, 2.2); board(-5.8, 2.2, 2.6, 3.7); shelf(2.6, 4.4, 0.5, 4, bins); for (let k = 0; k < 4; k++) g.cyl(5.5, 0.13 + k * 0.23, 0.8, 0.38, 0.38, 0.22, 12, jc(tyre, 0.06), { cap: tyreS });   // 地上一摞轮胎
      // 右墙：三组配件货架 + 挂板
      L(wallFrames[2]); shelf(-6.4, -4.5, 0.55, 4, parts); shelf(-4.3, -2.4, 0.55, 4, bins); shelf(-2.2, -0.3, 0.55, 4, parts); board(0.3, 3.8, 1.25, 2.75); chest(4.5, 0.9); chest(5.5, 0.9);
      // 正面墙里侧（门两边）：工具车、工作台、空压机、油桶
      L(wallFrames[3]); chest(-7.6, 0.9); chest(-6.6, 0.9); board(-8.4, -5.0, 1.6, 2.9); bench(5.0, 8.3); board(5.0, 8.4, 1.6, 2.9);
      g.cyl(-5.4, 0.4, 0.45, 0.32, 0.32, 1.1, 10, red, { axis: 'x', cap: redD }); g.box(-5.4, 0.85, 0.45, 0.3, 0.2, 0.2, C.dark); g.box(-5.4, 0.02, 0.45, 1.2, 0.05, 0.5, C.dark);
      L();
      for (const p of [[-6.3, 5.5], [-5.5, 5.6]]) g.cyl(p[0], 0.55, p[1], 0.36, 0.36, 1.1, 10, blue, { cap: hex('#5b7fc0') });
      // 举升机：每个工位两根立柱 + 横梁 + 四条托臂（车停在上面）
      for (const bx of BAYS) {
        for (const s of [-1, 1]) { const x = bx + s * 1.62; g.box(x, 2.2, -0.6, 0.34, 4.4, 0.34, rack); g.box(x, 4.45, -0.6, 0.44, 0.1, 0.44, yellow); g.box(x, 0.06, -0.6, 0.6, 0.12, 0.6, C.dark);
          for (const dz of [-1.35, 1.3]) g.box(bx + s * 1.0, LIFT + 0.42, -0.6 + dz / 2, 0.12, 0.08, Math.abs(dz), yellow); g.box(x - s * 0.1, LIFT + 0.42, -0.6, 0.2, 0.16, 0.26, rack); }
        g.box(bx, 4.6, -0.6, 3.6, 0.16, 0.22, rack);
        for (const p of [[-1.0, -1.95], [1.0, -1.95], [-1.0, 0.65], [1.0, 0.65]]) g.cyl(bx + p[0] * 0.7, LIFT + 0.47, p[1] + 0.05, 0.11, 0.11, 0.06, 8, C.dark);
      }
      // 车间外：废轮胎垛、油桶、路灯、路口指示牌、几棵松树
      for (const p of [[-10.4, 9.2, 4], [-10.6, 8.2, 3], [10.6, 8.6, 5]]) for (let k = 0; k < p[2]; k++) g.cyl(p[0], 0.11 + k * 0.22, p[1], 0.38, 0.38, 0.22, 12, jc(tyre, 0.08), { cap: tyreS });
      for (const p of [[10.4, 10.4], [11.2, 10.2]]) g.cyl(p[0], 0.55, p[1], 0.36, 0.36, 1.1, 8, p[0] > 10.8 ? C.orange : C.blueD, { cap: G.mul3(C.orange, 0.8) });
      for (const p of [[-9.6, 15.4], [9.6, 15.4]]) { g.box(p[0], 2.1, p[1], 0.14, 4.2, 0.14, C.dark); g.box(p[0], 4.38, p[1], 0.42, 0.36, 0.42, C.glassLit, { e: 1 }); g.box(p[0], 4.62, p[1], 0.6, 0.1, 0.6, C.dark); }
      const trees = [];
      for (let k = 0; k < 9; k++) { const lx = k < 5 ? rr(-12, 12) : (k % 2 ? -1 : 1) * rr(11.5, 14.5), lz = k < 5 ? rr(-12.5, -9) : rr(-6, 6); trees.push([lx, lz, rr(0.95, 1.4)]); }
      for (const t of trees) { const s = t[2], y = 0; g.cyl(t[0], 0.6 * s, t[1], 0.24 * s, 0.17 * s, 1.3 * s, 5, C.trunk); let yy = 1.0 * s; const cols = [C.pine1, C.pine2, C.pine3]; for (let q = 0; q < 3; q++) { const r = (1.95 - 0.45 * q) * s, hh = 2.1 * s; g.cyl(t[0], yy + hh / 2 + y, t[1], r, 0, hh, 6, jc(cols[q], 0.06), { phase: q * 0.5 }); yy += 1.15 * s; } }
      g.m = null;
      // 支路路面缎带（到院子边为止）和路口指示牌
      const R = W.roads[W.NR0], hw = W.ROADHW, off = 0.07 + W.NR0 * 0.012, keep = R.filter(p => this.toLocal(p[0], p[1])[1] > HD + 7.8);
      for (let i = 0; i < keep.length - 1; i++) {
        const a = keep[i], b = keep[i + 1], tx = b[0] - a[0], tz = b[1] - a[1], l = Math.hypot(tx, tz) || 1, n = [-tz / l, tx / l];
        const P = (p, s) => { const x = p[0] + n[0] * s, z = p[1] + n[1] * s; return [x, W.h(x, z) + off, z]; }, cuts = [-hw, -hw * 0.5, 0, hw * 0.5, hw], cols = [jc(C.roadE, 0.03), jc(C.road, 0.03), jc(C.road, 0.03), jc(C.roadE, 0.03)];
        for (let k = 0; k < 4; k++) g.quad(P(a, cuts[k]), P(a, cuts[k + 1]), P(b, cuts[k + 1]), P(b, cuts[k]), cols[k]);
      }
      { const sx = -71.2, sz = -28.6, y = W.h(sx, sz); g.m = M.chain(M.trans(sx, y, sz), M.rotY(-Math.PI / 2)); g.box(0, 0.8, 0, 0.16, 1.6, 0.16, C.wood); g.box(0, 1.55, 0, 1.5, 0.42, 0.08, C.cream); g.box(-0.82, 1.55, 0, 0.26, 0.42, 0.08, C.orange, { tx: 0.1 }); g.box(0.2, 1.6, 0.05, 0.8, 0.12, 0.03, C.tealD); g.box(0.1, 1.45, 0.05, 0.5, 0.08, 0.03, C.tealD); g.m = null; W.addCircle(sx, sz, 0.25); }
      this.mesh = g.build();
      // 屋顶：人在车间里时不画，镜头才看得见里面
      g = new Geo(); L();
      for (const s of [-1, 1]) { const m = M.chain(M.trans(s * HW / 2, WALL + 0.85, 0), M.rotZ(-s * 0.36)); g.m = M.chain(B, m); g.box(0, 0, 0, HW + 0.9, 0.14, HD * 2 + 0.9, roofC); for (let z = -HD; z <= HD; z += 0.7) g.box(0, 0.09, z, HW + 0.9, 0.04, 0.08, hex('#7c8287')); }
      L(); g.box(0, WALL + 1.72, 0, 0.36, 0.14, HD * 2 + 0.95, hex('#5b6166'));
      g.m = null; this.roof = g.build();
      // 卷闸门帘：从门顶往下挂，按开度在 y 方向压扁（看起来像卷上去）
      g = new Geo(); for (let k = 0; k < 28; k++) { const y = -(k + 0.5) * DOOR_H / 28; g.box(0, y, 0, DOOR_W * 2, DOOR_H / 28 - 0.012, 0.07, k % 2 ? hex('#b3bec4') : hex('#a6b2b9')); g.box(0, y + DOOR_H / 56, 0.04, DOOR_W * 2, 0.02, 0.02, hex('#8e9aa1')); }
      g.box(0, -DOOR_H + 0.05, 0.02, DOOR_W * 2, 0.1, 0.12, hex('#6d777d')); g.box(0, -DOOR_H + 0.35, 0.07, 0.4, 0.06, 0.05, C.dark); this.curtain = g.build();
      // 灯管（营业时亮）
      g = new Geo(); for (const zz of [-4.5, -1.5, 1.5, 4.5]) for (const x of [-4.4, 0, 4.4]) { g.box(x, WALL - 0.55, zz, 1.6, 0.08, 0.14, hex('#fff6dc'), { e: 1 }); g.box(x, WALL - 0.48, zz, 1.7, 0.05, 0.2, C.dark); for (const s of [-1, 1]) g.box(x + s * 0.7, WALL - 0.3, zz, 0.02, 0.4, 0.02, C.dark); } this.tubes = g.build();
      // 道路救援拖车：本地 +z 朝前；驾驶室在前，后面是平板，车顶一排黄灯
      g = new Geo(); const tc = hex('#f0b43c'), tcD = hex('#c98f2a');
      g.box(0, 0.62, -0.2, 1.9, 0.36, 7.4, C.dark);
      g.box(0, 1.5, 2.75, 2.2, 1.5, 1.9, tc, { tx: 0.96, tz: 0.9 }); g.box(0, 1.0, 3.75, 2.2, 0.6, 0.3, tcD); g.box(0, 1.85, 3.66, 1.9, 0.62, 0.1, hex('#3f4a5c')); for (const s of [-1, 1]) { g.box(s * 1.105, 1.9, 2.95, 0.05, 0.55, 1.0, hex('#3f4a5c')); g.box(s * 1.11, 1.25, 2.75, 0.04, 0.2, 1.6, C.orange); g.box(s * 0.7, 0.98, 3.92, 0.36, 0.18, 0.06, C.glassLit, { e: 0.6 }); }
      g.box(0, 1.08, -1.5, 2.3, 0.14, 5.3, hex('#9aa3a6')); for (const s of [-1, 1]) g.box(s * 1.12, 1.2, -1.5, 0.06, 0.16, 5.3, tcD); g.box(0, 1.2, -4.1, 2.3, 0.2, 0.12, tcD);
      for (let k = -2; k <= 2; k++) g.box(k * 0.42, 1.16, -1.5, 0.04, 0.02, 5.2, hex('#848d90'));
      g.box(0, 1.9, 1.5, 0.5, 1.4, 0.3, tcD); g.box(0, 2.6, 1.5, 0.18, 0.18, 0.4, C.dark);   // 绞盘架
      for (const s of [-1, 1]) for (const z of [2.7, -1.2, -2.6]) g.cyl(s * 1.0, 0.45, z, 0.45, 0.45, 0.34, 12, hex('#2e2b32'), { axis: 'x', cap: hex('#8a8f92') });
      this.truck = g.build();
      g = new Geo(); for (let k = -2; k <= 2; k++) g.box(k * 0.36, 2.33, 2.6, 0.3, 0.14, 0.24, hex('#ffb13d'), { e: 1 }); g.box(0, 2.26, 2.6, 1.9, 0.06, 0.3, C.dark); this.beacon = g.build();
      // 修车师傅：蓝色工装、橙色帽子、灰白头发
      this.chef = G.buildChar({ skin: '#e2a982', hair: '#8c8a88', cap: '#ea7a3c', top: '#46699a', bot: '#3a5478', hat: 'cap', shoe: '#3a3540' });
      /* 碰撞：墙、门两边、立柱、货架、工具车、院子里的东西 */
      const box = (lx, lz, hw, hd) => { const p = this.toWorld(lx, lz); W.addBox(p[0], p[1], hw, hd, A.yaw); };
      const circ = (lx, lz, r) => { const p = this.toWorld(lx, lz); W.addCircle(p[0], p[1], r); };
      box(0, -HD, HW + 0.2, 0.2); for (const s of [-1, 1]) { box(s * HW, 0, 0.2, HD + 0.2); box(s * (HW + DOOR_W) / 2 + s * 0.05, HD, (HW - DOOR_W) / 2 + 0.1, 0.2); }
      for (const bx of BAYS) for (const s of [-1, 1]) circ(bx + s * 1.62, -0.6, 0.3);
      box(0, -HD + 0.55, HW - 0.2, 0.4);                 // 后墙一排工作台、工具车
      for (const s of [-1, 1]) box(s * (HW - 0.55), -0.6, 0.4, 6.2);   // 两侧货架、轮胎架
      box(-6.8, HD - 0.6, 2.1, 0.45); box(6.65, HD - 0.6, 1.75, 0.45);   // 正面里侧
      circ(-5.9, 5.55, 0.8); circ(-10.5, 8.7, 0.6); circ(10.6, 8.6, 0.5); circ(10.8, 10.3, 0.7); circ(-9.6, 15.4, 0.2); circ(9.6, 15.4, 0.2);
      for (const t of trees) circ(t[0], t[1], 0.55);
      // 架子上的车
      this.lifted = LIFTED.map((v, i) => { const p = this.toWorld(BAYS[i], -0.6); return { x: p[0], z: p[1], v }; });
      this.truckState = this.home();
      // 淡出淡入用的遮罩
      const f = document.createElement('div'); f.id = 'towFade'; f.style.cssText = 'position:fixed;inset:0;background:#221d26;opacity:0;pointer-events:none;z-index:40;transition:none'; document.body.appendChild(f); this.fadeEl = f;
    },
    home() { const p = this.toWorld(TRUCK_HOME.lx, TRUCK_HOME.lz); return { x: p[0], z: p[1], yaw: G.W.GAR.yaw, v: 0 }; },
    // 世界标签的位置
    tagPos() { const p = this.toWorld(0, HD + 0.4); return [p[0], G.W.GAR.h + WALL + 1.9, p[1]]; },

    /* ---------- 每帧 ---------- */
    // 卷闸门关着（或没开到底）时，门洞是一排碰撞圆；拖车也挡路。要在来访车更新（会清空 dynCircles）之后调用
    collide() {
      const k = this.shutter(); if (k < 0.8) for (let x = -DOOR_W + 0.4; x <= DOOR_W - 0.3; x += 0.7) { const p = this.toWorld(x, HD); G.dynCircles.push({ x: p[0], z: p[1], r: 0.42 }); }
      const T = this.truckState, s = Math.sin(T.yaw), c = Math.cos(T.yaw); if (!this.tow) for (const o of [-2.6, -0.4, 1.9]) G.dynCircles.push({ x: T.x + s * o, z: T.z + c * o, r: 1.15 });
      if (this.isOpen() && !this.rolling()) { const m = this.mechPos(); G.dynCircles.push({ x: m[0], z: m[1], r: 0.35 }); }
    },
    // #200：老秦不站桩，在柜台、工具墙、举升机之间干活（routines.js G.Routines.qin*）；卷闸门在动时站门口
    mechPos() { if (this.rolling()) return this.toWorld(0.3, HD - 0.7); return G.Routines.qinPos(); },
    tick(dt, live) {
      const Me = G.Me;
      // 师傅干自己的活（#200）；在柜台、或者等着回应你的时候，看着走近的人
      G.Routines.qinTick(dt, live);
      const m = this.mechPos(), dx = Me.x - m[0], dz = Me.z - m[1], A = G.W.GAR;
      const want = this.rolling() ? A.yaw + Math.PI : Math.hypot(dx, dz) < 7 && Me.mode !== 'drive' && G.Routines.qinFace() ? Math.atan2(dx, dz) : G.Routines.qinYaw();
      this.mech.yaw += G.angDiff(this.mech.yaw, want) * Math.min(1, dt * 5);
      if (live) this.towTick(dt);
      // 车停稳在没油的状态：弹一次卡片；加上油以后再见底会再弹
      if (!this.stranded()) this.cardShown = false;
      else if (live && !this.cardShown && !this.tow && Me.mode === 'drive' && Math.abs(G.Car.v) < 0.3) { this.cardShown = true; this.strandedCard(); }
      // 淡出淡入
      if (this.fadeEl) { const o = clamp(this.fade, 0, 1); if (o !== this._fo) { this._fo = o; this.fadeEl.style.opacity = o.toFixed(3); } }
    },
    draw(env) {
      const R = G.R, night = env.night, P = G.Me.mode === 'drive' ? G.Car : G.Me, A = G.W.GAR, d = Math.hypot(P.x - A.fx, P.z - A.fz), glow = G.smooth(0.2, 0.7, night);
      const open = this.isOpen(), k = this.shutter(), B = this.base();
      R.draw(this.mesh, null, { emitMul: glow * (open ? 1 : 0.25) });
      const inside = G.Me.mode !== 'drive' && this.inside(G.Me.x, G.Me.z);
      if (!inside) R.draw(this.roof, null);
      if (k < 0.999) R.draw(this.curtain, M.chain(B, M.trans(0, DOOR_H, HD + 0.02), M.scale(1, Math.max(0.02, 1 - k), 1)));
      if (open && d < 140) R.draw(this.tubes, B, { emitAdd: 0.55 + glow * 0.45, shadow: false });
      // 举升机上的车（离得近才画）
      if (d < 120) for (const L of this.lifted) G.drawVan({ x: L.x, y: A.h + LIFT, z: L.z, yaw: A.yaw, bodyY: 0, pitch: 0, roll: 0, wheelY: [G.VAN.R - 0.1, G.VAN.R - 0.1, G.VAN.R - 0.1, G.VAN.R - 0.1], steer: 0, spin: 0, variant: L.v.variant, paint: G.paintOf(L.v.paint), up: {}, awning: 0, night, lights: {} });
      // 修车师傅：营业时间在；卷闸门正在动的时候站在门口、两手往上推
      if (open && d < 120) {
        const p = this.mechPos(), y = A.h, base = M.chain(M.trans(p[0], y, p[1]), M.rotY(this.mech.yaw)), t = G.now();
        const pose = this.rolling() ? { handL: [0.28, 1.25 + k * 0.3, 0.3], handR: [-0.28, 1.25 + k * 0.3, 0.3], headPitch: -0.3 } : G.Routines.qinPose(t * G.GAME_HOUR);
        G.drawChar(this.chef, base, pose, glow * 0.2);
        if (!this.rolling() && G.Routines.qin.wrench) { const hr = pose.handR || [-0.32, 0.55, 0.12], h = M.tp(base, hr[0], hr[1], hr[2]); R.draw(G.MD.unit, M.chain(M.trans(h[0], h[1] - 0.12, h[2]), M.rotY(this.mech.yaw), M.scale(0.05, 0.3, 0.04)), { tint: [0.72, 0.76, 0.78] }); }   // 扳手：从工具墙取下到放回去之间拿在手上
      }
      // 拖车
      const T = this.truckState, ty = G.W.h(T.x, T.z), tm = M.chain(M.trans(T.x, ty, T.z), M.rotY(T.yaw));
      if (Math.hypot(P.x - T.x, P.z - T.z) < 160) { R.draw(this.truck, tm); if (this.tow) { const on = (G.now() * 40) % 1 < 0.5; R.draw(this.beacon, tm, { emitAdd: on ? 1 : 0.2, shadow: false }); } else R.draw(this.beacon, tm, { tint: [0.7, 0.65, 0.55] }); }
      // 绞盘钢丝：拖车平板前端到车头
      const tw = this.tow; if (tw && (tw.st === 'hook' || tw.st === 'load') && G.Car.rs && G.Car.rs.bodyM) { const a = M.tp(tm, 0, 2.55, 1.5), b = M.tp(G.Car.rs.bodyM, 0, 0.55, 2.85); R.draw(G.MD.unit, M.seg(a, b, 0.035, 0.035), { tint: [0.25, 0.24, 0.27] }); }
    },
    // 镜头：人在车间里时，跟随镜头不出墙、不过屋顶
    camClamp(pos) {
      const Me = G.Me; if (Me.mode === 'drive' || !this.inside(Me.x, Me.z)) return;
      const A = G.W.GAR, l = this.toLocal(pos[0], pos[2]), lx = clamp(l[0], -HW + 0.6, HW - 0.6), lz = clamp(l[1], -HD + 0.6, HD - 0.4), w = this.toWorld(lx, lz);
      pos[0] = w[0]; pos[2] = w[1]; pos[1] = Math.min(pos[1], A.h + 3.6);
    },

    /* ---------- 互动 ---------- */
    prompts(list, cand) {
      const Me = G.Me, C = G.Car, driving = Me.mode === 'drive';
      if (this.tow) return;
      if (driving) {
        if (this.stranded() && Math.abs(C.v) < 0.4 && !this.atGarage(C.x, C.z)) list.unshift({ k: 'E', t: tt('叫道路救援（拖去山口修车厂）', 'Call roadside rescue (tow to Hillfoot Garage)'), s: tt('救援', 'Rescue'), fn: () => this.call() });
        if (G.Ride.canLiftHome()) list.push(G.Ride.homePrompt());   // v0.9（#203）：也可以先搭便车回营地，车留在这儿
        return;
      }
      if (!this.near(Me.x, Me.z, 30)) return;
      const m = this.mechPos(), dm = Math.hypot(m[0] - Me.x, m[1] - Me.z);
      if (this.isOpen() && !this.rolling() && dm < 2.8) cand.push([dm - 2, { k: 'E', t: tt('找老秦师傅', 'Talk to Old Qin'), s: tt('师傅', 'Qin'), fn: () => G.Routines.qinTalk() }]);   // #200：手上这一下做完再回应
      const dp = this.toWorld(0, HD + 0.8), dd = Math.hypot(dp[0] - Me.x, dp[1] - Me.z);
      if (!this.isOpen() && dd < 4.5) cand.push([dd - 3, { k: 'E', t: tt('看看卷闸门上贴的字', 'Read the note on the shutter'), s: tt('看看', 'Read'), fn: () => this.openClosed() }]);
    },
    // 车间里能看到的：架子上的车是谁的、在修什么
    liftedText() { return LIFTED.map(L => pk(L.who) + tt(' 的', '’s ') + G.VAN.VARIANTS[L.variant].name + tt('车在', ' van is in for ') + pk(L.job)).join(tt('；', '; ')) + tt('。', '.'); },
    openPanel() {
      const S = G.S, UI = G.UI; if (S.fuel == null) S.fuel = 100; const need = Math.ceil(100 - S.fuel), cost = Math.ceil(need * 0.5);
      const h = tt('<div class="head"><h2>山口修车厂</h2><button class="x" id="xClose" aria-label="关闭">×</button></div>', '<div class="head"><h2>Hillfoot Garage</h2><button class="x" id="xClose" aria-label="Close">×</button></div>') +
        '<p class="lead">' + (this.stranded() ? tt('老秦擦了擦手：「油见底了吧？先给你加上，别的不急。」', 'Old Qin wipes his hands: “Ran dry, did you? Let’s get you some fuel first. Nothing else is urgent.”') : tt('老秦擦了擦手：「来啦。看看车，还是加点油？」', 'Old Qin wipes his hands: “Hello there. A look at the van, or some fuel?”')) + '</p>' +
        '<div class="list">' +
        tt('<div class="item"><h4>加油<span class="tagline">油量 ', '<div class="item"><h4>Fuel<span class="tagline">Fuel ') + Math.round(S.fuel) + tt('%</span></h4><p>和旧镇一个价，每 1% 油 0.5 金。钱不够，老秦也先给你加到 30%。</p><div class="act"><button class="sub" id="garFuel"', '%</span></h4><p>Same price as Old Town, 0.5 gold per 1%. If you are short, Old Qin fills you to 30% anyway.</p><div class="act"><button class="sub" id="garFuel"') + (need < 1 ? ' disabled' : '') + '>' + (need < 1 ? tt('已加满', 'Tank full') : S.gold >= cost ? tt('加满 ', 'Fill up · ') + cost + tt(' 金', ' gold') : tt('钱不够：', 'Short on gold: fuel for ') + S.gold + tt(' 金加油', ' gold')) + '</button></div></div>' +
        tt('<div class="item"><h4>请师傅看看车</h4><p>免费。老秦绕车走一圈，敲敲轮胎，听听发动机。</p><div class="act"><button class="sub" id="garCheck">看看</button></div></div>', '<div class="item"><h4>Ask for a quick check</h4><p>Free. Old Qin walks round the van, taps the tyres and listens to the engine.</p><div class="act"><button class="sub" id="garCheck">Check</button></div></div>') +
        tt('<div class="item"><h4>架子上的车</h4><p>', '<div class="item"><h4>Up on the lifts</h4><p>') + this.liftedText() + '</p></div>' +
        tt('<div class="item"><h4>道路救援</h4><p>24 小时。车走不动了，在车里叫一声，拖车顺着公路就来。现在不收钱。</p></div>', '<div class="item"><h4>Roadside rescue</h4><p>Around the clock. If the van won’t go, call from the driver’s seat and the tow truck comes down the road. Free for now.</p></div>') +
        '</div><p class="note" style="margin-top:8px">' + this.hoursText() + tt('。修车（换胎、换零件）下一版再开。', '. Repairs (tyres, parts) open in a later version.') + '</p>';
      UI.open('garage', h); document.getElementById('xClose').onclick = () => UI.close();
      const fb = document.getElementById('garFuel'); if (fb) fb.onclick = () => { const r = G.refuel(); G.ev('garagefuel'); UI.toast(r.gift > 0 ? tt('老秦说：先拿去开，下回路过再给。油加到 ', 'Old Qin says: take it for now, pay next time you pass. Fuel topped up to ') + Math.round(r.fuel) + tt('%。', '%.') : tt('加满了。老秦说：路上慢点开。', 'Tank full. Old Qin says: take it easy on the road.')); G.A.play('coin'); this.openPanel(); };
      document.getElementById('garCheck').onclick = () => {
        const lines = [tt('老秦敲了敲轮胎：「气挺足，花纹也还深。」', 'Old Qin taps a tyre: “Good pressure, plenty of tread.”'), tt('老秦听了听发动机：「声音挺匀，没毛病。」', 'Old Qin listens to the engine: “Runs smooth. Nothing wrong.”'), tt('老秦看了看刹车：「片子还能用好一阵。」', 'Old Qin checks the brakes: “Those pads have plenty left.”')];
        const t = this.chatDay === S.day ? tt('老秦笑了：「今天刚看过，放心开。」', 'Old Qin laughs: “I just looked at it today. Off you go.”') : lines[S.day % lines.length]; this.chatDay = S.day; UI.toast(t); G.A.play('chime');
      };
    },
    openClosed() {
      const UI = G.UI, wait = this.waitHours();
      const h = tt('<div class="head"><h2>卷闸门关着</h2><button class="x" id="xClose" aria-label="关闭">×</button></div>', '<div class="head"><h2>The shutter is down</h2><button class="x" id="xClose" aria-label="Close">×</button></div>') +
        tt('<p class="lead">门上贴着一张纸：<b>', '<p class="lead">A note is taped to the door: <b>') + this.hoursText() + tt('</b>。道路救援 24 小时，车里叫就行。</p>', '</b>. Roadside rescue around the clock; call from your van.</p>') +
        tt('<p>老秦早上 8 点来开门。可以在门口等一会儿，看他把卷闸门拉上去。</p>', '<p>Old Qin comes to open up at 8 in the morning. You can wait by the door and watch him roll the shutter up.</p>') +
        '<div class="row" style="margin-top:12px"><button class="go" id="garWait">' + tt('在门口等师傅开门（约 ', 'Wait for opening (about ') + Math.max(0, Math.round(wait)) + tt(' 小时）', ' h)') + '</button></div>';
      UI.open('garage', h); document.getElementById('xClose').onclick = () => UI.close();
      document.getElementById('garWait').onclick = () => { UI.close(); this.waitOpen(); };
    },
    // 在门口等：把时间推到开门前一刻（来访车照常结算），然后正好看老秦拉门
    waitOpen() {
      const S = G.S, wait = this.waitHours(); if (wait <= 0) return;
      G.catchUp(wait * G.GAME_HOUR); S.clock = OPEN - 0.05; G.UI.toast(tt('天亮了。远处有人骑车过来，是老秦。', 'Morning comes. Someone cycles up the road: it’s Old Qin.'), 'story'); G.UI.dirty = true;
    },

    /* ---------- 道路救援 ---------- */
    // 车走不动的那一刻：弹一张卡片
    strandedCard() {
      const UI = G.UI; if (UI.modal || this.tow) return;
      const h = tt('<div class="head"><h2>车走不动了</h2><button class="x" id="xClose" aria-label="关闭">×</button></div>', '<div class="head"><h2>The van won’t go</h2><button class="x" id="xClose" aria-label="Close">×</button></div>') +
        tt('<p class="lead">油见底了，车慢慢停在了路边。</p><p>这一带只有山口修车厂。叫道路救援，拖车会顺着公路过来，把车拖到修车厂；到了找老秦师傅加油就行，钱不够他也先给你加上。</p>', '<p class="lead">The tank is empty and the van rolls to a stop.</p><p>The only garage around here is Hillfoot Garage. Call roadside rescue and the tow truck will come down the road and take the van there. Old Qin will fill you up, even if you are short on gold.</p>') +
        '<div class="row" style="margin-top:12px"><button class="go" id="garCall">' + tt('叫道路救援', 'Call roadside rescue') + '</button><button class="sub" id="garLater">' + tt('先等等', 'Not yet') + '</button></div>' +
        // v0.9（#203）：去掉过期的「下一版再做」；车停在营地外时多一个「R 搭便车回营地（车留在这儿）」
        (G.Ride.canLiftHome() ? '<div class="row" style="margin-top:8px"><button class="sub" id="garHitch">' + kb('R ', '') + tt('搭便车回营地（车留在这儿）', 'Hitch a ride back to camp (the van stays here)') + '</button></div>' : '') +
        tt('<p class="note" style="margin-top:8px">想晚点再叫也行：车里一直有「叫道路救援」。搭便车回营地后，想回来时再搭一次便车就到车边。</p>', '<p class="note" style="margin-top:8px">You can call later too: “Call roadside rescue” stays on the van’s prompts. If you hitch back to camp, hitch once more whenever you want to return to the van.</p>');
      UI.open('stranded', h); document.getElementById('xClose').onclick = () => UI.close(); document.getElementById('garLater').onclick = () => UI.close();
      document.getElementById('garCall').onclick = () => { UI.close(); this.call(); };
      const gh = document.getElementById('garHitch'); if (gh) gh.onclick = () => { UI.close(); G.Ride.liftHome(); };
    },
    call() {
      const C = G.Car, Me = G.Me, W = G.W, UI = G.UI; if (this.tow) return false;
      if (Me.mode !== 'drive') { UI.toast(tt('回到车上再叫救援。', 'Get back in the van to call for rescue.')); return false; }
      if (this.atGarage(C.x, C.z)) { UI.toast(this.isOpen() ? tt('已经在修车厂了，下车找老秦加油吧。', 'You are already at the garage. Hop out and ask Old Qin for fuel.') : tt('已经在修车厂了。卷闸门关着，门上写着 8 点开门。', 'You are already at the garage. The shutter is down; it opens at 8.')); return false; }
      // 拖车从修车厂顺着公路过来，路过车旁时让开一个车道，开到车头前面 13 m 掉头，再倒到车头前（平板尾巴对着车头）
      const home = this.toWorld(0, HD + 9), fwd = [Math.sin(C.yaw), Math.cos(C.yaw)], left = [fwd[1], -fwd[0]], at = (f, l) => [C.x + fwd[0] * f + left[0] * l, C.z + fwd[1] * f + left[1] * l];
      const path = (W.route(home[0], home[1], C.x, C.z) || [home]).filter(p => Math.hypot(p[0] - C.x, p[1] - C.z) > 16); if (!path.length) path.push(home);
      const e = path[path.length - 1], behind = (e[0] - C.x) * fwd[0] + (e[1] - C.z) * fwd[1] < 0;
      if (behind) path.push(at(-9, 3.6), at(4, 3.6)); else path.push(at(16, 3.6));
      path.push(at(13.5, 0)); const hook = at(7.6, 0);
      // 只开最后 80 m，免得等太久
      let acc = 0, i = path.length - 1; while (i > 0 && acc < 80) { acc += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]); i--; }
      const pts = path.slice(i), T = this.truckState; T.x = pts[0][0]; T.z = pts[0][1]; T.yaw = pts.length > 1 ? Math.atan2(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]) : C.yaw;
      this.tow = { st: 'come', t: 0, pts, pi: Math.min(1, pts.length - 1), fy: C.yaw, from: [C.x, C.z], hook };
      G.ev('tow'); G.A.play('chime'); UI.toast(tt('打给了山口修车厂。老秦说：「别急，拖车这就过来。」', 'You call Hillfoot Garage. Old Qin says: “Sit tight, the tow truck is on its way.”'), 'story');
      return true;
    },
    towTick(dt) {
      const tw = this.tow; if (!tw) return; const T = this.truckState, C = G.Car, W = G.W; tw.t += dt;
      if (tw.st === 'come') {
        const p = tw.pts[tw.pi], dx = p[0] - T.x, dz = p[1] - T.z, d = Math.hypot(dx, dz), last = tw.pi === tw.pts.length - 1, sp = last ? Math.max(2.5, Math.min(11, d * 1.2)) : 11, step = sp * dt;
        if (d > 0.01) { const want = Math.atan2(dx, dz); T.yaw += G.angDiff(T.yaw, want) * Math.min(1, dt * (last ? 3 : 5)); }
        if (d <= step) { T.x = p[0]; T.z = p[1]; if (last) { tw.st = 'turn'; tw.t = 0; } else tw.pi++; } else { T.x += dx / d * step; T.z += dz / d * step; }
        if (Math.random() < dt * 6) G.P.spawn({ x: T.x - Math.sin(T.yaw) * 3.6, y: W.h(T.x, T.z) + 0.3, z: T.z - Math.cos(T.yaw) * 3.6, vx: Math.random() - 0.5, vy: 0.6, vz: Math.random() - 0.5, life: 1.1, s0: 0.3, s1: 1.1, col: [0.86, 0.75, 0.6], a: 0.35, drag: 1 });
      } else if (tw.st === 'turn') {
        T.yaw += G.angDiff(T.yaw, tw.fy) * Math.min(1, dt * 3); if (tw.t > 1.2) { T.yaw = tw.fy; tw.st = 'back'; tw.t = 0; }
      } else if (tw.st === 'back') {   // 倒车到车头前，车身朝向不变
        const dx = tw.hook[0] - T.x, dz = tw.hook[1] - T.z, d = Math.hypot(dx, dz), step = Math.max(1, Math.min(3, d)) * dt;
        if (d <= step) { T.x = tw.hook[0]; T.z = tw.hook[1]; tw.st = 'hook'; tw.t = 0; G.A.play('pop'); G.UI.say('driver', tt('挂好了', 'Hooked on'), 1.4); } else { T.x += dx / d * step; T.z += dz / d * step; }
      } else if (tw.st === 'hook') { if (tw.t > 1.0) { tw.st = 'load'; tw.t = 0; } }
      else if (tw.st === 'load') {
        // 车被绞盘拉上平板：先贴着地往前，再抬到平板高度
        const k = smooth(0, 1, tw.t / 2.6), bed = [T.x - Math.sin(T.yaw) * 1.1, T.z - Math.cos(T.yaw) * 1.1];
        C.x = lerp(tw.from[0], bed[0], k); C.z = lerp(tw.from[1], bed[1], k); C.yaw = T.yaw; C.v = 0; C.lift = smooth(0.35, 0.85, k) * (W.h(T.x, T.z) + 1.16 - W.h(C.x, C.z));
        if (tw.t > 3.0) { tw.st = 'fade'; tw.t = 0; }
      } else if (tw.st === 'fade') {
        const bed = [T.x - Math.sin(T.yaw) * 1.1, T.z - Math.cos(T.yaw) * 1.1]; C.x = bed[0]; C.z = bed[1]; C.yaw = T.yaw; C.lift = W.h(T.x, T.z) + 1.16 - W.h(C.x, C.z);
        // 拖车开走一小段，画面淡出
        const sp = Math.min(8, tw.t * 5); T.x += Math.sin(T.yaw) * sp * dt; T.z += Math.cos(T.yaw) * sp * dt;
        this.fade = clamp(tw.t / 1.1, 0, 1); if (tw.t > 1.3) this.arrive();
      } else if (tw.st === 'in') { this.fade = clamp(1 - tw.t / 1.0, 0, 1); if (tw.t > 1.0) { this.fade = 0; this.tow = null; } }
    },
    // 淡出的那一刻：车和拖车都到修车厂院子里，路上走了一个小时
    arrive() {
      const C = G.Car, S = G.S, A = G.W.GAR, y = this.toWorld(YARD.lx, YARD.lz);
      G.catchUp(G.GAME_HOUR); C.lift = 0; C.place(y[0], y[1], A.yaw + Math.PI); C.tele = 8; G.Cam.snap = true; G.Cam.off = 0;
      this.truckState = this.home(); this.tow = { st: 'in', t: 0 }; S.stats.tows = (S.stats.tows || 0) + 1;
      G.UI.toast(this.isOpen() ? tt('到山口修车厂了。车停在院子里，下车找老秦加油。', 'Here at Hillfoot Garage. The van is in the yard; hop out and ask Old Qin for fuel.') : tt('到山口修车厂了，卷闸门关着。拖车师傅说：车先放院子里，老秦 8 点开门。', 'Here at Hillfoot Garage, but the shutter is down. The driver says: leave the van in the yard; Old Qin opens at 8.'), 'story');
      G.UI.dirty = true; G.save();
    }
  };
})();
