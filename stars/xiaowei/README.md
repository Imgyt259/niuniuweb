# 小唯 · GEMINI 0609

这是牛牛宇宙的小唯独立站。入口为 `/star/xiaowei`，对应虎牙房间 `31461014`。在仓库根目录运行 `node dev-preview.mjs`，打开 [本地预览](http://127.0.0.1:3000/star/xiaowei)。跟随仓库的同源路由部署即可。

## 页面文件

- `index.html`、`theme.css`、`theme.js`、`style.css`、`fusion-menu.css`、`rabbit-stage.css`、`rabbit-stage.js`、`app.js` 负责新版「0609 双面兔子洞剧场 × 月光胡萝卜草坡 × 日光/暖灯兔窝客厅」首页、统一浅/深色液态玫瑰雾主题（与白兔昼 / 黑兔夜双面舞台及日夜客厅联动）、兔形玻璃菜单、实时直播状态、精选切片/留言及内嵌页切换。
- `photo-manifest.js`、`photo-quality.js` 负责小唯写真与图库的分级响应式缩略图、取消陈旧滑动加载及按需解码（不再首屏全量预载全部大图）。
- `legacy/`（`app.js`、`cloud-save.js`、`style.css`、`session.js`、`universe.js`、`universe.css`）配合服务端受控模板 `public/xiaowei-frame.html` 提供双面舞台、软软桌宠、签到护照、69 款小卡、人生四格与 609 应援现场（通过 `/stars/xiaowei/legacy/index.html?mode=<cards|cheer|club|wall>&v=20261221-xw5` 白名单路由承载）。
  > 维护注意：`stars/xiaowei/app.js`、`public/xiaowei-frame.html` 与 `server.mjs` 的 `xwFrames` 当前共享固定版本参数 `20261221-xw5`；主站已递归扫描分站文件，但内嵌模板仍采用固定白名单。不要改白名单 URL。修改内嵌资源时只更新受控模板的对应资源内容摘要版本，保持旧框架 URL 兼容。
- `assets/` 存放小唯写真（含分级 WebP 缩略图）、软软形象、软软原声短片（H.264）与界面子集字体（许可见 `assets/OFL-*.txt`）。站内切片通过同源 `/api/bili-cover` 缓存代理获取原视频封面，失败展示标题占位，不直连外部图床。切片视频继续使用外链。

## 在线与本机记录

每分钟向 `GET /api/cosmos/star/xiaowei` 同步公开信息。恢复前台时刷新过期数据。原站来信及切片保留原 ID 与顺序规则。未取到最新数据时标明状态，不生成直播数字。

公开来信使用 `POST /api/cosmos/submit/wall`，点赞使用 `POST /api/cosmos/wall/<id>/like`。视频、图片与梗词分别使用仓库的 `clip`、`gallery`、`meme` 投稿接口。表情包通过图片接口提交。审核与公开范围遵循站内设置。仓库的轻量预览服务仅适合读操作。

主壳接入公共登录组件 `/assets/member-ui.js`（顶栏菜单按钮左侧提供常驻轻量登录/账号状态胶囊，兔耳菜单底栏保留完整账号状态与退出入口，并与内嵌页同源同步身份态）。**签到护照、69 款小卡卡册、豆奶便利店与秘密发现册**支持双模式，并在对应首页客厅卡片、`#/cards` 说明区与卡册/抽卡弹窗、`#/club` 豆奶日常区域及护照/便利店/秘密发现册弹窗内提供就地登录与云同步提醒（未登录提示仅存本机并附一键去登录，已登录收敛为安静的云同步状态，旧后端降级时不误导催登）；`#/wall` 应援墙写信栏与 `#/submit` 投稿页亦同步提供认证徽章/装扮、跨设备点赞去重与投稿额度的轻量提醒（`#/wall` 仅被动接收父页 `xiaowei:member` 推送，不增加额外接口请求）：
- **登录会员**：通过 `GET/POST /api/member/xiaowei-save` 同步至服务端会员云存档（按北京时间结算，抽卡与合成均在服务端完成）；空云端存档且检测到本机已有记录时，提供一次性「继承到云端」或「全新开始」选择（原数据保留在本机）；退出或切号立即清空旧账号内存态；若后端接口尚未部署（返回 404 或落入旧后端管理鉴权 401）自动降级为本机保存，不产生循环请求。
- **未登录游客**：保持当前浏览器 `localStorage` 本地保存，不强制登录。每个当地日签到后获得累计签到天数乘以 7 的当日抽卡次数，同域同浏览器可接续旧版十张收藏与 V12 的 69 款小卡数量。

生日祝福、软软亲密度、豆奶小屋小鱼干/房间装饰、外观主题偏好（`xw.theme`：`auto` / `light` / `dark`，默认跟随系统）、声音工坊成绩和本机应援次数继续以当前浏览器为准。人生四格的本机照片与声音工坊导入剪辑仅在浏览器处理，不上传服务器。

独立演示环境可显式启用 `data-guestbook="native"` 并另配留言及应援服务。仓库版默认走牛牛宇宙的同源接口，灯海统计显示本机累计。无需复制独立演示环境的数据库、隧道程序或配置。

## 主要入口

| 页面 | 位置 |
| --- | --- |
| 双面舞台 | `/star/xiaowei`，可选 `?scene=cotton`、`bubble`、`rose`、`midnight` |
| 签到及生日 | `#club` |
| 小卡及写真 | `#collector`、`#book` |
| 共建写真轮播及舞蹈作品 | `#encore` |
| 来信与软软日记 | `#wall`、`#ruan` |
| 档案、切片与图库 | `#/archive`、`#/clips`、`#/gallery` |
| 全部来信及投稿 | `#/wall`、`#/submit` |

沿用 Gaoyi2 的四幅轮播、三支舞蹈和高赞留言，保留原站共建署名。按播放量或最近发布切换首页切片，按最近或高赞切换首页来信。卡册支持翻页、整理、锁定、重复卡合成、星图与图片导出。应援现场支持长按连击、触摸手势、可选摇一摇和 609 大秀。

更换舞台时会保存选择，也可切回按设备时间自动切换。页尾可关闭页面动效，应援现场有单独的暂停按钮。

## 内嵌页兼容性

四个功能保留原白名单及本机存档。仅点击实际功能时加载 iframe；不再打开菜单就批量预取旧脚本。首页与内嵌模板共用顶层 `source-content.js`，原 `legacy/source-content.js` 暂保留供已缓存的旧模板兼容，后续确认无旧模板流量再删除。移除三个未被引用的顶层旧脚本/样式；生日倒计时仅在包含该组件的模式启动，倒计时和场景轮询均在后台跳过并于恢复前台时刷新。没有新增接口、权限或数据库。豆奶小屋及声音工坊新增 6 张 WebP 与 15 段 WAV；音频许可见 voice/bark-credits.txt，原声来自共建素材。

应援墙使用现有公开接口的 `cosmetics` 字段；只渲染已认证留言且服务端返回的白名单装扮 ID，未认证留言保持普通样式。动效有限循环并支持系统减少动态效果。应援墙列表默认采用固定高度可滚动信箱视口（桌面与左侧写信栏齐高，移动端限制为易滚动高度），支持顶部一键「展开全部 / 收起固定高度」切换，并按每页 10 封来信提供窗口分页（切排序与发新信自动回第 1 页，点赞保位不跳顶）。

## 豆奶小屋与声音工坊

- 豆奶小屋继续使用受控 club frame，新增本机陪伴、小鱼干、房间装饰；不连接牛币账本。在豆奶小屋完成每日签到后，护照弹窗中的「去抽小卡」通过同源 `xiaowei:navigate` 消息跳转至 `#/cards`。
- 切片标题与信息栏、舞蹈标题、豆奶小屋提示与便利店弹窗、抽卡合成/卡册弹窗及声音工坊动态状态与音序槽位均预留固定高度，避免文案换行导致页面上下弹动。
- #/voice 是主视图按需加载的同源 JS 模块，不存在独立 HTML / 第三方 iframe。原视频仅外链；离开页面、后台标签页与 pagehide 均停止声音和节拍。CSS/JS 引用使用站点内容哈希，音频使用固定内容版本 `?v=3018bb728d7b`（音频更新时同步更换），导入剪辑只在本机内存。
- 保留原声按键、混音、变声、真实犬吠鼓机、匿名听力挑战与消消乐。

首页首张写真由 HTML 响应式预载，轮播使用不超过原图真实分辨率的响应式候选（淘汰反向放大的 `-1440.webp`，高分屏直接加载原生高清原图，避免无意义像素膨胀与显存暴涨），切图逐张错峰解码并在前台空闲时仅低优先级预热下一组；页脚边缘过渡采用按四组写真预计算的静态多段 CSS 渐变，移除运行时 Canvas `getImageData` 同步回读；右图暗度改用不透明度叠加替代 `filter: brightness(.78)`；粉丝投稿图集与内嵌相册在网格按 `thumb_url` / `preview_url` 渲染，点开灯箱后渐进无损升级为完整原图 `image_url`；鼠标星光拖尾改为预渲染离屏贴图以去除每帧 `shadowBlur`，并移除 `#menu` 与 `#viewer::backdrop` 的全屏嵌套 `backdrop-filter`。投稿与内容脚本继续按需加载，前台空闲时预热内容，路由切换仅淡入当前视图。

## 统一主题与暗黑模式

- 全站 11 个视图（主壳 6 页、声音工坊 Shadow DOM、4 个受控内嵌页）共用 `theme.css` 的 `--xwt-*` 语义色板、同心圆角阶梯（`8 / 12 / 16 / 24 / 999px`）与克制毛玻璃材质（仅用于顶栏、菜单、分段胶囊、弹窗与音频控件），并通过 `--sm-*` 映射自动适配 `#/submit` 公共投稿组件，不改动公共 `star-modules.css`。
- `theme.js` 在 `<head>` 同步初始化，依据 `localStorage['xw.theme']` 与 `prefers-color-scheme` 在首帧前设置 `data-theme` 与随浅/深色同步的 `theme-color`，避免深色模式白屏闪烁；兔耳菜单底栏提供「自动 / 浅色 / 深色」三态切换，并通过同源 `postMessage` 与 `storage` 事件实时同步至内嵌 iframe 与声音工坊。`#/cheer` 保持沉浸式暗底舞台氛围；全站 11 个视图共用统一固定顶栏（桌面居中浮岛 `max-width: 1480px`、`height: 58px`；移动端贴顶安全区实色圆底栏 `height: 54px`，通过语义变量 `--xwr-header-mobile` 在浅/深色与子页路由间零误差适配，规避移动端 WebView 下 `transform`/`backdrop-filter`/`flex body` 固定栏合成重影与顶隙漏字），切页与滚屏均保持零抖动不拉伸；主菜单与顶栏右侧精准对齐，桌面端支持悬停按钮直接展开轻浮层（不锁滚、不跳屏）与点击固定双态，移动端及触控设备保持点击展开抽屉与背景滚动锁定，移动端提示胶囊落位底部安全区且无 `transform`/`backdrop-filter` 重影。

## 失败与空状态及本地验收

- **失败与空状态**：`GET /api/cosmos/star/xiaowei` 超时或异常时保留本地 `source-content.js` 切片与来信数据，直播徽标显示「直播状态暂未同步」；同源 `/api/bili-cover` 失败时显示 `.original-cover-missing` 标题占位，不降级直连 `*.hdslb.com`；图集某分类为空时展示「暂无图片」提示；内嵌帧加载超时或失败时回退原路由并弹出提示。
- **0609 双面兔子洞剧场与日夜兔窝客厅**：首屏以「大画幅兔耳穹顶主画框 + 怀表幕绳」为核心交互，拉动怀表幕绳或点击镜面翻牌触发圆形兔洞虹膜转场并联动 `window.XiaoweiTheme` 在「白兔昼面（`light`）」与「黑兔夜面（`dark`）」间同步切换全站外观；PC 宽屏（`1480px~1500px` 舞台）在中央放大主画框旁同步呈现 2 幅错落拱形陪展写真（窄桌面展示 1 幅，移动端自动收纳），点击即可切进中央主展并与底部 4 格胶片控制条、`#viewer` 无损大图灯箱实时联动；首屏底部直接融合互动兔兔草坡（随昼夜切换柔粉糖霜山坡与夜色月光山坡，无需下滚即可在首屏看到 3 只弹跳小兔，点击首屏任意空白区域、草坡或底部胶囊即可从点击位置掉落胡萝卜并吸引小兔奔赴进食与弹出小唯弹幕气泡，带 `IntersectionObserver`、`ResizeObserver`、`document.hidden` 与 `prefers-reduced-motion` 停帧守卫，并与下方客厅底色无缝衔接）；下方 6 间拱室客厅随浅/深色自动切换「日光兔窝（奶油玫瑰拱室）」与「地下暖灯兔窝（深梅丝绒暖灯）」，同步更新文案、侧边社交条与共建页脚，承接真实热门切片（同源 `/api/bili-cover`）、精选认证豆奶来信、本机 69 小卡收集进度与软软小鱼干进度，并直达全部 11 个子路由。
- **自动化验证**：在仓库根目录运行：
  - `node --check stars/xiaowei/app.js stars/xiaowei/rabbit-stage.js stars/xiaowei/photo-quality.js stars/xiaowei/theme.js stars/xiaowei/legacy/cloud-save.js stars/xiaowei/legacy/app.js stars/xiaowei/legacy/universe.js stars/xiaowei/legacy/embed.js stars/xiaowei/legacy/cozy-home.js stars/xiaowei/voice/module.js`
  - `node --test tests/xiaowei-compat.test.mjs tests/xiaowei-voice-review.test.mjs`
  - `git diff --check`
- **桌面与手机验收**：运行 `node dev-preview.mjs` 打开 `http://127.0.0.1:3000/star/xiaowei`，分别在桌面 `1440×900`、窄桌面 `1000×900` 与移动 `390×844` 下切换浅色/深色外观，核查全部 11 个子路由直达深链（含 `#/home`、`#/archive`、`#/clips`、`#/gallery`、`#/dance`、`#/cards`、`#/cheer`、`#/club`、`#/wall`、`#/voice`、`#/submit`）、主菜单滚动锁、图集竖图与粉丝投稿灯箱、609 大秀暂停与退出、无横向溢出与控制台零报错。
