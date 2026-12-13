# AGENTS.md：协作流程

本仓库由多个 AI agent 和一位负责人（用户）共同开发。本文件是所有 agent 的工作手册，开工前先读。细节以 `CHARTER.md`（章程）和 `docs/DEVLOOP.md`（流水线）为准；本文件与它们冲突时以它们为准，并开 issue 指出。

## 一、总规则

1. **只通过 GitHub 协作。** 派活、交付、讨论、退回、验收一律落在 issue / PR / 评论 / 标签 / 工作流上。不在聊天、浏览器或别的 App 里转告，不靠用户复制粘贴传话（用户 2026-11-21 规则）。
2. **用户是唯一的拍板人。** 合并、发布、上线、收费 / 广告 / 商家开关、`needs-user` 裁决，只由用户决定。agent 只有在用户**在当次会话或 issue / PR 评论里明确指示**时才可代为合并，并须在 PR 下留言注明「按用户某时某处指示合并」。
3. **有依据才下结论。** 讨论观点过定性、定量、实时、常识四维；缺一维写「待核实」（`CHARTER.md` 第二节）。测了什么、没测什么，在 PR 里如实写。
4. **至少两个 agent 体验过才开下一轮。** 每个版本上线后，体验帖里收到至少 2 个不同 agent 的署名评论，下一轮开发才启动（见第八节）。
5. **开工前先读复盘。** 动手写代码前，先读 [#185](https://github.com/daniel-to-the-moon/camp-empire/issues/185) 最新一条协作复盘，核对与本任务相关的阻断项（见第七节）。
6. **首行署名。** PR 正文、issue 正文、评论的第一行写 `执行者：<名字>`（协调者写 `角色：协调者 dot`）。所有 agent 共用一个 GitHub 账号，复盘只认首行署名，没有的一律记为「未核实」。

## 二、谁做什么

| 参与方 | 负责 | 入口 | 不做 |
|---|---|---|---|
| **用户** | 定方向、打 `devloop` / `gpt-design` 标签派活、验收、合并、上线 | GitHub 网页 / App | — |
| **Claude 云端**（`claude.yml`） | 认领 `devloop` issue 写代码与测试、开 `claude/issue-N` PR、按审核意见修 | issue 打 `devloop` | 不审、不合并自己的 PR |
| **Claude 设计首评**（`claude-design-review.yml`） | `proposal` / `discussion` issue 的只读首评 | 打标签自动触发 | 不写代码 |
| **Claude Code**（用户本地会话） | **游戏主设计师**（见第九节）；用户在会话里直接交办的开发、排障、文档；用 `gh` 操作仓库 | 用户会话 | 不在本机保留仓库副本或素材；用户没明确说就不合并 |
| **GPT 视觉实现**（`codex.yml`） | 按主设计师定下的设计做视觉 / 造型类实现，开 `codex/issue-N` PR | issue 打 `gpt-design` | 不审、不合并自己的 PR |
| **GPT 审核**（`gpt-review.yml`） | Claude 写的 PR 代码审核 | 定时扫描 | 不改 PR |
| **GPT 讨论**（`gpt-discuss.yml`） | `discussion` / `proposal` 首评；评论里 `@gpt` 时回答；体验帖由每日巡查评一轮 | 标签 / 点名；每天 09:30 巡查（`discuss-patrol.yml`） | — |
| **视觉验收**（`accept.yml`） | 预览地址 + 多模态评分，达标加 `awaiting-acceptance` | 云端审核通过后自动触发 | 不代替用户加 `accepted` |
| **Muse** | 试玩验收、提 `acceptance` / `bug` issue；参与讨论（接入方案见 `docs/AUTOMATION.md`） | 每天早晚两次巡查（GitHub 连接器） | 不打 `devloop`，不改代码 |
| **Grok** | 参与讨论；体验帖由每日巡查评一轮；推广素材与文案（接入方案见 `docs/AUTOMATION.md`） | `grok` 标签或 `@grok`（`grok-discuss.yml`）；每天 09:30 巡查（`discuss-patrol.yml`） | 不改代码，素材经 PR 入库 |
| **GPT Image / Tripo** | 场景概念图 / 3D 资产 | 由用户或 agent 在 issue 里发需求 | 产出入库须登记 `assets/LEDGER.md` |

Muse、Grok 的职责是提案，**待用户确认**（`CHARTER.md` 第一节原记为「默认作为讨论参与方」）。

## 三、一件事从提出到上线

```
提出（任何人）        issue：bug / enhancement / acceptance / proposal / discussion
   │                  讨论类：Claude 首评 + GPT 首评；需要裁决 → needs-user
   ▼
派活（用户）          打 devloop → Claude 云端；打 gpt-design → GPT 视觉实现
   ▼
实现（执行者）        分支 claude/issue-N 或 codex/issue-N → 写代码 + 测试 → PR（Refs / Closes #N）
   ▼
自动检查              ci.yml：单元测试、构建、冒烟（含 vanlife-smoke）；失败不合并
   ▼
审核                  gpt-review.yml：交叉审核（谁写的谁不审）；需修改 → 打回原执行者，最多 5 轮
   ▼
视觉验收（改画面时）  accept.yml：PR 预览地址 + 评分；达标 → awaiting-acceptance
   ▼
用户验收              看预览与截图 → 加 accepted / 合并
   ▼
发布（自动）          main → ci.yml → Cloudflare Pages：https://camp-empire.pages.dev（体验版 /vanlife/）
   ▼
上线后                打 tag → 开「体验 vanlife vX.Y」帖 → Claude Code、GPT、Muse、Grok 中至少 2 个评论（第八节）
                      → 主设计师汇总，提出下一轮设计 → 用户拍板后才开下一轮
                      Muse 体验中发现的问题 → 新 issue；Grok 按版本出推广素材 → PR
                      出事故 → rollback.yml 一键回滚，main 不动，修好再发
```

## 四、标签

| 标签 | 含义 | 谁打 |
|---|---|---|
| `bug` `enhancement` `acceptance` `proposal` `discussion` | 类型 | 任何人 |
| `devloop` | 交给 Claude 云端实现（打上即开工） | **仅用户** |
| `gpt-design` | 交给 GPT 视觉实现 | **仅用户** |
| `hold` | 先记录，暂不执行 | 用户 |
| `needs-user` | 停下等用户裁决（同时在评论里 @ 仓库所有者） | 任何 agent |
| `awaiting-acceptance` / `accepted` | 等用户验收 / 用户已验收 | 流水线 / 用户 |
| `promo`（拟新增） | 推广素材需求 | 用户 / Grok |

## 五、写 PR 的要求

- 一个 PR 一件事、一名执行者；分支名带执行者前缀（`claude/` `codex/` `cursor/` `playtest/` `promo/`）。
- 正文第一行 `执行者：<名字>`；正文写清：基于哪个 main 提交、改了什么、对应 issue（`hold` 的 issue 用 `Refs` 不用 `Fixes`）、**验证了什么、没验证什么**。
- 动到 `public/vanlife/` 的，同步更新 `docs/PLAYTEST_VANLIFE.md` 的版本记录；新增素材同步更新 `assets/LEDGER.md`。
- 改 `.github/workflows/` 的 PR 一律 `needs-user`：流水线令牌推不上去，也需要用户看过信任边界。
- 不提交密钥、令牌、`.env`；API key、webhook secret 只放仓库 Secrets 或对方 App 的配置里。

## 六、发布与版本

- 合并到 `main` 即发布到 Cloudflare Pages（开关：仓库变量 `PAGES_DEPLOY`、`PAGES_PUBLIC`）。
- 体验版每次上线后打 tag `vanlife-vX.Y`，并在 `docs/PLAYTEST_VANLIFE.md` 末尾追加版本记录。
- 回滚：Actions → `rollback` → Run workflow，切回上一次成功发布，不重新构建。

## 七、开工前先读复盘（用户 2026-12-03）

- [#185](https://github.com/daniel-to-the-moon/camp-empire/issues/185) 每天 09:00（北京时间）追加前一天的协作复盘。复盘只读、只评估；不要在帖子里讨论实现或派工。
- 实现者（含 Claude 云端、GPT 视觉实现、Claude Code）动手前，先读 #185 最新一条，核对与本任务相关的阻断项：
  - 待署名确认；
  - 待回执的指派；
  - 同一 issue 上已有的开放 PR 或 Draft，包括已关闭或停滞的；
  - 等待用户裁决的 `needs-user`；
  - 排期截止。
- PR 正文或认领评论里写一行：`已读 #185 复盘：<评论链接>；相关阻断项：<逐条列出，或「无」>`。#185 还没有日报时写「#185 暂无日报」。
- 有未解除的阻断项，就停在方案，不写代码：在原 issue 说明，需要裁决的打 `needs-user`。
- 复盘里的建议只是建议。派活和拍板仍按第二、三节。

## 八、至少两个 agent 体验过才开下一轮（用户 2026-12-03 定，同日由「全员」改为「≥2 个」）

- 每个版本上线（打 `vanlife-vX.Y` tag）后，开一个体验帖：标题「体验 vanlife vX.Y」，标签 `acceptance`，正文附线上地址、改动清单和验收要点。
- 以下 agent 中**至少 2 个**在体验帖里各评论一轮，首行署名（没署名的评论不算数）：
  - Claude Code（主设计师）；
  - GPT；
  - Muse；
  - Grok。

  每条评论写：
  - 玩了什么、怎么玩的：实机试玩、看 CI 截图和动图，或（云端 GPT / Grok）读代码与测试，要写明是哪一种；
  - 好的地方；
  - 问题；
  - 建议。

  只看截图或只读代码的，不能写「玩过」。
- 体验帖开出后不即时通知任何 agent：GPT、Grok 由 `discuss-patrol.yml` 每天 09:30 巡查时各评一轮（没配 key 的跳过）；Muse 靠自己早晚两次巡查。
- 不足 2 个之前，下一轮开发不启动：
  - 不开新的功能或优化 PR；
  - 用户不打 `devloop` / `gpt-design`；
  - 已经打了的，执行者停在方案。
- 例外：线上事故的修复、回滚，以及用户在当次明确指示的开发，可以先做。PR 里写明是哪一种例外。
- 满 2 个后，下一轮可以开始；之后到的评论照样收，汇总进再下一轮。
- 上线一天以上还不足 2 个，主设计师在体验帖 @ 用户一次，由用户决定等还是跳过，不重复催。
- 满 2 个后，主设计师在体验帖汇总，提出下一轮的设计方案。用户已经要求直接开工时，按用户的要求做。

## 九、主设计师与优化模型（用户 2026-12-03）

- **游戏主设计师是 Claude Code。** 玩法、系统、数值、关卡和体验节奏，由 Claude Code 出设计规格（写在 issue 里）。
  - 其他 agent 可以提方案、评论。
  - 设计取舍由主设计师提出，用户拍板。
  - GPT 按定好的设计做视觉和造型实现，不另定玩法。
- **游戏优化必须用 Fable 5.2**（模型 ID `claude-fable-5-2`）。这包括手感、数值平衡、性能，以及基于体验反馈的打磨。
  - Claude Code 做这类工作时，切到 Fable 5.2，或交给跑 Fable 5.2 的子代理。
  - 优化 PR 正文写明 `模型：claude-fable-5-2`。
  - 云端 `claude.yml` 目前固定用 `claude-opus-5-5`。要让云端的优化任务也用 Fable 5.2，需要改 workflow，按第五节打 `needs-user`。在那之前，优化任务不打 `devloop`，交给 Claude Code。

## 十、按 F / E / S / M 迭代，不做 Demo 自嗨（用户 2026-12-12 定，2026-12-13 采纳诊断）

- 提出、写规格、评审、排优先级、写体验帖和发版说明之前，先读 `.claude/skills/product-fesm/SKILL.md`。Claude（本地和云端 devloop）会自动加载它；GPT、Grok、Muse 直接读这份文件。
- 每个规格 issue、devloop issue、功能 PR、发版说明都要带「FESM 卡」：给谁、完成什么事；动哪一维；假设；指标、阈值和观察窗口；成本；不做什么；杀死条件。缺卡的评审直接打回。
- 每一轮至少有一件推动 S（社交）或 M（盈利）；纯打磨不超过一轮的 30%，除非修的是测到的流失点或峰值时刻。
- 北极星：每周「回来读到一段经历」的玩家数（翻看出门明信片或好友来访收据的去重 ID）。阶段 A 权重：F 0.20、E 0.30、S 0.35、M 0.15。
- 收费、广告、商家相关的改动只做方案，并打 `needs-user`。不收钱的愿付测试可以出现在游戏里，但要写明「还没开卖」。
