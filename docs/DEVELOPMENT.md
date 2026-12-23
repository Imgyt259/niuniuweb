# 从需求到可合并的改动

## 先判断改动放在哪里

| 需求 | 先查这些文件 | 交付范围 |
| --- | --- | --- |
| 单站主题、布局和设备内特效 | `stars/<slug>/index.html`、站内脚本、样式、`card.json` | 单站目录内处理，维护站点 README |
| 多站复用组件 | `public/assets/star-modules.js`、`star-modules.css`、`member-ui.js` | 先验证已有用法，公共组件改动要回归其他使用站点 |
| 主站首页与分站入口 | `public/cosmos.html`、`public/assets/cosmos.js`、`public/assets/home-pro.css`、`public/assets/home-pro.js`、`cosmos.mjs`、`server.mjs` 首页路由的 `__V_*__` 资源版本注入 | 查主页数据组装、跳转、封面来源和缓存失效 |
| 数据中心 | `public/index.html`、`public/assets/app.js`、`server.mjs`、`analysis-control.mjs`、`spending.mjs` | 确认已有聚合、日期范围、隐私过滤和查询预算 |
| 会员、社区、钱包、考试 | `cosmos.mjs`、`public/assets/member-ui.js`、`wallet.js`、`exam.js`、`exam-engine.mjs` | 共享会话、服务端业务规则和账本，按领域抽离纯逻辑 |
| 后台管理 | `public/admin.html`、`public/assets/admin.js`、`cosmos.mjs` | 管理员会话、站点范围、审计与前后端权限一致 |
| 数据和采集 | `db.mjs`、`collector.mjs`、`rollup.mjs`、`runtime.mjs` | 区分业务写入与实时采集，查事务、队列、汇总和清理 |
| 部署和缓存 | `deploy/Dockerfile`、`docker-compose.yml`、`Caddyfile`、`deploy.sh`，均在 `deploy/` 下 | 核对镜像复制清单、挂载、静态路径、配置与回退 |

## 主站加功能的顺序

**例子**　想让首页显示某站最近的公开投稿。以下是设计步骤，不能据此假定已有新接口。

1. 在需求或草稿 PR 里写清入口、目标读者、空状态、错误处理和可验收行为。先查 `/api/cosmos/home` 和 `/api/cosmos/star/<slug>` 的返回值。已有字段够用就直接复用，不要首页启动时并行拉八个分站详情。
2. 若需新增共享能力，先确认范围。将领域规则放在现有模块或单独的服务端模块。`server.mjs` 处理页面、分析和路由分发，`cosmos.mjs` 的 `handleRequest` 处理社区业务。先查匹配顺序、`/api/v1` 归一化和管理员兜底逻辑，匹配后只响应一次。新增运行模块须进入 [Dockerfile](../deploy/Dockerfile) 的复制清单。
3. 用 [接口契约](API.md) 定义方法、路径、验证、权限、错误和上限。例中只取允许公开的记录，分页限量、稳定排序、按需选列。禁止把待处理内容、IP 哈希或私有账号字段发给访客。若出现新的持久字段，继续走 [数据库流程](DATABASE.md)。
4. 页面调用同源路径。先实现加载、空、失败、无权限、限流和重试，再做成功态。响应晚到时不得覆盖切换后的账号或主播。内容被下架时核实详情、首页及缓存复访都不再展示。
5. 给出验收反例，例如协作管理员不能管理其他站点，未登录用户不能冒充会员，重复提交不能重复发放奖励。对照新旧前后端交叉测试。大范围功能按现有 OpenSpec 流程先说明需求和边界。
6. 改 [首页功能介绍](../README.md) 和 [开发地图](README.md)，同步 API、模型和运维中实际受影响的项。功能专页至少写入口、角色、使用步骤、状态变化、数据来源、异常与测试。没有完成的部分列为已知限制。把链接填回 PR。

## 性能与发布约束

- 当前生产预算为 2 核 4 GB。Compose 默认 API 与采集连接池上限分别为 20 和 6，分析并发 2、最多排队 8、排队等待 5 秒。核对 [配置](../deploy/docker-compose.yml) 与 [实现](../analysis-control.mjs)。这些是共享预算，新增接口不能另起连接池或自建并发通道。
- 优先复用 `SnapshotCache`、后台刷新和同键请求合并。缓存键覆盖站点、时间范围、权限和身份。身份相关数据不进入公共缓存，写入后只失效受影响的项。名单、可见性或权限变化后要验证旧缓存不能绕过限制。
- 查询用绑定参数、时间范围、分页上限与超时。昂贵查询走既有分析控制。报告查询次数、代表性数据量、执行计划和耗时前后对比，常规页面禁止每行追加一次查询。禁止在请求里全库扫描、执行迁移、同步读取大文件或临时重算历史汇总。
- 定时刷新在页面隐藏时暂停，回到前台按过期状态更新；避免重复定时器和请求重叠。外部调用有超时、失败降级与次数上限。图片和视频遵循 [共建指南](../CONTRIBUTING.md)。
- 不改变采集批量事务、积压保护和跨日任务串行约束。涉及这些路径时，在隔离环境比较心跳、各房间写入、重试、丢弃和队列恢复。禁止在生产压测。当前 `deploy.sh` 可能重建采集器，纯前端 PR 也须评估发布影响。

## 如何在本地验证

**页面预览**　运行 `node dev-preview.mjs`。预览只允许 GET / HEAD，默认可读取线上公开数据。离线使用 `PREVIEW_OFFLINE=1`。它不能证明登录、写入、生产缓存头或数据库兼容性正确。

**全栈验证**　用 [README](../README.md) 中的本地 PostgreSQL 与 Node 服务。服务启动会初始化数据库，只用自己创建的空库，禁止指向生产。不要把生产配置、Cookie、题库或真实用户记录复制进测试机。

**自动测试**　根目录先 `npm ci`。运行改动脚本的 `node --check <文件>`、`git diff --check`，并对提交范围执行 `git diff --check upstream/main...HEAD`。仅使用语法检查无法证明业务通过。

完整测试需要本机 PostgreSQL 16 的隔离空库 `nncm_test`，预先启用 `pg_trgm`。两个测试变量只供当前测试进程使用，禁止把业务库地址复用到这里。下面给出 Bash 示例，`TEST_DB_URL` 由本机提供，须指向 `127.0.0.1` 上的 `/nncm_test`，不带查询参数。先确认当前目录为干净测试副本。

```bash
export NNCM_TEST_DATABASE_URL="${TEST_DB_URL:?先设置本机独立测试库}"
export QIAO_TEST_DATABASE_URL="$NNCM_TEST_DATABASE_URL"
npm test
node tests/deploy-script.mjs
```

`tests/exam-bank.test.mjs` 默认使用 [test/exam-fixture.mjs](../test/exam-fixture.mjs) 合成题库，也可通过 `NNCM_EXAM_BANK_PATH` 指向隔离题库文件，无需在仓库根目录写入 `exam-bank.json`。`npm test` 之外还有按需执行的部署与回放脚本，不要默认触发长测。报告通过、失败、跳过数；测试库缺失导致的跳过必须补测。若只能预览，PR 标「待后端验证」，不能写全量通过。
