// 多人在线 M1：异步互访的服务端逻辑（#231 规格，讨论 #229）。只被 functions/api/mp/[[path]].js 引用，本文件不导出 onRequest，不成为路由。
// 存储：D1 绑定 DB 里的 mp_* 表（functions/schema.sql）。不跑定时任务：谁来拉取 state，就按服务端时间推进和谁有关的来访。
// 隐私：只存玩家 ID、密钥与恢复码的哈希、程序生成的营地名片、好友 / 拉黑关系、来访与收据、举报；不读、不存 IP、UA 等请求头，
// 不收统计 ID（ce.analytics.aid）——请求体逐个接口白名单校验，多带任何字段都 400。测试：tests/mp-api.test.ts。
import { shanghaiDay } from '../api/ev.js';

const MIN = 60_000;
const HOUR = 60 * MIN;

/** 规格里的数值（#231 正文第一、二节；括注「提案」的是规格没写、本实现补的） */
export const RULES = {
  inviteTtl: 72 * HOUR, // 邀请链接 72 小时后过期
  maxInvites: 3, // 最多 3 条未用的邀请
  maxFriends: 30, // 每人最多 30 个好友
  pairPerDay: 2, // 同一对好友每天（上海日）最多 2 次来访
  ratePerMin: 60, // 每个玩家 ID 每分钟最多 60 个请求
  awayBeforeDepart: 10 * MIN, // 来客离开游戏至少 10 分钟后才出发
  travel: 30 * MIN, // 路程 30 分钟
  stayMin: 2 * HOUR, // 停 2～6 小时，服务端随机
  stayMax: 6 * HOUR,
  pendingTtl: 24 * HOUR, // 提案：来客 24 小时内一直没离开游戏，这次来访自动取消（不罚、不计次）
  maxBody: 1024, // 提案：请求体上限
};

export const TREATS = ['tea', 'chairs', 'fire', 'none'];
export const SLOTS = ['g3']; // 第八节第 1 问：好友位用现有的 g3（#231 评论）
export const REPORT_REASONS = ['harass', 'cheat', 'other'];
const ACTIVE = ['pending', 'travel', 'parked'];

/** 明信片：12 句程序文案，按来访经过挑（玩家不能写字）。客户端按 id 显示同一句。 */
export const POSTCARDS = {
  tea1: '茶还温着，我多坐了一会儿。',
  tea2: '你留的那壶茶，我喝到见底了。',
  chairs1: '侧帐下的椅子刚好对着山。',
  chairs2: '椅子摆好了，我在下面打了个盹。',
  fire1: '火塘一直没灭，晚上很暖。',
  fire2: '借你的火塘烤了个馒头。',
  none1: '你的营地很安静，我很喜欢。',
  none2: '在你这儿停了一阵，看了会儿云。',
  short1: '路上有点事，先回了，下次多待会儿。',
  short2: '只停了一小会儿，营地我记住了。',
  long1: '一不留神待了大半天。',
  long2: '在你这儿看完了一整轮日头。',
};

/** 挑明信片：停得太短（含半路折回）→ short；准备了款待 → 对应款待；什么都没准备 → 停得久 long，否则 none。同一来访号结果固定。 */
export function pickPostcard(vid, treat, stayMs) {
  let pool;
  if (stayMs < HOUR) pool = 'short';
  else if (treat !== 'none') pool = treat;
  else pool = stayMs >= 5 * HOUR ? 'long' : 'none';
  return pool + ((fnv(vid) & 1) + 1);
}

function fnv(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return h;
}

/* ---------- 格式 ---------- */

const PID = /^[0-9a-f]{32}$/; // 与统计 ID（带连字符的 UUID v4）格式不同，混不进来
const SECRET = /^[0-9a-f]{64}$/;
const VID = /^[0-9a-f]{32}$/;
const CODE32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // Crockford base32：没有 I L O U
const INVITE = /^[0-9A-HJKMNP-TV-Z]{10}$/;
const RECOVERY = /^[0-9A-HJKMNP-TV-Z]{12}$/;
const MODEL = /^[a-z0-9_-]{1,24}$/;

/** 营地名片：只收程序生成的编号，不收任何文字 */
export function parseCard(c) {
  if (!c || typeof c !== 'object' || Array.isArray(c)) return null;
  if (!sameKeys(c, ['name', 'model', 'paint'])) return null;
  if (!Number.isInteger(c.name) || c.name < 0 || c.name > 9999) return null;
  if (typeof c.model !== 'string' || !MODEL.test(c.model)) return null;
  if (!Number.isInteger(c.paint) || c.paint < 0 || c.paint > 255) return null;
  return { name: c.name, model: c.model, paint: c.paint };
}

