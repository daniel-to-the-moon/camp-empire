/* Vanilo · NPC 不站桩（#200，用户 2026-12-07：「NPC 不要一直站在营地房车边上；他们各自有自己忙碌的事情。」）
   营地露营者：停好车以后按时段和性格挑一串事去做（支椅子喝咖啡、打水、散步、钓鱼、抱柴添火、晾衣服、擦车查胎压、坐火塘边、夜里回车），
   做完一件换下一件，到点前走回自己车边再开走。玩家不靠近也照常进行；招手时停下回一句，说完接着做。
   老秦（修车厂）：营业时间里循环「柜台 → 工具墙取扳手 → 举升机旁检查 → 工具墙归位」，交谈在手上这一下做完后才回应。
   路线：营地里只走主路两侧的路肩（x = ±3.3）、火塘外圈；出营地走公路路肩（W.route 的步行版）。不穿车、不穿围栏、不穿火塘。
   随机数：每位露营者用自己的种子（车位、名字、车漆、停留时长），不动 G.random，来访车的到达 / 离开序列和以前一样。
   不改：开车观光、搭车拼车、停车计时与结算（停车费按 g.stay 算，人晚回来几秒也不变）、救援与加油。
   给 #154 吉他：G.Routines.isIdle(e)、G.Routines.summon(e, spot) / dismiss(e)、G.Routines.FIRE_SEATS()。 */
