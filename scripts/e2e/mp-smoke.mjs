// 好友（多人在线 M1 客户端，#236）冒烟：两个浏览器上下文分别当甲（营主）、乙（来客），把 /api/mp/* 拦下来，
// 转给 functions/_mp/core.js 的真实现（数据库是 Node 自带 node:sqlite 的内存库，表结构读 functions/schema.sql），服务端时间由这里拨。
// 链路：邀请 → 接受 → 请来坐坐 → 推进到开始，甲那边 g3 出现好友车和三角旗 → 推进到结束，双方各 1 张收据、来访号相同；
// 乙在来访途中打开游戏 → 车「刚回来」；拉黑以后 g3 恢复本地 NPC 车；接口 404 时找不到任何「好友」入口；请求和本机存储里没有统计 ID。
// 由 vanlife-smoke.mjs 末尾调用；也可以单独跑：node scripts/e2e/mp-smoke.mjs [地址]
import { readFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { handle } from '../../functions/_mp/core.js';

const MIN = 60_000, HOUR = 60 * MIN;
const AID = '3f2c9a7e-1b4d-4c8e-9f00-1234567890ab';   // 假的统计 ID：先写进本机，最后检查它没跟着任何好友请求出去

/** 内存 D1：prepare / bind / first / all / run / batch（与 tests/helpers/d1.ts 同一做法） */
function fakeD1(schema) {
  const db = new DatabaseSync(':memory:'); db.exec(schema);
  const make = (sql, args = []) => ({
    bind: (...a) => make(sql, a),
    async first() { const r = db.prepare(sql).get(...args); return r ? { ...r } : null; },
    async all() { return { results: db.prepare(sql).all(...args).map((r) => ({ ...r })) }; },
    async run() { return this.exec(); },
    exec() { const r = db.prepare(sql).run(...args); return { meta: { changes: Number(r.changes) } }; },
  });
  return {
    prepare: (sql) => make(sql),
    async batch(stmts) { db.exec('BEGIN'); try { const out = stmts.map((s) => s.exec()); db.exec('COMMIT'); return out; } catch (e) { db.exec('ROLLBACK'); throw e; } },
  };
}

export async function mpSmoke({ browser, url, step, expect, errors, steps, out }) {
  const schema = readFileSync(new URL('../../functions/schema.sql', import.meta.url), 'utf8');
  const DB = fakeD1(schema), clock = { now: Date.UTC(2026, 11, 12, 2, 0, 0) }, sent = [];
  let loseAcceptReply = true;
  const mkCtx = async (name, mode, viewport) => {
    const ctx = await browser.newContext({ viewport: viewport || { width: 1280, height: 800 }, locale: 'zh-CN' });
    await ctx.addInitScript((aid) => { try { if (!localStorage.getItem('ce.analytics.aid')) localStorage.setItem('ce.analytics.aid', aid); } catch (e) { /* 无痕 */ } }, AID);
    await ctx.route('**/fonts.googleapis.com/**', (r) => r.abort());
    await ctx.route('**/api/mp/**', async (route) => {
      const req = route.request(), body = req.postData() || undefined;
      const rec = { who: name, method: req.method(), url: req.url(), body: body || '', auth: req.headers().authorization || '' }; sent.push(rec);
      if (mode === 'off') return route.fulfill({ status: 404, contentType: 'application/json', body: '{"error":"off"}' });
      const headers = { Origin: new URL(req.url()).origin };
      if (req.headers().authorization) headers.Authorization = req.headers().authorization;
      const res = await handle({ request: new Request(req.url(), { method: req.method(), headers, body: req.method() === 'GET' ? undefined : body }), env: { MP_ENABLED: 'on', DB } }, { now: clock.now, rand: () => 0.5 });
      rec.status = res.status;   // #216：失败时列出最近几次请求的结果
      // 乙第一次确认时模拟服务端已提交但回包丢失，第二次必须只确认同一好友关系。
      if (loseAcceptReply && name === '乙' && req.url().endsWith('/accept') && res.status === 200) {
        loseAcceptReply = false; return route.abort('failed');
      }
      await route.fulfill({ status: res.status, contentType: 'application/json', body: await res.text() });
    });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(`pageerror(好友·${name}): ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(`console.error(好友·${name}): ${m.text()}`); });
    return { ctx, page };
  };
  const start = async (p, q) => { await p.goto(url + q); await p.waitForFunction(() => typeof G !== 'undefined' && !!document.getElementById('goStart'), null, { timeout: 30000 }); await p.click('#goStart'); await p.waitForTimeout(300); };
  const waitOn = (p) => p.waitForFunction(() => G.MP && G.MP.on && !!document.getElementById('bFriends'), null, { timeout: 15000 });
  const pull = (p) => p.evaluate(() => G.MP.pull());
  const shot = (p, n) => p.screenshot({ path: join(out, n + '.png') });

  const A = await mkCtx('甲'), B = await mkCtx('乙', null, { width: 390, height: 844 });
  const fits = p => p.evaluate(() => {
    const sheet = document.getElementById('sheet');
    return sheet.scrollWidth <= sheet.clientWidth + 1;
  });
  const friends = async p => {
    // 手机点「?」展开；电脑点「?」是操作说明，要移上去才展开（先移开，保证触发一次进入）
    if (p.viewportSize().width <= 760) { if (!(await p.locator('#bFriends').isVisible())) await p.click('#bMore'); }
    else { await p.mouse.move(5, 400); await p.hover('#bMore'); await p.waitForTimeout(500); }
    await p.click('#bFriends');
  };
  let link = '', nameA = '', nameB = '', vid1 = '';

  await step('好友（#236）：甲带 ?mp=1 打开，注册拿到恢复码，右上角出现「好友」；本机玩家 ID 与统计 ID 分开', async () => {
    await start(A.page, '?mp=1'); await waitOn(A.page);
    const r = await A.page.evaluate(() => ({ pid: localStorage.getItem('vanilo.pid'), loc: JSON.parse(localStorage.getItem('vanilo.mp')), btn: document.getElementById('bFriends').textContent, name: G.MP.campName(G.MP.local().name) }));
    expect(/^[0-9a-f]{32}$/.test(r.pid), '玩家 ID 格式不对 ' + r.pid);
    expect(/^[0-9A-HJKMNP-TV-Z]{12}$/.test(r.loc.recovery), '没有拿到 12 位恢复码 ' + JSON.stringify(r.loc));
    expect(r.btn === '好友', '没有「好友」按钮'); nameA = r.name;
  });
  await step('好友（#236）：甲生成邀请链接（截图：好友面板 电脑 / 手机竖屏）', async () => {
    // 「?」旁边单独的邀请入口（用户 2026-12-27）：平时就看得见，不压住「?」和状态栏；菜单展开时让开；点开就看得到邀请链接
    const entry = p => p.evaluate(() => { const z = s => document.querySelector(s).getBoundingClientRect(), i = z('#bInvite'), q = z('#btns'), t = Math.max(...[...document.querySelectorAll('#stats .chip')].map(e => e.getBoundingClientRect().right)); return { gapQ: q.left - i.right, gapS: i.left - t, w: i.width, h: i.height, op: getComputedStyle(document.querySelector('#bInvite')).opacity }; });
    const fade = (op, msg) => A.page.waitForFunction(v => getComputedStyle(document.querySelector('#bInvite')).opacity === v, op, { timeout: 10000 }).catch(() => { throw new Error(msg); });   // CI 机器慢时淡出不止 0.5 秒，等结果，不等固定时间
    await A.page.mouse.move(5, 400); await fade('1', '平时看不见邀请入口');
    const e1 = await entry(A.page); expect(e1.gapQ >= 0 && e1.gapS >= 0 && e1.h >= 40 && e1.op === '1', '电脑上邀请入口被压住 ' + JSON.stringify(e1)); await shot(A.page, '89-mp-invite-entry');
    await A.page.hover('#bMore'); await fade('0', '菜单展开时邀请入口没让开'); await A.page.mouse.move(5, 400); await fade('1', '菜单收起后邀请入口没回来');
    for (const [w, h] of [[360, 640], [390, 844], [844, 390]]) { await A.page.setViewportSize({ width: w, height: h }); await A.page.waitForTimeout(300); const e = await entry(A.page); expect(e.gapQ >= 0 && e.gapS >= 0 && e.w >= 44 && e.h >= 44, w + '×' + h + ' 邀请入口被压住或太小 ' + JSON.stringify(e)); await shot(A.page, '89-mp-invite-entry-' + w); }
    await A.page.setViewportSize({ width: 1280, height: 800 }); await A.page.waitForTimeout(300);
    await A.page.click('#bInvite'); const seen = await A.page.evaluate(() => { const b = document.getElementById('mpInvite').getBoundingClientRect(); return b.bottom < innerHeight; }); expect(seen, '点开后要滚动才看得到「生成邀请链接」');
    await A.page.click('#mpInvite');
    await A.page.waitForFunction(() => !!document.querySelector('.mplink input'), null, { timeout: 10000 });
    link = await A.page.evaluate(() => document.querySelector('.mplink input').value);
    expect(await A.page.evaluate(() => G.Away.sent.filter(e => e === 'vl_mp_invite').length) === 1, '生成邀请没记一次 vl_mp_invite（#252）');
    expect(/\?invite=[0-9A-HJKMNP-TV-Z]{10}&c=\d+\.[a-z]+\.\d+$/.test(link), '邀请链接格式不对 ' + link);
    await A.page.waitForTimeout(200); await shot(A.page, '90-mp-panel');
    await A.page.setViewportSize({ width: 390, height: 844 }); await A.page.evaluate(() => G.MP.open()); await A.page.waitForTimeout(300); await shot(A.page, '91-mp-panel-mobile');
    await A.page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true }));
    await A.page.click('[data-copy]');
    expect(await A.page.evaluate(() => {
      const input = document.querySelector('.mplink input');
      return input.selectionStart === 0 && input.selectionEnd === input.value.length && document.querySelector('.mplink [role=status]').textContent.includes('手动复制');
    }), '无法写剪贴板时，应选中整条链接并显示手动复制的提示');
    await A.page.setViewportSize({ width: 1280, height: 800 }); await A.page.evaluate(() => G.UI.close());
  });
  await step('好友（#236）：乙打开邀请链接，出发后先看到甲的营地名片，点「接受」，互为好友；乙打开「允许我的车去好友营地」（默认关）', async () => {
    const u = new URL(link); u.searchParams.set('c', '99999.fake.99');
    await B.page.goto(url + u.search); await waitOn(B.page);
    expect((await B.page.locator('#sheet.garage .lead').textContent()).includes(nameA), '车库里没提示好友邀请');
    await B.page.click('#goStart');
    await B.page.waitForFunction(() => G.UI.modal === 'friends' && !!document.getElementById('mpAccept'), null, { timeout: 10000 });
    const card = await B.page.evaluate(() => document.querySelector('.mpinv h4').textContent);
    expect(card.includes(nameA), '邀请卡片上不是甲的营地名 ' + card + ' / ' + nameA);
    expect(!(await B.page.evaluate(() => location.search.includes('invite'))), '地址栏的邀请码没清掉，刷新会再问一次');
    expect(await fits(B.page), '390px 邀请面板横向溢出');
    await shot(B.page, '94-mp-invite-mobile');
    await B.page.click('#xClose'); await B.page.waitForTimeout(1300);
    expect(!(await B.page.locator('#mpAccept').isVisible()), '关闭后邀请又自动弹出');
    await friends(B.page);
    await B.page.setViewportSize({ width: 320, height: 568 });
    expect(await fits(B.page), '320px 邀请面板横向溢出');
    await B.page.click('#mpAccept');
    await B.page.waitForSelector('#mpBody [role=alert]', { timeout: 15000 });
    expect(!loseAcceptReply && await B.page.locator('#mpAccept').isVisible(), '回包丢失后无法重试');
    await B.page.click('#mpAccept');
    await B.page.waitForFunction(() => !G.MP.writing && !G.MP.invite && G.MP.data.friends.length === 1, null, { timeout: 15000 });
    expect(await fits(B.page) && !await B.page.evaluate(() => sessionStorage.getItem('vanilo.pendingInvite')), '接受后布局溢出或邀请码仍在');
    await shot(B.page, '95-mp-friends-small');
    await pull(A.page); await friends(A.page);
    expect(await A.page.locator('[data-visit]').isDisabled() && (await A.page.locator('#mpFriends').textContent()).includes('已经是好友了'), '甲没有看到不能请车的原因');
    expect(await B.page.evaluate(() => G.Away.sent.filter(e => e === 'vl_mp_accept').length) === 1, '接受邀请没记一次 vl_mp_accept（#252）');
    expect(!(await B.page.evaluate(() => document.getElementById('mpAllow').checked)), '「允许我的车去好友营地」默认不是关的');
    await B.page.check('#mpAllow'); await B.page.waitForFunction(() => G.MP.data.me.allowVisit === true, null, { timeout: 10000 });
    nameB = await B.page.evaluate(() => G.MP.campName(G.MP.local().name));
  });
  await step('好友（#236）：甲在好友列表里点「请来坐坐」，选「留一壶茶」；乙离开游戏，推进到开始：甲的 3 号位停着乙的车、挂三角旗，走近才出现「托管中」名字牌（截图）', async () => {
    await A.page.click('#mpRefresh');
    await A.page.waitForFunction(() => !G.MP.writing && document.querySelector('[data-visit]:enabled'), null, { timeout: 15000 });
    expect(await A.page.locator('#mpFriends .mpf h4').first().textContent() === nameB, '甲的好友列表里没有乙');
    await A.page.click('[data-visit]'); await A.page.click('[data-treat="tea"]');
    await A.page.waitForFunction(() => (G.MP.data.visits || []).length === 1, null, { timeout: 10000 });
    await A.page.waitForSelector('[data-vstate="pending"]');
    expect(await A.page.locator('[data-visit]').isDisabled(), '已预留车位还能重复请车');
    const v = await A.page.evaluate(() => G.MP.data.visits[0]); vid1 = v.vid;
    expect(v.state === 'pending' && v.treat === 'tea' && v.slot === 'g3', '来访不对 ' + JSON.stringify(v));
    // 待出发时 g3 不生成本地 NPC 车
    const hold = await A.page.evaluate(() => { G.UI.close(); const e = G.Guests.list.find(e => e.p.id === 'g3'); e.st = 'empty'; e.g = null; e.t = 0; G.Guests.update(0.05); G.Guests.forceArrive(); G.Guests.update(0.05); return { st: e.st, friend: e.friend || null }; });
    expect(hold.st === 'empty', '待出发时 3 号位来了本地 NPC 车 ' + JSON.stringify(hold));
    await B.page.close();   // 乙离开游戏
    clock.now += 11 * MIN; await pull(A.page);
    await friends(A.page);
    expect((await A.page.locator('[data-vstate="travel"]').textContent()).includes('29 分钟'), '在途时间没有按服务端时间显示');
    await A.page.click('#xClose');
    clock.now += 30 * MIN; await pull(A.page);
    const r = await A.page.evaluate(() => { const S = G.S; S.clock = 10.5; const e = G.Guests.list.find(e => e.p.id === 'g3'); for (let i = 0; i < 1200 && e.st !== 'parked'; i++) G.Guests.update(0.05); for (let i = 0; i < 60; i++) G.Guests.update(0.05);
      if (G.MP.flag) G.MP.flag.fn();   // 三角旗 / 名字牌的字由标签的 fn 在渲染帧里写；上面是同步推进、中间不出帧，车停好后有没有赶上一帧是竞态（#249 CI 偶发空字）。这里替渲染循环走一次，与正常一帧等价
      return { st: e.st, friend: e.friend, name: e.g && e.g.name, variant: e.g && e.g.variant, flag: G.MP.flag && G.MP.flag.el.textContent, plate: G.MP.plate && G.MP.plate.el.textContent, vis: G.MP.data.visits[0].state }; });
    steps.push('  #236 甲的 3 号位：' + JSON.stringify(r));
    expect(r.vis === 'parked' && r.st === 'parked' && r.friend === vid1 && r.name === nameB, '3 号位没停上乙的车 ' + JSON.stringify(r));
    expect(r.flag === nameB.charAt(0) && r.plate === nameB + ' · 托管中', '三角旗 / 名字牌不对 ' + JSON.stringify(r));
    // 远处：只有三角旗；走近：名字牌也出来
    const vis = (near) => A.page.evaluate(async (near) => { const Me = G.Me, e = G.Guests.list.find(e => e.p.id === 'g3'); if (Me.mode === 'drive') Me.exitVan(); for (let k = 0; k < 200 && Me.tr; k++) Me.trTick(0.05, { th: 0, st: 0 });
      Me.mode = 'walk'; Me.x = e.x + (near ? 9 : 26); Me.z = e.z - (near ? 1.5 : 4); Me.y = Me.groundY(Me.x, Me.z); Me.yaw = Math.atan2(e.x - Me.x, e.z - Me.z); G.Cam.mode = 1; G.Cam.look = 0; G.Cam.lookP = 0.12; G.Cam.snap = true;   // 第一人称：站着的你看过去
      await new Promise(r => setTimeout(r, 450)); const p = G.MP.flag.fn(), sc = p && G.R.project(p[0], p[1], p[2]);
      return { flag: G.MP.flag.el.style.display !== 'none', plate: G.MP.plate.el.style.display !== 'none', d: p && +Math.hypot(p[0] - G.Me.x, p[2] - G.Me.z).toFixed(1), sc: sc && sc.map(v => Math.round(v)), modal: G.UI.modal, mode: G.Me.mode }; }, near);
    const far = await vis(false), near = await vis(true);
    expect(far.flag && !far.plate, '远处应只看到三角旗 ' + JSON.stringify(far));
    expect(near.flag && near.plate, '走近没有名字牌 ' + JSON.stringify(near));
    await shot(A.page, '92-mp-g3-friend'); await A.page.evaluate(() => { G.Cam.mode = 0; });
    // 托管中：不能招手对话
    const wave = await A.page.evaluate(() => { const e = G.Guests.list.find(e => e.p.id === 'g3'); G.Me.wave = 0; G.Me.x = e.cx + 2; G.Me.z = e.cz; const g0 = e.greeted; G.Me.doWave(); return { greeted: e.greeted, g0, invite: !!e.invite }; });
    expect(!wave.greeted && !wave.invite, '好友车主能被招手 / 发邀请 ' + JSON.stringify(wave));
    const pr = await A.page.evaluate(async () => { for (const e of G.Guests.list) if (!e.friend) { e.st = 'empty'; e.g = null; e.t = 9999; } G.UI.hudT = 0; await new Promise(r => setTimeout(r, 500)); return [...document.querySelectorAll('#prompt .pr')].map(x => x.textContent).join(' | '); });   // 别的车位清空，只剩好友车
    expect(!/招手/.test(pr), '好友车旁还提示招手 ' + pr);
  });
  await step('好友（#236）：推进到结束，好友车开走；甲、乙各 1 张收据、来访号相同；乙打开游戏时有归来提示；路书「好友来访」页（截图）', async () => {
    clock.now += 4 * HOUR + MIN; await pull(A.page);
    const r = await A.page.evaluate(() => { const e = G.Guests.list.find(e => e.p.id === 'g3'); let left = false; for (let i = 0; i < 2400 && e.st !== 'empty'; i++) { G.Guests.update(0.05); if (e.st === 'leaving') left = true; }
      return { st: e.st, left, friend: e.friend || null, rc: G.MP.local().receipts }; });
    expect(r.left && r.st === 'empty' && !r.friend, '来访结束后好友车没开走 ' + JSON.stringify({ st: r.st, left: r.left }));
    expect(r.rc.length === 1 && r.rc[0].vid === vid1 && r.rc[0].role === 'host' && r.rc[0].reason === 'done' && r.rc[0].stayMin === 240 && r.rc[0].treat === 'tea', '甲的收据不对 ' + JSON.stringify(r.rc));
    B.page = await B.ctx.newPage(); B.page.on('pageerror', (e) => errors.push(`pageerror(好友·乙): ${e.message}`));
    await B.page.addInitScript(() => {
      const key = 'manmankai.save.v1', save = JSON.parse(localStorage.getItem(key));
      if (save) { save.lastSeen = Date.now() - 4 * 60 * 60 * 1000; localStorage.setItem(key, JSON.stringify(save)); }
    });
    await start(B.page, ''); await waitOn(B.page);
    await B.page.waitForFunction(() => G.MP.local().receipts.length === 1, null, { timeout: 10000 });
    const b = await B.page.evaluate(() => ({ rc: G.MP.local().receipts, toast: G.MP.said.join(' | ') }));
    expect(b.rc[0].vid === vid1 && b.rc[0].role === 'guest' && b.rc[0].postcard && b.rc[0].postcard === r.rc[0].postcard, '乙的收据不对 ' + JSON.stringify(b.rc));
    expect(b.toast.includes('你的车去「' + nameA + '」坐了 4 小时'), '乙那边没有归来提示 ' + b.toast);
    await friends(A.page);
    expect((await A.page.locator('#mpBook').textContent()).includes('新收据'), '没有新收据提示');
    await A.page.click('#mpBook');
    expect(!(await A.page.evaluate(() => G.MP.local().unread)), '读后未清除提示');
    const t = await A.page.evaluate(() => document.getElementById('mpReceipts').textContent);
    expect(t.includes('「' + nameB + '」来坐了坐') && t.includes('停了 4 小时') && t.includes('你准备了：留一壶茶') && t.includes(vid1.slice(0, 8)), '甲的「好友来访」页不对 ' + t);
    // 用户 2026-12-28：收据上有好友的样子和车型
    const who = await A.page.evaluate(() => { const w = document.querySelector('#mpReceipts .mpwho'), im = w && w.querySelector('img'); return { img: im ? im.naturalWidth : 0, van: !!(w && w.querySelector('svg.vstk')), name: w ? w.querySelector('small').textContent : '' }; }); expect(who.img > 0 && who.van && /房车$/.test(who.name), '收据上没有好友的样子和车型 ' + JSON.stringify(who));
    const seen = await A.page.evaluate(() => { G.UI.openBook(7); return { n: G.Away.sent.filter(e => e === 'vl_mp_receipt_view').length, kept: JSON.parse(localStorage.getItem('vanilo.mp')).receipts.every(r => r.viewed) }; });
    expect(seen.n === 1 && seen.kept, '一张收据翻两次应只记一次 vl_mp_receipt_view（#252） ' + JSON.stringify(seen));
    // 路书这一页也能开关「允许我的车去好友营地」，并能去好友面板（用户 2026-12-27 找不到勾选）
    const allow0 = await A.page.evaluate(() => G.MP.data.me.allowVisit);
    for (const want of [!allow0, allow0]) {
      await A.page.click('#bookBody #mpAllow');
      await A.page.waitForFunction((w) => !G.MP.writing && G.MP.data.me.allowVisit === w && G.UI.modal === 'book' && !document.getElementById('mpAllow').disabled && document.getElementById('mpAllow').checked === w, want, { timeout: 10000 });
    }
    await shot(A.page, '93-mp-book');
    await A.page.click('#mpGo'); expect(await A.page.evaluate(() => G.UI.modal === 'friends' && !!document.getElementById('mpInvite')), '「请朋友来坐坐」没打开好友面板');
    await A.page.click('#mpBook');
    // 有离线画册时先读画册里的入口，不能穿过画册点击右上角。
    await B.page.click('#mpRead');
    expect(await fits(B.page) && await B.page.evaluate(() => {
      const book = document.getElementById('bookBody');
      return book.scrollWidth <= book.clientWidth + 1 && !G.MP.local().unread;
    }), '来客收据横向溢出或读后未清除提示');
    await shot(B.page, '96-mp-receipt-mobile');
    const tb = await B.page.evaluate(() => document.getElementById('mpReceipts').textContent);
    expect(tb.includes('你的车去了「' + nameA + '」') && tb.includes('「' + nameA + '」给你留了一壶茶') && tb.includes(vid1.slice(0, 8)), '乙的「好友来访」页不对 ' + tb);
    await B.page.evaluate(() => G.UI.close()); await A.page.evaluate(() => G.UI.close());
  });
  await step('好友（#236）：第二次来访途中乙打开游戏，车「刚从 <营地名> 回来」，收据按实际时长；甲那边好友车开走', async () => {
    await A.page.evaluate(() => G.MP.visit(G.MP.data.friends[0].pid, 'none'));
    await B.page.close(); clock.now += 40 * MIN + 25 * MIN; await pull(A.page);   // 乙最后在线 + 10 分钟出发 + 30 分钟路程 = 到达；再过 25 分钟乙回来
    expect(await A.page.evaluate(() => G.MP.data.visits[0] && G.MP.data.visits[0].state) === 'parked', '第二次来访没停上');
    // 甲也关掉网页、几小时后重开：合着的画册后面，3 号位上已经是乙的车，不是离线回放塞进来的本地车（2026-12-25 真实验收发现）
    await A.page.close(); A.page = await A.ctx.newPage(); A.page.on('pageerror', (e) => errors.push(`pageerror(好友·甲): ${e.message}`));
    await A.page.addInitScript(() => { if (sessionStorage.getItem('back4h')) return; sessionStorage.setItem('back4h', '1'); const k = 'manmankai.save.v1', s = JSON.parse(localStorage.getItem(k)); s.lastSeen = Date.now() - 4 * 3600e3; localStorage.setItem(k, JSON.stringify(s)); });
    await start(A.page, ''); await waitOn(A.page); await A.page.waitForFunction(() => !!G.MP.data && !G.MP.busy, null, { timeout: 15000 });
    const seat = await A.page.evaluate(() => { const e = G.Guests.list.find(e => e.p.id === 'g3'); return { modal: G.UI.modal, st: e.st, friend: e.friend, vid: G.MP.data.visits[0].vid }; });
    expect(seat.modal === 'return' && seat.st === 'parked' && seat.friend === seat.vid, '甲重开后 3 号位不是乙的车 ' + JSON.stringify(seat)); await A.page.click('#goBack');
    B.page = await B.ctx.newPage(); B.page.on('pageerror', (e) => errors.push(`pageerror(好友·乙): ${e.message}`));
    await start(B.page, ''); await waitOn(B.page);
    await B.page.waitForFunction(() => G.MP.local().receipts.length === 2, null, { timeout: 10000 });
    const b = await B.page.evaluate(() => ({ rc: G.MP.local().receipts[0], toast: G.MP.said.join(' | ') }));
    expect(b.rc.reason === 'guest_back' && b.rc.stayMin === 25, '乙的「刚回来」收据不对 ' + JSON.stringify(b.rc));
    expect(b.toast.includes('你的车刚从「' + nameA + '」回来，在那儿停了 25 分钟'), '乙那边没有「刚回来」提示 ' + b.toast);
    await pull(A.page);
    expect(await A.page.evaluate(() => G.MP.local().receipts.length === 2 && G.MP.data.visits.length === 0), '甲那边第二次来访没结束');
  });
  await step('好友（#236）：第三次来访停着时甲拉黑乙：好友车开走、好友列表清空，3 号位恢复本地 NPC 车', async () => {
    await B.page.close(); clock.now += 24 * HOUR;   // 同一对好友每天最多 2 次：换到第二天
    await A.page.evaluate(() => G.MP.visit(G.MP.data.friends[0].pid, 'fire'));
    clock.now += 41 * MIN; await pull(A.page);
    // 两次来访之间 3 号位可能先停了一辆本地车：它会先开走，好友车再进来，所以要等到「停着的是好友」
    const r0 = await A.page.evaluate(() => { const e = G.Guests.list.find(e => e.p.id === 'g3'); for (let i = 0; i < 4800 && !(e.st === 'parked' && e.friend); i++) G.Guests.update(0.05); return { st: e.st, friend: !!e.friend }; });
    expect(r0.st === 'parked' && r0.friend, '第三次来访没停上 ' + JSON.stringify(r0));
    await A.page.evaluate(() => G.MP.act('POST', 'block', { target: G.MP.data.friends[0].pid }));
    const r = await A.page.evaluate(() => { const e = G.Guests.list.find(e => e.p.id === 'g3'); for (let i = 0; i < 2400 && e.st !== 'empty'; i++) G.Guests.update(0.05);
      const was = { st: e.st, friend: e.friend || null, friends: G.MP.data.friends.length, hold: G.MP.slotHold('g3') };
      e.t = 0; for (let i = 0; i < 4 && e.st === 'empty'; i++) G.Guests.update(0.05); return Object.assign(was, { after: e.st, npc: !!e.g && !e.g.friend, rc: G.MP.local().receipts[0] }); });
    steps.push('  #236 拉黑后 3 号位：' + JSON.stringify({ st: r.st, after: r.after, npc: r.npc, reason: r.rc.reason }));
    expect(r.st === 'empty' && !r.friend && r.friends === 0 && !r.hold, '拉黑后好友车没走 ' + JSON.stringify(r));
    expect(r.after === 'arriving' && r.npc, '拉黑后 3 号位没恢复本地 NPC 车 ' + JSON.stringify(r));
    expect(r.rc.reason === 'block', '拉黑时停着的来访没照常写收据 ' + JSON.stringify(r.rc));
  });
  await step('好友（#236）：恢复码找回：换一台设备（新上下文）输入甲的恢复码，回到甲的玩家 ID', async () => {
    const code = await A.page.evaluate(() => G.MP.local().recovery), pidA = await A.page.evaluate(() => G.MP.pid());
    const C = await mkCtx('甲换设备'); await start(C.page, '?mp=1'); await waitOn(C.page);
    expect(await C.page.evaluate(() => G.MP.pid()) !== pidA, '新设备一开始就是甲的 ID');
    // #216（main eb2f130 第 1 次运行这里 10 秒超时）：waitOn 在 hello 拿到 200、setOn(true) 时就返回了，hello 后面那次拉取可能还在路上；
    // 它回来时面板开着就重画，以前会把刚填进输入框的恢复码清掉，点「找回」发出去的是空码（400 bad_code），pid 永远不会变。
    // 现在重画会保留输入框（mp.js open）。这里先填好、再手动拉取一次让面板重画，确认码还在，再点找回——不再靠时序碰运气
    const typed = code.slice(0, 4) + '-' + code.slice(4).toLowerCase();
    await C.page.evaluate(() => G.MP.open()); await C.page.fill('#mpRecIn', typed);
    await C.page.waitForFunction(() => !G.MP.busy, null, { timeout: 10000 }); await pull(C.page);
    const kept = await C.page.evaluate(() => ({ modal: G.UI.modal, v: (document.getElementById('mpRecIn') || {}).value }));
    expect(kept.modal === 'friends' && kept.v === typed, '好友面板重画后输入框里的恢复码没了 ' + JSON.stringify(kept));
    await C.page.click('#mpRecover');
    try { await C.page.waitForFunction((p) => G.MP.pid() === p, pidA, { timeout: 15000 }); }
    catch (err) {
      const dg = await C.page.evaluate(() => ({ pid: G.MP.pid(), on: G.MP.on, busy: G.MP.busy, modal: G.UI.modal, recIn: (document.getElementById('mpRecIn') || {}).value, toasts: [...document.querySelectorAll('#plist .toast')].map(t => t.textContent).slice(-3) }));
      const last = sent.filter(s => s.who === '甲换设备').slice(-4).map(s => s.method + ' ' + new URL(s.url).pathname.replace(/^.*\/api\/mp\//, '') + ' → ' + (s.status || '…') + (/recover/.test(s.url) ? ' ' + s.body.replace(/"secret":"[0-9a-f]+"/, '"secret":"…"') : ''));
      throw new Error('恢复码找回后玩家 ID 没变成甲的：' + err.message.split('\n')[0] + ' ' + JSON.stringify({ pidA, dg, last }));
    }
    // 原设备的密钥随之失效：接口 401 → 入口收起
    await A.page.evaluate(() => G.MP.pull()); expect(!(await A.page.evaluate(() => G.MP.on)), '恢复码找回后旧设备还能用旧密钥');
    // 删除我的在线数据：本机的玩家 ID 删掉、入口收起，本机收据留着
    // #216：确认只有 6 秒，软件渲染下两次 page.click 能隔 10 秒以上，第二次就成了重新确认。先验证过期后按钮的字变回去，再在页面里连点两下
    const lab = () => C.page.evaluate(() => document.getElementById('mpDelete').textContent);
    await C.page.evaluate(() => { G.MP.open(); document.getElementById('mpDelete').click(); }); await C.page.waitForFunction(() => !G.MP.sureDel, null, { timeout: 15000 });
    expect(await lab() === '删除我的在线数据' && await C.page.evaluate(() => G.MP.on), '确认过期后按钮还写着「再点一次」，或数据已经删了 ' + await lab());
    const sure = await C.page.evaluate(() => { document.getElementById('mpDelete').click(); const t = document.getElementById('mpDelete').textContent; document.getElementById('mpDelete').click(); return t; });
    expect(/再点一次/.test(sure), '第一次点删除没有要求确认 ' + sure);
    await C.page.waitForFunction(() => !G.MP.on, null, { timeout: 10000 });
    const d = await C.page.evaluate(() => ({ pid: localStorage.getItem('vanilo.pid'), btn: !!document.getElementById('bFriends') }));
    expect(!d.pid && !d.btn, '删除在线数据后本机还留着玩家 ID 或入口 ' + JSON.stringify(d));
    await C.ctx.close();
  });
  await step('好友（#236）：接口 404（MP_ENABLED 没开）时带 ?mp=1 / 邀请链接打开也找不到任何「好友」入口；路书还是 5 页', async () => {
    const O = await mkCtx('关', 'off');
    for (const q of ['?mp=1', '?invite=ABCDEFGHJK&c=1.high.0']) {
      await start(O.page, q); await O.page.waitForTimeout(600);
      const r = await O.page.evaluate(() => { G.UI.openBook(0); const tabs = document.querySelectorAll('#sheet .tabs button').length; G.UI.close(); return { on: G.MP.on, btn: !!document.getElementById('bFriends'), tabs, modal: G.UI.modal, txt: [...document.querySelectorAll('#btns button')].map(b => b.textContent).join(',') }; });
      expect(!r.on && !r.btn && r.tabs === 5 && !/好友/.test(r.txt) && r.modal !== 'friends', '接口 404 时还有好友入口 ' + q + ' ' + JSON.stringify(r));
    }
    expect(sent.some(s => s.who === '关'), '404 场景根本没去问接口');
    await O.ctx.close();
  });
  await step('好友（#236）：所有好友请求与本机存储里都不出现统计 ID', async () => {
    const leak = sent.filter(s => (s.url + s.body + s.auth).includes(AID) || /"aid"/.test(s.body));
    expect(!leak.length, '好友请求里带了统计 ID ' + JSON.stringify(leak.slice(0, 2)));
    const st = await A.page.evaluate(() => (localStorage.getItem('vanilo.mp') || '') + (localStorage.getItem('vanilo.pid') || ''));
    expect(!st.includes(AID), '好友的本机存储里有统计 ID');
    const polls = sent.filter(s => s.who === '甲' && /\/state/.test(s.url)).length;
    steps.push('  #236 请求数：' + sent.length + '（甲拉取 state ' + polls + ' 次）');
  });
  await A.ctx.close(); await B.ctx.close();
}

// 单独跑
if (import.meta.url === new URL(process.argv[1], 'file://').href) {
  const { chromium } = await import('playwright');
  const url = process.argv[2] || 'http://127.0.0.1:4173/vanlife/';
  const out = join(process.env.E2E_ARTIFACTS || 'e2e-artifacts', 'vanlife'); mkdirSync(out, { recursive: true });
  const errors = [], steps = [];
  const browser = await chromium.launch({ ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}), args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const step = async (name, fn) => { try { await fn(); steps.push('✓ ' + name); } catch (e) { steps.push('✗ ' + name + '：' + e.message); } };
  const expect = (c, msg) => { if (!c) throw new Error(msg); };
  await mpSmoke({ browser, url, step, expect, errors, steps, out });
  console.log(steps.join('\n')); if (errors.length) console.log('页面错误：\n' + errors.join('\n'));
  await browser.close();
  process.exit(steps.some((s) => s.startsWith('✗')) || errors.length ? 1 : 0);
}
