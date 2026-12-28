/* Vanilo · 模型：房车（全景天窗座舱）、升级件、Q 版方块人
   比例口径（提案值）：车长 5.6 m × 宽 2.1 m × 高 2.5/2.8/3.05 m；人高 1.4 m（头占 0.56 m）。
   人高 : 车高 ≈ 1 : 1.8~2.2，人高 : 车长 = 1 : 4。骨架照真车关系，可爱只做在表面。 */
'use strict';
(function () {
  const M = G.M, hex = G.hex;
  // NAV：中控屏中心与朝向（#149：a = 0 摆正，x 往副驾侧挪开，不再压住仪表罩）；MIR：外后视镜镜面中心（x 取绝对值，左右对称）与尺寸
  const VAN = G.VAN = { L: 5.6, W: 2.1, WB: 3.4, FA: 1.75, RA: -1.65, TRACK: 0.97, R: 0.38, SILL: 1.42, NAV: { x: -0.17, y: 1.56, z: 1.68, a: 0 }, MIR: { x: 1.35, y: 1.7, z: 1.81, w: 0.22, h: 0.31 }, VARIANTS: [
    { id: 'low', name: tt('低顶', 'Low-top'), H: 2.5, roll: 0.8, d: tt('重心低，过弯侧倾最小，钻树下、过门架都从容。车里得弯腰。', 'Low centre of gravity and the least body roll; slips under trees and gantries with ease. You have to stoop inside.') },
    { id: 'high', name: tt('高顶', 'High-top'), H: 2.8, roll: 1, d: tt('车里能站直，侧窗更高，是最常见的房车样子。', 'You can stand up inside and the side windows sit higher. The classic camper shape.') },
    { id: 'brow', name: tt('眉檐', 'Alcove'), H: 3.05, roll: 1.2, d: tt('车头上方多出一段睡铺和三面小窗，最好认；最高，过弯晃得也最明显。', 'A sleeping bunk and three little windows above the cab: the easiest to recognise. Tallest, and it sways the most in corners.') }] };
  const PAINTS = G.PAINTS = [
    { id: 'mist', name: tt('雾蓝', 'Mist Blue'), c: '#6a98b8' }, { id: 'sage', name: tt('鼠尾草绿', 'Sage Green'), c: '#8fb08a' }, { id: 'persimmon', name: tt('柿子橙', 'Persimmon'), c: '#e58a4e' },
    { id: 'butter', name: tt('奶油黄', 'Butter Yellow'), c: '#ecc866' }, { id: 'berry', name: tt('莓果红', 'Berry Red'), c: '#cf6a6a' }, { id: 'lilac', name: tt('暮紫', 'Dusk Lilac'), c: '#9a8fc0' }, { id: 'teal', name: tt('湖青', 'Lake Teal'), c: '#5fa6a2' }, { id: 'sand', name: tt('沙米', 'Sand Beige'), c: '#d8c3a0' }
  ];
  const cream = hex('#f6ead2'), creamD = hex('#e9dabd'), dark = hex('#35313a'), grey = hex('#8a8f96'), greyL = hex('#c5c8cc'), wood = hex('#c99a66'), woodD = hex('#a67c52'), orange = hex('#ea7a3c'), seat = hex('#7c9a92'), dash = hex('#5a5560');

  /* 驾驶舱门（两侧各一扇，前铰链）：车门打开时单独画、绕铰链转；关着时直接并进车身网格，不多花绘制次数。
     DOOR.z0..z1 是门的前后沿，铰链在前沿 (s·hw, z1)。 */
  const DOOR = VAN.DOOR = { z0: 0.42, z1: 1.95, hz: 1.93, hw: 1.05, open: 1.15 };
  const pw = [0.94, 0.94, 0.94];
  function doorParts(s, P, F, GL) {
    const S = VAN.SILL, hw = DOOR.hw, zc = (DOOR.z0 + DOOR.z1) / 2, zl = DOOR.z1 - DOOR.z0;
    P.box(s * (hw - 0.03), (0.5 + S) / 2, zc, 0.06, S - 0.5, zl, pw);                                  // 门板（车漆）
    F.box(s * (hw - 0.068), 0.98, zc - 0.02, 0.016, 0.56, zl - 0.14, creamD);                           // 门内饰板，开门时看得见
    F.box(s * (hw - 0.075), 1.3, zc - 0.05, 0.03, 0.05, 0.8, wood);                                     // 内拉手扶条
    F.box(s * hw, S - 0.05, zc, 0.03, 0.09, zl, orange);                                                // 腰线（门上那段）
    F.box(s * (hw + 0.01), 1.0, 0.42, 0.02, 0.9, 0.025, dark); F.box(s * (hw + 0.01), 1.0, 1.9, 0.02, 0.9, 0.025, dark); // 门缝
    F.box(s * (hw + 0.02), 1.22, 0.62, 0.03, 0.05, 0.2, greyL);                                         // 门把
    F.box(s * (hw - 0.01), 2.21, 0.99, 0.045, 0.04, 1.0, cream); F.box(s * (hw - 0.01), (S + 2.22) / 2, 0.5, 0.045, 2.22 - S, 0.04, cream); // 窗框
    F.m = M.seg([s * (hw - 0.01), S, 1.92], [s * (hw - 0.03), 2.22, 1.5], 0.045, 0.04); F.box(0, 0, 0, 1, 1, 1, cream); F.m = null;
    GL.quad([s * hw, S, 0.49], [s * hw, S, 1.93], [s * (hw - 0.03), 2.22, 1.5], [s * hw, 2.22, 0.49], hex('#cfeef2')); // 驾驶舱侧窗
  }
  function buildDoor(s) { const P = new Geo(), F = new Geo(), GL = new Geo(); doorParts(s, P, F, GL); return { paint: P.build(), fixed: F.build(), glass: GL.build() }; }

  /* 中门（右侧 −x 滑门，#186）：门洞在两根立柱之间 z0..z1、地板到窗上梁 2.22 m。开门时先往外让 out，再顺着车身往后滑 back。
     关着时和驾驶舱门一样并进车身网格；拉开时换成挖掉门的车身 + 单独画的门。门洞上沿（车里）挂一块水电仪表盘 GAUGE。 */
  const SLIDE = VAN.SLIDE = { z0: -0.86, z1: 0.27, out: 0.07, back: 1.08 };
  // 车厢里的机位：站在厨台前（+x），朝中门、略往车尾看
  // 竖屏（手机）：面板占下半屏，机位退到厨台上方、正对门洞，门顶的表落在上半屏
  VAN.INSIDE = { pos: [0.5, 1.8, 0.42], tgt: [-1.05, 1.86, -0.62], fov: 1.2, tall: { pos: [0.86, 1.78, -0.1], tgt: [-1.05, 1.5, -0.38], fov: 1.5 } };
  /* 生活区（#219 第 1 步）：副驾转椅中心、单腿小圆桌（放下时立在过道、副驾膝前；收起时竖着贴在厨台朝过道那一面）、坐姿第三人称机位。
     坐着时副驾转 180° 面朝车尾（−z），右手边是厨台和小圆桌，中门在左前方约 30°。
     第三人称机位：贴着厨台一侧（+x 墙）、厨台后沿上方，朝中门看、略偏车头——中门整个门洞在画面中间偏右，坐在转椅上、头朝中门的自己和桌上的杯子在左边。
     （首版放在主驾座椅上方、从背后看，离头只有 0.7 m，Q 版大头占了半屏、挡住门；第二版在右后角但离得还近。现在离头约 2.2 m，头高不到画面的 1/5，
     机位不越过淋浴间前沿 z −0.88，门洞后沿不被淋浴间挡住。）竖屏同一位置、更高、视角更广、往下看：门洞在上半屏，小桌在中间偏左。
     2026-12-12（#228，用户选定方案 A）：坐稳以后不画停在车尾那一侧、已经拉到底的中门门板（drawVan 里的 v.sit.noDoor），关门、开门的滑动过程照常画。
     对着 CI 截图看，画面右边那一大块其实是淋浴间和浴帘，门板在它后面，藏掉门板只让右后窗干净一些；门洞变宽靠的是机位：
     电脑机位从 2.2 m 降到 1.95 m、视角从 1.45 收到 1.18、再往车头偏一点，门洞占画面宽约 1/3（原来 21%），门顶高过地平线，门外看得到远处的营地而不只是脚下的地；
     机位低了以后头的包围盒反而矮一点（约 21%，上限 22% 不变）。竖屏视角从 1.95 放到 2.05、少往下看一点，头连头发整个在画面里。
     坐标都是车身本地，三种车身相同。 */
  VAN.SIT = { seat: { x: -0.45, z: 0.86 }, table: { x: -0.15, y: 1.18, z: 0.35, r: 0.225 }, stow: { x: 0.415, y: 1.0, z: -0.2 }, floor: 0.56,
    cam: { pos: [0.92, 1.95, -0.9], tgt: [-0.61, 1.52, 0.39], fov: 1.18 }, tall: { pos: [0.93, 2.25, -0.9], tgt: [-0.78, 1.23, 0.13], fov: 2.05 } };
  const GAUGE = VAN.GAUGE = { x: -0.968, y: 2.315, z: -0.3, h: 0.16, l: 0.62 };
  function slideParts(P, F, GL) {
    const S = VAN.SILL, hw = 1.05, z0 = SLIDE.z0, z1 = SLIDE.z1, zc = (z0 + z1) / 2, zl = z1 - z0;
    P.box(-(hw - 0.03), (0.5 + S) / 2, zc, 0.06, S - 0.5, zl, pw);                                       // 门板（车漆）
    F.box(-(hw - 0.068), 0.98, zc, 0.016, 0.56, zl - 0.12, creamD);                                      // 门内饰板
    F.box(-hw, S - 0.05, zc, 0.03, 0.09, zl, orange);                                                    // 腰线（门上那段）
    F.box(-(hw - 0.03), (S + 2.22) / 2, -0.75, 0.06, 2.22 - S, 0.22, cream);                             // 门后沿立柱
    F.box(-(hw + 0.01), 1.36, z0 + 0.01, 0.02, 1.72, 0.025, dark); F.box(-(hw + 0.01), 1.36, z1 - 0.01, 0.02, 1.72, 0.025, dark); // 门缝
    F.box(-(hw + 0.02), 1.22, 0.14, 0.03, 0.05, 0.2, greyL); F.box(-(hw - 0.09), 1.22, 0.12, 0.03, 0.05, 0.16, wood); // 外拉手、内拉手
    GL.quad([-hw, S, -0.64], [-hw, S, z1], [-hw, 2.22, z1], [-hw, 2.22, -0.64], hex('#cfeef2'));          // 门上的窗
  }
  function buildSlide() { const P = new Geo(), F = new Geo(), GL = new Geo(); slideParts(P, F, GL); return { paint: P.build(), fixed: F.build(), glass: GL.build() }; }

  // 出发页「尺寸」的预览车：车头、驾驶舱、中门不动，中门以后那一段按车长伸缩，后轮和轮拱跟轴距走。dL = 车长 − 5.6
  const ZS = SLIDE.z0, tailZ = (z, dL) => z >= ZS ? z : z <= -2.8 ? z - dL : ZS + (z - ZS) * (2.8 + ZS + dL) / (2.8 + ZS);
  VAN.tail = (d, dL) => { const o = new Float32Array(d); for (let i = 2; i < o.length; i += 10) o[i] = tailZ(o[i], dL); return o; };
  G.previewVan = function (d, old) {
    const R = G.R, dL = d.L - VAN.L; if (old) for (const k of ['paint', 'fixed', 'glass', 'tl', 'tr']) R.free(old[k]);
    const m = buildVan(d.H, true, true, { dL, ra: VAN.FA - d.WB }), t = (s) => { const q = new Geo(); for (const b of TURN(s)) q.box(...b, hex('#ffb13d')); return R.mesh(VAN.tail(q.d, dL)); };
    return Object.assign(m, { dL, ra: VAN.FA - d.WB, L: d.L, WB: d.WB, tl: t(1), tr: t(-1) });
  };
  const TURN = (s) => [[s * 0.98, 0.98, 2.77, 0.12, 0.2, 0.08], [s * 1.06, 1.08, 1.5, 0.03, 0.08, 0.18], [s * 0.9, 1.24, -2.81, 0.2, 0.14, 0.05]];

  function buildVan(H, doors, slide, pv) {
    const P = new Geo(), F = new Geo(), GL = new Geo();
    const S = VAN.SILL, T = H - 0.08, hw = 1.05, pd = [0.84, 0.84, 0.84];
    /* —— 车漆件（顶点为浅灰，靠 uTint 上色）—— */
    const side = (s, f) => s > 0 ? f(-2.8, DOOR.z0) : (f(-2.8, SLIDE.z0), f(SLIDE.z1, DOOR.z0));      // 右侧（−x）挖出中门那段
    for (const s of [-1, 1]) {
      side(s, (a, b) => P.box(s * (hw - 0.03), (0.5 + S) / 2, (a + b) / 2, 0.06, S - 0.5, b - a, pw));   // 侧板（舱门以后）
      if (doors) doorParts(s, P, F, GL);
      // 前翼子板随机盖下斜
      P.quad([s * hw, 0.5, 1.95], [s * hw, S, 1.95], [s * hw, 1.14, 2.76], [s * hw, 0.5, 2.76], pd);
    }
    P.box(0, (0.5 + S) / 2, -2.77, 2.1, S - 0.5, 0.06, pw);
    P.quad([-hw, S, 1.95], [hw, S, 1.95], [hw, 1.14, 2.76], [-hw, 1.14, 2.76], [1, 1, 1]);          // 机盖
    P.quad([-hw, 1.14, 2.76], [hw, 1.14, 2.76], [hw, 0.5, 2.8], [-hw, 0.5, 2.8], pd);                // 车鼻
    P.quad([-0.02, S + 0.012, 1.95], [0.02, S + 0.012, 1.95], [0.02, 1.152, 2.76], [-0.02, 1.152, 2.76], pd); // 机盖中脊
    /* —— 固定色件 —— */
    F.box(0, 0.41, -0.02, 2.02, 0.22, 5.5, dark);                                // 底裙
    F.box(0, 0.53, -0.4, 1.98, 0.06, 4.7, wood);                                 // 地板
    F.box(0, 0.56, 2.86, 2.14, 0.3, 0.14, grey); F.box(0, 0.56, -2.86, 2.14, 0.3, 0.14, grey); // 前后杠
    F.box(0, 0.86, 2.79, 1.0, 0.3, 0.05, dark); for (let k = 0; k < 3; k++) F.box(0, 0.78 + k * 0.08, 2.82, 0.92, 0.03, 0.03, greyL); // 进气格栅
    F.box(0, 1.02, 2.8, 0.34, 0.1, 0.04, greyL);                                 // 通用空椭圆环位
    F.box(0, 0.62, 2.94, 0.5, 0.16, 0.02, cream); F.box(0, 0.7, -2.94, 0.5, 0.16, 0.02, cream); // 牌照位（空白）
    for (const s of [-1, 1]) {
      side(s, (a, b) => F.box(s * hw, S - 0.05, (a + b) / 2, 0.03, 0.09, b - a, orange)); // 腰线（舱门、中门那段在门上）
      F.box(s * (hw + 0.002), 0.64, VAN.FA, 0.02, 0.62, 1.04, dark, { tx: 1, tz: 0.7 }); // 轮拱
      if (!pv) F.box(s * (hw + 0.002), 0.64, VAN.RA, 0.02, 0.62, 1.04, dark, { tx: 1, tz: 0.7 });
      // 后视镜：镜臂接 A 柱底端，镜壳竖长、镜面朝后（玩家车上镜面会换成实时后视画面）
      const MR = VAN.MIR; F.box(s * (hw + 0.1), S + 0.12, 1.88, 0.2, 0.05, 0.05, dark); F.box(s * MR.x, MR.y, MR.z + 0.045, MR.w + 0.04, MR.h + 0.05, 0.08, dark); F.box(s * MR.x, MR.y, MR.z, MR.w, MR.h, 0.01, hex('#9fb9c0'));
      // 上车身：窗上梁 + 立柱
      F.box(s * (hw - 0.03), (2.22 + T) / 2, -0.675, 0.06, T - 2.22, 4.25, cream);
      for (const z of s < 0 ? [-2.6, 0.38] : [-2.6, -0.75, 0.38]) F.box(s * (hw - 0.03), (S + 2.22) / 2, z, 0.06, 2.22 - S, z === -2.6 ? 0.4 : 0.22, cream);
      // A 柱
      F.m = M.seg([s * (hw - 0.05), S, 1.95], [s * (hw - 0.08), T, 1.45], 0.1, 0.1); F.box(0, 0, 0, 1, 1, 1, cream); F.m = null;
      // 天窗边梁
      F.box(s * 0.89, T, 0.05, 0.32, 0.08, 2.8, cream);
    }
    if (slide) slideParts(P, F, GL);                                              // 右侧滑门（中门）
    F.box(-(hw + 0.015), 0.56, -0.5, 0.02, 0.04, 2.0, grey);                      // 滑门下导轨
    // 中门门洞上沿的水电仪表盘（#186）：深色底板 + 三格槽，格里的读数在 drawVan 里按水电实时画
    { const g = GAUGE; F.box(g.x, g.y, g.z, 0.03, g.h, g.l, dark); F.box(g.x - 0.006, g.y + g.h / 2 + 0.012, g.z, 0.035, 0.024, g.l + 0.04, wood);
      for (let i = 0; i < 3; i++) F.box(g.x + 0.016, g.y + 0.045 - i * 0.045, g.z - 0.04, 0.004, 0.026, g.l - 0.17, hex('#4a4650')); }
    F.box(0, (2.22 + T) / 2, -2.77, 2.1, T - 2.22, 0.06, cream);                 // 后窗上梁
    F.box(0, S + 0.04, -2.77, 2.1, 0.08, 0.06, cream);
    for (const s of [-1, 1]) F.box(s * 0.87, (S + 2.22) / 2, -2.77, 0.36, 2.22 - S, 0.06, cream);
    F.box(0, T, -2.075, 2.1, 0.08, 1.45, cream);                                 // 后段实顶
    F.box(0, T, 1.375, 2.1, 0.08, 0.15, cream);                                  // 风挡上横梁
    F.box(0, T + 0.05, -2.075, 1.7, 0.03, 1.2, creamD);
    if (H > 3) {                                                                  // 眉檐：前伸厢体 + 两侧与顶部小窗
      F.box(0, (2.5 + T) / 2 + 0.04, 1.85, 2.04, T - 2.5 + 0.08, 0.8, cream, { tz: 0.8 });
      F.box(0, (2.5 + T) / 2 + 0.06, 2.2, 1.2, 0.26, 0.06, hex('#3f5564'));
      for (const s of [-1, 1]) F.box(s * 1.0, (2.5 + T) / 2 + 0.05, 1.85, 0.05, 0.24, 0.5, hex('#3f5564'));
    }
    // —— 内饰（都低于窗槛，天窗里看得见）——
    F.box(0, 1.2, 1.74, 1.96, 0.42, 0.44, dash); F.box(0, 1.43, 1.78, 1.96, 0.05, 0.4, hex('#6b6672'));
    F.box(0.45, 1.49, 1.72, 0.6, 0.2, 0.12, dash); F.box(0.45, 1.605, 1.72, 0.64, 0.03, 0.16, hex('#4a4650'));                 // 矮仪表罩，屏幕贴在后脸
    const NV = VAN.NAV; F.box(NV.x, NV.y, NV.z, 0.5, 0.33, 0.05, hex('#3a3640'), { m: M.rotY(NV.a) });                    // 中控大屏边框：微微转向左侧驾驶位
    F.box(NV.x, 1.43, 1.74, 0.16, 0.12, 0.1, hex('#3a3640'));                                                              // 屏幕底座，与屏同一中线
    // 流媒体内后视镜：挂在风挡上横梁，高车顶用长一点的镜杆，镜面高度不超过 2.24 m，座舱里看得见
    const MY = Math.min(T - 0.17, 2.24); F.box(0, (T + MY) / 2, 1.39, 0.04, T - MY, 0.04, dark); F.box(0, MY, 1.36, 0.38, 0.12, 0.05, dark); F.box(0, MY, 1.334, 0.34, 0.09, 0.005, hex('#2a3036'));
    for (const s of [-1, 1]) F.box(s * 0.7 - 0.05, 1.33, 1.53, 0.18, 0.07, 0.03, dark);
    F.m = M.seg([0.45, 1.32, 1.38], [0.45, 1.14, 1.7], 0.07, 0.07); F.box(0, 0, 0, 1, 1, 1, dark); F.m = null; // 转向柱接仪表台
    for (const sx of [0.45]) {   // 主驾座椅并进车身；副驾是转椅（#219），单独一份网格 MD.pseat，在 drawVan 里按转角画
      F.box(sx, 0.66, 0.85, 0.42, 0.2, 0.42, dark); F.box(sx, 0.84, 0.86, 0.52, 0.16, 0.5, seat);
      F.box(sx, 1.2, 0.58, 0.46, 0.6, 0.12, seat, { m: M.rotX(-0.1) }); F.box(sx, 1.58, 0.53, 0.26, 0.15, 0.09, G.mul3(seat, 0.9));
    }
    // 小厨台在中门对面（驾驶侧 +x），让出中门进出的过道（#186）
    F.box(0.72, 0.95, -0.2, 0.56, 0.78, 0.9, cream); F.box(0.72, 1.36, -0.2, 0.6, 0.05, 0.94, wood);                       // 小厨台
    F.box(0.6, 1.39, 0.08, 0.26, 0.02, 0.22, hex('#9aa3ab')); F.box(0.82, 1.46, 0.05, 0.03, 0.18, 0.03, greyL);            // 水槽、龙头
    // 台面上的锅和菜（#219）：拆成 MD.counter 单独画，坐在转椅上时收起来，免得挤在坐姿画面的前景里
    // 小淋浴间：中门后沿，帘子朝过道（#186）
    F.box(-0.66, 1.38, -1.08, 0.68, 1.64, 0.4, creamD); F.box(-0.31, 1.44, -1.08, 0.02, 1.36, 0.34, hex('#7fb8b4'));
    F.box(-0.31, 2.14, -1.08, 0.04, 0.03, 0.4, greyL); F.box(-0.6, 2.06, -0.87, 0.12, 0.05, 0.03, greyL);                  // 帘杆、花洒
    F.box(0, 0.8, -2.0, 1.9, 0.48, 1.44, creamD); F.box(0, 1.07, -2.0, 1.86, 0.1, 1.4, hex('#e9a35f')); F.box(0.55, 1.17, -2.5, 0.6, 0.14, 0.34, cream); F.box(-0.5, 1.17, -2.5, 0.6, 0.14, 0.34, cream);
    F.box(0, 1.14, -1.6, 1.86, 0.06, 0.5, hex('#d9764a'));
    /* —— 玻璃 —— */
    const gc = hex('#cfeef2');
    GL.quad([-0.97, S, 1.95], [0.97, S, 1.95], [0.94, T - 0.02, 1.45], [-0.94, T - 0.02, 1.45], gc);                      // 风挡
    for (const s of [-1, 1]) {
      GL.quad([s * hw, S, -2.4], [s * hw, S, -0.86], [s * hw, 2.22, -0.86], [s * hw, 2.22, -2.4], gc);
      if (s > 0) GL.quad([s * hw, S, -0.64], [s * hw, S, 0.27], [s * hw, 2.22, 0.27], [s * hw, 2.22, -0.64], gc);   // 右侧这扇窗在中门上
    }
    GL.quad([-0.69, S + 0.08, -2.8], [0.69, S + 0.08, -2.8], [0.69, 2.22, -2.8], [-0.69, 2.22, -2.8], gc);                 // 后窗
    GL.quad([-0.73, T + 0.03, -1.35], [0.73, T + 0.03, -1.35], [0.73, T + 0.03, 1.3], [-0.73, T + 0.03, 1.3], gc);         // 全景天窗
    if (pv) {
      for (const g of [P, F, GL]) g.d = Array.from(VAN.tail(g.d, pv.dL));
      for (const s of [-1, 1]) F.box(s * (hw + 0.002), 0.64, pv.ra, 0.02, 0.62, 1.04, dark, { tx: 1, tz: 0.7 });
    }
    return { H, paint: P.build(), fixed: F.build(), glass: GL.build() };
  }

  G.buildModels = function () {
    const MD = G.MD = {}; let g;
    // 四种车身：都关着 / 挖掉驾驶舱门 / 挖掉中门 / 都挖掉，开哪扇就换哪份，关着时不多花绘制次数
    MD.vans = VAN.VARIANTS.map(v => { const m = buildVan(v.H, true, true); m.cut = buildVan(v.H, false, true); m.cutS = buildVan(v.H, true, false); m.cutAll = buildVan(v.H, false, false); return m; });
    MD.slide = buildSlide();
    g = new Geo(); g.box(0.74, 1.46, -0.42, 0.16, 0.16, 0.16, hex('#d2523c')); g.box(0.62, 1.42, -0.2, 0.12, 0.08, 0.12, hex('#7fb069')); g.box(0.62, 1.49, -0.2, 0.2, 0.06, 0.2, hex('#9cc36b')); MD.counter = g.build();
    // 副驾转椅（#219）：原点在转轴（车身本地 x −0.45、z 0.86 的地板高度 0），各件和原来并在车身里时一样
    g = new Geo(); g.box(0, 0.66, -0.01, 0.42, 0.2, 0.42, dark); g.box(0, 0.84, 0, 0.52, 0.16, 0.5, seat);
    g.box(0, 1.2, -0.28, 0.46, 0.6, 0.12, seat, { m: M.rotX(-0.1) }); g.box(0, 1.58, -0.33, 0.26, 0.15, 0.09, G.mul3(seat, 0.9)); MD.pseat = g.build();
    // 单腿小圆桌的桌面（原点在桌面中心，直径约 0.45 m）；桌腿在 drawVan 里按放下的程度画
    g = new Geo(); g.cyl(0, -0.018, 0, VAN.SIT.table.r, VAN.SIT.table.r, 0.036, 18, wood, { cap: hex('#d8ab78') }); g.cyl(0, -0.04, 0, 0.05, 0.05, 0.012, 8, greyL); MD.table = g.build();
    // 茶杯（原点在杯底）：杯身、把手、茶面
    g = new Geo(); g.cyl(0, 0.04, 0, 0.032, 0.038, 0.08, 10, cream); g.box(0.045, 0.045, 0, 0.012, 0.045, 0.012, cream); g.cyl(0, 0.079, 0, 0.033, 0.033, 0.004, 10, hex('#b8782e')); MD.cup = g.build();
    MD.doors = [buildDoor(1), buildDoor(-1)];   // [驾驶侧(+x), 副驾侧(-x)]
    // 车轮（轴沿 X）
    g = new Geo(); g.cyl(0, 0, 0, VAN.R, VAN.R, 0.26, 14, hex('#2e2b32'), { axis: 'x', cap: hex('#3b3840') });
    g.cyl(0, 0, 0, 0.23, 0.23, 0.28, 10, greyL, { axis: 'x', cap: cream });
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.4; for (const s of [-1, 1]) g.box(s * 0.142, Math.cos(a) * 0.13, Math.sin(a) * 0.13, 0.02, 0.07, 0.07, hex('#6a6e76')); }
    for (const s of [-1, 1]) g.box(s * 0.145, 0, 0, 0.02, 0.1, 0.1, orange);
    MD.wheel = g.build();
    // 方向盘（XY 平面内，绕本地 Z 转）
    g = new Geo(); for (let k = 0; k < 10; k++) { const a = k / 10 * 6.283; g.box(Math.cos(a) * 0.2, Math.sin(a) * 0.2, 0, 0.14, 0.05, 0.05, dark, { m: M.rotZ(a + Math.PI / 2) }); }
    g.box(0, 0, 0, 0.4, 0.045, 0.03, hex('#55505c')); g.box(0, -0.1, 0, 0.045, 0.2, 0.03, hex('#55505c')); g.box(0, 0, -0.01, 0.1, 0.1, 0.05, orange); g.box(0, 0.2, 0.0, 0.06, 0.06, 0.06, cream);
    MD.steer = g.build();
    // 灯具（各自独立，好切亮灭）
    const lampBox = (list, c) => { const q = new Geo(); for (const b of list) q.box(b[0], b[1], b[2], b[3], b[4], b[5], c); return q.build(); };
    MD.lHead = lampBox([[0.7, 0.98, 2.79, 0.44, 0.2, 0.06], [-0.7, 0.98, 2.79, 0.44, 0.2, 0.06]], hex('#fff3cf'));
    MD.lTurnL = lampBox(TURN(1), hex('#ffb13d'));
    MD.lTurnR = lampBox(TURN(-1), hex('#ffb13d'));
    MD.lTail = lampBox([[0.9, 1.04, -2.81, 0.2, 0.22, 0.05], [-0.9, 1.04, -2.81, 0.2, 0.22, 0.05]], hex('#e8483c'));
    MD.lBrake = lampBox([[0.9, 0.84, -2.81, 0.2, 0.14, 0.05], [-0.9, 0.84, -2.81, 0.2, 0.14, 0.05], [0, 2.3, -2.82, 0.6, 0.07, 0.04]], hex('#ff5140'));
    MD.lRev = lampBox([[0.62, 0.84, -2.81, 0.16, 0.12, 0.05], [-0.62, 0.84, -2.81, 0.16, 0.12, 0.05]], hex('#ffffff'));
    MD.lDome = lampBox([[0, -0.14, -1.45, 0.3, 0.04, 0.18]], hex('#ffe2a8'));
    // 大灯光锥（加色）
    g = new Geo(); g.m = M.rotX(0.06);
    for (const s of [-1, 1]) g.cyl(s * 0.7, 0.98, 2.85 + 5.5, 0.12, 1.5, 11, 10, [1, 0.93, 0.74], { axis: 'z', noCap: true });
    g.m = null; for (let i = 0; i < g.d.length; i += 10) { const t = G.clamp((g.d[i + 2] - 2.85) / 11, 0, 1); g.d[i + 9] = 0.085 * (1 - t) * (1 - t); }
    MD.cone = g.build();
    // 挂饰（原点在挂点）与摇头小鸭
    g = new Geo(); g.box(0, -0.12, 0, 0.012, 0.24, 0.012, dark); g.box(0, -0.29, 0, 0.11, 0.11, 0.11, hex('#f3cf5a'), { m: M.rotZ(0.78) }); g.box(0, -0.4, 0, 0.03, 0.1, 0.03, orange); MD.charm = g.build();
    g = new Geo(); g.box(0, 0.05, 0, 0.12, 0.1, 0.14, hex('#f3cf5a')); MD.bobBody = g.build();
    g = new Geo(); g.box(0, 0.06, 0, 0.13, 0.12, 0.13, hex('#f3cf5a')); g.box(0, 0.05, 0.08, 0.07, 0.035, 0.06, orange); g.box(0.045, 0.085, 0.066, 0.02, 0.03, 0.01, dark); g.box(-0.045, 0.085, 0.066, 0.02, 0.03, 0.01, dark); MD.bobHead = g.build();
    // 单位盒（手臂、眼皮等，靠 uTint 上色）
    g = new Geo(); g.box(0, 0, 0, 1, 1, 1, [1, 1, 1]); MD.unit = g.build();
    g = new Geo(); g.box(0, 0.04, -0.004, 0.012, 0.085, 0.006, hex('#e5483c')); g.box(0, 0, -0.006, 0.022, 0.022, 0.008, dark); MD.needle = g.build();
    // 地面软影（夜里关掉阴影贴图时兜底）
    /* —— 升级件（按低顶 2.5 m 建，高顶用平移抬高）—— */
    const U = MD.up = {}, RT = 2.5;
    g = new Geo(); g.box(-1.12, RT - 0.26, -0.65, 0.14, 0.16, 2.6, cream); g.box(-1.12, RT - 0.26, 0.66, 0.16, 0.18, 0.06, orange); g.box(-1.12, RT - 0.26, -1.96, 0.16, 0.18, 0.06, orange); U.awningBox = g.build();
    // 展开的篷布：以帐盒线为原点向 -X 展开（本地 x 取 0..1，绘制时缩放）
    g = new Geo(); for (let k = 0; k < 6; k++) { const z0 = -1.95 + k * 0.433, z1 = z0 + 0.433, c = k % 2 ? cream : orange; g.quad([0, 0, z0], [0, 0, z1], [-1, -0.5, z1], [-1, -0.5, z0], c); }
    g.box(-1, -0.52, -0.65, 0.05, 0.05, 2.66, greyL); U.awningCloth = g.build();
    g = new Geo(); g.box(0, 0, 0, 0.05, 1, 0.05, greyL); U.pole = g.build();
    g = new Geo(); g.box(0, 0.62, 0, 0.9, 0.05, 0.6, wood); for (const a of [[-0.38, -0.24], [0.38, -0.24], [-0.38, 0.24], [0.38, 0.24]]) g.box(a[0], 0.3, a[1], 0.04, 0.6, 0.04, greyL);
    g.box(0.1, 0.74, 0, 0.14, 0.2, 0.14, hex('#ffd98a'), { e: 1 }); g.box(0.1, 0.86, 0, 0.18, 0.04, 0.18, dark); g.box(-0.22, 0.69, 0.1, 0.1, 0.1, 0.1, cream);
    for (const s of [-1, 1]) { g.box(0, 0.36, s * 0.75, 0.46, 0.05, 0.42, hex('#5fa6a2')); g.box(0, 0.62, s * 0.95, 0.46, 0.5, 0.05, hex('#5fa6a2'), { m: M.rotX(s * 0.15) }); for (const xx of [-0.2, 0.2]) g.box(xx, 0.18, s * 0.75, 0.03, 0.36, 0.36, greyL); }
    U.campSet = g.build();
    g = new Geo(); g.box(-1.1, 1.3, 1.9, 0.12, 0.2, 0.3, dark); g.m = M.seg([-1.12, 1.35, 1.92], [-1.13, RT + 0.05, 1.42], 0.11, 0.11); g.box(0, 0, 0, 1, 1, 1, dark); g.m = null; g.box(-1.13, RT + 0.14, 1.46, 0.2, 0.2, 0.26, hex('#4a4650')); g.box(-1.13, RT + 0.14, 1.6, 0.14, 0.14, 0.04, grey); U.snorkel = g.build();
    g = new Geo(); g.box(0, 0.72, 2.98, 1.9, 0.09, 0.09, dark); g.box(0, 1.16, 2.96, 1.2, 0.08, 0.08, dark); for (const s of [-1, 1]) { g.box(s * 0.58, 0.94, 2.97, 0.08, 0.5, 0.08, dark); g.box(s * 0.92, 0.6, 2.9, 0.08, 0.3, 0.2, dark); } g.box(0, 0.5, 2.96, 1.5, 0.1, 0.1, grey); U.bullbar = g.build();
    U.fog = lampBox([[0.34, 0.94, 3.02, 0.2, 0.2, 0.06], [-0.34, 0.94, 3.02, 0.2, 0.2, 0.06]], hex('#ffe08a'));
    g = new Geo(); g.box(0, RT + 0.06, -1.72, 1.6, 0.06, 0.62, hex('#2f4a78')); for (let k = 1; k < 4; k++) g.box(-0.8 + k * 0.4, RT + 0.095, -1.72, 0.02, 0.01, 0.62, hex('#7fa0d0')); g.box(0, RT + 0.095, -1.72, 1.6, 0.01, 0.02, hex('#7fa0d0')); g.box(0, RT + 0.02, -1.72, 1.66, 0.04, 0.68, greyL); U.solar = g.build();
    g = new Geo(); for (const s of [-1, 1]) { g.box(s * 0.82, RT + 0.2, -2.44, 0.05, 0.05, 0.64, dark); for (const z of [-2.73, -2.15]) g.box(s * 0.82, RT + 0.1, z, 0.05, 0.2, 0.05, dark); } for (const z of [-2.73, -2.15]) g.box(0, RT + 0.2, z, 1.7, 0.05, 0.05, dark);
    g.box(0, RT + 0.05, -2.44, 1.6, 0.04, 0.58, grey); g.cyl(0.15, RT + 0.24, -2.56, 0.16, 0.16, 1.2, 8, hex('#d2523c'), { axis: 'x', cap: cream }); g.box(-0.42, RT + 0.22, -2.3, 0.56, 0.28, 0.26, wood); g.box(0.4, RT + 0.2, -2.3, 0.44, 0.22, 0.24, hex('#5fa6a2')); U.rack = g.build();
    // 车顶探照灯：一根横杆架四盏圆角灯
    g = new Geo(); for (const s of [-1, 1]) g.box(s * 0.62, RT + 0.07, 1.22, 0.06, 0.16, 0.12, dark); g.box(0, RT + 0.12, 1.2, 1.44, 0.05, 0.07, dark); for (let k = 0; k < 4; k++) { g.box(-0.51 + k * 0.34, RT + 0.23, 1.24, 0.28, 0.22, 0.14, dark); g.box(-0.51 + k * 0.34, RT + 0.23, 1.31, 0.25, 0.19, 0.02, greyL); } U.search = g.build();
    U.searchL = lampBox([0, 1, 2, 3].map(k => [-0.51 + k * 0.34, RT + 0.23, 1.325, 0.21, 0.15, 0.02]), hex('#f4f8ff'));
    g = new Geo(); for (const z of [VAN.FA, VAN.RA]) for (const s of [-1, 1]) { g.box(s * 0.78, 0.62, z + 0.3, 0.07, 0.42, 0.07, hex('#f3cf5a')); g.box(s * 0.78, 0.62, z + 0.3, 0.1, 0.06, 0.1, dark); } U.shocks = g.build();

    /* —— Q 版方块人 —— */
    G.buildChar = function (p) {
      const c = {}; let q;
      const skin = hex(p.skin), hair = hex(p.hair), cap = hex(p.cap), top = hex(p.top), bot = hex(p.bot), shoe = hex(p.shoe || '#f4f0e6');
      q = new Geo();                                                   // 头：原点在脖子
      q.box(0, 0.26, 0, 0.56, 0.5, 0.52, skin);
      q.box(0.13, 0.27, 0.262, 0.075, 0.11, 0.02, hex('#3a2a2a')); q.box(-0.13, 0.27, 0.262, 0.075, 0.11, 0.02, hex('#3a2a2a'));
      q.box(0.145, 0.3, 0.27, 0.025, 0.035, 0.012, [1, 1, 1]); q.box(-0.115, 0.3, 0.27, 0.025, 0.035, 0.012, [1, 1, 1]);
      q.box(0.21, 0.16, 0.262, 0.09, 0.05, 0.015, hex('#f08f86')); q.box(-0.21, 0.16, 0.262, 0.09, 0.05, 0.015, hex('#f08f86'));
      q.box(0, 0.13, 0.262, 0.12, 0.03, 0.02, hex('#7a3a34')); q.box(0, 0.21, 0.275, 0.06, 0.05, 0.04, G.mul3(skin, 0.93));
      q.box(0, 0.3, -0.24, 0.62, 0.52, 0.14, hair); for (const s of [-1, 1]) { q.box(s * 0.29, 0.26, -0.02, 0.09, 0.5, 0.42, hair); q.box(s * 0.3, 0.02, -0.08, 0.14, 0.16, 0.3, hair); }
      q.box(0, 0.0, -0.24, 0.5, 0.14, 0.16, hair); q.box(0.18, 0.42, 0.24, 0.16, 0.1, 0.06, hair); q.box(-0.16, 0.44, 0.24, 0.2, 0.08, 0.06, hair);
      if (p.hat === 'beanie') { q.box(0, 0.56, 0, 0.6, 0.2, 0.56, cap, { tx: 0.85, tz: 0.85 }); q.box(0, 0.48, 0, 0.62, 0.08, 0.58, G.mul3(cap, 0.85)); q.box(0, 0.7, 0, 0.14, 0.12, 0.14, cream); }
      else if (p.hat === 'straw') { q.box(0, 0.5, 0, 0.9, 0.04, 0.86, cap); q.box(0, 0.58, 0, 0.5, 0.14, 0.48, cap, { tx: 0.9, tz: 0.9 }); q.box(0, 0.53, 0, 0.52, 0.04, 0.5, hex('#d2523c')); }
      else if (p.hat === 'santa') {   // 圣诞帽：白绒边、往一侧耷拉的帽尖、绒球；再加一把白胡子
        const fur = [0.97, 0.97, 0.95]; q.box(0, 0.5, 0, 0.66, 0.14, 0.62, fur); q.box(0, 0.65, -0.01, 0.56, 0.2, 0.52, cap, { tx: 0.72, tz: 0.72 }); q.box(0.1, 0.8, -0.05, 0.32, 0.18, 0.3, cap, { tx: 0.65, tz: 0.65, m: M.rotZ(-0.5) }); q.box(0.27, 0.8, -0.08, 0.24, 0.13, 0.15, cap, { m: M.rotZ(-0.75) }); q.box(0.36, 0.67, -0.09, 0.16, 0.16, 0.16, fur);
        q.box(0, 0.06, 0.25, 0.46, 0.16, 0.12, fur, { bx: 0.7 }); q.box(0, -0.04, 0.24, 0.3, 0.12, 0.1, fur, { bx: 0.6 }); for (const s of [-1, 1]) { q.box(s * 0.25, 0.12, 0.17, 0.08, 0.2, 0.2, fur); q.box(s * 0.075, 0.165, 0.29, 0.14, 0.055, 0.05, fur, { m: M.rotZ(s * -0.2) }); }
      }
      else { q.box(0, 0.56, -0.01, 0.6, 0.16, 0.56, cap, { tx: 0.9, tz: 0.9 }); q.box(0, 0.5, 0.36, 0.46, 0.045, 0.26, G.mul3(cap, 0.9)); q.box(0, 0.655, 0, 0.08, 0.04, 0.08, G.mul3(cap, 0.85)); }
      const D = { head: q.d }; c.head = q.build();
      q = new Geo(); q.box(0, 0.22, 0, 0.46, 0.44, 0.3, top); q.box(0, 0.03, 0, 0.48, 0.07, 0.32, G.mul3(top, 0.9)); q.box(0, 0.42, 0, 0.26, 0.05, 0.24, G.mul3(top, 0.9)); if (p.santa) { const fur = [0.97, 0.97, 0.95]; q.box(0, 0.02, 0, 0.51, 0.09, 0.35, fur); q.box(0, 0.25, 0.155, 0.09, 0.38, 0.02, fur); q.box(0, 0.15, 0, 0.48, 0.07, 0.32, hex('#33272a')); q.box(0, 0.15, 0.17, 0.12, 0.1, 0.02, hex('#f6c945')); } D.torso = q.d; c.torso = q.build();
      q = new Geo(); q.box(0, -0.08, 0, 0.21, 0.18, 0.25, bot); q.box(0, -0.15, 0, 0.215, 0.03, 0.255, [1, 1, 1]); q.box(0, -0.2, 0, 0.14, 0.08, 0.16, skin); q.box(0, -0.25, 0, 0.15, 0.05, 0.17, [1, 1, 1]); q.box(0, -0.3, 0.04, 0.18, 0.09, 0.3, shoe); D.leg = q.d; c.leg = q.build(); c.d = D;
      c.top = top; c.skin = skin; return c;
    };
    G.CHARS = [
      { skin: '#f2b48a', hair: '#8a4a2a', cap: '#cdb79a', top: '#d9c3a3', bot: '#2f7d5b', hat: 'cap' },          // 主角：米色帽衫 + 绿短裤
      { skin: '#f5c9a6', hair: '#3a2f2a', cap: '#e58a4e', top: '#5f8fb0', bot: '#3d4a66', hat: 'beanie' },
      { skin: '#d99a6c', hair: '#2a2424', cap: '#e8d08a', top: '#cf6a6a', bot: '#6a5a4a', hat: 'straw' },
      { skin: '#f0bd98', hair: '#b06a3a', cap: '#8fb08a', top: '#f0e2c2', bot: '#8a5a7a', hat: 'cap' },
      { skin: '#c98a60', hair: '#4a3628', cap: '#9a8fc0', top: '#ecc866', bot: '#4a6a7a', hat: 'beanie' }
    ];
    MD.chars = G.CHARS.map(G.buildChar);
  };

  /* 方块人的小图（好友记录用）：拿游戏里的同一份模型，在 CPU 上画成透明底的 PNG，站着招手。每个人物只画一次 */
  const pics = {};
  G.charPic = function (i) {
    if (pics[i]) return pics[i];
    try {
      const ch = G.MD.chars[i], W = 180, H = 234, K = 142, cv = document.createElement('canvas'), x = cv.getContext('2d'); cv.width = W; cv.height = H;
      const im = x.createImageData(W, H), px = im.data, zb = new Float32Array(W * H).fill(-1e9), view = M.chain(M.rotX(0.12), M.rotY(0.42)), hip = 0.34;
      const draw = (d, m) => { const t = M.chain(view, m), P = [];
        for (let v = 0; v < d.length; v += 30) {
          for (let k = 0; k < 3; k++) { const q = M.tp(t, d[v + k * 10], d[v + k * 10 + 1], d[v + k * 10 + 2]); P[k] = [W / 2 + q[0] * K, H - 14 - q[1] * K, q[2]]; }
          const n = M.td(t, d[v + 3], d[v + 4], d[v + 5]), l = Math.hypot(n[0], n[1], n[2]) || 1, sh = 0.74 + 0.3 * Math.max(0, (n[0] * -0.35 + n[1] * 0.6 + n[2] * 0.72) / l), [a, b, c] = P, ar = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); if (Math.abs(ar) < 1e-6) continue;
          const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))), x1 = Math.min(W - 1, Math.ceil(Math.max(a[0], b[0], c[0]))), y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))), y1 = Math.min(H - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
          for (let Y = y0; Y <= y1; Y++) for (let X = x0; X <= x1; X++) {
            const u = ((b[0] - X) * (c[1] - Y) - (b[1] - Y) * (c[0] - X)) / ar, w = ((c[0] - X) * (a[1] - Y) - (c[1] - Y) * (a[0] - X)) / ar, r = 1 - u - w; if (u < 0 || w < 0 || r < 0) continue;
            const z = u * a[2] + w * b[2] + r * c[2], o = Y * W + X; if (z <= zb[o]) continue; zb[o] = z;
            for (let k = 0; k < 3; k++) px[o * 4 + k] = Math.min(255, d[v + 6 + k] * sh * 255); px[o * 4 + 3] = 255;
          } } };
      const box = (m, col) => { const g = new Geo(); g.box(0, 0, 0, 1, 1, 1, col); draw(g.d, m); };
      draw(ch.d.torso, M.trans(0, hip, 0)); draw(ch.d.head, M.trans(0, hip + 0.44, 0));
      for (const s of [-1, 1]) { const hd = s < 0 ? [-0.52, 1.02, 0.12] : [0.33, 0.36, 0.03]; draw(ch.d.leg, M.trans(s * 0.115, hip, 0)); box(M.seg([s * 0.27, hip + 0.36, 0], hd, 0.13, 0.13), ch.top); box(M.chain(M.trans(hd[0], hd[1], hd[2]), M.scale(0.12, 0.12, 0.12)), ch.skin); }
      x.putImageData(im, 0, 0); return pics[i] = cv.toDataURL('image/png');
    } catch (e) { return ''; }   // 画不出来就不放图，文字照常
  };

  /* ---------- 画一个方块人 ----------
     base：脚底原点矩阵；pose：{sit, legL, legR, handL, handR(人物本地坐标), headYaw, headPitch, lean, pitch, blink, bob} */
  G.drawChar = function (ch, base, pose, glow) {
    const R = G.R, MD = G.MD, o = { emitAdd: glow || 0 };
    const hipY = 0.34 + (pose.bob || 0);
    const body = M.chain(base, M.trans(0, hipY, 0), M.rotY(pose.twist || 0), M.rotZ(pose.lean || 0), M.rotX(pose.pitch || 0));
    R.draw(ch.torso, body, o);
    const head = M.chain(body, M.trans(0, 0.44, 0), M.rotY(pose.headYaw || 0), M.rotX(pose.headPitch || 0), M.rotZ(pose.headRoll || 0));
    if (!pose.noHead) R.draw(ch.head, head, o);
    if (pose.blink && !pose.noHead) { for (const s of [-1, 1]) R.draw(MD.unit, M.chain(head, M.trans(s * 0.13, 0.275, 0.268), M.scale(0.09, 0.12, 0.02)), { tint: ch.skin, emitAdd: glow || 0 }); }
    for (const s of [-1, 1]) {
      const ang = s > 0 ? (pose.legL || 0) : (pose.legR || 0);
      R.draw(ch.leg, M.chain(base, M.trans(s * (0.115 + (pose.spread || 0)), hipY, 0), M.rotZ(s * (pose.splay || 0)), M.rotX(ang)), o);   // spread / splay：骑驯鹿时两腿分开
      const hand = s > 0 ? pose.handL : pose.handR;
      const sh = M.tp(body, s * 0.27, 0.36, 0), hd = hand ? M.tp(base, hand[0], hand[1], hand[2]) : M.tp(body, s * 0.31, 0.02, 0.03);
      const el = s < 0 && pose.elbowR ? M.tp(base, pose.elbowR[0], pose.elbowR[1], pose.elbowR[2]) : null;
      if (el) {   // 带肘的手臂（#256 抱吉他的右手）：上臂、小臂两段，肘上补一块盖住接缝；手跟着人物转，不按世界轴摆
        R.draw(MD.unit, M.seg(sh, el, 0.13, 0.13), { tint: ch.top, emitAdd: glow || 0 });
        R.draw(MD.unit, M.seg(el, hd, 0.12, 0.12), { tint: ch.top, emitAdd: glow || 0 });
        R.draw(MD.unit, M.chain(base, M.trans(pose.elbowR[0], pose.elbowR[1], pose.elbowR[2]), M.scale(0.13, 0.13, 0.13)), { tint: ch.top, emitAdd: glow || 0 });
        R.draw(MD.unit, M.chain(base, M.trans(hand[0], hand[1], hand[2]), M.scale(0.12, 0.12, 0.12)), { tint: ch.skin, emitAdd: glow || 0 });
        continue;
      }
      R.draw(MD.unit, M.seg(sh, hd, 0.13, 0.13), { tint: ch.top, emitAdd: glow || 0 });
      R.draw(MD.unit, M.chain(M.trans(hd[0], hd[1], hd[2]), M.scale(0.12, 0.12, 0.12)), { tint: ch.skin, emitAdd: glow || 0 });
      if (pose.thumbs) {   // 握方向盘：拇指从内侧搭在轮圈上，四指一道指缝
        const th = M.tp(base, (hand ? hand[0] : 0) - s * 0.062, (hand ? hand[1] : 0) + 0.052, (hand ? hand[2] : 0) - 0.012);
        R.draw(MD.unit, M.chain(M.trans(th[0], th[1], th[2]), M.rotY(base ? Math.atan2(base[8], base[10]) : 0), M.rotZ(s * 0.5), M.scale(0.05, 0.11, 0.055)), { tint: [ch.skin[0] * 1.05, ch.skin[1] * 1.03, ch.skin[2] * 1.0], emitAdd: glow || 0 });
        const kn = M.tp(base, (hand ? hand[0] : 0) + s * 0.012, (hand ? hand[1] : 0) + 0.02, (hand ? hand[2] : 0) + 0.063);
        R.draw(MD.unit, M.chain(M.trans(kn[0], kn[1], kn[2]), M.rotY(base ? Math.atan2(base[8], base[10]) : 0), M.scale(0.1, 0.012, 0.01)), { tint: [ch.skin[0] * 0.78, ch.skin[1] * 0.72, ch.skin[2] * 0.7], emitAdd: glow || 0 });
      }
    }
  };

  /* ---------- 画一辆房车 ----------
     v：{x,y,z,yaw, bodyY,pitch,roll, wheelY[4], steer, spin, variant, paint[3], up{}, awning(0..1), door[2](0..1，驾驶侧/副驾侧), lights{head,tail,brake,rev,tl,tr,dome}, glow} */
  G.drawVan = function (v) {
    const R = G.R, MD = G.MD, pv = v.pv || null, mdl = pv || MD.vans[v.variant], H = mdl.H, dH = H - 2.5, RA = pv ? pv.ra : VAN.RA;   // pv：出发页的预览车，门都关着
    const root = M.chain(M.trans(v.x, v.y, v.z), M.rotY(v.yaw));
    const body = M.chain(root, M.trans(0, v.bodyY || 0, 0), M.rotX(-(v.pitch || 0)), M.rotZ(v.roll || 0));
    v.bodyM = body; v.rootM = root;
    const L = v.lights || {}, night = v.night || 0;
    // 舱门：关着就画整车一份网格；任一扇开着才换成“挖掉门”的车身 + 单独的门，门绕前沿铰链往外转
    const dr = v.door, opened = dr && (dr[0] > 0.001 || dr[1] > 0.001), sk = v.slide || 0, shell = pv ? pv : sk > 0.001 ? (opened ? mdl.cutAll : mdl.cutS) : opened ? mdl.cut : mdl, emit = 0.25 + 0.75 * (L.dome || 0), ga = 0.26 + 0.1 * night;
    R.draw(shell.paint, body, { tint: v.paint });
    R.draw(shell.fixed, body, { emitMul: emit });
    R.draw(shell.glass, body, { pass: 'a', alpha: ga, shadow: false });
    if (opened) for (let i = 0; i < 2; i++) {
      const s = i ? -1 : 1, k = dr[i], a = VAN.DOOR.open * (1 - (1 - k) * (1 - k)), hx = s * VAN.DOOR.hw, hz = VAN.DOOR.hz;   // 开门先快后缓，关门先缓后“砰”
      const m = k > 0.001 ? M.chain(body, M.trans(hx, 0, hz), M.rotY(-s * a), M.trans(-hx, 0, -hz)) : body, D = G.MD.doors[i];
      R.draw(D.paint, m, { tint: v.paint }); R.draw(D.fixed, m, { emitMul: emit }); R.draw(D.glass, m, { pass: 'a', alpha: ga, shadow: false });
    }
    // 坐在生活区里（v.sit.noDoor，#219 #228）：门板拉到底、停稳了就不画；只要在滑（关门、开门途中）就照常画
    const parked = !!(v.sit && v.sit.noDoor) && sk >= 1; v.slideHid = parked;
    if (sk > 0.001 && !parked) {   // 中门：先往外让，再顺着车身往后滑
      const D = MD.slide, e = 1 - (1 - sk) * (1 - sk), m = M.chain(body, M.trans(-VAN.SLIDE.out * Math.min(1, e * 4), 0, -VAN.SLIDE.back * e));
      R.draw(D.paint, m, { tint: v.paint }); R.draw(D.fixed, m, { emitMul: emit }); R.draw(D.glass, m, { pass: 'a', alpha: ga, shadow: false });
    }
    // 副驾转椅（#219）：所有车都画（它不再并进车身网格）；玩家的车带 v.sit = { sw 转椅 0..1, tb 小桌 0..1 }，别的车转角 0、不画小桌
    const SI = v.sit, ST = VAN.SIT;
    R.draw(MD.pseat, M.chain(body, M.trans(ST.seat.x, 0, ST.seat.z), M.rotY(SI ? SI.sw * Math.PI : 0)), { emitMul: emit });
    if (!(SI && SI.hide)) R.draw(MD.counter, body, { emitMul: emit });   // 台面上的锅和菜；坐着时（v.sit.hide）收起来
    if (SI) {   // 小桌：收起时竖着贴在厨台侧面；放下时转平、挪到过道，桌腿最后伸到地板
      const k = G.smooth(0, 1, SI.tb), T0 = ST.stow, T1 = ST.table, tp = [G.lerp(T0.x, T1.x, k), G.lerp(T0.y, T1.y, k), G.lerp(T0.z, T1.z, k)];
      R.draw(MD.table, M.chain(body, M.trans(tp[0], tp[1], tp[2]), M.rotZ((1 - k) * Math.PI / 2)), { emitMul: emit });
      const lg = G.clamp((SI.tb - 0.6) / 0.4, 0, 1); if (lg > 0) R.draw(MD.unit, M.chain(body, M.seg([tp[0], tp[1] - 0.04, tp[2]], [tp[0], tp[1] - 0.04 - (tp[1] - 0.04 - ST.floor) * lg, tp[2]], 0.045, 0.045)), { tint: [0.77, 0.78, 0.8], emitMul: emit });
      if (lg >= 1) R.draw(MD.unit, M.chain(body, M.trans(tp[0], ST.floor + 0.01, tp[2]), M.scale(0.26, 0.02, 0.26)), { tint: [0.55, 0.56, 0.6], emitMul: emit });
    }
    // 中门顶的水电仪表盘：门开着或人在车里时才画读数（三根发光条），平时只是一块深色底板
    if (v.gauge) {
      const g = VAN.GAUGE, L0 = g.l - 0.17, cols = [[0.42, 0.78, 0.76], [0.72, 0.7, 0.76], [0.98, 0.8, 0.4]];
      for (let i = 0; i < 3; i++) { const k = G.clamp(v.gauge[i], 0, 1), w = Math.max(0.012, L0 * k);
        R.draw(MD.unit, M.chain(body, M.trans(g.x + 0.024, g.y + 0.045 - i * 0.045, g.z - 0.04 + L0 / 2 - w / 2), M.scale(0.006, 0.022, w)), { tint: cols[i], emitAdd: 0.85, shadow: false });
        R.draw(MD.unit, M.chain(body, M.trans(g.x + 0.024, g.y + 0.045 - i * 0.045, g.z + g.l / 2 - 0.055), M.scale(0.006, 0.03, 0.03)), { tint: cols[i], emitAdd: 0.5, shadow: false }); }
    }
    // 车轮：贴地，不跟车身摇
    const wp = [[VAN.TRACK, VAN.FA, 1], [-VAN.TRACK, VAN.FA, 1], [VAN.TRACK, RA, 0], [-VAN.TRACK, RA, 0]];
    for (let i = 0; i < 4; i++) {
      const w = wp[i], wy = (v.wheelY ? v.wheelY[i] : VAN.R);
      R.draw(MD.wheel, M.chain(root, M.trans(w[0], wy, w[1]), M.rotY(w[2] ? (v.steer || 0) : 0), M.rotX(v.spin || 0)));
    }
    // 灯
    const back = pv ? M.chain(body, M.trans(0, 0, -pv.dL)) : body;   // 车尾的灯跟着车尾走
    const lamp = (mesh, on, dim, at) => R.draw(mesh, at || body, { tint: on ? [1, 1, 1] : [dim, dim, dim], emitAdd: on ? 1 : 0, shadow: false });
    lamp(MD.lHead, L.head, 0.78); lamp(pv ? pv.tl : MD.lTurnL, L.tl, 0.55); lamp(pv ? pv.tr : MD.lTurnR, L.tr, 0.55);
    R.draw(MD.lTail, back, { tint: L.tail ? [1, 1, 1] : [0.6, 0.6, 0.6], emitAdd: L.tail ? 0.75 : 0, shadow: false });
    lamp(MD.lBrake, L.brake, 0.45, back); lamp(MD.lRev, L.rev, 0.6, back);
    if (L.dome) R.draw(MD.lDome, M.chain(body, M.trans(0, H, 0)), { emitAdd: 1, shadow: false });
    if (L.head && night > 0.15) R.draw(MD.cone, body, { pass: 'add', alpha: Math.min(1, night * 1.4) * (v.up && v.up.bullbar ? 1.25 : 1) });
    // 升级件
    const up = v.up || {}, U = MD.up, roof = M.chain(body, M.trans(0, dH, 0));
    if (up.awning) {
      R.draw(U.awningBox, roof);
      const k = v.awning || 0;
      if (k > 0.02) {
        const line = M.chain(roof, M.trans(-1.14, 2.5 - 0.22, 0));
        R.draw(U.awningCloth, M.chain(line, M.scale(2.5 * k, k, 1)));
        if (k > 0.6) {
          for (const z of [-1.9, 0.6]) { const top = M.tp(line, -2.5 * k, -0.5 * k, z), gy = G.W.h(top[0], top[2]); R.draw(MD.unit, M.seg([top[0], gy, top[2]], top, 0.05, 0.05), { tint: [0.77, 0.78, 0.8] }); }
          if (k > 0.98 && v.campSet) { const c = M.tp(root, -2.35, 0, -0.65); R.draw(U.campSet, M.chain(M.trans(c[0], G.W.h(c[0], c[2]), c[2]), M.rotY(v.yaw)), { emitMul: v.campLit != null ? v.campLit : night }); }
        }
      }
    }
    if (up.snorkel) R.draw(U.snorkel, roof);
    const roofB = pv ? M.chain(roof, M.trans(0, 0, -pv.dL)) : roof;
    if (up.solar) R.draw(U.solar, roofB);
    if (up.rack) R.draw(U.rack, roofB);
    if (up.search) { R.draw(U.search, roof); lamp(U.searchL, L.search, 0.7, roof); if (L.search && night > 0.15) R.draw(MD.cone, M.chain(roof, M.trans(0, 2.73, 1.33), M.rotY(L.searchA || 0), M.scale(0.8, 1, 1.5), M.trans(0, -0.98, -2.85)), { pass: 'add', alpha: Math.min(0.75, night) }); }
    if (up.bullbar) { R.draw(U.bullbar, body); lamp(U.fog, L.head, 0.7); }
    if (up.susp && !pv) R.draw(U.shocks, root);
    return body;
  };
})();
