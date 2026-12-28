/* Vanilo · 核心：数学、几何构建、WebGL2 渲染器（无外部依赖） */
'use strict';
const G = window.G = {};

/* ---------- 语言 ----------
   选哪种语言、词表怎么查在 js/lang.js（VL）。tt('中文', 'English') 按当前语言取一句：中文、英文就写在代码里，别的语言拿这两句去查词表，查不到用英文。
   tf 同 tt，{0} {1} 换成后面的参数（各语言里先后可以不同）。ttb() 把两句都留下（名字对照用），G.pk() 再按当前语言取。
   G.EN：不是中文（排版按字母文字走）；G.LAT：用拉丁字母的语言。 */
const VLX = window.VL;
G.LANG = VLX ? VLX.lang : /^zh\b/i.test(navigator.language || '') ? 'zh' : 'en';
G.EN = G.LANG !== 'zh' && G.LANG !== 'zh-Hant';
G.LAT = !['zh', 'zh-Hant', 'ja', 'ko'].includes(G.LANG);
G.LTAG = G.LANG === 'zh' ? 'zh-CN' : VLX ? VLX.tag(G.LANG) : 'en';   // 日期等用的语言标签
const tt = G.LANG === 'zh' ? (zh) => zh : G.LANG === 'en' ? (zh, en) => en : (zh, en) => VLX.tr(zh, en);
const tf = (zh, en, ...a) => tt(zh, en).replace(/\{(\d)\}/g, (m, i) => a[i]);
// v0.9（#203）：触屏上不教键盘。判定和 index.html 里显示触屏按钮（#touch）的媒体查询是同一条；kb(键盘说法, 触屏说法)
G.touchUI = () => !!(window.matchMedia && matchMedia('(pointer:coarse),(max-width:760px)').matches);
// 按键：按下就生效，每根手指各算各的。不用 click——手机上第二根手指按下去时浏览器不发 click。键盘和读屏的「点击」（detail 为 0）照样走一遍
G.press = (el, dn, up) => {
  let id = null, at = 0;   // 按了多久用手指真正按下、抬起的时刻（timeStamp）算：手机一卡，处理得晚也不会把轻点当成长按
  const end = (e) => { if (id === null || e.pointerId !== id) return; id = null; el.classList.remove('dn'); G.A.init(); if (up) up(e.type === 'pointerup', e.timeStamp - at); };
  el.addEventListener('pointerdown', (e) => { if (id !== null || e.button > 0) return; id = e.pointerId; at = e.timeStamp; try { el.setPointerCapture(id); } catch (x) { /* 模拟的手指没有捕获 */ } el.classList.add('dn'); G.A.init(); dn(); });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, end);
  el.addEventListener('click', (e) => { if (e.detail) return; G.A.init(); dn(); if (up) up(true, 0); });
  el.addEventListener('touchend', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });   // 不补发 click：按键刚打开的面板不会被同一下点穿
  el.addEventListener('contextmenu', (e) => e.preventDefault());
};
const kb = (desk, touch) => G.touchUI() ? touch : desk;
const ttb = (zh, en) => zh + '\u001f' + en;
G.pk = (s) => { s = String(s); const i = s.indexOf('\u001f'); return i < 0 ? s : tt(s.slice(0, i), s.slice(i + 1)); };
G.setLang = (l) => {
  try { localStorage.setItem('vanilo.lang', l); } catch (e) { /* 记不住也能切 */ }
  if (G.save && G.playing) G.save();
  const u = new URL(location.href); u.searchParams.delete('lang'); if (u.href === location.href) location.reload(); else location.replace(u.href);
};
G.langName = () => VLX ? VLX.name(G.LANG) : G.EN ? 'English' : '简体中文';
G.langMenu = (btn) => { G.A.init(); G.A.play('tick'); VLX.menu(btn, G.LANG, G.setLang); };
document.documentElement.lang = G.LTAG; if (G.LAT) document.documentElement.classList.add('lat');
if (G.LANG !== 'zh') {   // 页面里写死的字：data-en 换正文，data-en-title / data-en-aria-label 换属性
  document.title = tt(document.title, 'campEmpire · Camper Valley');
  document.querySelectorAll('[data-en]').forEach(el => { el.textContent = tt(el.textContent, el.getAttribute('data-en')); });
  for (const a of ['title', 'aria-label']) document.querySelectorAll('[data-en-' + a + ']').forEach(el => el.setAttribute(a, tt(el.getAttribute(a), el.getAttribute('data-en-' + a))));
}

/* ---------- 数学 ---------- */
// 列主序 4x4；坐标系：Y 向上，车头朝 +Z，车左侧为 +X（右手系）
G.M = {
  ident() { const m = new Float32Array(16); m[0] = m[5] = m[10] = m[15] = 1; return m; },
  mul(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
    return o;
  },
  chain() { let m = arguments[0]; for (let i = 1; i < arguments.length; i++) m = G.M.mul(m, arguments[i]); return m; },
  trans(x, y, z) { const m = G.M.ident(); m[12] = x; m[13] = y; m[14] = z; return m; },
  scale(x, y, z) { const m = G.M.ident(); m[0] = x; m[5] = y; m[10] = z; return m; },
  rotX(a) { const m = G.M.ident(), c = Math.cos(a), s = Math.sin(a); m[5] = c; m[6] = s; m[9] = -s; m[10] = c; return m; },
  rotY(a) { const m = G.M.ident(), c = Math.cos(a), s = Math.sin(a); m[0] = c; m[2] = -s; m[8] = s; m[10] = c; return m; },
  rotZ(a) { const m = G.M.ident(), c = Math.cos(a), s = Math.sin(a); m[0] = c; m[1] = s; m[4] = -s; m[5] = c; return m; },
  // 位置 + 偏航(yaw) + 抬头(pitch,正=车头上扬) + 侧倾(roll,正=向右倾)
  pose(x, y, z, yaw, pitch, roll) {
    const M = G.M;
    return M.chain(M.trans(x, y, z), M.rotY(yaw || 0), M.rotX(-(pitch || 0)), M.rotZ(roll || 0));
  },
  persp(fovy, aspect, n, f) {
    const m = new Float32Array(16), t = 1 / Math.tan(fovy / 2);
    m[0] = t / aspect; m[5] = t; m[10] = (f + n) / (n - f); m[11] = -1; m[14] = 2 * f * n / (n - f);
    return m;
  },
  ortho(l, r, b, t, n, f) {
    const m = G.M.ident();
    m[0] = 2 / (r - l); m[5] = 2 / (t - b); m[10] = -2 / (f - n);
    m[12] = -(r + l) / (r - l); m[13] = -(t + b) / (t - b); m[14] = -(f + n) / (f - n);
    return m;
  },
  lookAt(e, t, up) {
    let fx = t[0] - e[0], fy = t[1] - e[1], fz = t[2] - e[2];
    let l = Math.hypot(fx, fy, fz) || 1; fx /= l; fy /= l; fz /= l;
    let sx = fy * up[2] - fz * up[1], sy = fz * up[0] - fx * up[2], sz = fx * up[1] - fy * up[0];
    l = Math.hypot(sx, sy, sz) || 1; sx /= l; sy /= l; sz /= l;
    const ux = sy * fz - sz * fy, uy = sz * fx - sx * fz, uz = sx * fy - sy * fx;
    const m = G.M.ident();
    m[0] = sx; m[4] = sy; m[8] = sz; m[1] = ux; m[5] = uy; m[9] = uz; m[2] = -fx; m[6] = -fy; m[10] = -fz;
    m[12] = -(sx * e[0] + sy * e[1] + sz * e[2]);
    m[13] = -(ux * e[0] + uy * e[1] + uz * e[2]);
    m[14] = fx * e[0] + fy * e[1] + fz * e[2];
    return m;
  },
  tp(m, x, y, z) { return [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]]; },
  td(m, x, y, z) { return [m[0] * x + m[4] * y + m[8] * z, m[1] * x + m[5] * y + m[9] * z, m[2] * x + m[6] * y + m[10] * z]; },
  // 把单位盒（中心在原点、边长 1）拉成从 a 到 b 的一根“骨头”
  seg(a, b, tx, ty) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
    const len = Math.hypot(dx, dy, dz) || 1e-4;
    const yaw = Math.atan2(dx, dz), pit = Math.asin(Math.max(-1, Math.min(1, dy / len)));
    const M = G.M;
    return M.chain(M.trans((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), M.rotY(yaw), M.rotX(-pit), M.scale(tx, ty, len));
  }
};

