# 牛牛数据看板运维手册

生产部署在 Linux 服务器（Ubuntu，2C4G），使用 Docker Compose + Caddy，默认目录为 `/opt/niuniu/`。

## 目录结构

```
/opt/niuniu/
├── src/                 # 代码（仓库根目录全部内容，含 stars/、public/、deploy/）
├── releases/            # 从目标镜像提取的只读前端快照，保留在 src 之外
├── pgdata/              # PostgreSQL 16 持久化数据目录
├── data/                # 上传文件（uploads/，含 bili_cache/、previews/、thumbs/）、持久化配置（config.json）、私有题库（exam-private/）及历史归档
├── backups/             # PostgreSQL 逻辑热备（niuniu-*.dump，兼容清理旧版 niuniu-*.sql.gz，默认保留 7 天）
└── caddy/
    ├── data/            # Caddy 证书与状态
    └── config/          # Caddy 配置缓存
```

`deploy/.env` 保存 `DOMAIN=your-domain.example`、`PG_PASSWORD=...`、可选 `NNCM_EXAM_BETA_PASSWORD=...`（前四级居民考试内测密码，留空即免密码开放）、`NNCM_GRAD_EXAM_BETA_PASSWORD=...`（研究生专用内测密码）、可选只读 `NNCM_BILI_COOKIE=...`、`TAG=latest`、`KEEP_CHAT_DAYS=30`、目录路径与分析并发参数等配置，不入库。

### 生产直播间配置持久化（`config-loader.mjs`）

- `api` 与 `collector` 启动时统一按 `NNCM_CONFIG_PATH` → `${DATA_DIR}/config.json`（容器内 `/data/config.json`）→ 应用目录 `config.json` 顺序读取直播间列表。
- **生产持久化路径**：将真实 `config.json` 长期保存于 `/opt/niuniu/data/config.json`（权限 `644`，容器内 `node` 用户可读），这样同步 `/opt/niuniu/src` 时即使未保留源目录 `config.json` 也不会丢配置。
- **生产强制防呆**：在 `NODE_ENV=production` 下，禁止静默回退到 `config.example.json` 或加载示例占位房间（`100001`/`100002`/`示例主播*`）；缺少有效配置时，`deploy/deploy.sh` 在构建前即拒绝发布，应用启动与 `deploy/check-release.mjs` 也会直接失败。

### 私有题库文件（不入库、不进 `public/` 或 `uploads/`）

容器内 `${DATA_DIR}` 挂载为 `/data`（以 `node` 用户运行，须确保文件可读）：

| 文件路径（宿主机） | 容器内路径 / 环境变量 | 用途 |
| :--- | :--- | :--- |
| `${DATA_DIR}/exam-private/exam-bank.json` | `NNCM_EXAM_BANK_PATH=/data/exam-private/exam-bank.json` | 居民认证考试 4.3+ 双核主干题库 |
| `${DATA_DIR}/exam-private/graduate-bank.json` | `NNCM_GRAD_EXAM_BANK_PATH=/data/exam-private/graduate-bank.json` | 第五阶研究生准入考试独立 4.5 版题库（A/B/C 共 84 题；缺少有效题库或专用密码时不开放） |
| `${DATA_DIR}/exam-private/qiaoqiao-quiz-bank.json` | `/data/exam-private/qiaoqiao-quiz-bank.json`（按 `DATA_DIR` 解析） | 乔乔站每日一考服务端私有题库（旧公开路径 `/stars/qiaoqiao/quiz-bank.json` 由 Caddy 与 API 双重返回 404） |

两个密码分别在私密 `deploy/.env` 配置，不得提交实际值。更新环境配置后，以现有镜像重新创建 API 容器使环境生效（`docker compose up -d --no-build --pull never --force-recreate api`），再验证考试入口和历史复盘。

### 媒体缩略图派生与回填（`media-pipeline.mjs` / `media-backfill.mjs`）

- 站内新上传图片由 `media-pipeline.mjs` 异步生成 WebP 预览图（`uploads/previews/<stem>.webp`，静态单次解码级联缩放 `effort: 2`）与缩略图（`uploads/thumbs/<stem>.webp`），原图保持无损；动图上限收紧为 `16_000_000` 像素（64 MiB RGBA，`effort: 1`）。生产环境默认 `NNCM_MEDIA_MODE=worker`，上传后写入 PG `media_jobs` 并经 `NOTIFY nncm_media_job` 由独立 `192m` `jobs` 容器（`jobs-worker.mjs`）隔离消费，防止动图转码 OOM 影响主站 `api`。
- 为历史上传图片幂等补齐派生图（不改动原图）：
  ```bash
  docker compose exec api node media-backfill.mjs --data-dir /data --dry-run
  docker compose exec api node media-backfill.mjs --data-dir /data
  ```
