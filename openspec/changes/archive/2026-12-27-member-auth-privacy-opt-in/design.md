# Design

## Context

参见 `proposal.md` 的动机与范围。当前系统架构为：
- 单进程 Node.js API 服务（`server.mjs` + `cosmos.mjs` + `spending.mjs` + `rollup.mjs`），挂载于 Caddy 反向代理之后；
- 独立虎牙实时采集进程（`collector.mjs`），24×7 监听 10 间牛牛直播间并将弹幕、送礼、在线样本写入 PostgreSQL 16（`db.mjs`）；注意 `collector.mjs#L209` 写入 `chats` 时对非空 `uid` 将 `nick`/`avatar` 置空，真实昵称与头像存储在 `users` 表；
- `/admin` 已有一套基于 `scrypt` 与 `HttpOnly` Cookie（`nn_admin_sid`）的 RBAC 体系（区分 `super_admin` 与分站 `editor`），以及 `hidden_uids` 硬屏蔽名单；
- `server.mjs` 采用内存 SWR 响应缓存（`apiCache`、`consumersBaseCache`），`cosmos.mjs` 采用首页内存缓存 `homeCacheStr`。

本设计落地「独立水友账号体系 + 防劫持 6 位弹幕反向认证 + 严格方案 C（选项 A 彻底无金额）全站权限收紧」，并同步修复审计发现的安全底座、缓存跨权与代码库一致性隐患。

## Goals / Non-Goals

**Goals:**
- 建立与 `/admin` 物理隔离的水友账号与会话体系（零手机号收集，零外部短信/邮件依赖，支持自助注销与改密防劫持）。
- 复用现有 `collector.mjs` 实时入库通道，联合 `users` 表实现 15 秒内可完成的 6 位口令反向认证绑定与防劫持自助找回密码。
- 在服务端严格执行「严格方案 C（选项 A 彻底无金额）+ 仅 `super_admin` 穿透 + 个人数据 Opt-In 默认私有」，确保非 `super_admin` 响应 JSON 中 0 渠道反推主播/公会流水或探查私密用户。
- 彻底拆分「原始聚合数据缓存」与「按 Viewer 内存投影」，消除方案 B/本人高亮/管理员视图的缓存跨权污染与 `apiInFlight` 竞态，并移除全量 POST 清首页缓存的雪崩隐患。
- 同步加固基础安全底座（可信反代 IP、异步 `scrypt` 抗 DoS、CSRF 同源校验、畸形 Cookie 容错、高光回放 HMAC 防爬虫）。

**Non-Goals:**
- 不接入虎牙官方 OpenAPI / OAuth，也不索取用户虎牙密码、Cookie 或手机号。
- 本阶段不开发二期「水友真爱粉趣味考试」题库表与前端游戏（留待二期直接复用 `member_users` 与认证徽章）。
- 不取消 `daily_room_stats` 每日汇总表和原始 30 天明细表（`super_admin` 内部复盘保持 100% 完整）。

## Decisions

### 1. 数据模型设计（`db.mjs` 新增 3 张表 + 增量列 + 索引）
在 `initPgSchema` 中幂等创建：
- `member_users`：
  - `id BIGSERIAL PRIMARY KEY`
  - `username TEXT NOT NULL`（保留原始大小写供展示；NFKC 规范化、去控制字符；正则 `^[\u4e00-\u9fa5a-zA-Z0-9_]{3,24}$`，按 `Array.from(u).length` 计长；禁止保留前缀如 `admin`/`system`/`神秘水友`）
  - `username_lower TEXT NOT NULL UNIQUE`（`username.toLowerCase()`，防大小写仿冒）
  - `display_name TEXT NOT NULL DEFAULT ''`
  - `password_hash TEXT NOT NULL`（`scrypt$<salt>$<hex>`，使用异步 `util.promisify(crypto.scrypt)`，密码限制 6–72 字符，并发哈希信号量上限 4）
  - `huya_uid TEXT`（允许 `NULL`，不设全表 `UNIQUE`，改为部分唯一索引保证已停用账号不永久锁死 UID）
  - `huya_nick TEXT NOT NULL DEFAULT ''`
  - `huya_avatar TEXT NOT NULL DEFAULT ''`
  - `bound_at BIGINT NOT NULL DEFAULT 0`
  - `leaderboard_visibility TEXT NOT NULL DEFAULT 'anonymous'`（枚举：`'anonymous'` | `'masked'` | `'public'`）
  - `profile_public INTEGER NOT NULL DEFAULT 0`（`0` 仅自己可见，`1` 允许他人查询与查看）
  - `disabled INTEGER NOT NULL DEFAULT 0`
  - `ip_hash TEXT NOT NULL DEFAULT ''`（SHA-1 截断哈希，用于 DB 持久化 24 小时单 IP 注册频控）
  - `created_at BIGINT NOT NULL`, `last_login_at BIGINT NOT NULL DEFAULT 0`, `updated_at BIGINT NOT NULL DEFAULT 0`
  - 索引：
    - `CREATE UNIQUE INDEX IF NOT EXISTS idx_member_users_huya_active ON member_users(huya_uid) WHERE huya_uid IS NOT NULL AND disabled = 0`
    - `CREATE INDEX IF NOT EXISTS idx_member_users_ip_created ON member_users(ip_hash, created_at DESC)`
