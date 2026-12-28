// T1 匿名统计的接收端（Cloudflare Pages Function，路径 /api/ev）。出处：docs/BUSINESS_PLAN.md T1，用户 2026-11-20 拍板。
// 只收白名单里的事件名与随机匿名 ID；不读、不存 IP、User-Agent、Referer 等任何请求元数据。
// D1 绑定名 DB；未绑定（统计开关未开）时直接 204，什么都不存。测试：tests/analytics-endpoint.test.ts。

/** 与 src/shared/analytics.ts 的 EVENTS 保持一致（测试校验）。
 *  vl_ 开头的是体验版 vanlife 的「你不在的时候」（#208，public/vanlife/js/away.js）：请求体仍只有 aid / ev / v 三项，
 *  所以 vl_return 的离开时长分档写进事件名（<30 分钟 / 30 分钟～6 小时 / 6～24 小时 / >24 小时）。
 *  vl_story_1～7 / vl_story_end 是七页旧路书（#312，away.js）：第一次读到第几页、写下最后一句，页数写进事件名。
 *  vl_guitar_ 是篝火弹吉他（#154，public/vanlife/js/guitar.js）：来听的人数分档同样写进事件名（0 / 1 / 2 / 3 及以上）。
 *  vl_sit_ 是生活区「坐一会儿」（#219，public/vanlife/js/sit.js）：坐了多久同样写进事件名（<1 分钟 / 1～5 分钟 / >5 分钟）。
 *  vl_pet_ 是营地小动物（#162，public/vanlife/js/animals.js）：摸猫、给狗扔树枝、松鼠叼走松果，各一个事件名。
 *  vl_session_start / vl_first_ 是首访（#252，game.js、drive.js、main.js），vl_mp_ 是好友互访（mp.js）；好友事件也只有事件名，不带玩家 ID。
 *  vl_fb_show 是自动出现过一次反馈卡片（fb.js）；反馈内容不走这里，走 functions/api/fb.js，那边不带匿名 ID。
 *  vl_camp_ 是布置营地（camp.js）：打开过、第一次挪动，不记挪了什么、放在哪。 */
export const EVENTS = ['session_start', 'collect', 'buy_awning', 'card_export', 'dex_open', 'drive_out', 'vl_return_lt30m', 'vl_return_30m_6h', 'vl_return_6h_24h', 'vl_return_gt24h', 'vl_trip_view', 'vl_souvenir_open', 'vl_go_find', 'vl_story_1', 'vl_story_2', 'vl_story_3', 'vl_story_4', 'vl_story_5', 'vl_story_6', 'vl_story_7', 'vl_story_end', 'vl_guitar_start', 'vl_guitar_listeners_0', 'vl_guitar_listeners_1', 'vl_guitar_listeners_2', 'vl_guitar_listeners_3plus', 'vl_sit_start', 'vl_sit_lt1m', 'vl_sit_1to5m', 'vl_sit_gt5m', 'vl_sit_tea', 'vl_pet_cat', 'vl_pet_dog', 'vl_pet_squirrel', 'vl_session_start', 'vl_first_park', 'vl_first_collect', 'vl_mp_invite', 'vl_mp_accept', 'vl_mp_receipt_view', 'vl_fb_show', 'vl_camp_open', 'vl_camp_move'];
const AID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const VER = /^[0-9a-z.-]{1,40}$/;
const MAX_BODY = 512;
const DAY_MS = 86_400_000;
const SHANGHAI_OFFSET_MS = 8 * 3_600_000;

/** 上海日序号（自 1970-01-01 上海 0 点起的天数），与游戏日界一致 */
export function shanghaiDay(ms) {
  return Math.floor((ms + SHANGHAI_OFFSET_MS) / DAY_MS);
}

/** 校验请求体，合法时返回 { aid, ev, v }，否则返回 null */
export function parseEvent(text) {
  if (typeof text !== 'string' || text.length === 0 || text.length > MAX_BODY) return null;
  let o;
  try {
    o = JSON.parse(text);
  } catch {
    return null;
  }
  if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
  const keys = Object.keys(o);
  if (keys.length !== 3 || !['aid', 'ev', 'v'].every((k) => keys.includes(k))) return null;
  if (typeof o.aid !== 'string' || !AID.test(o.aid)) return null;
  if (typeof o.ev !== 'string' || !EVENTS.includes(o.ev)) return null;
  if (typeof o.v !== 'string' || !VER.test(o.v)) return null;
  return { aid: o.aid, ev: o.ev, v: o.v };
}

const empty = (status) => new Response(null, { status });

export async function onRequestPost({ request, env }) {
  // 只接受本站页面发来的请求（浏览器跨站请求会带 Origin）
  const origin = request.headers.get('Origin');
  if (origin) {
    let ok = false;
    try {
      ok = new URL(origin).host === new URL(request.url).host;
    } catch {
      ok = false;
    }
    if (!ok) return empty(403);
  }
  const text = await request.text();
  const e = parseEvent(text);
  if (!e) return empty(400);
  if (!env.DB) return empty(204);
  const now = Date.now();
  await env.DB.prepare('INSERT INTO events (aid, ev, day, ts, v) VALUES (?1, ?2, ?3, ?4, ?5)')
    .bind(e.aid, e.ev, shanghaiDay(now), now, e.v)
    .run();
  return empty(204);
}
