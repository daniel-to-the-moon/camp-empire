/* Vanilo · 圣诞地图包「圣诞雪谷」（出发页「地图」页签里激活，存在 G.S.pack；默认关，关着时画面、玩法和原来一样）
   - 雪：飘雪是跟着相机的一盒雪片（不占粒子表）；积雪在主着色器里按朝上的面盖白（draw 选项 snow），路面压薄一点好认路；
   - 营地：圣诞树、彩灯、礼物、雪人、拐杖糖、雪橇、门架花环；
   - 你：圣诞老人装扮（可关）；你的车：车身手绘涂鸦 + 车顶彩灯 + 花环（可关），画在车漆外面，车漆照旧能换；
   - 坐骑：默认是两头驯鹿拉的雪橇（opt.mount = 'sleigh'），出发页可以换成单骑驯鹿「铃铛」（'deer'）；都不用解锁，停在家位旁边。走近按 E，W/S 快慢、A/D 转向、Shift 奔驰、空格跳；骑着经过停好的露营者会顺手送一份礼物（不给金币，不限时）。
   数值都是提案值。 */
'use strict';
(function () {
  const M = G.M, hex = G.hex, clamp = G.clamp, lerp = G.lerp, damp = G.damp, rnd = Math.random;
  const R3 = hex('#d2392f'), RD = hex('#a82a26'), GR = hex('#2f8a55'), GD = hex('#8c6a2e'), GO = hex('#f6c945'), WH = [0.97, 0.98, 1], BR = hex('#8a5a3a'), BD = hex('#5e3d28'), CR = hex('#ecd9b8'), DK = hex('#33272a');
  const SNOWDUST = [0.95, 0.97, 1];
  // 位置：都量过离车位、路、水电桩的距离（tests/vanlife-xmas.test.ts 会再量一遍）
  const TREE = { x: 13, z: -0.3, r: 1.25 }, HOME = { x: 6.6, z: 0.2, yaw: -Math.PI / 2 }, HITCH = 2.75;
  const HERD = [{ x: -9, z: 18.5, yaw: 0.6 }, { x: -12.6, z: 20, yaw: 2.2 }], SLEIGH = { x: -11.5, z: 16.4, yaw: 0.5 };
  const MEN = [{ x: 5.2, z: 20.6, yaw: -2.2 }, { x: 5.6, z: -22, yaw: -0.6 }], CANES = [[4.3, -13], [4.3, -2.2], [4.3, 12.6], [-4.3, -5.5], [-4.3, 3.5], [-4.3, 13]];
  const RIDE = { trot: 6.2, run: 17, back: 1.4, backRun: 4, jump: 4.6, g: 12, wade: 0.75, top: 1.24, seatZ: -0.06, near: 2.6, gift: 6 };
  // 转向（2026-12-24 试玩反馈「倒退飘、转向不自然」）：turnR 驾雪橇最小转弯半径；step 停着时踏步转身的角速度；fold0/fold 停着 / 跑起来时驯鹿和雪橇的最大折角；backFold 倒车打满方向时的折角
  const TURN = { turnR: 3.6, stepS: 0.9, stepD: 1.5, fold0: 0.6, fold: 0.95, backFold: 0.5, ease: 7, backAcc: 2.6 };
  // 飞（2026-12-24 用户点名）：奔驰时按住空格升空。cruise / fast 普通 / 按住 Shift 的速度；glide 不推摇杆时的速度；up / down 升降速度；first 起飞后先自己升到这么高；clear 有树有房子的地方至少飞这么高；near 低于这个高度才定落点；ceil 最高（离地）
  const FLY = { hold: 0.22, minV: 7.5, cruise: 14, fast: 24, glide: 9, slow: 7, up: 7, down: 6, first: 9, near: 9, clear: 7.5, ceil: 32, drop: 15, cool: 0.4 };
  const ITEMS = [['sock', '一只圣诞袜', 'a Christmas stocking'], ['gift', '一份礼物', 'a present'], ['cane', '一根拐杖糖', 'a candy cane'], ['ginger', '一块姜饼人', 'a gingerbread man']];
  let time = 0, ms = null, wasRide = false, jumpHeld = false, seeds = null;

  const X = G.Xmas = {
    on: false, RIDE, ITEMS, HITCH, TREE, HOME, CANES, MEN, HERD, SLEIGH,
    deer: { x: HOME.x, y: 0, z: HOME.z, yaw: HOME.yaw, v: 0, ph: 0, j: 0, vj: 0, run: 0, lean: 0, away: 0, mt: 1, w: 0, gs: 0, cam: 1, fly: 0, fy: 0, vy: 0, auto: 0, hold: 0, rein: 0, set: 0, stuck: 0, brk: 0 },
    drops: [], next: 0, coolT: 0, FLY, flying() { return this.riding() && !!this.deer.fly; },   // w 转向角速度；gs 腿的步速（原地转身也要迈步）；cam 镜头跟驯鹿还是跟雪橇
    sl: { x: HOME.x + HITCH, z: HOME.z, y: 0, yaw: HOME.yaw, j: 0, tilt: 0 },   // 雪橇：挂在两头驯鹿后面，像拖车一样跟着走
    sleigh() { return this.opt().mount === 'sleigh'; },
    setMount(k) { this.opt().mount = k === 'deer' ? 'deer' : 'sleigh'; if (this.riding()) this.dismount(true); this.home(); this.apply(); },
    opt() { const S = G.S; if (!S.xmas) S.xmas = {}; const o = S.xmas; if (o.suit == null) o.suit = 1; if (o.art == null) o.art = 1; if (o.gifts == null) o.gifts = 0; if (o.music == null) o.music = 1; if (!o.mount) o.mount = 'sleigh'; if (!o.nose) o.nose = 'auto'; return o; },
    riding() { return G.Me.mode === 'deer'; },

    /* ---------- 激活 ---------- */
    set(on) { G.S.pack = on ? 'xmas' : ''; this.apply(); },
    // 按存档里的选择换上 / 换下。模型第一次激活时才建
    apply() {
      const on = G.S.pack === 'xmas', o = this.opt(); this.on = on;
      if (on && !ms) build();
      const C = G.MD.chars; if (!this.plain) this.plain = C[0];
      C[0] = on && o.suit ? ms.santa : this.plain;
      if (!on) this.drops.length = 0; if (!on && this.riding()) this.dismount(true);
      if (!on) this.thaw();
      if (G.UI.miniBase && this.mini !== on) G.UI.buildMini(); this.mini = on;   // 小地图底图：镜湖画成冰 / 画回水
      G.UI.dirty = true;
    },
    // 解冻（v0.13.3）：雪一关镜湖就化了。还在湖里的车、走着的人、驯鹿和雪橇挪到最近的岸上，不留在深水里；读档时雪是关着的也走这里（main.js 开局先摆车再调 apply）
    thaw() {
      const W = G.W, C = G.Car, Me = G.Me, D = this.deer, wet = (x, z, d) => W.inLake(x, z) && W.WATER - W.h(x, z) > d;
      if (!W.pitches) return;
      const s = Math.sin(C.yaw), c = Math.cos(C.yaw);
      if ([-2, 0, 2].some(o => wet(C.x + s * o, C.z + c * o, 0.2))) { const hp = W.pitches[0], p = W.shore(C.x, C.z, 3.2), drive = Me.mode === 'drive'; if (p) C.place(p[0], p[1], C.yaw); else C.place(hp.x, hp.z, hp.yaw); if (drive) G.Cam.snap = true; }
      if (Me.mode !== 'drive' && Me.mode !== 'ride' && wet(Me.x, Me.z, 0.2)) { const p = W.shore(Me.x, Me.z, 0.6) || [C.x + c * 2.2, C.z - s * 2.2]; Me.sitAt = null; if (Me.mode === 'sit') Me.mode = 'walk'; Me.x = p[0]; Me.z = p[1]; Me.y = Me.groundY(p[0], p[1]); Me.vel = 0; G.Cam.snap = true; }
      if (wet(D.x, D.z, 0.1) || wet(this.sl.x, this.sl.z, 0.1)) this.home();
    },
    // 天色：白天冷一点、雪雾重一点；夜里雪地反光，亮一点
    env(e) {
      if (!this.on) return e;
      const d = 1 - e.night, k = 0.42 * d, cold = (c, l) => { const g = (c[0] + c[1] + c[2]) / 3; return G.mix3(c, [g * 0.94, g * 1.0, g * 1.1], l); };
      e.zen = G.mix3(cold(e.zen, k), [0.62, 0.7, 0.8], 0.3 * d); e.hor = cold(e.hor, k * 1.2); e.fog = cold(e.fog, k * 1.3); e.cloud = cold(e.cloud, k); e.sun = G.mul3(cold(e.sun, k * 0.8), 1 - 0.1 * d); e.sky = G.mul3(e.sky, 1 + 0.18 * e.night);
      e.fogDen *= 1.25; return e;
    },
    snowK(k) { return this.on ? (k == null ? 1 : k) : 0; },
    dust(c, type) { return this.on && type !== 'water' ? SNOWDUST : c; },

    /* ---------- 飘雪 ---------- 雪片位置只由时间和编号算出来，绕着相机的盒子循环；cp 是这一遍的相机位置 */
    fill(arr, n, max, cp) {
      const small = innerWidth < 760 || innerHeight < 500, still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches, N = still ? 160 : small ? 480 : 900;
      if (!seeds) { const r = G.rng(1225); seeds = new Float32Array(900 * 4).map(() => r()); }
      const BX = 34, BY = 19, C = G.Car, c = Math.cos(C.yaw), s = Math.sin(C.yaw), wrap = (v, b) => v - Math.floor(v / b) * b, top = C.rootY + 3.3;
      if (G.Gar && G.Gar.inside && G.Gar.inside(cp[0], cp[2])) return n;
      for (let i = 0; i < N && n < max; i++) {
        const a = seeds[i * 4], b = seeds[i * 4 + 1], d = seeds[i * 4 + 2], q = seeds[i * 4 + 3];
        const x = cp[0] - BX / 2 + wrap(a * BX + time * (0.35 + q * 0.5) + Math.sin(time * 0.8 + q * 40) * 0.5 - cp[0], BX), z = cp[2] - BX / 2 + wrap(b * BX + time * 0.25 + Math.cos(time * 0.6 + a * 40) * 0.5 - cp[2], BX), y = cp[1] - BY * 0.72 + wrap(d * BY - time * (1.1 + q * 0.9) - cp[1], BY);
        const dx = x - cp[0], dy = y - cp[1], dz = z - cp[2], dd = dx * dx + dy * dy + dz * dz; if (dd < 2.2) continue;
        const ex = x - C.x, ez = z - C.z, lx = ex * c - ez * s, lz = ex * s + ez * c; if (Math.abs(lx) < 1.15 && Math.abs(lz) < 3 && y < top) continue;   // 车里不下雪
        const o = n * 8; arr[o] = x; arr[o + 1] = y; arr[o + 2] = z; arr[o + 3] = 0.03 + q * 0.035; arr[o + 4] = 0.97; arr[o + 5] = 0.98; arr[o + 6] = 1; arr[o + 7] = 0.9 * Math.min(1, (BX * BX / 4 - dx * dx) / 60, (BX * BX / 4 - dz * dz) / 60); n++;
      }
      return n;
    },

    /* ---------- 骑驯鹿 ---------- */
    prompts(cand) {
      if (!this.on || G.Act) return; const Me = G.Me, D = this.deer, sl = this.sleigh(), d = Math.min(Math.hypot(D.x - Me.x, D.z - Me.z), sl ? Math.hypot(this.sl.x - Me.x, this.sl.z - Me.z) : 1e9);
      if (d < RIDE.near) cand.push([d - 0.9, { k: 'E', t: sl ? tt('坐上驯鹿雪橇', 'Get in the reindeer sleigh') : tt('骑上驯鹿「铃铛」', 'Ride Jingle the reindeer'), s: sl ? tt('坐雪橇', 'Sleigh') : tt('骑驯鹿', 'Ride'), fn: () => this.mount() }]);
    },
    /* ---------- 红鼻子大灯（2026-12-24 用户点名）：天黑自己亮，L 键换「自动 / 常亮 / 关」。和房车大灯共用一盏聚光灯，骑着的时候归鼻子用 ---------- */
    noseOn(night) { const k = this.opt().nose; return this.riding() && (k === 'on' || (k === 'auto' && night > 0.35)); },
    cycleNose() { const o = this.opt(); o.nose = o.nose === 'auto' ? 'on' : o.nose === 'on' ? 'off' : 'auto'; G.A.play('tick'); G.UI.toast(tt('铃铛的红鼻子：', 'Jingle’s red nose: ') + ({ auto: tt('自动（天黑自己亮）', 'auto (glows when it gets dark)'), on: tt('常亮', 'always on'), off: tt('关', 'off') })[o.nose]); if (G.save) G.save(); return o.nose; },
    noseLight(env) {
      if (!this.noseOn(env.night) || !this.headM) return; const D = this.deer, n = env.night, up = Math.max(0, D.y + D.j - G.W.h(D.x, D.z)), high = clamp(up / 9, 0, 1), dn = lerp(0.13, 0.75, high), l = Math.hypot(1, dn);
      G.R.draw(G.MD.unit, M.chain(this.headM, M.trans(0, 0.485, 0.68), M.scale(0.15, 0.14, 0.12)), { tint: [1, 0.3, 0.22], emitAdd: 1, shadow: false });
      env.spotPos = M.tp(this.headM, 0, 0.485, 0.8); env.spotDir = [Math.sin(D.yaw) / l, -dn / l, Math.cos(D.yaw) / l]; env.spotOn = (0.3 + n * 1.5) * (1 + high * 1.2); env.spotWide = lerp(0.74, 0.8, high); env.spotCol = [1, 0.66, 0.46];   // 飞高了灯往下压、亮一些，照得到地
      this.noseT = (this.noseT || 0) + 1; if (this.noseT % 3 === 0) { const p = env.spotPos, v = D.v; G.P.spawn({ x: p[0], y: p[1], z: p[2], vx: Math.sin(D.yaw) * v, vz: Math.cos(D.yaw) * v, life: 0.22, s0: 0.5, s1: 0.75, col: [1, 0.25, 0.15], a: 0.28 + n * 0.2, add: true }); }
    },
    ridePrompts(list) {
      if (G.env && (G.env.night > 0.35 || this.opt().nose === 'on')) { const on = this.noseOn(G.env.night); list.unshift({ k: 'L', t: on ? tt('关掉鼻子灯', 'Nose light off') : tt('点亮红鼻子', 'Light the red nose'), s: on ? tt('关灯', 'Light off') : tt('鼻子灯', 'Nose light'), fn: () => { this.opt().nose = on ? 'off' : 'on'; G.A.play('tick'); } }); }
      if (this.deer.fly) { const e = this.target(), it = ITEMS[this.next]; list.unshift({ k: 'E', t: e ? tt('丢' + it[1] + '给「' + e.g.name + '」', 'Drop ' + it[2] + ' to ' + e.g.name) : tt('往下丢' + it[1], 'Drop ' + it[2]), s: tt('丢礼物', 'Drop'), fn: () => this.drop() }); return; }
      list.unshift({ k: 'E', t: this.sleigh() ? tt('从雪橇上下来', 'Get out of the sleigh') : tt('从驯鹿上下来', 'Get off the reindeer'), s: tt('下来', 'Off'), fn: () => this.dismount() });
    },
    mount() {
      const Me = G.Me, D = this.deer; if (!this.on || Me.mode !== 'walk' || Me.tr) return false;
      D.from = [Me.x, Me.y, Me.z]; D.mt = 0; D.v = 0; D.j = D.vj = 0; Me.mode = 'deer'; Me.sitAt = null; Me.emo = null; Me.vel = Me.sp = 0; Me.yaw = D.yaw; wasRide = true;
      const cam = G.Cam; cam.off = 0; cam.look = cam.lookP = 0; this.bells(); G.A.play('pop'); G.A.sample('hohoho', 0); const o = this.opt();
      G.UI.toast(o.rode ? tt('铃铛抖了抖耳朵，准备好了。', 'Jingle flicks an ear, ready to go.') : kb(tt('W / S 快慢，A / D 转向，按住 Shift 奔驰，空格跳；跑起来后按住空格就能飞。H 是 HO HO HO。经过停好的露营者会送出一份礼物。', 'W / S for pace, A / D to turn, hold Shift to gallop, Space to jump; at speed, keep Space held to fly. H for a HO HO HO. Pass a parked camper to drop off a gift.'), tt('推摇杆快慢和转向，按住「奔驰」快跑，点「跳」起跳；跑起来后按住「升空」就能飞。经过停好的露营者会送出一份礼物。', 'Push the stick to move and turn, hold “Gallop” to run, tap “Jump” to leap; at speed, hold “Fly” to take off. Pass a parked camper to drop off a gift.')), 'story');
      o.rode = 1; return true;
    },
    // 点「出发」时：车在家附近就直接骑在选中的坐骑上，不用先下车去找。车停在远处的老存档照旧从车上开始
    start() {
      const Me = G.Me, C = G.Car, D = this.deer; if (!this.on || Me.mode !== 'drive' || Me.tr || Math.hypot(C.x - HOME.x, C.z - HOME.z) > 40) return false;
      this.home(); Me.mode = 'walk'; Me.x = D.x; Me.z = D.z; Me.y = Me.groundY(D.x, D.z); if (!this.mount()) { Me.mode = 'drive'; return false; }
      D.mt = 1; G.Cam.snap = true; return true;
    },
    // 下来：先试左边，再试右边、后面；水里和贴着东西的地方不下。force：收起地图包时用
    dismount(force) {
      const Me = G.Me, W = G.W, D = this.deer, B = this.sleigh() ? this.sl : D; if (!this.riding()) return false;
      if (D.fly && !force) { G.UI.toast(kb(tt('还在天上呢。按住 S 降下去再下来。', 'Still up in the air. Hold S to come down first.'), tt('还在天上呢。摇杆往下拉，降下去再下来。', 'Still up in the air. Pull the stick down to land first.'))); return false; }
      this.land0();
      let at = null;
      for (const a of [Math.PI / 2, -Math.PI / 2, Math.PI, 0]) {
        const x = B.x + Math.sin(B.yaw + a) * 1.3, z = B.z + Math.cos(B.yaw + a) * 1.3, p = W.push(x, z, 0.4), C = G.Car;
        const van = [-1.75, 0, 1.75].some(o => Math.hypot(C.x + Math.sin(C.yaw) * o - x, C.z + Math.cos(C.yaw) * o - z) < 1.45);
        if (Math.hypot(p[0], p[1]) < 0.02 && !van && W.WATER - Me.groundY(x, z) < 0.2 && Math.abs(x) < W.LIMIT && Math.abs(z) < W.LIMIT && Math.abs(Me.groundY(x, z) - B.y) < 0.9) { at = [x, z]; break; }
      }
      if (!at && !force) { G.UI.toast(tt('这里下不来，换个平一点、干一点的地方。', 'No room to get off here. Find a flatter, drier spot.')); return false; }
      if (!at) at = [B.x, B.z];
      Me.mode = 'walk'; Me.x = at[0]; Me.z = at[1]; Me.y = Me.groundY(Me.x, Me.z); Me.vel = Me.sp = Me.acc = Me.running = 0; D.v = 0; D.j = D.vj = 0; wasRide = false; if (G.Cam.mode !== 1) G.Cam.yaw = Me.yaw; G.A.play('pop'); return true;
    },
    /* ---------- 飞 ---------- */
    land0() { const D = this.deer; D.set = D.brk = 0; D.fly = 0; D.vy = 0; D.auto = 0; D.hold = 0; D.j = D.vj = 0; this.sl.j = 0; },
    takeoff() {
      const D = this.deer, S = this.sl, o = this.opt(); if (!this.riding() || D.fly || D.v < FLY.minV) return false;
      D.fly = 1; D.set = D.brk = 0; D.fy = D.y + D.j; D.vy = Math.max(2, D.vj); D.vj = 0; D.auto = 1; D.rein = 1; S.fy = S.y + S.j; this.bells(); G.A.noise(0.9, 700, 0.07); this.kick(16, 2.4);
      if (!o.flew) { o.flew = 1; G.UI.toast(kb(tt('飞起来了！按住空格升高，按住 S 降落（快到地面会自己停稳），Shift 飞快些。看到房车就按 E 往下丢礼物。', 'Airborne! Hold Space to climb, S to come down (it settles by itself near the ground), Shift to go faster. Spot a camper van and press E to drop a present.'), tt('飞起来了！按住「升空」升高，摇杆往下拉降落，快到地面会自己停稳。看到房车就点「丢礼物」。', 'Airborne! Hold “Fly” to climb, pull the stick down to land; it settles by itself near the ground. Spot a camper van and tap “Drop”.')), 'story'); }
      return true;
    },
    // 这个点能不能落地：没有树和房子、没有车、水不深、不在山体里
    landable(x, z) {
      const W = G.W, p = W.push(x, z, 1.1), C = G.Car; if (Math.abs(p[0]) + Math.abs(p[1]) > 0.01 || W.WATER - G.Me.groundY(x, z) > 0.3 || W.inMtn(x, z)) return false;
      for (const q of G.dynCircles) if (Math.hypot(q.x - x, q.z - z) < q.r + 1) return false;
      return Math.hypot(TREE.x - x, TREE.z - z) > TREE.r + 1.2 && Math.hypot(C.x - x, C.z - z) > 4;
    },
    // 降落（2026-12-27 试玩反馈「落地前老是又飞起来」）：按 S 降到 FLY.near 以下、脚下和前面刹得住的一段都空，就定下来落在这儿（D.set）。
    // 定了以后越低越慢、前面有东西就停住直着落，不再为前面的树和车抬高；松手也会落完。按空格或 W 才重新飞走
    settle(dt, th, up) {
      const D = this.deer, S = this.sl, h = D.fy - G.Me.groundY(D.x, D.z); if (up || th > 0) D.set = 0;
      const s = Math.sin(D.yaw), c = Math.cos(D.yaw), to = D.v * D.v / 26 + 1.2, open = this.landable(D.x, D.z), ahead = open && this.landable(D.x + s * to, D.z + c * to) && this.landable(D.x + s * to / 2, D.z + c * to / 2);
      if (!D.set && th < 0 && h < FLY.near && D.v < 8 && ahead && (!this.sleigh() || this.landable(S.x, S.z))) { D.set = 1; D.stuck = 0; }
      if (!D.set) return false;
      D.stuck = open ? 0 : D.stuck + dt; if (D.stuck > 2) { D.set = 0; return false; }   // 有人或车正好走到脚下：先悬着等，等不到再飞开
      D.setV = ahead ? clamp(h * 0.7, 1.2, 5) : 0; D.open = open; return true;
    },
    // 高度：按住空格升，按住 S 降，都不按就保持；前面有树、房子、山就提前抬高，水面和山上不落地
    air(dt, th, up) {
      const D = this.deer, S = this.sl, W = G.W, slg = this.sleigh(), g = G.Me.groundY(D.x, D.z), s = Math.sin(D.yaw), c = Math.cos(D.yaw), look = Math.max(6, D.v * 1.3); let floor = -99;
      const low = (x, z) => { const y = Math.max(G.Me.groundY(x, z), W.WATER), q = W.push(x, z, 1.6); return y + (Math.abs(q[0]) + Math.abs(q[1]) > 0.01 || Math.hypot(TREE.x - x, TREE.z - z) < 4 ? FLY.clear : this.landable(x, z) ? 0 : 2.6); };
      for (let i = 0; i <= 6; i++) floor = Math.max(floor, low(D.x + s * look * i / 6, D.z + c * look * i / 6)); if (slg) floor = Math.max(floor, low(S.x, S.z));
      if (th < 0 || up || D.fy > g + FLY.first) D.auto = 0;
      if (D.set) floor = Math.max(g, W.WATER);
      let want = D.set ? (D.open ? -FLY.down * clamp((D.fy - g) / 3, 0.25, 1) : 0) : up || D.auto ? FLY.up : th < 0 ? -FLY.down * clamp((D.fy - floor) / 3, 0.25, 1) : 0;
      if (!D.set && D.fy < floor + (floor > g + 0.5 ? 0 : -0.05)) want = Math.max(want, clamp((floor - D.fy) * 4, 1, 12)); if (D.fy > g + FLY.ceil) want = Math.min(want, -1);
      D.vy = damp(D.vy, want, want > D.vy ? 5 : 3.5, dt); D.fy = Math.max(D.fy + D.vy * dt, Math.max(g, W.WATER) + 0.02); D.j = Math.max(0.01, D.fy - D.y);
      if ((th < 0 || D.set) && D.vy <= 0.1 && D.fy - g < 0.35 && this.landable(D.x, D.z) && (D.set || !slg || this.landable(S.x, S.z))) { D.fly = D.set = 0; D.brk = 1; D.vy = 0; D.j = 0; D.y = g; D.hold = 0; this.kick(22, 2.6); G.A.play('step'); this.bells(); }
    },
    // 星光拖尾：奔驰时蹄边和雪橇后面，飞的时候更密
    stars(dt, sp) {
      const D = this.deer, k = D.fly ? 1 : D.run > 0.45 && D.was ? 0.6 : 0; if (!k || rnd() > dt * 46 * k) return;
      const B = this.sleigh() ? this.sl : D, s = Math.sin(B.yaw), c = Math.cos(B.yaw), o = (rnd() - 0.5) * 1.3, y = B.y + B.j; G.P.spawn({ x: B.x - s * 1.2 + c * o, y: y + 0.15 + rnd() * 0.5, z: B.z - c * 1.2 - s * o, vx: (rnd() - 0.5) * 0.8, vy: -0.2 - rnd() * 0.5, vz: (rnd() - 0.5) * 0.8, life: 0.9 + rnd() * 0.8, s0: 0.16, s1: 0.02, col: rnd() < 0.7 ? [1, 0.84, 0.42] : [0.75, 0.92, 1], a: 1, add: true });
    },

    /* ---------- 往下丢袜子和礼物 ---------- */
    // 离正下方最近的房车：路上开着的优先，其次是停好的
    target() {
      const D = this.deer; let best = null, bd = 1e9; const ax = D.x + Math.sin(D.yaw) * D.v * 0.5, az = D.z + Math.cos(D.yaw) * D.v * 0.5;
      for (const e of G.Guests.list) { if (e.st === 'empty' || e.friend || !e.g) continue; const d = Math.hypot(e.x - ax, e.z - az); if (d > FLY.drop) continue; const q = d - (e.st !== 'parked' ? 8 : 0) + (e.xg === e.g ? 6 : 0); if (q < bd) { bd = q; best = e; } }
      return best;
    },
    drop() {
      if (!this.flying() || this.coolT > 0) return false; this.coolT = FLY.cool;
      const D = this.deer, B = this.sleigh() ? this.sl : D, e = this.target(), y = B.y + B.j + 0.5, k = ITEMS[this.next][0], T = clamp(Math.sqrt(2 * Math.max(1, D.j) / 9), 0.5, 2.2);
      this.next = (this.next + 1) % ITEMS.length; G.Me.wave = 0.35; G.A.tone(880, 0.35, 'sine', 0.04, 0, 330);
      this.drops.push({ k, e, g: e && e.g, x0: B.x, y0: y, z0: B.z, x: B.x, y, z: B.z, gx: B.x + Math.sin(D.yaw) * D.v * T * 0.45, gz: B.z + Math.cos(D.yaw) * D.v * T * 0.45, t: 0, T, done: 0, r: rnd() * 6 }); if (this.drops.length > 14) this.drops.shift();
      return true;
    },
    // 掉下来的东西：有目标的一直朝那辆车落（车开着也接得到），没有目标的落在雪地上，过一会儿化掉
    falling(dt) {
      for (const q of this.drops.slice()) {
        if (q.done) { q.done += dt; if (q.done > 22) this.drops.splice(this.drops.indexOf(q), 1); continue; }
        q.t += dt; const u = Math.min(1, q.t / q.T), e = q.e && q.e.g === q.g && q.e.st !== 'empty' ? q.e : null; if (e) { q.gx = e.x; q.gz = e.z; }
        const gy = Math.max(G.Me.groundY(q.gx, q.gz), G.W.WATER) + (e ? 2.7 : 0.16); q.x = lerp(q.x0, q.gx, u); q.z = lerp(q.z0, q.gz, u); q.y = q.y0 + (gy - q.y0) * u * u; q.r += dt * 7;
        if (u < 1) continue; if (!e) { q.done = 0.01; G.A.play('step'); continue; }
        this.drops.splice(this.drops.indexOf(q), 1); this.caught(e, q.k);
      }
    },
    caught(e, k) {
      const o = this.opt(), it = ITEMS.find(i => i[0] === k), first = e.xg !== e.g, y = G.W.h(e.x, e.z) + 2.8; if (e.wave != null || e.st === 'parked') e.wave = 2.4;
      for (let i = 0; i < 16; i++) G.P.spawn({ x: e.x + (rnd() - 0.5) * 1.4, y, z: e.z + (rnd() - 0.5) * 1.4, vy: 1 + rnd() * 1.6, vx: (rnd() - 0.5) * 2, vz: (rnd() - 0.5) * 2, grav: 2, life: 1.3, s0: 0.13, s1: 0.03, col: [[1, 0.82, 0.3], [0.5, 0.95, 0.6], [1, 0.45, 0.4]][i % 3], a: 1, add: true });
      const L = k === 'sock' ? [['袜子！天上掉袜子了！', 'A stocking! From the sky!'], ['刚好缺一只袜子', 'Just the sock I was missing']] : [['圣诞快乐！', 'Merry Christmas!'], ['快看，圣诞老人！', 'Look, it’s Santa!'], ['谢谢圣诞老人！', 'Thank you, Santa!']], s = L[rnd() * L.length | 0]; G.Ride.sayVan(e, tt(s[0], s[1]), 2.4);
      if (e.st !== 'parked') { G.A.tone(466, 0.12, 'square', 0.03, 0.15); G.A.tone(466, 0.16, 'square', 0.03, 0.34); } G.A.play('pop'); this.bells(1);
      if (!first) return; e.xg = e.g; o.gifts++; G.UI.toast(tt('「' + e.g.name + '」接到了' + it[1] + '（第 ' + o.gifts + ' 份）', e.g.name + ' caught ' + it[2] + ' (gift no. ' + o.gifts + ')'), 'good');
    },
    // 圣诞老人的喇叭：HO HO HO。真人录音（CC0，来源见 docs/PLAYTEST_VANLIFE.md），2.6 秒
    hoho() {
      if (!this.riding() || this.hoT > time) return false; this.hoT = time + 2.6; G.A.sample('hohoho', 0.75, 0, G.A.echoes(this.deer.x, this.deer.z, G.W.h(this.deer.x, this.deer.z) + (this.deer.j || 0), G.Cam.yaw || 0)); G.Me.wave = 1.6; G.UI.say('me', 'HO HO HO！', 2.4);
      let n = 0; for (const e of G.Guests.list) if (e.st === 'parked' && e.cx != null && !e.friend && n < 2 && Math.hypot(e.cx - G.Me.x, e.cz - G.Me.z) < 24) { n++; e.wave = 2.2; setTimeout(() => { if (e.cx != null) G.UI.sayAt(() => e.cx == null ? null : [e.cx, (e.cyy || 0) + 1.75, e.cz], n % 2 ? tt('是圣诞老人！', 'It’s Santa!') : 'Ho ho ho！', 2); }, 900 + n * 350); }
      return true;
    },
    jump() { const D = this.deer; if (!this.riding() || D.j > 0 || D.vj > 0) return false; D.vj = RIDE.jump; this.bells(); return true; },
    // 铃铛：只在骑上、起跑、起跳、起飞落地、送礼时轻轻响，1.5 秒内不重复；脚步不带铃（2026-12-24 试玩反馈「太吵」）
    bells(soft) { const A = G.A, v = soft ? 0.006 : 0.012; if (!A.ctx) return; const t = A.ctx.currentTime; if (t - (this.bellT == null ? -9 : this.bellT) < 1.5) return; this.bellT = t; [1568, 2093, 2637].forEach((f, i) => A.tone(f * (0.98 + rnd() * 0.04), 0.22, 'sine', v, i * 0.07)); },
    // Me.update 在 deer 模式下交给这里：位置、朝向、速度都由驯鹿算，再同步给人
    ride(dt, inp) {
      const Me = G.Me, W = G.W, D = this.deer, C = G.Car; D.mt = Math.min(1, D.mt + dt / 0.35);
      const circ0 = () => G.dynCircles.concat([-1.75, 0, 1.75].map(o => ({ x: C.x + Math.sin(C.yaw) * o, z: C.z + Math.cos(C.yaw) * o, r: 1.05 })), [TREE]);
      const th0 = Math.abs(inp.th) > 0.1 ? inp.th : 0; if (th0 >= 0) D.brk = 0; const th = D.brk ? 0 : th0;   // 刚落地还按着 S：先停稳，松开再按才倒车
      const set = !!D.fly && this.settle(dt, th, inp.brake), want = set ? D.setV : D.fly ? (th > 0 ? lerp(FLY.glide, inp.run ? FLY.fast : FLY.cruise, th) : th < 0 ? FLY.slow : FLY.glide) : th > 0 ? (inp.run ? RIDE.run : RIDE.trot) * th : th < 0 ? (D.v > 0.6 ? 0 : (inp.run ? RIDE.backRun : RIDE.back) * th) : 0;
      const a = want > D.v ? (inp.run ? 11 : 5.5) : set || D.brk ? 13 : th < 0 ? (D.v > 0.05 ? 13 : TURN.backAcc) : 5; D.v += clamp(want - D.v, -a * dt, a * dt);
      const slg = this.sleigh(), PR = slg ? 0.75 : 0.55, sp = Math.abs(D.v), back = !D.fly && (D.v < -0.02 || (th < 0 && D.v <= 0.02)), D0 = [D.x, D.z, D.yaw], S0 = [this.sl.x, this.sl.z, this.sl.yaw];
      this.steer(dt, inp.st, sp, back, slg); D.lean = damp(D.lean, clamp(-D.w * sp * (D.fly ? 0.02 : 0.012), D.fly ? -0.42 : -0.2, D.fly ? 0.42 : 0.2), D.fly ? 3.5 : 6, dt);
      this.coolT -= dt; D.rein = Math.max(0, D.rein - dt * 1.6);
      if (inp.run && th > 0 && !D.was) { D.rein = 1; this.bells(); G.A.noise(0.4, 900, 0.05); } D.was = inp.run && th > 0;   // 加速靠抖缰绳、铃铛和星光，不抽鞭子
      this.stars(dt, sp);
      D.run = damp(D.run, clamp((sp - 6.5) / 4.5, 0, 1), 5, dt);
      // 跳
      if (inp.brake && !jumpHeld && !D.fly) this.jump(); jumpHeld = !!inp.brake;
      D.hold = inp.brake ? D.hold + dt : 0; if (!D.fly && D.hold > FLY.hold && D.j > 0) this.takeoff();
      if (!D.fly && (D.vj !== 0 || D.j > 0)) { D.j += D.vj * dt; D.vj -= RIDE.g * dt; if (D.j <= 0) { D.j = 0; D.vj = 0; this.kick(14, 2.2); G.A.play('step'); } }
      // 走一步：挡路的规则和步行一样，只是身子宽一点、能涉浅水
      if (D.fly) { const L = W.LIMIT - 1; D.x = clamp(D.x + Math.sin(D.yaw) * D.v * dt, -L, L); D.z = clamp(D.z + Math.cos(D.yaw) * D.v * dt, -L, L); }
      else if (sp > 0.01) {
        const n = Math.max(1, Math.ceil(sp * dt / 0.3)), st = dt / n, ox = D.x, oz = D.z; let hit = false;
        const circ = circ0();
        for (let i = 0; i < n && !hit; i++) {
          let nx = D.x + Math.sin(D.yaw) * D.v * st, nz = D.z + Math.cos(D.yaw) * D.v * st; const p = W.push(nx, nz, PR); nx += p[0]; nz += p[1];
          for (const q of circ) { const dx = nx - q.x, dz = nz - q.z, dd = Math.hypot(dx, dz), m = PR + q.r; if (dd < m && dd > 1e-4) { nx += dx / dd * (m - dd); nz += dz / dd * (m - dd); } }
          const gy = Me.groundY(nx, nz), g0 = Me.groundY(D.x, D.z), step = Math.hypot(nx - D.x, nz - D.z);
          if (W.WATER - gy > RIDE.wade || (W.inMtn(nx, nz) && Math.abs(gy - g0) > step * 1.4 + 0.02) || Math.abs(nx) > W.LIMIT || Math.abs(nz) > W.LIMIT) { hit = true; break; }
          D.x = nx; D.z = nz;
        }
        const moved = Math.hypot(D.x - ox, D.z - oz); if (moved < sp * dt * 0.6) D.v = Math.sign(D.v) * moved / dt;
      }
      D.gs = damp(D.gs, Math.max(Math.abs(D.v), Math.abs(D.w) * 0.85), 12, dt);
      const f0 = D.ph; D.ph += dt * (D.gs < 0.05 ? 0 : 4.6 + D.gs * 0.82 - 0.8 * Math.max(0, 1 - D.gs / 3)) * (D.v < -0.02 ? -1 : 1) * (D.fly ? 0.7 : 1);
      if (sp > 1 && D.j <= 0 && Math.floor(D.ph / Math.PI) !== Math.floor(f0 / Math.PI)) { this.kick(D.run > 0.4 ? 7 : 2, D.run > 0.4 ? 1.7 : 0.7); G.A.play('step'); }
      const g = Me.groundY(D.x, D.z); D.y = g < D.y ? damp(D.y, g, 18, dt) : damp(D.y, g, 26, dt); if (Math.abs(D.y - g) > 1.2) D.y = g;
      if (D.fly) { this.air(dt, th, inp.brake); }
      if (slg) {
        this.trail(dt, circ0());
        // 倒车时雪橇走在前头：它顶住东西、要进深水或出界，整队就停下，不往驯鹿身上挤
        if (D.v < 0) { const S = this.sl, S1 = Math.hypot(D.x - S.x, D.z - S.z), was = Math.hypot(D0[0] - S0[0], D0[1] - S0[1]); if ((S1 < HITCH - 0.06 && S1 < was) || W.WATER - Me.groundY(S.x, S.z) > RIDE.wade || Math.abs(S.x) > W.LIMIT || Math.abs(S.z) > W.LIMIT) { [D.x, D.z, D.yaw] = D0; [S.x, S.z, S.yaw] = S0; D.v = 0; D.w = 0; } }
      }
      const at = slg ? M.tp(this.sleighM(), 0, 0.44, -0.4) : null; if (at) { Me.x = at[0]; Me.y = at[1]; Me.z = at[2]; } else { Me.x = D.x; Me.z = D.z; Me.y = D.y + D.j + RIDE.top - 0.34; }
      D.cam = damp(D.cam, slg && back ? 0.1 : 1, 3, dt);   // 倒车时镜头跟着雪橇，不跟着驯鹿左右摆
      Me.yaw = slg ? this.sl.yaw + G.angDiff(this.sl.yaw, D.yaw) * D.cam : D.yaw; Me.sp = Math.abs(D.v); Me.vel = Me.sp; Me.running = D.run; Me.t += dt; Me.wave = Math.max(0, Me.wave - dt); if (Me.emo && (Me.emo.t -= dt) <= 0) Me.emo = null;
      Me.eyeT -= dt; if (Me.eyeT < 0) { Me.blink = 0.13; Me.eyeT = 2 + rnd() * 3; } Me.blink -= dt;
    },
    /* 转向：角速度慢慢加上去；跑起来按最小转弯半径走弧线，停着只能小步踏着转身。
       倒车和开车一样：A 让车尾往左。雪橇倒车时由驯鹿摆出折角来推着它转，松开方向就自己摆正，所以不会越折越歪 */
    steer(dt, st, sp, back, slg) {
      const D = this.deer, T = TURN, L = G.W.LIMIT - 26;
      // 飞到山谷边上：自己慢慢掉头回来
      if (D.fly && ((Math.abs(D.x) > L && D.x * Math.sin(D.yaw) > 0) || (Math.abs(D.z) > L && D.z * Math.cos(D.yaw) > 0))) st = clamp(G.angDiff(D.yaw, Math.atan2(-D.x, -D.z)) * 2, -1, 1);
      const full = lerp(2.5, 1.45, clamp(sp / RIDE.run, 0, 1)) * (D.j > 0 && !D.fly ? 0.45 : 1);
      if (slg && back) {
        // 倒快了折角会自己越滚越大：快退时折角收小一点，并把雪橇正在转的那一份先补上
        const f = G.angDiff(this.sl.yaw, D.yaw), q = clamp((sp - RIDE.back) / 1.2, 0, 1), w = clamp((st * lerp(T.backFold, 0.36, q) - f) * 3.2, -1.1, 1.1) + q * D.v * Math.sin(f) / HITCH; D.w = damp(D.w, w, T.ease + q * 5, dt);
      } else if (slg) {
        const f = G.angDiff(this.sl.yaw, D.yaw), lim = lerp(T.fold0, T.fold, clamp(sp / 3, 0, 1)); let w = st * Math.max(Math.min(full * 0.82, sp / T.turnR), T.stepS * (1 - clamp(sp / 2, 0, 1)));
        if (f * w > 0) w *= clamp((lim - Math.abs(f)) / 0.15, 0, 1);   // 快折到头了就转不动，等雪橇跟上来
        D.w = damp(D.w, w, T.ease, dt);
      } else D.w = damp(D.w, (back && sp > 0.3 ? -0.55 : 1) * st * Math.max(full * clamp(sp / 3, 0, 1), T.stepD), T.ease, dt);
      D.yaw += D.w * dt;
    },
    // 雪橇跟在后面：挂点到雪橇中心的距离不变，折角最多约 60°；自己也会被树、车推开，推不开就拖慢驯鹿
    trail(dt, circ) {
      const D = this.deer, S = this.sl, W = G.W; let a = Math.atan2(D.x - S.x, D.z - S.z); const d0 = clamp(G.angDiff(D.yaw, a), -1.05, 1.05); a = D.yaw + d0;
      let x = D.x - Math.sin(a) * HITCH, z = D.z - Math.cos(a) * HITCH; const p = D.fly ? [0, 0] : W.push(x, z, 0.7); let ox = p[0], oz = p[1];
      if (!D.fly) for (const q of circ) { const dx = x + ox - q.x, dz = z + oz - q.z, dd = Math.hypot(dx, dz), m = 0.7 + q.r; if (dd < m && dd > 1e-4) { ox += dx / dd * (m - dd); oz += dz / dd * (m - dd); } }
      if (Math.hypot(ox, oz) > 0.5) { D.v *= Math.exp(-6 * dt); }
      S.x = x + ox; S.z = z + oz; S.yaw += G.angDiff(S.yaw, Math.atan2(D.x - S.x, D.z - S.z)) * (1 - Math.exp(-30 * dt));
      const g = G.Me.groundY(S.x, S.z), f = W.gy(S.x + Math.sin(S.yaw) * 0.9, S.z + Math.cos(S.yaw) * 0.9), b = W.gy(S.x - Math.sin(S.yaw) * 0.9, S.z - Math.cos(S.yaw) * 0.9);
      S.y = Math.abs(S.y - g) > 1.2 ? g : damp(S.y, Math.max(g, W.WATER - 0.12), 20, dt); if (D.fly) { S.fy = damp(S.fy, D.fy, 5, dt); S.j = Math.max(0, S.fy - S.y); S.tilt = damp(S.tilt, -clamp(D.vy * 0.045, -0.28, 0.32), 5, dt); return; }
      const j0 = S.j; S.j = damp(S.j, D.j, 11, dt); S.tilt = damp(S.tilt, clamp(Math.atan2(b - f, 1.8), -0.5, 0.5) - clamp((S.j - j0) / Math.max(dt, 1e-3) * 0.05, -0.25, 0.25), 9, dt);
      const sp = Math.abs(D.v); if (sp > 3 && S.j < 0.05 && rnd() < dt * sp * 4) { const s = rnd() < 0.5 ? -1 : 1, c = Math.cos(S.yaw), n = Math.sin(S.yaw); G.P.spawn({ x: S.x + c * s * 0.45 - n * 1.1, y: S.y + 0.08, z: S.z - n * s * 0.45 - c * 1.1, vx: (rnd() - 0.5) + c * s * 0.8, vy: 0.5 + rnd() * sp * 0.1, vz: (rnd() - 0.5) - n * s * 0.8, grav: 3, life: 0.7, s0: 0.1, s1: 0.34, col: SNOWDUST, a: 0.8, drag: 0.8 }); }
    },
    sleighM() { const S = this.sl; return M.chain(M.trans(S.x, S.y + S.j, S.z), M.rotY(S.yaw), M.rotX(S.tilt), M.rotZ(this.deer.lean * 0.6)); },
    kick(n, k) {
      const D = this.deer, W = G.W, wet = W.surface(D.x, D.z).type === 'water', s = Math.sin(D.yaw), c = Math.cos(D.yaw), y = wet ? W.WATER + 0.05 : D.y + 0.08;
      for (let i = 0; i < n; i++) { const o = (rnd() - 0.5) * 0.5, b = 0.3 + rnd() * 0.5; G.P.spawn({ x: D.x - s * b + c * o, y, z: D.z - c * b - s * o, vx: -s * D.v * 0.16 + (rnd() - 0.5) * k, vy: 0.6 + rnd() * k, vz: -c * D.v * 0.16 + (rnd() - 0.5) * k, grav: wet ? 6 : 3.4, life: 0.55 + rnd() * 0.4, s0: 0.08 + rnd() * 0.07, s1: wet ? 0.1 : 0.26, col: wet ? [0.88, 0.96, 1] : SNOWDUST, a: 0.85, drag: 0.8 }); }
    },
    // 骑着经过停好的露营者：每位客人每次来访送一份。不给金币，也不算今日心愿
    gifts() {
      const D = this.deer, o = this.opt(), Me = G.Me;
      for (const e of G.Guests.list) {
        if (e.st !== 'parked' || e.cx == null || e.friend || !e.g || e.xg === e.g || Math.hypot(e.cx - D.x, e.cz - D.z) > RIDE.gift) continue;
        e.xg = e.g; e.wave = 2.4; o.gifts++;
        const y0 = Me.y + 1, y1 = (e.cyy || 0) + 1.1, T = 0.7; G.P.spawn({ x: Me.x, y: y0, z: Me.z, vx: (e.cx - Me.x) / T, vz: (e.cz - Me.z) / T, vy: (y1 - y0) / T + 3 * T, grav: 6, life: T, s0: 0.24, s1: 0.2, col: [0.86, 0.22, 0.18], a: 1 });
        for (let i = 0; i < 10; i++) G.P.spawn({ x: e.cx + (rnd() - 0.5), y: y1 + 0.4, z: e.cz + (rnd() - 0.5), vy: 0.7 + rnd() * 0.8, vx: (rnd() - 0.5), vz: (rnd() - 0.5), life: 1.3, s0: 0.1, s1: 0.03, col: i % 2 ? [1, 0.82, 0.3] : [0.5, 0.95, 0.6], a: 1, add: true });
        G.UI.sayAt(() => e.cx == null ? null : [e.cx, (e.cyy || 0) + 1.75, e.cz], [tt('圣诞快乐！', 'Merry Christmas!'), tt('哇，谢谢你！', 'Oh, thank you!'), tt('是驯鹿！', 'A reindeer!')][o.gifts % 3], 2.2);
        this.bells(); G.UI.toast(tt('给 ', 'You dropped off a gift for ') + e.g.name + tt(' 送了一份圣诞礼物（第 ', ' (gift no. ') + o.gifts + tt(' 份）', ')'), 'good');
        return;
      }
    },
    tick(dt, live) {
      time += dt; if (!this.on) return; const D = this.deer, Me = G.Me;
      if (wasRide && !this.riding()) { wasRide = false; D.v = 0; this.land0(); }   // 从别处被带走（回家位等）：驯鹿留在原地
      if (this.riding()) { D.away = 0; if (live && !D.fly) this.gifts(); if (live) this.falling(dt); return; }
      if (live) this.falling(dt);
      const g = G.W.gy(D.x, D.z); D.y = Math.abs(D.y - g) > 0.6 ? Me.groundY(D.x, D.z) : damp(D.y, Me.groundY(D.x, D.z), 10, dt); D.run = damp(D.run, 0, 5, dt); D.gs = damp(D.gs, 0, 8, dt); D.w = 0; D.cam = 1; D.lean = damp(D.lean, 0, 5, dt); if (this.sleigh()) { const S = this.sl; S.y = Me.groundY(S.x, S.z); S.j = damp(S.j, 0, 10, dt); S.tilt = damp(S.tilt, 0, 5, dt); }
      // 自己走回家：离开驯鹿很远，过一会儿它就回到营地等你
      const P = Me.mode === 'drive' ? G.Car : Me; D.away = Math.hypot(P.x - D.x, P.z - D.z) > 55 && Math.hypot(HOME.x - D.x, HOME.z - D.z) > 3 ? D.away + dt : 0;
      if (D.away > 6) this.home();
    },
    home() { this.land0(); Object.assign(this.deer, { x: HOME.x, z: HOME.z, yaw: HOME.yaw, y: G.W.h(HOME.x, HOME.z), v: 0, j: 0, vj: 0, away: 0 }); Object.assign(this.sl, { x: HOME.x - Math.sin(HOME.yaw) * HITCH, z: HOME.z - Math.cos(HOME.yaw) * HITCH, yaw: HOME.yaw, j: 0, tilt: 0 }); this.sl.y = G.W.h(this.sl.x, this.sl.z); },
    // 车和行人绕开树、站着的驯鹿。每帧 Guests.update 会清空 dynCircles，之后再放进去
    // 跟随镜头被圣诞树挡住（起步时它正好在身后）：树淡出，离开就恢复。画法和出发页「尺寸」相同（core.js 的 cam.cut）
    cutK: 0,
    treeCut(cam, dt) {
      const p = cam.pos, F = cam.focus; let want = 0;
      if (this.on && G.playing && G.Cam.mode === 0 && !G.Cam.inside && F) {
        const dx = F[0] - p[0], dz = F[2] - p[2], n = Math.hypot(dx, dz) || 1, a = ((TREE.x - p[0]) * dx + (TREE.z - p[2]) * dz) / n, l = Math.abs((TREE.x - p[0]) * dz - (TREE.z - p[2]) * dx) / n;
        if (l < 2.6 && a > -2.4 && a < n - 0.5 && lerp(p[1], F[1], clamp(a / n, 0, 1)) < G.W.h(TREE.x, TREE.z) + 7) want = 1;
      }
      this.cutK = G.Cam.t < 0.1 ? want : this.cutK + (want - this.cutK) * Math.min(1, dt * 9); if (this.cutK < 0.02 || !F) return;
      const t = cam.target, f = [t[0] - p[0], t[1] - p[1], t[2] - p[2]], q = Math.hypot(f[0], f[1], f[2]) || 1;
      cam.cut = { k: this.cutK, y: G.W.h(TREE.x, TREE.z) + 0.95, c: [TREE.x, TREE.z, 2.4], d: ((F[0] - p[0]) * f[0] + (F[1] - p[1]) * f[1] + (F[2] - p[2]) * f[2]) / q - (G.Me.mode === 'drive' ? 3.6 : 1.6) };
    },
    collide() { if (!this.on) return; G.dynCircles.push({ x: TREE.x, z: TREE.z, r: TREE.r }); if (!this.riding()) G.dynCircles.push({ x: this.deer.x, z: this.deer.z, r: 0.5 }); for (const h of HERD) G.dynCircles.push({ x: h.x, z: h.z, r: 0.5 }); { const S = this.sleigh() ? this.sl : SLEIGH; if (S === SLEIGH || !this.riding()) G.dynCircles.push({ x: S.x, z: S.z, r: 0.95 }); } for (const m of MEN) G.dynCircles.push({ x: m.x, z: m.z, r: 0.5 }); },

    /* ---------- 画 ---------- */
    draw(env) {
      if (!this.on) return; const R = G.R, night = env.night, glow = 0.55 + night * 0.45, tw = Math.sin(time * 2.4) > 0 ? 1 : 0;
      R.draw(ms.camp, null, { emitMul: glow, snow: 0.9 });
      R.draw(ms.bulbA, null, { emitAdd: tw ? 1 : 0.25, shadow: false }); R.draw(ms.bulbB, null, { emitAdd: tw ? 0.25 : 1, shadow: false });
      if (night > 0.2 && rnd() < 0.12) { const a = rnd() * 6.28, h = rnd() * 5, r = 2 - h * 0.3; G.P.spawn({ x: TREE.x + Math.cos(a) * r, y: G.W.h(TREE.x, TREE.z) + 1 + h, z: TREE.z + Math.sin(a) * r, life: 1.1, s0: 0.2, s1: 0.4, col: [1, 0.8, 0.45], a: 0.3, add: true }); }
      for (const q of this.drops) R.draw(ms[q.k], M.chain(M.trans(q.x, q.y, q.z), M.rotY(q.r * 0.6), M.rotX(q.done ? 0 : q.r)), q.done > 20 ? { emitMul: 1, tint: [1, 1, 1] } : { emitMul: 1 });
      const P = G.Me.mode === 'drive' ? G.Car : G.Me;
      HERD.forEach((h, i) => { h.hi = Math.max(0, (h.hi || 0) - Math.min(0.05, time - (h.at || time))); h.at = time; if (Math.hypot(h.x - P.x, h.z - P.z) < 90) this.drawDeer({ x: h.x, y: G.W.h(h.x, h.z), z: h.z, yaw: h.yaw, v: 0, ph: 0, j: h.hi > 0.9 ? Math.sin((1.4 - h.hi) * 6.28) * 0.12 : 0, run: 0, lean: 0, eat: h.hi > 0 ? 0 : 0.5 + 0.5 * Math.sin(time * 0.35 + i * 2.6), i: i + 1 }, env); });
      const D = this.deer, c = Math.cos(D.yaw), s = Math.sin(D.yaw);
      if (this.sleigh()) {   // 两头并排：红鼻子的铃铛在左，另一头步子错开一点
        const A = this.drawDeer({ ...D, x: D.x + c * 0.4, z: D.z - s * 0.4 }, env), B = this.drawDeer({ ...D, x: D.x - c * 0.4, z: D.z + s * 0.4, ph: D.ph + 0.7, i: 1 }, env), S = this.sleighM(), one = { tint: RD, shadow: false };
        R.draw(ms.sleigh, S, { emitMul: glow, snow: 0.35 });
        for (const q of [[A, 0.4], [B, -0.4]]) for (const e of [-0.2, 0.2]) R.draw(G.MD.unit, M.seg(M.tp(S, q[1], 0.55, 0.9), M.tp(q[0], e, 0.95, 0.3), 0.035, 0.035), { tint: BD });
        if (this.riding()) this.drawDriver(S, [A, B], env, one);
      } else { R.draw(ms.sleigh, M.chain(M.trans(SLEIGH.x, G.W.h(SLEIGH.x, SLEIGH.z), SLEIGH.z), M.rotY(SLEIGH.yaw)), { emitMul: glow, snow: 0.8 }); const body = this.drawDeer(D, env); if (this.riding()) this.drawRider(D, body, env); }
      this.noseLight(env); if (this.opt().art) this.drawArt(env, tw);
    },
    // 步态：慢跑时对角的两条腿一起，奔驰时前腿一对、后腿一对
    drawDeer(D, env) {
      const R = G.R, sp = Math.max(Math.abs(D.v), D.gs || 0), k = clamp(sp / 1.5, 0, 1), g = D.run, look = clamp((D.w || 0) * 0.32, -0.42, 0.42), ph = D.ph, air = D.fly ? 0 : clamp(D.j * 3, 0, 1), o = { emitMul: 1, emitAdd: env.night * 0.05 };
      const bob = (Math.abs(Math.sin(ph)) * 0.05 * (1 - g) + (0.5 + 0.5 * Math.sin(ph)) * 0.15 * g) * k + D.j, pit = (Math.sin(ph + 0.7) * 0.13 * g * k) * (1 - air) - clamp((D.vj || 0) * 0.055, -0.28, 0.28) * air - (D.fly ? clamp(D.vy * 0.05, -0.3, 0.36) : 0);
      const base = M.chain(M.trans(D.x, D.y, D.z), M.rotY(D.yaw)), body = M.chain(base, M.trans(0, 0.98 + bob, 0), M.rotX(pit), M.rotZ(D.lean), M.trans(0, -0.98, 0));
      R.draw(D.i ? ms.body2 : ms.body, body, o);
      const nod = Math.sin(ph * (g > 0.5 ? 1 : 2) + 1) * 0.09 * k, idle = (1 - k) * Math.sin(time * 0.7 + (D.i || 0) * 2) * 0.22, eat = (D.eat || 0) * (1 - k);
      const hm = M.chain(body, M.trans(0, 1.1, 0.5), M.rotY(idle + look), M.rotX(0.22 * g * k + nod + G.smooth(0.55, 0.95, eat) * 1.55)); if (!D.i) this.headM = hm; R.draw(D.i ? ms.head2 : ms.head, hm, o);
      const PH = [[1, 1, 0, 0], [-1, 1, Math.PI, 0.55], [1, -1, Math.PI, Math.PI * 0.9], [-1, -1, 0, Math.PI * 0.9 + 0.5]];
      for (const L of PH) {
        const p = ph + lerp(L[2], L[3], g), A = (0.34 + 0.2 * Math.min(1, sp / 6) + 0.24 * g) * k; let up = -Math.sin(p) * A, lo = Math.max(0, Math.cos(p)) * (0.5 + 0.75 * g) * k * L[1];
        if (L[1] > 0) { up = lerp(up, -0.75, air); lo = lerp(lo, 1.15, air); } else { up = lerp(up, 0.62, air); lo = lerp(-Math.abs(lo) * 0.2 + Math.max(0, Math.cos(p)) * 0.7 * k, 0.35, air); }
        const h = M.chain(body, M.trans(L[0] * 0.15, 0.84, L[1] * 0.44), M.rotX(up)); R.draw(ms.legU, h, o); R.draw(ms.legL, M.chain(h, M.trans(0, -0.4, 0), M.rotX(lo)), o);
      }
      return body;
    },
    // 坐在雪橇上：两手握缰，奔驰时往前倾
    drawDriver(S, deer, env, rein) {
      const Me = G.Me, D = this.deer, g = D.run, k = clamp(Math.abs(D.v) / 4, 0, 1), sh = Math.sin(D.ph * 2) * 0.025 * k; let base = M.chain(S, M.trans(0, 0.44 + Math.abs(sh), -0.4));
      if (D.mt < 1 && D.from) { const e = D.mt * D.mt * (3 - 2 * D.mt), q = M.tp(base, 0, 0, 0); base = M.chain(M.trans(lerp(D.from[0], q[0], e), lerp(D.from[1], q[1], e) + Math.sin(e * Math.PI) * 0.45, lerp(D.from[2], q[2], e)), M.rotY(this.sl.yaw)); }
      const pitch = 0.05 + g * 0.24, hy = 0.66 + sh + Math.sin((1 - D.rein) * Math.PI * 4) * 0.13 * D.rein, hz = 0.42 + g * 0.08, pose = { legL: -1.35, legR: -1.35, pitch, headPitch: -pitch * 0.8, headYaw: clamp(G.angDiff(this.sl.yaw, D.yaw), -0.7, 0.7), blink: Me.blink > 0, handL: [0.17, hy, hz], handR: [-0.17, hy, hz] };
      if (Me.wave > 0) pose.handR = [-0.46 + Math.sin(Me.t * 15) * 0.12, 1.22, 0.06];
      pose.noHead = G.Cam.mode === 1 && !G.snapReq && G.playing; Me.baseM = base; G.drawChar(G.MD.chars[0], base, pose, env.night * 0.22);
      for (const s of [1, -1]) if (s > 0 || Me.wave <= 0) G.R.draw(G.MD.unit, M.seg(M.tp(base, s * 0.17, hy, hz), M.tp(deer[s > 0 ? 0 : 1], 0, 1.3, 0.72), 0.022, 0.022), rein);
    },
    drawRider(D, body, env) {
      const Me = G.Me, g = D.run, k = clamp(Math.abs(D.v) / 4, 0, 1), post = Math.max(0, Math.sin(D.ph + 0.4)) * 0.06 * k; let base = M.chain(body, M.trans(0, RIDE.top - 0.34 + post, RIDE.seatZ));
      if (D.mt < 1 && D.from) { const e = D.mt * D.mt * (3 - 2 * D.mt), q = M.tp(base, 0, 0, 0); base = M.chain(M.trans(lerp(D.from[0], q[0], e), lerp(D.from[1], q[1], e) + Math.sin(e * Math.PI) * 0.45, lerp(D.from[2], q[2], e)), M.rotY(D.yaw)); }
      const pitch = 0.08 + g * 0.42, hy = 0.6 - g * 0.06, hz = 0.36 + g * 0.14 + Math.sin(D.ph) * 0.03 * k, pose = { legL: -0.62, legR: -0.62, spread: 0.13, splay: 0.24, pitch, headPitch: -pitch * 0.75, headYaw: 0, blink: Me.blink > 0, handL: [0.13, hy, hz], handR: [-0.13, hy, hz], twist: 0 };
      if (Me.wave > 0) pose.handR = [-0.46 + Math.sin(Me.t * 15) * 0.12, 1.22, 0.06];
      pose.noHead = G.Cam.mode === 1 && !G.snapReq && G.playing; Me.baseM = base; G.drawChar(G.MD.chars[0], base, pose, env.night * 0.22);
      const bit = M.tp(body, 0, 1.5, 0.98); for (const s of [1, -1]) if (s > 0 || Me.wave <= 0) G.R.draw(G.MD.unit, M.seg(M.tp(base, s * 0.13, hy, hz), [bit[0], bit[1] - 0.02, bit[2]], 0.025, 0.025), { tint: RD, shadow: false });
    },
    // 车身涂鸦：贴着车漆外 1 厘米多的笔画几何，和车漆一起受光。中门上的那只鹿跟着门滑
    drawArt(env, tw) {
      const C = G.Car, b = C.rs && C.rs.bodyM; if (!b) return; const R = G.R, V = G.VAN, pv = C.rs.pv, H = pv ? pv.H : V.VARIANTS[G.S.variant].H, sk = C.slide || 0, e = 1 - (1 - sk) * (1 - sk), lift = { emitAdd: 0.04 + env.night * 0.16, shadow: false };
      if (pv && pv.dL) { if (ms.artL !== pv.dL) { R.free(ms.artPv); ms.artPv = R.mesh(V.tail(ms.artD, pv.dL)); ms.artL = pv.dL; } R.draw(ms.artPv, b, lift); } else R.draw(ms.art, b, lift);
      if (!(G.Sit && G.Sit.on && sk >= 1)) R.draw(ms.artDoor, sk > 0.001 ? M.chain(b, M.trans(-V.SLIDE.out * Math.min(1, e * 4), 0, -V.SLIDE.back * e)) : b, lift);
      const roof = M.chain(b, M.trans(0, H - 2.5, 0)); R.draw(ms.roofA, roof, { emitAdd: tw ? 1 : 0.3, shadow: false }); R.draw(ms.roofB, roof, { emitAdd: tw ? 0.3 : 1, shadow: false });
      R.draw(ms.wreath, M.chain(b, M.trans(0, 1.0, G.S.up.bullbar ? 3.05 : 2.86), M.scale(0.46, 0.46, 0.46)), {});
    }
  };

  /* ---------- 模型 ---------- */
  function build() {
    ms = X.ms = {}; const W = G.W, y = (x, z) => W.h(x, z); let g;
    /* 驯鹿：原点在四蹄中间的地面，朝 +z */
    const body = (ride) => {
      const q = new G.Geo(); q.box(0, 0.98, -0.02, 0.4, 0.42, 1.12, BR, { tx: 0.9 }); q.box(0, 1.0, 0.42, 0.44, 0.5, 0.36, BR, { tx: 0.85, tz: 0.9 }); q.box(0, 0.98, -0.44, 0.43, 0.46, 0.36, BR, { tx: 0.88 }); q.box(0, 0.78, 0, 0.3, 0.06, 0.9, CR);
      q.box(0, 0.98, 0.61, 0.3, 0.42, 0.08, CR, { tx: 0.8 }); q.box(0, 1.12, -0.66, 0.13, 0.18, 0.12, WH, { m: M.rotX(-0.4) });
      if (ride) { q.box(0, 1.2, -0.08, 0.44, 0.05, 0.62, R3); for (const s of [-1, 1]) { q.box(s * 0.225, 1.03, -0.08, 0.03, 0.34, 0.62, R3); q.box(s * 0.235, 0.875, -0.08, 0.025, 0.04, 0.64, GO); q.box(s * 0.243, 1.04, -0.08, 0.012, 0.13, 0.13, WH, { m: M.rotX(0.785) }); } q.box(0, 1.235, -0.37, 0.4, 0.09, 0.06, RD); q.box(0, 1.235, 0.2, 0.34, 0.07, 0.05, RD); }
      return q.build();
    };
    const head = (ride) => {   // 原点在脖子根
      const q = new G.Geo(), F = G.mul3(BR, 1.05); q.m = M.seg([0, -0.08, -0.06], [0, 0.42, 0.24], 0.24, 0.27); q.box(0, 0, 0, 1, 1, 1, BR); q.m = M.seg([0, -0.12, 0.08], [0, 0.32, 0.31], 0.17, 0.1); q.box(0, 0, 0, 1, 1, 1, CR); q.m = null;
      q.box(0, 0.5, 0.33, 0.29, 0.28, 0.34, F, { tx: 0.9, tz: 0.92 }); q.box(0, 0.43, 0.56, 0.21, 0.18, 0.2, CR, { tx: 0.88 });
      if (ride) q.box(0, 0.485, 0.675, 0.12, 0.11, 0.09, hex('#e8322c'), { e: 0.85 }); else q.box(0, 0.49, 0.665, 0.1, 0.07, 0.05, DK);
      for (const s of [-1, 1]) {
        q.box(s * 0.148, 0.54, 0.39, 0.02, 0.09, 0.07, DK); q.box(s * 0.155, 0.56, 0.4, 0.015, 0.03, 0.025, [1, 1, 1]); q.box(s * 0.22, 0.6, 0.24, 0.17, 0.07, 0.05, F, { m: M.rotZ(s * 0.35) });
        const bar = (a, b, w) => { q.m = M.seg([s * a[0], a[1], a[2]], [s * b[0], b[1], b[2]], w, w); q.box(0, 0, 0, 1, 1, 1, CR); q.m = null; };
        bar([0.08, 0.62, 0.28], [0.22, 0.88, 0.18], 0.05); bar([0.22, 0.88, 0.18], [0.36, 1.14, 0.2], 0.045); bar([0.36, 1.14, 0.2], [0.32, 1.32, 0.26], 0.035); bar([0.2, 0.84, 0.19], [0.17, 0.98, 0.4], 0.035); bar([0.3, 1.02, 0.19], [0.48, 1.1, 0.22], 0.035); bar([0.31, 1.03, 0.19], [0.24, 1.22, 0.1], 0.032);
      }
      if (ride) { q.m = M.chain(M.trans(0, 0.1, 0.08), M.rotX(0.5)); q.box(0, 0, 0, 0.31, 0.09, 0.36, R3); for (const a of [-0.1, 0, 0.1]) q.box(a, -0.05, 0.19, 0.07, 0.07, 0.07, GO, { e: 0.25 }); q.m = null; q.box(0, 0.44, 0.5, 0.235, 0.035, 0.05, RD); }
      return q.build();
    };
    ms.body = body(1); ms.body2 = body(0); ms.head = head(1); ms.head2 = head(0);
    // 往下丢的四样东西：比真的大一圈，从天上才看得清
    g = new G.Geo(); g.box(0, 0.1, 0, 0.26, 0.5, 0.26, RD); g.box(0, -0.2, 0.13, 0.26, 0.24, 0.5, RD); g.box(0, -0.2, 0.36, 0.27, 0.22, 0.12, WH); g.box(0, 0.38, 0, 0.34, 0.17, 0.34, WH); ms.sock = g.build();
    g = new G.Geo(); g.box(0, 0, 0, 0.52, 0.46, 0.52, GR); g.box(0, 0, 0, 0.54, 0.47, 0.12, GO); g.box(0, 0, 0, 0.12, 0.47, 0.54, GO); g.box(0, 0.28, 0, 0.26, 0.12, 0.12, GO); ms.gift = g.build();
    g = new G.Geo(); for (let i = 0; i < 5; i++) g.box(0, -0.32 + i * 0.15, 0, 0.13, 0.15, 0.13, i % 2 ? WH : RD); g.box(0.1, 0.4, 0, 0.3, 0.13, 0.13, RD); g.box(0.24, 0.29, 0, 0.13, 0.13, 0.13, WH); ms.cane = g.build();
    { const C1 = hex('#a8683a'); g = new G.Geo(); g.box(0, 0.26, 0, 0.3, 0.3, 0.12, C1); g.box(0, -0.02, 0, 0.26, 0.32, 0.12, C1); g.box(0, 0.05, 0, 0.6, 0.13, 0.12, C1); for (const s of [-1, 1]) { g.box(s * 0.1, -0.28, 0, 0.13, 0.26, 0.12, C1); g.box(s * 0.07, 0.3, 0.065, 0.05, 0.05, 0.02, WH); } for (const y of [-0.08, 0.06]) g.box(0, y, 0.065, 0.06, 0.06, 0.02, WH); ms.ginger = g.build(); }
    g = new G.Geo(); g.box(0, -0.17, 0, 0.14, 0.44, 0.19, BR, { bx: 0.8, bz: 0.75 }); ms.legU = g.build();
    g = new G.Geo(); g.box(0, -0.18, 0, 0.095, 0.4, 0.11, BD); g.box(0, -0.385, 0.015, 0.125, 0.09, 0.15, DK, { tx: 0.85, tz: 0.85 }); ms.legL = g.build();
    /* 圣诞老人装扮：红帽、白胡子、红袄、黑腰带、黑靴 */
    ms.santa = G.buildChar({ skin: '#f2b48a', hair: '#f4f1ea', cap: '#d2392f', top: '#d2392f', bot: '#b8302a', shoe: '#33272a', hat: 'santa', santa: true });

    /* 营地：大圣诞树 + 彩灯 + 礼物、雪人、拐杖糖、雪橇、门架花环 */
    g = new G.Geo(); const A = new G.Geo(), B = new G.Geo(), BC = ['#ff5a4a', '#ffd25a', '#5ad88a', '#6ab8ff', '#ff9ad0'].map(hex), ty = y(TREE.x, TREE.z), rg = G.rng(24);
    g.cyl(TREE.x, ty + 0.45, TREE.z, 0.34, 0.3, 1.1, 7, BD); const TI = [[1.0, 2.15, 1.9], [2.1, 1.8, 1.75], [3.15, 1.42, 1.6], [4.1, 1.02, 1.45], [4.95, 0.62, 1.3]], pc = ['#2f7a50', '#34855a', '#2c7350'].map(hex);
    TI.forEach((t, i) => g.cyl(TREE.x, ty + t[0] + t[2] / 2, TREE.z, t[1], i === 4 ? 0 : t[1] * 0.28, t[2], 9, pc[i % 3], { phase: i * 0.4 }));
    for (const t of TI) { const n = Math.max(4, Math.round(t[1] * 6)); for (let k = 0; k < n; k++) { const a = k / n * 6.283 + t[0], r = t[1] * 0.98, by = ty + t[0] + 0.06, x = TREE.x + Math.cos(a) * r, z = TREE.z + Math.sin(a) * r; if (k % 3 === 2) g.box(x, by - 0.06, z, 0.22, 0.22, 0.22, k % 2 ? GO : R3, { m: M.rotY(a) }); else (k % 2 ? A : B).box(x, by, z, 0.15, 0.17, 0.15, BC[(rg() * 5) | 0]); } }
    for (let k = 0; k < 2; k++) g.box(TREE.x, ty + 6.5, TREE.z, 0.58, 0.58, 0.14, GO, { e: 1, m: M.rotZ(k * 0.785) });
    [[-1.7, 1.0, 0.62, R3, GO], [-1.1, 1.75, 0.48, GR, WH], [-2.05, 0.2, 0.42, hex('#5b7fc0'), WH], [-0.3, 2.05, 0.56, WH, R3], [-1.85, -0.75, 0.5, GO, R3]].forEach((q, i) => { g.m = M.chain(M.trans(TREE.x + q[0], ty, TREE.z + q[1]), M.rotY(i * 0.7)); const s = q[2]; g.box(0, s * 0.42, 0, s, s * 0.84, s, q[3]); g.box(0, s * 0.42, 0, s * 1.03, s * 0.87, s * 0.18, q[4]); g.box(0, s * 0.42, 0, s * 0.18, s * 0.87, s * 1.03, q[4]); for (const e of [-1, 1]) g.box(e * s * 0.16, s * 0.95, 0, s * 0.28, s * 0.16, s * 0.12, q[4], { m: M.rotZ(e * 0.4) }); g.m = null; });
    for (const m of MEN) { g.m = M.chain(M.trans(m.x, y(m.x, m.z), m.z), M.rotY(m.yaw)); g.box(0, 0.38, 0, 0.95, 0.8, 0.95, WH, { tx: 0.7, tz: 0.7, bx: 0.75, bz: 0.75 }); g.box(0, 0.98, 0, 0.68, 0.56, 0.68, WH, { tx: 0.72, tz: 0.72, bx: 0.8, bz: 0.8 }); g.box(0, 1.45, 0, 0.5, 0.46, 0.5, WH, { tx: 0.8, tz: 0.8 }); g.box(0, 1.23, 0, 0.56, 0.1, 0.56, R3); g.box(0.18, 1.02, 0.3, 0.12, 0.36, 0.08, R3); for (const s of [-1, 1]) { g.box(s * 0.11, 1.52, 0.245, 0.06, 0.07, 0.04, DK); g.m = M.chain(M.trans(m.x, y(m.x, m.z), m.z), M.rotY(m.yaw), M.seg([s * 0.3, 1.05, 0], [s * 0.78, 1.38, 0.1], 0.05, 0.05)); g.box(0, 0, 0, 1, 1, 1, BD); g.m = M.chain(M.trans(m.x, y(m.x, m.z), m.z), M.rotY(m.yaw)); } g.box(0, 1.42, 0.36, 0.07, 0.07, 0.26, hex('#ea7a3c'), { m: M.rotX(0.1) }); for (const h of [0.85, 1.05]) g.box(0, h, 0.33, 0.06, 0.06, 0.05, DK); g.box(0, 1.7, 0, 0.62, 0.05, 0.62, DK); g.box(0, 1.88, 0, 0.4, 0.34, 0.4, DK); g.box(0, 1.76, 0, 0.42, 0.07, 0.42, R3); g.m = null; }
    for (const c of CANES) { const b = y(c[0], c[1]), sd = Math.sign(c[0]); for (let k = 0; k < 7; k++) g.box(c[0], b + 0.11 + k * 0.2, c[1], 0.13, 0.2, 0.13, k % 2 ? WH : R3); [[0.05, 1.5, WH, 0.35], [0.19, 1.62, R3, 0.9], [0.36, 1.6, WH, 1.9], [0.45, 1.46, R3, 2.7]].forEach(q => g.box(c[0] - sd * q[0], b + q[1], c[1], 0.13, 0.2, 0.13, q[2], { m: M.rotZ(sd * q[3]) })); g.box(c[0], b + 1.2, c[1], 0.34, 0.12, 0.2, GR); }
    // 雪橇：原点在中间的地面，朝 +z；座位在后，脚边留空，礼物袋放在靠背后面的架子上
    { const camp = g; g = new G.Geo(); g.box(0, 0.5, 0, 1.15, 0.14, 1.7, RD); for (const s of [-1, 1]) { g.box(s * 0.56, 0.78, -0.05, 0.08, 0.5, 1.6, R3, { tz: 0.88 }); g.box(s * 0.57, 1.04, -0.08, 0.11, 0.06, 1.45, GO); g.box(s * 0.45, 0.08, -0.15, 0.08, 0.08, 2.6, GO); g.box(s * 0.45, 0.26, 1.2, 0.08, 0.36, 0.08, GO, { m: M.rotX(0.35) }); for (const z of [-0.5, 0.5]) g.box(s * 0.45, 0.27, z, 0.06, 0.34, 0.06, GO); }
    g.box(0, 0.95, -0.84, 1.15, 0.9, 0.1, R3, { m: M.rotX(-0.15) }); g.box(0, 0.75, 0.82, 1.15, 0.45, 0.1, R3, { m: M.rotX(0.3) }); g.box(0, 0.66, -0.42, 1.0, 0.22, 0.5, hex('#8a5a3a')); g.box(0, 0.5, -1.15, 1.0, 0.1, 0.62, RD); g.box(0.12, 0.92, -1.16, 0.66, 0.76, 0.52, hex('#b98556'), { tx: 0.6, tz: 0.6 }); g.box(0.12, 1.34, -1.16, 0.28, 0.14, 0.24, R3); g.box(-0.33, 0.71, -1.14, 0.32, 0.32, 0.32, GR); g.box(-0.33, 0.71, -1.14, 0.33, 0.33, 0.08, GO); for (const s of [-1, 1]) g.box(s * 0.56, 1.0, 0.88, 0.13, 0.18, 0.13, hex('#ffd98a'), { e: 1 }); ms.sleigh = g.build(); g = camp; }
    // 门架（0, −31）：松枝、红结、灯串
    { const gy = y(0, -31); g.m = M.trans(0, gy, -31); for (let k = 0; k <= 12; k++) { const x = -4.2 + k * 0.7, dip = 0.24 * Math.sin(k / 12 * Math.PI * 3) ** 2; for (const s of [-1, 1]) g.box(x, 4.22 - dip * 0.5, s * 0.18, 0.74, 0.24, 0.16, k % 2 ? pc[0] : pc[1], { m: M.rotZ((k % 2 ? 1 : -1) * 0.12) }); } g.m = null;
      for (let k = 0; k <= 12; k++) for (const s of [-1, 1]) (k % 2 ? A : B).box(-4.2 + k * 0.7, gy + 4.08, -31 + s * 0.29, 0.13, 0.15, 0.13, BC[k % 5]);
      for (const s of [-1, 1]) { wreath(g, M.chain(M.trans(s * 3.5, gy + 3.35, -31), M.scale(0.9, 0.9, 0.9))); } }
    ms.camp = g.build(); ms.bulbA = A.build(); ms.bulbB = B.build();
    g = new G.Geo(); wreath(g, null); ms.wreath = g.build();
    /* 车顶彩灯：沿上梁一圈，以低顶 2.5 m 为原点（和升级件一样按车高抬） */
    { const a = new G.Geo(), b = new G.Geo(); let n = 0; const put = (x, z) => { const t = n++ % 2 ? a : b, dy = 2.32 - (n % 4 < 2 ? 0.035 : 0); t.box(x, dy, z, 0.085, 0.11, 0.085, BC[n % 5]); };
      for (const s of [1, -1]) for (let z = -2.6; z <= 1.3; z += 0.3) put(s * 1.075, z); for (let x = -0.9; x <= 0.91; x += 0.3) put(x, -2.83); ms.roofA = a.build(); ms.roofB = b.build(); }
    art();
  }
  // 花环：单位大小，圆心在原点，朝 +z；前后两面都有
  function wreath(g, m) { const was = g.m, G1 = hex('#2f7a50'), G2 = hex('#3c9562'); for (let k = 0; k < 12; k++) { const a = k / 12 * 6.283; g.m = M.chain(m || M.ident(), M.rotZ(a), M.trans(0.42, 0, 0)); g.box(0, 0, 0, 0.24, 0.28, 0.2, k % 2 ? G1 : G2, { m: M.rotZ(0.5) }); if (k % 3 === 0) for (const s of [-1, 1]) g.box(0, 0, s * 0.12, 0.1, 0.1, 0.08, R3, { e: 0.2 }); } g.m = m; for (const z of [-0.13, 0.13]) { for (const s of [-1, 1]) { g.box(s * 0.15, -0.42, z, 0.26, 0.2, 0.08, R3, { m: M.rotZ(s * 0.35) }); g.box(s * 0.09, -0.62, z, 0.1, 0.26, 0.06, RD, { m: M.rotZ(s * 0.3) }); } g.box(0, -0.42, z * 1.25, 0.11, 0.13, 0.08, GO); } g.m = was; }

  /* 车身涂鸦：u 往看的人的右手边，v 往上（米）。每一笔先垫一道白边，什么颜色的车漆上都看得清 */
  const LET = { M: [[[0, 0], [0.04, 1], [0.36, 0.42], [0.68, 1], [0.72, 0]]], E: [[[0.58, 0.97], [0.03, 1], [0, 0], [0.6, 0.03]], [[0.02, 0.52], [0.46, 0.55]]], R: [[[0, 0], [0.02, 1], [0.44, 0.98], [0.6, 0.8], [0.44, 0.52], [0.02, 0.48]], [[0.28, 0.5], [0.62, 0]]], Y: [[[0, 1], [0.32, 0.5], [0.66, 1]], [[0.32, 0.5], [0.28, 0]]], X: [[[0.02, 1], [0.62, 0]], [[0.6, 1], [0, 0]]], A: [[[0, 0], [0.32, 1], [0.66, 0]], [[0.12, 0.36], [0.54, 0.36]]], S: [[[0.58, 0.84], [0.4, 1], [0.14, 0.98], [0, 0.78], [0.12, 0.58], [0.48, 0.42], [0.6, 0.22], [0.44, 0], [0.14, 0], [0, 0.16]]], H: [[[0, 0], [0.02, 1]], [[0.6, 1], [0.58, 0]], [[0.02, 0.52], [0.58, 0.5]]], O: [[[0.3, 1], [0.06, 0.8], [0, 0.4], [0.14, 0.06], [0.4, 0], [0.58, 0.24], [0.6, 0.66], [0.46, 0.94], [0.3, 1]]] };
  function art() {
    const g = new G.Geo(), d = new G.Geo(), O = 1.05;
    // 一块板：out 朝外的方向由 P 决定；层次越高离车漆越远
    const pad = (geo, P) => {
      let lay = 0; const T = {};
      T.poly = (pts, col) => { lay += 1; for (let i = 1; i < pts.length - 1; i++) geo.tri(P(pts[0], lay), P(pts[i], lay), P(pts[i + 1], lay), col); return T; };
      const line = (pts, w, col) => { lay += 1; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y) || 1, ex = x / l * w * 0.42, ey = y / l * w * 0.42, nx = -y / l * w / 2, ny = x / l * w / 2; geo.quad(P([a[0] - ex + nx, a[1] - ey + ny], lay), P([a[0] - ex - nx, a[1] - ey - ny], lay), P([b[0] + ex - nx, b[1] + ey - ny], lay), P([b[0] + ex + nx, b[1] + ey + ny], lay), col); } };
      T.pen = (list, w, col, rim) => { if (rim !== 0) for (const p of list) line(p, w + 0.034, WH); for (const p of list) line(p, w, col); return T; };
      T.at = (u, v, s, list) => list.map(p => p.map(q => [u + q[0] * s, v + q[1] * s]));
      T.text = (str, u, v, h, w, cols) => { let n = 0; for (const ch of str) { if (ch !== ' ') { const L = LET[ch]; T.pen(T.at(u, v + (n % 2 ? 0.018 : -0.01), h, L), w, cols[n % cols.length]); n++; } u += h * (ch === 'M' ? 0.98 : ch === ' ' ? 0.42 : 0.86); } return u; };
      T.flake = (u, v, r) => { const L = []; for (let k = 0; k < 3; k++) { const a = k * 1.047 + 0.52, c = Math.cos(a), s = Math.sin(a); L.push([[u - c * r, v - s * r], [u + c * r, v + s * r]]); for (const e of [-1, 1]) for (const f of [-1, 1]) L.push([[u + e * c * r * 0.6, v + e * s * r * 0.6], [u + e * Math.cos(a + f * 0.7) * r, v + e * Math.sin(a + f * 0.7) * r]]); } return T.pen(L, 0.02, WH, 0); };
      T.star = (u, v, r, col) => { const p = [[u, v]]; for (let k = 0; k <= 10; k++) { const a = Math.PI / 2 + k * Math.PI / 5, q = k % 2 ? r * 0.45 : r; p.push([u + Math.cos(a) * q, v + Math.sin(a) * q]); } return T.poly(p, col); };
      T.tree = (u, v, h) => { const w = h * 0.36, tri = (k, y0, y1, e, c) => T.poly([[u - k - e, v + y0 - e], [u + k + e, v + y0 - e], [u, v + y1 + e * 1.5]], c); T.poly([[u - 0.045, v], [u + 0.045, v], [u + 0.045, v + h * 0.2], [u - 0.045, v + h * 0.2]], WH); const L = [[w, 0.12, 0.6], [w * 0.8, 0.36, 0.82], [w * 0.56, 0.6, 1]]; for (const q of L) tri(q[0], q[1] * h, q[2] * h, 0.022, WH); for (const q of L) tri(q[0], q[1] * h, q[2] * h, 0, GR); T.pen([[[u - w * 0.55, v + h * 0.3], [u, v + h * 0.24], [u + w * 0.6, v + h * 0.33]], [[u - w * 0.4, v + h * 0.52], [u + w * 0.02, v + h * 0.47], [u + w * 0.42, v + h * 0.55]]], 0.022, GO, 0); return T.star(u, v + h * 1.02, h * 0.12, GO); };
      T.gift = (u, v, s, c, r) => { T.poly([[u - 0.018, v - 0.018], [u + s + 0.018, v - 0.018], [u + s + 0.018, v + s * 0.8 + 0.018], [u - 0.018, v + s * 0.8 + 0.018]], WH); T.poly([[u, v], [u + s, v], [u + s, v + s * 0.8], [u, v + s * 0.8]], c); return T.pen([[[u + s / 2, v], [u + s / 2, v + s * 0.8]], [[u + s / 2, v + s * 0.8], [u + s * 0.2, v + s * 1.1]], [[u + s / 2, v + s * 0.8], [u + s * 0.8, v + s * 1.1]]], 0.028, r, 0); };
      // 小驯鹿剪影（朝 −u 跑）
      T.deer = (u, v, s, c) => T.pen(T.at(u, v, s, [[[0.18, 0.5], [0.8, 0.52]], [[0.2, 0.5], [0.08, 0.8], [-0.1, 0.72]], [[0.24, 0.46], [0.02, 0.2]], [[0.3, 0.46], [0.16, 0.1]], [[0.74, 0.48], [0.92, 0.2]], [[0.78, 0.5], [1.06, 0.3]], [[0.1, 0.82], [0.2, 1.08]], [[0.14, 0.92], [0.04, 1.1]]]), s * 0.11, c);
      return T;
    };
    const L = pad(g, (p, k) => [O + 0.013 + k * 0.0006, 0.55 + p[1], 0.36 - p[0]]);
    L.text('MERRY', 0.06, 0.43, 0.29, 0.05, [R3, GR]); L.text('XMAS', 0.16, 0.05, 0.29, 0.05, [GR, R3]); L.star(1.33, 0.16, 0.08, GO);
    // 雪橇飞在后轮上面：两只鹿、缰绳、雪橇、礼物袋
    L.pen([[[1.62, 0.6], [1.98, 0.6], [2.28, 0.6]]], 0.014, GO, 0); L.deer(1.52, 0.46, 0.25, BD); L.deer(1.88, 0.46, 0.25, BD);
    L.poly([[2.24, 0.68], [2.27, 0.53], [2.6, 0.53], [2.68, 0.76], [2.58, 0.76], [2.54, 0.66], [2.34, 0.63]], WH).poly([[2.265, 0.655], [2.285, 0.55], [2.59, 0.55], [2.65, 0.74], [2.6, 0.74], [2.555, 0.645], [2.34, 0.61]], R3).pen([[[2.2, 0.53], [2.25, 0.475], [2.62, 0.475]]], 0.02, GO, 0).poly([[2.36, 0.64], [2.53, 0.66], [2.51, 0.79], [2.4, 0.79]], GO);
    L.tree(2.85, 0.02, 0.52); L.flake(2.96, 0.7, 0.07); L.flake(1.42, 0.5, 0.055);
    // 右后侧：圣诞树、礼物、雪花（躲开后轮）
    const Q = pad(g, (p, k) => [-(O + 0.013 + k * 0.0006), 0.55 + p[1], -2.75 + p[0]]);
    Q.tree(0.3, 0.02, 0.6); Q.gift(0.02, 0.02, 0.13, R3, GO); Q.flake(0.66, 0.6, 0.1); Q.star(0.92, 0.66, 0.065, GO); Q.flake(1.2, 0.58, 0.12); Q.star(1.48, 0.66, 0.065, GO); Q.flake(1.72, 0.55, 0.09); Q.gift(1.66, 0.03, 0.17, GR, R3);
    // 中门：红鼻子驯鹿的大脸
    const D = pad(d, (p, k) => [-(O + 0.013 + k * 0.0006), 0.55 + p[1], -0.82 + p[0]]), cx = 0.5;
    for (const s of [-1, 1]) { D.pen([[[cx + s * 0.1, 0.42], [cx + s * 0.2, 0.62], [cx + s * 0.3, 0.76]], [[cx + s * 0.17, 0.56], [cx + s * 0.32, 0.6]], [[cx + s * 0.22, 0.65], [cx + s * 0.15, 0.76]]], 0.04, GD); D.poly([[cx + s * 0.15, 0.36], [cx + s * 0.36, 0.46], [cx + s * 0.34, 0.33], [cx + s * 0.18, 0.27]], BR); }
    const face = (e, c) => D.poly([[cx - 0.17 - e, 0.44 + e], [cx - 0.2 - e, 0.28], [cx - 0.13 - e, 0.1], [cx - 0.06, 0.03 - e], [cx + 0.06, 0.03 - e], [cx + 0.13 + e, 0.1], [cx + 0.2 + e, 0.28], [cx + 0.17 + e, 0.44 + e]], c); face(0.022, WH); face(0, BR);
    D.poly([[cx - 0.12, 0.2], [cx - 0.1, 0.09], [cx - 0.04, 0.04], [cx + 0.04, 0.04], [cx + 0.1, 0.09], [cx + 0.12, 0.2], [cx, 0.25]], CR); const dot = (u, v, r, c) => { const p = []; for (let k = 0; k < 10; k++) p.push([u + Math.cos(k * 0.628) * r, v + Math.sin(k * 0.628) * r]); D.poly(p, c); }; dot(cx, 0.18, 0.07, R3); dot(cx - 0.02, 0.2, 0.02, WH); for (const s of [-1, 1]) { dot(cx + s * 0.095, 0.33, 0.035, DK); dot(cx + s * 0.095 + 0.01, 0.342, 0.012, WH); }
    D.flake(0.12, 0.62, 0.07); D.flake(0.93, 0.2, 0.08); D.star(0.12, 0.16, 0.055, GO);
    // 车尾
    const Z = pad(g, (p, k) => [0.62 - p[0], 0.86 + p[1], -(2.8 + 0.013 + k * 0.0006)]); Z.text('HO HO HO', 0.02, 0.12, 0.2, 0.036, [R3, GR]);
    ms.artD = new Float32Array(g.d); ms.art = g.build(); ms.artDoor = d.build();
  }
})();
