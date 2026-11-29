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

## 已入库资产

入库时逐件补一行。许可列只写查到的条款原文；页面或包内没写的，写「未核实」。

| 文件 | 来源 | 许可/条款 | 说明 | 入库 |
|---|---|---|---|---|
| [assets/characters/p20_r3_textured_2k.glb](characters/p20_r3_textured_2k.glb) | 官方 Host Q Tripo P2.0 原生 2K 贴图包，文件名 `p20_r3_textured_2k.glb`。SHA256 `b4e75e00e018b86956e291849c4721e269221314d74afad9a2538e59febbdde0`（1753532 字节）。生成器标记为 Tripo。账号套餐与条款页面本次没有查到。不是 wip14，也不是把旧 2K 投射到 H3.5 低模上的那一版。 | 未核实 | **预览对照**，不是造型过关，不是游戏低模交付，未开绑。单网格，索引三角 17661（Studio 记 Quad 9893、顶点 9097），超出约 3000 三角的游戏预算。导入高度 1 m、脚底 y=0、Y-up。basecolor（2K JPEG）打在 GLB 内，字节未改，没有减面、没有重烘焙。游戏默认加载这一份：整组均匀缩放到帽顶 1.32 m，站在家位垫地、车头右侧（见 `src/client/hostPreview.ts`）。 | [预览 PR #121](https://github.com/daniel-to-the-moon/camp-empire/pull/121)（请不要合并） |
| [assets/characters/Host-Q-B-r3s2-wip14.glb](characters/Host-Q-B-r3s2-wip14.glb) | 官方 Host Q 预览包 wip14，文件名 `Host-Q-B-r3s2-wip14.glb`。SHA256 `16ddaeefe4d08b719f24908d2229a982953d06d13e163290c982bb50d801c920`（2137392 字节）。H3.5 重做的游戏低模，贴图是旧 2K 投射。生成工具与条款页面本次没有查到。 | 未核实 | 文件保留。**游戏预览不再默认加载。** 索引三角 body 1966、hair 558、cap 432，合计 2956。不是本次要看的 Tripo 原贴图。 | [预览 PR #121](https://github.com/daniel-to-the-moon/camp-empire/pull/121)（请不要合并） |

## 参考图（不是资产）

| 文件 | 用途 | 来源 |
|---|---|---|
| [docs/visual/character-reference.png](../docs/visual/character-reference.png) | 人物造型参照，缩至 1200×600 | 用户 2026-11-26 提供；**GPT Image 生成**（用户 2026-11-26 确认）。生成渠道：**OpenAI API**（用户 2026-11-27 确认），适用 OpenAI Services Agreement，见下节。生成者使用服务时的居住地：待用户说明（决定合同方与适用法律）。生成输入（提示词或参考图）：待用户说明（须确认不含 MXGARAGE 旧 GLB、旧 viewer 截图或其渲染图，CHARTER 第三节第 1 条）。条款见下节。只作造型参照，不作贴图、不作 AI 生成输入、不入游戏资源。 |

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

对本图的适用性：**待核实**。渠道已确认为 API，适用 Services Agreement；仍缺生成者居住地、生成输入是否含 MXGARAGE 素材两项，Usage Policies 与 Sharing & Publication Policy 也未读。在补齐前沿用上表限制：只作造型参照，不作贴图、不作 AI 生成输入、不入游戏资源。
