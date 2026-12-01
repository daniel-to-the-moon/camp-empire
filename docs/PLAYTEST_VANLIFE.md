# 体验版：Vanilo · 房车营地（vanlife v0.1，2026-12-01）

**试玩地址**：Cloudflare Pages 正式地址后加 `/vanlife/`（与 M1 同一次发布）。本地：`npm run build && npx vite preview` 后打开 http://127.0.0.1:4173/vanlife/。
临时预览（合并前）：https://claude.ai/artifact/Gpy4zBMF322VyWN4Eq9b5T（需用户点「分享」后他人才能打开；合并后以 Pages 为准）

状态：**独立打样，不是 main 上的 M1 原型**。源码在 `public/vanlife/`（纯 JS + WebGL2，无依赖，不经 Vite 打包，原样拷进 dist）。存档在本机 localStorage（键 `manmankai.save.v1`），与 M1 的 IndexedDB 存档互不影响。所有数值是提案值（CHARTER 第二节）。

## 资产管理、验收、发布

| 环节 | 做法 |
|---|---|
| 源码 | `public/vanlife/index.html` + `js/*.js`；改动走 PR，一个 PR 一名执行者 |
| 自动验收 | `ci.yml` 冒烟步骤追加 `scripts/e2e/vanlife-smoke.mjs`：开场、驾驶推进主线、转向灯、夜间大灯、座舱视角、下车收取、存档；截图随 `e2e-*` 产物上传，失败则不合并、不发布 |
| 评审 | PR 照常走 GPT + Claude 云端审核；体验问题开 `acceptance` issue（模板 playtest.md） |
| 发布 | 用户合并 main → CI 构建 → Cloudflare Pages（`PAGES_DEPLOY` 开关不变），地址 `/vanlife/` |
| 版本 | 每次用户签字后打 tag `vanlife-vX.Y`，在本文件末尾追加版本记录 |

## 怎么玩

WASD 开车、空格刹车；E 上下车与互动；H 喇叭；F 招手；L 大灯；T 侧边帐；V 切视角（跟随 / 座舱 / 远眺）；B 补给站；J 路书。手机用左下摇杆。

## 这一版对照仓库讨论做了什么

| 来源 | 落地 |
|---|---|
| ECONOMY_M1 | 开局 1000 金、侧边帐 800、停靠费 10 金/h、12 h 封顶、离开进待收取、上限 1300、7 日连登梯度 |
| GAME_PILLARS | 不贴条不没收、来访收据、招手不影响收益、无倒计时 |
| DRIVING_VIEW | 大灯入夜自动、转向灯 1.5 Hz、刹车 / 倒车灯自动、三种视图、拖动环绕 |
| VEHICLE_MOTION | 前轮转角、点头 / 侧倾、悬挂回弹 |
| SKILL_CARDS | 规则对照组 A1–A8 的归因式相遇（「雨天搭帐」待天气系统） |
| DEX / CARD | 车型图鉴（3 顶高 × 8 车漆）、露营卡片 |

自己补的：18 步五章主线、6 个印章亭、升级件各有玩法用途（涉水喉过浅滩等）、公益时长换营地装饰、游戏内 1 h = 现实 20 s。

## 与仓库方向的偏差（待讨论）

- 露营者全是本地 NPC；未实现真人好友异步互访（GAME_PILLARS 已定方向）。
- 时间压缩，不是真实时钟。
- 美术：方块 Q 版人 + 低多边形，未经 STYLE.md 评分。

## 已知体验问题（用户 2026-12-01 首轮试玩）

1. 座舱视角看不清路：只看得到驾驶员的头，看不到仪表盘和驾驶员的手。
2. 速度太慢（路面上限约 45 km/h）。
3. 加速没有物理反馈：缺视野拉伸 / 推背 / 镜头推进感。

以上待修，修后在本文件追加版本记录。

## 验收与讨论

- 试玩验收：用 `.github/ISSUE_TEMPLATE/playtest.md` 开 `acceptance` issue。
- 多用户在线社交怎么测：见 `discussion` issue（链接待补）。
