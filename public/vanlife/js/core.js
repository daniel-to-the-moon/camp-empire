/* Vanilo · 核心：数学、几何构建、WebGL2 渲染器（无外部依赖） */
'use strict';
const G = window.G = {};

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
in vec3 vW; in vec3 vN; in vec4 vC; in vec4 vS; out vec4 o;
uniform vec3 uSunDir, uSunCol, uSkyCol, uGndCol, uFogCol, uCam, uTint;
uniform float uFogDen, uAlpha, uEmitMul, uEmitAdd, uShadowOn, uFogMul;
uniform sampler2DShadow uShadow;
uniform vec3 uSpotPos, uSpotDir, uSpotCol; uniform float uSpotOn, uSpotWide;
uniform vec4 uFire; uniform vec3 uFireCol;
void main(){
  vec3 n = normalize(vN); vec3 V = uCam - vW; float dist = length(V);
  if(dot(n,V) < 0.0) n = -n;
  vec3 base = vC.rgb*uTint;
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
  vec3 amb = mix(uGndCol, uSkyCol, n.y*0.5+0.5);
  vec3 lit = base*(amb + uSunCol*ndl*sh);
  // 车头大灯（聚光）
  vec3 L = uSpotPos - vW; float d = length(L); L /= max(d,0.001);
  float cone = smoothstep(uSpotWide, uSpotWide+0.14, dot(-L, uSpotDir));
  float satt = cone*uSpotOn/(1.0 + 0.012*d*d) * (max(dot(n,L),0.0)*0.55+0.45) * smoothstep(0.3,1.6,d);
  lit += base*uSpotCol*satt;
  // 篝火（点光）
  vec3 Lf = uFire.xyz - vW; float df = length(Lf);
  lit += base*uFireCol*uFire.w*(max(dot(n,Lf/max(df,0.001)),0.0)*0.6+0.4)/(1.0+0.05*df*df);
  float e = clamp(vC.a*uEmitMul + uEmitAdd, 0.0, 1.0);
  vec3 col = mix(lit, base*1.35, e);
  float f = 1.0 - exp(-pow(dist*uFogDen*uFogMul, 2.0));
  col = mix(col, uFogCol, f*(1.0-e*0.6));
  o = vec4(col, uAlpha);
}`;
const VS_DEPTH = `#version 300 es
layout(location=0) in vec3 aPos; uniform mat4 uShadowVP, uModel;
void main(){ gl_Position = uShadowVP*uModel*vec4(aPos,1.0); }`;
const FS_DEPTH = `#version 300 es
precision mediump float; void main(){}`;
const VS_SKY = `#version 300 es
out vec2 vP; void main(){ vec2 p = vec2(float((gl_VertexID<<1)&2), float(gl_VertexID&2))*2.0-1.0; vP=p; gl_Position=vec4(p,0.9999,1.0); }`;
const FS_SKY = `#version 300 es
precision highp float; in vec2 vP; out vec4 o;
uniform vec3 uF,uR,uU,uZen,uHor,uFogCol,uSunDir,uSunGlow,uMoonDir; uniform float uTan,uAsp,uNight,uTime;
float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
void main(){
  vec3 d = normalize(uF + uR*vP.x*uTan*uAsp + uU*vP.y*uTan);
  float h = max(d.y,0.0);
  vec3 c = mix(uHor, uZen, pow(h,0.55));
  c = mix(uFogCol, c, smoothstep(-0.02,0.10,d.y));
  float sd = max(dot(d,uSunDir),0.0);
  c += uSunGlow*(pow(sd,350.0)*1.6 + pow(sd,18.0)*0.28 + pow(sd,3.0)*0.10);
  float md = max(dot(d,uMoonDir),0.0);
  c += vec3(0.85,0.9,1.0)*uNight*(smoothstep(0.9993,0.9996,md) + pow(md,60.0)*0.12);
  vec2 uv = vec2(atan(d.z,d.x)*38.0, d.y*60.0); vec2 id = floor(uv); vec2 f = fract(uv)-0.5;
  float hs = hash(id);
  float st = step(0.965,hs)*smoothstep(0.16,0.0,length(f))*(0.6+0.4*sin(uTime*1.5+hs*40.0));
  c += vec3(1.0,0.96,0.88)*st*uNight*smoothstep(0.02,0.25,d.y);
  o = vec4(c,1.0);
}`;
const VS_PART = `#version 300 es
layout(location=0) in vec2 aCorner; layout(location=1) in vec4 iPS; layout(location=2) in vec4 iCol;
uniform mat4 uVP; uniform vec3 uCamR, uCamU; out vec2 vUV; out vec4 vC;
void main(){ vec3 p = iPS.xyz + (uCamR*aCorner.x + uCamU*aCorner.y)*iPS.w; vUV=aCorner; vC=iCol; gl_Position=uVP*vec4(p,1.0); }`;
const FS_PART = `#version 300 es
precision mediump float; in vec2 vUV; in vec4 vC; out vec4 o; uniform vec3 uLight;
void main(){ float r = length(vUV); float a = smoothstep(1.0,0.25,r); o = vec4(vC.rgb*uLight, vC.a*a); }`;
const VS_TEX = `#version 300 es
layout(location=0) in vec2 aP; uniform mat4 uVP,uModel; out vec2 vUV;
void main(){ vUV = vec2(0.5 + aP.x, 0.5 - aP.y); gl_Position = uVP*uModel*vec4(aP,0.0,1.0); }`;
const FS_TEX = `#version 300 es
precision mediump float; in vec2 vUV; out vec4 o; uniform sampler2D uTex; uniform float uBright;
void main(){ vec4 c = texture(uTex, vUV); o = vec4(c.rgb*uBright, 1.0); }`;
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
    this.pMain = prog(VS_MAIN, FS_MAIN); this.pDepth = prog(VS_DEPTH, FS_DEPTH); this.pSky = prog(VS_SKY, FS_SKY);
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
  drawTex(tex, model, bright) { this.texList.push({ tex, model, bright: bright == null ? 1 : bright }); },
  mesh(data) {
    const gl = this.gl, vao = gl.createVertexArray(), vbo = gl.createBuffer();
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 40, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 40, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 40, 24);
    gl.bindVertexArray(null);
    return { vao, count: data.length / 10 };
  },
  resize() {
    const c = this.canvas, dpr = Math.min(window.devicePixelRatio || 1, 2) * this.scale;
    const w = Math.max(2, Math.round(c.clientWidth * dpr)), h = Math.max(2, Math.round(c.clientHeight * dpr));
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  },
  // o: {tint, alpha, emitMul, emitAdd, shadow, pass:'o'|'a'|'add', fog}
  draw(mesh, model, o) {
    if (!mesh) return;
    const it = { mesh, model: model || G.M.ident(), o: o || {} };
    const pass = it.o.pass || 'o';
    (pass === 'o' ? this.opaque : pass === 'a' ? this.alpha : this.add).push(it);
  },
  flush(cam, env, parts, time) {
    const gl = this.gl, M = G.M;
    this.resize();
    const W = this.canvas.width, H = this.canvas.height;
    const proj = M.persp(cam.fov, W / H, cam.near || 0.3, 520);
    const view = M.lookAt(cam.pos, cam.target, [0, 1, 0]);
    const VP = this.VP = M.mul(proj, view);
    // 相机基
    let f = [cam.target[0] - cam.pos[0], cam.target[1] - cam.pos[1], cam.target[2] - cam.pos[2]]; let l = Math.hypot(f[0], f[1], f[2]); f = [f[0] / l, f[1] / l, f[2] / l];
    let r = [-f[2], 0, f[0]]; l = Math.hypot(r[0], r[2]) || 1; r = [r[0] / l, 0, r[2] / l];
    // right = f × up
    r = [f[1] * 0 - f[2] * 1, f[2] * 0 - f[0] * 0, f[0] * 1 - f[1] * 0]; l = Math.hypot(r[0], r[1], r[2]) || 1; r = [r[0] / l, r[1] / l, r[2] / l];
    const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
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
      for (const it of this.opaque) { if (it.o.shadow === false) continue; gl.uniformMatrix4fv(this.pDepth.u.uModel, false, it.model); gl.bindVertexArray(it.mesh.vao); gl.drawArrays(gl.TRIANGLES, 0, it.mesh.count); }
      gl.disable(gl.POLYGON_OFFSET_FILL); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    gl.viewport(0, 0, W, H); gl.depthMask(true); gl.clearColor(env.fog[0], env.fog[1], env.fog[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    // 天空
    gl.disable(gl.BLEND); gl.depthMask(false); gl.disable(gl.DEPTH_TEST);
    let P = this.pSky; gl.useProgram(P.p); gl.bindVertexArray(this.skyVao);
    gl.uniform3fv(P.u.uF, f); gl.uniform3fv(P.u.uR, r); gl.uniform3fv(P.u.uU, u); gl.uniform1f(P.u.uTan, Math.tan(cam.fov / 2)); gl.uniform1f(P.u.uAsp, W / H);
    gl.uniform3fv(P.u.uZen, env.zen); gl.uniform3fv(P.u.uHor, env.hor); gl.uniform3fv(P.u.uFogCol, env.fog); gl.uniform3fv(P.u.uSunDir, env.sunDir); gl.uniform3fv(P.u.uSunGlow, env.sunGlow);
    gl.uniform3fv(P.u.uMoonDir, env.moonDir); gl.uniform1f(P.u.uNight, env.night); gl.uniform1f(P.u.uTime, time);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
    // 不透明
    P = this.pMain; gl.useProgram(P.p); const U = P.u;
    gl.uniformMatrix4fv(U.uVP, false, VP); gl.uniformMatrix4fv(U.uShadowVP, false, SVP);
    gl.uniform3fv(U.uSunDir, env.lightDir); gl.uniform3fv(U.uSunCol, env.sun); gl.uniform3fv(U.uSkyCol, env.sky); gl.uniform3fv(U.uGndCol, env.gnd);
    gl.uniform3fv(U.uFogCol, env.fog); gl.uniform3fv(U.uCam, cam.pos); gl.uniform1f(U.uFogDen, env.fogDen); gl.uniform1f(U.uShadowOn, useShadow ? 1 : 0);
    gl.uniform3fv(U.uSpotPos, env.spotPos); gl.uniform3fv(U.uSpotDir, env.spotDir); gl.uniform3fv(U.uSpotCol, env.spotCol); gl.uniform1f(U.uSpotOn, env.spotOn); gl.uniform1f(U.uSpotWide, env.spotWide);
    gl.uniform4fv(U.uFire, env.fire); gl.uniform3fv(U.uFireCol, [1.0, 0.62, 0.3]);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.shadowTex); gl.uniform1i(U.uShadow, 0);
    const one = [1, 1, 1];
    const drawList = (list) => {
      for (const it of list) {
        const o = it.o;
        gl.uniformMatrix4fv(U.uModel, false, it.model); gl.uniform3fv(U.uTint, o.tint || one);
        gl.uniform1f(U.uAlpha, o.alpha == null ? 1 : o.alpha); gl.uniform1f(U.uEmitMul, o.emitMul == null ? 0 : o.emitMul); gl.uniform1f(U.uEmitAdd, o.emitAdd || 0);
        gl.uniform1f(U.uFogMul, o.fog == null ? 1 : o.fog);
        gl.bindVertexArray(it.mesh.vao); gl.drawArrays(gl.TRIANGLES, 0, it.mesh.count);
      }
    };
    drawList(this.opaque);
    if (this.texList.length) {
      const T = this.pTex; gl.useProgram(T.p); gl.uniformMatrix4fv(T.u.uVP, false, VP); gl.activeTexture(gl.TEXTURE1); gl.uniform1i(T.u.uTex, 1); gl.bindVertexArray(this.quadVao);
      for (const it of this.texList) { gl.bindTexture(gl.TEXTURE_2D, it.tex); gl.uniformMatrix4fv(T.u.uModel, false, it.model); gl.uniform1f(T.u.uBright, it.bright); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
      this.texList.length = 0; gl.useProgram(P.p); gl.activeTexture(gl.TEXTURE0);
    }
    // 半透明（玻璃、水）
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    const cp = cam.pos;
    for (const it of this.alpha) { const m = it.model; it.dz = (it.o.order != null) ? it.o.order : -Math.hypot(m[12] - cp[0], m[13] - cp[1], m[14] - cp[2]); }
    this.alpha.sort((a, b) => a.dz - b.dz);
    drawList(this.alpha);
    // 加色（光锥）
    if (this.add.length) {
      P = this.pUnlit; gl.useProgram(P.p); gl.uniformMatrix4fv(P.u.uVP, false, VP); gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      for (const it of this.add) { gl.uniformMatrix4fv(P.u.uModel, false, it.model); gl.uniform3fv(P.u.uTint, it.o.tint || one); gl.uniform1f(P.u.uAlpha, it.o.alpha == null ? 1 : it.o.alpha); gl.bindVertexArray(it.mesh.vao); gl.drawArrays(gl.TRIANGLES, 0, it.mesh.count); }
    }
    // 粒子
    if (parts) {
      P = this.pPart; gl.useProgram(P.p); gl.uniformMatrix4fv(P.u.uVP, false, VP); gl.uniform3fv(P.u.uCamR, r); gl.uniform3fv(P.u.uCamU, u);
      gl.bindVertexArray(this.pvao); gl.bindBuffer(gl.ARRAY_BUFFER, this.pbuf);
      const nA = parts.fill(this.pdata, false, this.MAXP);
      if (nA) { gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.pdata, 0, nA * 8); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.uniform3fv(P.u.uLight, env.partLight); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, nA); }
      const nB = parts.fill(this.pdata, true, this.MAXP);
      if (nB) { gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.pdata, 0, nB * 8); gl.blendFunc(gl.SRC_ALPHA, gl.ONE); gl.uniform3fv(P.u.uLight, one); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, nB); }
    }
    gl.depthMask(true); gl.disable(gl.BLEND); gl.bindVertexArray(null);
    this.drawCalls = this.opaque.length + this.alpha.length + this.add.length;
    this.opaque.length = 0; this.alpha.length = 0; this.add.length = 0;
  },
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
  // o: x,y,z,vx,vy,vz,life,s0,s1,col,a,grav,drag,add
  spawn(o) {
    if (this.list.length > 2300) return;
    this.list.push({ x: o.x, y: o.y, z: o.z, vx: o.vx || 0, vy: o.vy || 0, vz: o.vz || 0, t: 0, life: o.life || 1, s0: o.s0 || 0.3, s1: o.s1 == null ? (o.s0 || 0.3) : o.s1, col: o.col || [1, 1, 1], a: o.a == null ? 1 : o.a, grav: o.grav || 0, drag: o.drag || 0, add: !!o.add, wob: o.wob || 0, ph: Math.random() * 6.28 });
  },
  update(dt) {
    const L = this.list;
    for (let i = L.length - 1; i >= 0; i--) {
      const p = L[i]; p.t += dt;
      if (p.t >= p.life) { L[i] = L[L.length - 1]; L.pop(); continue; }
      const k = Math.max(0, 1 - p.drag * dt); p.vx *= k; p.vy *= k; p.vz *= k; p.vy -= p.grav * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.wob) { p.x += Math.sin(p.t * 2.1 + p.ph) * p.wob * dt; p.z += Math.cos(p.t * 1.7 + p.ph) * p.wob * dt; }
    }
  },
  fill(arr, add, max) {
    let n = 0; const L = this.list;
    for (let i = 0; i < L.length && n < max; i++) {
      const p = L[i]; if (p.add !== add) continue;
      const u = p.t / p.life, o = n * 8;
      arr[o] = p.x; arr[o + 1] = p.y; arr[o + 2] = p.z; arr[o + 3] = p.s0 + (p.s1 - p.s0) * u;
      arr[o + 4] = p.col[0]; arr[o + 5] = p.col[1]; arr[o + 6] = p.col[2]; arr[o + 7] = p.a * Math.min(1, u * 7) * (1 - u) * (1 - u * 0.3);
      n++;
    }
    return n;
  }
};
