# Duo Dash · 双行疾驰

一个"一心二用"的反应类小游戏：同时控制左右两艘飞梭，点屏幕左半边 / 右半边让对应飞梭换道，**吃掉能量晶石 ◆、避开尖刺雷 ✸**，漏掉晶石或撞到雷就结束。速度越来越快。

玩法类型参考了《2 Cars》这一类双线操控游戏，但**名字、美术、音乐、地图全部是原创的**（原因见文末「上架风险」）。

## 功能

| 内容 | 说明 |
|---|---|
| 5 张地图 | 霓虹都市 / 深海航道 / 落日沙丘 / 极光雪原 / 星际穿梭，各有配色、背景动效和专属配乐 |
| 解锁 | 任意地图最高分达到 0 / 15 / 30 / 50 / 80 分，依次解锁 |
| 原创配乐 | `www/music.js` 实时合成的电子乐，每张图不同速度、调式、音色；分数越高乐器层越多（25 分进入高潮段） |
| 音效 | 吃晶石的音阶连击音、换道音、撞毁音；带 iPhone 触感反馈 |
| 其他 | 暂停、最高分（本地保存）、新纪录提示、首次游玩教程、音乐/音效开关 |

**在线试玩**：https://fluxzhi-create.github.io/duo-dash/ （手机浏览器直接打开；关掉静音键，先点一下屏幕才有声音）

## 两种模式

- **经典版**：纯粹的双线操控，吃晶石、躲尖刺雷。
- **创意版**：
  - 4 种道具：护盾（两艘各挡一次）、磁铁（自动吸晶石）、慢动作（音乐也会变慢）、双倍得分
  - 金晶石（+3 分、+5 晶币，漏掉不算输）
  - 漂移雷：带虚线圈和箭头，会突然换道
  - 狂热模式：吃晶石攒满狂热条，6 秒内得分翻倍，可以直接撞碎尖刺雷
  - 4 种随机事件：镜像反转（左右操作互换）、晶石雨、极速冲刺、迷雾
  - 晶币：吃晶石、完成任务获得，在「飞梭库」买外观
  - 任务：同时有 3 个，完成后自动换新任务
  - 创意版分数高，所以解锁地图的门槛是经典版的 3 倍
- **小狗**：飞梭库里免费的外观，原型是一只白色卷毛、棕色垂耳的小狗。选它以后晶石会变成骨头，狂热时还会"汪"一声；主菜单上的小狗点一下也会叫。

配乐试听：`music-preview/` 目录下 5 个 mp3（每个约 26 秒，后半段是游戏中高潮段的样子）。

## 目录

```
www/                  游戏本体（HTML + JS，可离线运行）
  index.html          界面
  game.js             游戏逻辑、地图
  music.js            配乐引擎 + 5 首曲子的参数（SONGS）
ios/                  已生成好的 Xcode 工程（Capacitor 9，Swift Package Manager）
assets/               App 图标 1024×1024、启动图
store-screenshots/    App Store 截图，1320×2868（6.9 英寸）
music-preview/        配乐试听 mp3
PRIVACY.md            隐私政策（需要放到一个公开网址上）
```

## 在电脑上先玩一下

```bash
npm run serve
```
然后浏览器打开 http://localhost:8080 。键盘：`←/A` 控制左边，`→/L` 控制右边，空格开始，`Esc` 暂停。

## 上架 App Store 步骤

### 0. 准备
- 一台 Mac，安装最新版 **Xcode**（App Store 免费下载）和 **Node.js 24 或更新版本**（Capacitor 9 的要求）。
- **Apple 开发者账号**：https://developer.apple.com/programs/ ，个人 688 元/年。

### 1. 改成你自己的 ID
打开 `capacitor.config.json`，把 `com.example.duodash` 改成你自己的，比如 `com.你的名字.duodash`（全世界唯一，之后不能改）。
同时 Xcode 里 Signing 也会用到这个 ID。

