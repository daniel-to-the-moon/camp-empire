import { beforeEach, describe, expect, it } from 'vitest';
import { fakeD1 } from './helpers/d1';
// @ts-expect-error functions/ 是 Cloudflare Pages Function 的纯 JS，不在 tsconfig 里
import { handle, pickPostcard, POSTCARDS, RULES, sha256 } from '../functions/_mp/core.js';
// @ts-expect-error 同上
import { onRequest } from '../functions/api/mp/[[path]].js';
import SCHEMA from '../functions/schema.sql?raw';

type Any = any;

const MIN = 60_000;
const HOUR = 60 * MIN;
const T0 = Date.UTC(2026, 11, 11, 2, 0, 0); // 上海 10:00
const ORIGIN = 'https://camp-empire.pages.dev';
const hex = (n: number) => [...crypto.getRandomValues(new Uint8Array(n))].map((x) => x.toString(16).padStart(2, '0')).join('');
const card = (name = 1) => ({ name, model: 'nomad', paint: 3 });

let db: ReturnType<typeof fakeD1>;
let now = T0;
const env = () => ({ MP_ENABLED: 'on', DB: db });

interface P {
  pid: string;
  secret: string;
  recovery?: string;
}

async function call(p: P | null, method: string, path: string, body?: unknown, extra: Record<string, string> = {}) {
  const headers: Record<string, string> = { Origin: ORIGIN, ...extra };
  if (p) headers.Authorization = `Mp ${p.pid}:${p.secret}`;
  const init: RequestInit = { method, headers };
  if (body !== undefined) init.body = typeof body === 'string' ? body : JSON.stringify(body);
  const res: Response = await handle({ request: new Request(`${ORIGIN}/api/mp/${path}`, init), env: env() }, { now, rand: () => 0.5 });
  return { status: res.status, body: (await res.json()) as Any };
}

async function player(name = 1, allowVisit = true): Promise<P> {
  const p: P = { pid: hex(16), secret: hex(32) };
  const r = await call(p, 'POST', 'hello', { card: card(name), allowVisit });
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  p.recovery = r.body.recovery;
  return p;
}

async function befriend(a: P, b: P) {
  const inv = await call(a, 'POST', 'invite', {});
  expect(inv.status).toBe(200);
  const acc = await call(b, 'POST', 'accept', { code: inv.body.code });
  expect(acc.status, JSON.stringify(acc.body)).toBe(200);
}

/**
 * 复现并发：把全局 db 换成一层包装，第一条让 match 返回 true 的查询执行完后停住，等测试 release() 再继续。
 * 停住期间测试可以让另一个请求整个跑完，模拟「一个请求读完数据、还没写入时，另一个请求改了数据」。
 */
function pauseAfter(match: (sql: string) => boolean) {
  const base = db;
  let used = false;
  let onReached: () => void = () => {};
  let release: () => void = () => {};
  const reached = new Promise<void>((r) => (onReached = () => r()));
  const gate = new Promise<void>((r) => (release = () => r()));
  const hold = async (sql: string) => {
    if (used || !match(sql)) return;
    used = true;
    onReached();
    await gate;
  };
  type Stmt = ReturnType<typeof base.prepare>;
  const wrap = (sql: string, s: Stmt): Stmt => ({
    bind: (...a: unknown[]) => wrap(sql, s.bind(...a) as Stmt),
    async first() {
      const r = await s.first();
      await hold(sql);
      return r;
    },
    async all() {
      const r = await s.all();
      await hold(sql);
      return r;
    },
    async run() {
      const r = await s.run();
      await hold(sql);
      return r;
    },
    exec: () => s.exec(),
  });
  db = {
    raw: base.raw,
    get queries() {
      return base.queries;
    },
    prepare: (sql: string) => wrap(sql, base.prepare(sql)),
    batch: (stmts: Parameters<typeof base.batch>[0]) => base.batch(stmts),
    all: base.all,
  };
  return { reached, release };
}

const state = (p: P) => call(p, 'GET', 'state');
const visit = (host: P, guest: P, treat = 'tea', vid = hex(16)) => call(host, 'POST', 'visit', { vid, friend: guest.pid, treat });

beforeEach(() => {
  db = fakeD1(SCHEMA);
  now = T0;
});