- **B 站定点 UP 主采集与历史 BV 号回填（`bili-sync.mjs` / `backfill-clip-bvid.mjs`）**：
  - 全站关键词盲搜已停用，仅同步总站长在后台配置的 `bili_watch_ups` 白名单 UP 主；生产默认由独立 `jobs` 容器调度（`NNCM_BILI_SYNC_IN_API=0`、`NNCM_BILI_SYNC_INTERVAL_MS` 默认 2 小时），遇 `-352/-401/-412/-799` 风控码立即清空 WBI 缓存并熔断本轮后续 UP 请求。若云服务器匿名 WBI 触发风控，可在 `deploy/.env` 填入只读 `NNCM_BILI_COOKIE` 并重建 `jobs` 与 `api`（严禁把真实 Cookie 提交进仓库或写入数据库/日志）。
  - 定期孤儿清理（及后台「清理孤儿图片与失效封面」按钮）会同步回收 `uploads/bili_cache/` 中数据库已无引用的过期封面文件。
  - 为历史上手动投稿的 B 站链接幂等回填 `clips.bvid`（防止与 UP 主采集重复入库）：
    ```bash
    docker compose exec api node backfill-clip-bvid.mjs --dry-run
    docker compose exec api node backfill-clip-bvid.mjs
    ```

### Caddy 静态直出与特例路由（`deploy/Caddyfile`）

- 鲤鱼炫天气同步仅在 `/star/liyuxuan` 和 `/star/liyuxuan/` 的 CSP `connect-src` 增加 `https://get.geojs.io` 和 `https://api.open-meteo.com`。其他页面保留 `'self'`。先核对服务配额和使用条款，按[授权表变更记录](../docs/changes/2026-12-23-liyuxuan-weather.md)确认 API 和表已就绪，再加载配置并检查目标页与其他页的响应头，最后发布站内页面。回退时先撤回页面，单独恢复旧 Caddyfile 并重新加载，保留专表。
- 同屏直播页仅在 `/live-wall` 和 `/live-wall/` 局部放行 `Referrer-Policy: no-referrer`、`connect-src`（`'self' https: wss://cdnws.api.huya.com`，覆盖虎牙 `TX` 等线路 302 跳转至地区边缘节点域名）、`media-src`（`'self' blob: https:`）与 `worker-src`（`'self' blob:`），其余所有路径仍保持 `strict-origin-when-cross-origin` 与 `'self'`。支持通过 `deploy/.env` 可选配置 `NNCM_LIVE_WALL_DISABLED_ROOMS` / `NNCM_LIVE_WALL_GUARD_ROOMS`（逗号分隔房间号）控制单房策略；服务端运行镜像已将 `live-wall.mjs` 加入 `deploy/Dockerfile` 复制清单，零视频流量经过服务器。详见[同屏直播说明](../docs/live-wall.md)。
- `/assets/*`、`/stars/*`：带 `?v=*` 返回 `public, max-age=31536000, immutable`；未带版本参数的 `/stars/*/assets/*` 返回 `max-age=86400`，其余返回 `max-age=300, must-revalidate`。
- 静态编译、预压缩与路径映射：镜像采用两阶段构建（`builder` 阶段运行 [build-dist.mjs](build-dist.mjs) 调用开发依赖 `esbuild` + `lightningcss` 按站合并压缩 CSS/JS、生成 8 位 SHA-256 内容哈希并排除非运行文件，随后由 [precompress-static.mjs](precompress-static.mjs) 预生成 `.br`/`.gz` 伴随文件；运行镜像仅执行 `npm ci --omit=dev`，不含构建工具，贡献者本地 `node dev-preview.mjs` 保持零构建）。Caddy 挂载 `${NNCM_RELEASES_DIR:-/opt/niuniu/releases}:/srv/releases:ro`，经 `/srv/releases/current` 软链指向当前发布目录，对 `/assets/*`、`/stars/*` 启用 `file_server { precompressed br gzip }` 与 `log_skip @static_ok`（仅跳过正常静态命中，保留 404/探针日志）。
- 匿名公共 GET 边缘微缓存：Caddy 以只读方式挂载 32 MiB `nncm_edge_cache` RAM `tmpfs`（`/run/nncm-edge-cache`），仅当请求为 `GET` 且**无 `Cookie` 与 `Authorization` 头**且对应快照存在时，直接以 `Cache-Control: public, max-age=0, must-revalidate`、`Vary: Accept-Encoding`、`precompressed br gzip` 返回预序列化快照（覆盖 `/api/cosmos/home`、`/api/cosmos/site-notice`、`/api/cosmos/star/<slug>`、`/api/overview?range=today`、`/api/digest`、`/api/consumers?range=7d`）；未命中或失效 `unlink` 后无缝回落至 `api:3210`。
- 全局请求与传输加固：全站启用 `request_body { max_size 12MB }` 与 `Strict-Transport-Security "max-age=31536000; includeSubDomains"`；`/api/internal/*` 在 Caddy 层直接返回 `404`（仅本机环回可读 `/api/internal/metrics`）；`reverse_proxy api:3210` 配置 `transport http`（`keepalive 55s`、`keepalive_idle_conns_per_host 64`、`dial_timeout 2s`、`response_header_timeout 35s`），与 Node 侧 `keepAliveTimeout=75s`、`headersTimeout=76s`、`requestTimeout=35s` 对齐。
- `/stars/qiaoqiao/quiz-bank.json` 与 `/stars/*` 下的非运行文件（`*.py`、`*build-*.mjs`、`*.md`、`*.sh`、`*.test.mjs`、`*.php`、`/.git*`、`*/.git*`）：Caddy 层直接返回 `404`。
- `/stars/xiaowei/legacy/index.html`：特例反代至 `api:3210`，由 `server.mjs` 按固定白名单参数渲染 `public/xiaowei-frame.html`。
- `/uploads/*`：Caddy 直接从 `/srv/uploads` 提供不可变静态直出（含 `bili_cache/`、`previews/`、`thumbs/`）。
- 访问日志输出到 `/data/logs/access.log`（20 MiB 轮转，保留 10 份 / 72h），并自动对 IP 掩码与敏感查询参数/请求头脱敏。

