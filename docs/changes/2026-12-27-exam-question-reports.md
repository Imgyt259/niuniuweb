# 2026-12-27 考题纠错反馈表（`exam_question_reports`）

## 标题、阶段与负责人

- 需求：支持登录会员在 `/exam` 成绩复盘页对本人已完成试卷中的题目提交纠错反馈，由总站长在 `/admin`「专项模块管理 → 考题纠错」查看并标记已处理/重新打开/删除。
- 当前阶段：拟议（本地 `main` 待推送与部署）。
- 涉及模块：[db.mjs](../../db.mjs)（`initPgSchema`）、[cosmos.mjs](../../cosmos.mjs)（`POST /api/member/exam/report`、`GET /api/admin/exam/reports`、`POST /api/admin/exam/reports/:id`）、[public/assets/exam.js](../../public/assets/exam.js)、[public/assets/admin.js](../../public/assets/admin.js)。
- 启动路径：纯增量 `CREATE TABLE IF NOT EXISTS` 与 `CREATE INDEX IF NOT EXISTS`，由 `api`（以及未来重启动的 `collector`）调用 `initPgSchema` 时幂等创建；本变更不改动采集逻辑，无需重启采集器。

## 逐项差异

| 对象与操作 | 原定义 | 新定义 | 业务含义与数据范围 | 旧代码影响 |
| --- | --- | --- | --- | --- |
| `exam_question_reports`（新建表） | 不存在 | `id SERIAL PRIMARY KEY`, `question_id TEXT NOT NULL`, `level TEXT NOT NULL DEFAULT ''`, `attempt_id TEXT NOT NULL DEFAULT ''`, `member_id BIGINT NOT NULL REFERENCES member_users(id) ON DELETE CASCADE`, `reporter_nick TEXT NOT NULL DEFAULT ''`, `reason TEXT NOT NULL`, `status TEXT NOT NULL DEFAULT 'open'`, `created_at BIGINT NOT NULL`, `resolved_at BIGINT NOT NULL DEFAULT 0`, `resolved_by TEXT NOT NULL DEFAULT ''` | 仅记录会员纠错文本与题号，不存题库正文或答案；不进入任何公开接口或首页缓存 | 旧版本不读写此表，完全向后兼容 |
| `idx_exam_qreports_status_created`（新建索引） | 不存在 | `(status, created_at DESC)` | 支撑总站长按 `open`/`resolved` 倒序查询最近 100 条反馈 | 无影响 |
| `idx_exam_qreports_member_created`（新建索引） | 不存在 | `(member_id, created_at DESC)` | 支撑单会员同题未关闭去重与级联删除 | 无影响 |

## 执行与回退

- 锁与代价：仅创建空表与空表索引，零存量扫描、零表重写、零锁等待；无历史回填。
- 发布顺序：直接部署新版 `api` 容器，`initPgSchema` 自动建表；采集器未改哈希时无需重启。
- 回退策略：直接回退上一版本镜像即可停用读写接口，保留已收集的纠错记录，不丢数据。

## 验收与后续

- 隔离单测：[tests/exam-reports.test.mjs](../../tests/exam-reports.test.mjs) 覆盖游客 `401`、参数校验 `400`、越权/不存在试卷 `404`、非本卷题号 `400`、正常提交 `201`、重复提交 `409`、限流 `429`、分站管理员 `403` 与总站长查看/标记/重开/删除。
- 本机因未配置 `NNCM_TEST_DATABASE_URL`，真实 PostgreSQL 16 建表与级联删除在上线时于生产初始化路径复验。