function sameKeys(o, allowed, required = allowed) {
  const keys = Object.keys(o);
  return keys.every((k) => allowed.includes(k)) && required.every((k) => keys.includes(k));
}

export function normalizeCode(s) {
  if (typeof s !== 'string') return '';
  return s.toUpperCase().replace(/[\s-]/g, '');
}

function randomCode(n) {
  const b = crypto.getRandomValues(new Uint8Array(n));
  let s = '';
  for (const x of b) s += CODE32[x & 31];
  return s;
}

export async function sha256(s) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

/* ---------- 响应 ---------- */

class HttpError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
    this.code = code;
  }
}
const fail = (status, code) => {
  throw new HttpError(status, code);
};
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });

/* ---------- 入口 ---------- */

/** 路由：/api/mp/<name>。opts.now / opts.rand 只给测试注入。 */
export async function handle({ request, env }, opts = {}) {
  // 开关：仓库变量 MP_ENABLED 经发布写进 Pages 环境变量；没开或没绑定数据库时，像没有这个接口一样 404
  if (env.MP_ENABLED !== 'on' || !env.DB) return json(404, { error: 'off' });
  const now = opts.now ?? Date.now();
  const rand = opts.rand ?? Math.random;
  try {
    if (!sameOrigin(request)) fail(403, 'origin');
    const name = new URL(request.url).pathname.replace(/^.*\/api\/mp\/?/, '').replace(/\/$/, '');
    const route = ROUTES[`${request.method} ${name}`];
    if (!route) fail(404, 'no_route');
    const body = request.method === 'GET' || request.method === 'HEAD' ? null : await readBody(request);
    const ctx = { db: env.DB, now, rand, body, url: new URL(request.url) };
    if (route.auth !== false) {
      ctx.me = await auth(ctx, request, route.register);
      await rateLimit(ctx);
    }
    return json(200, await route.run(ctx));
  } catch (e) {
    if (e instanceof HttpError) return json(e.status, { error: e.code });
    // 生产库还没建 mp_* 表、D1 临时故障等：客户端看到 503 就不显示在线入口，安静地稍后再试
    return json(503, { error: 'unavailable' });
  }
}

function sameOrigin(request) {
  const origin = request.headers.get('Origin');
  if (!origin) return true;
  try {
    return new URL(origin).host === new URL(request.url).host;
  } catch {
    return false;
  }
}

async function readBody(request) {
  const text = await request.text();
  if (text.length === 0) return {};
  if (text.length > RULES.maxBody) fail(413, 'too_large');
  let o;
  try {
    o = JSON.parse(text);
  } catch {
    fail(400, 'bad_json');
  }
  if (!o || typeof o !== 'object' || Array.isArray(o)) fail(400, 'bad_json');
  return o;
}

/** 认证头：Authorization: Mp <玩家 ID>:<密钥>。服务端只存密钥的 SHA-256。 */
async function auth(ctx, request, register) {
  const m = /^Mp ([0-9a-f]+):([0-9a-f]+)$/.exec(request.headers.get('Authorization') ?? '');
  if (!m || !PID.test(m[1]) || !SECRET.test(m[2])) fail(401, 'auth');
  const [, pid, secret] = m;
  const hash = await sha256(secret);
  const row = await ctx.db.prepare('SELECT pid, secret_hash, card, allow_visit, last_seen FROM mp_players WHERE pid = ?1').bind(pid).first();
  if (!row) {
    if (register) return { pid, hash, fresh: true };
    fail(401, 'auth');
  }
  if (row.secret_hash !== hash) fail(401, 'auth');
  return { pid, hash, fresh: false, card: JSON.parse(row.card), allowVisit: !!row.allow_visit, lastSeen: row.last_seen };
}

async function rateLimit(ctx) {
  const minute = Math.floor(ctx.now / MIN);
  const r = await ctx.db
    .prepare('INSERT INTO mp_rate (pid, minute, n) VALUES (?1, ?2, 1) ON CONFLICT (pid, minute) DO UPDATE SET n = n + 1 RETURNING n')
    .bind(ctx.me.pid, minute)
    .first();
  // 每分钟的第一个请求顺手删掉自己的旧计数，表不会长大
  if (r.n === 1) await ctx.db.prepare('DELETE FROM mp_rate WHERE pid = ?1 AND minute < ?2').bind(ctx.me.pid, minute).run();
  if (r.n > RULES.ratePerMin) fail(429, 'rate');
}

