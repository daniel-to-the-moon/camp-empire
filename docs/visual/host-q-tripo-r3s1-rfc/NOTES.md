# Host Q r3s1 · 本地拆件、材质槽与顶点色

本轮是 r3 P2.0 原始低模的本地清理，不是造型过关，也没有绑骨。未跑 Tripo、未买积分、未覆盖 r1 / r2 / r2s3 或 r3 raw、未开 GitHub PR、未合并任何分支。

编辑只写在 `/workspace/camp-empire-characters/tripo-r3s1/`。Blender 5.3.0 无界面路径，全程 Object / Edit / bmesh，没有进入 Sculpt Mode。

## 源（只读，已核对未改）

| 项 | 值 |
| --- | --- |
| P2.0 raw | `../tripo-r3/glb/host_q_tripo_p20_r3_raw.glb` |
| SHA256 | `196afa08498f1f0bfe3d623a3a84c30f873c340827b84a03f7e7c9e2de91543e` |
| 导入 | 单网格，9,097 顶点，**17,661 三角**，28 个连通岛，无 UV、无顶点色，高 1.0 m，脚底 z=0 |
| 颜色/造型参考 | `../refs-b/tripo-inputs/{front,left,back}.png`（B 图） |
| H3.5 高模 | 未导入（4,803,734 三角，只作雕刻参考，本轮不需要） |

r3 raw 关了 Tripo 贴图，所以没有颜色；本轮按 B 图投影补回顶点色，没有另造一套新色板。

## 改了什么

1. **拆成三个未合并物体**。P2 导入后是一个物体，但 28 个岛本来就没焊在一起。按连通岛分类后合并为：
   - `HostBody`：毛衣+头、五官岛、耳朵、手、短裤、袜/腿、鞋及鞋带
   - `HostHair`：主发 + 左右两绺侧发（物体内仍是 3 个岛，没有焊死）
   - `HostCap`：帽冠 + 后开口调节带/带扣（5 个岛，没有焊进身体或头发）
2. **材质槽升级**（相对 r2s3 的单槽 `host_mat`）：
   - `HostBody`：`mat_sweater` / `mat_shorts` / `mat_socks_shoes` / `mat_skin`
   - `HostHair`：`mat_hair`
   - `HostCap`：`mat_cap`
   各槽都用顶点色 `Color`（BYTE_COLOR，corner）作 albedo，无 UV。毛衣与头、袜子与小腿是在同一岛上按高度划分的，没有对切开洞。
3. **顶点色按 B 三视图投影**，再按部件钳制到从 B 图取样的米色帽/衣、棕发、绿短裤、肤色、米白鞋袜。短裤两条白杠还在，但减面后几乎看不清。
4. **按预算减面**。短裤是薄壳，第一次按 160 面塌缩会出尖刺，已先剥掉部分内衬，再减到 400 面。没有靠丢掉帽子或头发来压预算。
5. **统一缩放**：先把脚底放到 z=0，再整体缩放，使帽顶扣为 **1.32 m**。回读 GLB（Blender 再转回 Z-up）脚底 z=0，帽顶 1.32 m。

**没有**补五指关节圈，也**没有**绑骨。

## 三角面（游戏版，回读确认）

| 物体 | 三角 | 顶点 | 岛 | 材质 |
| --- | ---: | ---: | ---: | --- |
| HostBody | 1,847 | 1,001 | 20 | sweater 296 + shorts 400 + socks_shoes 348 + skin 803 |
| HostHair | 551 | 308 | 3 | mat_hair |
| HostCap | 516 | 278 | 5 | mat_cap |
| **合计** | **2,914** | 1,587 | — | 6 个独立材质 |
| 预算 | 3,000 | — | — | 余量 86 |

减面前的可编辑拆件在 `blender/host_q_tripo_p20_r3s1_hi.blend`（仍是 1.0 m 原始尺度、未上色的分岛物体）。

## 轴向与尺度

编辑时：Blender Z-up，脚底 z=0，面向 −Y，角色 +X 为角色左侧。

导出 GLB：Y-up，+Z 向前，脚底 y=0，角色 +X 仍为左侧。`export_apply=True`，三件物体位移为零、缩放为 (1,1,1)。

| 项 | 值 |
| --- | --- |
| 帽顶扣高度 | **1.320000 m**（目标 1.32 m） |
| 戴帽组装 bbox（Blender Z-up 回读） | (−0.2981, −0.2502, 0.0000) → (0.2983, 0.2480, 1.3200) |
| 帽 bbox | x ±0.18，y −0.142（帽舌前）→ +0.207（后沿），z 1.087–1.320 |

