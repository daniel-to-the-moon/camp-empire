/**
 * T1 匿名统计的客户端规则（出处：docs/BUSINESS_PLAN.md T1，用户 2026-11-20 拍板）。纯函数，测试见 tests/analytics.test.ts。
 *
 * - 只发白名单里的几种事件，每条只带：随机匿名 ID、事件名、版本号。不带存档内容、金币、设备、页面地址。
 * - 匿名 ID 是浏览器本地生成的随机 UUID，与账号、设备无关；清掉网站数据就换一个新的。
 * - 玩家可在“隐私与统计”里一键关闭；关闭后不再发送任何请求。
 * - ?dev 调试入口、本机地址（开发、CI 冒烟）一律不发，避免污染统计。
 */
import type { StorageLike } from './devgate';


/** 与 functions/api/ev.js 的 EVENTS 一致（tests/analytics-endpoint.test.ts 校验） */
export const EVENTS = ['session_start', 'collect', 'buy_awning', 'card_export', 'dex_open', 'drive_out',
  // 体验版 vanlife（#208，public/vanlife/js/away.js 发送，同一个匿名 ID 键）；vl_return 的离开时长分档写在事件名里
  'vl_return_lt30m', 'vl_return_30m_6h', 'vl_return_6h_24h', 'vl_return_gt24h', 'vl_trip_view', 'vl_souvenir_open', 'vl_go_find', 'vl_story_1', 'vl_story_2', 'vl_story_3', 'vl_story_4', 'vl_story_5', 'vl_story_6', 'vl_story_7', 'vl_story_end',
  // 篝火弹吉他（#154，public/vanlife/js/guitar.js）：开弹一次记一次；停下时按这一场来听的人数分档记一次
  'vl_guitar_start', 'vl_guitar_listeners_0', 'vl_guitar_listeners_1', 'vl_guitar_listeners_2', 'vl_guitar_listeners_3plus',
  // 体验版 vanlife 生活区「坐一会儿」（#219，public/vanlife/js/sit.js）；坐了多久的分档写在事件名里
  'vl_sit_start', 'vl_sit_lt1m', 'vl_sit_1to5m', 'vl_sit_gt5m', 'vl_sit_tea',
  // 营地小动物（#162，public/vanlife/js/animals.js）：摸一次猫、狗叼回一次树枝之前的第一扔、松鼠叼走一颗松果，各记一次
  'vl_pet_cat', 'vl_pet_dog', 'vl_pet_squirrel',
  // 首访（#252）：打开页面；每份存档第一次停好车、第一次收到罐子里的金币
  'vl_session_start', 'vl_first_park', 'vl_first_collect',
  // 好友互访（#252，public/vanlife/js/mp.js）：生成邀请链接、接受邀请、看到一张新收据；不带玩家 ID
  'vl_mp_invite', 'vl_mp_accept', 'vl_mp_receipt_view',
  // 反馈卡片自动出现过一次（public/vanlife/js/fb.js）；内容走 /api/fb，不带匿名 ID
  'vl_fb_show', 'vl_camp_open', 'vl_camp_move'] as const;
export type AnalyticsEvent = (typeof EVENTS)[number];

/**
 * 各操作“确认成功”才上报（GPT 审核 #66 第 2 轮）：点了按钮不算，存档提交成功、真的有结果才算。
 * 只读标签页、提交失败（act 返回 null）、重复点击（第二次已无可收 / 已买过）、剪贴板不支持或被拒都返回 null。
 * drive_out 由 homeflow.out() 的返回值决定（真的起步才算）。
 */
export const successEvent = {
  collect: (r: { collected?: unknown } | null | undefined): AnalyticsEvent | null => (r?.collected ? 'collect' : null),
  buy: (r: { ok: boolean } | null | undefined): AnalyticsEvent | null => (r?.ok ? 'buy_awning' : null),
  /** 下载已触发 / 复制返回 copied */
  cardExport: (done: boolean): AnalyticsEvent | null => (done ? 'card_export' : null),
  /** 图鉴从关着变为打开才算一次 */
  dexOpen: (wasHidden: boolean): AnalyticsEvent | null => (wasHidden ? 'dex_open' : null),
  driveOut: (started: boolean): AnalyticsEvent | null => (started ? 'drive_out' : null),
} as const;

export const AID_KEY = 'ce.analytics.aid';
export const OPT_OUT_KEY = 'ce.analytics.optout';
export const ENDPOINT = './api/ev';

const AID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/** 由 16 个随机字节拼出 UUID v4（用 crypto.getRandomValues，不依赖只在安全上下文可用的 crypto.randomUUID） */
export function uuidV4(bytes: Uint8Array): string {
  if (bytes.length !== 16) throw new Error('需要 16 个随机字节');
  const b = Uint8Array.from(bytes);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export function isValidAid(s: unknown): s is string {
  return typeof s === 'string' && AID_RE.test(s);
}

/** 本机地址：开发服务器与 CI 冒烟（vite preview）都在这里，不发统计 */
export function isLocalHost(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]' || hostname.endsWith('.localhost');
}

