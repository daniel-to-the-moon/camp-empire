// #236 好友（多人在线 M1）客户端的纯逻辑：营地名、明信片与服务端一致、名片 → 好友车。
// public/vanlife/js/mp.js 是浏览器里的普通脚本（挂在全局 G 上），这里用 node:vm 装一个最小的 G 跑它；联网与画面在 scripts/e2e/mp-smoke.mjs。
import { describe, expect, it } from 'vitest';
// @ts-expect-error functions/ 是纯 JS
import { POSTCARDS, pickPostcard } from '../functions/_mp/core.js';
import SRC from '../public/vanlife/js/mp.js?raw';
// @ts-expect-error 仓库不装 @types/node
import vm from 'node:vm';

type Any = any;

function load(en = false) {
  const G: Any = {
    EN: en,
    pitchName: () => '3 号位',
    SANDBOX: false,
    VAN: { VARIANTS: [{ id: 'low' }, { id: 'high' }, { id: 'brow' }] },
    PAINTS: [{ id: 'mist', c: '#6a98b8' }, { id: 'sage', c: '#8fb08a' }, { id: 'persimmon', c: '#e58a4e' }],
    S: { variant: 2, paint: 'sage' },
  };
  const ctx = vm.createContext({ G, tt: (zh: string, e: string) => (en ? e : zh), crypto: globalThis.crypto, document: {}, localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, location: { search: '' } });
  vm.runInContext(SRC, ctx);
  return G.MP;
}

describe('#236 营地名（名片里只有 0–9999 的编号）', () => {
  it('10000 个编号对应 10000 个不同的中文营地名，英文也一样', () => {
    for (const en of [false, true]) {
      const MP = load(en);
      const names = new Set<string>();
      for (let n = 0; n < 10000; n++) names.add(MP.campName(n));
      expect(names.size).toBe(10000);
    }
  });
  it('同一编号名字固定；越界夹到范围内；三角旗是首字', () => {
    const MP = load();
    expect(MP.campName(1234)).toBe(MP.campName(1234));
    expect(MP.campName(-5)).toBe(MP.campName(0));
    expect(MP.campName(123456)).toBe(MP.campName(9999));
    expect(MP.flagChar(0)).toBe(MP.campName(0).charAt(0));
    expect(MP.campName(0)).toBe('松风坡营地');
  });
});

describe('#236 明信片与服务端同一组', () => {
  it('客户端的 12 句与 functions/_mp/core.js 的 POSTCARDS 同 id、同中文', () => {
    const MP = load();
    expect(Object.keys(MP.POSTCARDS).sort()).toEqual(Object.keys(POSTCARDS).sort());
    for (const k of Object.keys(POSTCARDS)) expect(MP.postcardText(k)).toBe(POSTCARDS[k]);
  });
  it('服务端可能挑出的每一张，客户端都有字', () => {
    const MP = load(true);
    for (const treat of ['tea', 'chairs', 'fire', 'none'])
      for (const stay of [10, 90, 5 * 60 + 1].map((m) => m * 60_000))
        for (const vid of ['0'.repeat(32), 'f'.repeat(32)]) expect(MP.postcardText(pickPostcard(vid, treat, stay))).not.toBe('');
  });
});

describe('#236 名片 → 好友车', () => {
  it('车型 id、车漆编号换成本地的车型序号和车漆 id；不认识的车型退回高顶', () => {
    const MP = load();
    const g = MP.guestOf({ vid: 'a'.repeat(32), card: { name: 7, model: 'brow', paint: 2 } });
    expect(g).toMatchObject({ name: MP.campName(7), variant: 2, paint: 'persimmon', friend: 'a'.repeat(32), cards: [] });
    expect(g.ch).toBeGreaterThanOrEqual(1);
    expect(g.ch).toBeLessThanOrEqual(4);
    expect(MP.variantOf('nope')).toBe(1);
    expect(MP.paintOf(200)).toBe('mist');
  });
  it('接口没开时不占车位：没有来访数据就不留好友位', () => {
    const MP = load();
    expect(MP.slotHold('g3')).toBe(false);
    MP.on = true;
    MP.data = { visits: [{ vid: 'b'.repeat(32), role: 'host', slot: 'g3', state: 'travel', card: { name: 1, model: 'high', paint: 0 } }] };
    expect(MP.slotHold('g3')).toBe(true);
    expect(MP.friendFor('g3')).toBe(null);
    MP.data.visits[0].state = 'parked';
    expect(MP.friendFor('g3').vid).toBe('b'.repeat(32));
    MP.data.visits[0].role = 'guest'; // 我是来客：我的营地不留位
    expect(MP.slotHold('g3')).toBe(false);
    MP.data.visits[0].role = 'host';
    MP.on = false; // 接口不可用：什么都不留
    expect(MP.slotHold('g3')).toBe(false);
  });
});

