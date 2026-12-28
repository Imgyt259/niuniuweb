# 鲤鱼炫个人站与星梅互动馆交接

2026 年 12 月 29 日，北京时间。[换机步骤](LIYUXUAN-MIGRATION.md)和[星梅手册](XINGMEI.md)均已更新。

**继续开发请打开[个人 Fork 站点分支](https://github.com/Imgyt259/niuniuweb/tree/codex/liyuxuan-xingmei-site/stars/liyuxuan)。** 本交接分支也包含相同的站点源码，以及单独可运行的 [V3 原型](xingmei/index.html)和规则测试。默认分支未改。站点已接入星梅，生产环境未部署。

| 版本 | 自适应入口 | 桌面端 1440 × 900 | 移动端 390 × 844 |
| --- | --- | --- | --- |
| 站点集成版 `9733d17` | [池面](https://imgyt259.github.io/niuniuweb/?v=pond-9733d17#/home)、[星梅前厅](https://imgyt259.github.io/niuniuweb/?v=pond-9733d17#/xingmei) | [桌面星梅](https://imgyt259.github.io/niuniuweb/desktop/?v=pond-9733d17#/xingmei) | [移动星梅](https://imgyt259.github.io/niuniuweb/mobile/?v=pond-9733d17#/xingmei) |
| #124 修复版 `6ec7ab4` | [评审池面](https://imgyt259.github.io/niuniuweb/review-6ec7ab4/?v=pond-6ec7ab4#/home) | [桌面评审版](https://imgyt259.github.io/niuniuweb/review-6ec7ab4/desktop/?v=pond-6ec7ab4) | [移动评审版](https://imgyt259.github.io/niuniuweb/review-6ec7ab4/mobile/?v=pond-6ec7ab4) |

### 版本和检查

- [PR #124](https://github.com/Soonkeira/niuniuweb/pull/124) 的来源分支是 `codex/liyuxuan-pages-remix`。评审修复提交 `e7c4d99`，同步上游 `aff2b82` 后为 `6ec7ab4`。PR 正文含复测证据和独立预览，核对时仍开放。改动限定在鲤鱼炫站点的 36 个文件。星梅独立维护。
- [集成提交 9733d17](https://github.com/Imgyt259/niuniuweb/tree/9733d17f820589a0045c850c52c64c26a5884f00/stars/liyuxuan) 在修复版基础上加入顶栏月梅图标、小炫导航、双阁九个地址和六项玩法。保留金鲤开场、跨页顶栏、同一写真相框、小炫、五个内页和旧深链。没有恢复旧木板或每日一曲。说明见[站点 README](../../stars/liyuxuan/README.md)。
- [Pages e6a5a25](https://github.com/Imgyt259/niuniuweb/commit/e6a5a252ea0244f9a571cc7d5580af963ab22312) 更新预览。根目录为集成站，`review-6ec7ab4/` 为评审版，桌面和手机分别有对应入口。只读快照禁用写入。六个入口和九项资源已在线比对，均为 HTTP 200 且内容一致。
- 独立 V3 的提交是 `047292d`。交接分支在 `2bcc079` 同步站点。换机后运行 `node --test docs/liyuxuan/xingmei.test.mjs`，并复核原仓库、工作树和实际 PR 状态。两个版本的数字和规则对照见[星梅手册](XINGMEI.md)。
- 未新增登录、投稿、接口、数据库、运维或采集配置。原仓库合并、部署及贡献榜记录均需另行确认。旧工作树未提交内容留在原机，换机包不含凭据、私有配置或这些草稿。

### 继续上次工作

请先读根 AGENTS.md、docs/README.md、CONTRIBUTING.md、.github/PULL_REQUEST_TEMPLATE.md、stars/liyuxuan/AGENTS.md 和站点 README，再读 docs/liyuxuan 下的 HANDOFF.md、XINGMEI.md 与 LIYUXUAN-MIGRATION.md。核对工作树、原仓库 main、个人 Fork 四条分支及 PR #124 的最新评审。星梅已在 codex/liyuxuan-xingmei-site 的 stars/liyuxuan 中接入，独立 V3 在交接分支的 docs/liyuxuan/xingmei/index.html。保留双阁、天秤座、金鲤聚字、常驻顶栏、同一相框、小炫和五个内页，不恢复旧木板或每日一曲。保留未提交内容，按本次指定范围继续。未经另行授权不推送、评论、合并、部署或写贡献榜。

<details>
<summary>2026 年 12 月 28 日交接档案，分支状态、待办与链接仅记录当时情况</summary>

## 当时的接续点

上次对话在星梅 V3 离线复测和分层素材交付时中断。五景、两套构图、可操作的签筒和牌组已留下源码。本次已找回并核对分层文件，补测桌面、手机模拟和单文件离线版。**继续星梅请从本目录的 V3 开始**，下一步看道具与底图衔接、动效和小炫反馈。正式站还没有星梅入口。另有一件独立的事需要处理，PR #124 收到了两项阻断意见，详见第 3 节。

| 想做的事 | 去哪里 | 当前边界 |
| --- | --- | --- |
| 接着做星梅 | 克隆 `codex/liyuxuan-xingmei-handoff`，直接用浏览器打开 `docs/liyuxuan/xingmei/index.html` | 与同目录的 `images/` 一起保留。GitHub 文件页只显示源码。无需运行 API、数据库或安装依赖 |
| 修复现有站点 PR | [codex/liyuxuan-pages-remix](https://github.com/Imgyt259/niuniuweb/tree/codex/liyuxuan-pages-remix) 的独立工作树 | PR 头 `444f9ad`，最后站点功能提交 `f29cfbf`。不要把交接分支整体合回 PR |
| 看对外演示 | [自适应](https://imgyt259.github.io/niuniuweb/?v=pond-f29cfbf#/home) · [桌面](https://imgyt259.github.io/niuniuweb/desktop/?v=pond-f29cfbf) · [手机](https://imgyt259.github.io/niuniuweb/mobile/?v=pond-f29cfbf) | `gh-pages` 停在 `67cf576`，仅展示鱼塘与五个内页。参数用于标识资源版本，无法固定历史发布 |
| 查生产与合并状态 | [原仓库](https://github.com/Soonkeira/niuniuweb) 与 [#124](https://github.com/Soonkeira/niuniuweb/pull/124) | 本轮核对上游 `main` 为 `77bd5dc`，#124 仍开放且要求修改。正式部署和线上验证未核实 |

### 1. 换机与工作树

新机器用 Git、Node.js 22 或兼容版本。本次实测 Node.js 24.19.0。以下命令只适用于新目录，按个人 Fork 为 `origin`、原仓为 `upstream` 编写。

```sh
git clone --branch codex/liyuxuan-xingmei-handoff https://github.com/Imgyt259/niuniuweb.git niuniuweb-xingmei
cd niuniuweb-xingmei
git remote add upstream https://github.com/Soonkeira/niuniuweb.git
git fetch upstream main
git status -sb
git remote -v
git worktree list
git log -3 --oneline
git rev-parse HEAD origin/codex/liyuxuan-xingmei-handoff origin/codex/liyuxuan-pages-remix origin/gh-pages upstream/main
git diff --name-status abbc4d5..HEAD
git diff --exit-code 444f9ad HEAD -- stars/liyuxuan
```

交接时最后一条无输出。`abbc4d5` 在独立分支合入了 `77bd5dc`，上游较 `6c4d03b` 多五次提交，涉及直播墙、小唯和共享代码等，没有改动鲤鱼炫目录。交接新增文件只在 `docs/liyuxuan/`。未来若继续提交，以实际差异为准。

已有克隆先看状态、远程地址和工作树。旧机的 `remote.origin.fetch` 仍指定两个已删除的历史分支，裸跑 `git fetch origin` 可能提示找不到远端分支。无需删除本地分支或重置目录，可按实际远程名称显式抓取。

```sh
git config --get-all remote.origin.fetch
git ls-remote --heads origin
git fetch origin refs/heads/codex/liyuxuan-xingmei-handoff:refs/remotes/origin/codex/liyuxuan-xingmei-handoff refs/heads/codex/liyuxuan-pages-remix:refs/remotes/origin/codex/liyuxuan-pages-remix
git fetch upstream main
git worktree list
```

如果要单独修 PR，且本机没有相同分支和目录，可运行 `git worktree add -b codex/liyuxuan-pages-remix ../liyuxuan-remix origin/codex/liyuxuan-pages-remix`。已有同名工作树就使用现有目录。先核实是否有未提交改动，再按仓库约定合入当时最新的上游基线并重读规则。分站预览在仓库根目录运行 `node dev-preview.mjs`，打开 `http://127.0.0.1:3000/star/liyuxuan#/home`。这里会代理公开 GET/HEAD 请求，不能测试真实写入。星梅单独从文件打开。

#### 原机工作树排查结果

| 工作树或分支 | 核对时的状态 | 保留原因 |
| --- | --- | --- |
| `niuniuweb` / `main` | `f2a0bb0`，跟踪上游。本地 `stars/liyuxuan/HANDOFF.md` 有 12 月 24 日的未提交更新 | 留在原处。其“#91、#92 等复审”“暂缓六页”和旧木板方案均已过时 |
| `liyuxuan-pond-pages` / `feat/liyuxuan-pond-pages` | `f2a0bb0`，未提交 `README.md`、`app.js`、`style.css` | 12 月 26 日的六内页草稿，仍含木板和歌曲。没有覆盖或整包搬入新版 |
| `liyuxuan-remix` / `codex/liyuxuan-pages-remix` | `444f9ad`，干净，与 Fork 一致 | 站点与 #124 的真实来源。原有[站内历史交接](../../stars/liyuxuan/HANDOFF.md) 写在建 PR 之前，其中“未创建 PR”已失效 |
| `liyuxuan-preview-publish` | 游离检出 `67cf576`，与 `origin/gh-pages` 一致 | 单独生成的只读预览，不复制到源码 |
| `liyuxuan-91`、`liyuxuan-92` | `15820a4`、`98bea3a`，本地干净，远端功能分支已删除 | [#91](https://github.com/Soonkeira/niuniuweb/pull/91) 天气授权与 [#92](https://github.com/Soonkeira/niuniuweb/pull/92) 鱼塘前端已分别合入上游 `b631f14`、`3be0f13` |
| 其他历史线 | 两棵旧集成树停在 `2e378a0`，本地备份 `3f31863`，Fork 另有 `codex/liyuxuan-pond-a` 的 `a244d04` 与 `main` 的 `f2a0bb0` | 用于追溯。换机不用重建这些目录，不从旧分支恢复首页 |

### 2. 站点怎么演变到现在

1. 12 月 24 日版本是鱼群围绕木板、横一竖二、授权天气和只读预览 `652e624`。12 月 26 日推进六个内页，六页结构和交互对照固定的 [d52b9ed](https://github.com/Imgyt259/niuniuweb/tree/d52b9ed)。当时“六内页”包含每日一曲，当前“六页”指首页和五个内页。
2. `c6d67e4` 以六页原版为对照，选用 [LiLiangF 的 ee29952](https://github.com/LiLiangF/niuniuweb/tree/ee29952d69e32d4811b8394f9513b041565cc703/stars/liyuxuan) 中的写真、小炫、档案名场面与动态时间轴、瓶身美术。`8abdc7f` 放大角色，快捷导航移到工具栏并避让前景。`5f93f75` 记录验收。
3. `24a7849` 接入三条金鲤领游、聚字扫光与游散，`c57badf` 记录开场验收。`723e314` 精简池面，导航图标置顶并跨页常驻，小炫入口与其他按钮交互一致。题字、中央相框、桌宠为首页主体，直播现场与天气条在下方，点直播现场可开弹窗。
4. `f29cfbf` 改成透明头像、矢量字标和莲池图标，首页与五个内页共用新版写真。早期把每日一曲收进“更多”的方案已被移除播放器和管理入口的决定取代。保留历史歌曲服务与数据，`#/song-admin` 回到池面。`444f9ad` 更新当时的换机说明，之后创建了 #124。

#### 修改前先定位

| 功能 | 文件或入口 | 回归时看什么 |
| --- | --- | --- |
| 导航与页面 | [index.html](../../stars/liyuxuan/index.html)、[app.js](../../stars/liyuxuan/app.js)、[style.css](../../stars/liyuxuan/style.css) | 返回 `/`、看板 `/data#/room/25294100`、虎牙直播间、公告、鸣谢、轮换维护、天气。菜单外点和 Esc 收起 |
| 池面与开场 | [pond.js](../../stars/liyuxuan/pond.js) 的 `startOpening`、`finishOpening`，配合 `habitat.js` | 首页首次进入约 8.06 秒，横屏横排、竖屏竖排，点击、滚轮或键盘可跳过。切后台暂停，内页直达、减少动画和站内回首页不重播。移除 `.ly-shoal` 后发 `ly-pond-ready`。不要另启 `intro.js` |
| 同一相框 | [portraits.js](../../stars/liyuxuan/portraits.js)、`portraits.css`、`#lake` | 横图单幅、竖图成对，默认停 7 秒，每轮乱序不重复。首页选集、手动翻组、滑动、暂停、原图和 `?group=2#/home`。跨页保留组序和暂停状态，数据改变时组号会变化 |
| 小炫 | [companion.js](../../stars/liyuxuan/companion.js) 的 `homeSpot`、`wheelPages`、`orb`，`companion.css`、`assets/companion/` | 桌面靠相框右下，窄屏随页面滚动。拖动、部位反馈、连点、隐藏唤回、五套换装、喂鱼、钓鱼和八种图鉴。提前收竿不计数，结束回原组。`xuan-visible`、`xuan-look`、`liyuxuan:koi-book:1` 在同源同浏览器共享 |
| 档案与切片 | `#/archive`、`#/memes`、`#/clips` | 简介、里程碑、梗、名场面翻组、搜索、平台、排序、推荐、随机、播放及失败重试。完整片单的实现存在第 3 节的性能问题 |
| 图库与来信 | `#/gallery?tab=mobile`、`#/stickers`、`#/wall` | 横竖、二创、表情包、组图、原图、复制下载。漂流瓶每池 12 封，三种瓶身，署名、搜索、换池、捞信、写信和预览 |
| 投稿与审核 | `#/submit?kind=clip`、`gallery`、`sticker`、`meme` | 切换类型保留临时草稿，刷新清空。复用 `NiuniuStarModules`、`NNMemberUI` 和公共提交与审核路径。管理员身份和站点归属由服务端核验 |
| 天气 | [weather.js](../../stars/liyuxuan/weather.js)、[迁移记录](../changes/2026-12-23-liyuxuan-weather.md) | 默认关闭，手动预览不定位。授权后 GeoJS 估算位置，Open-Meteo 接收一位小数坐标。账户只同步开关，游客只存本机。隐藏暂停，换号 409 重读，关闭失败先本机暂停并提示重试 |

保留 `card.json` 的 su颜（LiLiangF）、Imgyt259、gigigi-gigigi 及原素材署名。Pages 记录为 12 月 26 日的公开快照，224 条切片、24 封示例信件，禁写、无真实会员和定位，天气用设备时间。预览分支的快照无法复现线上分页 SQL。旧记录中的公网 200 和 23 视口回归属于当时版本，本轮没有重新发布或复测公网。

### 3. PR #124 已要求修改

2026-12-28 20:38 的[维护者评审](https://github.com/Soonkeira/niuniuweb/pull/124#pullrequestreview-6530443339)确认新鱼塘布局替代早期四图、移除歌曲前端并保留服务。查询时 `OPEN`、`CHANGES_REQUESTED`、`MERGEABLE`，无合并提交。可以无冲突合并只表示 Git 差异可合并。以下问题已在 `444f9ad` 源码定位，本次未修。

**P0 · 切片页进页自动拉完整库。** [app.js 约 949–1117 行](https://github.com/Imgyt259/niuniuweb/blob/444f9ad/stars/liyuxuan/app.js#L949-L1117) 的 `libraryCache` 复用约 60 秒。缓存未命中时 `aBindClips` 可连取第 1 至 200 页，每页 48 条，再全量渲染。`aPicture` 只看 `cover_url`。对照 [queryAllClips](../../cosmos.mjs) 和上游 `fd13409`。评审估算 224 条需 5 个请求，每页 4 条 SQL，约 20 条 SQL，未在生产环境实测。

- 修复目标为先用站点详情自带片单，每批渲染 20 条。到末尾后由用户主动触发下一页，防重复、取消离页请求、保留失败重试。封面优先 `cover_thumb_url || cover_preview_url || cover_url`。搜索、随机和总数要分清已载入与全库。
- 用隔离数据观察首次打开、60 秒后返回、连续点击加载、超时与空数据。未操作时没有连续分页，首批不超过 20 张卡片，加载后不重复、不串站。旧 Safari 可用单个 `AbortController` 配合超时，避免直接依赖 `AbortSignal.any`。

**P1 · 鱼塘降频和防误触回退。** [pond.js 约 1642–1696 行](https://github.com/Imgyt259/niuniuweb/blob/444f9ad/stars/liyuxuan/pond.js#L1642-L1696) 的主循环没有按 `activeUntil` 降频。`app.js` 传 `page`，画布判断 `ambient`。恢复开场后互动 60、首页静置 30、内页背景 20 fps 的节奏，统一内页模式。恢复主指针、左键检查、`pendingTap` 滑动取消及 `header,.ly-pool-card` 等前景过滤。

- 分别量开场结束、待机、交互、切内页、隐藏恢复时的实际绘制次数。横滑写真、竖滚、点顶栏、右键和多指触摸不应投食，空水面单击仍应有效。
- 非阻断建议还包括优化 `m-step1.webp`、`m-step3.webp`，清掉失效的歌曲样式，并在 `companion.js` 初次请求动画帧前检查页面可见性。
- 修复后在 PR 分支核对整段差异和最新评审，重跑范围、语法、自动化与浏览器测试。更新原 PR、通知维护者或发布均须按届时授权执行。星梅资料不要混进 #124。

### 4. 星梅中断前后发生了什么

12 月 28 日下午先做了 v1.1 六玩法产品方案和九视图样稿。用户认为点卡片看文字的过程太短、视觉过于模板化，要求加强可玩性和特色。随后确定先做水上双阁和可探索道具，再逐步完善玩法。V2 五张概念原画可切换场景，签和牌已经画在画面中。V3 为五景分别准备横竖底图，拆出道具，支持分层检查、手动摇签、选牌、撤回和逐张翻牌。**V3 是后续交互方向，V1 的玩法需求仍有参考价值。** 当前没有把完整六项玩法接进站点。

| 文件 | 内容与用途 |
| --- | --- |
| [xingmei/index.html](xingmei/index.html) | 一个离线原型，样式、DOM、交互都在这个文件。按 `home`、`plum`、`stars`、`daily`、`cards` 定位。只供本地评审，勿原样放进 `stars/` 或 `public/` |
| [xingmei/images](xingmei/images) | 14 张同尺寸 WebP，合计 3,378,656 字节，最大 299,804 字节。来自前一轮为本项目生成的分层原画，按仓库体积限制转码。保留构图和透明通道，像素有损。未引用的 `art.png` 与原始 PNG 未入库 |
| [XINGMEI.md](XINGMEI.md) | V3 的具体实现、原需求的内容规则、仍需决定的事项、正式接入方案与验收用例 |
| 单独交付的本地包 | V1 方案与样稿、V2 五景与说明、V3 原图和可编辑分层文件、复测截图。`xingmei-v3-offline.html` 可单独带走。包与单文件不随 Git 克隆。换机仅靠仓库也能运行 V3 |

**两分钟复现。** 双击 `xingmei/index.html`。前厅点金鲤，切换“提示”，用“分层”逐个隐藏或恢复道具。进左边问梅阁试抛铜钱、点鱼盆、点签筒，拖动或点击摇签，等签落下后拾起。刷新核对同日签文。退回前厅，从右边星谕室点望远镜、月轮，再点牌堆，选五张中的三张，确认前先放回一张再补选，确认后逐张翻开。刷新核对三张牌的身份和顺序。用左上角或 Esc 逐级返回。首次试用建议新开临时浏览器配置，避免之前同日记录直接展示结果。

**建议接续顺序。** 若用户说“继续上一阶段”，先看 V3，核对手机手感、分层边缘、文字和灯光，再推进水面、灯火、落梅、星空与小炫动作，完善每日梅签和三牌启示，再为其他四件道具补全玩法。独立处理 PR 的两项阻断，正式集成前重新核对修复后的基线。不要从 V1 矩形卡片重做，也不要直接公开离线文件。

### 5. 本次核验与边界

| 核查项 | 结果 |
| --- | --- |
| Git | `git diff --check upstream/main...444f9ad` 通过。`bash stars/liyuxuan/check-pr-scope.sh upstream/main 444f9ad` 通过，#124 的 36 个文件均在目标站。交接分支含独立文档与原型，不能直接拿它发单站 PR |
| 语法与自动化 | `stars/liyuxuan/*.js` 共 7 个脚本逐一 `node --check` 通过。`node --test tests/phase3-frontend-kernel.test.mjs tests/liyuxuan-weather.test.mjs` 共 15 项，14 通过、0 失败、1 跳过。未指定隔离的 `LIYUXUAN_TEST_DATABASE_URL`，跨设备天气数据库用例跳过 |
| 原型一致性 | 对照原分层 HTML 与末次生成的 49,404,251 字节单文件。14 张引用 PNG 的内容与内嵌数据逐张一致，交互主体脚本一致。仓库副本仅改图像格式与引用、去除行尾空白 |
| Edge 断网复测 | 轻量版正常动效、原始单文件减少动效，各测 1440×900 鼠标和 390×844 模拟触摸，共 4 组通过。每组 14 图解码，前厅、分层、道具、梅签、同日刷新、撤牌补选、确认翻牌、同日刷新后重读、逐级返回均走通。桌面轻量版另用拖动摇签。未捕获页面异常、控制台错误或 HTTP(S) 请求 |
| 尺寸 | 轻量版按[站点清单](../../stars/liyuxuan/AGENTS.md)的 17 个视口逐个切换 5 景，85 组整页宽度检查未发现横向溢出。另看桌面和手机截图。没有逐像素确认全部道具、所有断点和文字遮挡 |
| 未验证 | 实体手机与 Safari、弱网与低端机帧时、跨日和多标签竞争、正式站九路由、当前实站全量回归、生产缓存、真实定位、跨设备授权、游客与各级账号切换、审核写入及线上部署。没有使用真实用户数据写入或在线压测 |

本次交付只新增交接资料和独立样稿。站点入口与资源版本、`/api/cosmos/star/liyuxuan`、`/api/cosmos/clips`、`/api/member/me`、会员天气授权、投稿和管理员服务均沿用原实现。`cosmos.mjs` 的天气读写依赖 `db.mjs` 中的 `liyuxuan_weather_consents`。没有新增表、索引、迁移、运行依赖、共享权限、部署配置、采集负载或公开站点资源。[API](../API.md)、[数据库](../DATABASE.md)、[运维](../../deploy/ops-README.md)与站点 README 无契约或用法变化，无需应用部署。若要核对交接前现场，可在独立目录检出 `abbc4d5`，无需回退站点、数据库或 Pages。

</details>
