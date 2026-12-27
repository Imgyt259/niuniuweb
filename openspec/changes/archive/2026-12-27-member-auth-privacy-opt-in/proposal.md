# Proposal

## Why

当前牛牛宇宙数据中心（`/data`）仍对外公开展示各主播的实时流水金额，并允许任意未登录游客按昵称或 UID 检索他人 30 天内的历史弹幕与消费档案。为了把《个人信息保护法》合规风险、平台协议摩擦及主播流水节奏风险压到最低，同时为二期「水友真爱粉趣味考试」等社区互动沉淀身份底座，需要建立一套「默认隐私保护（Opt-In）」的水友账号体系、虎牙弹幕反向认证机制与严格方案 C（零公开 ¥ 金额）全站权限收紧策略。

## What Changes

- **新增独立水友账号体系（不收集手机号）**：提供用户名 + 密码注册/登录/登出/改密/注销账号（`POST /api/member/delete`），数据表（`member_users`、`member_sessions`）与会话 Cookie（`nn_member_sid`）与 `/admin` 管理员体系彻底物理隔离；采用异步 `scrypt` 密码哈希、本地算术人机校验（`GET /api/member/captcha`）与可信代理 IP 频控防刷。
- **新增防劫持的虎牙账号「直播间 6 位一次性弹幕口令」反向绑定**：水友在站内生成 5 分钟有效、全局活跃唯一的 6 位口令（如 `牛牛认证 839214`），前往牛牛任意直播间整条发送后由现有 `collector.mjs` 自动采集并联合 `users` 表核验，1 对 1 唯一绑定本人虎牙 `uid`、昵称与头像（所有公开弹幕流、热词与高光均过滤验证口令）；支持验密解绑（自动回收公开授权）、支持「用户名或已绑虎牙 UID + `reset_token` 防劫持令牌 + 6 位改密弹幕」自助找回密码。
- **新增个人中心与「我的数据账本（`/data#/me`）」**：绑定虎牙后，用户本人随时可查看自己 30 天内的完整弹幕、跨房送礼与欧非 ¥ 战绩（无近 30 天记录时返回友好空态而非 404），并通过独立隐私开关自主管理：① 榜单展示模式（默认 `anonymous` 匿名占位 / `masked` 脱敏展示 / `public` 完整展示）；② 个人档案与弹幕公开开关（默认关闭，仅自己可见）。
- **BREAKING · 实施严格方案 C 全站权限收紧（选项 A 彻底无金额 + 个人数据 Opt-In）**：
  - 首页星环、8 座主播独立站、B站切片库、画廊与应援墙继续对游客完全开放（无流水金额，占比条按弹幕/活跃热度计算）；废弃游客自填 `wall_notes.huya_uid` 入口并停止对外下发明文 `huya_uid`，游客仍可免登录留言与投稿，已绑虎牙水友登录后自动附带不可冒充的「已认证虎牙」徽章。
  - `/data` 宏观数据（总览、房间详情、对决、每日晚报与 PNG 导图）继续对游客开放，但**后端对非总站长（含游客、普通水友及分站 `editor`）彻底剥离所有主播/公会及单笔 ¥ 金额字段**（涵盖 `prev.revenue`、`growth.revenue`、`trend[].revenue`、`revenue_per_hour`、`boss_vs_staff.*.revenue` 等全部二级字段），全站相对占比 `share_pct` 改按弹幕热度计算，杜绝数学反推；仅 `super_admin` 登录态可见完整内部流水，且后台保留总站长可切换的「流水策略开关」（默认 `admin_only` 方案 C，可按需切回 `bound_members` 方案 B，且切回方案 B 不放宽个人 Opt-In 隐私限制）。
  - 欧非榜（`/api/consumers` / `#/gifters`）采用**选项 A 彻底无金额模式**：非总站长视角隐藏全站/分房/他人所有 `¥` 金额，仅保留匿名排名（`神秘水友 #N`）、盲盒回报率（`roi_pct`）、盈亏方向标签与常去主播名（不暴露分房金额）；已绑本人行在榜上高亮可见本人金额，完整账本在 `/data#/me` 查看。将遗漏高危接口 `/api/group/gifters` 与内部嗅探接口 `/api/lottery/discover` 收归 `super_admin` 专属。
  - 所有个人级查询（`/api/users`、`/api/user/:uid`、`/api/chats/search`、`/api/consumer/:uid`）默认私有且先鉴权后查库（未公开/隐藏/不存在均统一返回 HTTP 403 `PRIVACY_PROTECTED`），SQL 层直接下推白名单避免分页滤空；高光回放 `/api/highlights/replay` 增加 HMAC 签名 `replay_token` 防止遍历全库拉取私密弹幕。
  - 实时弹幕流（首页 `pulse`、房间最近弹幕/送礼、高光回放）对未公开用户保留内容并脱敏发言人昵称（无 `uid`/不可点击），对 `hidden_uids` 维持最高优先级硬屏蔽。

