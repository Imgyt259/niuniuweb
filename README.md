# 牛牛宇宙 · NIUNIU COSMOS

一个面向直播公会与粉丝社区的 **实时直播数据看板 + 8 座可由粉丝独立 Fork 共建的主播内容站 + B站切片自动聚合 + 水友协作后台** 全栈开源项目。

> 零前端构建依赖（纯原生 ES / HTML / CSS）、**PostgreSQL 16 + `pg_trgm` GIN 中文全文检索**、**Caddy 静态直出 + SWR 后台静默刷新缓存**、Docker Compose 部署。

---

## 参与开发从这里开始

| 你想做什么 | 先读 | 交付位置 |
| --- | --- | --- |
| 看现有功能、限制与代码入口 | [开发地图](docs/README.md) | 功能改变时同步项目或分站说明 |
| Fork、使用 AI 或提交 PR | [协作规则](AGENTS.md) · [共建指南](CONTRIBUTING.md) | GitHub [PR 正文模板](.github/PULL_REQUEST_TEMPLATE.md) |
| 主站加功能、分站接入登录与投稿 | [开发步骤](docs/DEVELOPMENT.md) · [接口索引](docs/API.md) | 同一 PR 更新接口契约与调用说明 |
| 修改表、字段、索引或存量数据 | [数据模型](docs/DATABASE.md) | [迁移记录模板](docs/changes/README.md) |
| 审核、发布、回退 | [维护者清单](docs/PR-REVIEW.md) · [运维手册](deploy/ops-README.md) | 在原 PR 记录合并、发布和文档复核结果 |

## 参与共建 · 认领主播独立站

8 座主播站的视觉和交互由各自的 [stars/](stars/) 目录维护，共用主站会员登录、权限、投稿审核和 PostgreSQL。欢迎在已有分站上接力开发，保留前序贡献者署名。PR 经审核后合并，发布另行确认。