// 在相同浏览器存储里重新加载游戏脚本。网络替身只模拟状态和错误，接口契约另由 SQLite 测试覆盖。
function session() {
  const store = new Map<string, string>();
  const storage = {
    getItem: (k: string) => store.get(k),
    setItem: (k: string, v: string) => store.set(k, v),
    removeItem: (k: string) => store.delete(k),
  };
  const calls: string[] = [];
  const fail = new Set<string>();
  const stats: string[] = [];
  const srv = { friends: [] as Any[], already: false };
  const hellos: Any[] = [];
  let allow = false;
  const run = async (search = '') => {
    const G: Any = {
      Away: { send: (ev: string) => stats.push(ev) },
      EN: false, playing: true, S: { variant: 0, paint: 'mist' },
      VAN: { VARIANTS: [{ id: 'low' }] }, PAINTS: [{ id: 'mist' }],
      UI: { toast() {}, modal: null }, Me: { mode: 'walk' }, W: { inCamp: () => true },
    };
    async function fetch(url: string, req: Any) {
      const op = url.split('/').pop()!.split('?')[0];
      calls.push(op);
      if (op === 'hello') hellos.push({ auth: req.headers.Authorization, body: JSON.parse(req.body) });
      if (fail.has(op)) throw new Error('offline');
      const card = { name: 42, model: 'low', paint: 0 };
      const body = JSON.parse(req.body || '{}');
      switch (op) {
        case 'hello':
          if ('allowVisit' in body) allow = body.allowVisit;
          return Response.json({ created: !store.has('vanilo.pid'), recovery: '0123456789AB' });
        case 'preview':
          if (body.code === '0000000000') return Response.json({ error: 'invite_gone' }, { status: 404 });
          return Response.json({ card });
        case 'accept': return Response.json({ friend: 'p1', already: srv.already });
        case 'state': return Response.json({ me: { card, allowVisit: allow }, friends: srv.friends, receipts: [], visits: [], invites: [] });
        default: throw new Error('unexpected request');
      }
    }
    const ctx = vm.createContext({
      G, tt: (z: string) => z, crypto: globalThis.crypto, URL, URLSearchParams, AbortController, setTimeout, clearTimeout,
      document: { getElementById: () => null, querySelector: () => null, addEventListener() {} },
      history: { replaceState() {} }, setInterval() {}, localStorage: storage, sessionStorage: storage,
      location: { search, href: 'https://example.org/vanlife/' + search }, fetch,
    });
    vm.runInContext(SRC, ctx);
    const mp = G.MP;
    mp.setOn = (v: boolean) => { mp.on = v; };
    mp.shown = 0;
    mp.open = () => { mp.shown++; };
    await mp.boot();
    return mp;
  };
  return { run, calls, fail, stats, srv, hellos, store };
}