## 日常命令

均在 `/opt/niuniu/src/deploy` 下执行：

```bash
docker compose up -d --no-build --pull never  # 仅用本地已有镜像启动已配置的服务
docker compose ps                # 查看状态与健康检查
docker compose logs -f api jobs collector caddy
docker compose restart api
docker compose restart jobs
docker compose restart collector
```

服务说明：`api` 只监听宿主机 `127.0.0.1:3210`，`caddy` 对外提供 80/443，`jobs`（媒体转码与 B 站同步）和 `collector`（虎牙采集与日汇总）均无对外端口。

## 更新发版

先填[维护者检查与发布记录](../docs/PR-REVIEW.md)，逐项确认 PR、基线、变更组件、配置、备份、负载和回退目标。纯文档无需重建服务。当前标准脚本会切换 API、采集器与 Caddy，不能对纯静态改动承诺无重启。生产禁止压测。

涉及结构或数据变化，先读[迁移说明](../docs/DATABASE.md)及关联变更记录。发布或回退后在 PR 记录实际组件版本、逐房采集情况及文档复核结果。规则或操作步骤有变化时同步更新本手册，未完成的清理单独跟踪。


以下命令适用于已初始化的单机环境，数据库和本地 Caddy 镜像须可用。不要在同一项目并发发布。全新环境需先配置 .env、持久卷、数据库和代理。执行前取消当前 shell 中覆盖 .env 的 TAG 和 NNCM_STATIC_ROOT。脚本只更新应用和代理，不负责数据库或代理配置迁移。

