// Duo Dash — 双行疾驰
// 同时控制左右两艘飞梭：吃掉能量晶石 ◆，避开尖刺雷 ✸。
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

  // ================= 存档 =================
  const store = {
    get(k, d) { try { const v = localStorage.getItem('duodash.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('duodash.' + k, JSON.stringify(v)); } catch (e) {} },
  };
  const save = {
    best: store.get('best', {}),           // 每张地图最高分
    bestAll: store.get('bestAll', 0),      // 全局最高分（决定解锁）
    map: store.get('map', 0),
    plays: store.get('plays', 0),
    music: store.get('music', true),
    sfx: store.get('sfx', true),
  };
  const isUnlocked = i => save.bestAll >= MAPS[i].unlock;
  if (!isUnlocked(save.map)) save.map = 0;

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
  function makeSprite(size, draw) {
    const pad = 18, s = size + pad * 2;
    const c = document.createElement('canvas');
    c.width = Math.ceil(s * dpr); c.height = Math.ceil(s * dpr);
    const x = c.getContext('2d'); x.scale(dpr, dpr); x.translate(s / 2, s / 2);
    draw(x);
    return { c, s };
  }
  function shipPath(x, w, h) {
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
  function buildSprites() {
    sprites = {};
    ['a', 'b'].forEach(k => {
      const col = map[k];
      sprites['ship_' + k] = makeSprite(shipH, x => {
        x.shadowColor = col; x.shadowBlur = 16;
        shipPath(x, shipW, shipH); x.fillStyle = col; x.fill();
        x.shadowBlur = 0;
        // 机身高光与座舱
        shipPath(x, shipW * 0.62, shipH * 0.66); x.fillStyle = 'rgba(255,255,255,.22)'; x.fill();
        x.beginPath(); x.ellipse(0, -shipH * 0.08, shipW * 0.16, shipH * 0.17, 0, 0, Math.PI * 2);
        x.fillStyle = '#fff'; x.fill();
        x.beginPath(); x.ellipse(0, -shipH * 0.11, shipW * 0.08, shipH * 0.09, 0, 0, Math.PI * 2);
        x.fillStyle = 'rgba(20,15,50,.55)'; x.fill();
      });
      // 能量晶石：菱形
      sprites['gem_' + k] = makeSprite(objR * 2.4, x => {
        const r = objR * 1.15;
        x.shadowColor = col; x.shadowBlur = 14;
        x.beginPath(); x.moveTo(0, -r); x.lineTo(r * 0.8, 0); x.lineTo(0, r); x.lineTo(-r * 0.8, 0); x.closePath();
        x.fillStyle = col; x.fill(); x.shadowBlur = 0;
        x.beginPath(); x.moveTo(0, -r); x.lineTo(r * 0.8, 0); x.lineTo(0, 0); x.lineTo(-r * 0.8, 0); x.closePath();
        x.fillStyle = 'rgba(255,255,255,.35)'; x.fill();
        x.beginPath(); x.moveTo(0, -r * 0.42); x.lineTo(r * 0.32, 0); x.lineTo(0, r * 0.42); x.lineTo(-r * 0.32, 0); x.closePath();
        x.fillStyle = '#fff'; x.fill();
      });
      // 尖刺雷：八角星 + 深色核心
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
      // 落日：带条纹的大太阳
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
      // 极光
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
      // 远处的行星
      const px = W * 0.78, py = H * 0.16 + (scroll * 0.01) % (H * 1.5), pr = W * 0.12;
      const pg = g.createRadialGradient(px - pr * 0.4, py - pr * 0.4, pr * 0.1, px, py, pr);
      pg.addColorStop(0, '#6a4cff'); pg.addColorStop(1, '#1a0f45');
      g.fillStyle = pg; g.beginPath(); g.arc(px, py, pr, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(160,140,255,.4)'; g.lineWidth = 2;
      g.beginPath(); g.ellipse(px, py, pr * 1.7, pr * 0.35, -0.35, 0, Math.PI * 2); g.stroke();
    }

    // 横向网格线：营造速度感
    const gap = 64, off = scroll % gap;
    g.strokeStyle = map.grid; g.lineWidth = 1;
    g.beginPath();
    for (let y = off - gap; y < H; y += gap) { g.moveTo(0, y); g.lineTo(W, y); }
    g.stroke();

    // 粒子装饰
    for (const p of deco) {
      if (d === 'neon') {          // 霓虹雨丝
        p.y += (spd * 1.6 + 260) * p.z * dt;
        if (p.y > H + 30) { p.y = -30; p.x = rand(0, W); }
        g.strokeStyle = `rgba(180,160,255,${0.12 + p.z * 0.18})`; g.lineWidth = 1;
        g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x, p.y + 18 * p.z + spd * 0.03); g.stroke();
      } else if (d === 'ocean') {  // 上升气泡
        p.y -= (40 + 50 * p.z) * dt - spd * 0.25 * dt;
        p.x += Math.sin(t * 2 + p.p) * 0.3;
        if (p.y < -20) { p.y = H + 20; p.x = rand(0, W); }
        if (p.y > H + 20) { p.y = -20; }
        g.strokeStyle = `rgba(160,240,255,${0.15 + p.z * 0.25})`; g.lineWidth = 1.2;
        g.beginPath(); g.arc(p.x, p.y, 2 + p.z * 5, 0, Math.PI * 2); g.stroke();
      } else if (d === 'desert') { // 风沙
        p.y += spd * 0.7 * p.z * dt; p.x += (60 + 80 * p.z) * dt;
        if (p.x > W + 10) p.x = -10;
        if (p.y > H + 10) { p.y = -10; p.x = rand(0, W); }
        g.fillStyle = `rgba(255,210,150,${0.15 + p.z * 0.3})`;
        g.fillRect(p.x, p.y, 1.5 + p.z * 2.5, 1.5 + p.z);
      } else if (d === 'snow') {   // 雪花
        p.y += (spd * 0.8 + 40) * p.z * dt; p.x += Math.sin(t + p.p) * 0.4;
        if (p.y > H + 10) { p.y = -10; p.x = rand(0, W); }
        g.fillStyle = `rgba(255,255,255,${0.25 + p.z * 0.5})`;
        g.beginPath(); g.arc(p.x, p.y, 0.8 + p.z * 2.2, 0, Math.PI * 2); g.fill();
      } else if (d === 'space') {  // 超空间星线
        const v = (spd * 2.2 + 120) * p.z * p.z;
        p.y += v * dt;
        if (p.y > H + 40) { p.y = -40; p.x = rand(0, W); }
        g.strokeStyle = `rgba(200,210,255,${0.2 + p.z * 0.6})`; g.lineWidth = p.z * 1.6;
        g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x, p.y - v * 0.04); g.stroke();
      }
    }

    // 车道线
    g.lineWidth = 1.5; g.strokeStyle = map.line; g.globalAlpha = 0.45;
    g.beginPath();
    [1, 3].forEach(i => { g.moveTo(laneW * i, 0); g.lineTo(laneW * i, H); });
    g.stroke();
    g.globalAlpha = 1;
    // 中央分隔：较粗、带光晕
    g.save(); g.shadowColor = map.line; g.shadowBlur = 10; g.fillStyle = map.line;
    g.fillRect(W / 2 - 2, 0, 4, H); g.restore();
    // 两侧边线淡淡的
    g.globalAlpha = 0.25; g.fillStyle = map.line; g.fillRect(0, 0, 2, H); g.fillRect(W - 2, 0, 2, H); g.globalAlpha = 1;
  }

  // ================= 游戏状态 =================
  const laneX = (side, l) => (side * 2 + l + 0.5) * laneW;
  const players = [
    { side: 0, lane: 1, x: 0, tx: 0, tilt: 0 },
    { side: 1, lane: 0, x: 0, tx: 0, tilt: 0 },
  ];
  let state = 'menu';
  let objs = [], parts = [];
  let score = 0, speed = 0, spawnIn = [0, 0], lastType = [null, null];
  let deathTimer = 0, deathReason = '', shake = 0, missedObj = null, crashAt = null;
  let lastT = performance.now(), clock = 0;

  const el = id => document.getElementById(id);
  const layers = ['hud', 'menu', 'pause', 'over', 'ready', 'help'];
  function show(...ids) { layers.forEach(l => el(l).classList.toggle('show', ids.includes(l))); }

  function haptic(kind) {
    const H = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Haptics;
    if (!H) return;
    try { kind === 'heavy' ? H.impact({ style: 'HEAVY' }) : H.impact({ style: 'LIGHT' }); } catch (e) {}
  }

  function resetRun() {
    objs = []; parts = []; score = 0; missedObj = null; crashAt = null;
    players[0].lane = 1; players[1].lane = 0;
    players.forEach(p => { p.x = p.tx = laneX(p.side, p.lane); p.tilt = 0; });
    spawnIn = [H * 0.35, H * 0.6];
    lastType = [null, null];
    el('score').textContent = '0';
    Music.resetCombo();
  }

  function baseSpeed() { return H * (0.46 + Math.min(score, 130) * 0.0042) * map.speed; }

  function startGame() {
    Music.unlock();
    resetRun();
    save.plays++; store.set('plays', save.plays);
    if (save.plays <= 3) { state = 'ready'; show('hud', 'ready'); Music.play(SONGS[map.id], 1); }
    else { state = 'play'; show('hud'); Music.play(SONGS[map.id], 2); }
  }

  function steer(side) {
    if (state === 'ready') { state = 'play'; show('hud'); Music.setLevel(2); }
    if (state !== 'play') return;
    const p = players[side];
    p.lane = 1 - p.lane;
    p.tx = laneX(p.side, p.lane);
    Music.sfxSwitch();
  }

  function spawn(side) {
    // 同侧连续 3 个同类型时强制换一种，避免节奏单调
    let type = Math.random() < 0.5 ? 'gem' : 'mine';
    const lt = lastType[side];
    if (lt && lt.t === type && lt.n >= 2) type = type === 'gem' ? 'mine' : 'gem';
    lastType[side] = lt && lt.t === type ? { t: type, n: lt.n + 1 } : { t: type, n: 1 };
    const lane = Math.random() < 0.5 ? 0 : 1;
    objs.push({ side, lane, x: laneX(side, lane), y: -objR * 2, type, rot: rand(0, 6.28), dead: false });
  }

  function burst(x, y, col, n, power, size = 3) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2), v = rand(power * 0.3, power);
      parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(0.4, 0.9), max: 0.9, col, size: rand(size * 0.6, size * 1.4), grav: 0 });
    }
  }

  function die(reason, obj) {
    if (state !== 'play') return;
    state = 'dying'; deathTimer = 1.0; deathReason = reason; shake = 14;
    Music.sfxCrash(); Music.stop(0.6); haptic('heavy');
    const f = el('flash'); f.style.transition = 'none'; f.style.opacity = '0.55';
    requestAnimationFrame(() => { f.style.transition = 'opacity .45s'; f.style.opacity = '0'; });
    if (reason === 'miss') missedObj = obj;
    else { crashAt = obj; const p = players[obj.side]; burst(p.x, playerY, map[obj.side ? 'b' : 'a'], 46, 360, 4); burst(obj.x, obj.y, '#fff', 18, 240, 2.5); }
  }

  function gameOver() {
    state = 'over';
    const prevAll = save.bestAll;
    const prevMapBest = save.best[map.id] || 0;
    const isNew = score > prevMapBest;
    if (isNew) { save.best[map.id] = score; store.set('best', save.best); }
    if (score > save.bestAll) { save.bestAll = score; store.set('bestAll', save.bestAll); }
    el('overTitle').textContent = deathReason === 'miss' ? '漏掉了！' : '撞上了！';
    el('overWhy').textContent = deathReason === 'miss' ? '能量晶石必须吃到哦' : '小心尖刺雷';
    el('overScore').textContent = score;
    el('overBest').textContent = save.best[map.id] || 0;
    el('newBest').classList.toggle('show', isNew && score > 0);
    const newly = MAPS.filter(m => m.unlock > prevAll && m.unlock <= save.bestAll);
    el('unlockMsg').textContent = newly.length ? '🔓 解锁新地图：' + newly.map(m => m.name).join('、') : '';
    el('unlockMsg').classList.toggle('show', newly.length > 0);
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

  // ================= 主循环 =================
  function update(dt) {
    clock += dt;
    let spd = 0;
    if (state === 'play') {
      speed = baseSpeed(); spd = speed;
    } else if (state === 'dying') {
      spd = speed * Math.max(0, deathTimer - 0.6) * 0.5;
    } else if (state === 'menu' || state === 'ready') {
      spd = H * 0.4;
    }
    scroll += spd * dt;

    // 飞梭移动与倾斜
    players.forEach(p => {
      const k = 1 - Math.pow(0.0005, dt);  // 约 0.1 秒到位
      const prev = p.x;
      p.x += (p.tx - p.x) * k;
      const vx = (p.x - prev) / Math.max(dt, 1e-3);
      p.tilt += (Math.max(-0.45, Math.min(0.45, vx / 1600)) - p.tilt) * Math.min(1, dt * 18);
      // 尾焰
      if (state === 'play' || state === 'ready') {
        const col = map[p.side ? 'b' : 'a'];
        for (let i = 0; i < 2; i++)
          parts.push({ x: p.x + rand(-shipW * 0.15, shipW * 0.15) - Math.sin(p.tilt) * shipH * 0.4, y: playerY + shipH * 0.45,
            vx: rand(-15, 15), vy: spd * 0.55 + rand(40, 120), life: rand(0.25, 0.5), max: 0.5, col, size: rand(1.5, 3.5), grav: 0 });
      }
    });

    if (state === 'play') {
      for (let s = 0; s < 2; s++) {
        spawnIn[s] -= spd * dt;
        if (spawnIn[s] <= 0) {
          spawn(s);
          spawnIn[s] = H * rand(0.27, 0.46);
        }
      }
      for (const o of objs) {
        o.y += spd * dt; o.rot += dt * (o.type === 'mine' ? 1.6 : 0);
        if (o.dead) continue;
        const p = players[o.side];
        const hitX = Math.abs(o.x - p.x) < laneW * 0.42;
        const hitY = Math.abs(o.y - playerY) < objR + shipH * 0.38;
        if (hitX && hitY) {
          if (o.type === 'gem') {
            o.dead = true; score++;
            const sEl = el('score'); sEl.textContent = score; sEl.classList.remove('pop'); void sEl.offsetWidth; sEl.classList.add('pop');
            burst(o.x, o.y, map[o.side ? 'b' : 'a'], 14, 220, 3);
            Music.sfxCollect(o.side); haptic('light');
            if (score >= 25 && Music.level < 3) Music.setLevel(3);
          } else { die('crash', o); break; }
        } else if (o.type === 'gem' && o.y - objR > playerY + shipH * 0.5) {
          die('miss', o); break;
        }
      }
      objs = objs.filter(o => !o.dead && o.y < H + objR * 3);
    } else if (state === 'dying') {
      objs.forEach(o => { o.y += spd * dt; });
      deathTimer -= dt;
      if (deathTimer <= 0) gameOver();
    }

    // 粒子
    for (const q of parts) { q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 0.96; q.vy = q.vy * 0.985 + q.grav * dt; q.life -= dt; }
    parts = parts.filter(q => q.life > 0);
    if (parts.length > 600) parts.splice(0, parts.length - 600);
    shake *= Math.pow(0.02, dt);
  }

  function render(dt) {
    const spd = state === 'play' ? speed : state === 'dying' ? 0 : H * 0.4;
    g.save();
    if (shake > 0.3) g.translate(rand(-shake, shake), rand(-shake, shake));
    drawBg(state === 'pause' ? 0 : dt, spd, clock);

    // 粒子（方块像素风尾焰）
    for (const q of parts) {
      g.globalAlpha = Math.max(0, q.life / q.max);
      g.fillStyle = q.col; g.fillRect(q.x - q.size / 2, q.y - q.size / 2, q.size, q.size);
    }
    g.globalAlpha = 1;

    // 物体
    for (const o of objs) {
      const k = o.side ? 'b' : 'a';
      if (o === missedObj) {
        const blink = Math.sin(clock * 20) > 0;
        g.save(); g.strokeStyle = '#fff'; g.lineWidth = 3; g.globalAlpha = blink ? 1 : 0.3;
        g.beginPath(); g.arc(o.x, o.y, objR * 1.9, 0, Math.PI * 2); g.stroke(); g.restore();
      }
      blit((o.type === 'gem' ? 'gem_' : 'mine_') + k, o.x, o.y, o.type === 'mine' ? o.rot : 0, o.type === 'gem' ? 1 + Math.sin(clock * 6 + o.rot) * 0.06 : 1);
    }

    // 飞梭
    if (state !== 'menu') players.forEach(p => {
      if (crashAt && crashAt.side === p.side) return;   // 撞毁的飞梭不再绘制
      blit('ship_' + (p.side ? 'b' : 'a'), p.x, playerY, p.tilt);
    });
    g.restore();
  }

  function frame(now) {
    let dt = (now - lastT) / 1000; lastT = now;
    if (dt > 0.05) dt = 0.05;          // 防止切后台回来时跳帧
    if (state !== 'pause') update(dt);
    render(dt);
    requestAnimationFrame(frame);
  }

  // ================= 输入 =================
  function handlePoint(x) {
    Music.unlock();
    if (state === 'menu' && !menuMusicStarted) { menuMusicStarted = true; Music.play(SONGS[map.id], 0); }
    if (state === 'play' || state === 'ready') steer(x < W / 2 ? 0 : 1);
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
  // 菜单层上的点击也用于解锁音频
  document.addEventListener('touchstart', () => {
    Music.unlock();
    if (state === 'menu' && !menuMusicStarted) { menuMusicStarted = true; Music.play(SONGS[map.id], 0); }
  }, { passive: true });
  document.addEventListener('mousedown', () => {
    Music.unlock();
    if (state === 'menu' && !menuMusicStarted) { menuMusicStarted = true; Music.play(SONGS[map.id], 0); }
  });
  window.addEventListener('keydown', e => {
    Music.unlock();
    const k = e.key.toLowerCase();
    if (['arrowleft', 'a', 'f', 'z'].includes(k)) { if (state === 'menu') changeMap(-1); else steer(0); }
    else if (['arrowright', 'l', 'j', 'm', '/'].includes(k)) { if (state === 'menu') changeMap(1); else steer(1); }
    else if (k === ' ' || k === 'enter') {
      if (state === 'menu' || state === 'over') tryStart();
      else if (state === 'pause') resume();
    } else if (k === 'escape' || k === 'p') { state === 'pause' ? resume() : pause(); }
  });

  // 防止按钮点击穿透到画布
  const tap = (id, fn) => {
    const b = el(id);
    b.addEventListener('click', e => { e.stopPropagation(); Music.unlock(); Music.sfxUi(); fn(); });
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
  function renderMenu() {
    const i = save.map, m = MAPS[i], un = isUnlocked(i);
    el('mapEn').textContent = m.en;
    el('mapName').textContent = (un ? '' : '🔒 ') + m.name;
    el('mapInfo').textContent = un ? `本图最高分 ${save.best[m.id] || 0}` : `任意地图拿到 ${m.unlock} 分解锁`;
    el('mapCard').classList.toggle('locked', !un);
    el('playBtn').classList.toggle('disabled', !un);
    el('mapDots').innerHTML = MAPS.map((_, j) => `<i class="${j === i ? 'on' : ''}"></i>`).join('');
    el('menuBest').textContent = `总最高分 ${save.bestAll}`;
    el('musicBtn').classList.toggle('off', !save.music);
    el('sfxBtn').classList.toggle('off', !save.sfx);
  }
  function tryStart() {
    if (!isUnlocked(save.map)) { const c = el('mapCard'); c.style.animation = 'pop .25s'; setTimeout(() => c.style.animation = '', 260); return; }
    startGame();
  }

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
  tap('helpClose', () => { show('menu'); });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if (state === 'play' || state === 'ready') pause(); else Music.suspend(); }
    else if (state !== 'pause') Music.resume();
  });

  // ================= 启动 =================
  Music.setMusic(save.music); Music.setSfx(save.sfx);
  window.addEventListener('resize', resize);
  resize(); resetRun(); renderMenu();
  requestAnimationFrame(t => { lastT = t; frame(t); });

  // 调试 / 自动化测试用
  window.__duo = { get state() { return state; }, get score() { return score; }, get objs() { return objs; }, players, MAPS, steer, startGame, changeMap,
    setScore(v) { save.bestAll = v; renderMenu(); } };
})();