- `member_sessions`：
  - `token TEXT PRIMARY KEY`（64 hex 随机串）
  - `member_id BIGINT NOT NULL REFERENCES member_users(id) ON DELETE CASCADE`
  - `expires_at BIGINT NOT NULL`（独立常量 `MEMBER_SESSION_TTL_MS = 30 * 24 * 3600 * 1000`，与管理员 14 天隔离）
  - `created_at BIGINT NOT NULL`
  - 索引：`idx_member_sessions_exp(expires_at)`、`idx_member_sessions_mid(member_id)`
- `member_huya_codes`（一次性 6 位弹幕验证码）：
  - `id BIGSERIAL PRIMARY KEY`
  - `member_id BIGINT NOT NULL REFERENCES member_users(id) ON DELETE CASCADE`
  - `purpose TEXT NOT NULL`（`'bind'` | `'reset_pw'`）
  - `code TEXT NOT NULL`（6 位随机数字 `100000–999999`，如 `839214`；完整口令为 `牛牛认证 839214` / `牛牛改密 491728`）
  - `target_huya_uid TEXT NOT NULL DEFAULT ''`（`reset_pw` 时锁定为该账号已绑定的 `huya_uid`）
  - `challenge_token_hash TEXT NOT NULL DEFAULT ''`（`reset_pw` 必填：32B 随机 `reset_token` 的 SHA-256 哈希，绑定发起方浏览器防公开弹幕劫持）
  - `expires_at BIGINT NOT NULL`（5 分钟有效）
  - `used_at BIGINT NOT NULL DEFAULT 0`
  - `created_at BIGINT NOT NULL`
  - 索引：
    - `CREATE UNIQUE INDEX IF NOT EXISTS idx_member_huya_codes_active ON member_huya_codes(purpose, code) WHERE used_at = 0`
    - `CREATE INDEX IF NOT EXISTS idx_member_huya_codes_member ON member_huya_codes(member_id, purpose, created_at DESC)`
- `wall_notes` / `memes` / `clips` / `gallery_items` 增量加列（幂等 `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`）：
  - `member_id BIGINT NOT NULL DEFAULT 0`
  - `member_verified INTEGER NOT NULL DEFAULT 0`（提交时若已绑虎牙则标为 `1`，留言墙同时由服务端写入 `member.huya_uid`，并彻底废弃游客手填 `huya_uid`）
- `meta` 策略键：
  - `privacy_revenue_policy`：默认 `'admin_only'`（严格方案 C）；`super_admin` 可在 `/admin` 切换为 `'bound_members'`（方案 B）。
- **过期数据清理**：在 `cosmos.mjs` 启动 15 分钟周期 `setInterval(...).unref()` 批量清理 `member_sessions WHERE expires_at < now` 与 24 小时前的过期/已用 `member_huya_codes`，避免在登录热路径上做同步删除。