1. 使用通过回归的干净提交，同步到服务器 src，保留 deploy/.env、数据和 src 外的 releases。核对部署磁盘空间，保存旧提交、运行镜像 ID、旧标签、Caddyfile、Compose 和 .env。确认旧标签指向正在运行的应用镜像，且镜像含 /app/public/assets 和 /app/stars。若只有 latest，先给运行中的镜像另加一个未占用的恢复标签。不要清理恢复镜像。
2. 在 deploy 目录执行 `bash backup.sh pre-deploy`，确认成功。使用未占用的新标签执行 `bash deploy.sh <新标签>`。已有标签即拒绝，不能用相同命令覆盖旧镜像。新版本只构建一次 api 镜像，采集器共用该镜像。
3. 脚本计算采集器运行时文件（`collector.mjs`、`db.mjs`、`jce.mjs`、`rollup.mjs`、`runtime.mjs`、`config-loader.mjs`、`package-lock.json`）的确定性 SHA-256 哈希写入镜像标签 `org.nncm.collector-hash`。从目标镜像提取预压缩静态快照到 `releases/` 后，若当前 `collector` 已处于 `running healthy` 且哈希一致则直接跳过重启（零采集断流；需强制重启可设 `NNCM_FORCE_COLLECTOR_RESTART=1`）；仅在哈希变化或未就绪时先重建 `collector` 并等待健康（最长约 150 秒；失败时保留原 API、Jobs 与 Caddy 不动）。随后重建 `api` 与 `jobs` 并等待 `api` 健康（最长约 90 秒）。
4. API 健康后立即原子切换 `/opt/niuniu/releases/current` 软链；若 `caddy` 已运行且挂载了 `/srv/releases` 与 `/run/nncm-edge-cache`，脚本先比对容器内挂载的 `/etc/caddy/Caddyfile` 与宿主机 `deploy/Caddyfile` 哈希（`caddy_caddyfile_matches`）：内容一致时原地执行 `caddy reload`（零 H2/H3 断连），若因 `rsync` 替换宿主机单文件导致 inode 漂移或内容不一致则自动执行 `--force-recreate caddy` 重新绑定最新 `Caddyfile`（首次从旧版升级或需强制重建时亦可设 `NNCM_FORCE_CADDY_RECREATE=1`）。随后执行 `check-release.mjs` 验收采集器心跳与写库证据（最长约 150 秒），通过后原子写回 `.env` 的 `TAG`、`NNCM_STATIC_ROOT` 与 `NNCM_RELEASES_DIR`。注：PostgreSQL 参数更新需按维护窗口单独重建 `postgres`，`deploy.sh` 永不重启数据库。

## 回滚

执行 `bash deploy.sh --rollback <旧标签>`。脚本要求本地已有目标镜像，禁止构建和拉取，复用同样的应用检查和静态资源切换。镜像缺失时在启动容器前退出。回滚后核对实际应用镜像 ID、Caddy 文件及访问情况，确认采集恢复。数据库、上传数据、Caddyfile 和环境变量中的其他配置不会自动回退。

中途失败时 .env 仍保留旧设置，运行容器可能已切换。查看 `docker compose ps -a` 和 `docker compose logs --tail=100 api collector caddy`，明确执行旧标签回退，不要用 build 覆盖旧标签。若因外部平台、网络或数据库中断导致查验失败，核对实际镜像和采集状态后处理上游故障。保留当前及回退快照，确认没有挂载后再清理多余目录。

旧版 `/opt/niuniu-dev`（systemd）保留作兜底：停止新栈后（`docker compose down`）可按旧方式启动，注意不能两个采集进程同时写同一个库。

## 备份

cron（每天 03:30）：

```
30 3 * * * /opt/niuniu/src/deploy/backup.sh >> /opt/niuniu/backups/backup.log 2>&1
```

手工备份（带前缀）：`./backup.sh pre-deploy` → `/opt/niuniu/backups/niuniu-pre-deploy-YYYYMMDD-HHMM.dump`。脚本在 PostgreSQL 容器内以低优先级（`nice -n 19 ionice -c 3`，不支持 `ionice` 时自动退回 `nice`）执行 `pg_dump -Fc -Z 1 --no-owner --no-acl --lock-wait-timeout=10000` 在线热备，并通过 `pg_restore -Fc -l` 校验目录完整性后原子落盘，同时清理超期的 `.dump` 及旧版 `.sql.gz`/`.db` 备份。

## 恢复

```bash
cd /opt/niuniu/src/deploy
docker compose stop collector api
docker exec -i niuniu-postgres-1 pg_restore -U niuniu -d niuniu --clean --if-exists --no-owner --no-acl < /opt/niuniu/backups/niuniu-YYYYMMDD-HHMM.dump
docker compose up -d
curl -fsS http://127.0.0.1:3210/api/health
```

