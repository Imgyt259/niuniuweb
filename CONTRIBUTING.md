# 参与共建 · 粉丝认领主播独立站指南

欢迎为 **牛牛宇宙（NIUNIU COSMOS）** 贡献创意与代码！

本项目将 8 位主力主播的独立主页完全解耦为根目录 [`stars/`](stars/) 下的 8 个独立文件夹。无论你是想**整体重做某位主播的独立站视觉风格、增加专属互动彩蛋，还是优化某个页面的排版细节**，你只需要 Fork 仓库、专注修改对应主播的文件夹并提交 Pull Request，站长审核合并后即可直接上线！

---

## 1. 认领你的主播目录

| 主播 | 专属目录 | 线上访问路径 | 当前视觉基调 |
| :--- | :--- | :--- | :--- |
| **了了** | [`stars/liaoliao/`](stars/liaoliao/) | `/star/liaoliao` | 法式胶片画报站（欢迎认领） |
| **鲤鱼炫** | [`stars/liyuxuan/`](stars/liyuxuan/) | `/star/liyuxuan` | 蓝色鱼塘、锦鲤开场、漂流瓶与特别鸣谢（已由 [su颜 (@LiLiangF)](https://github.com/LiLiangF)、[@Imgyt259](https://github.com/Imgyt259) 共建） |
| **乔乔乔大王** | [`stars/qiaoqiao/`](stars/qiaoqiao/) | `/star/qiaoqiao` | 惜乔放映室 & 乔乔猫咖双主题、私人房间与放映手账（已由 [@anglan666](https://github.com/anglan666) 共建） |
| **花生米** | [`stars/huashengmi/`](stars/huashengmi/) | `/star/huashengmi` | 花生米的练舞室、星空祈愿小卡与 B 站亲唱直达（已由 [Lvvvv (@LvvvvHxH)](https://github.com/LvvvvHxH) 共建） |
| **小唯** | [`stars/xiaowei/`](stars/xiaowei/) | `/star/xiaowei` | 双子舞台、软软互动 & 唯唯豆奶小卡册（已由 [@Gaoyi2](https://github.com/Gaoyi2)、[@guoyuchen99-ship-it](https://github.com/guoyuchen99-ship-it) 共建） |
| **邦邦** | [`stars/bangbang/`](stars/bangbang/) | `/star/bangbang` | 蝶境照片大厅与一日四景（已由 [@cloudy-ll](https://github.com/cloudy-ll)、[我生活费都在这了 (@cost-of-living21)](https://github.com/cost-of-living21) 共建） |
| **凯文KING** | [`stars/kevin/`](stars/kevin/) | `/star/kevin` | 复古彩漫风「扎啤帮集中！！！」（已由 [@Rk1d](https://github.com/Rk1d) 共建） |
| **小爽** | [`stars/xiaoshuang/`](stars/xiaoshuang/) | `/star/xiaoshuang` | 晴空樱花日记（欢迎认领） |

每个主播目录包含完全独立的以下文件（你也可以在该目录内自由新增本地静态资源）：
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

> 如需测试本地投稿写入或协作后台，可运行 `npm install && node server.mjs`（需 Node.js >= 22.5）。

---

## 3. 前端可用接口速查

在你的 `stars/<slug>/app.js` 中，可以直接请求以下同源接口，自由设计任何页面结构与动效：

### 获取该主播全部数据：`GET /api/cosmos/star/<slug>`

返回核心字段：
- `star`：主播档案（`slug`、`room_id`、`name`、`badge_name`、`role`、`category`、`huya_url`、`avatar_proxy`、`cover_url`、`tagline`、`bio`、`announcement`、`tags`、`notices`、`persona`、`milestones`、`live: { live_status, live_seconds, share_pct, chats }`）
- `clips`：B站自动同步与水友投稿切片列表（`title`、`description`、`url`、`cover_url`、`duration`、`platform`、`author_nick`、`play_count`）
- `gallery` / `wallpapers` / `stickers` / `fanart`：写真壁纸、表情包与二创作品列表
- `memes`：直播间黑话词典列表（`term`、`meaning`、`category`、`example`）
- `notes`：应援墙便签列表（`id`、`nick`、`content`、`pinned`、`likes`、`member_verified`）

> 提示：
> - 全站已切换为「水友登录 + 弹幕认证」机制，自定义留言表单**不要**再收集未认证的 `huya_uid` 输入框；已绑定虎牙的登录水友提交后后端会自动标记 `member_verified = 1`。
> - 公开留言提交接口为 `POST /api/cosmos/submit/wall`（注意参数名是 `star_slug`，不是 `star`）；切片 / B 站链接投稿为 `POST /api/cosmos/submit/clip`（同样使用 `star_slug`）。
> - 凯文站已启用可选互动统计（`GET /api/cosmos/star/kevin` 返回 `interactions`；写接口 `/checkin`、`/clip-like`、`/vote` 仅在服务端显式返回 `writable: true` 时调用）。

### 首页直达子路由与保底模块约定

宇宙首页（`/`）会直接跳转到主播独立站的以下 Hash 子路由：
- `#/home`（或无 hash）：主播定制首页
- `#/wall`：应援墙（首页底部应援留言卡会直接跳到这里）
- `#/gallery`：写真画廊（首页画廊灯箱会直接跳到这里）
- `#/clips`：名场面切片库
- `#/archive`：档案与黑话百科
- `#/submit`：水友投稿页

如果首版 PR 只重做了首页，未定制的子页面会自动复用 `/assets/star-modules.css` & `/assets/star-modules.js` 作为保底模板，功能不受影响；如果希望从首页点进所有子页都保持视觉风格完全统一，可以在首版或后续接力 PR 中一并定制对应子页。

### 公共复用模块（可选）

如果不想从零手写图库灯箱、梗百科折叠、B站分享卡或投稿表单，可以直接在 `index.html` 引入公共套件：
- `/assets/star-modules.css` & `/assets/star-modules.js`（自动继承你页面里的 `--sm-*` CSS 变量主题色）
- 当然，你也可以**完全不用公共套件，100% 从零打造属于这位主播的独特网站**！

---

## 4. 提交 Pull Request 规范

为了方便站长快速审核并安全合并上线，请遵守以下约定：

1. **基于最新 `main` 切分支，只改目标目录**：提 PR 前请先同步最新 `main`（避免夹带旧 PR 历史提交产生冲突）。主播独立站 PR **只修改 `stars/<slug>/` 目录内的文件**，不要误改后端（`server.mjs` / `cosmos.mjs` / `db.mjs`）、部署配置（`deploy/`）或其他主播目录。已有人共建过的主播站同样欢迎接力迭代，只需在 `card.json` 的 `builders` 数组末尾追加自己的署名即可。
2. **安全、隐私与版权合规**：
   - 不要引入来源不明的第三方外链 `<script>`（生产 CSP 仅放行同源脚本，不要依赖未放行的 `blob:` 视频地址或第三方 iframe 播放器）；
   - 所有动态渲染的文本（昵称、留言、标题、弹幕）必须做 HTML 转义，防止 XSS；
   - **版权红线**：禁止在仓库或服务器托管版权翻唱、商用 BGM 等音频文件（如 `.mp3` / `.wav`），歌曲与长音频统一收录 B 站等原平台外链（`target="_blank"` 新标签跳转）；
   - 不要提交任何个人密钥、服务器地址或大体积冗余素材。
3. **性能、缓存与媒体约定**：
   - **图片**：优先使用 WebP/JPG，单张建议 `≤250KB`、上限 `500KB`；非首屏图片使用 `loading="lazy" decoding="async"`；
   - **严禁首屏全量预载**：禁止在页面启动时批量预载整个图库/卡册或通过 `fetch` 预拉取视频文件；
   - **视频**：本地短视频必须编码为全浏览器通用的 **H.264（`avc1` + `yuv420p` + `aac` + `faststart`）**，切勿提交 H.265 / `hvc1`（桌面浏览器容易无法解码）；使用原生 `<video preload="metadata">` 按需流式播放（HTTP Range）；
   - **强缓存与版本号**：生产 Caddy 对带 `?v=*` 的静态资源启用 **1 年 `immutable` 强缓存**、对 `/stars/*/assets/*` 启用 **1 天缓存**。引用子站自有 CSS/JS 推荐使用 `?v=__V_JS__` / `?v=__V_CSS__`（服务端会自动对 `stars/<slug>/` 下全部 JS/CSS 联合计算目录哈希，改任意文件都会自动换新）；若原地替换图片/视频/字体，请同步修改文件名或 `?v=` 参数。
4. **兼容性与体验**：
   - 保持桌面端（`1440px`）与手机端（`390px`）均无横向溢出；
   - 保留顶部返回牛牛宇宙首页（`/`）与实时数据档案（`/data#/room/<room_id>`）的清晰入口。
5. **附上预览截图与自查**：在 PR 描述里贴上桌面端 + 手机端预览截图；提交前跑通 `node --check` 与 `git diff --check`，审核通过后站长会第一时间合并部署上线！
