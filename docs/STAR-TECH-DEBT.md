# 各主播分站已知优化项与复审跟踪清单

本清单记录全仓深度复审中发现的**分站前端待优化项**（服务器侧 P0/P1 安全与稳定性隐患已由主站 PR #78 / #79 统一兜底修复）。

- **贡献者与 AI Agent**：迭代目标分站时，请先核对下方对应分站的条目，顺手一并修复并在 PR 正文说明已勾销哪些项。
- **维护者审核**：审核分站新 PR 时，对照 [PR 审核核对表](PR-REVIEW.md) 与本清单逐条核验；确认合入并验证后，将对应项标记为已解决或移除。

---

## 1. 了了（`stars/liaoliao/` · `@LvY1NG`）

| 优先级 | 文件与位置 | 已知问题 | 验收标准 |
| :---: | :--- | :--- | :--- |
| **发布期已收口** | `stars/liaoliao/index.html`（L18–89） | 源码保持零构建原样；发布期 `deploy/build-dist.mjs` 自动将多份本地 CSS/JS 合并压缩为带内容哈希的 `.br/.gz` 产物 | 后续源码侧可按需逐步整理补丁文件 |
| **部分解决** | `stars/liaoliao/ambience.js`、`home.js`、`christmas.js`、`games.js` | `ambience.js`、`home.js`、`pet.js`、`christmas.js` 已补齐 `document.hidden` / `visibilitychange` 暂停与恢复；`games.js` 内部计时与 `rAF` 仍待后续核查收口 | 补齐剩余 `games.js` 后台暂停逻辑，实现全站后台零空转 |
| **低** | `stars/liaoliao/index.html`（L207）、`scenes.css`、`journal.css`、`day.js`、`app.js` | 页脚链接硬编码线上域名 `https://nncm.top/`；部分资源手写 `?v=2/5/7`；代码沿用 `window.Bangbang*` 历史命名（当前仍在实际调用，非死代码） | 返回主站改用相对路径 `/`；受控资源统一用 `__V_CSS__` / `__V_JS__` 或换文件名 |

---

## 2. 邦邦（`stars/bangbang/` · `@cloudy-ll`、`@cost-of-living21`）

| 优先级 | 文件与位置 | 已知问题 | 验收标准 |
| :---: | :--- | :--- | :--- |
| **已解决** | `stars/bangbang/assets/bgm/*.m4a`、`music.js` | `LICENSE.txt` 已覆盖全部 3 首音频 CC0 1.0 来源；`music.js` 已改为 `<audio preload="none">` 流式播放，移除全量 `decodeAudioData` PCM 解码 | 保持流式播放与许可文件同步维护 |
| **中（发布期兜底）** | `stars/bangbang/index.html` | 40 处静态引用手写固定 `?v=`（发布期 `deploy/build-dist.mjs` 会重算为内容哈希，但本地源码仍易误漏） | 后续统一替换为 `?v=__V_CSS__` / `?v=__V_JS__` |
| **部分解决** | `stars/bangbang/app.js`、`pet.js`、`christmas.js` | `app.js`、`pet.js`、`christmas.js` 已补齐 `document.hidden` 保护、`hello` 轮询上限退出与 `${ALL}` 模板修复；`pet.js` 仍含 `new Image()` 预拉图 | 后续移除首屏预拉大图 |
| **低** | `stars/bangbang/build-overture.mjs`、`build_christmas.py`、`lepidoptera.js` | 两个离线生成脚本与 1 个未被任何页面引用的 `lepidoptera.js` 留在源码目录（线上已由 `build-dist.mjs` 与 `Caddyfile` 拦截脚本） | 移出或清理不再使用的死文件与离线脚本 |

---

## 3. 凯文 KING（`stars/kevin/` · `@Rk1d`）

| 优先级 | 文件与位置 | 已知问题 | 验收标准 |
| :---: | :--- | :--- | :--- |
| **已解决** | `stars/kevin/assets/`、`index.html`、`app.js`、`modules/member.js` | 单图体积全部已压至 500 KB 内（`moves.gif` 461 KB、`moves-preview.webp` 498 KB、`blue-shirt.webp` 349 KB）；`index.html` 已改用 `?v=__V_CSS__` / `?v=__V_JS__` 且 `importmap` 含 `sources.js`；`app.js` 中 `refreshDay(d)` 已放入 `document.hidden` 守卫后 | 保持后续新增素材 ≤ 500 KB |
| **已接入** | `stars/kevin/INTERACTIONS.md`、`ranks.js`、`community.js`、`app.js` | 后端 `GET /api/cosmos/star/kevin` 已接入账号级 `contributors.{boards,me}` 与登录态 `notes[].liked`，`POST /api/cosmos/wall/<id>/like` 已支持登录去重（`kevin-contributors.mjs` + `cosmos.mjs`），前端已同步渲染服务端 `n.liked` 并在切换账号时清理 | 详见 `docs/API.md` 与 `tests/kevin-contributors.test.mjs` |

