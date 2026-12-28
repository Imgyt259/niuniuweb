# 同屏直播（`/live-wall`）

多路同屏直播观看页，采用「控制面走 NNCM，数据面直连虎牙」架构。NNCM 服务器只返回白名单直播间列表与短时签名的虎牙拉流地址，视频流与弹幕均由用户浏览器直接连接虎牙节点，不经过 NNCM 服务器中转，不会随在线人数增加视频带宽费用。

## 入口与权限

- 页面路径：`/live-wall`（支持 `?rooms=<room_id1,room_id2>&layout=1|2|4|9|focus&danmaku=0|1&density=low|normal|high&quality=auto|source|hd|sd` 深链；首页顶栏、首屏星图弹卡、主播专区海报卡、数据中心顶栏与房间详情、对决 PK 页均提供直达入口；顶栏导航直连 `/`、`/data`、`/wallet`、`/exam`，移动端可在展开「设置」折叠栏后快速切换；单格标题栏、侧栏房间卡与离线遮罩均提供返回 `/data#/room/<id>` 与 `/star/<slug>` 的闭环入口）
- 可见性：游客与登录会员均可直接观看；页面顶部复用 `/assets/member-ui.js` 显示主站账号状态，不新建独立账号体系；未单独保存过同屏页暗色偏好时，自动继承首页 `nn-home-theme` 的昼夜偏好
- 房间白名单：仅允许查询 NNCM 已配置的直播间（`STAR_ROSTER` 与 `config.json` 并集），拒绝透传任意外部房间号（返回 `404`）

## 核心架构

1. **后端签名与缓存（[live-wall.mjs](../live-wall.mjs)、[server.mjs](../server.mjs)）**
   - `GET /api/live-wall/rooms`：合并 `rooms` 表开播状态与配置白名单，按房间开播状态排序，10 秒 `SnapshotCache` 缓存，单 IP 每分钟 120 次限流。
   - `GET /api/live-wall/stream/<roomId>`：校验房间号格式（`400`）、白名单（`404`）与房间策略（`disabled` 返回 `403`），按房间缓存上游元数据 **30 秒 + 同键请求合并（single-flight）**，并在每次响应时为各条线路独立签发匿名观众 `u` 与不重复 `seqid`（不增加上游请求且避免复用签名触发虎牙节点提前 EOF），支持 `?refresh=1`（按房间 5 秒冷却），单 IP 每分钟 60 次（刷新 20 次）限流。上游波动时优先回退短时旧缓存，冷启动失败返回 `502`。
   - 返回结构同时包含 `AL` / `TX` / `HS` 三条线的签名 `flv_url` / `hls_url`、清晰度列表 `bitrates` 及弹幕房间标识 `presenter_uid` / `channel_id` / `sub_channel_id`。
