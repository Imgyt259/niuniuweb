# 参与共建 · 从修改一个分站到开发主站功能

**第一次提交先看这三处**　[开发地图](docs/README.md) 列出现有能力和文档位置，[AGENTS.md](AGENTS.md) 约束人和 AI 的操作，[PR 模板](.github/PULL_REQUEST_TEMPLATE.md) 是最终提交清单。请把 PR 信息填在 GitHub 的 Pull Request 正文，别直接修改模板文件来写自己的说明。

8 个分站可以有各自的设计，但共用主站账号、投稿审核、数据库和部署环境。一个 PR 解决一个清楚的问题。使用生成工具的作者同样要能说明每处改动的作用、调用链、风险和验证方法。

## 先选任务范围

| 想做的事 | 先看哪里 | PR 至少交付 |
| --- | --- | --- |
| 调整单站样式或修复交互 | 下方分站清单和 [分站规则](stars/README.md) | 目标目录差异、桌面与手机截图、深链和缓存检查 |
| 新增单站玩法或会员互动 | [已有能力](docs/API.md) | 是否本机存档、登录前后行为、现有接口、失败提示与站点说明 |
| 主站或共享后台增加功能 | [主站开发步骤](docs/DEVELOPMENT.md) | 入口、受影响用户、权限、流程、回归测试与功能说明链接 |
| 新增、修改或停用接口 | [API.md](docs/API.md) | 按接口列出调用方、参数、响应、错误、权限、缓存与兼容策略 |
| 增删字段、改变类型、索引或历史数据 | [DATABASE.md](docs/DATABASE.md) 和 [变更模板](docs/changes/README.md) | 每项前后定义、锁与回填、升级顺序、失败恢复、数据核对 |
| 只改文档 | 对应章节和引用它的入口 | 修改原因、链接与代码依据，明确无需部署 |

单站页面和共享后端同时有需求时，先提出会影响哪些站点和数据。优先拆成向后兼容的共享能力 PR 和使用它的分站 PR，注明依赖与合并顺序。维护者确认必须联动提交时，在正文列明跨目录原因，不要偷偷夹带公共改动。

## Fork 后的第一步

以下假设 `origin` 指向自己的 Fork，`upstream` 指向主仓库。先检查实际配置。在有未提交工作的目录先保存自己的修改或用独立工作树。

```bash
git status -sb
git remote -v
# 仅在尚无 upstream 时添加
git remote add upstream https://github.com/Soonkeira/niuniuweb.git
git fetch upstream main
# 新任务直接从上游最新基线创建分支
git switch -c feature/short-topic upstream/main
```

已有 PR 在自己的功能分支执行 `git fetch upstream main` 和 `git merge upstream/main`，解决冲突后复核已有功能与署名，不要覆盖上游整份文件。检查 `git diff --name-status upstream/main...HEAD`、`git diff --check upstream/main...HEAD` 和 `git status --short`。未提交与未跟踪文件不会出现在三点差异中。推送到自己的 Fork 后，向原仓库 `main` 发起 PR。

同步上游后让 Agent 重新读取规则。可直接复制以下任务开头：

> 先读仓库根目录 AGENTS.md、CONTRIBUTING.md、docs/README.md、目标目录说明和 .github/PULL_REQUEST_TEMPLATE.md。查找已有功能、接口、权限和表。先列复用方案、范围和风险，再实现。不要新建账号或投稿系统。交付时更新受影响文档，按 PR 模板写验证结果和未完成项。不要擅自部署。

## 共享能力必须复用

- 主站登录沿用 `/assets/member-ui.js`、`window.NNMemberUI`、`/api/member/me` 和服务端会话。禁止另建用户库、密码表、登录服务或自行签发登录令牌。游客本地存档须明确设备范围，不能拿本地 ID 充当会员。见 [接入示例](docs/API.md)。
- 留言、梗、切片、图片使用已有投稿接口和协作后台。站点可以自定义表单，不能绕开服务端校验、限流、权限或审核。尚无对应能力时先提出需求，不得用外部数据库或前端伪成功顶替。
- 每次改动同时维护[对应文档](docs/README.md)。不适用的项写原因。没有真实测试、没有披露数据库影响或新增接口未登记的 PR，维护者先要求补齐。

---

## 1. 认领你的主播目录