describe('多人在线 M1（#231）：开关与认证', () => {
  it('MP_ENABLED 没开、没绑定数据库：404，不碰数据库；入口文件转给同一处理函数', async () => {
    const req = () => new Request(`${ORIGIN}/api/mp/state`);
    expect((await handle({ request: req(), env: { DB: db } })).status).toBe(404);
    expect((await handle({ request: req(), env: { MP_ENABLED: 'on' } })).status).toBe(404);
    expect((await onRequest({ request: req(), env: {} })).status).toBe(404);
    expect(db.queries).toBe(0);
  });

  it('生产库还没建表：503，客户端据此不显示在线入口', async () => {
    db = fakeD1('');
    const r = await call({ pid: hex(16), secret: hex(32) }, 'POST', 'hello', { card: card() });
    expect(r.status).toBe(503);
  });

  it('注册给一次恢复码；之后要带对密钥，只存密钥哈希', async () => {
    const a = await player();
    expect(a.recovery).toMatch(/^[0-9A-HJKMNP-TV-Z]{12}$/);
    const row = db.all('SELECT * FROM mp_players')[0];
    expect(row.secret_hash).toBe(await sha256(a.secret));
    expect(JSON.stringify(db.all('SELECT * FROM mp_players'))).not.toContain(a.secret);
    expect(JSON.stringify(db.all('SELECT * FROM mp_players'))).not.toContain(a.recovery);
    expect((await call({ ...a, secret: hex(32) }, 'GET', 'state')).status).toBe(401);
    expect((await call({ pid: hex(16), secret: hex(32) }, 'GET', 'state')).status).toBe(401);
    expect((await call(null, 'GET', 'state')).status).toBe(401);
    const again = await call(a, 'POST', 'hello', {});
    expect(again.body.created).toBe(false);
    expect(again.body.recovery).toBeUndefined();
  });

  it('注册的回包丢了：同一身份重试能换发恢复码，旧码作废，不多建玩家；别人的密钥换不了', async () => {
    const a = await player(1);
    const again = await call(a, 'POST', 'hello', { card: card(1), allowVisit: false, newCode: true });
    expect(again.status).toBe(200);
    expect(again.body.created).toBe(false);
    expect(again.body.recovery).toMatch(/^[0-9A-HJKMNP-TV-Z]{12}$/);
    expect(db.all('SELECT COUNT(*) AS n FROM mp_players')[0].n).toBe(1);
    expect((await call({ pid: a.pid, secret: hex(32) }, 'POST', 'hello', { newCode: true })).status).toBe(401);
    expect((await call(a, 'POST', 'hello', { newCode: 'yes' })).status).toBe(400);
    expect((await call(null, 'POST', 'recover', { code: a.recovery, secret: hex(32) })).status).toBe(404);
    expect((await call(null, 'POST', 'recover', { code: again.body.recovery, secret: hex(32) })).body.pid).toBe(a.pid);
    expect((await call(await player(2), 'POST', 'hello', {})).body.recovery).toBe(undefined);
  });
  it('跨站 403；未知接口 404；多带字段、名片带文字都 400', async () => {
    const a = await player();
    expect((await call(a, 'GET', 'state', undefined, { Origin: 'https://evil.example' })).status).toBe(403);
    expect((await call(a, 'POST', 'nope', {})).status).toBe(404);
    expect((await call(a, 'POST', 'invite', { note: 'hi' })).status).toBe(400);
    const fresh = { pid: hex(16), secret: hex(32) };
    expect((await call(fresh, 'POST', 'hello', { card: { ...card(), title: '我的营地' } })).status).toBe(400);
    expect((await call(fresh, 'POST', 'hello', { card: { name: 'x', model: 'nomad', paint: 1 } })).status).toBe(400);
    expect((await call(fresh, 'POST', 'hello', {})).status).toBe(400);
  });

  it('不收统计 ID：请求体带 aid 一律 400，存储里也没有', async () => {
    const aid = '3f2a9c1e-8b7d-4e6f-9a1b-2c3d4e5f6a7b';
    const fresh = { pid: hex(16), secret: hex(32) };
    expect((await call(fresh, 'POST', 'hello', { card: card(), aid })).status).toBe(400);
    const a = await player();
    expect((await call(a, 'POST', 'hello', { aid })).status).toBe(400);
    expect((await call({ pid: aid, secret: hex(32) }, 'GET', 'state')).status).toBe(401);
    const dump = JSON.stringify(['mp_players', 'mp_rate', 'mp_invites'].map((t) => db.all(`SELECT * FROM ${t}`)));
    expect(dump).not.toContain(aid);
  });

  it('不存请求头（IP、UA）', async () => {
    const a = await player();
    await call(a, 'GET', 'state', undefined, { 'CF-Connecting-IP': '1.2.3.4', 'User-Agent': 'UA-XYZ' });
    const tables = db.all(`SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'mp_%'`).map((r) => r.name);
    const dump = JSON.stringify(tables.map((t) => db.all(`SELECT * FROM ${t}`)));
    expect(dump).not.toMatch(/1\.2\.3\.4|UA-XYZ/);
  });

  it('每分钟 60 个请求，第 61 个 429；下一分钟恢复，旧计数被清掉', async () => {
    const a = await player(); // 注册算 1 个
    for (let i = 0; i < RULES.ratePerMin - 1; i++) expect((await state(a)).status).toBe(200);
    expect((await state(a)).status).toBe(429);
    now += MIN;
    expect((await state(a)).status).toBe(200);
    expect(db.all('SELECT * FROM mp_rate')).toHaveLength(1);
  });

  it('恢复码找回：换新密钥，旧密钥失效，好友还在', async () => {
    const a = await player(1);
    const b = await player(2);
    await befriend(a, b);
    const secret = hex(32);
    const code = a.recovery!.slice(0, 4).toLowerCase() + '-' + a.recovery!.slice(4, 8) + ' ' + a.recovery!.slice(8);
    const r = await call(null, 'POST', 'recover', { code, secret });
    expect(r.status).toBe(200);
    expect(r.body.pid).toBe(a.pid);
    expect((await state(a)).status).toBe(401);
    const s = await state({ pid: a.pid, secret });
    expect(s.body.friends.map((f: Any) => f.pid)).toEqual([b.pid]);
    expect((await call(null, 'POST', 'recover', { code: 'ZZZZZZZZZZZZ', secret })).status).toBe(404);
  });
});

