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
  const g = cvs.getContext('2d');
  let W = 0, H = 0, dpr = 1, laneW = 0, playerY = 0, shipW = 0, shipH = 0, objR = 0;
  let map = MAPS[save.map];
  let sprites = {}, bgGrad = null;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 3);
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
  function buildSprites() {
    sprites = {};
    ['a', 'b'].forEach(k => {
      const col = map[k];
      sprites['ship_' + k] = makeSprite(shipH, x => drawShip(x, save.skin, shipW, shipH, col));
      sprites['gem_' + k] = makeSprite(objR * 2.4, x => {
        const r = objR * 1.15;
        if (save.skin === 'pup') { x.shadowColor = col; x.shadowBlur = 14; bone(x, r * 1.1, col, 'rgba(255,255,255,.7)'); x.shadowBlur = 0; return; }
        x.shadowColor = col; x.shadowBlur = 14; diamond(x, r, col); x.shadowBlur = 0;
        x.beginPath(); x.moveTo(0, -r); x.lineTo(r * 0.8, 0); x.lineTo(0, 0); x.lineTo(-r * 0.8, 0); x.closePath();
        x.fillStyle = 'rgba(255,255,255,.35)'; x.fill();
        diamond(x, r * 0.42, '#fff');
      });
      sprites['mine_' + k] = makeSprite(objR * 2.4, x => {
        const r = objR * 1.1, n = 8;
        x.shadowColor = col; x.shadowBlur = 12;
        x.beginPath();
        for (let i = 0; i < n * 2; i++) {
          const a = i * Math.PI / n - Math.PI / 2, rr = i % 2 ? r * 0.62 : r;
          i ? x.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : x.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
        }
        x.closePath(); x.fillStyle = col; x.fill(); x.shadowBlur = 0;
        x.beginPath(); x.arc(0, 0, r * 0.42, 0, Math.PI * 2); x.fillStyle = '#16102e'; x.fill();
        x.beginPath(); x.arc(0, 0, r * 0.18, 0, Math.PI * 2); x.fillStyle = col; x.fill();
      });
    });
    // 金晶石：带光芒的金色大晶石
    sprites.gold = makeSprite(objR * 3, x => {
      const r = objR * 1.35;
      if (save.skin === 'pup') { x.shadowColor = '#ffd54a'; x.shadowBlur = 22; bone(x, r * 1.15, '#ffc21a', '#fff7d6'); x.shadowBlur = 0; return; }
      x.shadowColor = '#ffd54a'; x.shadowBlur = 22;
      x.strokeStyle = 'rgba(255,230,140,.8)'; x.lineWidth = 2;
      for (let i = 0; i < 4; i++) { const a = i * Math.PI / 4; x.beginPath(); x.moveTo(Math.cos(a) * r * 1.25, Math.sin(a) * r * 1.25); x.lineTo(-Math.cos(a) * r * 1.25, -Math.sin(a) * r * 1.25); x.stroke(); }
      diamond(x, r, '#ffc21a'); x.shadowBlur = 0;
      x.beginPath(); x.moveTo(0, -r); x.lineTo(r * 0.8, 0); x.lineTo(0, 0); x.lineTo(-r * 0.8, 0); x.closePath(); x.fillStyle = 'rgba(255,255,255,.45)'; x.fill();
      diamond(x, r * 0.4, '#fff7d6');
    });
    // 道具：彩色圆形徽章
    Object.keys(POWERS).forEach(kind => {
      sprites['pw_' + kind] = makeSprite(objR * 2.6, x => {
        const r = objR * 1.2, col = POWERS[kind].col;
        x.shadowColor = col; x.shadowBlur = 18;
        x.beginPath(); x.arc(0, 0, r, 0, 7); x.fillStyle = col; x.fill(); x.shadowBlur = 0;
        x.beginPath(); x.arc(0, 0, r * 0.82, 0, 7); x.fillStyle = 'rgba(20,12,45,.55)'; x.fill();
        powerIcon(x, kind, r * 1.25);
      });
    });
    bgGrad = g.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, map.bg[0]); bgGrad.addColorStop(1, map.bg[1]);
    document.documentElement.style.setProperty('--a', map.a);
    document.documentElement.style.setProperty('--b', map.b);
  }
  function blit(name, x, y, rot = 0, scale = 1, alpha = 1) {
    const sp = sprites[name]; if (!sp) return;
    g.save(); g.globalAlpha = alpha; g.translate(x, y);
    if (rot) g.rotate(rot);
    if (scale !== 1) g.scale(scale, scale);
    g.drawImage(sp.c, -sp.s / 2, -sp.s / 2, sp.s, sp.s);
    g.restore();
  }

  // ================= 背景装饰（每张地图不同）=================
  let deco = [];
  let scroll = 0;
  const rand = (a, b) => a + Math.random() * (b - a);
  function initDeco() {
    deco = [];
    const d = map.deco;
    const n = d === 'space' ? 90 : d === 'snow' ? 70 : d === 'ocean' ? 40 : d === 'desert' ? 50 : 45;
    for (let i = 0; i < n; i++) deco.push({ x: rand(0, W), y: rand(0, H), z: rand(0.3, 1), p: rand(0, 6.28) });
  }
  function drawBg(dt, spd, t) {
    g.fillStyle = bgGrad; g.fillRect(0, 0, W, H);
    const d = map.deco;

    if (d === 'desert') {
      const r = W * 0.36, cx = W / 2, cy = H * 0.2;
      const sg = g.createLinearGradient(0, cy - r, 0, cy + r);
      sg.addColorStop(0, '#ffe58a'); sg.addColorStop(1, '#ff5e62');
      g.save(); g.globalAlpha = 0.35; g.fillStyle = sg;
      g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
      g.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 6; i++) { const yy = cy + r * 0.1 + i * r * 0.16; g.fillRect(cx - r, yy, r * 2, 2 + i * 1.6); }
      g.restore();
    }
    if (d === 'snow') {
      g.save(); g.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 3; k++) {
        g.beginPath();
        for (let x = 0; x <= W; x += 10) {
          const y = H * (0.12 + k * 0.06) + Math.sin(x * 0.012 + t * 0.6 + k * 1.7) * 22 + Math.sin(x * 0.03 + t * 1.1) * 8;
          x ? g.lineTo(x, y) : g.moveTo(x, y);
        }
        g.lineTo(W, 0); g.lineTo(0, 0); g.closePath();
        const ag = g.createLinearGradient(0, 0, 0, H * 0.35);
        ag.addColorStop(0, 'rgba(0,0,0,0)');
        ag.addColorStop(1, ['rgba(80,255,170,.10)', 'rgba(150,110,255,.10)', 'rgba(80,200,255,.08)'][k]);
        g.fillStyle = ag; g.fill();
      }
      g.restore();
    }
    if (d === 'space') {
      const px = W * 0.78, py = H * 0.16 + (scroll * 0.01) % (H * 1.5), pr = W * 0.12;
      const pg = g.createRadialGradient(px - pr * 0.4, py - pr * 0.4, pr * 0.1, px, py, pr);
      pg.addColorStop(0, '#6a4cff'); pg.addColorStop(1, '#1a0f45');
      g.fillStyle = pg; g.beginPath(); g.arc(px, py, pr, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(160,140,255,.4)'; g.lineWidth = 2;
      g.beginPath(); g.ellipse(px, py, pr * 1.7, pr * 0.35, -0.35, 0, Math.PI * 2); g.stroke();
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
        g.strokeStyle = `rgba(180,160,255,${0.12 + p.z * 0.18})`; g.lineWidth = 1;
        g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x, p.y + 18 * p.z + spd * 0.03); g.stroke();
      } else if (d === 'ocean') {
        p.y -= (40 + 50 * p.z) * dt - spd * 0.25 * dt;
        p.x += Math.sin(t * 2 + p.p) * 0.3;
        if (p.y < -20) { p.y = H + 20; p.x = rand(0, W); }
        if (p.y > H + 20) { p.y = -20; }
        g.strokeStyle = `rgba(160,240,255,${0.15 + p.z * 0.25})`; g.lineWidth = 1.2;
        g.beginPath(); g.arc(p.x, p.y, 2 + p.z * 5, 0, Math.PI * 2); g.stroke();
      } else if (d === 'desert') {
        p.y += spd * 0.7 * p.z * dt; p.x += (60 + 80 * p.z) * dt;
        if (p.x > W + 10) p.x = -10;
        if (p.y > H + 10) { p.y = -10; p.x = rand(0, W); }
        g.fillStyle = `rgba(255,210,150,${0.15 + p.z * 0.3})`;
        g.fillRect(p.x, p.y, 1.5 + p.z * 2.5, 1.5 + p.z);
      } else if (d === 'snow') {
        p.y += (spd * 0.8 + 40) * p.z * dt; p.x += Math.sin(t + p.p) * 0.4;
        if (p.y > H + 10) { p.y = -10; p.x = rand(0, W); }
        g.fillStyle = `rgba(255,255,255,${0.25 + p.z * 0.5})`;
        g.beginPath(); g.arc(p.x, p.y, 0.8 + p.z * 2.2, 0, Math.PI * 2); g.fill();
      } else if (d === 'space') {
        const v = (spd * 2.2 + 120) * p.z * p.z;
        p.y += v * dt;
        if (p.y > H + 40) { p.y = -40; p.x = rand(0, W); }
        g.strokeStyle = `rgba(200,210,255,${0.2 + p.z * 0.6})`; g.lineWidth = p.z * 1.6;
        g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x, p.y - v * 0.04); g.stroke();
      }
    }

    g.lineWidth = 1.5; g.strokeStyle = map.line; g.globalAlpha = 0.45;
    g.beginPath();
    [1, 3].forEach(i => { g.moveTo(laneW * i, 0); g.lineTo(laneW * i, H); });
    g.stroke();
    g.globalAlpha = 1;
    // 中央分隔：镜像反转时变成闪烁的白色
    const mirror = ev && ev.on && ev.kind === 'mirror';
    g.save(); g.shadowColor = map.line; g.shadowBlur = 10;
    g.fillStyle = mirror ? (Math.sin(t * 14) > 0 ? '#fff' : map.line) : map.line;
    g.fillRect(W / 2 - 2, 0, 4, H); g.restore();
    g.globalAlpha = 0.25; g.fillStyle = map.line; g.fillRect(0, 0, 2, H); g.fillRect(W - 2, 0, 2, H); g.globalAlpha = 1;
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
  const layers = ['hud', 'menu', 'pause', 'over', 'ready', 'help', 'shop', 'missions'];
  function show(...ids) { layers.forEach(l => el(l).classList.toggle('show', ids.includes(l))); }

  function haptic(kind) {
    const Hp = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Haptics;
    if (!Hp) return;
    try { kind === 'heavy' ? Hp.impact({ style: 'HEAVY' }) : Hp.impact({ style: 'LIGHT' }); } catch (e) {}
  }

  function resetRun() {
    objs = []; parts = []; floaters = []; score = 0; missedObj = null; crashAt = null;
    players[0].lane = 1; players[1].lane = 0;
    players.forEach(p => { p.x = p.tx = laneX(p.side, p.lane); p.tilt = 0; });
    spawnIn = [H * 0.35, H * 0.6];
    lastType = [null, null];
    fever = 0; feverMeter = 0; powers = {}; shields = [false, false]; ev = null; nextEventAt = 12;
    powerGap = H * 1.5; runCoins = 0; doneThisRun = [];
    run = { gems: 0, score: 0, power: 0, fever: 0, gold: 0, events: 0, shield: 0, smash: 0 };
    Music.setTempo(1);
    el('score').textContent = '0';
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
    Music.unlock();
    resetRun();
    save.plays++; store.set('plays', save.plays);
    if (creative()) { save.playsC++; store.set('playsC', save.playsC); }
    if (save.plays <= 3) { state = 'ready'; show('hud', 'ready'); Music.play(SONGS[map.id], 1); }
    else { state = 'play'; show('hud'); Music.play(SONGS[map.id], 2); }
    if (creative() && save.playsC <= 2) banner('创意模式', '吃道具 · 攒满狂热条 · 小心随机事件', 2.4);
  }

  function steer(side) {
    if (state === 'ready') { state = 'play'; show('hud'); Music.setLevel(2); }
    if (state !== 'play') return;
    const p = players[side];
    p.lane = 1 - p.lane;
    p.tx = laneX(p.side, p.lane);
    Music.sfxSwitch();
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

  function burst(x, y, col, n, power, size = 3) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2), v = rand(power * 0.3, power);
      parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(0.4, 0.9), max: 0.9, col, size: rand(size * 0.6, size * 1.4), grav: 0 });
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

  function addScore(n, x, y, col) {
    const gain = n * scoreMul();
    score += gain; run.score = score;
    const sEl = el('score'); sEl.textContent = score; sEl.classList.remove('pop'); void sEl.offsetWidth; sEl.classList.add('pop');
    if (gain > 1 && x !== undefined) floater(x, y - 20, '+' + gain, col, gain >= 5 ? 26 : 20);
    if (score >= 25 && Music.level < 3) Music.setLevel(3);
  }

  function addFever(v) {
    if (!creative() || fever > 0) return;
    feverMeter = Math.min(1, feverMeter + v);
    if (feverMeter >= 1) {
      fever = 6; feverMeter = 0; run.fever++;
      Music.sfxFever(); Music.setLevel(3); haptic('heavy');
      if (save.skin === 'pup') setTimeout(() => Music.sfxBark(), 250);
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
    save.missions.forEach((m, i) => {
      if (m.done) return;
      if ((run[m.k] || 0) >= m.n) {
        m.done = true;
        const reward = missionDef(m).reward(m.n);
        save.coins += reward; runCoins += reward;
        doneThisRun.push(missionDef(m).text(m.n) + `  +${reward}`);
        Music.sfxMission();
        floater(W / 2, H * 0.4, `✓ 任务完成 +${reward} 晶币`, '#ffd54a', 22);
      }
    });
    store.set('missions', save.missions); store.set('coins', save.coins);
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
    state = 'menu'; resetRun(); show('menu'); renderMenu();
    Music.play(SONGS[map.id], 0);
  }

  function pause() {
    if (state !== 'play' && state !== 'ready') return;
    state = 'pause'; show('hud', 'pause'); Music.suspend();
  }
  function resume() {
    if (state !== 'pause') return;
    state = 'play'; show('hud'); Music.resume(); lastT = performance.now();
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
        const col = fever > 0 ? `hsl(${(clock * 360 + p.side * 180) % 360},100%,65%)` : map[p.side ? 'b' : 'a'];
        for (let i = 0; i < 2; i++)
          parts.push({ x: p.x + rand(-shipW * 0.15, shipW * 0.15) - Math.sin(p.tilt) * shipH * 0.4, y: playerY + shipH * 0.45,
            vx: rand(-15, 15), vy: spd * 0.55 + rand(40, 120), life: rand(0.25, 0.5), max: 0.5, col, size: rand(1.5, 3.5), grav: 0 });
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
      objs = objs.filter(o => !o.dead && o.y < H + objR * 3);
    } else if (state === 'dying') {
      objs.forEach(o => { o.y += spd * dt; });
      deathTimer -= dt;
      if (deathTimer <= 0) gameOver();
    }

    if (bannerTimer > 0) { bannerTimer -= dt; if (bannerTimer <= 0) el('banner').className = ''; }
    for (const q of parts) { q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 0.96; q.vy = q.vy * 0.985 + q.grav * dt; q.life -= dt; }
    parts = parts.filter(q => q.life > 0);
    if (parts.length > 600) parts.splice(0, parts.length - 600);
    for (const f of floaters) { f.y -= 50 * dt; f.life -= dt * 0.9; }
    floaters = floaters.filter(f => f.life > 0);
    shake *= Math.pow(0.02, dt);
    if (state === 'play' && creative()) updateHud();
  }

  // ---------- 创意版 HUD（DOM）----------
  let hudKey = '';
  function updateHud(force) {
    if (!creative()) return;
    el('feverFill').style.width = (fever > 0 ? fever / 6 * 100 : feverMeter * 100) + '%';
    el('feverBar').classList.toggle('on', fever > 0);
    const list = Object.keys(POWERS).filter(k => powers[k] > 0).map(k => [k, Math.ceil(powers[k])]);
    if (ev && ev.on) list.push(['ev', Math.ceil(ev.t)]);
    const key = list.map(a => a.join(':')).join(',') + coinsShown();
    if (key === hudKey && !force) return;
    hudKey = key;
    el('powers').innerHTML = list.map(([k, t]) => k === 'ev'
      ? `<span class="pill ev">${EVENTS[ev.kind].name} ${t}s</span>`
      : `<span class="pill" style="--c:${POWERS[k].col}">${POWERS[k].name} ${t}s</span>`).join('');
    el('hudCoins').textContent = '◆ ' + save.coins;
  }
  const coinsShown = () => '|' + save.coins;

  function render(dt) {
    const spd = state === 'play' ? speed : state === 'dying' ? 0 : H * 0.4;
    g.save();
    if (shake > 0.3) g.translate(rand(-shake, shake), rand(-shake, shake));
    drawBg(state === 'pause' ? 0 : dt, spd, clock);

    for (const q of parts) {
      g.globalAlpha = Math.max(0, q.life / q.max);
      g.fillStyle = q.col; g.fillRect(q.x - q.size / 2, q.y - q.size / 2, q.size, q.size);
    }
    g.globalAlpha = 1;

    for (const o of objs) {
      const k = o.side ? 'b' : 'a';
      if (o === missedObj) {
        const blink = Math.sin(clock * 20) > 0;
        g.save(); g.strokeStyle = '#fff'; g.lineWidth = 3; g.globalAlpha = blink ? 1 : 0.3;
        g.beginPath(); g.arc(o.x, o.y, objR * 1.9, 0, Math.PI * 2); g.stroke(); g.restore();
      }
      if (o.type === 'gem') blit('gem_' + k, o.x, o.y, 0, 1 + Math.sin(clock * 6 + o.rot) * 0.06, o.optional ? 0.85 : 1);
      else if (o.type === 'gold') blit('gold', o.x, o.y, Math.sin(clock * 3 + o.rot) * 0.15, 1 + Math.sin(clock * 8) * 0.07);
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
        g.save(); g.globalCompositeOperation = 'lighter';
        g.fillStyle = `hsla(${(clock * 360 + p.side * 180) % 360},100%,60%,.35)`;
        g.beginPath(); g.arc(p.x, playerY, shipH * 0.75, 0, 7); g.fill(); g.restore();
      }
      blit('ship_' + (p.side ? 'b' : 'a'), p.x, playerY, p.tilt);
      if (shields[p.side]) {
        g.save(); g.strokeStyle = '#ffd54a'; g.lineWidth = 2.5; g.globalAlpha = 0.6 + Math.sin(clock * 6) * 0.25;
        g.shadowColor = '#ffd54a'; g.shadowBlur = 12;
        g.beginPath(); g.arc(p.x, playerY, shipH * 0.66, 0, 7); g.stroke(); g.restore();
      }
      if (powers.magnet > 0) {
        g.save(); g.strokeStyle = '#ff7ad9'; g.globalAlpha = 0.35; g.lineWidth = 1.5;
        const rr = (clock * 60) % 30;
        g.beginPath(); g.arc(p.x, playerY, shipH * 0.5 + rr, 0, 7); g.stroke(); g.restore();
      }
    });

    // 迷雾
    if (ev && ev.on && ev.kind === 'fog') {
      const fg = g.createLinearGradient(0, 0, 0, H * 0.62);
      fg.addColorStop(0, map.bg[0]); fg.addColorStop(0.7, map.bg[0] + 'ee'); fg.addColorStop(1, map.bg[0] + '00');
      g.fillStyle = fg; g.fillRect(0, 0, W, H * 0.62);
    }
    // 狂热：彩色叠加
    if (fever > 0) {
      g.save(); g.globalCompositeOperation = 'lighter';
      g.fillStyle = `hsla(${(clock * 200) % 360},90%,50%,.07)`; g.fillRect(0, 0, W, H); g.restore();
    }
    // 慢动作：四周暗角
    if (powers.slow > 0) {
      const vg = g.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.75);
      vg.addColorStop(0, 'rgba(60,180,255,0)'); vg.addColorStop(1, 'rgba(60,180,255,.22)');
      g.fillStyle = vg; g.fillRect(0, 0, W, H);
    }
    // 镜像反转时在底部提示
    if (ev && ev.on && ev.kind === 'mirror') {
      g.save(); g.fillStyle = 'rgba(255,255,255,.85)'; g.font = '700 15px -apple-system, "PingFang SC", sans-serif'; g.textAlign = 'center';
      g.fillText('点右边 → 控制左侧    点左边 → 控制右侧', W / 2, H * 0.93); g.restore();
    }
    // 飘字
    for (const f of floaters) {
      g.save(); g.globalAlpha = Math.min(1, f.life * 2); g.fillStyle = f.col;
      g.font = `800 ${f.size}px -apple-system, "PingFang SC", sans-serif`; g.textAlign = 'center';
      g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 6;
      g.fillText(f.text, f.x, f.y); g.restore();
    }
    g.restore();
  }

  function frame(now) {
    let dt = (now - lastT) / 1000; lastT = now;
    if (dt > 0.05) dt = 0.05;
    if (state !== 'pause') update(dt);
    render(dt);
    requestAnimationFrame(frame);
  }

  // ================= 输入 =================
  const mirrored = () => ev && ev.on && ev.kind === 'mirror';
  function input(side) { steer(mirrored() ? 1 - side : side); }
  function handlePoint(x) {
    Music.unlock();
    if (state === 'menu' && !menuMusicStarted) { menuMusicStarted = true; Music.play(SONGS[map.id], 0); }
    if (state === 'play' || state === 'ready') input(x < W / 2 ? 0 : 1);
  }
  let menuMusicStarted = false;
  let touchStartX = null;
  cvs.addEventListener('touchstart', e => {
    e.preventDefault();
    for (const t of e.changedTouches) handlePoint(t.clientX);
    if (state === 'menu' && e.changedTouches.length) touchStartX = e.changedTouches[0].clientX;
  }, { passive: false });
  cvs.addEventListener('touchend', e => {
    if (state === 'menu' && touchStartX !== null) {
      const dx = e.changedTouches[0].clientX - touchStartX;
      if (Math.abs(dx) > 50) changeMap(dx < 0 ? 1 : -1);
    }
    touchStartX = null;
  });
  cvs.addEventListener('mousedown', e => { if (!('ontouchstart' in window)) handlePoint(e.clientX); });
  const startMenuMusic = () => {
    Music.unlock();
    if (state === 'menu' && !menuMusicStarted) { menuMusicStarted = true; Music.play(SONGS[map.id], 0); }
  };
  document.addEventListener('touchstart', startMenuMusic, { passive: true });
  document.addEventListener('mousedown', startMenuMusic);
  window.addEventListener('keydown', e => {
    Music.unlock();
    const k = e.key.toLowerCase();
    if (['arrowleft', 'a', 'f', 'z'].includes(k)) { if (state === 'menu') changeMap(-1); else input(0); }
    else if (['arrowright', 'l', 'j', 'm', '/'].includes(k)) { if (state === 'menu') changeMap(1); else input(1); }
    else if (k === ' ' || k === 'enter') {
      if (state === 'menu' || state === 'over') tryStart();
      else if (state === 'pause') resume();
    } else if (k === 'escape' || k === 'p') { state === 'pause' ? resume() : pause(); }
    else if (k === 'tab' && state === 'menu') { e.preventDefault(); setMode(creative() ? 'classic' : 'creative'); }
  });

  const tap = (id, fn) => {
    const b = el(id);
    b.addEventListener('click', e => { e.stopPropagation(); Music.unlock(); Music.sfxUi(); fn(e); });
    b.addEventListener('touchstart', e => e.stopPropagation(), { passive: true });
  };

  // ================= 菜单 =================
  function changeMap(dir) {
    const i = (save.map + dir + MAPS.length) % MAPS.length;
    save.map = i; map = MAPS[i];
    if (isUnlocked(i)) store.set('map', i);
    buildSprites(); initDeco(); renderMenu(); Music.sfxUi();
    if (menuMusicStarted) Music.play(SONGS[map.id], 0);
  }
  // 菜单上的牧牧吉祥物：轻轻晃动、偶尔眨眼，点一下会叫
  const mascot = el('mascot'), mctx = mascot.getContext('2d');
  let woofT = 0;
  function drawMascot() {
    if (state === 'menu') {
      const s = mascot.width;
      mctx.setTransform(1, 0, 0, 1, 0, 0); mctx.clearRect(0, 0, s, s);
      mctx.translate(s / 2, s / 2 + Math.sin(clock * 3) * s * 0.03); mctx.rotate(Math.sin(clock * 1.6) * 0.08 + (woofT > 0 ? Math.sin(woofT * 40) * 0.06 : 0));
      drawPup(mctx, s * 0.55, map.a, (clock % 3.2) < 0.14);
      if (woofT > 0) woofT -= 1 / 60;
    }
    requestAnimationFrame(drawMascot);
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

  // ---------- 商店 ----------
  function renderShop() {
    el('shopCoins').textContent = '◆ ' + save.coins;
    const grid = el('skinGrid');
    grid.innerHTML = SKINS.map(s => {
      const own = save.skins.includes(s.id), on = save.skin === s.id;
      const label = on ? '使用中' : own ? '使用' : `◆ ${s.price}`;
      const cls = on ? 'on' : own ? 'own' : save.coins >= s.price ? 'buy' : 'poor';
      return `<button class="skin ${cls}" data-id="${s.id}"><canvas width="120" height="120"></canvas><b>${s.name}</b><span>${label}</span></button>`;
    }).join('');
    grid.querySelectorAll('.skin').forEach(btn => {
      const c = btn.querySelector('canvas'), x = c.getContext('2d');
      x.translate(60, 60);
      drawShip(x, btn.dataset.id, 44, 70, map.a);
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const s = SKINS.find(k => k.id === btn.dataset.id);
        if (save.skins.includes(s.id)) { save.skin = s.id; }
        else if (save.coins >= s.price) {
          save.coins -= s.price; save.skins.push(s.id); save.skin = s.id;
          store.set('coins', save.coins); store.set('skins', save.skins); Music.sfxMission();
        } else { Music.sfxUi(); el('shopTip').textContent = `还差 ◆ ${s.price - save.coins}，去创意版里赚晶币吧`; return; }
        store.set('skin', save.skin); buildSprites(); renderShop(); renderMenu();
      });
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
  });
  tap('prevMap', () => changeMap(-1));
  tap('nextMap', () => changeMap(1));
  tap('playBtn', tryStart);
  tap('retryBtn', startGame);
  tap('homeBtn', goMenu);
  tap('pauseBtn', pause);
  tap('resumeBtn', resume);
  tap('quitBtn', () => { Music.resume(); goMenu(); });
  tap('musicBtn', () => { save.music = !save.music; store.set('music', save.music); Music.setMusic(save.music); renderMenu(); });
  tap('sfxBtn', () => { save.sfx = !save.sfx; store.set('sfx', save.sfx); Music.setSfx(save.sfx); renderMenu(); });
  tap('helpBtn', () => show('help'));
  tap('helpClose', () => show('menu'));
  tap('shopBtn', () => { el('shopTip').textContent = ''; renderShop(); show('shop'); });
  tap('shopClose', () => { show('menu'); renderMenu(); });
  tap('missionBtn', () => { renderMissions(); show('missions'); });
  tap('missionClose', () => show('menu'));
  document.querySelectorAll('#modeSeg button').forEach(b => tap(b.id, () => setMode(b.dataset.m)));

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if (state === 'play' || state === 'ready') pause(); else Music.suspend(); }
    else if (state !== 'pause') Music.resume();
  });

  // ================= 启动 =================
  Music.setMusic(save.music); Music.setSfx(save.sfx);
  window.addEventListener('resize', resize);
  resize(); resetRun(); renderMenu();
  mascot.width = mascot.height = Math.round(96 * Math.min(window.devicePixelRatio || 1, 3));
  drawMascot();
  requestAnimationFrame(t => { lastT = t; frame(t); });

  // 调试 / 自动化测试用
  window.__duo = {
    get state() { return state; }, get score() { return score; }, get objs() { return objs; },
    get fever() { return fever; }, get death() { return { reason: deathReason, obj: crashAt || missedObj }; }, get powers() { return powers; }, get ev() { return ev; }, get run() { return run; },
    players, MAPS, steer, startGame, changeMap, setMode,
    setScore(v) { save.bestAll = v; renderMenu(); },
    forceEvent(kind) { ev = { kind, warn: 0.01, t: EVENTS[kind].dur, on: false }; banner(EVENTS[kind].name, EVENTS[kind].sub, 2.2); },
    forceFever() { feverMeter = 1; addFever(0.01); },
    addCoins(v) { save.coins += v; store.set('coins', save.coins); renderMenu(); },
  };
})();
