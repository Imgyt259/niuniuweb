# 公共接口与接入约定

这是贡献者优先查阅的接口索引，列出主要复用点。实际路由看 [server.mjs](../server.mjs) 与 [cosmos.mjs](../cosmos.mjs) 的 `handleRequest`，独立业务细节见链接。新增、变更或废弃任何接口时，**同一 PR 更新本页**，至少保留方法、完整路径、权限、状态和详细契约链接。仅在 PR 评论或源码中写说明不够。

## 先查身份和权限

| 操作 | 入口 | 接入限制 |
| --- | --- | --- |
| 获取当前身份 | `GET /api/member/me` | 检查 `logged_in`、`member`、`is_admin` 和 `is_super_admin`。游客可返回 200 且 `member` 为空，不能用 HTTP 200 判断已登录 |
| 注册、登录、退出 | `POST /api/member/register`、`POST /api/member/login`、`POST /api/member/logout` | 优先调用 [member-ui.js](../public/assets/member-ui.js)，沿用站点会话、验证码和密码重置 |
| 绑定与隐私 | `POST /api/member/huya/bind/start`、`POST /api/member/huya/bind/verify`、`POST /api/member/huya/unbind`、`POST /api/member/privacy` | 使用主站绑定流程，沿用隐私选项及隐藏名单，不自行收集身份凭证 |
| 管理员 | `POST /api/admin/login`、`GET /api/admin/me`、`POST /api/admin/logout` | 仅后台使用，服务端检查管理员及授权站点。会员登录不能代替管理权限 |

**主站和分站接入同一个登录状态。** 先看 [主站初始化](../public/assets/cosmos.js) 和 [主站脚本加载](../public/cosmos.html)。页面已有组件就直接复用，不重复初始化。新页面使用同源脚本 `/assets/member-ui.js`，按页面支持的版本机制更新引用。有独立挂载点时可按以下方式接入。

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
| `GET /api/cosmos/home` | 主站首页聚合，分站不应为一个数值反复拉取全量首页 |
| `GET /api/cosmos/star/<slug>` | 目标站档案与内容，如 `star`、`notes`、`clips` 和 `memes`。按返回的可用字段渲染 |
| `POST /api/cosmos/submit/wall` | `star_slug`、`nick`、`content`。绑定账号昵称由服务端决定，留言长度 2–240 字符 |
| `POST /api/cosmos/submit/meme` | `star_slug`、`term`、`meaning`，可附 `category`、`example`、`author_nick` |
| `POST /api/cosmos/submit/clip` | `star_slug`、`title`、`url`，可附时长、标签、作者与封面。同主播重复 BV/链接返回 `409`（不扣限流）；B 站 BV 链接未传封面时自动尝试补全封面与时长 |
| `POST /api/cosmos/submit/gallery` | `star_slug`、`title`、`image_data` 或合规的 `image_url`，`kind` 可选 `wallpaper`、`sticker`、`fanart` |
| `POST /api/cosmos/wall/<id>/like`、`POST /api/cosmos/gallery/<id>/{like,download}` | 给留言/图库点赞或记录下载计数。已有互动走原路由，不能改成再次投稿 |
| `GET /api/admin/content`、`POST /api/admin/content/batch` | 后台全站统一检索分页（单页上限 50、页码上限 200）与批量操作（单批上限 100）。分站管理员自动限定在授权站点；物理删除与封 IP 仅总站长可用 |
| `GET /api/admin/pending`、`POST /api/admin/moderate` | 管理员巡检及单条处理，按 `type`、`id`、`action` 识别操作；`delete` 与 `ban_ip_24h` 仅总站长可执行（分站管理员返回 `403`）。详见[后台与定点采集说明](ADMIN-GUIDE.md) |
| `GET/POST /api/admin/bili/ups*`、`POST /api/admin/bili/sync`、`POST /api/admin/bili/blocked/remove` | 总站长专属：B 站定点 UP 主白名单解析、增删改查、手动同步与解除 BV 屏蔽（全站关键词搜索已彻底停用） |

**留言示例**　用本地完整服务发送同源 JSON，`Content-Type` 为 `application/json`。公开留言允许游客提供昵称。不要额外传入身份或审核字段。

```json
{"star_slug":"liaoliao","nick":"测试访客","content":"本地验收留言"}
```

- 通用四类投稿经服务端限流、封禁及内容校验后，当前成功返回 201，包含 `ok`、`id`、`status`、`member_verified` 和 `message`。当前成功状态为 `approved`，属于先发后审。表单以实际响应为准，失败保留输入，勿自动重复 POST。
- 缺字段、内容不合规等可能返回 400，重复切片返回 409（不扣额度），限流返回 429（带 `retry_after_sec` 与 `Retry-After` 头）。留言与梗共享每 IP 每 10 分钟 8 次额度；切片投稿使用独立分级额度（游客按 IP 6 次/10 分钟、普通登录会员按账号 20 次/10 分钟、已绑定虎牙认证会员按账号 40 次/10 分钟）；图片使用每 10 分钟 6 次的独立额度。避免为了显示进度而重复提交。
- 审核类型为 `wall`、`meme`、`clip`、`gallery`。分站管理员可对授权站点执行 `approve`、`reject`、`takedown`、`pin`、`feature` 与批量下架/恢复；物理彻底删除（`delete`）和全站 24h 封禁 IP（`ban_ip_24h`）仅限总站长（`super_admin`），所有管理写接口（含 `POST` 与 `DELETE`）均校验同源来源。验收时检查当前站、首页、旧标签页和缓存，撤下内容不应因刷新而重新出现。公开资源 URL 不能当作私密存储。
- 新投稿类型必须说明身份、输入上限、反滥用、图片处理、审核入口、审计、撤回和缓存失效。了了小课堂的 `GET/POST /api/liaoliao/guides` 有[独立草稿与审批逻辑](../liaoliao-guides.mjs)，不能套用通用投稿的发布状态。