describe('邀请与好友', () => {
  it('邀请一次有效、72 小时过期、最多 3 条未用、可撤回', async () => {
    const a = await player(1);
    const b = await player(2);
    const c = await player(3);
    const i1 = await call(a, 'POST', 'invite', {});
    expect(i1.body.expires).toBe(now + 72 * HOUR);
    await call(a, 'POST', 'invite', {});
    const i3 = await call(a, 'POST', 'invite', {});
    expect((await call(a, 'POST', 'invite', {})).body.error).toBe('invite_limit');
    expect((await state(a)).body.invites).toHaveLength(3);
    // 撤回一条
    expect((await call(a, 'DELETE', 'invite', { code: i3.body.code })).status).toBe(200);
    expect((await call(c, 'POST', 'accept', { code: i3.body.code })).status).toBe(404);
    // 一次有效
    expect((await call(b, 'POST', 'accept', { code: i1.body.code })).body).toEqual({ friend: a.pid, already: false });
    expect((await call(c, 'POST', 'accept', { code: i1.body.code })).status).toBe(404);
    // 过期
    const i4 = await call(a, 'POST', 'invite', {});
    now += 72 * HOUR;
    expect((await call(c, 'POST', 'accept', { code: i4.body.code })).status).toBe(404);
    // 自己不能接受自己的
    const i5 = await call(a, 'POST', 'invite', {});
    expect((await call(a, 'POST', 'accept', { code: i5.body.code })).body.error).toBe('self');
    // 双向好友
    expect((await state(b)).body.friends).toEqual([{ pid: a.pid, card: card(1), allowVisit: true, since: T0 }]);
    expect((await state(a)).body.friends.map((f: Any) => f.pid)).toEqual([b.pid]);
  });

  it('每人最多 30 个好友', async () => {
    const a = await player(1);
    for (let i = 0; i < RULES.maxFriends; i++) await befriend(await player(i + 2), a);
    expect((await call(a, 'POST', 'invite', {})).body.error).toBe('friend_limit');
    const x = await player(99);
    const inv = await call(x, 'POST', 'invite', {});
    expect((await call(a, 'POST', 'accept', { code: inv.body.code })).body.error).toBe('friend_limit');
  });

  it('拉黑后删好友，也不能再加；举报只记一行', async () => {
    const a = await player(1);
    const b = await player(2);
    await befriend(a, b);
    expect((await call(a, 'POST', 'block', { target: b.pid })).status).toBe(200);
    expect((await state(b)).body.friends).toEqual([]);
    const inv = await call(b, 'POST', 'invite', {});
    expect((await call(a, 'POST', 'accept', { code: inv.body.code })).status).toBe(404);
    expect((await call(a, 'POST', 'report', { target: b.pid, reason: 'harass' })).status).toBe(200);
    expect((await call(a, 'POST', 'report', { target: b.pid, reason: '他骂人' })).status).toBe(400);
    expect(db.all('SELECT reporter, target, reason FROM mp_reports')).toEqual([{ reporter: a.pid, target: b.pid, reason: 'harass' }]);
  });
});