function need(ok, code = 'bad_request') {
  if (!ok) fail(400, code);
}
function onlyKeys(body, allowed, required = allowed) {
  need(sameKeys(body, allowed, required));
}
function pidArg(body, key) {
  need(typeof body[key] === 'string' && PID.test(body[key]));
  return body[key];
}

/* ---------- 推进来访（懒计算） ---------- */

/**
 * 按服务端时间推进和 pid 有关的进行中来访：待开始 → 路上 → 停着 → 已结束。
 * self = true 表示 pid 本人此刻在线：他作为来客、车在路上或停在别人营地的来访，当场「刚回来」（车主和受托的车不同时用车）。
 * 每一步都是带旧状态条件的 UPDATE，并发推进时只有一方生效；收据跟着生效的那一方写，(vid, pid) 唯一，重试不重复。
 */
async function advance(db, pid, now, self) {
  const { results } = await db
    .prepare(
      `SELECT v.*, p.last_seen AS guest_seen FROM mp_visits v LEFT JOIN mp_players p ON p.pid = v.guest
       WHERE (v.host = ?1 OR v.guest = ?1) AND v.state IN ('pending', 'travel', 'parked')`,
    )
    .bind(pid)
    .all();
  for (const v of results) await step(db, v, now, self && v.guest === pid);
}

/**
 * 推进一条来访。带旧状态条件的写入可能因为对方同时推进而落空（例如来客拉取时读到 travel，营主那边刚把它改成 parked）：
 * 这时重新读一遍，按新状态再推进一次（来客回来照样当场叫回车、写收据），直到写入生效、来访已结束或无事可做。
 */
async function step(db, v, now, guestBack) {
  for (let i = 0; i < 4; i++) {
    if (await stepOnce(db, v, now, guestBack)) return;
    const cur = await db
      .prepare(`SELECT v.*, p.last_seen AS guest_seen FROM mp_visits v LEFT JOIN mp_players p ON p.pid = v.guest WHERE v.vid = ?1`)
      .bind(v.vid)
      .first();
    if (!cur || !ACTIVE.includes(cur.state)) return; // 对方已经把它结束了（收据由生效的那一方写）
    v = cur;
  }
}

/** 推进一步；返回 false 表示写入因并发落空（0 行），需要重读重试 */
async function stepOnce(db, v, now, guestBack) {
  let { state, depart, arrive } = v;
  if (state === 'pending') {
    const seen = v.guest_seen ?? v.created;
    const departAt = Math.max(v.created, seen + RULES.awayBeforeDepart);
    // 24 小时没出发就取消：按「本该出发的时间」和截止时间比，谁先到算谁，不看拉取得勤不勤
    const deadline = v.created + RULES.pendingTtl;
    if (now >= deadline && departAt > deadline) return changed(await finish(db, v, 'pending', now, 'expired', false));
    if (now < departAt) return true;
    depart = departAt;
    arrive = depart + RULES.travel;
    state = 'travel';
  }
  if (state === 'travel' && now >= arrive) state = 'parked';
  const planned = arrive + v.stay;
  if (state === 'parked' && now >= planned) return changed(await finish(db, v, v.state, planned, 'done', true, depart, arrive));
  if (guestBack) return changed(await finish(db, v, v.state, now, 'guest_back', true, depart, arrive));
  if (state !== v.state) {
    const r = await db.prepare('UPDATE mp_visits SET state = ?1, depart = ?2, arrive = ?3 WHERE vid = ?4 AND state = ?5').bind(state, depart, arrive, v.vid, v.state).run();
    return r.meta.changes > 0;
  }
  return true;
}

/** finish 的批量结果：第一条是带旧状态条件的 UPDATE */
const changed = (results) => results[0].meta.changes > 0;

