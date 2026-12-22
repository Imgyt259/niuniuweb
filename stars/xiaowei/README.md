# 小唯 · GEMINI 0609

这是牛牛宇宙的小唯独立站。入口为 `/star/xiaowei`，对应虎牙房间 `31461014`。在仓库根目录运行 `node dev-preview.mjs`，打开 [本地预览](http://127.0.0.1:3000/star/xiaowei)。跟随仓库的同源路由部署即可。

## 页面文件

- `index.html`、`style.css`、`app.js` 负责新版融合写真首页、兔形玻璃菜单、实时直播状态、精选切片/留言及内嵌页切换。
- `photo-manifest.js`、`photo-quality.js` 负责小唯写真与图库的分级响应式缩略图、取消陈旧滑动加载及按需解码（不再首屏全量预载全部大图）。
- `legacy/`（`app.js`、`style.css`、`session.js`、`universe.js`、`universe.css`、`source-content.js`）配合服务端受控模板 `public/xiaowei-frame.html` 提供双面舞台、软软桌宠、签到护照、69 款小卡、人生四格与 609 应援现场（通过 `/stars/xiaowei/legacy/index.html?mode=<cards|cheer|club|wall>&v=20261221-xw5` 白名单路由承载）。
  > 维护注意：`stars/xiaowei/app.js`、`public/xiaowei-frame.html` 与 `server.mjs` 的 `xwFrames` 当前共享固定版本参数 `20261221-xw5`，且 `getStarDirHash` 仅扫描分站顶层目录；修改 `legacy/` 或上述文件时须同步核对版本参数，以免触发 404 或 1 年 immutable 强缓存锁死。
- `assets/` 存放小唯写真（含分级 WebP 缩略图）、软软形象、软软原声短片（H.264）与界面子集字体（许可见 `assets/OFL-*.txt`）。站内切片使用原视频封面和外链。

## 在线与本机记录

每分钟向 `GET /api/cosmos/star/xiaowei` 同步公开信息。恢复前台时刷新过期数据。原站来信及切片保留原 ID 与顺序规则。未取到最新数据时标明状态，不生成直播数字。

公开来信使用 `POST /api/cosmos/submit/wall`，点赞使用 `POST /api/cosmos/wall/<id>/like`。视频、图片与梗词分别使用仓库的 `clip`、`gallery`、`meme` 投稿接口。表情包通过图片接口提交。审核与公开范围遵循站内设置。仓库的轻量预览服务仅适合读操作。

签到、卡册、生日祝福、发现册、豆奶包装、软软亲密度和本机应援次数以当前浏览器为准。每个当地日签到后获得累计签到天数乘以 7 的当日抽卡次数。同域同浏览器可接续旧版十张收藏与 V12 的 69 款小卡数量、当日已用抽数。人生四格的本机照片仅在浏览器处理。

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
