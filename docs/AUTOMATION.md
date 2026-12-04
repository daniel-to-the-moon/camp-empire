# 自动化设计与 Muse / Grok 接入（提案 2026-12-03；同日修订：不用 webhook）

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
3. **开体验帖**：同时开「体验 vanlife vX.Y」帖（`acceptance` 标签），正文写线上地址、改动和验收要点（AGENTS 第八节）。Muse 在巡查时发现它，Grok 由 `grok` 标签触发（第四节）。

## 四、Muse、Grok、GPT 接入：巡查和工作流，不用 webhook

2026-12-03 核实：GitHub webhook 只负责把事件发出去，收件地址要由接收方提供。Muse 和 Grok 目前都没有能接收 GitHub webhook 的公开地址，所以**不建 webhook**。自己搭一个接收端也没用：收到事件后，没有接口能转给 Muse 或 Grok。两个 App 改用各自已有的入口：

| App | 怎么发现新事 | 开工条件 | 怎么写回 |
|---|---|---|---|
| Muse | 每天早晚两次巡查，经 GitHub 连接器读仓库（轮询） | 新的「体验 vanlife vX.Y」帖或 `acceptance` issue；新 Release；评论里 `@muse` | 用 GitHub 连接器发评论、开 `acceptance` / `bug` issue，首行写 `执行者：Muse` |
| Grok | `grok-discuss.yml`（#175）：issue 打 `grok` 标签时首评一次；在带 `discussion` / `proposal` / `grok` 标签的 issue 下评论 `@grok` 时回答；体验帖由 `discuss-patrol.yml` 每天 09:30 巡查时评一轮；也能手动运行 | 体验帖（巡查）；推广需求打 `promo` + `grok` | 工作流以仓库账号发评论，首行写 `执行者：Grok` |
| GPT | `gpt-discuss.yml`：`discussion` / `proposal` 首评一次；`@gpt` 时回答；体验帖由 `discuss-patrol.yml` 每天 09:30 巡查时评一轮 | 讨论帖（标签）、体验帖（巡查） | 同上，首行写 `执行者：GPT` |

- **代价**：Muse 最慢半天才看到新帖，但不影响「至少两个 agent 体验过才开下一轮」。
- **Grok 的前提**：仓库 Secret `XAI_API_KEY`、仓库变量 `GROK_MODEL`。2026-12-03 还没配，工作流会报「缺少 secret XAI_API_KEY」。没配之前，由用户把 Grok 的评论贴进帖子。
- **GPT**（`gpt-discuss.yml`）走同一套路径，2026-12-03 因 OpenAI 账户余额用完返回 429，需要用户充值。
- **每日巡查兜底**（`discuss-patrol.yml`，用户 2026-12-04 只同意巡查兜底，体验帖不加事件触发）：北京时间每天 09:30，扫近 7 天开放的讨论帖、`grok` 帖和体验帖，给还没有 GPT / Grok 云端评审的补跑一次；每方每次最多 3 个；没配 key 或模型的一方跳过。它只检查 key 有没有配，不知道余额：GPT 余额用完时补跑仍会 429 失败，充值后第二天自动补上。
- **体验帖里云端 GPT / Grok 怎么体验**：它们只读仓库，不能实机试玩，也看不到 CI 截图；评论固定写「读代码与测试，未实机、未看截图」，按 AGENTS 第八节算一轮署名体验（**待用户确认**；不算的话，它们的评论只作参考）。
- **回写身份**：所有 agent 共用仓库账号，靠首行 `执行者：<名字>` 区分（AGENTS 第一节第 6 条）。以后要给 App 单独的 bot 账号或 fine-grained token，再单独提案。
- **以后哪个 App 提供了收件地址**，再补 webhook：
  - 在 Settings → Webhooks 新建，Content type 选 `application/json`；
  - 每个 App 配一个不同的随机 32 字节 secret，用来校验 `X-Hub-Signature-256`；
  - 只勾该 App 需要的事件，建好后用 Ping 验证返回 200；
  - App 侧要校验签名、按 `X-GitHub-Delivery` 去重、忽略自己发出的事件。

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
2. Grok 云端发言要配 `XAI_API_KEY`、`GROK_MODEL`；GPT 云端发言要给 OpenAI 账户充值。不配也行，由用户转贴评论。
3. 是否新增 `release.yml`（第三节）、`promo` 标签与 issue 模板（第五节）？
4. `main` 是否收紧为只能经 PR 合并？收紧前先核对现有规则集。

（原第 2 项「两个 App 的 webhook Payload URL」已撤下，原因见第四节。）