'use strict';
(function () {
  const M = G.M, clamp = G.clamp;
  const WALK = 1.9, STROLL = 1.35, FAST = 6, SH = 3.3, ZMIN = -26, ZMAX = 17, RING = 4.2, HOME_R = 5, FAR = 60;
  const vanPt = (v, lx, lz) => { const s = Math.sin(v.yaw), c = Math.cos(v.yaw); return [v.x + c * lx + s * lz, v.z - s * lx + c * lz]; };
  const hash = (str) => { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const P = () => G.Me.mode === 'drive' ? G.Car : G.Me;
  // 所有车（来访车 + 你的车）的车身圆。G.dynCircles 在 Guests.update 里边算边加，排在后面的车这一帧还不在里面，所以这里自己算
  const VC = [];
  function vanCircles() { VC.length = 0; for (const o of G.Guests.list) { if (o.st === 'empty') continue; const s = Math.sin(o.yaw), c = Math.cos(o.yaw); for (const k of [-1.7, 0, 1.7]) VC.push({ x: o.x + s * k, z: o.z + c * k, r: 1.15 }); }
    const C = G.Car, s = Math.sin(C.yaw), c = Math.cos(C.yaw); for (const k of [-1.75, 0, 1.75]) VC.push({ x: C.x + s * k, z: C.z + c * k, r: 1.05 }); return VC; }
  const secOf = (min) => min / 60 * G.GAME_HOUR;   // 游戏分钟 → 现实秒
  const MOVING = { arriving: 1, leaving: 1, touring: 1, returning: 1 }, OVL = [];
  const part = () => { const h = G.S.clock; return h >= 20 || h < 5 ? 'night' : h < 10 ? 'am' : h < 17 ? 'day' : 'dusk'; };

  /* ---------- 营地步行网：路肩 + 火塘外圈 ---------- */
  const F = () => G.W.FIRE;
  const ringPt = (k) => { const a = ((k % 12) + 12) % 12 / 12 * Math.PI * 2; return [F().x + Math.sin(a) * RING, F().z + Math.cos(a) * RING]; };
  const nearRing = (x, z) => { let b = 0, bd = 1e9; for (let k = 0; k < 12; k++) { const p = ringPt(k), d = Math.hypot(p[0] - x, p[1] - z); if (d < bd) { bd = d; b = k; } } return b; };
  const ringWalk = (k0, k1, out) => { let d = ((k1 - k0) % 12 + 12) % 12; const st = d <= 6 ? 1 : -1; if (st < 0) d = 12 - d; for (let i = 0; i <= d; i++) out.push(ringPt(k0 + st * i)); };
  const inPlaza = (x, z) => z > 18.5 && Math.abs(x) < 13;
  const EXIT = (s) => s > 0 ? 5 : 7;   // 火塘外圈南边、离两侧路肩最近的两个点
  function campPath(ax, az, bx, bz) {
    const out = [];
    if (Math.hypot(bx - ax, bz - az) < 2.5) return [[bx, bz]];
    const pa = inPlaza(ax, az), pb = inPlaza(bx, bz);
    if (pa && pb) { ringWalk(nearRing(ax, az), nearRing(bx, bz), out); out.push([bx, bz]); return out; }
    const s = ax < 0 ? -1 : 1; let z0;
    if (pa) { ringWalk(nearRing(ax, az), EXIT(s), out); z0 = ZMAX; out.push([s * SH, z0]); }
    else { z0 = clamp(az, ZMIN, ZMAX); if (Math.abs(ax - s * SH) > 0.4 || Math.abs(az - z0) > 0.4) out.push([s * SH, z0]); }
    const sb = pb ? s : (bx < 0 ? -1 : 1), z1 = pb ? ZMAX : clamp(bz, ZMIN, ZMAX);
    out.push([s * SH, z1]); if (sb !== s) out.push([sb * SH, z1]);   // 沿自己这侧路肩走到对面的高度再横穿
    if (pb) ringWalk(EXIT(sb), nearRing(bx, bz), out);
    out.push([bx, bz]);
    return out.filter((p, i) => i === 0 || Math.hypot(p[0] - out[i - 1][0], p[1] - out[i - 1][1]) > 0.05);
  }
  // 去镜湖：营地西侧路肩 → 南口 (−3.3, −26) → 公路路肩（W.route 偏到路边 3.3 m，偏不出去的点退回路中线）→ 岸边。算一次存下
  let LAKE = null;
  function lake() {
    if (LAKE) return LAKE.ok ? LAKE : null;
    const W = G.W, at = G.SIGHTS.lake.at(), r = W.route(0, ZMIN, at.x, at.z); LAKE = { ok: false };
    if (!r || r.length < 4) return null;
    const off = (k) => r.map((p, i) => { const a = r[Math.max(0, i - 1)], b = r[Math.min(r.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, x = p[0] - dz / l * SH * k, z = p[1] + dx / l * SH * k, q = W.push(x, z, 0.4);
      return W.surface0(x, z).type !== 'water' && Math.hypot(q[0], q[1]) < 0.05 ? [x, z] : [p[0], p[1]]; });
    const A = off(1), B = off(-1), way = Math.hypot(A[1][0] + SH, A[1][1] - ZMIN) < Math.hypot(B[1][0] + SH, B[1][1] - ZMIN) ? A : B;
    way[0] = [-SH, ZMIN];
    const E = r[r.length - 1], dry = (x, z) => W.WATER - W.h(x, z) < -0.05;
    // 岸边钓位：从路尽头往四周找第一处水，退回岸上 1 m；直线上全是干地、旁边没有障碍；彼此隔开 3.5 m，最多 3 个
    const cand = [];
    for (let k = 0; k < 36; k++) { const a = k / 36 * Math.PI * 2, sx = Math.sin(a), sz = Math.cos(a);
      for (let d = 2; d < 34; d += 0.5) { const x = E[0] + sx * d, z = E[1] + sz * d; if (dry(x, z)) continue; const lx = x - sx * 1.1, lz = z - sz * 1.1, q = W.push(lx, lz, 0.45);
        if (d > 3 && dry(lx, lz) && Math.hypot(q[0], q[1]) < 0.05) cand.push({ x: lx, z: lz, yaw: a, d, wx: x + sx * 2.2, wz: z + sz * 2.2 }); break; } }
    cand.sort((a, b) => a.d - b.d); const spots = [];
    for (const c of cand) if (spots.every(s => Math.hypot(s.x - c.x, s.z - c.z) > 3.5)) { spots.push(c); if (spots.length >= 3) break; }
    let len = 0; for (let i = 1; i < way.length; i++) len += Math.hypot(way[i][0] - way[i - 1][0], way[i][1] - way[i - 1][1]);
    LAKE = { ok: spots.length > 0, way, end: [E[0], E[1]], spots, len };
    return LAKE.ok ? LAKE : null;
  }
  // 从当前位置到目标的整条路
  function pathTo(r, x0, z0, to) {
    const L = lake(); let pts = [], cx = x0, cz = z0;
    // 在营地外（湖边，或者去湖边 / 回来的半路上）：沿来路的路肩走回营地南口，不抄近道穿围栏、穿水
    if (L && !to.lake && (r.lake || !G.W.inCamp(x0, z0))) { let bi = 0, bd = 1e9; L.way.forEach((p, i) => { const d = Math.hypot(p[0] - x0, p[1] - z0); if (d < bd) { bd = d; bi = i; } });
      if (r.lake || Math.hypot(L.end[0] - x0, L.end[1] - z0) < bd) { pts.push(L.end); bi = L.way.length - 1; }
      pts = pts.concat(L.way.slice(0, bi + 1).reverse()); cx = -SH; cz = ZMIN; }
    if (to.lake) { if (r.lake) return [[to.x, to.z]]; pts = pts.concat(campPath(cx, cz, -SH, ZMIN), L.way.slice(1), [L.end, [to.x, to.z]]); return pts; }
    if (to.path) return pts.concat(campPath(cx, cz, to.path[0][0], to.path[0][1]), to.path.slice(1));
    return pts.concat(campPath(cx, cz, to.x, to.z));
  }
  const pathLen = (x0, z0, pts) => { let s = 0, x = x0, z = z0; for (const p of pts) { s += Math.hypot(p[0] - x, p[1] - z); x = p[0]; z = p[1]; } return s; };

  /* ---------- 地点 ---------- */
  const SPOT = {
    hook: () => ({ x: G.W.HOOK.x - 0.8, z: G.W.HOOK.z - 0.75, yaw: Math.atan2(0.8, 0.75) }),
    wood: () => (G.Camp && G.Camp.woodSpot()) || { x: -6.2, z: 25.6, yaw: Math.atan2(-1.3, 1.4) },   // 柴堆挪了就跟着换地方
    feed: () => ({ x: F().x + 1.7, z: F().z - 1.6, yaw: Math.atan2(-1.7, 1.6) }),
    seats: () => [{ id: 'east', x: F().x + 2.75, z: F().z + 0.6, yaw: -Math.PI / 2, h: 0.27 }, { id: 'north', x: F().x, z: F().z + 2.95, yaw: Math.PI, h: 0.27 }],
    gate: (s) => ({ x: s * SH, z: ZMIN - 1, yaw: Math.PI })
  };
  const charPos = (e) => G.Guests.charPos(e);
  const claims = new Map();   // 地点 → 谁在用（水电桩、火塘座位、钓位）
  const claim = (id, e) => { const o = claims.get(id); if (o && o !== e && o.rt && o.st === 'parked') return false; claims.set(id, e); return true; };
  const free = (id, e) => { const o = claims.get(id); return !o || o === e || !o.rt || o.st !== 'parked'; };
  // v0.12.2：火塘座位三处共用（日常、听吉他、技能卡火边）：别人正坐着或正走过去的，0.8 m 内都算有人
  G.fireSeatTaken = (x, z, me) => G.Guests.list.some(o => { if (o === me || o.st !== 'parked') return false; const near = (p) => !!p && Math.hypot(p.x - x, p.z - z) < 0.8;
    if (o.act) return (!!o.act.listen || o.act.kind === 'fire') && o.act.ph !== 'home' && near(o.act.gm);
    return !!o.rt && o.rt.g === o.g && o.rt.q.slice(o.rt.i).some(s => s.k === 'do' && s.what === 'fire' && near(s)); });
  const seatFree = (s, e) => free('seat-' + s.id, e) && !G.fireSeatTaken(s.x, s.z, e);
  const unclaim = (e) => { for (const [k, v] of claims) if (v === e) claims.delete(k); };

  // 每件事：在哪、待多久、什么姿势；van：在自家车边（不能连着两件）；idle：「空闲类」，吉他响时可以过来听
  const KIND = {
    chair: { van: 1, idle: 1, w: { am: 2, day: 1.3, dusk: 1, night: 0.2 }, dur: [14, 24] },
    wash: { van: 1, w: { am: 2, day: 1, dusk: 0.3, night: 0 }, dur: [9, 14] },
    laundry: { van: 1, once: 1, w: { am: 0.8, day: 1.5, dusk: 0, night: 0 }, dur: [7, 10] },
    water: { w: { am: 3, day: 1, dusk: 0.6, night: 0 }, dur: [5, 7] },
    stroll: { idle: 1, w: { am: 1, day: 2, dusk: 1, night: 0.2 } },
    fish: { w: { am: 0.8, day: 2.5, dusk: 1, night: 0 }, dur: [25, 45] },
    wood: { w: { am: 0.4, day: 0.5, dusk: 2.5, night: 1 } },
    fire: { idle: 1, w: { am: 0.2, day: 0.4, dusk: 3, night: 2 }, dur: [16, 28] },
    inside: { van: 1, w: { am: 0, day: 0, dusk: 0, night: 3 } }
  };
  const LIKES = { coffee: { chair: 2 }, sunrise: { water: 1.5, stroll: 1.3 }, stars: { fire: 1.6 }, fixer: { wash: 2.2 }, carfan: { stroll: 1.5, wash: 1.3 } };
  const NAME = { chair: ['支椅子喝咖啡', 'coffee in a camp chair'], book: ['坐着看书', 'reading in a camp chair'], wash: ['擦车、查胎压', 'washing the van, checking tyres'], laundry: ['晾衣服', 'hanging out laundry'], water: ['打水', 'fetching water'], stroll: ['散步', 'a stroll'],
    fish: ['镜湖边钓鱼', 'fishing at Mirror Lake'], wood: ['抱柴添火', 'carrying wood to the fire'], fire: ['坐在火塘边', 'sitting by the fire'], inside: ['回车里歇着', 'resting inside the van'], home: ['回到车边', 'back at the van'], listen: ['听人弹琴', 'listening'] };

  function build(e, r, k) {
    const W = G.W, rr = r.rng, dur = (d) => d[0] + (d[1] - d[0]) * rr(), awn = !!(e.g.up && e.g.up.awning), q = [];
    if (k === 'chair') {
      const book = G.S.clock > 13 && rr() < 0.5, at = awn ? vanPt(e, -2.35, -0.65 - 0.78) : vanPt(e, -2.7, -0.4);
      q.push({ k: 'go', to: { x: at[0], z: at[1] } }, { k: 'do', what: book ? 'book' : 'chair', pose: 'sit', h: awn ? 0.34 : 0.36, x: at[0], z: at[1], yaw: awn ? e.yaw : e.yaw - Math.PI / 2, dur: dur(KIND.chair.dur), chair: !awn, hold: book ? 'book' : 'cup' });
    } else if (k === 'wash') {
      const at = vanPt(e, -2.05, rr() < 0.5 ? 1.95 : -1.9);
      q.push({ k: 'go', to: { x: at[0], z: at[1] } }, { k: 'do', what: 'wash', pose: 'crouch', x: at[0], z: at[1], yaw: e.yaw + Math.PI / 2, dur: dur(KIND.wash.dur), hold: 'rag' });
    } else if (k === 'laundry') {
      const at = vanPt(e, -2.2, -3.4); r.lineUp = 0;
      q.push({ k: 'go', to: { x: at[0], z: at[1] } }, { k: 'do', what: 'laundry', pose: 'reach', x: at[0], z: at[1], yaw: e.yaw + Math.PI / 2 + 0.6, dur: dur(KIND.laundry.dur), line: 1 });
    } else if (k === 'water') {
      const h = SPOT.hook(), back = vanPt(e, -1.85, -0.2);
      q.push({ k: 'go', to: { x: h.x, z: h.z }, claim: 'hook' }, { k: 'do', what: 'water', pose: 'fill', x: h.x, z: h.z, yaw: h.yaw, dur: dur(KIND.water.dur), hold: 'bucket', polite: 1, unclaim: 'hook' },
        { k: 'go', to: { x: back[0], z: back[1] }, carry: 'bucket' }, { k: 'do', what: 'pour', pose: 'crouch', x: back[0], z: back[1], yaw: e.yaw + Math.PI / 2, dur: 3, hold: 'bucket' });
    } else if (k === 'stroll') {
      const s = e.p.x < 0 ? -1 : 1;
      if (rr() < 0.65) { const loop = [[s * 9, 17.6], [s * 9.5, 32.2], [-s * 9.5, 32.2], [-s * 9, 17.6]];
        q.push({ k: 'go', to: { path: loop.slice(0, 3) }, sp: STROLL }, { k: 'do', what: 'stroll', pose: 'look', x: loop[2][0], z: loop[2][1], yaw: 0, dur: 3 + rr() * 2 }, { k: 'go', to: { x: loop[3][0], z: loop[3][1] }, sp: STROLL }); }
      else { const g = SPOT.gate(s); q.push({ k: 'go', to: { x: g.x, z: g.z }, sp: STROLL }, { k: 'do', what: 'stroll', pose: 'look', x: g.x, z: g.z, yaw: g.yaw, dur: 4 + rr() * 3 }); }
    } else if (k === 'fish') {
      const L = lake(), i = L.spots.findIndex((s, i) => free('fish' + i, e)), sp = L.spots[i];
      q.push({ k: 'go', to: { x: sp.x, z: sp.z, lake: 1 }, claim: 'fish' + i }, { k: 'do', what: 'fish', pose: 'fish', h: 0.3, x: sp.x, z: sp.z, yaw: sp.yaw, dur: dur(KIND.fish.dur), rod: [sp.wx, sp.wz] });
    } else if (k === 'wood') {
      const w = SPOT.wood(), f = SPOT.feed();
      q.push({ k: 'go', to: { x: w.x, z: w.z } }, { k: 'do', what: 'wood', pose: 'pick', x: w.x, z: w.z, yaw: w.yaw, dur: 2.6 }, { k: 'go', to: { x: f.x, z: f.z }, carry: 'log' }, { k: 'do', what: 'wood', pose: 'feed', x: f.x, z: f.z, yaw: f.yaw, dur: 3.2, hold: 'log' });
    } else if (k === 'fire') {
      const st = SPOT.seats().find(s => seatFree(s, e)) || SPOT.seats()[0];
      q.push({ k: 'go', to: { x: st.x, z: st.z }, claim: 'seat-' + st.id }, { k: 'do', what: 'fire', pose: 'sit', h: st.h, x: st.x, z: st.z, yaw: st.yaw, dur: dur(KIND.fire.dur), hold: G.isNight() || rr() < 0.5 ? 'cup' : null });
    } else if (k === 'inside') {
      const cp = charPos(e); q.push({ k: 'go', to: { x: cp[0], z: cp[1] } }, { k: 'hide', what: 'inside', dur: 1e9 });
    } else {   // home：走回车边站一下（只在到点前用，时间很短）
      const cp = charPos(e); q.push({ k: 'go', to: { x: cp[0], z: cp[1] } }, { k: 'idle', what: 'home', dur: 1e9 });
    }
    return q;
  }
  // 到下一个「检查点」还剩多少现实秒：到点离开，或者观光那一刻（e.tourAt；观光要停车还剩 300 分钟以上，否则不算）
  function budget(e) { const tour = !e.toured && e.tourAt != null && e.tourAt >= 300 && e.t > e.tourAt; return secOf(tour ? e.t - e.tourAt : e.t); }
  const due = (e) => e.t <= 0 || (!e.toured && e.tourAt != null && e.tourAt >= 300 && e.t <= e.tourAt);
  const homeT = (e) => { const r = e.rt, cp = charPos(e), L = lake(); return r.lake && L ? (L.len + 40) / (inCampP() ? FAST : WALK) : Math.hypot(cp[0] - e.hx, cp[1] - e.hz) * 1.5 / WALK; };
  const inCampP = () => { const p = P(); return G.W.inCamp(p.x, p.z); };
  function plan(e) {
    const r = e.rt, rr = r.rng, B = budget(e), pt = part(), cp = charPos(e), cards = e.g.cards || [], lastVan = r.last && KIND[r.last] && KIND[r.last].van;
    const night = pt === 'night', late = G.S.clock >= 21 || G.S.clock < 5;
    const opts = [];
    for (const k in KIND) {
      const K = KIND[k]; let w = K.w[pt] || 0; if (!w) continue;
      if (k === r.last || (K.van && lastVan) || (K.once && r.did[k])) continue;
      if (k === 'inside' && !late) continue; if (late && k !== 'inside' && k !== 'fire') continue;
      if (k === 'fire') { if (!SPOT.seats().some(s => seatFree(s, e))) continue; if (night && !G.fireLit()) w *= 0.25; }
      if (k === 'water' && !free('hook', e)) continue;
      if (k === 'fish') { const L = lake(); if (!L || !L.spots.some((s, i) => free('fish' + i, e))) continue; }
      for (const c of cards) if (LIKES[c] && LIKES[c][k]) w *= LIKES[c][k];
      opts.push([k, w]);
    }
    // 估一下这件事要多久（去、做、回），装不进剩下的时间就不选
    const fits = opts.filter(([k]) => { if (k === 'inside') return true; const q = build(e, { rng: () => 0.5, did: {}, lake: r.lake }, k); let t = 0, x = e.hx, z = e.hz, lk = r.lake;
      for (const s of q) { if (s.k === 'go') { const pts = pathTo({ lake: lk }, x, z, s.to), L = s.to.lake || lk ? lake() : null; let len = pathLen(x, z, pts); if (L && (s.to.lake || lk)) len -= L.len * (inCampP() ? 1 - WALK / FAST : 0); t += len / (s.sp || WALK); const e2 = pts[pts.length - 1]; x = e2[0]; z = e2[1]; lk = !!s.to.lake; } else if (s.dur < 1e8) t += s.dur; }
      t += lk ? (lake().len + 40) / (inCampP() ? FAST : WALK) : Math.hypot(cp[0] - x, cp[1] - z) * 1.5 / WALK; return t < B - 2; });
    let k = null, sum = 0; for (const o of fits) sum += o[1];
    if (sum > 0) { let u = rr() * sum; for (const o of fits) { u -= o[1]; if (u <= 0) { k = o[0]; break; } } if (!k) k = fits[fits.length - 1][0]; }
    if (!k) k = late ? 'inside' : (B > 10 && r.last !== 'chair') ? 'chair' : 'home';
    let q = build(e, r, k);
    if (k === 'chair' && !fits.some(o => o[0] === 'chair')) { const d = q[1]; d.dur = clamp(B - homeT(e) - 2, 3, d.dur); }   // 时间不多：坐一小会儿
    r.last = k; r.did[k] = 1; r.what = k; r.q = q; r.i = 0; r.t = 0;
    if (q[0] && q[0].claim) claim(q[0].claim, e);
    log(e, 'plan', k);
  }

  /* ---------- 记录（冒烟和控制台用） ---------- */
  const LOG = [];
  function log(e, k, what, extra) { const cp = charPos(e); LOG.push(Object.assign({ k, what, pitch: e.p.id, name: e.g && e.g.name, x: +e.hx.toFixed(1), z: +e.hz.toFixed(1), far: +Math.hypot(e.hx - cp[0], e.hz - cp[1]).toFixed(1), clock: +G.S.clock.toFixed(2), day: G.S.day }, extra || {})); if (LOG.length > 400) LOG.splice(0, LOG.length - 400); }

  /* ---------- 每帧（Guests.update 里调用） ---------- */
  const R = G.Routines = {
    off: false, LOG, KIND, NAME,
    start(e) {
      const cp = charPos(e), r = e.rt = { g: e.g, rng: G.rng(hash(e.p.id + '|' + e.g.name + '|' + e.g.paint + '|' + e.g.stay.toFixed(4) + '|' + (e.toured ? 1 : 0))), q: [], i: 0, t: 0, did: {}, last: null, what: null, still: 0, lake: false, lw: e.wave || 0, greet: 0, out: false, away: false, lineUp: 0, line: false, over: 0 };
      e.hx = cp[0]; e.hz = cp[1]; e.hyaw = e.yaw + Math.PI / 2; e.walkT = 0; e.cx = cp[0]; e.cz = cp[1]; e.cyy = G.W.h(cp[0], cp[1]); e.cy = e.hyaw; r.wcx = e.cx; r.wcz = e.cz; r.wx = e.hx; r.wz = e.hz;
      r.q = [{ k: 'idle', what: 'out', dur: 1.2 + r.rng() * 1.5 }];   // 下车，伸个懒腰
      return r;
    },
    reset(e) {
      const r = e.rt; if (!r) return;
      if (e.st === 'leaving' && r.g === e.g) log(e, 'leave', r.what, { snapped: !!r.snapped });
      unclaim(e); e.rt = null;
    },
    tick(e, dt) {
      if (this.off) { e.rtStill = (e.rtStill || 0) + dt; if (e.rt) this.reset(e); return; }
      let r = e.rt; if (!r || r.g !== e.g) { unclaim(e); r = this.start(e); }
      // 别的系统（技能卡相遇、喝茶、拼车）正在带着这个人：先让，结束后从他们留下的位置接着做
      if (e.act || e.rb) { r.busy = true; r.still = 0; e.rtStill = 0; r.out = false; return; }
      if (r.busy) { r.busy = false; r.wcx = e.cx = e.hx; r.wcz = e.cz = e.hz; this.repath(e); }
      // 外部把人摆到了别处（存档回放、测试、场景）：就从那里接着做
      if (e.cx != null && (Math.abs(e.cx - r.wcx) > 1e-6 || Math.abs(e.cz - r.wcz) > 1e-6)) { e.hx = e.cx; e.hz = e.cz; r.lake = false; this.repath(e); }
      if (!this.hidden(e)) this.clearOf(e);   // 开着的车（等太久后慢慢开过去）把人挤到一边
      const cp = charPos(e), Pl = P(), dP = Math.hypot(Pl.x - e.hx, Pl.z - e.hz), atVan = Math.hypot(e.hx - cp[0], e.hz - cp[1]) < HOME_R;
      // 招手（F）或表情：停下回一句（气泡由 drive.js 给），说完接着做原来的事
      if (e.wave > r.lw + 0.3 && dP < 16) r.greet = Math.min(2.2, e.wave);
      r.lw = e.wave; r.greet = Math.max(0, r.greet - dt);
      // 发出了技能卡邀请、你就在附近、而他正在自家车边：先等你（#187 邀请留得住）
      const hold = !!e.invite && atVan && dP < (G.Me.mode === 'drive' ? 20 : 16);
      let s = r.q[r.i];
      // 检查点（到点离开、观光那一刻）到了还在外面：放下手里的事往回走；你不在附近（60 m 外）或超时 45 秒就直接回到车边
      if (due(e)) {
        r.over += dt;
        if (!atVan || (s && s.k === 'go' && !s.home)) {
          if (!(s && s.home)) { unclaim(e); r.q = build(e, r, 'home'); r.q[0].home = 1; r.i = 0; r.t = 0; r.what = 'home'; s = r.q[0]; log(e, 'recall', r.what); }
          const dV = Math.hypot(Pl.x - cp[0], Pl.z - cp[1]);
          if ((dP > FAR && dV > FAR) || r.over > 45) { e.hx = cp[0]; e.hz = cp[1]; r.lake = false; r.snapped = true; r.i = 1; r.t = 0; s = r.q[1]; log(e, 'snap', 'home'); }
        }
      } else { r.over = 0; r.snapped = false; }
      // 离检查点不远了还在外面：提前往回走
      if (!due(e) && r.away && s && !s.home && (r.chk = (r.chk || 0) - dt) <= 0) { r.chk = 1; if (budget(e) < homeT(e) * 1.15 + 3) { unclaim(e); r.q = build(e, r, 'home'); r.q[0].home = 1; r.i = 0; r.t = 0; r.what = 'home'; s = r.q[0]; log(e, 'early', 'home'); } }
      if (!s) { plan(e); s = r.q[0]; }
      let still = false; r.moving = false;
      if (hold || r.greet > 0) { still = s.k !== 'do'; if (s.k !== 'hide') e.hyaw += G.angDiff(e.hyaw, Math.atan2(Pl.x - e.hx, Pl.z - e.hz)) * Math.min(1, dt * 6); }
      else if (s.k === 'go') { if (this.walk(e, r, s, dt)) this.next(e); }
      else if (s.k === 'do') {
        e.hx += (s.x - e.hx) * Math.min(1, dt * 6); e.hz += (s.z - e.hz) * Math.min(1, dt * 6); e.hyaw += G.angDiff(e.hyaw, s.yaw) * Math.min(1, dt * 5);
        const wait = s.polite && G.Me.mode === 'walk' && Math.hypot(G.Me.x - G.W.HOOK.x, G.Me.z - G.W.HOOK.z) < 1.8 && r.t < 20;   // 你正在水电桩前：让一让
        if (!wait) r.t += dt; else still = true;
        if (s.line && r.t > s.dur * 0.5) r.line = true;
        if (s.what === 'wood' && s.pose === 'feed' && r.t > s.dur * 0.55 && !s.fx) { s.fx = 1; this.fx(F().x, F().y + 0.5, F().z, G.fireLit() ? [1, 0.7, 0.3] : [0.7, 0.62, 0.55], 10); }
        if (r.t >= s.dur) this.next(e);
      } else if (s.k === 'hide') {
        if (!(G.S.clock >= 20.5 || G.S.clock < 5)) this.next(e);   // 天亮了出来
        e.hx = cp[0]; e.hz = cp[1];
      } else if (s.k === 'idle') { r.t += dt; still = true; e.hyaw += G.angDiff(e.hyaw, e.yaw + Math.PI / 2 + Math.sin(e.tw * 0.3) * 0.5) * Math.min(1, dt * 2); if (r.t >= s.dur || (s.what === 'home' && r.t > 1 && !due(e) && budget(e) > 12)) this.next(e); }
      if (r.q[r.i] && r.q[r.i].k === 'hide' && hold) r.peek = true; else r.peek = false;
      // 「在自家车旁静止」计时：站着没事做（等人、发呆、回车边站着）才算；坐椅子、蹲着擦车、在车里都算在做事
      const nowAtVan = Math.hypot(e.hx - cp[0], e.hz - cp[1]) < HOME_R, hidden = r.q[r.i] && r.q[r.i].k === 'hide' && !r.peek;
      r.still = (still || (r.q[r.i] && r.q[r.i].k === 'idle')) && nowAtVan && !hidden && !r.moving ? r.still + dt : 0; e.rtStill = r.still;
      if (Math.hypot(e.hx - cp[0], e.hz - cp[1]) > 8) r.wasOut = true;
      else if (r.wasOut && nowAtVan && !(r.q[r.i] && r.q[r.i].k === 'go')) { r.wasOut = false; log(e, 'home', r.what, { walked: !r.snapped }); }
      r.away = !nowAtVan; r.out = r.away;
      e.cx = e.hx; e.cz = e.hz; e.cyy = G.W.h(e.hx, e.hz); e.cy = e.hyaw; r.wcx = e.cx; r.wcz = e.cz;
    },
    next(e) {
      const r = e.rt, s = r.q[r.i]; if (s && s.unclaim) claims.delete(s.unclaim);
      if (s && s.k === 'do') { log(e, 'did', s.what, { far: +Math.hypot(e.hx - charPos(e)[0], e.hz - charPos(e)[1]).toFixed(1) }); }
      r.i++; r.t = 0; const n = r.q[r.i];
      if (n && n.claim) claim(n.claim, e);
      if (!n) { unclaim(e); plan(e); }
      else if (n.k === 'do') log(e, 'do', n.what);
    },
    // 当前这一步从头来（路线按现在的位置重算）
    repath(e) { const r = e.rt; if (!r) return; const s = r.q[r.i]; if (s && s.k === 'go') s.path = null; else if (s && s.k === 'do' && Math.hypot(s.x - e.hx, s.z - e.hz) > 0.6) { r.q.splice(r.i, 0, { k: 'go', to: { x: s.x, z: s.z } }); } },
    walk(e, r, s, dt) {
      if (!s.path) { s.path = pathTo(r, e.hx, e.hz, s.to); s.pi = 0; s.best = 1e9; s.stT = 0; s.yw = 0; if (r.lake && !s.to.lake) r.lake = false; }
      const q = s.path[s.pi]; if (!q) { if (s.to.lake) r.lake = true; return true; }
      const last = s.pi === s.path.length - 1, dx = q[0] - e.hx, dz = q[1] - e.hz, d = Math.hypot(dx, dz);
      if (d < (last ? 0.08 : 0.4)) { s.pi++; s.best = 1e9; s.stT = 0; if (s.pi >= s.path.length) { if (s.to.lake) r.lake = true; return true; } return false; }
      const ux = dx / d, uz = dz / d;
      const lane = (x, z) => Math.abs(x) < 2.7 && z > -31 && z < 18.5 && G.W.inCamp(x, z), nx0 = e.hx + ux * 0.9, nz0 = e.hz + uz * 0.9;   // 营地主路的两条车道
      if (!lane(e.hx, e.hz) && (this.yieldVan(nx0, nz0, 2.4) || (lane(nx0, nz0) && this.yieldVan(nx0, nz0, 8) && (s.yw += dt) < 6))) {   // 要横穿车道时，8 m 内有车在开就等；已经在车道里就赶紧走过去   // 等车过去；车开到跟前就往旁边让一步
        for (const o of vanCircles()) { const ex = e.hx - o.x, ez = e.hz - o.z, dd = Math.hypot(ex, ez), m = 0.34 + o.r; if (dd < m && dd > 1e-4) { e.hx += ex / dd * (m - dd); e.hz += ez / dd * (m - dd); } }
        e.hyaw += G.angDiff(e.hyaw, Math.atan2(ux, uz)) * Math.min(1, dt * 6); return false; }
      const Pl = P(), far = Math.hypot(Pl.x - e.hx, Pl.z - e.hz) > FAR && !G.W.inCamp(e.hx, e.hz), sp = far ? FAST : (s.sp || WALK), st = Math.min(d, sp * dt);
      let nx = e.hx + ux * st, nz = e.hz + uz * st;
      if (!(last && d < 1.2)) {   // 绕开障碍：建筑、树、来访车、你的车和你本人
        const p = G.W.push(nx, nz, 0.32); nx += p[0]; nz += p[1];
        const C = G.Car, c = Math.cos(C.yaw), sn = Math.sin(C.yaw);
        const push = (x, z, rad) => { const ex = nx - x, ez = nz - z, dd = Math.hypot(ex, ez), m = 0.34 + rad; if (dd < m && dd > 1e-4) { nx += ex / dd * (m - dd); nz += ez / dd * (m - dd); } };
        for (const o of vanCircles()) push(o.x, o.z, o.r);
        for (const o of G.dynCircles) if (o.r < 1) push(o.x, o.z, o.r);   // 修车厂门洞、老秦等小圆
        if (G.Me.mode === 'walk' || G.Me.mode === 'sit') push(G.Me.x, G.Me.z, 0.3);
      }
      if (d < s.best - 0.3) { s.best = d; s.stT = 0; } else if ((s.stT += dt) > 4) { s.stT = 0; s.best = 1e9; if (this.clearAt(q[0], q[1])) { e.hx = q[0]; e.hz = q[1]; } s.pi++; return s.pi >= s.path.length; }   // 卡住 4 秒：挪到这一段的终点；终点被车占着就不挪，直接朝下一个点走（不挪进车身）
      e.hyaw += G.angDiff(e.hyaw, Math.atan2(ux, uz)) * Math.min(1, dt * 8); e.hx = nx; e.hz = nz; e.walkT += dt * 9 * Math.min(1.6, sp / WALK); r.moving = true; return false;
    },
    // 路上有开着的车（来访车进出、观光，或者你正在开）靠近：在路肩等它过去
    // 开着的来访车下一步会不会碰到走路的露营者（game.js 的 blocked 用）：车停下等人走过去
    blocks(v, nx, nz) {
      if (this.off) return false; const s = Math.sin(v.yaw), c = Math.cos(v.yaw), dir = v.rev ? -1 : 1;
      for (const o of G.Guests.list) { if (o === v || o.st !== 'parked' || !o.rt || o.rt.g !== o.g || o.act || o.rb || this.hidden(o)) continue;
        if (((o.hx - nx) * s + (o.hz - nz) * c) * dir < -0.5) continue;   // 人在车身后半段旁边或车后：车往前开碰不到，不用停（#216 搭车 a-2：路肩上去钓鱼的人把靠边后要开走的车拦住）
        for (const k of [-1.7, 0, 1.7]) if (Math.hypot(o.hx - nx - s * k, o.hz - nz - c * k) < 1.75) return true; }
      return false;
    },
    hidden(e) { const s = e.rt && e.rt.q[e.rt.i]; return !!(s && s.k === 'hide'); },
    // 人落在任何一辆车（停着的、开着的、你的车）的车身里：挪到车身外（等太久的车慢慢开过去时、或车落位时）
    clearOf(e) { for (const o of G.Guests.list) { if (!MOVING[o.st]) continue; const s = Math.sin(o.yaw), c = Math.cos(o.yaw);
        for (const k of [-1.7, 0, 1.7]) { const ex = e.hx - o.x - s * k, ez = e.hz - o.z - c * k, dd = Math.hypot(ex, ez), m = 1.5; if (dd < m && dd > 1e-4) { e.hx += ex / dd * (m - dd); e.hz += ez / dd * (m - dd); } } } },
    // 这一点有没有被车身（停着的、开着的、你的车）占着
    clearAt(x, z) { return vanCircles().every(o => Math.hypot(x - o.x, z - o.z) >= 0.34 + o.r); },
    // 每帧所有车都动完以后（Guests.update 末尾）：露营者走路在前、车动在后，开着的车这一帧刚好拱到人身上，就把人挤到车身外
    afterMove() { if (this.off) return;
      for (const e of G.Guests.list) { const r = e.rt; if (e.st !== 'parked' || !r || r.g !== e.g || e.act || e.rb || e.hx == null || this.hidden(e)) continue;
        const x0 = e.hx, z0 = e.hz; this.clearOf(e); if (e.hx !== x0 || e.hz !== z0) { e.cx = r.wcx = e.hx; e.cz = r.wcz = e.hz; e.cyy = G.W.h(e.hx, e.hz); } } },
    // 量：露营者此刻站在哪辆车的车身里（冒烟用：应当一直是 0）
    overlaps() { let n = 0; const vs = G.Guests.list.filter(o => o.st !== 'empty').map(o => o).concat([G.Car]);
      for (const e of G.Guests.list) { if (e.st !== 'parked' || !e.rt || this.hidden(e) || e.hx == null) continue;
        for (const v of vs) { const dx = e.hx - v.x, dz = e.hz - v.z, cs = Math.cos(v.yaw), sn = Math.sin(v.yaw); if (Math.abs(dx * cs - dz * sn) <= 1.0 && Math.abs(dx * sn + dz * cs) <= 2.7) { n++; if (OVL.length < 8) OVL.push([e.p.id, v.p ? v.p.id : 'car', v.st || 'car', +e.hx.toFixed(1), +e.hz.toFixed(1)].join(' ')); } } }
      return n; },
    yieldVan(x, z, rad) {
      rad = rad || 2.4;
      for (const o of G.Guests.list) { if (!MOVING[o.st] || o.v === 0) continue; const s = Math.sin(o.yaw), c = Math.cos(o.yaw); for (const k of [-1.7, 0, 1.7]) if (Math.hypot(o.x + s * k - x, o.z + c * k - z) < rad) return true; }   // 停着让人的车不等它（它在等我们）
      const C = G.Car; if (G.Me.mode === 'drive' && Math.abs(C.v) > 0.5 && Math.hypot(C.x - x, C.z - z) < rad + 1.6) return true;
      return false;
    },
    fx(x, y, z, col, n) { for (let k = 0; k < n; k++) G.P.spawn({ x: x + (Math.random() - 0.5) * 0.4, y, z: z + (Math.random() - 0.5) * 0.4, vx: (Math.random() - 0.5) * 1.2, vy: 1 + Math.random() * 1.5, vz: (Math.random() - 0.5) * 1.2, grav: 2, life: 0.9, s0: 0.07, s1: 0.02, col, a: 1, add: true }); },

    /* ---------- 给别的系统用 ---------- */
    away(e) { return !this.off && !!(e.rt && e.rt.g === e.g && e.rt.away); },
    // 人在自家车附近（12 m 内）：帐下喝茶的提示只在这时给
    near(e, rad) { if (this.off || !e.rt || e.cx == null) return true; const cp = charPos(e); return Math.hypot(e.cx - cp[0], e.cz - cp[1]) < (rad || 12); },
    // 拼车会叫人走到路边：人在营地外（钓鱼）就不来问；被沙盒直接点名时，先回到车边
    askable(e) { return this.off || !e.rt || (!e.rt.lake && this.near(e, 20)); },
    release(e) { if (this.off || !e.rt) return; if (e.rt.lake || !this.near(e, 25) || (e.rt.q[e.rt.i] && e.rt.q[e.rt.i].k === 'hide')) { const cp = charPos(e); e.hx = e.cx = cp[0]; e.hz = e.cz = cp[1]; e.rt.wcx = e.cx; e.rt.wcz = e.cz; e.rt.lake = false; e.rt.q = []; e.rt.i = 0; e.rt.wasOut = false; } unclaim(e); },
    // #154 吉他：「空闲类」= 坐椅子、散步、坐火塘边、回车边发呆；打水、劈柴、擦车、晾衣、钓鱼、在车里都不算
    isIdle(e) { if (!e || e.st !== 'parked' || e.act || e.rb || !e.g) return false; if (this.off || !e.rt || e.rt.g !== e.g) return true; const s = e.rt.q[e.rt.i]; return !e.rt.lake && (!!(KIND[e.rt.what] && KIND[e.rt.what].idle) || e.rt.what === 'home' || (s && s.k === 'idle')); },
    // #154 吉他：叫一位露营者走到 spot（{x, z, yaw, h, dur}）坐下听，dur 秒后或 dismiss() 后接着做原来的打算
    summon(e, spot) { if (!this.isIdle(e) || !e.rt) return false; const r = e.rt; unclaim(e); r.q = [{ k: 'go', to: { x: spot.x, z: spot.z } }, { k: 'do', what: 'listen', pose: spot.h > 0.1 ? 'sit' : 'stand', h: spot.h || 0, x: spot.x, z: spot.z, yaw: spot.yaw || 0, dur: spot.dur || 60, listen: 1 }]; r.i = 0; r.t = 0; r.what = 'listen'; log(e, 'summon', 'listen'); return true; },
    dismiss(e) { const r = e && e.rt; if (!r || r.what !== 'listen') return false; r.q = []; r.i = 0; r.t = 0; return true; },
    FIRE_SEATS: () => SPOT.seats().map(s => Object.assign({}, s)),
    // 控制台 / 冒烟：让某位露营者马上去做某件事
    force(e, k) { if (!e || e.st !== 'parked' || !KIND[k] && k !== 'home') return false; const r = (e.rt && e.rt.g === e.g) ? e.rt : this.start(e); unclaim(e); r.q = build(e, r, k); r.i = 0; r.t = 0; r.last = k; r.what = k; if (r.q[0].claim) claim(r.q[0].claim, e); log(e, 'plan', k, { forced: 1 }); return true; },
    state(e) { const r = e.rt; if (!r) return null; const s = r.q[r.i] || {}; return { what: r.what, step: s.k, pose: s.pose, x: +e.hx.toFixed(1), z: +e.hz.toFixed(1), lake: r.lake, away: r.away, still: +r.still.toFixed(1), name: NAME[s.what || r.what] ? tt(NAME[s.what || r.what][0], NAME[s.what || r.what][1]) : '' }; },
    // 「不站桩」口径：停好车的露营者里，在自家车旁静止超过 60 秒的占几成
    idleNow() { const L = G.Guests.list.filter(e => e.st === 'parked' && e.g); const n = L.filter(e => (e.rtStill || 0) > 60).length; return { parked: L.length, idle: n, ratio: L.length ? n / L.length : 0 }; },
    // 快进 sec 秒（营地时钟照走），每秒采样一次 idleNow；返回最大 / 平均比例和做过的事。会改动当前这局，只在沙盒或冒烟里用
    measure(sec, o) {
      o = o || {}; const dt = o.dt || 0.1, S = G.S, L0 = LOG.length, out = { sec, samples: 0, maxRatio: 0, sumRatio: 0, maxIdle: 0, parkedMax: 0, arrivals: 0, leaves: 0 }; let acc = 0;
      const before = G.Guests.list.map(e => e.st);
      for (let t = 0; t < sec; t += dt) {
        S.clock += dt / G.GAME_HOUR; if (S.clock >= 24) { S.clock -= 24; S.day++; }
        const st0 = G.Guests.list.map(e => e.st); G.Guests.update(dt); if (o.social !== false) { G.encounters(dt); G.actTick(dt); }
        G.Guests.list.forEach((e, i) => { if (st0[i] === 'empty' && e.st === 'arriving') out.arrivals++; if (st0[i] === 'parked' && e.st === 'leaving') out.leaves++; });
        out.overlaps = (out.overlaps || 0) + this.overlaps();
        if ((acc += dt) >= 1) { acc -= 1; const n = this.idleNow(); if (n.parked) { out.samples++; out.sumRatio += n.ratio; out.maxRatio = Math.max(out.maxRatio, n.ratio); out.maxIdle = Math.max(out.maxIdle, n.idle); out.parkedMax = Math.max(out.parkedMax, n.parked); } }
      }
      out.meanRatio = out.samples ? out.sumRatio / out.samples : 0; delete out.sumRatio; out.before = before; out.overlaps = out.overlaps || 0; out.ovl = OVL.splice(0);
      const ev = LOG.slice(L0); out.did = {}; for (const v of ev) if (v.k === 'did') out.did[v.what] = (out.did[v.what] || 0) + 1;
      out.snaps = ev.filter(v => v.k === 'snap').length; out.walkedHome = ev.filter(v => v.k === 'home' && v.walked).length; out.log = ev;
      return out;
    },

    /* ---------- 画 ---------- */
    // 车边的东西：折叠椅、晾衣绳（Guests.draw 画完车以后调用，人不在旁边也画）
    vanProps(e, v) {
      if (this.off) return; const r = e.rt; if (!r || r.g !== e.g) return; const W = G.W, Rd = G.R, U = G.MD.unit, s = r.q[r.i];
      if (s && s.k === 'do' && s.chair) { const y = W.h(s.x, s.z), b = M.chain(M.trans(s.x, y, s.z), M.rotY(s.yaw)), bx = (x, yy, z, sx, sy, sz, c, rx) => Rd.draw(U, M.chain(b, M.trans(x, yy, z), M.rotX(rx || 0), M.scale(sx, sy, sz)), { tint: c });
        bx(0, 0.36, 0, 0.46, 0.05, 0.42, [0.37, 0.65, 0.64]); bx(0, 0.62, -0.22, 0.46, 0.5, 0.05, [0.37, 0.65, 0.64], -0.15); for (const a of [[-0.2, -0.17], [0.2, -0.17], [-0.2, 0.17], [0.2, 0.17]]) bx(a[0], 0.18, a[1], 0.03, 0.36, 0.03, [0.78, 0.79, 0.8]); }
      if (r.line || (s && s.line && r.t > 0.3)) {
        const a = vanPt(e, -1.15, -2.75), p = vanPt(e, -3.0, -4.3), ya = W.h(a[0], a[1]) + 1.95, yp = W.h(p[0], p[1]);
        Rd.draw(U, M.seg([p[0], yp, p[1]], [p[0], yp + 1.95, p[1]], 0.05, 0.05), { tint: [0.55, 0.42, 0.3] });
        const top = [p[0], yp + 1.9, p[1]], A = [a[0], ya, a[1]]; Rd.draw(U, M.seg(A, top, 0.015, 0.015), { tint: [0.9, 0.9, 0.86] });
        const n = r.line ? 3 : Math.min(3, Math.floor(r.t / (s.dur || 6) * 6)), cols = [[0.93, 0.5, 0.4], [0.97, 0.92, 0.8], [0.4, 0.62, 0.8]], yaw = Math.atan2(top[0] - A[0], top[2] - A[2]);
        for (let i = 0; i < n; i++) { const k = 0.25 + i * 0.22, x = A[0] + (top[0] - A[0]) * k, y = A[1] + (top[1] - A[1]) * k - 0.04 - Math.sin(k * Math.PI) * 0.12, z = A[2] + (top[2] - A[2]) * k;
          Rd.draw(U, M.chain(M.trans(x, y - 0.22, z), M.rotY(yaw), M.rotZ(Math.sin(e.tw * 1.3 + i) * 0.06), M.scale(0.04, 0.42, 0.36)), { tint: cols[i] }); }
      }
    },
    draw(e, ch, night) {
      if (this.off) return false; const r = e.rt; if (!r || r.g !== e.g) return false;
      const s = r.q[r.i] || { k: 'idle' }, W = G.W, Rd = G.R, U = G.MD.unit, glow = night * 0.15;
      if (s.k === 'hide' && !r.peek) return true;   // 在车里：车窗灯亮着（Guests.draw 的 dome），人不画
      const cam = G.Cam && G.Cam.pos; if (cam && Math.hypot(cam[0] - e.hx, cam[2] - e.hz) > 150) return true;
      const greet = r.greet > 0;
      let p, h = 0;
      const walking = s.k === 'go' && r.moving && !greet;
      if (walking) { const w = Math.sin(e.walkT); p = { legL: w * 0.6, legR: -w * 0.6, bob: Math.abs(Math.cos(e.walkT)) * 0.03, handL: [0.31, 0.36, w * 0.18], handR: [-0.31, 0.36, -w * 0.18] };
        if (s.carry === 'bucket') p.handR = [-0.3, 0.32, 0.1]; else if (s.carry === 'log') { p.handL = [0.16, 0.62, 0.32]; p.handR = [-0.16, 0.62, 0.32]; } }
      else if (s.k === 'do') {
        const t = r.t, T = e.tw; h = s.h || 0;
        if (s.pose === 'sit') { p = { legL: -1.35, legR: -1.35, handL: [0.2, 0.42, 0.28], handR: [-0.2, 0.42, 0.28], bob: Math.sin(T * 1.6) * 0.006 };
          if (s.hold === 'cup') { const k = Math.max(0, Math.sin(T * 0.9)); p.handR = [-0.15, 0.55 + k * 0.25, 0.3 + k * 0.05]; if (k > 0.9) p.headPitch = 0.12; }
          else if (s.hold === 'book') { p.handL = [0.12, 0.62, 0.34]; p.handR = [-0.12, 0.62, 0.34]; p.headPitch = 0.35; }
          else if (s.listen) { p.headYaw = Math.sin(T * 1.1) * 0.12; p.bob = Math.abs(Math.sin(T * 3.4)) * 0.01; } }
        else if (s.pose === 'crouch' || s.pose === 'pick' || s.pose === 'feed') { p = { legL: -1.35, legR: -1.35, h: 0.05, pitch: 0.18, headPitch: 0.3, handL: [0.15, 0.3, 0.4], handR: [-0.15, 0.3, 0.4] };
          if (s.what === 'wash') { const k = Math.sin(T * 7); p.handR = [-0.2 + k * 0.08, 0.42 + Math.cos(T * 7) * 0.06, 0.45]; }
          else if (s.pose === 'pick') { const k = Math.max(0, Math.sin(t * 3)) * 0.3; p.handL = [0.16, 0.2 + k, 0.42]; p.handR = [-0.16, 0.2 + k, 0.42]; }
          else if (s.pose === 'feed') { const k = clamp(t / (s.dur * 0.55), 0, 1); p.handL = [0.16, 0.55 - k * 0.2, 0.32 + k * 0.3]; p.handR = [-0.16, 0.55 - k * 0.2, 0.32 + k * 0.3]; } }
        else if (s.pose === 'reach') { const k = Math.sin(T * 2.2); p = { headPitch: -0.35, handL: [0.22, 1.28 + k * 0.04, 0.28], handR: [-0.22, 1.24 - k * 0.04, 0.28] }; }
        else if (s.pose === 'fill') p = { pitch: 0.22, headPitch: 0.2, handL: [0.12, 0.62, 0.42], handR: [-0.12, 0.5, 0.42] };
        else if (s.pose === 'fish') { const reel = (T % 9) < 1.4, k = reel ? Math.sin((T % 9) / 1.4 * Math.PI) : 0; h = s.h; p = { legL: -1.2, legR: -1.3, handL: [0.12, 0.5 + k * 0.15, 0.35], handR: [-0.12, 0.55 + k * 0.2, 0.38], headPitch: 0.1 }; r.reel = k; }
        else if (s.pose === 'look') p = { headYaw: Math.sin(T * 0.6) * 0.6, handR: [-0.16, 1.18, 0.22], bob: Math.sin(T * 2) * 0.008 };
        else p = { bob: Math.sin(T * 2.2) * 0.012 };
      } else p = { bob: Math.sin(e.tw * 2.2) * 0.012, headYaw: Math.sin(e.tw * 0.7) * 0.25 };
      if (greet || r.peek || (e.wave > 0 && s.k !== 'go')) { p.handR = [-0.44 + Math.sin(e.tw * 14) * 0.1, 1.2, 0.05]; }
      const fy = W.h(e.hx, e.hz), base = M.chain(M.trans(e.hx, fy + h + (p.h || 0), e.hz), M.rotY(e.hyaw)); e.baseM = base;
      G.drawChar(ch, base, p, glow);
      // 手上的东西
      const hand = (hr) => M.tp(base, hr[0], hr[1], hr[2]), box = (at, sx, sy, sz, c, yaw) => Rd.draw(U, M.chain(M.trans(at[0], at[1], at[2]), M.rotY(yaw || e.hyaw), M.scale(sx, sy, sz)), { tint: c });
      const hold = walking ? s.carry : s.k === 'do' ? s.hold : null;
      if (hold === 'bucket' && p.handR) { const a = hand(p.handR); box([a[0], a[1] - 0.17, a[2]], 0.24, 0.26, 0.24, [0.3, 0.52, 0.78]); }
      else if (hold === 'cup' && p.handR) { const a = hand(p.handR); box([a[0], a[1] + 0.05, a[2]], 0.09, 0.1, 0.09, [0.95, 0.9, 0.8]); }
      else if (hold === 'book' && p.handL) { const a = hand(p.handL), b = hand(p.handR); box([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 0.06, (a[2] + b[2]) / 2], 0.26, 0.04, 0.18, [0.78, 0.3, 0.26]); }
      else if (hold === 'rag' && p.handR) { const a = hand(p.handR); box(a, 0.14, 0.04, 0.12, [0.95, 0.85, 0.4]); }
      else if (hold === 'log' && p.handL && !(s.k === 'do' && r.t > s.dur * 0.55)) { const a = hand(p.handL), b = hand(p.handR); Rd.draw(U, M.chain(M.trans((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 0.06, (a[2] + b[2]) / 2), M.rotY(e.hyaw + Math.PI / 2), M.scale(0.16, 0.16, 0.62)), { tint: [0.55, 0.38, 0.25] }); }
      if (s.k === 'do' && s.pose === 'fish') {
        const a = hand(p.handR), k = r.reel || 0, fx = Math.sin(e.hyaw), fz = Math.cos(e.hyaw), tip = [a[0] + fx * 1.9, a[1] + 0.9 + k * 0.6, a[2] + fz * 1.9];
        Rd.draw(U, M.seg(a, tip, 0.035, 0.035), { tint: [0.3, 0.26, 0.24] });
        Rd.draw(U, M.seg(tip, [s.rod[0], W.WATER + 0.02, s.rod[1]], 0.008, 0.008), { tint: [0.92, 0.92, 0.9] });
        box([a[0], W.h(e.hx, e.hz) + 0.15, a[2]], 0.3, 0.3, 0.3, [0.3, 0.52, 0.78]);   // 倒扣的水桶当小凳
        if (k > 0.8 && Math.random() < 0.1) G.P.spawn({ x: s.rod[0], y: W.WATER + 0.05, z: s.rod[1], life: 0.6, s0: 0.05, s1: 0.25, col: [1, 1, 1], a: 0.6, add: true });
      }
      e.cx = e.hx; e.cz = e.hz; e.cyy = fy; e.cy = e.hyaw; r.wcx = e.cx; r.wcz = e.cz;
      return true;
    }
  };

  /* ---------- 老秦：修车厂工位日常（#200，dot 提案） ----------
     车间本地坐标（garage.js：x 横跨宽度 ±9，z 进深 −7 后墙 … +7 卷闸门）。柜台在门里右手边；工具墙是后墙右半边的挂板；
     举升机两台在 x = ±4.4，人站在车身外侧、立柱和车之间，抬头伸手检查车底。 */
  const QS = { counter: [1.2, 4.6, 0.5], wall: [1.3, -5.45, Math.PI], bayR: [3.0, 1.0, Math.PI / 2], bayL: [-3.0, 1.0, -Math.PI / 2], door: [0.3, 6.3, Math.PI] };
  const QVIA = { bayR: [1.4, 1.0], bayL: [-0.2, 1.0] };
  const QW = 1.5, QSAY = {
    take: [tt('先拿扳手', 'Grabbing the wrench')], lift: [tt('我看看底盘', 'Let’s see the underside'), tt('这颗螺丝得紧一紧', 'This bolt needs a turn')], back: [tt('扳手放回原处', 'Wrench back where it lives')], wait: [tt('稍等，我把这下拧完', 'One sec, let me finish this turn')]
  };
  const Q = R.qin = { lx: QS.door[0], lz: QS.door[1], yaw: QS.door[2], q: [], i: 0, t: 0, bay: 0, wrench: false, talk: false, walkT: 0, moving: false, k: 'door', log: [], said: 0 };
  const qgo = (to, via) => ({ k: 'go', path: (via ? [via] : []).concat([[to[0], to[1]]]) });
  function qcycle() {
    const bay = (Q.bay++ % 2) ? 'bayL' : 'bayR';
    return [qgo(QS.counter), { k: 'do', what: 'counter', dur: 7 + (Q.bay % 3) }, qgo(QS.wall), { k: 'do', what: 'take', dur: 2.4, yaw: QS.wall[2] },
      qgo(QS[bay], QVIA[bay]), { k: 'do', what: 'lift', dur: 9, yaw: QS[bay][2], bay }, qgo(QS.wall, QVIA[bay]), { k: 'do', what: 'back', dur: 2, yaw: QS.wall[2] }];
  }
  Object.assign(R, {
    qinPos() { return G.Gar.toWorld(Q.lx, Q.lz); },
    qinYaw() { return G.W.GAR.yaw + Q.yaw; },
    qinStep() { const s = Q.q[Q.i]; return s ? (s.k === 'go' ? 'walk' : s.what) : Q.k; },
    qinTick(dt, live) {
      const Gar = G.Gar;
      if (!Gar.isOpen() || Gar.rolling()) { Q.lx = QS.door[0]; Q.lz = QS.door[1]; Q.yaw = QS.door[2]; Q.q = []; Q.i = 0; Q.k = Gar.isOpen() ? 'roll' : 'closed'; Q.wrench = false; Q.talk = false; Q.moving = false; return; }
      if (!live) return;
      const closing = G.S.clock > 18 - 0.25 - 0.45;   // 卷闸门 17:45 开始往下放：提前走到门口
      if (closing && Q.k !== 'close') { Q.k = 'close'; Q.q = [qgo(QS.door, Q.lz < 0 ? [1.2, 1.0] : null), { k: 'do', what: 'close', dur: 1e9, yaw: QS.door[2] }]; Q.i = 0; Q.t = 0; Q.wrench = false; }
      if (!Q.q[Q.i]) { Q.q = qcycle(); Q.i = 0; Q.t = 0; Q.k = 'work'; }
      const s = Q.q[Q.i]; Q.moving = false;
      if (s.k === 'go') {
        const tg = s.path[0], dx = tg[0] - Q.lx, dz = tg[1] - Q.lz, d = Math.hypot(dx, dz);
        const Me = G.Me, ml = Gar.toLocal(Me.x, Me.z), inWay = Me.mode !== 'drive' && d > 0.05 && Math.hypot(ml[0] - (Q.lx + dx / d * 0.6), ml[1] - (Q.lz + dz / d * 0.6)) < 0.6;   // 你挡在前面：等一下（最多 3 秒）
        if (!inWay) Q.bw = 0;
        if (d < 0.05) { s.path.shift(); if (!s.path.length) this.qinNext(); }
        else if (!inWay || (Q.bw = (Q.bw || 0) + dt) > 3) { const st = Math.min(d, QW * dt); Q.lx += dx / d * st; Q.lz += dz / d * st; Q.yaw += G.angDiff(Q.yaw, Math.atan2(dx, dz)) * Math.min(1, dt * 8); Q.walkT += dt * 8; Q.moving = true; }
      } else {
        Q.t += dt; if (s.yaw != null) Q.yaw += G.angDiff(Q.yaw, s.yaw) * Math.min(1, dt * 5);
        if (s.what === 'lift' && ((Q.t * 3) | 0) !== Q.kk) { Q.kk = (Q.t * 3) | 0; if (Q.t > 1.5 && Q.t < s.dur - 1.5 && Q.kk % 2) { const h = Gar.toWorld(Q.lx + Math.sin(Q.yaw) * 0.5, Q.lz + Math.cos(Q.yaw) * 0.5); R.fx(h[0], G.W.GAR.h + 1.55, h[1], [1, 0.85, 0.4], 2); } }
        if (Q.t >= s.dur) this.qinNext();
      }
    },
    qinNext() {
      const s = Q.q[Q.i]; if (s && s.k === 'do') { if (s.what === 'take') Q.wrench = true; if (s.what === 'back') Q.wrench = false; Q.log.push(s.what); if (Q.log.length > 40) Q.log.shift(); }
      Q.i++; Q.t = 0;
      if (Q.talk && G.Gar.isOpen()) { Q.talk = false; const Me = G.Me, m = this.qinPos(); if (Me.mode !== 'drive' && Math.hypot(Me.x - m[0], Me.z - m[1]) < 4.5) G.Gar.openPanel(); }
    },
    // 找老秦师傅：手上这一下（取扳手、检查车底、放扳手）做完再回应；走路或在柜台时马上回应
    qinTalk() {
      const s = Q.q[Q.i], busy = s && s.k === 'do' && (s.what === 'take' || s.what === 'lift' || s.what === 'back');
      if (!busy) { G.Gar.openPanel(); return 'now'; }
      if (!Q.talk) { Q.talk = true; Q.t = Math.max(Q.t, s.dur - 1.4); const m = this.qinPos(); G.UI.sayAt(() => [m[0], G.W.GAR.h + 1.9, m[1]], QSAY.wait[0], 1.4); }
      return 'after';
    },
    qinFace(Me) { const s = Q.q[Q.i]; return !Q.moving && (!s || (s.k === 'do' && (s.what === 'counter' || s.what === 'close'))) || Q.talk; },
    qinPose(t) {
      const s = Q.q[Q.i];
      if (Q.moving) { const w = Math.sin(Q.walkT); return { legL: w * 0.55, legR: -w * 0.55, bob: Math.abs(Math.cos(Q.walkT)) * 0.025, handL: [0.31, 0.36, w * 0.16], handR: Q.wrench ? [-0.3, 0.42, 0.15] : [-0.31, 0.36, -w * 0.16] }; }
      if (s && s.k === 'do') {
        if (s.what === 'take' || s.what === 'back') { const k = Math.sin(clamp(Q.t / s.dur, 0, 1) * Math.PI); return { headPitch: -0.2, handR: [-0.2, 0.7 + k * 0.75, 0.3 + k * 0.15], handL: [0.31, 0.36, 0.02] }; }
        // v0.11 打磨（#228）：原来头后仰 0.55、两手并在脸前，从门口看只剩后脑勺的灰头发和橙帽子，像举着个箱子。
        // 现在头少仰一点、朝门口偏；只有里侧（背着门口）那只手举到车底，靠门口的那只手放低在胸前，脸前面没有胳膊。扳手一直在右手：右手在里侧就举着拧，在外侧就拿在胸前
        if (s.what === 'lift') { const w = Math.max(0, Math.sin(t * 9)) * 0.08, dr = s.yaw > 0;   // dr：面朝 +x（右工位），这时右手靠门口
          return { headPitch: -0.3, headYaw: dr ? -0.55 : 0.55, handL: dr ? [0.3, 1.4, 0.34] : [0.3, 0.78, 0.26], handR: dr ? [-0.3, 0.78 + w * 0.5, 0.26] : [-0.3, 1.4 + w, 0.34] }; }
      }
      return { handR: [-0.32, 0.55, 0.12], headYaw: Math.sin(t * 3) * 0.2, bob: Math.sin(t * 9) * 0.008 };
    }
  });
})();
