/* Vanilo · 篝火弹吉他（#154 第 0 步，用户 2026-12-07 同意）
   火塘西边木箱上靠着一把营地公用的吉他。走过去按 E「弹一会儿」：坐到西边那根原木上抱起吉他。
   不做节奏游戏、不判对错，也没有和弦按键：坐下就自己弹。平时慢慢拨分解和弦；穿着圣诞老人装扮时弹《Jingle Bells》。
   声音全部用 WebAudio 现场合成（Karplus-Strong 拨弦），不用录音；走 G.A.master，所以 M 静音同样生效。
   弹着的时候，附近空闲的露营者有机会走过来坐下听（最多 3 人，黄昏和夜里来得多）；停下后待一小会儿再各自回去。
   不给金币、不加经验、不改停车费；路书留一行。统计：vl_guitar_start、vl_guitar_listeners_<0|1|2|3plus>（只走 away.js 的 send）。
   动作打磨（用户 2026-12-12「弹吉他左手把位要移动；眼睛偶尔要看左手把位」）：左手按和弦在琴颈上换把位（滑过去，不是瞬移）；
   平时抬头看前面 / 听众，隔几秒低头往左看一眼把位再抬起来；上身跟着拍子轻轻晃。间隔用自己的随机序列（G.rng），不动 G.random。
   听众复用 acts.js 的画法（e.act 上挂一个 listen 对象：走路 / 坐下 / 回去），露营者被占用时不开走、不去观光（game.js 原有规则）。 */