describe('好友内测：断网和页面生命周期', () => {
  it('普通开局和格式不对的邀请不连好友服务，有效码过期后不留在会话里', async () => {
    const { run, calls } = session();
    await run();
    await run('?invite=bad');
    expect(calls).toEqual([]);
    const mp = await run('?invite=0000000000');
    expect(mp.invite).toBeNull();
    expect(mp.inviteError).toContain('过期');
    expect((await run()).invite).toBeNull();
    expect(calls).not.toContain('accept');
  });

  it('预览断网不能跳过确认，刷新后可继续', async () => {
    const { run, fail, calls } = session();
    fail.add('preview');
    const mp = await run('?invite=ABCDEFGHJK&c=1.high.0');
    await mp.accept();
    expect(calls).not.toContain('accept');
    expect(mp.invite.card).toBeUndefined();
    fail.clear();
    await mp.pull();
    expect(mp.invite.card.name).toBe(42);
    expect(mp.offline).toBe(false);
  });

  it('只相信服务器预览，刷新不丢邀请，关闭后不每秒重弹，接受失败可重试', async () => {
    const { run, fail, calls } = session();
    const first = await run('?invite=ABCDEFGHJK&c=1.high.0');
    expect(first.invite.card.name).toBe(42);
    const mp = await run();
    expect(mp.invite.code).toBe('ABCDEFGHJK');
    mp.tick(1);
    mp.tick(1);
    expect(mp.shown).toBe(1);
    fail.add('accept');
    await mp.accept();
    expect(mp.invite.code).toBe('ABCDEFGHJK');
    fail.clear();
    await mp.accept();
    expect((await run()).invite).toBeNull();
    expect(calls.filter(k => k === 'accept')).toHaveLength(2);
  });

  it('接受邀请只计一次：回包丢失后重试照计，本来就是好友的不计', async () => {
    const a = session();
    const mp = await a.run('?invite=ABCDEFGHJK');
    a.fail.add('accept');
    await mp.accept();
    expect(a.stats).not.toContain('vl_mp_accept');
    a.fail.clear();
    a.srv.already = true;
    a.srv.friends = [{ pid: 'p1' }];
    await mp.accept();
    expect(a.stats.filter(e => e === 'vl_mp_accept')).toHaveLength(1);

    const b = session();
    b.srv.already = true;
    b.srv.friends = [{ pid: 'p1' }];
    const old = await b.run('?invite=ABCDEFGHJK');
    b.fail.add('accept');
    await old.accept();
    b.fail.clear();
    await old.accept();
    expect(b.stats).not.toContain('vl_mp_accept');
  });

  it('接受没等到回音就刷新页面：重试成功仍计一次', async () => {
    const a = session();
    const mp = await a.run('?invite=ABCDEFGHJK');
    a.fail.add('accept');
    await mp.accept();
    a.fail.clear();
    a.srv.already = true;
    a.srv.friends = [{ pid: 'p1' }];
    const next = await a.run();
    await next.accept();
    expect(a.stats.filter(e => e === 'vl_mp_accept')).toHaveLength(1);
    expect(a.store.has('vanilo.mpTried')).toBe(false);
  });

  it('注册没等到回音：刷新后用同一个身份重试并换发恢复码；成功后不再带', async () => {
    const a = session();
    a.fail.add('hello');
    const mp = await a.run('?mp=1');
    expect(mp.on).toBe(false);
    expect(a.store.has('vanilo.pid')).toBe(false);
    await mp.hello();
    a.fail.clear();
    const next = await a.run('?mp=1');
    expect(next.on).toBe(true);
    expect(new Set(a.hellos.map(h => h.auth)).size).toBe(1);
    expect(a.hellos.map(h => h.body.newCode)).toEqual([undefined, true, true]);
    expect(next.local().recovery).toBe('0123456789AB');
    expect(next.local().pend).toBe(undefined);
    await next.setAllow(true);
    expect(a.hellos.at(-1).body.newCode).toBe(undefined);
  });

  it('同步临时失败保留状态，重连能恢复，开关写失败不保存为已允许', async () => {
    const { run, fail } = session();
    const mp = await run('?mp=1');
    const last = mp.data;
    fail.add('state');
    await mp.pull();
    expect(mp.on).toBe(true);
    expect(mp.data).toBe(last);
    fail.clear();
    mp.tick(61);
    await mp.syncing;
    expect(mp.data).not.toBe(last);
    fail.add('hello');
    await mp.setAllow(true);
    expect(mp.local().allow).toBe(false);
    fail.clear();
    await mp.setAllow(true);
    expect(mp.local().allow).toBe(true);
  });

  it('操作与旧拉取重叠，等到操作后的新状态再结束', async () => {
    const { run, calls } = session();
    const mp = await run('?mp=1');
    const previous = mp.pull();
    await mp.setAllow(true);
    await previous;
    expect(calls.filter(k => k === 'state')).toHaveLength(3);
    expect(mp.data.me.allowVisit).toBe(true);
  });

  it('收据区分中途折返和确实到过的短暂停留', () => {
    const mp = load();
    const rc = { vid: 'abcd', role: 'host', guestCard: { name: 2 }, hostCard: { name: 1 }, treat: 'tea', end: 10, arrive: null as number | null, reason: 'guest_back', stayMin: 0 };
    mp.local().receipts.push(rc);
    expect(mp.bookPage()).toContain('未到达');
    expect(mp.bookPage()).not.toContain('来坐了坐');
    rc.arrive = 9;
    expect(mp.bookPage()).toContain('不到 1 分钟');
    expect(mp.bookPage()).not.toContain('未到达');
  });
});

describe('v0.12.2 离开营地也要报到', () => {
  it('在营地里每 60 秒拉一次；开出营地后每 5 分钟一次，短于服务端判「离开」的 10 分钟；后台页面不拉', () => {
    const G: Any = { EN: false, SANDBOX: false, VAN: { VARIANTS: [] }, PAINTS: [], S: {}, UI: {}, playing: true, Me: { mode: 'drive' }, Car: { x: 0, z: 0 }, W: { inCamp: () => false } };
    const document: Any = { hidden: false };
    vm.runInContext(SRC, vm.createContext({ G, document, tt: (zh: string) => zh, crypto: globalThis.crypto, localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, location: { search: '' } }));
    const MP = G.MP;
    let n = 0;
    MP.pull = () => { n++; MP.pollT = 0; };
    MP.on = true;
    const run = (sec: number) => { n = 0; MP.pollT = 0; for (let i = 0; i < sec; i++) MP.tick(1); return n; };
    expect(run(599)).toBe(1);
    G.W.inCamp = () => true;
    expect(run(599)).toBe(9);
    // 人走出营地、车还停在营地里：照样每 60 秒
    G.Me = { mode: 'walk', x: 500, z: 0 };
    G.W.inCamp = (x: number) => x < 100;
    expect(run(599)).toBe(9);
    document.hidden = true;
    expect(run(900)).toBe(0);
  });
});
