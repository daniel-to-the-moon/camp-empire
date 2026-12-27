/* campEmpire · 七页旧路书（#312）：房车自己出门，是在找回前主人留下的七页路书。这里只放文案和「第几章去哪儿」；行程和页面在 away.js。
   固定文案，不调模型。第 2、3 章谁先，第 6 章去哪边，由玩家选；没选就按第一项。故事里的人只在纸上出现，不在营地里扮真人。 */
'use strict';
(function () {
  const PAGES = {
    lake: () => tt('她说湖水太凉。我说那明天再说。结果我们在这儿住了六天。', 'She said the lake was too cold. I said, tomorrow then. We ended up staying six days.'),
    hill: () => tt('闹钟响了三次。第四次是太阳自己来的。', 'The alarm rang three times. The fourth time, it was the sun.'),
    woods: () => tt('夜里很静，静到听见他在偷吃饼干。', 'The night was so quiet I could hear him sneaking biscuits.'),
    shop: () => tt('补给站老板认得这辆车：「开它的人每回买两盒火柴。一盒带走，一盒留给后来的人。」', 'The supply-stop owner knew the van: “They always bought two boxes of matches. One to take, one to leave for whoever came next.”'),
    garage: () => tt('老秦擦着手说：「他们搬去有小孩的地方了。车留在我这儿，说不急着卖，等个愿意慢慢开的。」', 'Old Qin wiped his hands: “They moved to be near the grandchildren. Left the van with me. No hurry to sell, they said. Wait for someone who likes to go slowly.”'),
    dunes: () => tt('沙子进了鞋，也进了锅。最后一页先空着，总会有人接着写。', 'Sand in our shoes, sand in the pot. We are leaving the last page empty. Someone will carry on.'),
    pass: () => tt('风太大，帽子飞了。最后一页先空着，总会有人接着写。', 'Too windy, there goes the hat. We are leaving the last page empty. Someone will carry on.'),
    home: () => tt('听老秦说，它又上路了。车还爱往湖边跑吗？不用回信。', 'Old Qin tells us it is back on the road. Does it still head for the lake every time? No need to write back.')
  };
  const HOOKS = [
    () => tt('页角画着一辆车，跟你的有点像。', 'In the corner someone drew a van. It looks a bit like yours.'),
    () => tt('背面写着：另一页放在老地方。', 'On the back: the other page is in the usual place.'),
    () => tt('里面夹着一张旧镇的火柴盒纸。', 'Tucked inside is a matchbox label from Old Town.'),
    () => tt('老板又说：「你去问问老秦。」', 'Then the owner said: “Go and ask Old Qin.”'),
    () => tt('他看了看你的车：「我看你就挺慢的。」', 'He looked at your van: “You seem slow enough to me.”'),
    () => tt('那天它停了很久，才肯回来。', 'It stayed there a long while before it would come home.'),
    () => ''
  ];
  // 读完第 n 章时的小选择，决定第 at 章去哪儿
  const PICKS = {
    1: { at: 2, q: () => tt('下一页，让它往哪儿找？', 'Where should it look for the next page?'), o: [['hill', () => tt('往高处找', 'Up high')], ['woods', () => tt('往林子里找', 'In the woods')]] },
    5: { at: 6, q: () => tt('还差一页，让它往哪儿找？', 'One more to find. Which way?'), o: [['dunes', () => tt('往水边找', 'By the water')], ['pass', () => tt('往山上找', 'Up the mountain')]] }
  };
  const ENDS = [() => tt('它还是爱往湖边跑。', 'It still heads for the lake.'), () => tt('我们不赶时间。', 'We are in no hurry.'), () => tt('下一盒火柴，我留在火塘边了。', 'I left the next box of matches by the fire pit.')];
  const LAST = 7;
  G.Story = {
    LAST, PICKS, ENDS,
    /** 存档里的进度：n 已经找回几页，day 上一页是哪天（本地日期），pick 选过的去处，seen 最远读到第几页，rd 读过哪几页（一页一位），end 最后一页写了哪句（-1 还没写） */
    fix(s) {   // 原地修补：调用的人手里拿着同一个对象，改了才算数
      s = s && typeof s === 'object' && !Array.isArray(s) ? s : {}; const int = (v, lo, hi, d) => (Number.isInteger(v) && v >= lo && v <= hi ? v : d);
      s.n = int(s.n, 0, LAST, 0); if (typeof s.day !== 'string') s.day = ''; if (!s.pick || typeof s.pick !== 'object') s.pick = {}; s.seen = int(s.seen, 0, LAST, 0);
      s.rd = int(s.rd, 0, (1 << LAST) - 1, (1 << s.seen) - 1);   // 读过哪几页，一页一位；v0.13.0 只记了最远读到第几页，按那之前都读过算
      s.end = int(s.end, 0, ENDS.length - 1, -1); return s;
    },
    /** 第 ch 章去哪儿 */
    at(s, ch) { const got = (k) => { const P = PICKS[k], v = s.pick[P.at]; return P.o.some(o => o[0] === v) ? v : P.o[0][0]; };
      return ch === 1 ? 'lake' : ch === 2 ? got(1) : ch === 3 ? (got(1) === 'hill' ? 'woods' : 'hill') : ch === 4 ? 'shop' : ch === 5 ? 'garage' : ch === 6 ? got(5) : 'home'; },
    text(s, ch) { return PAGES[this.at(s, ch)](); },
    hook: (ch) => HOOKS[ch - 1](),
    /** 现在能不能改「下一页往哪儿找」：只在下一章还没出发时 */
    pick(s) { const P = PICKS[s.n]; return P ? P : null; }
  };
})();
