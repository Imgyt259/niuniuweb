# 2026-12-22 定点 B站 UP 主采集白名单与协作后台 V2

## 标题、阶段与负责人

- **需求**：停用 B 站全站关键词盲搜，切换为总站长维护的定点 UP 主白名单采集；补齐手工投稿 B 站 `bvid` 去重；支撑全站内容管理真实分页与按来源/UP 主筛选。
- **提交 / 阶段**：`main` `55fad22` / **已执行并上线**（镜像 `niuniu-data-board:v20261222-admin-bili-55fad22`，回退目标 `niuniu-data-board:v20261222-pr79-cc537e6`）。
- **读写方与执行路径**：
  - 结构初始化由 [db.mjs](../../db.mjs) 的 `initPgSchema` 在 API（[server.mjs](../../server.mjs)）与采集器（[collector.mjs](../../collector.mjs)）启动时幂等执行。
  - 业务读写位于 [cosmos.mjs](../../cosmos.mjs) 与 [bili-sync.mjs](../../bili-sync.mjs)。
  - 存量 `clips.bvid` 回填由独立脚本 [backfill-clip-bvid.mjs](../../backfill-clip-bvid.mjs) 人工按需执行，不放在启动或请求热路径。

## 逐项差异

| 对象与操作 | 原定义 | 新定义 | 业务含义与数据范围 | 旧代码影响 |
| --- | --- | --- | --- | --- |
| `bili_watch_ups`（新建表） | 不存在 | `id BIGSERIAL PK`, `mid TEXT NOT NULL UNIQUE`, `name`, `face_url`, `space_url`, `bind_mode` (`'single'\|'all'`), `star_slugs` (JSON), `enabled INTEGER DEFAULT 1`, `max_pages INTEGER DEFAULT 1`, `exclude_keywords`, `note`, `last_sync_at`, `last_status`, `last_error`, `last_added`, `total_synced`, `added_by`, `created_at`, `updated_at` | 总站长配置的 B 站定点采集 UP 主白名单与最近同步状态；仅由 `api` 进程读写 | 旧版 API/采集器不访问此表，完全无影响 |
| `clips.up_mid`（新增列） | 不存在 | `TEXT NOT NULL DEFAULT ''`（通过 `DO $$ ... information_schema.columns` 检查后添加，无裸 `ALTER TABLE`） | 记录定点采集来源的 B 站 UP 主 UID，供后台按 UP 主筛选或清理 | 读端和旧写端不传该列时自动回退为空字符串 `''`，完全向后兼容 |
| `idx_clips_source_status_created`（新建索引） | 不存在 | `CREATE INDEX IF NOT EXISTS ... ON clips(source, status, created_at DESC)` | 加速后台按来源（`bili_auto` / `manual`）与状态分页检索 | 无负向影响，`clips` 为百至千级轻表 |
| `idx_clips_up_mid`（新建部分索引） | 不存在 | `CREATE INDEX IF NOT EXISTS ... ON clips(up_mid) WHERE up_mid <> ''` | 加速按 UP 主 UID 检索已入库切片 | 无负向影响 |
| `idx_bili_watch_ups_enabled`（新建索引） | 不存在 | `CREATE INDEX IF NOT EXISTS ... ON bili_watch_ups(enabled, id)` | 加速定时任务读取启用白名单 | 新表，无旧读写影响 |
| 存量 `clips.bvid`（幂等回填） | 历史手动投稿的 B 站记录 `bvid = ''` | 独立脚本从白名单 `bilibili.com/video/BV...` 链接提取标准 `BV...` 填入 `clips.bvid` | 防止后续定点采集与历史水友投稿重复入库；**不删除任何存量记录** | 仅补充空字符串列，旧代码兼容 |

## 执行与回退

- **先决条件**：发布前按 [运维手册](../../deploy/ops-README.md) 执行 `bash backup.sh pre-deploy` 完成逻辑热备。
- **升级顺序**：
  1. 部署新镜像并启动 `api`（自动幂等创建 `bili_watch_ups`、`clips.up_mid` 与 3 个轻索引，小表锁耗时毫秒级，不触碰 `chats`/`gifts` 大表）。
  2. 执行 `docker compose exec api node backfill-clip-bvid.mjs --dry-run` 核对预计命中条数，确认后去掉 `--dry-run` 执行一次性回填（可安全重跑）。
  3. 总站长登录 `/admin` →「B站 UP 主采集」添加首批白名单 UP 主并手动试跑同步；在「全站内容管理」按需批量清理历史错扫切片。
- **失败停止与回退**：
  - 若新镜像接口或前端异常，直接按 `bash deploy.sh --rollback <旧标签>` 回退应用镜像即可；新增的 `bili_watch_ups` 表和 `clips.up_mid` 列保留在库中，旧镜像继续读写完全兼容，无需删表删列。
  - 若某 UP 主触发 B 站风控（`-352/-401`），可在后台单独暂停该 UP 主或在服务器 `deploy/.env` 更新只读 `NNCM_BILI_COOKIE` 后重启 `api`。
  - 物理删除历史切片属不可逆操作（删除前界面带二次确认）；若仅想临时隐藏，请使用「下架进回收站」。

## 验收与后续

- **发布前备份**：`2026-12-22 22:45 +08:00` 完成逻辑热备 `niuniu-pre-deploy-20261222-2245.sql.gz`（42 MB）。
- **实际发布与验收**：`2026-12-22 22:46 +08:00` 执行 `bash deploy.sh v20261222-admin-bili-55fad22` 通过，API / Collector 均为 `healthy` 且双心跳推进，Caddy 切换完成。
- **结构与数据对账**：`bili_watch_ups`、`clips.up_mid` 及 3 个新索引均已就绪；`backfill-clip-bvid.mjs` 扫描 89 条无 `bvid` 记录，回填 3 条标准 B 站 `BV` 号，其余 86 条安全跳过；存量 `clips` 全部保留（`bili_auto` 上架 558 / 下架 2；`manual` 上架 88 / 下架 1）。
- **回归测试**：本地 `tests/bili-admin-v2.test.mjs`（4/4）、`npm test`（75 通过 / 0 失败 / 3 跳过）、`tests/deploy-script.mjs`（8/8）及 `1440px` / `390px` 界面回归均通过；本机未配独立测试 PG 导致 3 个外部数据库用例未在本机运行，生产升级后已完成接口鉴权（`/admin` 200、未登录管理接口 401）与健康检查复核。
