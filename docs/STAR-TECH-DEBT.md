# 各主播分站已知优化项与复审跟踪清单

本清单记录全仓深度复审中发现的**分站前端待优化项**（服务器侧 P0/P1 安全与稳定性隐患已由主站 PR #78 / #79 统一兜底修复）。

- **贡献者与 AI Agent**：迭代目标分站时，请先核对下方对应分站的条目，顺手一并修复并在 PR 正文说明已勾销哪些项。
- **维护者审核**：审核分站新 PR 时，对照 [PR 审核核对表](PR-REVIEW.md) 与本清单逐条核验；确认合入并验证后，将对应项标记为已解决或移除。

---

## 1. 了了（`stars/liaoliao/` · `@LvY1NG`）

| 优先级 | 文件与位置 | 已知问题 | 验收标准 |
| :---: | :--- | :--- | :--- |
| **高** | `stars/liaoliao/index.html`（L18–89） | 首屏加载 39 个独立 CSS + 28 个独立 JS（70+ HTTP 请求），移动端首屏开销大 | 将增量编号补丁文件（`layout84`~`air988` 等）合理合并，大幅减少首屏请求数 |
| **中** | `stars/liaoliao/ambience.js`、`home.js`、`christmas.js`、`games.js` | `ambience.js`（500ms 定时器）、`home.js`（10s 定时器）、`christmas.js` 与 `games.js`（`rAF`）在后台标签页或暂停态未停止调度 | 全部补齐 `document.hidden` / `visibilitychange` 暂停与恢复逻辑，后台零空转 |
| **低** | `stars/liaoliao/index.html`（L212）、`scenes.css`、`journal.css`、`day.js`、`app.js` | 页脚链接硬编码线上域名 `https://nncm.top/`；部分资源手写 `?v=2/5/7`；残留 `window.Bangbang*` 历史命名与未用结构 | 返回主站改用相对路径 `/`；受控资源统一用 `__V_CSS__` / `__V_JS__` 或换文件名；按需清理历史死代码 |

---

## 2. 邦邦（`stars/bangbang/` · `@cloudy-ll`、`@cost-of-living21`）

| 优先级 | 文件与位置 | 已知问题 | 验收标准 |
| :---: | :--- | :--- | :--- |
| **高** | `stars/bangbang/assets/bgm/*.m4a`、`music.js` | 3 个 BGM 音频共 4.14 MB，目录内缺少可核验的开源/CC0 许可说明；`music.js` 用 `fetch` 全量拉取并解码整首 PCM 占内存较大 | 补充可核验版权许可文件（参考字体 `OFL.txt`）或改为合规外链/按需流式播放 |
| **中** | `stars/bangbang/index.html`（L45–76） | 11 个 CSS 与 16 个 JS 手写固定 `?v=`，在 Caddy 1 年 `immutable` 规则下改代码易漏改锁缓存 | 统一替换为 `?v=__V_CSS__` / `?v=__V_JS__` |
| **中** | `stars/bangbang/app.js`、`pet.js`、`christmas.js` | `app.js` `syncDay`（10s）、`christmas.js` `rAF` 缺 `document.hidden` 保护；`pet.js` `window.load` 预拉约 760 KB 桌宠图且 `hello` 400ms 轮询在失败时无退出兜底；`pet.js:602` 单引号写出字面量 `${ALL}` | 补齐后台暂停、取消首屏预拉大图、修复 `${ALL}` 为模板字符串并给轮询加失败退出 |
| **低** | `stars/bangbang/build-overture.mjs`、`build_christmas.py`、`lepidoptera.js` | 非运行构建脚本与未引用 JS 留在公开托管目录 | 移出或清理不再使用的脚本与死文件 |

---

## 3. 凯文 KING（`stars/kevin/` · `@Rk1d`）

| 优先级 | 文件与位置 | 已知问题 | 验收标准 |
| :---: | :--- | :--- | :--- |
| **高** | `stars/kevin/assets/moves.gif`、`moves.webp`、`blue-shirt.png` | `moves.gif`（4.97 MB）、`moves.webp`（762 KB）、`blue-shirt.png`（582 KB）超过仓库单图 ≤500 KB 上限 | 压缩或替换为 ≤500 KB（建议 ≤250 KB）的合规素材 |
| **中** | `stars/kevin/index.html`（L24, 28, 36–52）、`modules/member.js` | 使用 `?rev=__V_JS__` 无法命中 Caddy `query v=*`（1 年 immutable 强缓存）；`importmap` 漏掉 `modules/sources.js`；`member.js` 未带 `__V_MEMBER_UI_JS__` | 统一改用 `?v=__V_CSS__` / `?v=__V_JS__`（主站已支持递归扫描 `modules/`），补全 `importmap` |
| **低** | `stars/kevin/app.js`（L383–386）、`modules/member.js`、`ranks.js` | 60s 定时器中的 `refreshDay(d)` 在 `document.hidden` 守卫外执行；直接拼外链 `huya_avatar` 而非 `/api/avatar` 代理 | `refreshDay` 移入 `document.hidden` 判断之后；头像优先复用站内代理 |
| **已接入** | `stars/kevin/INTERACTIONS.md`、`ranks.js`、`community.js`、`app.js` | 后端 `GET /api/cosmos/star/kevin` 已接入账号级 `contributors.{boards,me}` 与登录态 `notes[].liked`，`POST /api/cosmos/wall/<id>/like` 已支持登录去重（`kevin-contributors.mjs` + `cosmos.mjs`），前端已同步渲染服务端 `n.liked` 并在切换账号时清理 | 详见 `docs/API.md` 与 `tests/kevin-contributors.test.mjs` |

