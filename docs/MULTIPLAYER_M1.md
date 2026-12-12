# 多人在线 M1：异步互访（服务端）

出处：设计规格 #231（讨论 #229，`docs/GAME_PILLARS.md` 代客停靠首做）。本文件记服务端接口，供客户端 PR 对接。客户端（好友面板、好友车进场、收据页）在 `public/vanlife/js/mp.js`（#236），玩法说明见 `docs/PLAYTEST_VANLIFE.md`「好友」一节。

## 开关

- 接口 `/api/mp/*` 只有在 Pages 环境变量 `MP_ENABLED=on` 且绑定了 D1 `DB` 时才响应，否则一律 404；表还没建（或 D1 故障）时 503。客户端见到非 200 就不显示好友入口。
- `scripts/devloop/pages.sh` 在 `ANALYTICS=on`（functions 才会发布）且环境变量 `MP_ENABLED=on` 时，把 `MP_ENABLED = "on"` 写进 `wrangler.toml` 的 `[vars]`。
- **待用户**：`ci.yml` 的 pages 任务还没把仓库变量 `MP_ENABLED` 传给 `pages.sh`（改 workflow 要用户看过，AGENTS 第五节），在那之前接口始终关着。
- 表结构写在 `functions/schema.sql`。`ANALYTICS=on` 时，每次 main 发布 `pages.sh` 都会逐条执行其中的 `CREATE … IF NOT EXISTS`，所以合入后的第一次发布就会在现有统计库里建好空的 `mp_*` 表（#231 评论第八节第 2 问：放进现有 D1 库）。

## 身份

- 客户端本地生成玩家 ID（32 位小写十六进制，键名 `vanilo.pid`）和密钥（64 位十六进制）。每个请求带头 `Authorization: Mp <玩家 ID>:<密钥>`。服务端只存密钥的 SHA-256。
- 玩家 ID 与统计 ID（`ce.analytics.aid`，带连字符的 UUID）格式不同；每个接口的请求体都按白名单校验，多带任何字段（包括 `aid`）都 400。
- 首次 `POST hello` 注册，返回一次 12 位恢复码（Crockford base32），客户端存本机、在设置里可查看。服务端只存它的哈希。
- `POST recover {code, secret}`：凭恢复码找回，换上新密钥（旧密钥失效）。

## 接口

| 接口 | 请求体 | 返回 |
|---|---|---|
| `POST hello` | `{card?, allowVisit?}`，注册时 `card` 必填 | `{created, recovery?, now}` |
| `GET state?since=<ts>` | — | `{now, me, friends, visits, receipts, invites}`；`receipts` 只给 `ts > since` 的，最多 50 张 |
| `POST invite` / `DELETE invite` | `{}` / `{code}` | `{code, expires}` / `{ok}` |
| `POST accept` | `{code}` | `{friend, already}` |
| `POST visit` | `{vid, friend, treat, slot?}` | `{vid, state, repeated}` |
| `POST unfriend` | `{friend}` | `{ok}` |
| `POST block` | `{target}` | `{ok}` |
| `POST report` | `{target, reason}`，`reason` ∈ `harass` `cheat` `other` | `{ok}` |
| `POST recover` | `{code, secret}`（不带认证头） | `{pid, card}` |
| `DELETE me` | `{}` | `{ok}` |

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

`tests/mp-api.test.ts` 用 Node 自带的 `node:sqlite` 内存库跑真 SQL（`tests/helpers/d1.ts` 模拟 D1 的 `prepare / bind / first / all / run / batch`），覆盖 #231 第七节的自动验收：完整链路与双方收据同号、同号重复提交、抢同一好友位、删好友 / 拉黑 / 关允许、来客途中回来、不收统计 ID。两个浏览器上下文的端到端冒烟在客户端 PR 做。

## 客户端（#236）

- 只有带 `?mp=1` 或邀请链接打开过的人才去连接口；任何非 200（含静态托管回的非 JSON 网页）都当作「没有接口」，不显示入口。
- 邀请链接：`/vanlife/?invite=<码>&c=<营地名编号>.<车型>.<车漆>`。`c` 只用于接受前显示对方名片（服务端没有按邀请码查名片的接口，名片全是程序编号）。
- 本机键：`vanilo.pid`（玩家 ID）、`vanilo.mp`（密钥、恢复码、营地名编号、开关、收据游标与本机收据）、`vanilo.mpOpt`（带过 `?mp=1`）。不读、不写 `ce.analytics.*`。
- 冒烟：`scripts/e2e/mp-smoke.mjs` 把 `/api/mp/*` 交给本文件所述的 `functions/_mp/core.js`，两个浏览器上下文走完整条链路。