2. **浏览器直连播放（[public/live-wall.html](../public/live-wall.html)、[public/assets/live-wall.js](../public/assets/live-wall.js)）**
   - 自托管 `mpegts.js` v1.8.2（Apache-2.0，见 [mpegts.min.js](../public/assets/mpegts.min.js) 与 [mpegts.LICENSE.txt](../public/assets/mpegts.LICENSE.txt)），零外部第三方脚本。
   - 视觉与主站保持一致（珍珠浅灰底 `#f5f5f7` + 暖橙强调 `#b94708`），同时在顶栏提供「关灯 / 开灯」（快捷键 `L`）一键切换暗色影院观影主题。
   - 支持 `1 / 2 / 4 / 9 宫格` 与 `聚焦模式`（1 大 + 多小），上限 9 路；支持每格独立开关声音与独立音量调节（多路同时发声 / 混音，并按房间记住各自音量；双击或右键单格喇叭可一键「独听」），首次主动点选主播自动仅开启第 1 路声音防炸麦，刷新自动恢复全静音时在视频顶栏常驻「点击开声」胶囊，顶栏「全静音」（快捷键 `M`）可一键静音全部画面；挂在墙上的未开播卡片在 30 秒状态轮询检测到开播后自动静默起播。
   - **画质策略与真实分辨率角标**：顶栏提供「画质智能 / 全部原画 / 全部超清 / 全部流畅」全局切换。智能模式下 1 屏、2 屏与聚焦主画面默认直接拉 `ratio=0`（原画 / 最高清晰度），3 至 4 屏优先 `超清 2000`（无此档时回退原画），5 至 9 屏默认低码率省客户端带宽；每格标题栏实时读取 `<video>.videoWidth × videoHeight` 显示实际分辨率（如 `1080p`、`720p`、`450p`），悬停标题胶囊可见实时延迟与拉流速度。切换画质仅改浏览器直连虎牙的 URL 参数，不增加 NNCM 服务器流量或请求。
   - **双端清屏、换位与分享**：支持全局「清屏」模式（快捷键 `C`：PC 端移开鼠标隐藏全部标题胶囊、提示条与全站公告栏，移动端收起顶栏、公告栏与浮层并保留右下角「退出清屏」悬浮胶囊）；移动端默认单行极简顶栏（低频控制、主站快捷导航与弹幕密度收进「设置」折叠栏，竖屏隐藏无效的 1/2/4/9 布局条），视频开播 2.5 秒后自动隐控、轻点画面显隐并 3.5 秒自动收起，弹幕字号缩至 `12px` 限制在上半屏。支持 PC 标题栏拖拽换位、卡片一键「置顶」到第 1 格，以及顶栏一键「分享」复制当前多屏组合链接（`?rooms=...&layout=...&danmaku=...&density=...&quality=...`）。
   - **影院交互与快捷键**：侧栏按「正在直播 / 暂未开播」分组，整卡点击即可加入或移出同屏；`2 屏` 铺满全宽双屏，`4 屏`（2×2）、`9 屏`（3×3）与 `聚焦` 均按视口高度自适应一屏装全、无需上下滚动；支持双击画面切聚焦或单格全屏，以及键盘快捷键（`1/2/4/9/0` 切布局、`S` 侧栏、`D` 弹幕、`M` 全静音、`L` 关灯/开灯、`C` 清屏、`F` 全屏）。
   - **跨线路分流**：虎牙 HTTP-FLV 节点实测为 HTTP/1.1，前端按各域名当前活跃连接数自动把多路画面分散到 `al.flv.huya.com`、`tx.flv.huya.com`、`hs.flv.huya.com`，绕开浏览器单域名 6 连接上限。
   - **双 `<video>` 无缝热切线与画面防卡死自愈**：每格内置主/备两个 `<video>`，切线路、切清晰度或刷新重连时先在备用标签拉流并等待首帧（`requestVideoFrameCallback` / `loadeddata`）再原子切换并销毁旧实例，避免黑屏闪烁；启用 `liveSync` 柔性追帧替代硬跳 seek、基于 `requestVideoFrameCallback` 真实已渲染帧数的看门狗、流内 `MEDIA_INFO` 分辨率切换主动重建 MSE 解码器、`visibilitychange` 回前台追帧，以及连续冻帧自动跨 CDN 轮换。
   - **移动端跨浏览器兼容与自适应兜底**：
     - **播放回退**：全 `<video>` 启用 `playsinline`、`webkit-playsinline`、`x5-playsinline` 与 `disableRemotePlayback`；FLV 能力检测同时校验 `mpegts.isSupported()` 与 `getFeatureList().mseLivePlayback`；当 iOS WKWebView / 国产定制浏览器在 MSE/FLV 初始化、起播报错或 7.5 秒首帧超时后自动降级为原生 HLS（`m3u8`）并支持跨 CDN 线路与超时回退，不再将播放器异常误报为网络请求失败，且 `NotSupportedError` / 原生媒体错误不再被自动播放提示覆盖；看门狗仅对 MSE 链路启用帧回调冻帧、`stream-dry` 与缓冲漂移检测，避免误杀原生 HLS（iOS Safari / 夸克 / vivo 等）正常播放。
     - **运行时三阶音频焦点自检与单播保底模式**：PC 端、iOS Safari/iPadOS 与支持多路混音的浏览器保持原生独立混音不变；移动端多路智能画质自动收敛到超清/流畅档位减轻解码压力；音频切换采用「先全静音旧路、再开声新路」两阶段同步并按三阶渐进恢复：① 简单单音频焦点浏览器（如微信 XWeb）在 220ms 交接后直接静音保活旧路；② 若 Chromium `WasAlwaysMuted()` 导致旧路静音后恢复仍抢占音频焦点（如部分安卓 Edge / 小米浏览器 MSE 链路），自动将静音路通过备用 `<video>` 无缝热切为无音轨纯视频 MSE（`mpegts.js` `hasAudio: false`，不创建音频 `SourceBuffer` 并重置旧 `<video>`），在单路出声下继续保持多屏同播；③ 若内核连无音轨或原生 HLS 双播也强行单实例互斥（如部分夸克/定制播放器接管），则快速收敛为**「单播保底」模式**（优先保留当前有声房间，顶栏/移动端设置栏亦提供「单播保底」手动开关），其余房间以待机卡片留在墙上，点任意待机卡片可先释放旧解码器再秒切播放，随时可一键「恢复多路同播」。
     - **三层全屏兜底**：单格全屏按「标准容器全屏（保留弹幕）→ 原生视频全屏（iPhone Safari / Edge `webkitEnterFullscreen`）→ CSS 视口铺满全屏（夸克等受限内核）」逐级降级；整墙全屏在不支持容器全屏的移动端浏览器自动降级为清屏铺满模式。
