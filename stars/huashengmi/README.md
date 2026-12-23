# 花生米的练舞室（`stars/huashengmi/`）

这是牛牛宇宙的主播「花生米」独立站。线上入口为 `/star/huashengmi`，对应虎牙房间 `31456621`，顶部保留返回牛牛宇宙首页（`/`）与实时数据档案（`/data#/room/31456621`）入口。

在仓库根目录运行 `node dev-preview.mjs`，访问 `http://127.0.0.1:3000/star/huashengmi` 即可免数据库本地预览。

## 访问入口与深链

| 页面 / 入口 | Hash 路径 | 说明 |
| --- | --- | --- |
| 首页（V2 开场封面 → 练舞室主页） | `/star/huashengmi` 或 `#/home` | 首次进入展示全屏开场封面（暖纸纤维底纹、临界阻尼飘落元素、实时开播状态与按北京时间累计的相伴天数）；点击或上滑揭幕进入练舞室主页 |
| 米米米米米（档案与黑话百科） | `#/archive`、`#/memes` | 主播档案、里程碑与直播间黑话词典搜索 |
| 复古电视放映室（名场面切片） | `#/clips` | B 站自动同步与水友投稿切片浏览、筛选与外链播放 |
| 星光拍立得馆（写真与二创） | `#/gallery` | 壁纸与二创展厅（支持灯箱预览与咕卡工坊 DIY） |
| 毛绒表情包贴纸袋 | `#/stickers` | 表情包浏览、点赞与一键复制 |
| 游乐厅 | `#/arcade` | 星空祈愿小卡、咕卡工坊、舞台榜 / 虎牙弹幕热词榜、**「花生米大战僵尸 · 练舞院守卫记」**塔防小游戏 |
| 米崽来信邮局（应援墙） | `#/wall` | 公开应援留言浏览、点赞与首页飘屏 |
| 水友投喂站（投稿） | `#/submit`（支持 `?kind=clip\|gallery\|meme\|sticker`） | 接入主站统一投稿与审核流程 |

直达子路由（如 `#/clips`、`#/arcade`、`#/wall` 等）不会闪现开场封面；封面期间会临时静默桌宠、飘屏与入站欢迎原声且不覆写用户偏好，点击/滑动揭幕进入首页后立即自动播放欢迎原声并恢复桌宠与飘屏。

## 共享能力与本机数据边界

- **主站共享能力**：会员登录态通过 `profile.js` 调用同源 `/api/member/me` 读取，页面共享互动复用 `/assets/star-modules.js` 及既有投稿/点赞/下载接口，未另建账号或投稿系统。
- **仅存本机的数据**：毛绒桌宠状态、星空祈愿小卡进度、舞台榜排序、统一每日打卡记录（首页打卡与小卡签到共用北京时间口径）以及「花生米大战僵尸」通关/图鉴进度均保存在当前浏览器的 `localStorage` 中（登录水友通过 `profile.js` 按会员 ID 做前端键名隔离，首次登录可选择认领一次本机游客档案，但**不等于服务端云存档**，换设备可通过存档码导入导出，清理站点数据不会自动同步）。

## 调用的接口与降级表现

- **读取接口**：
  - `GET /api/cosmos/star/huashengmi`：加载主播档案、直播状态、切片、画廊、表情包、黑话与应援墙（仅在 `#/home` 且页面可见时每 60 秒轮询刷新）。
  - `GET /api/highlights?room=31456621&range=<today|yesterday|7d|30d>&limit=40&sort=peak` 与 `GET /api/room/31456621?range=...`：驱动游乐厅虎牙弹幕热词榜与活跃水友展示（仅四档：今日 / 昨日 / 近 7 天 / 近 30 天）。
  - `GET /api/member/me`：读取当前水友登录态以区分本机档案命名空间。
