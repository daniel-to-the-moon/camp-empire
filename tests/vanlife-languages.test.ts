// 多语言（v0.13.5）：选语言的先后、国家对照、词表有没有漏句、占位符对不对得上。词表从源码里现抽，新加一句没翻会在这里报出来
// @ts-expect-error 仓库不装 @types/node
import vm from 'node:vm';
import { parseAst } from 'vite';
import { describe, expect, it } from 'vitest';
import html from '../public/vanlife/index.html?raw';

type Any = any;
const JS = import.meta.glob('../public/vanlife/js/*.js', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const TABLES = import.meta.glob('../public/vanlife/js/lang/*.js', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const SCENES = import.meta.glob('../public/vanlife/scenes/*.json', { import: 'default', eager: true }) as Record<string, Any>;
const src = (f: string) => JS[`../public/vanlife/js/${f}.js`];
const HAN = /[㐀-鿿]/, SIX = ['ja', 'ko', 'es', 'pt', 'fr', 'de'];

/** 打开一次页面：跑 lang.js，按它要的再跑词表。trace：/cdn-cgi/trace 的回答；null 是一直不回话 */
function open(o: { q?: string; store?: Record<string, string>; nav?: string[]; trace?: string | null | Error; playing?: boolean } = {}): Any {
  const store = { ...o.store }, timers: Any[] = [], wrote: string[] = [], page: Any = { store, wrote, timers, asked: 0, reloads: 0 };
  const c: Any = {
    console, URLSearchParams, URL, Promise, Map, RegExp, setTimeout: (f: Any, ms: number) => timers.push({ f, ms }), clearTimeout: () => {},
    location: { search: o.q ?? '', href: 'http://x/' + (o.q ?? ''), reload: () => page.reloads++ }, navigator: { languages: o.nav ?? ['zh-CN'], language: (o.nav ?? ['zh-CN'])[0] },
    localStorage: { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v; } },
    document: { title: '', write: (s: string) => wrote.push(s), querySelectorAll: () => [], documentElement: { classList: { add() {} } } },
    fetch: () => { page.asked++; const t = o.trace; return t === null ? new Promise(() => {}) : t instanceof Error ? Promise.reject(t) : Promise.resolve({ ok: true, text: async () => t ?? '<!doctype html>' }); },
  };
  c.window = c; if (o.playing) c.G = { playing: true };
  vm.createContext(c); vm.runInContext(src('lang'), c);
  const f = /lang\/([\w-]+)\.js/.exec(wrote.join('')); if (f) vm.runInContext(TABLES[`../public/vanlife/js/lang/${f[1]}.js`], c);
  page.VL = c.VL; page.c = c; return page;
}

/* ---------- 从源码里抽 tt / tf / ttb 的每一句：变量写成 {0} {1}，和词表的写法一样 ---------- */
type Pair = { zh: string; en: string; f: string };
function pattern(n: Any): string {
  let k = 0;
  const t = (x: Any): string => x.type === 'Literal' ? String(x.value) : x.type === 'BinaryExpression' && x.operator === '+' ? t(x.left) + t(x.right)
    : x.type === 'TemplateLiteral' ? x.quasis.map((q: Any, i: number) => q.value.cooked + (i < x.expressions.length ? `{${k++}}` : '')).join('') : `{${k++}}`;
  return t(n);
}
const branches = (n: Any): Any[] => n.type === 'ConditionalExpression' ? [...branches(n.consequent), ...branches(n.alternate)] : n.type === 'LogicalExpression' ? [...branches(n.left), ...branches(n.right)] : [n];
const kids = (n: Any) => Object.values(n).flatMap((v: Any) => Array.isArray(v) ? v : [v]).filter((v: Any) => v && typeof v.type === 'string');
function extract(): Pair[] {
  const out: Pair[] = [];
  for (const [path, s] of Object.entries(JS)) {
    const f = path.split('/').pop()!, lits: Any[] = []; if (f === 'lang.js') continue;
    const walk = (n: Any, inside: boolean) => {
      if (n.type === 'CallExpression' && /^(tt|tf|ttb)$/.test(n.callee.name ?? '')) {
        inside = true; const [a, b] = n.arguments;
        if (b) { const A = branches(a), B = branches(b); B.forEach((x, i) => out.push({ f, zh: A.length === B.length ? pattern(A[i]) : pattern(a), en: pattern(x) })); }
      }
      if (n.type === 'Literal' && typeof n.value === 'string' && !inside) lits.push(n);
      for (const k of kids(n)) walk(k, inside);
    };
    walk(parseAst(s) as Any, false); lits.sort((a, b) => a.start - b.start);
    // 名字、贴纸、路人的话写成 ['中文', 'English'] 两个挨着的字符串；scene.js 里这种写法是给 agent 看的字段说明，不翻
    if (f !== 'scene.js') lits.forEach((n, i) => { const m = lits[i + 1]; if (HAN.test(n.value) && m && !HAN.test(m.value) && m.start - n.end < 12 && /[A-Za-z]/.test(m.value)) out.push({ f, zh: n.value, en: m.value }); });
  }
  for (const m of html.matchAll(/data-en(?:-title|-aria-label)?="([^"]*)"/g)) out.push({ f: 'index.html', zh: '', en: m[1] });
  for (const m of html.matchAll(/'([^']*[㐀-鿿][^']*)', '([^']*)'/g)) out.push({ f: 'index.html', zh: m[1], en: m[2] });
  for (const s of Object.values(SCENES)) for (const k of ['title', 'desc']) out.push({ f: s.id, zh: s[k].zh, en: s[k].en });
  return out.filter(p => /[A-Za-z]/.test(p.en.replace(/\{\d\}/g, '')));
}
const ALL = extract();
const table = (l: string): { t: Record<string, string>; z: Record<string, string> } => { let r: Any; vm.runInNewContext(TABLES[`../public/vanlife/js/lang/${l}.js`], { VL: { table: (_: string, x: Any) => { r = x; } } }); return r; };

describe('第一次打开选哪种语言', () => {
  const lang = (o: Any) => open(o).VL.lang;
  it('地址栏 → 自己选的 → 上次自动选的 → 浏览器语言 → 英文', () => {
    const store = { 'vanilo.lang': 'fr', 'vanilo.langAuto': 'de' };
    expect(lang({ q: '?lang=ja', store })).toBe('ja');
    expect(lang({ q: '?lang=xx', store })).toBe('fr');
    expect(lang({ store: { 'vanilo.langAuto': 'de' } })).toBe('de');
    expect(lang({ nav: ['nl-NL', 'es-MX', 'en'] })).toBe('es');
    expect(lang({ nav: ['nl-NL'] })).toBe('en');
    expect([['zh-TW'], ['zh-HK'], ['zh-Hant-SG'], ['zh-SG'], ['pt-PT'], ['de-CH']].map(nav => lang({ nav }))).toEqual(['zh-Hant', 'zh-Hant', 'zh-Hant', 'zh', 'pt', 'de']);
  });
  it('国家对照', () => {
    const { VL } = open(), by = (s: string) => s.split(' ').map(c => VL.byCountry(c));
    expect(by('CN TW HK MO JP KR BR PT FR MC DE AT')).toEqual(['zh', 'zh-Hant', 'zh-Hant', 'zh-Hant', 'ja', 'ko', 'pt', 'pt', 'fr', 'fr', 'de', 'de']);
    expect(new Set(by('ES MX AR CO CL PE VE EC UY PR'))).toEqual(new Set(['es']));
    expect(new Set(by('MY SG CH BE CA LU IN US GB XX T1'))).toEqual(new Set(['']));
    expect(VL.country('h=a\nip=1.2.3.4\nloc=JP\ntls=x\n')).toBe('JP'); expect(VL.country('<!doctype html>loc=JP')).toBe('');
  });
  it('国家和浏览器不同：记下来、重来一次；同一种就不重来；手动的那一格不写', async () => {
    const a = open({ nav: ['en-US'], trace: 'fl=1\nloc=DE\n' }); await a.VL.ready;
    expect([a.store['vanilo.langAuto'], a.reloads, a.store['vanilo.lang']]).toEqual(['de', 1, undefined]);
    const again = open({ nav: ['en-US'], store: a.store }); expect([again.VL.lang, again.asked]).toEqual(['de', 0]);
    const b = open({ nav: ['ja-JP'], trace: 'loc=JP\n' }); await b.VL.ready; expect([b.store['vanilo.langAuto'], b.reloads]).toEqual(['ja', 0]);
    const c = open({ nav: ['fr-FR'], trace: 'loc=CH\n' }); await c.VL.ready; expect([c.store['vanilo.langAuto'], c.reloads]).toEqual(['fr', 0]);
    const d = open({ nav: ['en-US'], trace: 'loc=DE\n', playing: true }); await d.VL.ready; expect(d.reloads).toBe(0);   // 已经开玩就不打断
  });
  it('断网、别的平台、超时：按浏览器语言，不报错、不重来；0.8 秒为限', async () => {
    for (const trace of [new Error('offline'), '<!doctype html><p>404</p>']) { const p = open({ nav: ['ko-KR'], trace }); expect(await p.VL.ready).toBe('ko'); expect(p.reloads).toBe(0); }
    const p = open({ nav: ['ko-KR'], trace: null }); expect(p.VL.lang).toBe('ko'); expect(p.timers.map((t: Any) => t.ms)).toEqual([800]); p.timers[0].f(); expect(await p.VL.ready).toBe('ko'); expect(p.reloads).toBe(0);
  });
  it('存不了东西的浏览器不会一直重来', async () => {
    const p = open({ nav: ['en-US'], trace: null }); p.c.localStorage.setItem = () => { throw new Error('denied'); }; p.c.fetch = async () => ({ ok: true, text: async () => 'loc=DE\n' });
    vm.runInContext(src('lang'), p.c); await p.c.VL.ready; expect(p.reloads).toBe(0);
  });
  it('老玩家没选过语言：和以前一样，中文浏览器中文，其余英文，也不问国家', () => {
    for (const [nav, l] of [['zh-TW', 'zh'], ['fr-FR', 'en'], ['ja', 'en'], ['en-US', 'en']]) { const p = open({ nav: [nav], store: { 'manmankai.save.v1': '{}' }, trace: 'loc=JP\n' }); expect([p.VL.lang, p.asked]).toEqual([l, 0]); }
  });
  it('中文、英文不下载词表，别的语言只下载自己那一份', () => {
    expect(['zh', 'en'].flatMap(l => open({ q: '?lang=' + l }).wrote)).toEqual([]);
    expect(open({ q: '?lang=pt' }).wrote).toEqual(['<script src="js/lang/pt.js"></script>']);
  });
});

describe('词表', () => {
  it('抽得到句子', () => { expect(ALL.length).toBeGreaterThan(1400); });
  for (const l of SIX) it(`${l}：每一句都有，占位符、网页标签对得上，没有落下的中文`, () => {
    const { t, z } = table(l), bad: string[] = [];
    for (const p of ALL) if (t[p.en] === undefined && z[p.zh + '|' + p.en] === undefined) bad.push(`没翻 ${p.f} ${p.en}`);
    const holes = (s: string) => (s.match(/\{\d/g) ?? []).sort().join(), tags = (s: string) => (s.match(/<\/?\w+|(?:id|class|href)="[^"]*"/g) ?? []).sort().join();
    const pairs = [...Object.entries(t), ...Object.entries(z).map(([k, v]) => [k.slice(k.indexOf('|') + 1), v])];
    for (const [k, v] of pairs) { if (holes(k) !== holes(v)) bad.push('占位符 ' + k); if (tags(k) !== tags(v)) bad.push('标签 ' + k); if (l !== 'ja' && HAN.test(v)) bad.push('中文 ' + v); }
    expect([...new Set(bad)]).toEqual([]);
  });
  it('日文里没有只有简体才有的字', () => { const t = table('ja'), s = [...Object.values(t.t), ...Object.values(t.z)].join(''); expect(s.match(/[这们车时说过还让给开关门见请选择边从东传钟够块买卖]/g)).toBeNull(); });
  it('繁體：每个简体字都转得过去，里程不写成裡程', () => {
    const { VL, c } = open({ q: '?lang=zh-Hant' }), left = new Set<string>();
    const body = html.slice(html.indexOf('<body')).replace(/<!--[\s\S]*?-->|\/\*[\s\S]*?\*\//g, '');
    // 只有简体才有的偏旁和常用字；转完还剩就是漏了
    const simp = /[讠-谷钅-镶饣-馕纟-缵贝-赣车-辚门-阛页-颧马-骧鱼-鳣鸟-鹳见-觑]|[这们个来时说还没为开关过让给对国营发东点电动两丢书买会从儿几则刚划办务劳单卖厂厅历压厨县双变叶号后听员响园围图圆圣场块坏声处备够头夹奖实宽导将尔层岛帐带帮广库应废异弃张弯弹归当录态总恋惊惯愿戏战户执扫扬抢护报担择挂挡挥换据摆摇摊数断无旧显晒晓暂术机权条杨极枪柜标样树档桥检楼横欢残气汉汤没泪浅测涂润涨渐温湾湿满滚灭灯灵炉烛烟热爱牵状独猫环现画盏盖盘着矿码确碍礼离种称稳窗窜竖笔签简篮类紧丝纸线结绕给绝统绿编缩网罗联脚脸舱艺节芦苏荐荣药获萤蓝虫虽补袜装]/;
    for (const s of [...ALL.map(p => p.zh), body]) for (const ch of VL.tr(s, '')) if (simp.test(ch)) left.add(ch);
    for (const ok of '谷窗') left.delete(ok);
    expect([...left].join('')).toBe('');
    expect(VL.tr('开了 3 公里，后面有一只猫，头发干了，松开摇杆', '')).toBe('開了 3 公里，後面有一隻貓，頭髮乾了，鬆開搖桿'); expect(c.VL.tag('zh-Hant')).toBe('zh-TW');
  });
  it('拼出来的句子也查得到：名字、数字、车名、营地名', () => {
    const { VL } = open({ q: '?lang=fr' });
    expect(VL.tr('已和「松风」成为好友。', 'You and Bun are now friends.')).toBe('Brioche et toi êtes maintenant amis.');
    expect(VL.tr('这是从…', 'Some white tea from the market over the hills. Try it')).toBe('thé blanc, ça vient d’ici\u00a0: le marché derrière les collines. Goûte');
    expect(VL.tr('没有这一句', 'No such line')).toBe('No such line');   // 查不到用英文
    const ko = open({ q: '?lang=ko' }).VL; expect([ko.tr('回营地', 'Camp'), ko.tr('营地', 'Camp')]).toEqual(['캠프로', '캠프']);
  });
  it('布置营地的提示是两句拼的：每种语言都接得上，不夹英文', () => {
    const tip = (l: string) => { const { VL } = open({ q: '?lang=' + l }); return VL.tr('这里是路。', 'This is the road.') + VL.tr('放回原处了。', ' Put back.'); };
    expect(Object.fromEntries(['zh-Hant', ...SIX].map(l => [l, tip(l)]))).toEqual({
      'zh-Hant': '這裡是路。放回原處了。', ja: 'ここは道路です。元の場所に戻しました。', ko: '여기는 도로예요. 제자리에 돌려놨어요.', es: 'Esto es la carretera. Vuelve a su sitio.',
      pt: 'Aqui é a estrada. Voltou para o lugar.', fr: 'C’est la route. Remis à sa place.', de: 'Das ist die Straße. Wieder am alten Platz.' });
    const { VL } = open({ q: '?lang=ja' }); expect([VL.tr('树', 'Tree'), VL.tr('阿树', 'Tree')]).toEqual(['木', 'イツキ']);   // 同一个英文，一个是树，一个是人名
  });
});

describe('中文和英文照旧', () => {
  const core = (q: string) => { const p = open({ q }); Object.assign(p.c, { innerWidth: 1000, matchMedia: () => ({ matches: false }), addEventListener() {}, performance: { now: () => 0 }, requestAnimationFrame: () => 0 }); vm.runInContext(src('core') + '\n;window.T = { tt, tf, ttb, G };', p.c); return p.c.T; };
  it('tt、tf、ttb 原样取一句', () => {
    const zh = core('?lang=zh'), en = core('?lang=en'), de = core('?lang=de'), tw = core('?lang=zh-Hant');
    for (const p of ALL.slice(0, 400)) { expect(zh.tt(p.zh, p.en)).toBe(p.zh); expect(en.tt(p.zh, p.en)).toBe(p.en); }
    expect([zh, en, de, tw].map(x => x.G.pk(x.ttb('镜湖', 'Mirror Lake')))).toEqual(['镜湖', 'Mirror Lake', 'Spiegelsee', '鏡湖']);
    expect([zh, en, de].map(x => x.tf('{0}{1}房车', '{0} {1} camper', 'A', 'B'))).toEqual(['AB房车', 'A B camper', 'B-Camper in A']);
    expect([zh, en, de, tw].map(x => [x.G.EN, x.G.LAT, x.G.LTAG].join())).toEqual(['false,false,zh-CN', 'true,true,en', 'true,true,de', 'false,false,zh-TW']);
  });
});
