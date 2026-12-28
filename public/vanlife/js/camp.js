/* campEmpire · 布置营地（用户 2026-12-28：「可以，先做挪营地里的物件」）：野餐桌、柴堆、五棵树、四根灯杆能挪，串灯跟着灯杆重新连。
   - 点一下野餐桌或柴堆进来：镜头升高，山谷的时间停住；按住东西拖走，放不下变红、松手退回原位；拖空地平移，滚轮或双指缩放。
   - 不多画一次：东西还在静态大网格里，挪的时候直接改写自己那一段顶点（W.PROPS 在 world.js 里登记）。
   - 不能放：路上、车位里外、露营者和小动物走的路、火塘边、圣诞地图包的摆设、别的东西上。灯绳不许横过车道和车位（车顶会穿过去）。
   - 存档 S.camp = { 编号: [x, z, 转角] }，只记挪过的；读档时再验一遍，放不下的回原位。不花金币，不影响来客和收入。 */
'use strict';
(function () {
  const M = G.M, clamp = G.clamp, damp = G.damp, TAU = Math.PI * 2, SPAN = 15;
  const KIND = {
    table: { r: 1.3, far: 25, turn: 1, y: 0.6, rw: 1.2, rh: 0.7, top: 1.3, name: () => tt('野餐桌', 'Picnic table') },
    logs: { r: 0.8, far: 25, turn: 1, y: 0.4, rw: 0.7, rh: 0.5, top: 1, name: () => tt('柴堆', 'Woodpile') },
    tree: { r: 0.7, far: 34, turn: 1, van: 1.4, y: 2.4, rw: 1.4, rh: 2.4, top: 8, name: () => tt('树', 'Tree') },
    pole: { r: 0.3, far: 25, turn: 0, y: 1.7, rw: 0.5, rh: 1.7, top: 3.6, name: () => tt('灯杆', 'Light pole') },
  };
  const $ = (i) => document.getElementById(i), P = () => G.W.PROPS || {}, list = () => Object.values(P());
  const send = (ev) => { if (G.Away && G.Away.send) G.Away.send(ev); };
  const segD = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); };
  const inPitch = (x, z, mx, mz) => G.W.pitches.some(q => Math.abs(x - q.x) < 3.7 + mx && Math.abs(z - q.z) < 1.75 + mz);

  /* ---------- 改写顶点 ---------- */
  let seg0 = null, bulbNow = null;
  // 分段剔除的包围盒：这一段原来的盒子，并上现在落在里面的顶点
  function grow(v0, v1, d) {
    const sg = G.W.mesh.seg; if (!sg) return; if (!seg0) seg0 = sg.slice();
    for (let o = 0; o < sg.length; o += 8) {
      const a = Math.max(sg[o], v0), b = Math.min(sg[o] + sg[o + 1], v1); if (a >= b) continue;
      const lo = [0, 1, 2].map(k => sg[o + 2 + k] - sg[o + 5 + k]), hi = [0, 1, 2].map(k => sg[o + 2 + k] + sg[o + 5 + k]);
      for (let i = (a - v0) * 10; i < (b - v0) * 10; i += 10) for (let k = 0; k < 3; k++) { if (d[i + k] < lo[k]) lo[k] = d[i + k]; if (d[i + k] > hi[k]) hi[k] = d[i + k]; }
      for (let k = 0; k < 3; k++) { sg[o + 2 + k] = (lo[k] + hi[k]) / 2; sg[o + 5 + k] = (hi[k] - lo[k]) / 2; }
    }
  }
  function boxes() { if (seg0) G.W.mesh.seg.set(seg0); for (const p of list()) if (p.now) grow(p.v0, p.v1, p.now); if (bulbNow) grow(G.W.BULBV[0], G.W.BULBV[1], bulbNow); }
  function upload(v0, d) { const gl = G.R.gl; if (!gl) return; gl.bindBuffer(gl.ARRAY_BUFFER, G.W.mesh.vbo); gl.bufferSubData(gl.ARRAY_BUFFER, v0 * 40, d); gl.bindBuffer(gl.ARRAY_BUFFER, null); }
  function write(p, bad) {
    const W = G.W, d = p.data.slice(), r = p.rot, c = Math.cos(r), s = Math.sin(r), dy = W.h(p.x, p.z) - W.h(p.x0, p.z0);
    for (let i = 0; i < d.length; i += 10) {
      const x = d[i] - p.x0, z = d[i + 2] - p.z0, nx = d[i + 3], nz = d[i + 5];
      d[i] = p.x + x * c + z * s; d[i + 2] = p.z - x * s + z * c; d[i + 1] += dy; d[i + 3] = nx * c + nz * s; d[i + 5] = -nx * s + nz * c;
    }
    p.now = d; if (p.tree) p.tree.data = d;
    let u = d; if (bad) { u = d.slice(); for (let i = 0; i < u.length; i += 10) { u[i + 6] = 0.5 + u[i + 6] * 0.45; u[i + 7] *= 0.3; u[i + 8] *= 0.28; } }
    upload(p.v0, u); grow(p.v0, p.v1, d); if (p.kind === 'pole') strings(bad);
  }
  // 串灯：四根灯杆之间各七只灯泡，中间垂下来 0.6 m（和 world.js 建的时候同一条式子）
  const poles = () => [0, 1, 2, 3].map(i => P()['pole' + i]);
  function strings(bad) {
    const W = G.W, B = W.BULBV, L = poles(), d = B[2].slice(), n = d.length / 28; let j = 0;   // 28 只灯泡，每只的顶点数一样多
    for (let k = 0; k < 4; k++) { const a = L[k], b = L[(k + 1) % 4];
      for (let i = 1; i < 8; i++, j++) {
        const at = (ax, az, bx, bz) => { const t = i / 8; return [G.lerp(ax, bx, t), G.lerp(W.h(ax, az), W.h(bx, bz), t) + 3.3 - Math.sin(t * 3.14) * 0.6, G.lerp(az, bz, t)]; };
        const o = at(a.x0, a.z0, b.x0, b.z0), q = at(a.x, a.z, b.x, b.z);
        for (let v = j * n; v < (j + 1) * n; v += 10) { d[v] += q[0] - o[0]; d[v + 1] += q[1] - o[1]; d[v + 2] += q[2] - o[2]; if (bad) { d[v + 7] *= 0.35; d[v + 8] *= 0.35; } }
        W.bulbs[j] = q;
      } }
    bulbNow = d; upload(B[0], d); grow(B[0], B[1], d);
  }
  // 放到 (x, z)：顶点、碰撞圆、树表一起搬
  function settle(p) { const W = G.W; for (const o of p.circles) W.moveCircle(o, p.x, p.z); if (p.tree) W.moveTree(p.tree, p.x, p.z, W.h(p.x, p.z)); if (p.kind === 'logs') wood = null; }

  /* ---------- 能不能放 ---------- */
  // 露营者和小动物走的路、站的地方：[x, z, 半径]
  function spots() {
    const W = G.W, X = G.Xmas, F = W.FIRE, L = [[F.x, F.z, 4.6], [W.HOOK.x - 0.8, W.HOOK.z - 0.75, 0.9], [W.DRAIN.x, W.DRAIN.z, 0.8], [W.JAR.x, W.JAR.z, 1.1], [5.2, -22, 1.9], [5.2, -14, 1.9], [-5.6, -24, 0.6]];
    if (X) { L.push([X.TREE.x, X.TREE.z, X.TREE.r + 0.3], [X.HOME.x, X.HOME.z, 1.2], [X.HOME.x + X.HITCH, X.HOME.z, 1.4], [X.SLEIGH.x, X.SLEIGH.z, 1.5]); for (const h of X.HERD) L.push([h.x, h.z, 0.9]); for (const m of X.MEN) L.push([m.x, m.z, 0.7]); for (const c of X.CANES) L.push([c[0], c[1], 0.4]); }
    return L;
  }
  const loop = [[3.3, 17], [9, 17.6], [9.5, 32.2], [-9.5, 32.2], [-9, 17.6], [-3.3, 17]];
  /** 放得下返回 ''，放不下返回原因 */
  function why(p, x = p.x, z = p.z, people = true) {
    const W = G.W, K = KIND[p.kind], r = K.r, home = Math.hypot(x - p.x0, z - p.z0) < 0.01, blocked = tt('这里有东西挡着。', 'Something is in the way here.');
    if (!home) {   // 原来的位置总是放得回去（有一棵松树本来就离路近）
    if (Math.hypot(x, z - 8) > K.far) return tt('离营地太远了。', 'Too far from camp.');
    if (Math.abs(x) < 4.1 + r && z > -45 && z < 17.6) return tt('这里要走车和走人。', 'Cars and people pass here.');
    if (W.roadDist(x, z) < W.ROADHW + 0.5 + r) return tt('这里是路。', 'This is the road.');
    if (inPitch(x, z, 0.5 + r + (K.van || 0) * 0.5, 1.7 + r * 0.5 + (K.van || 0) * 0.3)) return tt('离车位太近，车进不来。', 'Too close to a pitch; vans could not get in.');
    for (const q of spots()) if (Math.hypot(x - q[0], z - q[1]) < q[2] + r) return blocked;
    for (let i = 1; i < loop.length; i++) if (segD(x, z, loop[i - 1], loop[i]) < 0.35 + r) return tt('露营者从这里散步。', 'Campers stroll through here.');
    if (G.Pets && G.Pets.EDGES) for (const [a, b] of G.Pets.EDGES) if (segD(x, z, G.Pets.NODES[a], G.Pets.NODES[b]) < 0.25 + r) return tt('猫和狗从这里走。', 'The cat and dog walk here.');
    }
    for (const o of p.circles) W.dropCircle(o); const q = W.push(x, z, r); for (const o of p.circles) W.keepCircle(o);
    if (Math.abs(q[0]) + Math.abs(q[1]) > 0.01) return blocked;
    if (people) {
      const near = (a, b, m) => Math.hypot(x - a, z - b) < m + r, C = G.Car, s = Math.sin(C.yaw), c = Math.cos(C.yaw);
      for (const k of [-1.9, 0, 1.9]) if (near(C.x + s * k, C.z + c * k, 1.3)) return tt('你的车停在这儿。', 'Your van is parked here.');
      if (G.Me.mode !== 'drive' && near(G.Me.x, G.Me.z, 0.5)) return tt('你自己站在这儿。', 'You are standing here.');
      for (const e of G.Guests.list) if (e.st !== 'empty' && e.hx != null && near(e.hx, e.hz, 0.5)) return tt('有人在这儿。', 'Someone is here.');
    }
    if (p.kind === 'pole') { const L = poles().map(o => o === p ? [x, z] : [o.x, o.z]);
      for (let k = 0; k < 4; k++) { const a = L[k], b = L[(k + 1) % 4], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (d > SPAN) return tt('灯绳不够长。', 'The string of lights is too short.'); if (d < 1.5) return tt('两根灯杆太近了。', 'Two poles are too close.');
        for (let i = 0; i <= 12; i++) { const u = G.lerp(a[0], b[0], i / 12), v = G.lerp(a[1], b[1], i / 12); if ((Math.abs(u) < 3.6 && v < 18.4) || inPitch(u, v, 0.4, 0.5)) return tt('灯绳会刮到车顶。', 'The lights would scrape van roofs.'); } } }
    return '';
  }

  /* ---------- 露营者抱柴站的位置 ---------- */
  let wood = null;
  function woodSpot() {
    const p = P().logs; if (!p || (p.x === p.x0 && p.z === p.z0)) return null; if (wood) return wood;
    const F = G.W.FIRE, a0 = Math.atan2(F.x - p.x, F.z - p.z); let best = null;
    for (let i = 0; i < 12; i++) { const a = a0 + (i % 2 ? -1 : 1) * Math.ceil(i / 2) / 12 * TAU, x = p.x + Math.sin(a) * 1.5, z = p.z + Math.cos(a) * 1.5, q = G.W.push(x, z, 0.36); if (Math.abs(q[0]) + Math.abs(q[1]) < 0.01) { best = { x, z, yaw: a + Math.PI }; break; } }
    return wood = best || { x: p.x + Math.sin(a0) * 1.5, z: p.z + Math.cos(a0) * 1.5, yaw: a0 + Math.PI };
  }

  /* ---------- 镜头和屏幕上的点 ---------- */
  let cam = null, W2 = 1, H2 = 1;
  const FOV = 0.7, PITCH = 1.02;
  const basis = () => { const f = [cam.target[0] - cam.pos[0], cam.target[1] - cam.pos[1], cam.target[2] - cam.pos[2]], l = Math.hypot(...f); for (let i = 0; i < 3; i++) f[i] /= l; const n = Math.hypot(f[0], f[2]), s = [-f[2] / n, 0, f[0] / n]; return { f, s, u: [s[1] * f[2] - s[2] * f[1], s[2] * f[0] - s[0] * f[2], s[0] * f[1] - s[1] * f[0]] }; };
  // 屏幕上这一点落在地上哪里
  function ground(px, py) {
    if (!cam) return null; const cv = G.R.canvas; W2 = cv.clientWidth; H2 = cv.clientHeight; const b = basis(), k = Math.tan(FOV / 2), nx = (px / W2 * 2 - 1) * k * W2 / H2, ny = (1 - py / H2 * 2) * k;
    const d = [0, 1, 2].map(i => b.f[i] + b.s[i] * nx + b.u[i] * ny); if (d[1] > -0.05) return null; let y = G.W.h(C.cx, C.cz), x = 0, z = 0;
    for (let i = 0; i < 4; i++) { const t = (y - cam.pos[1]) / d[1]; x = cam.pos[0] + d[0] * t; z = cam.pos[2] + d[2] * t; y = G.W.h(x, z); }
    return [x, z];
  }
  function pickAt(px, py, touch) {
    let best = null, bd = 1e9; for (const p of list()) {
      const K = KIND[p.kind], y = G.W.h(p.x, p.z) + K.y, a = G.R.project(p.x, y, p.z), b = G.R.project(p.x, y + 1, p.z); if (!a || !b) continue;
      const u = Math.max(4, Math.hypot(b[0] - a[0], b[1] - a[1])) * 1.6, m = touch ? 26 : 14, q = ((px - a[0]) / Math.max(m, K.rw * u)) ** 2 + ((py - a[1]) / Math.max(m, K.rh * u)) ** 2; if (q <= 1 && q < bd) { bd = q; best = p; } }
    return best;
  }

  /* ---------- 布置 ---------- */
  const save = () => { const o = {}; for (const p of list()) if (p.x !== p.x0 || p.z !== p.z0 || p.rot) o[p.id] = [Math.round(p.x * 100) / 100, Math.round(p.z * 100) / 100, Math.round(p.rot * 1000) / 1000]; G.S.camp = Object.keys(o).length ? o : null; if (G.save) G.save(); };
  let hold = null, tip = '', sure = 0, treeMoved = false;
  const C = G.Camp = {
    on: false, sel: null, hover: null, cx: 0, cz: 12, dist: 34, why, ground, woodSpot, KIND,
    /** 开机：把存档里挪过的摆好；放不下的（比如以后地图改了）回原位 */
    boot() {
      const o = G.S.camp, L = o && typeof o === 'object' ? list().filter(p => Array.isArray(o[p.id]) && o[p.id].length === 3 && o[p.id].every(Number.isFinite)) : [];
      if (!L.length) return; for (const p of L) { [p.x, p.z, p.rot] = o[p.id]; settle(p); }
      for (let n = 0; n < 2; n++) for (const p of L) if (why(p, p.x, p.z, false)) { p.x = p.x0; p.z = p.z0; p.rot = 0; settle(p); }
      for (const p of L) write(p);
    },
    can() { const Me = G.Me; return G.playing && !this.on && !G.UI.modal && !G.Act && !Me.tr && Me.mode === 'walk' && G.W.inCamp(Me.x, Me.z) && !(G.Away && G.Away.shooting) && !G.snapReq; },
    entries() {
      const say = tt('挪营地里的东西', 'Move things around camp');
      return ['table', 'logs'].map(id => { const p = P()[id], K = KIND[id]; return p && { id: 'camp-' + id, x: p.x, z: p.z, y: K.y, rw: K.rw, rh: K.rh, r: K.r + 0.15, top: K.top, label: say, hi: () => G.A.play('pop'), reach: 30, run: () => this.start(id) }; }).filter(Boolean);
    },
    prompts(cand) { const p = P().table, Me = G.Me; if (!p || !this.can()) return; const d = Math.hypot(p.x - Me.x, p.z - Me.z); if (d < 3) cand.push([d + 1, { k: 'E', t: tt('挪营地里的东西', 'Move things around camp'), s: tt('布置', 'Arrange'), fn: () => this.start('table') }]); },
    start(id) {
      if (!this.can()) return false; const p = P()[id] || P().table;
      this.on = true; this.sel = p; { const v = G.R.canvas; this.cx = v && v.clientWidth < v.clientHeight ? p.x * 0.7 : 0; } this.cz = 20; this.dist = 43;   // 桌子、柴堆、四根灯杆一眼都看得到；手机竖屏放不下，从点的那件看起
      cam = null; hold = null; sure = 0; treeMoved = false; tip = ''; if (G.Poke) G.Poke.go = null;
      for (const t of G.W.shaking) if (t.sh) t.sh.t = 99;   // 正在晃的树先停稳
      document.body.classList.add('camping'); bar(); send('vl_camp_open'); return true;
    },
    stop() {
      if (!this.on) return; if (hold) this.drop(); this.on = false; this.sel = this.hover = null; document.body.classList.remove('camping'); G.R.outline = null; G.Cam.snap = true; boxes(); save();
      const SQ = treeMoved && G.Pets && G.Pets.ready() && G.Pets.sq(); if (SQ && SQ.trees.some(t => list().some(p => p.tree === t))) G.Pets.reset();   // 松鼠住的树搬走了：重新挑树
      G.UI.dirty = true;
    },
    pan(dx, dy) { if (hold || !cam) return; const b = basis(), k = 2 * this.dist * Math.tan(FOV / 2) / Math.max(1, H2), fl = Math.hypot(b.f[0], b.f[2]); this.cx = clamp(this.cx - b.s[0] * dx * k + b.f[0] / fl * dy * k, -24, 24); this.cz = clamp(this.cz - b.s[2] * dx * k + b.f[2] / fl * dy * k, -20, 34); },
    zoom(k) { this.dist = clamp(this.dist * k, 16, 60); },
    view(dt) {
      const cv = G.R.canvas; W2 = cv.clientWidth; H2 = Math.max(1, cv.clientHeight); const ak = clamp(1.15 / (W2 / H2), 1, 1.9), d = this.dist * ak, y = G.W.h(this.cx, this.cz), want = { pos: [this.cx, y + Math.sin(PITCH) * d, this.cz - Math.cos(PITCH) * d], target: [this.cx, y, this.cz] };
      if (!cam) cam = { pos: want.pos.slice(), target: want.target.slice() }; else for (let i = 0; i < 3; i++) { cam.pos[i] = damp(cam.pos[i], want.pos[i], 14, dt); cam.target[i] = damp(cam.target[i], want.target[i], 14, dt); }
      if (sure > 0 && (sure -= dt) <= 0) bar();
      return { pos: cam.pos.slice(), target: cam.target.slice(), fov: FOV, near: 0.5, focus: [this.cx, y, this.cz], shadowExt: 60 };
    },
    // 描边：点一点（poke.js）每帧会清掉描边和光标，这个在它之后跑
    mark() {
      const p = hold ? hold.p : this.hover || this.sel; if (p) { const K = KIND[p.kind], gy = G.W.h(p.x, p.z); G.R.outline = { x: p.x, z: p.z, r: p.kind === 'tree' ? 3 : K.r + 0.25, y0: gy + 0.07, y1: gy + K.top, a: p === this.sel || hold ? 0.85 : 0.5, w: hold ? 1.6 : 1 }; } else G.R.outline = null;
      const cv = G.Poke && G.Poke.cv, w = hold ? 'grabbing' : this.hover ? 'grab' : ''; if (cv && cv.style.cursor !== w) cv.style.cursor = w;
    },
    grab(p, at) { this.sel = p; hold = { p, x: p.x, z: p.z, dx: at ? p.x - at[0] : 0, dz: at ? p.z - at[1] : 0, bad: '', moved: false }; sure = 0; tip = ''; G.A.play('pop'); bar(); },
    drag(x, z) { if (!hold) return ''; const p = hold.p, nx = x + hold.dx, nz = z + hold.dz; if (!hold.moved && Math.hypot(nx - p.x, nz - p.z) < 0.15) return hold.bad; hold.moved = true; p.x = nx; p.z = nz; const b = why(p); write(p, !!b); if (b !== hold.bad) { hold.bad = b; tip = b; bar(); } return b; },
    // 松手：放得下就放，放不下退回拿起来的地方
    drop() {
      if (!hold) return false; const h = hold, p = h.p, bad = h.moved ? why(p) : ''; hold = null; if (!h.moved) { bar(); return false; }
      if (bad) { p.x = h.x; p.z = h.z; tip = bad + tt('放回原处了。', ' Put back.'); G.A.play('tick'); } else { tip = ''; G.A.play('wood'); }
      write(p); settle(p); if (!bad) this.moved(p); bar(); return !bad;
    },
    moved(p) { if (p.tree) treeMoved = true; const u = G.S.ui = G.S.ui || {}; if (!u.campMoved) { u.campMoved = 1; send('vl_camp_move'); } save(); },
    turn() { const p = this.sel; if (!p || !KIND[p.kind].turn) return false; p.rot = (p.rot + Math.PI / 8) % TAU; write(p); this.moved(p); G.A.play('tick'); return true; },
    nudge(dx, dz) { const p = this.sel; if (!p) return false; const x = p.x, z = p.z, b = basis(); p.x += b.s[0] * dx * 0.25; p.z += dz * 0.25; const bad = why(p); if (bad) { p.x = x; p.z = z; tip = bad; bar(); return false; } tip = ''; write(p); settle(p); this.moved(p); bar(); return true; },
    // 恢复原样：再点一次才算
    reset() { if (sure <= 0) { sure = 4; bar(); return false; } sure = 0; for (const p of list()) { if (p.tree && (p.x !== p.x0 || p.z !== p.z0)) treeMoved = true; p.x = p.x0; p.z = p.z0; p.rot = 0; settle(p); write(p); } save(); tip = tt('都放回原来的地方了。', 'Everything is back where it was.'); G.A.play('chime'); bar(); return true; },
    next(d) { const L = list(), i = L.indexOf(this.sel); this.sel = L[(i + d + L.length) % L.length]; tip = ''; bar(); },
    key(k) { if (k === 'Escape' || k === 'Enter' || k === 'e') this.stop(); else if (k === 'r') this.turn(); else if (k === 'n') this.next(1); else if (k === 'ArrowLeft' || k === 'a') this.nudge(-1, 0); else if (k === 'ArrowRight' || k === 'd') this.nudge(1, 0); else if (k === 'ArrowUp' || k === 'w') this.nudge(0, 1); else if (k === 'ArrowDown' || k === 's') this.nudge(0, -1); },
    bind(cv) {
      let id = null; const xy = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
      cv.addEventListener('pointerdown', (e) => { if (!this.on || id !== null) return; const q = xy(e), p = pickAt(q[0], q[1], e.pointerType !== 'mouse'); if (p) { id = e.pointerId; this.grab(p, ground(q[0], q[1])); } });
      cv.addEventListener('pointermove', (e) => { if (!this.on) return; const q = xy(e); if (hold && e.pointerId === id) { const g = ground(q[0], q[1]); if (g) this.drag(g[0], g[1]); } else if (e.pointerType === 'mouse' && !e.buttons) { this.hover = pickAt(q[0], q[1], false); } });
      const up = (e) => { if (e.pointerId !== id) return; id = null; if (this.on && hold) this.drop(); }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    },
    info() { const o = {}; for (const p of list()) o[p.id] = [p.x, p.z, p.rot]; return { on: this.on, sel: this.sel && this.sel.id, at: o, tip }; }
  };
  function bar() {
    const el = $('campBar'); if (!el || !C.on) return; const p = C.sel, K = p && KIND[p.kind];
    const f = document.activeElement && document.activeElement.id;
    el.innerHTML = '<p id="campTip" aria-live="polite"' + (tip ? ' class="bad"' : '') + '>' + (tip || (K ? '<b>' + K.name() + '</b> ' : '') + kb(tt('按住拖到想放的地方；拖空地看别处，滚轮缩放。', 'Drag it where you like. Drag empty ground to look around, scroll to zoom.'), tt('按住拖到想放的地方；拖空地看别处，双指缩放。', 'Drag it where you like. Drag empty ground to look around, pinch to zoom.'))) + '</p><div class="cb">' +
      '<button class="sub" id="campTurn"' + (K && K.turn ? '' : ' disabled') + '>' + tt('转一下', 'Turn') + '</button><button class="sub" id="campReset">' + (sure > 0 ? tt('确定放回？', 'Sure?') : tt('恢复原样', 'Put all back')) + '</button><button class="go" id="campDone">' + tt('摆好了', 'Done') + '</button></div>';
    $('campTurn').onclick = () => C.turn(); $('campReset').onclick = () => C.reset(); $('campDone').onclick = () => C.stop(); if (/^camp(Turn|Reset|Done)$/.test(f || '')) { const b = $(f); if (b && b.focus) b.focus(); }
  }
})();
