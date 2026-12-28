/* Vanilo · 驾驶：运动学、悬挂、车灯、扬尘、司机联动、步行、相机 */
'use strict';
(function () {
  const M = G.M, clamp = G.clamp, lerp = G.lerp, damp = G.damp, VAN = G.VAN, rnd = Math.random;
  const VMAX = G.VMAX = { road: 19, dirt: 14, grass: 10.5, sand: 9.5, wheat: 8.5, water: 4.2, asphalt: 20, gravel: 12, ice: 12.5 };   // asphalt 盘山沥青、gravel 临崖碎石（#204）；ice 结冰的镜湖（v0.13.3，约 45 km/h）
  G.SUSP_GRASS = 13;   // 升高悬挂后的草地限速（m/s），补给站说明从这里换算
  const BOOST = 1.3;   // 加速挡：按住 Shift，最高速 ×1.3（路面约 89 km/h）
  const BUMP = { road: 0.022, dirt: 0.034, grass: 0.075, sand: 0.05, wheat: 0.085, water: 0.05, asphalt: 0.01, gravel: 0.045, ice: 0.008 };
  const DUST = { road: [0.86, 0.74, 0.58], dirt: [0.88, 0.77, 0.6], sand: [0.93, 0.86, 0.68], grass: [0.72, 0.78, 0.5], wheat: [0.95, 0.8, 0.42], water: [0.88, 0.97, 0.98], asphalt: [0.74, 0.73, 0.72], gravel: [0.8, 0.76, 0.7], ice: [0.93, 0.96, 1] };
  const DUSTC = (t) => G.Xmas ? G.Xmas.dust(DUST[t], t) : DUST[t];   // 圣诞地图包激活时轮后扬的是雪
  const DUSTK = { road: 1, dirt: 1.15, sand: 1.6, grass: 0.3, wheat: 0.7, water: 1.4, asphalt: 0.2, gravel: 1.35, ice: 0.35 };
  // 不同路况（#204）：开进去时司机说一句（同一种 60 秒内不重复）；沙地方向发肉、车头会漂；碎石路搓板抖
  const ZONE_LINE = { avenue: () => tt('林荫道。开窗吹吹风。', 'A tree-lined avenue. Roll the window down.'), mtn: () => tt('盘山路，慢点开。', 'Mountain switchbacks. Take it easy.'), cliff: () => tt('临崖了，别往下看。', 'Cliff edge. Don’t look down.'), dunes: () => tt('沙地，油门稳住，别急打方向。', 'Sand. Keep the throttle steady and don’t yank the wheel.'), ice: () => tt('湖面冻住了。慢点开，早点刹车。', 'The lake is frozen. Take it slow and brake early.') };
  const GRIP = { sand: 0.68, gravel: 0.88, ice: 0.62 };
  // 冰面（v0.13.3）：抓地差一点、刹车距离长一倍多、车身会顺着原来的方向滑一小段。要的是「滑，但开得回来」：侧滑角封顶约 13°，松开方向自己收回来，不会打转
  const ICE = { acc: 0.6, brake: 0.42, hand: 0.4, coast: 0.35, slide: 0.6, back: 1.7, max: 0.23 };
  // 弯道前自己收油（v0.13.3，和车道保持同一个 K 开关）：过半径 r 的弯，方向只打到能转 r × 0.75 那么小的圈就够用的车速，最低 6 m/s；提前按 2.4 m/s² 减下来，减速度封顶 3.4（踩刹车是 9.5）
  const BEND = { look: 70, dec: 2.4, max: 3.4, k: 0.75, min: 6, gain: 2.2 };
  const bendV = (grip) => (r) => r > 60 ? 99 : Math.max(BEND.min, 22 * (0.62 - Math.atan(VAN.WB / (r * BEND.k)) / grip) / 0.49);
  const BENDV = {}, bendFn = (type) => BENDV[type] || (BENDV[type] = bendV(GRIP[type] || 1)); G.bendSpeed = (r, type) => bendFn(type)(r); G.BEND = BEND;
  G.SLOPE_G = 0.8;   // 坡道重力系数：沿车头方向加速度 −9.8 × 坡度 × 0.8

  const Car = G.Car = {
    x: 9.5, z: 6, yaw: Math.PI / 2, v: 0, steer: 0, aLong: 0, aLat: 0, yawRate: 0, spin: 0, t: 0,
    s: { abs: 0, vy: 0, p: 0, vp: 0, r: 0, vr: 0, init: false }, wheelY: [0.38, 0.38, 0.38, 0.38], rootY: 0, pT: 0, rT: 0,
    lightMode: 'auto', headOn: false, blinkT: 0, sigL: false, sigR: false, blinkOn: false, braking: false, reversing: false,
    awning: 0, awningOpen: false, atHome: false, bumpCool: 0, dustAcc: 0, hornT: 0, headYaw: 0, blinkEye: 0, eyeT: 2, charm: { x: 0, vx: 0, z: 0, vz: 0 }, bob: { x: 0, vx: 0, z: 0, vz: 0 }, toastCool: 0, surf: 'dirt', moved: 0, wasAcross: false, sigHold: 0,
    door: [0, 0], doorTgt: [0, 0],   // 驾驶舱门开合 0..1：[驾驶侧(+x), 副驾侧(-x)]
    slide: 0, slideTgt: 0,           // 中门（右侧滑门）开合 0..1（#186）
    place(x, z, yaw) { this.leftHome = false; this.homeT = 0; this.x = x; this.z = z; this.yaw = yaw; this.v = 0; this.steer = 0; this.slip = 0; this.s.init = false; this.wasAcross = !!G.W.across(x, z) && G.W.riverDist(x, z) > 8; /* v0.12.2：读档或被放到河对岸，不算开过浅滩 */ this.door = [0, 0]; this.doorTgt = [0, 0]; this.slide = this.slideTgt = 0; if (G.Cam && G.Cam.inside) G.rvLeave(); if (G.Me) { G.Me.tr = null; G.Me.hopPose = null; } },
    // 中门滑开约 0.45 s、关上约 0.4 s
    openSlide() { if (this.slideTgt !== 1) { this.slideTgt = 1; G.A.play('doorOpen'); } },
    closeSlide() { this.slideTgt = 0; },
    // 开门约 0.18 s、关门约 0.22 s：动作要有，但不能拖
    openDoor(i) { if (this.doorTgt[i] !== 1) { this.doorTgt[i] = 1; G.A.play('doorOpen'); } },
    closeDoor(i) { this.doorTgt[i] = 0; },
    doorTick(dt) {
      for (let i = 0; i < 2; i++) {
        const k = this.door[i], t = this.doorTgt[i]; if (k === t) continue;
        const n = t > k ? Math.min(t, k + dt / 0.18) : Math.max(t, k - dt / 0.22); this.door[i] = n;
        if (n === 0 && k > 0) G.A.play('doorShut');
      }
      const k = this.slide, t = this.slideTgt;
      if (k !== t) { const n = t > k ? Math.min(t, k + dt / 0.45) : Math.max(t, k - dt / 0.4); this.slide = n; if (n === 0 && k > 0) G.A.play('doorShut'); }
    },
    wheelsWorld() {
      const c = Math.cos(this.yaw), s = Math.sin(this.yaw), out = [];
      for (const w of [[VAN.TRACK, VAN.FA], [-VAN.TRACK, VAN.FA], [VAN.TRACK, VAN.RA], [-VAN.TRACK, VAN.RA]]) out.push([this.x + w[0] * c + w[1] * s, this.z - w[0] * s + w[1] * c]);
      return out;
    },
    update(dt, inp, active) {
      const S = G.S, W = G.W; this.t += dt; if (this.fobT > 0) this.fobT -= dt; this.bumpCool -= dt; this.toastCool -= dt; this.hornT -= dt;
      const surf = W.surface(this.x, this.z); this.surf = surf.type; this.depth = surf.depth; this.zone = surf.zone || null;
      if (active && surf.zone && ZONE_LINE[surf.zone]) { const zt = this.zoneT = this.zoneT || {}; if (!(this.t < zt[surf.zone])) { G.UI.say('driver', ZONE_LINE[surf.zone](), 2.4); G.ev('zone_' + surf.zone); } zt[surf.zone] = this.t + 60; }
      const th = active && !(S.fuel != null && S.fuel <= 0) ? inp.th : 0, st = active ? inp.st : 0, hb = active ? inp.brake : true;   // #191：没油踩油门也没用
      let vmax = VMAX[surf.type]; if (surf.type === 'grass' && S.up.susp) vmax = G.SUSP_GRASS;
      // 坡度（#204）：车头方向前后轴的高差 / 轴距。上坡最高速降（最多到 55%），下坡最高速升（最多 120%），重力沿坡拉车
      { const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw); this.grade = clamp((W.gy(this.x + fx * 1.7, this.z + fz * 1.7) - W.gy(this.x - fx * 1.7, this.z - fz * 1.7)) / VAN.WB, -0.4, 0.4); }
      { const gd = this.grade * (this.v < -0.3 || (Math.abs(this.v) <= 0.3 && active && inp.th < -0.05) ? -1 : 1); vmax *= gd > 0 ? Math.max(0.55, 1 - gd * 1.8) : Math.min(1.2, 1 - gd * 1.2); }
      const boost = active && inp.run && th > 0.05 && surf.type !== 'water'; this.boost = damp(this.boost || 0, boost ? 1 : 0, boost ? 5 : 2.5, dt); if (boost) vmax *= BOOST; if (S.fuel != null && S.fuel <= 0) vmax = 0;   // #191：见底就走不动，只能叫道路救援
      const rb = active && inp.run && th < -0.05 && surf.type !== 'water', rmax = rb ? 8 : 4.4;   // 倒车按住加速：4.4 → 8 m/s；松开就慢回来
      let v = this.v, a = 0; const v0 = v; this.braking = false;
      const icy = surf.type === 'ice', kA = icy ? ICE.acc : 1, kB = icy ? ICE.brake : 1;   // 冰面：起步、刹车、滑行都打折；别的路面乘 1，一点不变
      if (hb) { a = -Math.sign(v) * Math.min(Math.abs(v) / dt, 12 * (icy ? ICE.hand : 1)); this.braking = active && inp.brake; }
      else if (th > 0.05) { if (v < -0.3) { a = 9 * th * kB; this.braking = true; } else a = (boost ? 8.2 : 6.4) * th * (1 - Math.pow(clamp(v / vmax, 0, 1), 2) * 0.88) * kA; }
      else if (th < -0.05) { if (v > 0.3) { a = 9.5 * th * kB; this.braking = true; } else a = (rb ? 5.2 : 3.4) * th * (1 - clamp(-v / rmax, 0, 1)) * kA; }
      else a = -Math.sign(v) * Math.min(Math.abs(v) / dt, (1.5 + Math.abs(v) * 0.14) * (icy ? ICE.coast : 1));
      if (!hb) a -= 9.8 * this.grade * G.SLOPE_G;
      // 弯道前收油：车道保持开着、在路上往前开、没按加速挡时，前面的弯按现在的车速过不去就提前慢慢减下来（不算踩刹车，刹车灯亮一下提醒后车）
      this.easing = false;
      if (active && S.assist !== false && !hb && v > BEND.min && !(inp.run && th > 0.05) && surf.type !== 'ice' && surf.type !== 'water') {
        const cap = W.bendAhead(this.x, this.z, this.yaw, BEND.look, BEND.dec, bendFn(surf.type));
        if (cap < 90) { const lim = Math.max(-BEND.max, (cap - v) * BEND.gain); if (a > lim) { a = lim; this.easing = lim < -0.8; if (this.easing) this.braking = true; } }
      }
      if (v > vmax + 0.2) a = Math.min(a, -2.2 - (v - vmax) * 1.5);
      if (v < -rmax * 1.2) a = Math.max(a, 2.2 + (-v - rmax * 1.2) * 1.5);   // 倒车限速：坡道重力也不能把倒车推过约 19 km/h（倒车最高 4.4 m/s，下坡 ×1.2；按住加速时按 8 m/s 算）
      v += a * dt; if (Math.abs(th) < 0.05 && Math.abs(v) < 0.04) v = 0;
      // 转向：低速打得多，高速打得少
      // 车速越高，方向打得越慢（键盘是开关量，高速一点就甩出路面）
      const maxSt = lerp(0.62, 0.13, clamp(Math.abs(v) / 22, 0, 1));
      const grip = GRIP[surf.type] || 1;
      this.steer = damp(this.steer, st * maxSt * grip, lerp(8, 3.2, clamp(Math.abs(v) / 18, 0, 1)) * grip, dt);
      // 原地打方向也算教学里的「打一把方向」（#140）
      if (active && Math.abs(st) > 0.1) { this.stHold = (this.stHold || 0) + dt; if (this.stHold > 0.3) G.ev(st > 0 ? 'l' : 'r'); } else this.stHold = 0;
      this.yawRate = v / VAN.WB * Math.tan(this.steer);
      let yaw = this.yaw + this.yawRate * dt;
      // 车道保持：在路上、没在打方向、车头大致顺着路时，把车头轻轻带回路的走向，并往路中间靠（K 开关，默认开）
      this.assisting = false;
      if (active && S.assist !== false && Math.abs(st) < 0.1 && Math.abs(v) > 2.5) {
        const rd = W.roadDir(this.x, this.z);
        if (rd && rd.d < W.ROADHW + 2) {
          const dir = Math.abs(G.angDiff(yaw, rd.yaw)) < Math.PI / 2 ? rd.yaw : rd.yaw + Math.PI, off = G.angDiff(yaw, dir);
          if (Math.abs(off) < 0.7) {
            const side = Math.sign(v) * (Math.sin(dir) * (rd.cz - this.z) - Math.cos(dir) * (rd.cx - this.x)) * -1;   // 路中心在左为正
            const want = G.angDiff(yaw, dir + clamp(side * 0.06, -0.12, 0.12));
            yaw += clamp(want, -1, 1) * Math.min(1, dt * 2.6); this.assisting = Math.abs(want) > 0.02;
          }
        }
      }
      // 沙地：车头被车辙带着轻轻漂（#204）
      if (surf.type === 'sand' && Math.abs(v) > 1.5) yaw += (G.vnoise(this.t * 0.9 + 4.1, this.x * 0.05) - 0.5) * 0.55 * clamp(Math.abs(v) / 7, 0, 1) * dt;
      const sn = Math.sin(yaw), cs = Math.cos(yaw);
      // 冰面侧滑：车头先转过去，车身还顺着原来的方向滑；离开冰面很快收回 0，之后和原来完全一样
      if (icy) this.slip = clamp(damp(this.slip || 0, 0, ICE.back, dt) + this.yawRate * dt * ICE.slide, -ICE.max, ICE.max); else if (this.slip) { this.slip = damp(this.slip, 0, 6, dt); if (Math.abs(this.slip) < 0.003) this.slip = 0; }
      const sl = this.slip || 0;
      let nx = this.x + (sl ? Math.sin(yaw - sl) : sn) * v * dt, nz = this.z + (sl ? Math.cos(yaw - sl) : cs) * v * dt;
      // 碰撞：车身三个圆
      let px = 0, pz = 0, tq = 0;
      for (const o of [-1.75, 0, 1.75]) {
        const cx = nx + sn * o, cz = nz + cs * o; const p = W.push(cx, cz, 1.08); let qx = p[0], qz = p[1];
        for (const d of G.dynCircles) { const dx = cx + qx - d.x, dz = cz + qz - d.z, dd = Math.hypot(dx, dz), m = 1.08 + d.r; if (dd < m && dd > 1e-4) { qx += dx / dd * (m - dd); qz += dz / dd * (m - dd); } }
        px += qx; pz += qz; tq += o * (cs * qx - sn * qz);
      }
      const pm = Math.hypot(px, pz);
      if (pm > 0.0005) {
        nx += px; nz += pz; yaw += clamp(tq * 0.1, -0.05, 0.05);
        const hit = Math.abs(v0); v *= Math.max(S.up.bullbar ? 0.55 : 0.35, 1 - pm * 4);
        // 撞树：找出车身三个圆碰到的树，让它晃、掉叶子（越高越明显）
        if (hit > 1.0) for (const o of [-1.75, 0, 1.75]) { const cx = nx - px + sn * o, cz = nz - pz + cs * o; for (const t of W.treesNear(cx, cz, 1.08 + 0.55 + 0.25)) W.bumpTree(t, t.x - cx, t.z - cz, hit); }
        if (hit > 2.2 && this.bumpCool <= 0) { this.bumpCool = 0.7; this.s.vp += (v0 > 0 ? -1 : 1) * 0.9; this.s.vy += 0.8; G.Cam.shake = 0.35; G.A.play('bump'); G.UI.say('driver', [tt('哎呀', 'Oops'), tt('咚', 'Thunk'), tt('轻点轻点', 'Easy, easy'), tt('抱歉抱歉', 'Sorry, sorry')][rnd() * 4 | 0], 1.3); }
      }
      // 边界
      const lim = W.LIMIT; if (Math.abs(nx) > lim || Math.abs(nz) > lim) { nx = clamp(nx, -lim, lim); nz = clamp(nz, -lim, lim); v *= 0.6; if (this.toastCool <= 0) { this.toastCool = 6; G.UI.toast(tt('再往外的山路还没修好。下一版去更远的地方。', 'The mountain road beyond here is not finished yet. Farther places come in the next version.')); } }
      // 云岭陡坡（#204）：车头（倒车看车尾）前 2.2 m 的坡超过 0.55 就挡回来，上不去也冲不下去；只在山上算，别处手感不变
      if (W.inMtn(nx, nz) || W.inMtn(this.x, this.z)) {
        const dr = v >= 0 ? 2.2 : -2.2, sl = (W.h(nx + sn * dr, nz + cs * dr) - W.h(nx, nz)) / 2.2;
        if (Math.abs(sl) > 0.55 && Math.abs(v) > 0.05) {
          nx = this.x; nz = this.z; v = -v * 0.2;
          if (this.toastCool <= 0) { this.toastCool = 5; G.UI.toast(sl > 0 ? tt('坡太陡了，开不上去。走盘山路吧。', 'Too steep to drive up. Take the switchback road.') : tt('前面是陡坎，别冲下去。', 'Steep drop ahead. Don’t go over.')); }
        }
      }
      // 涉水
      const pr = v >= 0 ? 2.0 : -2.0, dp = W.WATER - W.gy(nx + sn * pr, nz + cs * pr), wade = S.up.snorkel ? 0.64 : 0.24;   // W.gy：结冰的镜湖按冰面算，开得上去
      if (dp > wade) {
        nx = this.x; nz = this.z; v = -v * 0.25;
        if (this.toastCool <= 0) { this.toastCool = 5; const nearFord = Math.hypot(this.x - W.FORD.x, this.z - W.FORD.z) < 26; G.UI.toast(nearFord && !S.up.snorkel ? tt('水有点深。补给站有涉水喉，装上就能从路标这里过河。', 'The water is a bit deep. The supply stop has a snorkel; with it you can cross the river here at the signpost.') : tt('这里水太深了，换条路吧。', 'The water is too deep here. Try another way.')); }
      }
      const moved = Math.hypot(nx - this.x, nz - this.z); this.moved = moved;
      if (active && moved > 0) { if (this.tele > 0) this.tele -= moved; S.stats.dist += moved; G.ev('dist', moved); if (S.fuel == null) S.fuel = 100; const was = S.fuel; S.fuel = Math.max(0, S.fuel - moved * (0.016 + (this.boost || 0) * 0.012)); if (was >= 15 && S.fuel < 15) G.UI.toast(tt('油不多了，旧镇补给站可以加油。', 'Fuel is getting low. You can fill up at Old Town Supply.')); if (was > 0 && S.fuel <= 0) G.UI.toast(tt('油见底了，车慢慢停了下来。', 'The tank is empty and the van slowly rolls to a stop.')); }
      this.x = nx; this.z = nz; this.yaw = yaw; this.v = v;
      const aL = (v - v0) / dt; this.aLong = damp(this.aLong, clamp(aL, -12, 12), 12, dt); this.aLat = damp(this.aLat, v * this.yawRate, 10, dt);
      this.spin += v * dt / VAN.R; this.reversing = v < -0.05;
      // 过河判定
      const ac = W.across(this.x, this.z) && W.riverDist(this.x, this.z) > 8; if (ac && !this.wasAcross) G.ev('ford'); this.wasAcross = ac;
      // —— 悬挂 ——
      const ww = this.wheelsWorld(), hs = []; const amp = BUMP[surf.type] * (S.up.susp ? 1.25 : 1);
      const sink = surf.type === 'sand' ? 0.07 : 0, wash = surf.type === 'gravel' ? 0.014 : 0;   // #204：沙里轮子陷一点；碎石搓板路高频抖
      for (let i = 0; i < 4; i++) { const h = Math.max(W.gy(ww[i][0], ww[i][1]), W.WATER - 0.75); hs.push(h - sink + Math.sin((ww[i][0] + ww[i][1]) * 4.3) * wash + (G.vnoise(ww[i][0] * 1.15, ww[i][1] * 1.15) - 0.5) * 2 * amp + (G.vnoise(ww[i][0] * 0.37 + 9, ww[i][1] * 0.37) - 0.5) * amp * 1.4); }
      const rootY = (hs[0] + hs[1] + hs[2] + hs[3]) / 4;
      const pT = Math.atan2((hs[0] + hs[1]) / 2 - (hs[2] + hs[3]) / 2, VAN.WB), rT = Math.atan2((hs[0] + hs[2]) / 2 - (hs[1] + hs[3]) / 2, VAN.TRACK * 2);
      const s = this.s; if (!s.init) { s.init = true; s.abs = rootY; s.vy = 0; s.p = pT; s.r = rT; s.vp = s.vr = 0; this.rootY = rootY; }
      const rootVy = clamp((rootY - this.rootY) / dt, -4, 4); this.rootY = rootY; this.pT = pT; this.rT = rT;
      const soft = S.up.susp, wy = soft ? 7.5 : 9.5, zy = soft ? 0.42 : 0.3, wp = soft ? 7 : 8.5, zp = soft ? 0.45 : 0.32, wr = soft ? 6.5 : 8, zr = soft ? 0.42 : 0.3, kI = soft ? 0.8 : 1;
      s.vy += (wy * wy * (rootY - s.abs) - 2 * zy * wy * (s.vy - rootVy * 0.55)) * dt; s.abs += s.vy * dt; s.abs = clamp(s.abs, rootY - 0.15, rootY + 0.17);
      const pTarget = pT + clamp(this.aLong * 0.0125, -0.075, 0.06) * kI, rTarget = rT + clamp(this.aLat * 0.021, -0.095, 0.095) * kI * (VAN.VARIANTS[S.variant].roll || 1) + (active && Math.abs(v) < 0.1 ? Math.sin(this.t * 41) * 0.0012 : 0);
      s.vp += (wp * wp * (pTarget - s.p) - 2 * zp * wp * s.vp) * dt; s.p += s.vp * dt;
      s.vr += (wr * wr * (rTarget - s.r) - 2 * zr * wr * s.vr) * dt; s.r += s.vr * dt;
      for (let i = 0; i < 4; i++) this.wheelY[i] = hs[i] - rootY + VAN.R;
      // 挂饰与摇头鸭：受惯性牵着晃
      const sw = (o, w, z, fx, fz) => { o.vx += (-w * w * o.x - 2 * z * w * o.vx + fx) * dt; o.x += o.vx * dt; o.vz += (-w * w * o.z - 2 * z * w * o.vz + fz) * dt; o.z += o.vz * dt; o.x = clamp(o.x, -0.9, 0.9); o.z = clamp(o.z, -0.9, 0.9); };
      sw(this.charm, 5.2, 0.07, -this.aLat * 1.3, this.aLong * 1.3 + s.vy * 4); sw(this.bob, 15, 0.09, -this.aLat * 5 + s.vr * 30, this.aLong * 5 + s.vy * 30);
      // —— 灯 ——
      const night = G.env ? G.env.night : 0;
      this.idleT = Math.abs(v) < 0.05 ? (this.idleT || 0) + dt : 0;
      const wasOn = this.headOn; this.headOn = this.lightMode === 'on' || (this.lightMode === 'auto' && night > 0.35 && active && this.idleT < 10);
      if (this.headOn && !wasOn && active && this.lightMode === 'auto' && this.t > 3) G.UI.say('driver', tt('天黑了，开灯', 'It’s dark, lights on'), 1.6);
      const wantL = active && st > 0.1, wantR = active && st < -0.1;   // 停着打方向也算，转向灯照闪
      if ((wantL && !this.sigL) || (wantR && !this.sigR)) this.blinkT = 0;
      this.sigL = wantL; this.sigR = wantR;
      if (wantL || wantR) { this.sigHold += dt; if (this.sigHold > 0.5) G.ev(wantL ? 'l' : 'r'); const was = this.blinkOn; this.blinkT += dt; this.blinkOn = (this.blinkT * 1.5) % 1 < 0.5; if (this.blinkOn !== was) G.A.play('tick'); } else { this.blinkOn = false; this.sigHold = 0; }
      // —— 家位、侧边帐 ——
      const hp = W.pitches[0]; this.atHome = Math.abs(this.x - hp.x) < 2.4 && Math.abs(this.z - hp.z) < 1.5 && Math.abs(Math.cos(this.yaw)) < 0.45;
      // 首访统计（#252）：自己开出去过、再开回家位停稳 1 秒，才算第一次停好。新档本来就停在家位，被「回营地」或拖车送回来（place）也不算
      if (active && Math.abs(v) > 0.5 && Math.hypot(this.x - hp.x, this.z - hp.z) > 6) this.leftHome = true;
      this.homeT = this.leftHome && this.atHome && Math.abs(v) < 0.2 ? (this.homeT || 0) + dt : 0; if (this.homeT > 1) { this.leftHome = false; G.firstTime('park'); }
      if (this.awningOpen && Math.abs(v) > 0.6) { this.awningOpen = false; G.UI.toast(tt('帐子自动收起来了。', 'The awning folded itself away.')); }
      this.awning = clamp(this.awning + (this.awningOpen ? dt : -dt * 1.6) / 1.1, 0, 1);
      // —— 扬尘、水花 ——
      const sp = Math.abs(v);
      // 林荫道（#204）：开过去时头顶的行道树偶尔飘下一片叶子
      if (surf.zone === 'avenue' && sp > 3 && rnd() < dt * 2.5) { let bt = null, bd = 1e9; for (const t of G.Roads.avenue) { const d = Math.hypot(t.x - this.x, t.z - this.z); if (d < bd) { bd = d; bt = t; } } if (bt && bd < 12) W.leaf(bt, bt.y + bt.h * 0.75, 0.25); }
      if (sp > 0.8) {
        const k = DUSTK[surf.type] * (clamp(sp / 5, 0, 1.4) + Math.abs(this.aLong) * 0.12 + Math.abs(this.aLat) * 0.1);
        this.dustAcc += k * 30 * dt; const col = DUSTC(surf.type), dir = Math.sign(v);
        while (this.dustAcc >= 1) {
          this.dustAcc -= 1; const wi = (rnd() < 0.5 ? 2 : 3) - (dir < 0 ? 2 : 0), wpos = ww[wi], gy = hs[wi];
          if (surf.type === 'water') G.P.spawn({ x: wpos[0] + (rnd() - 0.5) * 0.5, y: W.WATER + 0.05, z: wpos[1] + (rnd() - 0.5) * 0.5, vx: (rnd() - 0.5) * 3 - sn * v * 0.2, vy: 1.8 + rnd() * 2.4, vz: (rnd() - 0.5) * 3 - cs * v * 0.2, grav: 8, life: 0.7 + rnd() * 0.3, s0: 0.14, s1: 0.3, col, a: 0.8 });
          else if (surf.type === 'grass' || surf.type === 'wheat') G.P.spawn({ x: wpos[0], y: gy + 0.15, z: wpos[1], vx: (rnd() - 0.5) * 2.4 - sn * v * 0.15, vy: 1.2 + rnd() * 1.6, vz: (rnd() - 0.5) * 2.4 - cs * v * 0.15, grav: 5, life: 0.7 + rnd() * 0.5, s0: 0.1, s1: 0.07, col: G.mul3(col, 0.85 + rnd() * 0.3), a: 0.9, drag: 0.6 });
          else G.P.spawn({ x: wpos[0] + (rnd() - 0.5) * 0.4, y: gy + 0.12, z: wpos[1] + (rnd() - 0.5) * 0.4, vx: -sn * v * 0.12 + (rnd() - 0.5) * 1.1, vy: 0.5 + rnd() * 0.9, vz: -cs * v * 0.12 + (rnd() - 0.5) * 1.1, life: 1.1 + rnd() * 1.1, s0: 0.3 + rnd() * 0.15, s1: 1.4 + rnd() * 0.9, col: G.mul3(col, 0.92 + rnd() * 0.12), a: 0.36, drag: 0.9 });
        }
      }
      if (this.braking && !this.easing && sp > 4 && surf.type !== 'water' && rnd() < dt * 30) { const wi = rnd() * 4 | 0; G.P.spawn({ x: ww[wi][0], y: hs[wi] + 0.1, z: ww[wi][1], vx: sn * v * 0.25 + (rnd() - 0.5), vy: 0.4 + rnd() * 0.5, vz: cs * v * 0.25 + (rnd() - 0.5), life: 0.9, s0: 0.3, s1: 1.2, col: DUSTC(surf.type), a: 0.4, drag: 1.4 }); }
      // 排气小白烟（刚起步时）
      if (active && th > 0.3 && sp < 2.2 && rnd() < dt * 14) { const ex = this.x - sn * 2.9 - cs * 0.6, ez = this.z - cs * 2.9 + sn * 0.6; G.P.spawn({ x: ex, y: rootY + 0.45, z: ez, vx: -sn * 0.8, vy: 0.5, vz: -cs * 0.8, life: 0.8, s0: 0.12, s1: 0.5, col: [0.95, 0.95, 0.95], a: 0.35, drag: 1 }); }
      // 司机小动作
      this.eyeT -= dt; if (this.eyeT < 0) { this.blinkEye = 0.13; this.eyeT = 2 + rnd() * 3.5; } this.blinkEye -= dt;
      const lookBack = this.reversing && active ? -2.1 : 0;
      this.headYaw = damp(this.headYaw, lookBack || clamp(this.steer * 1.5, -0.7, 0.7), 6, dt);
    },
    horn() {
      if (this.hornT > 0) return; this.hornT = 0.5; G.A.play('horn'); G.ev('horn'); G.UI.say('driver', tt('嘀嘀', 'Beep-beep'), 0.9);
      const y = this.rootY + 1.1, fx = this.x + Math.sin(this.yaw) * 3, fz = this.z + Math.cos(this.yaw) * 3;
      for (let k = 0; k < 10; k++) { const a = k / 10 * 6.28; G.P.spawn({ x: fx, y, z: fz, vx: Math.cos(a) * 3, vy: 0.6, vz: Math.sin(a) * 3, life: 0.5, s0: 0.1, s1: 0.22, col: [1, 0.92, 0.6], a: 0.9, add: true, drag: 2 }); }
      for (const e of G.Guests.list) if (e.st === 'parked' && !e.friend && Math.hypot(e.x - this.x, e.z - this.z) < 22) e.wave = 2;
      G.Birds.scare(this.x, this.z); if (G.Pets) G.Pets.horn(this.x, this.z);   // #162：25 m 内的小动物立刻跑开
    },
    // #157：下车后按 K（钥匙）：车灯闪、嘀嘀两声、小地图和光柱标出车的位置
    fob() {
      const Me = G.Me, d = Math.round(Math.hypot(this.x - Me.x, this.z - Me.z)); this.fobT = 4.4; G.A.play('fob'); G.setNav(this, tt('我的车', 'My van'), 'car');
      G.UI.toast(d < 14 ? tt('嘀嘀。车就在旁边，灯在闪。', 'Beep-beep. The van is right here, lights flashing.') : tt('嘀嘀。车在 ', 'Beep-beep. The van is ') + d + tt(' 米外，灯在闪；小地图、方向条和橙色光柱都标出来了。', ' m away, lights flashing; it is marked on the minimap, the direction bar and by an orange beam.'));
    },
    cycleLights() { this.lightMode = this.lightMode === 'auto' ? 'on' : this.lightMode === 'on' ? 'off' : 'auto'; G.A.play('tick'); G.UI.toast(tt('大灯：', 'Headlights: ') + ({ auto: tt('自动（天黑自己亮）', 'auto (on when it gets dark)'), on: tt('常开', 'on'), off: tt('关闭', 'off') })[this.lightMode]); },
    /* 车顶探照灯（2026-12-24 用户点名）：补给站买，U 开关，只在自己开车时亮；用生活电，比什么都费电 */
    searchOn() { return !!(this.search && G.S.up.search && G.Me.mode === 'drive'); },
    toggleSearch() {
      const r = G.S.rv; if (!G.S.up.search) { G.UI.toast(tt('还没装车顶探照灯。旧镇补给站有。', 'No roof searchlight yet. Old Town Supply has one.')); return; }
      if (!this.search && r.batt < 1) { G.UI.toast(tt('生活电用完了，探照灯点不亮。回营地接岸电，或者白天让太阳能板充。', 'The living battery is flat, so the searchlight stays dark. Plug in at camp, or let a solar panel charge it by day.')); return; }
      this.search = !this.search; this.searchLow = r.batt < 20; G.A.play('tick'); G.UI.hudT = 0; G.UI.toast(this.search ? tt('探照灯开了，生活电 ', 'Searchlight on, living battery ') + Math.round(r.batt) + tt('%，掉得比较快。', '% and dropping fast.') : tt('探照灯关了。', 'Searchlight off.'));
    },
    searchTick(h) {
      if (this.search && G.Me.mode !== 'drive') this.search = false;   // 下车随手关灯，不会人走了还在耗电
      if (!this.searchOn()) return; const r = G.S.rv; r.batt = Math.max(0, r.batt - G.SEARCH_DRAIN * h);
      if (r.batt <= 0) { this.search = false; G.UI.hudT = 0; G.UI.toast(tt('生活电用完，探照灯熄了。大灯照常亮。', 'The living battery is flat and the searchlight went out. The headlights still work.')); }
      else if (r.batt < 20 && !this.searchLow) { this.searchLow = true; G.UI.toast(tt('生活电不到 20% 了，探照灯还能照一小会儿。', 'Living battery under 20%. The searchlight has a little time left.')); }
    },
    toggleAwning() {
      const S = G.S; if (!S.up.awning) { G.UI.toast(tt('还没装侧边帐。旧镇补给站有。', 'No side awning yet. Old Town Supply has one.')); return; }
      if (Math.abs(this.v) > 0.3) { G.UI.toast(tt('停稳了再支帐子。', 'Come to a stop before opening the awning.')); return; }
      this.awningOpen = !this.awningOpen; G.A.play('pop'); if (this.awningOpen && this.atHome) G.ev('awn'); else if (this.awningOpen) G.UI.toast(tt('帐子支起来了。回家位支，露营者才看得见。', 'The awning is up. Open it at the home pitch so campers can see it.'));
    },
    draw(env, inside) {
      const S = G.S, s = this.s, night = env.night;
      const rev = this.reversing, tail = this.headOn, fob = this.fobT > 0 && (this.fobT * 2.6) % 1 < 0.5;
      // 水电（#177）：电 < 30% 顶灯变暗但不全灭；接着岸电满亮、帐下桌灯 17 点就亮；开了暖灯（蜡烛灯 0.35）今晚不低于它
      const rv = S.rv, bk = rv.plug ? 1 : lerp(0.45, 1, clamp(rv.batt / 30, 0, 1)), lk = G.rvLampOn() ? rv.lampK : 0, eve = S.clock >= 17 || S.clock < 5;
      const v = this.rs = { x: this.x, y: this.rootY + (this.lift || 0), z: this.z, yaw: this.yaw, bodyY: clamp(s.abs - this.rootY, -0.15, 0.17) + (S.up.susp ? 0.09 : 0), pitch: s.p, roll: s.r, wheelY: this.wheelY, steer: this.steer, spin: this.spin, variant: S.variant, paint: G.paintOf(S.paint), up: S.up, awning: this.awning, campSet: this.atHome, campLit: rv.plug && eve ? Math.max(night, 0.9) : night, night,
        door: this.door, slide: this.slide, gauge: this.slide > 0.01 || G.Cam.inside ? [rv.fresh / G.RV.FRESH, rv.grey / G.RV.GREY, rv.batt / G.RV.BATT] : null, lights: { search: this.searchOn(), searchA: this.steer * 0.6, head: this.headOn || fob, tail: tail || fob, brake: this.braking, rev, tl: (this.sigL && this.blinkOn) || fob, tr: (this.sigR && this.blinkOn) || fob, dome: Math.max(night > 0.3 ? night * Math.max(bk, lk) : (this.fobT > 0 ? 0.6 : 0), G.Sit ? G.Sit.warm() : 0) }, sit: G.Sit ? G.Sit.vis() : null };   // #219：坐着关上中门时车里亮一盏暖灯；转椅和小桌的位置
      v.pv = !G.playing && G.UI.startVan ? G.UI.startVan() : null;   // 出发页：按三根滑杆做的预览车
      const body = G.drawVan(v), R = G.R, MD = G.MD, T = (v.pv || MD.vans[S.variant]).H - 0.08;
      if (G.Sit) G.Sit.draw(body, env);   // #219：坐在副驾转椅上的自己、桌上的茶杯
      // 方向盘：打多少，转多少
      const sv = clamp(this.steer / 0.62, -1, 1) * 1.45; this.steerVis = sv;
      R.draw(MD.steer, M.chain(body, M.trans(0.45, 1.32, 1.38), M.rotX(0.5), M.rotZ(-sv)), { emitAdd: night * 0.15 });
      // 挂饰、摇头鸭
      R.draw(MD.charm, M.chain(body, M.trans(-0.56, T - 0.04, 1.36), M.rotZ(this.charm.x * 0.5), M.rotX(this.charm.z * 0.5)), { emitAdd: night * 0.2 });
      const bb = M.chain(body, M.trans(-0.5, 1.455, 1.74)); R.draw(MD.bobBody, bb, { emitAdd: night * 0.2 });
      R.draw(MD.bobHead, M.chain(bb, M.trans(0, 0.1, 0), M.rotZ(this.bob.x * 0.6), M.rotX(this.bob.z * 0.6)), { emitAdd: night * 0.2 });
      if (inside) {
        // 司机：手跟着方向盘，头跟着弯，身子被惯性带着晃
        const cv = Math.cos(sv), snv = Math.sin(sv), r = 0.2, wc = [0, 0.74, 0.53];
        let hl = [wc[0] + r * cv, wc[1] - r * snv * 0.878, wc[2] - r * snv * 0.479], hr = [wc[0] - r * cv, wc[1] + r * snv * 0.878, wc[2] + r * snv * 0.479];
        if (this.hornT > 0.25) hr = [0, 0.74, 0.5];
        const pose = { legL: -1.42, legR: -1.42, handL: hl, handR: hr, headYaw: this.headYaw, headPitch: clamp(-s.vy * 0.05, -0.15, 0.15), headRoll: clamp((s.r - this.rT) * 1.2, -0.2, 0.2),
          lean: clamp((s.r - this.rT) * 1.6, -0.2, 0.2), pitch: clamp(-(s.p - this.pT) * 1.8, -0.16, 0.2), blink: this.blinkEye > 0, bob: clamp(-s.vy * 0.012, -0.03, 0.03) };
        const base = M.chain(body, M.trans(0.45, 0.58, 0.85)); this.driverM = base;
        pose.noHead = G.Cam.mode === 1 && !G.snapReq && G.playing; pose.thumbs = this.hornT <= 0.25;   // 拍卡片和开场展示用的是车外机位，要画头
        G.drawChar(MD.chars[0], base, pose, 0.14 + night * 0.3);
        G.Dash.draw(body, night);
      }
      // 大灯打到地上
      if (this.headOn) {
        const p = M.tp(body, 0, 1.0, 2.9), d = M.td(body, 0, -0.085, 1); const l = Math.hypot(d[0], d[1], d[2]);
        env.spotPos = p; env.spotDir = [d[0] / l, d[1] / l, d[2] / l]; env.spotOn = (0.25 + night * 1.35) * (S.up.bullbar ? 1.3 : 1); env.spotWide = S.up.bullbar ? 0.7 : 0.78; env.spotCol = [1.0, 0.9, 0.68];
      }
      // 探照灯：着色器只有一盏聚光灯，开着时由它接管；光束收窄、往远处打，近处不至于照成一片白
      if (this.searchOn()) {
        const a = this.steer * 0.6, p = M.tp(body, 0, T + 0.3, 1.5), d = M.td(body, Math.sin(a), -0.09, Math.cos(a)), l = Math.hypot(d[0], d[1], d[2]);
        env.spotPos = p; env.spotDir = [d[0] / l, d[1] / l, d[2] / l]; env.spotOn = 0.4 + night * 3.2; env.spotWide = 0.86; env.spotCol = [0.93, 0.97, 1.0];
      }
    }
  };

  /* ---------- 下车走路 ---------- */
  const Me = G.Me = {
    mode: 'drive', x: 0, z: 0, y: 0, yaw: 0, walkT: 0, sp: 0, wave: 0, sitAt: null, t: 0, blink: 0, eyeT: 2, stepAcc: 0,
    groundY(x, z) {
      const W = G.W, P = W.PIER, dx = x - P.x, dz = z - P.z, c = Math.cos(P.rot), s = Math.sin(P.rot), lx = dx * c - dz * s, lz = dx * s + dz * c;
      if (Math.abs(lx) < P.hw && Math.abs(lz) < P.hd) return P.y;
      return W.gy(x, z);   // 结冰的镜湖站在冰面上（v0.13.3）；没有雪时就是 W.h
    },
    /* 上下车：开驾驶舱门 → 人进出 → 关门。整段压在半秒上下：
       下车 = 坐着等门开 0.14 s → 跨出到门和车身之间 0.14 s → 往后走开 0.16 s（这一段一推摇杆就交还操作）→ 门自己关上；
       上车 = 走到门后（约 8 m/s，最多 0.4 s，快到时门开）→ 跨进门缝 0.1 s → 坐进驾驶位 0.14 s → 立刻能开，门在起步时自己关上。
       站位都在车身坐标里：SEAT 驾驶座，GAP 门和车身之间，OUT 门扇扫不到的门后。 */
    vl(lx, lz) { const C = G.Car, c = Math.cos(C.yaw), s = Math.sin(C.yaw); return [C.x + lx * c + lz * s, C.z - lx * s + lz * c]; },
    seatW() { const C = G.Car; return C.rs && C.rs.bodyM ? M.tp(C.rs.bodyM, 0.45, 0.58, 0.85) : (() => { const p = this.vl(0.45, 0.85); return [p[0], C.rootY + 0.58, p[1]]; })(); },
    exitVan() {
      const C = G.Car; if (Math.abs(C.v) > 0.4) { G.UI.toast(tt('停稳了再下车。', 'Come to a stop before getting out.')); return; }
      if (this.tr) return;
      for (const side of [1, -1]) {
        const o = this.vl(side * 1.85, 0.3), p = G.W.push(o[0], o[1], 0.4);
        if (Math.hypot(p[0], p[1]) < 0.3 && G.W.WATER - G.W.gy(o[0], o[1]) < 0.2) {
          const st = this.seatW(), out = [o[0] + p[0], o[1] + p[1]];
          this.mode = 'walk'; this.sitAt = null; this.emo = null; C.v = 0; this.vel = 0; this.hop = 0; this.x = st[0]; this.z = st[2]; this.yaw = C.yaw;
          this.tr = { k: 'out', s: side, i: side > 0 ? 0 : 1, t: 0, gap: this.vl(side * 1.5, 1.0), out };
          C.openDoor(this.tr.i); this.trTick(0);
          G.Cam.yaw = Math.atan2(C.x - out[0], C.z - out[1]) + 0.5; G.Cam.snap = true; return;
        }
      }
      G.UI.toast(tt('车门被挡住了，挪一下车再下。', 'The door is blocked. Move the van a little, then get out.'));
    },
    enterVan() {
      if (this.tr) return; const C = G.Car, dx = this.x - C.x, dz = this.z - C.z, c = Math.cos(C.yaw), s = Math.sin(C.yaw), lx = dx * c - dz * s, lz = dx * s + dz * c;
      const side = lx < 0 ? -1 : 1, path = [[this.x, this.z]];
      if (Math.abs(lx) < 1.5) path.push(this.vl(side * 1.8, clamp(lz, -3.2, 3.3)));   // 在车头或车尾：先绕到这一侧，别穿车身
      path.push(this.vl(side * 1.85, 0.3));
      let len = 0; for (let k = 1; k < path.length; k++) len += Math.hypot(path[k][0] - path[k - 1][0], path[k][1] - path[k - 1][1]);
      this.mode = 'walk'; this.sitAt = null; this.emo = null; this.vel = 0;
      this.tr = { k: 'in', s: side, i: side > 0 ? 0 : 1, t: 0, path, len, walk: clamp(len / 8, 0.08, 0.4), gap: this.vl(side * 1.5, 1.0) };
    },
    // 每帧推进上下车动作；返回 true 表示这一帧由动作接管（不读摇杆）
    trTick(dt, inp) {
      const T = this.tr, C = G.Car; if (!T) return false;
      if (this.mode !== 'walk' || Math.abs(C.v) > 0.6) { this.tr = null; this.hopPose = null; C.closeDoor(0); C.closeDoor(1); return false; }   // 被别处改了状态（回营地、传送等）就放弃动作
      T.t += dt; const t = T.t, ease = (k) => k * k * (3 - 2 * k), Y = (x, z) => this.groundY(x, z);
      const walkTo = (a, b, k, d) => { this.x = lerp(a[0], b[0], k); this.z = lerp(a[1], b[1], k); this.y = Y(this.x, this.z); this.yaw = Math.atan2(b[0] - a[0], b[1] - a[1]); this.sp = Math.min(d, 5.5); this.walkT += dt * (5 + d * 1.25); this.hopPose = null; };
      const hop = (a, b, k, legs, yaw) => {   // a/b：[x,y,z]，中间抬一点
        const x = lerp(a[0], b[0], k), z = lerp(a[2], b[2], k), y = lerp(a[1], b[1], k) + Math.sin(k * Math.PI) * 0.14;
        this.x = x; this.z = z; this.y = Y(x, z); this.sp = 0; this.hopPose = { x, y, z, yaw, legs };
      };
      const out = C.yaw + T.s * Math.PI / 2, gW = () => [T.gap[0], Y(T.gap[0], T.gap[1]), T.gap[1]];
      if (T.k === 'out') {
        const A = 0.14, B = 0.28, E = 0.44;
        if (t < A) hop(this.seatW(), this.seatW(), 0, -1.42, C.yaw);
        else if (t < B) { const k = ease((t - A) / (B - A)); hop(this.seatW(), gW(), k, -1.42 * (1 - k), lerp(C.yaw, C.yaw + G.angDiff(C.yaw, out), k)); }
        else if (t < E && !(inp && (Math.abs(inp.th) > 0.3 || Math.abs(inp.st) > 0.3))) { walkTo(T.gap, T.out, (t - B) / (E - B), Math.hypot(T.out[0] - T.gap[0], T.out[1] - T.gap[1]) / (E - B)); if (t > B + 0.06) C.closeDoor(T.i); }
        else { if (t < E) { this.x = lerp(T.gap[0], T.out[0], (t - B) / (E - B)); this.z = lerp(T.gap[1], T.out[1], (t - B) / (E - B)); } else { this.x = T.out[0]; this.z = T.out[1]; } this.y = Y(this.x, this.z); this.vel = this.sp; this.hopPose = null; this.tr = null; C.closeDoor(T.i); return false; }
        return true;
      }
      // 上车
      const W0 = T.walk, P = T.path;
      if (t < W0) {
        if (W0 - t < 0.16) C.openDoor(T.i);
        let d = (t / W0) * T.len, k = 1; while (k < P.length - 1 && d > Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1])) { d -= Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]); k++; }
        const seg = Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]) || 1; walkTo(P[k - 1], P[k], Math.min(1, d / seg), T.len / W0); return true;
      }
      C.openDoor(T.i); if (!T.at) { if (C.door[T.i] < 0.7) { this.sp = 0; this.hopPose = null; return true; } T.at = t; }   // 门还没开到位就在门后等一下（通常不到一帧）
      const u = t - T.at, A = 0.1, B = 0.24, last = P[P.length - 1];
      if (u < A) { walkTo(last, T.gap, u / A, Math.hypot(T.gap[0] - last[0], T.gap[1] - last[1]) / A); return true; }
      if (u < B) { const k = ease((u - A) / (B - A)); hop(gW(), this.seatW(), k, -1.42 * k, lerp(out + Math.PI, out + Math.PI + G.angDiff(out + Math.PI, C.yaw), k)); return true; }
      this.tr = null; this.hopPose = null; this.mode = 'drive'; C.closeDoor(T.i); return false;
    },
    sit(spot) { this.mode = 'sit'; this.sitAt = spot; this.x = spot.x; this.z = spot.z; this.yaw = spot.yaw; },
    // 空格跳（2026-12-24 用户点名）：走路约 0.6 米，跑起来约 0.95 米；空中照样能走能转，落地前一点点再按也算数；坐着按就是起身
    jump() {
      if (this.tr || G.Cam.inside) return false; if (this.mode === 'sit') { this.stand(); return false; } if (this.mode !== 'walk') return false;
      if (this.j > 0 || this.vj) { this.jb = 0.14; return false; }
      this.vj = 4.6 + (this.running || 0) * 1.2; this.j = 0.001; this.jb = 0; this.emo = null; G.A.play('paw'); this.puff(4, 1.1); return true;
    },
    puff(n, v) { if (G.W.surface(this.x, this.z).type === 'water') return; for (let i = 0; i < n; i++) { const a = i / n * 6.283 + rnd(); G.P.spawn({ x: this.x + Math.sin(a) * 0.2, y: this.y + 0.08, z: this.z + Math.cos(a) * 0.2, vx: Math.sin(a) * v, vy: 0.4, vz: Math.cos(a) * v, life: 0.6, s0: 0.12, s1: 0.45, col: G.Xmas ? G.Xmas.dust([0.88, 0.78, 0.62]) : [0.88, 0.78, 0.62], a: 0.4, drag: 2 }); } },
    airTick(dt) {
      this.land = Math.max(0, (this.land || 0) - dt); this.jb = Math.max(0, (this.jb || 0) - dt); if (!(this.j > 0) && !this.vj) return;
      this.j += this.vj * dt; this.vj -= 17 * dt;
      if (this.j <= 0) { this.j = 0; this.vj = 0; this.land = 0.16; G.A.play('step'); this.puff(6, 1.6); if (this.jb > 0) this.jump(); }
    },
    stand() { const was = this.sitAt; if (this.mode !== 'drive' && this.mode !== 'ride') this.mode = 'walk'; this.sitAt = null; if (was && was.act && G.actOnStand) G.actOnStand(); },
    // 水电桩前的三个仪式（#177）：数值在调用前已结算，这里只演：姿势、粒子、声音
    ritual(k) {
      const W = G.W, at = k === 'drain' ? W.DRAIN : W.HOOK, dur = { plug: 1.2, fill: 2.5, drain: 2 }[k];
      this.mode = 'walk'; this.sitAt = null; this.vel = 0; this.yaw = Math.atan2(at.x - this.x, at.z - this.z);
      this.emo = { k, t: dur, dur, rit: true }; G.A.play('pop');
      if (k === 'fill') {   // 添水时 16 m 内最近的露营者搭一句，只是气泡
        let best = null, bd = 16; for (const e of G.Guests.list) if (e.st === 'parked' && e.cx != null && !e.friend) { const d = Math.hypot(e.cx - this.x, e.cz - this.z); if (d < bd) { bd = d; best = e; } }
        if (best) { best.wave = 1.6; G.UI.sayAt(() => [best.cx, (best.cyy || 0) + 1.75, best.cz], [tt('你也来打水呀', 'Getting water too?'), tt('今晚火塘见', 'See you at the fire tonight')][rnd() * 2 | 0], 2.4); }
      }
    },
    ritFx(e, dt) {
      const W = G.W, H = W.HOOK, D = W.DRAIN, hy = W.h(H.x, H.z);
      if (e.k === 'plug' && rnd() < dt * 26) G.P.spawn({ x: H.x - 0.2, y: hy + 1.04, z: H.z, vx: -0.3 - rnd() * 0.4, vy: 0.3 + rnd() * 0.5, vz: (rnd() - 0.5) * 0.6, life: 0.6, s0: 0.08, s1: 0.02, col: [1, 0.84, 0.42], a: 1, add: true });
      else if (e.k === 'fill' && rnd() < dt * 30) { const s = rnd() < 0.5 ? -1 : 1; G.P.spawn({ x: H.x - 0.27, y: hy + 0.5, z: H.z + s * 0.11, vx: -0.2, vy: -0.2, vz: (rnd() - 0.5) * 0.2, grav: 6, life: 0.35, s0: 0.06, s1: 0.04, col: [0.86, 0.95, 1], a: 0.9 }); }
      else if (e.k === 'drain' && rnd() < dt * 22) G.P.spawn({ x: D.x + (rnd() - 0.5) * 0.4, y: W.h(D.x, D.z) + 0.1, z: D.z + (rnd() - 0.5) * 0.4, vy: 0.4 + rnd() * 0.4, grav: 2, life: 0.6, s0: 0.07, s1: 0.12, col: [0.62, 0.7, 0.78], a: 0.7 });
    },
    // 招手（#141）：13 米内停着的露营者都会回应；每次成功都记进路书并给一句提示，没人时说清楚为什么不算
    doWave() {
      if (this.wave > 0.4 || this.mode === 'ride') return; this.wave = 1.6; const names = []; G.S.stats.waves = (G.S.stats.waves || 0) + 1;
      G.UI.say('driver', [tt('嗨～', 'Hi~'), tt('你好呀', 'Hello!'), tt('这边这边', 'Over here!')][rnd() * 3 | 0], 1.2);
      for (const e of G.Guests.list) if (e.st === 'parked' && e.cx != null && !e.friend && Math.hypot(e.cx - this.x, e.cz - this.z) < 13) {   // #236：好友车主托管中，不能招手对话
        e.wave = 2.2; e.greeted = true; names.push(e.g.name); G.UI.sayAt(() => [e.cx, (e.cyy || 0) + 1.75, e.cz], [tt('你好呀', 'Hello!'), tt('嗨', 'Hi'), tt('来啦', 'You made it'), G.dayHello()][rnd() * 4 | 0], 1.6); }
      const hail = G.Ride.hail(names);   // #178：朝开着的观光车招手 = 想搭车；一次招手还是只记一次
      if (names.length) { G.S.stats.greets++; G.ev('greet'); G.A.play('chime'); G.UI.toast(tt('向 ', 'You waved at ') + names.join(tt('、', ', ')) + tt(' 招了招手（路书里记了第 ', ' (wave no. ') + G.S.stats.greets + tt(' 次）', ' in the logbook)')); G.UI.dirty = true; }
      else if (!hail) G.UI.toast(tt('附近没有停好的露营者。走到 13 米内再招手。', 'No parked campers nearby. Get within 13 m and wave again.'));
    },
    // #158：长按 F 打开表情轮。表情只是动作和气泡，附近的露营者会回应，不影响收入
    emote(k) {
      const E = G.EMOTES.find(e => e.k === k); if (!E || this.mode === 'drive' || this.mode === 'ride' || this.tr) return;
      if (k === 'wave') { this.doWave(); return; }
      if (this.mode === 'sit') this.stand();
      this.emo = { k, t: E.dur, dur: E.dur }; G.UI.say('driver', E.say, 1.6); G.A.play(k === 'laugh' || k === 'jump' ? 'chime' : 'pop');
      for (const e of G.Guests.list) if (e.st === 'parked' && e.cx != null && !e.friend && Math.hypot(e.cx - this.x, e.cz - this.z) < 16) { e.wave = 1.8; G.UI.sayAt(() => [e.cx, (e.cyy || 0) + 1.75, e.cz], E.back, 1.8); }
      if (k === 'heart') for (let i = 0; i < 6; i++) G.P.spawn({ x: this.x + (rnd() - 0.5) * 0.6, y: this.y + 1.6, z: this.z + (rnd() - 0.5) * 0.6, vy: 0.8 + rnd() * 0.5, life: 1.4, s0: 0.13, s1: 0.04, col: [1, 0.5, 0.58], a: 0.95, add: true, wob: 0.6 });
    },
    update(dt, inp) {
      if (this.mode !== 'walk' || this.tr) { this.j = this.vj = this.jb = this.land = 0; }
      if (this.tr && this.trTick(dt, inp)) { this.t += dt; this.wave = Math.max(0, this.wave - dt); return; }
      if (this.mode === 'drive') return;
      if (this.mode === 'ride') { this.t += dt; this.sp = 0; this.wave = 0; this.eyeT -= dt; if (this.eyeT < 0) { this.blink = 0.13; this.eyeT = 2 + rnd() * 3; } this.blink -= dt; return; }   // 坐在别人的副驾上：位置由 ride.js 每帧同步
      if (this.mode === 'deer') { G.Xmas.ride(dt, inp); return; }   // 圣诞地图包：骑驯鹿
      this.t += dt; if (this.emo) { const e = this.emo; e.t -= dt; if (e.rit) { this.ritFx(e, dt); if (e.t <= 0) G.A.play(e.k === 'drain' ? 'pop' : 'chime'); } if (e.t <= 0 || Math.abs(inp.th) > 0.3 || Math.abs(inp.st) > 0.3) this.emo = null; } this.wave = Math.max(0, this.wave - dt); this.hop = Math.max(0, (this.hop || 0) - dt);
      this.eyeT -= dt; if (this.eyeT < 0) { this.blink = 0.13; this.eyeT = 2 + rnd() * 3; } this.blink -= dt;
      if (this.mode === 'sit') { this.sp = 0; this.y = this.groundY(this.x, this.z); if (Math.abs(inp.th) > 0.3 || Math.abs(inp.st) > 0.3) this.stand(); return; }
      // 第一人称（V）：A / D 原地转身，W / S 朝脸的方向前进、后退；跟随视角下还是按相机方向走
      const fp = G.Cam.mode === 1; if (fp) this.yaw += inp.st * 2.3 * dt;
      const cy = fp ? this.yaw : G.Cam.yaw, fx = Math.sin(cy), fz = Math.cos(cy), lx = Math.cos(cy), lz = -Math.sin(cy);
      let mx = fx * inp.th + (fp ? 0 : lx * inp.st), mz = fz * inp.th + (fp ? 0 : lz * inp.st); const ml = Math.hypot(mx, mz);
      const want = ml > 0.1 ? (inp.run ? 7.2 : 3.4) * Math.min(1, ml) : 0, sp0 = this.vel || 0;
      this.vel = damp(sp0, want, want > sp0 ? 5 : 9, dt); this.acc = damp(this.acc || 0, (this.vel - sp0) / dt, 10, dt);
      this.running = damp(this.running || 0, inp.run && ml > 0.1 ? 1 : 0, 4, dt);
      const run = this.vel; let sp = 0;
      if (ml > 0.1 || run > 0.05) {
        if (ml > 0.1) { mx /= Math.max(1, ml); mz /= Math.max(1, ml); this.mdir = [mx, mz]; } else if (this.mdir) { mx = this.mdir[0]; mz = this.mdir[1]; }
        sp = run;
        if (!fp) this.yaw += G.angDiff(this.yaw, Math.atan2(mx, mz)) * Math.min(1, dt * 12);
        let nx = this.x + mx * run * dt, nz = this.z + mz * run * dt;
        const p = G.W.push(nx, nz, 0.36); nx += p[0]; nz += p[1];
        const C = G.Car, c = Math.cos(C.yaw), s = Math.sin(C.yaw);
        const circ = G.dynCircles.concat([-1.75, 0, 1.75].map(o => ({ x: C.x + s * o, z: C.z + c * o, r: 1.05 })));
        for (const d of circ) { const dx = nx - d.x, dz = nz - d.z, dd = Math.hypot(dx, dz), m = 0.36 + d.r; if (dd < m && dd > 1e-4) { nx += dx / dd * (m - dd); nz += dz / dd * (m - dd); } }
        const gy = this.groundY(nx, nz); if (G.W.WATER - gy > 0.28 || (G.W.inMtn(nx, nz) && Math.abs(gy - this.groundY(this.x, this.z)) > Math.hypot(nx - this.x, nz - this.z) * 1.4 + 0.02) || Math.abs(nx) > G.W.LIMIT || Math.abs(nz) > G.W.LIMIT) { nx = this.x; nz = this.z; sp = 0; }
        this.x = nx; this.z = nz; this.walkT += dt * (5 + sp * 1.25);
        const air = this.j > 0;   // 腾空时脚下不扬土、没有脚步声
        // 起跑与急停：脚下扬一小团土
        if (!air && this.acc > 6 && rnd() < dt * 20 && G.W.surface(this.x, this.z).type !== 'water') G.P.spawn({ x: this.x - mx * 0.4, y: this.y + 0.08, z: this.z - mz * 0.4, vx: -mx * 1.5 + (rnd() - 0.5), vy: 0.6, vz: -mz * 1.5 + (rnd() - 0.5), life: 0.8, s0: 0.15, s1: 0.6, col: G.Xmas ? G.Xmas.dust([0.88, 0.78, 0.62]) : [0.88, 0.78, 0.62], a: 0.4, drag: 1.5 });
        if (!air && this.acc < -8 && rnd() < dt * 25) G.P.spawn({ x: this.x + mx * 0.3, y: this.y + 0.08, z: this.z + mz * 0.3, vx: mx * 1.8 + (rnd() - 0.5), vy: 0.5, vz: mz * 1.8 + (rnd() - 0.5), life: 0.7, s0: 0.15, s1: 0.55, col: G.Xmas ? G.Xmas.dust([0.88, 0.78, 0.62]) : [0.88, 0.78, 0.62], a: 0.4, drag: 1.5 });
        if (!air) this.stepAcc += dt * sp; if (!air && this.stepAcc > (sp > 5 ? 1.5 : 1.1)) { this.stepAcc = 0; const st = G.W.surface(this.x, this.z).type; if (sp > 5 && (st === 'grass' || st === 'wheat')) for (let i = 0; i < 3; i++) G.P.spawn({ x: this.x, y: this.y + 0.1, z: this.z, vx: (rnd() - 0.5) * 2 - mx * 2, vy: 1.2 + rnd(), vz: (rnd() - 0.5) * 2 - mz * 2, grav: 6, life: 0.5, s0: 0.07, s1: 0.04, col: st === 'grass' ? [0.62, 0.74, 0.42] : [0.93, 0.78, 0.4], a: 0.9 }); if (st === 'water') G.P.spawn({ x: this.x, y: G.W.WATER + 0.05, z: this.z, vy: 1.5, grav: 6, life: 0.5, s0: 0.1, s1: 0.3, col: [0.9, 0.97, 1], a: 0.8 }); else if (st !== 'grass') G.P.spawn({ x: this.x, y: this.y + 0.08, z: this.z, vy: 0.4, life: 0.6, s0: 0.12, s1: 0.4, col: [0.86, 0.76, 0.6], a: 0.3 }); G.A.play('step'); }
      }
      this.sp = sp; this.y = this.groundY(this.x, this.z); this.airTick(dt);
    },
    draw(env) {
      if (this.mode === 'drive' || this.mode === 'deer' || G.Cam.inside) return;   // 骑驯鹿时由 xmas.js 画；进了车厢（中门里）就不画站在门外的自己
      const ch = G.MD.chars[0], night = env.night; let pose, y = this.y, base;
      if (this.hopPose) {   // 上下车时跨进跨出：坐姿 ↔ 站姿之间过渡
        const h = this.hopPose; pose = { legL: h.legs, legR: h.legs, blink: this.blink > 0, handL: [0.22, 0.62, 0.3], handR: [-0.22, 0.62, 0.3], headYaw: 0, headPitch: -0.05 };
        base = M.chain(M.trans(h.x, h.y, h.z), M.rotY(h.yaw));
      } else if (this.mode === 'sit') {
        pose = { legL: -1.35, legR: -1.35, headYaw: Math.sin(this.t * 0.5) * 0.35, headPitch: -0.12 + Math.sin(this.t * 0.8) * 0.05, bob: Math.sin(this.t * 1.6) * 0.008, blink: this.blink > 0, handL: [0.2, 0.42, 0.28], handR: [-0.2, 0.42, 0.28] };
        const ap = (this.sitAt.act && G.actPlayerPose()) || (this.sitAt.guitar && G.Guitar && G.Guitar.pose(this.t)); if (ap) Object.assign(pose, ap);   // 一起做事时的动作（acts.js）、抱着吉他（guitar.js，#154）
        base = M.chain(M.trans(this.x, y + (ap && ap.h != null ? ap.h : this.sitAt.h != null ? this.sitAt.h : 0.3), this.z), M.rotY(this.yaw));
      } else {
        const mv = this.sp > 0.1, w = mv ? Math.sin(this.walkT) : 0, c2 = mv ? Math.cos(this.walkT) : 0, k = clamp(this.sp / 3.4, 0, 2.2), kk = Math.min(k, 1.5), run = this.running || 0;
        const lean = clamp(0.13 * Math.min(k, 1) + run * 0.46 + clamp(this.acc || 0, -12, 10) * 0.024, -0.32, 0.78);   // 跑起来整个人往前扑
        const swing = (0.78 + run * 0.62) * kk, arm = (0.6 + run * 0.95) * Math.min(kk, 1.25);
        const bob = Math.abs(c2) * (0.04 + run * 0.1) * kk + Math.sin(this.t * 2) * 0.006;
        const sy = 0.34 + bob + 0.36 * Math.cos(lean), sz = 0.36 * Math.sin(lean), AL = 0.34;
        const hand = (sd, ph) => [sd * (0.31 + run * 0.06), sy - AL * Math.cos(ph) + run * 0.07 * Math.abs(Math.sin(ph)), sz + AL * Math.sin(ph) + run * 0.04];
        pose = { legL: w * swing, legR: -w * swing, bob, twist: -w * (0.1 + run * 0.24) * Math.min(kk, 1), lean: c2 * run * 0.07, headYaw: w * run * 0.1, headPitch: -lean * 0.78, blink: this.blink > 0, pitch: lean,
          handL: hand(1, w * arm), handR: hand(-1, -w * arm) };
        y += Math.abs(w) * run * 0.07 * Math.min(kk, 1);
        if (this.j > 0) {   // 腾空：收腿、张开手；上升时抬头，下落时腿往下伸
          const up = clamp(this.vj / 4.6, -1, 1), t = Math.min(1, this.j / 0.25), s = 1 - t; y += this.j; pose.bob *= s; pose.twist *= s;
          pose.legL = pose.legL * s - (0.75 + up * 0.25) * t; pose.legR = pose.legR * s + (0.35 + up * 0.35) * t; pose.pitch = lean * (1 - 0.4 * t) + up * 0.06 * t; pose.headPitch -= up * 0.12 * t;
          pose.handL = [lerp(pose.handL[0], 0.52, t), lerp(pose.handL[1], 0.88 + up * 0.12, t), lerp(pose.handL[2], 0.1, t)]; pose.handR = [lerp(pose.handR[0], -0.52, t), lerp(pose.handR[1], 0.88 + up * 0.12, t), lerp(pose.handR[2], 0.1, t)];
        } else if (this.land > 0) { const q = Math.sin(this.land / 0.16 * Math.PI); y -= 0.09 * q; pose.pitch += 0.16 * q; }   // 落地屈一下膝
        if (this.wave > 0) pose.handR = [-0.46 + Math.sin(this.t * 15) * 0.12, 1.22, 0.06];
        if (this.emo) {
          const e = this.emo, ph = 1 - e.t / e.dur, sw = Math.sin(ph * Math.PI);
          if (e.k === 'like') { pose.handR = [-0.3, 0.86 + sw * 0.22, 0.3]; pose.bob += Math.abs(Math.sin(this.t * 9)) * 0.02; }
          else if (e.k === 'laugh') { pose.bob += Math.abs(Math.sin(this.t * 17)) * 0.05; pose.headPitch = -0.28; pose.pitch = -0.1; pose.handL = [0.14, 0.52, 0.2]; pose.handR = [-0.14, 0.52, 0.2]; }
          else if (e.k === 'plug') { pose.pitch = sw * 0.5; pose.headPitch = sw * 0.25; pose.handL = [0.1, 0.75, 0.2 + sw * 0.25]; pose.handR = [-0.1, 0.75, 0.2 + sw * 0.25]; }
          else if (e.k === 'fill' || e.k === 'drain') { const c = Math.min(1, ph * 5, (1 - ph) * 5); y -= 0.26 * c; pose.legL = pose.legR = -1.15 * c; pose.pitch = 0.4 * c; pose.headPitch = 0.25 * c; pose.handL = [0.13, 0.62 - 0.2 * c, 0.2 + 0.2 * c]; pose.handR = [-0.13, 0.62 - 0.2 * c, 0.2 + 0.2 * c]; }
          else if (e.k === 'thanks') { pose.pitch = sw * 0.62; pose.headPitch = sw * 0.3; pose.handL = [0.1, 0.6, 0.16 + sw * 0.2]; pose.handR = [-0.1, 0.6, 0.16 + sw * 0.2]; }
          else if (e.k === 'jump') { y += Math.abs(Math.sin(ph * Math.PI * 2)) * 0.5; pose.handL = [0.42, 1.34, 0]; pose.handR = [-0.42, 1.34, 0]; pose.legL = 0.5; pose.legR = -0.5; }
          else if (e.k === 'pet' || e.k === 'drop') { const c = Math.min(1, ph * (e.k === 'pet' ? 6 : 3), (1 - ph) * (e.k === 'pet' ? 6 : 3)); y -= 0.3 * c; pose.legL = pose.legR = -1.2 * c; pose.pitch = 0.42 * c; pose.headPitch = 0.3 * c; pose.handL = [0.16, 0.62 - 0.15 * c, 0.2 + 0.1 * c]; pose.handR = [-0.12, 0.55 - 0.25 * c + (e.k === 'pet' ? Math.sin(this.t * 6) * 0.04 * c : 0), 0.22 + 0.3 * c]; }   // #162 摸猫 / 放松果：蹲下伸手
          else if (e.k === 'throw') { const k = ph < 0.45 ? ph / 0.45 : 1 - (ph - 0.45) / 0.55; pose.handR = ph < 0.45 ? [-0.3, 0.9 + k * 0.3, -0.25 * k] : [-0.26, 1.2 - (1 - k) * 0.2, 0.45 * (1 - k)]; pose.pitch = ph < 0.45 ? -0.08 * k : 0.12 * k; }   // #162 扔树枝
          else if (e.k === 'heart') { pose.handL = [0.13, 1.36 + sw * 0.05, 0.06]; pose.handR = [-0.13, 1.36 + sw * 0.05, 0.06]; pose.lean = Math.sin(this.t * 4) * 0.08; }
        }
        base = M.chain(M.trans(this.x, y + Math.sin((this.hop || 0) * 12.5) * 0.25, this.z), M.rotY(this.yaw));
      }
      pose.noHead = G.Cam.mode === 1 && !G.snapReq && G.playing;   // 第一人称：相机就在后脑勺，跟车里一样不画头
      this.baseM = base; G.drawChar(ch, base, pose, night * 0.22);
    }
  };

  /* ---------- 相机 ----------
     0 跟随：斜后上方，透过全景天窗看得见司机打方向；拖动可环绕，滚轮缩放
     1 座舱：坐在后排往前看，方向盘、仪表、挂饰都在眼前
     2 远眺：固定朝向的小等距视角
     下车后 V 也能进第一人称：相机贴在人物后脑勺、朝脸的方向看，再按 V 回到跟随，并恢复进第一人称前拖好的角度和远近 */
  const Cam = G.Cam = {
    mode: 0, yaw: Math.PI / 2, off: 0, pitch: 0.6, dist: 12.5, fov: 0.82, pos: [0, 10, -10], target: [0, 0, 0], shake: 0, t: 0, snap: true, names: [tt('跟随', 'Follow'), tt('第一人称', 'First person'), tt('远眺', 'Far view')],
    cycle() {   // #152：V 只在「跟随」和「第一人称」之间切；远眺留给数字键 3。开车是驾驶位，下车是人物正后方
      const foot = Me.mode !== 'drive';
      if (this.mode !== 1) { this.saved = { yaw: this.yaw, off: this.off, pitch: this.pitch, dist: this.dist, foot }; this.mode = 1; this.look = 0; this.lookP = 0; }
      else { this.mode = 0; const v = this.saved; if (v) { this.off = v.off; this.pitch = v.pitch; this.dist = v.dist; if (foot && v.foot) this.yaw = v.yaw; } this.saved = null; }   // 回到跟随：恢复之前拖好的角度
      this.snap = true;
      if (Me.mode === 'ride') { G.UI.toast(this.mode ? kb(tt('视角：副驾第一人称（拖动画面左右看；再按 V 回到跟随）', 'View: first person from the passenger seat (drag to look around; press V again for follow)'), tt('视角：副驾第一人称（拖动画面左右看；再点一次「视角」回到跟随）', 'View: first person from the passenger seat (drag to look around; tap “View” again for follow)')) : tt('视角：跟随（看着载你的这辆车）', 'View: follow (watching the van you are riding in)')); return; }
      G.UI.toast(this.mode ? (foot ? kb(tt('视角：第一人称（A / D 转身，拖动画面左右看；再按 V 回到跟随）', 'View: first person (A / D to turn, drag to look around; press V again for follow)'), tt('视角：第一人称（左右推摇杆转身，拖动画面左右看；再点一次「视角」回到跟随）', 'View: first person (push the stick sideways to turn, drag to look around; tap “View” again for follow)')) : kb(tt('视角：驾驶位第一人称（再按 V 回到跟随）', 'View: first person from the driver’s seat (press V again for follow)'), tt('视角：驾驶位第一人称（再点一次「视角」回到跟随）', 'View: first person from the driver’s seat (tap “View” again for follow)'))) : (foot ? tt('视角：跟随（拖动画面可以绕着人看）', 'View: follow (drag to look around)') : tt('视角：跟随（拖动画面可以绕着车看）', 'View: follow (drag to look around the van)')));
    },
    drag(dx, dy) {
      if (G.Camp && G.Camp.on) { G.Camp.pan(dx, dy); return; }   // 布置营地时：拖空地是平移
      if (this.inside) { this.look = clamp((this.look || 0) - dx * 0.004, -0.5, 0.5); this.lookP = clamp((this.lookP || 0) - dy * 0.003, -0.3, 0.3); return; }
      if (this.mode === 1) { if (Me.mode === 'drive') return; if (Me.mode === 'walk') Me.yaw += dx * 0.005; else this.look = clamp((this.look || 0) + dx * 0.005, -1.4, 1.4); this.lookP = clamp((this.lookP || 0) - dy * 0.004, -0.6, 0.5); return; }
      this.off += dx * 0.006; this.yaw += dx * 0.006; this.pitch = clamp(this.pitch + dy * 0.004, 0.16, 1.3);
    },
    zoom(k) { if (G.Camp && G.Camp.on) { G.Camp.zoom(k); return; } this.dist = clamp(this.dist * k, 6.5, 30); },
    reset() { this.off = 0; this.pitch = 0.6; this.dist = 12.5; },
    update(dt) {
      const C = G.Car, W = G.W; this.t += dt; this.shake = Math.max(0, this.shake - dt * 1.6);
      const driving = Me.mode === 'drive';
      let near = 0.3, fov, pos, tgt;
      if (this.inside && C.rs && C.rs.bodyM) {
        // 车厢里（#186）：站在厨台前、朝中门看，门洞、门顶的水电仪表盘和淋浴间都在画面里；拖动可以左右看一点
        const b = C.rs.bodyM, tall = G.R.canvas.clientWidth < G.R.canvas.clientHeight * 0.9, IN = (G.Sit && G.Sit.cam(tall)) || (tall ? G.VAN.INSIDE.tall : G.VAN.INSIDE), lk = this.look = clamp(this.look || 0, -0.5, 0.5), lp = this.lookP = clamp(this.lookP || 0, -0.3, 0.3);
        pos = M.tp(b, IN.pos[0], IN.pos[1], IN.pos[2]); const t0 = IN.tgt, dx = t0[0] - IN.pos[0], dz = t0[2] - IN.pos[2], cl = Math.cos(lk), sl = Math.sin(lk);
        tgt = M.tp(b, IN.pos[0] + dx * cl + dz * sl, t0[1] + lp * 2, IN.pos[2] - dx * sl + dz * cl); fov = IN.fov; near = 0.05;
        this.pos = pos.slice(); this.target = tgt.slice(); this.focus = [C.x, C.rootY, C.z];
      } else if (this.mode === 1 && driving && C.rs && C.rs.bodyM) {
        const b = C.rs.bodyM, kick = clamp(C.aLong, -9, 9) * 0.012; this.ck = damp(this.ck || 0, kick, 7, dt);
        pos = M.tp(b, 0.3, 2.02 - this.ck * 0.4, 0.22 - this.ck); tgt = M.tp(b, 0.36 + C.steer * 2.2, 1.12 + this.ck * 1.5, 9); fov = 1.02 + Math.abs(C.v) * 0.005 + (C.boost || 0) * 0.12; near = 0.05;
        this.pos = pos; this.target = tgt; this.focus = [C.x, C.rootY, C.z];
      } else if (this.mode === 1 && Me.mode === 'ride' && G.Ride.on && G.Ride.on.bodyM) {
        // 副驾第一人称（#178）：镜像驾驶位机位，没有方向盘项；拖动左右看
        const b = G.Ride.on.bodyM, lk = this.look || 0, lp = this.lookP || 0;
        pos = M.tp(b, -0.3, 2.02, 0.22); tgt = M.tp(b, -0.3 + Math.sin(lk) * 9, 1.12 + lp * 9, 0.22 + Math.cos(lk) * 9); fov = 1.02; near = 0.05;
        this.pos = pos; this.target = tgt; this.focus = [Me.x, Me.y, Me.z];
      } else if (this.mode === 1 && !driving) {
        // 人物第一人称：眼睛在后脑勺稍后一点，朝脸的方向看；坐着时拖动只转头，起身后回正
        if (Me.mode !== 'sit') this.look = damp(this.look || 0, 0, 3, dt);
        const yaw = Me.yaw + (this.look || 0), lift = Me.mode === 'sit' && Me.sitAt ? (Me.sitAt.h || 0.3) : 0, ey = Me.y + 1.2 + lift + (Me.j || 0) - (Me.land > 0 ? Math.sin(Me.land / 0.16 * Math.PI) * 0.05 : 0), sn = Math.sin(yaw), cs = Math.cos(yaw);
        this.yaw = yaw; const lp = this.lookP || 0;
        pos = [Me.x - sn * 0.42, ey, Me.z - cs * 0.42]; tgt = [Me.x + sn * 9, ey - 0.9 + lp * 9, Me.z + cs * 9];
        fov = 1.08 + Me.sp * 0.01 + (Me.running || 0) * 0.06; near = 0.05;
        this.pos = pos.slice(); this.target = tgt.slice(); this.focus = [Me.x, Me.y + 1.0, Me.z];
      } else {
        const iso = this.mode === 2, riding = Me.mode === 'ride' && !!G.Ride.on;
        if (riding && !iso) this.yaw += G.angDiff(this.yaw, G.Ride.on.yaw + this.off) * (this.snap ? 1 : 1 - Math.exp(-2.8 * dt));   // 搭车时镜头跟在那辆车后面
        if (driving) { const want = iso ? 0.8 + this.off : C.yaw + this.off; this.yaw += G.angDiff(this.yaw, want) * (this.snap ? 1 : 1 - Math.exp(-(iso ? 6 : 2.8) * dt)); }
        if (Me.mode === 'deer' && !iso) this.yaw += G.angDiff(this.yaw, Me.yaw + this.off) * (this.snap ? 1 : 1 - Math.exp(-3 * dt));   // 骑驯鹿：镜头跟在后面
        const sn = Math.sin(this.yaw), cs = Math.cos(this.yaw);
        const la = iso ? 0 : 1.0 + Math.max(0, C.v) * 0.16; const P = driving ? [C.x + Math.sin(C.yaw) * la, C.rootY + 1.5, C.z + Math.cos(C.yaw) * la] : [Me.x, Me.y + 1.0, Me.z];
        const pitch = iso ? Math.max(this.pitch, 0.78) : this.pitch;
        const asp = G.R.canvas.clientWidth / Math.max(1, G.R.canvas.clientHeight), ak = G.clamp(1.2 / asp, 1, 1.8);
        this.pull = damp(this.pull || 0, driving ? clamp(C.aLong, -10, 9) * 0.32 : clamp(Me.acc || 0, -12, 10) * 0.12 + Me.sp * 0.22, 4, dt);
        const dist = (iso ? this.dist * 2.2 : driving ? this.dist + Math.abs(C.v) * 0.1 + this.pull : this.dist * (riding ? 0.9 : 0.6) + this.pull) * ak;
        fov = iso ? 0.5 : 0.9 + (driving ? Math.abs(C.v) * 0.011 + (C.boost || 0) * 0.14 : Me.sp * 0.012 + (Me.running || 0) * 0.08);
        const want = [P[0] - sn * Math.cos(pitch) * dist, P[1] + Math.sin(pitch) * dist, P[2] - cs * Math.cos(pitch) * dist];
        const k = this.snap ? 1 : 1 - Math.exp(-(driving ? 6 : 9) * dt);
        this.target = [lerp(this.target[0], P[0], k), lerp(this.target[1], P[1], k), lerp(this.target[2], P[2], k)];
        this.pos = [lerp(this.pos[0], want[0], k), lerp(this.pos[1], want[1], k), lerp(this.pos[2], want[2], k)];
        const gy = W.h(this.pos[0], this.pos[2]) + 1.2; if (this.pos[1] < gy) this.pos[1] = gy;
        if (!driving && G.Gar) G.Gar.camClamp(this.pos);   // #191：在修车厂车间里，镜头不出墙
        pos = this.pos.slice(); tgt = this.target.slice(); this.focus = P;
      }
      this.snap = false;
      if (this.shake > 0) { const a = this.shake * 0.25; if (this.mode === 1) { tgt[0] += Math.sin(this.t * 61) * a * 2; tgt[1] += Math.cos(this.t * 53) * a * 2; } else { pos[0] += Math.sin(this.t * 61) * a; pos[1] += Math.cos(this.t * 53) * a; } }
      if (!driving && Me.sp > 4.5 && this.mode !== 2) { const b = Math.abs(Math.sin(Me.walkT)) * (Me.sp - 4.5) * 0.03; pos[1] += b; tgt[1] += b * 0.6; }
      if (driving && C.surf === 'gravel' && Math.abs(C.v) > 3) { const r = Math.abs(C.v) * 0.0011; pos[1] += Math.sin(this.t * 47) * r; tgt[1] += Math.sin(this.t * 43) * r * 0.5; }   // #204 碎石路：镜头细抖
      if (driving && Math.abs(C.v) > 9) { const r = (Math.abs(C.v) - 9) * 0.0016 * (C.surf === 'road' ? 0.5 : 1.3) + (C.boost || 0) * 0.006; pos[1] += Math.sin(this.t * 37) * r; pos[0] += Math.cos(this.t * 29) * r * 0.6; }
      this.fov = damp(this.fov, fov, 6, dt);
      return { pos, target: tgt, fov: this.fov, near, focus: this.focus, shadowExt: this.mode === 2 ? 70 : 46 };
    }
  };

  /* ---------- 拍卡片的机位（#167 第 1 点）----------
     主体是车：机位放在车背离陪衬物（火塘、镜湖、补给站……）的一侧，陪衬物当背景；逐个候选做遮挡检测，取第一个通过的。
     检测：机位不在自己车里、不在建筑或来访车里；视线不被地形、建筑、来访车挡住；陪衬物不被自己的车挡住。
     人离车 30 m 以外才退回以人为中心。裁切框的水平半角固定 0.5 rad，竖屏也能装下整台车。 */
  G.photoAnchors = function () { const W = G.W; return [
    { id: 'camp', x: W.FIRE.x, z: W.FIRE.z, r: 32 }, { id: 'lake', x: W.LAKE.x, z: W.LAKE.z, r: 60 }, { id: 'town', x: W.SHOP.x, z: W.SHOP.z, r: 40 },
    { id: 'mill', x: W.WINDMILL.x, z: W.WINDMILL.z, r: 45 }, { id: 'hill', x: W.HILL.x, z: W.HILL.z, r: 30 }, { id: 'woods', x: W.WOODS.x, z: W.WOODS.z, r: 30 },
    { id: 'pass', x: W.MROAD[W.MROAD.length - 1][0], z: W.MROAD[W.MROAD.length - 1][1], r: 26 }, { id: 'dunes', x: W.DUNE.x, z: W.DUNE.z, r: 28 }]; };
  // 照片里车露出来多少：车身 8 个角 + 车心，从机位连过去不被地形、房子、树挡住的比例（#208 冒烟用）
  G.photoVis = function (cam) {
    const C = G.Car, H = G.MD.vans[G.S.variant].H, fx = Math.sin(C.yaw), fz = Math.cos(C.yaw), rx = Math.cos(C.yaw), rz = -Math.sin(C.yaw), pts = [[C.x, C.rootY + H / 2, C.z]];
    for (const a of [2.6, -2.6]) for (const b of [0.95, -0.95]) for (const y of [0.4, H - 0.15]) pts.push([C.x + fx * a + rx * b, C.rootY + y, C.z + fz * a + rz * b]);
    return pts.filter(q => G.photoClear(cam.pos, q, false)).length / pts.length;
  };
  G.photoCam = function () {
    const C = G.Car, Me = G.Me, W = G.W, S = G.S, cv = G.R.canvas, driving = Me.mode === 'drive';
    const fov = 2 * Math.atan(Math.tan(0.5) / Math.min(1.31, cv.width / Math.max(1, cv.height)));
    const hint = G.snapHint; G.snapHint = null;
    const H = G.MD.vans[S.variant].H, guests = G.Guests.list.filter(e => e.st !== 'empty');
    const inBox = (x, z, cx, cz, yaw, hw, hd) => { const dx = x - cx, dz = z - cz, c = Math.cos(yaw), s = Math.sin(yaw); return Math.abs(dx * c - dz * s) <= hw && Math.abs(dx * s + dz * c) <= hd; };
    const ground = (x, z) => Math.max(W.h(x, z), W.WATER + 0.3);
    const camAt = (cx, cz, a, r, hc) => { const x = cx + Math.sin(a) * r, z = cz + Math.cos(a) * r; return [x, ground(x, z) + hc, z]; };
    // #208：树也会挡镜头（云岭的松树把明信片挡了大半）：树干一根细柱，树冠一段圆柱
    const trees = (W.TREES || []).filter(t => Math.hypot(t.x - C.x, t.z - C.z) < 60 || Math.hypot(t.x - Me.x, t.z - Me.z) < 60);
    // q：目标点。目标本身就在树下时不算那棵
    const treeHit = (x, y, z, q) => trees.some(t => { if (y > t.y + t.h || y < t.y) return false; if (q && Math.hypot(q[0] - t.x, q[2] - t.z) < t.r + 0.6) return false; const d = Math.hypot(x - t.x, z - t.z); return d < (y > t.y + 0.9 ? t.r * 0.95 : 0.35); });
    const okPos = (p) => { if (inBox(p[0], p[2], C.x, C.z, C.yaw, 1.65, 3.4)) return false; const q = W.push(p[0], p[2], 0.8); if (q[0] || q[1]) return false; if (treeHit(p[0], p[1], p[2])) return false; return !guests.some(e => inBox(p[0], p[2], e.x, e.z, e.yaw, 1.65, 3.4)); };
    const clear = (p, q, own) => {
      const skip = W.boxes.filter(b => inBox(q[0], q[2], b.x, b.z, b.rot, b.hw, b.hd));   // 目标本身是建筑时，别让它挡自己
      const n = Math.max(12, Math.ceil(Math.hypot(q[0] - p[0], q[2] - p[2]) / 0.9)); for (let i = 1; i <= n; i++) { const t = i / n * 0.9, x = p[0] + (q[0] - p[0]) * t, y = p[1] + (q[1] - p[1]) * t, z = p[2] + (q[2] - p[2]) * t;
        if (y < W.h(x, z) + 0.25) return false;
        if (y < 5 && W.boxes.some(b => skip.indexOf(b) < 0 && inBox(x, z, b.x, b.z, b.rot, b.hw, b.hd))) return false;
        if (y < 3.1 && guests.some(e => inBox(x, z, e.x, e.z, e.yaw, 1.05, 2.8))) return false;
        if (treeHit(x, y, z, q)) return false;
        if (own && y < C.rootY + H + 0.1 && inBox(x, z, C.x, C.z, C.yaw, 1.2, 2.95)) return false; }
      return true; };
    G.photoClear = clear;   // 给 G.photoVis 用（同一套遮挡判断）
    const mk = (pos, target, tier, F) => (G.lastPhotoCam = { pos, target, fov, near: 0.3, focus: [F.x, F.rootY, F.z], shadowExt: 46, tier });
    const duo = G.snapDuo; G.snapDuo = null;
    if (duo) {   // 一起做完的合影（#174）：两人中点为目标，机位在连线的垂直方向
      const mx = (duo.ax + duo.bx) / 2, mz = (duo.az + duo.bz) / 2, my = ground(mx, mz), base = Math.atan2(duo.bx - duo.ax, duo.bz - duo.az) + Math.PI / 2, tgt = [mx, my + 0.9, mz], F = { x: mx, z: mz, rootY: my };
      for (const [r, hc] of [[15, 4.6], [12, 3.6], [7, 1.8]]) for (const s of [0, Math.PI, 0.5, -0.5, Math.PI + 0.5, Math.PI - 0.5]) { const pos = camAt(mx, mz, base + s, r, hc); if (okPos(pos) && clear(pos, tgt, true)) return mk(pos, tgt, 'duo', F); }
    }
    if (!driving && Math.hypot(Me.x - C.x, Me.z - C.z) > 30) {   // 人像退路
      const F = { x: Me.x, z: Me.z, rootY: Me.y - 0.4 }, tgt = [Me.x, Me.y + 0.9, Me.z];
      for (const [r, hc] of [[17, 5], [12, 3.6], [6.5, 2.2]]) for (const th of [0.75, -0.75, 2.4, -2.4, Math.PI]) { const pos = camAt(Me.x, Me.z, Me.yaw + th, r, hc); if (okPos(pos) && clear(pos, tgt, false)) return mk(pos, tgt, 'portrait', F); }
      return mk([Me.x + 0.5, Me.y + 14, Me.z + 0.5], [Me.x, Me.y, Me.z], 'top', F);
    }
    const V = { x: C.x, z: C.z, yaw: C.yaw, rootY: C.rootY }, all = G.photoAnchors();
    let O = hint && all.find(a => a.id === hint) || null;
    if (!O) { let best = 1; for (const a of all) { const k = Math.hypot(V.x - a.x, V.z - a.z) / a.r; if (k <= best) { best = k; O = a; } } }
    const fx = Math.sin(V.yaw), fz = Math.cos(V.yaw), rx = Math.cos(V.yaw), rz = -Math.sin(V.yaw);
    const corners = [[2.8, 1.05], [2.8, -1.05], [-2.8, 1.05], [-2.8, -1.05]].map(([f, r]) => [V.x + fx * f + rx * r, V.z + fz * f + rz * r]);
    const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
    // v0.10 打磨（#218）：机位先找和车差不多高的（上下差 2.6 m 以内）。机位站在陡坡上往下拍，脚下那面坡会糊住画面下方三分之一（云岭垭口的明信片）；实在没有再放开
    const tgt = [V.x, V.rootY + 1.3, V.z];
    /* 先拍远景（用户 2026-12-25：近看建模有瑕疵）：退到 18–30 m、高 6–9 m，车落在画面下半，山谷和天空占大头；
       车要露出八成以上，机位不比车高出 14 m。找不到这样的位置才用下面的近景。 */
    if (O) O.y = O.id === 'lake' ? W.WATER : W.h(O.x, O.z);
    // 镜头前 14 m 里：地面至少低 2.8 m（地形网格比高度函数粗，要留余量），也没有树冠杵在画面里
    const open = (pos, aim) => {
      if (Math.abs(pos[0]) > W.LIMIT - 4 || Math.abs(pos[2]) > W.LIMIT - 4 || (W.peaks || []).some(k => inBox(pos[0], pos[2], k.x, k.z, k.yaw, k.hw + 4, k.hd + 4))) return false;
      for (const b of [-0.5, -0.25, 0, 0.25, 0.5]) for (let t = 1; t <= 14; t += 1) if (pos[1] - W.h(pos[0] + Math.sin(aim + b) * t, pos[2] + Math.cos(aim + b) * t) < (t < 11 ? 2.8 : 2)) return false;
      return !trees.some(t => { const dx = t.x - pos[0], dz = t.z - pos[2], d = Math.hypot(dx, dz); return d < 12 && Math.abs(wrap(Math.atan2(dx, dz) - aim)) < 0.52 + Math.atan2(t.r, d) && t.y + t.h > pos[1] - d * 0.75; });
    };
    const wide = (a, r, hc, tier) => {
      const pos = camAt(V.x, V.z, a, r, hc), up = pos[1] - V.rootY; if (up < 3 || up > 14 || !okPos(pos)) return null;
      const bc = Math.atan2(V.x - pos[0], V.z - pos[2]); let lo = 0, hi = 0;
      for (const p of corners.concat(tier === 'anchor' ? [[O.x, O.z]] : [])) { const b = wrap(Math.atan2(p[0] - pos[0], p[1] - pos[2]) - bc); lo = Math.min(lo, b); hi = Math.max(hi, b); }
      const aim = bc + (lo + hi) / 2; if (hi - lo > 0.86 || !open(pos, aim) || !clear(pos, tgt, false) || (tier === 'anchor' && !clear(pos, [O.x, O.y + 0.6, O.z], true)) || G.photoVis({ pos }) < 0.8) return null;
      return Object.assign(mk(pos, [pos[0] + Math.sin(aim) * r, V.rootY + 3, pos[2] + Math.cos(aim) * r], tier, V), { wide: true, shadowExt: 60 });
    };
    for (const hc of [6.5, 9]) for (const r of [26, 22, 30, 18]) {
      if (O) { const phi = Math.atan2(V.x - O.x, V.z - O.z); for (const dl of [0.35, 0.6, 0.15, 0.95]) for (const s of [1, -1]) { const c = wide(phi + s * dl, r, hc, 'anchor'); if (c) return c; } }
      else for (const th of [-0.75, 0.75, -2.4, 2.4, -1.57, 1.57]) { const c = wide(V.yaw + th, r, hc, 'van'); if (c) return c; }
    }
    if (O) for (const hc of [6.5, 9]) for (const r of [26, 22, 18]) for (const th of [-0.75, 0.75, -2.4, 2.4, -1.57, 1.57]) { const c = wide(V.yaw + th, r, hc, 'van'); if (c) return c; }
    for (const lv of [2.6, 1e9]) {
    const lvl = (pos) => Math.abs(pos[1] - V.rootY - 2.2) < lv;
    if (O) {
      O.y = O.id === 'lake' ? W.WATER : W.h(O.x, O.z);
      const d = Math.hypot(V.x - O.x, V.z - O.z), phi = Math.atan2(V.x - O.x, V.z - O.z);
      const s0 = Math.cos(phi + 0.6 - V.yaw) >= Math.cos(phi - 0.6 - V.yaw) ? 1 : -1;
      for (const dl of (d < 12 ? [1.25, 0.95, 1.57, 0.6] : [0.6, 0.95, 0.35, 1.25])) for (const s of [s0, -s0]) for (const r of [8, 9.5, 11, 13, 15]) {
        const pos = camAt(V.x, V.z, phi + s * dl, r, 2.2), bc = Math.atan2(V.x - pos[0], V.z - pos[2]);
        let lo = 0, hi = 0; for (const p of corners.concat([[O.x, O.z]])) { const b = wrap(Math.atan2(p[0] - pos[0], p[1] - pos[2]) - bc); lo = Math.min(lo, b); hi = Math.max(hi, b); }
        if (hi - lo > 0.88) continue;
        const aim = bc + (lo + hi) / 2, dist = Math.hypot(V.x - pos[0], V.z - pos[2]), tgt = [pos[0] + Math.sin(aim) * dist, V.rootY + 1.3, pos[2] + Math.cos(aim) * dist];
        if (lvl(pos) && okPos(pos) && clear(pos, tgt, false) && clear(pos, [O.x, O.y + 0.6, O.z], true)) return mk(pos, tgt, 'anchor', V);
      }
    }
    for (const th of [-0.75, 0.75, -2.4, 2.4, -1.57, 1.57, -0.5, 0.5, -2.65, 2.65]) { const pos = camAt(V.x, V.z, V.yaw + th, 9.5, 2.2); if (lvl(pos) && okPos(pos) && clear(pos, tgt, false)) return mk(pos, tgt, 'van', V); }
    }
    for (let k = 0; k < 8; k++) { const pos = camAt(V.x, V.z, V.yaw - 0.75 + k * Math.PI / 4, 7, 9); if (okPos(pos)) return mk(pos, tgt, 'high', V); }
    return mk([V.x + 0.5, V.rootY + 14, V.z + 0.5], [V.x, V.rootY + 1, V.z], 'top', V);
  };

  /* ---------- 鸟 ---------- */
  G.Birds = {
    list: [], init() { for (let i = 0; i < 7; i++) this.list.push({ a: rnd() * 6.28, r: 26 + rnd() * 30, h: 14 + rnd() * 8, sp: 0.16 + rnd() * 0.1, cx: -10 + rnd() * 30, cz: rnd() * 30, scare: 0, ph: rnd() * 6 }); },
    scare(x, z) { for (const b of this.list) { const bx = b.cx + Math.cos(b.a) * b.r, bz = b.cz + Math.sin(b.a) * b.r; if (Math.hypot(bx - x, bz - z) < 70) b.scare = 3; } },
    draw(dt, env) {
      const R = G.R, D = G.W.dyn, t = G.Car.t;
      for (const b of this.list) {
        b.scare = Math.max(0, b.scare - dt); b.a += dt * b.sp * (1 + b.scare * 1.5);
        const x = b.cx + Math.cos(b.a) * b.r, z = b.cz + Math.sin(b.a) * b.r, y = b.h + Math.sin(t * 0.5 + b.ph) * 1.5 + b.scare * 2;
        const yaw = Math.atan2(-Math.sin(b.a), Math.cos(b.a)), base = M.chain(M.trans(x, y, z), M.rotY(yaw));
        const flap = Math.sin(t * (8 + b.scare * 6) + b.ph) * 0.7;
        R.draw(D.birdBody, base, { shadow: false, fog: 0.4 }); R.draw(D.birdWing, M.chain(base, M.rotZ(flap)), { shadow: false, fog: 0.4 }); R.draw(D.birdWing, M.chain(base, M.rotY(Math.PI), M.rotZ(flap)), { shadow: false, fog: 0.4 });
      }
    }
  };
})();
