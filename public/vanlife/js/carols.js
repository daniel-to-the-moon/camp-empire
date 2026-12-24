/* 圣诞雪谷的背景音乐：四首公有领域的旋律，自己编配，八音盒音色现场合成，没有音频文件。
   《平安夜》Stille Nacht，曲 Franz Xaver Gruber，1818；《圣诞树》O Tannenbaum，德国民歌，19 世纪初已印行；
   《Deck the Halls》威尔士民歌 Nos Galan，18 世纪已印行；《Jingle Bells》James Pierpont，1857。
   只在开着圣诞雪谷时放；弹吉他时让位；M 键或「声音」静音时一起静音；出发页「地图」里可以单独关。
   谱子：mel 是「音名 拍数」，音名里 # 升 b 降；ch 是「和弦 拍数」。两行的总拍数相同（tests/vanlife-carols.test.ts 会数）。 */
'use strict';
(function () {
  const SONGS = [
    { id: 'silent', zh: '平安夜', en: 'Silent Night', bpm: 78, bar: 3,
      mel: 'G4 1.5 A4 .5 G4 1 E4 3 G4 1.5 A4 .5 G4 1 E4 3 D5 2 D5 1 B4 3 C5 2 C5 1 G4 3 A4 2 A4 1 C5 1.5 B4 .5 A4 1 G4 1.5 A4 .5 G4 1 E4 3 A4 2 A4 1 C5 1.5 B4 .5 A4 1 G4 1.5 A4 .5 G4 1 E4 3 D5 2 D5 1 F5 1.5 D5 .5 B4 1 C5 3 E5 3 C5 1 G4 1 E4 1 G4 1.5 F4 .5 D4 1 C4 6',
      ch: 'C 12 G 6 C 6 F 6 C 6 F 6 C 6 G 6 C 6 C 3 G 3 C 6' },
    { id: 'tree', zh: '圣诞树', en: 'O Christmas Tree', bpm: 84, bar: 3, lead: 1,
      mel: 'D4 1 G4 .75 G4 .25 G4 1 A4 1 B4 .75 B4 .25 B4 1.5 B4 .5 A4 .5 B4 .5 C5 1 F#4 1 A4 1 G4 1 D4 1 G4 .75 G4 .25 G4 1 A4 1 B4 .75 B4 .25 B4 1.5 B4 .5 A4 .5 B4 .5 C5 1 F#4 1 A4 1 G4 1.5 D5 .5 D5 .5 B4 .5 E5 1.5 D5 .5 D5 .5 C5 .5 C5 1.5 C5 .5 C5 .5 A4 .5 D5 1.5 C5 .5 C5 .5 B4 .5 B4 1 D4 1 G4 .75 G4 .25 G4 1 A4 1 B4 .75 B4 .25 B4 1.5 B4 .5 A4 .5 B4 .5 C5 1 F#4 1 A4 1 G4 5',
      ch: 'G 1 G 6 Am 1 D 2 D 1 G 2 G 6 Am 1 D 2 D 1 G 2 G 1 C 2 Am 3 D 3 G 3 G 6 Am 1 D 2 D 1 G 5' },
    { id: 'deck', zh: '装点大厅', en: 'Deck the Halls', bpm: 96, bar: 4,
      mel: 'G4 1.5 F4 .5 E4 1 D4 1 C4 1 D4 1 E4 1 C4 1 D4 .5 E4 .5 F4 .5 D4 .5 E4 1.5 D4 .5 C4 1 B3 1 C4 2 G4 1.5 F4 .5 E4 1 D4 1 C4 1 D4 1 E4 1 C4 1 D4 .5 E4 .5 F4 .5 D4 .5 E4 1.5 D4 .5 C4 1 B3 1 C4 2 D4 1.5 E4 .5 F4 1 D4 1 E4 1.5 F4 .5 G4 1 D4 1 E4 .5 F#4 .5 G4 1 A4 .5 B4 .5 C5 1 B4 1 A4 1 G4 2 G4 1.5 F4 .5 E4 1 D4 1 C4 1 D4 1 E4 1 C4 1 A4 .5 A4 .5 A4 .5 A4 .5 G4 1.5 F4 .5 E4 1 D4 1 C4 2',
      ch: 'C 8 G 2 C 2 G 2 C 2 C 8 G 2 C 2 G 2 C 2 G 4 C 3 G 1 C 2 Am 2 G 4 C 8 F 2 C 2 C 1 G 1 C 2' },
    { id: 'jingle', zh: '铃儿响叮当', en: 'Jingle Bells', bpm: 104, bar: 4,
      mel: 'B4 1 B4 1 B4 2 B4 1 B4 1 B4 2 B4 1 D5 1 G4 1.5 A4 .5 B4 4 C5 1 C5 1 C5 1.5 C5 .5 C5 1 B4 1 B4 1 B4 .5 B4 .5 B4 1 A4 1 A4 1 B4 1 A4 2 D5 2 B4 1 B4 1 B4 2 B4 1 B4 1 B4 2 B4 1 D5 1 G4 1.5 A4 .5 B4 4 C5 1 C5 1 C5 1.5 C5 .5 C5 1 B4 1 B4 1 B4 .5 B4 .5 D5 1 D5 1 C5 1 A4 1 G4 4',
      ch: 'G 16 C 4 G 4 Am 4 D 4 G 16 C 4 G 4 D 4 G 4' }
  ];
  const STEP = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }, CH = { C: [48, 52, 55], G: [43, 50, 59], F: [41, 48, 57], D: [50, 54, 60], Am: [45, 52, 60] };
  const midi = (n) => { const m = /^([A-G])([#b]?)(\d)$/.exec(n); return STEP[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (+m[3] + 1) * 12; };
  const pairs = (s) => { const a = s.split(' '), o = []; for (let i = 0; i < a.length; i += 2) o.push([a[i], +a[i + 1]]); return o; };
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  // 一首歌 → 按时间排好的音：[拍, 音高, 时长拍, 声部]。m 旋律，p 垫底的和弦，b 低音，a 分解和弦
  function score(s) {
    const ev = []; let t = 0;
    for (const [n, d] of pairs(s.mel)) { ev.push([t, midi(n) + 12, d, 'm']); t += d; }
    const len = t; t = 0;
    for (const [c, d] of pairs(s.ch)) {
      const v = CH[c]; for (let k = 0; k < d; k += s.bar) { const l = Math.min(s.bar, d - k); ev.push([t + k, v[0], l, 'b']); for (const x of v) ev.push([t + k, x + 12, l, 'p']); for (let q = 1; q < l; q++) ev.push([t + k + q, v[q % 2 ? 2 : 1] + 12, 1, 'a']); }
      t += d;
    }
    return { ev: ev.sort((a, b) => a[0] - b[0]), len, chords: t };
  }
  const VOL = 0.5, AHEAD = 0.9, REST = 9;   // 总音量；提前排多少秒；两首之间歇几秒
  const C = G.Carols = {
    SONGS, score, i: 0, cur: null, bus: null,
    want() { const X = G.Xmas, S = G.S; return !!(X && X.on && X.opt().music && G.A.ctx && !S.mute && !document.hidden && !(G.Guitar && G.Guitar.on)); },
    // 八音盒：基音、高八度、再高一点的泛音，各自衰减
    note(m, t, dur, part) {
      const c = G.A.ctx, f = hz(m), one = (mul, vol, dec, att, type) => { const o = c.createOscillator(), g = c.createGain(); o.type = type || 'sine'; o.frequency.value = f * mul; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + att); g.gain.exponentialRampToValueAtTime(0.0001, t + dec); o.connect(g); g.connect(this.bus); o.start(t); o.stop(t + dec + 0.05); };
      if (part === 'm') { const d = 1.1 + dur * 0.5; one(1, 0.05, d, 0.008); one(2, 0.014, d * 0.6, 0.006); one(4.02, 0.005, 0.35, 0.004); }
      else if (part === 'a') one(1, 0.013, 0.9, 0.01, 'triangle');
      else if (part === 'b') one(1, 0.045, dur + 0.5, 0.05);
      else one(1, 0.011, dur + 0.7, Math.min(0.5, dur * 0.4), 'triangle');
    },
    open() {
      const c = G.A.ctx; if (this.bus) return; const b = this.bus = c.createGain(), lp = c.createBiquadFilter(), dl = c.createDelay(1), fb = c.createGain(), wet = c.createGain();
      b.gain.value = 0.0001; lp.type = 'lowpass'; lp.frequency.value = 4200; dl.delayTime.value = 0.31; fb.gain.value = 0.28; wet.gain.value = 0.3;   // 一点回声，像在雪谷里
      b.connect(lp); lp.connect(G.A.master); lp.connect(dl); dl.connect(fb); fb.connect(dl); dl.connect(wet); wet.connect(G.A.master);
    },
    tick() {
      const c = G.A.ctx; if (!this.want()) { if (this.cur && this.bus) this.bus.gain.setTargetAtTime(0.0001, c.currentTime, 0.35); this.cur = null; return; }
      this.open(); const now = c.currentTime;
      if (!this.cur || this.cur.t0 + this.cur.len * this.cur.b + REST < now) {
        const s = SONGS[this.i++ % SONGS.length], q = score(s); this.cur = { id: s.id, ev: q.ev, len: q.len, b: 60 / s.bpm, n: 0, t0: now + 1.2 }; this.bus.gain.setTargetAtTime(VOL, now, 0.8);
      }
      const u = this.cur; while (u.n < u.ev.length) { const e = u.ev[u.n], t = u.t0 + e[0] * u.b; if (t > now + AHEAD) break; u.n++; if (t > now - 0.05) this.note(e[1], Math.max(t, now), e[2] * u.b, e[3]); }   // 卡过去的音不补
    }
  };
  setInterval(() => { try { C.tick(); } catch (e) { console.error(e); } }, 300);
})();
