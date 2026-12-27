import { describe, expect, it, vi } from 'vitest';
import { loadVanlife } from './helpers/vanlife';

vi.setConfig({ testTimeout: 60_000 });
// 七页旧路书（#312）：隔天回来一定有下一章，一天最多一章，断了几天接着来，最后一章车不出门
const H = 3600e3, D0 = new Date(2027, 0, 4, 9, 0, 0).getTime();
const boot = () => { const G: any = loadVanlife(); G.S.started = true; G.S.guideDone = true; G.S.fuel = 100; return G; };
const back = (G: any, from: number, to: number) => { const r = G.Away.onReturn(from, to); return { k: r && r.k, ch: r && r.t.ch, at: r && r.t.stops && r.t.stops.slice(-1)[0], n: G.Away.st().story.n }; };

describe('vanlife 七页旧路书', () => {
  it('每天早上来一次：七天七章，去处按顺序，最后一章是明信片；之后照常出门', () => {
    const G = boot(), seen: string[] = [];
    for (let d = 0; d < 7; d++) { const r = back(G, D0 + d * 24 * H - 10 * H, D0 + d * 24 * H); expect(r.n).toBe(d + 1); expect(r.ch).toBe(d + 1); seen.push(r.k === 'mail' ? 'mail' : r.at); }
    expect(seen).toEqual(['lake', 'hill', 'woods', 'shop', 'garage', 'dunes', 'mail']);
    const r = back(G, D0 + 6 * 24 * H + H, D0 + 7 * 24 * H); expect(r.k).toBe('back'); expect(r.ch).toBe(undefined); expect(r.n).toBe(7);
  });
  it('选了去处就按选的走，没去过的那处留到下一章', () => {
    const G = boot(), s = G.Away.st().story; back(G, D0 - 10 * H, D0); s.pick[2] = 'woods'; s.pick[6] = 'pass';
    const at = [1, 2, 3, 4, 5].map((d) => back(G, D0 + d * 24 * H - 10 * H, D0 + d * 24 * H).at); expect(at).toEqual(['woods', 'hill', 'shop', 'garage', 'pass']);
  });
  it('同一天只给一章；下午又走、第二天早上才回来，照样有下一章；断了五天从下一章接着来', () => {
    const G = boot(); back(G, D0 - 10 * H, D0);
    const pm = back(G, D0 + H, D0 + 9 * H); expect(pm.k).toBe('back'); expect(pm.ch).toBe(undefined); expect(pm.n).toBe(1);
    const next = back(G, D0 + 9.5 * H, D0 + 24 * H); expect(next.n).toBe(2);
    expect(back(G, D0 + 25 * H, D0 + 6 * 24 * H).n).toBe(3);
  });
  it('当天出门还没回来、第二天才见到：顺路带回下一页', () => {
    const G = boot(); back(G, D0 - 10 * H, D0);
    const out = back(G, D0 + 12 * H, D0 + 12.9 * H); expect(out.k).toBe('out'); expect(out.ch).toBe(undefined);
    const r = back(G, D0 + 13 * H, D0 + 24 * H); expect(r.k).toBe('back'); expect(r.ch).toBe(2); expect(r.at).toBe('hill'); expect(r.n).toBe(2);
  });
  it('第一天引导没做完：离开够久照样带回第一页；还在路上就当没出门，不让人找不到车', () => {
    const G = boot(); G.S.guideDone = false; expect(back(G, D0 - H, D0).k).toBe(null); expect(G.Away.st().trip).toBe(null);
    expect(back(G, D0 - 10 * H, D0).ch).toBe(1);
  });
  it('所有人的车都出门；坏掉的故事存档能修好；同一份存档算两次一样', () => {
    const G = boot(); expect(G.Away.on()).toBe(true);
    expect(G.Story.fix({ n: 99, day: 3, pick: null, seen: -1, end: 8 })).toEqual({ n: 0, day: '', pick: {}, seen: 0, rd: 0, end: -1 });
    expect(G.Story.fix({ n: 3, day: '', pick: {}, seen: 2, end: -1 }).rd).toBe(3);
    expect(JSON.stringify(G.Away.plan(G.S, D0, 1))).toBe(JSON.stringify(G.Away.plan(G.S, D0, 1)));
    const t = G.Away.plan(G.S, D0, 1); expect((t.end - t.dep) / H).toBeLessThan(1.51);
  });
  it('跳过第 1 页先读第 2 页：两页各记各的；只是打开纪念盒不算读过，再看不重复', () => {
    const G = boot(), story = () => G.Away.sent.filter((e: string) => /^vl_story_\d$/.test(e)); back(G, D0 - 10 * H, D0); back(G, D0 + 14 * H, D0 + 24 * H);
    G.Away.openTrip(); expect(story()).toEqual(['vl_story_2']); G.Away.openBox(); expect(story()).toEqual(['vl_story_2']);
    G.Away.read(1); G.Away.read(1); G.Away.read(2); expect(story()).toEqual(['vl_story_2', 'vl_story_1']);
  });
  it('读一页记一次，写下最后一句记一次；讲完以后纪念盒里七页都在', () => {
    const G = boot(); for (let d = 0; d < 7; d++) { back(G, D0 + d * 24 * H - 10 * H, D0 + d * 24 * H); G.Away.openTrip(); G.Away.openTrip(); }
    expect(G.Away.sent.filter((e: string) => /^vl_story_\d$/.test(e))).toEqual([1, 2, 3, 4, 5, 6, 7].map((n) => 'vl_story_' + n));
    let html = ''; G.UI.open = (_: string, h: string) => { html = h; }; G.Away.st().story.end = 1; G.Away.openBox(); expect(html.split('class="awold"').length - 1).toBe(8);
  });
});
