// 宣传片分段加载（Cloudflare Pages Function，路径 /promo/*）。Pages 的静态文件不认 Range，每次都回整个文件；
// Safari（iPhone、Mac）放视频前要先拿到 206 分段响应，否则不播。这里只管 .mp4，其余文件原样放行。不读、不存任何访客信息。测试：tests/promo-range.test.ts。
const sizes = new Map(); // 文件大小：静态文件的响应有时不带 Content-Length，数过一次就记住（键里带 ETag，换了文件会重数）

/** 解析单段 Range；undefined = 没有或不认（回整个文件），null = 超出范围（416） */
export function parseRange(h, size) {
  const m = /^bytes=(\d*)-(\d*)$/.exec((h || '').trim());
  if (!m || (!m[1] && !m[2])) return undefined;
  if (!m[1]) return +m[2] > 0 && size > 0 ? [Math.max(0, size - +m[2]), size - 1] : null;
  if (m[2] && +m[2] < +m[1]) return undefined;
  return +m[1] < size ? [+m[1], m[2] ? Math.min(+m[2], size - 1) : size - 1] : null;
}

/** 从整份内容里边读边截出 [a, b]，不把整个视频放进内存；够了就停 */
export function slice(body, a, b) {
  const r = body.getReader();
  let at = 0;
  return new ReadableStream({
    async pull(c) {
      for (;;) {
        const { done, value } = await r.read();
        if (done) return c.close();
        const from = Math.max(0, a - at), to = Math.min(value.length, b + 1 - at);
        at += value.length;
        if (to > from) c.enqueue(value.subarray(from, to));
        if (at > b) { c.close(); await r.cancel().catch(() => {}); return; }
        if (to > from) return;
      }
    },
    cancel: (e) => r.cancel(e),
  });
}

async function sizeOf(res, key, again) {
  const n = Number(res.headers.get('Content-Length'));
  if (n > 0 && !res.headers.get('Content-Encoding')) return n;
  if (!sizes.has(key)) {
    let s = 0;
    const r = (await again()).body.getReader();
    for (let x = await r.read(); !x.done; x = await r.read()) s += x.value.length;
    sizes.set(key, s);
  }
  return sizes.get(key);
}

export async function onRequest({ request, env, next }) {
  const url = new URL(request.url);
  if (!url.pathname.endsWith('.mp4') || (request.method !== 'GET' && request.method !== 'HEAD')) return next();
  const get = () => env.ASSETS.fetch(new Request(url, { method: 'GET' }));
  const range = request.headers.get('Range');
  if (!range) {
    const res = await next(), out = new Response(res.body, res);
    out.headers.set('Accept-Ranges', 'bytes');
    return out;
  }
  const res = await get();
  if (res.status !== 200 || !(res.headers.get('Content-Type') || '').startsWith('video/')) return res;
  const headers = new Headers(res.headers), etag = res.headers.get('ETag') || '', cond = request.headers.get('If-Range');
  headers.set('Accept-Ranges', 'bytes');
  const size = await sizeOf(res, url.pathname + etag, get), p = cond && cond !== etag ? undefined : parseRange(range, size);
  const head = request.method === 'HEAD';
  if (p === undefined) { if (head) await res.body.cancel(); return new Response(head ? null : res.body, { status: 200, headers }); }
  if (p === null) { await res.body.cancel(); return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}`, 'Accept-Ranges': 'bytes' } }); }
  headers.set('Content-Range', `bytes ${p[0]}-${p[1]}/${size}`);
  headers.set('Content-Length', String(p[1] - p[0] + 1));
  if (head) await res.body.cancel();
  return new Response(head ? null : slice(res.body, p[0], p[1]), { status: 206, headers });
}