对照预览里的「left」是角色左侧；B 的 SIDE 朝右，所以另存了 `*_left_flip_for_B.png`，对照图用翻转后的侧视。

## 手指：现在还不能绑

官方 UAL 骨架每只手有拇指 + 四指、各 3 节（DEF-thumb / DEF-f_index / middle / ring / pinky .01–.03）。这版手仍是「拇指 + 连体四指」的连指手套，没有五根分开的手指，也没有每指 3 圈关节环。俯视特写同样看不到分指。

无界面的后台 Blender 不能进 Sculpt Mode（会崩溃），在纯 Edit / 塌缩减面里做不出可信的五指重拓扑。本轮没有造假手指。后面要能绑动画，需要一次有视窗的 GUI 雕刻/重拓扑，再对关节补环线。

## 质检

`qa_check.py --profile game --no-uv`。项目用顶点色、无 UV，所以跳过 UV，并在此注明原因。没有把 `mesh_stats.py --budget web` 当成 3000 预算。

- HostCap：非流形 0，退化面 0，缩放已应用。34 条边界边（后开口与带件），5 个岛，属预期。
- HostHair：非流形 0，2 条线框边，3 个岛（主发 + 两侧发），属预期。
- HostBody：29 条非流形边、29 条法线不一致边、7 条线框边、3 对共面重叠三角、186 条边界边。来自 Tripo 原岛、薄壳短裤剥内衬，以及袜/衣的未切开分区。本轮未宣称修干净，记录在案。

帽与发在组合检查里不记成 floating（与身体一起作为一件角色资产）。

## 还存在的问题（如实，未过造型关）

1. **不是造型过关，也没有绑骨。** 需要再复审。
2. **眼睛仍是眯缝**，和 B 图的睁眼差一截。眼皮是单独的扁片，没有改眼形。
3. **手指不能绑**：见上。特写在 `previews/r3s1_hand_charL_plusX_front.png` 与 `..._above.png`。
4. 脸和眉眼减面后偏块面，右脸/眼周有一些难看的折面。
5. 短裤下摆发锯齿，B 图那两条白色裤杠几乎丢了。
6. 袜与小腿的材质分界是按高度投的，背面有锯齿状穿插，不是干净一圈。
7. 顶点色是从 B 图投影回来的，总方向对（米色帽衣、棕发、绿裤、肤色、米白鞋袜），但偏灰、帽舌底会沾到头发棕，皮肤也不如 B 图那么粉。
8. 帽冠正面有两处较深的凹面/暗块，可能是减面后面片内凹，不是顶扣丢失（顶扣高度仍是 1.32 m）。
9. 身体网格仍有非流形和少量共面重叠，见质检。

## 交付文件

| 文件 | SHA256 |
| --- | --- |
| `glb/host_q_tripo_p20_r3s1.glb`（84,908 字节） | `ff1331a1109fdbbdb3f5098505730aaef7449bff315f061e9d6cc864445ae889` |
| `blender/host_q_tripo_p20_r3s1_game.blend` | `6b9f020cd0e7fdbaa1b265690e6a57a4366ce4b513d3ce4359b184b8e4e5cf93` |
| `blender/host_q_tripo_p20_r3s1_hi.blend`（减面前分岛，1.0 m，未上色） | `6d2d8f4e9eb40b6fc89718f6f7bac6c424a03102b8dbeb4471f4c53a05473aed` |
| r3 P2.0 raw（只读源，再核一次） | `196afa08498f1f0bfe3d623a3a84c30f873c340827b84a03f7e7c9e2de91543e` |

给盛俊看的预览：

- `previews/r3s1_vs_B_compare.png` — B / clay / 顶点色 / 材质槽，三视对照（侧视已翻成与 B 相同朝右）
- `previews/r3s1_matid_front.png` — 六槽可分离：青帽、洋红发、米色衣、绿裤、粉肤、黄鞋袜
- `previews/r3s1_hand_charL_plusX_front.png` 与 `..._above.png` — 手仍是连指，没有关节圈
- clay / vcol 的 front、left、left_flip_for_B、back，以及头部特写

脚本：`scripts/build_r3s1_cleanup.py`。统计与质检：`work/r3s1_cleanup_stats.json`、`work/qa_r3s1.json`。
