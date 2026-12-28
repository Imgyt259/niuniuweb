# 鲤鱼炫个人站换机交接手册

2026 年 12 月 29 日，北京时间。适用 Windows、Git 和 PowerShell。

**继续星梅站点开发，请从个人 Fork 的 `codex/liyuxuan-xingmei-site` 开始。** 需要同时恢复站点、独立 V3 和文档时，先按第 2 节克隆交接分支。个人 Fork 的默认分支仍是较早版本。[原仓库 PR #124](https://github.com/Soonkeira/niuniuweb/pull/124) 已更新正文与修复提交，核对时仍开放，尚未合并或部署到生产。

## 1　选对入口和分支

| 版本 | 自适应入口 | 桌面端 1440 × 900 | 移动端 390 × 844 |
| --- | --- | --- | --- |
| 站点集成版 `9733d17` | [池面](https://imgyt259.github.io/niuniuweb/?v=pond-9733d17#/home)、[星梅前厅](https://imgyt259.github.io/niuniuweb/?v=pond-9733d17#/xingmei) | [桌面星梅](https://imgyt259.github.io/niuniuweb/desktop/?v=pond-9733d17#/xingmei) | [移动星梅](https://imgyt259.github.io/niuniuweb/mobile/?v=pond-9733d17#/xingmei) |
| #124 修复版 `6ec7ab4` | [评审池面](https://imgyt259.github.io/niuniuweb/review-6ec7ab4/?v=pond-6ec7ab4#/home) | [桌面评审版](https://imgyt259.github.io/niuniuweb/review-6ec7ab4/desktop/?v=pond-6ec7ab4) | [移动评审版](https://imgyt259.github.io/niuniuweb/review-6ec7ab4/mobile/?v=pond-6ec7ab4) |

两个版本都由个人 Fork 的 [GitHub Pages 发布提交 e6a5a25](https://github.com/Imgyt259/niuniuweb/commit/e6a5a252ea0244f9a571cc7d5580af963ab22312) 提供。只读快照沿用 12 月 26 日的公开内容和示例信件。预览禁用真实投稿、点赞和天气授权，星梅可在浏览器本机交互。地址参数标记资源版本，后续发布可能更新内容。

| 任务 | 个人 Fork 分支 | 本轮核对点 |
| --- | --- | --- |
| 正式站源码开发 | `codex/liyuxuan-xingmei-site` | [9733d17](https://github.com/Imgyt259/niuniuweb/tree/9733d17f820589a0045c850c52c64c26a5884f00/stars/liyuxuan)，包含修复版、双入口和六项玩法。 |
| 核对 #124 | `codex/liyuxuan-pages-remix` | [6ec7ab4](https://github.com/Imgyt259/niuniuweb/commit/6ec7ab4d6ad9da138d417a3131b2c952e55cebe6)，基于上游 `aff2b82`，只含鱼塘改版与修复。 |
| 换机与离线 V3 | `codex/liyuxuan-xingmei-handoff` | [交接分支](https://github.com/Imgyt259/niuniuweb/tree/codex/liyuxuan-xingmei-handoff)，含 V3 提交 `047292d`、站点同步提交 `2bcc079` 和本手册。 |
| 只读预览 | `gh-pages` | 两套入口共用公开快照。站点开发请回到源码分支。 |

离开旧电脑前检查每一棵工作树。旧机 `niuniuweb-417c82e` 等目录中的未提交文件仍在原处，需另行备份。浏览器的签牌、图鉴、换装、偏好与投稿草稿不会随 Git 转移。不要复制登录令牌、Cookie、数据库或生产配置。

## 2　恢复开发环境

### 第一次克隆

安装 Git 与 Node.js。本轮使用 Node.js 22.24.0。在没有同名子目录的位置运行。以下示例把个人 Fork 命名为 `origin`，原仓库命名为 `upstream`。旧机项目为 `fork` 和 `origin`，请按实际地址辨认。

```powershell
$fork = 'https://github.com/Imgyt259/niuniuweb.git'
$branch = 'codex/liyuxuan-xingmei-handoff'
git clone --branch $branch $fork niuniuweb-xingmei
Set-Location niuniuweb-xingmei
git remote add upstream https://github.com/Soonkeira/niuniuweb.git
git fetch upstream main
git status -sb
git remote -v
git worktree list
git rev-parse HEAD "origin/$branch"
git diff --exit-code 9733d17 HEAD -- stars/liyuxuan
node --test docs/liyuxuan/xingmei.test.mjs
```

克隆后两行提交号应一致。本次交接时站点目录和 `9733d17` 没有差异。若分支已经推进，先看 `git log --oneline 2bcc079..HEAD` 和实际差异，保留后续工作。

### 已有仓库或需要单独开发

先核对 `git status -sb`、`git remote -v` 和 `git worktree list`。对确认属于个人 Fork 的远程执行 `git fetch origin`，从头检查规则。分支已检出时回对应目录。仅在本地没有同名分支和目录时创建工作树。

```powershell
$site = 'codex/liyuxuan-xingmei-site'
git worktree add -b $site ../liyuxuan-site "origin/$site"
Set-Location ../liyuxuan-site
git status -sb
git log -1 --oneline
node dev-preview.mjs
```

打开 [本机池面](http://127.0.0.1:3000/star/liyuxuan#/home)或[本机星梅](http://127.0.0.1:3000/star/liyuxuan#/xingmei)。仓库预览器默认代理读取公开数据。完全离线时，在运行前设置 `$env:PREVIEW_OFFLINE='1'`，首次使用可能没有池面缓存。星梅深链可以独立打开。退出服务用 Ctrl+C。

## 3　复现六项玩法

- **站内版**从顶栏的月牙梅花图标或池面小炫的「导航」进馆。测试进入前先记下写真组和暂停状态，离馆后应恢复。切到投稿填写草稿，往返星梅后再看草稿，勿实际提交。
- **离线版**在仓库打开 `docs/liyuxuan/xingmei/index.html`，在完整换机包打开 `V3/index.html`。完整解压并保留同级两个脚本及样式文件、14 张 WebP。分层检查仅在离线版本提供。旧版 PNG 原图与 V1、V2 供追溯。
- **问梅阁**从左门进入，摇签筒并拾签，打开细读。点击铜钱选择观播话题，再到鱼盆输入 1940–2020 的四位示例年份。确认错误输入可改、结果不复述问题和年份。
- **星谕室**从右门进入，用望远镜任选星座，小炫固定为天秤座。三牌可跨扇选择，确认前可以放回，确认后依次翻开。月轮只展示人工编写的月笺，当前仅有 2026 年 12 月，缺稿月可读往期。
- **本机存档**按北京时间换日。站内使用 `liyuxuan:xm:v1:`，离线使用 `xm-study-3-`。只保存种子、日期、版本及签牌编号。两版存档分开。切换账号清空临时输入，存储不可用时只在当前会话保留。无付费、积分或排行榜。

详细地址、内容维护和规则见[星梅手册](https://github.com/Imgyt259/niuniuweb/blob/codex/liyuxuan-xingmei-handoff/docs/liyuxuan/XINGMEI.md)。站点只改 `stars/liyuxuan/`，不把离线 HTML、测试和交接文档一起提交到站点 PR。

## 4　核对修复、验收与后续

从新克隆的交接仓库根目录核对。下列命令只读，分支名按第 2 节的远程约定填写。

```powershell
git ls-remote upstream refs/heads/main refs/pull/124/head
git log -1 --oneline origin/codex/liyuxuan-pages-remix
git diff --stat upstream/main...origin/codex/liyuxuan-pages-remix
git diff --check upstream/main...origin/codex/liyuxuan-xingmei-site
```

- [#124 评审意见](https://github.com/Soonkeira/niuniuweb/pull/124#pullrequestreview-6530443339)对应修复 `e7c4d99`。先用站点详情，每批显示 20 条，按需翻页，失败可重试。鱼塘互动、静置、内页上限分别 60、30、20 帧，多指或滑动不投食。初始进入与缓存过期回访都不自动拉完整片库。原仓库仍需维护者复审。
- **验证**　隔离 PostgreSQL 16 下 `node --test tests/phase3-frontend-kernel.test.mjs tests/liyuxuan-weather.test.mjs` 在修复版最终 17 通过，0 失败、0 跳过。站点前端完成隔离构建，Edge 模拟覆盖 49 种视口 × 16 条地址，784 组未发现整页、顶栏或弹窗横向溢出。桌面与模拟手机走完六项玩法、慢响应、快速离开、同日重进、模拟账号变化、写真与草稿恢复。星梅内容、深链与素材对照测试 6 通过、0 失败、0 跳过。GitHub Pages 六个入口和九项资源在线返回 200，内容与发布提交一致。
- **待办**　实体手机、Safari、生产缓存、真实账号与投稿审核链路尚未验证。下一期月笺和文案发布前审读仍需安排。未新增接口、数据库、外部依赖或生产配置。未执行原仓库合并、生产部署、评论或贡献榜写入。

### 可复制给新对话

> 请先读根 AGENTS.md、docs/README.md、CONTRIBUTING.md、.github/PULL_REQUEST_TEMPLATE.md、stars/liyuxuan/AGENTS.md 和站点 README，再读 docs/liyuxuan 下的 HANDOFF.md、XINGMEI.md 与 LIYUXUAN-MIGRATION.md。核对工作树、原仓库 main、个人 Fork 四条分支及 PR #124 的最新评审。星梅已在 codex/liyuxuan-xingmei-site 的 stars/liyuxuan 中接入，独立 V3 在交接分支的 docs/liyuxuan/xingmei/index.html。保留双阁、天秤座、金鲤聚字、常驻顶栏、同一相框、小炫和五个内页，不恢复旧木板或每日一曲。保留未提交内容，按本次指定范围继续。未经另行授权不推送、评论、合并、部署或写贡献榜。

[返回总交接](https://github.com/Imgyt259/niuniuweb/blob/codex/liyuxuan-xingmei-handoff/docs/liyuxuan/HANDOFF.md)
