// 宣传片分段加载（functions/promo/[[path]].js）：Safari 要 206 才播。
import { describe, expect, it } from 'vitest';
// @ts-expect-error functions/ 是 Cloudflare Pages Function 的纯 JS，不在 tsconfig 里
import { onRequest, parseRange } from '../functions/promo/[[path]].js';

const DATA = Uint8Array.from({ length: 1000 }, (_, i) => i % 251);
const asset = (len: boolean, type = 'video/mp4') => {
  let at = 0;
  const body = new ReadableStream({ pull(c) { if (at >= DATA.length) c.close(); else { c.enqueue(DATA.slice(at, at + 64)); at += 64; } } });
  return new Response(body, { headers: { 'Content-Type': type, ETag: '"a"', ...(len ? { 'Content-Length': '1000' } : {}) } });
};
const ask = (headers: Record<string, string>, len = true, path = '/promo/x/a.mp4', method = 'GET') =>
  onRequest({ request: new Request('https://camp-empire.pages.dev' + path, { method, headers }), env: { ASSETS: { fetch: async () => asset(len) } }, next: async () => asset(len) }) as Promise<Response>;
const bytes = async (r: Response) => Array.from(new Uint8Array(await r.arrayBuffer()));

describe('宣传片分段加载', () => {
  it('解析 Range：开头、中间、结尾、超出、不认的写法', () => {
    expect(parseRange('bytes=0-1', 1000)).toEqual([0, 1]);
    expect(parseRange('bytes=900-', 1000)).toEqual([900, 999]);
    expect(parseRange('bytes=-10', 1000)).toEqual([990, 999]);
    expect(parseRange('bytes=0-5000', 1000)).toEqual([0, 999]);
    expect(parseRange('bytes=1000-', 1000)).toBe(null);
    expect(parseRange('bytes=0-1,5-6', 1000)).toBe(undefined);
    expect(parseRange('bytes=9-3', 1000)).toBe(undefined);
  });
  it('回 206，内容、长度、位置都对；静态响应不带长度时也对', async () => {
    for (const len of [true, false]) for (const [h, a, b] of [['bytes=0-1', 0, 1], ['bytes=60-200', 60, 200], ['bytes=990-', 990, 999]] as [string, number, number][]) {
      const r = await ask({ Range: h }, len);
      expect(r.status).toBe(206);
      expect(r.headers.get('Content-Range')).toBe(`bytes ${a}-${b}/1000`);
      expect(r.headers.get('Content-Length')).toBe(String(b - a + 1));
      expect(await bytes(r)).toEqual(Array.from(DATA.slice(a, b + 1)));
    }
  });
  it('超出回 416；文件换过（If-Range 对不上）回整个文件；没要分段照旧 200', async () => {
    expect((await ask({ Range: 'bytes=2000-' })).status).toBe(416);
    const r = await ask({ Range: 'bytes=0-1', 'If-Range': '"old"' });
    expect(r.status).toBe(200);
    expect((await bytes(r)).length).toBe(1000);
    const full = await ask({});
    expect(full.status).toBe(200);
    expect(full.headers.get('Accept-Ranges')).toBe('bytes');
    expect((await bytes(full)).length).toBe(1000);
  });
  it('图片和网页原样放行', async () => {
    const r = await ask({ Range: 'bytes=0-1' }, true, '/promo/x/cover.jpg');
    expect(r.status).toBe(200);
    expect(r.headers.get('Accept-Ranges')).toBe(null);
  });
});