### 2. 防劫持虎牙弹幕反向认证与全站口令过滤机制
- **口令规范**：6 位活跃唯一数字，绑定口令 `牛牛认证 <6位码>`，改密口令 `牛牛改密 <6位码>`。生成时如遇活跃码唯一索引冲突自动重试最多 5 次。
- **采集健康检查**：`bind/start` 与 `reset/start` 读取 `meta.collector_heartbeat`，若滞后 > 120s 则在响应中附带 `collector_degraded: true` 与友好提醒；推荐房间列表优先展示当前 `live_status = 'ON'` 的直播间，全员未开播时列出全部 10 间并提示黑屏房间亦可发送。
- **绑定核验（`POST /api/member/huya/bind/verify`）**：
  1. 严格整条弹幕匹配（禁止 `LIKE '%...%'` 防子串钓鱼诱导）：在 SQL 中匹配 `c.content ~ '^\s*牛牛认证\s*<6位码>[\s\p{P}]*$'`（兼容漏空格、多空格、尾部标点）。
  2. **必须 `LEFT JOIN users u ON u.uid = c.uid`**（因 `collector.mjs#L209` 在 `uid` 非空时把 `chats.nick`/`chats.avatar` 置空），取 `COALESCE(NULLIF(u.nick, ''), NULLIF(c.nick, ''), '虎牙水友')` 与 `COALESCE(NULLIF(u.avatar, ''), c.avatar, '')`。
  3. 强制条件：`c.uid ~ '^[1-9][0-9]{4,20}$' AND c.ts >= code.created_at - 2000 AND c.ts <= code.expires_at`，按 `ORDER BY c.ts ASC, c.id ASC LIMIT 1` 取最早发送者。
  4. 未匹配时返回 **HTTP 200** `{ ok: true, status: 'pending', expires_at }`（轮询不产生控制台红字）；过期返回 `200 { ok: false, status: 'expired' }`。
  5. 匹配成功后在 `db.withTx` 内原子执行 `UPDATE member_huya_codes SET used_at = $1 WHERE id = $2 AND used_at = 0 AND expires_at >= $1 RETURNING id`；若目标 `huya_uid` 触发 `idx_member_users_huya_active` 唯一冲突则回滚并返回 **HTTP 409** `{ error: '该虎牙账号已被其他水友绑定', code: 'HUYA_UID_TAKEN' }`。
- **自助找回密码（防公开弹幕劫持 ATO）**：
  1. `POST /api/member/password/reset/start` 接受 `{ identifier }`（支持用户名或已绑定的 `huya_uid`，解决忘记用户名死锁）：
     - 若存在 60 秒内未使用的同账号活跃改密码，直接拒绝刷新并返回冷却提示（防他人反复调用作废受害者验证码）；
     - 签发 32B 高熵随机 `reset_token`（写入 `HttpOnly; SameSite=Lax; Path=/api/member/password/reset; Max-Age=300` 临时 Cookie `nn_reset_tok` + 响应同时可校验），数据库仅存 `SHA-256(reset_token)`；
     - 对「账号不存在」或「未绑定虎牙」统一返回 HTTP 200 模糊提示 `{ ok: false, error: '若该账号存在且已绑定虎牙，将生成重置口令；如未绑定暂不支持自助找回' }`（或在不暴露绑定态前提下统一文案），防账号枚举。
  2. `POST /api/member/password/reset/confirm` 接受 `{ identifier, new_password }`：
     - **强制校验**请求携带的 `nn_reset_tok`（SHA-256 命中 `challenge_token_hash`），无此浏览器令牌即使旁观者在直播间看到 `牛牛改密 491728` 也无法劫持改密；
     - 校验 `chats` 中存在发送者 `c.uid === code.target_huya_uid` 且整条匹配 `^\s*牛牛改密\s*<6位码>[\s\p{P}]*$` 的弹幕；
     - 事务内原子核销验证码、异步生成新 `scrypt` 哈希更新 `member_users`、清空该账号全部 `member_sessions`、清除 `nn_reset_tok` Cookie，并在响应中回显 `username` 帮助忘记用户名的水友登录。
- **全站验证口令弹幕统一过滤**：共享 PostgreSQL 正则条件 `content !~ '^\s*牛牛(?:认证|改密)\s*\d{4,6}(?:[\s\W]|$)'`，统一应用于 `searchChats`、`buildRoomDetail`（`recent_chats` 与 `top_chatters`）、`buildUserDetail`（`chatCount`/`room_breakdown`/`chats`）、`buildHighlights`（尖峰计数、`keywords`、`sample`）、`buildHighlightReplay`、`buildDigest`（`topChatter`、`hotKeywords`）、`getLivePulse` 及 `rollup.mjs`（`top_keyword`）。

