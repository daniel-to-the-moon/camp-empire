// 多人在线 M1 的接口入口（Cloudflare Pages Function，路径 /api/mp/*，#231）。逻辑在 functions/_mp/core.js，测试 tests/mp-api.test.ts。
// 环境变量 MP_ENABLED 不是 on、或没有 D1 绑定 DB 时一律 404，现有玩法不受影响。
import { handle } from '../../_mp/core.js';

export const onRequest = (context) => handle(context);
