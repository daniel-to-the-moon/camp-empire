// 玩家反馈：接收端 functions/api/fb.js 与前端 public/vanlife/js/fb.js 的规则。界面在 scripts/e2e/vanlife-smoke.mjs 里点。
import { beforeEach, describe, expect, it } from 'vitest';
import { fakeD1 } from './helpers/d1';
// @ts-expect-error functions/ 是 Cloudflare Pages Function 的纯 JS，不在 tsconfig 里
import { ANSWERS, LIMITS, NOTE_MAX, cleanNote, onRequestDelete, onRequestPost, parseFeedback } from '../functions/api/fb.js';
import SCHEMA from '../functions/schema.sql?raw';
import SRC from '../public/vanlife/js/fb.js?raw';

type Any = any;
const URL_ = 'https://camp-empire.pages.dev/api/fb';
const id = (n = 1) => n.toString(16).padStart(32, '0');
const base = { id: id(), v: 'vanlife-v0.12.2', src: 'auto', best: 'camp', quit: 'lost', miss: 'some', note: '篝火很好看' };
const post = (body: Any, env: Any, headers: Record<string, string> = {}) => onRequestPost({ request: new Request(URL_, { method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body) }), env }) as Promise<Response>;
const del = (body: Any, env: Any, headers: Record<string, string> = {}) => onRequestDelete({ request: new Request(URL_, { method: 'DELETE', headers, body: JSON.stringify(body) }), env }) as Promise<Response>;
let db: ReturnType<typeof fakeD1>;
beforeEach(() => { db = fakeD1(SCHEMA); });

describe('反馈接收端 /api/fb', () => {
  it('只收约定的字段和选项；三题和留言不能全空；统计 ID 混进来就拒绝', () => {
    expect(parseFeedback(JSON.stringify(base))).toEqual(base);
    expect(parseFeedback(JSON.stringify({ ...base, best: '', quit: '', miss: '' }))).toBeTruthy();
    const bad: Any[] = [{ ...base, aid: 'x' }, { ...base, best: 'gold' }, { ...base, id: 'abc' }, { ...base, src: 'x' }, { ...base, v: 'A B' }, { ...base, note: 5 }, { ...base, note: 'a'.repeat(3000) }, { ...base, best: '', quit: '', miss: '', note: ' \n ' }, { id: base.id }, []];
    for (const b of bad) expect(parseFeedback(JSON.stringify(b)), JSON.stringify(b).slice(0, 80)).toBeNull();
    for (const b of ['', 'x', 'null']) expect(parseFeedback(b)).toBeNull();
  });
  it('留言最多 200 字（表情算一个字），换行并成空格，去掉隐形字符', () => {
    expect(parseFeedback(JSON.stringify({ ...base, note: '🏕'.repeat(NOTE_MAX) }))).toBeTruthy();
    expect(parseFeedback(JSON.stringify({ ...base, note: '营'.repeat(NOTE_MAX + 1) }))).toBeNull();
    expect(cleanNote(' 你好\n\n营地\u202e\u200b ')).toBe('你好 营地');
  });
  it('存进去的只有答案、留言、版本、来源、时间；重试不多存；撤回后没有了', async () => {
    const env = { DB: db }, h = { 'CF-Connecting-IP': '1.2.3.4', 'User-Agent': 'UA-X', Origin: 'https://camp-empire.pages.dev' };
    expect((await post(base, env, h)).status).toBe(200);
    expect((await post(base, env, h)).status).toBe(200);
    const rows = db.all('SELECT * FROM feedback');
    expect(rows).toHaveLength(1);
    expect(Object.keys(rows[0]!).sort()).toEqual(['best', 'id', 'miss', 'note', 'quit', 'src', 'ts', 'v']);
    expect(JSON.stringify(rows)).not.toMatch(/1\.2\.3\.4|UA-X/);
    expect((await del({ id: id(9) }, env)).status).toBe(200);
    expect(db.all('SELECT * FROM feedback')).toHaveLength(1);
    expect((await del({ id: base.id }, env)).status).toBe(200);
    expect(db.all('SELECT * FROM feedback')).toHaveLength(0);
  });
  it('留言里的引号和 SQL 只是文字', async () => {
    const note = "'); DROP TABLE feedback; --";
    expect((await post({ ...base, note }, { DB: db })).status).toBe(200);
    expect(db.all('SELECT note FROM feedback')[0]!.note).toBe(note);
  });
  it('跨站拒绝；没有数据库时明说没存上；每分钟限量', async () => {
    const evil = { Origin: 'https://evil.example' };
    expect((await post(base, { DB: db }, evil)).status).toBe(403);
    expect((await del({ id: base.id }, { DB: db }, evil)).status).toBe(403);
    expect((await post(base, {})).status).toBe(503);
    for (let i = 1; i <= LIMITS.perMinute; i++) expect((await post({ ...base, id: id(i) }, { DB: db })).status).toBe(200);
    expect((await post({ ...base, id: id(999) }, { DB: db })).status).toBe(429);
  });
  it('每天限量', async () => {
    const old = Date.now() - 3_600_000;
    for (let i = 0; i < LIMITS.perDay; i++) db.raw.prepare("INSERT INTO feedback VALUES (?, ?, 'v', 'menu', '', '', 'no', '')").run(id(i), old);
    expect((await post({ ...base, id: id(9999) }, { DB: db })).status).toBe(429);
  });
});

