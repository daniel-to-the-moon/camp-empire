# 资产来源台账

依 [CHARTER.md](../CHARTER.md) 第三节第 1 条：每件第三方或生成资产入库前，在此记下来源、许可证原文、核实日期。「已核实」只指下表引用的页面文字；页面没写的事项一律记为未说明。

## 已核实的候选来源（2026-11-26，Claude 读取官方页面）

| 来源 | 许可证 | 页面原文（摘录） | 状态 |
|---|---|---|---|
| [Kenney Nature Kit](https://kenney.nl/assets/nature-kit) | CC0 | 「License Creative Commons CC0」；330 件；v1.0（2020-04-29） | 选用（起步组合） |
| [Quaternius Universal Animation Library](https://quaternius.com/packs/universalanimationlibrary.html) · [OGA 页](https://opengameart.org/content/universal-animation-library) | CC0 | 「Free to use in personal, educational and commercial projects. (CC0 License)」；格式 FBX/GLB/Blend；Standard 版 45 个动画，Source 版 120+（付费）；「universal humanoid rig … ready for retargeting」 | 选用（起步组合）；逐个动画名未列出，下载后核对 |
| [Kenney City Kit (Roads)](https://kenney.nl/assets/city-kit-roads) | CC0 | 「License Creative Commons CC0」；70 个文件；v2.0（2025-03-13） | 许可可用，画风不选 |
| [Kenney Survival Kit](https://www.kenney.nl/assets/survival-kit) | CC0 | 「License Creative Commons CC0」；80 个文件；含动画 | 许可可用，起步不需要 |
| [Quaternius Ultimate Stylized Nature](https://quaternius.com/packs/ultimatestylizednature.html) | CC0 | 「free to use in personal and commercial projects」；63 个模型；带无缝贴图和法线贴图 | 许可可用，因贴图显存与画风不选 |
| [Quaternius Universal Base Characters](https://quaternius.com/packs/universalbasecharacters.html) | CC0 | 「Average 13k triangle count」；「Compatible with the Universal Animation Library」 | 许可可用，面数过高不选 |
| [Mixamo](https://helpx.adobe.com/en/creative-cloud/faq/mixamo-faq.html)（FAQ 更新于 2021-09-14） | Adobe 条款（非 CC） | 「You can use both characters and animations royalty free for personal, commercial, and non-profit projects」；需 Adobe ID；不对 Enterprise/Federated ID 及中国国家代码账号开放；未说明原始文件能否再分发 | 备选，不进起步组合 |

CC0 不要求署名；仍建议在游戏「致谢」里写 Kenney、Quaternius。

## 已核实的候选来源（2026-11-28，音效师读取官方页面）

第一批音效。下表来源页 HTTP 均为 200。「已核实」只指引用的页面文字。

| 来源 | 许可证 | 页面原文（摘录） | 是否允许随源码分发 | 状态 |
|---|---|---|---|---|
| [Kenney Interface Sounds](https://kenney.nl/assets/interface-sounds) | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) | 「License Creative Commons CC0」 | 是 | 选用（界面轻点 `select_001.ogg`、收取停车费 `confirmation_002.ogg`） |
| Freesound 6 条（作品页见下） | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | 各页标「Creative Commons 0」：「You can copy, modify, distribute and perform the sound, even for commercial purposes, all without the need of asking permission to the author.」 | 是（CC0 明确允许 distribute） | 选用。本次是官方 HQ 预览 MP3（原文件需登录，待补） |
| [OpenGameArt / PWL / Bell dings/chimes](https://opengameart.org/content/bell-dingschimes) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | 「License(s): CC0」；作者写「Releasing as public domain。」作品页提供 `bell_ding3.wav`（327.7 Kb，与入库文件 327748 字节一致） | 是 | 选用（购买成功） |
| [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | CC0 | 放弃版权；可复制、修改、分发，含商用，不必署名。不放弃专利或商标权。 | 是（版权层面）；商标另论 | 上列各条的许可证依据 |

Freesound 作品页（2026-11-28 再读，均为 Creative Commons 0）：

- GammaGool / Birds in the Slovenian Forest：https://freesound.org/people/GammaGool/sounds/850505/
- Nox_Sound / Night Cricket Calm Loop：https://freesound.org/people/Nox_Sound/sounds/637083/
- AndrewAlexander / car_idle_loop：https://freesound.org/people/AndrewAlexander/sounds/369053/
- KikeVilaplana / Car Engine Start Gravel Idle：https://freesound.org/people/KikeVilaplana/sounds/510828/
- Qvantor / UI Modal Open Chime：https://freesound.org/people/Qvantor/sounds/878249/
- MieckevanHoek / Car Stop：https://freesound.org/people/MieckevanHoek/sounds/765141/

CC0 不要求署名；本批致谢建议另写 Kenney、PWL，以及 Freesound 各条作者（GammaGool、Nox_Sound、AndrewAlexander、KikeVilaplana、Qvantor、MieckevanHoek）。

## 已入库资产

音效第一批（2026-11-28）。核实日期：2026-11-28（音效师读取官方页面 / 文件哈希）。「已核实」只指下表引用的页面文字。接入放到下一版本，本批无播放代码；规格见 [docs/AUDIO_M1_INTEGRATION_TODO.md](../docs/AUDIO_M1_INTEGRATION_TODO.md)。入库 PR：[#119](https://github.com/daniel-to-the-moon/camp-empire/pull/119)。

| 文件路径 | 触发 / 用途 | 来源包与版本 | 许可证 | 改动说明 | 时长 / 体积 / SHA256 | 风险与备注 | 入库 PR |
|---|---|---|---|---|---|---|---|
| `assets/audio/sfx-amb-day-gammagool-slovenian-forest.mp3` | 白天营地环境底（循环） | GammaGool / Birds in the Slovenian Forest，[Freesound 850505](https://freesound.org/people/GammaGool/sounds/850505/)，官方 HQ 预览 MP3 | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | 未裁切。维护者试听指定。 | 约 63.53 s，1.4 MB，`cec0999fe4d153388f87cfd476cc24f0533673130fc2812ff3d7143e7e6d275d` | 听感可能偏鸟鸣。原文件需登录，本次用官方 HQ 预览，待替换。 | [#119](https://github.com/daniel-to-the-moon/camp-empire/pull/119) |
| `assets/audio/sfx-amb-night-nox-cricket-calm.mp3` | 夜晚环境底（循环） | Nox_Sound / Night Cricket Calm Loop，[Freesound 637083](https://freesound.org/people/Nox_Sound/sounds/637083/)，官方 HQ 预览 MP3 | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | 未裁切。维护者试听指定。 | 约 59.83 s，1.4 MB，`4ee4af53ef2d1c3315eb3adf4271404779e76d259b46014b62a7a0951849f5b0` | 预览待替换为原文件。 | [#119](https://github.com/daniel-to-the-moon/camp-empire/pull/119) |
| `assets/audio/sfx-veh-idle-andrewalexander-loop.mp3` | 行驶中 / 怠速循环 | AndrewAlexander / car_idle_loop，[Freesound 369053](https://freesound.org/people/AndrewAlexander/sounds/369053/)，官方 HQ 预览 MP3 | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | 未裁切。维护者试听指定。 | 约 15.18 s，333 KB，`0f6efe6683afc87a16555d01a5034104b4d817a2a06e9cbb8caa7e00818b7ede` | **商标风险（已告知，维护者仍选定）**：CC0 不放弃商标权；作者其它车辆录音曾涉及 Honda 实拍可能，本条是否同属该车型未在页面写明，待核实。预览待替换为原文件。 | [#119](https://github.com/daniel-to-the-moon/camp-empire/pull/119) |
| `assets/audio/sfx-veh-start-kikevilaplana-gravel.mp3` | 车辆启动（一次性） | KikeVilaplana / Car Engine Start Gravel Idle，[Freesound 510828](https://freesound.org/people/KikeVilaplana/sounds/510828/)，官方 HQ 预览 MP3 再裁切 | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | 源条约 11.69 s；按维护者要求只保留前半段，ffmpeg 裁至约 5.88 s 并重编码 MP3。 | 约 5.88 s，122 KB，`14acdab85333b80b08a3999806c03dc442eb9c50836ebb80f253f8f2ccc3eea8` | 砂石表层可能偏噪。待原文件后再按前半段重裁。 | [#119](https://github.com/daniel-to-the-moon/camp-empire/pull/119) |
| `assets/audio/sfx-rwd-purchase-pwl-bell-ding3.wav` | 支付 / 购买成功（一次性） | PWL / Bell dings/chimes / `bell_ding3.wav`，[OpenGameArt](https://opengameart.org/content/bell-dingschimes) 作品页原文件 | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | 未裁切。维护者原选 Mixkit Achievement bell，因该许可不允许随源码再分发，2026-11-28 改选本条（试听包中的购买成功 CC0 首推）。 | 约 1.86 s，321 KB，`99b9cdb7b9536c97c6738f1e0762cc40a3e7ef81bc774b0b6e0322aa70c96434` | 作者声明 public domain。CC0 允许随源码分发。 | [#119](https://github.com/daniel-to-the-moon/camp-empire/pull/119) |
| `assets/audio/sfx-ui-click-kenney-select-001.ogg` | 界面轻点（一次性） | [Kenney Interface Sounds](https://kenney.nl/assets/interface-sounds)，`select_001.ogg`，官方原文件 | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) | 未裁切。维护者试听指定。 | 约 0.04 s，5.4 KB，`aec0c31ea934a35936ae0d2ab8fac8123c93aa5647f935853a58dbaf90278b7a` | 极短。致谢建议写 Kenney。 | [#119](https://github.com/daniel-to-the-moon/camp-empire/pull/119) |
| `assets/audio/sfx-rwd-gift-qvantor-modal-chime.mp3` | 每日礼物到账（一次性） | Qvantor / UI Modal Open Chime，[Freesound 878249](https://freesound.org/people/Qvantor/sounds/878249/)，官方 HQ 预览 MP3 | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | 未裁切。维护者试听指定。 | 约 1.03 s，25 KB，`c77cc5b681fa5ce2dbc5eb4c56294aeec2e039b1deef101c8867a11bb9b58d11` | 预览待替换为原文件。 | [#119](https://github.com/daniel-to-the-moon/camp-empire/pull/119) |
| `assets/audio/sfx-veh-pass-mieckevanhoek-first5s.mp3` | 会车（一次性） | MieckevanHoek / Car Stop，[Freesound 765141](https://freesound.org/people/MieckevanHoek/sounds/765141/)，官方 HQ 预览 MP3 再裁切 | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | 源条约 8.30 s；按维护者要求只保留前 5 秒，ffmpeg 裁至约 5.04 s 并重编码 MP3。 | 约 5.04 s，108 KB，`30e19c0830268a45bb8d6a2532411f07f0d16e690b160603f607112d2e3b6157` | 作者描述为 “Car being turned off” / Car Stop。维护者指定为「会车」，不要当作泊入或熄火音。待原文件后再按前 5 秒重裁。 | [#119](https://github.com/daniel-to-the-moon/camp-empire/pull/119) |
| `assets/audio/sfx-rwd-collect-kenney-confirmation-002.ogg` | 收取停车费成功（一次性） | [Kenney Interface Sounds](https://kenney.nl/assets/interface-sounds)，`confirmation_002.ogg`，官方原文件 | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) | 未裁切。维护者试听指定。 | 约 0.54 s，14 KB，`33b17a9a9a2397c62b285c52c33a907fdffb476909c99e42dde603f6a7a8b12c` | 致谢建议写 Kenney。 | [#119](https://github.com/daniel-to-the-moon/camp-empire/pull/119) |

Mixkit Achievement bell（[目录](https://mixkit.co/free-sound-effects/bell/)，[SFX Free License](https://mixkit.co/license/modal/sfxFree/)）曾被维护者选定为购买成功音。许可允许用于商业游戏等 End Product，但写明不得把该素材单独、作为素材库、或随源码再分发（「You can’t redistribute the Item on its own, as stock, in a tool or template, or with source files.」）。因仓库为公开源码仓库，2026-11-28 维护者改选 CC0 的 PWL `bell_ding3`（本表 `assets/audio/sfx-rwd-purchase-pwl-bell-ding3.wav`）。该 Mixkit 原始文件**不入库**。它曾出现在未合并的 [PR #118](https://github.com/daniel-to-the-moon/camp-empire/pull/118) 历史中；请不要合并该 PR。已公开副本无法保证从 GitHub 彻底消除。本分支历史中从未包含该文件。

vanlife 体验版（2026-12-24 登记，Claude Code）：

| 文件路径 | 用途 | 来源 | 许可证 | 改动说明 | 体积 / SHA256 前 16 位 | 风险与备注 |
|---|---|---|---|---|---|---|
| `docs/logo-proposals/*.svg` | logo 备选方案，未进游戏 | Grok 2026-12-26 按用户要求绘制。S/K/R 九套的字标是 Inter 字形轮廓（Inter，SIL Open Font License 1.1），图形为原创几何切角。A–D 为手绘路径。见该目录 README | 图形为本仓库原创稿。字形轮廓来自 Inter，按 OFL 1.1 使用；SVG 内不再附字体文件 | 未替换线上 `logo.webp` / `icon.png` | 各文件数 KB 到数十 KB | 未做商标检索；选定后再入库游戏目录 |
| `public/vanlife/img/logo.webp`、`icon.png` | 游戏 logo、网页标签图标 | 用户 2026-12-24 在 [#281](https://github.com/daniel-to-the-moon/camp-empire/pull/281) 评论里提供的截图（2278×560 PNG） | 用户说明（2026-12-24）：和 GPT 一起创作。若用的是个人版 ChatGPT，适用 [OpenAI Terms of Use](https://openai.com/policies/row-terms-of-use/)（2026-01-01 生效，2026-12-24 再读）：「own the Output」；没有单独写商用；「output may not be unique」；不得把输出说成纯人工创作。经 API 或企业版生成则适用另一份协议（见下文）。使用渠道**待核实** | 去掉浅色底、裁边、缩小；`icon.png` 只取 i 上的小人头 | 34 KB `99b7d3407ecfe807`；17 KB `c4b4c367f331930e` | 归属以法律允许为限，AI 生成部分能否取得著作权各地不同；没有做商标检索，申请商标前要做 |
| `public/vanlife/audio/hohoho.mp3` | 坐骑鸣笛的圣诞老人笑声 | canucklovingbrit /「santa - ho ho ho #2」，[Freesound 110642](https://freesound.org/people/canucklovingbrit/sounds/110642/)，站上 128 kbps 试听版 | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)（2026-12-24 在作品页核对） | 见体验说明 | 约 2.6 s，60 KB，`a0b29a4f94b717ed` | 不要求署名 |
| `public/vanlife/audio/page1.mp3` | 翻书页 | Rookster /「Paper_Flip_01」，[Freesound 615337](https://freesound.org/people/Rookster/sounds/615337/)，站上 HQ 试听版 | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)（2026-12-24 在作品页核对） | 未裁切；播放时音量、快慢略有变化 | 约 0.8 s，23 KB，`768a63b0ba2ecfbf` | 不要求署名 |
| `public/vanlife/audio/page2.mp3` | 翻书页、翻开封面 | music_is_wiggly_air /「page turn - paper book」，[Freesound 783672](https://freesound.org/people/music_is_wiggly_air/sounds/783672/)，站上 HQ 试听版 | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)（2026-12-24 在作品页核对） | 未裁切；播放时音量、快慢略有变化 | 约 0.7 s，20 KB，`f52f8b1a0f1dd855` | 不要求署名 |
| `public/vanlife/audio/page3.mp3` | 翻书页 | cameronpride /「Page flip.wav」，[Freesound 676674](https://freesound.org/people/cameronpride/sounds/676674/)，站上 HQ 试听版 | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)（2026-12-24 在作品页核对） | 未裁切；播放时音量、快慢略有变化 | 约 0.6 s，17 KB，`a5cba2f359254b63` | 不要求署名 |
| `public/vanlife/audio/bookshut.mp3` | 合上画册 | mlestn1 /「bookclosing.wav」，[Freesound 83239](https://freesound.org/people/mlestn1/sounds/83239/)，站上 HQ 试听版 | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)（2026-12-24 在作品页核对） | 未裁切；播放时音量、快慢略有变化 | 约 0.6 s，15 KB，`43007de424ecf1c0` | 不要求署名 |

## 参考图（不是资产）

| 文件 | 用途 | 来源 |
|---|---|---|
| [docs/visual/character-reference.png](../docs/visual/character-reference.png) | 人物造型参照，缩至 1200×600 | 用户 2026-11-26 提供；**GPT Image 生成**（用户 2026-11-26 确认）。生成渠道：**OpenAI API**（用户 2026-11-27 确认），适用 OpenAI Services Agreement，见下节。生成者居住地：**中国大陆**（非 EEA、瑞士、英国；用户 2026-11-27 确认）。实际调用 API 时所在地区：**待核实**（用户确认的是居住地，不据此推定）。生成输入：**不含 MXGARAGE 素材**（用户 2026-11-27 确认，CHARTER 第三节第 1 条）。条款见下节。只作造型参照，不作贴图、不作 AI 生成输入、不入游戏资源。 |

### GPT Image 条款核实（2026-11-26，Claude 读取官方页面）

来源：[OpenAI Terms of Use](https://openai.com/policies/row-terms-of-use/)（「Published / Effective: January 1, 2026」），适用于「ChatGPT, DALL·E, and OpenAI's other services for individuals」。

- 归属：「you (a) retain your ownership rights in Input and (b) own the Output.」「We hereby assign to you all our right, title, and interest, if any, in and to Output.」（前提：「As between you and OpenAI, and to the extent permitted by applicable law」）
- 商用：页面未单独说明。
- 不唯一：「output may not be unique and other users may receive similar output from our Services.」
- 相关限制：不得「Represent that Output was human-generated when it was not」；不得「Use Output to develop models that compete with OpenAI」；不得侵犯他人权利；另须遵守 Usage Policies 与 Sharing & Publication Policy（**未读，待核实**）。
- 本节摘录的个人服务条款**不适用于本图**（本图经 API 生成，见下节）；保留作对照。

### OpenAI Services Agreement 核实（2026-11-27，Claude 读取官方页面）

来源：[OpenAI Services Agreement](https://openai.com/policies/services-agreement/)（「Updated: December 1, 2025」「Effective: January 1, 2026」）。适用范围：「This OpenAI Services Agreement only applies to use of OpenAI's APIs, ChatGPT Enterprise, ChatGPT Business, … and other services for customers who are businesses and developers」。本图经 API 生成，适用本协议。旧版 [Business Terms](https://openai.com/policies/business-terms/) 页面仍可访问但无生效日期，不作依据。

- 归属（4.1）：「Customer: (a) retains all ownership rights in Input; and (b) owns all Output. OpenAI hereby assigns to Customer all OpenAI's right, title, and interest, if any, in and to Output.」（前提：「As between Customer and OpenAI, to the extent permitted by applicable law」）
- 责任（4.3）：「Customer is solely responsible for all use of the Outputs and for evaluating the accuracy and appropriateness of Output for Customer's use case.」
- 不唯一（4.4）：「Output may not be unique, and other users may receive similar content from OpenAI's services.」
- 相关限制（3.3(e)）：除 Permitted Exception 外，不得「use Output to develop artificial intelligence models that compete with OpenAI's products and services」。是否须标明 AI 生成：本次读取的部分未见。Usage Policies 与 Sharing & Publication Policy **未读，待核实**。
- 商用：页面未单独说明。
- 合同方与适用法律（16.3、16.5）：本次只取得页面摘要、未取得原文，**待核实**。摘要称 EEA 或瑞士客户的合同方为 OpenAI Ireland Ltd.、其余为 OpenAI OpCo, LLC；EEA、瑞士、英国适用爱尔兰法律，其余适用加州法律。

对本图的适用性：**待核实**。渠道（API）、生成者居住地（中国大陆）、生成输入（不含 MXGARAGE 素材）已由用户确认；实际调用 API 时所在地区未确认。仍有三项未核实：一是 OpenAI [API 支持的国家和地区](https://help.openai.com/en/articles/5347006-openai-api-supported-countries-and-territories)是否包含中国大陆、在不支持的地区使用 API 有何后果（本次页面未能读取）；二是本图适用的合同方与适用法律（协议原文未取得，不从生成者居住地推定）；三是 Usage Policies 与 Sharing & Publication Policy。在核实前沿用上表限制：只作造型参照，不作贴图、不作 AI 生成输入、不入游戏资源。若核实为不支持地区，是否把该图撤出仓库或改用其他来源，届时交用户决定。

## 已核实的候选来源（2026-12-02，Claude 用户对话会话，经网页搜索读取 Fontsource 页面摘要）

vanlife 体验版的标题字体。字体文件不入库，由页面从 Google Fonts 加载；「已核实」只指下表引用的页面文字。

| 来源 | 许可证 | 页面原文（摘录） | 是否允许随源码分发 | 状态 |
|---|---|---|---|---|
| [Noto Serif SC（思源宋体）· Fontsource 页](https://fontsource.org/fonts/noto-serif-sc/about) | SIL OFL 1.1 | 「License OFL-1.1」；「Designer Google」；页面更新于 2026-03-12 | 页面未说明；OFL 1.1 条文本次未读，**待核实**后再决定是否把子集文件入库自托管 | 选用（vanlife 标题、按钮、数字）。通过 `fonts.googleapis.com` 加载 |

未核实：Google Fonts 官方作品页与其 API 服务条款（本次没有读取）；Google Fonts 在中国大陆的可达性。便签和画册用的楷体、正文用的黑体都是用户设备自带的系统字体，不随游戏分发。v0.4 及之前用过的 ZCOOL KuaiLe、Long Cang 没有登记过，v0.5 起不再使用。

## 圣诞宣传片（`public/promo/xmas-2026/`，2026-12-24）

画面由本仓库的 vanlife 逐帧渲染，配乐离线合成。成片里用到的外部素材：

| 素材 | 许可证 | 用途 |
|---|---|---|
| Great Vibes（字体） | SIL OFL 1.1 | 片中「Merry Christmas」；只以画面形式出现，字体文件不入库 |
| 《Jingle Bells》（James Pierpont，1857） | 公有领域 | 配乐旋律，按游戏里的吉他音色重新合成 |
| `public/vanlife/audio/hohoho.mp3`（Freesound 110642，canucklovingbrit） | CC0 1.0 | 片中 HO HO HO，核对记录见 `docs/PLAYTEST_VANLIFE.md` |

## vanlife 手写体（2026-12-25，读过许可证原文）

画册、路书、便签用的中英文手写体。只裁了游戏里用到的字，随游戏一起发布，不从 Google 加载；重裁用 `scripts/fonts/subset.py`。

| 文件 | 来源 | 许可证 | 备注 |
|---|---|---|---|
| `public/vanlife/fonts/hand-zh.woff2` | [小赖字体 Xiaolai v3.126](https://github.com/lxgw/kose-font/releases/tag/v3.126) | SIL OFL 1.1（仓库 `OFL.txt` 原文） | 裁剪版，约 310 KB；可商用、可内嵌、可改，不能单独卖字体 |
| `public/vanlife/fonts/hand-en.woff2` | [Patrick Hand](https://github.com/google/fonts/tree/main/ofl/patrickhand) | SIL OFL 1.1（仓库 `OFL.txt` 原文） | 裁剪版，约 9 KB |
| `public/vanlife/js/stickers.js` 里的 18 枚贴纸 | 本项目自己画的矢量图 | 项目自有 | 没有用外部图 |

许可证全文随字体放在 `public/vanlife/fonts/OFL.txt`。
