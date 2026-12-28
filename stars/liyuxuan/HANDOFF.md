# 鲤鱼炫个人站｜换机与新对话交接

更新于 2026 年 12 月 29 日，北京时间。

- [个人 Fork 站点集成分支](https://github.com/Imgyt259/niuniuweb/tree/codex/liyuxuan-xingmei-site/stars/liyuxuan)基于 [#124 修复版](https://github.com/Imgyt259/niuniuweb/commit/6ec7ab4d6ad9da138d417a3131b2c952e55cebe6)。星梅已接入本站源码，原仓库 PR 单独送审鱼塘修复。此记录不代表生产发布。
- [站点说明](README.md)列出两处入口、九个地址和存储规则。保留金鲤开场、跨页顶栏、同一写真相框、小炫及五个内页。离开星梅时恢复写真。未恢复旧木板或每日一曲。
- [星梅前厅](https://imgyt259.github.io/niuniuweb/#/xingmei) · [池面](https://imgyt259.github.io/niuniuweb/#/home) · [桌面端 1440 × 900](https://imgyt259.github.io/niuniuweb/desktop/#/xingmei) · [移动端 390 × 844](https://imgyt259.github.io/niuniuweb/mobile/#/xingmei) · [PR 修复预览](https://imgyt259.github.io/niuniuweb/review-6ec7ab4/#/home)。预览为公开快照，投稿、天气授权等写入已禁用。
- 换机或继续开发请看[换机步骤和验收版本](https://github.com/Imgyt259/niuniuweb/blob/codex/liyuxuan-xingmei-handoff/docs/liyuxuan/LIYUXUAN-MIGRATION.md)和[星梅手册](https://github.com/Imgyt259/niuniuweb/blob/codex/liyuxuan-xingmei-handoff/docs/liyuxuan/XINGMEI.md)。独立 V3 仅在交接分支维护。上游合并、部署、贡献榜状态以维护者实际记录为准。

<details>
<summary>2026 年 12 月 28 日历史版本，旧分支和旧验收只作追溯</summary>

更新于 2026 年 12 月 28 日。继续开发请使用 [Imgyt259/niuniuweb 的 codex/liyuxuan-pages-remix](https://github.com/Imgyt259/niuniuweb/tree/codex/liyuxuan-pages-remix/stars/liyuxuan)。默认分支和早期原型分支都缺少这次改动。

[自适应首页](https://imgyt259.github.io/niuniuweb/?v=pond-f29cfbf#/home) · [电脑 1440 × 900](https://imgyt259.github.io/niuniuweb/desktop/?v=pond-f29cfbf) · [手机 390 × 844](https://imgyt259.github.io/niuniuweb/mobile/?v=pond-f29cfbf) · [使用说明](https://github.com/Imgyt259/niuniuweb/blob/codex/liyuxuan-pages-remix/stars/liyuxuan/README.md)

## 1. 接手版本

| 用途 | 提交 | 核对要点 |
| --- | --- | --- |
| 个人 Fork 源码 | [f29cfbf](https://github.com/Imgyt259/niuniuweb/commit/f29cfbf) | 新头像和字标、池面莲池图标、五个内页共享写真，移除每日一曲。后续文档提交不影响预览版本。 |
| 桌宠与导航 | [723e314](https://github.com/Imgyt259/niuniuweb/commit/723e314) | 顶栏常驻，保留放大的小炫、独立快捷导航、直播与天气条。 |
| 个人 Fork 预览 | [gh-pages · 67cf576](https://github.com/Imgyt259/niuniuweb/commit/67cf5762e3a664fb199098e8dc59d44979b33c24) | 页面标记 `pond-f29cfbf`。原来的[首页网址](https://imgyt259.github.io/niuniuweb/#/home) 也可用。 |
| 本轮整合 | [c6d67e4](https://github.com/Imgyt259/niuniuweb/commit/c6d67e446a96494c89033ef8d9ee470ad50415ac) | 基于 [Soonkeira 的 6c4d03b](https://github.com/Soonkeira/niuniuweb/commit/6c4d03b8e473616504bb399ed82141991d46cee5)，只修改 `stars/liyuxuan/`。 |
| 用户指定的六页原版 | [旧预览 d52b9ed](https://github.com/Imgyt259/niuniuweb/tree/d52b9edd7159cc4c9804553b4bc837a79178b5d7) | 对照样式、结构、交互和公开快照时固定这个提交。当前 Pages 地址已更新。 |
| 选用的功能来源 | [LiLiangF 的 ee29952](https://github.com/LiLiangF/niuniuweb/tree/ee29952d69e32d4811b8394f9513b041565cc703/stars/liyuxuan) | 进站聚字、首页写真、完整小炫、档案名场面与动态时间轴、三种瓶身。 |

个人 Fork 的源码分支及只读预览已更新。未向上游推送、创建 PR、评论、合并到任何主分支或部署正式站。历史 [#91](https://github.com/Soonkeira/niuniuweb/pull/91) 和 [#92](https://github.com/Soonkeira/niuniuweb/pull/92) 的记录单独保留，不能用于判断本轮功能是否已上线。

## 2. 换机步骤

准备 Git 和 Node.js 22，在新的空闲目录克隆指定分支。以下命令在新克隆中将个人 Fork 命名为 `origin`，原仓库命名为 `upstream`。

```sh
git clone --branch codex/liyuxuan-pages-remix https://github.com/Imgyt259/niuniuweb.git niuniuweb-liyuxuan
cd niuniuweb-liyuxuan
git remote add upstream https://github.com/Soonkeira/niuniuweb.git
git fetch upstream main
git fetch origin codex/liyuxuan-pages-remix gh-pages
git status -sb
git remote -v
git worktree list
git log -4 --oneline
git rev-parse HEAD origin/codex/liyuxuan-pages-remix origin/gh-pages upstream/main
git diff --stat upstream/main...HEAD
```

已有克隆先检查状态、远程 URL 和工作树。原开发机把上游叫作 `origin`、个人 Fork 叫作 `fork`。先认准 URL 再选择命令。保留未提交改动，有无关工作时另建独立工作树。不要用 `reset --hard` 或强推。先核对上游新的变动及授权范围，再决定是否同步基线。

开始编辑前依次读根目录 `AGENTS.md`、`docs/README.md`、`CONTRIBUTING.md`、`.github/PULL_REQUEST_TEMPLATE.md` 以及 `stars/liyuxuan/` 下的 `AGENTS.md`、`README.md` 和本文。执行 `node dev-preview.mjs` 后打开 [本机站点](http://127.0.0.1:3000/star/liyuxuan#/home)。预览工具只代理读取，首次加载实际内容需要网络。当前浏览器的换装、显隐、图鉴和草稿均不随 Git 迁移。

## 3. 必须保留的界面和行为

- 首次进入首页或在首页刷新时播放对方版本的开场，约 8.06 秒。三条金鲤引导鱼群沿笔画组成「鲤鱼炫」，横屏横排、竖屏竖排。保留近景鱼影、笔画避让、扫光、转向和游散。鱼群散开后金鲤回到原池，写真、小炫和导航正常出现。
- 点击、轻触、滚轮、Esc、Enter、空格、Tab 均可跳过开场，切走标签页暂停。系统开启减少动态效果或直接进入内页时不播放。从内页返回首页也不重复播放。
- 首页以蓝色鱼塘、题字、中央写真和小炫为主。写真下方有直播与天气入口，公告在「更多」内。首页写真改用半透明题字相框，横单竖双，默认停留 7 秒。每轮随机不重复，支持选集、组号链接、暂停、手动切换和点击原图。档案、切片、图库、漂流瓶和投稿复用首页写真及锦鲤动效，切换路由保持本轮顺序与暂停状态，不恢复木板。前景操作优先于投食。
- 首页默认显示小炫。桌面上位于相框右下方，快捷导航位于写真控制条旁。窄屏下小炫随页面滚动，点「小炫陪伴」可唤回。点击角色打开圆形菜单，保留分部位反馈、连点、拖动、隐藏恢复、五套换装、导航、喂鱼、钓鱼和八种图鉴。
- 互动期间首页相框离场，结束后回到原组并保留暂停状态。等浮漂下沉再收竿，提前收竿不计数。图鉴在当前浏览器的同一站点内共用，不提供积分或服务器奖励。
- 后续改动以本版为起点。旧工作树 `4bc570c`、原型 `a244d04` 和已放弃的整合 `2dc1594` 都不用于还原六页。不要从旧文档恢复相片台，也不要把对方整站并入。

| 页面 | 当前边界 |
| --- | --- |
| [鱼塘档案](https://imgyt259.github.io/niuniuweb/?v=pond-f29cfbf#/archive) | 增加可翻组的名场面和动态时间轴，保留简介、日常、粉丝牌和梗百科。 |
| [水下切片](https://imgyt259.github.io/niuniuweb/?v=pond-f29cfbf#/clips) | 保留全部片单、封面、简介、播放量、搜索、推荐、排序和播放。 |
| [倒影图库](https://imgyt259.github.io/niuniuweb/?v=pond-f29cfbf#/gallery) | 保留分类、组图、原图、下载与复制表情包。 |
| [漂流瓶](https://imgyt259.github.io/niuniuweb/?v=pond-f29cfbf#/wall) | 只替换瓶身图案。每池 12 封、署名、换池、搜索、阅读、写信与草稿交互沿用原版。 |
| [投稿](https://imgyt259.github.io/niuniuweb/?v=pond-f29cfbf#/submit) | 保留四类投稿、核对预览、临时草稿和审核路径。 |

## 4. 代码与预览的区别

- 此前金鲤开场只改 `pond.js` 和 `style.css`，同步更新本站 README 和本文。对方实际入口为 `pond.js` 的 `startOpening()`，无需加载其未引用的 `intro.js`。临时画布 `.ly-shoal` 专画聚字鱼群。完成或跳过时，`finishOpening()` 移除画布、发出一次 `ly-pond-ready`，再由原有写真逻辑接手。
- 路由、数据和内页在 `app.js`、`style.css`、`index.html`。鱼塘和岸景见 `pond.js`、`habitat.js`。首页相框见 `portraits.js`、`portraits.css`。桌宠布局从 `companion.js` 的 `homeSpot()`、`#dock`、`#buddy` 和 `companion.css` 入手。素材、字体及许可见本站 `assets/` 和 README。
- 源码沿用原有接口、会员身份、天气授权、投稿和管理鉴权。未修改共享代码、其他站点、作者信息、接口契约、数据表、生产配置或依赖，接口和数据库文档无需变更。
- Pages 使用 2026 年 12 月 26 日的公开快照，含 224 条切片和 24 封示例信件。关闭接口访问和表单提交，天气采用本地时间，实时数据和后台操作需要实际环境。照片、视频外链依赖原站可用性。
- 预览单独在 `gh-pages` 维护。根入口和 `stars/liyuxuan/index.html` 引用 `/niuniuweb/` 下的版本化资源，`desktop/` 与 `mobile/` 使用固定视口。保留只读标志、内容安全策略和快照。不要把预览数据、个人缓存、测试脚本或媒体副本加入源码分支。
- 如需对照历史或回退，先在独立工作树查看对应提交。源码和 Pages 分开核对，发布前需另获授权。历史提交可直接查看，避免覆盖现有工作。

## 5. 验证记录与限制

- 本轮在 1440 × 900、572 × 527 和 390 × 844 检查首页与五个内页，验证透明头像、相框、路由切换和无横向溢出。另测自动换组、原图弹窗和旧歌曲链接回首页。站点脚本语法检查通过，下列两套 Node 测试本轮仍为 14 通过、0 失败、1 跳过。未验证真实账户跨设备授权。共享歌曲服务和历史数据未改动。
- GitHub Pages 的三个入口及 app.js、portraits.js、companion.css、透明头像、池面图标共八项返回 200，内容与 67cf576 一致。

### 早期版本记录

- 新开场在 Edge 的 1440 × 900、390 × 844 下自然播放约 8.06 秒，结束后画布移除，写真和桌宠菜单可用。23 种尺寸分别测试开场和跳过，另测横竖旋转、直接进入六个内页和模拟标签页隐藏后恢复。公开预览的三个入口和八个脚本或样式文件均返回 200，文本与发布分支一致。
- Edge 检查 23 种视口 × 7 页，共 161 组。对照横向溢出、可见控件点击位置、角色与相框、工具栏、页脚链接的位置。1440 × 900 下角色约 166 × 208，390 × 844 下约 112 × 140。桌面快捷导航可用键盘打开并按 Esc 恢复焦点。
- 上一轮实测角色头部点击、拖动、隐藏恢复、五套换装、喂鱼、提前和成功收竿、图鉴计数、原组暂停恢复。和原版对照了档案、片单、图库、漂流瓶及投稿。
- 对站点所有脚本运行 `node --check`。执行 `node --test tests/phase3-frontend-kernel.test.mjs tests/liyuxuan-weather.test.mjs`，14 通过、0 失败、1 跳过。缺少隔离 PostgreSQL，未验证真实会员天气授权跨设备保存、真实账号切换、数据库写入和审核。没有向线上写入测试内容。
- 新克隆可用 `git diff --check upstream/main HEAD` 及 `bash stars/liyuxuan/check-pr-scope.sh upstream/main HEAD` 核对整段差异。若上游已前进，先核对基线再判断范围。桌面和手机验收要覆盖自然开场、减少动画、滚动、横竖屏、导航和深链回访。

## 6. 可复制到新对话

> 我继续开发鲤鱼炫个人站。请先阅读仓库规则和 stars/liyuxuan/HANDOFF.md，核对工作树、远程和个人 Fork 的 codex/liyuxuan-pages-remix。以当前分支和新版预览为准，五个内页正文以 d52b9ed 为参照，所有页面共用新版写真，不恢复每日一曲，保留 ee29952 的金鲤领游聚字开场、首页相框、放大后的小炫、独立导航按钮、档案名场面和时间轴、漂流瓶图案。只处理 stars/liyuxuan。先说明当前版本、差异和未验证项，等我指定下一步。未经另行授权不要推送、评论、建 PR、合并或部署。

</details>
