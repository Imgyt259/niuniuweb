# 牛牛宇宙 · NIUNIU COSMOS

一个面向直播公会与粉丝社区的 **实时直播数据看板 + 8 座可由粉丝独立 Fork 共建的主播内容站 + B站切片自动聚合 + 水友协作后台** 全栈开源项目。

> 零前端构建依赖（纯原生 ES / HTML / CSS）、**PostgreSQL 16 + `pg_trgm` GIN 中文全文检索**、**Caddy 静态直出 + SWR 后台静默刷新缓存**、Docker Compose 一键部署上线。

---

## 参与共建 · 认领主播独立站

8 位主播的专属网站全部独立存放在根目录 [`stars/`](stars/) 下，彼此完全隔离。**任意主播的粉丝都可以 Fork 本仓库，直接修改对应文件夹打造你心目中最酷的主播独立站，提交 PR 合并即可上线！**

| 主播 | 独立站源码目录 | 线上路由 | 10 秒本地预览命令 |
| :--- | :--- | :--- | :--- |
| **了了** | [`stars/liaoliao/`](stars/liaoliao/) | `/star/liaoliao` | `node dev-preview.mjs` → `/star/liaoliao`（欢迎认领） |
| **鲤鱼炫** | [`stars/liyuxuan/`](stars/liyuxuan/) | `/star/liyuxuan` | 蓝色鱼塘、锦鲤开场、漂流瓶与特别鸣谢（已由 [su颜 (@LiLiangF)](https://github.com/LiLiangF)、[@Imgyt259](https://github.com/Imgyt259) 共建） |
| **乔乔乔大王** | [`stars/qiaoqiao/`](stars/qiaoqiao/) | `/star/qiaoqiao` | 惜乔放映室 & 猫咖双主题、私人房间与放映手账（已由 [@anglan666](https://github.com/anglan666) 共建） |
| **花生米** | [`stars/huashengmi/`](stars/huashengmi/) | `/star/huashengmi` | 花生米的练舞室、星空祈愿小卡与 B 站亲唱直达（已由 [Lvvvv (@LvvvvHxH)](https://github.com/LvvvvHxH) 共建） |
| **小唯** | [`stars/xiaowei/`](stars/xiaowei/) | `/star/xiaowei` | 双子舞台、软软互动 & 唯唯豆奶小卡册（已由 [@Gaoyi2](https://github.com/Gaoyi2)、[@guoyuchen99-ship-it](https://github.com/guoyuchen99-ship-it) 共建） |
| **邦邦** | [`stars/bangbang/`](stars/bangbang/) | `/star/bangbang` | 蝶境照片大厅与一日四景（已由 [@cloudy-ll](https://github.com/cloudy-ll)、[我生活费都在这了 (@cost-of-living21)](https://github.com/cost-of-living21) 共建） |
| **凯文KING** | [`stars/kevin/`](stars/kevin/) | `/star/kevin` | 复古彩漫风「扎啤帮集中！！！」（已由 [@Rk1d](https://github.com/Rk1d) 共建） |
| **小爽** | [`stars/xiaoshuang/`](stars/xiaoshuang/) | `/star/xiaoshuang` | `node dev-preview.mjs` → `/star/xiaoshuang`（欢迎认领） |

> 同时感谢 [@gigigi-gigigi](https://github.com/gigigi-gigigi)（主站 / 数据中心 / 钱包 / 考试 / 后台视觉重设计及移动端优化）、[整个长沙我是老大 (@ty5199268-gif)](https://github.com/ty5199268-gif)（牛币中心、虚拟商城与认证考试中心），以及社区共建者 **三别**、**青椒贰拾**。

👉 详细认领方式、免数据库实时预览教程与接口字段说明请见 **[粉丝共建指南 CONTRIBUTING.md](CONTRIBUTING.md)**。

---

## 界面预览

### 全屏 60fps 动态星环主舞台（桌面端）

![牛牛宇宙全屏动态星环首页](assets/screenshots/01-hero-desktop.png)

### 核心模块一览

| 战报总览与全家福策展（Bento × New Swiss） | B站微信风格切片分享卡 × 实时应援墙 |
| :---: | :---: |
| ![战报总览与全家福](assets/screenshots/02-hub-bento.png) | ![B站切片分享卡与应援墙](assets/screenshots/03-bili-clips.png) |

| 主播独立多页内容站（法式胶片画报风格示例） | 实时数据中心（`/data`） |
| :---: | :---: |
| ![主播独立多页分站](assets/screenshots/04-star-site.png) | ![虎牙实时数据中心](assets/screenshots/05-data-board.png) |

### 移动端竖屏全幅动态星环（微信 / iPhone 适配）

<p align="center">
  <img src="assets/screenshots/06-hero-mobile.png" alt="牛牛宇宙手机端竖版动态星环首页" width="320" />
</p>

---

## 核心特性

### 1. 牛牛宇宙旗舰首页（`/`）
- **60fps 全屏动态星环主舞台**：支持桌面横屏与移动端竖屏全幅沉浸展示，实时连接虎牙 10 间直播间，支持星体公转、实时弹幕气泡、底部「此刻现场」高能礼物/弹幕快讯轨与一键点击弹卡。
- **Bento × New Swiss 宽幅工作台**：`64px` 建筑级玻璃顶栏 + `⌘K` 全局快捷跳转面板、5 格实时脉搏条、全员全家福策展与高清灯箱、**老板 vs 员工今日 KPI 实时拉锯战报**。
- **小红书双列错落主播专区**：内置 Medusa 分段筛选与实时搜索，展示每位主播实拍封面（支持后台上传覆盖）、实时流水/弹幕、站内切片/写真/留言数量徽章及三连直达入口。
- **B站切片微信风格分享卡 × 实时应援墙**：定时自动同步 B站最新及高播名场面切片（封面经 SSRF 安全拉取后由 Caddy 从 `/uploads/bili_cache/*` 静态直出，旧 `/api/bili-cover` 自动 301 重定向），卡片点击直达原片；右侧内置全站水友应援墙（已登录绑定虎牙水友自动带 `✓` 认证徽章）。
- **水友账号、牛币商城与认证考试**：
  - **`/wallet`**：每日签到、牛币账本、虚拟商城（称号 / 头像框 / 勋章）与隐私感知排行榜；
  - **`/exam`**：DANK1NG × Karsamzing苏弟 94 题娱乐向梗文化认证考试，四级逐级解锁、答题卡导航、人格画像报告（首次通关与首次满分差额发币，重考不重复刷币）；
  - **`/coin-admin`**：总站长专属牛币账本与调账后台。
- **性能与强缓存体系**：Caddy 静态直出（`?v=*` 互斥匹配启用 **1 年 `immutable` 强缓存**、`/stars/*/assets/*` **1 天缓存**、`log_skip @static`），服务端对子站全部 JS/CSS 联合哈希（`getStarDirHash`），配合 SWR 缓存、`daily_room_stats` 闭合日汇总、`analysis-control` 并发控制与 `deploy.sh` 不可变静态快照自动清理（默认保留最近 5 版）。

### 2. 八座视觉完全独立的多页主播分站（`stars/<slug>/`）
- 每位主播拥有独立的视觉主题与专属导航结构，默认内置 6 大社区频道（`#/home`、`#/archive`、`#/clips`、`#/gallery`、`#/wall`、`#/submit`），同时支持粉丝完全推倒自定义页面风格。
- **已接入的专属后端能力**：乔乔猫养成/私人房间/收藏/时光信箱会员云存档（`qiaoqiao-pet.mjs`）、凯文站每日打卡/切片点赞/梗墙与许愿池双向投票 API（`/api/cosmos/star/kevin/{checkin,clip-like,vote}`）。

### 3. 实时虎牙数据中心（`/data`）
- **零丢包常驻采集器（`collector.mjs`）**：订阅虎牙 WebSocket 实时推送，500ms 批量事务写入 PostgreSQL 16，支持 5 分钟 Make-before-break 无缝重连、主播经验增量对齐、每日永久汇总表与 60 天明细滚动清理。
- **5 大数据分析频道**：总览与 `pg_trgm` GIN 中文弹幕检索、高光密度突刺雷达、双主播 PK 与 60 天出勤热力图、欧非消费榜（活动门票/产出防双算归因 + 共享底表缓存）、每日晚报及 Canvas 2D 高清 PNG 战报导出。
- **高并发低延迟**：全异步 `pg.Pool` 连接池 + SWR（Stale-While-Revalidate）后台静默刷新缓存 + Caddy 静态资源直出。

### 4. 多水友管理员 RBAC 协作后台（`/admin`）
- 基于统一 PostgreSQL 16 社区业务表，支持多水友管理员权限隔离、实拍封面上传、公告/人设/里程碑编辑、一键触发 B站切片同步、先发后审投稿巡检（内置广告/敏感词/隐私号码拦截、一键下架与 24h IP 封禁、孤儿上传文件清理）与操作审计日志。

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
├── public/                    # 宇宙首页、数据中心、协作后台与公共模块套件
│   ├── cosmos.html            #   宇宙总首页（/）
│   ├── index.html             #   实时数据中心（/data）
│   ├── wallet.html            #   牛币中心与虚拟商城（/wallet）
│   ├── exam.html              #   居民认证考试中心（/exam）
│   ├── admin.html             #   水友协作后台（/admin）
│   ├── coin-admin.html        #   牛币账本总站长后台（/coin-admin）
│   ├── data/exam-bank.json    #   双人梗文化认证题库（94 题）
│   └── assets/                #   公共样式脚本与 star-modules 通用套件
├── deploy/                    # Docker Compose + Caddy 配置、deploy.sh 发布脚本与运维文档
├── tests/                     # 单元与回归测试（node --test）
├── assets/screenshots/        # README 实拍展示图
├── openspec/                  # 功能演进规范归档
├── dev-preview.mjs            # ★ 粉丝 10 秒免数据库本地预览脚本（npm run preview）
├── db.mjs                     # PostgreSQL 16 异步连接池、建表、withTx 断连保护与索引初始化
├── server.mjs                 # Web 与 API 服务（SWR 缓存、账本缓存、子站联合哈希）
├── collector.mjs              # 虎牙 WebSocket 实时采集器
├── cosmos.mjs                 # 社区后端（投稿防线、牛币/考试、凯文互动、贡献榜、B站同步）
├── qiaoqiao-pet.mjs           # 乔乔猫养成、私人房间、收藏与时光信箱云存档
├── analysis-control.mjs       # 分析查询并发与队列保护
├── runtime.mjs                # 运行时健康检查与优雅退出辅助
├── jce.mjs / rollup.mjs / spending.mjs / migrate-pg.mjs
├── config.example.json        # 直播间配置示例（复制为 config.json 使用，不提交真实列表）
├── lottery_catalog.json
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

要求 **Node.js >= 22** 与本地 **PostgreSQL 16**（支持 `pg_trgm` 扩展）：

```bash
npm install
cp config.example.json config.json
# 编辑 config.json 填入你要监控的公开直播间
export DATABASE_URL="postgres://niuniu:your_password@127.0.0.1:5432/niuniu"

# 终端 1：启动实时采集器（可选）
node collector.mjs

# 终端 2：启动完整 Web 与 API 服务（默认 http://127.0.0.1:3210）
node server.mjs
```

### 方式 3：Docker Compose 生产部署（内置 PostgreSQL 16 + Caddy 静态直出）

完整运维与 `pg_dump` 备份说明见 [deploy/ops-README.md](deploy/ops-README.md)：

```bash
cp config.example.json config.json
cd deploy
cp .env.example .env
# 编辑 .env 设置 DOMAIN（例如 example.com）与 PG_PASSWORD（随机强密码）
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
