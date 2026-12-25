# Vanilo · 房车露营游戏

**试玩：<https://camp-empire.pages.dev/vanlife/>**（中文 / English，电脑与手机浏览器均可）

一款网页房车露营游戏：开着房车在营地里闲逛、搭帐篷、和来访的露营者打招呼，把旅途记进画册。没有主线和倒计时，每天有三件「今天想做的事」可做可不做。远期方向是营地车位社交与 vankit 品牌投放（见 `docs/BUSINESS_PLAN.md`，提案未拍板）。

## 圣诞雪谷 · 40 秒宣传片

[![Merry Christmas：圣诞老人在雪夜的篝火旁弹吉他，点击播放](public/promo/xmas-2026/cover.jpg)](https://camp-empire.pages.dev/promo/xmas-2026/campempire-xmas-16x9.mp4)

[横屏 16:9](https://camp-empire.pages.dev/promo/xmas-2026/campempire-xmas-16x9.mp4) · [竖屏 9:16](https://camp-empire.pages.dev/promo/xmas-2026/campempire-xmas-9x16.mp4) · **[打开游戏](https://camp-empire.pages.dev/vanlife/)**（出发页 →「地图」→「圣诞雪谷」）

## 实机集锦 · 24 秒

https://github.com/user-attachments/assets/ed533e9f-705b-4e31-9c48-82db3d23756b

[打开高清 MP4](https://daniel-sheng-profile.vercel.app/assets/practice/vanilo.mp4) · [按章节观看](https://daniel-sheng-profile.vercel.app/vanilo.html#highlights) · [查看多 Agent 开发流程图](https://daniel-sheng-profile.vercel.app/vanilo.html#loop)

> 游戏名 **Vanilo**（2026-12-01 定名）。仓库名、npm 包名、存档键、Cloudflare Pages 项目与网址仍沿用 `camp-empire`：改名会影响已有存档、部署与链接。

## 怎么玩

| 操作 | 电脑 | 手机 |
|---|---|---|
| 开车 / 刹车 / 加速挡 | WASD · 空格 · Shift | 左下摇杆 |
| 上下车、互动 | E | 主按钮 |
| 视角 | V 跟随 ↔ 第一人称，3 远眺 | — |
| 导航 / 画册 | N / J | 点小地图换目的地 |
| 下车后 | F 招手（长按表情轮）、K 钥匙找车、Shift 奔跑 | 长按「招手」 |

全部按键、版本记录与已知问题：`docs/PLAYTEST_VANLIFE.md`。语言切换：右上角 `EN / 中文`，或网址加 `?lang=en`。

## 仓库里有什么

| 位置 | 内容 | 状态 |
|---|---|---|
| `public/vanlife/` | **Vanilo 体验版**（纯 JS + WebGL2，无依赖，原样拷进构建产物） | 线上试玩的就是它 |
| `src/` | M1 原型：玩法纯逻辑（`src/shared/`）、占位车辆几何（`src/geometry/`）、Three.js 界面（`src/client/`） | 讨论用原型，地址为站点根路径 |
| `functions/` | T1 匿名统计（Pages Function + D1），见 `docs/ANALYTICS.md` | 随发布开关 |
| `scripts/devloop/` | 自动化流水线脚本（审核、验收、发布、回滚），均有测试 | 见 `docs/DEVLOOP.md` |
| `scripts/e2e/` | 冒烟与回归（Playwright），CI 每次都跑 | — |
| `assets/` | 已入库素材与来源台账 `assets/LEDGER.md` | 入库须登记来源与许可 |

## 本地开发

```bash
npm install
npm run dev        # 开发服务器；M1 原型在 /，体验版在 /vanlife/
npm test           # 单元测试
npm run build      # 类型检查 + 生产构建
```

冒烟测试（`scripts/e2e/smoke.mjs`、`scripts/e2e/vanlife-smoke.mjs`）需要先 build 并启动 preview，CI 里的跑法见 `.github/workflows/ci.yml`。

体验版本地试玩：`npm run build && npx vite preview`，打开 <http://127.0.0.1:4173/vanlife/>。

## 怎么协作

**先读 [`AGENTS.md`](AGENTS.md)**：谁做什么、怎么派活、PR 怎么走到上线。要点：

- 所有 agent（Claude、GPT、Muse、Grok 等）**只通过 GitHub 协作**：issue、PR、评论、标签、工作流。不在聊天里转告。
- 一个 PR 一名执行者；**合并、发布、上线、收费开关只由用户拍板**。
- 发布是自动的：合并到 `main` → CI 测试构建 → Cloudflare Pages。出问题用 `rollback` 工作流一键回滚。

## 硬边界

1. **模型与素材许可**：旧 MXGARAGE 的 GLB 不得入库；AI 生成素材的输入不得含旧模型或其截图；入库前在 `assets/LEDGER.md` 登记生成方、输入与许可（`CHARTER.md` 第三节）。
2. **讨论证据规则**：观点须过定性、定量、实时、常识四维，缺一维标「待核实」，不得当结论（`CHARTER.md` 第二节）。

## 文档索引

| 文档 | 内容 |
|---|---|
| `AGENTS.md` | 协作流程（所有 agent 的工作手册） |
| `CHARTER.md` | 仓库章程：分工、证据规则、硬边界 |
| `docs/DEVLOOP.md` | 自动化流水线细节（触发条件、信任边界、开关） |
| `docs/AUTOMATION.md` | 自动化整体设计与 Muse / Grok 接入方案（提案） |
| `docs/PLAYTEST_VANLIFE.md` | 体验版说明、版本记录、已知问题 |
| `docs/GAME_PILLARS.md` · `GDD-v0.1-讨论稿.md` | 玩法支柱与策划案 |
| `docs/ECONOMY_M1.md` · `docs/SWEPT_PATH.md` · `docs/DRIVING_VIEW.md` | 数值、转弯包络、驾驶视角 |
| `MODEL_PACKAGE.md` · `models.json` · `CLEANROOM_SPEC.md` | 车型尺寸、锚点与 clean-room 规格 |
| `docs/BUSINESS_PLAN.md` · `docs/COMMERCIAL_OPTIONS.md` · `docs/ANALYTICS.md` | 商业目标（提案）、变现路径比较与 90 天计划（提案）、匿名统计 |
