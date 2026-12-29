// 在 node:vm 里无画面地跑 public/vanlife/js 的真代码：DOM、渲染、声音都是空壳，只用来测玩法逻辑。画面和交互在 scripts/e2e/vanlife-smoke.mjs。
// @ts-expect-error 仓库不装 @types/node
import vm from 'node:vm';

type Any = any;
const SRC = import.meta.glob('../../public/vanlife/js/*.js', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const ORDER = ['core', 'world', 'roads', 'models', 'game', 'drive', 'acts', 'ride', 'garage', 'routines', 'audio', 'carols', 'shelf', 'stickers', 'marks', 'ui', 'dims', 'start', 'dash', 'main', 'scene', 'story', 'away', 'outing', 'guitar', 'sit', 'animals', 'xmas', 'camp', 'poke', 'auto'];

/** 怎么取、怎么调都不报错的空壳 */
function stub(): Any {
  return new Proxy(function () {}, {
    get: (o: Any, k) => (k === Symbol.toPrimitive ? () => 0 : k === Symbol.iterator ? function* () {} : k === 'length' ? 0 : k === 'textContent' ? '' : k in o && k !== 'name' ? o[k] : stub()),
    set: (o: Any, k, v) => ((o[k] = v), true),
    apply: () => stub(),
    construct: () => stub(),
  });
}
function element(): Any {
  const cl = new Set<string>();
  return {
    style: { setProperty() {} }, children: [], dataset: {}, hidden: false, textContent: '', innerHTML: '', width: 300, height: 300, offsetWidth: 50, scrollTop: 0, onclick: null,
    classList: { add: (c: string) => cl.add(c), remove: (c: string) => cl.delete(c), toggle: (c: string, f?: boolean) => (f ? cl.add(c) : cl.delete(c)), contains: (c: string) => cl.has(c) },
    addEventListener() {}, appendChild(c: Any) { this.children.push(c); }, append() {}, insertBefore() {}, querySelectorAll: () => [], querySelector: () => null, setAttribute() {}, getAttribute: () => '', removeAttribute() {}, focus() {}, remove() {},
    getContext: () => stub(), closest: () => null, toDataURL: () => 'data:x',
  };
}

export function loadVanlife(seed = 5): Any {
  const els: Record<string, Any> = {}, store: Record<string, string> = {};
  const document: Any = { readyState: 'loading', hidden: false, title: '', documentElement: element(), head: element(), body: element(), activeElement: null, getElementById: (i: string) => (els[i] ??= element()), createElement: element, querySelectorAll: () => [], querySelector: () => null, addEventListener() {} };
  const c: Any = {
    console, Math, Date, JSON, document, URLSearchParams, URL, crypto: globalThis.crypto, performance: { now: () => 0 }, innerWidth: 1000, innerHeight: 700,
    location: { search: '?away=1&sandbox=1', href: 'http://x/', hostname: 'localhost' }, navigator: { language: 'zh-CN' },
    localStorage: { getItem: (k: string) => store[k] ?? null, setItem(k: string, v: string) { store[k] = v; }, removeItem(k: string) { delete store[k]; } },
    addEventListener() {}, matchMedia: () => ({ matches: false }), requestAnimationFrame: () => 0, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, getComputedStyle: () => stub(),
  };
  c.window = c;
  vm.createContext(c);
  for (const f of ORDER) vm.runInContext(SRC[`../../public/vanlife/js/${f}.js`], c, { filename: `${f}.js` });
  const G: Any = c.G;
  for (const k of ['draw', 'drawTex', 'flush', 'updateTex']) G.R[k] = () => {};
  G.R.init = () => true;
  G.R.mesh = () => ({});
  G.R.canvasTex = () => ({});
  G.toasts = [];
  G.UI.toast = (t: string) => G.toasts.push(t);
  G.UI.toastMerge = (_k: string, h: string, t: string) => G.toasts.push(h + t);
  G.UI.bubbles = [];
  G.UI.sayAt = (f: Any, text: string) => { G.UI.bubbles.push({ el: { remove() {} }, fn: f, t: 1, text }); };   // 台词要留一个对象，acts.js 会往上面写是谁说的
  G.UI.say = G.UI.flash = () => {};
  G.W.build(); G.W.buildDynamic(); G.buildModels(); G.Gar.build();
  G.random = G.rng(seed);
  G.S.guideDone = G.S.started = true;
  G.playing = true;
  G.UI.modal = null;
  G.Guests.init();
  const hp = G.W.pitches[0];
  G.Car.place(hp.x, hp.z, hp.yaw);
  G.env = G.Env.compute(G.S.clock);
  /** 让一位露营者停好 */
  G.park = (id: string, awning = 0) => {
    const e = G.Guests.list.find((x: Any) => x.p.id === id), q = (G.Guests.arrive(e), (e.st = 'parked'), (e.x = e.p.x), (e.z = e.p.z), (e.yaw = e.p.yaw), G.Guests.charPos(e));
    e.t = 600; e.toured = true; e.g.up.awning = awning; e.cx = q[0]; e.cz = q[1];
    return e;
  };
  G.step = (sec: number, th = 0) => {
    for (let t = 0; t < sec; t += 1 / 30) {
      const dt = 1 / 30, inp = { th, st: 0 }, drive = G.Me.mode === 'drive';
      G.Car.update(dt, inp, drive && !G.Gar.busy());
      G.Gar.towTick(dt);
      if (!drive) G.Me.update(dt, inp);
      G.Guests.update(dt); G.Ride.tick(dt); G.actTick(dt); G.Guitar.tick(dt);
    }
  };
  return G;
}