### 3. 完整 API 契约与基础安全底座
#### 3.1 新增与改造接口契约
| 路由 | 归属模块 | 鉴权 / 频控 | 核心入参 & 出参 / 状态码 |
| :--- | :--- | :--- | :--- |
| `GET /api/member/captcha` | `cosmos.mjs` | 公开；30/IP/min | 返回 `200 { captcha_id, question }`（内存 Map 5 分钟 TTL，上限 5000 条） |
| `POST /api/member/register` | `cosmos.mjs` | 公开；DB 限 5 次/IP/24h | `{ username, password, display_name?, captcha_id, captcha_answer, website? }`（蜜罐 `website` 非空回 400）；`200 { ok: true, member }` + 签发 `nn_member_sid` |
| `POST /api/member/login` | `cosmos.mjs` | 公开；15/IP/10min | `{ username, password }`；`200 { ok: true, member }` + 签发 `nn_member_sid`；账号被停用返回 403 |
| `POST /api/member/logout` | `cosmos.mjs` | 登录或游客 | 仅删除当前 `nn_member_sid` 并清 Cookie（绝不触碰 `nn_admin_sid`）；`200 { ok: true }` |
| `GET /api/member/me` | `cosmos.mjs` | 公开 | **恒返回 HTTP 200**：`{ logged_in, member, is_super_admin, is_admin, revenue_policy }`（避免游客控制台 401） |
| `POST /api/member/password` | `cosmos.mjs` | 已登录水友；10/账号/10min | `{ old_password, new_password }`；更新哈希并删除**其他** `member_sessions`（保留当前会话）；`200 { ok: true }` |
| `POST /api/member/delete` | `cosmos.mjs` | 已登录水友；5/IP/10min | `{ password }`；验密后级联删除 `member_users`、清 `nn_member_sid` 并刷新隐私缓存；`200 { ok: true }` |
| `POST /api/member/huya/bind/start` | `cosmos.mjs` | 已登录未绑水友；5/账号/10min | 已绑定返回 `409`；生成 6 位码返回 `200 { code_text, code, expires_at, rooms, collector_degraded }` |
| `POST /api/member/huya/bind/verify` | `cosmos.mjs` | 已登录水友；40/账号/2min | `200 { ok, status: 'pending'\|'bound'\|'expired', expires_at?, member? }` 或 `409 HUYA_UID_TAKEN` |
| `POST /api/member/huya/unbind` | `cosmos.mjs` | 已绑水友；5/账号/10min | `{ password }`；清空 `huya_uid/nick/avatar`、重置 `leaderboard_visibility='anonymous'` & `profile_public=0`，刷新隐私缓存 |
| `POST /api/member/password/reset/start` | `cosmos.mjs` | 公开；5/IP/10min + 60s 冷却 | `{ identifier }`；签发 `nn_reset_tok` HttpOnly Cookie，返回 `200 { ok, code_text?, expires_at?, rooms?, collector_degraded? }` |
| `POST /api/member/password/reset/confirm` | `cosmos.mjs` | 需 `nn_reset_tok`；10/IP/10min | `{ identifier, new_password }`；未命中弹幕回 `200 { ok: false, status: 'pending' }`；成功回 `200 { ok: true, status: 'reset', username }` |
| `POST /api/member/privacy` | `cosmos.mjs` | 已绑水友；30/账号/10min | `{ leaderboard_visibility, profile_public }`；未绑回 400；更新落库并立刻刷新 `memberPrivacyMap` 与 `homeCacheStr` |
| `GET /api/member/ledger` | **`server.mjs`**（`cosmos.mjs` 显式放行 `return false`） | 已绑水友 | 透传 `range/from/to/room/group/sort/chat_before_id/gift_before_id`；未登录 401，未绑 400；**0 条近 30 天记录时返回 200 空账本而非 404**，返回 `{ member, range, user_detail, consumer_detail }` |
| `GET/POST /api/admin/privacy/policy` | `cosmos.mjs` | **`super_admin` 专属** | GET 返回当前策略与统计；POST `{ policy: 'admin_only' \| 'bound_members' }` 写 `meta`、记 `audit_logs`、触发全站缓存失效 |
| `GET /api/admin/members` | `cosmos.mjs` | **`super_admin` 专属** | `?q=&bound=all\|yes\|no&page=1` 返回水友统计（注册总数、已绑总数）与分页列表 |
| `POST /api/admin/members/:id` | `cosmos.mjs` | **`super_admin` 专属** | `{ disabled?: boolean, force_unbind_huya?: boolean }`；停用时立即删除其全部 `member_sessions` 并刷新 `memberPrivacyMap`，记 `audit_logs` |
| `GET /api/group/gifters` | `server.mjs` | **`super_admin` 专属** | 非 `super_admin` 返回 403（总览页无流水模式隐藏老大哥榜 Tab，避免与欧非榜重复且彻底堵死漏网口） |
| `GET /api/admin/lottery/discover` | `server.mjs` | **`super_admin` 专属** | 原 `/api/lottery/discover` 迁移至此并修复缓存键遗漏 `range.to` 的 Bug；旧路径返回 403/404 |