3. **浏览器直连弹幕（[public/assets/huya-danmaku.js](../public/assets/huya-danmaku.js)）**
   - 复用站内 JCE/Tars 协议思路实现零依赖浏览器端编解码器，直接连接 `wss://cdnws.api.huya.com` 订阅 `live:<uid>` / `chat:<uid>` 并维持 25 秒应用层心跳。
   - 支持全局弹幕开关、单格弹幕开关与 `精简 / 适中 / 密集` 密度限流，所有弹幕文本使用 `textContent` 安全渲染；页面切后台（`document.hidden`）自动丢弃新弹幕与跳过轮询。

## 房间策略与运维开关

- 可在 `config.json` 为单间配置 `"live_wall_policy": "allow" | "client_guard" | "disabled"`（默认 `allow`）。
- 支持环境变量即时覆写（无需改代码）：
  - `NNCM_LIVE_WALL_DISABLED_ROOMS`：逗号分隔的禁用房间号列表（接口返回 `403`）。
  - `NNCM_LIVE_WALL_GUARD_ROOMS`：逗号分隔的观时提醒房间号列表（前端播放前弹出虎牙有效观时提示）。
- [deploy/Caddyfile](../deploy/Caddyfile) 仅对 `/live-wall` 与 `/live-wall/` 局部放行 `Referrer-Policy: no-referrer`、`connect-src`（`'self' https: wss://cdnws.api.huya.com`，兼容虎牙 `TX` 等线路 302 重定向到运营商边缘节点域）、`media-src`（`'self' blob: https:`）与 `worker-src`（`'self' blob:`）；`script-src` 与其余所有页面保持原严格策略不变。

## 已知限制

- 网页直连虎牙流不计入虎牙官方账号的有效观时与粉丝牌亲密度，页面已提供明确提示与原直播间直达外链。
- 虎牙 `mp.huya.com` 拉流签名与 `wss://cdnws.api.huya.com` 属于非公开接口，若虎牙后续调整风控参数，仅需更新 `live-wall.mjs` 或 `huya-danmaku.js` 即可恢复，异常时单格自动降级为封面卡与原直播间外链。
- 移动端受硬件解码器与带宽限制，小屏自动切为单列纵向排版。
