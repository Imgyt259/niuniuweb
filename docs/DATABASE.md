# 数据模型与迁移要求

业务数据使用同一 PostgreSQL 16 数据库。新增玩法先复用主站账号、授权、投稿审核和账本。确实需要独立业务表时，用现有会员标识关联，不能再建一套登录用户、密码、会话或第二套数据库。

## 当前模型索引

表、列、约束与索引以 [db.mjs](../db.mjs) 的 `initPgSchema` 为准。下表按领域找入口，新增表或调整归属时同步更新。

| 领域 | 现有表 | 归属与约束 |
| --- | --- | --- |
| 会员 | `member_users`、`member_sessions`、`member_huya_codes` | 服务端会话决定身份，绑定码、会话和密码资料不公开；`member_users.home_star_slug` 记录可选主星星球（默认 `''`），居民编号 `NN-xxxxxx` 由 `id` 确定性派生 |
| 管理与审计 | `admin_users`、`admin_sessions`、`audit_logs`、`banned_ips`、`hidden_uids` | 与会员权限分离，检查站点授权、封禁及隐私策略 |
| 主播与投稿 | `star_profiles`、`wall_notes`、`memes`、`clips`、`gallery_items`、`bili_blocked`、`bili_watch_ups`、`daily_songs` | 使用站点标识和已有状态机制，公共查询必须遵守审核结果；`bili_watch_ups` 仅由总站长配置定点 B 站 UP 主白名单，`clips.up_mid` 标记定点采集来源 |
| 社区互动 | `star_checkins`、`star_clip_likes`、`star_votes`、`qiaoqiao_pets`、`qiaoqiao_ballots`、`xiaowei_saves` | 分清会员、站点、周期及重复提交的业务键 |
| 鲤鱼炫鱼塘天气 | `liyuxuan_weather_consents` | 仅记录开启同步的会员编号，关闭时删除，注销会员时级联删除 |
| 了了小课堂 | `liaoliao_guides`、`liaoliao_guide_editors` | 既有例外，建表与权限逻辑见 [liaoliao-guides.mjs](../liaoliao-guides.mjs)，新功能不要照搬请求期建表 |
| 钱包与考试 | `member_wallets`、`member_wallet_transactions`、`member_cosmetics`、`member_exam_attempts`、`exam_question_reports` | 余额、流水与奖励需要一致的事务和防重语义；`exam_question_reports` 保存登录会员提交的考题纠错反馈，仅总站长可查看与标记处理，随会员注销级联清理 |
| 每日答题 | `member_daily_quiz_questions`、`member_daily_quiz_answers`、`member_quiz_scores` | 作答记录按 `(actor_key, day_key)` 唯一，区分游客记录与会员奖励 |
| 乔乔 ihu考试 | `member_quiz_test_rounds` | 一轮一行，`round_key` 唯一；`actor_key` 为登录会员 `m:<member_id>`（仅登录会员可参加，游客不写库），仅 `status = 'completed'` 且 `member_id` 非空的轮次进入排行榜；`seed` 派生题目与选项顺序，服务端判题并记录答对数与用时 |
| 采集与聚合 | `rooms`、`users`、`chats`、`gifts`、`online_samples`、`exp_samples`、`live_sessions`、`daily_room_stats`、`room_minute_stats`、`daily_room_user_stats`、`rollup_watermarks`、`sliding_window_snapshots`、`daily_digest_snapshots`、`meta` | `users` 是采集侧资料，不能当作会员账号。`room_minute_stats`（1 分钟粒度）、`daily_room_user_stats`（日-房-用户精确去重与消费）、`rollup_watermarks`（增量水位与 `finalized_day`）、`sliding_window_snapshots`（7d/30d 5 分钟精确滑动快照）与 `daily_digest_snapshots`（已封口自然日永久晚报原始快照，不含静态 `clips`）为增量读模型；`chats`/`gifts`/`online_samples`/`exp_samples` 支持经 `migrate-phase3-partitions.mjs` 切换为按北京时间声明式日分区（`collector.mjs` 自动检测 `relkind = 'p'` 并切换 O(1) `DROP TABLE` 清理与冻结） |
| 访问与贡献 | `site_visitors`、`site_daily_visits`、`community_contributors` | 保护访问标识、隐藏信息和人工维护字段 |
| 后台异步任务 | `media_jobs` | 持久化图片派生转码队列（`filename` 唯一，`status` 为 `pending`/`processing`/`retry`/`done`/`failed`，失败上限 2 次隔离毒丸），由独立 `jobs` 容器消费 |

## 改表时要交付什么