旧版 `.sql.gz` 备份仍可沿用 `gunzip -c /opt/niuniu/backups/niuniu-YYYYMMDD-HHMM.sql.gz | docker exec -i niuniu-postgres-1 psql -U niuniu -d niuniu` 恢复。

## 迁移到新机

1. 旧机停采集/API，或先做一次在线备份。
2. `rsync -av /opt/niuniu/ 新机:/opt/niuniu/`（至少包含 `releases/`、`src/`、`data/`、`deploy/.env`、`caddy/`）。
3. 新机 `cd /opt/niuniu/src/deploy && docker compose up -d`，检查 `docker compose ps` 与健康检查。
4. 确认新机正常后修改 DNS 指向新机公网 IP。

## 防火墙 / 端口

只放行 SSH、80/tcp、443/tcp、443/udp（HTTP/3）。`3210` 只绑定 `127.0.0.1`，不要对外放行。

## 时区

`TZ=Asia/Shanghai`（compose 与镜像均设置），容器内时间与业务统计日界一致。

## API 版本前缀

`/api/v1/...` 与 `/api/...` 完全等价（`/api/v1/health`、`/api/v1/overview`、`/api/v1/room/:id`、`/api/v1/users`、`/api/v1/user/:uid`），预留给未来微信小程序使用。

## SSH 加固建议

- 使用密钥登录，关闭密码登录：`PasswordAuthentication no`。
- 禁止 root 直接登录（`PermitRootLogin no` 或限制来源）。
- 可修改默认端口并配合防火墙/安全组只放行必要来源。
- 开启 `fail2ban` 防暴力破解。

## 数据库性能调优记录

### 1. 已上线：`chats.is_verify` 与部分覆盖索引（2026-12-19，提交 `124bd0a`）
- **问题**：`server.mjs` 与 `rollup.mjs` 共 27 处统计 SQL 原先对 `chats.content` 逐行执行认证指令正则 `content !~ ...`，导致无法走 `Index Only Scan`，今日 37.5 万条弹幕回表+正则扫描耗时 `464 ms`、读取 `11,614` 页，高并发时把 2C 机器上的 PostgreSQL CPU 打满到 `~193%`。
- **方案**：`chats` 表新增 `is_verify SMALLINT NOT NULL DEFAULT 0` 列（由 `collector.mjs` 入库时调用 `isVerificationChat()` 计算），一次性回填历史数据后建立 3 个部分索引（`idx_chats_ts_room_uid_nv`、`idx_chats_room_ts_uid_nv`、`idx_chats_uid_ts_nv`，均带 `WHERE is_verify = 0`）并执行 `VACUUM (ANALYZE) chats`，统计 SQL 统一改为 `is_verify = 0`。
- **效果**：同一查询扫描耗时降至 `55–70 ms`（提速 ~6.6 倍），`shared hit` 降至 `~2,300` 页（-80%），`api` 冷启动预热从 `86.4s`（伴随连接池超时）降至 `17.9s`（0 超时），空载/正常负载下 PostgreSQL CPU 降至个位数。

### 2. 已评估并收紧：`work_mem` 预算与当前 Compose 限额
- **历史实测结论**（2026-12-19，`64` 万条 `chats`、单日约 `37.6` 万条、`COUNT(DISTINCT uid)` 排序）：
  - `work_mem=8MB`：`external merge Disk: 13MB`，总耗时 `580.28 ms`（扫描 `67.56 ms`）
  - `work_mem=24MB`：`external merge Disk: 13MB`，总耗时 `617.16 ms`（扫描 `57.01 ms`）
  - `work_mem=48MB`：`quicksort Memory: 31MB`，总耗时 `579.09 ms`（扫描 `54.54 ms`）
