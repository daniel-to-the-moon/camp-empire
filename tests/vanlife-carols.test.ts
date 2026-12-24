// 圣诞雪谷的背景音乐（public/vanlife/js/carols.js）和铃铛限频。好不好听要真人听。
import { describe, expect, it } from 'vitest';
import { loadVanlife } from './helpers/vanlife';

type Any = any;
const sum = (s: string) => s.split(' ').filter((_, i) => i % 2).reduce((a, x) => a + Number(x), 0);
/** 假的声音环境：只数排了几个音 */
function ctx() {
  const p = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {}, linearRampToValueAtTime() {} });
  const c: Any = { currentTime: 0, notes: 0, createGain: () => ({ gain: p(), connect() {} }), createBiquadFilter: () => ({ frequency: p(), Q: p(), connect() {} }), createDelay: () => ({ delayTime: p(), connect() {} }), createOscillator: () => ({ frequency: p(), detune: p(), connect() {}, start() { c.notes++; }, stop() {} }) };
  return c;
}

describe('圣诞音乐', () => {
  it('四首：旋律和和弦的拍数对得上，是整小节，音都在一个好听的音域里', () => {
    const { SONGS, score } = loadVanlife().Carols; expect(SONGS).toHaveLength(4);
    for (const s of SONGS) {
      expect(sum(s.mel)).toBeCloseTo(sum(s.ch), 6); expect((sum(s.mel) - (s.lead || 0)) % s.bar).toBeCloseTo(0, 6);
      const m = score(s).ev.filter((e: Any) => e[3] === 'm').map((e: Any) => e[1]); expect(Math.min(...m)).toBeGreaterThan(70); expect(Math.max(...m) < 90).toBe(true);
    }
  });
  it('只在圣诞雪谷里放；平日、静音、关掉、弹吉他时不放；放完一首接下一首', () => {
    const G = loadVanlife(), C = G.Carols, c = ctx(); G.A.ctx = c; G.A.master = {}; C.tick(); expect(c.notes).toBe(0);
    G.Xmas.set(true); const run = (sec: number) => { for (let t = 0; t < sec; t += 0.3) { c.currentTime += 0.3; C.tick(); } };
    run(5); expect(c.notes).toBeGreaterThan(5); expect(C.cur.id).toBe('silent'); run(75); expect(C.cur.id).toBe('tree');
    for (const [on, off] of [[() => { G.S.mute = true; }, () => { G.S.mute = false; }], [() => { G.Xmas.opt().music = 0; }, () => { G.Xmas.opt().music = 1; }], [() => { G.Guitar.on = true; }, () => { G.Guitar.on = false; }]]) { on!(); C.tick(); const n = c.notes; run(4); expect(c.notes).toBe(n); off!(); }
  });
  it('铃铛 1.5 秒内不重复', () => {
    const G = loadVanlife(), c = ctx(); G.A.ctx = c; G.A.master = {}; G.Xmas.bells(); G.Xmas.bells(); expect(c.notes).toBe(3); c.currentTime = 2; G.Xmas.bells(1); expect(c.notes).toBe(6);
  });
});
