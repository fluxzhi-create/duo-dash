// Duo Dash — 双行疾驰
// 同时控制左右两艘飞梭：吃掉能量晶石 ◆，避开尖刺雷 ✸。
// 两种模式：经典版（纯粹的双线操控）/ 创意版（道具、狂热、随机事件、晶币、皮肤、任务）
'use strict';

(() => {
  // ================= 地图 =================
  // 五张地图五种画风（画风的具体画法在 styles.js）。a / b 是左右两边的颜色，line 是车道线颜色。
  const MAPS = [
    { id: 'neon', name: '霓虹都市', en: 'NEON CITY', tag: '霓虹科技', unlock: 0, speed: 1.0,
      bg: ['#140d36', '#2c1663'], line: '#9b87ff', a: '#ff3d8b', b: '#21e6c1', grid: 'rgba(155,135,255,.10)', theme: '#140f33' },
    { id: 'sketch', name: '涂鸦本', en: 'DOODLE BOOK', tag: '手绘', unlock: 15, speed: 0.97,
      bg: ['#fbf7ec', '#f3ecd9'], line: '#5a5246', a: '#f0465a', b: '#2f8fe0', theme: '#fbf7ec' },
    { id: 'anime', name: '晴空之上', en: 'SKY HIGH', tag: '动漫', unlock: 30, speed: 1.0,
      bg: ['#2a72d4', '#bfe6ff'], line: '#ffffff', a: '#ff5d8f', b: '#ffb21e', theme: '#2a72d4' },
    { id: 'ink', name: '水墨山水', en: 'INK & MIST', tag: '水墨', unlock: 50, speed: 1.04,
      bg: ['#f4eddc', '#ebe1c9'], line: '#2a2723', a: '#d6402c', b: '#2c6b9b', theme: '#f4eddc' },
    { id: 'pixel', name: '像素原野', en: 'PIXEL MEADOW', tag: '像素', unlock: 80, speed: 1.1,
      bg: ['#56b054', '#48a04a'], line: '#d6e2ac', a: '#ff4f3a', b: '#2c8cff', theme: '#56b054' },
  ];
  // 旧版地图（深海 / 沙丘 / 雪原 / 星际）换成了新画风：每张图的最高分搬到同一位置的新图上
  const OLD_IDS = { ocean: 'sketch', desert: 'anime', snow: 'ink', space: 'pixel' };

  // ================= 创意版内容定义 =================
  const SKINS = [
    { id: 'dart', name: '疾风飞梭', price: 0 },
    { id: 'pup', name: '牧牧', price: 0 },
    { id: 'ufo', name: '星际飞碟', price: 150 },
    { id: 'paper', name: '纸飞机', price: 300 },
    { id: 'comet', name: '小彗星', price: 500 },
    { id: 'bolt', name: '闪电', price: 800 },
  ];
  const POWERS = {
    shield: { name: '护盾', dur: 12, col: '#ffd54a', desc: '两艘飞梭各挡一次危险' },
    magnet: { name: '磁铁', dur: 6, col: '#ff7ad9', desc: '自动吸取同侧晶石' },
    slow: { name: '慢动作', dur: 6, col: '#7ad7ff', desc: '世界变慢' },
    double: { name: '双倍', dur: 8, col: '#9dff6a', desc: '得分翻倍' },
  };
  // 随机事件。warn：横幅预警多久后开始；cd：开始前在屏幕中间倒数 3·2·1
  const EVENTS = {
    mirror: { name: '⇄ 镜像反转', sub: '左右操作互换', dur: 6, warn: 2.6, cd: true },
    meteor: { name: '晶石雨', sub: '漏掉不算输，尽情吃', dur: 7, warn: 1.6 },
    rush: { name: '极速冲刺', sub: '速度加快，坚持住', dur: 5, warn: 2.6, cd: true },
    fog: { name: '迷雾来袭', sub: '上方会被雾遮住', dur: 7, warn: 2.6, cd: true },
  };
  // 创意版难度阶梯：按吃到的晶石数升级（晶石雨里吃的不算），每一级只多一样新东西
  const LEVELS = [
    { at: 0, name: '热身', sub: '先熟悉节奏：只有晶石和尖刺雷', icon: 'lv1' },
    { at: 15, name: '道具', sub: '道具出现了：碰到就生效', icon: 'shield' },
    { at: 30, name: '金晶石', sub: '金晶石 +3 分，漏掉也不算输', icon: 'gold' },
    { at: 45, name: '晶石雨', sub: '第一个随机事件：尽情吃', icon: 'meteor', ev: 'meteor' },
    { at: 60, name: '漂移雷', sub: '带箭头的尖刺雷会突然换道', icon: 'drift' },
    { at: 80, name: '迷雾', sub: '新事件：上方会起雾', icon: 'fog', ev: 'fog' },
    { at: 100, name: '冲刺', sub: '新事件：一小段加速', icon: 'rush', ev: 'rush' },
    { at: 120, name: '镜像', sub: '新事件：左右操作互换', icon: 'mirror', ev: 'mirror' },
    { at: 140, name: '全开', sub: '所有玩法随机出现，冲高分吧！', icon: 'fever' },
  ];
  const LV_POWER = 1, LV_GOLD = 2, LV_DRIFT = 4;
  const MISSION_POOL = [
    { k: 'gems', ns: [20, 35, 50], text: n => `单局吃到 ${n} 颗晶石`, reward: n => n * 2 },
    { k: 'score', ns: [30, 50, 80], text: n => `单局得分达到 ${n}`, reward: n => n * 2 },
    { k: 'power', ns: [2, 3, 5], text: n => `单局拾取 ${n} 个道具`, reward: n => n * 25 },
    { k: 'fever', ns: [1, 2, 3], text: n => `单局触发 ${n} 次狂热`, reward: n => n * 50 },
    { k: 'gold', ns: [2, 4, 6], text: n => `单局吃到 ${n} 颗金晶石`, reward: n => n * 20 },
    { k: 'events', ns: [1, 2, 3], text: n => `单局挺过 ${n} 次随机事件`, reward: n => n * 40 },
    { k: 'shield', ns: [1, 2], text: n => `单局用护盾挡住 ${n} 次危险`, reward: n => n * 45 },
    { k: 'smash', ns: [5, 10, 15], text: n => `狂热时撞碎 ${n} 颗尖刺雷`, reward: n => n * 6 },
  ];

  // ================= 存档 =================
  const store = {
    get(k, d) { try { const v = localStorage.getItem('duodash.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('duodash.' + k, JSON.stringify(v)); } catch (e) {} },
  };
  const save = {
    best: store.get('best', {}),           // 经典版每张地图最高分
    bestC: store.get('bestC', {}),         // 创意版每张地图最高分
    bestAll: store.get('bestAll', 0),      // 经典版全局最高分
    bestAllC: store.get('bestAllC', 0),    // 创意版全局最高分（解锁门槛是经典版的 3 倍）
    map: store.get('map', 0),
    mode: store.get('mode', 'classic'),
    plays: store.get('plays', 0),
    playsC: store.get('playsC', 0),
    music: store.get('music', true),
    sfx: store.get('sfx', true),
    coins: store.get('coins', 0),
    skins: store.get('skins', ['dart', 'pup']),
    skin: store.get('skin', 'dart'),
    missions: store.get('missions', null),
  };
  if (!save.skins.includes('pup')) save.skins.push('pup');   // 小狗皮肤免费送给所有玩家
  // 旧地图的最高分搬到同一位置的新画风地图上（第一次打开新版时做一次）
  ['best', 'bestC'].forEach(k => {
    const t = save[k]; let moved = false;
    for (const o in OLD_IDS) if (o in t) { t[OLD_IDS[o]] = Math.max(t[OLD_IDS[o]] || 0, t[o]); delete t[o]; moved = true; }
    if (moved) store.set(k, t);
  });
  // 左右两边可以装不同的外观（旧存档只有一个 skin，两边都沿用它）
  save.skinL = store.get('skinL', save.skin);
  save.skinR = store.get('skinR', save.skin);
  const skinOf = side => (side ? save.skinR : save.skinL);
  const anyPup = () => save.skinL === 'pup' || save.skinR === 'pup';
  const isUnlocked = i => save.bestAll >= MAPS[i].unlock || save.bestAllC >= MAPS[i].unlock * 3;
  if (!isUnlocked(save.map)) save.map = 0;
  const creative = () => save.mode === 'creative';
  const bestTable = () => creative() ? save.bestC : save.best;

  function newMission(exclude) {
    const pool = MISSION_POOL.filter(m => !exclude.includes(m.k));
    const m = pool[Math.floor(Math.random() * pool.length)];
    const n = m.ns[Math.floor(Math.random() * m.ns.length)];
    return { k: m.k, n };
  }
  if (!Array.isArray(save.missions) || save.missions.length !== 3) {
    save.missions = [];
    for (let i = 0; i < 3; i++) save.missions.push(newMission(save.missions.map(m => m.k)));
    store.set('missions', save.missions);
  }
  const missionDef = m => MISSION_POOL.find(p => p.k === m.k);

  // ================= 画布 =================
  const cvs = document.getElementById('game');
  const g = cvs.getContext('2d', { alpha: false }) || cvs.getContext('2d');   // 不透明画布：每帧合成更省
  let W = 0, H = 0, dpr = 1, laneW = 0, playerY = 0, shipW = 0, shipH = 0, objR = 0;
  let map = MAPS[save.map];
  let style = Styles.get(map.id);                 // 当前地图的画风（具体画法在 styles.js）
  const view = { W: 0, H: 0, dpr: 1, laneW: 0 };  // 交给画风的视图尺寸
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  let sprites = {};
  let ox = 0, oy = 0;            // 屏幕震动的偏移量
  const hd = () => Math.min(window.devicePixelRatio || 1, 3);   // 界面里的小插图按真实清晰度画

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);   // 3 倍屏也按 2 倍画：像素少一半多，手机上明显更流畅
    W = window.innerWidth; H = window.innerHeight;
    cvs.width = Math.round(W * dpr); cvs.height = Math.round(H * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    laneW = W / 4;
    shipW = Math.min(laneW * 0.42, 44);
    shipH = shipW * 1.6;
    objR = Math.min(laneW * 0.2, 22);
    playerY = H * 0.78;
    view.W = W; view.H = H; view.dpr = dpr; view.laneW = laneW;
    buildSprites();
    players.forEach(p => { p.x = p.tx = laneX(p.side, p.lane); });
    if (shown.has('shop')) buildPreview();
  }

  // ================= 预渲染精灵 =================
  // 画布边长取整数（而且是偶数）个像素：贴到屏幕上不会被重新采样，边缘更清楚，像素风也能对齐像素格
  function makeSprite(size, draw, r = dpr) {
    const n = Math.ceil((size + 36) * r / 2) * 2, s = n / r;
    const c = document.createElement('canvas');
    c.width = c.height = n;
    const x = c.getContext('2d'); x.scale(r, r); x.translate(s / 2, s / 2);
    draw(x);
    return { c, s };
  }
  function dartPath(x, w, h) {
    x.beginPath();
    x.moveTo(0, -h / 2);
    x.bezierCurveTo(w * 0.32, -h * 0.32, w * 0.5, -h * 0.02, w * 0.5, h * 0.3);
    x.lineTo(w * 0.22, h / 2);
    x.lineTo(0, h * 0.4);
    x.lineTo(-w * 0.22, h / 2);
    x.lineTo(-w * 0.5, h * 0.3);
    x.bezierCurveTo(-w * 0.5, -h * 0.02, -w * 0.32, -h * 0.32, 0, -h / 2);
    x.closePath();
  }
  // 牧牧（小狗）：白色卷毛、深棕色大耳朵、一侧眼睛有棕色斑、黑鼻子，脖子上戴着车道颜色的项圈
  const FUR = '#f4f1ec', BROWN = '#4b2e25', BROWN2 = '#6a4334';
  function drawPup(x, w, col, blink = false) {
    const r = w * 0.5;
    // 发光
    glow(x, col, 16);
    x.beginPath(); x.arc(0, 0, r * 1.05, 0, 7); x.fillStyle = FUR; x.fill(); x.shadowBlur = 0;
    // 头部卷毛轮廓
    x.fillStyle = FUR;
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; x.beginPath(); x.arc(Math.cos(a) * r * 0.82, Math.sin(a) * r * 0.78 - r * 0.05, r * 0.24, 0, 7); x.fill(); }
    x.beginPath(); x.arc(0, -r * 0.02, r * 0.82, 0, 7); x.fill();
    // 头顶和左眼的棕色斑块
    x.fillStyle = BROWN;
    x.beginPath(); x.ellipse(-r * 0.36, -r * 0.28, r * 0.42, r * 0.5, 0.35, 0, 7); x.fill();
    x.beginPath(); x.ellipse(r * 0.18, -r * 0.62, r * 0.42, r * 0.24, 0.1, 0, 7); x.fill();
    // 中间白色的额头条纹
    x.fillStyle = FUR; x.beginPath(); x.ellipse(-r * 0.02, -r * 0.42, r * 0.13, r * 0.32, 0, 0, 7); x.fill();
    // 耳朵：盖在脸两侧、垂下来的深棕卷毛
    [-1, 1].forEach(s => {
      x.save(); x.translate(s * r * 0.8, r * 0.18); x.rotate(s * 0.18);
      x.beginPath(); x.ellipse(0, 0, r * 0.3, r * 0.66, 0, 0, 7); x.fillStyle = BROWN; x.fill();
      x.fillStyle = BROWN2; for (let i = 0; i < 5; i++) { x.beginPath(); x.arc(s * (i % 2 ? r * 0.08 : -r * 0.06), -r * 0.44 + i * r * 0.22, r * 0.11, 0, 7); x.fill(); }
      x.fillStyle = BROWN; x.beginPath(); x.arc(0, r * 0.62, r * 0.2, 0, 7); x.fill();
      x.restore();
    });
    // 眼睛
    x.fillStyle = '#16100e';
    if (blink) { x.lineWidth = r * 0.08; x.strokeStyle = '#16100e'; [-1, 1].forEach(s => { x.beginPath(); x.moveTo(s * r * 0.3 - r * 0.1, -r * 0.12); x.lineTo(s * r * 0.3 + r * 0.1, -r * 0.12); x.stroke(); }); }
    else [-1, 1].forEach(s => { x.beginPath(); x.arc(s * r * 0.3, -r * 0.12, r * 0.12, 0, 7); x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.arc(s * r * 0.3 + r * 0.04, -r * 0.16, r * 0.04, 0, 7); x.fill(); x.fillStyle = '#16100e'; });
    // 嘴套、鼻子、舌头
    x.fillStyle = '#fffdf9'; x.beginPath(); x.ellipse(0, r * 0.3, r * 0.34, r * 0.26, 0, 0, 7); x.fill();
    x.fillStyle = '#16100e'; x.beginPath(); x.ellipse(0, r * 0.18, r * 0.15, r * 0.11, 0, 0, 7); x.fill();
    x.fillStyle = '#ff8fa3'; x.beginPath(); x.ellipse(0, r * 0.46, r * 0.08, r * 0.1, 0, 0, 7); x.fill();
    // 项圈
    x.strokeStyle = col; x.lineWidth = r * 0.14; x.beginPath(); x.arc(0, r * 0.05, r * 0.86, 0.55, Math.PI - 0.55); x.stroke();
    x.fillStyle = '#ffd54a'; x.beginPath(); x.arc(0, r * 0.92, r * 0.11, 0, 7); x.fill();
  }
  function bone(x, r, fill, inner) {
    x.save(); x.rotate(-0.5);
    x.fillStyle = fill;
    x.fillRect(-r * 0.7, -r * 0.2, r * 1.4, r * 0.4);
    [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(([a, b]) => { x.beginPath(); x.arc(a * r * 0.72, b * r * 0.2, r * 0.27, 0, 7); x.fill(); });
    if (inner) { x.fillStyle = inner; x.fillRect(-r * 0.55, -r * 0.07, r * 1.1, r * 0.14); }
    x.restore();
  }

  // 飞梭外观（也用于商店预览）
  function drawShip(x, skin, w, h, col) {
    if (skin === 'pup') { drawPup(x, w * 1.25, col); return; }
    glow(x, col, 16); x.fillStyle = col;
    if (skin === 'ufo') {
      x.beginPath(); x.ellipse(0, h * 0.05, w * 0.62, h * 0.26, 0, 0, Math.PI * 2); x.fill();
      x.shadowBlur = 0;
      x.beginPath(); x.ellipse(0, h * 0.05, w * 0.42, h * 0.15, 0, 0, Math.PI * 2); x.fillStyle = 'rgba(255,255,255,.25)'; x.fill();
      x.beginPath(); x.arc(0, -h * 0.05, w * 0.24, Math.PI, 0); x.closePath(); x.fillStyle = '#fff'; x.fill();
      for (let i = -2; i <= 2; i++) { x.beginPath(); x.arc(i * w * 0.2, h * 0.16, w * 0.045, 0, 7); x.fillStyle = '#fff'; x.fill(); }
    } else if (skin === 'paper') {
      x.beginPath(); x.moveTo(0, -h / 2); x.lineTo(w * 0.55, h * 0.4); x.lineTo(0, h * 0.18); x.lineTo(-w * 0.55, h * 0.4); x.closePath(); x.fill();
      x.shadowBlur = 0;
      x.beginPath(); x.moveTo(0, -h / 2); x.lineTo(w * 0.55, h * 0.4); x.lineTo(0, h * 0.18); x.closePath(); x.fillStyle = 'rgba(255,255,255,.3)'; x.fill();
      x.strokeStyle = '#fff'; x.lineWidth = 2; x.beginPath(); x.moveTo(0, -h / 2 + 4); x.lineTo(0, h * 0.32); x.stroke();
    } else if (skin === 'comet') {
      x.beginPath(); x.moveTo(-w * 0.42, -h * 0.1); x.quadraticCurveTo(-w * 0.2, h * 0.3, 0, h * 0.52); x.quadraticCurveTo(w * 0.2, h * 0.3, w * 0.42, -h * 0.1); x.closePath();
      x.globalAlpha = 0.55; x.fill(); x.globalAlpha = 1;
      x.beginPath(); x.arc(0, -h * 0.12, w * 0.42, 0, 7); x.fill(); x.shadowBlur = 0;
      x.beginPath(); x.arc(-w * 0.1, -h * 0.2, w * 0.2, 0, 7); x.fillStyle = '#fff'; x.fill();
    } else if (skin === 'bolt') {
      x.beginPath();
      x.moveTo(w * 0.15, -h / 2); x.lineTo(-w * 0.45, h * 0.06); x.lineTo(-w * 0.02, h * 0.06);
      x.lineTo(-w * 0.18, h / 2); x.lineTo(w * 0.48, -h * 0.1); x.lineTo(w * 0.04, -h * 0.1); x.closePath(); x.fill();
      x.shadowBlur = 0;
      x.beginPath(); x.moveTo(w * 0.1, -h * 0.36); x.lineTo(-w * 0.22, h * 0.02); x.lineTo(w * 0.02, h * 0.02); x.closePath(); x.fillStyle = 'rgba(255,255,255,.6)'; x.fill();
    } else {
      dartPath(x, w, h); x.fill(); x.shadowBlur = 0;
      dartPath(x, w * 0.62, h * 0.66); x.fillStyle = 'rgba(255,255,255,.22)'; x.fill();
      x.beginPath(); x.ellipse(0, -h * 0.08, w * 0.16, h * 0.17, 0, 0, Math.PI * 2); x.fillStyle = '#fff'; x.fill();
      x.beginPath(); x.ellipse(0, -h * 0.11, w * 0.08, h * 0.09, 0, 0, Math.PI * 2); x.fillStyle = 'rgba(20,15,50,.55)'; x.fill();
    }
    x.shadowBlur = 0;
  }
  function diamond(x, r, fill) {
    x.beginPath(); x.moveTo(0, -r); x.lineTo(r * 0.8, 0); x.lineTo(0, r); x.lineTo(-r * 0.8, 0); x.closePath();
    x.fillStyle = fill; x.fill();
  }
  function powerIcon(x, kind, r) {
    x.strokeStyle = '#fff'; x.fillStyle = '#fff'; x.lineWidth = r * 0.14; x.lineCap = 'round'; x.lineJoin = 'round';
    if (kind === 'shield') {
      x.beginPath(); x.moveTo(0, -r * 0.5); x.lineTo(r * 0.42, -r * 0.3); x.lineTo(r * 0.36, r * 0.15); x.lineTo(0, r * 0.5);
      x.lineTo(-r * 0.36, r * 0.15); x.lineTo(-r * 0.42, -r * 0.3); x.closePath(); x.stroke();
    } else if (kind === 'magnet') {
      x.beginPath(); x.arc(0, 0, r * 0.32, Math.PI, 0, true); x.stroke();
      x.beginPath(); x.moveTo(-r * 0.32, 0); x.lineTo(-r * 0.32, -r * 0.42); x.moveTo(r * 0.32, 0); x.lineTo(r * 0.32, -r * 0.42); x.stroke();
    } else if (kind === 'slow') {
      x.beginPath(); x.arc(0, 0, r * 0.42, 0, 7); x.stroke();
      x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -r * 0.28); x.moveTo(0, 0); x.lineTo(r * 0.2, r * 0.1); x.stroke();
    } else {
      x.font = `900 ${r * 0.62}px -apple-system, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText('×2', 0, r * 0.04);
    }
  }
  // 能量晶石；牧牧那一边换成同色的骨头
  function drawGem(x, r, col, pup) {
    glow(x, col, 14);
    if (pup) { bone(x, r * 1.1, col, 'rgba(255,255,255,.7)'); x.shadowBlur = 0; return; }
    diamond(x, r, col); x.shadowBlur = 0;
    x.beginPath(); x.moveTo(0, -r); x.lineTo(r * 0.8, 0); x.lineTo(0, 0); x.lineTo(-r * 0.8, 0); x.closePath();
    x.fillStyle = 'rgba(255,255,255,.35)'; x.fill();
    diamond(x, r * 0.42, '#fff');
  }
  // 尖刺雷：霓虹风是同色发光的刺；其他画风用画风给的深色刺 + 浅色芯（look），中间一点车道颜色，一眼就能和晶石分开
  function drawMine(x, r, col, look) {
    const n = 8;
    glow(x, col, 12);
    x.beginPath();
    for (let i = 0; i < n * 2; i++) {
      const a = i * Math.PI / n - Math.PI / 2, rr = i % 2 ? r * 0.62 : r;
      i ? x.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : x.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    x.closePath(); x.fillStyle = look ? look.spike : col; x.fill(); x.shadowBlur = 0;
    x.beginPath(); x.arc(0, 0, r * 0.42, 0, Math.PI * 2); x.fillStyle = look ? look.core : '#16102e'; x.fill();
    x.beginPath(); x.arc(0, 0, r * (look ? 0.25 : 0.18), 0, Math.PI * 2); x.fillStyle = col; x.fill();
  }
  // 金晶石：带光芒的金色大晶石（牧牧那边是金骨头）
  function drawGold(x, r, pup) {
    glow(x, '#ffd54a', 22);
    if (pup) { bone(x, r * 1.15, '#ffc21a', '#fff7d6'); x.shadowBlur = 0; return; }
    x.strokeStyle = 'rgba(255,230,140,.8)'; x.lineWidth = 2;
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 4; x.beginPath(); x.moveTo(Math.cos(a) * r * 1.25, Math.sin(a) * r * 1.25); x.lineTo(-Math.cos(a) * r * 1.25, -Math.sin(a) * r * 1.25); x.stroke(); }
    diamond(x, r, '#ffc21a'); x.shadowBlur = 0;
    x.beginPath(); x.moveTo(0, -r); x.lineTo(r * 0.8, 0); x.lineTo(0, 0); x.lineTo(-r * 0.8, 0); x.closePath(); x.fillStyle = 'rgba(255,255,255,.45)'; x.fill();
    diamond(x, r * 0.4, '#fff7d6');
  }
  // 道具：彩色圆形徽章
  function drawBadge(x, kind, r) {
    const col = POWERS[kind].col;
    glow(x, col, 18);
    x.beginPath(); x.arc(0, 0, r, 0, 7); x.fillStyle = col; x.fill(); x.shadowBlur = 0;
    x.beginPath(); x.arc(0, 0, r * 0.82, 0, 7); x.fillStyle = 'rgba(20,12,45,.55)'; x.fill();
    powerIcon(x, kind, r * 1.25);
  }
  // ================= 画风精灵 =================
  // 同一套“基础造型”（上面这些画法）交给 styles.js 加工成各个画风的样子：霓虹风直接发光；
  // 手绘 = 彩铅排线 + 抖动的铅笔线（3 帧轮换），动漫 = 赛璐璐上色 + 粗描边，水墨 = 淡彩 + 毛笔勾边，像素 = 整格像素 + 1 像素描边。
  // 加工比较慢：底图马上画好（主页要用），飞梭 / 晶石排队在空闲帧里做，开局前一定全部做完；做过的会缓存，切回来不用重做。
  let glowOn = true;
  function glow(x, col, b) { if (glowOn) { x.shadowColor = col; x.shadowBlur = b; } }
  const spriteCache = new Map();
  let spriteJobs = [];
  function styled(key, size, draw, info, r = dpr) {
    const k = style.id + '|' + (style.key || '') + '|' + r + '|' + key;
    let sp = spriteCache.get(k);
    if (sp) return sp;
    glowOn = style.glow;
    sp = makeSprite(size, draw, r);
    glowOn = true;
    if (!style.glow) { const f = style.finish(sp.c, r, info); sp = { c: f.c, v: f.v, s: sp.s }; }
    if (spriteCache.size >= 72) spriteCache.delete(spriteCache.keys().next().value);
    spriteCache.set(k, sp);
    return sp;
  }
  function buildSprites() {
    style = Styles.get(map.id);
    style.build(view, map);
    txtCache.clear();                // 飘字小图跟着画风 / 清晰度一起重做
    buildFx();
    buildThumb();
    const root = document.documentElement;
    root.style.setProperty('--a', map.a); root.style.setProperty('--b', map.b);
    root.dataset.style = style.id;   // 主页 / HUD 的配色跟着画风换（见 index.html 的画风主题）
    root.dataset.ui = style.light ? 'light' : 'dark';
    if (themeMeta) themeMeta.content = map.theme;
    if (style.pixel) pixelTitle();
    sprites = {}; spriteJobs = [];
    const job = (name, fn) => spriteJobs.push([name, fn]);
    buildMascot(job);
    ['a', 'b'].forEach((k, side) => {
      const col = map[k], skin = skinOf(side), pup = skin === 'pup';
      job('ship_' + k, () => styled(`ship ${skin} ${col} ${shipW}`, shipH, x => drawShip(x, skin, shipW, shipH, col), { kind: 'ship', col }));
      job('gem_' + k, () => styled(`gem ${pup} ${col} ${objR}`, objR * 2.4, x => drawGem(x, objR * 1.15, col, pup), { kind: 'gem', col, R: objR * 1.15 }));
      job('mine_' + k, () => styled(`mine ${col} ${objR}`, objR * 2.4, x => drawMine(x, objR * 1.1, col, style.mine), { kind: 'mine', col }));
      job('gold_' + k, () => styled(`gold ${pup} ${objR}`, objR * 3, x => drawGold(x, objR * 1.35, pup), { kind: 'gold', col: '#ffc21a', R: objR * 1.35 }));
    });
    Object.keys(POWERS).forEach(kind => job('pw_' + kind, () => styled(`pw ${kind} ${objR}`, objR * 2.6, x => drawBadge(x, kind, objR * 1.2), { kind: 'power', col: POWERS[kind].col })));
  }
  // 像素风的主页标题：用小字号写在很小的画布上，切掉半透明的边，加 1 像素深色描边和投影，再按整数倍放大显示
  let pxTitleKey = '';
  function pixelTitle() {
    const key = map.a + map.b + H; if (key === pxTitleKey) return; pxTitleKey = key;
    const fs = 13, lines = [['DUO', map.a], ['DASH', map.b]], font = `900 ${fs}px "Arial Black", "Helvetica Neue", Arial, sans-serif`;
    const c = document.createElement('canvas'), x = c.getContext('2d');
    x.font = font;
    const tw = Math.ceil(Math.max(...lines.map(l => x.measureText(l[0]).width))) + 6, th = fs * 2 + 8;
    c.width = tw; c.height = th;
    x.font = font; x.textAlign = 'center'; x.textBaseline = 'top';
    lines.forEach(([t, col], i) => { x.fillStyle = col; x.fillText(t, tw / 2, 2 + i * (fs + 3)); });
    const img = x.getImageData(0, 0, tw, th), d = img.data;
    for (let i = 3; i < d.length; i += 4) d[i] = d[i] > 120 ? 255 : 0;
    x.putImageData(img, 0, 0);
    const sil = document.createElement('canvas'); sil.width = tw; sil.height = th;
    const sx = sil.getContext('2d'); sx.drawImage(c, 0, 0); sx.globalCompositeOperation = 'source-in'; sx.fillStyle = '#14240f'; sx.fillRect(0, 0, tw, th);
    const oc = document.createElement('canvas'); oc.width = tw + 4; oc.height = th + 4;
    const o = oc.getContext('2d');
    o.drawImage(sil, 3, 3);                                                   // 投影
    [[0, 1], [2, 1], [1, 0], [1, 2]].forEach(([dx, dy]) => o.drawImage(sil, dx, dy));   // 描边
    o.drawImage(c, 1, 1);
    const k = H > 760 ? 3 : H > 600 ? 2.5 : 2, im = el('pxTitle');
    im.src = oc.toDataURL(); im.style.width = oc.width * k + 'px'; im.style.height = oc.height * k + 'px';
  }
  // 做排队的加工：budget = 这一帧最多花几毫秒（至少做一个）；Infinity = 一次做完
  function runSpriteJobs(budget) {
    const t0 = performance.now();
    while (spriteJobs.length) {
      const [name, fn] = spriteJobs.shift();
      const v = fn(); if (name) sprites[name] = v;
      if (performance.now() - t0 > budget) break;
    }
  }
  // 贴精灵：直接设置变换矩阵（不用 save/restore），之后回到带震动偏移的基础变换
  let boil = 0;                      // 手绘风“线条抖动”这一刻轮到第几帧
  function blit(name, x, y, rot = 0, scale = 1, alpha = 1) {
    const sp = sprites[name]; if (!sp) return;
    const img = sp.v ? sp.v[boil] : sp.c, h = sp.s / 2;
    if (alpha !== 1) g.globalAlpha = alpha;
    if (style.pixel) {               // 像素风：不旋转、不缩放，左上角对齐像素格
      const P = style.P;
      g.setTransform(dpr, 0, 0, dpr, (Math.round((x - h) / P) * P + ox) * dpr, (Math.round((y - h) / P) * P + oy) * dpr);
      g.drawImage(img, 0, 0, sp.s, sp.s);
    } else {
      const k = dpr * scale, c = rot ? Math.cos(rot) * k : k, s = rot ? Math.sin(rot) * k : 0;
      g.setTransform(c, s, -s, c, (x + ox) * dpr, (y + oy) * dpr);
      g.drawImage(img, -h, -h, sp.s, sp.s);
    }
    if (alpha !== 1) g.globalAlpha = 1;
    g.setTransform(dpr, 0, 0, dpr, ox * dpr, oy * dpr);
  }

  // ================= 迷雾 / 慢动作的渐变、地图缩略图 =================
  const FOG = 0.46;                  // 迷雾只盖住屏幕上面 46%（以前是 62%），留出反应时间
  let fogG = null, slowG = null, thumb = null, scroll = 0;
  const rand = (a, b) => a + Math.random() * (b - a);
  function offCanvas(w, h, r = dpr) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(w * r)); c.height = Math.max(1, Math.ceil(h * r));
    const x = c.getContext('2d'); x.scale(r, r);
    return [c, x];
  }
  function buildFx() {
    const fc = style.fogCol || map.bg[0];
    fogG = g.createLinearGradient(0, 0, 0, H * FOG);
    fogG.addColorStop(0, fc + 'f2'); fogG.addColorStop(0.6, fc + 'd9'); fogG.addColorStop(1, fc + '00');
    slowG = g.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.75);
    slowG.addColorStop(0, 'rgba(60,180,255,0)'); slowG.addColorStop(1, 'rgba(60,180,255,.22)');
  }
  // 把这张地图静止的一帧画到一张 1 倍的小画布上：飞梭库的预览直接拿它当背景
  function buildThumb() {
    const [c, x] = offCanvas(W, H, 1), v1 = { W, H, dpr: 1, laneW };
    const s0 = { t: clock, dt: 0, spd: 0, scroll, fever: false, rush: false, ox: 0, oy: 0 };
    style.under(x, v1, map, s0); x.setTransform(1, 0, 0, 1, 0, 0); style.back(x, v1, map, s0);
    thumb = c;
  }

  // ================= 游戏状态 =================
  const laneX = (side, l) => (side * 2 + l + 0.5) * laneW;
  const players = [
    { side: 0, lane: 1, x: 0, tx: 0, tilt: 0 },
    { side: 1, lane: 0, x: 0, tx: 0, tilt: 0 },
  ];
  let state = 'menu';
  let objs = [], parts = [], floaters = [];
  let score = 0, speed = 0, spawnIn = [0, 0], lastType = [null, null];
  let deathTimer = 0, deathReason = '', shake = 0, missedObj = null, crashAt = null;
  let lastT = performance.now(), clock = 0;
  // 创意版状态
  let fever = 0, feverMeter = 0, powers = {}, shields = [false, false], ev = null, nextEventAt = Infinity;
  let level = 0, prog = 0, evQ = [], evQT = 0, lastEv = null;       // 难度阶梯：当前等级、进度（晶石数）、排队要介绍的新事件（先进先出：连升两级也不会漏掉介绍）
  let powerGap = 0, runCoins = 0, run = {}, doneThisRun = [];

  const el = id => document.getElementById(id);
  const ui = {};                 // 每帧都要用的元素先存起来
  ['score', 'feverFill', 'feverBar', 'powers', 'hudCoins', 'hudLv', 'hudLvT'].forEach(id => { ui[id] = el(id); });
  const layers = ['hud', 'menu', 'pause', 'over', 'ready', 'help', 'shop', 'missions'];
  const shown = new Set(['menu']);
  function show(...ids) {
    shown.clear(); ids.forEach(i => shown.add(i));
    layers.forEach(l => el(l).classList.toggle('show', ids.includes(l)));
  }

  function haptic(kind) {
    const Hp = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Haptics;
    if (!Hp) return;
    try { kind === 'heavy' ? Hp.impact({ style: 'HEAVY' }) : Hp.impact({ style: 'LIGHT' }); } catch (e) {}
  }

  function resetRun() {
    objs = []; parts.length = 0; floaters = []; score = 0; missedObj = null; crashAt = null;
    players[0].lane = 1; players[1].lane = 0;
    players.forEach(p => { p.x = p.tx = laneX(p.side, p.lane); p.tilt = 0; });
    spawnIn = [H * 0.35, H * 0.6];
    lastType = [null, null];
    fever = 0; feverMeter = 0; powers = {}; shields = [false, false]; ev = null; nextEventAt = Infinity;
    level = 0; prog = 0; evQ = []; evQT = 0; lastEv = null; fx.length = 0;
    powerGap = H * 1.5; runCoins = 0; doneThisRun = [];
    run = { gems: 0, score: 0, power: 0, fever: 0, gold: 0, events: 0, shield: 0, smash: 0 };
    Music.setTempo(1);
    ui.score.textContent = '0';
    el('cHud').classList.toggle('show', creative());
    el('banner').className = '';
    updateHud(true);
    Music.resetCombo();
  }

  // 速度：经典版按分数涨；创意版按进度（吃到的晶石数）涨、而且更平缓 —— 金晶石、双倍、事件奖励的分数不会让它突然变快
  function baseSpeed() {
    if (creative()) return H * (0.44 + Math.min(prog, 160) * 0.003) * map.speed;
    return H * (0.46 + Math.min(score, 130) * 0.0042) * map.speed;
  }
  function speedMul() {
    let m = 1;
    if (powers.slow > 0) m *= 0.62;
    if (ev && ev.on && ev.kind === 'rush') m *= 1.2;
    return m;
  }
  function scoreMul() {
    return (powers.double > 0 || fever > 0) ? 2 : 1;   // 双倍和狂热不叠加
  }

  function startGame() {
    runSpriteJobs(Infinity);         // 这张图的精灵如果还没加工完，开局前一次做完
    resetRun();
    save.plays++; store.set('plays', save.plays);
    if (creative()) { save.playsC++; store.set('playsC', save.playsC); }
    Music.duck(false);
    if (save.plays <= 3) { state = 'ready'; show('hud', 'ready'); Music.play(map.id, 1); }
    else { state = 'play'; show('hud'); Music.play(map.id, 2); }
    if (creative()) banner('Lv.1 · 热身', save.playsC <= 3 ? '吃晶石升级，每一级解锁一样新玩法' : LEVELS[0].sub, 2.2);
  }

  function steer(side) {
    if (state === 'ready') { state = 'play'; show('hud'); Music.setLevel(2); }
    if (state !== 'play') return;
    const p = players[side];
    p.lane = 1 - p.lane;
    p.tx = laneX(p.side, p.lane);
    Music.sfxSwitch(side);
  }

  // ---------- 生成物体 ----------
  function push(side, type, extra = {}) {
    const lane = extra.lane !== undefined ? extra.lane : (Math.random() < 0.5 ? 0 : 1);
    const o = { side, lane, x: laneX(side, lane), y: -objR * 2, type, rot: rand(0, 6.28), dead: false, ...extra };
    o.lane = lane;
    objs.push(o);
    return o;
  }
  function spawnBasic(side) {
    let type = Math.random() < (fever > 0 ? 0.7 : 0.5) ? 'gem' : 'mine';
    const lt = lastType[side];
    if (lt && lt.t === type && lt.n >= 2) type = type === 'gem' ? 'mine' : 'gem';
    lastType[side] = lt && lt.t === type ? { t: type, n: lt.n + 1 } : { t: type, n: 1 };
    return type;
  }
  // 返回下一次生成前的间距
  function spawn(side) {
    const normalGap = H * rand(0.27, 0.46);
    if (!creative()) { push(side, spawnBasic(side)); return normalGap; }
    const gap = normalGap * (level === 0 ? 1.12 : level === 1 ? 1.06 : 1);   // 前两级间距大一点，热身更从容

    if (ev && ev.on && ev.kind === 'meteor') {   // 晶石雨：只下晶石，漏了不算输
      push(side, 'gem', { optional: true });
      return H * rand(0.17, 0.26);
    }
    const r = Math.random();
    if (level >= LV_POWER && powerGap <= 0 && r < 0.12) {
      const kinds = Object.keys(POWERS).filter(k => !(powers[k] > 0));
      if (kinds.length) {
        push(side, 'power', { kind: kinds[Math.floor(Math.random() * kinds.length)] });
        powerGap = H * rand(2.2, 3.4);
        return gap;
      }
    }
    if (level >= LV_GOLD && r > 0.9) { push(side, 'gold'); return gap; }
    const type = spawnBasic(side);
    // 漂移雷：刚解锁时只有 10% 的尖刺雷会漂移，之后慢慢加到 25%；换道的位置也比以前早，看得清
    if (type === 'mine' && level >= LV_DRIFT && Math.random() < Math.min(0.25, 0.1 + (prog - LEVELS[LV_DRIFT].at) * 0.004)) {
      const lane = Math.random() < 0.5 ? 0 : 1;
      push(side, 'mine', { lane, drift: { at: H * rand(0.18, 0.3), to: 1 - lane, done: false } });
      return H * rand(0.42, 0.52);               // 漂移雷之后多留一点空间
    }
    push(side, type);
    return gap;
  }

  // 粒子对象循环复用，不在每帧制造垃圾（减少手机上的 GC 卡顿）
  const partPool = [];
  const HUES = Array.from({ length: 24 }, (_, i) => `hsl(${i * 15},100%,65%)`);   // 狂热尾焰的彩虹色（预先生成）
  function addPart(x, y, vx, vy, life, max, col, size) {
    if (parts.length >= 420) return;
    const q = partPool.pop() || {};
    q.x = x; q.y = y; q.vx = vx; q.vy = vy; q.life = life; q.max = max; q.col = col; q.size = size;
    parts.push(q);
  }
  function burst(x, y, col, n, power, size = 3) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2), v = rand(power * 0.3, power);
      addPart(x, y, Math.cos(a) * v, Math.sin(a) * v, rand(0.4, 0.9), 0.9, col, rand(size * 0.6, size * 1.4));
    }
  }
  function floater(x, y, text, col = '#fff', size = 20) { floaters.push({ x, y, text, col, size, life: 1 }); }
  // 命中特效：光圈 / 铅笔放射线 / 闪光星 / 墨点飞溅 / 像素十字星，样子由画风决定
  const fx = [];
  function ringFx(x, y, col, big) { if (fx.length < 24) fx.push({ x, y, col, big, k: 0, a0: Math.random() * 6.28 }); }
  // 进度 +1；够了就升一级：横幅 + 音效，带事件的那一级等横幅过去再介绍这个事件
  function gainProg() {
    prog++;
    const nx = LEVELS[level + 1];
    if (!nx || prog < nx.at) return;
    level++;
    banner(`Lv.${level + 1} · ${nx.name}`, nx.sub, 2.2);
    Music.sfxLevel(); haptic('light');
    if (nx.ev) { if (!evQ.length) evQT = 2.4; evQ.push(nx.ev); }   // 等升级横幅过去再介绍；前面还有没介绍的就排在后面
    if (level === LEVELS.length - 1) nextEventAt = Math.min(nextEventAt, prog + 10);
    updateHud(true);
  }

  // ---------- 横幅 ----------
  let bannerTimer = 0;
  function banner(title, sub, dur = 1.8) {
    const b = el('banner');
    el('bannerTitle').textContent = title; el('bannerSub').textContent = sub || '';
    b.className = ''; void b.offsetWidth; b.className = 'show';
    bannerTimer = dur;
  }

  const POP = [{ transform: 'scale(1)' }, { transform: 'scale(1.18)' }, { transform: 'scale(1)' }];
  const POP_T = { duration: 180, easing: 'ease-out' };
  function addScore(n, x, y, col) {
    const gain = n * scoreMul();
    score += gain; run.score = score;
    ui.score.textContent = score;
    if (ui.score.animate) ui.score.animate(POP, POP_T);     // 合成层动画，不触发重排
    if (gain > 1 && x !== undefined) floater(x, y - 20, '+' + gain, col, gain >= 5 ? 26 : 20);
    if (score >= 25 && Music.level < 3) Music.setLevel(3);
  }

  function addFever(v) {
    if (!creative() || fever > 0) return;
    feverMeter = Math.min(1, feverMeter + v);
    if (feverMeter >= 1) {
      fever = 6; feverMeter = 0; run.fever++;
      Music.sfxFever(); Music.setLevel(3); haptic('heavy');
      if (anyPup()) setTimeout(() => Music.sfxBark(), 250);
      banner('狂热模式！', '得分翻倍，直接撞碎尖刺雷', 1.6);
      checkMissions();
    }
  }

  function givePower(kind, x, y) {
    run.power++;
    Music.sfxPower(); haptic('light');
    floater(x, y - 24, POWERS[kind].name + '！', POWERS[kind].col, 22);
    burst(x, y, POWERS[kind].col, 20, 260, 3);
    ringFx(x, y, POWERS[kind].col, true);
    if (kind === 'shield') { shields = [true, true]; powers.shield = POWERS.shield.dur; }
    else powers[kind] = POWERS[kind].dur;
    if (kind === 'slow') Music.setTempo(0.8);
    checkMissions();
  }

  // ---------- 任务 ----------
  function checkMissions() {
    if (!creative()) return;
    let changed = false;
    save.missions.forEach(m => {
      if (m.done) return;
      if ((run[m.k] || 0) >= m.n) {
        m.done = true; changed = true;
        const reward = missionDef(m).reward(m.n);
        save.coins += reward; runCoins += reward;
        doneThisRun.push(missionDef(m).text(m.n) + `  +${reward}`);
        Music.sfxMission();
        floater(W / 2, H * 0.62, `✓ 任务完成 +${reward} 晶币`, '#ffd54a', 22);   // 放在横幅和倒数下面，不和它们叠在一起
      }
    });
    if (changed) { store.set('missions', save.missions); store.set('coins', save.coins); }   // 平时晶币只在内存里加，结束 / 切后台时再存
  }
  function refreshMissions() {
    const keep = save.missions.filter(m => !m.done);
    if (keep.length === 3) return;
    while (keep.length < 3) keep.push(newMission(keep.map(m => m.k)));
    save.missions = keep;
    store.set('missions', save.missions);
  }

  // ---------- 死亡 / 护盾 ----------
  function tryShield(side, o) {
    if (!creative() || !shields[side]) return false;
    shields[side] = false;
    if (!shields[0] && !shields[1]) powers.shield = 0;
    o.dead = true; run.shield++;
    Music.sfxShield(); haptic('light'); shake = 5;
    burst(o.x, o.y, '#ffd54a', 26, 300, 3); ringFx(o.x, o.y, '#ffd54a', true);
    floater(players[side].x, playerY - shipH, '护盾抵挡！', '#ffd54a', 20);
    checkMissions();
    return true;
  }
  function die(reason, obj) {
    if (state !== 'play') return;
    state = 'dying'; deathTimer = 1.0; deathReason = reason; shake = 14;
    Music.sfxCrash(); Music.stop(0.6); Music.setTempo(1); haptic('heavy');
    if (creative()) store.set('coins', save.coins);
    const f = el('flash'); f.style.transition = 'none'; f.style.opacity = '0.55';
    requestAnimationFrame(() => { f.style.transition = 'opacity .45s'; f.style.opacity = '0'; });
    if (reason === 'miss') missedObj = obj;
    else { crashAt = obj; const p = players[obj.side]; burst(p.x, playerY, map[obj.side ? 'b' : 'a'], 46, 360, 4); burst(obj.x, obj.y, '#fff', 18, 240, 2.5); }
  }

  function gameOver() {
    state = 'over';
    const table = bestTable(), key = creative() ? 'bestC' : 'best';
    const wasUnlocked = MAPS.map((_, i) => isUnlocked(i));
    const prevMapBest = table[map.id] || 0;
    const isNew = score > prevMapBest;
    if (isNew) { table[map.id] = score; store.set(key, table); }
    const allKey = creative() ? 'bestAllC' : 'bestAll';
    if (score > save[allKey]) { save[allKey] = score; store.set(allKey, score); }
    if (creative()) {
      const bonus = Math.floor(score / 10);
      save.coins += bonus; runCoins += bonus;
      store.set('coins', save.coins);
      refreshMissions();
    }
    el('overTitle').textContent = deathReason === 'miss' ? '漏掉了！' : '撞上了！';
    el('overWhy').textContent = deathReason === 'miss' ? '能量晶石必须吃到哦' : '小心尖刺雷';
    el('overScore').textContent = score;
    el('overBest').textContent = table[map.id] || 0;
    el('overMode').textContent = creative() ? '创意版' : '经典版';
    el('newBest').classList.toggle('show', isNew && score > 0);
    const newly = MAPS.filter((m, i) => !wasUnlocked[i] && isUnlocked(i));
    el('unlockMsg').textContent = newly.length ? '🔓 解锁新地图：' + newly.map(m => m.name).join('、') : '';
    el('unlockMsg').classList.toggle('show', newly.length > 0);
    el('overCoins').classList.toggle('show', creative());
    el('overCoins').innerHTML = creative()
      ? `本局获得 <b>◆ ${runCoins}</b> 晶币` + doneThisRun.map(t => `<div class="done">✓ ${t}</div>`).join('')
      : '';
    show('over');
  }

  function goMenu() {
    state = 'menu'; resetRun(); show('menu'); renderMenu(); persist();
    Music.duck(false); Music.play(map.id, 0);
  }

  // 暂停时音乐只是压低音量继续放（不再停掉整个音频引擎，回来就不会没声音）
  function pause() {
    if (state !== 'play' && state !== 'ready') return;
    state = 'pause'; show('hud', 'pause'); Music.duck(true);
  }
  function resume() {
    if (state !== 'pause') return;
    state = 'play'; show('hud'); Music.duck(false); lastT = performance.now();
  }

  // ---------- 随机事件 ----------
  // 每升到带事件的一级，先单独介绍这个事件；之后已解锁的事件轮流随机出现（不会连着两次一样），狂热时不来事件
  function startEvent(kind) {
    const E = EVENTS[kind];
    ev = { kind, warn: E.warn, t: E.dur, on: false };
    lastEv = kind;
    banner(E.name, E.sub, 2.2);
    Music.sfxEvent();
  }
  const evUnlocked = k => LEVELS.some((d, i) => d.ev === k && level >= i);
  function updateEvent(dt) {
    if (!ev) {
      if (fever > 0) return;
      if (evQ.length) { evQT -= dt; if (evQT <= 0) { startEvent(evQ.shift()); evQT = 2.4; } return; }   // 介绍完一个，下一个在它结束 2.4 秒后再来
      if (prog >= nextEventAt) {
        const pool = Object.keys(EVENTS).filter(k => evUnlocked(k) && k !== lastEv);
        if (pool.length) startEvent(pool[Math.floor(Math.random() * pool.length)]);
        nextEventAt = prog + 12;
      }
      return;
    }
    if (!ev.on) {
      const before = ev.warn;
      ev.warn -= dt;
      if (EVENTS[ev.kind].cd && ev.warn > 0 && ev.warn < 1.8 && Math.ceil(before / 0.6) !== Math.ceil(ev.warn / 0.6)) Music.sfxToggle();   // 倒数的“嗒”
      if (ev.warn <= 0) ev.on = true;
      return;
    }
    ev.t -= dt;
    if (ev.t <= 0) {
      run.events++; checkMissions();
      floater(W / 2, H * 0.32, '挺过事件 +5', '#fff', 22);
      addScore(5);
      ev = null;
      nextEventAt = prog + 16 + Math.floor(Math.random() * 8);
    }
  }

  // ================= 主循环 =================
  function update(dt) {
    clock += dt;
    let spd = 0;
    if (state === 'play') {
      speed = baseSpeed() * speedMul(); spd = speed;
    } else if (state === 'dying') {
      spd = speed * Math.max(0, deathTimer - 0.6) * 0.5;
    } else if (state === 'menu' || state === 'ready') {
      spd = H * 0.4;
    }
    scroll += spd * dt;

    players.forEach(p => {
      const k = 1 - Math.pow(0.0005, dt);
      const prev = p.x;
      p.x += (p.tx - p.x) * k;
      const vx = (p.x - prev) / Math.max(dt, 1e-3);
      p.tilt += (Math.max(-0.45, Math.min(0.45, vx / 1600)) - p.tilt) * Math.min(1, dt * 18);
      if (state === 'play' || state === 'ready') {      // 尾迹：光点 / 蜡笔点 / 白色拉烟 / 墨点 / 像素块，由画风决定
        const tr = style.trail, col = fever > 0 ? HUES[Math.floor((clock * 24 + p.side * 12) % 24)] : tr.white ? '#ffffff' : map[p.side ? 'b' : 'a'];
        for (let i = 0; i < tr.n; i++)
          addPart(p.x + rand(-shipW * 0.15, shipW * 0.15) - Math.sin(p.tilt) * shipH * 0.4, playerY + shipH * 0.45,
            rand(-15, 15), spd * 0.55 + rand(40, 120), rand(tr.life[0], tr.life[1]), tr.life[1], col, rand(tr.size[0], tr.size[1]));
      }
    });

    if (state === 'play') {
      if (creative()) {
        // 计时器
        for (const k in powers) {
          if (powers[k] > 0) {
            powers[k] -= dt;
            if (powers[k] <= 0) {
              powers[k] = 0;
              if (k === 'slow') Music.setTempo(1);
              if (k === 'shield') shields = [false, false];
            }
          }
        }
        if (fever > 0) { fever -= dt; if (fever <= 0) { fever = 0; if (score < 25) Music.setLevel(2); } }
        else feverMeter = Math.max(0, feverMeter - dt * 0.015);
        powerGap -= spd * dt;
        updateEvent(dt);
      }
      for (let s = 0; s < 2; s++) {
        spawnIn[s] -= spd * dt;
        if (spawnIn[s] <= 0) spawnIn[s] = spawn(s);
      }
      const hitR = objR + shipH * 0.38;
      for (const o of objs) {
        o.y += spd * dt; o.rot += dt * (o.type === 'mine' ? 1.6 : 0);
        if (o.dead) continue;
        const p = players[o.side];
        // 漂移雷：到达位置后换道
        if (o.drift && !o.drift.done && o.y >= o.drift.at) { o.drift.done = true; o.lane = o.drift.to; }
        // 磁铁：把同侧晶石"换"到飞梭所在车道；其他时候物体都回到自己车道中央
        if (powers.magnet > 0 && (o.type === 'gem' || o.type === 'gold') && o.y > H * 0.2 && o.y < playerY + 10) o.lane = p.lane;
        o.x += (laneX(o.side, o.lane) - o.x) * Math.min(1, dt * 9);

        const hit = Math.abs(o.x - p.x) < laneW * 0.42 && Math.abs(o.y - playerY) < hitR;
        if (hit) {
          if (o.type === 'gem') {
            const col = map[o.side ? 'b' : 'a'];
            o.dead = true; run.gems++;
            addScore(1, o.x, o.y, col);
            burst(o.x, o.y, col, 14, 220, 3); ringFx(o.x, o.y, col, false);
            Music.sfxCollect(o.side); haptic('light');
            if (creative()) { save.coins++; runCoins++; addFever(0.045); if (!o.optional) gainProg(); checkMissions(); }
          } else if (o.type === 'gold') {
            o.dead = true; run.gold++; run.gems++;
            addScore(3, o.x, o.y, '#ffd54a');
            burst(o.x, o.y, '#ffd54a', 30, 320, 3.5); ringFx(o.x, o.y, '#ffd54a', true);
            save.coins += 5; runCoins += 5; addFever(0.12); gainProg();
            Music.sfxGold(); haptic('light'); checkMissions();
          } else if (o.type === 'power') {
            o.dead = true; givePower(o.kind, o.x, o.y);
          } else if (fever > 0) {
            o.dead = true; run.smash++;
            addScore(1, o.x, o.y, '#fff');
            burst(o.x, o.y, map[o.side ? 'b' : 'a'], 24, 340, 3.5); ringFx(o.x, o.y, map[o.side ? 'b' : 'a'], true); shake = 4;
            Music.sfxSmash(); checkMissions();
          } else if (!tryShield(o.side, o)) { die('crash', o); break; }
        } else if (o.type === 'gem' && !o.optional && o.y - objR > playerY + shipH * 0.5) {
          if (fever > 0) { o.dead = true; }
          else if (!tryShield(o.side, o)) { die('miss', o); break; }
        }
      }
      let n = 0;                                   // 原地整理数组，不分配新数组
      for (let i = 0; i < objs.length; i++) { const o = objs[i]; if (!o.dead && o.y < H + objR * 3) objs[n++] = o; }
      objs.length = n;
    } else if (state === 'dying') {
      objs.forEach(o => { o.y += spd * dt; });
      deathTimer -= dt;
      if (deathTimer <= 0) gameOver();
    }

    if (bannerTimer > 0) { bannerTimer -= dt; if (bannerTimer <= 0) el('banner').className = ''; }
    let j = 0;
    for (let i = 0; i < parts.length; i++) {
      const q = parts[i];
      q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 0.96; q.vy *= 0.985; q.life -= dt;
      if (q.life > 0) parts[j++] = q; else if (partPool.length < 500) partPool.push(q);
    }
    parts.length = j;
    j = 0;
    for (let i = 0; i < fx.length; i++) { const e = fx[i]; e.k += dt * 2.6; if (e.k < 1) fx[j++] = e; }
    fx.length = j;
    j = 0;
    for (let i = 0; i < floaters.length; i++) { const f = floaters[i]; f.y -= 50 * dt; f.life -= dt * 0.9; if (f.life > 0) floaters[j++] = f; }
    floaters.length = j;
    shake *= Math.pow(0.02, dt);
    if (state === 'play' && creative()) updateHud();
  }

  // ---------- 创意版 HUD（DOM）----------
  let hudKey = '', feverShown = -1, feverOn = null, lvShown = -1, lvP = -1;
  function updateHud(force) {
    if (!creative()) return;
    if (level !== lvShown || force) { lvShown = level; ui.hudLvT.textContent = 'Lv.' + (level + 1); }
    const nx = LEVELS[level + 1], lp = nx ? Math.round((prog - LEVELS[level].at) / (nx.at - LEVELS[level].at) * 40) / 40 : 1;
    if (lp !== lvP || force) { lvP = lp; ui.hudLv.style.setProperty('--p', lp); }
    const fv = Math.round((fever > 0 ? fever / 6 : feverMeter) * 200) / 200;
    if (fv !== feverShown || force) { feverShown = fv; ui.feverFill.style.transform = `scaleX(${fv})`; }   // 只改 transform，不触发排版
    if ((fever > 0) !== feverOn || force) { feverOn = fever > 0; ui.feverBar.classList.toggle('on', feverOn); }
    const list = Object.keys(POWERS).filter(k => powers[k] > 0).map(k => [k, Math.ceil(powers[k])]);
    if (ev && ev.on) list.push(['ev', Math.ceil(ev.t)]);
    const key = list.map(a => a.join(':')).join(',') + coinsShown();
    if (key === hudKey && !force) return;
    hudKey = key;
    ui.powers.innerHTML = list.map(([k, t]) => k === 'ev'
      ? `<span class="pill ev">${EVENTS[ev.kind].name} ${t}s</span>`
      : `<span class="pill" style="--c:${POWERS[k].col}">${POWERS[k].name} ${t}s</span>`).join('');
    ui.hudCoins.textContent = '◆ ' + save.coins;
  }
  const coinsShown = () => '|' + save.coins;

  // 飘字预先画成小图（字体和描边跟着画风走），每帧只贴图，不再每帧排版文字
  const txtCache = new Map();
  function textSprite(text, col, px) {
    const key = text + '|' + col + '|' + px;
    let sp = txtCache.get(key);
    if (sp) return sp;
    if (txtCache.size > 80) txtCache.clear();
    sp = Styles.textSprite(style.text, text, col, px, dpr);
    txtCache.set(key, sp);
    return sp;
  }
  function drawTextSp(sp, x, y, alpha = 1, scale = 1) {
    const w = sp.w * scale, h = sp.h * scale;
    g.globalAlpha = alpha;
    g.drawImage(sp.c, x - w / 2, y - sp.dy * scale - h / 2, w, h);
    g.globalAlpha = 1;
  }

  // ================= 绘制 =================
  const st = { t: 0, dt: 0, spd: 0, scroll: 0, fever: false, rush: false, ox: 0, oy: 0 };   // 交给画风的本帧状态（复用，不产生垃圾）
  const MIRROR_TIP = '点右边 → 控制左侧    点左边 → 控制右侧';
  // 圆圈（护盾、磁铁、漏掉的提示……）：像素风画成对齐像素格的方框
  let tintShown = false;
  function ringAt(x, y, r) { g.beginPath(); g.arc(x, y, r, 0, 7); }
  // 像素风的圆：按格子拼出来。part = 'fill' 填里面，否则填最外一圈格子；dash = 一段有一段没有
  function pixRing(x, y, r, part, dash) {
    const P = style.P, n = Math.max(2, Math.round(r / P)), cx = Math.round(x / P) * P, cy = Math.round(y / P) * P;
    const hw = yy => Math.round(Math.sqrt(Math.max(0, n * n - yy * yy)));   // 某一行的半宽（格）
    g.beginPath();
    for (let j = -n; j < n; j++) {
      const w = hw(j + 0.5); if (!w) continue;
      const e = Math.min(w - 1, hw(j - 0.5), hw(j + 1.5)), y0 = cy + j * P;   // e 往外的格子上下有一边露在外面 = 外圈
      if (part === 'fill') { if (e > 0) g.rect(cx - e * P, y0, e * 2 * P, P); continue; }
      for (let i = e; i < w; i++) for (let s = 0; s < 2; s++) {
        const cxl = s ? -i - 1 : i;
        if (dash && (Math.floor((Math.atan2(j + 0.5, cxl + 0.5) + 4) * n / 3) & 1)) continue;
        g.rect(cx + cxl * P, y0, P, P);
      }
    }
    g.fill();
  }
  function strokeRing(x, y, r, dash) {   // 用当前的 strokeStyle 描一个圈
    if (style.pixel) { g.fillStyle = g.strokeStyle; pixRing(x, y, r, 'line', dash); return; }
    if (dash) g.setLineDash([4, 5]);
    ringAt(x, y, r); g.stroke();
    if (dash) g.setLineDash([]);
  }
  function render(dt) {
    const spd = state === 'play' ? speed : state === 'dying' ? 0 : H * 0.4, pix = !!style.pixel, P = style.P || 1;
    ox = oy = 0;
    if (shake > 0.3) {
      ox = rand(-shake, shake); oy = rand(-shake, shake);
      if (pix) { ox = Math.round(ox / P) * P; oy = Math.round(oy / P) * P; }
    }
    st.t = clock; st.dt = state === 'pause' ? 0 : dt; st.spd = spd; st.scroll = scroll;
    st.fever = fever > 0; st.rush = !!(ev && ev.on && ev.kind === 'rush'); st.ox = ox; st.oy = oy;
    boil = style.fps ? Math.floor(clock * style.fps) % 3 : 0;
    g.imageSmoothingEnabled = !pix;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    style.under(g, view, map, st);                          // 底图不跟着震动，边缘不会露出上一帧
    g.setTransform(dpr, 0, 0, dpr, ox * dpr, oy * dpr);     // 之后的绘制都带着震动偏移
    style.back(g, view, map, st);
    if (mirrored() && Math.sin(clock * 14) > 0) { g.fillStyle = style.ink; g.fillRect(W / 2 - 2, 0, 4, H); }   // 镜像反转：中线闪烁
    style.parts(g, parts, st);

    for (const o of objs) {
      const k = o.side ? 'b' : 'a', ph = clock * 6 + o.rot, bob = pix && Math.sin(ph) > 0 ? P : 0;   // 像素风不缩放，改成上下跳一格
      if (o === missedObj) {
        g.strokeStyle = style.ink; g.lineWidth = 3; g.globalAlpha = Math.sin(clock * 20) > 0 ? 1 : 0.3;
        strokeRing(o.x, o.y, objR * 1.9); g.globalAlpha = 1;
      }
      if (o.type === 'gem') blit('gem_' + k, o.x, o.y - bob, 0, 1 + Math.sin(ph) * 0.06, o.optional ? 0.85 : 1);
      else if (o.type === 'gold') blit('gold_' + k, o.x, o.y - bob, Math.sin(clock * 3 + o.rot) * 0.15, 1 + Math.sin(clock * 8) * 0.07);
      else if (o.type === 'power') blit('pw_' + o.kind, o.x, o.y - bob, 0, 1 + Math.sin(clock * 5) * 0.08);
      else {
        if (o.drift && !o.drift.done) {   // 漂移雷：换道前画出预警箭头和虚线圈
          const dir = o.drift.to > o.lane ? 1 : -1, ax = o.x + dir * objR * 1.7;
          g.save(); g.globalAlpha = 0.6 + Math.sin(clock * 16) * 0.4; g.strokeStyle = style.ink; g.lineWidth = 3; g.lineCap = 'round';
          g.beginPath(); g.moveTo(ax - dir * 6, o.y - 7); g.lineTo(ax + dir * 3, o.y); g.lineTo(ax - dir * 6, o.y + 7); g.stroke();
          strokeRing(o.x, o.y, objR * 1.45, true); g.restore();
        }
        blit('mine_' + k, o.x, o.y, o.rot, 1, fever > 0 ? 0.55 : 1);
      }
    }
    for (let i = 0; i < fx.length; i++) style.ring(g, fx[i], fx[i].k, st, view);

    // 飞梭（护盾光圈、磁铁波纹、狂热彩虹光环）
    if (state !== 'menu') players.forEach(p => {
      if (crashAt && crashAt.side === p.side) return;
      if (fever > 0) {
        const hue = Math.round(clock * 360 + p.side * 180) % 360;
        if (style.glow) {
          g.globalCompositeOperation = 'lighter';
          g.fillStyle = `hsla(${hue},100%,60%,.35)`; g.beginPath(); g.arc(p.x, playerY, shipH * 0.75, 0, 7); g.fill();
          g.globalCompositeOperation = 'source-over';
        } else {                    // 亮色画风上“叠加发光”看不见：改成半透明彩色圈 + 描边
          g.fillStyle = `hsla(${hue},100%,62%,.25)`;
          if (pix) pixRing(p.x, playerY, shipH * 0.72, 'fill'); else { ringAt(p.x, playerY, shipH * 0.72); g.fill(); }
          g.strokeStyle = `hsla(${hue},95%,${style.light ? 45 : 68}%,.9)`; g.lineWidth = 2.5; strokeRing(p.x, playerY, shipH * 0.72);
        }
      }
      blit('ship_' + (p.side ? 'b' : 'a'), p.x, playerY, p.tilt);
      if (shields[p.side]) {
        const a = 0.6 + Math.sin(clock * 6) * 0.25;
        g.strokeStyle = style.light ? '#d49a00' : '#ffd54a';
        if (!pix) { ringAt(p.x, playerY, shipH * 0.66); g.globalAlpha = a * 0.28; g.lineWidth = 8; g.stroke(); }   // 外圈柔光：一道宽的半透明描边代替很贵的 shadowBlur
        g.globalAlpha = a; g.lineWidth = 2.5; strokeRing(p.x, playerY, shipH * 0.66);
        g.globalAlpha = 1;
      }
      if (powers.magnet > 0) {
        g.strokeStyle = '#ff7ad9'; g.globalAlpha = style.light ? 0.65 : 0.35; g.lineWidth = 1.5;
        strokeRing(p.x, playerY, shipH * 0.5 + (clock * 60) % 30); g.globalAlpha = 1;
      }
    });
    if (style.front) style.front(g, view, map, st);         // 例如动漫风的速度线

    if (ev && ev.on && ev.kind === 'fog') { g.fillStyle = fogG; g.fillRect(-20, -20, W + 40, H * FOG + 20); }
    const tintOn = fever > 0 && (state === 'play' || state === 'ready');   // 狂热：整屏淡淡的彩色，交给 CSS 叠层（不占画布每帧的填充）
    if (tintOn !== tintShown) { tintShown = tintOn; document.documentElement.classList.toggle('fever', tintOn); }
    if (powers.slow > 0) { g.fillStyle = slowG; g.fillRect(-20, -20, W + 40, H + 40); }   // 慢动作：四周一圈淡蓝
    if (mirrored()) drawTextSp(textSprite(MIRROR_TIP, '#fff', 15), W / 2, H * 0.93, 0.9);
    if (ev && !ev.on && EVENTS[ev.kind].cd && ev.warn < 1.8) {   // 事件开始前，屏幕中间倒数 3·2·1
      const n = Math.ceil(ev.warn / 0.6), f = 1 - (ev.warn - (n - 1) * 0.6) / 0.6;
      drawTextSp(textSprite(String(n), '#fff', 64), W / 2, H * 0.5, Math.min(1, (1 - f) * 4), 1.25 - Math.min(1, f * 5) * 0.25);
    }
    for (const f of floaters) drawTextSp(f.sp || (f.sp = textSprite(f.text, f.col, f.size)), f.x, f.y, Math.min(1, f.life * 2));
    g.globalAlpha = 1;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function frame(now) {
    let dt = (now - lastT) / 1000; lastT = now;
    if (dt > 0.05) dt = 0.05; else if (dt < 0) dt = 0;
    if (spriteJobs.length) runSpriteJobs(state === 'play' ? Infinity : 6);   // 新画风的精灵在空闲帧里慢慢加工
    if (state !== 'pause') update(dt);
    render(dt);
    if (state === 'menu' && shown.has('menu')) drawMascot(dt);
    if (shown.has('shop')) drawPreview(dt);
    requestAnimationFrame(frame);
  }

  // ================= 输入 =================
  const mirrored = () => ev && ev.on && ev.kind === 'mirror';
  function input(side) { steer(mirrored() ? 1 - side : side); }
  function handlePoint(x) {
    if (state === 'play' || state === 'ready') input(x < W / 2 ? 0 : 1);
  }
  let touchStartX = null;
  cvs.addEventListener('touchstart', e => {
    e.preventDefault();
    for (const t of e.changedTouches) handlePoint(t.clientX);
    if (state === 'menu' && e.changedTouches.length) touchStartX = e.changedTouches[0].clientX;
  }, { passive: false });
  cvs.addEventListener('touchend', e => {
    if (state === 'menu' && touchStartX !== null) {
      const dx = e.changedTouches[0].clientX - touchStartX;
      if (Math.abs(dx) > 50) { changeMap(dx < 0 ? 1 : -1); Music.sfxUi(); }
    }
    touchStartX = null;
  });
  cvs.addEventListener('mousedown', e => { if (!('ontouchstart' in window)) handlePoint(e.clientX); });
  // iOS 只把“手指抬起 / 点击 / 按键”算作用户手势：每到这些时刻就顺便检查音频，坏了当场修好
  const healAudio = () => Music.heal(true);
  ['touchend', 'pointerup', 'mousedown', 'keydown', 'click'].forEach(t => window.addEventListener(t, healAudio, true));
  window.addEventListener('keydown', e => {
    const k = (e.key || '').toLowerCase();
    if (['arrowleft', 'a', 'f', 'z'].includes(k)) { if (state === 'menu') { changeMap(-1); Music.sfxUi(); } else input(0); }
    else if (['arrowright', 'l', 'j', 'm', '/'].includes(k)) { if (state === 'menu') { changeMap(1); Music.sfxUi(); } else input(1); }
    else if (k === ' ' || k === 'enter') {
      if (state === 'menu' || state === 'over') tryStart();
      else if (state === 'pause') resume();
    } else if (k === 'escape' || k === 'p') { state === 'pause' ? resume() : pause(); }
    else if (k === 'tab' && state === 'menu') { e.preventDefault(); setMode(creative() ? 'classic' : 'creative'); Music.sfxToggle(); }
  });

  // 按钮。snd：'ui' 普通按钮的“咔哒”；'toggle' 开关类（模式 / 音乐 / 标签页）的干脆一下；'none' 自己决定
  const tap = (id, fn, snd = 'ui') => {
    el(id).addEventListener('click', e => {
      e.stopPropagation(); Music.heal(true);
      if (snd === 'ui') Music.sfxUi(); else if (snd === 'toggle') Music.sfxToggle();
      fn(e);
    });
  };

  // ================= 菜单 =================
  let mapMusicT = 0;
  function changeMap(dir) {
    const i = (save.map + dir + MAPS.length) % MAPS.length;
    save.map = i; map = MAPS[i];
    if (isUnlocked(i)) store.set('map', i);
    buildSprites(); renderMenu();
    clearTimeout(mapMusicT);                 // 连续翻地图时，只切到最后停下的那一首
    mapMusicT = setTimeout(() => { if (state === 'menu') Music.play(map.id, 0); }, 260);
  }
  // 菜单上的牧牧吉祥物：预先画好睁眼 / 眨眼两张图，菜单可见时每帧只是转一转贴上去；点一下会叫
  const mascot = el('mascot'), mctx = mascot.getContext('2d');
  mascot.width = mascot.height = Math.round(96 * hd());
  // 先画一版不加工的（马上能显示），加工好的版本排进精灵队列，做完再换上；mascotSp[睁眼/眨眼] = 若干帧
  let woofT = 0, mascotSp = null;
  function buildMascot(job) {
    const s = mascot.width, r = s / 96;
    const raw = blink => {
      const c = document.createElement('canvas'); c.width = c.height = s;
      const x = c.getContext('2d'); x.translate(s / 2, s / 2);
      glowOn = style.glow; drawPup(x, s * 0.55, map.a, blink); glowOn = true;
      return c;
    };
    const plain = [raw(false), raw(true)];
    mascotSp = plain.map(c => [c]);
    if (style.glow) return;
    const st0 = style;
    job(null, () => {
      if (style !== st0) return;
      mascotSp = plain.map((c, k) => { const f = st0.finish(c, r, { kind: 'ship', col: map.a, variants: k ? 1 : 3 }); return f.v || [f.c]; });
    });
  }
  function drawMascot(dt) {
    const s = mascot.width, pix = style.pixel;
    mctx.setTransform(1, 0, 0, 1, 0, 0); mctx.clearRect(0, 0, s, s);
    mctx.imageSmoothingEnabled = !pix;
    const blink = (clock % 3.2) < 0.14 ? 1 : 0, frames = mascotSp[blink], img = frames[boil % frames.length];
    if (pix) {                       // 像素风：不转，只按像素格上下跳
      const P = style.P * (s / 96);
      mctx.drawImage(img, 0, Math.round(Math.sin(clock * 3) * 2) * Math.round(P));
    } else {
      mctx.translate(s / 2, s / 2 + Math.sin(clock * 3) * s * 0.03);
      mctx.rotate(Math.sin(clock * 1.6) * 0.08 + (woofT > 0 ? Math.sin(woofT * 40) * 0.06 : 0));
      mctx.drawImage(img, -s / 2, -s / 2);
    }
    if (woofT > 0) woofT -= dt;
  }
  function setMode(m) {
    save.mode = m; store.set('mode', m); renderMenu();
  }
  function renderMenu() {
    const i = save.map, m = MAPS[i], un = isUnlocked(i);
    el('mapEn').textContent = m.en + ' · ' + m.tag;
    el('mapName').textContent = (un ? '' : '🔒 ') + m.name;
    el('mapInfo').textContent = un ? `本图最高分 ${bestTable()[m.id] || 0}` : `经典版 ${m.unlock} 分或创意版 ${m.unlock * 3} 分解锁`;
    el('mapCard').classList.toggle('locked', !un);
    el('playBtn').classList.toggle('disabled', !un);
    el('mapDots').innerHTML = MAPS.map((_, j) => `<i class="${j === i ? 'on' : ''}"></i>`).join('');
    el('menuBest').textContent = `${creative() ? '创意版' : '经典版'}总最高分 ${creative() ? save.bestAllC : save.bestAll}`;
    el('musicBtn').classList.toggle('off', !save.music);
    el('sfxBtn').classList.toggle('off', !save.sfx);
    document.querySelectorAll('#modeSeg button').forEach(b => b.classList.toggle('on', b.dataset.m === save.mode));
    el('modeDesc').textContent = creative() ? '9 级难度阶梯：道具、狂热、随机事件逐级解锁' : '原汁原味：吃晶石，躲尖刺雷';
    el('menuCoins').textContent = '◆ ' + save.coins;
    el('missionDot').classList.toggle('show', creative());
  }
  function tryStart() {
    if (!isUnlocked(save.map)) { const c = el('mapCard'); c.style.animation = 'pop .25s'; setTimeout(() => c.style.animation = '', 260); return; }
    startGame();
  }

  // ---------- 飞梭库：左右两边可以装不同外观，上方是实时小预览 ----------
  let shopSide = 'both';
  const skinName = id => SKINS.find(k => k.id === id).name;
  function equipLabel(id) {
    const l = save.skinL === id, r = save.skinR === id;
    return l && r ? '两边使用中' : l ? '左边使用中' : r ? '右边使用中' : '';
  }
  function equip(id) {
    const was = [save.skinL, save.skinR];
    if (shopSide !== 'R') save.skinL = id;
    if (shopSide !== 'L') save.skinR = id;
    store.set('skinL', save.skinL); store.set('skinR', save.skinR);
    const newPup = id === 'pup' && ((save.skinL === 'pup' && was[0] !== 'pup') || (save.skinR === 'pup' && was[1] !== 'pup'));
    el('shopTip').textContent = newPup ? '牧牧那一边的晶石会变成骨头 🦴，照样要吃到哦' : '';
    if (newPup) setTimeout(() => Music.sfxBark(), 140);
  }
  function renderShop() {
    el('shopCoins').textContent = '◆ ' + save.coins;
    document.querySelectorAll('#sideSeg button').forEach(b => b.classList.toggle('on', b.dataset.s === shopSide));
    const grid = el('skinGrid');
    grid.innerHTML = SKINS.map(s => {
      const own = save.skins.includes(s.id), on = equipLabel(s.id);
      const label = on || (own ? '装备' : `◆ ${s.price}`);
      const cls = on ? 'on' : own ? 'own' : save.coins >= s.price ? 'buy' : 'poor';
      return `<button class="skin ${cls}" data-id="${s.id}"><canvas width="120" height="120"></canvas><b>${s.name}</b><span>${label}</span></button>`;
    }).join('');
    grid.querySelectorAll('.skin').forEach(btn => {
      const c = btn.querySelector('canvas'), x = c.getContext('2d');
      x.translate(60, 60);
      drawShip(x, btn.dataset.id, 44, 70, map.a);
      btn.addEventListener('click', e => {
        e.stopPropagation(); Music.heal(true);
        const s = SKINS.find(k => k.id === btn.dataset.id);
        if (save.skins.includes(s.id)) { Music.sfxToggle(); equip(s.id); }
        else if (save.coins >= s.price) {
          save.coins -= s.price; save.skins.push(s.id);
          store.set('coins', save.coins); store.set('skins', save.skins); Music.sfxMission();
          equip(s.id);
        } else { Music.sfxUi(); el('shopTip').textContent = `还差 ◆ ${s.price - save.coins}，去创意版里赚晶币吧`; return; }
        buildSprites(); buildPreview(); renderShop(); renderMenu();
      });
    });
    const part = side => { const id = skinOf(side); return `${side ? '右' : '左'}边：${skinName(id)} · ${id === 'pup' ? '吃骨头 🦴' : '吃晶石 ◆'}`; };
    el('previewCap').textContent = part(0) + '　　' + part(1);
  }
  function openShop() {
    el('shopTip').textContent = '';
    show('shop'); renderShop(); buildPreview();
  }
  // 小预览：每边循环演示“避开尖刺雷、换道吃到晶石（牧牧那边是骨头）”
  const pv = el('shopPreview'), pvx = pv.getContext('2d');
  let pvSp = null, pvT = 0, pvW = 0, pvH = 0, pvR = 1;
  function buildPreview() {
    pvW = pv.clientWidth; pvH = pv.clientHeight;
    if (!pvW || !pvH) return;
    pvR = hd();
    pv.width = Math.round(pvW * pvR); pv.height = Math.round(pvH * pvR);
    const sw = Math.min(pvW / 4 * 0.34, 26), sh = sw * 1.6, r = Math.min(pvW / 4 * 0.15, 11);
    const one = sp => ({ c: sp.v ? sp.v[0] : sp.c, s: sp.s });
    pvSp = {};
    ['a', 'b'].forEach((k, side) => {
      const col = map[k], skin = skinOf(side);
      pvSp['ship' + side] = one(styled(`pv ship ${skin} ${col} ${sw}`, sh, x => drawShip(x, skin, sw, sh, col), { kind: 'ship', col, variants: 1 }, pvR));
      pvSp['gem' + side] = one(styled(`pv gem ${skin === 'pup'} ${col} ${r}`, r * 2.4, x => drawGem(x, r, col, skin === 'pup'), { kind: 'gem', col, R: r, variants: 1 }, pvR));
      pvSp['mine' + side] = one(styled(`pv mine ${col} ${r}`, r * 2.4, x => drawMine(x, r * 0.95, col, style.mine), { kind: 'mine', col, variants: 1 }, pvR));
    });
  }
  function pvBlit(sp, x0, y0, rot) {
    const c = Math.cos(rot) * pvR, s = Math.sin(rot) * pvR;
    pvx.setTransform(c, s, -s, c, x0 * pvR, y0 * pvR);
    pvx.drawImage(sp.c, -sp.s / 2, -sp.s / 2, sp.s, sp.s);
    pvx.setTransform(pvR, 0, 0, pvR, 0, 0);
  }
  function drawPreview(dt) {
    if (!pvSp) return;
    pvT += dt;
    const x = pvx, w = pvW, h = pvH, lw = w / 4, T = 2.4, fall = h + 40, sy = -20 + fall * 0.7;
    x.setTransform(pvR, 0, 0, pvR, 0, 0);
    x.imageSmoothingEnabled = !style.pixel;
    if (thumb) {                     // 背景：这张地图静止的一帧，取中间一段（左右正好是 4 条车道）
      const ch = thumb.width * h / w;
      x.drawImage(thumb, 0, Math.max(0, (thumb.height - ch) * 0.45), thumb.width, ch, 0, 0, w, h);
    }
    x.textAlign = 'center'; x.font = '800 13px -apple-system, "PingFang SC", sans-serif';
    for (let side = 0; side < 2; side++) {
      const t = pvT / T + side * 0.5, cyc = Math.floor(t), ph = t - cyc;
      const gl = (cyc + side) % 2, from = 1 - gl;                 // 这一轮晶石在 gl 道，飞梭从另一道换过来
      const lx = l => (side * 2 + l + 0.5) * lw, y = -20 + fall * ph;
      const m = Math.min(1, Math.max(0, (ph - 0.12) / 0.22)), e = m * m * (3 - 2 * m);
      const shipX = lx(from) + (lx(gl) - lx(from)) * e, tilt = (gl > from ? 1 : -1) * 0.35 * Math.sin(Math.PI * m);
      if (ph < 0.7) pvBlit(pvSp['gem' + side], lx(gl), y, 0);
      else {                                                       // 吃到：一圈光 + “+1”
        const k = (ph - 0.7) / 0.3;
        x.globalAlpha = 1 - k; x.strokeStyle = map[side ? 'b' : 'a']; x.lineWidth = 2.5;
        x.beginPath(); x.arc(lx(gl), sy, 8 + k * 24, 0, 7); x.stroke();
        x.fillStyle = style.ink; x.fillText('+1', lx(gl), sy - 24 - k * 16); x.globalAlpha = 1;
      }
      pvBlit(pvSp['mine' + side], lx(from), y, pvT * 1.6);
      pvBlit(pvSp['ship' + side], shipX, sy, tilt);
    }
  }

  // ---------- 图解玩法 ----------
  let helpTab = 0;
  function openHelp() { show('help'); setHelpTab(helpTab); }
  function setHelpTab(i) {
    helpTab = i;
    document.querySelectorAll('#helpTabs button').forEach(b => b.classList.toggle('on', +b.dataset.t === i));
    document.querySelectorAll('#help .hpage').forEach(pg => pg.classList.toggle('show', +pg.dataset.p === i));
    paintHelp(document.querySelector(`#help .hpage[data-p="${i}"]`));
    el('helpPanel').scrollTop = 0;
  }
  function paintHelp(root) {
    const r = hd();
    root.querySelectorAll('canvas[data-ico]').forEach(c => {
      const w = c.clientWidth, h = c.clientHeight;
      if (!w || !h) return;
      c.width = Math.round(w * r); c.height = Math.round(h * r);
      const x = c.getContext('2d');
      x.setTransform(r, 0, 0, r, 0, 0);
      drawIcon(x, c.dataset.ico, w, h);
    });
  }
  function rrect(x, x0, y0, w, h, r) {
    x.beginPath(); x.moveTo(x0 + r, y0); x.arcTo(x0 + w, y0, x0 + w, y0 + h, r); x.arcTo(x0 + w, y0 + h, x0, y0 + h, r);
    x.arcTo(x0, y0 + h, x0, y0, r); x.arcTo(x0, y0, x0 + w, y0, r); x.closePath();
  }
  function disc(x, h) {          // 随机事件图标的底盘
    x.beginPath(); x.arc(0, 0, h * 0.4, 0, 7); x.fillStyle = 'rgba(255,255,255,.12)'; x.fill();
    x.strokeStyle = 'rgba(255,255,255,.45)'; x.lineWidth = 1.5; x.stroke();
  }
  function chevrons(x, h, n, gap) {
    x.strokeStyle = '#fff'; x.lineWidth = h * 0.065; x.lineCap = 'round'; x.lineJoin = 'round';
    for (let i = 0; i < n; i++) {
      const yy = (i - (n - 1) / 2) * gap * h;
      x.globalAlpha = 1 - i * 0.28;
      x.beginPath(); x.moveTo(-h * 0.16, yy + h * 0.08); x.lineTo(0, yy - h * 0.07); x.lineTo(h * 0.16, yy + h * 0.08); x.stroke();
    }
    x.globalAlpha = 1;
  }
  function drawIcon(x, name, w, h) {
    if (name === 'controls') { drawControlsScene(x, w, h); return; }
    if (name === 'pupscene') { drawPupScene(x, w, h); return; }
    const A = map.a, B = map.b;
    x.save(); x.translate(w / 2, h / 2);
    switch (name) {
      case 'gem': drawGem(x, h * 0.3, A, false); break;
      case 'lv1':                    // 热身：一颗晶石 + 一颗尖刺雷
        at(x, -h * 0.17, h * 0.02, () => drawGem(x, h * 0.2, A, false));
        at(x, h * 0.18, h * 0.02, () => drawMine(x, h * 0.17, B));
        break;
      case 'bone': drawGem(x, h * 0.3, A, true); break;
      case 'mine': drawMine(x, h * 0.32, A); break;
      case 'gold': drawGold(x, h * 0.23, false); break;
      case 'goldbone': drawGold(x, h * 0.24, true); break;
      case 'ship': drawShip(x, 'dart', h * 0.36, h * 0.58, A); break;
      case 'pup': drawPup(x, h * 0.6, A); break;
      case 'shield': case 'magnet': case 'slow': case 'double': drawBadge(x, name, h * 0.28); break;
      case 'speed': chevrons(x, h, 3, 0.17); break;
      case 'drift': {
        const r = h * 0.21;
        drawMine(x, r, A);
        x.strokeStyle = '#fff'; x.lineWidth = 1.5; x.setLineDash([3, 3]);
        x.beginPath(); x.arc(0, 0, r * 1.45, 0, 7); x.stroke(); x.setLineDash([]);
        x.lineWidth = 2.4; x.lineCap = 'round'; x.lineJoin = 'round';
        const ax = r * 1.85;
        x.beginPath(); x.moveTo(ax - 4, -6); x.lineTo(ax + 2, 0); x.lineTo(ax - 4, 6); x.stroke();
        break;
      }
      case 'fever': {
        const bw = h * 0.84, bh = h * 0.17, by = h * 0.16;
        rrect(x, -bw / 2, by, bw, bh, bh / 2); x.fillStyle = 'rgba(255,255,255,.15)'; x.fill();
        const rg = x.createLinearGradient(-bw / 2, 0, bw / 2, 0);
        ['#ff3d3d', '#ffd54a', '#4dff88', '#4dc3ff', '#c34dff'].forEach((c, i) => rg.addColorStop(i / 4, c));
        x.fillStyle = rg; x.fill();
        x.fillStyle = '#ffd54a'; x.shadowColor = '#ffd54a'; x.shadowBlur = 8;
        x.beginPath(); x.moveTo(h * 0.06, -h * 0.38); x.lineTo(-h * 0.14, -h * 0.06); x.lineTo(-h * 0.01, -h * 0.06);
        x.lineTo(-h * 0.07, h * 0.09); x.lineTo(h * 0.15, -h * 0.15); x.lineTo(h * 0.02, -h * 0.15); x.closePath(); x.fill();
        x.shadowBlur = 0;
        break;
      }
      case 'coin': {
        const r = h * 0.3;
        x.shadowColor = '#ffd54a'; x.shadowBlur = 10;
        x.beginPath(); x.arc(0, 0, r, 0, 7); x.fillStyle = '#ffc21a'; x.fill(); x.shadowBlur = 0;
        x.beginPath(); x.arc(0, 0, r * 0.78, 0, 7); x.strokeStyle = 'rgba(255,255,255,.55)'; x.lineWidth = 1.5; x.stroke();
        diamond(x, r * 0.5, '#fff7d6');
        break;
      }
      case 'mirror': {
        disc(x, h);
        x.strokeStyle = '#fff'; x.lineWidth = h * 0.06; x.lineCap = 'round'; x.lineJoin = 'round';
        const a = h * 0.19;
        x.beginPath(); x.moveTo(-a, -a * 0.45); x.lineTo(a, -a * 0.45); x.moveTo(a * 0.5, -a * 0.95); x.lineTo(a, -a * 0.45); x.lineTo(a * 0.5, 0.05 * a); x.stroke();
        x.beginPath(); x.moveTo(a, a * 0.55); x.lineTo(-a, a * 0.55); x.moveTo(-a * 0.5, 0.05 * a); x.lineTo(-a, a * 0.55); x.lineTo(-a * 0.5, a * 1.05); x.stroke();
        break;
      }
      case 'meteor': {
        disc(x, h);
        [[-0.13, -0.13, 0.085, A], [0.12, -0.03, 0.095, B], [-0.03, 0.16, 0.08, A]].forEach(([px, py, r, c]) => {
          x.save(); x.translate(px * h, py * h); drawGem(x, r * h, c, false); x.restore();
        });
        break;
      }
      case 'rush': disc(x, h); chevrons(x, h, 2, 0.16); break;
      case 'fog': {
        disc(x, h);
        x.fillStyle = 'rgba(255,255,255,.92)';
        [[-0.11, 0.03, 0.1], [0.02, -0.05, 0.13], [0.14, 0.04, 0.09]].forEach(([px, py, r]) => { x.beginPath(); x.arc(px * h, py * h, r * h, 0, 7); x.fill(); });
        x.fillRect(-h * 0.21, h * 0.03, h * 0.44, h * 0.1);
        x.fillStyle = 'rgba(255,255,255,.5)'; x.fillRect(-h * 0.2, h * 0.19, h * 0.4, h * 0.035);
        break;
      }
    }
    x.restore();
  }
  // 小场景共用的底：地图渐变 + 车道线 + 中线
  function sceneBase(x, w, h) {
    const N = MAPS[0], gr = x.createLinearGradient(0, 0, 0, h);   // 固定用霓虹的深色底：上面的白字、箭头在任何地图下都看得清
    gr.addColorStop(0, N.bg[0]); gr.addColorStop(1, N.bg[1]);
    x.fillStyle = gr; x.fillRect(0, 0, w, h);
    const lw = w / 4;
    x.strokeStyle = N.line; x.globalAlpha = 0.35; x.lineWidth = 1;
    x.beginPath(); x.moveTo(lw, 0); x.lineTo(lw, h); x.moveTo(lw * 3, 0); x.lineTo(lw * 3, h); x.stroke();
    x.globalAlpha = 0.85; x.fillStyle = N.line; x.fillRect(w / 2 - 1.5, 0, 3, h); x.globalAlpha = 1;
    return lw;
  }
  function at(x, px, py, fn) { x.save(); x.translate(px, py); fn(); x.restore(); }
  function label(x, text, px, py, align = 'center', size = 13) {
    x.font = `800 ${size}px -apple-system, "PingFang SC", sans-serif`; x.textAlign = align; x.textBaseline = 'middle';
    x.fillStyle = 'rgba(0,0,0,.45)'; x.fillText(text, px, py + 1.5);
    x.fillStyle = '#fff'; x.fillText(text, px, py);
  }
  // 基础操作：点左半边 → 左边飞梭换道；点右半边 → 右边飞梭换道
  function drawControlsScene(x, w, h) {
    const lw = sceneBase(x, w, h), sw = Math.min(lw * 0.34, 24), sh = sw * 1.6, r = Math.min(lw * 0.15, 10), sy = h * 0.6;
    [[0, 1, 0], [1, 0, 1]].forEach(([side, from, to]) => {
      const col = map[side ? 'b' : 'a'], skin = skinOf(side);
      const fx = (side * 2 + from + 0.5) * lw, tx = (side * 2 + to + 0.5) * lw;
      at(x, tx, h * 0.15, () => drawGem(x, r, col, skin === 'pup'));          // 要吃的在目标车道
      at(x, fx, h * 0.15, () => drawMine(x, r * 0.95, col));                  // 要躲的在原来的车道
      x.globalAlpha = 0.28; at(x, tx, sy, () => drawShip(x, skin, sw, sh, col)); x.globalAlpha = 1;
      at(x, fx, sy, () => drawShip(x, skin, sw, sh, col));
      const top = sy - sh * 0.85, d = tx > fx ? 1 : -1;
      x.strokeStyle = '#fff'; x.lineWidth = 2.2; x.lineCap = 'round'; x.lineJoin = 'round';
      x.beginPath(); x.moveTo(fx, top); x.quadraticCurveTo((fx + tx) / 2, top - 16, tx - d * 2, top - 2); x.stroke();
      x.beginPath(); x.moveTo(tx - d * 9, top - 7); x.lineTo(tx - d * 1, top - 1); x.lineTo(tx - d * 10, top + 3); x.stroke();
      const hx = w * (side ? 0.75 : 0.25), hy = h * 0.88;                     // 手指点按
      x.strokeStyle = 'rgba(255,255,255,.5)'; x.lineWidth = 1.5;
      x.beginPath(); x.arc(hx - 26, hy, 11, 0, 7); x.stroke();
      x.beginPath(); x.arc(hx - 26, hy, 5.5, 0, 7); x.fillStyle = '#fff'; x.fill();
      label(x, side ? '点右边' : '点左边', hx - 10, hy, 'left');
    });
  }
  // 牧牧：这一边的飞梭变成小狗，晶石变成骨头
  function drawPupScene(x, w, h) {
    const lw = sceneBase(x, w, h), sw = Math.min(lw * 0.34, 24), sh = sw * 1.6, r = Math.min(lw * 0.16, 11), sy = h * 0.62;
    [[0, 'pup', 0], [1, 'dart', 1]].forEach(([side, skin, lane]) => {
      const col = map[side ? 'b' : 'a'], lx = (side * 2 + lane + 0.5) * lw, mx = (side * 2 + (1 - lane) + 0.5) * lw;
      at(x, mx, h * 0.2, () => drawMine(x, r * 0.95, col));
      at(x, lx, h * 0.3, () => drawGem(x, r, col, skin === 'pup'));
      x.save(); x.setLineDash([3, 4]); x.strokeStyle = 'rgba(255,255,255,.4)'; x.lineWidth = 1.5;
      x.beginPath(); x.moveTo(lx, h * 0.3 + r * 1.5); x.lineTo(lx, sy - sh * 0.62); x.stroke(); x.restore();
      at(x, lx, sy, () => drawShip(x, skin, sw, sh, col));
      label(x, side ? '飞梭 → 吃晶石' : '牧牧 → 吃骨头', w * (side ? 0.75 : 0.25), h * 0.9, 'center', 12.5);
    });
  }

  // 创意版图解里的难度阶梯：直接按 LEVELS 生成，改了阶梯这里自动跟着变
  el('ladder').innerHTML = LEVELS.map((d, i) => `<div><canvas data-ico="${d.icon}"></canvas><b>Lv.${i + 1} ${d.name}</b><span>${i ? d.at + ' 颗晶石' : '开局'}</span></div>`).join('');

  function renderMissions() {
    el('missionList').innerHTML = save.missions.map(m => {
      const d = missionDef(m);
      return `<li><span>${d.text(m.n)}</span><b>◆ ${d.reward(m.n)}</b></li>`;
    }).join('');
  }

  tap('mascot', () => {
    Music.sfxBark(); woofT = 0.5;
    const w = el('woof'); w.classList.remove('show'); void w.offsetWidth; w.classList.add('show');
  }, 'none');
  tap('prevMap', () => changeMap(-1));
  tap('nextMap', () => changeMap(1));
  tap('playBtn', tryStart);
  tap('retryBtn', startGame);
  tap('homeBtn', goMenu);
  tap('pauseBtn', pause);
  tap('resumeBtn', resume);
  tap('quitBtn', goMenu);
  tap('musicBtn', () => { save.music = !save.music; store.set('music', save.music); Music.setMusic(save.music); renderMenu(); }, 'toggle');
  // 音效开关：先切换，打开时再“嗒”一声（关掉时自然就没声音）
  tap('sfxBtn', () => { save.sfx = !save.sfx; store.set('sfx', save.sfx); Music.setSfx(save.sfx); if (save.sfx) Music.sfxToggle(); renderMenu(); }, 'none');
  tap('helpBtn', openHelp);
  tap('helpClose', () => show('menu'));
  tap('shopBtn', openShop);
  tap('shopClose', () => { show('menu'); renderMenu(); });
  tap('missionBtn', () => { renderMissions(); show('missions'); });
  tap('missionClose', () => show('menu'));
  document.querySelectorAll('#modeSeg button').forEach(b => tap(b.id, () => setMode(b.dataset.m), 'toggle'));
  document.querySelectorAll('#sideSeg button').forEach(b => tap(b.id, () => { shopSide = b.dataset.s; renderShop(); }, 'toggle'));
  document.querySelectorAll('#helpTabs button').forEach(b => tap(b.id, () => setHelpTab(+b.dataset.t), 'toggle'));

  // ================= 切到后台 / 回到前台 =================
  function persist() { store.set('coins', save.coins); store.set('missions', save.missions); }
  function onHide() {
    if (state === 'play' || state === 'ready') pause();
    persist(); Music.suspend();
  }
  function onShow() { lastT = performance.now(); Music.resume(); }
  document.addEventListener('visibilitychange', () => { if (document.hidden) onHide(); else onShow(); });
  window.addEventListener('pagehide', onHide);
  window.addEventListener('pageshow', () => { if (!document.hidden) onShow(); });

  // ================= 启动 =================
  Music.setMusic(save.music); Music.setSfx(save.sfx);
  window.addEventListener('resize', resize);
  resize(); resetRun(); renderMenu();
  Music.play(map.id, 0);              // 后台先把主页音乐合成好，第一次触摸就能直接响
  requestAnimationFrame(t => { lastT = t; frame(t); });

  // 调试 / 自动化测试用
  window.__duo = {
    get state() { return state; }, get score() { return score; }, get objs() { return objs; },
    get fever() { return fever; }, get death() { return { reason: deathReason, obj: crashAt || missedObj }; }, get powers() { return powers; }, get ev() { return ev; }, get run() { return run; },
    get level() { return level; }, get prog() { return prog; }, get evQ() { return evQ.slice(); }, get speed() { return speed; }, get style() { return style.id; }, get pending() { return spriteJobs.length; },
    setProg(n) { while (prog < n) gainProg(); },
    players, MAPS, steer, startGame, changeMap, setMode, openHelp, setHelpTab, openShop, save,
    setSkins(l, r) { save.skinL = l; save.skinR = r; buildSprites(); },
    setScore(v) { save.bestAll = v; renderMenu(); },
    forceEvent(kind, warn = 0.01) { ev = { kind, warn, t: EVENTS[kind].dur, on: false }; banner(EVENTS[kind].name, EVENTS[kind].sub, 2.2); },
    forceFever() { feverMeter = 1; addFever(0.01); },
    addCoins(v) { save.coins += v; store.set('coins', save.coins); renderMenu(); },
  };
})();