---

## 4. 小唯（`stars/xiaowei/` · `@Gaoyi2`、`@guoyuchen99-ship-it`、`@ty5199268-gif`）

| 优先级 | 文件与位置 | 已知问题 | 验收标准 |
| :---: | :--- | :--- | :--- |
| **高** | `stars/xiaowei/app.js`（L452–465） | B 站封面失败时降级直连 `*.hdslb.com`，触犯生产 Caddy `img-src` CSP 策略 | 移除直连 `*.hdslb.com` 降级，统一使用站内封面缓存或本地默认封面 |
| **中** | `stars/xiaowei/legacy/app.js`（L1553, L2279） | 1 秒时钟 `setInterval` 与 30 秒场景轮询缺少 `document.hidden` 保护 | 补齐 `document.hidden` 跳过逻辑，非 `#clock` 模式不启动 1 秒定时器 |
| **中** | `stars/xiaowei/{session.js,universe.js,universe.css}`、`legacy/source-content.js` | 顶层残留约 113 KB 未引用旧脚本/样式，且 `source-content.js` 存在两份分叉副本；`app.js:510-576` 有已失效旧逻辑 | 清理未引用顶层旧文件与重复副本，避免增加目录哈希与打包体积 |
| **说明** | `public/xiaowei-frame.html` + `server.mjs` (`xwFrames`) | 内嵌页受控路由当前绑定固定参数 `v=20261221-xw5` | 禁止在 `stars/xiaowei/` 下重新放置 `legacy/index.html` 或新增其他嵌套 `.html`；升级版本须与维护者同步白名单 |

---

## 5. 花生米（`stars/huashengmi/` · `@LvvvvHxH`）

| 优先级 | 文件与位置 | 已知问题 | 验收标准 |
| :---: | :--- | :--- | :--- |
| **高** | `stars/huashengmi/app.js`（L1847–1853） | 页面启动拉取全量 `/api/cosmos/home` 却读取不存在的 `site_visits.total_uv`（后端实际字段为 `site_stats.total_uv`），既恒为 0 又徒增首页热接口请求 | 移除不必要的全量首页拉取，或按需读取正确的 `site_stats.total_uv` |
| **中** | `stars/huashengmi/studio.js`（L7–12）、`index.html`（L1106）、`cards-plus.js`（L207–234） | `studio.js` 懒加载模块手写固定 `?v=` 哈希；`<video id="petDanceVid">` 缺 `preload="metadata"`；3D 卡片自动旋转 `rAF` 缺 `document.hidden` 暂停 | 懒加载版本改为复用页面注入的 `__V_JS__`；补齐 `<video preload="metadata">` 与 `rAF` 后台暂停 |

---

## 6. 鲤鱼炫（`stars/liyuxuan/` · `@LiLiangF`、`@Imgyt259`）

| 优先级 | 文件与位置 | 已知问题 | 验收标准 |
| :---: | :--- | :--- | :--- |
| **高** | `stars/liyuxuan/pond.js`（L405–449）、`index.html`（L71）、`app.js`（L119–125） | 鱼塘全屏 Canvas `rAF` 循环未监听 `document.hidden` / `visibilitychange`；`<audio id="lyGlobalAudio">` 设为 `preload="metadata"` 且启动即调 `audioEl.load()` 预拉 MP3 | 后台标签页暂停鱼塘 Canvas `rAF`；音频改 `preload="none"` 且仅在用户点击播放后加载 |
| **低** | `stars/liyuxuan/intro.js`、`check-pr-scope.sh`、`HANDOFF.md` | `intro.js`（21.6 KB）未被任何页面引用；开发脚本与交接草稿暴露在公开静态目录 | 清理未引用脚本，避免非运行文件留在公开静态树 |

---

## 7. 乔乔乔大王（`stars/qiaoqiao/` · `@anglan666`、`@qwerf3463`）

| 优先级 | 文件与位置 | 已知问题 | 验收标准 |
| :---: | :--- | :--- | :--- |
| **中** | `stars/qiaoqiao/room.js`（L297）、`click-effect.js`、`tiger-pc.js` | 房间打开时 15s 时钟 `setInterval` 缺 `document.hidden` 守卫；个别图片手写 `?v=`；`index.html` 多处 CSS 标签写 `?v=__V_JS__`（建议统一为 `__V_CSS__`） | 补齐 `room.js` 后台暂停；整理 CSS 版本占位符（注：`tiger-pc.js` 后台自动放音已在 PR #78 修复，`daily-quiz.js` 429/503 提示与 `member-ui.js` 版本化已在 PR #79 修复） |

---

## 8. 小爽（`stars/xiaoshuang/` · 待认领）

| 优先级 | 文件与位置 | 已知问题 | 验收标准 |
| :---: | :--- | :--- | :--- |
| **低** | `stars/xiaoshuang/index.html`、`app.js` | 静态资源缺 `?v=__V_CSS__` / `?v=__V_JS__` / `?v=__V_LOGO__`；`app.js:112` 空 `.catch()` 加载失败无降级提示；顶栏缺 `/data#/room/31460449` 直达入口；存在未用 `<dialog id="submitDialog">` | 认领改版时统一补齐版本占位符、失败提示与房间数据入口 |