---

## 4. 小唯（`stars/xiaowei/` · `@Gaoyi2`、`@guoyuchen99-ship-it`、`@ty5199268-gif`）

| 优先级 | 文件与位置 | 已知问题 | 验收标准 |
| :---: | :--- | :--- | :--- |
| **已解决** | `stars/xiaowei/app.js`、`legacy/app.js`、顶层旧脚本 | B 站封面已统一走同源 `/api/bili-cover` 缓存并由 `tests/xiaowei-compat.test.mjs` 守门；时钟/场景轮询已加可见性保护；顶层未引用旧文件 `session.js`、`universe.js`、`universe.css` 已清理 | 持续由 `tests/xiaowei-compat.test.mjs` 回归校验 |
| **说明** | `public/xiaowei-frame.html` + `server.mjs` (`xwFrames`) | 内嵌页受控路由当前受白名单版本参数约束 | 禁止在 `stars/xiaowei/` 下重新放置 `legacy/index.html` 或新增其他嵌套 `.html`；升级版本须与维护者同步白名单 |

---

## 5. 花生米（`stars/huashengmi/` · `@LvvvvHxH`）

| 优先级 | 文件与位置 | 已知问题 | 验收标准 |
| :---: | :--- | :--- | :--- |
| **已解决** | `stars/huashengmi/app.js`、`studio.js`、`index.html`、`cards-plus.js` | 已移除不必要的全量 `/api/cosmos/home` 与 `site_visits` 读取；`studio.js` 动态复用页面版本参数；`<video id="petDanceVid">` 已设 `preload="metadata"`；`cards-plus.js` 已补齐 `document.hidden` / `visibilitychange` 暂停 | 保持后续模块与视频属性规范 |
| **低** | `stars/huashengmi/regression.test.mjs` | 单元测试脚本放在分站目录内（线上已被 `build-dist.mjs` 与 `Caddyfile` 拦截） | 后续可迁入根目录 `tests/` |

---

## 6. 鲤鱼炫（`stars/liyuxuan/` · `@LiLiangF`、`@Imgyt259`、`@gigigi-gigigi`）

| 优先级 | 文件与位置 | 已知问题 | 验收标准 |
| :---: | :--- | :--- | :--- |
| **已解决** | `stars/liyuxuan/pond.js`、`index.html`、`app.js` | `<audio id="lyGlobalAudio">` 已设 `preload="none"` 且按需加载；`pond.js` 与 `app.js` 已补齐 `document.hidden` / `visibilitychange` 暂停；PR #121 进一步加入木板 `IntersectionObserver` 离屏暂停、切片 20 条分批加载与池塘按互动/静置降频 | 保持后台零空转与按需加载 |
| **低** | `stars/liyuxuan/intro.js`、`check-pr-scope.sh`、`HANDOFF.md` | `intro.js` 未被入口页面引用，辅助脚本与交接草稿留在源码目录（线上已被 `build-dist.mjs` 与 `Caddyfile` 拦截） | 后续按需清理非运行文件 |

---

## 7. 乔乔乔大王（`stars/qiaoqiao/` · `@anglan666`、`@qwerf3463`）

| 优先级 | 文件与位置 | 已知问题 | 验收标准 |
| :---: | :--- | :--- | :--- |
| **部分解决** | `stars/qiaoqiao/room.js`、`click-effect.js`、`tiger-pc.js` | `room.js` 已补齐 `document.hidden` 守卫与回屏刷新，`index.html` CSS 标签已统一为 `?v=__V_CSS__`；个别图片手写 `?v=` 仍待后续收口 | 后续统一剩余静态图片版本策略 |

---

## 8. 小爽（`stars/xiaoshuang/` · 待认领）

| 优先级 | 文件与位置 | 已知问题 | 验收标准 |
| :---: | :--- | :--- | :--- |
| **部分解决** | `stars/xiaoshuang/index.html`、`app.js` | `style.css` 与 `app.js` 已补齐 `?v=__V_CSS__` / `?v=__V_JS__`，`app.js` 已补齐可见离线错误提示与重试按钮；顶栏 `/data#/room/31460449` 入口、`/assets/member-ui.js` 接入与未用 `<dialog id="submitDialog">` 待认领完善 | 认领改版时补齐房间数据入口与会员入口 |
