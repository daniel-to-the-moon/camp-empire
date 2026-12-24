-- T1 匿名统计表（D1）。只存随机匿名 ID、事件名、上海日序号、服务器时间、版本号；不存 IP、设备、页面地址。
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY,
  aid TEXT NOT NULL,
  ev TEXT NOT NULL,
  day INTEGER NOT NULL,
  ts INTEGER NOT NULL,
  v TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS events_day ON events (day);
CREATE INDEX IF NOT EXISTS events_aid ON events (aid, day);

-- 多人在线 M1 异步互访（#231）。只存玩家 ID、密钥与恢复码的哈希、程序生成的营地名片、好友 / 拉黑、来访与收据、举报。不存 IP、设备、统计 ID。
CREATE TABLE IF NOT EXISTS mp_players (pid TEXT PRIMARY KEY, secret_hash TEXT NOT NULL, recover_hash TEXT NOT NULL UNIQUE, card TEXT NOT NULL, allow_visit INTEGER NOT NULL DEFAULT 0, last_seen INTEGER NOT NULL, created INTEGER NOT NULL);
-- 邀请：一次有效，72 小时过期
CREATE TABLE IF NOT EXISTS mp_invites (code TEXT PRIMARY KEY, from_pid TEXT NOT NULL, expires INTEGER NOT NULL, used_by TEXT, created INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS mp_invites_from ON mp_invites (from_pid);
-- 好友：双向关系只存一行，a 小于 b
CREATE TABLE IF NOT EXISTS mp_friends (a TEXT NOT NULL, b TEXT NOT NULL, since INTEGER NOT NULL, PRIMARY KEY (a, b), CHECK (a < b));
CREATE INDEX IF NOT EXISTS mp_friends_b ON mp_friends (b);
CREATE TABLE IF NOT EXISTS mp_blocks (pid TEXT NOT NULL, blocked TEXT NOT NULL, ts INTEGER NOT NULL, PRIMARY KEY (pid, blocked));
CREATE INDEX IF NOT EXISTS mp_blocks_blocked ON mp_blocks (blocked);
-- 来访：pending 待出发、travel 路上、parked 停着、done 已结束、cancelled 没开始就取消。card 是来客名片快照，host_card 是营主名片快照
CREATE TABLE IF NOT EXISTS mp_visits (vid TEXT PRIMARY KEY, host TEXT NOT NULL, guest TEXT NOT NULL, slot TEXT NOT NULL, treat TEXT NOT NULL, created INTEGER NOT NULL, day INTEGER NOT NULL, stay INTEGER NOT NULL, state TEXT NOT NULL, depart INTEGER, arrive INTEGER, ended INTEGER, reason TEXT, card TEXT NOT NULL, host_card TEXT NOT NULL, postcard TEXT);
CREATE INDEX IF NOT EXISTS mp_visits_host ON mp_visits (host, state);
CREATE INDEX IF NOT EXISTS mp_visits_guest ON mp_visits (guest, state);
-- 收据：同一来访号每人一份，重试不多写
CREATE TABLE IF NOT EXISTS mp_receipts (vid TEXT NOT NULL, pid TEXT NOT NULL, role TEXT NOT NULL, body TEXT NOT NULL, ts INTEGER NOT NULL, PRIMARY KEY (vid, pid));
CREATE INDEX IF NOT EXISTS mp_receipts_pid ON mp_receipts (pid, ts);
CREATE TABLE IF NOT EXISTS mp_reports (id INTEGER PRIMARY KEY, reporter TEXT NOT NULL, target TEXT NOT NULL, reason TEXT NOT NULL, ts INTEGER NOT NULL);
-- 限流计数：每个玩家 ID 每分钟一行，每分钟第一个请求时删掉自己的旧行
CREATE TABLE IF NOT EXISTS mp_rate (pid TEXT NOT NULL, minute INTEGER NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (pid, minute));

-- 玩家反馈（functions/api/fb.js）：三道点选题和一句留言。id 是这一条的随机删除码，不是玩家编号。不存 IP、设备、统计 ID、好友 ID
CREATE TABLE IF NOT EXISTS feedback (id TEXT PRIMARY KEY, ts INTEGER NOT NULL, v TEXT NOT NULL, src TEXT NOT NULL, best TEXT NOT NULL, quit TEXT NOT NULL, miss TEXT NOT NULL, note TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS feedback_ts ON feedback (ts);
