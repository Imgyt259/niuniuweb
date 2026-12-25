# 2026-12-25 Phase 2 增量 Rollup 表与在线并发索引迁移

- **业务目标**：打通 7d/30d/custom 多日分析与高光的增量物化读模型，落地精确 5 分钟滑动去重快照（方案 A），补齐高频 OLTP/社区表缺失索引，并在维护者批准下通过独立在线脚本移除 3 个与 `_nv` 部分索引完全重复的 `chats` 全量索引及收缩全表 GIN，消除 1,128 万弹幕全量扫描与 40–61ms 写尖峰。
- **实现位置**：[db.mjs](../../db.mjs)、[rollup.mjs](../../rollup.mjs)、[migrate-phase2.mjs](../../migrate-phase2.mjs)、[collector.mjs](../../collector.mjs)、[server.mjs](../../server.mjs)。

## 新增表与索引清单

| 对象及操作 | 定义 | 锁级别与影响 |
| --- | --- | --- |
| 新增 `room_minute_stats` | `(room_id, bucket_ts)` 主键，记录 1 分钟粒度弹幕/礼物/流水/消费/经验增量/峰值在线/开播秒数；附 `idx_room_minute_stats_ts (bucket_ts, room_id)` | 纯增量新表，无锁 |
| 新增 `daily_room_user_stats` | `(day, room_id, uid)` 主键，记录日-房-用户精确发言与归因消费；附 `idx_daily_room_user_stats_day_uid` 与 `idx_daily_room_user_stats_room_day` | 纯增量新表，无锁 |
| 新增 `rollup_watermarks` | `name` 主键，持久化 `inc_chats`/`inc_gifts`/`inc_online_samples`/`inc_exp_samples`/`finalized_day`/`sliding_snapshots` 水位 | 纯增量新表，无锁 |
| 新增 `sliding_window_snapshots` | `window_key` 主键，存放每 5 分钟刷新的精确 `overview:7d`、`overview:30d`、`:prev` JSONB 快照 | 纯增量新表，无锁 |
| 新增 11 个轻量索引 | `idx_online_samples_ts`、`idx_exp_samples_ts`、`idx_exp_samples_room_ts_id`、`idx_live_sessions_open`、`idx_star_checkins_star_voter`、`idx_star_votes_star_voter`、`idx_member_huya_codes_reset`、`idx_wall_notes_ip_created`、`idx_member_exam_completed`、`idx_users_last_seen`、`idx_chats_verify_ts` | 存量库通过 `migrate-phase2.mjs` 使用 `CREATE INDEX CONCURRENTLY`（不阻塞写入） |
| 清理冗余全量索引（按开关） | `DROP INDEX CONCURRENTLY IF EXISTS idx_chats_ts_room_uid, idx_chats_room_ts_uid, idx_chats_uid_ts`；全表 `idx_chats_content_trgm` 按参数收缩或移除 | 事务外 `CONCURRENTLY` 执行，`lock_timeout = '3s'` + 咨询锁 `nncm_phase2_migrate` |

## 在线迁移顺序与回退

1. 备份：`bash deploy/backup.sh pre-deploy` 并确认校验通过。
2. 演练：`docker compose exec api node migrate-phase2.mjs --dry-run --backfill-days=30` 核对 DDL 与回填日范围。
3. 扩展与回填：`docker compose exec api node migrate-phase2.mjs --backfill-days=30 --yield-ms=200`（逐日限速回填并刷新滑动快照）。
4. 验收读路径与对账无误后，再单独执行冗余索引清理：`docker compose exec api node migrate-phase2.mjs --drop-redundant-chat-indexes --shrink-chats-trgm --backfill-days=0`。
5. **回退**：新表均为纯增量，旧版代码完全忽略；如任何查询需要还原被删索引，可用 `CREATE INDEX CONCURRENTLY` 在线重建，不丢数据。