- **当前生效配置（总上限 2,912 MiB，含 32 MiB `tmpfs`，以 [docker-compose.yml](docker-compose.yml) 为准）**：
  - PostgreSQL：`1536m`（`shm_size: 512m`、`stop_grace_period: 60s`），`shared_buffers=384MB`、`effective_cache_size=1152MB`、`work_mem=6MB`、`maintenance_work_mem=64MB`、`max_connections=50`、`random_page_cost=1.1`、`effective_io_concurrency=200`、`max_wal_size=2GB`、`autovacuum_vacuum_scale_factor=0.02`、`autovacuum_vacuum_insert_scale_factor=0.02`、全局 `synchronous_commit=on`（采集器批写事务内显式 `SET LOCAL synchronous_commit=off`）、`lock_timeout=3s`、`idle_in_transaction_session_timeout=15s`；
  - 其余容器限额：`api` `512m`（`PG_POOL_MAX=14`、`NNCM_EDGE_CACHE_DIR=/run/nncm-edge-cache`、`NNCM_MEDIA_MODE=worker`、`NNCM_BILI_SYNC_IN_API=0`、`NNCM_PRECOMPRESS=1`、`NNCM_SESSION_CACHE_MS=5000`、`NODE_OPTIONS=--max-old-space-size=320`、`UV_THREADPOOL_SIZE=6`、`MALLOC_ARENA_MAX=2`、`stop_grace_period: 15s`）、`jobs` `192m`（`PG_POOL_MAX=2`、`NODE_OPTIONS=--max-old-space-size=128`、`UV_THREADPOOL_SIZE=2`、`VIPS_CONCURRENCY=1`、`MALLOC_ARENA_MAX=2`、`/tmp/jobs.hb` 轻健康检查、`stop_grace_period: 15s`）、`collector` `256m`（`PG_POOL_MAX=4`、`NODE_OPTIONS=--max-old-space-size=160`、`MALLOC_ARENA_MAX=2`、`stop_grace_period: 15s`）、`caddy` `384m`（`GOMEMLIMIT=300MiB`）、`nncm_edge_cache` `32m`（RAM `tmpfs`）。
  - 保持低 `work_mem`（`6MB`）的原因：临时排序文件已在 Linux 页缓存中，耗时主要在大量 `text` UID 的 CPU 排序本身；调大全局 `work_mem` 几乎无提速，反而在并发查询时增加 OOM 风险。
- **以后并发再上来时的正确改法**（不要盲目调大全局 `work_mem`）：
  1. 用 `GROUP BY` / 哈希去重替代单查询内的 `COUNT(DISTINCT CASE WHEN ...)` 全量排序；
  2. 将高频跨日/全天指标改成按分钟或按房间的增量汇总表（`rollup`），前端直接读预聚合结果；
  3. 注意 `docker-compose.yml` 中 `postgres` 的 `command: -c work_mem=6MB` 优先级高于 `ALTER SYSTEM`，如需调整参数需改 compose 文件并重建 `postgres` 容器。

### 3. 排查参考命令与在线增量迁移
```bash
# 查看活跃慢查询与连接状态
docker exec niuniu-postgres-1 psql -U niuniu -d niuniu -c "SELECT pid, state, round(extract(epoch from (now()-query_start))::numeric, 1) AS sec, left(query, 120) AS query FROM pg_stat_activity WHERE state != 'idle' AND pid <> pg_backend_pid();"
# 查看各容器实时 CPU / 内存
docker stats --no-stream
# Phase 2 在线并发索引建表与 30 天逐日限速回填（先 --dry-run 核对，均使用 CONCURRENTLY + 3s lock_timeout）
docker compose exec api node migrate-phase2.mjs --dry-run --backfill-days=30
docker compose exec api node migrate-phase2.mjs --backfill-days=30 --yield-ms=200
# Phase 3 声明式按日分区迁移（先 --plan 核对，再 --expand 回填，最后短锁 --swap 保留 7 天 legacy 回退表）
docker compose exec api node migrate-phase3-partitions.mjs --plan
docker compose exec api node migrate-phase3-partitions.mjs --expand --backfill-days=30 --yield-ms=200
docker compose exec api node migrate-phase3-partitions.mjs --swap --legacy-tag=$(date +%Y%m%d)
```

采集器在数据库持续故障或停机排空失败时，会将未落库付费礼物与核验弹幕原子写入 `${DATA_DIR}/collector-spill.wal`（上限 64 MiB）并在下次启动自动重放；每次心跳落库后同步更新 `/tmp/collector.hb` 供轻量健康检查使用；检测到 4 张时序表已切换为声明式分区（`relkind = 'p'`）后自动预建未来 3 天分区、按 `finalized_day` 水位 O(1) `DROP TABLE` 过期分区并每日冻结昨日封口分区。

## 第一期运行指标

参见[隔离验收记录、发布与回退检查表](phase-one-verification.md)。

