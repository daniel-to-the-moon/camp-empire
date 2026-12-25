# 多人在线 M1：异步互访（服务端）

出处：设计规格 #231（讨论 #229，`docs/GAME_PILLARS.md` 代客停靠首做）。本文件记服务端接口，供客户端 PR 对接。客户端（好友面板、好友车进场、收据页）在 `public/vanlife/js/mp.js`（#236），玩法说明见 `docs/PLAYTEST_VANLIFE.md`「好友」一节。

## 开关

- 接口 `/api/mp/*` 只有在 Pages 环境变量 `MP_ENABLED=on` 且绑定了 D1 `DB` 时才响应，否则一律 404；表还没建（或 D1 故障）时 503。首次完整同步前隐藏入口。已连接时，短暂断网、限流或 5xx 保留上次状态，服务关闭或身份失效时收起入口。
- `scripts/devloop/pages.sh` 在 `ANALYTICS=on`（functions 才会发布）且环境变量 `MP_ENABLED=on` 时，把 `MP_ENABLED = "on"` 写进 `wrangler.toml` 的 `[vars]`。
- #249 已将仓库变量 `MP_ENABLED` 接入 `ci.yml` 的 pages 任务。客户端继续按邀请开放。
- 表结构写在 `functions/schema.sql`。`ANALYTICS=on` 时，每次 main 发布 `pages.sh` 都会逐条执行其中的 `CREATE … IF NOT EXISTS`，所以合入后的第一次发布就会在现有统计库里建好空的 `mp_*` 表（#231 评论第八节第 2 问：放进现有 D1 库）。

## 身份

- 客户端本地生成玩家 ID（32 位小写十六进制，键名 `vanilo.pid`）和密钥（64 位十六进制）。每个请求带头 `Authorization: Mp <玩家 ID>:<密钥>`。服务端只存密钥的 SHA-256。
- 玩家 ID 与统计 ID（`ce.analytics.aid`，带连字符的 UUID）格式不同；每个接口的请求体都按白名单校验，多带任何字段（包括 `aid`）都 400。
- 首次 `POST hello` 注册，返回一次 12 位恢复码（Crockford base32），客户端存本机、在设置里可查看。服务端只存它的哈希。注册的回包丢了时，客户端用同一个玩家 ID 和密钥重试，带 `newCode: true` 换发一个恢复码，旧的作废。
- `POST recover {code, secret}`：凭恢复码找回，换上新密钥（旧密钥失效）。

## 接口

| 接口 | 请求体 | 返回 |
|---|---|---|
| `POST hello` | `{card?, allowVisit?, newCode?}`，注册时 `card` 必填；`newCode: true` 换发恢复码 | `{created, recovery?, now}` |
| `GET state?since=<ts>` | — | `{now, me, friends, visits, receipts, invites}`；`receipts` 取 `ts > since` 的最新 50 张，按时间升序返回 |
| `POST invite` / `DELETE invite` | `{}` / `{code}` | `{code, expires}` / `{ok}` |
| `POST preview` | `{code}` | `{card}`，不消耗邀请，不返回邀请人的玩家 ID |
| `POST accept` | `{code}` | `{friend, already}` |
| `POST visit` | `{vid, friend, treat, slot?}` | `{vid, state, repeated}` |
| `POST unfriend` | `{friend}` | `{ok}` |
| `POST block` | `{target}` | `{ok}` |
| `POST report` | `{target, reason}`，`reason` ∈ `harass` `cheat` `other` | `{ok}` |
| `POST recover` | `{code, secret}`（不带认证头） | `{pid, card}` |
| `DELETE me` | `{}` | `{ok}` |

- `preview` 和 `accept` 都要求身份和有效邀请码。过期、撤回、已由别人使用或双方存在拉黑关系，统一返回 `invite_gone`。自己的码返回 `self`。预览不建好友关系，接受时重新校验。
- 每个发起者最多同时持有 3 个未用且未过期的邀请，写入时原子检查。已用码不占名额。有效期内只有原接受者在双方仍是好友时可重试并得到 `already: true`，不会重复加人或恢复已删除的关系。再次生成时清理过期记录，删除身份时清理相关记录。
- `friends[]` 返回 `{pid, card, since, allowVisit}`。许可只对好友可见，不返回好友在线状态或最后在线时间。`POST visit` 写入时仍检查许可、好友关系和空位。
- 名片 `card = {name, model, paint}`：`name` 是程序生成营地名的编号（0–9999），`model` 是车型 id，`paint` 是车漆编号（0–255）。不收任何文字。
- 款待 `treat` ∈ `tea`（留一壶茶）、`chairs`（椅子摆到侧帐下）、`fire`（火塘先生好）、`none`。好友位 `slot` 只有 `g3`（#231 评论第八节第 1 问）。
- 错误：`{error}`，常见 `slot_busy`（这阵子好友位有人了）、`guest_busy`（他的车正在别处）、`not_allowed`（他没开允许）、`not_friends`、`pair_limit`、`invite_limit`、`friend_limit`、`invite_gone`、`rate`（429，客户端安静地稍后再试）。

