/* campEmpire · 复古旅行贴纸：照六七十年代的国家公园徽章、行李标签和邮票画的，十八件事十八枚，形状和画面都不一样。
   全是平涂的矢量，没有滤镜：奶油色切边、一圈细线、一条字牌，再撒一点磨白。裁切形状共用一份，放在页面开头。 */
'use strict';
(function () {
  const I = '#2b3a35', C = '#f6e9cb', R = '#c4472e', Y = '#e0a136', T = '#2f7473', F = '#2f5a3f', S = '#9cc3b5', B = '#7d3a22', P = '#eeb98a', N = '#22364a';
  const f2 = (v) => +v.toFixed(1);
  const p = (d, c, x) => '<path d="' + d + '" fill="' + c + '"' + (x || '') + '/>', r = (x, y, w, h, c, q) => '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="' + c + '"' + (q ? ' rx="' + q + '"' : '') + '/>';
  const o = (x, y, q, c, e) => '<circle cx="' + x + '" cy="' + y + '" r="' + q + '" fill="' + c + '"' + (e || '') + '/>', l = (d, c, w, e) => '<path d="' + d + '" fill="none" stroke="' + c + '" stroke-width="' + w + '" stroke-linecap="round" stroke-linejoin="round"' + (e || '') + '/>';
  const at = (x, y, s, h, a) => '<g transform="translate(' + x + ' ' + y + ') rotate(' + (a || 0) + ') scale(' + s + ')">' + h + '</g>';
  // 放射光：n 道，铺到画面外
  const rays = (x, y, n, c, k) => { let d = ''; for (let i = 0; i < n; i++) { const a = i / n * 6.2832, b = a + 3.1416 / n; d += 'M' + x + ' ' + y + 'L' + f2(x + Math.cos(a) * 99) + ' ' + f2(y + Math.sin(a) * 99) + 'L' + f2(x + Math.cos(b) * 99) + ' ' + f2(y + Math.sin(b) * 99) + 'Z'; } return p(d, c, ' opacity="' + (k || 1) + '"'); };
  const pine = (x, y, h, c) => p('M' + x + ' ' + (y - h) + 'l' + f2(h * 0.2) + ' ' + f2(h * 0.36) + 'h-' + f2(h * 0.08) + 'l' + f2(h * 0.17) + ' ' + f2(h * 0.3) + 'h-' + f2(h * 0.1) + 'l' + f2(h * 0.15) + ' ' + f2(h * 0.26) + 'h-' + f2(h * 0.68) + 'l' + f2(h * 0.15) + ' -' + f2(h * 0.26) + 'h-' + f2(h * 0.1) + 'l' + f2(h * 0.17) + ' -' + f2(h * 0.3) + 'h-' + f2(h * 0.08) + 'Z', c) + r(f2(x - h * 0.04), y - 1, f2(h * 0.08), f2(h * 0.12), B);
  // 侧面的小房车，宽 44，轮子落在 y = 0
  const van = (c, w) => p('M-22 -4V-20Q-22 -25 -17 -25H9Q13 -25 15 -21L19 -14Q22 -13 22 -10V-4Z', c) + p('M-22 -12H20.5Q22 -12 22 -9V-4H-22Z', w || C) + r(-22, -12.6, 43, 2, I) + r(-18, -21.5, 9, 6.5, S, 1) + r(-6.5, -21.5, 8, 6.5, S, 1) + p('M4 -21.5H9.5L13.6 -15H4Z', S) + r(-15, -27, 19, 2.4, I, 1) + [-12.5, 12.5].map(x => o(x, -3.4, 4.6, I) + o(x, -3.4, 1.9, C)).join('') + r(19.6, -10, 2.6, 3, Y, 1);
  const flame = p('M50 24C52 34 66 40 65 54C64 65 57 69 50 69C43 69 35 64 35 54C35 46 41 44 41 36C46 38 50 32 50 24Z', R) + p('M51 37C52 44 60 48 59 57C58 64 54 67 50 67C45 67 41 63 41 57C41 51 47 48 51 37Z', Y) + p('M50 50C51 54 55 56 54.5 61C54 65 52 66.500 50 66.500C47.500 66.500 45.500 64.500 45.500 61C45.500 57 49 55 50 50Z', C);
  const logs = l('M34 71L66 64', B, 6) + l('M34 64L66 71', '#5f2b19', 6) + o(34, 71, 2, P) + o(66, 71, 2, P);
  const stars = [[24, 30], [34, 20], [68, 19], [78, 32], [60, 28], [20, 44], [82, 46]].map((q, i) => o(q[0], q[1], i % 2 ? 0.9 : 1.4, C)).join('');
  const wave = (y, c, w) => l('M4 ' + y + 'q6 -5 12 0t12 0t12 0t12 0t12 0t12 0t12 0t12 0', c, w || 2);

  // 外形：d 是切边，k 是里面那圈按几成缩
  const SH = {
    round: ['M50 2A48 48 0 1 1 49.900 2Z', 0.86],
    badge: ['M50 2C62 9 77 11 91 9C97 40 92 76 50 98C8 76 3 40 9 9C23 11 38 9 50 2Z', 0.86],
    arch: ['M12 97Q6 97 6 91V46A44 44 0 0 1 94 46V91Q94 97 88 97Z', 0.86],
    hex: ['M50 1L90 23Q93 25 93 28V72Q93 75 90 77L50 99L10 77Q7 75 7 72V28Q7 25 10 23Z', 0.85],
    sign: ['M45 3Q50 -1 55 3L97 45Q101 50 97 55L55 97Q50 101 45 97L3 55Q-1 50 3 45Z', 0.86],
    oval: ['M50 13C80 13 99 28 99 50C99 72 80 87 50 87C20 87 1 72 1 50C1 28 20 13 50 13Z', 0.88],
    stamp: ['M12 5H88V95H12Z', 0.85]
  };
  const inn = (k) => 'translate(50 50) scale(' + SH[k][1] + ') translate(-50 -50)';

  // [外形, 画面, 中文, 英文, 字牌底色, 字牌高度, 字色]
  const ART = {
    day1: ['badge', r(0, 0, 100, 100, P) + rays(50, 48, 14, Y, 0.75) + o(50, 47, 13, R) + p('M0 62L22 36L34 50L46 38L60 56L76 34L100 60V100H0Z', T) + p('M22 36L28 43L23 46L18 43ZM76 34L82 41L76 45L71 41Z', C) + p('M0 66Q30 54 54 63T100 60V100H0Z', F) + p('M50 61Q60 66 48 71T38 100H74Q74 82 60 74T53 61Z', C), '第一天', 'DAY ONE', R, 72],
    fire: ['round', r(0, 0, 100, 100, N) + stars + pine(20, 70, 36, F) + pine(81, 70, 40, F) + pine(33, 70, 24, '#264a35') + pine(70, 70, 26, '#264a35') + p('M0 68H100V100H0Z', '#1a2938') + flame + logs, '篝火', 'CAMPFIRE', R, 74],
    greet: ['round', r(0, 0, 100, 100, Y) + rays(50, 50, 18, C, 0.55) + at(50, 47, 1, r(-13, -6, 26, 26, R, 9) + r(-13, -24, 5.8, 26, R, 2.9) + r(-6.2, -29, 5.8, 30, R, 2.9) + r(0.600, -27, 5.8, 28, R, 2.9) + r(7.400, -21, 5.600, 24, R, 2.8) + at(-11, 9, 1, r(-3, -17, 6, 20, R, 3), -48) + l('M-7 6Q0 1 7 5M-6 12Q-2 7 1 14', C, 1.500), 8) + r(37, 64, 27, 12, T), '你好', 'HOWDY', I, 72],
    sit: ['arch', r(0, 0, 100, 100, T) + o(70, 32, 11, C) + o(65, 29, 10, T) + stars + p('M0 60L24 46L46 58L70 44L100 60V100H0Z', '#235a5a') + p('M0 70Q50 62 100 70V100H0Z', F) + l('M30 42L36 60H52M36 60L30 74M50 60L54 74M31 74L48 60', C, 2.600) + p('M28 41L35 40L40 58L34 60Z', R) + p('M35 57H54V62H36Z', R) + at(74, 73, 0.440, at(-50, -69, 1, flame + logs)), '歇一会儿', 'SIT AWHILE', B, 78],
    pier: ['oval', r(0, 0, 100, 100, P) + o(66, 36, 8, R) + p('M0 48L20 32L36 46L54 30L78 48L100 40V60H0Z', T) + r(0, 48, 100, 52, S) + wave(55, C, 1.500) + wave(63, C, 1.500) + p('M46 47H54L76 92H24Z', B) + l('M43 51.500H57M40 56H60', C, 1.300) + l('M42 42V52M58 42V52M34 50V64M66 50V64', I, 2.600), '栈桥', 'THE PIER', I, 66],
    wood: ['hex', r(0, 0, 100, 100, F) + rays(50, 40, 12, '#3b6c4c', 1) + [[36, 50], [64, 50], [50, 28]].map(q => o(q[0], q[1], 14, B) + o(q[0], q[1], 11.500, P) + o(q[0], q[1], 7.500, 'none', ' stroke="' + B + '" stroke-width="1.300"') + o(q[0], q[1], 3.600, 'none', ' stroke="' + B + '" stroke-width="1.300"') + l('M' + q[0] + ' ' + q[1] + 'l7 -5', B, 1.200)).join('') + l('M69 20L84 42', C, 3) + p('M64 22L73 14Q79 18 79 25L72 27Z', R), '拾柴', 'FIREWOOD', R, 72],
    drive: ['sign', r(0, 0, 100, 100, Y) + o(50, 40, 15, R) + l('M50 14V20M32 22L36 27M68 22L64 27', R, 3) + p('M0 50L28 36L42 48L60 34L100 52V100H0Z', T) + p('M46 46H54L78 100H22Z', I) + l('M50 50V53M50 57V62', C, 2.400) + l('M50 78V90', C, 4), '兜风', 'OPEN ROAD', R, 65],
    settle: ['round', r(0, 0, 100, 100, S) + rays(50, 60, 16, C, 0.350) + p('M0 56Q26 40 52 54T100 48V100H0Z', F) + p('M0 63H100V100H0Z', Y) + l('M8 34Q30 46 50 35T92 32', I, 1.300) + [[20, 39.500, R], [35, 40.500, Y], [50, 35.500, R], [65, 32.500, Y], [80, 33, R]].map(q => o(q[0], q[1] + 2.500, 2.700, q[2])).join('') + at(46, 66, 1.150, van(R)) + l('M71 57Q82 58 81 62', I, 2) + r(78, 52, 6.500, 14, I, 1.500), '安顿', 'HOME BASE', T, 75],
    dawn: ['arch', r(0, 0, 100, 100, P) + rays(50, 60, 20, Y, 0.900) + o(50, 60, 20, R) + o(50, 60, 14, Y) + p('M0 66Q26 50 50 62T100 58V100H0Z', T) + p('M0 76Q40 62 100 74V100H0Z', F) + pine(20, 72, 20, I) + pine(29, 73, 14, I) + l('M66 34q3 -4 6 0q3 -4 6 0M76 26q2 -3 4 0q2 -3 4 0', I, 1.500), '日出', 'SUNRISE', R, 78],
    dusk: ['arch', r(0, 0, 100, 34, '#8d3b45') + r(0, 34, 100, 12, R) + r(0, 46, 100, 16, Y) + o(50, 58, 20, C) + r(0, 60, 100, 40, N) + [[62, 32], [66, 24], [70, 28], [74, 16]].map(q => r(50 - q[1] / 2, q[0], q[1], 2.300, P, 1)).join('') + p('M0 60L16 50L30 60ZM72 60L86 48L100 56V60Z', '#5b2a3a') + l('M14 80V62M24 80V64M8 63H30', '#141f2b', 3), '日落', 'SUNSET', B, 79],
    s_lake: ['stamp', r(0, 0, 100, 100, P) + p('M10 52L32 24L46 40L62 18L92 52Z', T) + p('M32 24L38 31L32 35L27 31ZM62 18L69 27L62 32L55 27Z', C) + r(0, 52, 100, 48, S) + p('M10 52L32 74L46 60L62 78L92 52Z', '#6fa39a') + [58, 64, 70].map(y => l('M16 ' + y + 'H40M56 ' + (y + 2) + 'H86', C, 1.300)).join('') + pine(18, 54, 20, F) + pine(26, 54, 14, F), '镜湖', 'MIRROR LAKE', T, 76],
    s_hill: ['stamp', r(0, 0, 100, 100, Y) + rays(66, 34, 16, C, 0.450) + o(66, 34, 11, R) + p('M0 76Q30 26 60 52T100 58V100H0Z', F) + p('M0 86Q40 58 100 74V100H0Z', '#24472f') + l('M34 47V28', I, 2) + p('M35 27L51 32L35 38Z', R) + l('M20 84Q30 72 26 64T34 50', C, 1.800, ' stroke-dasharray="1 4"'), '日出坡', 'SUNRISE HILL', R, 76],
    s_woods: ['stamp', r(0, 0, 100, 100, C) + o(50, 38, 18, Y) + pine(16, 72, 44, '#6b9a83') + pine(84, 72, 48, '#6b9a83') + pine(68, 74, 40, T) + pine(32, 74, 44, T) + pine(50, 78, 58, F) + p('M0 74Q50 68 100 74V100H0Z', B), '松林', 'PINE CLEARING', F, 76],
    s_mill: ['stamp', r(0, 0, 100, 100, S) + o(24, 28, 7, C) + p('M0 66Q50 56 100 66V100H0Z', Y) + [12, 22, 32, 70, 80, 90].map(x => l('M' + x + ' 78V64M' + x + ' 68l-3 -4M' + x + ' 68l3 -4', B, 1.400)).join('') + p('M42 74L46 38H56L60 74Z', C) + p('M44 38Q51 27 58 38Z', R) + r(48, 62, 6, 12, B, 2) + at(51, 38, 1, [0, 90, 180, 270].map(a => '<g transform="rotate(' + (a + 28) + ')">' + r(-1, -25, 2, 25, I) + r(1, -24, 6.500, 17, R) + l('M1 -18H7M1 -13H7', C, 0.900) + '</g>').join('') + o(0, 0, 2.600, I)), '风车', 'WINDMILL', B, 76],
    awning: ['badge', r(0, 0, 100, 100, S) + o(74, 28, 8, Y) + p('M0 62Q50 48 100 62V100H0Z', F) + r(12, 34, 34, 36, R, 5) + r(12, 52, 34, 18, C) + r(18, 40, 17, 9, N, 1.500) + o(24, 71, 6, I) + o(24, 71, 2.400, C) + [0, 1, 2, 3, 4].map(i => p('M' + (44 + i * 8) + ' ' + (33 + i * 2) + 'h8l2 11q-4.500 5 -9 0Z', i % 2 ? C : R)).join('') + l('M84 46V74', B, 2) + r(56, 62, 18, 2.500, B) + l('M59 64V74M71 64V74', B, 1.800) + r(62, 55, 6, 7, Y, 1.500), '侧边帐', 'AWNING', T, 74],
    ford: ['round', r(0, 0, 100, 100, P) + p('M0 48L22 32L42 46L66 28L100 48V70H0Z', F) + at(50, 60, 1.250, van(Y)) + l('M74 42V23H78', I, 2.600) + p('M0 57Q12 51 24 58T48 58T72 58T100 56V100H0Z', T) + p('M76 60Q82 44 92 42Q88 50 94 54Q86 56 84 63ZM22 61Q16 46 7 45Q11 52 5 57Q13 57 16 63Z', C) + wave(68, S, 1.800), '涉水', 'THE FORD', R, 74],
    card: ['hex', r(0, 0, 100, 100, R) + rays(50, 48, 16, '#d56a48', 1) + r(36, 23, 28, 14, I, 3) + r(20, 31, 60, 38, I, 5) + r(20, 38, 60, 22, C) + o(50, 49, 15.500, I) + o(50, 49, 12, S) + o(50, 49, 7, N) + o(46, 45, 2.600, C) + r(67, 33, 8, 4, Y, 1) + o(27, 28.500, 3.500, Y), '留影', 'SNAPSHOT', T, 74],
    dex6: ['oval', r(0, 0, 100, 100, C) + rays(50, 66, 22, P, 0.800) + at(25, 45, 0.640, van(T)) + at(75, 45, 0.640, van(R)) + p('M0 52H100V100H0Z', F) + at(50, 58, 0.950, van(Y)), '识车', 'VAN SPOTTER', I, 67]
  };
  // 磨白：一次算好，十八枚共用，各转一个角度
  let wear = '', q = 7; const rnd = () => (q = (q * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 34; i++) { const x = 8 + rnd() * 84, y = 8 + rnd() * 84, s = 0.5 + rnd() * 1.300; wear += 'M' + f2(x) + ' ' + f2(y) + 'l' + f2(s) + ' ' + f2(s * 0.400) + 'l' + f2(-s * 0.300) + ' ' + f2(s) + 'Z'; }
  wear += 'M6 34L30 31.500L30 32.200L6 35ZM68 80L93 73L93 73.700L69 81Z';
  const keys = Object.keys(ART);
  G.Stickers = {
    keys,
    defs() { if (document.getElementById('skDefs')) return; const d = document.createElement('div'); d.id = 'skDefs'; d.setAttribute('aria-hidden', 'true'); d.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden'; d.innerHTML = '<svg width="0" height="0"><defs>' + Object.keys(SH).map(k => '<clipPath id="skc-' + k + '"><path d="' + SH[k][0] + '" transform="' + inn(k) + '"/></clipPath>').join('') + '</defs></svg>'; document.body.insertBefore(d, document.body.firstChild); },
    // off：还没拿到的位置，只留一圈虚线
    svg(id, off) {
      const a = ART[id] || ART.day1, s = a[0], d = SH[s][0], stamp = s === 'stamp', head = '<svg viewBox="-3 -3 106 107" aria-hidden="true">';
      if (off) return head + '<path d="' + d + '" fill="rgba(125,90,50,.12)" stroke="rgba(110,80,48,.75)" stroke-width="1.800" stroke-dasharray="5 4.500"/></svg>';
      this.defs(); const t = tt(a[2], a[3]), n = t.length, zh = /[^\x00-\u024f]/.test(t), fs = zh ? (n > 3 ? 11.500 : 13.500) : Math.min(11, 88 / n), w = Math.min(76, zh ? n * (fs + 1.500) + 14 : n * fs * 0.720 + 12), y = a[5], h = 16;
      const edge = stamp ? ' stroke="' + C + '" stroke-width="6" stroke-linecap="round" stroke-dasharray="0 8.300"' : '';
      return head + '<path d="' + d + '" transform="translate(1 2.500)" fill="rgba(52,34,16,.3)"/><path d="' + d + '" fill="' + C + '"' + edge + '/><g clip-path="url(#skc-' + s + ')">' + a[1] + '<path d="' + wear + '" fill="' + C + '" opacity=".6" transform="rotate(' + keys.indexOf(id) * 47 + ' 50 50)"/></g>'
        + '<path d="' + d + '" transform="' + inn(s) + '" fill="none" stroke="' + I + '" stroke-width="1.700"/>'
        + r(f2(50 - w / 2 - 1.500), y - h / 2 - 1.500, f2(w + 3), h + 3, C, 3) + r(f2(50 - w / 2), y - h / 2, f2(w), h, a[4], 2)
        + '<text x="50" y="' + f2(y + fs * 0.360) + '" text-anchor="middle" font-size="' + f2(fs) + '" font-weight="800" letter-spacing="' + (zh ? 1.200 : 0.500) + '" fill="' + C + '">' + t + '</text></svg>';
    }
  };
})();
