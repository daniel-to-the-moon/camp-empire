// 触屏按键（core.js 的 G.press）和倒车加速。真正的两指操作在冒烟里用 CDP 模拟。
import { describe, expect, it } from 'vitest';
import { loadVanlife } from './helpers/vanlife';
import page from '../public/vanlife/index.html?raw';

type Any = any;
const button = () => { const on: Any = {}; return { on, classList: { add() {}, remove() {} }, setPointerCapture() {}, addEventListener(t: string, f: Any) { on[t] = f; } } as Any; };

describe('触屏按键', () => {
  it('按下就生效，只认自己那根手指；松开、被打断都收尾一次；键盘点击也行', () => {
    const G = loadVanlife(), el = button(), log: Any[] = []; G.press(el, () => log.push('dn'), (ok: boolean) => log.push(ok));
    el.on.pointerdown({ pointerId: 7, button: 0 }); expect(log).toEqual(['dn']);
    el.on.pointerdown({ pointerId: 8, button: 0 }); el.on.pointerup({ pointerId: 8, type: 'pointerup' }); expect(log).toEqual(['dn']);
    el.on.pointerup({ pointerId: 7, type: 'pointerup' }); el.on.lostpointercapture({ pointerId: 7, type: 'lostpointercapture' }); expect(log).toEqual(['dn', true]);
    el.on.click({ detail: 1 }); expect(log).toEqual(['dn', true]); el.on.click({ detail: 0 }); expect(log).toEqual(['dn', true, 'dn', true]);
    el.on.pointerdown({ pointerId: 9, button: 0 }); el.on.pointercancel({ pointerId: 9, type: 'pointercancel' }); expect(log.slice(4)).toEqual(['dn', false]);
  });
  it('按了多久看手指真正按下和抬起的时刻：处理得晚也算轻点', () => {
    const G = loadVanlife(), el = button(), ms: number[] = []; G.press(el, () => {}, (_ok: boolean, d: number) => ms.push(d));
    el.on.pointerdown({ pointerId: 2, button: 0, timeStamp: 1000 }); el.on.pointerup({ pointerId: 2, type: 'pointerup', timeStamp: 1060 }); el.on.click({ detail: 0 }); expect(ms).toEqual([60, 0]);
  });
});
describe('倒退也能加速', () => {
  it('房车：不按 4.4 m/s 封顶，按住加速能到 6 以上、不过 9.6，松开慢回来', () => {
    const G = loadVanlife(), C = G.Car; C.x = 0; C.z = 0; C.yaw = 0;
    const run = (sec: number, r: boolean) => { let top = 0; for (let t = 0; t < sec; t += 1 / 60) { C.x = 0; C.z = 0; C.yaw = 0; C.update(1 / 60, { th: -1, st: 0, brake: false, run: r }, true); top = Math.max(top, -C.v); } return top; };
    expect(run(6, false) < 5.4).toBe(true); const f = run(6, true); expect(f).toBeGreaterThan(6); expect(f < 9.7).toBe(true); run(4, false); expect(-C.v < 5.5).toBe(true);
  });
  it('雪橇：按住奔驰倒得更快，打满方向也不折叠、不横滑', () => {
    const G = loadVanlife(), X = G.Xmas, D = X.deer, S = X.sl, DT = 1 / 60; X.set(true); X.home(); G.Me.mode = 'walk'; G.Me.x = S.x; G.Me.z = S.z - 1.5; expect(X.mount()).toBe(true);
    for (const st of [0, 1, -1]) {
      S.x = -30; S.z = 0; S.yaw = 0; D.x = -30; D.z = X.HITCH; D.yaw = 0; D.v = D.w = 0; let slip = 0, path = 0, fold = 0, top = 0;
      for (let t = 0; t < 3; t += DT) { const x = S.x, z = S.z, y = S.yaw; G.Me.update(DT, { th: -1, st, run: true }); X.tick(DT, true); const dx = S.x - x, dz = S.z - z, m = (y + S.yaw) / 2; slip += Math.abs(dx * Math.cos(m) - dz * Math.sin(m)); path += Math.hypot(dx, dz); fold = Math.max(fold, Math.abs(Math.atan2(Math.sin(D.yaw - S.yaw), Math.cos(D.yaw - S.yaw)))); top = Math.max(top, -D.v); }
      expect(top).toBeGreaterThan(3); expect(fold < 0.75).toBe(true); expect(slip < path * 0.1).toBe(true);
    }
  });
});
describe('加载进度', () => {
  it('脚本总数和页面里的一致，否则进度会卡在半路或冲过头', () => {
    const n = (page.match(/<script src="js\//g) || []).length;
    expect(page).toContain('Math.max(all, ' + n + ')');
  });
  it('加载画面的样式只管加载画面：类名都挂在 #boot 下面（重名把补给站的小车撑宽过一次）', () => {
    const css = page.slice(page.indexOf('/* 首次加载：'), page.indexOf('</style>', page.indexOf('/* 首次加载：')));
    expect(css.length).toBeGreaterThan(1000); expect(/(^|[},])\s*\.b[a-z]/m.test(css)).toBe(false);
  });
});