从 API、Collector 的现有容器日志按时间对齐 `[runtime]`、`[slow]`、`[queue]` 与主机监控。每分钟输出一次固定标签统计，耗时桶上界依次为 10、100、500、2000 毫秒和无穷，按四舍五入后的毫秒分桶，不累计。例 `[slow] {"route":"room","status":200,"ms":610}`。每个路由每分钟至多一条慢请求明细，禁止附上原始地址、参数和消息。容器日志仅供运维查看。

- `http.*` 高而 `db.wait` 低时，比较缓存 `hit/stale/joined/refresh/failed`、SQL 执行耗时 `db.sql` 和 `db.analysisSql`（含连接等待的端到端耗时分别为 `db.read`、`db.analysisRead`） 和主机 CPU。合并等待数不等于实际重算次数。`db.wait` 为获取连接耗时，maxWaiting 为获取前观测的等待数；`db.timeout` 包含查询取消。
- `/api/health` 的 ok 表示接口存活，数据库不可达要报错。用户数和容量最多复用 60 秒，collector_ok 单独检查 120 秒心跳。心跳正常时仍需查看采集队列。
- 每 5 秒检查 pending、inFlight、最老待写 age、峰值 peak 和上批 duration（毫秒）。正常摘要每分钟最多一次，持续两次超过 5 秒或连续两次失败触发 queue-alert。首次丢弃立即报 queue-drop，queue-recovered 汇报本次累计。先核对失败时间和消息类型，不要盲目重放礼物。
- 在隔离环境运行 `node --test tests/runtime.test.mjs`，模拟写入停滞、恢复和缓存请求合并。使用本机独立空库 nncm_test（预装 pg_trgm），仅为测试进程设置 NNCM_TEST_DATABASE_URL，执行 `node tests/replay.mjs 1` 对比 2066ede 和工作树。测试只接受 127.0.0.1，每次新建随机 schema，结束删除该 schema，切勿指向业务库。

### 页面刷新与回退

- 消费榜 `GET /api/consumers` 按需构建，启动不预热今日和七日榜。按分组与时间范围复用最多 3 份底表，同键合并。实时榜 60 秒、历史榜 600 秒后刷新，分别额外允许 300 秒、1800 秒旧值。隐私、屏蔽和本人身份仍在分页时按请求投影。
- 每次重建复用分析任务的一个只读连接，在同一游标上按时间与 ID 顺序读取两遍，每批 4096 条。第一遍识别全区间动态门票及重复支付单号，第二遍保留批次边界上下文并累计用户和房间汇总。结束后用一次数组查询补齐用户资料。关注 PG 临时排序空间、`db.analysisRead` 和 `analysis.deadline`，游标读取耗时包含批次处理。不可用按天汇总的全部礼物次数替代付费笔数。
- 单次重建预算为 16384 条窗口明细、4096 种动态门票、65536 条重复非空支付单号明细、40000 位付费用户及 100000 个用户与房间组合。触顶记 `analysis.consumerLimit`，不缓存部分榜单。无可用快照时沿用 503 和 `Retry-After`，应缩短查询区间并核对数据分布。隔离库运行 `node --test tests/consumers-stream.test.mjs tests/control.test.mjs`，核验跨批归因、回滚和连接复用。如需回退，同步恢复 API 镜像中的 server、spending、db 模块，复查健康、采集心跳、消费榜错误率和内存。旧版长区间并发有堆耗尽风险。

- 首页按上海自然日缓存，8 秒后有请求则后台刷新，180 秒后等待重建。访问量仅随正常刷新展示。分站按日期与主播标识缓存 30 秒；内容变更和隐私撤销清除受影响缓存及在途引用。新访客不触发清空。
- 实时总览与今日晚报共用 30 秒基础统计；实时房间 45 秒。键区分范围、起点、固定终点、上海日期与房间，权限在读出后投影。上期随本期快照一起过期。原始分析缓存额外陈旧期限取 10 倍有效期与 300 秒的较大值，不续期；总览和房间轮询可短等 200 毫秒取得新结果。
- 今日总览和房间约 45 秒、多日约 3 分钟刷新，历史关闭自动拉取。用 `node --test tests/runtime.test.mjs` 和隔离回放核对刷新次数与源时间。如有失效异常，回退配套 API 和静态资源版本，重启对应 API 使内存缓存清空，复核管理员与访客结果。

### 隔离库统计对账

