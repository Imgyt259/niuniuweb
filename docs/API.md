# 公共接口与接入约定

这是贡献者优先查阅的接口索引，列出主要复用点。实际路由看 [server.mjs](../server.mjs) 与 [cosmos.mjs](../cosmos.mjs) 的 `handleRequest`，独立业务细节见链接。新增、变更或废弃任何接口时，**同一 PR 更新本页**，至少保留方法、完整路径、权限、状态和详细契约链接。仅在 PR 评论或源码中写说明不够。

## 先查身份和权限

| 操作 | 入口 | 接入限制 |
| --- | --- | --- |
| 获取当前身份 | `GET /api/member/me` | 检查 `logged_in`、`member`（含派生 `resident_no` 与 `home_star_slug`、`cosmetics`）、`is_admin` 和 `is_super_admin`。游客可返回 200 且 `member` 为空，不能用 HTTP 200 判断已登录；不额外查询考试记录表 |
| 居民身份证档案 | `GET/POST /api/member/resident-profile` | 专用居民身份聚合与主星偏好读写（`private, no-store`）。不开放公开 `/u/:id` 页面，详见[居民身份证与考试纪念勋章](#居民身份证与考试纪念勋章) |
| 注册、登录、退出 | `POST /api/member/register`、`POST /api/member/login`、`POST /api/member/logout` | 优先调用 [member-ui.js](../public/assets/member-ui.js)，沿用站点会话、验证码和密码重置 |
| 绑定与隐私 | `POST /api/member/huya/bind/start`、`POST /api/member/huya/bind/verify`、`POST /api/member/huya/unbind`、`POST /api/member/privacy` | 使用主站绑定流程，沿用隐私选项及隐藏名单，不自行收集身份凭证 |
| 管理员 | `POST /api/admin/login`、`GET /api/admin/me`、`POST /api/admin/logout` | 仅后台使用，服务端检查管理员及授权站点。会员登录不能代替管理权限 |

**主站和分站接入同一个登录状态。** 先看 [主站初始化](../public/assets/cosmos.js) 和 [主站脚本加载](../public/cosmos.html)。页面已有组件就直接复用，不重复初始化。新页面使用同源脚本 `/assets/member-ui.js`，按页面支持的版本机制更新引用。登录态下拉菜单统一展示居民编号（`resident_no`）、主星偏好、已装备装扮以及 `/data#/me`、`/wallet`、`/exam`（管理员账号附带 `/admin` 与总站长 `/coin-admin`）快捷入口；若页面包含 `#siteNoticeBar[data-auto-notice="1"]`，组件会自动拉取 `/api/cosmos/site-notice` 渲染通栏公告并在同路径时隐藏自链。有独立挂载点时可按以下方式接入。

```js
// 在 DOM 和公共组件就绪后运行，页面中已有 #memberNavSlot。
window.NNMemberUI.init({ mount: '#memberNavSlot' })
window.addEventListener('nn-member-change', event => {
  const { logged_in, member } = event.detail
  // 撤销旧账号的请求和私有视图，按当前状态重新渲染。
})
// 仅在用户主动点击登录时调用 window.NNMemberUI.openModal('login')
```

读取状态用 `getState()`，需要重新向服务端确认时用 `refresh()`。同源请求沿用浏览器会话。不把 Cookie、密码或令牌复制到 localStorage。切换账号、退出、401 时清掉私人视图与缓存；403 显示无权限。后端分别使用 `getMemberFromReq`、`getAdminFromReq`，管理站点时校验 `canManageStar` 和目标记录真实归属。禁止用客户端的 `member_id`、`role`、`member_verified` 或 `huya_uid` 做授权。

## 公开展示与投稿

| 方法与路径 | 用途和主要字段 |
| --- | --- |
| `GET /api/live-wall/rooms`、`GET /api/live-wall/stream/<roomId>` | 同屏直播控制面（零视频流量中转）。`rooms` 返回 NNCM 白名单房间与开播状态（10s 缓存、每 IP 120 次/分）；`stream/<roomId>` 严格校验数字房间号（`400`）、白名单（`404`）与房间策略（`disabled` 返回 `403`），按房间做 30s 内存缓存与 single-flight 合并（`?refresh=1` 5s 冷却），单 IP 每分钟 60 次（刷新 20 次），返回虎牙 `AL`/`TX`/`HS` 签名直链与 `presenter_uid` 等弹幕参数。详见[同屏直播说明](live-wall.md) |
| `GET /api/highlights?range=today&sort=time&limit=30` | 首页「今日高光」按需复用数据中心查询。仅展示前 8 条的房间名、时间和每个统计时段的弹幕峰值。首页不轮询此接口，成功结果在当前页面复用 30 秒。 |
| `GET /api/cosmos/home` | 主站首页聚合（含 `site_notice` 全站顶部公告字段），分站不应为一个数值反复拉取全量首页。全站聚合切片与留言自动过滤花生米站内部前缀投稿（`[意见反馈]`、`[档案手账]`、`[档案手账投稿]`、`[亲唱]`、`[语音]`），单站 `/api/cosmos/star/huashengmi` 与 `/admin` 保留。匿名 GET 支持预压缩 `br`/`gzip`、`ETag`/`If-None-Match`（`304`）、`Vary: Accept-Encoding` 及边缘 `tmpfs` 快照直出 |
| `GET /api/cosmos/clips` | 全站切片广场分页检索（`star`、`q`、`sort`、`page`、`limit`），同样过滤花生米站 `[亲唱]` / `[语音]` 内部前缀投稿 |
| `POST /api/cosmos/visit` | 异步记录匿名访客站点 UV/PV 轻量信标接口（供边缘缓存命中时上报访问量）。校验同源来源（跨站 `403`）、每 IP 每分钟 30 次限流（`429`），成功直接返回 `204 No Content`，不阻塞响应 |
| `GET /api/cosmos/site-notice` | 全站顶部公告栏公开读取（`{ notice }`，关闭或正文为空时返回 `null`；不含 `updated_by` 等后台字段，缓存 15s；支持预压缩 `ETag`/`304` 与边缘快照；供 `/data` 与通过 `member-ui.js` 自动挂载的 `/live-wall`、`/wallet`、`/exam` 与首页同步展示，共用关闭版本键 `nncm_site_notice_dismissed_v1`） |
| `GET /api/cosmos/star/<slug>` | 目标站档案与内容，如 `star`、`notes`、`clips` 和 `memes`。按返回的可用字段渲染；匿名 GET 支持预压缩 `ETag`/`304` 与边缘快照 |
| `POST /api/cosmos/submit/wall` | `star_slug`、`nick`、`content`。绑定账号昵称由服务端决定，留言长度 2–240 字符 |
| `POST /api/cosmos/submit/meme` | `star_slug`、`term`、`meaning`，可附 `category`、`example`、`author_nick` |
| `POST /api/cosmos/submit/clip` | `star_slug`、`title`、`url`，可附时长、标签、作者与封面。同主播重复 BV/链接返回 `409`（不扣限流）；B 站 BV 链接未传封面时自动尝试补全封面与时长 |
| `POST /api/cosmos/submit/gallery` | `star_slug`、`title`、`image_data` 或合规的 `image_url`，`kind` 可选 `wallpaper`、`sticker`、`fanart` |
| `POST /api/cosmos/wall/<id>/like`、`POST /api/cosmos/gallery/<id>/{like,download}` | 给留言/图库点赞或记录下载计数。全部写接口均校验同源来源（跨站 `403`）、IP 封禁（`403`）、限流（`429`）与已通过状态（`404`），响应均为 `Cache-Control: private, no-store`；普通留言点赞登录会员在事务内按 `star_votes`（`wall:<id>` / `m:<member_id>`）去重返回 `{ ok, likes, liked: true, already }`，游客沿用累加计数 |
| `GET`/`POST /api/cosmos/family-stamp` | 全家福纪念册每日打卡。`GET` 返回 `{ ok, date, stamped, bound }`（无会员与访客 Cookie 时直接返回未打卡，不查库、不种 Cookie）；`POST` 传 `{}` / `{ stamped: true }` 打卡、`{ stamped: false }` 取消打卡，并校验同源（跨站 `403`）、IP 封禁（`403`）、JSON 对象及布尔类型（`400`）与 `<= 1024B` 体积上限（`413`）；非 `GET`/`POST` 返回 `405`（`Allow: GET, POST`）。限流按 IP（读 120 次/分、写 60 次/分）与登录会员（写 60 次/分）分级返回 `429`。写入 `star_checkins` 的 `star_slug='family'` 维度：登录为 `m:<member_id>`（跨设备保留），未登录为 `v:<cookie>`。全部响应一律 `Cache-Control: private, no-store`；账号状态不进 `/api/cosmos/home` 公共快照。见[变更记录](changes/2026-12-25-family-stamp-checkin.md) |
| `GET /api/admin/content`、`POST /api/admin/content/batch` | 后台全站统一检索分页（单页上限 50、页码上限 200）与批量操作（单批上限 100）。分站管理员自动限定在授权站点；物理删除与封 IP 仅总站长可用 |
| `GET /api/admin/pending`、`POST /api/admin/moderate` | 管理员巡检及单条处理，按 `type`、`id`、`action` 识别操作；`delete` 与 `ban_ip_24h` 仅总站长可执行（分站管理员返回 `403`）。详见[后台与定点采集说明](ADMIN-GUIDE.md) |
| `GET/POST /api/admin/bili/ups*`、`POST /api/admin/bili/sync`、`POST /api/admin/bili/blocked/remove` | 总站长专属：B 站定点 UP 主白名单解析、增删改查、手动同步与解除 BV 屏蔽（全站关键词搜索已彻底停用） |

**留言示例**　用本地完整服务发送同源 JSON，`Content-Type` 为 `application/json`。公开留言允许游客提供昵称。不要额外传入身份或审核字段。

```json
{"star_slug":"liaoliao","nick":"测试访客","content":"本地验收留言"}
```

- 通用四类投稿（`/api/cosmos/submit/{wall,meme,clip,gallery}`）与分站互动写接口（如 `/api/cosmos/star/kevin/{checkin,clip-like,vote}`）均校验同源来源（跨站 `403`）；经服务端限流、封禁及内容校验后，通用投稿当前成功返回 201，包含 `ok`、`id`、`status`、`member_verified` 和 `message`。当前成功状态为 `approved`，属于先发后审。表单以实际响应为准，失败保留输入，勿自动重复 POST。
- 缺字段、内容不合规等可能返回 400，重复切片返回 409（不扣额度），限流返回 429（带 `retry_after_sec` 与 `Retry-After` 头）。留言与梗共享每 IP 每 10 分钟 8 次额度；切片投稿使用独立分级额度（游客按 IP 6 次/10 分钟、普通登录会员按账号 20 次/10 分钟、已绑定虎牙认证会员按账号 40 次/10 分钟）；图片使用每 10 分钟 6 次的独立额度。避免为了显示进度而重复提交。
- 审核类型为 `wall`、`meme`、`clip`、`gallery`。分站管理员可对授权站点执行 `approve`、`reject`、`takedown`、`pin`、`feature` 与批量下架/恢复；物理彻底删除（`delete`）和全站 24h 封禁 IP（`ban_ip_24h`）仅限总站长（`super_admin`），所有管理写接口（含 `POST` 与 `DELETE`）均校验同源来源。验收时检查当前站、首页、旧标签页和缓存，撤下内容不应因刷新而重新出现。公开资源 URL 不能当作私密存储。
- 新投稿类型必须说明身份、输入上限、反滥用、图片处理、审核入口、审计、撤回和缓存失效。了了小课堂的 `GET/POST /api/liaoliao/guides` 有[独立草稿与审批逻辑](../liaoliao-guides.mjs)，不能套用通用投稿的发布状态。

### 公开装扮投影

`GET /api/cosmos/home` 的 `pulse.chats`、`pulse.gifts` 可附加白名单 `cosmetics`（已佩戴类别/商品 ID）和同源头像代理 `avatar`；不新增 UID。 `GET /api/member/coin-leaderboard` 可附加 `cosmetics`（匿名或遮罩为空）。仅当前虎牙绑定且主动公开个人档案及榜单、未被隐藏的账号向他人展示；复用现有缓存、限流、接口及表。


## 已有专用能力

| 模块 | 接口和约束 |
| --- | --- |
| 钱包、商城、认证考试 | `GET /api/member/wallet`、`GET /api/member/shop`、`POST /api/member/exam/start`、`POST /api/member/exam/submit`、`POST /api/member/exam/report`、`GET/POST /api/admin/exam/reports*` 等见[牛币与考试](COIN-OPERATIONS.md)。前四级抽题支持按题库可选 `difficulty`（`1..4`）渐进配比；复盘纠错仅允许登录会员对本人已完成试卷内的题目提交（每账号 10 次/时、同题未关闭去重 `409`），纠错列表与处理接口仅限 `super_admin` 总站长（`private, no-store`）。奖励、余额、流水在服务端核验 |
| 鲤鱼炫鱼塘天气 | `GET/POST /api/member/liyuxuan-weather-consent`，见[鱼塘天气授权](#鲤鱼炫鱼塘天气授权) |
| 乔乔宠物与投票 | `GET/POST /api/member/qiaoqiao-pet`、`GET/POST /api/member/qiaoqiao-week`，见[宠物说明](../stars/qiaoqiao/README.md)和[周选](qiaoqiao-week.md) |
| 小唯会员云存档 | `GET/POST /api/member/xiaowei-save`，见[小唯会员云存档](#小唯会员云存档) |
| 乔乔每日一考 | `GET /api/member/quiz-question`、`POST /api/member/quiz-question/answer`、`GET /api/member/quiz-leaderboard`，详见下节。不要混用已废弃的 `/api/member/daily-quiz/*` |
| 乔乔 ihu考试 | `POST /api/member/quiz-test/start`、`POST /api/member/quiz-test/answer`、`POST /api/member/quiz-test/end`、`GET /api/member/quiz-test/leaderboard`，仅登录会员可答、服务端私有题库出题与判题，详见下节 |
| 了了小课堂 | `GET/POST /api/liaoliao/guides`，见 [liaoliao-guides.mjs](../liaoliao-guides.mjs)。支持草稿、送审与审核发布流 |
| 凯文互动与贡献榜 | `GET /api/cosmos/star/kevin` 返回 `interactions`、`contributors`（`boards` 与登录本人 `me`）及登录态 `notes[].liked`；写接口为 `POST /api/cosmos/star/kevin/{checkin,clip-like,vote}` 与 `POST /api/cosmos/wall/<id>/like`，见[凯文站水友贡献与留言去重](#凯文站水友贡献与留言去重) |
| 鲤鱼炫每日一曲 | `GET /api/cosmos/star/liyuxuan/songs` 与管理员接口 `/api/admin/star/liyuxuan/songs` |
| 数据中心 | `GET /api/health`、`GET /api/overview`、`GET /api/room/<id>`、`GET /api/room-avatar/<id>`、`GET /api/user/<uid>`、`GET /api/consumer/<uid>`、`GET /api/digest`、`GET /api/consumers`。房间基础元数据（`roomBase`）额外附带向后兼容字段 `slug`、`is_core`、`star_url`（非核心房为 `/star/<slug>`，核心房为空串）、`huya_url` 与 `accent_color`，供数据中心各详情页与分站/同屏直播互链。路径参数含非法百分号编码时返回 `400`；所有 JSON 响应附带精确 UTF-8 `Content-Length`，`HEAD` 请求仅返响应头不返响应体。匿名公共读接口（`/api/overview?range=today`、`/api/digest`、`/api/consumers?range=7d`、`/api/health`）支持预压缩 `br`/`gzip`、`ETag`/`304` 与 `Vary: Accept-Encoding`。`/api/digest` 新增支持已封口日永久快照 `source: 'snapshot'`（来自 `daily_digest_snapshots`，动态刷新 `available_range` 与实时隐私投影）、当日最多 3 条审核通过精选切片 `clips`（按 `COALESCE(NULLIF(pub_ts, 0), created_at)` 归日，仅暴露安全公开字段；投稿/审核/下架/删除/批量操作/B 站同步时立即失效 `pub_digest:`、`digest:` 与边缘快照并经 `NOTIFY nncm_invalidate` `scope=digest` 跨槽广播），以及高光弹幕回放有效期守卫 `highlights[].replay_available`（超过 `retention_days` 时置 `false` 且省略 `replay_token`）。运行开关支持 `NNCM_EDGE_CACHE_DIR`、`NNCM_PRECOMPRESS`、`NNCM_SESSION_CACHE_MS`（生产默认 5000ms，非生产默认 0，登出/禁用/改密/隐私变更实时清理并经 PG `NOTIFY nncm_invalidate` 跨槽广播）、`NNCM_MEDIA_MODE`（`inproc`/`worker`）与 `NNCM_BILI_SYNC_IN_API`。遵守现有时间范围、查询预算、匿名和屏蔽规则，见 [server.mjs](../server.mjs) |
| 内部运维指标 | `GET /api/internal/metrics`：仅允许宿主机本机环回（`127.0.0.1` / `::1` 且无 `x-forwarded-for`）读取，外部与 Caddy 反代一律返回 `404`/`403`；返回事件循环延迟、边缘缓存统计、会话缓存规模、PG 连接池与进程内存快照，不含任何用户敏感信息 |
| 全站顶部公告（管理） | `GET/POST /api/admin/site-notice`（仅 `super_admin` 总站长，同源校验 + `private, no-store` + 写 `audit_logs`），存储复用 `meta` 表 `site_notice` 键，保存后立即清理首页与公告缓存；链接经 `sanitizeNoticeLink` 白名单校验，样式枚举 `info`/`warn`/`alert` |

### 消费榜的查询范围和过载处理

`GET /api/consumers` 供数据中心消费榜使用。服务端按查询区间识别活动门票和奖品，计数只含区间内付费事件。跨日查询可能识别到单日内未出现过的活动，因此不能将多份单日结果直接相加。分页、搜索和排序共用按区间与分组构建的底表，屏蔽、金额与本人信息逐请求投影。

超出[重建预算](../deploy/ops-README.md#页面刷新与回退)时可复用仍在允许期限内的快照。没有可用快照时返回 HTTP 503 和 `Retry-After: 3`，不会返回截断的排名。连续遇到 503 时可缩短时间范围。

### 凯文站水友贡献与留言去重

供 `/star/kevin` 的「我的扎啤档案」「扎啤帮风云榜」与普通留言跨设备去重使用。领域与缓存逻辑在 [kevin-contributors.mjs](../kevin-contributors.mjs)，路由在 [cosmos.mjs](../cosmos.mjs)，契约细则见 [stars/kevin/INTERACTIONS.md](../stars/kevin/INTERACTIONS.md)。零新增表或 DDL，复用现有投稿表、`star_checkins`、`star_votes`、`member_users` 与 `hidden_uids`。

- `GET /api/cosmos/star/kevin`：响应一律 `Cache-Control: private, no-store`，单次请求仅查一次会员会话。
  - `contributors.boards`：公开脱敏水友榜（15 秒 single-flight 缓存，带单调 `cacheEpoch`；隐私变更、打卡、投票、下载、投稿与审核立即失效）。仅收录 `score > 0` 且未禁用、未命中 `hidden_uids`、`leaderboard_visibility` 为 `public` 或 `masked` 的登录账号；`public` 昵称依次取 `huya_nick` → `display_name` → `'水友'`（绝不回退 `username`），`masked` 固定为 `'匿名水友'`；不下发 `member_id`、`username`、`huya_uid` 或 `ip_hash`。仅 `visibility === 'public' && profile_public === true` 且作品榜（`wish`/`sticker`/`meme`）附带 `profile_public: true` 与 `work_ids`。
  - 时间周期：`boards.all` 包含 `wish`、`sticker`、`meme`、`love`、`devil`；`boards.week`（北京时间周一起）与 `boards.month`（北京时间月初起）仅包含具备真实事件时间的 `love`、`devil`、`meme`，不包含 `wish` 与 `sticker`。
  - `contributors.me`：仅已登录会员逐请求计算并返回（绝不进共享缓存；游客响应完全省略 `me`），含 `member_id`、覆盖全部已通过归属作品的 `stats` / `counts`、累计榜并列第 1 的 `titles` 及按时间倒序上限 500 条的 `posts`（`meme:` / `sticker:` / `wish:` / `wall:` / `gallery:` / `clip:`，无投稿时为 `[]`）。不按昵称追溯认领游客旧稿。
  - `notes[].liked`：已登录会员按自身 `star_votes` 中 `wall:<id>` 有效赞在响应副本上附加布尔 `liked`（不修改 `starCache` 内原对象）；游客响应不包含 `liked` 字段。`interactions.votes` 自动过滤 `wall:*`，保持原结构不变。
- `POST /api/cosmos/wall/<id>/like`：全路径返回 `Cache-Control: private, no-store`。查库前依次校验每 IP 每分钟 40 次限流（`429`）与同源来源（`403`），再校验 IP 封禁（`403`）与留言已通过存在（`404`）。登录会员在 `db.withTx` 内向 `star_votes` 插入 `(star_slug, 'wall:<id>', 'm:<member_id>', 'up') ON CONFLICT DO NOTHING`，仅首次插入时递增 `wall_notes.likes` 并失效缓存，重复或并发请求返回 `{ ok: true, likes, liked: true, already: true }` 且不重复计数；游客保持累加计数返回 `{ ok: true, likes, liked: true, already: false }`。
- 回归见 `tests/kevin-contributors.test.mjs`。

### 鲤鱼炫鱼塘天气授权

仅供 `/star/liyuxuan` 的持续同步开关使用。[服务端](../cosmos.mjs)复用会员会话，成功响应为 `private, no-store`。其他页面和会员资料接口无需读取这个设置。

- `GET /api/member/liyuxuan-weather-consent` 无参数。游客返回 `{"memberId":null,"enabled":false}`。会员返回自己的数字编号和布尔开关，首次默认关闭。游客的本机开关由浏览器管理。
- `POST /api/member/liyuxuan-weather-consent` 要求同源登录，JSON 只含当前 `memberId` 和布尔值 `enabled`，上限 1024 字节。传入编号用于检查是否换号，实际读写对象始终取自会话。成功返回当前编号和所设的值。重复开启或关闭均幂等。每名会员每分钟最多写 60 次。
- 读取会话前按 IP 限流，GET 和 POST 分别为每分钟 60 次。登录会员的写入还受上述会员限额约束，任一限额触发都返回 429。
- JSON 或参数格式错误返回 400，未登录写入 401，跨站写入 403，方法不支持 405，编号与会话不符 409，写入请求体超过 1024 字节返回 413。读取失败时客户端应暂停同步。账户切换后重新查询，不能沿用旧账户授权。
- [授权表](changes/2026-12-23-liyuxuan-weather.md)只保存开启授权的会员编号。浏览器自行查询属地和天气，接口不接收或下发位置、IP 或天气数据。

### 小唯会员云存档

供 `/star/xiaowei` 的签到护照、69 款小卡卡册、豆奶便利店与秘密发现册同步使用。领域逻辑在 [xiaowei-save.mjs](../xiaowei-save.mjs)，路由在 [cosmos.mjs](../cosmos.mjs)，复用主站会员会话，响应头均为 `private, no-store`。游客不写库，继续由浏览器本地存储管理。

- `GET /api/member/xiaowei-save`：无参数；需登录会员（游客返回 401）。返回 `memberId`、`revision`、`schemaVersion`、北京时间日序号 `today` / `todayKey`、衍生字段（`signed`、`streak`、`limit`、`left`、`totalCards`、`milkUsed`）与当前 `state`（空档返回默认值且 `revision: 0`）。
- `POST /api/member/xiaowei-save`：要求同源登录，JSON 上限 8192 字节，必传当前会员 `memberId`（防跨标签切号串写，缺失或非法返回 400，与会话不符返回 409）与 `action`：
  - `create` / `import`：仅空档（`revision === 0`）可执行，重复调用返回 409；`import` 对 `legacy` 做日期区间（2026-12-19 至今日）、理论抽卡/持卡上限与解锁条件自洽校验，拒绝伪造进度与未揭晓卡；
  - `checkin`：按北京时间当日签到（幂等），自动重算连续天数与 `week`/`month` 里程碑；
  - `milk`：传 `flavor`（0–7）与 `scene`（0–4），每日限领 1 盒，服务端核验解锁条件并在未签到时原子补签；
  - `pat`：摸软软计数 +1（满 9 次自动解锁秘密发现册猫爪卡 #2）；
  - `secret`：传 `id`（0/1/3/4；#1 必传 `pin: "0609"`），不支持跳过 `pat` 直接解锁 #2；
  - `draw` / `reveal`：校验今日已签到、配额 `7 × dates.length` 与无未揭晓 `pending` 后由服务端 `crypto.randomInt` 抽卡并签发 `ticket`；`reveal` 校验 `ticket` 核销 `pending`；
  - `forge`：传 5 张同级（R/SR/SSR/UR）非锁定且扣除后余量 ≥ 1 的 `ids`，原子合成 1 张上级卡进入 `pending`；
  - `binder`：更新卡册排列 `order`（1–69 全排列）、册皮 `skin`（0–2）、首页封面卡 `pin`（0 或已拥有卡号）与 `locks`。
- 限流与错误码：查会话前按 IP 分开限流，GET 与 POST 均为每分钟 120 次；登录会员写操作另受每分钟 120 次限流，超限返回 429。畸形 JSON 或非法参数 400，未登录 401，跨站写入 403，非 GET/POST 返回 405，账号切换/状态冲突/条件不满足 409，请求体超 8192 字节返回 413。
- 兼容与回退：新增路由与[独立单表](changes/2026-12-25-xiaowei-cloud-save.md)，旧前端无感知；新前端遇旧后端（404）自动降级为本机模式。回归见 `tests/xiaowei-save.test.mjs`。

### 现有契约示例 · 乔乔每日一考

调用方为 [daily-quiz.js](../stars/qiaoqiao/daily-quiz.js)，服务端在 [cosmos.mjs](../cosmos.mjs)。游客可自测，会员奖励由服务端计算。两条新接口均为 `private, no-store`。

- GET 返回 `day_key`、`question`（含标识、类型、题面和适用的选项或提示，不含标准答案）与 `logged_in`；仅登录会员今日已作答时另返回 `answered: true`、`correct`、`selected`、`correct_answer`、`correct_text`，供页面恢复锁定并只展示正确答案。游客响应不含任何答案或作答状态字段。每 IP 每分钟最多 60 次。
- POST 传 `day_key`、`qid`、字符串 `answer`。每 IP 每分钟最多 90 次，每位答题者每分钟最多 30 次。游客只返回 `ok`、`correct`、`delta: 0`、`already: false`、`score: null`、`reward: 0`、`already_rewarded: false`、`food: null`、`logged_in: false`，**不下发 `correct_answer` / `correct_text`**，不写库、不计分、不发奖。
- 登录会员每个北京时间自然日仅可作答一次（无论对错）。首次提交由服务端判题，返回 `correct`、`already: false`、`delta`（答对 +1 / 答错 -1）、`already_scored: false`、`score`、`reward`、`already_rewarded`、`selected`、`correct_answer`、`correct_text`、`food`、`logged_in: true`；同日再次提交（含并发）返回首次作答结果 `already: true`、`already_scored: true`、`delta: 0`、`reward: 0`，`correct` / `selected` 以首次记录为准，不重新判题、不重复计分、不补发虎粮。积分与每日首次答对奖励在事务内处理，跨零点回滚。
- 过期题目或旧 `POST /api/member/quiz-answer` 返回 409，要求刷新；已废弃的 `/api/member/daily-quiz/*` 返回 410；429 暂停重复操作，503 提示题库暂不可用。新客户端遇到旧版路由拒绝时提示刷新，不自动重放答题。公开题库 URL 必须返回 404。
- `GET /api/member/quiz-leaderboard` 同样使用 `private, no-store`，过滤 `hidden_uids` 并返回逐请求计算的 `is_me` 布尔值，不再对外暴露 `actor_key` 或 `me_actor`。其 10 秒进程内缓存在 `invalidatePrivacyState()`（隐私开关、禁用、隐藏名单变化）或答题积分更新时立即清空并递增 epoch，防止旧在途查询回填。
- 兼容：新前端遇到旧 API（响应无 `already` 字段）时不显示正确答案与锁定，只按 `correct` / `already_scored` 提示对错，不阻断作答；旧前端遇到新 API 时忽略新增字段，重复提交按 `already_scored: true` 显示「今日已计分」。回退时前端与 API 同版本发布即可，无数据迁移。
- 回归覆盖游客与会员、首次和重复提交、每日作答一次锁定、游客响应不含答案字段、跨日及旧标签页。使用合成题，不要在 PR 中粘贴生产题库。

### 现有契约示例 · 乔乔 ihu考试

调用方为 [ihu-exam.js](../stars/qiaoqiao/ihu-exam.js)，服务端在 [cosmos.mjs](../cosmos.mjs)。**仅登录会员可参加**（沿用会员会话 `nn_member_sid` / `getMemberFromReq`），游客调用 `start` / `answer` / `end` 一律返回 401 `{ error, login_required: true }`，不创建回合、不写库、不下发答案；游客仍可 `GET leaderboard` 查看公开榜单。题库与每日一考共用服务端私有文件 `DATA_DIR/exam-private/qiaoqiao-quiz-bank.json`，只取其中单选/多选题组卷，并**按回合创建日排除当日每日一考题目**（避免会员借重开考试提前套取当日每日一考答案）；题目顺序、选项顺序由该轮随机 seed 在服务端派生，判题与计时也在服务端完成。公开目录与 PR 不放题库或答案。4 个接口均返回 `private, no-store`。

- `POST /api/member/quiz-test/start`：需登录会员，无需请求体；游客 401。开始一轮，并把该会员此前进行中的轮次置为 `abandoned`，同时全局限批清理（单次最多 500 行）超过 24 小时的未完成轮次（含已注销会员的轮次）；返回 `round_id`（随机十六进制）、`total`（排除当日每日一考题目后的题数）、`logged_in: true` 与首题 `question`（`qid`、`type`、`question`、按本轮 seed 打乱并重标 A/B/C/D 的 `options`、`index`、`number`），不含答案或判分字段。每 IP 每分钟 60 次、每会员 20 次；轮次 6 小时过期；题库缺失或没有可用选择题返回 503。
- `POST /api/member/quiz-test/answer`：需登录会员，游客 401。传 `round_id`、`qid`、`selected`（打乱后的显示字母，单选 1 个、多选 1–4 个且不重复）。服务端按 seed 还原原始选项、对照私有题库（按回合创建日排除当日每日一考题目）判题，并在同一事务内推进进度与计时；返回 `correct`、`correct_answer`、`correct_text`（仅当前题，用于会员反馈）、`right`、`wrong`、`answered`、`total`、`finished`、`duration_ms`（答完最后一题时才有值）、`logged_in`、`next`（下一题，不含答案；答完为 `null`）。每题只能提交一次：重复或并发提交返回 409 且不重复计分；非本人 `round_id` 返回 404；非法选项 400。计时从第 1 题判完开始，到最后一题判完结束（`duration_ms = 最后一题判完时刻 - 第 1 题判完时刻`）。每 IP 每分钟 240 次、每会员 120 次。
- `POST /api/member/quiz-test/end`：需登录会员，游客 401。传 `round_id`，提前结束本轮并将状态置为 `ended`（不上榜），返回 `ended`、`finished`、`answered`、`right`、`wrong`、`total`、`elapsed_ms`（钳制在 6 小时 TTL 内）；超过 TTL 的进行中回合置为 `abandoned` 并返回 `expired: true`。已结束或已放弃的轮次再提交答案返回 409。每 IP 每分钟 60 次、每会员 20 次。
- `GET /api/member/quiz-test/leaderboard?limit=20`：游客可读。只统计 `status = 'completed'` 且 `member_id` 非空的轮次，每人取最佳成绩（答对多优先，同答对用时短优先，再先达成优先）；过滤禁用会员与 `hidden_uids`，昵称按 `leaderboard_visibility` 脱敏。进程内缓存仅保留前 20 名快照（`LIMIT 20`），并发未命中 single-flight 共享同一 epoch 的查询；`invalidatePrivacyState()` 与新的完成轮次都会清缓存、清空在途 flight 并递增 epoch，防止旧隐私数据回填。返回 `items`（`rank`、`name`、`correct`、`total`、`duration_ms`、`visibility`、逐请求计算的 `is_me`）、当前会员的 `me`（榜单内直接取；不在前 20 时先按 `idx_quiz_test_rounds_best` 单行查个人最佳，未完成过直接返回 `null`，有完成记录再统计更优人数得名次）与 `logged_in`；不暴露 `actor_key`、`member_id`。每 IP 每分钟 60 次；缓存 10 秒。
- 兼容与回退：新增接口与新增表，不依赖旧接口；公开目录不提供 `quiz-test.json` / `quiz-bank.json`。回退前端可移除 `#/quizbank` 入口与 `ihu-exam.*`；回退数据库保留 `member_quiz_test_rounds` 不影响其他功能。
- 回归见 `tests/qiaoqiao-ihu-exam.test.mjs`（内存库：游客 401 不写库、组卷排除当日每日一考题目、不泄露答案、打乱、计时、上榜资格、个人最佳、隐私、并发与跨账号）和 `tests/qiaoqiao-ihu-exam-db.test.mjs`（真实 PostgreSQL，需 `QIAO_TEST_DATABASE_URL`）。测试只使用合成题。
## 每次接口变更复制此清单

1. 方法、完整路径、状态（新增 / 修改 / 废弃）、业务用途、处理函数、调用页面与旧调用方。
2. 权限与数据范围、认证方式、来源校验、请求格式。逐字段列名称、类型、必填、默认、长度 / 枚举、空值和前后变化。
3. 脱敏请求及响应样例、成功码、错误码、前端提示与重试策略。写清哪些字段禁止公开。
4. 涉及的表及事务、并发、限流、去重键、分页和超时，缓存键、响应头、失效点与跨账号测试。
5. 旧前端配新 API、新前端配旧 API 的行为，灰度与回退顺序、废弃期限和替代入口；附测试路径与 [迁移记录](changes/README.md) 或无需迁移的原因。

### 居民与研究生考试（内测）

复用现有会员身份、同源校验与限流。

| 路径 | 契约 |
| --- | --- |
| POST `/api/member/exam/start` | 已登录；`level,password`；研究生新开必须提供 `paper:A/B/C`。续考使用原等级密码，返回原试卷而非重抽；其他等级返回 409。只回传题目、选项、空数和分值。 |
| POST `/api/member/exam/submit` | 本人 attempt_id、对应级别 password、answers；新版研究生另附 candidate（name、room）。服务端计分，通关同事务幂等授予对应等级考试纪念勋章并在响应中附带 `unlocked_badge`，重复交卷只返原结果；403/429 密码拒绝或限流，503 未配置。 |
| POST `/api/member/exam/review` | 本人已完成 attempt_id、对应级别 password，才可读取红笔试卷；UUID 格式错误 400，未找到本人记录 404；查库前每会员 20 次/小时、每 IP 60 次/小时。 |
| GET `/api/member/exam/history` | 本人摘要；不含答案及卷面身份字段；graduate_available 仅在独立密码与题库均配置有效时为 true。 |

评分、私有题库与发布配置参见 [牛币与考试](COIN-OPERATIONS.md)；不新增表或字段。

### 居民身份证与考试纪念勋章

供 `/data#/me` 与 `/wallet` 的居民身份档案展示、主星星球设置、考试纪念勋章联动及浏览器端 Canvas 2D PNG 导出使用（纯前端绘图，无服务端出图，不设公开 `/u/:id` 路由）。领域规则与路由在 [cosmos.mjs](../cosmos.mjs)，数据库迁移记录见 [2026-12-27-resident-identity.md](changes/2026-12-27-resident-identity.md)。

- `GET /api/member/me`：`member` 新增派生字段 `resident_no`（`'NN-' + String(id).padStart(6, '0')`）与 `home_star_slug`（默认 `''`），均由既有会话查询直接产出，不新增额外 SQL 查询；`member.cosmetics` 同步支持已装备的考试纪念勋章。
- `GET /api/member/resident-profile`（`Cache-Control: private, no-store`）：每 IP 每分钟 120 次限流（429），需登录会员（游客 401）。先幂等补发本人历史已通过考试对应的纪念勋章，再返回 `{ ok: true, profile: { resident_no, display_name, huya_bound, huya_nick, home_star, passed_levels, highest_level, highest_certificate, badges, equipped }, stars }`。
- `POST /api/member/resident-profile`（`Cache-Control: private, no-store`）：校验同源（跨站 403）、每 IP 每分钟 60 次与每会员每分钟 30 次限流（429）、需登录会员（401）、JSON 请求体上限 2048 字节（超限 413、畸形 JSON 400）。校验 `home_star_slug`（留空 `''` 清空主星，非空须命中 `STAR_BY_SLUG`，非法值返回 400），更新 `member_users.home_star_slug` 后立即调用 `evictSessionsByUser('m', member.id)` 清理本槽并跨槽广播失效（不清全局统计与首页缓存），返回 `{ ok: true, resident_no, home_star_slug, profile }`。
- `GET /api/member/shop`：先安全调用幂等补发，保留原有 20 款商城商品在 `catalog`（均标 `obtain_type: 'shop'`），新增 `exam_badges`（5 款 `obtain_type: 'exam'` 考试纪念勋章及 `owned` / `equipped` 状态），`inventory` 映射完整 `COSMETIC_BY_ID`。
- `POST /api/member/shop/redeem`：若 `item_id` 对应 `obtain_type !== 'shop'`（考试勋章），直接返回 `400` 拒绝兑换，不进入钱包事务、不扣牛币。
- `POST /api/member/shop/equip`：支持佩戴或卸下已拥有的考试纪念勋章（未解锁返回 404），沿用同类互斥与 `invalidatePrivacyState({ cosmeticsOnly: true, clearHome: true })`。
- 回归见 `tests/resident-identity.test.mjs`。