#### 3.2 基础安全底座加固
- **可信客户端 IP（`getClientIp`）**：仅当 `req.socket.remoteAddress` 为回环或 Docker 内网段时信任反代头；优先读取 Caddy 覆写的单一头 `X-Real-IP`，否则取 `X-Forwarded-For` **最右端** IP（防客户端伪造最左端绕过限流/封禁）。`rateBuckets` 设置 50,000 键容量上限防 OOM。
- **异步密码哈希**：将 `cosmos.mjs` 的 `hashPassword`/`verifyPassword` 从 `crypto.scryptSync` 改为异步 `crypto.scrypt`，并加 4 并发信号量（超限返回 429）。
- **CSRF 与 Cookie 防护**：`parseCookies` 中对 `decodeURIComponent` 加 `try/catch` 防畸形 Cookie 引发 500；所有 `/api/member/*` 与 `/api/admin/*` 的 `POST` 接口校验 `Content-Type: application/json` 与同源 `Origin`/`Referer`；HTTPS 环境下登录与登出 Set-Cookie 均附带 `; Secure`。
- **导出与权限收紧**：`cosmos.mjs` 显式导出 `getAdminFromReq`、`getMemberFromReq`、`getRevenuePolicy`、`getMemberPrivacyMap`、`invalidatePrivacyState`；`/api/admin/privacy/hidden-uids*` 收紧为 `super_admin` 专属。

### 4. 统一隐私决策器、6 态真值表与无泄漏缓存架构
#### 4.1 角色层级与单飞缓存
在 `server.mjs` 中为每个请求构建 `viewerCtx = await resolveViewerContext(req)`：
- `isSuperAdmin`: `Boolean(admin && admin.role === 'super_admin')`（**严格区分 `editor`**：分站编辑不享有全站流水和隐私穿透权）。
- `member`: 有效 `nn_member_sid` 对应的未停用用户（含 `id`, `username`, `display_name`, `huya_uid`, `huya_nick`, `huya_avatar`, `leaderboard_visibility`, `profile_public`）。
- `canSeeRevenue`: `isSuperAdmin || (revenuePolicy === 'bound_members' && Boolean(member && member.huya_uid))`。
- `getRevenuePolicy()` 与 `getMemberPrivacyMap()` 均带内存 TTL（15s）+**单飞 Promise 去重**（防高并发击穿 20 连接 PG 池），任何策略切换、绑解绑、隐私更改、停用/注销均通过统一回调 `onPrivacyStateChange` 立即失效。

#### 4.2 6 态隐私真值表（`leaderboard_visibility` × `profile_public`）
对任意目标 `targetUid`（且非 `isSuperAdmin`、`isSelf = Boolean(member && member.huya_uid === targetUid)`）：
- **最高优先级 `hidden_uids`**：若 `hiddenUids.has(targetUid)`，在实时流、榜单列表、搜索中硬隐藏，单人详情统一返回 `403 PRIVACY_PROTECTED`（即使该 UID 开启公开仍受压制）。
- **榜单展示（`/api/consumers` `items[]` 与 `summary.luckiest`/`unluckiest`、房间 `top_gifters`/`top_chatters`）**：
  - `isSelf` → 完整信息、`is_self: true`、`clickable: true`、`verified: true`（在欧非榜上保留自身完整金额字段）；
  - 未绑或 `leaderboard_visibility === 'anonymous'` → `uid: null`, `uid_masked: null`, `nick: '神秘水友 #' + rank`（`rank = startIdx + idx + 1` 全局 1-based 名次；单人奖项如 `luckiest`/晚报用 `'神秘水友'`），`avatar: ''`, `anonymous: true`, `clickable: false`;
  - `leaderboard_visibility === 'masked'` → `nick: maskConsumerNick(...)`, `avatar: ''`, `verified: true`, `clickable: Boolean(pref.profile_public)`, `uid: pref.profile_public ? targetUid : null`, `uid_masked: null`;
  - `leaderboard_visibility === 'public'` → 完整 `nick` 与 `avatar`, `verified: true`, `clickable: Boolean(pref.profile_public)`, `uid: pref.profile_public ? targetUid : null`。