| 主播 | 专属目录 | 线上访问路径 | 当前视觉基调与共建者 |
| :--- | :--- | :--- | :--- |
| **了了** | [`stars/liaoliao/`](stars/liaoliao/) | `/star/liaoliao` | 三主题应援站、小课堂攻略与知了游乐园（已由 [@LvY1NG](https://github.com/LvY1NG) 共建） |
| **鲤鱼炫** | [`stars/liyuxuan/`](stars/liyuxuan/) | `/star/liyuxuan` | 蓝色鱼塘、游鱼水波互动、拖木板照片墙、漂流瓶与每日一曲（已由 [su颜 (@LiLiangF)](https://github.com/LiLiangF)、[@Imgyt259](https://github.com/Imgyt259)、[@gigigi-gigigi](https://github.com/gigigi-gigigi) 共建） |
| **乔乔乔大王** | [`stars/qiaoqiao/`](stars/qiaoqiao/) | `/star/qiaoqiao` | 惜乔放映室 & 乔乔猫咖双主题、七日日报、每周选角、每日一考与私人房间（已由 [@anglan666](https://github.com/anglan666)、[@qwerf3463](https://github.com/qwerf3463) 共建） |
| **花生米** | [`stars/huashengmi/`](stars/huashengmi/) | `/star/huashengmi` | 花生米的练舞室、星空祈愿小卡、咕卡工坊、游乐厅与舞台/弹幕榜（已由 [Lvvvv (@LvvvvHxH)](https://github.com/LvvvvHxH) 共建） |
| **小唯** | [`stars/xiaowei/`](stars/xiaowei/) | `/star/xiaowei` | 融合写真首页、双子舞台、软软互动 & 唯唯豆奶小卡册（已由 [@Gaoyi2](https://github.com/Gaoyi2)、[@guoyuchen99-ship-it](https://github.com/guoyuchen99-ship-it)、[整个长沙我是老大 (@ty5199268-gif)](https://github.com/ty5199268-gif) 共建） |
| **邦邦** | [`stars/bangbang/`](stars/bangbang/) | `/star/bangbang` | 蝶境照片大厅、一日四景、手账内页与语音桌宠（已由 [@cloudy-ll](https://github.com/cloudy-ll)、[我生活费都在这了 (@cost-of-living21)](https://github.com/cost-of-living21) 共建） |
| **凯文KING** | [`stars/kevin/`](stars/kevin/) | `/star/kevin` | 复古彩漫风「扎啤帮集中！！！」、水友档案与扎啤帮风云榜（已由 [@Rk1d](https://github.com/Rk1d) 共建） |
| **小爽** | [`stars/xiaoshuang/`](stars/xiaoshuang/) | `/star/xiaoshuang` | 晴空樱花日记（欢迎认领） |

典型分站文件如下，先检查目标目录实际结构。新增资源须符合下方媒体、缓存与许可要求。
- `index.html`：独立站点结构与导航栏
- `style.css`：专属视觉样式与响应式布局
- `app.js`：前端渲染与交互逻辑
- `cover.jpg`：默认首页卡片封面图（直接替换即可同步更新首页「主播专区」该主播的卡片封面；管理员在 `/admin` 后台上传实拍封面时会优先覆盖）
- `card.json`（可选）：自定义首页「主播专区」卡片展示配置与**多人接力共建者署名**，无需修改首页代码即可同步点亮首页卡片徽章与「开源共建贡献榜」。**已有人共建过的主播站同样欢迎后续接力迭代**，只需在 `builders` 数组末尾追加你的信息即可（请勿删除前序贡献者）：
  ```json
  {
    "cover": "assets/hero-summer.jpg",
    "cover_position": "50% 22%",
    "accent_color": "#3B82B6",
    "builders": [
      {
        "name": "你的名字或GitHub ID",
        "github": "你的GitHub用户名",
        "note": "一句话介绍你的设计或优化亮点"
      }
    ]
  }
  ```

---

## 2. 10 秒零配置本地预览（无需安装依赖 / 无需数据库）

只要电脑装有 **Node.js 18+**，无需 `npm install`、无需运行采集器，直接执行：

```bash
git clone https://github.com/<你的用户名>/niuniuweb.git
cd niuniuweb
node dev-preview.mjs
```

启动后浏览器打开对应地址，例如：
- 宇宙首页：`http://127.0.0.1:3000/`
- 了了独立站：`http://127.0.0.1:3000/star/liaoliao`
- 邦邦独立站：`http://127.0.0.1:3000/star/bangbang`

`dev-preview.mjs` 会自动把 `/api/*` 与 `/uploads/*` 反向代理到线上只读接口，你修改 `stars/<slug>/` 里的任何 HTML/CSS/JS 后直接刷新页面，就能看到带着**真实直播状态、真实 B站切片、真实写真画廊与应援墙**的实时效果！

> 预览只支持 GET 和 HEAD。登录、投稿、审核与数据写入请按 [本地全栈说明](README.md) 启动独立 PostgreSQL 和 API，再按[验证指引](docs/DEVELOPMENT.md)测试。

---

## 3. 前端可用接口速查

在你的 `stars/<slug>/app.js` 中，可以直接请求以下同源接口，自由设计任何页面结构与动效：

### 获取该主播全部数据：`GET /api/cosmos/star/<slug>`

返回核心字段：
- `star`：主播档案（`slug`、`room_id`、`name`、`badge_name`、`role`、`category`、`huya_url`、`avatar_proxy`、`cover_url`、`tagline`、`bio`、`announcement`、`tags`、`notices`、`persona`、`milestones`、`live: { live_status, live_seconds, share_pct, chats }`）
- `clips`：B站自动同步与水友投稿切片列表（`title`、`description`、`url`、`cover_url`、`duration`、`platform`、`author_nick`、`play_count`）
- `gallery` / `wallpapers` / `stickers` / `fanart`：写真壁纸、表情包与二创作品列表（站内上传图片优先使用 `thumb_url` / `preview_url` 渲染网格与预览，点击原图再加载 `image_url`）
- `memes`：直播间黑话词典列表（`term`、`meaning`、`category`、`example`）
- `notes`：应援墙便签列表（`id`、`nick`、`content`、`pinned`、`likes`、`member_verified`）

> 提示：
> - 全站已切换为「水友登录 + 弹幕认证」机制，自定义留言表单**不要**再收集未认证的 `huya_uid` 输入框；已绑定虎牙的登录水友提交后后端会自动标记 `member_verified = 1`。
> - 公开投稿与互动接口：
>   - 留言投稿：`POST /api/cosmos/submit/wall`（参数名为 `star_slug`，非 `star`）；点赞：`POST /api/cosmos/wall/<id>/like`；
>   - 切片 / 图库 / 梗投稿：`POST /api/cosmos/submit/{clip,gallery,meme}`（均使用 `star_slug`）；图库点赞与下载计数：`POST /api/cosmos/gallery/<id>/{like,download}`；
>   - 首页全站访问统计在 `GET /api/cosmos/home` 的 `site_stats.total_uv` 字段（非 `site_visits`）；分站如非必要请勿在首屏拉取全量 `/api/cosmos/home`。
> - 当前代码中的分站专属后端接口：
>   - **乔乔站**：宠物云存档与足迹 `GET/POST /api/member/qiaoqiao-pet`、每周选角 `GET/POST /api/member/qiaoqiao-week`、私有题库每日一考 `GET /api/member/quiz-question` / `POST /api/member/quiz-question/answer` / `GET /api/member/quiz-leaderboard`；
>   - **了了站**：小课堂攻略草稿与审核 `GET/POST /api/liaoliao/guides`；
>   - **凯文站**：`GET /api/cosmos/star/kevin` 返回 `interactions`、`contributors`（`boards` 脱敏水友榜与登录本人 `me` 汇总）及登录态 `notes[].liked`；仅当对应 `writable: true` 时调用 `/api/cosmos/star/kevin/{checkin,clip-like,vote}`，普通留言点赞 `POST /api/cosmos/wall/<id>/like` 已支持登录会员跨设备去重；
>   - **鲤鱼炫站**：每日一曲 `GET /api/cosmos/star/liyuxuan/songs` 及管理员维护接口 `/api/admin/star/liyuxuan/songs`。

### 首页直达子路由与保底模块约定

宇宙首页（`/`）会直接跳转到主播独立站的以下 Hash 子路由：
- `#/home`（或无 hash）：主播定制首页
- `#/wall`：应援墙（首页底部应援留言卡会直接跳到这里）
- `#/gallery`：写真画廊（首页画廊灯箱会直接跳到这里）
- `#/clips`：名场面切片库
- `#/archive`：档案与黑话百科
- `#/submit`：水友投稿页

只改首页也要逐一实测旧链接和未定制页面。需要通用模块时，按现有站点显式接入公共套件。

### 公共复用模块（可选）

如果不想从零手写图库灯箱、梗百科折叠、B站分享卡或投稿表单，可以直接在 `index.html` 引入公共套件：
- `/assets/star-modules.css` & `/assets/star-modules.js`（自动继承你页面里的 `--sm-*` CSS 变量主题色）
- 页面布局和视觉套件可自选。身份、权限、投稿、审核和数据规则始终共用。

---

## 4. 提交 Pull Request 规范

为了方便站长快速审核并安全合并上线，请遵守以下约定：

1. **基于最新 `main` 切分支，只改目标目录，保持目录纯净**：提 PR 前请先同步最新 `main`（避免夹带旧 PR 历史提交产生冲突）。单站视觉 PR **只修改 `stars/<slug>/` 目录内的文件**，不要误改后端（`server.mjs` / `cosmos.mjs` / `db.mjs`）、部署配置（`deploy/`）或其他主播目录。**不要将构建脚本、本地交接文档或草稿留在 `stars/<slug>/`**（Caddy 会直接对外托管该目录）。认领或接力迭代时请维护好 `stars/<slug>/card.json` 的 `builders` 数组（只在末尾追加，切勿删除前序贡献者）。
2. **安全、隐私、题库隔离与版权合规**：
   - 禁止引入第三方外链 `<script>`、外链字体或未放行图床（生产 CSP `img-src` 仅放行同源、`data:`、`blob:` 与虎牙/微信/QQ 头像域，**不要直接降级加载 `*.hdslb.com`**，B 站封面统一走后端缓存路径）；
   - **禁止在 `stars/` 或 `public/` 下存放含答案的题库 JSON**（如 `quiz-bank.json`、`exam-bank.json`）、配置、凭据或内部私有清单；答题与判题必须由服务端从应用目录外私有题库读取，前端只能拿到题目与选项；
   - 所有动态渲染的文本必须做 HTML 转义，**所有动态渲染的 `<a href>` / `src` 链接必须校验协议**（仅允许 `#`、站内单斜杠 `/` 或 `https?://`，严防 `javascript:` XSS）；
   - **版权红线**：禁止在仓库或服务器托管版权翻唱、来源不明的商用 BGM 音频文件（如 `.mp3` / `.m4a` / `.wav`），歌曲与长音频统一收录 B 站等原平台外链（`target="_blank"` 新标签跳转）；如需自制/CC0 短音效或开源字体，必须附带可核验的许可证文件。
3. **架构与增量发布兼容**：
   - **禁止在 `stars/<slug>/` 下新增除入口 `index.html` 之外的嵌套 `.html` 页面**，禁止依赖 `importmap` 遗漏模块或运行时硬编码手工 `?v=` 版本号；
   - **强缓存与版本号**：生产 Caddy 对带 `?v=*` 的静态资源启用 **1 年 `immutable` 强缓存**（注意参数名必须是 `v=`，不要使用 `rev=`），对 `/stars/*/assets/*` 启用 **1 天缓存**。仅对分站入口模板引用的站点根目录脚本和样式使用 `?v=__V_JS__` / `?v=__V_CSS__`（且勿将几十个补丁拆成 50+ 个独立 CSS/JS 文件拖垮首屏请求数）；该哈希不递归扫描子目录。嵌套模块、CSS 引用等也要逐一追踪；若原地替换图片/视频/字体，请同步修改文件名或受控版本号。
4. **性能、功耗与媒体约定**：
   - **图片**：优先使用 WebP/JPG，单张建议 `≤250KB`、上限 `500KB`，禁止提交数 MB 的大 GIF/PNG；列表/画廊缩略图优先使用接口返回的 `thumb_url` / `preview_url`，并加 `loading="lazy" decoding="async"`；
   - **严禁首屏全量预载**：禁止在页面启动时批量预载图库/桌宠图集、通过 `fetch` 全量拉取视频/音频或自动调用 `audioEl.load()`；音频默认 `preload="none"`；
   - **视频**：本地短视频必须编码为全浏览器通用的 **H.264（`avc1` + `yuv420p` + `aac` + `faststart`）**，使用原生 `<video preload="metadata">` 按需流式播放；
   - **轮询与动画功耗**：所有 `setInterval` 轮询必须加 `if (document.hidden) return;`；所有 `requestAnimationFrame` 动画循环必须在页面隐藏（`document.hidden` / `visibilitychange`）、离开视口或切离路由时停止调度，严禁后台标签页空转或自动播音。
5. **兼容性、体验与自查**：
   - 保持桌面端（`1440px`）与手机端（`390px`）均无横向溢出；
   - 保留顶部返回牛牛宇宙首页（`/`，用相对路径而非硬编码线上域名）与实时数据档案（`/data#/room/<room_id>`）的清晰入口；
   - 在 PR 描述里贴上桌面端 + 手机端预览截图；提交前跑通 `node --check` 与 `git diff --check`，若涉及后端/数据库改动须同步补充并跑通对应自动化测试。

## 5. PR 正文怎么写

打开 GitHub 的 New pull request，按[模板](.github/PULL_REQUEST_TEMPLATE.md)填写。未自动带出时手动复制。提交新的 commit 后更新原正文。私有配置和真实用户数据不要贴进 PR。

**小改动示例**　「本次只改某站卡片 CSS 和公开站点说明。复用原会员按钮和投稿组件，未改请求、表或权限。访问首页及画廊直达链接，附桌面与手机截图。列出实际检查命令和结果，回退时恢复样式与引用版本。」按实际情况填，勿复制未做的测试。

**涉及接口或数据库**　每个变化单独填一行，正文写前后差异，详细契约和迁移记录随代码提交。不能只写“已适配后端”或“数据库自动处理”。维护者再按 [审核与交接流程](docs/PR-REVIEW.md)复核。合并不代表已经上线。