'use strict';
(function () {
  const M = G.M, rnd = () => G.random();
  const tau = Math.PI * 2;

  /* ---------- 和弦：G、C、D、Em（I–IV–V–vi，通用和声，不是哪首曲子）。频率从低音弦到高音弦 ---------- */
  const CHORDS = [
    { n: 'G', f: [98.0, 123.47, 146.83, 196.0, 246.94, 392.0] },
    { n: 'C', f: [130.81, 164.81, 196.0, 261.63, 329.63] },
    { n: 'D', f: [146.83, 220.0, 293.66, 369.99] },
    { n: 'Em', f: [82.41, 123.47, 164.81, 196.0, 246.94, 329.63] }
  ];
  const AUTO = [0, 3, 1, 2];   // 不按的时候自己走的和弦顺序：G → Em → C → D
  const STEP = 0.34;           // 分解和弦一拍的秒数（慢慢拨）

  /* ---------- 《Jingle Bells》（James Pierpont，1857，公有领域）：G 大调，4/4。先弹副歌（最好认），再弹主歌，循环 ----------
     每小节 = [和弦序号, '音名+拍数 …']；o 是低八度的 D、E、F#，+ 是高八度的 E */
  const NOTE = { Do: 293.66, Eo: 329.63, Fo: 369.99, G: 392.0, A: 440.0, B: 493.88, C: 523.25, D: 587.33, 'E+': 659.26 };
  const CHORUS_A = [[0, 'B1 B1 B2'], [0, 'B1 B1 B2'], [0, 'B1 D1 G1.5 A.5'], [0, 'B4'], [1, 'C1 C1 C1.5 C.5'], [0, 'C1 B1 B1 B.5 B.5']];
  const JINGLE = CHORUS_A.concat([[2, 'B1 A1 A1 B1'], [2, 'A2 D2']], CHORUS_A, [[2, 'D1 D1 C1 A1'], [0, 'G4']],
    [[0, 'Do1 B1 A1 G1'], [0, 'Do3 Do.5 Do.5'], [0, 'Do1 B1 A1 G1'], [1, 'Eo4'], [1, 'Eo1 C1 B1 A1'], [2, 'Fo4'], [2, 'D1 D1 C1 A1'], [0, 'B4'],
      [0, 'Do1 B1 A1 G1'], [0, 'Do4'], [0, 'Do1 B1 A1 G1'], [1, 'Eo3 Eo1'], [1, 'Eo1 C1 B1 A1'], [2, 'D1 D1 D1 D1'], [2, 'E+1 D1 C1 A1'], [0, 'G2 D2']]);
  // 展开成按拍排好的事件：m 旋律，b 低音（第 1 拍），h 和弦内音（第 3 拍，轻轻垫着），s 这一段的落点扫一下和弦
  const SONG = (() => {
    const ev = []; JINGLE.forEach(([c, line], bar) => {
      const f = CHORDS[c].f, end = bar === 15 || bar === 31; let at = bar * 4;
      if (end) ev.push({ at, k: 's', c, bar }); else ev.push({ at, k: 'b', f: [f[0]], c, bar });
      ev.push({ at: at + 2, k: 'h', f: [f[1], f[2]], c, bar });
      for (const w of line.split(' ')) { const [, n, d] = /^(Do|Eo|Fo|E\+|[GABCD])([\d.]+)$/.exec(w); ev.push({ at, k: 'm', n, f: [NOTE[n]], c, bar }); at += +d; }
    });
    return { ev: ev.sort((a, b) => a.at - b.at), len: JINGLE.length * 4 };
  })();
  const AHEAD = 0.12;   // 提前这么多秒把音排进声卡的时钟，掉帧时节拍也是稳的

  /* ---------- 动作（都是提案值） ---------- */
  const GP = [0.02, 0.5, 0.33], GR = 0.22;      // 抱着时吉他在人物本地的位置、琴颈上翘的角度（画琴和算左手位置共用）
  const FRET = [0.33, 0.27, 0.215, 0.3];        // G、C、D、Em 各自的把位：左手在琴颈上的位置（吉他本地 x，没放大前；琴颈从 0.19 到 0.55，琴枕在 0.55 那头）
  const AN = {
    slide0: 0.16, slideK: 0.9,                  // 换把位用时 = 0.16 s + 0.9 s × 距离（最远一次约 0.26 s，赶在下一个音之前到）
    lift: 0.028, emb: 0.03, embP: 0.35,         // 滑的时候手离开指板一点；同一个和弦弹到一半有 35% 的机会挪一小格再回来
    lookMin: 4, lookMax: 10, holdMin: 0.6, holdMax: 1.5, lookW: 11,   // 隔 4～10 秒看一眼把位，停 0.6～1.5 秒；转头用临界阻尼弹簧（约 0.35 秒转到位）
    lookYaw: 0.6, lookYawK: 1.2, lookPitch: 0.48, lookSoon: 3,        // 看把位时头往左转、往下低的角度（手越靠琴头转得越多）；3 秒内本来就要看的话，换把位那一下提前看
    sway: 0.028, twist: 0.03, nod: 0.03         // 上身左右晃、转、点头的幅度（弧度）
  };
  // 右手（#256）：琴面在人物本地 z ≈ 0.413，琴弦 0.43，琴桥 0.432。手（边长 0.12）的中心放到 0.505，整只手都在弦外面；
  // 手臂从琴的上沿搭过来：肘在琴的左上角外侧，小臂从琴面前面垂到音孔，不再从肩膀直着穿过琴身
  const PICK = [-0.07, 0.53, 0.505], ELBOW = [-0.39, 0.765, 0.48];
  let ar = G.rng(15401);
  const fretHand = (g, lift) => [GP[0] + GK * g * Math.cos(GR), GP[1] + GK * g * Math.sin(GR) + 0.042 + lift * 0.012, 0.36 + lift * AN.lift];

  /* ---------- 拨弦合成：Karplus-Strong，一个音生成一次缓存起来 ---------- */
  const Snd = {
    bus: null, cache: {}, ok: false, n: 0,   // n：实际排上的音数（冒烟测试用来核对静音）
    ctx() {
      const A = G.A; if (!A.ctx) A.init(); const c = A.ctx; if (!c || !A.master) return null;
      if (!this.bus) {
        try {
          // 琴身：一点低频共鸣 + 去掉刺耳的高频，再进总音量（静音时总音量为 0）
          const b = this.bus = c.createGain(), body = c.createBiquadFilter(), lp = c.createBiquadFilter(); b.gain.value = 0.42;
          body.type = 'peaking'; body.frequency.value = 190; body.Q.value = 1.1; body.gain.value = 4; lp.type = 'lowpass'; lp.frequency.value = 3400;
          b.connect(body); body.connect(lp); lp.connect(A.master); this.ok = true;
        } catch (e) { this.bus = null; return null; }
      }
      return c;
    },
    buf(c, f) {
      const k = Math.round(f * 10); if (this.cache[k]) return this.cache[k];
      const sr = c.sampleRate, len = Math.floor(sr * 2.6), b = c.createBuffer(1, len, sr), d = b.getChannelData(0);
      // 总延迟 = sr/f；两点平均本身带半个采样的延迟，剩下的用线性插值补
      const P = sr / f - 0.5, N = Math.max(2, Math.floor(P)), fr = P - N;
      const t60 = Math.max(1.2, 3.4 - f / 160), g = Math.exp(-6.9 / (t60 * sr));
      let prev = 0; for (let i = 0; i <= N; i++) { const w = Math.random() * 2 - 1; prev = 0.55 * w + 0.45 * prev; d[i] = prev; }   // 拨片的噪声，先滤软一点
      for (let i = N + 1; i < len; i++) {
        const a0 = 0.5 * (d[i - N] + d[i - N - 1]), a1 = i - N - 2 >= 0 ? 0.5 * (d[i - N - 1] + d[i - N - 2]) : a0;
        d[i] = g * ((1 - fr) * a0 + fr * a1);
      }
      let pk = 0; for (let i = 0; i < len; i++) pk = Math.max(pk, Math.abs(d[i])); const s = pk > 0 ? 0.8 / pk : 1;
      const fade = Math.floor(sr * 0.25); for (let i = 0; i < len; i++) d[i] *= s * (i > len - fade ? (len - i) / fade : 1) * (i < 32 ? i / 32 : 1);
      return (this.cache[k] = b);
    },
    pluck(f, when, vol) {
      if (G.S.mute) return; const c = this.ctx(); if (!c) return;
      try {
        const s = c.createBufferSource(), g = c.createGain(); s.buffer = this.buf(c, f); g.gain.value = vol;
        s.connect(g); g.connect(this.bus); s.start(c.currentTime + 0.01 + (when || 0)); this.n++; s.onended = () => { try { s.disconnect(); g.disconnect(); } catch (e) { /* 忽略 */ } };
      } catch (e) { /* 声音出不来不影响弹 */ }
    }
  };

  /* ---------- 位置：木箱在火塘西南、你的原木座位旁边；听众坐东边原木和北边原木（world.js 的三根原木） ---------- */
  let SEAT = null, crateCol = false;
  const F = () => G.W.FIRE;
  const crate = () => { const f = F(); return { x: f.x - 3.2, z: f.z - 1.1 }; };
  const seat = () => SEAT || (SEAT = Object.assign({}, G.W.SEAT, { guitar: 1 }));
  const yawTo = (ax, az, bx, bz) => Math.atan2(bx - ax, bz - az);
  // 三个听众位；北边两个绕火塘东侧走过去（不从火里穿、不从你面前过）
  const sitPose = (L, beat) => ({ legL: -1.35, legR: -1.35, h: L.gm.h, handL: [0.2, 0.42, 0.28], handR: [-0.2, 0.42, 0.28], headPitch: 0.06 + beat * 0.13, headYaw: Math.sin(L.t * 0.4 + L.si) * 0.18, bob: beat * 0.012 });
  function spots() {
    const f = F(), mk = (x, z, h, via) => ({ x, z, h, yaw: yawTo(x, z, f.x, f.z), via });
    return [mk(f.x + 2.75, f.z + 0.6, 0.27, []), mk(f.x + 0.55, f.z + 2.95, 0.27, [[f.x + 4.1, f.z + 0.6], [f.x + 2.7, f.z + 3.1]]), mk(f.x - 0.5, f.z + 2.95, 0.27, [[f.x + 4.1, f.z + 0.6], [f.x + 2.7, f.z + 3.1]])];
  }

  /* 「空闲的露营者」：停在车位上、没在和你一起做事、没在搭车/观光、没挂着邀请。
     #200（NPC 日常）以后改露营者走动方式时，只要换这一个判断。 */
  G.isIdleCamper = G.isIdleCamper || function (e) {
    return !!(e && e.st === 'parked' && e.g && !e.act && !e.rb && !e.hold && !e.invite && e.cx != null && e.t > 20 && !(G.Ride && G.Ride.busy && G.Ride.busy(e))
      && (!G.Routines || G.Routines.isIdle(e)));   // #200 以后：只叫坐椅子、散步、坐火塘边、回车边发呆的人；打水、擦车、钓鱼、在车里的不拉走
  };

  const SAY_WALK = [['弹得真好，我过去听听', 'Sounds lovely, I’ll come and listen'], ['火塘那边有人弹琴', 'Someone’s playing by the fire'], ['等等我，我也去', 'Wait for me, I’m coming too']];
  const SAY_SIT = [['这段好听', 'I like this bit'], ['再来一首', 'Play another one'], ['好听', 'Lovely'], ['嗯～', 'Mm~'], ['跟着火一起响', 'It goes with the crackle'], ['好久没听人弹琴了', 'Haven’t heard live guitar in ages']];
  const SAY_JINGLE = [['是 Jingle Bells！', 'It’s Jingle Bells!'], ['叮叮当，叮叮当', 'Jingle all the way'], ['圣诞老人会弹吉他！', 'Santa plays guitar!'], ['圣诞快乐！', 'Merry Christmas!'], ['再来一遍', 'Once more!']];
  const SAY_BYE = [['谢谢你的琴', 'Thanks for the music'], ['我先回去啦', 'I’ll head back now'], ['明天还弹吗？', 'Playing again tomorrow?']];
  const pick = (a) => { const s = a[rnd() * a.length | 0]; return tt(s[0], s[1]); };
  const say = (e, text, sec) => G.UI.sayAt(() => e.act && e.act.listen ? [e.hx, (e.cyy || 0) + (e.act.ph === 'do' ? 2.0 : 1.75), e.hz] : null, text, sec || 2);

  const send = (ev) => { try { if (G.Away && G.Away.send) G.Away.send(ev); } catch (e) { /* 统计失败不影响游戏 */ } };

  const Gt = G.Guitar = {
    on: false, t: 0, chord: 0, cur: 0, pressT: -99, arpT: 0, arpI: 0, autoN: 0, down: true, strumK: 0, pickK: 0, song: null, songT: 0, songI: 0,
    ls: [], seen: [], rollT: 2, chatT: 8, sessions: 0, CHORDS, SONG, snd: Snd, crate, spots,
    near() { const c = crate(), Me = G.Me; return Math.hypot(c.x - Me.x, c.z - Me.z); },
    santa() { return !!(G.S.pack === 'xmas' && G.Xmas && G.Xmas.opt().suit); },   // 圣诞地图包开着、穿着圣诞老人装扮
    canStart() { const Me = G.Me; return G.playing && Me.mode === 'walk' && !Me.tr && !G.Act && !this.on; },
    start() {
      if (!this.canStart()) return false;
      const Me = G.Me; Me.sit(seat()); this.on = true; this.t = 0; this.animStart(); this.chord = 0; this.cur = 0; this.pressT = -99; this.arpT = 0.5; this.arpI = 0; this.autoN = 0; this.seen = []; this.rollT = 2.5; this.chatT = 9;
      this.song = this.santa() ? SONG : null; this.songT = -0.5; this.songI = 0;
      document.body.classList.add('guitar'); G.A.play('step'); send('vl_guitar_start');
      const come = tt('附近的露营者可能会过来听。', 'Campers nearby may come over to listen.') + kb(tt('E 起身。', ' E to stand up.'), tt('点「起身」就停。', ' Tap “Up” to stop.'));
      if (this.song) G.UI.toast(tt('圣诞老人弹起了《Jingle Bells》。', 'Santa starts playing “Jingle Bells”. ') + come, 'story'); else if (!this.sessions) G.UI.toast(tt('坐着就好，吉他自己慢慢弹。', 'Just sit back; the guitar picks slowly by itself. ') + come, 'story');
      this.sessions++;
      G.UI.dirty = true; return true;
    },
    stop() {
      if (!this.on) return; this.on = false; document.body.classList.remove('guitar');
      for (const e of this.ls) { const L = e.act; if (L && L.listen) L.leaveT = 2.5 + rnd() * 4; }
      const names = this.seen.slice(0, 3), n = this.seen.length;
      if (this.t >= 4) {
        const S = G.S, today = S.diary.filter(x => x.d === S.day && x.k === 'guitar').length;
        if (today < 2) G.note('guitar', 'guitar', this.song ? { n: names, j: 1 } : { n: names });   // 一天最多记两行，免得路书被刷屏
        send('vl_guitar_listeners_' + (n >= 3 ? '3plus' : n));
      }
      G.UI.dirty = true;
    },
    standPrompt() { return { k: 'E', t: tt('放下吉他，起身', 'Put the guitar down and stand up'), s: tt('起身', 'Up'), fn: () => { G.Me.stand(); Gt.stop(); } }; },
    prompts(cand) { if (!this.canStart()) return; const d = this.near(); if (d < 2.3) cand.push([d - 1.6, { k: 'E', t: tt('坐下弹一会儿吉他', 'Sit down and play the guitar for a while'), s: tt('弹琴', 'Play'), fn: () => Gt.start() }]); },
    // 扫一下和弦（没有按键入口，2026-12-24 用户点名去掉和弦按键）：《Jingle Bells》每段的落点用
    strum(i) {
      const ch = CHORDS[i]; if (!ch) return; this.chord = this.cur = i; this.pressT = this.t; this.arpT = 1.6; this.arpI = 0; this.autoN = 0; this.strumK = 1; this.an.emb = 0;
      const f = this.down ? ch.f : ch.f.slice().reverse(), gap = this.down ? 0.016 : 0.012;
      f.forEach((x, j) => Snd.pluck(x, j * gap + rnd() * 0.004, (this.down ? 0.2 : 0.14) * (0.85 + rnd() * 0.3)));
      this.down = !this.down;
    },
    // 《Jingle Bells》：按谱子走，到点前 AHEAD 秒把音排好；左手跟着和弦和旋律高低挪
    jingle(dt) {
      this.songT += dt; if (G.A.noteT < 1) G.A.noteT = 1;
      for (let guard = 0; guard < 64; guard++) {
        const S = this.song, lap = Math.floor(this.songI / S.ev.length), e = S.ev[this.songI % S.ev.length], due = (lap * S.len + e.at) * STEP;
        if (due > this.songT + AHEAD) break; this.songI++;
        if (due < this.songT - 0.4) continue;   // 切走页面再回来：过去的音跳过，不一下子全响
        const when = Math.max(0, due - this.songT);
        if (e.k === 's') { this.strum(e.c); continue; }
        this.cur = this.chord = e.c;
        if (e.k === 'm') { this.pickK = 1; this.an.emb = Math.max(-AN.emb, Math.min(AN.emb, (440 - e.f[0]) / 220 * AN.emb)); Snd.pluck(e.f[0], when, 0.3 * (0.92 + rnd() * 0.16)); }
        else e.f.forEach((x, j) => Snd.pluck(x, when + j * 0.012, e.k === 'b' ? 0.17 : 0.075));
      }
    },
    music(dt) {
      this.strumK = Math.max(0, this.strumK - dt * 3); this.pickK = Math.max(0, this.pickK - dt * 6);
      if (this.song) return this.jingle(dt);
      this.arpT -= dt; if (this.arpT > 0) return; this.arpT += STEP; if (this.arpT < 0) this.arpT = STEP;
      const ch = CHORDS[this.cur], n = ch.f.length, pat = [0, n - 3, n - 2, n - 1, n - 2, n - 3], idx = pat[this.arpI % 6];
      Snd.pluck(ch.f[idx], 0, idx === 0 ? 0.24 : 0.17 * (0.85 + rnd() * 0.3)); this.pickK = 1;
      this.arpI++;
      // 好一会儿没按：每两小节自己换下一个和弦
      if (this.arpI % 12 === 0 && this.t - this.pressT > 6) { this.autoN++; this.cur = AUTO[(AUTO.indexOf(this.cur) + 1) % 4]; this.an.emb = 0; }
      else if (this.arpI % 12 === 6) this.an.emb = ar() < AN.embP ? (ar() < 0.5 ? -1 : 1) * AN.emb : 0;   // 小节中间：有时挪一小格
      if (G.A.noteT < 1) G.A.noteT = 1;   // 弹琴时山谷里那几粒随机音符先停一停，不和吉他打架
    },
    chance() { const p = G.Env.part(G.S.clock); return p === 'dusk' || p === 'eve' || p === 'late' ? 0.5 : 0.16; },
    recruit(dt) {
      this.rollT -= dt; if (this.rollT > 0) return; this.rollT = 3 + rnd() * 2.5;
      if (this.ls.length >= 3) return;
      const f = F(), cand = G.Guests.list.filter(e => !e.friend && G.isIdleCamper(e) && G.W.inCamp(e.cx, e.cz) && Math.hypot(e.cx - f.x, e.cz - f.z) < 48 && !this.ls.includes(e) && !(e.gtBye > G.now()));   // 刚听完回去的，过两个山谷小时再来
      if (!cand.length || rnd() >= this.chance()) return;
      this.join(cand[rnd() * cand.length | 0]);
    },
    join(e) {
      const used = this.ls.map(o => o.act && o.act.si), all = spots(), fireAct = G.Act && G.Act.kind === 'fire';
      const si = all.findIndex((s, i) => !used.includes(i) && !(i === 0 && fireAct) && !(G.fireSeatTaken && G.fireSeatTaken(s.x, s.z, e))); if (si < 0) return false;
      const s = all[si];
      e.act = { listen: 1, si, ph: 'gather', t: 0, path: s.via.concat([[s.x, s.z]]), pi: 0, gm: { x: s.x, z: s.z, yaw: s.yaw, h: s.h }, gArr: false, gpose: null, props: [], stay: 70 + rnd() * 60, leaveT: 0, said: 0 };
      e.hx = e.cx; e.hz = e.cz; e.hyaw = e.cy || 0; e.walkT = 0; e.wBest = null;
      this.ls.push(e); if (!this.seen.includes(e.g.name)) this.seen.push(e.g.name);
      say(e, pick(SAY_WALK), 2.2); return true;
    },
    home(e, L, line) {
      // 北边的位子原路绕回去：只倒着走已经走过的那几个拐点（半路被叫回去的不用先绕到前面）
      const via = spots()[L.si].via, passed = L.ph === 'do' ? via : via.slice(0, Math.min(L.pi, via.length));
      L.ph = 'home'; L.t = 0; L.gpose = null; e.wBest = null;
      L.path = passed.slice().reverse().concat([G.Guests.charPos(e)]); L.pi = 0;
      if (line) say(e, line, 2);
    },
    listeners(dt) {
      for (const e of this.ls.slice()) {
        const L = e.act;
        if (!L || !L.listen || e.st !== 'parked') { this.ls.splice(this.ls.indexOf(e), 1); continue; }
        L.t += dt;
        if (L.ph === 'gather') {
          const w = L.path[L.pi], there = walk(e, w[0], w[1], dt);
          if (there && L.pi < L.path.length - 1) { L.pi++; continue; }
          L.gArr = there;
          if (there) { e.hyaw += G.angDiff(e.hyaw, L.gm.yaw) * Math.min(1, dt * 8); if (Math.abs(G.angDiff(e.hyaw, L.gm.yaw)) < 0.15) { L.ph = 'do'; L.t = 0; e.hx = L.gm.x; e.hz = L.gm.z; L.gpose = sitPose(L, 0); } }   // 入座这一帧就坐到原木上（#216：原来这一帧还没有坐姿）
          else if (L.t > 40) { e.hx = L.gm.x; e.hz = L.gm.z; }   // 被什么卡住了：直接到位
          if (!this.on && L.t > 1) this.home(e, L, '');
        } else if (L.ph === 'do') {
          e.hx = L.gm.x; e.hz = L.gm.z; e.hyaw += G.angDiff(e.hyaw, L.gm.yaw) * Math.min(1, dt * 6);
          const beat = this.on ? Math.max(0, Math.sin(this.t * Math.PI / STEP / 2)) : 0;
          L.gpose = sitPose(L, beat);
          if (this.on && (this.t - this.pressT) < 0.4) L.gpose.headPitch -= 0.08;   // 扫弦的一下抬抬头
          if (!this.on) { L.leaveT -= dt; if (L.leaveT <= 0) this.home(e, L, rnd() < 0.7 ? pick(SAY_BYE) : ''); }
          else if (L.t > L.stay) e.gtBye = G.now() + 2, this.home(e, L, tt('我先回去啦，明天再来听', 'I’ll head back. Same time tomorrow?'));
        } else {
          const w = L.path[L.pi], there = walk(e, w[0], w[1], dt);
          if (there && L.pi < L.path.length - 1) { L.pi++; continue; }
          if (there || L.t > 40) { e.act = null; e.wBest = null; this.ls.splice(this.ls.indexOf(e), 1); }
        }
      }
    },
    chat(dt) {
      this.chatT -= dt; if (this.chatT > 0) return; this.chatT = 8 + rnd() * 9;
      const sat = this.ls.filter(e => e.act && e.act.ph === 'do'); if (!sat.length || rnd() < 0.3) return;
      say(sat[rnd() * sat.length | 0], pick(this.song ? SAY_JINGLE : SAY_SIT), 2.2);
    },
    tick(dt) {
      const Me = G.Me;
      if (this.on && (Me.mode !== 'sit' || Me.sitAt !== seat() || !G.playing)) this.stop();
      if (this.on) { this.t += dt; this.music(dt); this.anim(dt); this.recruit(dt); this.chat(dt);
        // v0.11 打磨（#228）：火塘是凉的就提醒一句（每次打开页面只说一次）。不替你点：生火要用 3 捆柴，花不花由你定
        if (!this.coldSaid && this.t > 9 && !G.fireLit()) { this.coldSaid = true; G.UI.toast(tt('火塘还是凉的。想围着火弹，起身到火塘边生一堆火（3 捆柴）再回来。', 'The fire pit is cold. To play by a fire, stand up, light one at the pit (3 bundles) and come back.')); } }
      if (this.ls.length) this.listeners(dt);
    },
    /* 动作状态：g 左手现在的把位（g0 → g1 滑动，sk 进度 0..1，sd 用时）；lk 看把位的程度 0..1（lv 速度，goal 目标，lT 离下一次看 / 抬头还有几秒）；n 看过几次 */
    an: { g: FRET[0], g0: FRET[0], g1: FRET[0], sk: 1, sd: 0.2, emb: 0, lk: 0, lv: 0, goal: 0, lT: 6, n: 0, ph: 0 },
    animStart() { ar = G.rng(15401 + this.sessions * 977); const g = FRET[0]; this.an = { g, g0: g, g1: g, sk: 1, sd: 0.2, emb: 0, lk: 0, lv: 0, goal: 0, lT: AN.lookMin + ar() * (AN.lookMax - AN.lookMin), n: 0, ph: ar() * tau }; },
    // 现在就看一眼把位，停 sec 秒（冒烟截图用；也可以在控制台试）
    glance(sec) { const A = this.an; A.goal = 1; A.lT = (sec || 1) + 0.3; A.n++; },
    anim(dt) {
      const A = this.an;
      // 左手：当前和弦的把位（加上小节中间那一小格）。目标变了就从现在的位置滑过去，慢起慢停
      const want = Math.max(0.2, Math.min(0.36, FRET[this.cur] + A.emb));
      if (Math.abs(want - A.g1) > 1e-4) {
        A.g0 = A.g; A.g1 = want; A.sk = 0; A.sd = AN.slide0 + AN.slideK * Math.abs(want - A.g);
        if (!A.goal && A.lT < AN.lookSoon && Math.abs(want - A.g) > 0.04) A.lT = 0;   // 换把位时顺势看一眼（真人也是换的时候看）
      }
      if (A.sk < 1) { A.sk = Math.min(1, A.sk + dt / A.sd); const k = A.sk; A.g = A.g0 + (A.g1 - A.g0) * k * k * k * (k * (6 * k - 15) + 10); }
      // 看把位：到点了转过去，停一会儿，再抬头；下一次隔 4～10 秒
      A.lT -= dt;
      if (A.lT <= 0) { if (A.goal) { A.goal = 0; A.lT = AN.lookMin + ar() * (AN.lookMax - AN.lookMin); } else { A.goal = 1; A.lT = 0.3 + AN.holdMin + ar() * (AN.holdMax - AN.holdMin); A.n++; } }
      const n = Math.max(1, Math.ceil(dt / 0.02)), h = dt / n, w = AN.lookW;
      for (let i = 0; i < n; i++) { A.lv += (w * w * (A.goal - A.lk) - 2 * w * A.lv) * h; A.lk += A.lv * h; }
    },
    // 抱琴的手：左手按在琴颈上（跟着把位走），右手在音孔上方，扫弦时上下一下，分解和弦时轻轻一勾；头平时朝前，偶尔低头往左看把位；上身跟着拍子晃
    pose(t) {
      if (!this.on) return null; const A = this.an, k = this.strumK, sw = Math.sin((1 - k) * Math.PI * 2) * 0.07 * k;
      const bp = this.t * Math.PI / STEP / 2, beat = Math.max(0, Math.sin(bp)), lk = Math.max(0, Math.min(1, A.lk)), lift = A.sk < 1 ? Math.sin(A.sk * Math.PI) : 0;
      const hl = fretHand(A.g, lift); hl[1] += Math.sin(t * 5.3) * 0.003 * (1 - lift); hl[2] -= this.pickK * 0.004;   // 按着的时候手腕有一点点揉弦
      const lean = Math.sin(bp / 2) * AN.sway, fy = Math.sin(t * 0.37 + A.ph) * 0.2 - 0.04, fp = 0.05 + beat * 0.05 + Math.sin(t * 1.1) * 0.03 - (this.t - this.pressT < 0.4 ? 0.05 : 0);
      return { handL: hl, handR: [PICK[0], PICK[1] + sw - this.pickK * 0.015, PICK[2] + this.pickK * 0.012], elbowR: [ELBOW[0], ELBOW[1] + sw * 0.25, ELBOW[2]],
        headYaw: fy * (1 - lk) + (AN.lookYaw + (A.g - FRET[2]) * AN.lookYawK) * lk, headPitch: fp * (1 - lk) + (AN.lookPitch + beat * 0.02) * lk, headRoll: -lean * 0.6 - lk * 0.07,
        lean, twist: Math.sin(bp / 2 + 0.9) * AN.twist, pitch: 0.04 + beat * AN.nod + k * 0.02, bob: beat * 0.008 };
    },
    draw(env) {
      const P = G.Me.mode === 'drive' ? G.Car : G.Me, f = F(); if (Math.hypot(P.x - f.x, P.z - f.z) > 80) return;
      const c = crate(), gy = G.W.h(c.x, c.z);
      if (!crateCol) { crateCol = true; G.W.addCircle(c.x, c.z, 0.42); }
      // 木箱：一只旧苹果箱，侧面两道板缝
      G.R.draw(G.MD.unit, M.chain(M.trans(c.x, gy + 0.21, c.z), M.rotY(0.35), M.scale(0.62, 0.42, 0.44)), { tint: [0.66, 0.47, 0.3] });
      for (const y of [0.14, 0.28]) G.R.draw(G.MD.unit, M.chain(M.trans(c.x, gy + y, c.z), M.rotY(0.35), M.scale(0.64, 0.025, 0.46)), { tint: [0.42, 0.29, 0.18] });
      if (this.on && G.Me.baseM && G.Me.mode === 'sit') drawGuitar(M.chain(G.Me.baseM, M.trans(GP[0], GP[1], GP[2]), M.rotZ(GR)));
      else { const s = Math.sin(0.35), co = Math.cos(0.35); drawGuitar(M.chain(M.trans(c.x - s * 0.36, gy + 0.39, c.z - co * 0.36), M.rotY(Math.PI + 0.35), M.rotX(-0.22), M.rotZ(Math.PI / 2))); }
    }
  };

  // 吉他：本地 x 朝琴头，z 朝面板外。原点在琴身中间
  const WOOD = [0.72, 0.42, 0.2], TOP = [0.93, 0.74, 0.46], DARK = [0.24, 0.15, 0.09], NECK = [0.4, 0.25, 0.13], STR = [0.92, 0.9, 0.84];
  const GUITAR = [
    { o: [-0.1, 0, 0], s: [0.25, 0.31, 0.09], c: WOOD }, { o: [0.1, 0, 0], s: [0.2, 0.24, 0.09], c: WOOD },
    { o: [-0.1, 0, 0.046], s: [0.23, 0.29, 0.006], c: TOP }, { o: [0.1, 0, 0.046], s: [0.18, 0.22, 0.006], c: TOP },
    { o: [0.06, 0, 0.051], s: [0.075, 0.075, 0.004], c: DARK }, { o: [-0.16, 0, 0.054], s: [0.03, 0.12, 0.012], c: DARK },
    { o: [0.37, 0, 0.03], s: [0.36, 0.052, 0.03], c: NECK }, { o: [0.6, 0, 0.026], s: [0.11, 0.075, 0.026], c: DARK },
    { o: [0.2, 0, 0.056], s: [0.72, 0.03, 0.003], c: STR }
  ];
  const GK = 1.7;   // 设计要求：坐着的远景里也要认得出是吉他，模型整体放大 1.7 倍（原尺寸按真琴比例偏小）
  function drawGuitar(m0) { m0 = M.chain(m0, M.scale(GK, GK, GK)); for (const p of GUITAR) G.R.draw(G.MD.unit, M.chain(m0, M.trans(p.o[0], p.o[1], p.o[2]), M.scale(p.s[0], p.s[1], p.s[2])), { tint: p.c }); }

  // 走路：和 acts.js 的 walkTo 同一套（静态碰撞 + 来访车），再加上你自己的车；3 秒走不近就直接到位
  function walk(e, tx, tz, dt) {
    const dx = tx - e.hx, dz = tz - e.hz, d = Math.hypot(dx, dz); if (d < 0.1) { e.wBest = null; return true; }
    if (e.wBest == null || d < e.wBest - 0.5) { e.wBest = d; e.wT = 0; } else if ((e.wT += dt) > 3) { e.hx = tx; e.hz = tz; e.wBest = null; return true; }
    const st = Math.min(d, 2.6 * dt); let nx = e.hx + dx / d * st, nz = e.hz + dz / d * st;
    if (d > 1.2) {
      const p = G.W.push(nx, nz, 0.36); nx += p[0]; nz += p[1];
      const C = G.Car, s = Math.sin(C.yaw), c = Math.cos(C.yaw), circ = G.dynCircles.concat([-1.75, 0, 1.75].map(o => ({ x: C.x + s * o, z: C.z + c * o, r: 1.05 })));
      for (const q of circ) { const ex = nx - q.x, ez = nz - q.z, dd = Math.hypot(ex, ez), m = 0.36 + q.r; if (dd < m && dd > 1e-4) { nx += ex / dd * (m - dd); nz += ez / dd * (m - dd); } }
    }
    e.hyaw += G.angDiff(e.hyaw, Math.atan2(dx, dz)) * Math.min(1, dt * 10); e.hx = nx; e.hz = nz; e.walkT += dt * 8; return false;
  }

  /* ---------- 路书一行 ---------- */
  G.MSG.guitar = (p) => {
    const ns = (p.n || []).map(G.nm); let who = '';
    if (ns.length === 1) who = tt('，' + ns[0] + '来听了', ', and ' + ns[0] + ' came to listen');
    else if (ns.length === 2) who = tt('，' + ns[0] + '和' + ns[1] + '来听了', ', and ' + ns[0] + ' and ' + ns[1] + ' came to listen');
    else if (ns.length > 2) who = tt('，' + ns.slice(0, -1).join('、') + '和' + ns[ns.length - 1] + '来听了', ', and ' + ns.slice(0, -1).join(', ') + ' and ' + ns[ns.length - 1] + ' came to listen');
    if (p.j) return tt('扮成圣诞老人，在火塘边弹了《Jingle Bells》' + who + '。', 'Dressed as Santa and played “Jingle Bells” by the fire pit' + who + '.');
    return tt('在火塘边弹了一会儿吉他' + who + '。', 'Played the guitar by the fire pit for a while' + who + '.');
  };

  /* ---------- 沙盒直达：?sandbox=1&auto=1&guitar=1（可带 &time=21）或控制台 Vanilo.guitar() ----------
     到火塘、坐下开弹；营地里没人就先让两位露营者停进来。只在沙盒里生效，不动正式存档 */
  function sandboxGuitar() {
    if (!G.SANDBOX || !G.playing) return false;
    G.goto('fire'); const L = G.Guests.list.filter(e => e.p.id !== 'love');
    if (!L.some(e => e.st === 'parked')) for (const e of L.slice(0, 2)) { G.Guests.arrive(e); e.st = 'parked'; e.x = e.p.x; e.z = e.p.z; e.yaw = e.p.yaw; e.pop = 1; const cp = G.Guests.charPos(e); e.cx = cp[0]; e.cz = cp[1]; e.cyy = G.W.h(cp[0], cp[1]); }
    const c = crate(), Me = G.Me; Me.x = c.x + 0.8; Me.z = c.z - 0.6; Me.vel = 0; return Gt.start();
  }
  const hook = () => {
    if (window.Vanilo) window.Vanilo.guitar = sandboxGuitar;
    try { if (G.SANDBOX && new URLSearchParams(location.search).get('guitar') === '1') sandboxGuitar(); } catch (e) { /* 忽略 */ }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', hook); else hook();
})();