- **榜单搜索（`/api/consumers?q=`）**：非 `super_admin` 仅允许匹配 `isSelf` 或 `leaderboard_visibility === 'public'` 的用户（按 `nick` 匹配；仅当同时 `profile_public === true` 时允许按 `uid` 匹配），彻底封堵 `anonymous`/`masked` 搜索侧信道。
- **实时流（首页 `pulse`、房间最近弹幕/送礼、高光回放）**：
  - 若 `isSelf || (pref && pref.profile_public)` → 完整 `nick` + `clickable: true` + `verified: true`（首页全局公共 `pulse` 不区分 `isSelf`，仅按 `pref.profile_public` 决定）；
  - 否则 → 保留内容/礼物名，发言人 `nick: maskConsumerNick(...)`, `uid: null`, `avatar: ''`, `clickable: false`。
- **个人详情与检索（`/api/user/:uid`、`/api/consumer/:uid`、`/api/users`、`/api/chats/search`）**：
  - 单人详情**先鉴权后查库/查缓存**：仅当 `isSuperAdmin || isSelf || (pref && pref.profile_public && !isHidden)` 放行，否则**不论该 UID 是否存在**一律返回 `HTTP 403 { error: '该水友未开启个人档案公开展示', code: 'PRIVACY_PROTECTED' }`（放行时统一返回未脱敏完整昵称与头像）；
  - `/api/users` 与 `/api/chats/search`：非 `super_admin` 先构造 `allowedUids = [...publicProfileUids, ...(selfHuyaUid ? [selfHuyaUid] : [])]`，若为空直接 0 SQL 短路返回空数组 + `opt_in_only: true`（不返回 `has_history_matches`）；非空时将 `uid = ANY(?)` **下推到 PostgreSQL `WHERE`**，保证分页与命中率准确。

#### 4.3 原始对象缓存 + 内存按 Viewer 投影 + `cacheEpoch`
- **彻底废除“按 `:rev=0/:rev=1` 缓存已投影 JSON”的做法**：在方案 B 下管理员和已绑水友同属 `:rev=1`，共用缓存会把管理员无脱敏 PII 泄漏给普通水友！
- **新架构**：
  - `rawCache` 仅缓存与用户身份和流水策略无关的**原始聚合 JS 对象**（覆盖 `overview`、`room`、`pk`、`digest`，复用 `consumersBaseCache`）；
  - 每次请求命中对象缓存后，在内存中执行纯函数 `projectForViewer(raw, viewerCtx, privacyMap, hiddenUids)`（耗时 <0.5ms），实时完成流水剥离、他人匿名化与 `isSelf` 高亮，直接序列化发送（不再在 `/api/consumers` 外层套 `cachedJson`）；
  - 引入全局递增 `cacheEpoch`：发生策略/隐藏名单硬变更时递增 `cacheEpoch` 并清空缓存，在途 `inFlight` 请求完成时若 `epoch !== cacheEpoch` 则丢弃不写回；
  - 同步改造 `warmHotCaches()` 预热原始聚合对象；
  - 删除 `cosmos.mjs#L1676` 的无条件 `if (req.method === 'POST') invalidateHomeCache()`，仅在真正修改首页数据的写操作（投稿、审核、改主播资料、B站同步、水友改隐私/绑解绑）成功时调用 `invalidateHomeCache()`。

#### 4.4 高光回放 HMAC 防爬虫
- `buildHighlights` 为每条高光事件生成 `replay_token = HMAC-SHA256(secret, room_id + ':' + ts)`（服务进程启动若未配 env 密钥则用持久化在 `meta.replay_hmac_secret` 的 32B 随机串，重启不断链）。
- `GET /api/highlights/replay` 对非 `super_admin` 强制校验 `replay_token` 与 `(room, ts)` 匹配且 `window_sec <= 120`，彻底阻断攻击者用任意时间戳步进爬取 30 天全部私密弹幕。

### 5. 严格方案 C（选项 A 彻底无金额）逐接口剥离规范
当 `viewerCtx.canSeeRevenue === false` 时，服务端统一设置 `revenue_hidden: true` 并严格剥离以下**全部**金额字段：
- **`/api/overview`**：
  - 置 `null`：`totals.{revenue, gift_revenue, exp_revenue, revenue_source}`、`rooms[].{revenue, gift_revenue, exp_revenue, revenue_source}`、`prev.revenue`、`growth.revenue`；
  - **新增** `rooms[].share_pct`（按**弹幕占比** `room.chats / total_chats * 100` 计算，0 弹幕时按活跃人数占比）与 `boss_vs_staff` 热度占比；`rooms` 改为按 `chats DESC, active_users DESC` 排序。
- **`/api/room/:id`**：
  - 置 `null`：`stats.{revenue, gift_revenue, exp_revenue, revenue_source}`、`trend[].revenue`、`prev.revenue`、`growth.revenue`、`top_gifters[].{amount, spend}`、`recent_gifts[].amount`；
  - `top_gifters` 保留礼物次数 `count` 与匿名占位，前端无流水模式下以「送礼次数 / 活跃弹幕榜」展示。