export function isOptedOut(storage: StorageLike | null): boolean {
  try {
    return storage?.getItem(OPT_OUT_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * 关闭统计时顺带删掉匿名 ID；重新打开时生成新的，不与之前的记录关联。
 * 返回是否已写入存储；写入失败（如存储已满）时调用方仍须在本次会话内按“已关闭”处理（见 SendContext.sessionOptOut）。
 */
export function setOptOut(storage: StorageLike | null, out: boolean): boolean {
  if (!storage) return false;
  let ok = true;
  const attempt = (f: () => void) => {
    try {
      f();
    } catch {
      ok = false;
    }
  };
  if (out) {
    // 先删匿名 ID（删除不会因存储已满失败），再记关闭标记
    attempt(() => storage.removeItem(AID_KEY));
    attempt(() => storage.setItem(OPT_OUT_KEY, '1'));
  } else {
    attempt(() => storage.removeItem(OPT_OUT_KEY));
  }
  return ok;
}

/** 取本地匿名 ID，没有或格式不对就新建；存储不可用时返回 null（不发送，不用临时 ID 充数） */
export function getOrCreateAid(storage: StorageLike | null, randomUUID: () => string): string | null {
  if (!storage) return null;
  try {
    const cur = storage.getItem(AID_KEY);
    if (isValidAid(cur)) return cur;
    const id = randomUUID().toLowerCase();
    if (!isValidAid(id)) return null;
    storage.setItem(AID_KEY, id);
    return storage.getItem(AID_KEY) === id ? id : null;
  } catch {
    return null;
  }
}

export interface SendContext {
  dev: boolean;
  hostname: string;
  storage: StorageLike | null;
  /** 本次会话里玩家点了关闭（即使写入存储失败也生效） */
  sessionOptOut?: boolean;
}

export function shouldSend(ctx: SendContext): boolean {
  return !ctx.dev && !ctx.sessionOptOut && !isLocalHost(ctx.hostname) && !isOptedOut(ctx.storage);
}

/** 版本号只取字母数字点横线、最长 40，与接收端一致 */
export function cleanVersion(v: string): string {
  const s = v.toLowerCase().replace(/[^0-9a-z.-]/g, '').slice(0, 40);
  return s || 'unknown';
}

export function payload(aid: string, ev: AnalyticsEvent, version: string): string {
  return JSON.stringify({ aid, ev, v: cleanVersion(version) });
}

/** 隐私说明（界面“隐私与统计”面板原文；改这里同时改 docs/ANALYTICS.md） */
export const PRIVACY_TEXT = [
  '为了知道有多少人在玩、第二天有多少人回来，游戏会记录几种匿名事件：打开游戏、收取停车费、购买侧边帐、导出露营卡片、打开车型图鉴、开车出门。',
  '体验版 campEmpire 另记几种：打开体验版、第一次把车停回家位、第一次收到罐子里的金币；回到游戏（只记离开时长落在哪一档：不到半小时、半小时到 6 小时、6 到 24 小时、一天以上）、翻开「这趟出门」、打开纪念盒、点「去找它」或「我来开」、第一次读到第几页旧路书、写下旧路书的最后一句（不记写了哪句）、在火塘边开弹吉他、弹完时有几个人来听（只记 0、1、2、3 人及以上哪一档）；在车里坐一会儿（只记坐了多久落在哪一档：不到 1 分钟、1 到 5 分钟、5 分钟以上）、泡一杯茶；摸营地猫、给营地狗扔树枝、松鼠叼走你放的松果；生成好友邀请链接、接受好友邀请、查看新的来访收据（只记发生过，不记好友是谁）；请你说两句的反馈卡片出现过；打开布置营地、第一次挪动营地里的东西（不记挪了什么、放在哪）。',
  '以上每条记录只有：一串在你浏览器里随机生成的编号、事件名、游戏版本号，以及服务器收到的日期。不记录你的名字、联系方式、设备型号、IP 地址、存档内容或金币数。',
  '记录保存在本游戏自己的数据库里，满 180 天自动删除，只用于统计玩家数量和留存，不出售、不用于广告。',
  '体验版的「反馈」是另一回事：只有你自己点「发送」才会保存，内容是你选的答案、你写的那句话、从哪里打开、游戏版本号和时间，不带上面那串编号。同样满 180 天自动删除，只用来改进游戏，不公开原话；你也可以在「反馈」里撤回自己发过的。请不要在里面写姓名、电话等个人信息。',
  '匿名统计可以随时关闭。关闭后不再发送任何记录，并删除本机的随机编号；重新打开会生成新编号，与之前的记录无关。',
];
