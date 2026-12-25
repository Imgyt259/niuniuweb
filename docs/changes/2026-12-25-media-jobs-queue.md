# 2026-12-25 媒体派生持久化任务队列表（`media_jobs`）

- **业务目标**：将 `sharp` 图片缩略图/预览图转码从 `512m` `api` 进程剥离到独立 `192m` `jobs` 容器（`jobs-worker.mjs`），以 PostgreSQL 持久化任务队列替代易失内存队列（`MAX_QUEUE = 32`），防止动图转码 OOM 杀主站或在容器重启时丢失转码任务。
- **实现位置**：[db.mjs](../../db.mjs)（`initPgSchema`）、[media-pipeline.mjs](../../media-pipeline.mjs)、[cosmos.mjs](../../cosmos.mjs)（`NNCM_MEDIA_MODE=worker`）、[jobs-worker.mjs](../../jobs-worker.mjs)。

## 变更清单

| 对象及操作 | 定义 | 锁级别与存量影响 |
| --- | --- | --- |
| 新增表 `media_jobs` | `id BIGSERIAL PRIMARY KEY`, `filename TEXT NOT NULL UNIQUE`, `status TEXT NOT NULL DEFAULT 'pending'`, `attempts INTEGER NOT NULL DEFAULT 0`, `last_error TEXT NOT NULL DEFAULT ''`, `created_at BIGINT NOT NULL DEFAULT 0`, `updated_at BIGINT NOT NULL DEFAULT 0`, `locked_until BIGINT NOT NULL DEFAULT 0` | `CREATE TABLE IF NOT EXISTS`，对任何存量表无锁、无回填 |
| 新增部分索引 `idx_media_jobs_pending` | `ON media_jobs (created_at) WHERE status IN ('pending', 'retry')` | 仅作用于新建空表，零阻塞 |

## 状态机与防毒丸语义

- `status` 枚举：`pending`、`processing`、`retry`、`done`、`failed`。
- `claimNextMediaJob` 使用 `FOR UPDATE SKIP LOCKED` 认领并递增 `attempts`；租约过期后 `reapExpiredMediaJobs` 回收超时任务，达到 `maxAttempts = 2` 自动置为 `failed` 隔离毒丸文件，防止病理动图反复 OOM 死循环。
- 搭配 PG `NOTIFY nncm_media_job` 唤醒消费与 `NOTIFY nncm_invalidate`（2 秒防抖）通知 API 清理首页缓存。

## 兼容、发布与回退

- **向前/向后兼容**：纯增量建表；旧版 `api` 或 `NNCM_MEDIA_MODE=inproc` 完全忽略该表，回退无需删表。
- **失败恢复**：异常中断未完成的 `processing` 任务将在 `leaseMs`（默认 60s）后由 `jobs` 自动接管或隔离；历史未生成派生图的图片仍可由 `media-backfill.mjs` 幂等补齐。
