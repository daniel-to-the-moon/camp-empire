# Host Q 的表情分镜

[八页 PDF](host-q-expression-storyboard.pdf) · [原四页玩法与动作分镜](../host-q-imagegen-storyboard.pdf)

翻到第 2 页，可以连着读出 Host Q 认出朋友、请他看空位、留心倒车、确认停稳这四种反应。F07 的视线还跟着车尾，嘴角收平；到 F08，目光才回到驾驶员脸上，重新露出笑意。这些表情属于同一个营主，玩家切换到旅行视角时保持同一张脸。[已定玩法 #89](https://github.com/daniel-to-the-moon/camp-empire/issues/89)

| 分图 | 镜号 | 看什么 |
| --- | --- | --- |
| [01　从营地到驾驶位](01-departure-face.jpg) | F01–F04 | 待机半睁、寻找房车、垂眼看仪表、回看路面。F04 是给建模师看的反打特写。 |
| [02　迎车到停稳](02-hosting-face.jpg) | F05–F08 | 认出好友、指路时开口、看车尾时收住笑、实际停稳后放松。 |
| [03　送别与途中相遇](03-encounters-face.jpg) | F09–F12 | 目送、回应 NPC、判断水线、拖车返营的失落。 |
| [04　六个玩法分支](04-gameplay-branches.jpg) | F13–F18 | 打卡到账、邀请好友、收到停车费、装备升级成功、油耗提醒、车位被占。 |
| [05　眼睑与嘴唇](05-blink-mouth.jpg) | Blink、Mouth_Open | 各三格，同步闭眼再睁回、合唇到简单开口再合回。 |
| [06　抬眉与轻皱眉](06-brows.jpg) | Brow_Raise、Brow_Frown | 各三格，眼口固定。比较眉眼间距及眉心倾角。 |
| [07　营地生活的九种反应](07-camp-life.jpg) | T01–T09 | 轻点、闲置、侧边帐、收礼、合影、泊回家位、篝火、晨醒、看雨。 |
| [08　交谈与接送的斜侧面](08-dialogue-angles.jpg) | T10–T15 | 同角度对照听与答，再看弹琴与听琴、NPC 完成停靠与离开。 |

F01–F12 与原动作分镜逐镜对应。F13–F18 补齐 #89 分支，每种触发配一张反应峰值图，具体眉眼力度是本次美术演绎。T01–T15 取自 #36 的候选清单与帐下概念讨论，单列供讨论。读档恢复可复用 F01；NPC 有台词时用 T10 的倾听和 F10／T11 的开口。讨论中的技能卡托管接待也可复用这组脸，实际交谈依相应玩法许可与结果触发。[角色触发提案 #36](https://github.com/daniel-to-the-moon/camp-empire/issues/36) · [帐下三联概念](https://github.com/daniel-to-the-moon/camp-empire/issues/36#issuecomment-7162817952) · [技能卡纸面打样](../../../SKILL_CARDS.md)

## 给建模师的对照方法

- **先定静态脸。** 用 F01 的正面与 T10 的斜侧对回 B 三视图。两侧上睑略耷，虹膜上缘被盖住，眼白仍可见。留住短粗眉、小鼻、闭口浅笑与暖棕发。F17 的眼白短暂增多，T02 的大开口用于哈欠；做静态脸时回到 F01。[B 方案正面原图](https://github.com/daniel-to-the-moon/camp-empire/blob/ba1a98222c95d17da381cc9b9124d55b2c7e5346/docs/visual/host-q-tripo-r3s1-rfc/refs/tripo-inputs/front.png) · [建模师的眼形更正](https://github.com/daniel-to-the-moon/camp-empire/issues/117#issuecomment-7253155939)
- **先看闭眼和开口是否可做。** 用 05 页对照眼睑能否遮住眼白，嘴合上时能否恢复原唇线；用 T10／T11 的侧前方确认唇间暗部有深度。看线框时分别指出上睑可动的边与上下唇能分开的边。玩法策划建议首批优先眨眼、简单开口，眉部现在预留，实际排期仍待确定。说话用简单开合循环。[四项叠加表情 #106](https://github.com/daniel-to-the-moon/camp-empire/issues/106#issuecomment-7220693088) · [玩法策划的优先级意见](https://github.com/daniel-to-the-moon/camp-empire/issues/117#issuecomment-7251517790)
- **把专注和失落区分开。** 06 页下排中央的眉头向内、略低于眉尾。F12 的内眉稍高，嘴角向下，才读成失落。第一版误把轻皱眉画成眉头上挑，本版已重画。实际模型以轻微力度对照，在手机游戏视距缩看一次。横向视线和嘴角细差是场景表演提示，33 个场景可以复用这四项基础变化。
- **回交同机位实物。** 请附候选号或哈希、正面中立脸和侧前方眼唇线框；已经可动的项，再附中立／峰值／回到中立的连续画面。优先说明眼周与鼻侧的色斑是否仍干扰睑线，以及上下唇现在能否分开。wip06 记录曾缺开口环线，wip07 报告仍有眼鼻脏斑；wip08 开工说明把手部列作优先项。这套 ImageGen 特写只给出面部目标，当前网格的可动性须由实物回交确认。[wip06](https://github.com/daniel-to-the-moon/camp-empire/issues/117#issuecomment-7252687694) · [wip07](https://github.com/daniel-to-the-moon/camp-empire/issues/117#issuecomment-7253012028) · [wip08 开工记录](https://github.com/daniel-to-the-moon/camp-empire/issues/117#issuecomment-7253142224)
