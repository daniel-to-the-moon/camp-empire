#!/usr/bin/env bash
# analytics-retention.yml：每天删除 T1 匿名统计和玩家反馈里超过保留期的记录（docs/ANALYTICS.md）。
# 与发布解耦：站点停止发布、或统计已关闭，已存的记录仍按期删除（Codex 审核 #66）。由 pages.test.mjs 用假 Cloudflare API 测试。
#
# 输入：CLOUDFLARE_API_TOKEN、CLOUDFLARE_ACCOUNT_ID、PROJECT、RETENTION_DAYS（默认 180）、ANALYTICS、CF_API、SUMMARY
# - 数据库不存在：没有可删的，成功退出。
# - 查询失败（如令牌缺 D1 权限）：失败，不管统计现在开没开——曾经采集过的记录删不掉必须报出来（GPT 审核 #66）。
#   唯一例外是仓库变量 ANALYTICS 从未设置过（统计从未开启，不可能有数据）：只提示并成功退出。
#   所以关闭统计请把 ANALYTICS 改成 off，不要删除这个变量。
set -euo pipefail
: "${CF_API:=https://api.cloudflare.com/client/v4}"
: "${SUMMARY:=${GITHUB_STEP_SUMMARY:-/dev/null}}"
: "${RETENTION_DAYS:=180}"
[ -n "${CLOUDFLARE_API_TOKEN:-}" ] || { echo "::error::缺少 secret CLOUDFLARE_API_TOKEN" >&2; exit 1; }
[ -n "${CLOUDFLARE_ACCOUNT_ID:-}" ] || { echo "::error::缺少 secret CLOUDFLARE_ACCOUNT_ID" >&2; exit 1; }
case "$PROJECT" in '' | *[!a-z0-9-]*) echo "::error::项目名只能是小写字母、数字、连字符：$PROJECT" >&2; exit 1 ;; esac
# 隐私说明向玩家承诺“满 180 天自动删除”（src/shared/analytics.ts PRIVACY_TEXT）：只能改短，不能改长（GPT 审核 #66）
case "$RETENTION_DAYS" in '' | *[!0-9]* | 0*) echo "::error::RETENTION_DAYS 必须是 1–180 的整数：$RETENTION_DAYS" >&2; exit 1 ;; esac
[ "$RETENTION_DAYS" -le 180 ] || { echo "::error::RETENTION_DAYS 不能超过隐私说明承诺的 180 天：$RETENTION_DAYS" >&2; exit 1; }
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
cf() {
  curl -sS -o "$tmp/resp" -w '%{http_code}' -X "$1" \
    -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" -H 'Content-Type: application/json' \
    ${3:+--data "$3"} "$CF_API/accounts/$CLOUDFLARE_ACCOUNT_ID$2" > "$tmp/status" || true
  cat "$tmp/resp" 2>/dev/null || true
}
dbname="$PROJECT-analytics"
list=$(cf GET "/d1/database?name=$dbname&per_page=100")
if [ "$(jq -r '.success' <<< "$list" 2>/dev/null)" != "true" ]; then
  msg="查询 D1 数据库失败：$(jq -c '.errors // .' <<< "$list" 2>/dev/null || echo "$list")"
  if [ -n "${ANALYTICS:-}" ]; then echo "::error::$msg（令牌需要 Account → D1 → Edit 权限；ANALYTICS=${ANALYTICS} 说明统计开启过，旧记录必须能按期删除）" >&2; exit 1; fi
  echo "仓库变量 ANALYTICS 从未设置（统计从未开启），无法查询 D1，跳过：$msg" | tee -a "$SUMMARY"
  exit 0
fi
dbid=$(jq -r --arg n "$dbname" '[.result[]? | select(.name == $n)][0].uuid // empty' <<< "$list")
if [ -z "$dbid" ]; then
  echo "没有数据库 $dbname，无需清理" | tee -a "$SUMMARY"
  exit 0
fi
case "$dbid" in *[!0-9a-f-]*) echo "::error::D1 数据库 ID 格式异常：$dbid" >&2; exit 1 ;; esac
cutoff=$(( ($(date +%s) - RETENTION_DAYS * 86400) * 1000 ))
for t in events feedback; do
  r=$(cf POST "/d1/database/$dbid/query" "$(jq -nc --argjson c "$cutoff" --arg t "$t" '{sql: "DELETE FROM \($t) WHERE ts < ?1", params: [$c]}')")
  [ "$(jq -r '.success' <<< "$r" 2>/dev/null)" = "true" ] && continue
  # 反馈表在合入后的下一次发布才建；还没有这张表就没有可删的。其他错误一律报出来
  if [ "$t" = feedback ] && jq -e '[.errors[]?.message // empty | select(test("no such table: feedback"))] | length > 0' <<< "$r" > /dev/null 2>&1; then echo "还没有反馈表，跳过" | tee -a "$SUMMARY"; continue; fi
  echo "::error::清理 $t 失败：$(jq -c '.errors // .' <<< "$r" 2>/dev/null || echo "$r")" >&2
  exit 1
done
echo "已删除 $dbname 中 $RETENTION_DAYS 天前的记录" | tee -a "$SUMMARY"