- **`/api/pk`**：
  - 置 `null`：`a.stats.{revenue, gift_revenue, exp_revenue, revenue_source, revenue_per_hour}`、`b.stats.{revenue, gift_revenue, exp_revenue, revenue_source, revenue_per_hour}`、`trend[].{a_revenue, b_revenue}`。
- **`/api/digest`（兼容 `live` 与 `rollup` 双分支）**：
  - 置 `null`：`totals.{revenue, gift_revenue, revenue_source}`、`boss_vs_staff.{behind, boss, staff}.revenue`（重算 `share_pct` 与 `headline` 改按**弹幕量**）、`awards.top_revenue.{revenue, gift_revenue, revenue_source}`（改为展示今日热度王 + `share_pct`）、`awards.longest_live.{revenue, gift_revenue, revenue_source}`、`awards.top_single_gift.amount`、`awards.top_gifter.amount`、`ranking[].{revenue, gift_revenue, revenue_source}`（新增 `ranking[].share_pct` 并按弹幕降序）；
  - 接入 `hidden_uids` 并对 `top_chatter`/`top_single_gift`/`top_gifter` 做 Opt-In 匿名投影（匿名统一称 `'神秘水友'`）。
- **`/api/consumers`（选项 A 彻底无金额）**：
  - `revenue_hidden: true`；
  - `summary`：置 `null` `total_spend`、`total_output`、`total_pnl`、`ticket_spend`、`prize_output`；保留 `spender_count`、`overall_roi_pct`、匿名投影后的 `luckiest`/`unluckiest`（仅保留 `roi_pct` 与 `pnl_direction`，其 `spend`/`output`/`pnl` 置 `null`）；
  - 禁用单主播阵营筛选（非 `super_admin` 传 `boss_behind`/`boss_niuniu` 时归一为 `all`）；
  - 列表项 `items[]`：
    - 非本人行：置 `null` `spend`、`output`、`pnl`、`ticket_spend`、`prize_output`，移除 `rooms[].spend` 与 `rooms[].output`（仅保留 `rooms[].{room_id, nick}` 常去主播标签），保留 `roi_pct`、`pnl_direction`（`'profit'|'loss'|'even'`）、`count`、`room_count`；非 `super_admin` 默认排序自动切为 `roi_desc`（支持 `roi_desc` / `roi_asc` / `count`）；
    - **本人行（`is_self === true`）**：保留本人完整 `spend`、`output`、`pnl`、`roi_pct` 并高亮可点击直达 `/data#/me`。
- **`/api/cosmos/home`**：
  - `boss_duel.{behind,boss,staff}.pct` 与 `stars[].share_pct` 统一改按**今日弹幕热度占比**计算（与选项 A 彻底一致，杜绝结合历史/其他途径反推流水）；`pulse.chats`/`gifts` 剔除验证弹幕与 `hidden_uids`，未公开用户脱敏昵称；`wall_notes` 不再返回 `huya_uid`，新增返回 `member_verified`。
- **`/api/attendance`**：不含任何流水与水友 PII，保持原结构与原缓存不变。

### 6. 前端交互与部署缓存细节
- **统一水友账号弹窗**（集成至 `/` 顶栏与 `/data` 顶栏）：
  - 未登录显示「水友登录 / 注册」；弹窗支持「登录 / 注册（含算术题 + 蜜罐 + 不收手机号提示）/ 虎牙弹幕找回密码（支持用户名或虎牙 UID）」三 Tab。
  - 已登录显示下拉菜单：「我的数据账本（`/data#/me`）」「绑定虎牙与隐私设置」「修改密码」「账号注销」「退出登录」。
  - 任何登录/登出/绑定/解绑/改隐私操作成功后，立刻清空 `app.js` 客户端 `dataCache` 与各视图状态键并重刷当前路由。