## Capabilities

### New Capabilities
- `member-auth-huya-binding`: 独立水友账号注册/登录/改密/注销与异步 `scrypt` 会话管理、基于 6 位活跃唯一弹幕口令与防劫持 `reset_token` 的虎牙反向认证绑定/解绑/找回密码，以及个人中心隐私开关与「我的数据账本」。
- `data-privacy-opt-in`: 严格方案 C（选项 A 彻底无金额）全站隐私与权限收紧机制、仅 `super_admin` 穿透的最小权限模型、原始聚合缓存 + 按 Viewer 实时内存投影架构、高光回放令牌校验及可信 IP 频控防线。

### Modified Capabilities
- `consumer-spending`: 欧非榜对非 `super_admin` 实行选项 A 彻底无金额展示（隐藏大盘与他人的 ¥ 投入/产出/盈亏及单房金额，仅保留匿名 `神秘水友 #N` + `roi_pct` + 盈亏方向；本人行高亮可见自身完整数据）；`/api/consumer/<uid>` 仅对本人、开启 `profile_public` 的成员或 `super_admin` 开放（其余统一 HTTP 403）。
- `audience-radar`: `/api/user/<uid>`、`/api/users` 与 `/api/chats/search` 严格执行 Opt-In 白名单 SQL 下推与先鉴权后查库（未公开或 `hidden_uids` 统一返回 HTTP 403），杜绝侧信道探测与未公开弹幕泄露。
- `daily-digest`: 非 `super_admin` 视角下每日晚报及 PNG 导图彻底剥离全部 ¥ 流水与单笔金额，热度占比与头条文案改按弹幕维度计算，单人奖项对未公开水友匿名化并接入 `hidden_uids` 屏蔽。
- `danmaku-highlights`: 高光回放需校验由高光列表签发的 HMAC `replay_token` 以防任意时间戳遍历爬取，过滤验证口令弹幕与 `hidden_uids`，并对未公开作者脱敏且禁用点击。

## Impact

- **数据库（`db.mjs`）**：新增 `member_users`（含 `username_lower` 唯一索引与非停用 `huya_uid` 部分唯一索引）、`member_sessions`、`member_huya_codes` 三张 PostgreSQL 表及索引；`wall_notes`/`memes`/`clips`/`gallery_items` 增量补齐 `member_id`/`member_verified` 列；`meta` 表初始化 `privacy_revenue_policy = 'admin_only'`。
- **后端（`cosmos.mjs`、`server.mjs`、`spending.mjs`、`rollup.mjs`）**：新增 `/api/member/*` 与 `/api/admin/privacy/policy`、`/api/admin/members*` 接口；加固 `getClientIp`、异步 `scrypt`、CSRF 与 Cookie 解析；将 `server.mjs` 缓存改造为「原始对象缓存 + 内存按 Viewer 投影 + `cacheEpoch`」；移除 `cosmos.mjs` 无差别 POST 清缓存；在 `rollup.mjs` 与全站查询统一过滤验证口令弹幕；将 `/api/group/gifters`、`/api/lottery/discover` 与 `/api/admin/privacy/hidden-uids*` 收紧至 `super_admin`。
- **前端（`public/cosmos.html`、`public/assets/cosmos.js`、`public/index.html`、`public/assets/app.js`、`public/assets/app.css`、`public/assets/star-modules.js`、`public/assets/star.js`、`public/assets/admin.js`、`stars/*/index.html`）**：顶栏新增水友登录/注册/找回密码弹窗与个人菜单；`/data` 全面适配选项 A 无金额模式（含晚报 Canvas PNG 导图、PK 默认弹幕指标、匿名欧非榜、403 隐私提示卡、管理员视角提示横幅）并新增 `/data#/me`；升级 8 座独立站 `star-modules.js` 缓存占位符与兜底 `star.js`；`/admin` 新增总站长策略开关与水友巡检/停用/强制解绑面板。
- **后续阶段衔接**：本变更完整交付后，二期「水友真爱粉趣味考试」可直接复用 `member_users`、`huya_uid` 认证徽章与会话态，无需改动鉴权底座。