/** 结束一次来访。receipts = false 时是没开始就取消（不写收据）。 */
function finish(db, v, fromState, end, reason, receipts, depart = v.depart, arrive = v.arrive) {
  const started = receipts && depart != null;
  const stayMs = started && arrive != null ? Math.max(0, end - arrive) : 0;
  const state = started ? 'done' : 'cancelled';
  const postcard = started ? pickPostcard(v.vid, v.treat, stayMs) : null;
  const stmts = [
    db
      .prepare('UPDATE mp_visits SET state = ?1, depart = ?2, arrive = ?3, ended = ?4, reason = ?5, postcard = ?6 WHERE vid = ?7 AND state = ?8')
      .bind(state, depart ?? null, arrive ?? null, end, reason, postcard, v.vid, fromState),
  ];
  if (started) {
    for (const [pid, role] of [
      [v.host, 'host'],
      [v.guest, 'guest'],
    ]) {
      const body = JSON.stringify({
        vid: v.vid,
        role,
        // 收据里不放对方的玩家 ID，只放名片快照：对方「删除我的在线数据」后，这份收据里就没有能对上他的东西
        guestCard: JSON.parse(v.card),
        hostCard: JSON.parse(v.host_card),
        slot: v.slot,
        treat: v.treat,
        arrive: arrive != null && arrive <= end ? arrive : null,
        end,
        stayMin: Math.round(stayMs / MIN),
        reason,
        postcard,
      });
      // 只有这次结束真的生效（状态、结束时间、原因都对得上）才写；(vid, pid) 唯一，重复写被忽略
      stmts.push(
        db
          .prepare(
            `INSERT OR IGNORE INTO mp_receipts (vid, pid, role, body, ts)
             SELECT ?1, ?2, ?3, ?4, ?5 WHERE EXISTS (SELECT 1 FROM mp_visits WHERE vid = ?1 AND state = 'done' AND ended = ?5 AND reason = ?6)`,
          )
          .bind(v.vid, pid, role, body, end, reason),
      );
    }
  }
  return db.batch(stmts);
}

/** 结束两人之间所有进行中的来访（删好友、拉黑、关开关、删除数据时）：没开始的取消，已出发的当场结束并照常写收据 */
async function endBetween(db, a, b, now, reason) {
  const { results } = await db
    .prepare(
      `SELECT v.*, p.last_seen AS guest_seen FROM mp_visits v LEFT JOIN mp_players p ON p.pid = v.guest
       WHERE ((v.host = ?1 AND v.guest = ?2) OR (v.host = ?2 AND v.guest = ?1)) AND v.state IN ('pending', 'travel', 'parked')`,
    )
    .bind(a, b)
    .all();
  await endList(db, results, now, reason);
}

async function endList(db, list, now, reason) {
  for (const v of list) {
    await step(db, v, now, false); // 先按时间推进（可能其实已经到点结束）
    const cur = await db.prepare('SELECT * FROM mp_visits WHERE vid = ?1').bind(v.vid).first();
    if (!cur || !ACTIVE.includes(cur.state)) continue;
    await finish(db, { ...cur, guest_seen: v.guest_seen }, cur.state, now, reason, cur.state !== 'pending');
  }
}

/* ---------- 接口 ---------- */

async function friendsOf(db, pid) {
  const { results } = await db
    .prepare(
      `SELECT p.pid, p.card, p.allow_visit, f.since FROM mp_friends f JOIN mp_players p ON p.pid = CASE WHEN f.a = ?1 THEN f.b ELSE f.a END
       WHERE f.a = ?1 OR f.b = ?1 ORDER BY f.since`,
    )
    .bind(pid)
    .all();
  return results.map((r) => ({ pid: r.pid, card: JSON.parse(r.card), allowVisit: !!r.allow_visit, since: r.since }));
}

async function areFriends(db, x, y) {
  const [a, b] = x < y ? [x, y] : [y, x];
  return !!(await db.prepare('SELECT 1 AS ok FROM mp_friends WHERE a = ?1 AND b = ?2').bind(a, b).first());
}

async function friendCount(db, pid) {
  return (await db.prepare('SELECT COUNT(*) AS n FROM mp_friends WHERE a = ?1 OR b = ?1').bind(pid).first()).n;
}

// 链接中的名片可以过时。预览与接受使用同一校验；预览只返回程序生成的名片。
async function readInvite(db, body, pid, now) {
  onlyKeys(body, ['code']);
  const code = normalizeCode(body.code);
  need(INVITE.test(code));
  const inv = await db.prepare(
    `SELECT i.from_pid, i.used_by, p.card FROM mp_invites i JOIN mp_players p ON p.pid = i.from_pid
     WHERE i.code = ?1 AND i.expires > ?2 AND (i.used_by IS NULL OR i.used_by = ?3)
       AND NOT EXISTS (SELECT 1 FROM mp_blocks WHERE (pid = ?3 AND blocked = i.from_pid) OR (pid = i.from_pid AND blocked = ?3))`,
  ).bind(code, now, pid).first();
  // 接受已成功但响应丢失时，原接受者重试只确认好友关系，不得恢复已删除的好友。
  if (!inv || (inv.used_by && !(await areFriends(db, pid, inv.from_pid)))) fail(404, 'invite_gone');
  if (inv.from_pid === pid) fail(409, 'self');
  return { code, from: inv.from_pid, used: !!inv.used_by, card: JSON.parse(inv.card) };
}