### 2. 安装并同步
```bash
npm install
```
```bash
npx cap sync ios
```
```bash
npx cap open ios
```

### 3. Xcode 里设置
1. 左侧选 **App** → TARGETS 选 **App** → **Signing & Capabilities**：勾选 *Automatically manage signing*，Team 选你的开发者账号，Bundle Identifier 和第 1 步一致。
2. **General**：Version 填 `1.0`，Build 填 `1`（以后每次上传 Build 都要 +1）。
3. 插上 iPhone，顶部选择你的手机，点 ▶ 运行，真机试玩。
   - 注意：iPhone 侧边**静音键打开时没有声音**，这是 iOS 对游戏音频的默认行为。

### 4. App Store Connect 建 App
https://appstoreconnect.apple.com → 我的 App → ＋ 新建 App
- 名称：`Duo Dash` 被占用的话换一个（例：`Duo Dash: 双行疾驰`）
- 套装 ID：选第 1 步的 ID
- 隐私政策网址：把 `PRIVACY.md` 填上你的邮箱后，放到任意公开网址（GitHub Pages、Notion 公开页都可以）
- App 隐私：选 **"不收集数据"**
- 分级问卷：全部选"无"，结果是 4+
- 类别：游戏 → 街机 / 休闲
- 截图：上传 `store-screenshots/` 里的图（6.9 英寸）
- 版权：`2026 你的名字`

### 5. 打包上传
Xcode 顶部设备选 **Any iOS Device (arm64)** → 菜单 **Product → Archive** → 弹出窗口点 **Distribute App → App Store Connect → Upload**。
十几分钟后在 App Store Connect 的 TestFlight 里能看到这个版本，可以先发给你朋友内测。
没问题就在 App 页面选中这个构建版本，**提交审核**。审核一般 1～3 天。

### 6. 中国大陆区特别注意 ⚠️
- **游戏在中国大陆 App Store 上架必须有「版号」**（国家新闻出版署的网络游戏出版物号），免费游戏也需要，个人基本无法申请。
- 2023 年起大陆区 App 还需要 **ICP 备案**。
- 所以建议：在 App Store Connect →「价格与销售范围」里**先取消勾选中国大陆**，上架香港、台湾、美国、日本等其他地区。你和朋友如果用的是大陆 Apple ID，可以先用 **TestFlight** 玩（TestFlight 不受版号限制）。

## 上架风险，请务必看

1. **不要用《2 Cars》的名字、图、音乐**：那是 Ketchapp 的作品。苹果审核条款 4.1（抄袭）会直接拒绝，原作方也可以投诉下架。本项目的名称、飞梭/晶石/尖刺雷造型、配色、背景、配乐都是新做的，只是玩法类型相同（玩法本身不受版权保护）。
2. **条款 4.3（重复/换皮 App）**：商店里同类双车游戏很多，审核员可能认为差异不够。本项目的 5 张主题地图 + 解锁 + 每张图专属配乐就是为了做出区别。如果被拒，可以在回复里强调这些特色，或者再加内容（比如新道具、每日挑战、Game Center 排行榜）。
3. **条款 4.2（最低功能）**：这是用网页技术打包的 App，但它是完整的离线游戏，带触感反馈，一般能通过。

## 想改东西？

- **调难度**：`www/game.js` 里 `baseSpeed()`（速度）、`spawnIn[s] = H * rand(0.27, 0.46)`（物体间距）。
- **改解锁分数**：`MAPS` 数组里每张图的 `unlock`。
- **改配色**：`MAPS` 里的 `bg`、`a`（左飞梭颜色）、`b`（右飞梭颜色）、`line`。
- **改音乐**：`www/music.js` 底部 `SONGS`：`bpm` 速度，`root` 调（MIDI 音高），`scale` 音阶，`prog` 和弦进行，`drums` 鼓型字符串（16 格一小节，`x` 是打一下），`seed` 换一个数字就会生成一段新旋律。
- 改完 `www/` 后要运行一次 `npx cap sync ios` 再在 Xcode 里运行。
