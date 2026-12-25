import { describe, expect, it } from 'vitest';
import { loadVanlife } from './helpers/vanlife';

describe('手机上 NPC 头顶的小符号', () => {
  it('手机上安静，电脑、一起做事、搭车时照常显示文字', () => {
    const G: any = loadVanlife(); G.Me.mode = 'walk'; G.Act = null;
    G.touchUI = () => true; expect(G.Marks.quiet()).toBe(true);
    G.Me.mode = 'ride'; expect(G.Marks.quiet()).toBe(false); G.Me.mode = 'walk'; G.Act = {}; expect(G.Marks.quiet()).toBe(false);
    G.Act = null; G.touchUI = () => false; expect(G.Marks.quiet()).toBe(false);
  });
  it('同一个人又邀请又说话，只留一枚灯泡，点开说的是正事', () => {
    const G: any = loadVanlife(), K = G.Marks; let hit = ''; K.begin();
    K.add('a', 'bulb', [0, 2, 0], '看日出', () => { hit = 'a'; }); K.add('b', 'talk', [0.2, 1.7, 0], '来呀', () => { hit = 'b'; }); K.add('c', 'talk', [5, 1.7, 0], '你好', () => {});
    expect(K.list.map((m: any) => m.kind + m.text)).toEqual(['bulb看日出', 'talk你好']); K.list[0].open(); expect(hit).toBe('a');
  });
});
