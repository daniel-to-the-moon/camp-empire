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
  it('同一个人连说两句：显示后说的那句；点开后旧的不再冒出来，别人的话不受影响', () => {
    const G: any = loadVanlife(), K = G.Marks, say = (x: number) => ({ quiet: 1, t: 8, p: [x, 1.7, 0] }), old: any = say(0), now: any = say(0.1), other: any = say(5), all = [old, now, other]; K.begin();
    all.forEach((b, i) => K.add(b, 'talk', b.p, ['旧的', '新的', '别人'][i], () => K.openTalk(b, all)));
    expect(K.list.map((m: any) => m.text)).toEqual(['新的', '别人']); K.list[0].open();
    expect([old.t, now.quiet, now.t, other.quiet, other.t]).toEqual([0, 0, K.OPEN, 1, 8]);
  });
  it('两个人站得很近：点开一个人的话，另一个人的还在，接着能点', () => {
    const G: any = loadVanlife(), K = G.Marks, say = (x: number) => ({ quiet: 1, t: 8, p: [x, 1.7, 0] }), a: any = say(0), b: any = say(0.6), all = [a, b];
    const show = () => { K.begin(); all.forEach((q, i) => { if (q.quiet) K.add(q, 'talk', q.p, ['甲', '乙'][i], () => K.openTalk(q, all)); }); return K.list.map((m: any) => m.text); };
    expect(show()).toEqual(['乙']); K.list[0].open(); expect(a.t).toBe(8); expect(show()).toEqual(['甲']);
  });
  it('灯泡在前，后来又说了两句，也还是灯泡', () => {
    const G: any = loadVanlife(), K = G.Marks; K.begin(); K.add('a', 'bulb', [0, 2, 0], '看日出', () => {}); K.add('b', 'talk', [0, 1.7, 0], '一', () => {}); K.add('c', 'talk', [0, 1.7, 0], '二', () => {});
    expect(K.list.map((m: any) => m.text)).toEqual(['看日出']);
  });
});
