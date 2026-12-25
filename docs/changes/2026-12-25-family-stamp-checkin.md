# 2026-12-25 全家福画卷每日打卡

## 标题、阶段与负责人

- 需求：全家福纪念册的「团魂 2026」印章支持水友打卡，并把打卡状态绑定到账号，换设备保留。
- 作者：Soonkeira（维护者本人）
- 关联 PR：待创建
- 当前阶段：**拟议**（本地已实现，未执行全栈验证，未部署）
- 涉及代码路径：
  - `cosmos.mjs`：`FAMILY_SLUG` / `familyStampCache` / `getFamilyStamp`、路由 `GET|POST /api/cosmos/family-stamp`
  - `public/assets/home-pro.js`：印章读写改为接口调用，localStorage 仅作读降级
  - `public/cosmos.html`：印章从 `aria-hidden` 装饰改为 `<button id="scrollStamp">`
- 不会由采集器启动执行。纯 API 读写，无定时任务。

## 逐项差异

| 对象与操作 | 原定义 | 新定义 | 业务含义与数据范围 | 旧代码影响 |
| --- | --- | --- | --- | --- |
| `star_checkins` 表 | 已存在，主键 `(star_slug, day_key, voter_key)`，列 `side` | **无 DDL 变化** | 新增 `star_slug = 'family'` 这一维度，与既有主播打卡共用同一张表 | 无。既有 `/api/cosmos/star/<slug>/checkin` 读写的仍是各自 slug 的行 |
| `star_checkins.side` | 主播打卡写入 `'love'` / `'devil'` | 画卷打卡固定写入 `'love'` | 画卷打卡不区分立场，只记录「今天盖过章」。该列对 `family` 维度无语义 | 无。既有查询按 slug 过滤，不会读到 `family` 行 |
| 读取路径 | `getInteractionTotals(slug, dayKey)` 按 slug 聚合 | 新增 `getFamilyStamp(voterKey, dayKey)` 单行主键查询 | 读取「我今天是否已打卡」，不聚合、不 JOIN | 无 |
| 缓存 | `interactionsTotalsCache`（15s TTL，按 slug） | 新增 `familyStampCache`（5s TTL，按 voterKey，上限 500 条） | 账号相关状态单独缓存，**不进入 `/api/cosmos/home` 的公共快照** | 无 |

### 为什么不需要迁移

`star_checkins` 的主键 `(star_slug, day_key, voter_key)` 已经能表达「某个身份在某天对某个维度打卡一次」，
`star_slug` 是文本列，填入 `'family'` 不需要新增约束或索引。查询条件与主键前缀完全匹配，走主键索引。

### 性能与隔离约束

1. **打卡状态不进入 `/api/cosmos/home`**。该响应是 8s TTL 的公共快照缓存（`cosmos.mjs` 的 `homeCache`），
   所有访客共用。混入账号相关状态会导致两种错误结果之一：状态泄露给他人，或被迫按身份拆分缓存。
   因此读取走独立接口。
2. **写入只失效单条缓存**：`invalidateFamilyStamp(voterKey)` 只删该身份的条目，
   不调用 `invalidateHomeCache()`，首页缓存不受打卡影响。
3. **缓存有上限**：`familyStampCache` 超过 500 条整体清空，避免长期运行无界增长。
   命中丢失的代价是每请求多一次主键查询。
4. **限流**：读 120 次/分钟/IP，写 30 次/10 分钟/IP，与既有打卡接口的量级一致。
5. **响应头**：一律 `Cache-Control: private, no-store`，禁止中间层缓存账号状态。

## 执行与回退

- **无 DDL，无回填，无不可逆操作。**
- 部署顺序：后端先行（接口上线后前端才调用；前端未上线时接口空闲）。
- 回退方式：把 `public/assets/home-pro.js` 的印章逻辑改回 localStorage 版本即可，
  服务端已写入的 `star_slug = 'family'` 行留在表中（不影响任何既有查询，按需可清理）。
  清理语句（仅在确认不再使用后执行）：
  `DELETE FROM star_checkins WHERE star_slug = 'family';`
  预计影响行数等于上线期间的打卡人次数，量级很小。
- 不得在仓库记录真实连接串或备份内容。

## 验收与后续

### 已完成（本地静态验证）

- `node --check cosmos.mjs`、`node --check public/assets/home-pro.js` 通过
- `git diff --check` 通过
- 代码走查确认：`resolveVoter` 登录返回 `m:<member_id>`、未登录返回 `v:<cookie>`，账号绑定无需改表

### 未验证（阻塞项）

- **全栈验证未执行**。本机未安装 PostgreSQL，Docker 守护进程未运行，
  无法按 [开发流程](../DEVELOPMENT.md) 起隔离的 `nncm_test` 库。
- 因此以下均**未实测**，PR 必须标「待后端验证」：
  - `GET /api/cosmos/family-stamp` 的真实响应（本地预览把 `/api/*` 反代到线上，
    线上无此接口，返回的是管理端兜底的 401）
  - `POST` 打卡与取消打卡是否正确写入 `star_checkins`
  - 登录态下 `voter_key` 是否为 `m:<member_id>`
  - 限流是否按预期生效
  - 同一身份重复打卡是否被主键约束拦住
- 前端自检脚本（`drive-family.mjs`）覆盖的是 localStorage 版本，
  改为接口版本后需要重写相关断言，且只能在有后端的环境跑。

### 上线后待办

- 维护者记录实际写入行数、脱敏对账结果、是否发生回退。
