# 2026-12-25 全家福画卷每日打卡

## 标题、阶段与负责人

- 需求：全家福纪念册的「团魂 2026」印章支持水友打卡，并把打卡状态绑定到账号，换设备保留。
- 作者：Soonkeira（维护者本人）
- 关联 PR：[#108](https://github.com/Soonkeira/niuniuweb/pull/108)（分支 `V3homepage`）
- 当前阶段：**已通过隔离 HTTP/Mock-DB 回归测试，待合并与真实库上线验收**
- 涉及代码路径：
  - `cosmos.mjs`：`FAMILY_SLUG` / `familyStampCache` / `getFamilyStamp` / `setFamilyStampCache`、路由 `GET|POST /api/cosmos/family-stamp`（非 `GET`/`POST` 返回 `405` 与 `Allow: GET, POST`）
  - `public/assets/home-pro.js`：印章读写走服务端接口，监听 `nn-member-change` 同步切号，单调序号 `stampReqSeq` 防并发错乱，`localStorage` 仅作当日只读降级
  - `public/cosmos.html`：印章改为 `<button id="scrollStamp">`，放大镜图片增加 `loading="lazy" decoding="async"`
  - `tests/family-stamp.test.mjs`：隔离 HTTP + Mock DB 后端回归与前端契约测试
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

### 性能、安全与隔离约束

1. **打卡状态不进入 `/api/cosmos/home`**。该响应是 8s TTL 的公共快照缓存（`cosmos.mjs` 的 `homeCache`），
   所有访客共用。混入账号相关状态会导致两种错误结果之一：状态泄露给他人，或被迫按身份拆分缓存。
   因此读取走独立接口。
2. **未登录无 Cookie 游客零 DB、零种 Cookie**：`GET` 使用 `resolveVoter(req, false)`，无会员与 `nn_vid` Cookie 时直接返回 `{ ok: true, date, stamped: false, bound: false }`，不查库、不写缓存、不返回 `Set-Cookie`；仅在 `POST` 校验通过后才为首次游客签发 `nn_vid`。
3. **写路径防线与错误码**：
   - 非 `GET`/`POST`：`405` + `Allow: GET, POST`
   - IP 限流前置（先于 `resolveVoter`/`getMemberFromReq`/封禁查库）：读 `family_stamp_read_ip`（120 次/分/IP）、写 `family_stamp_write_ip`（60 次/分/IP）超限返回 `429`
   - `POST` 同源 CSRF 校验（`verifySameOriginPost`）不通过返回 `403`；IP 封禁（`checkIpBanned`）返回 `403`
   - `POST` 请求体上限 `1024B`（`destroyOnLimit: false`，超限 `413`），须为非 `null` 非数组 JSON 对象且 `stamped` 仅允许省略或布尔值（否则 `400`）
   - 登录会员追加按账号写限流 `family_stamp_write`（60 次/分/会员，超限 `429`）
4. **缓存防竞态与有界上限**：`familyStampCache` 按 `voterKey` 存 `{ dayKey, stamped, exp }`（5s TTL，上限 500 条），写后递增 `familyStampWriteSeq` 并写入最新值，避免并发 `GET` 把旧状态回填缓存，也不调用 `invalidateHomeCache()`。
5. **响应头**：全部成功与错误响应一律 `Cache-Control: private, no-store`，禁止中间层缓存账号状态。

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

### 已完成（静态检查 + 隔离 HTTP / Mock-DB 自动化回归）

- `node --check cosmos.mjs public/assets/cosmos.js public/assets/home-pro.js tests/family-stamp.test.mjs` 通过
- `git diff --check` 通过
- `node --test tests/family-stamp.test.mjs`：**5 passed, 0 failed, 0 skipped**，覆盖：
  - 无 Cookie 游客 `GET` 零 DB 查询、不种 `Set-Cookie`、`Cache-Control: private, no-store`
  - 游客同源 `POST` 签发 `nn_vid`、幂等重复打卡、取消 `{ stamped: false }`
  - 登录会员 `m:<id>` 写入与游客/他人隔离
  - 跨站 `POST`（`403`）、`DELETE`（`405` + `Allow: GET, POST`）、非法请求体（`400`）、超长请求体（`413`）
  - IP 封禁（`403`）、`GET`/`POST` IP 限流在查会话库前短路（`429` 且 `qGet` 不增）、会员写限流（`429`）
  - 前端契约断言（`nn-member-change`、`readLocal` 当日日期校验、`pageshow`、`visibilitychange`、拖动安全重建、`ring.theta` 重新对齐、放大镜懒加载）
- `npm test`（`node --test`）：**125 passed, 0 failed, 5 skipped**（跳过项均为需要独立 PostgreSQL 实例的既有集成测试）

### 未验证项

- 真实 PostgreSQL 数据库下的端到端写入与线上部署后实测（本机无运行中的 PostgreSQL 实例），需在独立 PG / 上线验收时补记。

### 上线后待办

- 维护者记录实际写入行数、脱敏对账结果、是否发生回退。