G.clamp = (v, a, b) => v < a ? a : v > b ? b : v;
G.lerp = (a, b, t) => a + (b - a) * t;
G.smooth = (a, b, x) => { const t = G.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
G.damp = (cur, target, rate, dt) => cur + (target - cur) * (1 - Math.exp(-rate * dt));
G.angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
G.hex = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
G.mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
G.mul3 = (a, s) => [a[0] * s, a[1] * s, a[2] * s];

G.rng = (seed) => { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
G.hash2 = (x, y) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
G.vnoise = (x, y) => {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = G.hash2(xi, yi), b = G.hash2(xi + 1, yi), c = G.hash2(xi, yi + 1), d = G.hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
};
G.fbm = (x, y) => G.vnoise(x, y) * 0.55 + G.vnoise(x * 2.1 + 5.2, y * 2.1 - 3.7) * 0.3 + G.vnoise(x * 4.3 - 1.3, y * 4.3 + 8.1) * 0.15;

/* ---------- 几何构建 ---------- */
// 顶点：pos3 nrm3 col3 emissive1
class Geo {
  constructor() { this.d = []; this.m = null; }
  _v(p, n, c, e) {
    const m = this.m;
    if (m) { p = G.M.tp(m, p[0], p[1], p[2]); n = G.M.td(m, n[0], n[1], n[2]); const l = Math.hypot(n[0], n[1], n[2]) || 1; n = [n[0] / l, n[1] / l, n[2] / l]; }
    this.d.push(p[0], p[1], p[2], n[0], n[1], n[2], c[0], c[1], c[2], e || 0);
  }
  tri(a, b, c, col, e) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1;
    const n = [nx / l, ny / l, nz / l];
    this._v(a, n, col, e); this._v(b, n, col, e); this._v(c, n, col, e);
  }
  quad(a, b, c, d, col, e) { this.tri(a, b, c, col, e); this.tri(a, c, d, col, e); }
  // 盒子：o.m 局部矩阵（先于 this.m）、o.e 自发光、o.top 顶面颜色、o.tx/o.tz 顶面收分比例
  box(cx, cy, cz, sx, sy, sz, col, o) {
    o = o || {};
    const hx = sx / 2, hy = sy / 2, hz = sz / 2, tx = o.tx == null ? 1 : o.tx, tz = o.tz == null ? 1 : o.tz, bx = o.bx == null ? 1 : o.bx, bz = o.bz == null ? 1 : o.bz;
    let P = [
      [-hx * bx, -hy, -hz * bz], [hx * bx, -hy, -hz * bz], [hx * bx, -hy, hz * bz], [-hx * bx, -hy, hz * bz],
      [-hx * tx, hy, -hz * tz], [hx * tx, hy, -hz * tz], [hx * tx, hy, hz * tz], [-hx * tx, hy, hz * tz]
    ];
    if (o.m) P = P.map(p => G.M.tp(o.m, p[0], p[1], p[2]));
    P = P.map(p => [p[0] + cx, p[1] + cy, p[2] + cz]);
    const e = o.e || 0, side = col, top = o.top || [Math.min(1, col[0] * 1.06), Math.min(1, col[1] * 1.06), Math.min(1, col[2] * 1.06)];
    const bot = [col[0] * 0.82, col[1] * 0.82, col[2] * 0.82];
    this.quad(P[7], P[6], P[5], P[4], top, e);
    this.quad(P[0], P[1], P[2], P[3], bot, e);
    this.quad(P[3], P[2], P[6], P[7], side, e);
    this.quad(P[1], P[0], P[4], P[5], side, e);
    this.quad(P[2], P[1], P[5], P[6], side, e);
    this.quad(P[0], P[3], P[7], P[4], side, e);
    return this;
  }
  // 柱/锥：axis 'y'(默认)|'x'|'z'；rb 底半径 rt 顶半径
  cyl(cx, cy, cz, rb, rt, h, seg, col, o) {
    o = o || {}; const e = o.e || 0, ax = o.axis || 'y', cap = o.cap || col, ph = o.phase || 0;
    const map = (x, y, z) => ax === 'y' ? [cx + x, cy + y, cz + z] : ax === 'x' ? [cx + y, cy + x, cz + z] : [cx + x, cy + z, cz + y];
    for (let i = 0; i < seg; i++) {
      const a0 = ph + i / seg * Math.PI * 2, a1 = ph + (i + 1) / seg * Math.PI * 2;
      const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
      const b0 = map(c0 * rb, -h / 2, s0 * rb), b1 = map(c1 * rb, -h / 2, s1 * rb), t0 = map(c0 * rt, h / 2, s0 * rt), t1 = map(c1 * rt, h / 2, s1 * rt);
      const shade = 0.9 + 0.1 * ((i % 2) ? 1 : 0.6);
      const sc = [col[0] * shade, col[1] * shade, col[2] * shade];
      if (rt > 0.001) this.quad(b0, t0, t1, b1, sc, e); else this.tri(b0, t0, b1, sc, e);
      if (rt > 0.001 && !o.noCap) this.tri(map(0, h / 2, 0), t1, t0, cap, e);
      if (!o.noCap) this.tri(map(0, -h / 2, 0), b0, b1, [cap[0] * 0.8, cap[1] * 0.8, cap[2] * 0.8], e);
    }
    return this;
  }
  build() { return G.R.mesh(new Float32Array(this.d)); }
}
G.Geo = Geo;

/* ---------- 渲染器 ---------- */
const VS_MAIN = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in vec4 aCol;
uniform mat4 uVP, uModel, uShadowVP;
out vec3 vW; out vec3 vN; out vec4 vC; out vec4 vS;
void main(){ vec4 w = uModel*vec4(aPos,1.0); vW=w.xyz; vN=mat3(uModel)*aNrm; vC=aCol; vS=uShadowVP*w; gl_Position=uVP*w; }`;
const FS_MAIN = `#version 300 es
precision highp float; precision highp sampler2DShadow;
precision highp sampler2D; uniform sampler2D uNoise; uniform vec3 uSunT, uGlow, uShade;
in vec3 vW; in vec3 vN; in vec4 vC; in vec4 vS; out vec4 o;
uniform vec3 uSunDir, uSunCol, uSkyCol, uGndCol, uFogCol, uCam, uTint;
uniform float uFogDen, uAlpha, uEmitMul, uEmitAdd, uShadowOn, uFogMul, uSnow, uSnowY;
uniform sampler2DShadow uShadow;
uniform vec3 uSpotPos, uSpotDir, uSpotCol; uniform float uSpotOn, uSpotWide;
uniform vec4 uFire; uniform vec3 uFireCol;
void main(){
  vec3 n = normalize(vN); vec3 V = uCam - vW; float dist = length(V);
  if(dot(n,V) < 0.0) n = -n;
  vec3 base = vC.rgb*uTint;
  // 圣诞地图包的积雪：朝上的面盖白；路面（顶点 e 是一点点负数，world.js / roads.js 标的）压薄；火塘边化开；水面以下不盖。uSnow 为 0 时这段不起作用
  if(uSnow > 0.0){
    float k = uSnow*smoothstep(0.14,0.72,n.y)*smoothstep(uSnowY-0.02,uSnowY+0.12,vW.y)*(1.0-clamp(vC.a*4.0,0.0,1.0));
    k *= vC.a < -0.005 ? 0.52 : 0.94;
    if(uFire.w > 0.01) k *= smoothstep(1.3,3.0,distance(vW.xz,uFire.xz));
    base = mix(base, vec3(0.85,0.89,0.97)*(0.93+0.07*fract(sin(dot(floor(vW.xz*3.0),vec2(12.9898,78.233)))*43758.5453)), k);
  }
  float ndl = max(dot(n,uSunDir),0.0);
  float sh = 1.0;
  if(uShadowOn > 0.5){
    vec3 p = vS.xyz/vS.w*0.5+0.5;
    if(p.x>0.002 && p.x<0.998 && p.y>0.002 && p.y<0.998 && p.z<1.0){
      p.z -= 0.0011 + 0.0022*(1.0-ndl);
      float t = 1.0/2048.0;
      sh = (texture(uShadow, p + vec3(-t,-t,0.)) + texture(uShadow, p + vec3(t,-t,0.)) + texture(uShadow, p + vec3(-t,t,0.)) + texture(uShadow, p + vec3(t,t,0.)))*0.25;
      float edge = max(abs(p.x-0.5), abs(p.y-0.5))*2.0;
      sh = mix(sh, 1.0, smoothstep(0.85,1.0,edge));
    }
  }
  // 云影：和头顶那层云同一张图、同一阵风，顺着光投下来
  if(uShade.z > 0.0){ vec2 q = (vW.xz + uSunDir.xz/max(uSunDir.y,0.3)*80.0)*0.0021 + uShade.xy; sh *= 1.0 - uShade.z*smoothstep(0.48,0.68,textureLod(uNoise,q,0.0).r); }
  vec3 amb = mix(uGndCol, uSkyCol, n.y*0.5+0.5);
  vec3 lit = base*(amb + uSunCol*ndl*sh);
  // headlights (spot)
  vec3 L = uSpotPos - vW; float d = length(L); L /= max(d,0.001);
  float cone = smoothstep(uSpotWide, uSpotWide+0.14, dot(-L, uSpotDir));
  float satt = cone*uSpotOn/(1.0 + 0.012*d*d) * (max(dot(n,L),0.0)*0.55+0.45) * smoothstep(0.3,1.6,d);
  lit += base*uSpotCol*satt;
  // campfire (point light)
  vec3 Lf = uFire.xyz - vW; float df = length(Lf);
  lit += base*uFireCol*uFire.w*(max(dot(n,Lf/max(df,0.001)),0.0)*0.6+0.4)/(1.0+0.05*df*df);
  float e = clamp(vC.a*uEmitMul + uEmitAdd, 0.0, 1.0);
  vec3 col = mix(lit, base*1.35, e);
  float f = 1.0 - exp(-pow(dist*uFogDen*uFogMul, 2.0));
  // 朝着太阳的那边，远处的空气泛暖光（和天空地平线同一个算法，接得上）
  float s0 = max(dot(-V/dist,uSunT),0.0);
  col = mix(col, uFogCol + uGlow*(pow(s0,18.0)*0.28 + pow(s0,3.0)*0.10), f*(1.0-e*0.6));
  o = vec4(col, uAlpha);
}`;
// 挡在镜头和车之间的东西整件淡出（用户 2026-12-28：不要用平面切，整件处理、轮廓完整）。只有 cam.cut 时才用这一份，平时的着色器一个字没多。
// 地图是一整张网格，树按圆柱圈出来：uCutC 每项 (x, z, 半径, 离地多高以上)；车、帐子、人单独画，按归属整件算：uCutAll 1 = 整件淡，-1 = 永远不淡（你自己的车），0 = 看圆柱
const CUT_GLSL = `uniform vec4 uCutC[8]; uniform float uCutN, uCutAll;
bool faded(vec3 w){ if(uCutAll > 0.5) return true; if(uCutAll < -0.5) return false; for(int i=0;i<8;i++){ if(float(i) >= uCutN) break; vec4 c = uCutC[i]; if(w.y > c.w && distance(w.xz, c.xy) < c.z) return true; } return false; }
`;
const FS_CUT = FS_MAIN.replace('void main(){', CUT_GLSL + `uniform float uCutK;
void main(){
  if(faded(vW)){ ivec2 q = ivec2(gl_FragCoord.xy) & 3; int b = (((q.x ^ q.y) & 1) << 3) | ((q.y & 1) << 2) | ((((q.x ^ q.y) >> 1) & 1) << 1) | ((q.y >> 1) & 1); if(float(b) + 0.5 < uCutK*16.0) discard; }`);
const VS_DEPTH = `#version 300 es
layout(location=0) in vec3 aPos; uniform mat4 uShadowVP, uModel;
void main(){ gl_Position = uShadowVP*uModel*vec4(aPos,1.0); }`;
const FS_DEPTH = `#version 300 es
precision mediump float; void main(){}`;
const VS_SKY = `#version 300 es
out vec2 vP; void main(){ vec2 p = vec2(float((gl_VertexID<<1)&2), float(gl_VertexID&2))*2.0-1.0; vP=p; gl_Position=vec4(p,0.9999,1.0); }`;
/* ---------- 天空：云、薄云、天边的积云，全靠一张 256² 的噪声图（R 蓬松的云团，G 细碎的薄云），不用一个多边形 ----------
   水面倒影用同一段函数，倒影里的天就是头顶的天 */
const SKY_FN = `
precision highp sampler2D; uniform vec3 uZen,uHor,uFogCol,uSunT,uGlow,uMoonDir,uCloud,uLit; uniform float uNight,uTime; uniform sampler2D uNoise;
float puff(vec2 p){ return textureLod(uNoise,p,0.0).r + (textureLod(uNoise,p*3.7+vec2(0.37,0.11),0.0).r-0.5)*0.30 + (textureLod(uNoise,p*9.3+vec2(0.7,0.3),0.0).r-0.5)*0.13; }
vec3 air(vec3 d, float sd){ vec3 c = mix(uHor, uZen, pow(max(d.y,0.0),0.55)); c = mix(uFogCol, c, smoothstep(-0.02,0.10,d.y)); return c + uGlow*(pow(sd,18.0)*0.28 + pow(sd,3.0)*0.10); }
// 头顶的云；返回颜色和遮住天的程度
vec4 over(vec3 c, vec3 d, float sd){
  float k = 1.0/(d.y+0.5); vec2 p = d.xz*k*0.24 + uTime*vec2(0.0006,0.0003);
  vec2 L = uLit.xz/max(length(uLit.xz),0.001);
  float n = puff(p), D = smoothstep(0.52,0.62,n), a = D*smoothstep(0.02,0.16,d.y)*0.96;
  float q = 1.0/(d.y+0.25), ci = smoothstep(0.46,0.78,textureLod(uNoise,vec2(d.x*q*0.16+uTime*0.0002,d.z*q*0.42),0.0).g)*0.38*smoothstep(0.05,0.35,d.y);
  c = mix(c, uCloud + uGlow*0.12*pow(sd,4.0), ci*(1.0-uNight*0.6));
  if(a > 0.003){
    // 往太阳那边挪一步再量一次厚薄：更薄就是迎光的边，厚的地方底子暗
    float lit = clamp(0.62 + (n-puff(p+L*0.022))*4.2 - (n-0.5)*0.9, 0.0, 1.0);
    vec3 cc = mix(mix(uZen,uCloud,0.42)*0.93, uCloud*1.04+uGlow*0.10, lit) + uGlow*pow(sd,6.0)*(1.0-D)*D*1.76;
    c = mix(c, cc, a);
  }
  return vec4(c, max(a, ci*0.5));
}
`;
const FS_SKY = `#version 300 es
precision highp float; in vec2 vP; out vec4 o;
uniform vec3 uF,uR,uU; uniform float uTan,uAsp;
${SKY_FN}
float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
void main(){
  vec3 d = normalize(uF + uR*vP.x*uTan*uAsp + uU*vP.y*uTan);
  float sd = max(dot(d,uSunT),0.0), a = 0.0; vec3 c = air(d, sd);
  if(d.y > 0.01){
    if(uNight > 0.01){
      vec2 uv = vec2(atan(d.z,d.x)*38.0, d.y*60.0); vec2 id = floor(uv); vec2 f = fract(uv)-0.5; float hs = hash(id);
      float st = step(0.965,hs)*smoothstep(0.16,0.0,length(f))*(0.6+0.4*sin(uTime*1.5+hs*40.0));
      c += vec3(1.0,0.96,0.88)*st*uNight*smoothstep(0.02,0.25,d.y);
    }
    vec4 k = over(c, d, sd); c = k.rgb; a = k.a;
    // 天边的积云：侧面看，顶上一团团鼓起来，底下平
    if(d.y < 0.46){
      float az = atan(d.z,d.x)/6.2831853, y = d.y, top = smoothstep(0.46,0.66,textureLod(uNoise,vec2(az+uTime*0.00012,0.13),0.0).r)*0.30;
      if(top > 0.004){
        vec2 q = vec2(az*6.0+uTime*0.0008, y*1.9+0.31), w = vec2(az*17.0+0.2, y*5.4+0.7);
        float n = textureLod(uNoise,q,0.0).r*0.72 + textureLod(uNoise,w,0.0).r*0.28, D = smoothstep(0.0,0.045,(top-y)*0.9+(n-0.52)*0.30)*smoothstep(0.015,0.05,y)*smoothstep(0.03,0.11,top);
        if(D > 0.003){
          float sx = dot(vec2(-d.z,d.x)/max(length(d.xz),0.001), uLit.xz);
          float n2 = textureLod(uNoise,q+vec2(sx*0.03,0.035),0.0).r*0.72 + textureLod(uNoise,w+vec2(sx*0.04,0.05),0.0).r*0.28;
          float lit = clamp(0.50 + (n-n2)*5.5 + (min(y/top,1.4)-0.5)*0.55, 0.0, 1.0);
          vec3 cc = mix(mix(mix(uHor,uZen,0.45),uCloud,0.35)*0.95, uCloud*1.04+uGlow*0.12, lit) + uGlow*pow(sd,6.0)*(1.0-D)*D*1.8;
          c = mix(c, mix(c,cc,mix(0.55,0.92,smoothstep(0.0,0.22,y))), D); a = max(a, D);
        }
      }
    }
  }
  float md = max(dot(d,uMoonDir),0.0);
  c += vec3(0.85,0.9,1.0)*uNight*(smoothstep(0.9993,0.9996,md) + pow(md,60.0)*0.12)*(1.0-a*0.8);
  c += uGlow*pow(sd,350.0)*1.6*(1.0-a*0.85);
  o = vec4(c,1.0);
}`;
/* 水面：两层细浪推着法线走，映出天和云，正对太阳有碎光；越斜着看越像镜子 */
const FS_WATER = `#version 300 es
precision highp float; in vec3 vW; in vec3 vN; in vec4 vC; in vec4 vS; out vec4 o;
uniform vec3 uCam,uSkyCol,uSunCol,uSpotPos,uSpotDir,uSpotCol; uniform float uFogDen,uSpotOn,uSpotWide; uniform vec4 uFire; uniform vec3 uFireCol;
${SKY_FN}
void main(){
  vec3 V = uCam - vW; float dist = length(V); V /= dist; float e = 0.012, near = 1.0/(1.0+dist*0.03);
  vec2 p = vW.xz*0.045 + uTime*vec2(0.006,0.004), q = vW.zx*0.13 - uTime*vec2(0.011,0.007);
  vec2 g = vec2(textureLod(uNoise,p+vec2(e,0.0),0.0).g-textureLod(uNoise,p-vec2(e,0.0),0.0).g, textureLod(uNoise,p+vec2(0.0,e),0.0).g-textureLod(uNoise,p-vec2(0.0,e),0.0).g)*0.55
         + vec2(textureLod(uNoise,q+vec2(0.0,e),0.0).r-textureLod(uNoise,q-vec2(0.0,e),0.0).r, textureLod(uNoise,q+vec2(e,0.0),0.0).r-textureLod(uNoise,q-vec2(e,0.0),0.0).r)*0.5*near;
  vec3 n = normalize(vec3(-g.x,1.0,-g.y)); float nv = max(dot(n,V),0.0), F = 0.06 + 0.94*pow(1.0-nv,4.0);
  vec3 R = reflect(-V,n); R.y = abs(R.y)+0.015; float sd = max(dot(R,uSunT),0.0);
  vec4 k = over(air(R,sd), R, sd);
  vec3 deep = vC.rgb*(uSkyCol*0.75 + uSunCol*max(uLit.y,0.0)*0.42);
  vec3 c = mix(deep, k.rgb, clamp(F+0.18,0.0,1.0));
  c += uGlow*(pow(sd,260.0)*2.2 + pow(sd,40.0)*0.22)*(1.0-k.a*0.8);
  c += vec3(0.85,0.9,1.0)*uNight*pow(max(dot(R,uMoonDir),0.0),220.0)*0.9*(1.0-k.a*0.8);
  vec3 L = uSpotPos - vW; float d = length(L); L /= max(d,0.001);
  c += vC.rgb*uSpotCol*smoothstep(uSpotWide,uSpotWide+0.14,dot(-L,uSpotDir))*uSpotOn/(1.0+0.012*d*d)*0.4;
  float df = distance(uFire.xyz,vW); c += uFireCol*uFire.w*0.25/(1.0+0.05*df*df);
  float f = 1.0 - exp(-pow(dist*uFogDen,2.0)), s0 = max(dot(-V,uSunT),0.0);
  c = mix(c, uFogCol + uGlow*(pow(s0,18.0)*0.28+pow(s0,3.0)*0.10), f);
  o = vec4(c, mix(0.66,0.97,F));
}`;
// 噪声图：启动时算一次。三层胞状噪声（一团团）加两层缓和的起伏，四边接得上
G.skyNoise = function (N) {
  let s = 7; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }, out = new Float32Array(N * N * 2);
  const cell = (c, amp, ch) => {
    const px = new Float32Array(c * c), py = new Float32Array(c * c); for (let i = 0; i < c * c; i++) { px[i] = rnd(); py[i] = rnd(); }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const fx = x * c / N, fy = y * c / N, ix = fx | 0, iy = fy | 0; let m = 9;
      for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const k = ((iy + j + c) % c) * c + (ix + i + c) % c, dx = ix + i + px[k] - fx, dy = iy + j + py[k] - fy, d = dx * dx + dy * dy; if (d < m) m = d; }
      out[(y * N + x) * 2 + ch] += (1 - Math.sqrt(m)) * amp;
    }
  };
  const soft = (c, amp, ch) => {
    const v = new Float32Array(c * c); for (let i = 0; i < c * c; i++) v[i] = rnd();
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const fx = x * c / N, fy = y * c / N, ix = fx | 0, iy = fy | 0, u = fx - ix, w = fy - iy, a = u * u * (3 - 2 * u), b = w * w * (3 - 2 * w), i1 = (ix + 1) % c, j1 = (iy + 1) % c;
      out[(y * N + x) * 2 + ch] += ((v[iy * c + ix] * (1 - a) + v[iy * c + i1] * a) * (1 - b) + (v[j1 * c + ix] * (1 - a) + v[j1 * c + i1] * a) * b) * amp;
    }
  };
  soft(4, 0.42, 0); soft(8, 0.2, 0); cell(10, 0.22, 0); cell(22, 0.11, 0); cell(48, 0.05, 0); soft(6, 0.4, 1); soft(16, 0.3, 1); soft(40, 0.2, 1); soft(96, 0.1, 1);
  return out;
};
const VS_PART = `#version 300 es
layout(location=0) in vec2 aCorner; layout(location=1) in vec4 iPS; layout(location=2) in vec4 iCol;
uniform mat4 uVP; uniform vec3 uCamR, uCamU; out vec2 vUV; out vec4 vC;
void main(){ vec3 p = iPS.xyz + (uCamR*aCorner.x + uCamU*aCorner.y)*iPS.w; vUV=aCorner; vC=iCol; gl_Position=uVP*vec4(p,1.0); }`;
const FS_PART = `#version 300 es
precision mediump float; in vec2 vUV; in vec4 vC; out vec4 o; uniform vec3 uLight;
void main(){ float r = length(vUV); float a = smoothstep(1.0,0.25,r); o = vec4(vC.rgb*uLight, vC.a*a); }`;
const VS_TEX = `#version 300 es
layout(location=0) in vec2 aP; uniform mat4 uVP,uModel; uniform vec4 uUV; out vec2 vUV;
void main(){ vUV = uUV.xy + vec2(0.5 + aP.x, 0.5 - aP.y)*uUV.zw; gl_Position = uVP*uModel*vec4(aP,0.0,1.0); }`;
const FS_TEX = `#version 300 es
precision mediump float; in vec2 vUV; out vec4 o; uniform sampler2D uTex; uniform float uBright, uBlend;
void main(){ vec4 c = texture(uTex, vUV); o = vec4(c.rgb*uBright, mix(1.0, c.a, uBlend)); }`;
// 描边（poke.js）：先把目标画成一张白剪影（圆柱范围之外的丢掉，这样合进大地图网格里的东西也能单独描），再取剪影外面的一圈
const VS_SIL = `#version 300 es
layout(location=0) in vec3 aPos; uniform mat4 uVP,uModel; out vec3 vW;
void main(){ vec4 w = uModel*vec4(aPos,1.0); vW = w.xyz; gl_Position = uVP*w; }`;
const FS_SIL = `#version 300 es
precision highp float; in vec3 vW; out vec4 o; uniform vec4 uCyl; uniform float uTop;
void main(){ if (length(vW.xz-uCyl.xy) > uCyl.z || vW.y < uCyl.w || vW.y > uTop) discard; o = vec4(1.0); }`;
const FS_EDGE = `#version 300 es
precision highp float; in vec2 vP; out vec4 o; uniform sampler2D uTex; uniform vec2 uPx; uniform float uA;
void main(){ vec2 p = vP*0.5+0.5; float c = texture(uTex,p).r, m = 0.0;
  for (int i=0;i<12;i++){ float a = float(i)*0.5236; m = max(m, texture(uTex, p+vec2(cos(a),sin(a))*uPx).r); }
  o = vec4(1.0,1.0,1.0, max(m*(1.0-c), c*0.07)*uA); }`;
// 挡在镜头前、被淡出的东西（用户 2026-12-28：「切换成 10% 透明，整体轮廓还在」）：主画面里照旧不画它，另外画到一张小图上，再以 10% 盖回来，外面描一圈轮廓。
// 先合成一层再变淡：树叶一层叠一层也还是 10%，不会越叠越浓
const VS_GHOST = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in vec4 aCol; uniform mat4 uVP,uModel; out vec3 vW, vN, vC;
void main(){ vec4 w = uModel*vec4(aPos,1.0); vW = w.xyz; vN = mat3(uModel)*aNrm; vC = aCol.rgb; gl_Position = uVP*w; }`;
const FS_GHOST = `#version 300 es
precision highp float; in vec3 vW, vN, vC; out vec4 o; uniform vec3 uTint, uL;
${CUT_GLSL}void main(){ if (!faded(vW)) discard; o = vec4(vC*uTint*(0.7+0.3*dot(normalize(vN+1e-5),uL)), 1.0); }`;
const FS_GHOSTMIX = `#version 300 es
precision highp float; in vec2 vP; out vec4 o; uniform sampler2D uTex; uniform vec2 uPx; uniform float uK, uFill, uLine;
void main(){ vec2 p = vP*0.5+0.5; vec4 c = texture(uTex,p); float m = 0.0;
  for (int i=0;i<12;i++){ float a = float(i)*0.5236; m = max(m, texture(uTex, p+vec2(cos(a),sin(a))*uPx).a); }
  float e = m*(1.0-c.a)*uLine, b = c.a*uFill, s = max(e+b, 1e-4);
  o = vec4((vec3(1.0)*e + c.rgb/max(c.a,0.01)*b)/s, s*uK); }`;
const VS_UNLIT = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=2) in vec4 aCol; uniform mat4 uVP,uModel; out vec4 vC;
void main(){ vC=aCol; gl_Position=uVP*uModel*vec4(aPos,1.0); }`;
const FS_UNLIT = `#version 300 es
precision mediump float; in vec4 vC; out vec4 o; uniform vec3 uTint; uniform float uAlpha;
void main(){ o = vec4(vC.rgb*uTint, vC.a*uAlpha); }`;

G.R = {
  gl: null, scale: 1, shadowOn: true, SHADOW: 2048,
  init(canvas) {
    const gl = this.gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
    if (!gl) return false;
    this.canvas = canvas;
    const prog = (vs, fs) => {
      const mk = (t, s) => { const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh)); return sh; };
      const p = gl.createProgram(); gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < n; i++) { const info = gl.getActiveUniform(p, i); u[info.name] = gl.getUniformLocation(p, info.name); }
      return { p, u };
    };
    this.pMain = prog(VS_MAIN, FS_MAIN); this.prog = prog; this.pDepth = prog(VS_DEPTH, FS_DEPTH); this.pSky = prog(VS_SKY.replace('0.9999', '1.0'), FS_SKY); this.pWater = prog(VS_MAIN, FS_WATER);
    this.noiseTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.noiseTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, 256, 256, 0, gl.RG, gl.FLOAT, G.skyNoise(256));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    this.pPart = prog(VS_PART, FS_PART); this.pUnlit = prog(VS_UNLIT, FS_UNLIT); this.pTex = prog(VS_TEX, FS_TEX); this.texList = [];
    this.quadVao = gl.createVertexArray(); gl.bindVertexArray(this.quadVao); const qv = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, qv);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, 0.5]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null);
    // 阴影贴图
    this.shadowTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, this.SHADOW, this.SHADOW, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    this.shadowFB = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFB);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shadowTex, 0);
    gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    // 粒子
    const MAXP = this.MAXP = 2400;
    this.pvao = gl.createVertexArray(); gl.bindVertexArray(this.pvao);
    const qb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, qb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.pbuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.pbuf);
    gl.bufferData(gl.ARRAY_BUFFER, MAXP * 32, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 0); gl.vertexAttribDivisor(1, 1);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 32, 16); gl.vertexAttribDivisor(2, 1);
    gl.bindVertexArray(null);
    this.pdata = new Float32Array(MAXP * 8);
    this.skyVao = gl.createVertexArray();
    this.opaque = []; this.alpha = []; this.add = [];
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    return true;
  },
  // 2D 画布 → 贴图
  canvasTex(cv) {
    const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv); return t;
  },
  updateTex(t, cv) { const gl = this.gl; gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, t); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, cv); gl.activeTexture(gl.TEXTURE0); },
  // uv：[u0, v0, su, sv]，默认整张；blend：按贴图 alpha 叠在前一层上（倒车影像的辅助线）
  drawTex(tex, model, bright, uv, blend) { this.texList.push({ tex, model, bright: bright == null ? 1 : bright, uv: uv || this.UV1, blend: blend ? 1 : 0 }); },
  UV1: [0, 0, 1, 1],
  mesh(data) {
    const gl = this.gl, vao = gl.createVertexArray(), vbo = gl.createBuffer();
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 40, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 40, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 40, 24);
    gl.bindVertexArray(null);
    // 包围球（本地坐标）：后视画面只画相机后方半个世界时用来剔除
    let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9;
    for (let i = 0; i < data.length; i += 10) { const x = data[i], y = data[i + 1], z = data[i + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    // 大网格（整张地图）按原来的顺序切成小段，各记一个包围盒：只画看得见的段，先后次序不变，画面不变
    let seg = null; const nv = data.length / 10, SV = 192;
    if (nv > 12000) { seg = new Float32Array(Math.ceil(nv / SV) * 8);
      for (let k = 0, o = 0; k < nv; k += SV, o += 8) { const e = Math.min(nv, k + SV); let a0 = 1e9, a1 = 1e9, a2 = 1e9, b0 = -1e9, b1 = -1e9, b2 = -1e9;
        for (let i = k * 10; i < e * 10; i += 10) { const x = data[i], y = data[i + 1], z = data[i + 2]; if (x < a0) a0 = x; if (x > b0) b0 = x; if (y < a1) a1 = y; if (y > b1) b1 = y; if (z < a2) a2 = z; if (z > b2) b2 = z; }
        seg[o] = k; seg[o + 1] = e - k; seg[o + 2] = (a0 + b0) / 2; seg[o + 3] = (a1 + b1) / 2; seg[o + 4] = (a2 + b2) / 2; seg[o + 5] = (b0 - a0) / 2; seg[o + 6] = (b1 - a1) / 2; seg[o + 7] = (b2 - a2) / 2; } }
    return { vao, vbo, seg, count: data.length / 10, bc: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], br: Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 };
  },
  /* ---------- 视锥剔除：不画镜头外（或影子范围外）的东西。只丢掉完全在外面的，留 5 厘米余量 ---------- */
  planes(m, out) {   // 视图投影矩阵 → 6 个朝内的平面
    for (let i = 0; i < 6; i++) { const r = i >> 1, s = i & 1 ? -1 : 1, a = m[3] + s * m[r], b = m[7] + s * m[4 + r], c = m[11] + s * m[8 + r], d = m[15] + s * m[12 + r], l = Math.hypot(a, b, c) || 1; out[i * 4] = a / l; out[i * 4 + 1] = b / l; out[i * 4 + 2] = c / l; out[i * 4 + 3] = d / l; }
    return out;
  },
  seen(F, it) {
    const m = it.model, b = it.mesh.bc; if (!b) return true;
    const s = Math.max(m[0] * m[0] + m[1] * m[1] + m[2] * m[2], m[4] * m[4] + m[5] * m[5] + m[6] * m[6], m[8] * m[8] + m[9] * m[9] + m[10] * m[10]), rr = it.mesh.br * Math.sqrt(s) + 0.05;
    const x = m[0] * b[0] + m[4] * b[1] + m[8] * b[2] + m[12], y = m[1] * b[0] + m[5] * b[1] + m[9] * b[2] + m[13], z = m[2] * b[0] + m[6] * b[1] + m[10] * b[2] + m[14];
    for (let i = 0; i < 24; i += 4) if (F[i] * x + F[i + 1] * y + F[i + 2] * z + F[i + 3] < -rr) return false;
    return true;
  },
  // 画一个网格；分了段、又没有被移动过的（地图），只画看得见的段，挨着的、只隔三小段以内的合成一次（少几次调用比少几十个三角形划算）
  put(it, F) {
    const gl = this.gl, me = it.mesh, S = me.seg, m = it.model; gl.bindVertexArray(me.vao);
    if (!S || !F || m[0] !== 1 || m[5] !== 1 || m[10] !== 1 || m[12] || m[13] || m[14]) { gl.drawArrays(gl.TRIANGLES, 0, me.count); return; }
    let a = 0, n = 0, end = 0;
    for (let o = 0; o < S.length; o += 8) {
      let on = true; for (let i = 0; i < 24; i += 4) { const p = F[i], q = F[i + 1], r = F[i + 2]; if (p * S[o + 2] + q * S[o + 3] + r * S[o + 4] + F[i + 3] + Math.abs(p) * S[o + 5] + Math.abs(q) * S[o + 6] + Math.abs(r) * S[o + 7] < -0.05) { on = false; break; } }
      if (!on) continue; if (n && S[o] - end > 576) { gl.drawArrays(gl.TRIANGLES, a, n); n = 0; } if (!n) a = S[o]; end = S[o] + S[o + 1]; n = end - a;
    }
    if (n) gl.drawArrays(gl.TRIANGLES, a, n);
  },
  free(me) { if (me && this.gl) { this.gl.deleteVertexArray(me.vao); this.gl.deleteBuffer(me.vbo); } },
  FM: new Float32Array(24), FS: new Float32Array(24), FG: new Float32Array(24),
  resize() {
    const c = this.canvas, dpr = Math.min(window.devicePixelRatio || 1, 2) * this.scale;
    const w = Math.max(2, Math.round(c.clientWidth * dpr)), h = Math.max(2, Math.round(c.clientHeight * dpr));
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  },
  // o: {tint, alpha, emitMul, emitAdd, shadow, pass:'o'|'a'|'add', fog, snow:积雪 0..1（圣诞地图包）}
  grp: null,   // 正在画的这些东西归谁：来访车画的时候是那位露营者，你的车是 'me'。整件淡出按它算
  cutAll: (cut, g) => g === 'me' ? -1 : g && cut.g && cut.g.includes(g) ? 1 : 0,
  cutU(U, cut) { const a = this.CUTC, L = cut.c || [], n = Math.min(8, L.length); a.fill(0); for (let i = 0; i < n; i++) a.set(L[i], i * 4); this.gl.uniform4fv(U['uCutC[0]'], a); this.gl.uniform1f(U.uCutN, n); this.gl.uniform1f(U.uCutAll, 0); },
  CUTC: new Float32Array(32),
  draw(mesh, model, o) {
    if (!mesh) return;
    const it = { mesh, model: model || G.M.ident(), o: o || {}, grp: this.grp };
    const pass = it.o.pass || 'o';
    (pass === 'o' ? this.opaque : pass === 'a' ? this.alpha : this.add).push(it);
  },
  /* ---------- 后视画面（后视镜、流媒体内后视镜、倒车影像共用一张图） ----------
     做法：一张低分辨率离屏贴图（桌面 384×192，触屏 256×128），从车尾往后看渲一遍；
     复用本帧已经排好的绘制列表与阴影贴图，不画粒子和屏幕贴图，按包围球剔掉相机前方的东西；
     不是每帧都渲：座舱/倒车时隔一帧，跟随视角隔三帧，卡顿时再减半，很卡就只留倒车影像。 */
  rear: { ok: false, off: false, w: 0, h: 0, frame: 0, every: 2, cam: null, pip: null, fresh: false, renders: 0 },
  initRear() {
    const gl = this.gl, R = this.rear; if (R.fb || R.off) return R.ok;
    const small = (window.matchMedia && matchMedia('(pointer:coarse)').matches) || Math.min(screen.width, screen.height) < 700;
    R.w = small ? 256 : 384; R.h = R.w / 2;
    R.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, R.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, R.w, R.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    R.rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, R.rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, R.w, R.h);
    R.fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, R.fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, R.tex, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, R.rb);
    R.ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.clearColor(0.1, 0.1, 0.12, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindTexture(gl.TEXTURE_2D, null);
    if (!R.ok) R.off = true;
    return R.ok;
  },
  // 相机基：前、右、上
  basis(pos, target) {
    let f = [target[0] - pos[0], target[1] - pos[1], target[2] - pos[2]]; let l = Math.hypot(f[0], f[1], f[2]); f = [f[0] / l, f[1] / l, f[2] / l];
    let r = [-f[2], 0, f[0]]; l = Math.hypot(r[0], r[1], r[2]) || 1; r = [r[0] / l, r[1] / l, r[2] / l];
    const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
    return { f, r, u };
  },
  // 画一遍场景到当前帧缓冲。o：{tex:是否画屏幕贴图, parts, cull:剔除相机后方}
  scene(c, env, parts, time, SVP, useShadow, o) {
    const gl = this.gl, { VP, f, r, u, W, H, cam } = c;
    gl.viewport(0, 0, W, H); gl.depthMask(true); gl.clearColor(env.fog[0], env.fog[1], env.fog[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.BLEND); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.noiseTex); gl.activeTexture(gl.TEXTURE0);
    const skyU = (u) => {   // 天空和水面共用的一组
      gl.uniform3fv(u.uZen, env.zen); gl.uniform3fv(u.uHor, env.hor); gl.uniform3fv(u.uFogCol, env.fog); gl.uniform3fv(u.uSunT, env.sunDir); gl.uniform3fv(u.uGlow, env.sunGlow); gl.uniform3fv(u.uCloud, env.cloud);
      gl.uniform3fv(u.uLit, env.lightDir); gl.uniform3fv(u.uMoonDir, env.moonDir); gl.uniform1f(u.uNight, env.night); gl.uniform1f(u.uTime, time); gl.uniform1i(u.uNoise, 2);
    };
    let P;
    // 不透明
    const cut = cam.cut && cam.cut.k > 0.01 ? cam.cut : null; if (cut && !this.pCut) this.pCut = this.prog(VS_MAIN, FS_CUT);
    P = cut ? this.pCut : this.pMain; gl.useProgram(P.p); const U = P.u;
    if (cut) { this.cutU(U, cut); gl.uniform1f(U.uCutK, cut.k); }
    gl.uniform1i(U.uNoise, 2); gl.uniform3fv(U.uSunT, env.sunDir); gl.uniform3fv(U.uGlow, env.sunGlow); gl.uniform3f(U.uShade, time * 0.0011, time * 0.00055, this.shadowOn ? 0.34 * Math.max(0, 1 - env.night * 1.6) : 0);
    gl.uniformMatrix4fv(U.uVP, false, VP); gl.uniformMatrix4fv(U.uShadowVP, false, SVP);
    gl.uniform3fv(U.uSunDir, env.lightDir); gl.uniform3fv(U.uSunCol, env.sun); gl.uniform3fv(U.uSkyCol, env.sky); gl.uniform3fv(U.uGndCol, env.gnd);
    gl.uniform3fv(U.uFogCol, env.fog); gl.uniform3fv(U.uCam, cam.pos); gl.uniform1f(U.uFogDen, env.fogDen); gl.uniform1f(U.uShadowOn, useShadow ? 1 : 0);
    gl.uniform3fv(U.uSpotPos, env.spotPos); gl.uniform3fv(U.uSpotDir, env.spotDir); gl.uniform3fv(U.uSpotCol, env.spotCol); gl.uniform1f(U.uSpotOn, env.spotOn); gl.uniform1f(U.uSpotWide, env.spotWide);
    gl.uniform1f(U.uSnowY, G.W ? G.W.WATER : -1e9); gl.uniform4fv(U.uFire, env.fire); gl.uniform3fv(U.uFireCol, [1.0, 0.62, 0.3]);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.shadowTex); gl.uniform1i(U.uShadow, 0);
    const one = [1, 1, 1], cp = cam.pos, cull = o.cull, far = o.far || 1e9, F = this.planes(VP, this.FM);
    // 包围球在相机后方、或比 far 还远，就不画
    const vis = (it) => {
      if (!this.seen(F, it)) return false; if (!cull) return true; const m = it.model, b = it.mesh.bc; if (!b) return true;
      const sx = Math.hypot(m[0], m[1], m[2]), sy = Math.hypot(m[4], m[5], m[6]), sz = Math.hypot(m[8], m[9], m[10]), rr = it.mesh.br * Math.max(sx, sy, sz);
      const wx = m[0] * b[0] + m[4] * b[1] + m[8] * b[2] + m[12] - cp[0], wy = m[1] * b[0] + m[5] * b[1] + m[9] * b[2] + m[13] - cp[1], wz = m[2] * b[0] + m[6] * b[1] + m[10] * b[2] + m[14] - cp[2];
      return wx * f[0] + wy * f[1] + wz * f[2] > -rr && Math.hypot(wx, wy, wz) - rr < far;
    };
    let n = 0;
    const drawList = (list) => {
      for (const it of list) {
        if (it.o.water || !vis(it)) continue; n++;
        const q = it.o; if (cut) gl.uniform1f(U.uCutAll, this.cutAll(cut, it.grp));
        gl.uniformMatrix4fv(U.uModel, false, it.model); gl.uniform3fv(U.uTint, q.tint || one);
        gl.uniform1f(U.uAlpha, q.alpha == null ? 1 : q.alpha); gl.uniform1f(U.uEmitMul, q.emitMul == null ? 0 : q.emitMul); gl.uniform1f(U.uEmitAdd, q.emitAdd || 0);
        gl.uniform1f(U.uFogMul, q.fog == null ? 1 : q.fog); gl.uniform1f(U.uSnow, q.snow || 0);
        this.put(it, F);
      }
    };
    drawList(this.opaque);
    if (o.tex && this.texList.length) {
      const T = this.pTex; gl.useProgram(T.p); gl.uniformMatrix4fv(T.u.uVP, false, VP); gl.activeTexture(gl.TEXTURE1); gl.uniform1i(T.u.uTex, 1); gl.bindVertexArray(this.quadVao);
      for (const it of this.texList) {
        if (it.blend) { gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); } else gl.disable(gl.BLEND);
        gl.bindTexture(gl.TEXTURE_2D, it.tex); gl.uniformMatrix4fv(T.u.uModel, false, it.model); gl.uniform1f(T.u.uBright, it.bright); gl.uniform4fv(T.u.uUV, it.uv); gl.uniform1f(T.u.uBlend, it.blend); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); n++;
      }
      gl.disable(gl.BLEND); gl.useProgram(P.p); gl.activeTexture(gl.TEXTURE0);
    }
    // 天空：放在不透明的东西后面画，被山、树、车挡住的像素不用算云
    const S = this.pSky; gl.useProgram(S.p); gl.bindVertexArray(this.skyVao); gl.depthMask(false); skyU(S.u);
    gl.uniform3fv(S.u.uF, f); gl.uniform3fv(S.u.uR, r); gl.uniform3fv(S.u.uU, u); gl.uniform1f(S.u.uTan, Math.tan(cam.fov / 2)); gl.uniform1f(S.u.uAsp, W / H);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    // 水面
    for (const it of this.alpha) {
      if (!it.o.water || !vis(it)) continue; n++; const w = this.pWater.u; gl.useProgram(this.pWater.p); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); skyU(w);
      gl.uniformMatrix4fv(w.uVP, false, VP); gl.uniformMatrix4fv(w.uModel, false, it.model); gl.uniform3fv(w.uCam, cam.pos); gl.uniform1f(w.uFogDen, env.fogDen); gl.uniform3fv(w.uSkyCol, env.sky); gl.uniform3fv(w.uSunCol, env.sun);
      gl.uniform3fv(w.uSpotPos, env.spotPos); gl.uniform3fv(w.uSpotDir, env.spotDir); gl.uniform3fv(w.uSpotCol, env.spotCol); gl.uniform1f(w.uSpotOn, env.spotOn); gl.uniform1f(w.uSpotWide, env.spotWide); gl.uniform4fv(w.uFire, env.fire); gl.uniform3f(w.uFireCol, 1, 0.62, 0.3);
      this.put(it, F);
    }
    gl.useProgram(P.p);
    // 半透明（玻璃）
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    for (const it of this.alpha) { const m = it.model; it.dz = (it.o.order != null) ? it.o.order : -Math.hypot(m[12] - cp[0], m[13] - cp[1], m[14] - cp[2]); }
    this.alpha.sort((a, b) => a.dz - b.dz);
    drawList(this.alpha);
    // 加色（光锥）
    if (this.add.length) {
      P = this.pUnlit; gl.useProgram(P.p); gl.uniformMatrix4fv(P.u.uVP, false, VP); gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      for (const it of this.add) { if (!vis(it)) continue; n++; gl.uniformMatrix4fv(P.u.uModel, false, it.model); gl.uniform3fv(P.u.uTint, it.o.tint || one); gl.uniform1f(P.u.uAlpha, it.o.alpha == null ? 1 : it.o.alpha); gl.bindVertexArray(it.mesh.vao); gl.drawArrays(gl.TRIANGLES, 0, it.mesh.count); }
    }
    // 粒子
    if (parts) {
      P = this.pPart; gl.useProgram(P.p); gl.uniformMatrix4fv(P.u.uVP, false, VP); gl.uniform3fv(P.u.uCamR, r); gl.uniform3fv(P.u.uCamU, u);
      gl.bindVertexArray(this.pvao); gl.bindBuffer(gl.ARRAY_BUFFER, this.pbuf);
      const nA = parts.fill(this.pdata, false, this.MAXP, cp);
      if (nA) { gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.pdata, 0, nA * 8); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.uniform3fv(P.u.uLight, env.partLight); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, nA); }
      const nB = parts.fill(this.pdata, true, this.MAXP);
      if (nB) { gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.pdata, 0, nB * 8); gl.blendFunc(gl.SRC_ALPHA, gl.ONE); gl.uniform3fv(P.u.uLight, one); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, nB); }
    }
    gl.depthMask(true); gl.disable(gl.BLEND); gl.bindVertexArray(null);
    return n;
  },
  flush(cam, env, parts, time) {
    const gl = this.gl, M = G.M;
    this.resize();
    const W = this.canvas.width, H = this.canvas.height;
    const proj = M.persp(cam.fov, W / H, cam.near || 0.3, 520);
    const view = M.lookAt(cam.pos, cam.target, [0, 1, 0]);
    const VP = this.VP = M.mul(proj, view);
    const { f, r, u } = this.basis(cam.pos, cam.target);
    this.camR = r; this.camU = u; this.camF = f;
    // 阴影矩阵（跟随焦点，按纹素对齐减少抖动）
    const sd = env.lightDir, foc = cam.focus || cam.target, ext = cam.shadowExt || 46;
    const lv = M.lookAt([sd[0] * 100, sd[1] * 100, sd[2] * 100], [0, 0, 0], [0, 1, 0]);
    const fp = M.tp(lv, foc[0], foc[1], foc[2]); const tex = ext * 2 / this.SHADOW;
    const fx = Math.round(fp[0] / tex) * tex, fy = Math.round(fp[1] / tex) * tex;
    const lp = M.ortho(fx - ext, fx + ext, fy - ext, fy + ext, -fp[2] - 140, -fp[2] + 140);
    const SVP = M.mul(lp, lv);
    const useShadow = this.shadowOn && env.shadowK > 0.02;
    if (useShadow) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFB); gl.viewport(0, 0, this.SHADOW, this.SHADOW);
      gl.clear(gl.DEPTH_BUFFER_BIT); gl.useProgram(this.pDepth.p); gl.uniformMatrix4fv(this.pDepth.u.uShadowVP, false, SVP);
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(2.0, 4.0); gl.disable(gl.BLEND); gl.depthMask(true);
      const F = this.planes(SVP, this.FS);
      for (const it of this.opaque) { if (it.o.shadow === false || !this.seen(F, it)) continue; gl.uniformMatrix4fv(this.pDepth.u.uModel, false, it.model); this.put(it, F); }
      gl.disable(gl.POLYGON_OFFSET_FILL); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    // 后视画面：先渲到离屏贴图，主画面里的镜子和车机再拿来贴
    const RV = this.rear; RV.fresh = false; RV.drawCalls = 0;
    if (RV.cam && !RV.off && this.initRear()) {
      RV.frame++;
      if (RV.frame % RV.every === 0 || RV.renders === 0) {
        const rc = RV.cam, rp = M.persp(rc.fov, RV.w / RV.h, rc.near || 0.1, 260), rvp = M.mul(rp, M.lookAt(rc.pos, rc.target, [0, 1, 0])), b = this.basis(rc.pos, rc.target);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE0);   // 别让离屏贴图同时被采样
        gl.bindFramebuffer(gl.FRAMEBUFFER, RV.fb);
        RV.drawCalls = this.scene({ VP: rvp, f: b.f, r: b.r, u: b.u, W: RV.w, H: RV.h, cam: rc }, env, null, time, SVP, useShadow, { tex: false, cull: true, far: 200 });
        gl.bindFramebuffer(gl.FRAMEBUFFER, null); RV.fresh = true; RV.renders++;
      }
    }
    const n = this.scene({ VP, f, r, u, W, H, cam }, env, parts, time, SVP, useShadow, { tex: true });
    if (cam.cut && cam.cut.k > 0.01) this.drawGhost(VP, W, H, cam, f, env);
    if (this.outline) this.drawOutline(VP, W, H);
    // 倒车影像：直接画进主画面上的一个小窗（视口 + 裁剪），不额外开画布
    if (RV.pip && RV.ok && RV.renders) {
      const k = W / Math.max(1, this.canvas.clientWidth), p = RV.pip, x = Math.round(p.x * k), y = Math.round(H - (p.y + p.h) * k), w = Math.round(p.w * k), h = Math.round(p.h * k);
      gl.viewport(x, y, w, h); gl.enable(gl.SCISSOR_TEST); gl.scissor(x, y, w, h); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
      const T = this.pTex; gl.useProgram(T.p); gl.uniformMatrix4fv(T.u.uVP, false, M.ident()); gl.uniformMatrix4fv(T.u.uModel, false, M.scale(2, 2, 1));
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, RV.tex); gl.uniform1i(T.u.uTex, 1); gl.uniform1f(T.u.uBright, 1); gl.uniform1f(T.u.uBlend, 0); gl.uniform4fv(T.u.uUV, this.UV_MIRROR);
      gl.bindVertexArray(this.quadVao); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.bindVertexArray(null);
      gl.disable(gl.SCISSOR_TEST); gl.enable(gl.DEPTH_TEST); gl.activeTexture(gl.TEXTURE0); gl.viewport(0, 0, W, H);
    }
    this.texList.length = 0;
    this.drawCalls = n + RV.drawCalls;
    this.opaque.length = 0; this.alpha.length = 0; this.add.length = 0;
  },
  GHOST: { fill: 0.1, line: 0.6 },   // 淡出的东西：里面 10%，轮廓 60%
  drawGhost(VP, W, H, cam, f, env) {
    const gl = this.gl, q = cam.cut, w = W >> 1, h = H >> 1; let S = this.gst;
    if (!S) { S = this.gst = { p: this.prog(VS_GHOST, FS_GHOST), e: this.prog(VS_SKY, FS_GHOSTMIX), tex: gl.createTexture(), rb: gl.createRenderbuffer(), fb: gl.createFramebuffer(), w: 0, h: 0 }; }
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, S.tex);
    if (S.w !== w || S.h !== h) {
      S.w = w; S.h = h; gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindRenderbuffer(gl.RENDERBUFFER, S.rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h); gl.bindRenderbuffer(gl.RENDERBUFFER, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, S.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, S.tex, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, S.rb);
    }
    gl.bindTexture(gl.TEXTURE_2D, null); gl.bindFramebuffer(gl.FRAMEBUFFER, S.fb); gl.viewport(0, 0, w, h); gl.depthMask(true); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const P = S.p, U = P.u, F = this.planes(VP, this.FG), cp = cam.pos; gl.useProgram(P.p); gl.uniformMatrix4fv(U.uVP, false, VP); this.cutU(U, q); gl.uniform3fv(U.uL, env.lightDir);
    // 只重画碰得到的：远平面收到最远那件东西的背后
    let far = 1; for (const k of q.c || []) far = Math.max(far, (k[0] - cp[0]) * f[0] + (k[1] - cp[2]) * f[2] + k[2] + 8); for (const e of q.g || []) far = Math.max(far, (e.x - cp[0]) * f[0] + (e.z - cp[2]) * f[2] + 12);
    F[20] = -f[0]; F[21] = -f[1]; F[22] = -f[2]; F[23] = f[0] * cp[0] + f[1] * cp[1] + f[2] * cp[2] + far;
    const one = [1, 1, 1]; for (const it of this.opaque) { const all = this.cutAll(q, it.grp); if (it.o.water || all < 0 || !this.seen(F, it)) continue; gl.uniform1f(U.uCutAll, all); gl.uniformMatrix4fv(U.uModel, false, it.model); gl.uniform3fv(U.uTint, it.o.tint || one); this.put(it, F); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    const E = S.e, t = 2.2 * W / Math.max(1, this.canvas.clientWidth); gl.useProgram(E.p); gl.bindTexture(gl.TEXTURE_2D, S.tex); gl.uniform1i(E.u.uTex, 1); gl.uniform2f(E.u.uPx, t / W, t / H); gl.uniform1f(E.u.uK, q.k); gl.uniform1f(E.u.uFill, this.GHOST.fill); gl.uniform1f(E.u.uLine, this.GHOST.line);
    gl.bindVertexArray(this.quadVao); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindVertexArray(null);
    gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE0); gl.depthMask(true); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST);
  },
  // 给一个目标描半透明白边：只重画碰到它的那几段网格，不指着东西时完全不跑
  drawOutline(VP, W, H) {
    const gl = this.gl, q = this.outline, w = W >> 1, h = H >> 1; let S = this.sil;
    if (!S) { S = this.sil = { p: this.prog(VS_SIL, FS_SIL), e: this.prog(VS_SKY, FS_EDGE), tex: gl.createTexture(), fb: gl.createFramebuffer(), w: 0, h: 0 }; }
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, S.tex);
    if (S.w !== w || S.h !== h) {
      S.w = w; S.h = h; gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, S.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, S.tex, 0);
    }
    gl.bindTexture(gl.TEXTURE_2D, null); gl.bindFramebuffer(gl.FRAMEBUFFER, S.fb); gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.useProgram(S.p.p); gl.uniformMatrix4fv(S.p.u.uVP, false, VP); gl.uniform4f(S.p.u.uCyl, q.x, q.z, q.r, q.y0); gl.uniform1f(S.p.u.uTop, q.y1);
    const F = [1, 0, 0, q.r - q.x, -1, 0, 0, q.r + q.x, 0, 1, 0, -q.y0, 0, -1, 0, q.y1, 0, 0, 1, q.r - q.z, 0, 0, -1, q.r + q.z];
    for (const it of this.opaque) { if (!this.seen(F, it)) continue; gl.uniformMatrix4fv(S.p.u.uModel, false, it.model); this.put(it, F); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    gl.useProgram(S.e.p); gl.bindTexture(gl.TEXTURE_2D, S.tex); gl.uniform1i(S.e.u.uTex, 1); const t = 2.4 * (q.w || 1) * W / Math.max(1, this.canvas.clientWidth); gl.uniform2f(S.e.u.uPx, t / W, t / H); gl.uniform1f(S.e.u.uA, q.a);
    gl.bindVertexArray(this.quadVao); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindVertexArray(null);
    gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE0); gl.depthMask(true); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST);
  },
  // 后视贴图是自下而上存的；镜子和倒车影像都要左右镜像（与真车一致）
  UV_MIRROR: [1, 1, -1, -1],
  // 世界坐标 → 屏幕 CSS 像素；背后返回 null
  project(x, y, z) {
    const m = this.VP; if (!m) return null;
    const cx = m[0] * x + m[4] * y + m[8] * z + m[12], cy = m[1] * x + m[5] * y + m[9] * z + m[13], cw = m[3] * x + m[7] * y + m[11] * z + m[15];
    if (cw <= 0.01) return null;
    return [(cx / cw * 0.5 + 0.5) * this.canvas.clientWidth, (1 - (cy / cw * 0.5 + 0.5)) * this.canvas.clientHeight, cw];
  }
};

/* ---------- 粒子 ---------- */
G.P = {
  list: [],
  // o: x,y,z,vx,vy,vz,life,s0,s1,col,a,grav,drag,add,wob,floor（落到这个高度就停）
  spawn(o) {
    if (this.list.length > 2300) return;
    this.list.push({ x: o.x, y: o.y, z: o.z, vx: o.vx || 0, vy: o.vy || 0, vz: o.vz || 0, t: 0, life: o.life || 1, s0: o.s0 || 0.3, s1: o.s1 == null ? (o.s0 || 0.3) : o.s1, col: o.col || [1, 1, 1], a: o.a == null ? 1 : o.a, grav: o.grav || 0, drag: o.drag || 0, add: !!o.add, wob: o.wob || 0, ph: Math.random() * 6.28, floor: o.floor == null ? -1e9 : o.floor });
  },
  update(dt) {
    const L = this.list;
    for (let i = L.length - 1; i >= 0; i--) {
      const p = L[i]; p.t += dt;
      if (p.t >= p.life) { L[i] = L[L.length - 1]; L.pop(); continue; }
      const k = Math.max(0, 1 - p.drag * dt); p.vx *= k; p.vy *= k; p.vz *= k; p.vy -= p.grav * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y <= p.floor) { p.y = p.floor; p.vx = p.vy = p.vz = 0; p.grav = 0; p.wob = 0; continue; }   // 落叶这类：落地就躺着，直到淡出
      if (p.wob) { p.x += Math.sin(p.t * 2.1 + p.ph) * p.wob * dt; p.z += Math.cos(p.t * 1.7 + p.ph) * p.wob * dt; }
    }
  },
  fill(arr, add, max, cp) {
    let n = 0; const L = this.list;
    for (let i = 0; i < L.length && n < max; i++) {
      const p = L[i]; if (p.add !== add) continue;
      const u = p.t / p.life, o = n * 8;
      arr[o] = p.x; arr[o + 1] = p.y; arr[o + 2] = p.z; arr[o + 3] = p.s0 + (p.s1 - p.s0) * u;
      arr[o + 4] = p.col[0]; arr[o + 5] = p.col[1]; arr[o + 6] = p.col[2]; arr[o + 7] = p.a * Math.min(1, u * 7) * (1 - u) * (1 - u * 0.3);
      n++;
    }
    if (!add && cp && G.Xmas && G.Xmas.on) n = G.Xmas.fill(arr, n, max, cp);   // 圣诞地图包的飘雪
    return n;
  }
};