- **写入与互动接口**：
  - `POST /api/cosmos/submit/{wall,clip,gallery,meme}`：公开留言、切片（含 B 站亲唱与语音切片投稿，提交即公开为切片，管理员精选后收入对应专属列表）、图库与黑话投稿，统一进入主站审核与限流防线。
  - `POST /api/cosmos/{wall|gallery}/<id>/like`：留言与图库点赞。
  - `POST /api/cosmos/star/huashengmi/checkin`：打卡请求若后端未启用则自动降级为本机记录，不阻塞前端体验。
- **失败与空状态**：
  - 各列表分区（黑话、切片、图库、表情包、应援墙）在空数据时展示专属空状态与投稿引导；
  - 弹幕热词榜支持部分接口失败时的降级展示与错误提示；
  - B 站封面统一走站内缓存路径，加载失败回退本地封面，不直连第三方图床。

## 资源许可与缓存版本

- **模块与缓存**：
  - 入口 [index.html](index.html) 内的站点 CSS/JS 与 `<script type="importmap">`（涵盖 `pvz/src/**` 全部 11 个 ESM 子模块）统一使用 `?v=__V_CSS__` / `?v=__V_JS__`，复用主站 `getStarDirHash` 递归目录哈希，避免在 1 年 `immutable` 强缓存下发生新旧脚本版本撕裂。
  - `studio.js` 懒加载子模块自动继承页面注入的 `__V_JS__` 版本号；`pvz/styles/game.css` 通过 `data-css` 携带 `?v=__V_CSS__` 注入 Shadow DOM。
  - 「花生米大战僵尸」采用 Shadow DOM 按需挂载，关闭弹窗即执行 `destroy()` 并清理挂载节点；暂停或切到后台（`document.hidden`）时立即停止 `requestAnimationFrame`。
- **素材与许可**：
  - `assets/` 下图片均为 WebP/JPG 且单张 ≤ 500 KB；`<video id="petDanceVid">` 使用 `preload="metadata"` 按需播放；
  - 「花生米大战僵尸」全部画面为纯原生 SVG 绘制，音效由 `pvz/src/audio/sfx.js` 基于 Web Audio API 实时合成，无外部脚本依赖与版权音频文件；
  - 若原地替换 `assets/` 中的图片或媒体文件，请同步修改文件名或受控版本号。

## 维护与验收方法

1. **语法、回归测试与差异检查**：
   - 对 `stars/huashengmi/` 下全部 `.js` 文件执行 `node --check`；
   - 运行分站自动回归测试 `node --test stars/huashengmi/regression.test.mjs`（纯虚构夹具，不向线上写入）；
   - 执行 `git diff --check upstream/main...HEAD` 确认无格式告警，且单站 PR 仅修改 `stars/huashengmi/` 目录。
2. **双端预览与核心路径实测**：
   - 在仓库根目录运行 `node dev-preview.mjs`，使用桌面端（`1440px`）与手机端（`390px`）打开 `http://127.0.0.1:3000/star/huashengmi`：
     - 验证开场封面入场动画、封面停留与局部按钮点击时不触发欢迎声、封面打开时焦点不穿透背景、点击/上滑揭幕进入主页后立即播放入站欢迎原声，以及直达 `#/clips`、`#/gallery`、`#/wall`、`#/arcade` 不闪现封面且不误播欢迎声；
     - 在 `#/arcade` 打开「花生米大战僵尸」剧场弹窗，确认 Network 面板中 `game.css` 与全部 11 个 `pvz/src/**` 模块均携带统一 `?v=` 返回 `200`，样式加载失败显示重试且不挂载破损画面，暂停或切后台后无 `rAF` 空转，关闭弹窗后 Shadow DOM 清空；
     - 切换弹幕热词榜时间范围（今日 / 昨日 / 近 7 天 / 近 30 天），确认桌面端与手机端均无横向溢出与控制台报错。
   - 涉及登录、投稿与审核的写入场景，须按根目录 [README.md](../../README.md) 启动本地全栈环境与独立 PostgreSQL 验证。
