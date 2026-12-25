/* Vanilo · 声音：WebAudio 现场合成；录音只有圣诞老人的 HO HO HO 和翻书声（audio/*.mp3，都是 CC0） */
'use strict';
(function () {
  const A = G.A = {
    ctx: null, on: true, eng: null, noteT: 0, chirpT: 3,
    init() {
      if (this.ctx) { if (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted') this.ctx.resume(); return; }   // 手机上来过电话、切过后台，下一次触碰时接着响
      try {
        const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
        const c = this.ctx = new AC(); this.master = c.createGain(); this.master.gain.value = G.S.mute ? 0 : 0.8; this.master.connect(c.destination);
        // 发动机：两只略失谐的振荡器过低通
        const o1 = c.createOscillator(), o2 = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
        o1.type = 'sawtooth'; o2.type = 'triangle'; f.type = 'lowpass'; f.frequency.value = 240; g.gain.value = 0;
        o1.connect(f); o2.connect(f); f.connect(g); g.connect(this.master); o1.start(); o2.start(); this.eng = { o1, o2, f, g };
        // 风声 / 行驶噪声
        const len = c.sampleRate * 2, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0); let last = 0;
        for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.04 * w) / 1.04; d[i] = last * 3; }
        const n = c.createBufferSource(); n.buffer = buf; n.loop = true; const nf = c.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 500; nf.Q.value = 0.4; const ng = c.createGain(); ng.gain.value = 0.02;
        n.connect(nf); nf.connect(ng); ng.connect(this.master); n.start(); this.wind = { nf, ng }; this.noiseBuf = buf;
      } catch (e) { this.ctx = null; }
    },
    setMute(m) { G.S.mute = m; if (this.master) this.master.gain.value = m ? 0 : 0.8; },
    tone(freq, dur, type, vol, when, slide, out) {
      const c = this.ctx; if (!c) return; const t = c.currentTime + (when || 0), o = c.createOscillator(), g = c.createGain();
      o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.15, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(out || this.master); o.start(t); o.stop(t + dur + 0.05);
    },
    // 录音：第一次用到才下载；vol 为 0 只是先备好。下载慢了超过 1 秒就不补播，免得声音对不上动作
    sample(name, vol, rate, echo) {
      const c = this.ctx, S = this.smp || (this.smp = {}); if (!c || !c.decodeAudioData) return; const t0 = c.currentTime;
      if (!S[name]) S[name] = fetch('audio/' + name + '.mp3').then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(b => new Promise((ok, no) => c.decodeAudioData(b, ok, no))).catch(() => { S[name] = null; });
      if (vol) S[name].then(b => { if (!b || G.S.mute || c.currentTime - t0 > 1) return; const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; if (rate) s.playbackRate.value = rate; g.gain.value = vol; s.connect(g); g.connect(this.master); s.start(); if (echo) this.echo(b, vol, echo); });
    },
    /* 山谷回声：朝四面八方找挡住声音的山坡，远的回来得晚、更轻更闷，从那边的耳朵进来 */
    hills(x, z, y) {
      const W = G.W, out = [];
      for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, dx = Math.sin(a), dz = Math.cos(a); for (let d = 18; d <= 150; d += 6) { const px = x + dx * d, pz = z + dz * d; if (Math.abs(px) > W.SIZE || Math.abs(pz) > W.SIZE) break; if (W.h(px, pz) > y + 5) { out.push({ d, a }); break; } } }
      return out;
    },
    // 挑四面最近、又错得开的山。真实声速下几声会糊在一起，间隔放大到听得出一声一声
    echoes(x, z, y, yaw) {
      const out = []; for (const h of this.hills(x, z, y).sort((p, q) => p.d - q.d)) if (out.length < 4 && out.every(o => Math.abs(o.d - h.d) >= 12)) out.push(h);
      if (!out.length) out.push({ d: 110, a: yaw });   // 四周太开阔：只有很远的一声
      return out.map((h, i) => ({ d: h.d, t: 0.55 + h.d * 0.014 + i * 0.16, vol: 0.5 / (1 + h.d / 50) / (1 + i * 0.25), cut: Math.max(650, 2600 - h.d * 15), pan: Math.max(-0.85, Math.min(0.85, Math.sin(yaw - h.a) * 0.85)) }));
    },
    echo(buf, vol, list) {
      const c = this.ctx, t = c.currentTime;
      if (!this.tail) {   // 散在山谷里的余音：一段越来越轻、越来越闷的噪声当混响
        const n = Math.round(c.sampleRate * 2.4), ir = c.createBuffer(2, n, c.sampleRate); for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); let lp = 0; for (let i = 0; i < n; i++) { const u = i / n; lp += (Math.random() * 2 - 1 - lp) * (0.42 - 0.34 * u); d[i] = lp * Math.pow(1 - u, 2.6) * Math.min(1, i / (c.sampleRate * 0.09)); } }
        const v = c.createConvolver(), g = c.createGain(); v.buffer = ir; g.gain.value = 0.55; v.connect(g); g.connect(this.master); this.tail = v;
      }
      for (const e of list) {
        const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner ? c.createStereoPanner() : null; s.buffer = buf; f.type = 'lowpass'; f.frequency.value = e.cut; g.gain.value = vol * e.vol;
        s.connect(f); f.connect(g); if (p) { p.pan.value = e.pan; g.connect(p); p.connect(this.master); } else g.connect(this.master); g.connect(this.tail); s.start(t + e.t);
      }
    },
    noise(dur, freq, vol) {
      const c = this.ctx; if (!c) return; const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime;
      s.buffer = this.noiseBuf; f.type = 'lowpass'; f.frequency.value = freq; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f); f.connect(g); g.connect(this.master); s.start(t, Math.random()); s.stop(t + dur + 0.05);
    },
    /* —— 宠物声音（#242）：还是现场合成，没有音频文件。数值都是提案值，CI 里听不到，要在真机上试听 ——
       hush：一段滤波噪声（白噪声；brown 用行驶噪声那段偏低频的）。voice：嗓音，两只略失谐的振荡器（可加一只低八度的）过几个并联的共振峰带通，
       音高走折线、共振峰可以滑（像嘴在张合），比单只振荡器加滑音少一点玩具味。pet(name, gain)：gain 是 animals.js 按距离 / 夜里算好的 0～1。 */
    white() { const c = this.ctx; if (!this.whiteBuf) { const len = c.sampleRate, b = this.whiteBuf = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; } return this.whiteBuf; },
    // 包络：att 秒起音，保持（剩余时长 × hold），再收到底
    env(g, t, vol, att, dur, hold) { g.setValueAtTime(0.0001, t); g.exponentialRampToValueAtTime(vol, t + att); g.setValueAtTime(vol, t + att + Math.max(0, dur - att) * (hold || 0)); g.exponentialRampToValueAtTime(0.0001, t + dur); },
    hush(o) {
      const c = this.ctx, t = c.currentTime + (o.when || 0), s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      s.buffer = o.brown ? this.noiseBuf : this.white(); s.loop = true; f.type = o.type || 'bandpass'; f.Q.value = o.q || 0.8;
      f.frequency.setValueAtTime(o.f, t); if (o.f1) f.frequency.exponentialRampToValueAtTime(o.f1, t + o.dur);
      this.env(g.gain, t, o.vol, o.att || 0.004, o.dur, o.hold);
      s.connect(f); f.connect(g); g.connect(o.out); s.start(t, Math.random() * 0.9); s.stop(t + o.dur + 0.05);
    },
    // p：音高折线 [[位置 0～1, Hz], …]；F：共振峰 [[Hz 或 [起, 中, 止], Q, 增益], …]，mid 是「中」落在时长的哪里；vib：[颤音 Hz, 深度 Hz]（后半段才出来）；sub：低八度方波的量（狗叫的粗嗓）
    voice(o) {
      const c = this.ctx, t = c.currentTime + (o.when || 0), d = o.dur, out = c.createGain(), src = [];
      this.env(out.gain, t, o.vol, o.att || 0.012, d, o.hold == null ? 0.35 : o.hold); out.connect(o.out);
      const osc = (type, mul, cents, vol) => {
        const x = c.createOscillator(), g = c.createGain(); x.type = type; x.detune.value = cents; g.gain.value = vol;
        x.frequency.setValueAtTime(o.p[0][1] * mul, t); for (let i = 1; i < o.p.length; i++) x.frequency.exponentialRampToValueAtTime(o.p[i][1] * mul, t + o.p[i][0] * d);
        x.connect(g); x.start(t); x.stop(t + d + 0.05); src.push(g); return x;
      };
      const a = osc(o.type || 'sawtooth', 1, 0, 0.6), b = osc(o.type || 'sawtooth', 1, o.cents == null ? 9 : o.cents, 0.4); if (o.sub) osc('square', 0.5, -5, o.sub);
      if (o.vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = o.vib[0]; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(o.vib[1], t + d * 0.6); l.connect(lg); lg.connect(a.frequency); lg.connect(b.frequency); l.start(t); l.stop(t + d + 0.05); }
      for (const F of o.F) {
        const f = c.createBiquadFilter(), g = c.createGain(), fr = F[0]; f.type = 'bandpass'; f.Q.value = F[1]; g.gain.value = F[2];
        if (fr.length) { f.frequency.setValueAtTime(fr[0], t); f.frequency.exponentialRampToValueAtTime(fr[1], t + d * (o.mid || 0.35)); f.frequency.exponentialRampToValueAtTime(fr[2], t + d); } else f.frequency.value = fr;
        for (const s of src) s.connect(f); f.connect(g); g.connect(out);
      }
    },
    // 返回 true = 真的排了声音。没解锁、静音、页面在后台、太轻都不播；同一种声音按真实时间再限一次流（冒烟快进几百秒时不会一下子排几千个节点）
    pet(name, gain) {
      const c = this.ctx; if (!c || c.state !== 'running' || G.S.mute || document.hidden || !(gain > 0.004)) return false;
      const now = c.currentTime, T = this.petT || (this.petT = {}); if (now - (T[name] == null ? -9 : T[name]) < (name === 'paw' ? 0.06 : 0.25)) return false; T[name] = now;
      try { return this.petSynth(name, Math.min(1, gain)); } catch (e) { return false; }
    },
    // 只管合成，不看静音 / 解锁（冒烟直接调它，写错了会抛出来）。v：0～1
    petSynth(name, v) {
      const c = this.ctx;
      if (!this.pbus) { this.pbus = c.createGain(); this.pbus.connect(this.master); }   // 宠物声音单独一条总线：以后要做「宠物声音」开关只用调它（#242 第 3 问，这次不做）
      const out = this.pbus, r = () => 1 + (Math.random() * 2 - 1) * 0.08, k = r(), dk = r();   // 每次音高、时长各 ±8%
      switch (name) {
        case 'bark': case 'woof': {   // 汪汪：音高先顶一下再掉（330→400→250 Hz），嘴张开再合上（第一共振峰 480→820→520），加低八度粗嗓和一口气声；woof 是打招呼的一声，轻一点、高一点
          const two = name === 'bark', n = two ? 2 : 1, kk = two ? k : k * 1.1, vv = v * (two ? 0.2 : 0.11);
          for (let i = 0; i < n; i++) {
            const w = i * (0.12 * dk + 0.18), m = kk * (i ? 0.93 : 1), d = 0.12 * dk * (i ? 1.1 : 1), a = vv * (i ? 0.85 : 1);
            this.voice({ out, when: w, dur: d, vol: a, att: 0.008, hold: 0.25, sub: 0.35, mid: 0.3, p: [[0, 330 * m], [0.18, 400 * m], [1, 250 * m]], F: [[[480, 820, 520], 3.5, 1], [[1100, 1500, 1000], 5, 0.55], [2500, 6, 0.22]] });
            this.hush({ out, when: w, dur: d * 0.9, f: 1700, f1: 900, q: 0.7, vol: a * 0.3, att: 0.005 });
          }
          break;
        }
        case 'huff': {   // 放下树枝：鼻子里呼一口气，带一点上扬的哼声（500→700 Hz）；然后尾巴拍地三下
          this.hush({ out, dur: 0.17 * dk, f: 1100 * k, f1: 600 * k, q: 0.9, vol: v * 0.1, att: 0.03 });
          this.voice({ out, dur: 0.2 * dk, vol: v * 0.045, att: 0.04, hold: 0.3, type: 'triangle', p: [[0, 500 * k], [1, 700 * k]], F: [[900, 2, 1], [1900, 3, 0.4]] });
          for (let i = 0; i < 3; i++) { const w = 0.3 + i * 0.15 * dk; this.hush({ out, brown: 1, type: 'lowpass', when: w, dur: 0.07, f: 260, q: 0.7, vol: v * 0.2 * (1 - i * 0.15) }); this.tone(88 * k, 0.07, 'sine', v * 0.09, w, 55, out); }
          break;
        }
        case 'paw': this.hush({ out, dur: 0.028, f: 2300 + Math.random() * 900, q: 1.1, vol: v * 0.03 }); break;   // 爪子点地：很轻
        case 'hiss': {   // 嘶：先一下短促的「嗤」，再一段高频气声，快起慢收；排在喇叭两声之后
          const w = 0.34, d = 0.38 * dk;
          this.hush({ out, when: w, dur: 0.03, f: 2600 * k, q: 1.2, vol: v * 0.1 });
          this.hush({ out, when: w + 0.015, dur: d, f: 5200 * k, f1: 3600 * k, q: 0.8, vol: v * 0.11, att: 0.025, hold: 0.3 });
          this.hush({ out, when: w + 0.015, dur: d * 0.8, type: 'highpass', f: 7000, q: 0.5, vol: v * 0.035, att: 0.03, hold: 0.3 });
          break;
        }
        case 'meow': {   // 喵：音高 520→760→430 Hz，共振峰走「咪—啊—呜」，后半段带一点颤
          const d = 0.5 * dk;
          this.voice({ out, dur: d, vol: v * 0.13, att: 0.06, hold: 0.45, vib: [5.5, 7], cents: 7, mid: 0.35, p: [[0, 520 * k], [0.32, 760 * k], [1, 430 * k]], F: [[[420, 1050, 520], 4, 1], [[2300, 1750, 950], 6, 0.5], [3300, 7, 0.15]] });
          this.hush({ out, dur: d * 0.8, f: 2800, q: 0.6, vol: v * 0.006, att: 0.08 });
          break;
        }
        case 'mew': this.voice({ out, dur: 0.2 * dk, vol: v * 0.12, att: 0.015, hold: 0.3, mid: 0.3, p: [[0, 680 * k], [0.3, 960 * k], [1, 600 * k]], F: [[[600, 1150, 700], 4, 1], [[2400, 1900, 1300], 6, 0.5]] }); break;   // 被吓一跳的短促一声
        case 'chitter': {   // 松鼠报警：3～5 声很短的下滑「吱」（约 2.5→2.05 kHz，各 0.03 s，间隔不匀），再两下爪子刮树皮
          const n = 3 + (Math.random() * 3 | 0); let w = 0;
          for (let i = 0; i < n; i++) { const m = k * (0.95 + Math.random() * 0.1);
            this.voice({ out, when: w, dur: 0.03 * dk, vol: v * 0.09 * (1 - i * 0.1), att: 0.003, hold: 0.3, type: 'square', cents: 14, p: [[0, 2500 * m], [1, 2050 * m]], F: [[2700, 2.5, 1], [5200, 4, 0.3]] });
            w += 0.065 + Math.random() * 0.04; }
          for (let i = 0; i < 2; i++) this.hush({ out, when: w + 0.05 + i * 0.11, dur: 0.06, f: 1700 + Math.random() * 600, q: 0.8, vol: v * 0.03, att: 0.01 });
          break;
        }
        default: return false;
      }
      return true;
    },
    play(name) {
      if (!this.ctx) return;
      try {
        switch (name) {
          case 'horn': this.tone(466, 0.16, 'square', 0.07); this.tone(587, 0.16, 'square', 0.06); this.tone(466, 0.22, 'square', 0.07, 0.2); this.tone(587, 0.22, 'square', 0.06, 0.2); break;
          case 'doorOpen': this.tone(1250, 0.035, 'square', 0.025); this.noise(0.07, 2600, 0.07); break;   // 门锁“咔”
          case 'doorShut': this.noise(0.16, 420, 0.42); this.tone(105, 0.15, 'sine', 0.2, 0, 62); break;     // 关门“砰”
          case 'tick': this.tone(1400, 0.03, 'square', 0.02); break;
          case 'pop': this.tone(420, 0.09, 'sine', 0.12, 0, 700); break;
          case 'fob': this.tone(1900, 0.07, 'square', 0.05); this.tone(1900, 0.07, 'square', 0.05, 0.16); break;
          case 'step': this.noise(0.05, 900, 0.035); break;
          case 'bump': this.noise(0.22, 320, 0.5); this.tone(90, 0.18, 'sine', 0.25, 0, 50); break;
          case 'coin': this.tone(988, 0.09, 'triangle', 0.12); this.tone(1319, 0.22, 'triangle', 0.12, 0.08); break;
          case 'wood': this.tone(523, 0.09, 'triangle', 0.1); this.tone(784, 0.14, 'triangle', 0.1, 0.07); break;
          case 'chime': [659, 784, 988].forEach((f, i) => this.tone(f, 0.35, 'sine', 0.09, i * 0.09)); break;
          case 'quest': [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.4, 'triangle', 0.09, i * 0.1)); break;
          case 'stamp': this.noise(0.08, 500, 0.35); this.tone(392, 0.5, 'sine', 0.1, 0.06); this.tone(587, 0.6, 'sine', 0.08, 0.16); break;
          case 'fire': this.noise(0.5, 1800, 0.2); break;
          case 'rustle': this.noise(0.7, 2600, 0.1); this.noise(0.45, 4200, 0.05); break;   // 撞树：树冠沙沙一下
          case 'splash': this.noise(0.3, 2400, 0.12); break;
        }
      } catch (e) { /* 忽略 */ }
    },
    update(dt, car, driving, env, nearFire) {
      const c = this.ctx; if (!c) return; const t = c.currentTime;
      const sp = Math.abs(car.v), e = this.eng;
      if (e) {
        const f = 46 + sp * 7.5 + (driving ? Math.abs(G.inp.th) * 14 : 0);
        e.o1.frequency.setTargetAtTime(f, t, 0.08); e.o2.frequency.setTargetAtTime(f * 1.505, t, 0.08);
        e.f.frequency.setTargetAtTime(200 + sp * 40, t, 0.1); e.g.gain.setTargetAtTime(driving ? 0.028 + Math.abs(G.inp.th) * 0.02 + sp * 0.0012 : 0.0, t, 0.15);
      }
      if (this.wind) { const rough = car.surf === 'road' ? 0.6 : 1; this.wind.ng.gain.setTargetAtTime(0.018 + (driving ? sp * 0.006 * rough : 0), t, 0.2); this.wind.nf.frequency.setTargetAtTime(380 + sp * 60, t, 0.2); }
      // 偶尔的一粒音符：五声音阶，像拇指琴
      this.noteT -= dt; if (this.noteT <= 0) { this.noteT = 1.6 + Math.random() * 3.2; const sc = env.night > 0.5 ? [220, 262, 294, 330, 392, 440] : [262, 294, 330, 392, 440, 523, 587]; const f = sc[Math.random() * sc.length | 0]; this.tone(f, 1.6, 'sine', 0.035); if (Math.random() < 0.4) this.tone(f * 1.5, 1.4, 'sine', 0.02, 0.18); }
      // 夜里的虫、白天的鸟、火堆的噼啪
      this.chirpT -= dt; if (this.chirpT <= 0) {
        if (env.night > 0.6) { this.chirpT = 0.5 + Math.random() * 1.2; for (let i = 0; i < 3; i++) this.tone(4200 + Math.random() * 300, 0.035, 'sine', 0.012, i * 0.06); }
        else { this.chirpT = 2.5 + Math.random() * 5; const b = 2200 + Math.random() * 900; this.tone(b, 0.09, 'sine', 0.02, 0, b * 1.3); this.tone(b * 1.2, 0.08, 'sine', 0.018, 0.13, b * 0.9); }
      }
      if (nearFire && Math.random() < dt * 5) this.noise(0.04, 2500 + Math.random() * 2000, 0.05 * nearFire);
    }
  };
})();
