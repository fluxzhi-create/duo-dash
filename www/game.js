// Duo Dash — 双行疾驰
// 同时控制左右两艘飞梭：吃掉能量晶石 ◆，避开尖刺雷 ✸。
// 两种模式：经典版（纯粹的双线操控）/ 创意版（道具、狂热、随机事件、晶币、皮肤、任务）
'use strict';

(() => {
  // ================= 地图 =================
  const MAPS = [
    { id: 'neon', name: '霓虹都市', en: 'NEON CITY', unlock: 0, speed: 1.0,
      bg: ['#140d36', '#2c1663'], line: '#9b87ff', a: '#ff3d8b', b: '#21e6c1', grid: 'rgba(155,135,255,.10)', deco: 'neon' },
    { id: 'ocean', name: '深海航道', en: 'DEEP SEA', unlock: 15, speed: 0.95,
      bg: ['#021627', '#06496a'], line: '#4fd8ff', a: '#ffa53b', b: '#c6ff4d', grid: 'rgba(79,216,255,.06)', deco: 'ocean' },
    { id: 'desert', name: '落日沙丘', en: 'SUNSET DUNES', unlock: 30, speed: 1.0,
      bg: ['#2a0f33', '#b0403c'], line: '#ffb27a', a: '#ffe14d', b: '#4de0ff', grid: 'rgba(255,178,122,.08)', deco: 'desert' },
    { id: 'snow', name: '极光雪原', en: 'AURORA FIELD', unlock: 50, speed: 1.05,
      bg: ['#08122a', '#1d3a5e'], line: '#a9d8ff', a: '#c18bff', b: '#6dffb0', grid: 'rgba(169,216,255,.07)', deco: 'snow' },
    { id: 'space', name: '星际穿梭', en: 'HYPERSPACE', unlock: 80, speed: 1.12,
      bg: ['#04020c', '#160b33'], line: '#6a5cff', a: '#ff6a3d', b: '#3dc8ff', grid: 'rgba(106,92,255,.06)', deco: 'space' },
  ];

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
  const EVENTS = {
    mirror: { name: '⇄ 镜像反转', sub: '左右操作互换', dur: 8 },
    meteor: { name: '晶石雨', sub: '漏掉不算输，尽情吃', dur: 7 },
    rush: { name: '极速冲刺', sub: '速度暴涨，坚持住', dur: 6 },
    fog: { name: '迷雾来袭', sub: '前方视野受限', dur: 8 },
  };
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
    buildSprites();
    initDeco();
    players.forEach(p => { p.x = p.tx = laneX(p.side, p.lane); });
    if (shown.has('shop')) buildPreview();
  }

  // ================= 预渲染精灵（带发光，性能更好）=================
  function makeSprite(size, draw, r = dpr) {
    const pad = 18, s = size + pad * 2;
    const c = document.createElement('canvas');
    c.width = Math.ceil(s * r); c.height = Math.ceil(s * r);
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
    x.shadowColor = col; x.shadowBlur = 16;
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
    x.shadowColor = col; x.shadowBlur = 16; x.fillStyle = col;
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
    x.shadowColor = col; x.shadowBlur = 14;
    if (pup) { bone(x, r * 1.1, col, 'rgba(255,255,255,.7)'); x.shadowBlur = 0; return; }
    diamond(x, r, col); x.shadowBlur = 0;
    x.beginPath(); x.moveTo(0, -r); x.lineTo(r * 0.8, 0); x.lineTo(0, 0); x.lineTo(-r * 0.8, 0); x.closePath();
    x.fillStyle = 'rgba(255,255,255,.35)'; x.fill();
    diamond(x, r * 0.42, '#fff');
  }
  function drawMine(x, r, col) {
    const n = 8;
    x.shadowColor = col; x.shadowBlur = 12;
    x.beginPath();
    for (let i = 0; i < n * 2; i++) {
      const a = i * Math.PI / n - Math.PI / 2, rr = i % 2 ? r * 0.62 : r;
      i ? x.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : x.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    x.closePath(); x.fillStyle = col; x.fill(); x.shadowBlur = 0;
    x.beginPath(); x.arc(0, 0, r * 0.42, 0, Math.PI * 2); x.fillStyle = '#16102e'; x.fill();
    x.beginPath(); x.arc(0, 0, r * 0.18, 0, Math.PI * 2); x.fillStyle = col; x.fill();
  }
  // 金晶石：带光芒的金色大晶石（牧牧那边是金骨头）
  function drawGold(x, r, pup) {
    x.shadowColor = '#ffd54a'; x.shadowBlur = 22;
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
    x.shadowColor = col; x.shadowBlur = 18;
    x.beginPath(); x.arc(0, 0, r, 0, 7); x.fillStyle = col; x.fill(); x.shadowBlur = 0;
    x.beginPath(); x.arc(0, 0, r * 0.82, 0, 7); x.fillStyle = 'rgba(20,12,45,.55)'; x.fill();
    powerIcon(x, kind, r * 1.25);
  }
  function buildSprites() {
    sprites = {};
    txtCache.clear();                // 飘字小图跟着清晰度一起重做
    ['a', 'b'].forEach((k, side) => {
      const col = map[k], skin = skinOf(side), pup = skin === 'pup';
      sprites['ship_' + k] = makeSprite(shipH, x => drawShip(x, skin, shipW, shipH, col));
      sprites['gem_' + k] = makeSprite(objR * 2.4, x => drawGem(x, objR * 1.15, col, pup));
      sprites['mine_' + k] = makeSprite(objR * 2.4, x => drawMine(x, objR * 1.1, col));
      sprites['gold_' + k] = makeSprite(objR * 3, x => drawGold(x, objR * 1.35, pup));
    });
    Object.keys(POWERS).forEach(kind => { sprites['pw_' + kind] = makeSprite(objR * 2.6, x => drawBadge(x, kind, objR * 1.2)); });
    buildBg();
    buildMascot();
    document.documentElement.style.setProperty('--a', map.a);
    document.documentElement.style.setProperty('--b', map.b);
  }
  // 贴精灵：直接设置变换矩阵（不用 save/restore），之后回到带震动偏移的基础变换
  function blit(name, x, y, rot = 0, scale = 1, alpha = 1) {
    const sp = sprites[name]; if (!sp) return;
    const k = dpr * scale, c = rot ? Math.cos(rot) * k : k, s = rot ? Math.sin(rot) * k : 0;
    g.setTransform(c, s, -s, c, (x + ox) * dpr, (y + oy) * dpr);
    if (alpha !== 1) g.globalAlpha = alpha;
    g.drawImage(sp.c, -sp.s / 2, -sp.s / 2, sp.s, sp.s);
    if (alpha !== 1) g.globalAlpha = 1;
    g.setTransform(dpr, 0, 0, dpr, ox * dpr, oy * dpr);
  }

  // ================= 背景（不动的部分预先画好，每帧只贴图）=================
  let bgLayer = null, glowSp = null, planetSp = null, auroraG = null, fogG = null, slowG = null;
  function offCanvas(w, h, r = dpr) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(w * r)); c.height = Math.max(1, Math.ceil(h * r));
    const x = c.getContext('2d'); x.scale(r, r);
    return [c, x];
  }
  function buildBg() {
    const [c, x] = offCanvas(W, H);
    const gr = x.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, map.bg[0]); gr.addColorStop(1, map.bg[1]);
    x.fillStyle = gr; x.fillRect(0, 0, W, H);
    if (map.deco === 'desert') {        // 落日：先在透明画布上挖出条纹，再半透明地贴上去
      const r = W * 0.36, [sc, sx] = offCanvas(r * 2, r * 2);
      const sg = sx.createLinearGradient(0, 0, 0, r * 2);
      sg.addColorStop(0, '#ffe58a'); sg.addColorStop(1, '#ff5e62');
      sx.fillStyle = sg; sx.beginPath(); sx.arc(r, r, r, 0, Math.PI * 2); sx.fill();
      sx.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 6; i++) sx.fillRect(0, r * 1.1 + i * r * 0.16, r * 2, 2 + i * 1.6);
      x.globalAlpha = 0.35; x.drawImage(sc, W / 2 - r, H * 0.2 - r, r * 2, r * 2); x.globalAlpha = 1;
    }
    bgLayer = c;
    // 中央分隔线和它的光晕（shadowBlur 很贵，只画这一次）
    const gw = 40, [gc, gx] = offCanvas(gw, H);
    gx.shadowColor = map.line; gx.shadowBlur = 10; gx.fillStyle = map.line; gx.fillRect(gw / 2 - 2, -30, 4, H + 60);
    glowSp = { c: gc, w: gw };
    planetSp = null;
    if (map.deco === 'space') {
      const pr = W * 0.12, half = pr * 1.85, [pc, px] = offCanvas(half * 2, half * 2);
      px.translate(half, half);
      const pg = px.createRadialGradient(-pr * 0.4, -pr * 0.4, pr * 0.1, 0, 0, pr);
      pg.addColorStop(0, '#6a4cff'); pg.addColorStop(1, '#1a0f45');
      px.fillStyle = pg; px.beginPath(); px.arc(0, 0, pr, 0, Math.PI * 2); px.fill();
      px.strokeStyle = 'rgba(160,140,255,.4)'; px.lineWidth = 2;
      px.beginPath(); px.ellipse(0, 0, pr * 1.7, pr * 0.35, -0.35, 0, Math.PI * 2); px.stroke();
      planetSp = { c: pc, s: half * 2 };
    }
    auroraG = ['rgba(80,255,170,.10)', 'rgba(150,110,255,.10)', 'rgba(80,200,255,.08)'].map(col => {
      const ag = g.createLinearGradient(0, 0, 0, H * 0.35);
      ag.addColorStop(0, 'rgba(0,0,0,0)'); ag.addColorStop(1, col);
      return ag;
    });
    fogG = g.createLinearGradient(0, 0, 0, H * 0.62);
    fogG.addColorStop(0, map.bg[0]); fogG.addColorStop(0.7, map.bg[0] + 'ee'); fogG.addColorStop(1, map.bg[0] + '00');
    slowG = g.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.75);
    slowG.addColorStop(0, 'rgba(60,180,255,0)'); slowG.addColorStop(1, 'rgba(60,180,255,.22)');
  }

  // 装饰粒子：按远近分 3 组，每组一种颜色，一次画完（不再逐个拼颜色字符串）
  let deco = [], decoB = [[], [], []], decoStyle = [];
  let scroll = 0;
  const rand = (a, b) => a + Math.random() * (b - a);
  function initDeco() {
    deco = []; decoB = [[], [], []];
    const d = map.deco;
    const n = d === 'space' ? 90 : d === 'snow' ? 70 : d === 'ocean' ? 40 : d === 'desert' ? 50 : 45;
    for (let i = 0; i < n; i++) {
      const z = rand(0.3, 1), p = { x: rand(0, W), y: rand(0, H), z, p: rand(0, 6.28), v: 0, b: Math.min(2, Math.floor((z - 0.3) / 0.7 * 3)) };
      deco.push(p); decoB[p.b].push(p);
    }
    decoStyle = [0, 1, 2].map(b => {
      const z = 0.3 + (b + 0.5) * 0.7 / 3;
      return {
        neon: [`rgba(180,160,255,${(0.12 + z * 0.18).toFixed(3)})`, 1],
        ocean: [`rgba(160,240,255,${(0.15 + z * 0.25).toFixed(3)})`, 1.2],
        desert: [`rgba(255,210,150,${(0.15 + z * 0.3).toFixed(3)})`, 0],
        snow: [`rgba(255,255,255,${(0.25 + z * 0.5).toFixed(3)})`, 0],
        space: [`rgba(200,210,255,${(0.2 + z * 0.6).toFixed(3)})`, z * 1.6],
      }[d];
    });
  }
  function drawBg(dt, spd, t) {
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.drawImage(bgLayer, 0, 0, W, H);                       // 底图不跟着震动，边缘不会露出上一帧
    g.setTransform(dpr, 0, 0, dpr, ox * dpr, oy * dpr);
    const d = map.deco, f60 = dt * 60;

    if (d === 'snow') {
      g.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 3; k++) {
        g.beginPath();
        for (let x = 0; x <= W + 11; x += 12) {
          const y = H * (0.12 + k * 0.06) + Math.sin(x * 0.012 + t * 0.6 + k * 1.7) * 22 + Math.sin(x * 0.03 + t * 1.1) * 8;
          x ? g.lineTo(x, y) : g.moveTo(x, y);
        }
        g.lineTo(W, 0); g.lineTo(0, 0); g.closePath();
        g.fillStyle = auroraG[k]; g.fill();
      }
      g.globalCompositeOperation = 'source-over';
    }
    if (planetSp) {
      const px = W * 0.78, py = H * 0.16 + (scroll * 0.01) % (H * 1.5);
      g.drawImage(planetSp.c, px - planetSp.s / 2, py - planetSp.s / 2, planetSp.s, planetSp.s);
    }

    const gap = 64, off = scroll % gap;
    g.strokeStyle = map.grid; g.lineWidth = 1;
    g.beginPath();
    for (let y = off - gap; y < H; y += gap) { g.moveTo(0, y); g.lineTo(W, y); }
    g.stroke();

    for (const p of deco) {
      if (d === 'neon') {
        p.y += (spd * 1.6 + 260) * p.z * dt;
        if (p.y > H + 30) { p.y = -30; p.x = rand(0, W); }
      } else if (d === 'ocean') {
        p.y -= (40 + 50 * p.z) * dt - spd * 0.25 * dt;
        p.x += Math.sin(t * 2 + p.p) * 0.3 * f60;
        if (p.y < -20) { p.y = H + 20; p.x = rand(0, W); }
        if (p.y > H + 20) p.y = -20;
      } else if (d === 'desert') {
        p.y += spd * 0.7 * p.z * dt; p.x += (60 + 80 * p.z) * dt;
        if (p.x > W + 10) p.x = -10;
        if (p.y > H + 10) { p.y = -10; p.x = rand(0, W); }
      } else if (d === 'snow') {
        p.y += (spd * 0.8 + 40) * p.z * dt; p.x += Math.sin(t + p.p) * 0.4 * f60;
        if (p.y > H + 10) { p.y = -10; p.x = rand(0, W); }
      } else {
        p.v = (spd * 2.2 + 120) * p.z * p.z;
        p.y += p.v * dt;
        if (p.y > H + 40) { p.y = -40; p.x = rand(0, W); }
      }
    }
    for (let b = 0; b < 3; b++) {
      const list = decoB[b], st = decoStyle[b];
      if (!list.length) continue;
      g.beginPath();
      if (d === 'neon') {
        for (const p of list) { g.moveTo(p.x, p.y); g.lineTo(p.x, p.y + 18 * p.z + spd * 0.03); }
        g.strokeStyle = st[0]; g.lineWidth = 1; g.stroke();
      } else if (d === 'ocean') {
        for (const p of list) { const r = 2 + p.z * 5; g.moveTo(p.x + r, p.y); g.arc(p.x, p.y, r, 0, Math.PI * 2); }
        g.strokeStyle = st[0]; g.lineWidth = 1.2; g.stroke();
      } else if (d === 'desert') {
        for (const p of list) g.rect(p.x, p.y, 1.5 + p.z * 2.5, 1.5 + p.z);
        g.fillStyle = st[0]; g.fill();
      } else if (d === 'snow') {
        for (const p of list) { const r = 0.8 + p.z * 2.2; g.moveTo(p.x + r, p.y); g.arc(p.x, p.y, r, 0, Math.PI * 2); }
        g.fillStyle = st[0]; g.fill();
      } else {
        for (const p of list) { g.moveTo(p.x, p.y); g.lineTo(p.x, p.y - p.v * 0.04); }
        g.strokeStyle = st[0]; g.lineWidth = st[1]; g.stroke();
      }
    }

    g.lineWidth = 1.5; g.strokeStyle = map.line; g.globalAlpha = 0.45;
    g.beginPath(); g.moveTo(laneW, 0); g.lineTo(laneW, H); g.moveTo(laneW * 3, 0); g.lineTo(laneW * 3, H); g.stroke();
    g.globalAlpha = 0.25; g.fillStyle = map.line; g.fillRect(0, 0, 2, H); g.fillRect(W - 2, 0, 2, H); g.globalAlpha = 1;
    // 中央分隔：镜像反转时变成闪烁的白色
    g.drawImage(glowSp.c, W / 2 - glowSp.w / 2, 0, glowSp.w, H);
    if (ev && ev.on && ev.kind === 'mirror' && Math.sin(t * 14) > 0) { g.fillStyle = '#fff'; g.fillRect(W / 2 - 2, 0, 4, H); }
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
  let fever = 0, feverMeter = 0, powers = {}, shields = [false, false], ev = null, nextEventAt = 12;
  let powerGap = 0, runCoins = 0, run = {}, doneThisRun = [];

  const el = id => document.getElementById(id);
  const ui = {};                 // 每帧都要用的元素先存起来
  ['score', 'feverFill', 'feverBar', 'powers', 'hudCoins'].forEach(id => { ui[id] = el(id); });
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
    fever = 0; feverMeter = 0; powers = {}; shields = [false, false]; ev = null; nextEventAt = 12;
    powerGap = H * 1.5; runCoins = 0; doneThisRun = [];
    run = { gems: 0, score: 0, power: 0, fever: 0, gold: 0, events: 0, shield: 0, smash: 0 };
    Music.setTempo(1);
    ui.score.textContent = '0';
    el('cHud').classList.toggle('show', creative());
    el('banner').className = '';
    updateHud(true);
    Music.resetCombo();
  }

  function baseSpeed() { return H * (0.46 + Math.min(score, 130) * 0.0042) * map.speed; }
  function speedMul() {
    let m = 1;
    if (powers.slow > 0) m *= 0.62;
    if (ev && ev.on && ev.kind === 'rush') m *= 1.3;
    return m;
  }
  function scoreMul() {
    return (powers.double > 0 || fever > 0) ? 2 : 1;   // 双倍和狂热不叠加
  }

  function startGame() {
    resetRun();
    save.plays++; store.set('plays', save.plays);
    if (creative()) { save.playsC++; store.set('playsC', save.playsC); }
    Music.duck(false);
    if (save.plays <= 3) { state = 'ready'; show('hud', 'ready'); Music.play(map.id, 1); }
    else { state = 'play'; show('hud'); Music.play(map.id, 2); }
    if (creative() && save.playsC <= 2) banner('创意模式', '吃道具 · 攒满狂热条 · 小心随机事件', 2.4);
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

    if (ev && ev.on && ev.kind === 'meteor') {   // 晶石雨：只下晶石，漏了不算输
      push(side, 'gem', { optional: true });
      return H * rand(0.17, 0.26);
    }
    const r = Math.random();
    if (score >= 4 && powerGap <= 0 && r < 0.12) {
      const kinds = Object.keys(POWERS).filter(k => !(powers[k] > 0));
      if (kinds.length) {
        push(side, 'power', { kind: kinds[Math.floor(Math.random() * kinds.length)] });
        powerGap = H * rand(2.2, 3.4);
        return normalGap;
      }
    }
    if (score >= 3 && r > 0.9) { push(side, 'gold'); return normalGap; }
    const type = spawnBasic(side);
    if (type === 'mine' && score >= 10 && Math.random() < 0.3) {
      const lane = Math.random() < 0.5 ? 0 : 1;
      push(side, 'mine', { lane, drift: { at: H * rand(0.22, 0.38), to: 1 - lane, done: false } });
      return H * rand(0.4, 0.5);                 // 漂移雷之后多留一点空间
    }
    push(side, type);
    return normalGap;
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
        floater(W / 2, H * 0.4, `✓ 任务完成 +${reward} 晶币`, '#ffd54a', 22);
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
    burst(o.x, o.y, '#ffd54a', 26, 300, 3);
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
  function updateEvent(dt) {
    if (!ev) {
      if (score >= nextEventAt && fever <= 0) {
        const kinds = Object.keys(EVENTS);
        const kind = kinds[Math.floor(Math.random() * kinds.length)];
        ev = { kind, warn: 1.6, t: EVENTS[kind].dur, on: false };
        banner(EVENTS[kind].name, EVENTS[kind].sub, 2.2);
        Music.sfxEvent();
      }
      return;
    }
    if (!ev.on) { ev.warn -= dt; if (ev.warn <= 0) ev.on = true; return; }
    ev.t -= dt;
    if (ev.t <= 0) {
      run.events++; checkMissions();
      floater(W / 2, H * 0.32, '挺过事件 +5', '#fff', 22);
      addScore(5);
      ev = null;
      nextEventAt = score + 14 + Math.floor(Math.random() * 8);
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
      if (state === 'play' || state === 'ready') {
        const col = fever > 0 ? HUES[Math.floor((clock * 24 + p.side * 12) % 24)] : map[p.side ? 'b' : 'a'];
        for (let i = 0; i < 2; i++)
          addPart(p.x + rand(-shipW * 0.15, shipW * 0.15) - Math.sin(p.tilt) * shipH * 0.4, playerY + shipH * 0.45,
            rand(-15, 15), spd * 0.55 + rand(40, 120), rand(0.25, 0.5), 0.5, col, rand(1.5, 3.5));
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
            o.dead = true; run.gems++;
            addScore(1, o.x, o.y, map[o.side ? 'b' : 'a']);
            burst(o.x, o.y, map[o.side ? 'b' : 'a'], 14, 220, 3);
            Music.sfxCollect(o.side); haptic('light');
            if (creative()) { save.coins++; runCoins++; addFever(0.045); checkMissions(); }
          } else if (o.type === 'gold') {
            o.dead = true; run.gold++; run.gems++;
            addScore(3, o.x, o.y, '#ffd54a');
            burst(o.x, o.y, '#ffd54a', 30, 320, 3.5);
            save.coins += 5; runCoins += 5; addFever(0.12);
            Music.sfxGold(); haptic('light'); checkMissions();
          } else if (o.type === 'power') {
            o.dead = true; givePower(o.kind, o.x, o.y);
          } else if (fever > 0) {
            o.dead = true; run.smash++;
            addScore(1, o.x, o.y, '#fff');
            burst(o.x, o.y, map[o.side ? 'b' : 'a'], 24, 340, 3.5); shake = 4;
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
    for (let i = 0; i < floaters.length; i++) { const f = floaters[i]; f.y -= 50 * dt; f.life -= dt * 0.9; if (f.life > 0) floaters[j++] = f; }
    floaters.length = j;
    shake *= Math.pow(0.02, dt);
    if (state === 'play' && creative()) updateHud();
  }

  // ---------- 创意版 HUD（DOM）----------
  let hudKey = '', feverShown = -1, feverOn = null;
  function updateHud(force) {
    if (!creative()) return;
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

  const fonts = {};
  const font = px => fonts[px] || (fonts[px] = `800 ${px}px -apple-system, "PingFang SC", sans-serif`);
  // 飘字预先画成小图（带深色描影），每帧只贴图，不再每帧排版文字
  const txtCache = new Map(), measure = document.createElement('canvas').getContext('2d');
  function textSprite(text, col, px) {
    const key = text + '|' + col + '|' + px;
    let sp = txtCache.get(key);
    if (sp) return sp;
    if (txtCache.size > 80) txtCache.clear();
    measure.font = font(px);
    const w = Math.ceil(measure.measureText(text).width) + 8, h = Math.ceil(px * 1.4) + 6;
    const [c, x] = offCanvas(w, h);
    x.font = font(px); x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = 'rgba(0,0,0,.45)'; x.fillText(text, w / 2, h / 2 + 2);
    x.fillStyle = col; x.fillText(text, w / 2, h / 2);
    sp = { c, w, h, dy: px * 0.36 };
    txtCache.set(key, sp);
    return sp;
  }
  function render(dt) {
    const spd = state === 'play' ? speed : state === 'dying' ? 0 : H * 0.4;
    ox = oy = 0;
    if (shake > 0.3) { ox = rand(-shake, shake); oy = rand(-shake, shake); }
    drawBg(state === 'pause' ? 0 : dt, spd, clock);       // 之后的绘制都带着震动偏移

    let lc = null;
    for (const q of parts) {
      g.globalAlpha = q.life / q.max;
      if (q.col !== lc) { g.fillStyle = q.col; lc = q.col; }
      g.fillRect(q.x - q.size / 2, q.y - q.size / 2, q.size, q.size);
    }
    g.globalAlpha = 1;

    for (const o of objs) {
      const k = o.side ? 'b' : 'a';
      if (o === missedObj) {
        g.strokeStyle = '#fff'; g.lineWidth = 3; g.globalAlpha = Math.sin(clock * 20) > 0 ? 1 : 0.3;
        g.beginPath(); g.arc(o.x, o.y, objR * 1.9, 0, Math.PI * 2); g.stroke(); g.globalAlpha = 1;
      }
      if (o.type === 'gem') blit('gem_' + k, o.x, o.y, 0, 1 + Math.sin(clock * 6 + o.rot) * 0.06, o.optional ? 0.85 : 1);
      else if (o.type === 'gold') blit('gold_' + k, o.x, o.y, Math.sin(clock * 3 + o.rot) * 0.15, 1 + Math.sin(clock * 8) * 0.07);
      else if (o.type === 'power') blit('pw_' + o.kind, o.x, o.y, 0, 1 + Math.sin(clock * 5) * 0.08);
      else {
        // 漂移雷：换道前画出预警箭头
        if (o.drift && !o.drift.done) {
          const dir = o.drift.to > o.lane ? 1 : -1, ax = o.x + dir * objR * 1.7;
          g.save(); g.globalAlpha = 0.6 + Math.sin(clock * 16) * 0.4; g.strokeStyle = '#fff'; g.lineWidth = 3; g.lineCap = 'round';
          g.beginPath(); g.moveTo(ax - dir * 6, o.y - 7); g.lineTo(ax + dir * 3, o.y); g.lineTo(ax - dir * 6, o.y + 7); g.stroke();
          g.beginPath(); g.arc(o.x, o.y, objR * 1.45, 0, 7); g.setLineDash([4, 5]); g.stroke(); g.restore();
        }
        blit('mine_' + k, o.x, o.y, o.rot, 1, fever > 0 ? 0.55 : 1);
      }
    }

    // 飞梭（护盾光圈、狂热彩虹光环）
    if (state !== 'menu') players.forEach(p => {
      if (crashAt && crashAt.side === p.side) return;
      if (fever > 0) {
        g.globalCompositeOperation = 'lighter';
        g.fillStyle = `hsla(${(clock * 360 + p.side * 180) % 360},100%,60%,.35)`;
        g.beginPath(); g.arc(p.x, playerY, shipH * 0.75, 0, 7); g.fill();
        g.globalCompositeOperation = 'source-over';
      }
      blit('ship_' + (p.side ? 'b' : 'a'), p.x, playerY, p.tilt);
      if (shields[p.side]) {
        const a = 0.6 + Math.sin(clock * 6) * 0.25;
        g.strokeStyle = '#ffd54a';
        g.beginPath(); g.arc(p.x, playerY, shipH * 0.66, 0, 7);
        g.globalAlpha = a * 0.28; g.lineWidth = 8; g.stroke();     // 外圈柔光：用一道宽的半透明描边代替很贵的 shadowBlur
        g.globalAlpha = a; g.lineWidth = 2.5; g.stroke();
        g.globalAlpha = 1;
      }
      if (powers.magnet > 0) {
        g.strokeStyle = '#ff7ad9'; g.globalAlpha = 0.35; g.lineWidth = 1.5;
        const rr = (clock * 60) % 30;
        g.beginPath(); g.arc(p.x, playerY, shipH * 0.5 + rr, 0, 7); g.stroke(); g.globalAlpha = 1;
      }
    });

    // 迷雾
    if (ev && ev.on && ev.kind === 'fog') { g.fillStyle = fogG; g.fillRect(0, 0, W, H * 0.62); }
    // 狂热：彩色叠加
    if (fever > 0) {
      g.globalCompositeOperation = 'lighter';
      g.fillStyle = `hsla(${(clock * 200) % 360},90%,50%,.07)`; g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = 'source-over';
    }
    // 慢动作：四周暗角
    if (powers.slow > 0) { g.fillStyle = slowG; g.fillRect(0, 0, W, H); }
    g.textAlign = 'center';
    // 镜像反转时在底部提示
    if (ev && ev.on && ev.kind === 'mirror') {
      g.fillStyle = 'rgba(255,255,255,.85)'; g.font = '700 15px -apple-system, "PingFang SC", sans-serif';
      g.fillText('点右边 → 控制左侧    点左边 → 控制右侧', W / 2, H * 0.93);
    }
    // 飘字（预渲染小图）
    for (const f of floaters) {
      const sp = f.sp || (f.sp = textSprite(f.text, f.col, f.size));
      g.globalAlpha = Math.min(1, f.life * 2);
      g.drawImage(sp.c, f.x - sp.w / 2, f.y - sp.dy - sp.h / 2, sp.w, sp.h);
    }
    g.globalAlpha = 1;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function frame(now) {
    let dt = (now - lastT) / 1000; lastT = now;
    if (dt > 0.05) dt = 0.05; else if (dt < 0) dt = 0;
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
    buildSprites(); initDeco(); renderMenu();
    clearTimeout(mapMusicT);                 // 连续翻地图时，只切到最后停下的那一首
    mapMusicT = setTimeout(() => { if (state === 'menu') Music.play(map.id, 0); }, 260);
  }
  // 菜单上的牧牧吉祥物：预先画好睁眼 / 眨眼两张图，菜单可见时每帧只是转一转贴上去；点一下会叫
  const mascot = el('mascot'), mctx = mascot.getContext('2d');
  mascot.width = mascot.height = Math.round(96 * hd());
  let woofT = 0, mascotSp = null;
  function buildMascot() {
    const s = mascot.width;
    mascotSp = [false, true].map(blink => {
      const c = document.createElement('canvas'); c.width = c.height = s;
      const x = c.getContext('2d'); x.translate(s / 2, s / 2);
      drawPup(x, s * 0.55, map.a, blink);
      return c;
    });
  }
  function drawMascot(dt) {
    const s = mascot.width;
    mctx.setTransform(1, 0, 0, 1, 0, 0); mctx.clearRect(0, 0, s, s);
    mctx.translate(s / 2, s / 2 + Math.sin(clock * 3) * s * 0.03);
    mctx.rotate(Math.sin(clock * 1.6) * 0.08 + (woofT > 0 ? Math.sin(woofT * 40) * 0.06 : 0));
    mctx.drawImage(mascotSp[(clock % 3.2) < 0.14 ? 1 : 0], -s / 2, -s / 2);
    if (woofT > 0) woofT -= dt;
  }
  function setMode(m) {
    save.mode = m; store.set('mode', m); renderMenu();
  }
  function renderMenu() {
    const i = save.map, m = MAPS[i], un = isUnlocked(i);
    el('mapEn').textContent = m.en;
    el('mapName').textContent = (un ? '' : '🔒 ') + m.name;
    el('mapInfo').textContent = un ? `本图最高分 ${bestTable()[m.id] || 0}` : `经典版 ${m.unlock} 分或创意版 ${m.unlock * 3} 分解锁`;
    el('mapCard').classList.toggle('locked', !un);
    el('playBtn').classList.toggle('disabled', !un);
    el('mapDots').innerHTML = MAPS.map((_, j) => `<i class="${j === i ? 'on' : ''}"></i>`).join('');
    el('menuBest').textContent = `${creative() ? '创意版' : '经典版'}总最高分 ${creative() ? save.bestAllC : save.bestAll}`;
    el('musicBtn').classList.toggle('off', !save.music);
    el('sfxBtn').classList.toggle('off', !save.sfx);
    document.querySelectorAll('#modeSeg button').forEach(b => b.classList.toggle('on', b.dataset.m === save.mode));
    el('modeDesc').textContent = creative() ? '道具 · 狂热 · 随机事件 · 赚晶币换外观' : '原汁原味：吃晶石，躲尖刺雷';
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
    pvSp = {};
    ['a', 'b'].forEach((k, side) => {
      const col = map[k], skin = skinOf(side);
      pvSp['ship' + side] = makeSprite(sh, x => drawShip(x, skin, sw, sh, col), pvR);
      pvSp['gem' + side] = makeSprite(r * 2.4, x => drawGem(x, r, col, skin === 'pup'), pvR);
      pvSp['mine' + side] = makeSprite(r * 2.4, x => drawMine(x, r * 0.95, col), pvR);
    });
    const gr = pvx.createLinearGradient(0, 0, 0, pvH);
    gr.addColorStop(0, map.bg[0]); gr.addColorStop(1, map.bg[1]);
    pvSp.bg = gr;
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
    x.fillStyle = pvSp.bg; x.fillRect(0, 0, w, h);
    x.strokeStyle = map.line; x.globalAlpha = 0.35; x.lineWidth = 1;
    x.beginPath(); x.moveTo(lw, 0); x.lineTo(lw, h); x.moveTo(lw * 3, 0); x.lineTo(lw * 3, h); x.stroke();
    x.globalAlpha = 0.85; x.fillStyle = map.line; x.fillRect(w / 2 - 1.5, 0, 3, h); x.globalAlpha = 1;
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
        x.fillStyle = '#fff'; x.fillText('+1', lx(gl), sy - 24 - k * 16); x.globalAlpha = 1;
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
    const gr = x.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, map.bg[0]); gr.addColorStop(1, map.bg[1]);
    x.fillStyle = gr; x.fillRect(0, 0, w, h);
    const lw = w / 4;
    x.strokeStyle = map.line; x.globalAlpha = 0.35; x.lineWidth = 1;
    x.beginPath(); x.moveTo(lw, 0); x.lineTo(lw, h); x.moveTo(lw * 3, 0); x.lineTo(lw * 3, h); x.stroke();
    x.globalAlpha = 0.85; x.fillStyle = map.line; x.fillRect(w / 2 - 1.5, 0, 3, h); x.globalAlpha = 1;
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
    players, MAPS, steer, startGame, changeMap, setMode, openHelp, setHelpTab, openShop, save,
    setSkins(l, r) { save.skinL = l; save.skinR = r; buildSprites(); },
    setScore(v) { save.bestAll = v; renderMenu(); },
    forceEvent(kind) { ev = { kind, warn: 0.01, t: EVENTS[kind].dur, on: false }; banner(EVENTS[kind].name, EVENTS[kind].sub, 2.2); },
    forceFever() { feverMeter = 1; addFever(0.01); },
    addCoins(v) { save.coins += v; store.set('coins', save.coins); renderMenu(); },
  };
})();
