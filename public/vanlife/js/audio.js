/* Vanilo · 声音：其余用 WebAudio 现场合成。喇叭播放入库采样（署名见 assets/LEDGER.md） */
'use strict';
(function () {
  const A = G.A = {
    ctx: null, on: true, eng: null, noteT: 0, chirpT: 3, hornBuf: null, hornLoading: null, hornQueued: false,
    init() {
      if (this.ctx) { if (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted') this.ctx.resume(); return; }   // 手机上来过电话、切过后台，下一次触碰时接着响
      try {
        const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
        const c = this.ctx = new AC(); this.master = c.createGain(); this.master.gain.value = G.S.mute ? 0 : 0.8; this.master.connect(c.destination);
        this.loadHorn();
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
    sample(name, vol) {
      const c = this.ctx, S = this.smp || (this.smp = {}); if (!c || !c.decodeAudioData) return; const t0 = c.currentTime;
      if (!S[name]) S[name] = fetch('audio/' + name + '.mp3').then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(b => new Promise((ok, no) => c.decodeAudioData(b, ok, no))).catch(() => { S[name] = null; });
      if (vol) S[name].then(b => { if (!b || G.S.mute || c.currentTime - t0 > 1) return; const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; g.gain.value = vol; s.connect(g); g.connect(this.master); s.start(); });
    },
    noise(dur, freq, vol) {
      const c = this.ctx; if (!c) return; const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime;
      s.buffer = this.noiseBuf; f.type = 'lowpass'; f.frequency.value = freq; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f); f.connect(g); g.connect(this.master); s.start(t, Math.random()); s.stop(t + dur + 0.05);
    },
    // 原文件未转码。增益 1：采样峰值已接近满幅，再乘 master 0.8，不削波。
    loadHorn() {
      if (this.hornBuf || this.hornLoading || !this.ctx) return this.hornLoading;
      const c = this.ctx;
      this.hornLoading = fetch('audio/81173__mkoenig__horn-honk.wav').then((r) => {
        if (!r.ok) throw new Error('horn'); return r.arrayBuffer();
      }).then((b) => c.decodeAudioData(b)).then((buf) => { this.hornBuf = buf; return buf; }).catch(() => { this.hornLoading = null; return null; });
      return this.hornLoading;
    },
    playHorn() {
      const start = (buf) => {
        try {
          const c = this.ctx; if (!buf || !c) return;
          if (c.state === 'suspended') c.resume();
          const s = c.createBufferSource(), g = c.createGain();
          g.gain.value = 1; s.buffer = buf; s.connect(g); g.connect(this.master); s.start();
        } catch (e) { /* 忽略 */ }
      };
      if (this.hornBuf) { start(this.hornBuf); return; }
      if (this.hornQueued) return;
      this.hornQueued = true;
      const p = this.loadHorn();
      if (!p) { this.hornQueued = false; return; }
      p.then((buf) => { this.hornQueued = false; start(buf); });
    },
    play(name) {
      if (!this.ctx) return;
      try {
        switch (name) {
          case 'horn': this.playHorn(); break;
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
