# 自动化设计与 Muse / Grok 接入（提案，2026-12-03）

执行者：Claude Code（用户会话）。状态：**提案，待用户拍板**。第一至二节描述现状（已在 main 上运行）；第三节起是新增设计，未实现。

## 一、设计原则

1. **GitHub 是唯一的总线。** 每个 agent 只做两件事：从 GitHub 收事件，往 GitHub 写结果（评论、标签、PR）。agent 之间不直接互调。
2. **一个闸门一个开关。** 每个自动环节都有仓库变量开关，可单独关掉而不影响其他环节。
3. **最小权限。** 凭据只放在用到它的那一步；外部 agent 拿到的令牌只够写评论 / 开 PR，推不了 `main`。
4. **人只在三处出场：** 派活（打标签）、验收（`accepted`）、合并 / 上线。

## 二、现状（已运行）

| 环节 | 工作流 | 开关 |
|---|---|---|
| 实现 | `claude.yml`（`devloop`）、`codex.yml`（`gpt-design`） | 标签 |
| 测试构建 | `ci.yml` | 常开 |
| 代码审核 | `gpt-review.yml`（定时） | `CLOUD_REVIEW=on` |
| 讨论首评 | `gpt-discuss.yml`、`claude-design-review.yml` | `CLAUDE_DESIGN_REVIEW=on` |
| 视觉验收 | `accept.yml` | 由云端审核触发 |
| 发布 | `ci.yml` 的 `pages` 任务 → Cloudflare Pages | `PAGES_DEPLOY=true`、`PAGES_PUBLIC=true` |
| 回滚 | `rollback.yml` | 手动 |
| 统计清理 | `analytics-retention.yml` | 定时 |

缺口：上线后没有自动打版本、没有线上地址回归、没有通知外部 agent，推广素材没有流程。

## 三、新增：发布后自动化（`release.yml`，拟新增）

触发：`ci.yml` 在 `main` 上成功完成（`workflow_run`）。

1. **线上回归**：对 `https://camp-empire.pages.dev/vanlife/` 跑一遍只读冒烟（页面能开、无控制台报错、版本号与 main 一致）。失败 → 开 `bug` issue 并加 `needs-user`，附回滚入口。
2. **打版本**：`public/vanlife/` 有改动时，读 `docs/PLAYTEST_VANLIFE.md` 最新版本号，打 tag `vanlife-vX.Y` 并建 GitHub Release（正文 = 版本记录 + 试玩地址 + e2e 截图）。
3. **广播**：Release 一建好，GitHub 会把 `release` 事件推给已登记的 webhook（第四节），Muse、Grok 就此开工。不需要额外的通知代码。

## 四、Muse、Grok 接入：仓库 webhook

两个 App 都是**接收 GitHub 事件**的一方。GitHub 的 webhook 是单向的，所以接入分两半：

### 1. 收事件（GitHub → App）

在仓库 Settings → Webhooks 为每个 App 各建一个：

| 项 | Muse | Grok |
|---|---|---|
| Payload URL | Muse App 提供 | Grok App 提供 |
| Content type | `application/json` | `application/json` |
| Secret | 随机 32 字节，同时填进 App 侧用于校验 `X-Hub-Signature-256` | 同左（两个 App 用不同的 secret） |
| 事件 | Issues、Issue comments、Pull requests、Releases | Issues、Issue comments、Releases |

GitHub 会把所选类型的**所有**事件都推过去，由 App 自己按下表过滤，只对属于自己的事件动手：

| App | 开工条件 | 产出 |
|---|---|---|
| Muse | `release` 发布；issue 打上 `acceptance`；评论里出现 `@muse` | 试玩验收 → 按 `.github/ISSUE_TEMPLATE/playtest.md` 开 `acceptance` / `bug` issue；讨论里回复评论 |
| Grok | `release` 发布；issue 打上 `promo` 或 `discussion`；评论里出现 `@grok` | 推广素材 PR（第五节）；讨论里回复评论 |

App 侧必须做到：校验签名，不通过就丢弃；按 `X-GitHub-Delivery` 去重；忽略自己账号发出的事件，避免自己触发自己。

### 2. 写结果（App → GitHub）

每个 App 需要一个只属于它的 GitHub 身份。推荐 **fine-grained personal access token**，只授权本仓库：

| 权限 | Muse | Grok |
|---|---|---|
| Issues | Read & write | Read & write |
| Pull requests | Read & write | Read & write |
| Contents | Read | Read & write（只为推 `promo/*` 分支） |
| Metadata | Read | Read |

配合一条仓库规则：**`main` 禁止直接推送，只能经 PR 合并**。这样 Grok 的写权限只能落在自己的分支上。注意：`main` 现有一条名为 "New branch ruleset" 的规则集，内容待用户确认；收紧前要先确认它不会挡住 devloop 的合并推送。

令牌可以按 App 建 bot 账号来发（评论能看出是谁写的），也可以先用用户账号发、在评论末尾署名「— Muse」。前者更清楚，后者更快。**待用户选**。

## 五、推广素材流程（Grok 主做，Muse 可协助截图）

```
release 发布（或用户开 promo issue 写明渠道、尺寸、语言）
   ▼
Grok：取素材源
   · 线上试玩版 https://camp-empire.pages.dev/vanlife/（?lang=en 出英文）
   · ci.yml 上传的 e2e 截图产物
   · docs/PLAYTEST_VANLIFE.md 的版本记录（卖点只写版本里真有的东西）
   ▼
Grok：产出 → 分支 promo/vanlife-vX.Y → PR
   · marketing/vanlife-vX.Y/   截图、海报、短视频脚本、中英文案
   · assets/LEDGER.md          每件素材的生成方、模型、输入、许可
   ▼
CI 照常跑；用户看 PR 预览 → 合并（入库）→ 自己决定在哪个渠道发
```

素材规则（来自 `CHARTER.md` 第三节）：

- 生成输入只用本仓库自己的画面、文字描述和原创草图；不得用旧 MXGARAGE 模型或其截图，不得模仿其他游戏或品牌的形象。
- 文案里的数字和功能必须能在当前版本里找到；没有的写「规划中」或不写。
- 对外发布由用户决定，Grok 只入库，不代发。

## 六、要用户拍板的事

1. Muse、Grok 的职责按第二节和第四节的表格定，可以吗？
2. 两个 App 的 webhook Payload URL（各一个）。secret 我来生成，在仓库 Settings 和 App 配置里各填一份。
3. 回写身份：用 bot 账号还是用户账号加署名？
4. 是否新增 `release.yml`（第三节）、`promo` 标签与 issue 模板（第五节）？
5. `main` 是否收紧为只能经 PR 合并？收紧前先核对现有规则集。

确认后的执行顺序：`release.yml` 与 `promo` 模板 → 建 webhook 并做一次 ping 验证 → 用 v0.5 的 Release 跑通一轮 Muse 验收和 Grok 素材。