/** 同一个人在两个页面同时点了接受：邀请已被自己用掉、好友还在，照「已经是好友」处理 */
async function acceptedBy(db, code, pid, from) {
  return !!(await db.prepare('SELECT 1 AS x FROM mp_invites WHERE code = ?1 AND used_by = ?2').bind(code, pid).first()) && (await areFriends(db, pid, from));
}

const ROUTES = {
  'POST preview': {
    async run({ db, now, body, me }) {
      const { card } = await readInvite(db, body, me.pid, now);
      return { card };
    },
  },

  /** 注册，或上报 last_seen；可顺带改名片、改「允许我的车去好友营地」 */
  'POST hello': {
    register: true,
    async run({ db, now, body, me }) {
      onlyKeys(body, ['card', 'allowVisit', 'newCode'], []);
      const card = body.card === undefined ? null : parseCard(body.card);
      need(body.card === undefined || card, 'bad_card');
      need(body.allowVisit === undefined || typeof body.allowVisit === 'boolean');
      need(body.newCode === undefined || body.newCode === true);
      if (me.fresh) {
        need(card, 'bad_card');
        const recovery = randomCode(12);
        await db
          .prepare('INSERT INTO mp_players (pid, secret_hash, recover_hash, card, allow_visit, last_seen, created) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6)')
          .bind(me.pid, me.hash, await sha256('recover:' + recovery), JSON.stringify(card), body.allowVisit ? 1 : 0, now)
          .run();
        // 恢复码只在注册时给一次，客户端存在本机、设置里可查看
        return { created: true, recovery, now };
      }
      // 先用上次的 last_seen 推进（他不在的这段时间车可能已出发），再按「本人在线」把车叫回来，最后才更新 last_seen
      await advance(db, me.pid, now, true);
      if (body.allowVisit === false && me.allowVisit) {
        // 先落下开关：之后任何「请来坐坐」的插入语句都会看到 allow_visit = 0 而落空；之前已插入的，下面一并结束
        await db.prepare('UPDATE mp_players SET allow_visit = 0 WHERE pid = ?1').bind(me.pid).run();
        const { results } = await db
          .prepare(`SELECT v.*, p.last_seen AS guest_seen FROM mp_visits v LEFT JOIN mp_players p ON p.pid = v.guest WHERE v.guest = ?1 AND v.state IN ('pending', 'travel', 'parked')`)
          .bind(me.pid)
          .all();
        await endList(db, results, now, 'not_allowed');
      }
      await db
        .prepare('UPDATE mp_players SET last_seen = ?1, card = COALESCE(?2, card), allow_visit = COALESCE(?3, allow_visit) WHERE pid = ?4')
        .bind(now, card ? JSON.stringify(card) : null, body.allowVisit === undefined ? null : body.allowVisit ? 1 : 0, me.pid)
        .run();
      // 注册成功但回包丢了：玩家没见过那个恢复码，服务端也只有哈希。凭同一把密钥重试时换发一个，旧的作废
      if (body.newCode) {
        const recovery = randomCode(12);
        await db.prepare('UPDATE mp_players SET recover_hash = ?1 WHERE pid = ?2').bind(await sha256('recover:' + recovery), me.pid).run();
        return { created: false, recovery, now };
      }
      return { created: false, now };
    },
  },

  /** 一次拉回：我的名片、好友、进行中的来访、未用的邀请、since 之后的收据。拉取即「本人在线」。 */
  'GET state': {
    async run({ db, now, me, url }) {
      const since = Number(url.searchParams.get('since') ?? 0);
      need(Number.isFinite(since) && since >= 0);
      await advance(db, me.pid, now, true);
      await db.prepare('UPDATE mp_players SET last_seen = ?1 WHERE pid = ?2').bind(now, me.pid).run();
      const visits = (
        await db.prepare(`SELECT * FROM mp_visits WHERE (host = ?1 OR guest = ?1) AND state IN ('pending', 'travel', 'parked') ORDER BY created`).bind(me.pid).all()
      ).results.map((v) => ({
        vid: v.vid,
        role: v.host === me.pid ? 'host' : 'guest',
        friend: v.host === me.pid ? v.guest : v.host,
        card: JSON.parse(v.host === me.pid ? v.card : v.host_card),
        slot: v.slot,
        treat: v.treat,
        state: v.state,
        depart: v.depart,
        arrive: v.arrive,
        until: v.arrive != null ? v.arrive + v.stay : null,
      }));
      const receipts = (
        await db.prepare('SELECT body, ts FROM mp_receipts WHERE pid = ?1 AND ts > ?2 ORDER BY ts DESC, vid DESC LIMIT 50').bind(me.pid, since).all()
      ).results.reverse().map((r) => ({ ...JSON.parse(r.body), ts: r.ts }));
      const invites = (
        await db.prepare('SELECT code, expires FROM mp_invites WHERE from_pid = ?1 AND used_by IS NULL AND expires > ?2 ORDER BY expires').bind(me.pid, now).all()
      ).results;
      return { now, me: { pid: me.pid, card: me.card, allowVisit: me.allowVisit }, friends: await friendsOf(db, me.pid), visits, receipts, invites };
    },
  },

  /** 生成邀请链接：只能用一次，72 小时过期，最多 3 条未用 */
  'POST invite': {
    async run({ db, now, body, me }) {
      onlyKeys(body, []);
      if ((await friendCount(db, me.pid)) >= RULES.maxFriends) fail(409, 'friend_limit');
      // 已接受的邀请保留到过期，原接受者丢失响应时可确认结果，不再占用名额
      await db.prepare('DELETE FROM mp_invites WHERE from_pid = ?1 AND expires <= ?2').bind(me.pid, now).run();
      const code = randomCode(10);
      const expires = now + RULES.inviteTtl;
      // 同一个人可以同时开两个窗口，名额和写入必须在同一条语句里判断。
      const result = await db.prepare(
        `INSERT INTO mp_invites (code, from_pid, expires, used_by, created)
         SELECT ?1, ?2, ?3, NULL, ?4
         WHERE (SELECT COUNT(*) FROM mp_invites WHERE from_pid = ?2 AND used_by IS NULL AND expires > ?4) < ?5`,
      ).bind(code, me.pid, expires, now, RULES.maxInvites).run();
      if (!result.meta.changes) fail(409, 'invite_limit');
      return { code, expires };
    },
  },

  /** 撤回邀请 */
  'DELETE invite': {
    async run({ db, body, me }) {
      onlyKeys(body, ['code']);
      need(typeof body.code === 'string' && INVITE.test(body.code));
      await db.prepare('DELETE FROM mp_invites WHERE code = ?1 AND from_pid = ?2 AND used_by IS NULL').bind(body.code, me.pid).run();
      return { ok: true };
    },
  },

  /** 接受邀请，结成好友 */
  'POST accept': {
    async run({ db, now, body, me }) {
      const { code, from, used: accepted } = await readInvite(db, body, me.pid, now);
      if (accepted) return { friend: from, already: true };
      if (await areFriends(db, me.pid, from)) {
        const used = await db.prepare('UPDATE mp_invites SET used_by = ?1 WHERE code = ?2 AND used_by IS NULL').bind(me.pid, code).run();
        if (!used.meta.changes && !(await acceptedBy(db, code, me.pid, from))) fail(404, 'invite_gone');
        return { friend: from, already: true };
      }
      if ((await friendCount(db, me.pid)) >= RULES.maxFriends || (await friendCount(db, from)) >= RULES.maxFriends) fail(409, 'friend_limit');
      // 上面的检查只为给出准确的错误码；真正的判定在一个批次（一个事务）里：
      // 邀请仍有效、双方都没满 30 个好友、没有拉黑时才结好友；结成了才占用邀请。并发接受不会超上限，被拒的那条邀请仍可用
      const [a, b] = me.pid < from ? [me.pid, from] : [from, me.pid];
      const [ins, used] = await db.batch([
        db
          .prepare(
            `INSERT OR IGNORE INTO mp_friends (a, b, since)
             SELECT ?1, ?2, ?3
             WHERE EXISTS (SELECT 1 FROM mp_invites WHERE code = ?4 AND from_pid = ?5 AND used_by IS NULL AND expires > ?3)
               AND (SELECT COUNT(*) FROM mp_friends WHERE a = ?1 OR b = ?1) < ?6
               AND (SELECT COUNT(*) FROM mp_friends WHERE a = ?2 OR b = ?2) < ?6
               AND NOT EXISTS (SELECT 1 FROM mp_blocks WHERE (pid = ?1 AND blocked = ?2) OR (pid = ?2 AND blocked = ?1))`,
          )
          .bind(a, b, now, code, from, RULES.maxFriends),
        db
          .prepare(
            `UPDATE mp_invites SET used_by = ?1 WHERE code = ?2 AND used_by IS NULL AND expires > ?3
               AND EXISTS (SELECT 1 FROM mp_friends WHERE a = ?4 AND b = ?5)`,
          )
          .bind(me.pid, code, now, a, b),
      ]);
      if (!used.meta.changes) {
        if (await acceptedBy(db, code, me.pid, from)) return { friend: from, already: true };
        const still = await db.prepare('SELECT 1 AS x FROM mp_invites WHERE code = ?1 AND used_by IS NULL AND expires > ?2').bind(code, now).first();
        const nowBlocked = await db.prepare('SELECT 1 AS x FROM mp_blocks WHERE (pid = ?1 AND blocked = ?2) OR (pid = ?2 AND blocked = ?1)').bind(me.pid, from).first();
        if (still && !nowBlocked) fail(409, 'friend_limit');
        fail(404, 'invite_gone');
      }
      // 另一条并发请求刚好先结成了这对好友：照「已经是好友」处理
      return { friend: from, already: !ins.meta.changes };
    },
  },

  /** 请好友来坐坐。vid 由客户端生成：同一来访号重复提交只算一次。 */
  'POST visit': {
    async run({ db, now, rand, body, me }) {
      onlyKeys(body, ['vid', 'friend', 'treat', 'slot'], ['vid', 'friend', 'treat']);
      need(typeof body.vid === 'string' && VID.test(body.vid));
      const guest = pidArg(body, 'friend');
      need(TREATS.includes(body.treat), 'bad_treat');
      const slot = body.slot ?? SLOTS[0];
      need(SLOTS.includes(slot), 'bad_slot');
      const dup = await db.prepare('SELECT host, guest, state FROM mp_visits WHERE vid = ?1').bind(body.vid).first();
      if (dup) {
        if (dup.host !== me.pid) fail(409, 'vid_taken');
        return { vid: body.vid, state: dup.state, repeated: true };
      }
      if (!(await areFriends(db, me.pid, guest))) fail(403, 'not_friends');
      const g = await db.prepare('SELECT card, allow_visit FROM mp_players WHERE pid = ?1').bind(guest).first();
      if (!g || !g.allow_visit) fail(409, 'not_allowed');
      // 先把相关的来访按时间推进，过了期的不该占着位置
      await advance(db, me.pid, now, false);
      await advance(db, guest, now, false);
      const day = shanghaiDay(now);
      const pairToday = (
        await db
          .prepare(`SELECT COUNT(*) AS n FROM mp_visits WHERE ((host = ?1 AND guest = ?2) OR (host = ?2 AND guest = ?1)) AND day = ?3 AND state != 'cancelled'`)
          .bind(me.pid, guest, day)
          .first()
      ).n;
      if (pairToday >= RULES.pairPerDay) fail(409, 'pair_limit');
      const stay = RULES.stayMin + Math.floor(rand() * (RULES.stayMax - RULES.stayMin + 1));
      // 一条语句里判占位、判许可再插入（SQLite 单语句原子）：好友位同一时段只接一位，来客的车同一时间只去一处；
      // 上面的好友、开关检查之后隔了好几次查询，来客可能刚关掉开关、刚删好友或拉黑，所以插入时再按当前数据判一次
      const [fa, fb] = me.pid < guest ? [me.pid, guest] : [guest, me.pid];
      const r = await db
        .prepare(
          `INSERT INTO mp_visits (vid, host, guest, slot, treat, created, day, stay, state, card, host_card)
           SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 'pending', ?9, ?10
           WHERE NOT EXISTS (SELECT 1 FROM mp_visits WHERE host = ?2 AND slot = ?4 AND state IN ('pending', 'travel', 'parked'))
             AND NOT EXISTS (SELECT 1 FROM mp_visits WHERE guest = ?3 AND state IN ('pending', 'travel', 'parked'))
             AND EXISTS (SELECT 1 FROM mp_players WHERE pid = ?3 AND allow_visit = 1)
             AND EXISTS (SELECT 1 FROM mp_friends WHERE a = ?11 AND b = ?12)
             AND NOT EXISTS (SELECT 1 FROM mp_blocks WHERE (pid = ?2 AND blocked = ?3) OR (pid = ?3 AND blocked = ?2))`,
        )
        .bind(body.vid, me.pid, guest, slot, body.treat, now, day, stay, g.card, JSON.stringify(me.card), fa, fb)
        .run();
      if (!r.meta.changes) {
        if (!(await areFriends(db, me.pid, guest))) fail(403, 'not_friends');
        const blocked = await db.prepare('SELECT 1 AS x FROM mp_blocks WHERE (pid = ?1 AND blocked = ?2) OR (pid = ?2 AND blocked = ?1)').bind(me.pid, guest).first();
        if (blocked) fail(403, 'not_friends');
        const g2 = await db.prepare('SELECT allow_visit FROM mp_players WHERE pid = ?1').bind(guest).first();
        if (!g2 || !g2.allow_visit) fail(409, 'not_allowed');
        const hostBusy = await db.prepare(`SELECT 1 AS x FROM mp_visits WHERE host = ?1 AND slot = ?2 AND state IN ('pending', 'travel', 'parked')`).bind(me.pid, slot).first();
        fail(409, hostBusy ? 'slot_busy' : 'guest_busy');
      }
      return { vid: body.vid, state: 'pending', repeated: false };
    },
  },

  'POST unfriend': {
    async run({ db, now, body, me }) {
      onlyKeys(body, ['friend']);
      const other = pidArg(body, 'friend');
      await unfriend(db, me.pid, other, now, 'unfriend');
      return { ok: true };
    },
  },

  /** 拉黑：删好友，之后也不能再加 */
  'POST block': {
    async run({ db, now, body, me }) {
      onlyKeys(body, ['target']);
      const other = pidArg(body, 'target');
      need(other !== me.pid);
      await db.prepare('INSERT OR IGNORE INTO mp_blocks (pid, blocked, ts) VALUES (?1, ?2, ?3)').bind(me.pid, other, now).run();
      await unfriend(db, me.pid, other, now, 'block');
      return { ok: true };
    },
  },

  /** 举报：只记一行给用户用 SQL 查看，不发奖励，不自动处罚 */
  'POST report': {
    async run({ db, now, body, me }) {
      onlyKeys(body, ['target', 'reason']);
      const other = pidArg(body, 'target');
      need(REPORT_REASONS.includes(body.reason), 'bad_reason');
      await db.prepare('INSERT INTO mp_reports (reporter, target, reason, ts) VALUES (?1, ?2, ?3, ?4)').bind(me.pid, other, body.reason, now).run();
      return { ok: true };
    },
  },

  /** 用恢复码找回身份：客户端带一个新生成的密钥，服务端换上它的哈希。不需要认证头。 */
  'POST recover': {
    auth: false,
    async run({ db, body }) {
      onlyKeys(body, ['code', 'secret']);
      const code = normalizeCode(body.code);
      need(RECOVERY.test(code), 'bad_code');
      need(typeof body.secret === 'string' && SECRET.test(body.secret));
      const row = await db.prepare('SELECT pid, card FROM mp_players WHERE recover_hash = ?1').bind(await sha256('recover:' + code)).first();
      if (!row) fail(404, 'bad_code');
      await db.prepare('UPDATE mp_players SET secret_hash = ?1 WHERE pid = ?2').bind(await sha256(body.secret), row.pid).run();
      return { pid: row.pid, card: JSON.parse(row.card) };
    },
  },

  /** 删除我的全部在线数据。进行中的来访先按规则结束（对方照常收到收据），再删我的一切记录。 */
  'DELETE me': {
    async run({ db, now, body, me }) {
      onlyKeys(body, []);
      const { results } = await db
        .prepare(`SELECT v.*, p.last_seen AS guest_seen FROM mp_visits v LEFT JOIN mp_players p ON p.pid = v.guest WHERE (v.host = ?1 OR v.guest = ?1) AND v.state IN ('pending', 'travel', 'parked')`)
        .bind(me.pid)
        .all();
      await endList(db, results, now, 'gone');
      await db.batch(
        [
          'DELETE FROM mp_receipts WHERE pid = ?1',
          'DELETE FROM mp_visits WHERE host = ?1 OR guest = ?1',
          'DELETE FROM mp_friends WHERE a = ?1 OR b = ?1',
          'DELETE FROM mp_blocks WHERE pid = ?1 OR blocked = ?1',
          'DELETE FROM mp_invites WHERE from_pid = ?1 OR used_by = ?1',
          'DELETE FROM mp_reports WHERE reporter = ?1',
          'DELETE FROM mp_rate WHERE pid = ?1',
          'DELETE FROM mp_players WHERE pid = ?1',
        ].map((sql) => db.prepare(sql).bind(me.pid)),
      );
      return { ok: true };
    },
  },
};

async function unfriend(db, x, y, now, reason) {
  // 先删好友关系：之后「请来坐坐」的插入语句会因不是好友而落空；之前已插入的，再一并结束
  const [a, b] = x < y ? [x, y] : [y, x];
  await db.prepare('DELETE FROM mp_friends WHERE a = ?1 AND b = ?2').bind(a, b).run();
  await endBetween(db, x, y, now, reason);
}
