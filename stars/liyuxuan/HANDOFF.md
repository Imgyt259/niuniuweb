# 鲤鱼炫个人站｜蓝色鱼塘与六个子页

本页说明如何从个人 Fork 继续查看方案 A。上游已合并 [#91 天气授权](https://github.com/Soonkeira/niuniuweb/pull/91#issuecomment-8033851655) 和 [#92 互动鱼塘](https://github.com/Soonkeira/niuniuweb/pull/92#issuecomment-8033852552)。六个子页的交互原型保存在 [Fork 的独立分支](https://github.com/Imgyt259/niuniuweb/tree/codex/liyuxuan-pond-a/docs/liyuxuan/pond-a)，没有接入正式页面。

## 换机打开原型

安装 Git 和 Node.js 22，在新目录执行下列命令。

```sh
git clone --branch codex/liyuxuan-pond-a --single-branch https://github.com/Imgyt259/niuniuweb.git niuniuweb-pond-a
cd niuniuweb-pond-a
git status -sb
git log -2 --oneline
node --test docs/liyuxuan/pond-a/verify.cjs
node docs/liyuxuan/pond-a/build.cjs
```

打开最后一条命令打印的 HTML 路径。[原型说明](../../docs/liyuxuan/pond-a/README.md)包含源码分工和已有快照的读取方式。原型代码提交为 [cb0a755](https://github.com/Imgyt259/niuniuweb/commit/cb0a7552b3009fe83ac8fe89737ebf4ceef65f8c)，基线为 [c71555e](https://github.com/Soonkeira/niuniuweb/commit/c71555edcc4fcdf9eee991f686928411812bf803)。查看当前正式页面实现请按[站点说明](README.md)运行。

## 设计与验证范围

- 六页沿用首页蓝色鱼塘、时令天气和木板轮换。多种锦鲤环游木板，横图单张，竖图两张共板，默认停留 7 秒。点原图和前景控件优先。保留首页现有布局，不恢复旧相片台。
- 档案、切片、图库、漂流瓶、每日一曲和投稿使用可下拉的长页面。原有入口、字段、署名与权限在正式开发时均需逐项保留。
- 切片详情列表有数量上限。完整浏览采用公开切片分页接口，按鲤鱼炫筛选并核对唯一编号和总数。轮播与随机推荐只用于选片。
- 原型的留言、点赞、试听、管理和投稿均限本地演示。正式接入应复用现有服务及校验，另行核实失败恢复、真实权限和移动设备体验。
- 该分支仅保存原型与说明，未创建 PR。后续开展单站开发时，先核对最新上游和[仓库规则](../../AGENTS.md)，将正式站改动限定在鲤鱼炫目录内。

[2026 年 12 月 21 日的历史交接](https://github.com/Soonkeira/niuniuweb/blob/c71555edcc4fcdf9eee991f686928411812bf803/stars/liyuxuan/HANDOFF.md)保留了早期方案的演进记录。其中的旧分支、相片台与牵引方式已过期。