## 来访怎么走

1. 营主 `POST visit`（`vid` 由客户端随机生成，重试用同一个号，只算一次）。来访 `pending`。
2. 来客离开游戏（最后一次 `hello` / `state`）满 10 分钟，车出发（`travel`），30 分钟后到（`parked`），停 2～6 小时（服务端随机）到点结束（`done`）。
3. 不跑定时任务：谁来拉 `state`，就按服务端时间推进和谁有关的来访；结束时给双方各写一份收据，`(vid, pid)` 唯一，重试不多写。
4. 来客在 `travel` / `parked` 时自己打开游戏（`hello` 或 `state`）：车当场「刚回来」，收据按实际停留时长（还在路上就是 0 分钟），原因 `guest_back`。
5. 删好友（`unfriend`）、拉黑（`block`）、来客关掉允许（`not_allowed`）、任一方删除在线数据（`gone`）：没出发的取消（不写收据），已出发的当场结束并照常写收据。
6. 来客 24 小时内一直没离开游戏：来访自动取消（`expired`），不罚、不计当天次数。**提案值**，规格没写。

收据 `body`：`{vid, role, guestCard, hostCard, slot, treat, arrive, end, stayMin, reason, postcard}`。不放双方的玩家 ID，只放名片快照。明信片是 12 句程序文案之一（`functions/_mp/core.js` 的 `POSTCARDS`）：停不到 1 小时挑 `short`；准备了款待挑对应款待；什么都没准备、停满 5 小时挑 `long`，否则 `none`。1 小时、5 小时两个分界是**提案值**。

## 限额

规格值：每人 30 个好友、3 条未用邀请；邀请 72 小时过期；同一对好友每个上海日最多 2 次来访（取消的不算）；每个玩家 ID 每分钟 60 个请求。限流计数存在 `mp_rate`，每人每分钟一行，每分钟第一个请求时删掉自己的旧行。请求体上限 1 KB 是**提案值**。

## 存什么

`mp_players`（玩家 ID、密钥哈希、恢复码哈希、名片、允许开关、最后在线、注册时间）、`mp_invites`、`mp_friends`、`mp_blocks`、`mp_visits`、`mp_receipts`、`mp_reports`、`mp_rate`。不读、不存 IP、UA 等请求头（测试断言）。

`DELETE me` 删掉本人在上述各表里的全部行（包括对方拉黑我的记录、我发出的举报）；别人举报我的记录保留（只剩一个不再对应任何人的随机 ID），别人手里的收据保留（里面只有名片快照）。

## 测试

`tests/mp-api.test.ts` 用 Node 自带的 `node:sqlite` 内存库跑真 SQL（`tests/helpers/d1.ts` 模拟 D1 的 `prepare / bind / first / all / run / batch`），覆盖 #231 第七节的自动验收：完整链路与双方收据同号、同号重复提交、抢同一好友位、删好友 / 拉黑 / 关允许、来客途中回来、不收统计 ID。另覆盖撤回和过期后预览、并发生成上限、丢回包后重试、双向互访和超过 50 张的历史收据。

## 客户端（#236）

- 普通新档和沙盒不连接好友服务。通过 `?mp=1` 或有效格式的邀请进入时先注册或验证身份，再同步状态。自动拉取：人或车在营地时前台每 60 秒一次，离开营地后每 5 分钟一次，切回前台和完成动作也会同步。请求超时为 12 秒，短暂故障下可手动刷新或等下一轮。车库选车后，车型或车漆变化才补发名片。
- 邀请链接保留 `/vanlife/?invite=<码>&c=<名片摘要>` 格式。客户端忽略 `c`，只展示服务器核对的名片。待处理的码暂存在当前标签页的 `sessionStorage`（`vanilo.pendingInvite`），随即从地址栏移除两个参数。关闭面板可稍后再看，刷新或切语言可继续。确认成功、明确谢绝、失效或删除账号后清除。
- 本机键为 `vanilo.pid`（玩家 ID）、`vanilo.mp`（密钥、恢复码、营地名编号、开关、收据游标、最多 50 张收据与未读标记）、`vanilo.mpOpt`（带过 `?mp=1`）。读取收据会在本机清未读。匿名统计开着时，生成邀请、接受邀请、第一次看到一张收据各发一个事件名（#252，见 `docs/ANALYTICS.md`），不带玩家 ID、好友或来访号。好友模块不读写 `ce.analytics.*`。
- 用 `node scripts/e2e/mp-smoke.mjs http://127.0.0.1:4173/vanlife/` 检查本机构建。独立浏览器上下文使用内存 SQLite 和实际接口处理函数，可控时钟推进等待、行程和停留。模拟第一次接受成功后丢失响应，检查重试、手机显示、许可变化、3 号位、收据、找回和删除，以及服务关闭时的单机体验。不需要线上邀请码或生产数据库。
