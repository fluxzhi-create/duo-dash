# 交接说明（给接手的开发者 / AI 助手）

## 项目是什么
Duo Dash（双行疾驰）：双线操控反应类小游戏，竖屏，目标是上架 iOS App Store。
玩法类型参考《2 Cars》，但名字、美术、音乐全部原创，不得使用《2 Cars》的名称、素材或音乐。

## 技术栈
- 游戏本体：纯 HTML + Canvas 2D + Web Audio，无框架、无构建步骤，全部在 `www/`
  - `www/index.html`：界面（菜单、HUD、暂停、结算、玩法说明），CSS 内联
  - `www/game.js`：游戏逻辑、5 张地图定义（`MAPS`）、输入、存档（localStorage，键前缀 `duodash.`）
  - `www/music.js`：程序化配乐引擎（实时合成，无音频文件）+ 每张地图的曲子参数（`SONGS`）
- iOS 打包：Capacitor 9（Swift Package Manager），工程在 `ios/`，配置在 `capacitor.config.json`
  - 需要 Node.js 24+；`npm install` → `npx cap sync ios` → `npx cap open ios`
  - Info.plist 已设：仅竖屏、隐藏状态栏、arm64、`ITSAppUsesNonExemptEncryption=false`、街机游戏分类
  - 仅 iPhone（`TARGETED_DEVICE_FAMILY = 1`）
  - 插件：@capacitor/haptics（game.js 里通过 `window.Capacitor.Plugins.Haptics` 调用，网页里自动跳过）、@capacitor/status-bar
  - `appId` 目前是占位的 `com.example.duodash`，上架前必须改

## 资源
- `assets/icon-1024.png`：App 图标（已放进 `ios/App/App/Assets.xcassets/AppIcon.appiconset/`）
- `assets/splash-2732.png`：启动图（已放进 Splash.imageset）
- `store-screenshots/`：App Store 6.9 英寸截图（1320×2868）
- `music-preview/`：5 首配乐录音试听（mp3）
- `PRIVACY.md`：隐私政策（不收集数据），需填联系邮箱并放到公开网址

## 游戏规则要点（game.js）
- 4 条车道，左右各 2 条；点左/右半屏切换对应飞梭车道。键盘：←/A、→/L，空格开始，Esc 暂停
- 物体：`gem`（菱形晶石，必须吃，漏掉 = 结束）、`mine`（尖刺雷，碰到 = 结束）
- 速度：`baseSpeed()`；间距：`spawnIn[s] = H * rand(0.27, 0.46)`；同侧同类型最多连续 2 个
- 地图解锁看全局最高分：0 / 15 / 30 / 50 / 80
- 配乐分层：菜单 0 层，开局 2 层，25 分起 3 层（`Music.setLevel`）
- 前 3 局显示操作教程（`duodash.plays`）
- `window.__duo` 是调试/自动化测试接口，上架前可删；`Music.debugStream()` 仅用于录音试听，也可删

## 已验证
- Playwright 模拟 iPhone，在 5 张地图上用自动机器人试玩，无 JS 报错
- 配乐录音的实测节拍与设定一致

## 未完成 / 待办
1. **GitHub Pages 网页试玩还是 404**：Settings → Pages 已设为 Deploy from a branch / main / (root)，也推过新提交，但站点仍返回 404。根目录 `index.html` 会跳转到 `www/`，并有 `.nojekyll`。需要去仓库 Actions 页看 "pages build and deployment" 是否运行或失败。
2. 还没在 Xcode / 真机上跑过（之前的环境没有 Mac）
3. 上架：改 appId、Signing、Archive 上传、填 App Store Connect（步骤见 README.md）
4. 中国大陆区上架需要游戏版号和 ICP 备案，建议先不选大陆区，大陆用户用 TestFlight 测试
5. 可选：Game Center 排行榜、更多道具 / 模式，用来降低 4.3 换皮被拒的风险