- **`/data` 适配（`app.js` / `app.css` / `index.html`）**：
  - 检测到 `is_super_admin: true` 时，在 `/data` 顶部渲染清晰提示条「总站长内部视角（含完整流水与未脱敏数据；验收游客视角请使用无痕窗口）」，避免双 Cookie 共存时误判。
  - 适配选项 A 无金额渲染：隐藏所有 ¥ 指标卡/列/排序项；总览隐藏老大哥榜 Tab；PK 默认指标改 `'chats'` 且隐藏流水曲线/效率行；晚报 PNG 导图 `exportDigestPng()` 7 处 ¥ 全部适配无流水文案；欧非榜按 `clickable` 渲染防 `#/gifter/null` 死链，全站 `view-user` 按钮按 `clickable` 隐藏。
  - 个人详情弹窗（`loadUserModal`）与 `#/gifter/<uid>`（`loadConsumerDetail`）优雅处理 `403 PRIVACY_PROTECTED`，展示友好中文引导卡片与一键登录/绑定按钮。
  - 更新 `public/index.html` 顶部隐私合规横幅文案，并修正 `app.js` 中 `engine === 'fts5'` 为 `pg_trgm`。
  - `public/cosmos.html#L17` 路由重定向正则补齐 `me`（使 `/#/me` 正确跳转 `/data#/me`）。
- **个人中心与「我的数据账本」（`/data#/me`）**：
  - 未绑虎牙：一键生成 6 位码 + 采集状态提示 + 推荐开播房间按钮 + 自动轮询（60 秒，每次 200 `pending` 无报错）+ 手动点击验证。
  - 已绑虎牙：顶部「当前隐私状态实时预览卡」+ 两个独立隐私开关 + 「解绑虎牙」+「注销账号」；下方渲染本人完整 30 天跨房弹幕、送礼与欧非 ¥ 账本（0 记录时展示友好空态）。
- **8 座主播独立站与社区投稿**：
  - `server.mjs#L2971` 为 8 座独立站 HTML 新增 `__V_STAR_MOD_JS__` 占位符注入（替代硬编码 `?v=20261219e` 的 1 年 immutable 缓存陷阱），并同步更新兜底分站 `public/assets/star.js`。
  - 移除留言墙表单中的手填虎牙 UID 输入框；4 类投稿接口（`wall_notes`/`memes`/`clips`/`gallery_items`）自动写入 `member_id` 与 `member_verified`，带 `member_verified = 1` 的留言使用认证虎牙昵称展示「已认证」微标（防冒充他人）。
- **`/admin` 后台增强（`super_admin` 专属）**：
  - 新增「全站流水隐私策略」卡片（方案 C 默认 `admin_only` ↔ 方案 B `bound_members`，明确标注切换方案 B 不放宽个人 Opt-In 隐私）；
  - 新增「水友账号巡检」列表（注册/绑定总数、搜索筛选、停用/启用、强制解绑虎牙，全部记审计日志）。

## Risks / Trade-offs

- **[Risk] 全员未开播或虎牙黑屏房限制低等级账号发弹幕** → **Mitigation**: 优先高亮正在开播房间，列出全部 10 间牛牛房，透传 `collector_degraded` 状态；极端情况下总站长可在 `/admin` 执行兜底解绑或停用管理。
- **[Risk] 方案 C（选项 A）下公共欧非榜不再显示具体 ¥ 投入/盈亏金额** → **Mitigation**: 保留欧非核心趣味指标 `roi_pct`（回报率 %）、盈亏方向标签与欧皇/非酋排名，并把个人完整 ¥ 账本作为水友登录绑定的核心价值点，既兼顾趣味又将合规与节奏风险压到零。
- **[Risk] `rawCache` 内存投影每次请求序列化 JSON** → **Mitigation**: 单次响应体仅几 KB–几十 KB，V8 内存投影 + `JSON.stringify` < 0.5ms，远低于 SQL 耗时，且彻底消除了任何跨权限缓存泄露的可能。

## Migration Plan

1. **向后兼容零停机迁移**：`initPgSchema` 使用 `CREATE TABLE IF NOT EXISTS`、`ALTER TABLE ... ADD COLUMN IF NOT EXISTS` 与 `CREATE [UNIQUE] INDEX IF NOT EXISTS`，不破坏任何现有采集与 CMS 数据。
2. **默认策略安全落地**：首次启动自动写入 `meta.privacy_revenue_policy = 'admin_only'` 与 `meta.replay_hmac_secret`；现有 `hidden_uids` 无缝作为最高优先级硬屏蔽名单生效。
3. **四身份端到端验收与应急回退**：
   - 上线后分别以「未登录游客」「普通登录水友」「已绑虎牙本人（私密态 & 公开态）」「总站长（`super_admin`）」及「分站编辑（`editor`）」验收全部接口与页面，对非超管 JSON 做零 ¥ 字段递归校验；
   - 如未来需要向已绑虎牙水友开放流水，总站长在 `/admin` 一键切换至方案 B 即可生效，无需改代码或重启容器。