describe('来访：完整链路', () => {
  it('请来坐坐 → 来客离开 10 分钟后出发 → 30 分钟路程 → 停到点离开 → 双方各 1 张收据、来访号相同', async () => {
    const a = await player(1); // 营主甲
    const b = await player(2); // 来客乙
    await befriend(a, b);
    const vid = hex(16);
    const r = await visit(a, b, 'tea', vid);
    expect(r.body).toEqual({ vid, state: 'pending', repeated: false });
    // 乙最后一次在线是 T0（befriend 时），10 分钟内车不动
    now = T0 + 9 * MIN;
    expect((await state(a)).body.visits[0].state).toBe('pending');
    now = T0 + 20 * MIN;
    let v = (await state(a)).body.visits[0];
    expect(v).toMatchObject({ vid, role: 'host', friend: b.pid, card: card(2), state: 'travel', depart: T0 + 10 * MIN, arrive: T0 + 40 * MIN, slot: 'g3', treat: 'tea' });
    const stay = RULES.stayMin + Math.floor(0.5 * (RULES.stayMax - RULES.stayMin + 1));
    expect(v.until).toBe(T0 + 40 * MIN + stay);
    now = T0 + 41 * MIN;
    v = (await state(a)).body.visits[0];
    expect(v.state).toBe('parked');
    // 停够了：甲来拉取时结束，乙不在线也照样写两份收据
    now = v.until + 5 * MIN;
    const sa = await state(a);
    expect(sa.body.visits).toEqual([]);
    expect(sa.body.receipts).toHaveLength(1);
    const ra = sa.body.receipts[0];
    expect(ra).toMatchObject({ vid, role: 'host', treat: 'tea', reason: 'done', stayMin: Math.round(stay / MIN), end: v.until, arrive: T0 + 40 * MIN });
    expect(ra.postcard).toMatch(/^tea[12]$/);
    expect(POSTCARDS[ra.postcard]).toBeTruthy();
    const sb = await state(b);
    expect(sb.body.receipts).toHaveLength(1);
    expect(sb.body.receipts[0]).toMatchObject({ vid, role: 'guest', hostCard: card(1), treat: 'tea', postcard: ra.postcard });
    // since 之后没有新收据
    expect((await call(b, 'GET', `state?since=${sb.body.receipts[0].ts}`)).body.receipts).toEqual([]);
    expect(db.all('SELECT vid, pid FROM mp_receipts')).toHaveLength(2);
  });

  it('同一来访号重复提交：只算一次，收据仍是每人 1 张；别人用同一个号 409', async () => {
    const a = await player(1);
    const b = await player(2);
    const c = await player(3);
    await befriend(a, b);
    await befriend(c, b);
    const vid = hex(16);
    await visit(a, b, 'fire', vid);
    expect((await visit(a, b, 'fire', vid)).body).toEqual({ vid, state: 'pending', repeated: true });
    expect((await visit(c, b, 'fire', vid)).body.error).toBe('vid_taken');
    expect(db.all('SELECT * FROM mp_visits')).toHaveLength(1);
    now = T0 + 10 * HOUR;
    await state(a);
    await state(a);
    await state(b);
    expect((await visit(a, b, 'fire', vid)).body.repeated).toBe(true);
    expect(db.all('SELECT * FROM mp_receipts')).toHaveLength(2);
  });

  it('两位好友抢同一个好友位：只有一位成功，另一位看到「有人了」；来客的车同时只去一处', async () => {
    const a = await player(1);
    const b = await player(2);
    const c = await player(3);
    const d = await player(4);
    await befriend(a, b);
    await befriend(a, c);
    await befriend(d, b);
    await befriend(d, c);
    const [r1, r2] = await Promise.all([visit(a, b), visit(a, c)]);
    expect([r1.status, r2.status].sort()).toEqual([200, 409]);
    expect([r1.body.error, r2.body.error]).toContain('slot_busy');
    // #216：两个请求谁先写进库不固定（main eb2f130 之后的 PR CI 上 c 抢到了，b 没出门，d 请 b 就成功了）。
    // 「来客的车同时只去一处」要对抢到的那位来客验：d 请他时应当看到「他的车正在别处」
    const won = r1.status === 200 ? b : c;
    expect((await visit(d, won)).body.error).toBe('guest_busy');
    expect(db.all(`SELECT * FROM mp_visits WHERE state = 'pending'`)).toHaveLength(1);
  });

  it('来客没开「允许我的车去好友营地」、不是好友：都请不来', async () => {
    const a = await player(1);
    const b = await player(2, false);
    const c = await player(3);
    await befriend(a, b);
    expect((await visit(a, b)).body.error).toBe('not_allowed');
    expect((await visit(a, c)).body.error).toBe('not_friends');
    expect((await call(a, 'POST', 'visit', { vid: hex(16), friend: b.pid, treat: 'cake' })).status).toBe(400);
  });

  it('同一对好友每天最多 2 次；上海日界后重新计', async () => {
    const a = await player(1);
    const b = await player(2);
    await befriend(a, b);
    expect((await visit(a, b)).status).toBe(200);
    now = T0 + 50 * MIN; // 乙回来：第一次结束
    await state(b);
    expect((await visit(b, a)).status).toBe(200);
    now = T0 + 100 * MIN; // 甲回来：第二次结束
    await state(a);
    expect((await visit(a, b)).body.error).toBe('pair_limit');
    now = Date.UTC(2026, 11, 11, 16, 0, 0); // 上海次日 0 点
    expect((await visit(a, b)).status).toBe(200);
  });

  it('乙在来访途中打开游戏：车当场回家，收据按实际停留时长', async () => {
    const a = await player(1);
    const b = await player(2);
    await befriend(a, b);
    await visit(a, b, 'chairs');
    now = T0 + 40 * MIN + 90 * MIN; // 已停 90 分钟
    const sb = await call(b, 'POST', 'hello', {});
    expect(sb.status).toBe(200);
    const s = await state(b);
    expect(s.body.visits).toEqual([]);
    expect(s.body.receipts[0]).toMatchObject({ role: 'guest', reason: 'guest_back', stayMin: 90, treat: 'chairs' });
    expect(s.body.receipts[0].postcard).toMatch(/^chairs[12]$/);
    expect((await state(a)).body.receipts[0]).toMatchObject({ role: 'host', reason: 'guest_back', stayMin: 90 });
  });

  it('乙在路上就回来：停了 0 分钟，照样两份收据；乙一直在线时车不出发', async () => {
    const a = await player(1);
    const b = await player(2);
    await befriend(a, b);
    await visit(a, b);
    for (let t = 5; t <= 60; t += 5) {
      now = T0 + t * MIN;
      await state(b); // 每 5 分钟拉一次：一直在线
    }
    expect((await state(a)).body.visits[0].state).toBe('pending');
    now += 15 * MIN; // 乙离开 15 分钟：出发 5 分钟了，还在路上
    expect((await state(a)).body.visits[0].state).toBe('travel');
    const s = await state(b);
    expect(s.body.receipts[0]).toMatchObject({ reason: 'guest_back', stayMin: 0, arrive: null });
    expect(s.body.receipts[0].postcard).toMatch(/^short[12]$/);
  });

  it('删好友：没开始的取消（无收据），已停着的当场离开并写收据', async () => {
    const a = await player(1);
    const b = await player(2);
    const c = await player(3);
    await befriend(a, b);
    await befriend(c, a);
    await visit(a, b); // 停到 a 家
    now = T0 + 2 * HOUR;
    await state(a);
    await call(a, 'POST', 'unfriend', { friend: b.pid });
    expect((await state(b)).body.receipts[0]).toMatchObject({ reason: 'unfriend', stayMin: 80 });
    // c 请 a，a 在线所以没出发，这时 c 删好友
    await visit(c, a);
    await call(c, 'POST', 'unfriend', { friend: a.pid });
    expect(db.all(`SELECT state, reason FROM mp_visits WHERE host = ?`, c.pid)).toEqual([{ state: 'cancelled', reason: 'unfriend' }]);
    expect(db.all('SELECT * FROM mp_receipts WHERE pid = ?', c.pid)).toEqual([]);
  });

  it('拉黑、关掉「允许我的车去好友营地」同样结束来访', async () => {
    const a = await player(1);
    const b = await player(2);
    await befriend(a, b);
    await visit(a, b);
    now = T0 + 3 * HOUR;
    await state(a);
    await call(b, 'POST', 'block', { target: a.pid });
    expect((await state(a)).body.receipts[0]).toMatchObject({ reason: 'block' });

    const c = await player(3);
    const d = await player(4);
    await befriend(c, d);
    await visit(c, d);
    await call(d, 'POST', 'hello', { allowVisit: false });
    expect(db.all(`SELECT state, reason FROM mp_visits WHERE host = ?`, c.pid)).toEqual([{ state: 'cancelled', reason: 'not_allowed' }]);
    expect((await state(d)).body.me.allowVisit).toBe(false);
  });

  it('来客 24 小时一直在线没离开：来访自动取消，不计当天次数', async () => {
    const a = await player(1);
    const b = await player(2);
    await befriend(a, b);
    await visit(a, b);
    for (let t = 0; t <= 24 * 60; t += 5) {
      now = T0 + t * MIN;
      await call(b, 'POST', 'hello', {});
    }
    now = T0 + 24 * HOUR + 6 * MIN;
    await state(a);
    expect(db.all('SELECT state, reason FROM mp_visits')).toEqual([{ state: 'cancelled', reason: 'expired' }]);
  });

  it('删除我的在线数据：对方照常收到收据，我的记录全部删掉', async () => {
    const a = await player(1);
    const b = await player(2);
    await befriend(a, b);
    await visit(a, b);
    now = T0 + 2 * HOUR;
    expect((await call(b, 'DELETE', 'me')).status).toBe(200);
    expect((await state(a)).body.receipts[0]).toMatchObject({ reason: 'gone' });
    expect((await state(a)).body.friends).toEqual([]);
    for (const t of ['mp_players', 'mp_friends', 'mp_visits', 'mp_receipts', 'mp_rate', 'mp_invites'])
      expect(JSON.stringify(db.all(`SELECT * FROM ${t}`)), t).not.toContain(b.pid);
    expect((await state(b)).status).toBe(401);
  });
});