按上文准备测试库后执行 `node tests/analytics.mjs`。脚本从 2066ede 取出旧日汇总，在 18 万条规律分布弹幕、少量礼物、跨日经验锚点和活动门票样本上比较逐房结果，并核对 0、1、20、21、80 个高光窗口的样本。空房与原实现一样不写日汇总行。

首次本机 PostgreSQL 16.16 隔离测试，以 EXPLAIN (ANALYZE, BUFFERS) 执行时间为准，三轮中位数，旧版三条独立聚合时间相加，新版一条。今日、7 天、30 天分别由 8.47、51.80、354.54 ms 变为 4.07、14.57、57.53 ms。末轮共享命中页分别由 194、1362、3368 降至 97、681、1684，物理读页均为 0，30 天临时写页从 1014 降至 0。数值仅代表该数据集的数据库工作量，不能换算为线上响应时间。高光按 20 个窗口一批取样，80 个事件由 80 次取样往返降至 4 次。

### 过载与维护

Compose 的 API 服务使用以下三个整数参数。未填写时使用默认值，数值非法会在服务启动时明确报错，变更前可用 `docker compose --env-file deploy/.env.example -f deploy/docker-compose.yml config --quiet` 检查示例渲染。实际范围由 Node 在读取环境时校验。

| 参数 | 默认 | 可选范围 |
| --- | ---: | --- |
| NNCM_ANALYSIS_CONCURRENCY | 2 | 1 至 2 |
| NNCM_ANALYSIS_CAPACITY | 8 | 0 至 32，0 表示不排队 |
| NNCM_ANALYSIS_QUEUE_MS | 5000 | 100 至 8000 毫秒 |

首页后台刷新失败保留合格快照，硬期限取首页 180 秒与总览原期限的较早值。分站缓存 30 秒，最多 16 项。两类缓存同键失败退避 3 秒，繁忙且无合格结果返回 503。权限变化时，分析结果重新按最新权限过滤，无法安全复用的在途响应返回 503。个人展示开关仅清理会员映射、首页、动态昵称和对应账本。

采集器收停机信号后停止接收，等在途事务完成，最多再跑三次剩余批次。8 秒停机预算含连接池关闭。出现 `[shutdown]` 时核对 pending、inFlight、drops 和容器退出码，事务卡住时写入结果可能未知，禁止据此直接重放。正常停机无法替代断电或强制终止时的持久化保障。

- 每个 API 进程默认允许 2 个重建、8 个不同等待任务、每任务 2 条分析读取，排队最多 5 秒。2 秒为早期试验值，调整依据见[生产量级回放](phase-one-scale.md)。对单日和长周期读取，单句预算分别为 5、15 秒，总预算 10、30 秒含等待。仅在任务内复用的只读事务中设置超时，结束后回滚并归还连接。留意 analysis.wait、analysis.full、analysis.waitTimeout、analysis.sqlTimeout 与 db.timeout。
- 过载先核对快照年龄。没有合格结果时返回 503 和 Retry-After，区别于原有限频 429。检查连接池等待和采集队列是否恢复，切勿用循环重启清空缓存。非必要预热争用时跳过。首次清理延后 3 分钟，汇总与清理在同一采集进程内互斥，按原周期触发，失败后下一轮重试。
- 按隔离库说明执行回归验证时，请注意区分以下两类测试：
  1. **无数据库单元测试**（不依赖外部 PostgreSQL，`tests/exam-bank.test.mjs` 默认使用合成题库）：直接执行 `npm test`（其中 3 项数据库相关用例未配库时会标为 `SKIP`）与 `node tests/deploy-script.mjs`；
  2. **需隔离 PostgreSQL 库的测试**（缺环境变量时会静默 `SKIP`，发版涉及后端/SQL 改动时不得以跳过当通过）：设置 `NNCM_TEST_DATABASE_URL` 后跑 `tests/control.test.mjs`、`tests/release.test.mjs`、`tests/analytics.mjs`、`tests/replay.mjs`；设置 `QIAO_TEST_DATABASE_URL` 后跑 `tests/qiaoqiao-pet.test.mjs`。
- 仅为本次命令设置 `OVERLOAD=1` 执行 `node tests/replay.mjs`，锁定临时 schema 内的测试弹幕表，核验旧结果可用、冷请求超限返回 503、探活成功、解锁后新请求可用及 429 限流。恢复异常时回退上一套 API 模块与镜像，采集器单独复核跨日落库情况。
