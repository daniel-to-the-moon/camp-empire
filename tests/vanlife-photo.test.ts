import { describe, expect, it } from 'vitest';
import { loadVanlife } from './helpers/vanlife';

describe('照片', () => {
  it('家位、补给站、镜湖、风车、松林、沙湾都先拍远景，车露得出来，机位不跑到山谷外面', () => {
    const G: any = loadVanlife(); G.playing = true; G.R.canvas = { width: 1280, height: 800 };
    const C = G.Car, home = G.W.pitches[0], near: string[] = [];
    for (const id of ['home', 'shop', 'lake', 'mill', 'woods', 'dunes']) {
      const s = id === 'home' ? home : G.Away.spot(id); C.place(s.x, s.z, s.yaw);
      for (let i = 0; i < 20; i++) C.update(0.033, { th: 0, st: 0, brake: true }, true);
      G.Me.mode = 'drive'; const c = G.photoCam(), d = Math.hypot(c.pos[0] - C.x, c.pos[2] - C.z);
      if (!(c.wide && d >= 17 && G.photoVis(c) >= 0.8 && Math.max(Math.abs(c.pos[0]), Math.abs(c.pos[2])) <= G.W.LIMIT - 4)) near.push(id + ' ' + d.toFixed(1));
    }
    expect(near).toEqual([]);
  });
  it('拍立得的颜色：偏暖、不发灰，暗的会提亮', () => {
    const G: any = loadVanlife(), px = (r: number, g: number, b: number) => { const d = new Uint8ClampedArray(20 * 14 * 4); for (let i = 0; i < d.length; i += 4) { d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255; } G.tone(d, 20, 14, 11); const k = (7 * 20 + 14) * 4; return [d[k], d[k + 1], d[k + 2]]; };
    const grey = px(190, 190, 190), dark = px(60, 60, 60), blue = px(70, 120, 200);
    expect(grey[0]).toBeGreaterThan(grey[2]); expect((dark[0] + dark[1] + dark[2]) / 3).toBeGreaterThan(75); expect(blue[2] - blue[0]).toBeGreaterThan(90);
  });
});
