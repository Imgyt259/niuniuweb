# 每日晚报永久记忆快照表与切片时间索引

## 标题、阶段与负责人

- 需求：为 `/api/digest` 增加已封口自然日永久快照表 `daily_digest_snapshots`（突破 `KEEP_CHAT_DAYS` 30 天明细清理后保留高光、热词、话痨王与单笔豪礼）及 `clips` 审核通过有效时间部分函数索引 `idx_clips_approved_effective_ts`（支撑当日精选切片 Top 3 轻量查询）。
- 作者：feat/daily-memory-snapshots
- 关联 PR 或 Issue：待 PR 创建后补链（分支 `feat/daily-memory-snapshots`）
- 当前阶段：拟议
- 负责确认的维护者：待维护者审核确认
- 涉及组件与代码路径：
  - 表与索引定义：[db.mjs](../../db.mjs) `initPgSchema`（API 与采集器启动均会执行，采用 `CREATE TABLE IF NOT EXISTS` 与逐条按需 `CREATE INDEX IF NOT EXISTS`，跳过已存在索引，不锁大表）
  - 纯领域规则：[rollup.mjs](../../rollup.mjs)（`SNAPSHOT_SETTLE_DELAY_MS`、`shouldPersistDigestSnapshot`、`hydrateDigestSnapshot`、`isDigestReplayAvailable`、`normalizeDigestClips`）
  - 读写与缓存失效：[server.mjs](../../server.mjs)（`buildDigest`、`projectDigest`、`queryDigestClips`、`invalidateDigestCaches`、`ensureYesterdayDigestSnapshot`）与 [cosmos.mjs](../../cosmos.mjs)（切片投稿/审核/批量管理/B 站同步触发 `onDigestChange`）
  - 前端展示与长图：[public/assets/app.js](../../public/assets/app.js)、[public/assets/app.css](../../public/assets/app.css)

## 逐项差异

| 对象与操作 | 原定义 | 新定义 | 业务含义与数据范围 | 旧代码影响 |
| --- | --- | --- | --- | --- |
| `daily_digest_snapshots`（新增表） | 不存在 | `day TEXT PRIMARY KEY, payload_json JSONB NOT NULL, created_at BIGINT NOT NULL` | 按北京时间自然日（`YYYY-MM-DD`）保存已封口（次日 00:05 后）且 `source = 'live'` 的晚报原始汇总与 `_pools`（不含静态 `clips` 与签名 `replay_token`），读出时动态刷新 `available_range`、实时查询 `clips` 并按当前隐私设置与保留期投影 | 旧代码不读写该表，完全无影响 |
| `idx_clips_approved_effective_ts`（新增部分函数索引） | 不存在 | `ON clips((COALESCE(NULLIF(pub_ts, 0), created_at)) DESC) WHERE status = 'approved'` | 仅覆盖 `status = 'approved'` 的切片记录，加速 `/api/digest` 按北京时间自然日区间查询当日 Top 3 精选切片；`clips` 表行数小，建索引毫秒级 | 旧代码仅增加轻量写入维护开销，无查询兼容风险 |

## 执行与回退

- 先决条件：PostgreSQL 16 正常运行；无需停服，无需回填历史 30 天以外已清理明细（历史缺失日期继续沿用 `daily_room_stats` 归档模式）。
- 备份与不可逆性：仅新增独立表与单个轻量部分索引，无删表、无删列、无表重写；所有变更均完全可逆。
- 迁移与部署顺序：
  1. 随新版本 API 启动自动执行 `initPgSchema` 创建 `daily_digest_snapshots` 与 `idx_clips_approved_effective_ts`（幂等、先查 `pg_indexes` 跳过已存在索引）。
  2. 新版 API 上线后，次日北京时间 00:05 起由 `ensureYesterdayDigestSnapshot`（启动预热 + 每小时 `.unref()` 定时检查）及用户首次访问已封口自然日时以 `ON CONFLICT (day) DO NOTHING` 幂等写入快照。
  3. 预计空间：每日最多 1 行 JSONB（约 5–15 KB），全年 < 6 MB。
  4. 停止条件：若 `daily_digest_snapshots` 写入异常，`buildDigest` 捕获错误并仅记日志，不中断晚报读取。
- 回退方案：
  1. 发现异常时直接回退 API 镜像即可，旧版本代码不依赖新表与新索引，继续按原 `chats`/`gifts`/`daily_room_stats` 逻辑运行。
  2. 暂留 `daily_digest_snapshots` 与 `idx_clips_approved_effective_ts` 不立即删除；确认无需保留后再另提清理变更执行 `DROP INDEX IF EXISTS idx_clips_approved_effective_ts; DROP TABLE IF EXISTS daily_digest_snapshots;`。

## 验收与后续

- 隔离验证：
  - 语法检查：`node --check db.mjs rollup.mjs server.mjs cosmos.mjs public/assets/app.js`
  - 自动化测试：`node --test tests/daily-digest-snapshots.test.mjs tests/datacenter-fixes.test.mjs tests/phase1-api-cache.test.mjs`
  - 未运行项：本次未连接真实生产 PostgreSQL 实例执行 DDL 与 `EXPLAIN ANALYZE`；需在上线前隔离库演练核验 `idx_clips_approved_effective_ts` 走索引扫描及重复执行 `initPgSchema` 幂等。
- 上线后核验：由维护者记录实际部署镜像版本、首次 `daily_digest_snapshots` 落盘日期与 `/api/digest` 实测结果。