1. **先提方案**。写明业务目标、为何现有表无法满足、涉及的生产读写方和兼容要求。删表、删列、改类型、改唯一键、批量回填或权限迁移必须先由维护者确认方案。未经授权不得在真实数据库执行。
2. **给出实现位置**。当前 [API](../server.mjs) 与 [采集器](../collector.mjs) 启动都会调用 `initPgSchema`。常规兼容增量按现有模式维护空库定义和存量升级逻辑，核查并发启动、重复执行与旧结构。仅改 `CREATE TABLE IF NOT EXISTS` 不会给已有表加列；同名列或索引存在也不代表定义正确。
3. **评估运行代价**。检查锁级别、等待和语句超时、事务边界、索引大小、表重写、WAL、磁盘余量及采集影响。大表回填、重索引和破坏性操作不要放在启动、请求或逐条采集路径。一次性操作随 PR 提供可审查的独立步骤、执行角色、前置条件、停止与续跑方式。不能假定仓库存在自动迁移器。
4. **同一 PR 留痕**。在本页对应领域更新当前语义或链接；复制 [变更模板](changes/README.md) 到 `docs/changes/YYYY-MM-DD-<主题>.md`，并在下方登记。每一项列、索引、约束、默认、枚举、单位、精度或数据修复均要逐条填写。PR 正文写摘要和链接。影响接口时同步 [API.md](API.md)。
5. **先扩展，再切换，最后清理**。新字段先允许旧写入，读端兼容空值。必要时按稳定主键分批回填，校验覆盖和一致性后切读。改名、删列先停止所有旧读写，经过回退窗口再单独清理。会丢数据的操作要有经验证的备份和恢复办法，单纯回退镜像无法恢复删除的数据。
6. **提供隔离库证据**。空库安装、旧结构升级、重复执行、锁等待或失败恢复、旧 API / 采集器与新结构兼容、新代码写入后旧代码回退读写。对写入接口测并发重复、越权、跨账号和隐私。附结构差异、行数或汇总对账、查询计划、耗时与跳过项。只用合成数据，禁止提交数据库转储。

## 变更登记

从本规范引入后开始登记。历史结构见源码与 Git 历史，不能把规划中的表写成已存在。

| 变更记录 | 影响对象 | 状态与实现 PR |
| --- | --- | --- |
| 本次仅建立索引与流程 | 无结构或数据变化 | 无迁移 |
| [2026-12-22 第二波热路径索引](changes/2026-12-22-wave2-hot-indexes.md) | `member_wallets`、`member_wallet_transactions`、`wall_notes`、`clips`、`gallery_items`、`memes` 新增 6 个轻量索引 | 拟议（`fix/reaudit-wave2-p1-hardening`） |
| [2026-12-22 定点 UP 主采集与后台 V2](changes/2026-12-22-bili-watch-ups-and-admin-v2.md) | 新增 `bili_watch_ups` 表、`clips.up_mid` 列与 3 个轻量索引；已执行幂等回填 `backfill-clip-bvid.mjs` | 已执行（`main` `55fad22` / 镜像 `v20261222-admin-bili-55fad22`） |
| [2026-12-22 乔乔 ihu考试轮次表](changes/2026-12-22-qiaoqiao-ihu-exam.md) | 新增 `member_quiz_test_rounds` 表与 3 个索引 | 拟议（`fix/qiaoqiao-ihu-exam`） |
| [2026-12-23 鲤鱼炫鱼塘天气授权](changes/2026-12-23-liyuxuan-weather.md) | 新增 `liyuxuan_weather_consents` 表，按会员编号保存开关 | 拟议（[PR #91](https://github.com/Soonkeira/niuniuweb/pull/91)） |
| [2026-12-25 小唯站会员云存档](changes/2026-12-25-xiaowei-cloud-save.md) | 新增 `xiaowei_saves` 表，按会员编号保存签到护照、69 款小卡、豆奶便利店与秘密发现册进度 | 拟议（`feat/xiaowei-cloud-save-api`） |
| [2026-12-25 媒体派生持久化任务队列表](changes/2026-12-25-media-jobs-queue.md) | 新增 `media_jobs` 表与部分索引 `idx_media_jobs_pending`，支撑独立 `jobs` 容器异步转码 | 拟议（`perf/phase-1-edge-cache-isolation`） |
| [2026-12-25 Phase 2 增量 Rollup 与在线并发索引迁移](changes/2026-12-25-phase2-pg-rollups.md) | 新增 4 张增量聚合/快照表、14 个轻量索引，提供独立并发迁移器 `migrate-phase2.mjs` 清理冗余 `chats` 全量索引并收缩全表 GIN | 拟议（`perf/phase-2-pg-rollups-collector-v2`） |
| [2026-12-25 Phase 3 声明式按日分区与 O(1) 清理](changes/2026-12-25-phase3-daily-partitions.md) | 为 `chats`、`gifts`、`online_samples`、`exp_samples` 提供在线 `expand -> backfill -> swap -> rollback-swap` 声明式日分区迁移工具 `migrate-phase3-partitions.mjs`，`collector.mjs` 自动切换 O(1) `DROP TABLE` 清理与 `VACUUM (FREEZE, ANALYZE)` | 拟议（`perf/phase-3-partitions-frontend-compiler`） |
| [2026-12-27 每日晚报永久记忆快照表与切片索引](changes/2026-12-27-daily-digest-snapshots.md) | 新增 `daily_digest_snapshots` 表保存已封口自然日完整晚报快照，并在 `clips` 上新增 `idx_clips_approved_effective_ts` 部分函数索引 | 拟议（`feat/daily-memory-snapshots`） |
| [2026-12-27 居民身份证主星字段与考试纪念勋章扩展](changes/2026-12-27-resident-identity.md) | `member_users` 新增兼容列 `home_star_slug TEXT NOT NULL DEFAULT ''`，复用 `member_cosmetics` 承载 5 枚考试解锁纪念勋章 | 拟议（`feat/resident-identity-card`） |
| [2026-12-27 考题纠错反馈表](changes/2026-12-27-exam-question-reports.md) | 新增 `exam_question_reports` 表与 2 个轻量索引，承接 `/exam` 复盘纠错与 `/admin` 总站长处理 | 拟议（本地 `main` 待部署） |
