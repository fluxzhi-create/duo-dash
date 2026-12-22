# 交接说明（给接手的开发者 / AI 助手）

## 项目是什么
Duo Dash（双行疾驰）：双线操控反应类小游戏，竖屏，目标是上架 iOS App Store。
玩法类型参考《2 Cars》，但名字、美术、音乐全部原创，不得使用《2 Cars》的名称、素材或音乐。

## 技术栈
- 游戏本体：纯 HTML + Canvas 2D + Web Audio，无框架、无构建步骤，全部在 `www/`
  - `www/index.html`：界面（菜单、HUD、暂停、结算、图解玩法、飞梭库、任务），CSS 内联
  - `www/game.js`：游戏逻辑、5 张地图定义（`MAPS`）、输入、存档（localStorage，键前缀 `duodash.`）
  - `www/music.js`：音频引擎 + 每张地图的曲子参数（`SONGS`），无音频文件
- iOS 打包：Capacitor 9（Swift Package Manager），工程在 `ios/`，配置在 `capacitor.config.json`
  - 需要 Node.js 24+；`npm install` → `npx cap sync ios` → `npx cap open ios`
  - Info.plist 已设：仅竖屏、隐藏状态栏、arm64、`ITSAppUsesNonExemptEncryption=false`、街机游戏分类
  - 仅 iPhone（`TARGETED_DEVICE_FAMILY = 1`）
  - 插件：@capacitor/haptics（game.js 里通过 `window.Capacitor.Plugins.Haptics` 调用，网页里自动跳过）、@capacitor/status-bar
  - `appId` 目前是占位的 `com.example.duodash`，上架前必须改

## 音频架构（www/music.js）
- **乐曲**：`SYNTH()` 是一个纯 JS 合成器（PolyBLEP 振荡器、双二阶滤波、包络、乒乓延迟、8 线 FDN 混响），用 `SYNTH.toString()` 生成 Blob 放进 Web Worker 运行；Worker 不可用或 10 秒无响应时退回主线程。每首曲子 16 小节（A/B 段），渲染成 4 条立体声分轨：0 铺底、1 律动、2 旋律、3 高潮，32 kHz，每首约 0.5～0.9 秒合成完，最多缓存 2 首。
- **播放**：4 个循环的 AudioBufferSourceNode，按 `level` 淡入淡出分轨（菜单 0、准备 1、游戏 2、25 分或狂热 3）；循环长度是整数个采样，尾音叠回开头，无缝循环。暂停时只压低音量（`duck`），撞车时“磁带停转”，慢动作道具降低播放速率。
- **音效**：启动时用 JS 合成成短缓冲，每次播放一个节点，最多 16 个同时发声。界面 `click`、开关 `toggle` 是无音高的短促“咔哒”。
- **iOS**：`navigator.audioSession.type = 'playback'`（iOS 16.4+）；更老的系统循环播放一段静音 `<audio>` 兜底；App 里 `AppDelegate.swift` 设置 AVAudioSession `.playback` + `.mixWithOthers`，回到前台 / 打断结束时重新激活。
- **自愈**：`touchend / pointerup / click / keydown`（iOS 只认这些为用户手势）时调用 `Music.heal(true)`：上下文没在跑就 resume；resume 后 0.5 秒还不动、或时钟不走、或已关闭，就在手势里整个重建 AudioContext 并接着放当前曲子。切后台 `suspend()`，回前台 `resume()`。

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
- 配乐分层：菜单 0 层，教程 1 层，开局 2 层，25 分起或狂热时 3 层（`Music.play(mapId, level)` / `Music.setLevel`）
- 前 3 局显示操作教程（`duodash.plays`）
- 外观左右分开：`duodash.skinL` / `duodash.skinR`（旧存档的 `duodash.skin` 会被两边沿用）；装了牧牧的一侧晶石画成骨头
- 性能：画布最高按 2 倍清晰度画；背景、中线光晕、行星、飘字都预渲染；每帧不用 shadowBlur；粒子对象复用、数组原地整理；HUD 只改 transform；平时晶币只在内存里加，任务完成 / 结束 / 切后台时才写 localStorage
- `window.__duo` 是调试/自动化测试接口，上架前可删；`Music.debugStream()`、`Music.mixdown()`、`Music._state()`、`Music._fx()` 仅用于测试和导出试听，也可删

## 已验证
- Playwright 模拟 iPhone，在 5 张地图上用自动机器人试玩，无 JS 报错
- 音频：5 首曲子在 Worker 中各 0.7～0.9 秒合成完，合成期间主线程最长帧间隔 20 ms；循环接缝无跳变；响度一致（试听 mp3 约 -19 LUFS，无削波）
- 音频生命周期：切后台 → 回前台 → 触摸后恢复；AudioContext 被关闭 / 卡住后，下一次触摸自动重建并接着放；关掉音乐时不合成也不播放
- 流畅度（无头 Chromium，CPU 降速 4 倍、3 倍屏）：主页 15 → 45～50 fps，游戏中 13 → 30～36 fps，狂热时 10 → 15～21 fps
- 4 种屏幕高度（iPhone 13 / SE，App 内和 Safari 内）主页都能完整显示

## 未完成 / 待办
1. **GitHub Pages 网页试玩还是 404**：Settings → Pages 已设为 Deploy from a branch / main / (root)，也推过新提交，但站点仍返回 404。根目录 `index.html` 会跳转到 `www/`，并有 `.nojekyll`。需要去仓库 Actions 页看 "pages build and deployment" 是否运行或失败。
2. 还没在 Xcode / 真机上跑过（之前的环境没有 Mac）。真机请重点试：静音键开着有没有声音、切后台再回来、来电打断后声音是否恢复
3. 上架：改 appId、Signing、Archive 上传、填 App Store Connect（步骤见 README.md）
4. 中国大陆区上架需要游戏版号和 ICP 备案，建议先不选大陆区，大陆用户用 TestFlight 测试
5. 可选：Game Center 排行榜、更多道具 / 模式，用来降低 4.3 换皮被拒的风险
