# 2026-12-22 乔乔 ihu考试 · 新增轮次表

## 标题、阶段与负责人

- **需求**：为乔乔站「ihu考试」提供与服务端私有题库配套的轮次记录：服务端出题、判题、计时，只有登录会员答完全部题目才进入排行榜（取个人最佳成绩）。
- **作者**：qwerf3463（本地分支 `fix/qiaoqiao-ihu-exam`，拟单独 PR，等待维护者确认）。
- **阶段**：拟议（未合并、未执行生产上线）。
- **涉及组件**：`db.mjs`（`initPgSchema`，API 与采集器启动都会执行；只新增 `CREATE TABLE IF NOT EXISTS` 与 `CREATE INDEX IF NOT EXISTS`，不触碰已有表）。读写方仅 `cosmos.mjs` 的 4 个 `/api/member/quiz-test/*` 路由；前端 `stars/qiaoqiao/ihu-exam.js` 通过接口读写。
- **业务规则**：仅登录会员可参加（游客调用 start/answer/end 返回 401，不创建回合、不写库，只能查看排行榜）；题目与每日一考共用服务端私有文件 `DATA_DIR/exam-private/qiaoqiao-quiz-bank.json`（只取单选/多选题，并按回合创建日排除当日每日一考题目）；`seed` 是服务端随机数，用于派生该轮题目顺序与每题选项映射（映射不下发）；一轮 = 当日排除每日一考题目后的全部可用选择题；`status` 取值 `active`（进行中）、`completed`（答完全部题目）、`ended`（提前结束）、`abandoned`（重开新轮、过期或题库变化）；`status = 'completed'` 且 `member_id` 非空的轮次进入排行榜。

## 逐项差异

| 对象与操作 | 原定义 | 新定义 | 业务含义与数据范围 | 旧代码影响 |
| --- | --- | --- | --- | --- |
| `member_quiz_test_rounds`（新增表） | 无 | `id BIGSERIAL PK`、`round_key TEXT NOT NULL UNIQUE`、`actor_key TEXT NOT NULL`、`member_id BIGINT NULL REFERENCES member_users(id) ON DELETE SET NULL`、`seed BIGINT NOT NULL`、`question_count INTEGER NOT NULL`、`order_sig TEXT NOT NULL`、`answered_count INTEGER NOT NULL DEFAULT 0`、`right_count INTEGER NOT NULL DEFAULT 0`、`wrong_count INTEGER NOT NULL DEFAULT 0`、`first_answered_at BIGINT NOT NULL DEFAULT 0`（毫秒时间戳，0=尚未答题）、`duration_ms INTEGER NOT NULL DEFAULT 0`（毫秒）、`status TEXT NOT NULL DEFAULT 'active'`、`created_at BIGINT NOT NULL`、`finished_at BIGINT NOT NULL DEFAULT 0` | 每轮一行，仅登录会员写入：`actor_key = 'm:<member_id>'` 且 `member_id` 非空；游客不创建回合、不写库。`answered_count / right_count / wrong_count` 由服务端在事务内累加；`first_answered_at` 为第 1 题判完时刻；`duration_ms` 在答完最后一题或提前结束时写入。会员删除时 `member_id` 置空，历史行保留（其未完成轮次由全局清理删除）。 | 无。新表不与现有查询/写入交叉；旧版本代码不读取该表。 |
| `idx_quiz_test_rounds_actor`（新增索引） | 无 | `member_quiz_test_rounds(actor_key, status, created_at DESC)` | 开始新轮时按答题者放弃进行中轮次、查上一轮顺序签名 | 无兼容影响，仅写入路径使用 |
| `idx_quiz_test_rounds_best`（新增部分索引） | 无 | `member_quiz_test_rounds(member_id, right_count DESC, duration_ms ASC, finished_at ASC, id ASC) WHERE status = 'completed' AND member_id IS NOT NULL` | 支撑排行榜 `DISTINCT ON (member_id)` 取每人最佳成绩（末列 `id ASC` 对齐 `ORDER BY ... r.id ASC`） | 无兼容影响，仅排行榜读取使用 |
| `idx_quiz_test_rounds_cleanup`（新增部分索引） | 无 | `member_quiz_test_rounds(created_at) WHERE status <> 'completed' OR member_id IS NULL` | 开始新轮时全局限批清理超过 24 小时的未完成轮次与已注销会员轮次（单次最多 500 行） | 无兼容影响，仅清理路径使用 |

## 执行与回退

- **执行**：随 API 与采集器启动由 `initPgSchema` 幂等建表/建索引；不涉及旧表回填、列变更或数据迁移，无锁表和停机要求。空库安装与重复执行由 `tests/qiaoqiao-ihu-exam-db.test.mjs` 在隔离 schema 中验证（需 `QIAO_TEST_DATABASE_URL`）。
- **运行代价**：参与者规模与会员数同量级的小表；仅登录会员开始一轮写 1 行（游客不写库），每题 1 次按主键更新（单行事务，`SELECT ... FOR UPDATE` 仅锁本轮行）；排行榜 10 秒进程内缓存前 20 名快照，命中时不查库，未命中并发 single-flight；隐私状态变化与新的完成轮次会清缓存、清空在途 flight 并递增 epoch；榜外登录用户先按 `idx_quiz_test_rounds_best` 单行查个人最佳，未完成过直接返回 `null` 不扫全榜。非 completed 轮次与已注销会员的轮次超过 24 小时即由任意一次开始新轮触发的全局限批清理（每次最多 500 行，`FOR UPDATE SKIP LOCKED`，命中 `idx_quiz_test_rounds_cleanup`）删除；登录会员的 completed 轮次长期保留用于个人最佳。
- **回退**：回退前端（移除 `#/quizbank` 入口与 `quiz-test.*`）或回退 API 后，保留新表与已写数据不影响其他功能，无需删除；如需彻底清理，先确认旧读写已下线，再单独 `DROP TABLE member_quiz_test_rounds`（会丢失历史轮次，属不可逆操作）。
- **不涉及**：不改 `member_users`、钱包、每日一考积分与虎粮。

## 验收与后续

- 已运行（本机，无 PostgreSQL）：`node --test tests/qiaoqiao-ihu-exam.test.mjs` → 5 pass / 0 fail（内存库模拟；覆盖游客三接口 401 且不写库、组卷排除当日每日一考题目、出题不泄露答案、题目/选项每轮打乱、会员答完全部才上榜、服务端计时、提前结束不上榜、重复/并发提交不重复计分、跨账号不可续答、题库缺失 503、个人最佳与隐私脱敏）。
- 待补验（需独立 PostgreSQL 测试库，本机无 PostgreSQL）：`QIAO_TEST_DATABASE_URL=... node --test tests/qiaoqiao-ihu-exam-db.test.mjs`，验证空库建表、重复 `initPgSchema`、游客 401 不产生行、真实事务并发与排行榜 SQL；并在隔离库补 `EXPLAIN (ANALYZE, BUFFERS)` 确认排行榜 `DISTINCT ON` 命中 `idx_quiz_test_rounds_best`（含 `id ASC`）、开始新轮清理命中 `idx_quiz_test_rounds_cleanup`、个人 `me` 单行查询命中 `idx_quiz_test_rounds_best`。
- 上线后由维护者在部署记录中补实际结构核对与榜单抽检结果；如未部署，保留本文拟议状态。
