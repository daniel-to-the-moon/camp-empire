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

| 文件 | 来源 | 许可证原文（摘录） | 改动 | 入库 |
|---|---|---|---|---|
| [public/vanlife/audio/81173__mkoenig__horn-honk.wav](../public/vanlife/audio/81173__mkoenig__horn-honk.wav) | [Horn Honk.wav](https://freesound.org/people/mkoenig/sounds/81173/) by mkoenig（Freesound 81173，2009-10-07） | 条目页「Go to the full license text」指向 <http://creativecommons.org/licenses/by/3.0/>，链接文字「Attribution 3.0」（2026-12-01 读取）。该许可证摘要页：「Share — copy and redistribute the material in any medium or format for any purpose, even commercially.」「Attribution — You must give appropriate credit, provide a link to the license, and indicate if changes were made.」Freesound 署名对话框原文：`Horn Honk.wav by mkoenig -- https://freesound.org/s/81173/ -- License: Attribution 3.0`。条目描述：「My wives van honking its horn」。页面标注：Wave (.wav)，0:01.750，301.6 KB，44.1 kHz，16 bit，Stereo。 | 未转码、未裁切。本地文件：308844 字节；RIFF WAVE，Microsoft PCM，16-bit stereo，44100 Hz，77200 帧，时长 1.7505668934240364 s；sha256 `b7df5fa4dbc2a9412b511df330e3851e893ecc70cd757152b122d4de81f1d7d6`。 | [PR #163](https://github.com/daniel-to-the-moon/camp-empire/pull/163)（#151 的提交版，待试听，不合并） |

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
