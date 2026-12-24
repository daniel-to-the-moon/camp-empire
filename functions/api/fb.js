// 玩家反馈的接收端（Cloudflare Pages Function，路径 /api/fb）。用户 2026-12-24 拍板：三道点选题 + 一句留言。
// 只在玩家自己点「发送」时收。不读、不存 IP、User-Agent 等请求元数据；请求里没有匿名统计 ID，两张表对不上。
// id 是浏览器为这一条随机生成的删除码：重试不会多存一条，玩家凭它撤回。测试：tests/feedback.test.ts。
export const ANSWERS = {
  best: ['drive', 'camp', 'folk', 'xmas', 'shop', 'none'],
  quit: ['none', 'control', 'lost', 'slow', 'dull', 'other'],
  miss: ['very', 'some', 'no'],
};
export const NOTE_MAX = 200;
/** 全站限量：没有 IP 可用来逐人限制，用总量挡住刷屏，也守住数据库的免费额度 */
export const LIMITS = { perMinute: 20, perDay: 500 };
const KEYS = ['id', 'v', 'src', 'best', 'quit', 'miss', 'note'];
const ID = /^[0-9a-f]{32}$/;
const VER = /^[0-9a-z.-]{1,40}$/;
const MAX_BODY = 2048;

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });

/** 去掉控制字符和改变文字方向的隐形字符，换行并成空格 */
export function cleanNote(s) {
  return s.replace(/[\p{Cc}\u2028\u2029]+/gu, ' ').replace(/[\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, '').replace(/ {2,}/g, ' ').trim();
}

function parse(text) {
  if (text.length === 0 || text.length > MAX_BODY) return null;
  try {
    const o = JSON.parse(text);
    return o && typeof o === 'object' && !Array.isArray(o) && typeof o.id === 'string' && ID.test(o.id) ? o : null;
  } catch {
    return null;
  }
}

/** 校验一条反馈，合法时返回要存的内容，否则返回 null。没选的题传空字符串；三题和留言不能全空 */
export function parseFeedback(text) {
  const o = parse(text);
  if (!o) return null;
  const keys = Object.keys(o);
  if (keys.length !== KEYS.length || !KEYS.every((k) => typeof o[k] === 'string')) return null;
  if (!VER.test(o.v) || (o.src !== 'auto' && o.src !== 'menu')) return null;
  for (const [q, list] of Object.entries(ANSWERS)) if (o[q] !== '' && !list.includes(o[q])) return null;
  const note = cleanNote(o.note);
  if ([...note].length > NOTE_MAX) return null;
  if (!o.best && !o.quit && !o.miss && !note) return null;
  return { id: o.id, v: o.v, src: o.src, best: o.best, quit: o.quit, miss: o.miss, note };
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

export async function onRequestPost({ request, env }) {
  if (!sameOrigin(request)) return json(403, { error: 'origin' });
  const f = parseFeedback(await request.text());
  if (!f) return json(400, { error: 'bad' });
  if (!env.DB) return json(503, { error: 'off' }); // 没有数据库时明说没存上，不假装收到
  try {
    const now = Date.now();
    const n = await env.DB.prepare('SELECT COUNT(*) AS d, COALESCE(SUM(ts > ?2), 0) AS m FROM feedback WHERE ts > ?1').bind(now - 86_400_000, now - 60_000).first();
    if (n.m >= LIMITS.perMinute || n.d >= LIMITS.perDay) return json(429, { error: 'busy' });
    await env.DB.prepare('INSERT INTO feedback (id, ts, v, src, best, quit, miss, note) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8) ON CONFLICT (id) DO NOTHING')
      .bind(f.id, now, f.v, f.src, f.best, f.quit, f.miss, f.note)
      .run();
    return json(200, { ok: true });
  } catch {
    return json(503, { error: 'unavailable' });
  }
}

/** 撤回：请求体 { id }。不管有没有这一条都回 ok，不透露某个删除码存不存在 */
export async function onRequestDelete({ request, env }) {
  if (!sameOrigin(request)) return json(403, { error: 'origin' });
  const o = parse(await request.text());
  if (!o || Object.keys(o).length !== 1) return json(400, { error: 'bad' });
  if (!env.DB) return json(503, { error: 'off' });
  try {
    await env.DB.prepare('DELETE FROM feedback WHERE id = ?1').bind(o.id).run();
    return json(200, { ok: true });
  } catch {
    return json(503, { error: 'unavailable' });
  }
}
