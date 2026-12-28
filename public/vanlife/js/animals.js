/* Vanilo · 营地里的三只小动物（#162 第 0 步；用户 2026-12-11 在 #162「开始高优推进」，规格见 #162 主设计师评论）
   营地猫（橘白）：白天在家位水电桩边、车位边的阳光下趴着，伸懒腰、换个地方再趴；有露营者停在爱心车位时偶尔去车边蹲着；傍晚以后去火塘边的原木旁。
     你走近它抬头看你；你跑过去（Shift）它被吓跑几米。按 E「摸摸它」：你蹲下，它蹭手、打呼噜（气泡「呼噜…」），3 秒后自己走开。
   营地狗（土黄）：白天在主路两侧路肩上溜达、闻一闻、小跑、趴下；有人坐火塘边或你在弹吉他时过去趴在旁边；晚上趴在火塘外圈。
     你走着靠近时摇尾巴跑过来，跟你走一小段（最多 20 m，不出营地）。按 E「扔根树枝」：树枝落在前方 6～8 m，它跑去叼回来放到你脚边；连着 3 次后趴下喘气。
   松鼠：只在白天出现，在营地松林边两棵树之间的地上跳、蹲着啃东西。你走到 5 m 以内它就窜上最近的树，过几秒探头。
     地上有松果（按 E 捡），在松林边按 E 放下、退开，它下来叼走，带上树。
   规则：动物走营地步行网（路肩 x = ±3.8、火塘外圈），不在车道上停留；横穿车道前有车在开就等（G.Routines.yieldVan，和 #200 露营者同一条）。
     不进 G.dynCircles（车撞不到它、也不会被它拖慢）；绕开建筑、树、车身、你和走路的露营者（W.push + 车身圆）。
     车开过来一律跑开（#162 2026-12-06 用户确认）：离车头小于 6 m + 1.5 s × 车速时往车行进线两侧跑；喇叭 25 m 内立刻跑；
     兜底：哪一帧落在任何车身外扩 1 m 的范围里，就当帧挪到最近的车外安全点并扬一团草叶，画面上不和车重叠。开着的来访车在车头前有动物时停下等（同露营者）。
   不给金币、不加经验、不做收集；每种动物每天第一次互动在路书写一行。统计 vl_pet_cat / vl_pet_dog / vl_pet_squirrel（只走 away.js 的 send）。
   数值都是提案值（#162 规格 + 本文件 K 表），手感调优按 AGENTS 第九节交给 claude-fable-5-2。
   随机数用自己的种子，不动 G.random，来访车的到达 / 离开序列和以前一样。
   动作打磨（用户 2026-12-12「动物跑动符合物理运动学；不要太机械死板」）：
     速度有加速度 / 减速度上限，不再一帧起步、一帧停住；只沿着自己的朝向走，转向有角速度上限（跑得越快拐得越缓），路线是弧线；跑着拐弯时身体往里倾。
     腿的摆动锁在真实走过的距离上（一个步态周期 = s0 + s1 × 速度 米），速度越快步幅越大、步频越高；走 → 小跑 → 奔跑换腿的先后；松鼠一跳一跳，跳几下停下来直起身看一看。
     起步后仰、刹住前倾，停下时晃一下再稳住；耳朵、尾巴、眼神各有各的随机节奏（用另一条随机序列 rc，不动决定去哪儿的那条 rng）。
     躲车、喇叭照旧立刻跑，受惊时用更大的加速度（GAIT.rush），到躲避点之前不减速。
   声音（#242，用户 2026-12-12「补充宠物的音效」；合成在 audio.js 的 G.A.pet，这里只管什么时候叫、多大声）：
     狗：车开过来，起跑的那一下先「汪汪」两声；开始跟你走时一声轻的「汪」；放下树枝时呼一口气、尾巴拍地；跑起来（≥ 3 m/s）爪子点地，跟步态同步，很轻。
     猫：被喇叭吓跑时「嘶」；被你跑着冲过来吓到时短促的一声；趴着 / 蹲着时隔一阵「喵」一声，你走到跟前也可能「喵」一声。
     松鼠：受惊上树（你走近、车来、喇叭）时一串「吱吱」。夜里回树、叼松果上树不叫。
     规则：按到你（开车时是到你的车身）的距离衰减，增益 = (1 − 距离 ÷ 20)^1.3，20 m 外不播（爪子声 12 m）；同一只动物同一种叫声至少隔 6 秒（爪子声除外）；静音、页面在后台时不播；
     夜里音量 × 0.6，主动的叫声（喵）间隔加倍、走近时叫的概率减半。随机用第三条序列 rs，不动 rng / rc，动物去哪儿、怎么动和以前一样。 */