| 主播 | 独立站源码目录 | 线上路由 | 当前共建状态与特色 |
| :--- | :--- | :--- | :--- |
| **了了** | [`stars/liaoliao/`](stars/liaoliao/) | `/star/liaoliao` | 三主题应援站、小课堂攻略投稿审核与知了游乐园（已由 [@LvY1NG](https://github.com/LvY1NG) 共建） |
| **鲤鱼炫** | [`stars/liyuxuan/`](stars/liyuxuan/) | `/star/liyuxuan` | 蓝色鱼塘、游鱼/水波互动、拖木板照片墙、漂流瓶与每日一曲（已由 [su颜 (@LiLiangF)](https://github.com/LiLiangF)、[@Imgyt259](https://github.com/Imgyt259) 共建） |
| **乔乔乔大王** | [`stars/qiaoqiao/`](stars/qiaoqiao/) | `/star/qiaoqiao` | 惜乔放映室 & 猫咖双主题、Cos 作品集、七日日报、每周选角、私有题库每日一考与乔乔猫养成（已由 [@anglan666](https://github.com/anglan666)、[@qwerf3463](https://github.com/qwerf3463) 共建） |
| **花生米** | [`stars/huashengmi/`](stars/huashengmi/) | `/star/huashengmi` | 花生米的练舞室、星空祈愿小卡、咕卡工坊、游乐厅、舞台榜/虎牙弹幕榜与毛绒桌宠（已由 [Lvvvv (@LvvvvHxH)](https://github.com/LvvvvHxH) 共建） |
| **小唯** | [`stars/xiaowei/`](stars/xiaowei/) | `/star/xiaowei` | 融合写真首页、兔形玻璃菜单、双子舞台、软软互动、69 款小卡与 609 应援现场（已由 [@Gaoyi2](https://github.com/Gaoyi2)、[@guoyuchen99-ship-it](https://github.com/guoyuchen99-ship-it)、[整个长沙我是老大 (@ty5199268-gif)](https://github.com/ty5199268-gif) 共建） |
| **邦邦** | [`stars/bangbang/`](stars/bangbang/) | `/star/bangbang` | 蝶境照片大厅、一日四景、手账内页与四形态语音桌宠（已由 [@cloudy-ll](https://github.com/cloudy-ll)、[我生活费都在这了 (@cost-of-living21)](https://github.com/cost-of-living21) 共建） |
| **凯文KING** | [`stars/kevin/`](stars/kevin/) | `/star/kevin` | 复古彩漫风「扎啤帮集中！！！」、水友档案、风云榜、表情包制造厂与双向投票（已由 [@Rk1d](https://github.com/Rk1d) 共建） |
| **小爽** | [`stars/xiaoshuang/`](stars/xiaoshuang/) | `/star/xiaoshuang` | 晴空樱花日记（欢迎认领，`node dev-preview.mjs` → `/star/xiaoshuang`） |

> 同时感谢 [@gigigi-gigigi](https://github.com/gigigi-gigigi)（主站 / 数据中心 / 钱包 / 考试 / 后台视觉重设计及移动端优化）、[整个长沙我是老大 (@ty5199268-gif)](https://github.com/ty5199268-gif)（牛币中心、虚拟商城与认证考试中心），以及社区共建者 **三别**、**青椒贰拾**。

👉 详细认领方式、免数据库实时预览教程与接口字段说明请见 **[粉丝共建指南 CONTRIBUTING.md](CONTRIBUTING.md)**。

---

## 首页星图与主播专区

「我们的全家福」位于首页 `/#family`， 支持点击合影查看大图、再次点击放大及保存原图。头像沿用各分站或核心主播直播间入口。点击「星光纪念章」可打卡或取消，登录后按账号记录，游客按浏览器记录。本地只读预览不支持写入。

在首页 `/` 悬停星球查看直播摘要，手机点按星球打开底部信息卡。右上角可暂停动效。两个核心房间直达虎牙，其他星球进入对应主播站。

手机竖屏星图采用四条斜向椭圆轨道分层公转：两颗核心星球在内圈（约 30 秒一圈），三颗主播星球在中圈（约 40 秒一圈），其余五颗交错分布在外两圈（约 60 秒一圈），并随轨道远近呈现轻微近大远小与景深层次，同时自动避让名字与徽章。按住星球或查看信息卡时，星球会停下来；松手取消点按或关闭卡片后继续公转。开启系统「减少动态效果」时默认静止，可用右上角按钮恢复。

星图节点直接以主播头像作为星体球面，外圈以主播主题色描边（核心房采用金色描边与双环行星带）；开播时外圈切换为翠绿光环与脉冲环，名称圆点同步点亮翠绿指示，不再使用离线星球贴图与遮挡头像的 LIVE 标签。主播专区支持拖动、点击侧卡转正、点击右上角的上一位或下一位按钮，也可聚焦正面卡后用左右方向键切换。桌面端在卡面滚动滚轮可以旋转，移至空白处可继续滚动页面。点击正面卡进入主播站。切换「海报」和「星际探索」会沿用筛选及搜索条件。浏览器不支持视图过渡或启用了减少动态效果时直接切换布局。暂停或减少动态效果时滚轮保留页面滚动。

首页默认显示云端白天，导航栏的半圆按钮依次切换深空夜晚、跟随系统与云端白天，选择仅保存在本机。用 Ctrl / Cmd + K 打开搜索。手机菜单从底部展开，可点击遮罩或按 Esc 关闭。

星图滚出视口后暂停绘制星空和星球公转，回到首屏后恢复。新弹幕出现时，对应星球的外缘短暂亮起。直播期间，桌面星球旁最多同时出现 4 条新弹幕，手机星球间最多 2 条。暂停动效后可从快讯阅读消息。点按星图底部的快讯标签可查看最近 12 条动态。快讯复用首页快照，90 秒前的弹幕和礼物只作为历史记录。开播、下播提示显示检测到变化的快照时间。无人直播时显示休眠状态。展开快讯并点击「今日高光」后才会加载当天的弹幕峰值。点「返回快讯」恢复消息列表，分析详情可从「打开高光雷达」进入。

宇宙放映厅可按主播筛选切片，点选下方缩略图切换主画面，点击主画面打开原片。「全部切片」沿用当前主播筛选。手机菜单可直达星光应援墙（`/#supportWall`）。打开写真或合影后，点按图片可局部放大，再次点按还原。应援墙的心形按钮沿用现有点赞接口，会员重复点赞不增加计数，游客按现有规则累加。提交留言失败时保留输入内容。只有服务端确认留言已公开时，才会从发送按钮向应援墙的主播头像播放纸飞机动效。重复点赞和待审核留言不会触发庆祝动画。

## 界面预览

### 全屏动态星环主舞台（桌面端）

![牛牛宇宙全屏动态星环首页](assets/screenshots/01-hero-desktop.png)

### 核心模块一览

| 主题竖版人物海报 × 分类筛选 | 全家福纪念手卷（旧版截图） |
| :---: | :---: |
| ![主题竖版人物海报](assets/screenshots/07-home-worlds.jpg) | ![全家福纪念手卷](assets/screenshots/08-home-family.jpg) |

| B站切片分享卡 × 星光应援墙（星座筛选） | 宇宙建造者三列名册 × 共建进度 |
| :---: | :---: |
| ![星光应援墙](assets/screenshots/09-home-wall.jpg) | ![宇宙建造者名册](assets/screenshots/10-home-builders.jpg) |

| 主播独立多页内容站（法式胶片画报风格示例） | 实时数据中心（`/data`） |
| :---: | :---: |
| ![主播独立多页分站](assets/screenshots/04-star-site.png) | ![虎牙实时数据中心](assets/screenshots/05-data-board.png) |

### 移动端竖屏全幅动态星环（微信 / iPhone 适配）

<p align="center">
  <img src="assets/screenshots/06-hero-mobile.png" alt="牛牛宇宙手机端竖版动态星环首页" width="320" />
</p>

### 移动端核心模块（390px）

<p align="center">
  <img src="assets/screenshots/11-home-mobile-worlds.jpg" alt="移动端主题人物海报" width="260" />
  <img src="assets/screenshots/12-home-mobile-wall.jpg" alt="移动端星光应援墙" width="260" />
</p>

---

## 核心特性

### 1. 牛牛宇宙旗舰首页（`/`）
- **全屏动态星环主舞台**：支持桌面横屏与移动端竖屏全幅沉浸展示，实时连接虎牙 10 间直播间，支持星体公转、实时弹幕气泡、底部「此刻现场」高能礼物/弹幕快讯轨与一键点击弹卡。
- **双中心玻璃顶栏 + `⌘K` 全局搜索**：9 项导航收拢为「宇宙中心」玻璃大菜单（数据与战报 / 玩法与共建两列）与「个人中心」，配滑动药丸高亮、阅读进度条、回顶光环与移动端抽屉；底栏 5 格「今日脉搏」实时读数带均衡器律动与老板 vs 员工 KPI 拉锯条。
- **八张主题人物海报 + 云端全家福纪念册**：主播专区改为 3:4 主题色竖版人物海报（3D 倾角 / 聚光 / 主题纹样装饰），支持分类筛选与搜索；全家福在桌面端以星座连线展示成员，手机端在原版合影下方排列成员，无需横滑。
- **星光应援墙 + 星座筛选**：应援便签按主播主题色渲染并带星点迸发，顶部 8 颗主播星球 chip 可按人筛选（附条数），零条时给出空状态引导；修复旧版表单下方大块留白，墙面板桌面吸顶随滚动常驻。
- **B站切片分享卡 × 宇宙建造者**：总站长在后台维护定点 B站 UP 主白名单定时增量同步切片（已停用全站关键词盲搜；封面经 SSRF 安全拉取后由 Caddy 从 `/uploads/bili_cache/*` 静态直出，旧 `/api/bili-cover` 自动 301 重定向，孤儿缓存定期回收），主画面带播放键并直达原片；「宇宙建造者」按原贡献顺序排列头像，点选头像查看个人贡献，点击「展开完整名册」可同时浏览全部署名，展示每位建造者点亮的星球、贡献说明、commit 数、GitHub 链接与一键复制昵称，右侧共建进度面板吸顶。
- **主站闭环、同屏直播与视觉统一**：
  - **`/live-wall`**：浏览器直连虎牙多路同屏影院（1/2/4/9 屏与聚焦模式、独立多路混音与双击/右键独听、实时弹幕、双端清屏、拖拽换位/置顶、移动端极简顶栏与自动隐控，以及 `?rooms=...&layout=...&danmaku=...&density=...&quality=...` 一键分享深链），详见 [docs/live-wall.md](docs/live-wall.md)；
  - **跨页闭环与昼夜主题**：`/`、`/data`、`/live-wall`、`/wallet`、`/exam`、`/admin` 与 `/coin-admin` 互通导航与快捷检索，共用 `nn-home-theme` 昼夜主题、全站顶部通栏公告（同路径自动隐藏自链）与无 emoji 的 inline SVG 图标体系；
- **水友账号、牛币商城与认证考试**：
  - **`/wallet`**：每日签到（+5 牛币）、牛币账本、居民身份证导出、虚拟商城（20 款装扮覆盖称号 / 头像框 / 昵称色 / 勋章 4 类 + 5 款考试纪念勋章，支持免费试穿与服务端事务兑换）及隐私感知排行榜；
  - **`/exam`**：DANK1NG × Karsamzing苏弟 娱乐向双核认证考试中心（`exam-engine.mjs` + `exam-beta.mjs` 与目录外私有题库），支持 4 阶居民考试（支持可选内测密码开关，留空即向已登录水友开放）+ 第 5 阶研究生准入独立密码门禁混合题型（单选/多选/判断/填空）、16 型人格画像与 Canvas PNG 战报导出（首次通关与首次满分差额发币，重考不重复刷币）；
  - **`/coin-admin`**：总站长专属牛币账本概况、排行榜与幂等人工调账后台。
- **性能、媒体与强缓存体系**：Caddy 静态直出（`?v=*` 互斥匹配启用 **1 年 `immutable` 强缓存**、`/stars/*/assets/*` **1 天缓存**、`/uploads/*` 长期不可变直出），`media-pipeline.mjs` 异步生成 WebP 预览图与缩略图（支持静态图与动图 GIF，原图无损保留），配合 SWR 缓存、`daily_room_stats` 闭合日汇总、`analysis-control` 并发控制（并发 `2` / 排队 `8` / 等待 `5s`）与 `deploy.sh` 只读静态快照发布。

### 2. 八座视觉完全独立的多页主播分站（`stars/<slug>/`）
- 每位主播拥有独立的视觉主题与专属导航结构（目前已认领 7/8 座），默认兼容 6 大社区频道（`#/home`、`#/archive`、`#/clips`、`#/gallery`、`#/wall`、`#/submit`），同时支持贡献者在保留入口和共享功能的前提下自定义页面风格。
- **已接入的专属后端能力**：
  - 乔乔站：乔乔猫养成 / 私人房间 / 收藏 / 时光信箱 / 陪伴足迹云存档（`qiaoqiao-pet.mjs`）、每周选角投票（`qiaoqiao-week.mjs`）、私有题库每日一考与排行榜（`/api/member/quiz-question*`）；
  - 了了站：小课堂攻略草稿、送审与审核发布流（`liaoliao-guides.mjs` → `/api/liaoliao/guides`）；
  - 凯文站：每日打卡、切片点赞、梗墙与许愿池双向投票（`/api/cosmos/star/kevin/{checkin,clip-like,vote}`）及图库下载计数；
  - 鲤鱼炫站：每日一曲管理与切换接口（`/api/admin/star/liyuxuan/songs`）。

### 3. 实时虎牙数据中心（`/data`）
- **常驻采集器（`collector.mjs`）**：订阅虎牙 WebSocket 实时推送，500ms 批量事务写入 PostgreSQL 16，支持 5 分钟 Make-before-break 无缝重连、主播经验增量对齐、每日永久汇总表与明细滚动清理（`KEEP_CHAT_DAYS` 默认 30 天）。
- **5 大数据分析频道 + 个人账本**：总览与 `pg_trgm` GIN 中文弹幕检索、高光密度突刺雷达与回放、双主播 PK 与 60 天出勤热力图、欧非消费榜（活动门票/产出防双算归因 + 共享底表缓存）、每日晚报，以及 `/data#/me` 水友个人 30 天账本与虎牙弹幕验证绑定。
- **高并发低延迟**：全异步 `pg.Pool` 连接池（API 20 / Collector 6）+ SWR（Stale-While-Revalidate）后台静默刷新缓存 + Caddy 静态资源直出。

### 4. 多水友管理员 RBAC 协作后台（`/admin`）
- 基于统一 PostgreSQL 16 社区业务表，提供侧边栏 6 大工作台栏目（工作台总览、全站内容管理、B 站定点 UP 主采集、主播档案与分站、专项模块管理[了了小课堂攻略 / 鲤鱼炫每日一曲]、社区与系统设置），支持跨站真实服务端分页检索、批量下架/删除、方案 A 权限分层（多位总站长可执行物理删除与全站 24h 封 IP，分站管理员专注授权站点下架与发布）、孤儿图片与失效 B 站封面清理，详见 [docs/ADMIN-GUIDE.md](docs/ADMIN-GUIDE.md)。

---

## 目录结构

```text
.
├── stars/                     # ★ 8 座主播独立多页内容站（粉丝 Fork 魔改主目录）
│   ├── liaoliao/              #   了了（index.html / style.css / app.js / cover.jpg）
│   ├── liyuxuan/              #   鲤鱼炫
│   ├── qiaoqiao/              #   乔乔乔大王
│   ├── huashengmi/            #   花生米
│   ├── xiaowei/               #   小唯
│   ├── bangbang/              #   邦邦
│   ├── kevin/                 #   凯文KING
│   └── xiaoshuang/            #   小爽
├── public/                    # 宇宙首页、数据中心、同屏直播、钱包考试与协作后台
│   ├── cosmos.html            #   宇宙总首页（/）
│   ├── index.html             #   实时数据中心（/data）
│   ├── live-wall.html         #   浏览器直连虎牙同屏直播（/live-wall）
│   ├── wallet.html            #   牛币中心与虚拟商城（/wallet）
│   ├── exam.html              #   居民认证考试中心（/exam）
│   ├── admin.html             #   水友协作后台（/admin）
│   ├── coin-admin.html        #   牛币账本总站长后台（/coin-admin）
│   ├── star.html              #   通用保底主播分站壳页
│   ├── xiaowei-frame.html     #   小唯受控内嵌功能页模板（/stars/xiaowei/legacy/index.html）
│   └── assets/                #   公共样式脚本、member-ui.js 与 star-modules 通用套件
├── deploy/                    # Docker Compose + Caddy 配置、deploy.sh 发布脚本与运维文档
├── docs/                      # 开发地图、接口契约、数据模型、迁移记录与业务专题
├── test/ & tests/             # 单元、交互、回放与部署脚本回归测试（node --test）
├── assets/screenshots/        # README 实拍展示图
├── openspec/                  # 功能演进规范与归档
├── dev-preview.mjs            # ★ 粉丝 10 秒免数据库本地预览脚本（npm run preview）
├── db.mjs                     # PostgreSQL 16 异步连接池、建表、withTx 断连保护与索引初始化
├── server.mjs                 # Web 与 API 服务（SWR 缓存、分析调度、静态模板注入与子站哈希）
├── collector.mjs              # 虎牙 WebSocket 实时采集器（单写入者 + 心跳/日汇总/滚动清理）
├── cosmos.mjs                 # 社区后端（投稿防线、会员/牛币/考试/每日一考、凯文互动、贡献榜、B站同步）
├── exam-engine.mjs            # 双核认证考试出题、洗牌、判分与 16 型人格画像引擎
├── exam-beta.mjs              # 考试内测共享密码门禁与目录外私有题库安全加载器
├── live-wall.mjs              # 同屏直播白名单与虎牙拉流短时签名控制面
├── media-pipeline.mjs         # 上传图片异步 WebP 预览/缩略图派生管道（sharp，支持静态图与动图 GIF）
├── media-backfill.mjs         # 历史上传图片幂等无损派生回填脚本
├── qiaoqiao-pet.mjs           # 乔乔猫养成、私人房间、收藏、时光信箱与陪伴足迹云存档
├── qiaoqiao-week.mjs          # 乔乔每周选角投票模块
├── liaoliao-guides.mjs        # 了了小课堂攻略草稿、送审与审核发布模块
├── analysis-control.mjs       # 分析查询并发、排队与单句超时保护
├── runtime.mjs                # 运行时健康检查、指标采样与优雅退出辅助
├── jce.mjs / rollup.mjs / spending.mjs / migrate-pg.mjs
├── config-loader.mjs          # 直播间配置解析器（优先 DATA_DIR/config.json，生产模式禁止回退示例房）
├── config.example.json        # 直播间配置示例（复制为 config.json 使用，不提交真实列表）
├── lottery_catalog.json
├── AGENTS.md                  # ★ 仓库通用协作规则（人和 Agent 共同遵守）
├── CONTRIBUTING.md            # ★ 粉丝认领与共建指南
└── LICENSE                    # MIT License
```

---

## 快速开始

### 方式 1：只改主播独立站（10 秒免数据库预览，推荐粉丝使用）

无需 `npm install`、无需数据库，Node.js 18+ 即可直接运行：

```bash
node dev-preview.mjs
# 打开 http://127.0.0.1:3000/star/liaoliao 即可实时预览
```

### 方式 2：完整本地全栈运行

使用 Node.js 22 和本机 PostgreSQL 16。准备独立开发库和允许启用 `pg_trgm` 的本地角色。API 与采集器启动时会执行结构初始化，禁止填生产连接。下面以 Bash 为例，`LOCAL_DATABASE_URL` 由自己的本地环境提供。

```bash
npm ci
# 仅在还没有本机配置时复制，勿将真实配置提交到仓库
test -e config.json || cp config.example.json config.json
export DATABASE_URL="${LOCAL_DATABASE_URL:?请先配置本机开发库}"
export DATA_DIR="$(mktemp -d)"
node server.mjs
```

默认打开 `http://127.0.0.1:3210`。示例使用临时数据目录，需要持久化时改为仓库外的本机私有路径。调试页面、登录和投稿无需启动采集器。确实需要测试采集时，在另一个终端使用同一套开发环境和经确认的测试房间运行 `node collector.mjs`，避免重复启动。考试和每日一考需要专用题库，使用合成数据，勿把答案随前端提交。

运行测试前先看[隔离库与合成题准备](docs/DEVELOPMENT.md)。`npm test` 出现跳过时，不能据此宣称全量通过。

### 方式 3：Docker Compose 初始部署（维护者）

以下仅用于新环境，已有生产服务升级与回退按手册执行。纯文档变更无需部署应用。

完整运维、私有题库部署、`media-backfill` 与 `pg_dump` 备份说明见 [deploy/ops-README.md](deploy/ops-README.md) 及 [docs/COIN-OPERATIONS.md](docs/COIN-OPERATIONS.md)：

```bash
test -e config.json || cp config.example.json config.json
# 生产环境请填写真实直播间列表，并同步放到 ${DATA_DIR}/config.json（避免同步代码时误删；NODE_ENV=production 禁止示例房启动）
cd deploy
test -e .env || cp .env.example .env
# 编辑 .env 设置 DOMAIN、PG_PASSWORD、NNCM_EXAM_BETA_PASSWORD 等私有配置
# 并将私有题库文件放到 ${DATA_DIR}/exam-private/（不入库、不放 public/uploads）
docker compose up -d --build
```

---

## 免责声明、权利边界与下架 / 隐私申诉通道

1. **开源协议适用范围**：本仓库的 [MIT License](LICENSE) **仅适用于原创源代码**，不包含且不授予任何第三方商标、平台接口、主播肖像、粉丝二创作品、视频封面或直播公开数据的商业使用许可；相关素材与内容权益均归原权利人所有。
2. **用途限定**：本项目仅为非商业性质的粉丝社区交流与实时数据可视化技术学习项目，不提供任何商业数据售卖、代充、诱导打赏或违法违规服务；部署者需自行遵守所在地区法律法规及目标平台服务条款，合理控制请求频率。
3. **内置隐私屏蔽、版权边界与内容防线**：
   - 已绑定虎牙账号的水友可在 `/data#/me` 自助控制个人数据可见性；管理员亦可在 `/admin` 将任意 UID 加入 **「隐私隐藏名单（`hidden_uids`）」**，立即隐藏其历史弹幕、档案与榜单记录；
   - **版权合规**：仓库与服务器不托管任何版权翻唱或商用音频文件，相关曲目统一采用 B 站等原平台外链跳转；
   - 水友公开投稿内置广告/敏感词/手机号隐私拦截、一键下架及 24 小时 IP 封禁机制。
4. **侵权删除与隐私隐藏通道（24 小时内处理）**：
   - 如您是主播本人、公会、视频 UP 主、作品权利人，或不希望个人公开弹幕/送礼记录在演示站展示的水友，请通过 [GitHub Issues](https://github.com/Soonkeira/niuniuweb/issues) 提交删除或隐私隐藏申请（附上对应 UID、切片链接或素材位置），核实后将在 **24 小时内** 完成下架或永久隐藏处理。