### 公开装扮投影

`GET /api/cosmos/home` 的 `pulse.chats`、`pulse.gifts` 可附加白名单 `cosmetics`（已佩戴类别/商品 ID）和同源头像代理 `avatar`；不新增 UID。 `GET /api/member/coin-leaderboard` 可附加 `cosmetics`（匿名或遮罩为空）。仅当前虎牙绑定且主动公开个人档案及榜单、未被隐藏的账号向他人展示；复用现有缓存、限流、接口及表。


## 已有专用能力

| 模块 | 接口和约束 |
| --- | --- |
| 钱包、商城、认证考试 | `GET /api/member/wallet`、`GET /api/member/shop`、`POST /api/member/exam/start`、`POST /api/member/exam/submit` 等见[牛币与考试](COIN-OPERATIONS.md)。奖励、余额、流水在服务端核验 |
| 乔乔宠物与投票 | `GET/POST /api/member/qiaoqiao-pet`、`GET/POST /api/member/qiaoqiao-week`，见[宠物说明](../stars/qiaoqiao/README.md)和[周选](qiaoqiao-week.md) |
| 乔乔每日一考 | `GET /api/member/quiz-question`、`POST /api/member/quiz-question/answer`、`GET /api/member/quiz-leaderboard`，详见下节。不要混用已废弃的 `/api/member/daily-quiz/*` |
| 了了小课堂 | `GET/POST /api/liaoliao/guides`，见 [liaoliao-guides.mjs](../liaoliao-guides.mjs)。支持草稿、送审与审核发布流 |
| 凯文互动 | `POST /api/cosmos/star/kevin/checkin`、`POST /api/cosmos/star/kevin/clip-like`、`POST /api/cosmos/star/kevin/vote`。按详情中的 `interactions` 和可写标识启用（注：后端当前尚未实现 `contributors` 账号级汇总字段） |
| 鲤鱼炫每日一曲 | `GET /api/cosmos/star/liyuxuan/songs` 与管理员接口 `/api/admin/star/liyuxuan/songs` |
| 数据中心 | `GET /api/health`、`GET /api/overview`、`GET /api/room/<id>`。遵守现有时间范围、查询预算、匿名和屏蔽规则，见 [server.mjs](../server.mjs) |

### 现有契约示例 · 乔乔每日一考

调用方为 [daily-quiz.js](../stars/qiaoqiao/daily-quiz.js)，服务端在 [cosmos.mjs](../cosmos.mjs)。游客可自测，会员奖励由服务端计算。两条新接口均为 `private, no-store`。

- GET 返回 `day_key` 与 `question`，含标识、类型、题面和适用的选项或提示，不含标准答案。每 IP 每分钟最多 60 次。
- POST 传 `day_key`、`qid`、字符串 `answer`。成功读取 `correct`、`delta`、`already_scored`、`score`，以服务端结果更新页面。按参与者和日期避免重复计分，会员奖励在事务内处理。每 IP 每分钟最多 90 次。
- 过期题目或旧 `POST /api/member/quiz-answer` 返回 409，要求刷新；已废弃的 `/api/member/daily-quiz/*` 返回 410；429 暂停重复操作，503 提示题库暂不可用。新客户端遇到旧版路由拒绝时提示刷新，不自动重放答题。公开题库 URL 必须返回 404。
- `GET /api/member/quiz-leaderboard` 同样使用 `private, no-store`，过滤 `hidden_uids` 并返回逐请求计算的 `is_me` 布尔值，不再对外暴露 `actor_key` 或 `me_actor`。
- 回归覆盖游客与会员、首次和重复作答、跨日及旧标签页。使用合成题，不要在 PR 中粘贴生产题库。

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
| POST `/api/member/exam/submit` | 本人 attempt_id、对应级别 password、answers；新版研究生另附 candidate（name、room）。服务端计分，重复交卷只返原结果；403/429 密码拒绝或限流，503 未配置。 |
| POST `/api/member/exam/review` | 本人已完成 attempt_id、对应级别 password，才可读取红笔试卷；UUID 格式错误 400，未找到本人记录 404；查库前每会员 20 次/小时、每 IP 60 次/小时。 |
| GET `/api/member/exam/history` | 本人摘要；不含答案及卷面身份字段；graduate_available 仅在独立密码与题库均配置有效时为 true。 |

评分、私有题库与发布配置参见 [牛币与考试](COIN-OPERATIONS.md)；不新增表或字段。