// 只跑 fb.js 自己：给一个最小的 G 和页面
function load(canSend = true) {
  const els: Any = {}, sent: string[] = [], calls: Any[] = [];
  const el = (i: string) => (els[i] ??= { hidden: true, style: {}, setAttribute() {}, remove() {} });
  const doc = { hidden: false, getElementById: el, querySelectorAll: () => [] };
  const G: Any = { playing: true, S: {}, save() {}, Me: { mode: 'walk', j: 0 }, Car: { v: 0 }, Cam: {}, UI: { modal: null, toast() {}, open(n: string) { G.UI.modal = n; }, close() { G.UI.modal = null; } }, Away: { canSend: () => canSend, send: (e: string) => sent.push(e), ver: () => 'v' } };
  const net = { ok: true }, on: Any = {}, fire = (e: string, v: Any = {}) => (on[e] || []).forEach((f: Any) => f(v));
  new Function('G', 'tt', 'window', 'document', 'setInterval', 'fetch', SRC)(G, (z: string) => z, { addEventListener: (e: string, f: Any) => (on[e] ??= []).push(f) }, doc, () => 0, async (_u: string, o: Any) => { calls.push([o.method, JSON.parse(o.body)]); return { ok: net.ok, json: async () => ({ ok: true }) }; });
  return { G, els, sent, calls, net, doc, fire, play: (n: number, active = true) => { for (let i = 0; i < n; i++) { if (active) G.Fb.touch(); G.Fb.tick(); } } };
}

describe('反馈卡片什么时候出现', () => {
  it('玩满 5 分钟才出，只自动出一次，30 秒没理就收起', () => {
    const t = load(); t.play(299); expect(t.els.fbAsk?.hidden ?? true).toBe(true);
    t.play(1); expect(t.els.fbAsk.hidden).toBe(false); expect(t.sent).toEqual(['vl_fb_show']);
    t.play(30); expect(t.els.fbAsk.hidden).toBe(true); t.play(900); expect(t.sent).toHaveLength(1);
  });
  it('车在跑、骑着雪橇、弹着吉他、开着面板、跳在空中都不出；停稳 3 秒才出', () => {
    const t = load(), { Me, Car, UI } = t.G; Me.mode = 'drive'; Car.v = 8; t.play(400); expect(t.sent).toHaveLength(0);
    Me.mode = 'deer'; Car.v = 0; t.play(9); Me.mode = 'sit'; Me.sitAt = { guitar: 1 }; t.play(9); Me.mode = 'walk'; Me.j = 0.4; t.play(9); Me.j = 0; UI.modal = 'shop'; t.play(9); expect(t.sent).toHaveLength(0);
    UI.modal = null; Me.mode = 'drive'; t.play(2); expect(t.sent).toHaveLength(0); t.play(1); expect(t.sent).toHaveLength(1);
  });
  it('没在玩的时间不算；关了统计的人不自动问', () => {
    const a = load(); a.play(999, false); expect(a.G.S.fb.t).toBe(0); a.doc.hidden = true; a.play(400); a.doc.hidden = false; a.G.UI.modal = 'book'; a.play(400); expect(a.G.S.fb.t).toBe(0);
    const b = load(false); b.play(900); expect(b.sent).toHaveLength(0);
  });
  it('选项与接收端一致；发送的内容接收端认得；失败后重发用同一个删除码；能撤回', async () => {
    for (const list of Object.values(ANSWERS) as string[][]) for (const v of list) expect(SRC).toContain(`['${v}', tt(`);
    const t = load(), F = t.G.Fb; F.open('menu'); expect(F.ready()).toBe(false);
    t.els.fbNote.value = '营地很好看'; t.els.fbNote.oninput(); expect(F.ready()).toBe(true);
    t.net.ok = false; expect(await F.send()).toBe(false); t.net.ok = true; expect(await F.send()).toBe(true);
    expect(t.calls).toHaveLength(2); expect(t.calls[0][1].id).toBe(t.calls[1][1].id); expect(parseFeedback(JSON.stringify(t.calls[1][1]))).toBeTruthy();
    expect(t.G.S.fb.ids).toHaveLength(1); expect(F.ready()).toBe(false);
    expect(await F.del()).toBe(true); expect(t.calls[2]).toEqual(['DELETE', { id: t.calls[0][1].id }]); expect(t.G.S.fb.ids).toHaveLength(0);
  });
  it('发送途中锁住输入，发完解锁', async () => {
    const t = load(), F = t.G.Fb; F.open('menu'); t.els.fbNote.value = '好'; t.els.fbNote.oninput(); expect(t.els.fbNote.readOnly).toBe(false);
    t.net.ok = false; const p = F.send(); expect(t.els.fbNote.readOnly).toBe(true); await p; expect(t.els.fbNote.readOnly).toBe(false);
  });
  it('手机按住摇杆不松手也算在玩；松手一分钟后不算', () => {
    const now = Date.now, t = load(); let ms = 1e12; Date.now = () => ms;
    try {
      const sec = (n: number) => { for (let i = 0; i < n; i++) { ms += 1000; t.G.Fb.tick(); } };
      t.fire('pointerdown', { pointerId: 7 }); sec(200); expect(t.G.S.fb.t).toBe(200);
      t.fire('pointerup', { pointerId: 7 }); sec(200); expect(t.G.S.fb.t).toBeLessThan(262);
    } finally { Date.now = now; }
  });
});