describe('并发与边界（PR #232 Codex 审核意见）', () => {
  it('请来坐坐读完开关后、插入前，来客关掉开关或删好友：插入语句里再判一次，不会插进去', async () => {
    const a = await player(1);
    const b = await player(2);
    const c = await player(3);
    await befriend(a, b);
    await befriend(a, c);
    // 甲的请求读完乙的开关后停住，乙这时关掉开关
    let gate = pauseAfter((sql) => sql.includes('SELECT card, allow_visit FROM mp_players'));
    let p = visit(a, b);
    await gate.reached;
    expect((await call(b, 'POST', 'hello', { allowVisit: false })).status).toBe(200);
    gate.release();
    let r = await p;
    expect(r.status).toBe(409);
    expect(r.body.error).toBe('not_allowed');
    // 甲的请求读完丙的开关后停住，丙这时删了甲
    gate = pauseAfter((sql) => sql.includes('SELECT card, allow_visit FROM mp_players'));
    p = visit(a, c);
    await gate.reached;
    expect((await call(c, 'POST', 'unfriend', { friend: a.pid })).status).toBe(200);
    gate.release();
    r = await p;
    expect(r.status).toBe(403);
    expect(r.body.error).toBe('not_friends');
    expect(db.all(`SELECT * FROM mp_visits WHERE state IN ('pending', 'travel', 'parked')`)).toEqual([]);
  });

  it('邀请人已有 29 个好友、两条邀请被并发接受：只成一个，不超过 30；被拒的那条邀请仍可用', async () => {
    const x = await player(1);
    for (let i = 0; i < RULES.maxFriends - 1; i++) await befriend(await player(i + 2), x);
    const i1 = await call(x, 'POST', 'invite', {});
    const i2 = await call(x, 'POST', 'invite', {});
    const y = await player(90);
    const z = await player(91);
    // 乙的接受读完双方好友数（29、0）后停住，丙这时接受另一条邀请
    let k = 0;
    const gate = pauseAfter((sql) => sql.includes('COUNT(*) AS n FROM mp_friends') && ++k === 2);
    const p = call(y, 'POST', 'accept', { code: i1.body.code });
    await gate.reached;
    expect((await call(z, 'POST', 'accept', { code: i2.body.code })).status).toBe(200);
    gate.release();
    const r = await p;
    expect(r.status).toBe(409);
    expect(r.body.error).toBe('friend_limit');
    expect(db.all('SELECT COUNT(*) AS n FROM mp_friends WHERE a = ? OR b = ?', x.pid, x.pid)[0].n).toBe(RULES.maxFriends);
    expect(db.all('SELECT used_by FROM mp_invites WHERE code = ?', i1.body.code)).toEqual([{ used_by: null }]);
  });

  it('同一个人在两个页面同时接受同一条邀请：两边都成功，好友只有一对', async () => {
    for (const already of [false, true]) {
      const x = await player(1), y = await player(2);
      if (already) await befriend(x, y);
      const code = (await call(x, 'POST', 'invite', {})).body.code;
      const gate = pauseAfter((sql) => sql.includes('SELECT 1 AS ok FROM mp_friends'));
      const p = call(y, 'POST', 'accept', { code });
      await gate.reached;
      expect((await call(y, 'POST', 'accept', { code })).status).toBe(200);
      gate.release();
      const r = await p;
      expect(r.status, JSON.stringify(r.body)).toBe(200);
      expect(r.body).toEqual({ friend: x.pid, already: true });
      expect(db.all('SELECT COUNT(*) AS n FROM mp_friends WHERE a = ? OR b = ?', y.pid, y.pid)[0].n).toBe(1);
    }
  });

  it('来客一直在线到 23:55、下一次拉取已过本该出发的时间：按截止时间先到算取消，不出发', async () => {
    const a = await player(1);
    const b = await player(2);
    await befriend(a, b);
    await visit(a, b);
    for (let t = 0; t <= 24 * 60 - 5; t += 5) {
      now = T0 + t * MIN;
      await call(b, 'POST', 'hello', {});
    }
    now = T0 + 25 * HOUR; // 本该 24:05 出发，晚于 24 小时截止
    expect((await state(a)).body.visits).toEqual([]);
    expect(db.all('SELECT state, reason FROM mp_visits')).toEqual([{ state: 'cancelled', reason: 'expired' }]);
    expect(db.all('SELECT * FROM mp_receipts')).toEqual([]);

    // 对照：来客 23:45 离开，23:55 出发，在截止前，隔很久才拉取也照常出发
    const T1 = T0 + 2 * 24 * HOUR;
    now = T1;
    const c = await player(3);
    const d = await player(4);
    await befriend(c, d);
    await visit(c, d);
    for (let t = 0; t <= 23 * 60 + 45; t += 5) {
      now = T1 + t * MIN;
      await call(d, 'POST', 'hello', {});
    }
    now = T1 + 25 * HOUR;
    const v = (await state(c)).body.visits[0];
    expect(v).toMatchObject({ state: 'parked', depart: T1 + 23 * HOUR + 55 * MIN });
  });

  it('来客拉取时读到「路上」、营主同时把它改成「停着」：来客这边重读后照样叫回车，收据每人一张', async () => {
    const a = await player(1);
    const b = await player(2);
    await befriend(a, b);
    const vid = hex(16);
    await visit(a, b, 'tea', vid);
    now = T0 + 20 * MIN;
    expect((await state(a)).body.visits[0].state).toBe('travel');
    now = T0 + 41 * MIN; // 已到达 1 分钟，库里还记着 travel
    // 乙的拉取读完进行中的来访（travel）后停住，甲这时拉取，把它改成 parked
    const gate = pauseAfter((sql) => sql.includes('v.host = ?1 OR v.guest = ?1'));
    const p = state(b);
    await gate.reached;
    expect((await state(a)).body.visits[0].state).toBe('parked');
    gate.release();
    const sb = await p;
    expect(sb.status).toBe(200);
    expect(sb.body.visits).toEqual([]);
    expect(sb.body.receipts).toHaveLength(1);
    expect(sb.body.receipts[0]).toMatchObject({ vid, role: 'guest', reason: 'guest_back', stayMin: 1 });
    expect(db.all('SELECT state, reason FROM mp_visits')).toEqual([{ state: 'done', reason: 'guest_back' }]);
    expect((await state(a)).body.receipts).toHaveLength(1);
    expect(db.all('SELECT vid, pid FROM mp_receipts')).toHaveLength(2);
  });
});

