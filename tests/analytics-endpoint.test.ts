import { describe, expect, it } from 'vitest';
// @ts-expect-error functions/ 是 Cloudflare Pages Function 的纯 JS，不在 tsconfig 里
import { EVENTS as SERVER_EVENTS, onRequestPost, parseEvent, shanghaiDay } from '../functions/api/ev.js';
import { EVENTS } from '../src/shared/analytics';

const UUID = '3f2a9c1e-8b7d-4e6f-9a1b-2c3d4e5f6a7b';
const ok = JSON.stringify({ aid: UUID, ev: 'collect', v: 'abc123' });

function fakeDb() {
  const rows: unknown[][] = [];
  return {
    rows,
    prepare(sql: string) {
      return { bind: (...args: unknown[]) => ({ run: async () => rows.push([sql, ...args]) }) };
    },
  };
}
const req = (body: string, headers: Record<string, string> = {}) =>
  new Request('https://camp-empire.pages.dev/api/ev', { method: 'POST', body, headers });

describe('T1 匿名统计：接收端 /api/ev', () => {
  it('事件白名单与客户端一致', () => {
    expect(SERVER_EVENTS).toEqual([...EVENTS]);
  });

  it('只接受 { aid, ev, v } 三项且格式合法', () => {
    expect(parseEvent(ok)).toEqual({ aid: UUID, ev: 'collect', v: 'abc123' });
    const bad = [
      '',
      'not json',
      '[]',
      JSON.stringify({ aid: UUID, ev: 'collect' }),
      JSON.stringify({ aid: UUID, ev: 'collect', v: 'x', ip: '1.2.3.4' }),
      JSON.stringify({ aid: 'abc', ev: 'collect', v: 'x' }),
      JSON.stringify({ aid: UUID, ev: 'buy_gold', v: 'x' }),
      JSON.stringify({ aid: UUID, ev: 'collect', v: 'X Y' }),
      JSON.stringify({ aid: UUID, ev: 'collect', v: 'x'.repeat(600) }),
    ];
    for (const b of bad) expect(parseEvent(b), b).toBeNull();
  });

  it('合法请求写入一行：只有匿名 ID、事件、上海日、服务器时间、版本；不存请求头', async () => {
    const db = fakeDb();
    const r = await onRequestPost({ request: req(ok, { Origin: 'https://camp-empire.pages.dev', 'User-Agent': 'UA', 'CF-Connecting-IP': '1.2.3.4' }), env: { DB: db } });
    expect(r.status).toBe(204);
    expect(db.rows).toHaveLength(1);
    const [, aid, ev, day, ts, v] = db.rows[0] as [string, string, string, number, number, string];
    expect([aid, ev, v]).toEqual([UUID, 'collect', 'abc123']);
    expect(day).toBe(shanghaiDay(ts));
    expect(JSON.stringify(db.rows)).not.toMatch(/1\.2\.3\.4|UA/);
  });

  it('vanlife 托管事件（#208）：四档 vl_return 与三个页面事件可收；不收不带分档的 vl_return，也不收多带的分档字段', () => {
    for (const ev of ['vl_return_lt30m', 'vl_return_30m_6h', 'vl_return_6h_24h', 'vl_return_gt24h', 'vl_trip_view', 'vl_souvenir_open', 'vl_go_find', 'vl_guitar_start', 'vl_guitar_listeners_0', 'vl_guitar_listeners_1', 'vl_guitar_listeners_2', 'vl_guitar_listeners_3plus'])
      expect(parseEvent(JSON.stringify({ aid: UUID, ev, v: 'vanlife-v0.10' })), ev).toEqual({ aid: UUID, ev, v: 'vanlife-v0.10' });
    expect(parseEvent(JSON.stringify({ aid: UUID, ev: 'vl_return', v: 'vanlife-v0.10' }))).toBeNull();
    // #312 七页旧路书：1～7 页和写完；没有第 8 页，也不收不带页数的
    for (const ev of ['vl_story_1', 'vl_story_2', 'vl_story_3', 'vl_story_4', 'vl_story_5', 'vl_story_6', 'vl_story_7', 'vl_story_end'])
      expect(parseEvent(JSON.stringify({ aid: UUID, ev, v: 'vanlife-v0.13.0' }))).not.toBeNull();
    for (const ev of ['vl_story', 'vl_story_0', 'vl_story_8']) expect(parseEvent(JSON.stringify({ aid: UUID, ev, v: 'vanlife-v0.13.0' }))).toBeNull();
    // #219 生活区：开始坐、三档坐了多久、泡茶；不带分档的 vl_sit_end 不收
    for (const ev of ['vl_sit_start', 'vl_sit_lt1m', 'vl_sit_1to5m', 'vl_sit_gt5m', 'vl_sit_tea'])
      expect(parseEvent(JSON.stringify({ aid: UUID, ev, v: 'vanlife-v0.10' })), ev).toEqual({ aid: UUID, ev, v: 'vanlife-v0.10' });
    expect(parseEvent(JSON.stringify({ aid: UUID, ev: 'vl_sit_end', v: 'vanlife-v0.10' }))).toBeNull();
    // #162 营地小动物：摸猫、扔树枝、松鼠叼走松果；不收没有动物名的 vl_pet
    for (const ev of ['vl_pet_cat', 'vl_pet_dog', 'vl_pet_squirrel'])
      expect(parseEvent(JSON.stringify({ aid: UUID, ev, v: 'vanlife-v0.11' })), ev).toEqual({ aid: UUID, ev, v: 'vanlife-v0.11' });
    expect(parseEvent(JSON.stringify({ aid: UUID, ev: 'vl_pet', v: 'vanlife-v0.11' }))).toBeNull();
    // #252 首访与互访：可收；带上玩家 ID 就不收
    for (const ev of ['vl_session_start', 'vl_first_park', 'vl_first_collect', 'vl_mp_invite', 'vl_mp_accept', 'vl_mp_receipt_view']) {
      expect(parseEvent(JSON.stringify({ aid: UUID, ev, v: 'vanlife-v0.12.2' })), ev).toEqual({ aid: UUID, ev, v: 'vanlife-v0.12.2' });
      expect(parseEvent(JSON.stringify({ aid: UUID, ev, v: 'vanlife-v0.12.2', pid: 'x' })), ev).toBeNull();
    }
    expect(parseEvent(JSON.stringify({ aid: UUID, ev: 'vl_return_30m_6h', v: 'vanlife-v0.10', away: '30m_6h' }))).toBeNull();
  });

  it('跨站请求 403、非法请求 400，都不写入；未绑定数据库时 204 且不存', async () => {
    const db = fakeDb();
    expect((await onRequestPost({ request: req(ok, { Origin: 'https://evil.example' }), env: { DB: db } })).status).toBe(403);
    expect((await onRequestPost({ request: req('{}'), env: { DB: db } })).status).toBe(400);
    expect(db.rows).toHaveLength(0);
    expect((await onRequestPost({ request: req(ok), env: {} })).status).toBe(204);
  });

  it('上海日界：UTC 16:00 是上海次日 0 点', () => {
    const d0 = Date.UTC(2026, 10, 20, 15, 59, 59);
    const d1 = Date.UTC(2026, 10, 20, 16, 0, 0);
    expect(shanghaiDay(d1) - shanghaiDay(d0)).toBe(1);
  });
});