'use strict';
(function () {
  const M = G.M, clamp = G.clamp, TAU = Math.PI * 2;
  let rng = G.rng(16201), rcg = G.rng(16202);
  const rnd = () => rng();
  let rsg = G.rng(16203), sfxT = 0;   // 声音自己的随机序列；sfxT 是小动物过了多少秒（冷却按它算，快进时也对）
  const rs = () => rsg();
  const rc = () => rcg();   // 只管动作上的小随机（耳朵、尾巴、眼神、路上停一下），不影响去哪儿、待多久
  const K = {
    alert0: 6, alertK: 1.5, horn: 25, snapM: 1, fleeMin: 6.5,             // 躲车（#162 规则 1–4）
    catPet: 3, catScare: 4, catRun: 4.5,                                   // 猫：摸 3 秒；你跑着到 4 m 内被吓跑
    dogNear: 7, dogFollow: 20, dogCool: 45, stickMin: 6, stickMax: 8, tired: 3, tiredT: 22, stickR: 4, begT: 15,   // 狗
    sqFlee: 5, sqDown: 7, sqCone: 10, coneBack: 90                         // 松鼠：5 m 内上树、你退到 7 m 外再下来；放松果的范围；松果 90 秒后再长出来
  };
  // 运动学（都是提案值）：acc 起步加速度、brake 减速度、rush 受惊时的加速度（m/s²）；lat 拐弯时侧向加速度上限（m/s²，转弯半径 = v² / lat）；
  // pivot 慢走 / 原地转身的角速度上限（rad/s）；s0 + s1 × v = 一个步态周期走过的距离（m）；trot / run：换成小跑、奔跑的速度（m/s）；leg 腿长（m）
  const GAIT = {
    cat: { acc: 7, brake: 9, rush: 22, lat: 12, pivot: 7, s0: 0.3, s1: 0.16, trot: 1.6, run: 3.2, leg: 0.14 },
    dog: { acc: 6, brake: 8, rush: 20, lat: 11, pivot: 6, s0: 0.4, s1: 0.18, trot: 2.0, run: 3.8, leg: 0.3 },
    squirrel: { acc: 16, brake: 22, rush: 34, lat: 20, pivot: 11, s0: 0.22, s1: 0.12, trot: 99, run: 99, leg: 0.05 }
  };
  // 声音（#242，都是提案值）：far 听得见的最远距离（m）、pawFar 爪子声的、cool 同一只同一种叫声的最短间隔（s）、night 夜里的音量倍数、
  // meow0 + meow1 × 随机 = 猫两次主动「喵」之间的秒数（夜里 × 2）、nearR / nearP 你走到几米内、有多大机会「喵」一声（夜里概率减半）、pawV 跑多快才有爪子声（m/s）
  const SFX = { far: 20, pawFar: 12, cool: 6, night: 0.6, meow0: 25, meow1: 35, nearR: 3.5, nearP: 0.7, pawV: 3 };
  const ears = () => G.Me.mode === 'drive' ? G.Car : G.Me;   // 谁在听：走路 / 坐着是你自己，开车时是你的车（距离量到车身，不是车中心）
  // 让动物 a 出一声。返回 true = 这一声该响（过了静音、距离、冷却这几关，已交给 G.A.pet）；没响的不占冷却
  function sfx(a, name) {
    if (G.S.mute || document.hidden || a.hide) return false;
    const L = ears(), d = L === G.Car ? bodyDist(L, a.x, a.z) : Math.hypot(a.x - L.x, a.z - L.z), paw = name === 'paw', far = paw ? SFX.pawFar : SFX.far;
    if (!(d < far)) return false;
    if (!paw) { if (a.sfx[name] != null && sfxT - a.sfx[name] < SFX.cool) return false; a.sfx[name] = sfxT; }
    const gain = Math.pow(1 - d / far, 1.3) * (G.isNight() ? SFX.night : 1);
    if (G.A && G.A.pet) G.A.pet(name, +gain.toFixed(3), a.id);
    return true;
  }
  const RUSH_LAT = 1.4;   // 受惊时拐弯更急：侧向加速度上限 × 1.4
  const stride = (id, v) => GAIT[id].s0 + GAIT[id].s1 * v;
  const MOVING = { arriving: 1, leaving: 1, touring: 1, returning: 1 };
  const lane = (x, z) => Math.abs(x) < 2.7 && z > -31 && z < 18.5 && G.W.inCamp(x, z);   // 营地主路的两条车道（同 routines.js）
  const send = (ev) => { try { if (G.Away && G.Away.send) G.Away.send(ev); } catch (e) { /* 统计失败不影响游戏 */ } };
  // 站着转身：越接近越慢，角速度不超过 pivot（还在往前滑的时候同样受侧向加速度限制）
  const turn = (a, yaw, dt, k) => { const g = GAIT[a.id], d = G.angDiff(a.yaw, yaw), wMax = Math.min(g.pivot, g.lat / Math.max(a.v || 0, 0.05)), w = clamp(d * (k || 8), -wMax, wMax); a.yaw += Math.abs(w * dt) >= Math.abs(d) ? d : w * dt; };
  const day = () => !G.isNight();
  const evening = () => G.S.clock >= 17.5 || G.S.clock < 5;

  /* ---------- 车 ---------- */
  // 所有车（来访车 + 你的车）：x、z、朝向、速度、行进方向
  const VS = [];
  function vans() {
    VS.length = 0;
    for (const o of G.Guests.list) { if (o.st === 'empty') continue; VS.push({ x: o.x, z: o.z, yaw: o.yaw, v: MOVING[o.st] ? Math.abs(o.v || 0) : 0, dir: o.rev ? -1 : 1, o }); }
    const C = G.Car; VS.push({ x: C.x, z: C.z, yaw: C.yaw, v: Math.abs(C.v || 0), dir: (C.v || 0) < 0 ? -1 : 1, o: C, car: 1 });
    return VS;
  }
  const local = (v, x, z) => { const dx = x - v.x, dz = z - v.z, c = Math.cos(v.yaw), s = Math.sin(v.yaw); return [dx * c - dz * s, dx * s + dz * c]; };   // [横向, 沿车身]
  const world = (v, lx, lz) => { const c = Math.cos(v.yaw), s = Math.sin(v.yaw); return [v.x + lx * c + lz * s, v.z - lx * s + lz * c]; };
  const HW = 1.0, HL = 2.7;   // 车身半宽、半长（同 Routines.overlaps）
  // 点到车身矩形的距离（在车身里为 0）
  const bodyDist = (v, x, z) => { const l = local(v, x, z), ex = Math.max(0, Math.abs(l[0]) - HW), ez = Math.max(0, Math.abs(l[1]) - HL); return Math.hypot(ex, ez); };
  const inBody = (v, x, z, m) => { const l = local(v, x, z); return Math.abs(l[0]) <= HW + (m || 0) && Math.abs(l[1]) <= HL + (m || 0); };
  const VC = [];
  function vanCircles() { VC.length = 0; for (const v of vans()) { const s = Math.sin(v.yaw), c = Math.cos(v.yaw); for (const k of [-1.7, 0, 1.7]) VC.push({ x: v.x + s * k, z: v.z + c * k, r: 1.15 }); } return VC; }
  // 这一点能不能站：地形障碍推不动、不在任何车身外扩 m 里
  function clear(x, z, r, m) { const p = G.W.push(x, z, r); if (Math.hypot(p[0], p[1]) > 0.05) return false; for (const v of VS) if (inBody(v, x, z, m)) return false; return true; }

  /* ---------- 营地步行网（动物版）：两侧路肩 x = ±3.8、火塘外圈、水电桩边、车位之间的空当 ---------- */
  const NODES = {
    w0: [-3.8, -22], w1: [-3.8, -12], w2: [-3.8, -3], w3: [-3.8, 4], w4: [-3.8, 12], w5: [-3.8, 17],
    e0: [3.8, -20], e1: [3.8, -10], e2: [3.8, 0.6], e3: [3.8, 11], e4: [3.8, 17],
    pw: [-4.8, 19.8], pe: [4.8, 19.8], fw: [-3.4, 28.9], fe: [4.6, 27.0], fn: [1.5, 29.8],
    h1: [14.5, 3.6], h2: [13.4, 0.6], vs: [6.2, -3.4]
  };
  const EDGES = [['w0', 'w1'], ['w1', 'w2'], ['w2', 'w3'], ['w3', 'w4'], ['w4', 'w5'], ['w5', 'pw'], ['pw', 'pe'], ['pe', 'e4'], ['e4', 'e3'], ['e3', 'e2'], ['e2', 'e1'], ['e1', 'e0'],
    ['pw', 'fw'], ['pe', 'fe'], ['fe', 'fn'], ['fw', 'fn'], ['e2', 'h2'], ['h2', 'h1'], ['e2', 'vs'], ['h2', 'vs']];
  const ADJ = {}; for (const k in NODES) ADJ[k] = [];
  for (const [a, b] of EDGES) { const d = Math.hypot(NODES[a][0] - NODES[b][0], NODES[a][1] - NODES[b][1]); ADJ[a].push([b, d]); ADJ[b].push([a, d]); }
  const nearNode = (x, z) => { let b = null, bd = 1e9; for (const k in NODES) { const d = Math.hypot(NODES[k][0] - x, NODES[k][1] - z); if (d < bd) { bd = d; b = k; } } return b; };
  // 从 (x, z) 到 (tx, tz)：先到最近的网点，沿网走到离终点最近的网点，再到终点；两点很近就直走
  function route(x, z, tx, tz) {
    if (Math.hypot(tx - x, tz - z) < 5 && !(lane(x, z) !== lane(tx, tz))) return [[tx, tz]];
    const s = nearNode(x, z), t = nearNode(tx, tz), dist = {}, from = {}, done = {};
    for (const k in NODES) dist[k] = 1e9; dist[s] = 0;
    for (;;) { let u = null; for (const k in NODES) if (!done[k] && (u === null || dist[k] < dist[u])) u = k; if (u === null || dist[u] >= 1e9) break; done[u] = 1; if (u === t) break; for (const [v, d] of ADJ[u]) if (dist[u] + d < dist[v]) { dist[v] = dist[u] + d; from[v] = u; } }
    const out = []; for (let k = t; k; k = from[k]) { out.unshift(NODES[k].slice()); if (k === s) break; }
    out.push([tx, tz]);
    return out.filter((p, i) => i === 0 ? Math.hypot(p[0] - x, p[1] - z) > 0.3 : Math.hypot(p[0] - out[i - 1][0], p[1] - out[i - 1][1]) > 0.3);
  }

  /* ---------- 走 ---------- */
  // 朝 (tx, tz) 走一步：横穿车道前有车在开就等（最多 6 秒）；绕开障碍、车身、你和走路的露营者。到了返回 true
  // 只沿自己的朝向走：速度按加 / 减速度上限追目标速度，朝向按角速度上限转过去，所以起步、停下、拐弯都是缓的，路线是弧线。
  // o.flee：躲车（不等车、不在终点前减速、用 rush 加速度）；o.rush：受惊跑开（用 rush 加速度）；o.thru：路过的拐点，不减速
  function move(a, tx, tz, sp, dt, o) {
    o = o || {};
    const g = GAIT[a.id], dx = tx - a.x, dz = tz - a.z, d = Math.hypot(dx, dz), tol = o.tol || 0.12;
    if (d < tol) return true;
    a.mv = true;
    const ux = dx / d, uz = dz / d, rush = !!(o.flee || o.rush), la = 0.9 + a.v * a.v / (2 * g.brake), ax = a.x + ux * la, az = a.z + uz * la;   // 往前看：0.9 m + 刹车距离
    const wait = !o.flee && !lane(a.x, a.z) && lane(ax, az) && G.Routines.yieldVan(ax, az, 8) && (a.yw = (a.yw || 0) + dt) < 6;
    if (!lane(ax, az)) a.yw = 0; a.waiting = wait;
    const err = G.angDiff(a.yaw, Math.atan2(ux, uz)), ae = Math.abs(err), sn = ae > 1.57 ? 1 : Math.max(0.05, Math.sin(ae)), lat = g.lat * (rush ? RUSH_LAT : 1), slow = rush ? 0.3 : 0.12;
    // 目标速度：没对准方向时先慢（边转边起步）；目标落在转弯圈里面就降到拐得进去的速度；快到终点按减速度收住（留 0.3 m/s 蹭到位）
    let vT = 0;
    if (!wait && sp > 0) {
      vT = sp * (ae > 1.57 ? slow : Math.max(slow, Math.cos(ae)));
      vT = Math.min(vT, g.pivot * d / (2 * sn), Math.sqrt(lat * d / (2 * sn)));
      if (!o.flee && !o.thru) vT = Math.min(vT, Math.sqrt(0.09 + 2 * g.brake * Math.max(0, d - tol)));
    }
    a.v = Math.max(0, a.v + clamp(vT - a.v, -g.brake * dt, (rush ? g.rush : g.acc) * dt));
    // 转向：角速度上限 = min(原地转身, 侧向加速度 / 速度)
    const wMax = Math.min(g.pivot, lat / Math.max(a.v, 0.05));
    a.w = clamp(a.w + (clamp(err * 8, -wMax, wMax) - a.w) * Math.min(1, dt * 20), -wMax, wMax);
    const dy = a.w * dt; a.yaw += (dy > 0) === (err > 0) && Math.abs(dy) > ae ? err : dy;
    const hs = Math.sin(a.yaw), hc = Math.cos(a.yaw), st = a.v * dt;
    // 这一步里从目标边上路过（比 tol 近）也算到了
    const al = clamp(dx * hs + dz * hc, 0, st), cx = a.x + hs * al, cz = a.z + hc * al;
    if (Math.hypot(tx - cx, tz - cz) < tol) { a.x = cx; a.z = cz; return true; }
    let nx = a.x + hs * st, nz = a.z + hc * st;
    const push = (x, z, rad) => { const ex = nx - x, ez = nz - z, dd = Math.hypot(ex, ez), m = a.r + rad; if (dd < m && dd > 1e-4) { nx += ex / dd * (m - dd); nz += ez / dd * (m - dd); } };
    if (!o.free) {
      const p = G.W.push(nx, nz, a.r); nx += p[0]; nz += p[1];
      for (const c of vanCircles()) push(c.x, c.z, c.r);
      const Me = G.Me; if ((Me.mode === 'walk' || Me.mode === 'sit') && !o.me) push(Me.x, Me.z, 0.3);
      for (const e of G.Guests.list) if (e.st === 'parked' && e.rt && e.hx != null && !G.Routines.hidden(e)) push(e.hx, e.hz, 0.3);
    }
    if (wait || sp <= 0) a.stT = 0;   // 等车、路上停一下：不算卡住
    else { const nd = Math.hypot(tx - nx, tz - nz);
      if (nd < (a.best == null ? 1e9 : a.best) - 0.2) { a.best = nd; a.stT = 0; } else if ((a.stT = (a.stT || 0) + dt) > 3) { a.stT = 0; a.best = null; a.stuck = true; } }
    a.x = nx; a.z = nz;
    return false;
  }
  // 这一帧没人叫它走：顺着朝向按减速度滑到停（跑着到了地方不会一帧钉住）
  function coast(a, dt) {
    a.v = Math.max(0, a.v - GAIT[a.id].brake * dt); a.w *= Math.max(0, 1 - dt * 10); if (a.v <= 0) return;
    let nx = a.x + Math.sin(a.yaw) * a.v * dt, nz = a.z + Math.cos(a.yaw) * a.v * dt; const p = G.W.push(nx, nz, a.r); nx += p[0]; nz += p[1];
    a.x = nx; a.z = nz;
  }
  // 小动作（只影响画面）：耳朵隔几秒抖一下、尾巴偶尔甩一下、不走的时候换个方向看；起步后仰 / 刹住前倾用一根弹簧，停下时晃一下再稳住；跑着拐弯往里倾
  function life(a, dt) {
    a.lt += dt;
    if ((a.earN -= dt) <= 0) { a.earN = 2.5 + rc() * 7; a.ear = 1; a.earS = rc() < 0.5 ? -1 : 1; }
    a.ear = Math.max(0, a.ear - dt * 6);
    if ((a.tfN -= dt) <= 0) { a.tfN = 3 + rc() * 8; a.tf = 1; }
    a.tf = Math.max(0, a.tf - dt * 3.5);
    if ((a.gzN -= dt) <= 0) { a.gzN = 1.8 + rc() * 4.5; a.gzT = a.v > 1 || rc() < 0.3 ? 0 : (rc() - 0.5) * 1.6; }
    a.gz += (a.gzT - a.gz) * Math.min(1, dt * 5);
    const n = Math.max(1, Math.ceil(dt / 0.034)), h = dt / n, tg = clamp(-a.acc * 0.012, -0.13, 0.13);
    for (let i = 0; i < n; i++) { a.pv += ((tg - a.pp) * 160 - a.pv * 11) * h; a.pp = clamp(a.pp + a.pv * h, -0.25, 0.25); }
    const k = clamp((a.v - 1) / 2, 0, 1), bk = clamp(-a.w * a.v * 0.03, -0.28, 0.28) * k;
    a.bank += (bk - a.bank) * Math.min(1, dt * 9);
  }
  // 沿 a.path 走；卡住 3 秒就跳到下一个点（不硬挪进障碍）
  function follow(a, dt, sp) {
    if (!a.path || a.pi >= a.path.length) return true;
    const q = a.path[a.pi], last = a.pi === a.path.length - 1;
    // 闲逛的路上不是匀速直奔：步速每趟略有不同、慢慢起伏，隔几秒停下来看一看再走（不在车道上停；狗有事要去、猫傍晚去火塘时不停）
    if (a.st === 'go' && a.id !== 'squirrel' && !a.mood && !(a.id === 'cat' && evening())) {
      if (a.pauseT > 0) { a.pauseT -= dt; sp = 0; }
      else if ((a.pauseIn -= dt) <= 0) {
        const hx = a.x + Math.sin(a.yaw) * 2.5, hz = a.z + Math.cos(a.yaw) * 2.5;
        if (lane(a.x, a.z) || lane(hx, hz)) a.pauseIn = 1; else { a.pauseIn = 5 + rc() * 7; a.pauseT = 0.5 + rc() * 1.2; a.pauses++; a.gzT = (rc() < 0.5 ? -1 : 1) * (0.4 + rc() * 0.5); a.gzN = a.pauseT; sp = 0; }
      } else sp *= a.pace * (1 + 0.06 * Math.sin(a.lt * 0.9 + a.seed));
    }
    if (move(a, q[0], q[1], sp, dt, { tol: last ? 0.15 : 0.45, thru: !last })) { a.pi++; a.best = null; return a.pi >= a.path.length; }
    if (a.stuck) { a.stuck = false; a.pi++; return a.pi >= a.path.length; }
    return false;
  }
  const goTo = (a, x, z, st, sp) => { a.path = route(a.x, a.z, x, z); a.pi = 0; a.best = null; a.stuck = false; a.st = 'go'; a.next = st; a.goSp = sp; a.t = 0; a.pauseT = 0; a.pauseIn = 3 + rc() * 6; a.pace = 0.93 + rc() * 0.16; };

  /* ---------- 躲车 ---------- */
  // 离车头小于 6 + 1.5 × 车速，并且在车前（不是车后）：往车行进线的两侧跑。返回跑向的点或 null
  function threat(a) {
    let best = null;
    for (const v of VS) {
      if (v.v < 0.5) continue;
      const s = Math.sin(v.yaw) * v.dir, c = Math.cos(v.yaw) * v.dir, hx = v.x + s * HL, hz = v.z + c * HL, R = K.alert0 + K.alertK * v.v, d = Math.hypot(a.x - hx, a.z - hz);
      if (d > R) continue;
      const l = local(v, a.x, a.z), along = l[1] * v.dir;
      if (along < -HL - 0.5) continue;   // 车已经过去了
      const need = HW + a.r + 2.4;       // 跑到行进线外：车身半宽 + 自己 + 2.4 m
      if (Math.abs(l[0]) >= need && d > 3) continue;
      if (!best || d < best.d) best = { v, d, l };
    }
    if (!best) return null;
    const v = best.v, l = best.l, need = HW + a.r + 2.6;
    const side0 = Math.abs(l[0]) > 0.3 ? Math.sign(l[0]) : (Math.cos(v.yaw) * (a.x || 1e-3) >= 0 ? 1 : -1);   // 正对车头：往离营地主路中线远的那一侧（路肩）跑
    for (const side of [side0, -side0]) for (const extra of [0, 1.2, 2.4]) {
      const p = world(v, side * (need + extra), l[1] - v.dir * 0.5);   // 横着跑，稍微往车尾方向，不往前跑
      if (clear(p[0], p[1], a.r, 0.6)) return { x: p[0], z: p[1], sp: Math.max(K.fleeMin, v.v * 0.45), v };
    }
    const p = world(v, side0 * (need + 1), l[1]); return { x: p[0], z: p[1], sp: Math.max(K.fleeMin, v.v * 0.45), v };
  }
  // 兜底：落在车身外扩 1 m 里 → 当帧挪到最近的车外安全点，扬一团草叶 / 尘土
  function unstick(a) {
    for (let pass = 0; pass < 2; pass++) {
      let moved = false;
      for (const v of VS) {
        const m = v.v > 0.3 ? K.snapM : 0;   // 开着的车外扩 1 m；停着的车只要不在车身里（猫可以蹲在车边）
        if (!inBody(v, a.x, a.z, m)) continue;
        const l = local(v, a.x, a.z), sx = l[0] >= 0 ? 1 : -1, w = HW + m + a.r + 0.15, back = v.v > 0.5 ? -v.dir : (l[1] >= 0 ? 1 : -1);
        const opts = [[sx * w, l[1]], [-sx * w, l[1]], [sx * w, l[1] + back * 1.5], [-sx * w, l[1] + back * 1.5], [l[0], back * (HL + m + a.r + 0.15)], [sx * (w + 1.5), l[1]], [-sx * (w + 1.5), l[1]]];
        let p = null; for (const o of opts) { const q = world(v, o[0], o[1]); if (clear(q[0], q[1], a.r, m)) { p = q; break; } }
        if (!p) p = world(v, sx * (w + 0.5), l[1]);
        dust(a.x, a.z); if (a.snapLog && a.snapLog.length < 6) a.snapLog.push([a.st, v.car ? 'car' : v.o.p.id, +v.v.toFixed(1), +a.x.toFixed(1), +a.z.toFixed(1)].join(' ')); a.x = p[0]; a.z = p[1]; dust(a.x, a.z); a.snaps++; moved = true;
      }
      if (!moved) break;
    }
  }
  function dust(x, z) { const y = G.W.h(x, z) + 0.15; for (let k = 0; k < 7; k++) G.P.spawn({ x: x + (Math.random() - 0.5) * 0.4, y, z: z + (Math.random() - 0.5) * 0.4, vx: (Math.random() - 0.5) * 2, vy: 0.6 + Math.random() * 1.2, vz: (Math.random() - 0.5) * 2, grav: 3, life: 0.6, s0: 0.09, s1: 0.03, col: Math.random() < 0.5 ? [0.55, 0.72, 0.36] : [0.74, 0.66, 0.52], a: 0.9 }); }

  /* ---------- 三只动物 ---------- */
  const mk = (id, x, z, r) => ({ id, x, z, yaw: 0, r, st: 'idle', t: 0, dur: 0, walkT: 0, moving: false, spd: 0, path: null, pi: 0, h: 0, hide: false, snaps: 0, look: 0, fleeT: 0,
    v: 0, w: 0, acc: 0, odo: 0, mv: false,                                    // 速度（m/s）、角速度（rad/s）、这一帧的加速度、走过的总路程；walkT 是步态相位（2π = 一个周期）
    pp: 0, pv: 0, bank: 0, gz: 0, gzT: 0, gzN: 1 + rc() * 3, ear: 0, earS: 1, earN: 1 + rc() * 5, tf: 0, tfN: 2 + rc() * 6, lt: 0, seed: rc() * TAU,   // 小动作
    pauseT: 0, pauseIn: 4, pauses: 0, pace: 1, b0: 0, bLen: 1,
    sfx: {}, barked: false, pawN: 0, nearMe: false, meowN: 12 + rs() * 30 });   // 声音：每种叫声上一次的时刻、这一趟躲车叫过没有、爪子声数到第几下、你是不是在跟前、下一次主动「喵」还有几秒
  const A = { cat: null, dog: null, squirrel: null };
  const LIST = [];
  let SQ = null;   // 松鼠的两棵树、地上的落点、松果
  let ready = false;
  function setup() {
    const W = G.W;
    A.cat = mk('cat', NODES.h1[0], NODES.h1[1], 0.22); A.cat.st = 'lie'; A.cat.dur = 8; A.cat.yaw = 2.2;
    A.dog = mk('dog', NODES.w3[0], NODES.w3[1], 0.32); A.dog.st = 'sniff'; A.dog.dur = 2; A.dog.throws = 0; A.dog.cool = 0;
    // 松鼠：离营地中心（inCamp 的圆心 0, 8）20～32 m 的树，松树优先；第二棵在 3～14 m 外。
    // 规格写 20～27 m，那一圈里只有阔叶树（其中一棵在东侧围栏外）；最近的松林在火塘北边 30 m 左右，提案放宽到 32 m，待主设计师确认
    const c0 = [0, 8], dc = (t) => Math.hypot(t.x - c0[0], t.z - c0[1]);
    const cand = W.TREES.filter(t => dc(t) >= 20 && dc(t) <= 32 && !lane(t.x, t.z)).sort((a, b) => (a.pine ? 0 : 1) - (b.pine ? 0 : 1) || dc(a) - dc(b));
    const t1 = cand[0] || W.TREES.slice().sort((a, b) => dc(a) - dc(b))[0];
    const t2 = t1 && W.TREES.filter(t => t !== t1 && Math.hypot(t.x - t1.x, t.z - t1.z) > 3 && Math.hypot(t.x - t1.x, t.z - t1.z) < 14 && dc(t) > 14 && dc(t) < 34).sort((a, b) => (a.pine ? 0 : 1) - (b.pine ? 0 : 1) || Math.hypot(a.x - t1.x, a.z - t1.z) - Math.hypot(b.x - t1.x, b.z - t1.z))[0];
    const trees = [t1, t2].filter(Boolean);
    const ground = [], cones = [];
    for (const t of trees) { const toC = Math.atan2(c0[0] - t.x, c0[1] - t.z);
      for (let k = 0; k < 10; k++) { const ang = toC + (k / 10 - 0.5) * 2.6, r = 1.4 + (k % 3) * 0.9, x = t.x + Math.sin(ang) * r, z = t.z + Math.cos(ang) * r; if (clear0(x, z)) ground.push([x, z]); }
      for (const off of [-0.5, 0.55]) { const ang = toC + off, x = t.x + Math.sin(ang) * 2.4, z = t.z + Math.cos(ang) * 2.4; if (clear0(x, z)) cones.push({ x, z, gone: 0 }); } }
    if (trees.length === 2) { const m = [(trees[0].x + trees[1].x) / 2, (trees[0].z + trees[1].z) / 2]; if (clear0(m[0], m[1])) ground.push(m); }
    SQ = { trees, ground, cones, drop: null };
    const g0 = ground[0] || (t1 ? [t1.x + 1.5, t1.z] : [0, 40]);
    A.squirrel = mk('squirrel', g0[0], g0[1], 0.12); A.squirrel.st = 'nibble'; A.squirrel.dur = 3;
    A.stick = null;
    LIST.length = 0; LIST.push(A.cat, A.dog, A.squirrel);
    ready = true;
  }
  function clear0(x, z) { const p = G.W.push(x, z, 0.2); return Math.hypot(p[0], p[1]) < 0.05 && G.W.surface0(x, z).type !== 'water' && !lane(x, z) && !G.W.inMtn(x, z); }

  /* ---------- 猫 ---------- */
  const CAT_DAY = () => { const L = ['h1', 'h2']; const love = G.Guests.list.find(e => e.p.id === 'love' && e.st === 'parked'); if (love) L.push('vs'); return L; };
  const CAT_EVE = [[2.6, 28.4], [-1.7, 30.0]];
  function catWhere(a) { const W = G.W; if (Math.hypot(a.x - W.HOOK.x, a.z - W.HOOK.z) < 5) return 'hook'; if (Math.hypot(a.x - W.FIRE.x, a.z - W.FIRE.z) < 7) return 'fire'; for (const e of G.Guests.list) if (e.st === 'parked' && Math.hypot(a.x - e.x, a.z - e.z) < 5) return 'van'; return 'camp'; }
  function catPlan(a) {
    if (evening()) { const p = CAT_EVE[Math.hypot(a.x - CAT_EVE[0][0], a.z - CAT_EVE[0][1]) < 1.5 && rnd() < 0.3 ? 1 : 0]; if (Math.hypot(a.x - p[0], a.z - p[1]) < 1) { a.st = 'lie'; a.dur = 30 + rnd() * 40; a.t = 0; } else { a.st = 'stretch'; a.dur = 2.2; a.t = 0; a.then = p; } return; }
    const L = CAT_DAY(), here = nearNode(a.x, a.z), opts = L.filter(k => k !== here || Math.hypot(NODES[k][0] - a.x, NODES[k][1] - a.z) > 1.2);
    const k = opts[rnd() * opts.length | 0] || 'h1', p = NODES[k], off = k === 'vs' ? [0, 0] : [(rnd() - 0.5) * 0.8, (rnd() - 0.5) * 0.8];
    a.st = 'stretch'; a.dur = 2.2; a.t = 0; a.then = [p[0] + off[0], p[1] + off[1]]; a.atVan = k === 'vs';
  }
  function catTick(a, dt) {
    const Me = G.Me, dP = Math.hypot(Me.x - a.x, Me.z - a.z);
    a.look = Me.mode === 'walk' && dP < 5 ? Math.min(1, a.look + dt * 3) : Math.max(0, a.look - dt * 2);
    // 你跑着冲过来：吓跑几米
    if (Me.mode === 'walk' && a.st !== 'pet' && a.st !== 'flee' && dP < K.catScare && Me.sp > 4 && (Me.running || 0) > 0.5 && ((a.x - Me.x) * Math.sin(Me.yaw) + (a.z - Me.z) * Math.cos(Me.yaw)) > 0) {
      const ux = (a.x - Me.x) / (dP || 1), uz = (a.z - Me.z) / (dP || 1); let p = null;
      for (const r of [0, 0.7, -0.7, 1.4, -1.4]) { const c = Math.cos(r), s = Math.sin(r), vx = ux * c - uz * s, vz = ux * s + uz * c, x = a.x + vx * K.catRun, z = a.z + vz * K.catRun; if (clear(x, z, a.r, 0.8) && !lane(x, z) && G.W.inCamp(x, z)) { p = [x, z]; break; } }
      if (p) { a.st = 'flee'; a.fx = p[0]; a.fz = p[1]; a.fsp = 5; a.t = 0; a.scared = (a.scared || 0) + 1; G.UI.sayAt(() => [a.x, G.W.h(a.x, a.z) + 0.7, a.z], tt('喵！', 'Mrrow!'), 1.2); sfx(a, 'mew'); }
    }
    // 喵：趴着 / 蹲着时隔一阵叫一声；你走（不是跑）到跟前的那一下也可能叫一声。夜里间隔加倍、概率减半
    const calm = a.st === 'lie' || a.st === 'sit', near = Me.mode === 'walk' && dP < SFX.nearR;
    if (near && !a.nearMe && calm && Me.sp <= 4 && rs() < SFX.nearP * (G.isNight() ? 0.5 : 1)) sfx(a, 'meow');
    a.nearMe = near ? true : dP > SFX.nearR + 2.5 ? false : a.nearMe;
    if (calm && (a.meowN -= dt) <= 0) { a.meowN = (SFX.meow0 + rs() * SFX.meow1) * (G.isNight() ? 2 : 1); sfx(a, 'meow'); }
    a.t += dt;
    if (a.st === 'lie' || a.st === 'sit') { if (a.t > a.dur || (evening() && a.t > 2 && Math.hypot(a.x - G.W.FIRE.x, a.z - G.W.FIRE.z) > 7)) catPlan(a); }   // 天一擦黑就去火塘边
    else if (a.st === 'stretch') { if (a.t > a.dur) { goTo(a, a.then[0], a.then[1], a.atVan ? 'sit' : 'lie', 1.0); } }
    else if (a.st === 'go') { if (follow(a, dt, a.goSp || 1)) { a.st = a.next || 'lie'; a.t = 0; a.dur = a.st === 'sit' ? 12 + rnd() * 10 : evening() ? 40 + rnd() * 30 : 18 + rnd() * 20; } }
    else if (a.st === 'flee') { if (move(a, a.fx, a.fz, a.fsp, dt, { rush: 1 }) || a.stuck || a.t > 3) { a.stuck = false; a.st = 'sit'; a.dur = 3 + rnd() * 2; a.t = 0; } }
    else if (a.st === 'pet') {
      turn(a, Math.atan2(Me.x - a.x, Me.z - a.z), dt, 4);
      if (!a.purred && a.t > 0.4) { a.purred = 1; G.UI.sayAt(() => [a.x, G.W.h(a.x, a.z) + 0.75, a.z], tt('呼噜…', 'Purr…'), 2.4); G.A.play('pop'); }
      if (a.t > K.catPet) { a.purred = 0; catPlan(a); a.dur = 0.6; }   // 3 秒后自己走开
    }
    else catPlan(a);
  }
  function pet() {
    const a = A.cat, Me = G.Me; if (!a || a.st === 'pet' || a.st === 'flee') return false;
    a.st = 'pet'; a.t = 0; a.purred = 0; a.path = null;
    Me.yaw = Math.atan2(a.x - Me.x, a.z - Me.z); Me.emo = { k: 'pet', t: K.catPet, dur: K.catPet }; Me.vel = 0;
    const w = catWhere(a); note('cat', { w }); send('vl_pet_cat'); R.count.cat++;
    return true;
  }

  /* ---------- 狗 ---------- */
  const DOG_ROAM = ['w0', 'w1', 'w2', 'w3', 'w4', 'w5', 'pw', 'pe', 'e4', 'e3', 'e2', 'e1', 'e0'];
  const DOG_NIGHT = [-3.4, 28.9], DOG_GUITAR = [-1.6, 21.9];
  // 有露营者坐在火塘边（日程里的「坐火塘边」或来听琴）：趴到他旁边
  function fireBuddy() {
    const f = G.W.FIRE;
    for (const e of G.Guests.list) { if (e.st !== 'parked' || e.hx == null) continue; const s = e.rt && e.rt.q[e.rt.i]; const sitting = (e.rt && e.rt.what === 'fire' && s && s.k === 'do') || (e.act && e.act.listen && e.act.ph === 'do');
      if (sitting && Math.hypot(e.hx - f.x, e.hz - f.z) < 4) { const ang = Math.atan2(e.hx - f.x, e.hz - f.z) + 0.45; return [f.x + Math.sin(ang) * 4.3, f.z + Math.cos(ang) * 4.3]; } }
    return null;
  }
  function dogPlan(a) {
    a.mood = null;
    const gtr = G.Guitar && G.Guitar.on, buddy = !gtr && fireBuddy();
    const spot = gtr ? DOG_GUITAR : buddy ? buddy : G.isNight() ? DOG_NIGHT : null;
    if (spot) { a.mood = gtr ? 'guitar' : buddy ? 'buddy' : 'night';
      if (Math.hypot(a.x - spot[0], a.z - spot[1]) < 1) { a.st = 'lie'; a.t = 0; a.dur = a.mood === 'night' ? 60 : 12; } else goTo(a, spot[0], spot[1], 'lie', a.mood === 'night' ? 1.5 : 2.6); return; }
    const r = rnd();
    if (r < 0.22) { a.st = 'sniff'; a.t = 0; a.dur = 2 + rnd() * 2.5; return; }
    if (r < 0.34) { a.st = 'lie'; a.t = 0; a.dur = 8 + rnd() * 8; return; }
    const here = DOG_ROAM.indexOf(nearNode(a.x, a.z)), i0 = here < 0 ? 0 : here, step = (rnd() < 0.5 ? -1 : 1) * (1 + (rnd() * 3 | 0)), i = clamp(i0 + step, 0, DOG_ROAM.length - 1), p = NODES[DOG_ROAM[i === i0 ? (i0 ? i0 - 1 : 1) : i]];
    goTo(a, p[0] + (rnd() - 0.5) * 0.6, p[1] + (rnd() - 0.5) * 0.6, rnd() < 0.5 ? 'sniff' : 'lie', rnd() < 0.3 ? 3 : 1.5);
  }
  function dogTick(a, dt) {
    const Me = G.Me, walk = Me.mode === 'walk', dP = Math.hypot(Me.x - a.x, Me.z - a.z);
    a.cool = Math.max(0, (a.cool || 0) - dt); a.t += dt; a.wag = Math.max(0, (a.wag || 0) - dt);
    if (walk && dP < 9) a.wag = Math.max(a.wag, 0.5);
    // 跟你走一小段：你走着、在营地里、7 m 内，它没在忙；最多 20 m，不出营地
    const free = a.st === 'sniff' || a.st === 'go' || (a.st === 'lie' && !a.mood && !G.isNight());
    if (free && !a.mood && walk && dP < K.dogNear && Me.sp > 0.6 && !a.cool && G.W.inCamp(Me.x, Me.z) && !G.isNight()) { a.st = 'follow'; a.t = 0; a.fd = 0; a.lx = Me.x; a.lz = Me.z; G.UI.sayAt(() => [a.x, G.W.h(a.x, a.z) + 1.0, a.z], tt('汪！', 'Woof!'), 1.1); sfx(a, 'woof'); }
    if (a.st === 'follow') {
      a.wag = 1; a.fd += Math.hypot(Me.x - a.lx, Me.z - a.lz); a.lx = Me.x; a.lz = Me.z;
      const tx = Me.x - Math.sin(Me.yaw) * 1.5 + Math.cos(Me.yaw) * 0.7, tz = Me.z - Math.cos(Me.yaw) * 1.5 - Math.sin(Me.yaw) * 0.7, d = Math.hypot(tx - a.x, tz - a.z);
      if (a.fd > K.dogFollow || !walk || !G.W.inCamp(tx, tz) || !G.W.inCamp(Me.x, Me.z) || G.isNight()) { a.cool = K.dogCool; a.st = 'sniff'; a.t = 0; a.dur = 1.5; }
      else if (d > 0.4) move(a, tx, tz, clamp(d * 1.6, 1, 5), dt); else { a.moving = false; turn(a, Me.yaw, dt, 3); }
      return;
    }
    if (a.st === 'fetch') return fetchTick(a, dt);
    if (a.st === 'lie') { if (a.t > a.dur) { if (a.mood && ((a.mood === 'guitar' && G.Guitar && G.Guitar.on) || (a.mood === 'night' && G.isNight()) || (a.mood === 'buddy' && fireBuddy()))) { a.t = 0; } else dogPlan(a); }
      else if (!a.mood && ((G.Guitar && G.Guitar.on) || (G.isNight() && a.t > 2))) dogPlan(a); }
    else if (a.st === 'tired') { a.moving = false; if (a.t > K.tiredT) { a.throws = 0; dogPlan(a); } }
    else if (a.st === 'beg') { a.moving = false; a.wag = 1; turn(a, Math.atan2(Me.x - a.x, Me.z - a.z), dt, 4); if (a.t > K.begT || !walk || dP > 8) { a.throws = 0; a.cool = 10; dogPlan(a); } }   // 等 15 秒没人扔、你走远了：不玩了，「连着」重新算
    else if (a.st === 'sniff') { if (a.t > a.dur) dogPlan(a); }
    else if (a.st === 'go') { if (follow(a, dt, a.goSp || 1.5)) { a.st = a.next || 'sniff'; a.t = 0; a.dur = a.st === 'lie' ? (a.mood === 'night' ? 60 : a.mood ? 12 : 8 + rnd() * 8) : 2 + rnd() * 2; } }
    else if (a.st === 'flee') { if (move(a, a.fx, a.fz, a.fsp, dt, { rush: 1 }) || a.stuck || a.t > 3) { a.stuck = false; dogPlan(a); } }
    else dogPlan(a);
  }
  // 扔树枝：落在你前方 6～8 m（营地里、能站、不在车身边）；狗跑去叼回来放到你脚边
  function throwStick() {
    const a = A.dog, Me = G.Me; if (!a || a.st === 'fetch' || a.st === 'tired' || a.st === 'flee') return false;
    vans(); let L = null, LY = 0; const yaw0 = Me.yaw;   // 方向都按扔之前的朝向算；找到第一个能落的点就停（正前方能落就扔正前方）
    search: for (const r of [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1, 1.6, -1.6]) for (const d of [K.stickMax - rnd() * (K.stickMax - K.stickMin), K.stickMin]) {
      const yaw = yaw0 + r, x = Me.x + Math.sin(yaw) * d, z = Me.z + Math.cos(yaw) * d;
      if (G.W.inCamp(x, z) && clear(x, z, 0.3, 1.2) && G.W.surface0(x, z).type !== 'water') { L = [x, z]; LY = yaw; break search; } }
    if (!L) { G.UI.toast(tt('前面没地方扔，换个方向。', 'No room to throw that way; turn around.')); return false; }
    Me.yaw = LY;
    const y0 = Me.y + 1.3;
    A.stick = { x0: Me.x + Math.sin(Me.yaw) * 0.3, z0: Me.z + Math.cos(Me.yaw) * 0.3, y0, x: Me.x, z: Me.z, y: y0, tx: L[0], tz: L[1], t: 0, fly: 0.75, ph: 'hand', spin: 0 };
    Me.emo = { k: 'throw', t: 0.7, dur: 0.7 }; Me.vel = 0; G.A.play('step');
    a.st = 'fetch'; a.ph = 'wait'; a.t = 0; a.path = null; a.wag = 1; a.stuck = false;
    if (!a.throws) send('vl_pet_dog');
    R.count.dog++;
    return true;
  }
  function fetchTick(a, dt) {
    const S = A.stick, Me = G.Me; a.wag = 1;
    if (!S) { dogPlan(a); return; }
    if (a.ph === 'wait') { turn(a, Math.atan2(S.tx - a.x, S.tz - a.z), dt, 6); if (S.ph === 'ground') { a.ph = 'run'; a.t = 0; a.stuck = false; a.best = null; } return; }
    if (a.ph === 'run') { const got = move(a, S.x, S.z, 6, dt, { tol: 0.45 }) || Math.hypot(S.x - a.x, S.z - a.z) < 0.9; a.stuck = false;
      if (got) { a.ph = 'pick'; a.t = 0; } else if (a.t > 12) { S.drop = 1; S.left = 8; dogPlan(a); }   // 够不着（被围住）：不玩了，树枝留在地上
      return; }
    if (a.ph === 'pick') { a.moving = false; if (a.t > 0.45) { S.ph = 'mouth'; a.ph = 'back'; a.t = 0; a.stuck = false; a.best = null; } return; }
    if (a.ph === 'back') {
      const tx = Me.x + Math.sin(Me.yaw) * 0.9, tz = Me.z + Math.cos(Me.yaw) * 0.9;
      const dM = Math.hypot(Me.x - a.x, Me.z - a.z);   // 快到你跟前先慢下来，不冲过头
      if (move(a, tx, tz, clamp(1 + (dM - 1.3) * 2.5, 1, 4.5), dt, { tol: 0.35, me: 1 }) || dM < 1.3 || a.t > 16) { a.ph = 'drop'; a.t = 0; } return; }
    if (a.ph === 'drop') {
      a.moving = false; turn(a, Math.atan2(Me.x - a.x, Me.z - a.z), dt, 6);
      if (a.t > 0.5) { S.ph = 'ground'; S.x = a.x + Math.sin(a.yaw) * 0.45; S.z = a.z + Math.cos(a.yaw) * 0.45; S.y = G.W.h(S.x, S.z) + 0.03; S.drop = 1; S.left = 8;
        a.throws = (a.throws || 0) + 1; a.fetched = (a.fetched || 0) + 1; R.count.fetched++; note('dog', {});
        G.UI.sayAt(() => [a.x, G.W.h(a.x, a.z) + 1.0, a.z], a.throws >= K.tired ? tt('呼哧呼哧…', 'Pant, pant…') : tt('汪！', 'Woof!'), 1.4); sfx(a, 'huff');
        if (a.throws >= K.tired) { a.st = 'tired'; a.t = 0; } else { a.st = 'beg'; a.t = 0; } }   // 没扔够 3 次：蹲在你脚边摇尾巴，等下一根
    }
  }
  // 狗被吓跑（车开过来、喇叭）时嘴里叼着树枝：放在原地，按掉在地上的树枝照常过一会儿消失
  function dropStick(a) { const S = A.stick; if (a.st === 'fetch' && S && S.ph === 'mouth') { S.ph = 'ground'; S.x = a.x; S.z = a.z; S.y = G.W.h(a.x, a.z) + 0.03; S.drop = 1; S.left = 8; } else if (a.st === 'fetch' && S) { S.drop = 1; S.left = 8; } }   // v0.12.2：还没捡到就被吓跑，地上那根也照常消失
  function stickTick(dt) {
    const S = A.stick; if (!S) return;
    S.t += dt;
    if (S.ph === 'hand') { if (S.t > 0.3) { S.ph = 'fly'; S.t = 0; } }
    else if (S.ph === 'fly') { const k = Math.min(1, S.t / S.fly), gy = G.W.h(S.tx, S.tz) + 0.03; S.x = S.x0 + (S.tx - S.x0) * k; S.z = S.z0 + (S.tz - S.z0) * k; S.y = S.y0 + (gy - S.y0) * k + Math.sin(k * Math.PI) * 1.6; S.spin += dt * 14; if (k >= 1) { S.ph = 'ground'; S.x = S.tx; S.z = S.tz; S.y = gy; } }
    else if (S.ph === 'ground' && S.drop) { S.left -= dt; if (S.left <= 0 && A.dog.st !== 'fetch') A.stick = null; }
  }

  /* ---------- 松鼠 ---------- */
  const treeOf = (a) => { let b = null, bd = 1e9; for (const t of SQ.trees) { const d = Math.hypot(t.x - a.x, t.z - a.z); if (d < bd) { bd = d; b = t; } } return b; };
  // 爬多高：松树贴着最低一层枝下面（world.js 的 pine：枝从 1.0 × s 起，s = 树高 / 5.45），从外面看得见；阔叶树爬到树冠下
  const climbH = (t) => t.pine ? clamp(t.h / 5.45 - 0.4, 0.5, 1.1) : clamp(t.h * 0.3, 1.2, 2.2);
  const trunkPt = (t, x, z) => { const ang = Math.atan2(x - t.x, z - t.z); return [t.x + Math.sin(ang) * 0.34, t.z + Math.cos(ang) * 0.34, ang]; };
  // 松鼠在地上不是匀速跑：连跳 2～4 下，停 0.25～0.75 秒直起身看一看，再跳。返回这一帧想要的速度
  function burst(a, dt, sp, tx, tz) {
    if (a.pauseT > 0) { a.pauseT -= dt; return 0; }
    if (a.odo - a.b0 > a.bLen && Math.hypot(tx - a.x, tz - a.z) > 0.6) {
      a.b0 = a.odo; a.bLen = (2 + (rc() * 3 | 0)) * stride(a.id, sp);
      if (a.v > 0.5) { a.pauseT = 0.25 + rc() * 0.5; a.pauses++; a.gzT = (rc() < 0.5 ? -1 : 1) * (0.3 + rc() * 0.6); a.gzN = a.pauseT + 0.2; a.tf = 1; return 0; }   // 还没跳起来就不算
    }
    return sp;
  }
  function sqTick(a, dt) {
    const Me = G.Me, walk = Me.mode === 'walk' || Me.mode === 'sit', dP = walk ? Math.hypot(Me.x - a.x, Me.z - a.z) : 1e9;
    a.t += dt;
    if (!SQ.trees.length) { a.hide = true; return; }
    const night = G.isNight(), onTree = a.st === 'climb' || a.st === 'up' || a.st === 'down';
    // 夜里回树上不出现；天亮了从树上下来
    if (night && !onTree && a.st !== 'toTree') { const t = treeOf(a); a.tree = t; a.st = 'toTree'; a.t = 0; a.why = 'night'; }
    if (a.st === 'up' && night) { a.hide = true; return; }
    a.hide = false;
    // 你走到 5 m 以内：窜上最近的树
    if (!onTree && a.st !== 'toTree' && dP < K.sqFlee) { a.tree = treeOf(a); a.st = 'toTree'; a.t = 0; a.why = 'you'; a.sqFled = (a.sqFled || 0) + 1; sfx(a, 'chitter'); }
    if (a.st === 'toTree') {
      const t = a.tree, p = trunkPt(t, a.x, a.z);
      if (move(a, p[0], p[1], 5.5, dt, { tol: 0.12, flee: 1, free: 1 }) || Math.hypot(a.x - p[0], a.z - p[1]) < 0.15) { a.x = p[0]; a.z = p[1]; a.v = 0; a.w = 0; a.st = 'climb'; a.t = 0; }   // 一跃扑到树干上：往前的速度变成往上爬
      return;
    }
    if (a.st === 'climb') { const top = climbH(a.tree); a.walkT += dt * 12; a.h = Math.min(top, a.h + dt * 3.2); if (a.h >= top) { a.st = 'up'; a.t = 0; a.peek = 0; a.far = 0; if (a.carry) { a.carry = false; note('squirrel', {}); send('vl_pet_squirrel'); R.count.squirrel++; } } return; }
    if (a.st === 'up') {
      a.moving = false; a.peek = a.t > 2.5 ? Math.min(1, (a.peek || 0) + dt * 2) : 0;   // 过几秒探头
      const cone = SQ.drop && SQ.drop.ph === 'ground' ? SQ.drop : null;
      const away = cone ? Math.hypot(Me.x - cone.x, Me.z - cone.z) > 5 && dP > 5 : dP > K.sqDown;
      a.far = away && !night ? a.far + dt : 0;
      if (a.far > (cone ? 1.5 : 3)) { a.st = 'down'; a.t = 0; }
      return;
    }
    if (a.st === 'down') { a.walkT += dt * 12; a.h = Math.max(0, a.h - dt * 3); if (a.h <= 0) { a.st = 'nibble'; a.t = 0; a.dur = 0.8; const t = a.tree, ang = Math.atan2(a.x - t.x, a.z - t.z); a.x = t.x + Math.sin(ang) * 0.9; a.z = t.z + Math.cos(ang) * 0.9; } return; }
    // 地上：有松果就去叼；否则在两棵树之间跳、蹲着啃
    const cone = SQ.drop && SQ.drop.ph === 'ground' ? SQ.drop : null;
    if (cone && a.st !== 'cone' && a.st !== 'pick' && dP > 4) { a.st = 'cone'; a.t = 0; }
    if (a.st === 'cone') { if (!cone) { a.st = 'nibble'; a.dur = 1; return; } if (move(a, cone.x, cone.z, burst(a, dt, 3.2, cone.x, cone.z), dt, { tol: 0.25, free: 1 }) || a.t > 15) { a.st = 'pick'; a.t = 0; } return; }
    if (a.st === 'pick') { a.moving = false; if (a.t > 1.2) { SQ.drop = null; a.carry = true; a.tree = treeOf(a); a.st = 'toTree'; a.t = 0; a.why = 'cone'; } return; }
    if (a.st === 'hop') { if (move(a, a.hx, a.hz, burst(a, dt, 2.2, a.hx, a.hz), dt, { tol: 0.12, free: 1 }) || a.t > 9) { a.st = 'nibble'; a.t = 0; a.dur = 2.5 + rnd() * 4; } return; }
    if (a.t > (a.dur || 2)) { const g = SQ.ground[rnd() * SQ.ground.length | 0]; if (g) { a.hx = g[0] + (rnd() - 0.5) * 0.4; a.hz = g[1] + (rnd() - 0.5) * 0.4; a.st = 'hop'; a.t = 0; } else { a.t = 0; } }
  }
  const nearCone = () => { const Me = G.Me; let b = null, bd = 1.5; if (!SQ) return null; for (const c of SQ.cones) { if (c.gone > 0) continue; const d = Math.hypot(c.x - Me.x, c.z - Me.z); if (d < bd) { bd = d; b = c; } } return b ? { c: b, d: bd } : null; };
  function pickCone(c) { c.gone = K.coneBack; R.holding = true; G.A.play('pop'); if (!R.toldCone) { R.toldCone = true; G.UI.toast(tt('捡到一颗松果。在松林边按 E 放下，退开几步，松鼠会过来。', 'Picked up a pine cone. Press E to put it down by the pines, then step back and the squirrel will come.'), 'story'); } }
  function dropCone() {
    const Me = G.Me; if (!R.holding) return false; R.holding = false;
    const x = Me.x + Math.sin(Me.yaw) * 0.55, z = Me.z + Math.cos(Me.yaw) * 0.55;
    SQ.drop = { x, z, ph: 'ground' }; Me.emo = { k: 'drop', t: 1, dur: 1 }; Me.vel = 0; G.A.play('step');
    G.UI.toast(tt('松果放下了。退开几步，等一等。', 'Cone down. Step back a little and wait.'));
    return true;
  }

  /* ---------- 路书、统计 ---------- */
  // 每种动物每天第一次互动写一行，同一天不重复
  function note(kind, p) {
    const S = G.S; if (S.diary.some(n => n.d === S.day && n.k === 'pet' && n.p && n.p.a === kind)) return false;
    G.note('pet', 'pet', Object.assign({ a: kind }, p)); G.A.play('chime'); return true;
  }
  G.MSG.pet = (p) => {
    if (p.a === 'cat') { const w = { hook: ['在水电桩边', 'by the hookup post'], fire: ['在火塘边', 'by the fire pit'], van: ['在露营者的车边', 'beside a camper’s van'] }[p.w] || ['在营地里', 'in camp'];
      return tt(w[0] + '摸了营地猫，它打着呼噜走了。', 'Petted the camp cat ' + w[1] + '; it purred, then wandered off.'); }
    if (p.a === 'dog') return tt('给营地狗扔了根树枝，它叼回来放在我脚边，尾巴摇个不停。', 'Threw a stick for the camp dog. It brought it back to my feet, tail going nonstop.');
    if (p.a === 'squirrel') return tt('在松林边放了一颗松果，松鼠下来叼着它窜上了树。', 'Left a pine cone by the pines. The squirrel came down, grabbed it and shot up the tree.');
    return '';
  };

  /* ---------- 对外 ---------- */
  const R = G.Pets = {
    K, GAIT, RUSH_LAT, SFX, stride, A, LIST, off: false, holding: false, count: { cat: 0, dog: 0, fetched: 0, squirrel: 0 }, minCar: 1e9,
    ready: () => ready, pet, throwStick,
    reset(seed) { rng = G.rng(seed == null ? 16201 : seed); rcg = G.rng((seed == null ? 16201 : seed) + 1); rsg = G.rng((seed == null ? 16201 : seed) + 2); setup(); this.holding = false; this.minCar = 1e9; },
    sq: () => SQ, NODES, EDGES,
    tick(dt) {
      if (this.off) return; if (!ready) { if (!G.W.TREES || !G.W.TREES.length) return; setup(); }
      vans(); sfxT += dt;
      stickTick(dt);
      if (SQ) for (const c of SQ.cones) if (c.gone > 0) c.gone -= dt;
      for (const a of LIST) {
        const x0 = a.x, z0 = a.z, v0 = a.v; a.mv = false;
        if (a.hide && a.id === 'squirrel' && !G.isNight()) a.hide = false;
        // 躲车：猫、狗跑向行进线两侧；松鼠窜上树
        const onTree = a.id === 'squirrel' && (a.st === 'climb' || a.st === 'up' || a.st === 'down');
        const th = onTree || a.hide ? null : threat(a);
        if (th) {
          if (a.id === 'squirrel') { const t = treeOf(a); if (t && Math.hypot(t.x - a.x, t.z - a.z) < 6) { if (a.st !== 'toTree') { a.tree = t; a.st = 'toTree'; a.t = 0; a.why = 'car'; sfx(a, 'chitter'); } } else { if (!a.wasThreat) sfx(a, 'chitter'); a.st = 'flee'; } }
          else {
            if (a.id === 'dog' && !a.barked) a.barked = sfx(a, 'bark');   // 起跑的那一下先叫（这一帧还没改成 flee）；车还在 20 m 外就先不叫，进了 20 m 补上，一趟只叫一次
            if (a.st === 'pet' && G.Me.emo && G.Me.emo.k === 'pet') G.Me.emo = null; dropStick(a); a.st = 'flee'; a.mood = null; }
          a.fx = th.x; a.fz = th.z; a.fsp = th.sp; a.fleeT = 1; a.carFlee = (a.carFlee || 0) + (a.wasThreat ? 0 : 1); a.wasThreat = true;
          if (a.id === 'squirrel' && a.st === 'toTree') sqTick(a, dt);
          else { move(a, a.fx, a.fz, a.fsp, dt, { flee: 1 }); a.t = 0; }
        } else {
          a.wasThreat = false; a.barked = false;
          if (a.fleeT > 0) { a.fleeT -= dt; if (a.fleeT <= 0 && a.st === 'flee') { a.t = 99; a.dur = 0; } }
          if (a.id === 'cat') catTick(a, dt); else if (a.id === 'dog') dogTick(a, dt);
          else { if (a.st === 'flee') { a.st = 'nibble'; a.t = 0; a.dur = 0.5; } sqTick(a, dt); }
        }
        // 这一帧没在走就滑到停；步态相位按真实走过的距离推进（被兜底挪开、上下树的那一下不算），腿不会原地空划
        if (!a.mv && a.v > 0) { if (a.h > 0) a.v = 0; else coast(a, dt); }
        const ds = Math.hypot(a.x - x0, a.z - z0);
        if (ds > 0 && ds <= a.v * dt * 1.5 + 0.03) { a.odo += ds; a.walkT += TAU * ds / stride(a.id, a.v); }
        // 爪子点地：狗跑起来时，每半个步态周期（一对爪子落地）轻轻一下
        if (a.id === 'dog') { const n = Math.floor(a.walkT / Math.PI); if (n !== a.pawN) { a.pawN = n; if (a.v >= SFX.pawV && a.h <= 0) sfx(a, 'paw'); } }
        a.acc = dt > 0 ? (a.v - v0) / dt : 0; a.spd = a.v; a.moving = a.v > 0.08 || (a.id === 'squirrel' && (a.st === 'climb' || a.st === 'down'));
        life(a, dt);
        // 兜底：不和任何车身重叠
        if (!onTree && !a.hide) unstick(a);
        if (!onTree && !a.hide) { const C = G.Car, d = bodyDist({ x: C.x, z: C.z, yaw: C.yaw }, a.x, a.z); if (d < this.minCar) this.minCar = d; }
      }
    },
    // 开着的来访车：车头前有动物就停下等（同 Routines.blocks）
    blocks(v, nx, nz) {
      if (this.off || !ready) return false; const s = Math.sin(v.yaw), c = Math.cos(v.yaw), dir = v.rev ? -1 : 1;
      for (const a of LIST) { if (a.hide || a.h > 0.5) continue; if (((a.x - nx) * s + (a.z - nz) * c) * dir < -0.5) continue;
        for (const k of [-1.7, 0, 1.7]) if (Math.hypot(a.x - nx - s * k, a.z - nz - c * k) < 1.6) return true; }
      return false;
    },
    horn(x, z) { if (this.off || !ready) return; for (const a of LIST) { if (a.hide || Math.hypot(a.x - x, a.z - z) > K.horn) continue; this.spook(a, x, z); } },
    // 喇叭：立刻跑开（往离车远的方向，跑进路边）；松鼠上树
    spook(a, x, z) {
      if (a.id === 'squirrel') { if (a.st !== 'climb' && a.st !== 'up' && a.st !== 'down') { a.tree = treeOf(a); a.st = 'toTree'; a.t = 0; a.why = 'horn'; sfx(a, 'chitter'); } return; }
      const d = Math.hypot(a.x - x, a.z - z) || 1, ux = (a.x - x) / d, uz = (a.z - z) / d; vans();
      for (const r of [0, 0.6, -0.6, 1.2, -1.2, 2]) { const c = Math.cos(r), s = Math.sin(r), vx = ux * c - uz * s, vz = ux * s + uz * c, tx = a.x + vx * 5, tz = a.z + vz * 5;
        if (clear(tx, tz, a.r, 0.8) && !lane(tx, tz)) { if (a.st === 'pet' && G.Me.emo && G.Me.emo.k === 'pet') G.Me.emo = null; dropStick(a); a.st = 'flee'; a.fx = tx; a.fz = tz; a.fsp = 6; a.t = 0; a.mood = null; a.horned = (a.horned || 0) + 1; if (a.id === 'cat') sfx(a, 'hiss'); return; } }
    },
    // 步行时的 E：摸猫、扔树枝、捡 / 放松果
    prompts(cand) {
      if (this.off || !ready) return; const Me = G.Me; if (Me.mode !== 'walk' || Me.tr || G.Act || (G.Guitar && G.Guitar.on)) return;
      const c = A.cat, d = c ? Math.hypot(c.x - Me.x, c.z - Me.z) : 99;
      if (d < 1.8 && c.st !== 'pet' && c.st !== 'flee') cand.push([d - 1.3, { k: 'E', t: tt('摸摸它', 'Pet the cat'), s: tt('摸猫', 'Pet'), pet: 'cat', fn: () => pet() }]);
      const g = A.dog, dd = g ? Math.hypot(g.x - Me.x, g.z - Me.z) : 99;
      if (dd < K.stickR && g.st !== 'fetch' && g.st !== 'flee') {
        if (g.st === 'tired') cand.push([dd + 0.5, { k: 'E', t: tt('它累了，趴着喘气', 'It’s worn out, lying there panting'), s: tt('累了', 'Tired'), hint: 1, pet: 'dog', fn: () => G.UI.toast(tt('营地狗玩累了，歇一会儿再来。', 'The camp dog is tired. Give it a rest and try later.')) }]);
        else {
          // #241：旁边有露营者正在邀请你、你又没面对着狗时，邀请排在前面，免得狗趴在脚边、露营者就一直不开口；转向狗还是先扔树枝
          const inv = cand.filter(c => c[1].inv).reduce((m, c) => Math.min(m, c[0]), 99), facing = Math.abs(G.angDiff(Me.yaw, Math.atan2(g.x - Me.x, g.z - Me.z))) < 0.9;
          cand.push([inv < 99 && !facing ? Math.max(dd - 1.2, inv + 0.01) : dd - 1.2, { k: 'E', t: tt('扔根树枝', 'Throw a stick'), s: tt('扔树枝', 'Throw'), pet: 'dog', fn: () => throwStick() }]);
        }
      }
      if (!SQ) return;
      if (this.holding) { const s = A.squirrel, ds = Math.min(...SQ.trees.map(t => Math.hypot(t.x - Me.x, t.z - Me.z)));
        if (ds < K.sqCone && !SQ.drop && day()) cand.push([ds * 0.05 - 0.6, { k: 'E', t: tt('放一颗松果', 'Put down a pine cone'), s: tt('放松果', 'Cone'), pet: 'squirrel', fn: () => dropCone() }]); }
      else { const n = nearCone(); if (n) cand.push([n.d - 1.2, { k: 'E', t: tt('捡起一颗松果', 'Pick up a pine cone'), s: tt('松果', 'Cone'), pet: 'cone', fn: () => pickCone(n.c) }]); }
    },
    // 拍照：营地狗 / 猫真的在这张照片里（G.photoCam 这一次的机位和裁切框里、没被挡住），且离照片主体（车，人像时是你）16 m 内，明信片说明多一句
    inShot(cam) {
      if (this.off || !ready) return null; cam = cam || G.lastPhotoCam; if (!cam || !cam.focus) return null;
      const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
      const P = cam.pos, f = norm([cam.target[0] - P[0], cam.target[1] - P[1], cam.target[2] - P[2]]), r = norm([f[2], 0, -f[0]]), u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
      const cv = G.R.canvas, ar = cv.width / Math.max(1, cv.height), hT = Math.tan(cam.fov / 2) * Math.min(ar, 1.4), vT = hT / 1.4;   // takePhoto 从画面中间裁 336×240（宽高比 1.4）
      for (const a of [A.dog, A.cat]) {
        if (!a || a.hide || Math.hypot(a.x - cam.focus[0], a.z - cam.focus[2]) > 16) continue;
        const q = [a.x, G.W.h(a.x, a.z) + 0.3, a.z], d = [q[0] - P[0], q[1] - P[1], q[2] - P[2]], zc = d[0] * f[0] + d[1] * f[1] + d[2] * f[2];
        if (zc < 1) continue; const xc = (d[0] * r[0] + d[1] * r[1] + d[2] * r[2]) / zc, yc = (d[0] * u[0] + d[1] * u[1] + d[2] * u[2]) / zc;
        if (Math.abs(xc) > hT * 0.92 || Math.abs(yc) > vT * 0.92) continue;
        if (G.photoClear && !G.photoClear(P, q, true)) continue;
        return a.id;
      }
      return null;
    },
    caption(id) { return id === 'dog' ? tt('，旁边趴着营地狗', ', the camp dog lying nearby') : id === 'cat' ? tt('，旁边蹲着营地猫', ', the camp cat sitting nearby') : ''; },
    // 量：动物此刻站在哪辆车的车身里（冒烟用：应当一直是 0）
    overlaps() { let n = 0; vans(); for (const a of LIST) { if (a.hide || a.h > 0.5) continue; for (const v of VS) if (inBody(v, a.x, a.z, 0)) n++; } return n; },
    // 控制台 / 冒烟：把某只动物摆到 (x, z)，从那里接着过它的日子
    place(id, x, z, st) { const a = A[id]; if (!a) return null; a.x = x; a.z = z; a.h = 0; a.v = 0; a.w = 0; a.pauseT = 0; a.stuck = false; a.best = null; a.hide = false; a.path = null; a.st = st || (id === 'squirrel' ? 'nibble' : id === 'cat' ? 'lie' : 'sniff'); a.t = 0; a.dur = 30; a.mood = null; a.cool = 999; return a; },
    state(id) { const a = A[id]; return a && { st: a.st, ph: a.ph, x: +a.x.toFixed(2), z: +a.z.toFixed(2), h: +a.h.toFixed(2), hide: a.hide, moving: a.moving, v: +a.v.toFixed(2), throws: a.throws, mood: a.mood }; },
    // 快进 sec 秒（营地时钟照走，来访车照常来去），每帧量一次重叠；返回每只动物走了多远、到过哪些状态
    measure(sec, o) {
      o = o || {}; const dt = o.dt || 0.1, S = G.S, out = { sec, overlaps: 0, hits: 0, moved: {}, states: {}, snaps: {}, hidden: {}, ovl: [] };
      if (!ready) this.tick(0);
      const last = {}; for (const a of LIST) { last[a.id] = [a.x, a.z]; out.moved[a.id] = 0; out.states[a.id] = {}; a.snaps = 0; a.snapLog = []; }
      for (let t = 0; t < sec; t += dt) {
        S.clock += dt / G.GAME_HOUR; if (S.clock >= 24) { S.clock -= 24; S.day++; }
        G.Guests.update(dt); if (o.social !== false) { G.encounters(dt); G.actTick(dt); }
        this.tick(dt);
        for (const a of LIST) { const l = last[a.id]; out.moved[a.id] += Math.hypot(a.x - l[0], a.z - l[1]); l[0] = a.x; l[1] = a.z; out.states[a.id][a.st] = (out.states[a.id][a.st] || 0) + 1; if (a.hide) out.hidden[a.id] = (out.hidden[a.id] || 0) + 1;
          if (a.hide || a.h > 0.5) continue; for (const v of VS) if (inBody(v, a.x, a.z, 0)) { out.overlaps++; if (v.v > 0.3) out.hits++; if (out.ovl.length < 8) out.ovl.push([a.id, a.st, v.car ? 'car' : v.o.p.id, v.o.st || '', +a.x.toFixed(1), +a.z.toFixed(1)].join(' ')); } }
      }
      for (const a of LIST) { out.moved[a.id] = +out.moved[a.id].toFixed(1); out.snaps[a.id] = a.snaps; if (a.snapLog.length) out.snapAt = (out.snapAt || []).concat(a.id + ': ' + a.snapLog.join(' / ')); a.snapLog = null; }
      return out;
    },

    /* ---------- 画 ---------- */
    draw(env) {
      if (this.off || !ready) return;
      const Rd = G.R, U = G.MD.unit, W = G.W, cam = G.Cam && G.Cam.pos, glow = (env ? env.night : 0) * 0.14, t = G.Car.t || 0;
      const box = (m, x, y, z, sx, sy, sz, c, rx, ry, sh) => Rd.draw(U, M.chain(m, M.trans(x, y, z), M.rotY(ry || 0), M.rotX(rx || 0), M.scale(sx, sy, sz)), { tint: c, emitAdd: glow, shadow: !!sh });   // 只有身体投影子，耳朵、腿这些小块不进阴影通道
      const far = (a) => cam && Math.hypot(cam[0] - a.x, cam[2] - a.z) > 70;   // 70 m 外看不清，不画
      // 步态：kt 小跑、kr 奔跑的比重（按速度平滑过渡），mv 起步 / 停下时腿的摆幅渐入渐出；四条腿的相位（一个周期 = 1，顺序：左前、右前、左后、右后）
      // 走：四拍，一条一条落地；小跑：对角两条一起；奔跑：两条前腿、两条后腿各自几乎同时，身体一伸一缩
      const sm = (e0, e1, x) => { const k = clamp((x - e0) / (e1 - e0), 0, 1); return k * k * (3 - 2 * k); };
      const WALK = [0.25, 0.75, 0, 0.5], TROT = [0, 0.5, 0.5, 0], RUN = [0, 0.1, 0.55, 0.45];
      const gait = (a) => { const g = GAIT[a.id], kt = sm(g.trot * 0.8, g.trot * 1.2, a.v), kr = sm(g.run * 0.85, g.run * 1.15, a.v), mv = sm(0.05, 0.5, a.v), duty = 0.62 - 0.14 * kt - 0.2 * kr;
        return { kt, kr, mv, amp: Math.min(0.5 + 0.2 * kr, duty * stride(a.id, a.v) / (2 * g.leg)) * mv, lift: g.leg * 0.2 * (1 + kr) * mv,
          off: WALK.map((w, i) => w + (TROT[i] - w) * kt + (RUN[i] - TROT[i]) * kr),
          bob: (b1, b2) => mv * ((1 - kr) * (0.5 - 0.5 * Math.cos(a.walkT * 2)) * b1 * (1 + kt) + kr * (0.5 - 0.5 * Math.cos(a.walkT + 0.6)) * b2) }; };
      // 一条腿：绕髋关节前后摆（往前迈的半程抬一点脚）
      const leg = (m, gt, i, a, lx, hipY, lz, w, len, c) => { const ph = a.walkT + TAU * gt.off[i], th = gt.amp * Math.sin(ph), up = Math.max(0, Math.cos(ph)) * gt.lift;
        box(m, lx, hipY - len / 2 * Math.cos(th) + up, lz + len / 2 * Math.sin(th), w, len, w, c, -th); };
      // 猫：橘白
      const c = A.cat; if (c && !far(c)) {
        const O = [0.93, 0.58, 0.27], Wt = [0.97, 0.94, 0.88], Dk = [0.8, 0.45, 0.2], lie = c.st === 'lie', sit = c.st === 'sit' || c.st === 'pet', gt = gait(c), run = gt.kr * gt.mv, up = !lie && !sit;
        const base = M.chain(M.trans(c.x, W.h(c.x, c.z), c.z), M.rotY(c.yaw), M.rotZ(up ? c.bank : 0)), Me = G.Me;
        const hy = Math.atan2(Me.x - c.x, Me.z - c.z), headYaw = clamp(G.angDiff(c.yaw, hy), -1, 1) * c.look + c.gz * (1 - c.look) * (1 - gt.mv) + (c.st === 'pet' ? Math.sin(t * 5) * 0.25 : 0);
        const st = c.st === 'stretch' ? Math.sin(Math.min(1, c.t / c.dur) * Math.PI) : 0;
        const bob = up ? gt.bob(0.012, 0.05) : 0, breathe = lie ? Math.sin(t * 1.5 + c.seed) * 0.005 : 0, by = lie ? 0.1 : sit ? 0.17 : 0.2 + bob;
        const pit = sit ? -0.45 : st * -0.18 + (lie ? 0 : c.pp + run * Math.sin(c.walkT + 2.2) * 0.09);
        box(base, 0, by + breathe / 2, sit ? -0.04 : 0, 0.2, (lie ? 0.13 : 0.17) + breathe, 0.42 * (1 + run * 0.1 * Math.sin(c.walkT + 1)), O, pit, 0, 1);
        box(base, 0, by - 0.03 - Math.sin(pit) * (sit ? 0 : 0.15), 0.15, 0.16, 0.12, 0.12, Wt);
        const hm = M.chain(base, M.trans(0, lie ? 0.2 : sit ? 0.36 : 0.33 + bob - run * 0.04 - Math.sin(pit) * 0.2, lie ? 0.25 : 0.24 + run * 0.03), M.rotY(headYaw), M.rotX(c.st === 'pet' ? -0.25 : lie ? 0.1 : run * 0.15));
        box(hm, 0, 0, 0, 0.19, 0.16, 0.16, O); box(hm, 0, -0.03, 0.08, 0.1, 0.06, 0.04, Wt);
        for (const s of [-1, 1]) { const fl = c.earS === s ? c.ear : 0; box(hm, s * 0.06, 0.1 + fl * 0.012, -0.01 - run * 0.02, 0.05, 0.07, 0.03, Dk, fl * -0.7 + run * 0.6); }   // 耳朵抖一下；跑起来往后贴
        if (!lie) { let i = 0; for (const [lx, lz] of [[0.07, 0.15], [-0.07, 0.15], [0.07, -0.14], [-0.07, -0.14]]) {
          if (sit) box(base, lx, 0.07, lz + (lz < 0 ? 0.05 : 0), 0.055, lz < 0 ? 0.08 : 0.14, 0.055, lz > 0 ? Wt : O); else leg(base, gt, i, c, lx, 0.14 + bob, lz, 0.055, 0.14, lz > 0 ? Wt : O); i++; } }
        // 尾巴：两个不同步的慢摆叠在一起，偶尔甩一下；走路时竖着，跑起来放平拖在后面
        const tw = (Math.sin(t * (c.st === 'pet' ? 2 : 1.1) + c.seed) * (lie ? 0.2 : 0.12) + Math.sin(t * 2.3 + c.seed * 2) * 0.04 + c.tf * Math.sin(t * 18) * 0.1) * (1 - run * 0.6);
        const tb = M.tp(base, 0, by + 0.04, -0.2), te = lie ? M.tp(base, 0.22 + tw, 0.05, -0.38) : M.tp(base, tw, by + 0.28 - run * 0.24, -0.32 - run * 0.16);
        Rd.draw(U, M.seg(tb, te, 0.045, 0.045), { tint: O, emitAdd: glow, shadow: false });
      }
      // 狗：土黄
      const d = A.dog; if (d && !far(d)) {
        const Y = [0.8, 0.62, 0.36], L = [0.92, 0.8, 0.6], Bn = [0.45, 0.32, 0.2], lie = d.st === 'lie' || d.st === 'tired', sitD = d.st === 'beg', gt = gait(d), run = gt.kr * gt.mv, up = !lie && !sitD;
        const bob = up ? gt.bob(0.016, 0.07) : 0, breathe = lie && d.st !== 'tired' ? Math.sin(t * 1.7 + d.seed) * 0.006 : 0;
        const base = M.chain(M.trans(d.x, W.h(d.x, d.z), d.z), M.rotY(d.yaw), M.rotZ(up ? d.bank : 0)), by = lie ? 0.2 : 0.42 + bob;
        const pant = d.st === 'tired' ? Math.abs(Math.sin(t * 9)) * 0.015 : 0;
        const pit = sitD ? -0.5 : lie ? 0 : d.pp + run * Math.sin(d.walkT + 2.2) * 0.07;   // 起步后仰、刹住前倾；奔跑时前后一俯一仰
        box(base, 0, by + pant + breathe, sitD ? -0.06 : 0, 0.28, 0.25 + breathe, 0.6, Y, pit, 0, 1); box(base, 0, by - 0.05 - Math.sin(pit) * (sitD ? 0 : 0.2), 0.2, 0.22, 0.16, 0.16, L);
        const sniff = d.st === 'sniff' ? 0.5 + Math.sin(t * 6) * 0.08 : 0, pick = d.ph === 'pick' && d.st === 'fetch' ? 0.7 : 0, hg = sniff || pick ? 0 : d.gz * (lie ? 0.7 : 1) * (1 - gt.mv);
        const hm = M.chain(base, M.trans(0, lie ? 0.34 : by + (sitD ? 0.32 : 0.2 - Math.sin(pit) * 0.36), lie ? 0.38 : sitD ? 0.24 : 0.36), M.rotY(hg), M.rotX(sniff || pick || (lie ? 0.05 : sitD ? -0.25 : -0.05 + run * 0.14)));
        box(hm, 0, 0, 0, 0.24, 0.22, 0.24, Y); box(hm, 0, -0.04, 0.16, 0.13, 0.1, 0.12, L); box(hm, 0, -0.01, 0.225, 0.05, 0.04, 0.03, [0.15, 0.12, 0.12]);
        for (const s of [-1, 1]) { const fl = d.earS === s ? d.ear : 0; box(hm, s * (0.13 + fl * 0.015), 0.02 + fl * 0.025 + run * 0.02, -0.02 - run * 0.04, 0.05, 0.14, 0.09, Bn, run * 0.9 + Math.sin(d.walkT * 2) * 0.12 * gt.mv, s * (0.15 + fl * 0.35)); }   // 耳朵：抖一下；走路跟着颠，跑起来往后飘
        if (d.st === 'tired' || (d.v > 3.5 && !(A.stick && A.stick.ph === 'mouth'))) box(hm, 0.02, -0.1, 0.17, 0.05, 0.02, 0.07, [0.92, 0.45, 0.5]);
        if (A.stick && A.stick.ph === 'mouth') box(hm, 0, -0.06, 0.2, 0.5, 0.035, 0.035, [0.52, 0.36, 0.22], 0, 0.1);
        if (lie) { for (const s of [-1, 1]) box(base, s * 0.1, 0.06, 0.36, 0.08, 0.08, 0.26, Y); for (const s of [-1, 1]) box(base, s * 0.16, 0.08, -0.16, 0.08, 0.1, 0.2, Y); }
        else { let i = 0; for (const [lx, lz] of [[0.1, 0.22], [-0.1, 0.22], [0.1, -0.22], [-0.1, -0.22]]) { if (sitD && lz < 0) box(base, lx * 1.4, 0.08, lz + 0.02, 0.09, 0.12, 0.22, Y); else leg(base, gt, i, d, lx, 0.3 + bob, lz, 0.08, 0.3, Y); i++; } }
        const wag = Math.sin(t * (d.wag > 0 ? 16 : 3) + d.seed) * (d.wag > 0 ? 0.22 : 0.06) * (1 - run * 0.5) + d.tf * Math.sin(t * 13) * 0.06, tb = M.tp(base, 0, by + 0.08, -0.3), te = M.tp(base, wag, by + (lie ? 0 : 0.26 - run * 0.2), lie ? -0.6 : -0.48 - run * 0.12);
        Rd.draw(U, M.seg(tb, te, 0.06, 0.06), { tint: Y, emitAdd: glow, shadow: false });
      }
      // 松鼠
      const s = A.squirrel; if (s && !s.hide && !far(s)) {
        const Rb = [0.84, 0.44, 0.18], Cr = [0.97, 0.9, 0.76], onTree = s.st === 'climb' || s.st === 'up' || s.st === 'down';
        // 一跳：周期的前 72% 在空中（抛物线），后 28% 落地蹬下一跳。腾空时间 = 0.72 × 步长 / 速度，跳高按它算（放大 3 倍才看得见），所以跑得越快跳得越平
        const mv = sm(0.05, 0.5, s.v), f = (s.walkT / TAU) % 1, air = f < 0.72 ? f / 0.72 : -1, T = 0.72 * stride('squirrel', s.v) / Math.max(s.v, 0.5);
        const hop = onTree || air < 0 ? 0 : mv * clamp(3 * T * T, 0.03, 0.13) * Math.sin(air * Math.PI), tilt = onTree ? 0 : air < 0 ? 0.12 * mv : -0.32 * Math.cos(air * Math.PI) * mv;   // 起跳抬头、落地低头
        let base;
        if (onTree && s.tree) { const p = trunkPt(s.tree, s.x, s.z), yawIn = p[2] + Math.PI, lean = s.st === 'up' ? (s.peek || 0) * 0.5 : 0;
          base = M.chain(M.trans(p[0], W.h(p[0], p[1]) + s.h, p[1]), M.rotY(yawIn), M.rotX(-Math.PI / 2 + lean)); }
        else base = M.chain(M.trans(s.x, W.h(s.x, s.z) + hop, s.z), M.rotY(s.yaw), M.rotZ(s.bank));
        const still = !onTree && !s.moving, sitUp = still && (s.st === 'nibble' || s.st === 'pick' || s.st === 'hop' || s.st === 'cone'), nut = (still && (s.st === 'nibble' || s.st === 'pick')) || s.carry;
        box(base, 0, 0.09, 0, 0.1, sitUp ? 0.16 : 0.11, 0.16 * (1 + (air >= 0 && !onTree ? 0.18 * mv * Math.sin(air * Math.PI) : 0)), Rb, sitUp ? -0.6 : tilt + (onTree ? 0 : s.pp), 0, 1); box(base, 0, 0.07, 0.05, 0.07, 0.07, 0.06, Cr);
        const hm = M.chain(base, M.trans(0, sitUp ? 0.2 : 0.14 - Math.sin(tilt) * 0.08, sitUp ? 0.05 : 0.1), M.rotY(sitUp ? s.gz : 0)); box(hm, 0, 0, 0, 0.08, 0.08, 0.09, Rb);
        for (const k of [-1, 1]) box(hm, k * 0.025, 0.05 + (s.earS === k ? s.ear * 0.008 : 0), -0.01, 0.02, 0.035, 0.015, Rb);
        // 大尾巴，颜色比树干亮，贴在树上也认得出；跳的时候慢半拍跟着甩，停下来看的时候抖两下
        box(base, 0, 0.21 + Math.sin(t * 3 + s.seed) * 0.01, -0.13, 0.11, 0.28, 0.09, [0.92, 0.55, 0.26], -0.35 + (onTree ? (s.moving ? Math.sin(s.walkT) * 0.2 : 0) : Math.sin(s.walkT - 0.9) * 0.25 * mv - mv * 0.25) + s.tf * Math.sin(t * 22) * 0.16);
        if (nut) box(hm, 0, -0.05, 0.06, 0.05, 0.06, 0.05, [0.48, 0.32, 0.2]);
      }
      // 松果：地上的、你手里的、放下等松鼠的
      if (SQ) {
        const cone = (x, y, z) => Rd.draw(U, M.chain(M.trans(x, y + 0.06, z), M.rotY(0.7), M.scale(0.08, 0.12, 0.08)), { tint: [0.55, 0.36, 0.22], emitAdd: glow, shadow: false });
        for (const k of SQ.cones) if (k.gone <= 0 && !(cam && Math.hypot(cam[0] - k.x, cam[2] - k.z) > 60)) cone(k.x, W.h(k.x, k.z), k.z);
        if (SQ.drop && SQ.drop.ph === 'ground') cone(SQ.drop.x, W.h(SQ.drop.x, SQ.drop.z), SQ.drop.z);
        const Me = G.Me; if (this.holding && Me.baseM && Me.mode === 'walk' && !(Me.emo && Me.emo.k === 'drop' && Me.emo.t < 0.5)) { const h = M.tp(Me.baseM, -0.31, 0.38, 0.08); cone(h[0], h[1] - 0.08, h[2]); }
      }
      // 树枝：在你手里、飞、地上、狗嘴里（狗嘴里的随狗头画）
      const S = A.stick; if (S && S.ph !== 'mouth') {
        let p = [S.x, S.y, S.z], yaw = S.spin; const Me = G.Me;
        if (S.ph === 'hand' && Me.baseM) { p = M.tp(Me.baseM, -0.32, 1.15, -0.1); yaw = Me.yaw; }
        Rd.draw(U, M.chain(M.trans(p[0], p[1] + 0.03, p[2]), M.rotY(yaw), M.rotX(S.ph === 'fly' ? S.spin : 0), M.scale(0.04, 0.04, 0.5)), { tint: [0.52, 0.36, 0.22], emitAdd: glow, shadow: false });
      }
    }
  };
})();