describe('明信片', () => {
  it('12 句；按款待、停留长短挑，同一来访号结果固定', () => {
    expect(Object.keys(POSTCARDS)).toHaveLength(12);
    const vid = 'a'.repeat(32);
    expect(pickPostcard(vid, 'tea', 3 * HOUR)).toMatch(/^tea[12]$/);
    expect(pickPostcard(vid, 'fire', 3 * HOUR)).toMatch(/^fire[12]$/);
    expect(pickPostcard(vid, 'none', 3 * HOUR)).toMatch(/^none[12]$/);
    expect(pickPostcard(vid, 'none', 5 * HOUR)).toMatch(/^long[12]$/);
    expect(pickPostcard(vid, 'tea', 30 * MIN)).toMatch(/^short[12]$/);
    expect(pickPostcard(vid, 'tea', 3 * HOUR)).toBe(pickPostcard(vid, 'tea', 3 * HOUR));
  });
});

describe('好友内测：邀请、许可、收据的边界', () => {
  it('预览核对服务器名片，不用掉邀请，不返回玩家 ID；仅原接受者能在好友关系存在时重试', async () => {
    const a = await player(17, false), b = await player(8), c = await player(3);
    const { code } = (await call(a, 'POST', 'invite', {})).body;
    const preview = (p: P) => call(p, 'POST', 'preview', { code });
    expect((await preview(a)).body.error).toBe('self');
    expect((await preview(b)).body).toEqual({ card: card(17) });
    expect((await state(a)).body.invites).toHaveLength(1);
    expect((await state(b)).body.friends).toEqual([]);
    expect((await call(b, 'POST', 'accept', { code })).body.already).toBe(false);
    await call(a, 'POST', 'invite', {}); // 邀请别人不影响上一个接受者补收回包
    expect((await call(b, 'POST', 'accept', { code })).body).toEqual({ friend: a.pid, already: true });
    expect((await preview(c)).body.error).toBe('invite_gone');
    expect((await state(b)).body.friends[0].allowVisit).toBe(false);
    await call(a, 'POST', 'hello', { allowVisit: true });
    expect((await state(b)).body.friends[0].allowVisit).toBe(true);
    await call(a, 'POST', 'unfriend', { friend: b.pid });
    expect((await call(b, 'POST', 'accept', { code })).status).toBe(404);
    expect((await preview(b)).status).toBe(404);
  });
  it('撤回、过期或被拉黑后不能再预览，额外字段和无身份请求也不接收', async () => {
    const a = await player(), b = await player();
    const issue = async () => (await call(a, 'POST', 'invite', {})).body.code;
    const preview = (code: string) => call(b, 'POST', 'preview', { code });
    const code = await issue();
    expect((await call(null, 'POST', 'preview', { code })).status).toBe(401);
    expect((await call(b, 'POST', 'preview', { code, aid: 'x' })).status).toBe(400);
    await call(a, 'DELETE', 'invite', { code });
    expect((await preview(code)).body.error).toBe('invite_gone');
    const old = await issue();
    now += 72 * HOUR;
    expect((await preview(old)).body.error).toBe('invite_gone');
    await befriend(a, b);
    const fresh = await issue();
    await call(a, 'POST', 'block', { target: b.pid });
    expect((await preview(fresh)).body.error).toBe('invite_gone');
  });
  it('互相请车各停一次，双方看到相同来访号、相反角色，离线前关闭许可不再出发', async () => {
    const a = await player(1), b = await player(2);
    await befriend(a, b);
    const first = await visit(a, b, 'tea');
    now += 5 * HOUR;
    await state(a);
    const second = await visit(b, a, 'fire');
    now += 5 * HOUR;
    for (const [player, firstRole, secondRole] of [[a, 'host', 'guest'], [b, 'guest', 'host']] as const) {
      const receipts = (await state(player)).body.receipts;
      expect(receipts).toMatchObject([
        { vid: first.body.vid, role: firstRole, stayMin: 240, treat: 'tea' },
        { vid: second.body.vid, role: secondRole, stayMin: 240, treat: 'fire' },
      ]);
    }
    now += 24 * HOUR;
    await state(a);
    expect((await visit(b, a)).status).toBe(200);
    await call(a, 'POST', 'hello', { allowVisit: false });
    now += HOUR;
    expect((await state(b)).body.visits).toHaveLength(0);
    expect((await state(a)).body.receipts).toHaveLength(2);
  });
  it('并发生成也只保留 3 条有效邀请', async () => {
    const a = await player();
    await call(a, 'POST', 'invite', {}); await call(a, 'POST', 'invite', {});
    const gate = pauseAfter(sql => sql.includes('DELETE FROM mp_invites'));
    const delayed = call(a, 'POST', 'invite', {});
    await gate.reached;
    expect((await call(a, 'POST', 'invite', {})).status).toBe(200);
    gate.release();
    expect((await delayed).body.error).toBe('invite_limit');
    expect((await state(a)).body.invites).toHaveLength(3);
  });
  it('换设备首次同步有 51 张历史收据时，拿到最新 50 张，按时间升序交给客户端', async () => {
    const a = await player();
    for (let i = 1; i <= 51; i++) {
      await db.prepare('INSERT INTO mp_receipts VALUES (?,?,?,?,?)').bind(hex(16), a.pid, 'guest', '{}', T0 + i).run();
    }
    const r = (await state(a)).body.receipts;
    expect(r).toHaveLength(50);
    expect([r[0].ts, r[49].ts]).toEqual([T0 + 2, T0 + 51]);
  });
});
