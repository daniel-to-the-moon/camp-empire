# Vanilo 链接：一句话把游戏带到某处（#159 第一步）

给 agent 和玩家看的说明。地点、引导步骤、场景和全部参数的机读清单在 [`/vanlife/agent.json`](../public/vanlife/agent.json)。它由 `node scripts/gen-agent-json.mjs` 从代码和 `public/vanlife/scenes/*.json` 生成，别手改。CI 会检查它和代码是否同步：`scripts/devloop/agent-json.test.mjs` 做一遍，冒烟测试在浏览器里再对一遍。

## 两条规矩

1. **跳关、改时间、给金币只在沙盒里。** 链接里带 `scene`、`goto`、`time`、`skip`、`auto`、`view`、`sandbox` 中任何一个，打开的都是沙盒：每次从新档开始，只写 `manmankai.sandbox.v1`，不读也不写正式存档 `manmankai.save.v1`。
2. **正式存档只接受导航。** `?nav=<地点 id>` 只把导航标到那儿（小地图、车机、光柱），不传送，也不改任何数值。

## 场景链接 `?scene=<id>`

打开 `public/vanlife/scenes/<id>.json`，把这一局摆成那个样子。顶部有一行「场景试玩 · 不会存档」，旁边的「回到我的营地」会去掉参数重新打开，回到正式存档。

- **可复现。** 场景带 `seed`，来访车和「今天想做的事」都按它抽。同一条链接打开两次，地点、时间、金币、引导步骤、来访车都一样。
- **出错也安全。** 场景找不到、id 不合法，或者 JSON 没通过校验，顶部会说「没找到能用的场景」，留在一局不存档的普通开局，存档不碰。

| 场景 | 链接 | 摆成什么样 |
|---|---|---|
| 镜湖印章亭 | `/vanlife/?scene=lake-stamp` | 第 2 天 08:10，车停在镜湖边，往前挪一点就能盖章；营地停着 1 辆来访车 |
| 黄昏营地 · 三辆来访车 | `/vanlife/?scene=dusk-camp` | 第 3 天 18:20，在家位，三个车位都停了人，侧边帐支着，火塘点着 |
| 山口修车厂 | `/vanlife/?scene=garage` | 第 2 天 10:30，人站在修车厂车间里，可以找老秦师傅 |
| 露营者想搭车 | `/vanlife/?scene=carpool` | 第 2 天 10:00，2 号位的露营者走到路边举手，想搭你的车去镜湖 |
| 第一夜的火塘 | `/vanlife/?scene=first-campfire` | 第 1 天 20:30，引导停在「下车生火」，人站在火塘边，兜里正好 3 捆柴 |
| 清晨的日出坡 | `/vanlife/?scene=dawn-hill` | 第 2 天 05:40，车停在日出坡顶，远眺镜头 |

线上地址是正式地址加上面的路径，例如 `https://camp-empire.pages.dev/vanlife/?scene=dusk-camp`。加 `&lang=en` 看英文版。

### 场景文件（v1）

字段校验很严：多一个字段、少一个必填、取值不对，都算不合格。完整的字段说明见 `agent.json` 的 `sceneFields`。

- 必填：
  - `id`：和文件名一致。
  - `title`、`desc`：都是 `{ "zh", "en" }`。
  - `place`：地点 id。
  - `quest`：引导步骤 id，或 `"free"`（引导已过完）。
  - `time`：`"HH:MM"`。
  - `day`：第几天。
  - `seed`：随机种子。
- 可选：
  - `gold`：金币，默认 1000。
  - `wood`：柴火捆数。
  - `visitors`：来访车，0–3 辆，依次停进 1、2、3 号位。
  - `upgrades`：已装的升级件。
  - `awning`：侧边帐是否支开，要先在 `upgrades` 里装上侧边帐。
  - `fire`：火塘是否点着。
  - `view`：镜头，`follow`、`first` 或 `far`。
  - `carpool`：`{ "pitch", "sight" }`，让这个车位的露营者来问搭车。

加场景时，在 `public/vanlife/scenes/` 放一个新文件，跑一次 `node scripts/gen-agent-json.mjs`，把生成的 `agent.json` 一起提交。

## 地点 id

`home` 家位 · `shop` 旧镇补给站 · `gate` 营地大门 · `lake` 镜湖 · `hill` 日出坡 · `woods` 松林空地 · `mill` 麦田风车 · `ford` 浅滩 · `pass` 云岭垭口 · `dunes` 沙湾 · `garage` 山口修车厂 · `garagein` 修车厂车间里（步行） · `fire` 火塘（步行） · `jar` 铁皮罐（步行）

正式存档里标导航：`/vanlife/?nav=mill`。

## 引导步骤 id（第一天的九步）

`drive` 出发 · `steer` 打方向 · `horn` 按喇叭 · `wood` 捡三捆柴 · `home` 回家位停好 · `fire` 下车生火 · `greet` 向露营者招手 · `jar` 看看铁皮罐 · `shop` 去旧镇补给站；`free` 表示引导已过完。

用字符串 id，不用数组下标：「第 12 步」按 0 还是按 1 数会有歧义。这几个 id 暂时在 `public/vanlife/js/scene.js` 里按顺序补上，因为 #206 正在改 `G.GUIDE` 那几行。等它合入后，再把 id 挪进 `game.js` 的定义里，id 本身不变。

## 其他沙盒参数（以前就有）

`?auto=1&skip=1&goto=hill&time=6&view=first`：跳过开场、跳过引导、到日出坡、早上 6 点、座舱视角。`carpool=1`：沙盒里露营者也会自己来问搭车。控制台里还有 `Vanilo.state()`、`Vanilo.goto()` 等。

`gone=<小时>`（#208）：假装离开这么久再回来，看房车自己出门的结果（如 `?auto=1&away=1&gone=7`）；`away=1` / `away=0` 指定 B / A 组。这两个参数本身不开沙盒，要和上面任何一个一起用。控制台 `Vanilo.away(3)`、`Vanilo.trip()`。细节见 [PLAYTEST_VANLIFE.md](PLAYTEST_VANLIFE.md)「你不在的时候」。

## 还没做

- `window.vanilo` 稳定 JS 接口：第二步。
- MCP：第三步，等 #133 有了服务端再做。
- 带别人营地信息的分享。
