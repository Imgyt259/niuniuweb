# 2026-12-22 第二波 P1 加固 · 轻量业务热路径索引

## 标题、阶段与负责人

- **需求**：为钱包排行、钱包流水与分站会员投稿查询补齐 6 个轻量 B-tree 索引，降低热查询排序与全表扫开销。
- **阶段**：拟议（随第二波 P1 加固 PR 提交，未执行生产上线）。
- **涉及组件**：`db.mjs`（`initPgSchema`，API 与采集器启动执行；均为 `CREATE INDEX IF NOT EXISTS`，仅作用于社区小表，不触碰 `chats` / `gifts` 采集大表）。

## 逐项差异

| 对象与操作 | 原定义 | 新定义 | 业务含义与数据范围 | 旧代码影响 |
| --- | --- | --- | --- | --- |
| `idx_member_wallets_rank`（新增索引） | 无 | `member_wallets(balance DESC, total_earned DESC, updated_at ASC)` | 支撑 `GET /api/member/coin-leaderboard` 排序 | 无兼容破坏，仅加速读 |
| `idx_member_wallet_tx_mid_id`（新增索引） | 无 | `member_wallet_transactions(member_id, id DESC)` | 支撑 `GET /api/member/wallet` 最近 50 笔流水查询 | 无兼容破坏 |
| `idx_wall_star_member`（新增部分索引） | 无 | `wall_notes(star_slug, member_id, created_at DESC) WHERE member_id > 0` | 支撑 `readPet(..., journal=true)` 按会员查乔乔公开留言 | 无兼容破坏 |
| `idx_clips_star_member`（新增部分索引） | 无 | `clips(star_slug, member_id, created_at DESC) WHERE member_id > 0` | 支撑按会员查站内公开切片 | 无兼容破坏 |
| `idx_gallery_star_member`（新增部分索引） | 无 | `gallery_items(star_slug, member_id, created_at DESC) WHERE member_id > 0` | 支撑按会员查站内公开图片 | 无兼容破坏 |
| `idx_memes_star_member`（新增部分索引） | 无 | `memes(star_slug, member_id, created_at DESC) WHERE member_id > 0` | 支撑按会员查站内公开梗词 | 无兼容破坏 |

## 执行与回退

- **前置条件**：执行标准 `bash backup.sh pre-deploy`；上述 6 张均为低行数社区业务表（百至千级行），建索引耗时毫秒级、空间占用极小，不影响 `collector.mjs` 对 `chats` / `gifts` 的实时批写。
- **回退**：新旧代码均完全兼容；若回退旧镜像，保留这 6 个索引无副作用，必要时可按需 `DROP INDEX IF EXISTS ...`。

## 验收与后续

- 单元测试与 SQL 语法在 `tests/reaudit-wave2.test.mjs` 验证；真实 PostgreSQL 隔离库（`NNCM_TEST_DATABASE_URL` / `QIAO_TEST_DATABASE_URL`）全量回放待部署前在独立测试库补验。
