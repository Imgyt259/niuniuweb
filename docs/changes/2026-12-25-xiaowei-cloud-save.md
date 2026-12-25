# 2026-12-25 小唯站会员云存档 · 新增 `xiaowei_saves` 表

## 标题、阶段与负责人

- **需求**：为小唯站（`/star/xiaowei`）的「签到护照」「69 款小卡卡册（抽卡/合成/卡册整理）」「豆奶便利店」「秘密发现册」提供跨设备会员云存档，与现有主站会员会话集成；未登录游客保留原浏览器 `localStorage` 体验。
- **作者**：threegold0214-wq（分支 `feat/xiaowei-cloud-save-api`，待维护者审核确认）。
- **阶段**：拟议（未合并、未执行生产上线）。
- **涉及组件**：
  - `db.mjs`（`initPgSchema`，API 与采集器启动都会幂等执行；仅新增 `CREATE TABLE IF NOT EXISTS xiaowei_saves`，不改动任何已有表）；
  - `xiaowei-save.mjs`（独立领域逻辑模块，已加入 `deploy/Dockerfile` 复制清单）；
  - `cosmos.mjs`（新增 `GET/POST /api/member/xiaowei-save` 路由，复用了会员会话、同源校验与限流）。
- **业务规则**：仅登录会员可读写（游客返回 `401`，不写库）；所有日期按北京时间（`UTC+8`）结算；客户端仅提交动作（`create` / `import` / `checkin` / `milk` / `pat` / `secret` / `draw` / `reveal` / `forge` / `binder`），抽卡随机数与条件判定全部在服务端单行事务内完成；空云端存档允许一次导入本机旧记录并做日期、持卡上限及解锁条件自洽校验。

## 逐项差异

| 对象与操作 | 原定义 | 新定义 | 业务含义与数据范围 | 旧代码影响 |
| --- | --- | --- | --- | --- |
| `xiaowei_saves`（新增表） | 无 | `member_id BIGINT PRIMARY KEY REFERENCES member_users(id) ON DELETE CASCADE`、`state JSONB`、`revision BIGINT NOT NULL DEFAULT 0`、`updated_at BIGINT NOT NULL DEFAULT 0` | 每名启用云存档的登录会员一行。`state` 存储定界 JSONB（签到日序号数组、69 元持卡数量数组、当日已用抽数、待揭晓凭证、卡册排序/册皮/封面/锁定、8 口味豆奶冰箱与最近领取日、5 彩蛋列表与摸软软次数，隔离库实测单行约 2 KB，200 行全表约 584 KB）。无二级索引；会员注销时级联删除。 | 无。新表与现有表及采集器完全独立，旧版 API 与采集器不读取或写入该表。 |

## 执行与回退

- **执行**：随 API 与采集器启动由 `initPgSchema` 幂等建表，无表重写、无存量回填、无锁表等待；不涉及旧字段变更或权限迁移。
- **运行代价**：
  - 规模与启用小唯云存档的会员数同量级，隔离库 200 行合成数据实测单行 JSONB 均值 `1974 B`，总表大小 `584 kB`；
  - 隔离库 `EXPLAIN (ANALYZE, BUFFERS)` 实测：读路径命中 `Index Scan using xiaowei_saves_pkey`（`0.007 ms`，`shared hit=4`），写路径命中 `LockRows -> Index Scan using xiaowei_saves_pkey`（`0.007 ms`，`shared hit=3`），单行事务无全表扫描、无跨表大事务；
  - IP 限流（GET/POST 各 120 次/分钟）在查会话前执行，写操作另有每会员 120 次/分钟限流；请求体上限 8192 字节，超限返回 `413`。
- **回退**：
  - 回退前端或回退后端镜像后，保留 `xiaowei_saves` 表不影响现有业务；新前端在旧后端（`404`）下自动降级为本机模式；
  - 若需彻底移除该表，须先确认所有读写该表的镜像已下线，经维护者确认后单独执行 `DROP TABLE xiaowei_saves`（不可逆，会清除历史云存档）。

## 验收与后续

- 自动化测试：`tests/xiaowei-save.test.mjs`（含无外部依赖的内存事务单测 + 独立 PostgreSQL 16 临时 schema 集成测试，可通过 `NNCM_TEST_DATABASE_URL` 或 `XIAOWEI_TEST_DATABASE_URL` 运行），覆盖空库安装、重复 `initPgSchema`、游客 401、跨站 403、方法 405、限流 429（查库前拦截）、畸形 JSON 400、超限 413、跨账号 409、并发 `import`/`draw`/`milk` 互斥、导入防刷边界与会员注销级联删除。
- 上线后由维护者补充实际版本、建表核对与验收记录；未部署前保持拟议状态。
