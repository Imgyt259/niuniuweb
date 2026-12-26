# 居民身份证主星字段与考试纪念勋章扩展

## 标题、阶段与负责人

- 需求：为水友会员提供统一的「牛牛宇宙居民身份证」能力——确定性居民编号（由既有主键 `member_users.id` 派生 `NN-xxxxxx`，零序列、零回填、零启动锁）、可选主星星球（`member_users.home_star_slug`）、5 枚居民认证考试自动解锁纪念勋章（`badge-cert-calf` / `satellite` / `planet` / `star` / `graduate`）以及 `/data#/me` 与 `/wallet` 的浏览器端 Canvas 2D 居民身份证 PNG 导出。
- 作者：feat/resident-identity-card
- 关联 PR 或 Issue：待 PR 创建后补链（分支 `feat/resident-identity-card`）
- 当前阶段：拟议
- 负责确认的维护者：待维护者审核确认
- 涉及组件与代码路径：
  - 表结构定义与存量兼容补列：[db.mjs](../../db.mjs) `initPgSchema`（API 与采集器启动都会执行；`CREATE TABLE IF NOT EXISTS` 与 `DO $$` `information_schema.columns` 检查后 `ALTER TABLE ADD COLUMN`）
  - 领域模型与接口：[cosmos.mjs](../../cosmos.mjs)（`formatResidentNo`、`normalizeHomeStarSlug`、`COSMETIC_CATALOG`、`COSMETIC_BY_ID`、`EXAM_BADGE_BY_LEVEL`、`buildResidentCardSummary`、`syncPassedExamBadges`、`GET/POST /api/member/resident-profile`、`GET /api/member/me`、`GET /api/member/shop`、`POST /api/member/shop/redeem`、`POST /api/member/shop/equip`、`POST /api/member/exam/submit`）
  - 前端展示与导出：[public/assets/app.js](../../public/assets/app.js)、[public/assets/app.css](../../public/assets/app.css)、[public/wallet.html](../../public/wallet.html)、[public/assets/wallet.js](../../public/assets/wallet.js)、[public/assets/wallet.css](../../public/assets/wallet.css)

## 逐项差异

| 对象与操作 | 原定义 | 新定义 | 业务含义与数据范围 | 旧代码影响 |
| --- | --- | --- | --- | --- |
| `member_users.home_star_slug`（新增列） | 不存在 | `TEXT NOT NULL DEFAULT ''` | 会员可选主星星球 slug（白名单校验自 `STAR_BY_SLUG`，空字符串表示未设置）。PostgreSQL 16 新增带常量默认值的非空列仅更新元数据，不触发全表重写 | 旧代码忽略该列；旧写入不传该列时自动取默认 `''` |
| `member_cosmetics`（新增 5 个 `item_id` 语义值） | 仅包含 20 款牛币商城兑换装扮 | 新增 5 枚 `obtain_type = 'exam'` 考试纪念勋章（`badge-cert-calf`、`badge-cert-satellite`、`badge-cert-planet`、`badge-cert-star`、`badge-cert-graduate`，`category = 'badge'`） | 复用既有 `(member_id, item_id)` 唯一键，随 `POST /api/member/exam/submit` 同事务幂等授予，并对已通关老会员在访问 `/api/member/resident-profile` 或 `/api/member/shop` 时按需幂等补发，不执行启动全表回填 | 旧代码在 `GET /api/member/me` 与 `/api/member/shop` 按旧 `shopCatalog` 过滤时会忽略未知 `item_id`，不报错 |

## 执行与回退

- 先决条件：PostgreSQL 16 正常运行；无需停服，无需启动全表回填，无需新增序列或索引。
- 备份与不可逆性：仅新增单个常量默认值列与 5 个应用层勋章枚举；无删表、无删列、无表重写，全部变更可安全回退。
- 迁移与部署顺序：
  1. 随新版本 API / 采集器启动自动执行 `initPgSchema`，在 `member_users` 上幂等补齐 `home_star_slug TEXT NOT NULL DEFAULT ''`（元数据操作，毫秒级，不阻塞长期查询）。
  2. 居民编号 `NN-xxxxxx` 由 `formatResidentNo(member.id)` 实时派生，不占存储、无回填任务。
  3. 老会员历史通过的考试记录在本人首次打开 `/data#/me`（`GET /api/member/resident-profile`）或 `/wallet`（`GET /api/member/shop`）时由 `syncPassedExamBadges` 幂等补发至 `member_cosmetics`（`ON CONFLICT (member_id, item_id) DO NOTHING`）。
  4. 停止条件：若主星更新写入失败，仅返回当前请求错误并保留原值；`syncPassedExamBadges` 异常在 `/api/member/shop` 中安全捕获，不中断商城与钱包访问。
- 回退方案：
  1. 异常时直接回退 API 与静态资源镜像即可。
  2. 旧代码不读取 `member_users.home_star_slug`，新增列与已补发的考试勋章记录暂留数据库无副作用；确认彻底弃用后再另提清理变更移除列。

## 验收与后续

- 隔离验证：
  - 语法检查：`node --check db.mjs cosmos.mjs public/assets/app.js public/assets/wallet.js`
  - 自动化测试：`node --test tests/resident-identity.test.mjs tests/coin-system.test.mjs tests/cosmetics-display.test.mjs tests/exam-review-hardening.test.mjs`
  - 覆盖项：`formatResidentNo` / `normalizeHomeStarSlug` / `COSMETIC_CATALOG`（20 shop + 5 exam）、商城拒绝用牛币兑换考试勋章且不扣币、`GET /api/member/resident-profile` 游客 401 与历史通关幂等补发、`POST /api/member/resident-profile` 同源/鉴权/参数校验/立即清理 `sessionCache` 避免 5s 陈旧读、`GET /api/member/me` 不额外查 `member_exam_attempts`、考试通关同事务发章与装备闭环。
  - 未运行项：本次未连接真实生产 PostgreSQL 实例执行 `initPgSchema`；需在上线前隔离库复验重复执行 `initPgSchema` 幂等与 1440px / 390px 实机视觉。
- 上线后核验：由维护者记录实际部署镜像版本、隔离库复验与线上验收结果。
