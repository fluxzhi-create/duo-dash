// Duo Dash — 地图画风
//
// 五张地图五种画风：neon 霓虹科技 · sketch 手绘涂鸦 · anime 动漫晴空 · ink 水墨山水 · pixel 像素原野。
// 每种画风是一个对象，游戏只通过下面这些接口和它打交道：
//   build(v, m)          换地图 / 转屏时调用一次：把不动的背景、云朵、花瓣之类的小图预先画好
//   under(g, v, m, s)    每帧最先画、不跟着屏幕震动的底（会滚动的纸面 / 草地也在这里）
//   back(g, v, m, s)     每帧画、跟着震动的背景元素（车道线、云、鸟、花瓣……）
//   front(g, v, m, s)    可选：画在物体上面的效果（动漫的速度线）
//   finish(src, r, o)    把“基础造型”（没有发光的平涂图）加工成这种画风的精灵，返回 { c } 或多帧的 { c, v }
//   parts(g, list, s)    画粒子；ring(g, e, k, s) 画命中特效（k 从 0 走到 1）
//   text                 飘字的字体和描边；trail 尾迹的样子
// v = 视图尺寸 { W, H, dpr, laneW }，m = 地图定义，s = 本帧状态 { t, dt, spd, scroll, fever, rush, ox, oy }。
// 所有背景都是先画进离屏画布、每帧只贴图，动效元素都很少，手机上也不会掉帧。
'use strict';

const Styles = (() => {
  const TAU = Math.PI * 2;
  const rng = seed => { let s = (seed >>> 0) || 1; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; };
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  function canvas(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
    return c;
  }
  // 离屏画布。opaque = 不透明（大背景贴到屏幕上走最快的复制路径）
  function off(w, h, r, opaque) { const c = canvas(w * r, h * r), x = c.getContext('2d', opaque ? { alpha: false } : undefined); x.scale(r, r); return [c, x]; }
  const snap = (val, d) => Math.round(val * d) / d;   // 对齐到整设备像素：大图平移时不用插值，手机上快很多
  const rgbOf = c => { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const rgba = (c, a) => { const [r, g, b] = rgbOf(c); return `rgba(${r},${g},${b},${a})`; };
  // 在当前（带震动的）坐标系里贴一张旋转的小图，贴完回到基础变换
  function spin(g, img, x, y, w, h, rot, s, v) {
    const c = Math.cos(rot) * v.dpr, n = Math.sin(rot) * v.dpr;
    g.setTransform(c, n, -n, c, (x + s.ox) * v.dpr, (y + s.oy) * v.dpr);
    g.drawImage(img, -w / 2, -h / 2, w, h);
    g.setTransform(v.dpr, 0, 0, v.dpr, s.ox * v.dpr, s.oy * v.dpr);
  }

  // 平滑值噪声；period（格数）× cell 就是它首尾相接的周期，可以无缝平铺
  function noise(seed, cell, period = 64) {
    const R = rng(seed), P = period, T = new Float32Array(P * P);
    for (let i = 0; i < P * P; i++) T[i] = R() * 2 - 1;
    return (x, y) => {
      x /= cell; y /= cell;
      const xi = Math.floor(x), yi = Math.floor(y);
      let fx = x - xi, fy = y - yi;
      fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
      const x0 = ((xi % P) + P) % P, y0 = ((yi % P) + P) % P, x1 = (x0 + 1) % P, y1 = (y0 + 1) % P;
      const a = T[y0 * P + x0], b = T[y0 * P + x1], c = T[y1 * P + x0], d = T[y1 * P + x1];
      return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
    };
  }

  // ================= 小图加工用的像素运算（只在有内容的区域里算）=================
  const readImg = c => c.getContext('2d').getImageData(0, 0, c.width, c.height);
  function alphaOf(img) { const n = img.width * img.height, A = new Float32Array(n), d = img.data; for (let i = 0; i < n; i++) A[i] = d[i * 4 + 3] / 255; return A; }
  function bbox(A, w, h, pad) {
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (A[y * w + x] > 0.01) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return null;
    return { x0: Math.max(0, x0 - pad), y0: Math.max(0, y0 - pad), x1: Math.min(w - 1, x1 + pad), y1: Math.min(h - 1, y1 + pad) };
  }
  function discOff(rad) { const R = Math.ceil(rad), o = []; for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) if (dx * dx + dy * dy <= rad * rad + 0.25) o.push(dx, dy); return o; }
  function maxF(A, w, h, rad, b) {                      // 灰度膨胀：描边
    const O = new Float32Array(w * h), o = discOff(rad), n = o.length;
    for (let y = b.y0; y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++) {
      let m = 0;
      for (let k = 0; k < n; k += 2) {
        const xx = x + o[k], yy = y + o[k + 1];
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        const q = A[yy * w + xx]; if (q > m) { m = q; if (m > 0.999) break; }
      }
      O[y * w + x] = m;
    }
    return O;
  }
  function minF(A, w, h, rad, b) {                      // 灰度腐蚀（画布外当作透明）
    const O = new Float32Array(w * h), o = discOff(rad), n = o.length;
    for (let y = b.y0; y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++) {
      let m = A[y * w + x]; if (m <= 0) continue;
      for (let k = 0; k < n; k += 2) {
        const xx = x + o[k], yy = y + o[k + 1];
        const q = (xx < 0 || yy < 0 || xx >= w || yy >= h) ? 0 : A[yy * w + xx];
        if (q < m) { m = q; if (m <= 0) break; }
      }
      O[y * w + x] = m;
    }
    return O;
  }
  function blurF(A, w, h, rad, b) {                     // 两遍可分离方框模糊 ≈ 高斯
    const R = Math.max(1, Math.round(rad)), d = 2 * R + 1;
    let S = A;
    for (let it = 0; it < 2; it++) {
      const T = new Float32Array(w * h), O = new Float32Array(w * h);
      for (let y = b.y0; y <= b.y1; y++) {
        let acc = 0;
        for (let x = b.x0 - R; x <= b.x0 + R; x++) if (x >= 0 && x < w) acc += S[y * w + x];
        for (let x = b.x0; x <= b.x1; x++) {
          T[y * w + x] = acc / d;
          const xa = x + R + 1, xr = x - R;
          if (xa < w) acc += S[y * w + xa];
          if (xr >= 0) acc -= S[y * w + xr];
        }
      }
      for (let x = b.x0; x <= b.x1; x++) {
        let acc = 0;
        for (let y = b.y0 - R; y <= b.y0 + R; y++) if (y >= 0 && y < h) acc += T[y * w + x];
        for (let y = b.y0; y <= b.y1; y++) {
          O[y * w + x] = acc / d;
          const ya = y + R + 1, yr = y - R;
          if (ya < h) acc += T[ya * w + x];
          if (yr >= 0) acc -= T[yr * w + x];
        }
      }
      S = O;
    }
    return S;
  }
  function sample(A, w, h, x, y) {                      // 双线性取样
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    const at = (X, Y) => (X < 0 || Y < 0 || X >= w || Y >= h) ? 0 : A[Y * w + X];
    return (at(xi, yi) * (1 - fx) + at(xi + 1, yi) * fx) * (1 - fy) + (at(xi, yi + 1) * (1 - fx) + at(xi + 1, yi + 1) * fx) * fy;
  }
  function put(img) { const c = canvas(img.width, img.height); c.getContext('2d').putImageData(img, 0, 0); return c; }
  const lumOf = (r, g, b) => (0.3 * r + 0.59 * g + 0.11 * b) / 255;

  // ================= 粒子：每种颜色预先画一个小印章，每帧只贴图 =================
  function stamps(make) {
    const cache = new Map(); let rr = 2;
    return {
      reset(r) { cache.clear(); rr = r; },
      get(col) {
        let c = cache.get(col);
        if (!c) { if (cache.size > 80) cache.clear(); c = make(col, rr); cache.set(col, c); }
        return c;
      },
    };
  }
  function drawStamps(g, list, st, grow, alpha) {
    for (let i = 0; i < list.length; i++) {
      const q = list[i], k = q.life / q.max, sz = q.size * (1 + grow * (1 - k));
      g.globalAlpha = (k < 1 ? k : 1) * alpha;
      g.drawImage(st.get(q.col), q.x - sz / 2, q.y - sz / 2, sz, sz);
    }
    g.globalAlpha = 1;
  }

  // ================= 飘字 =================
  const measure = canvas(4, 4).getContext('2d');
  function textSprite(T, text, col, px, r) {
    if (T.map) col = T.map[col] || col;
    const font = T.font(px), sw = T.strokeW || 0;
    measure.font = font;
    const w = Math.ceil(measure.measureText(text).width) + sw * 2 + 10, h = Math.ceil(px * 1.45) + sw * 2 + 4;
    const paint = x => {
      x.font = font; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
      if (T.shadow) { x.fillStyle = T.shadow; x.fillText(text, w / 2, h / 2 + (T.shadowY || 2)); }
      if (sw) { x.strokeStyle = T.stroke; x.lineWidth = sw; x.strokeText(text, w / 2, h / 2); }
      x.fillStyle = col; x.fillText(text, w / 2, h / 2);
    };
    if (!T.pixel) { const [c, x] = off(w, h, r); paint(x); return { c, w, h, dy: px * 0.36 }; }
    // 像素字：先在低分辨率上写，再把半透明的边一刀切成实心像素，最后整数倍放大
    const P = T.pixel, lw = Math.ceil(w / P), lh = Math.ceil(h / P);
    const lo = canvas(lw, lh), lx = lo.getContext('2d');
    lx.scale(1 / P, 1 / P); paint(lx);
    const img = lx.getImageData(0, 0, lw, lh), d = img.data;
    for (let i = 3; i < d.length; i += 4) d[i] = d[i] > 110 ? 255 : 0;
    lx.putImageData(img, 0, 0);
    const c = canvas(w * r, h * r), x = c.getContext('2d');
    x.imageSmoothingEnabled = false; x.drawImage(lo, 0, 0, lw * P * r, lh * P * r);
    return { c, w, h, dy: px * 0.36 };
  }

  // =====================================================================
  // 1. 霓虹科技（原来的样子：发光的线、雨丝、滚动网格；车道线上多了跑动的光点）
  // =====================================================================
  const neon = {
    id: 'neon', glow: true, light: false, ink: '#ffffff', ringW: 3,
    text: { font: px => `800 ${px}px -apple-system, "PingFang SC", sans-serif`, shadow: 'rgba(0,0,0,.45)', shadowY: 2 },
    trail: { n: 2, life: [0.25, 0.5], size: [1.5, 3.5], white: false },
    build(v, m) {
      const { W, H, dpr } = v, R = rng(3);
      let [c, x] = off(W, H, dpr, true);
      const gr = x.createLinearGradient(0, 0, 0, H);
      gr.addColorStop(0, m.bg[0]); gr.addColorStop(1, m.bg[1]);
      x.fillStyle = gr; x.fillRect(0, 0, W, H);
      this.bg = c;
      // 中央分隔线和它的光晕（shadowBlur 很贵，只画这一次）
      const gw = 40; [c, x] = off(gw, H + 60, dpr);
      x.shadowColor = m.line; x.shadowBlur = 10; x.fillStyle = m.line; x.fillRect(gw / 2 - 2, 0, 4, H + 60);
      this.mid = { c, w: gw };
      // 车道线上跑动的光点
      [c, x] = off(20, 110, dpr);
      const pg = x.createLinearGradient(0, 4, 0, 100);
      pg.addColorStop(0, rgba(m.line, 0)); pg.addColorStop(0.85, rgba(m.line, 0.85)); pg.addColorStop(1, '#ffffff');
      x.shadowColor = m.line; x.shadowBlur = 8; x.fillStyle = pg; x.fillRect(8.5, 4, 3, 98);
      this.pulse = c;
      this.pulses = [0, 1, 2, 3].map(i => ({ lane: i % 2, y: i * H * 0.42 + R() * 60 }));
      // 雨丝：按远近分 3 组，每组一种颜色，一次画完
      this.rain = [[], [], []];
      for (let i = 0; i < 45; i++) { const z = 0.3 + R() * 0.7, b = Math.min(2, Math.floor((z - 0.3) / 0.7 * 3)); this.rain[b].push({ x: R() * W, y: R() * H, z }); }
      this.rainCol = [0, 1, 2].map(b => `rgba(180,160,255,${(0.12 + (0.3 + (b + 0.5) * 0.7 / 3) * 0.18).toFixed(3)})`);
      this.fogCol = m.bg[0];
    },
    under(g, v) { g.drawImage(this.bg, 0, 0, v.W, v.H); },
    back(g, v, m, s) {
      const { W, H, laneW } = v, spd = s.spd, dt = s.dt;
      const gap = 64, o = s.scroll % gap;
      g.strokeStyle = m.grid; g.lineWidth = 1; g.beginPath();
      for (let y = o - gap; y < H; y += gap) { g.moveTo(0, y); g.lineTo(W, y); }
      g.stroke();
      for (let b = 0; b < 3; b++) {
        const list = this.rain[b];
        g.beginPath();
        for (const p of list) {
          p.y += (spd * 1.6 + 260) * p.z * dt;
          if (p.y > H + 30) { p.y = -30; p.x = Math.random() * W; }
          g.moveTo(p.x, p.y); g.lineTo(p.x, p.y + 18 * p.z + spd * 0.03);
        }
        g.strokeStyle = this.rainCol[b]; g.lineWidth = 1; g.stroke();
      }
      g.lineWidth = 1.5; g.strokeStyle = m.line; g.globalAlpha = 0.45;
      g.beginPath(); g.moveTo(laneW, 0); g.lineTo(laneW, H); g.moveTo(laneW * 3, 0); g.lineTo(laneW * 3, H); g.stroke();
      g.globalAlpha = 0.25; g.fillStyle = m.line; g.fillRect(0, 0, 2, H); g.fillRect(W - 2, 0, 2, H); g.globalAlpha = 1;
      for (const p of this.pulses) {
        p.y += (spd * 1.5 + 120) * dt;
        if (p.y > H + 120) p.y -= H + 240;
        g.drawImage(this.pulse, snap((p.lane ? laneW * 3 : laneW) - 10, v.dpr), snap(p.y - 100, v.dpr), 20, 110);
      }
      g.drawImage(this.mid.c, snap(W / 2 - this.mid.w / 2, v.dpr), -30, this.mid.w, H + 60);
    },
    parts(g, list) {
      let lc = null;
      for (let i = 0; i < list.length; i++) {
        const q = list[i];
        g.globalAlpha = q.life / q.max;
        if (q.col !== lc) { g.fillStyle = q.col; lc = q.col; }
        g.fillRect(q.x - q.size / 2, q.y - q.size / 2, q.size, q.size);
      }
      g.globalAlpha = 1;
    },
    ring(g, e, k) {
      g.globalAlpha = 1 - k; g.strokeStyle = e.col; g.lineWidth = 3 * (1 - k) + 1;
      g.beginPath(); g.arc(e.x, e.y, (e.big ? 14 : 10) + (e.big ? 46 : 32) * k, 0, TAU); g.stroke();
      g.globalAlpha = 1;
    },
  };

  // =====================================================================
  // 2. 手绘涂鸦本：米白横格纸 + 铅笔线 + 彩铅排线；所有轮廓每秒抖 8 次（“线条沸腾”的手绘动画）
  // =====================================================================
  const GRAPHITE = '#34302a', PAPER = '#fbf7ec';
  function pencil(x, pts, col, w, R, jit = 1.1, passes = 2) {
    x.strokeStyle = col; x.lineWidth = w; x.lineCap = 'round'; x.lineJoin = 'round';
    for (let p = 0; p < passes; p++) {
      x.globalAlpha = p ? 0.45 : 1;
      x.beginPath();
      pts.forEach(([px, py], i) => { const jx = (R() - 0.5) * jit, jy = (R() - 0.5) * jit; i ? x.lineTo(px + jx, py + jy) : x.moveTo(px + jx, py + jy); });
      x.stroke();
    }
    x.globalAlpha = 1;
  }
  const arcPts = (cx, cy, rx, ry, a0, a1, n) => { const o = []; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; o.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]); } return o; };
  // 纸上的小涂鸦（都很淡，不抢物体的眼）
  const DOODLES = [
    (x, cx, cy, R, s) => { const o = []; for (let i = 0; i <= 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? s * 0.42 : s; o.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]); } pencil(x, o, '#e2a422', 1.7, R); },
    (x, cx, cy, R, s) => { const o = []; for (let i = 0; i < 44; i++) { const a = i * 0.42, rr = s * i / 44; o.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]); } pencil(x, o, GRAPHITE, 1.2, R, 0.6, 1); },
    (x, cx, cy, R, s) => { pencil(x, [...arcPts(cx - s * 0.5, cy, s * 0.36, s * 0.34, Math.PI * 0.5, Math.PI * 1.55, 7), ...arcPts(cx - s * 0.02, cy - s * 0.22, s * 0.46, s * 0.44, Math.PI * 1.1, Math.PI * 1.95, 8), ...arcPts(cx + s * 0.52, cy + s * 0.02, s * 0.32, s * 0.32, Math.PI * 1.35, Math.PI * 2.5, 7), [cx - s * 0.5, cy + s * 0.34]], '#5b95d6', 1.5, R); },
    (x, cx, cy, R, s) => { const o = []; for (let i = 0; i <= 24; i++) { const t = i / 24 * TAU; o.push([cx + s * 0.06 * 16 * Math.pow(Math.sin(t), 3), cy - s * 0.055 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))]); } pencil(x, o, '#ec6f86', 1.6, R); },
    (x, cx, cy, R, s) => { pencil(x, [[cx + s * 0.3, cy - s], [cx - s * 0.35, cy + s * 0.05], [cx + s * 0.15, cy + s * 0.05], [cx - s * 0.3, cy + s]], '#e2a422', 1.7, R); },
    (x, cx, cy, R, s) => { pencil(x, arcPts(cx, cy, s * 0.8, s * 0.8, 0, TAU, 20), GRAPHITE, 1.3, R); pencil(x, arcPts(cx, cy + s * 0.1, s * 0.45, s * 0.38, 0.4, Math.PI - 0.4, 8), GRAPHITE, 1.3, R, 0.5, 1); x.fillStyle = GRAPHITE; x.fillRect(cx - s * 0.32, cy - s * 0.28, 2, 2.4); x.fillRect(cx + s * 0.26, cy - s * 0.28, 2, 2.4); },
    (x, cx, cy, R, s) => { for (let i = 0; i < 5; i++) { const a = i * TAU / 5; pencil(x, arcPts(cx + Math.cos(a) * s * 0.42, cy + Math.sin(a) * s * 0.42, s * 0.3, s * 0.3, 0, TAU, 10), '#ec6f86', 1.3, R, 0.7, 1); } pencil(x, arcPts(cx, cy, s * 0.16, s * 0.16, 0, TAU, 8), '#e2a422', 1.6, R, 0.5, 1); },
    (x, cx, cy, R, s) => { pencil(x, [[cx - s * 0.2, cy + s * 0.55], [cx - s * 0.2, cy - s * 0.7], [cx + s * 0.45, cy - s * 0.45]], GRAPHITE, 1.4, R); pencil(x, arcPts(cx - s * 0.38, cy + s * 0.55, s * 0.2, s * 0.15, 0, TAU, 10), GRAPHITE, 2.2, R, 0.4, 1); },
    (x, cx, cy, R, s) => { const o = []; for (let i = 0; i <= 16; i++) o.push([cx - s + i * s / 8, cy + Math.sin(i * 1.3) * s * 0.25]); pencil(x, o, '#5b95d6', 1.4, R); },
  ];
  function planeDoodle(x, R) {
    pencil(x, [[4, 16], [40, 4], [16, 26], [14, 18], [4, 16]], GRAPHITE, 1.4, R, 1.2, 2);
    pencil(x, [[14, 18], [40, 4]], GRAPHITE, 1.1, R, 0.8, 1);
    pencil(x, [[2, 24], [-8, 27]], 'rgba(52,48,42,.5)', 1, R, 1, 1);
  }
  function sketchFinish(src, r, o) {
    const w = src.width, h = src.height, img = readImg(src), d = img.data, A = alphaOf(img);
    const b = bbox(A, w, h, Math.ceil(4 * r)); if (!b) return { c: src };
    const grain = noise(5, 1.5 * r), sp = 3.6 * r, F = new Float32Array(w * h * 3);
    // 1) 彩铅排线填色：浅浅的底色 + 斜向排线；白色部分留白，深色部分用铅笔黑
    for (let y = b.y0; y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++) {
      const i = y * w + x; if (A[i] <= 0.004) continue;
      const R = d[i * 4], G = d[i * 4 + 1], B = d[i * 4 + 2], l = lumOf(R, G, B);
      let r1, g1, b1;
      if (l > 0.86) { r1 = 255; g1 = 253; b1 = 246; }
      else if (l < 0.2) { r1 = 54; g1 = 50; b1 = 44; }
      else {
        const hatch = clamp(0.5 + 1.1 * Math.cos(TAU * (x + y) / sp), 0, 1) * (0.7 + 0.3 * grain(x, y));
        const k = 0.36 + 0.64 * hatch;
        r1 = 255 + (R * 0.93 - 255) * k; g1 = 253 + (G * 0.93 - 253) * k; b1 = 246 + (B * 0.93 - 246) * k;
      }
      F[i * 3] = r1; F[i * 3 + 1] = g1; F[i * 3 + 2] = b1;
    }
    // 2) 抖动的铅笔轮廓：三帧各用不同的噪声扭一下外形再描边（o.variants = 1 时只做一帧，用在小预览上）
    const v = [0, 1, 2].slice(0, (o && o.variants) || 3).map(k => {
      const nx = noise(17 + k * 13, 6 * r), ny = noise(31 + k * 13, 6 * r), nx2 = noise(57 + k * 13, 9 * r), ny2 = noise(71 + k * 13, 9 * r);
      const amp = 1.15 * r, D = new Float32Array(w * h), D2 = new Float32Array(w * h);
      for (let y = b.y0; y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++) {
        D[y * w + x] = sample(A, w, h, x + nx(x, y) * amp, y + ny(x, y) * amp);
        D2[y * w + x] = sample(A, w, h, x + nx2(x, y) * amp * 1.7 + 0.7 * r, y + ny2(x, y) * amp * 1.7 - 0.6 * r);
      }
      const lw = 0.85 * r, M1 = maxF(D, w, h, lw, b), N1 = minF(D, w, h, lw, b), M2 = maxF(D2, w, h, lw * 0.75, b), N2 = minF(D2, w, h, lw * 0.75, b);
      const tex = noise(91 + k, 1.3 * r), out = new ImageData(w, h), o = out.data;
      for (let y = b.y0; y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++) {
        const i = y * w + x, a = A[i];
        const ln = clamp(Math.max((M1[i] - N1[i]) * (0.82 + 0.25 * tex(x, y)), (M2[i] - N2[i]) * 0.36), 0, 1);
        const oa = ln + a * (1 - ln);
        if (oa <= 0.004) continue;
        o[i * 4] = (54 * ln + F[i * 3] * a * (1 - ln)) / oa;
        o[i * 4 + 1] = (50 * ln + F[i * 3 + 1] * a * (1 - ln)) / oa;
        o[i * 4 + 2] = (44 * ln + F[i * 3 + 2] * a * (1 - ln)) / oa;
        o[i * 4 + 3] = oa * 255;
      }
      return put(out);
    });
    return v.length > 1 ? { c: v[0], v } : { c: v[0] };
  }
  // 亮底画风上的飘字：白字换成深色，太浅的道具颜色换成同色系的深色
  const DARKEN = { '#fff': '#2b2722', '#ffffff': '#2b2722', '#ffd54a': '#b07d12', '#7ad7ff': '#1f86bd', '#9dff6a': '#3d8f12', '#ff7ad9': '#c8308f' };
  const sketch = {
    id: 'sketch', glow: false, light: true, ink: GRAPHITE, fps: 8, fogCol: PAPER,
    mine: { spike: '#3b3731', core: '#fffdf6' },
    text: { font: px => `700 ${px}px "Chalkboard SE", "Marker Felt", "Comic Sans MS", "HanziPen SC", "Kaiti SC", "PingFang SC", sans-serif`, stroke: '#fffdf6', strokeW: 5, map: DARKEN },
    trail: { n: 1, life: [0.3, 0.55], size: [2.6, 4.6], white: false },
    build(v, m) {
      const { W, H, dpr } = v, R = rng(11), RG = rng(12);
      // 整张纸跟着速度滚动，而且是一张不透明的图（每帧只贴这一层）：纸纹、左右微暗、横格线、页边红线、小涂鸦、铅笔车道线、中间双线（上下首尾相接）
      const T = this.T = 32 * Math.ceil(H / 32);
      let [c, x] = off(W, T, dpr, true);
      x.fillStyle = PAPER; x.fillRect(0, 0, W, T);
      x.fillStyle = 'rgba(130,105,70,.08)';
      for (let i = 0, n = Math.round(W * T / 170); i < n; i++) x.fillRect(RG() * W, RG() * (T - 2), 0.7 + RG() * 0.8, 0.7 + RG() * 0.8);
      const vg = x.createLinearGradient(0, 0, W, 0);                            // 暗角只做左右两边：上下滚动看不出接缝
      vg.addColorStop(0, 'rgba(140,110,60,.14)'); vg.addColorStop(0.2, 'rgba(140,110,60,0)'); vg.addColorStop(0.8, 'rgba(140,110,60,0)'); vg.addColorStop(1, 'rgba(140,110,60,.14)');
      x.fillStyle = vg; x.fillRect(0, 0, W, T);
      x.strokeStyle = 'rgba(105,155,215,.4)'; x.lineWidth = 1; x.beginPath();
      for (let y = 16; y < T; y += 32) { x.moveTo(0, y + 0.5); x.lineTo(W, y + 0.5); }
      x.stroke();
      x.strokeStyle = 'rgba(228,105,118,.5)'; x.lineWidth = 1.2; x.beginPath(); x.moveTo(13.5, 0); x.lineTo(13.5, T); x.stroke();
      for (let i = 0; i < 11; i++) {
        let px = 22 + R() * (W - 44); if (Math.abs(px - W / 2) < 24) px += px < W / 2 ? -28 : 28;
        const py = R() * T, s = 8 + R() * 7, k = Math.floor(R() * DOODLES.length), seed = (R() * 1e6) | 0;
        x.globalAlpha = 0.55;
        for (const dy of [0, -T, T]) { DOODLES[k](x, px, py + dy, rng(seed), s); x.globalAlpha = 0.55; }
      }
      x.globalAlpha = 1;
      [v.laneW, v.laneW * 3].forEach(lx => {
        let y = R() * 8;
        while (y < T - 6) { const len = Math.min(12 + R() * 9, T - 2 - y); pencil(x, [[lx + (R() - 0.5) * 1.6, y], [lx + (R() - 0.5) * 1.6, y + len]], 'rgba(60,55,48,.55)', 1.4, R, 0.6, 1); y += len + 10 + R() * 5; }
      });
      for (const side of [-1, 1]) {
        const pts = [], ph = R() * TAU, ph2 = R() * TAU;
        for (let y = 0; y <= T; y += 8) pts.push([W / 2 + side * 2.4 + Math.sin(TAU * y / T * 3 + ph) * 0.9 + Math.sin(TAU * y / T * 8 + ph2) * 0.45, y]);
        pencil(x, pts, 'rgba(52,48,42,.8)', 1.5, R, 0.4, 1);
      }
      this.tile = c;
      this.plane = [0, 1, 2].map(k => { const [pc, px] = off(48, 34, dpr); px.translate(4, 2); planeDoodle(px, rng(100 + k)); return pc; });
      this.fly = { on: false, next: 3 + R() * 4 };
      this.dots.reset(dpr);
      this.fogCol = PAPER;
    },
    under(g, v, m, s) {
      const T = this.T, y0 = snap(s.scroll % T, v.dpr);
      g.drawImage(this.tile, 0, y0 - T, v.W, T); g.drawImage(this.tile, 0, y0, v.W, T);
    },
    back(g, v, m, s) {                                     // 偶尔飞过一只铅笔画的纸飞机
      const f = this.fly, { W, H } = v;
      if (!f.on) {
        f.next -= s.dt;
        if (f.next <= 0) { f.on = true; f.dir = Math.random() < 0.5 ? 1 : -1; f.x = f.dir > 0 ? -50 : W + 50; f.y = H * (0.1 + Math.random() * 0.32); }
        return;
      }
      f.x += f.dir * 80 * s.dt; f.y += (14 + s.spd * 0.05) * s.dt;
      g.save(); g.translate(f.x, f.y); if (f.dir < 0) g.scale(-1, 1);
      g.globalAlpha = 0.7; g.drawImage(this.plane[Math.floor(s.t * 8) % 3], -24, -17, 48, 34); g.restore();
      if (f.x < -70 || f.x > W + 70) { f.on = false; f.next = 9 + Math.random() * 9; }
    },
    finish: sketchFinish,
    dots: stamps((col, r) => {
      const [c, x] = off(16, 16, r), R = rng(col.length * 31 + 7);
      x.fillStyle = col; x.beginPath(); x.arc(8, 8, 6.4, 0, TAU); x.fill();
      x.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 16; i++) x.fillRect(2 + R() * 12, 2 + R() * 12, 1.2, 1.2);
      return c;
    }),
    parts(g, list) { drawStamps(g, list, this.dots, 0.3, 0.95); },
    ring(g, e, k) {                                        // 铅笔画的“放射线”
      const n = e.big ? 10 : 7, r0 = 9 + (e.big ? 30 : 20) * k, len = 8 * (1 - k) + 3;
      g.globalAlpha = 1 - k; g.lineCap = 'round'; g.lineWidth = 2.2;
      g.strokeStyle = e.col; g.beginPath();
      for (let i = 0; i < n; i++) { const a = e.a0 + i * TAU / n; g.moveTo(e.x + Math.cos(a) * r0, e.y + Math.sin(a) * r0); g.lineTo(e.x + Math.cos(a) * (r0 + len), e.y + Math.sin(a) * (r0 + len)); }
      g.stroke();
      g.strokeStyle = GRAPHITE; g.lineWidth = 1.2; g.beginPath();
      for (let i = 0; i < n; i++) { const a = e.a0 + (i + 0.5) * TAU / n; g.moveTo(e.x + Math.cos(a) * (r0 + 2), e.y + Math.sin(a) * (r0 + 2)); g.lineTo(e.x + Math.cos(a) * (r0 + len * 0.6 + 2), e.y + Math.sin(a) * (r0 + len * 0.6 + 2)); }
      g.stroke(); g.globalAlpha = 1;
    },
  };

  // =====================================================================
  // 3. 动漫晴空：蓝天大白云、太阳光晕、樱花瓣；物体是赛璐璐上色（硬边暗部 + 深蓝粗描边）
  //    尾迹是白色的拉烟；狂热和冲刺时出现动漫速度线
  // =====================================================================
  const NAVY = '#1d2550';
  function animeFinish(src, r, o) {
    const w = src.width, h = src.height, img = readImg(src), d = img.data, A = alphaOf(img);
    const b = bbox(A, w, h, Math.ceil(4 * r)); if (!b) return { c: src };
    const O = maxF(A, w, h, 1.75 * r, b), s = 2.7 * r, hl = 1.6 * r, [nr, ng, nb] = rgbOf(NAVY);
    const out = new ImageData(w, h), q = out.data;
    for (let y = b.y0; y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++) {
      const i = y * w + x, a = A[i], la = O[i];
      if (la <= 0.004) continue;
      let R = d[i * 4], G = d[i * 4 + 1], B = d[i * 4 + 2];
      if (a > 0.004) {
        const shade = clamp((a * (1 - sample(A, w, h, x + s, y + s)) - 0.3) * 4, 0, 1);       // 右下边缘一圈硬边暗部
        const lite = clamp((a * (1 - sample(A, w, h, x - hl, y - hl)) - 0.35) * 4, 0, 1) * (1 - shade);
        R += (R * 0.66 - R) * shade; G += (G * 0.7 - G) * shade; B += (B * 0.88 + 18 - B) * shade;   // 偏冷的阴影
        R += (255 - R) * 0.4 * lite; G += (255 - G) * 0.4 * lite; B += (255 - B) * 0.4 * lite;
      }
      const oa = a + la * (1 - a);
      q[i * 4] = (R * a + nr * la * (1 - a)) / oa; q[i * 4 + 1] = (G * a + ng * la * (1 - a)) / oa; q[i * 4 + 2] = (B * a + nb * la * (1 - a)) / oa;
      q[i * 4 + 3] = oa * 255;
    }
    const c = put(out);
    if ((o.kind === 'gem' || o.kind === 'gold') && o.R) {   // 晶石左上角一颗闪光
      const x = c.getContext('2d'); x.setTransform(r, 0, 0, r, c.width / 2, c.height / 2);
      sparkle(x, -o.R * 0.34, -o.R * 0.52, o.R * 0.42, '#ffffff');
    }
    return { c };
  }
  function sparkle(x, cx, cy, s, col) {
    x.fillStyle = col; x.beginPath();
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 - Math.PI / 2, rr = i % 2 ? s * 0.18 : s; x.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
    x.closePath(); x.fill();
  }
  function cumulus(w, seed, r) {
    const h = w * 0.62, [c, x] = off(w, h, r), R = rng(seed), n = 5 + Math.floor(R() * 3), bumps = [];
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, br = w * (0.11 + 0.11 * Math.sin(Math.PI * t) + R() * 0.04);
      bumps.push([w * (0.14 + 0.72 * t) + (R() - 0.5) * w * 0.04, h * 0.6 - br * (0.45 + R() * 0.35), br]);
    }
    const shape = (dx, dy, k) => {
      x.beginPath();
      bumps.forEach(([bx, by, br]) => { x.moveTo(bx + dx + br * k, by + dy); x.arc(bx + dx, by + dy, br * k, 0, TAU); });
      x.moveTo(w * 0.5 + dx + w * 0.4 * k, h * 0.68 + dy); x.ellipse(w * 0.5 + dx, h * 0.68 + dy, w * 0.4 * k, h * 0.15 * k, 0, 0, TAU);
    };
    x.fillStyle = '#c6dbf3'; shape(0, 0, 1); x.fill();                       // 底色是阴影
    x.save(); shape(0, 0, 1); x.clip();
    x.fillStyle = '#ffffff'; shape(-w * 0.025, -h * 0.1, 1); x.fill();        // 亮面往左上挪：右下留下一道硬边阴影
    x.restore();
    return { c, w, h };
  }
  function petal(r) {
    const [c, x] = off(14, 14, r);
    const gr = x.createLinearGradient(0, 2, 0, 12); gr.addColorStop(0, '#ffe3ea'); gr.addColorStop(1, '#ff9db4');
    x.fillStyle = gr; x.beginPath(); x.moveTo(7, 12.5);
    x.bezierCurveTo(1, 9, 1.5, 3, 5, 1.6); x.lineTo(7, 3.4); x.lineTo(9, 1.6); x.bezierCurveTo(12.5, 3, 13, 9, 7, 12.5); x.fill();
    return c;
  }
  const anime = {
    id: 'anime', glow: false, light: false, ink: '#ffffff', fogCol: '#ffffff', sky: true,
    mine: { spike: '#2a3366', core: '#ffffff' },
    text: { font: px => `900 ${px}px "Arial Rounded MT Bold", -apple-system, "PingFang SC", sans-serif`, stroke: NAVY, strokeW: 5, shadow: NAVY, shadowY: 3 },
    trail: { n: 1, life: [0.35, 0.7], size: [5, 8], white: true },
    build(v, m) {
      const { W, H, dpr } = v, R = rng(5);
      let [c, x] = off(W, H, dpr, true);
      const gr = x.createLinearGradient(0, 0, 0, H);
      gr.addColorStop(0, '#2a72d4'); gr.addColorStop(0.55, '#56aaf0'); gr.addColorStop(1, '#bfe6ff');
      x.fillStyle = gr; x.fillRect(0, 0, W, H);
      const sx = W * 0.86, sy = H * 0.06;                                         // 太阳光晕 + 镜头光斑
      const rg = x.createRadialGradient(sx, sy, 0, sx, sy, W * 0.8);
      rg.addColorStop(0, 'rgba(255,255,240,.95)'); rg.addColorStop(0.07, 'rgba(255,250,222,.8)'); rg.addColorStop(0.3, 'rgba(255,246,215,.22)'); rg.addColorStop(1, 'rgba(255,246,215,0)');
      x.fillStyle = rg; x.fillRect(0, 0, W, H);
      [[0.3, 0.035, '255,240,200', 0.2], [0.5, 0.07, '205,232,255', 0.13], [0.66, 0.024, '255,214,240', 0.24], [0.86, 0.11, '214,240,255', 0.08]].forEach(([k, rr, col, a]) => {
        const fx = sx + (W * 0.12 - sx) * k, fy = sy + (H * 0.5 - sy) * k, s = W * rr;
        x.fillStyle = `rgba(${col},${a})`; x.beginPath();
        for (let i = 0; i < 6; i++) { const ang = i * Math.PI / 3 + 0.3; x.lineTo(fx + Math.cos(ang) * s, fy + Math.sin(ang) * s); }
        x.closePath(); x.fill();
      });
      this.sky = c;
      const cl = [0, 1, 2, 3, 4].map(i => cumulus(W * 0.62, 40 + i * 17, dpr));
      const baked = (sp, k, a) => {                                              // 按最终大小和透明度先画好：每帧原样贴上去，不用缩放
        const w = Math.round(sp.w * k), h = Math.round(sp.h * k), [bc, bx] = off(w, h, dpr);
        bx.globalAlpha = a; bx.drawImage(sp.c, 0, 0, w, h); return { c: bc, w, h };
      };
      this.far = [0, 1, 2, 3, 4].map(i => ({ im: baked(cl[i], 0.38 + R() * 0.22, 0.55), x: R() * W - W * 0.2, y: R() * H }));
      this.near = [0, 1, 2].map(i => ({ im: baked(cl[(i * 2 + 1) % 5], 0.85 + R() * 0.3, 0.92), side: i % 2, y: -H * 0.2 + i * H * 0.45 }));
      this.near.forEach(n => { n.x = n.side ? W * (0.62 + R() * 0.25) : -W * (0.3 + R() * 0.2); });
      this.petalImg = petal(dpr);
      this.petals = Array.from({ length: 12 }, () => ({ x: R() * W, y: R() * H, rot: R() * TAU, vr: (R() - 0.5) * 3, ph: R() * TAU, s: 8 + R() * 6 }));
      [c, x] = off(4, 160, dpr);                                                  // 速度线
      const lg = x.createLinearGradient(0, 0, 0, 160); lg.addColorStop(0, 'rgba(255,255,255,0)'); lg.addColorStop(0.5, 'rgba(255,255,255,.9)'); lg.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = lg; x.fillRect(1, 0, 2, 160);
      this.streak = c;
      this.lines = Array.from({ length: 16 }, () => ({ x: R() * W, y: R() * H, len: 90 + R() * 140, w: 1 + R() * 1.6 }));
      this.speedA = 0;
      [c, x] = off(28, H + 20, dpr);                                             // 中线的柔光（整条画好，不用拉伸）
      const mg = x.createLinearGradient(0, 0, 28, 0); mg.addColorStop(0, 'rgba(255,255,255,0)'); mg.addColorStop(0.5, 'rgba(255,255,255,.55)'); mg.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = mg; x.fillRect(0, 0, 28, H + 20);
      this.mid = c;
      [c, x] = off(64, 64, dpr); sparkle(x, 32, 32, 30, '#ffffff'); x.globalAlpha = 0.9; sparkle(x, 32, 32, 14, '#fff7c2'); this.spark = c;
      this.puffs.reset(dpr);
      this.fogCol = '#ffffff';
    },
    under(g, v, m, s) {
      const { W, H } = v;
      g.drawImage(this.sky, 0, 0, W, H);
      for (const c of this.far) {
        const im = c.im;
        c.y += (s.spd * 0.08 + 10) * s.dt;
        if (c.y > H) { c.y = -im.h - Math.random() * H * 0.3; c.x = Math.random() * W - im.w * 0.3; }
        g.drawImage(im.c, snap(c.x, v.dpr), snap(c.y, v.dpr), im.w, im.h);
      }
    },
    back(g, v, m, s) {
      const { W, H, laneW } = v, dt = s.dt;
      for (const c of this.near) {                                               // 近处的大云从两边掠过，不挡中间
        const im = c.im;
        c.y += (s.spd * 0.45 + 18) * dt;
        if (c.y > H) { c.y = -im.h - Math.random() * H * 0.4; c.x = c.side ? W * (0.6 + Math.random() * 0.25) : -im.w * (0.45 + Math.random() * 0.25); }
        g.drawImage(im.c, snap(c.x, v.dpr), snap(c.y, v.dpr), im.w, im.h);
      }
      g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 2; g.setLineDash([18, 14]); g.lineDashOffset = -s.scroll;
      g.beginPath(); g.moveTo(laneW, 0); g.lineTo(laneW, H); g.moveTo(laneW * 3, 0); g.lineTo(laneW * 3, H); g.stroke();
      g.setLineDash([]);
      g.drawImage(this.mid, snap(W / 2 - 14, v.dpr), -10, 28, H + 20);
      g.fillStyle = 'rgba(255,255,255,.92)'; g.fillRect(W / 2 - 1.5, 0, 3, H);
      for (const p of this.petals) {                                             // 樱花瓣
        p.y += (s.spd * 0.3 + 34) * dt; p.x += (16 + Math.sin(s.t * 1.3 + p.ph) * 26) * dt; p.rot += p.vr * dt;
        if (p.y > H + 12) { p.y = -12; p.x = Math.random() * W; }
        if (p.x > W + 12) p.x = -12;
        spin(g, this.petalImg, p.x, p.y, p.s, p.s, p.rot, s, v);
      }
    },
    front(g, v, m, s) {                                                          // 动漫速度线：狂热 / 冲刺 / 高速时出现
      const want = s.fever || s.rush ? 1 : s.spd > v.H * 0.98 ? 0.45 : 0;
      this.speedA += (want - this.speedA) * Math.min(1, s.dt * 4);
      if (this.speedA < 0.02) return;
      const { W, H } = v;
      g.globalAlpha = this.speedA * 0.55;
      for (const l of this.lines) {
        l.y += (s.spd * 2.4 + 700) * s.dt;
        if (l.y > H + l.len) { l.y = -l.len; l.x = Math.random() < 0.5 ? Math.random() * W * 0.3 : W * (0.7 + Math.random() * 0.3); }
        g.drawImage(this.streak, l.x - l.w, l.y - l.len, l.w * 2, l.len);
      }
      g.globalAlpha = 1;
    },
    finish: animeFinish,
    puffs: stamps((col, r) => {                                                 // 圆滚滚的拉烟 / 粒子，右下有一道阴影
      const [c, x] = off(24, 24, r), white = col === '#ffffff';
      x.fillStyle = white ? '#cfe1f6' : col; x.beginPath(); x.arc(12, 12, 10.5, 0, TAU); x.fill();
      x.save(); x.clip(); x.fillStyle = white ? '#ffffff' : 'rgba(255,255,255,.45)'; x.beginPath(); x.arc(10.5, 10.5, 9.6, 0, TAU); x.fill(); x.restore();
      return c;
    }),
    parts(g, list) { drawStamps(g, list, this.puffs, 1.3, 0.85); },
    ring(g, e, k, s, v) {
      const sz = (e.big ? 58 : 40) * (0.45 + k * 0.9);
      g.globalAlpha = 1 - k * k;
      spin(g, this.spark, e.x, e.y, sz, sz, k * 0.9, s, v);
      g.strokeStyle = '#ffffff'; g.lineWidth = 2.5 * (1 - k) + 0.5;
      g.beginPath(); g.arc(e.x, e.y, 8 + (e.big ? 40 : 28) * k, 0, TAU); g.stroke();
      g.globalAlpha = 1;
    },
  };

  // =====================================================================
  // 4. 水墨山水：宣纸、远山晕染、流动的云雾、飞鸟、一枚红日和一方印章；
  //    物体是淡彩 + 浓墨勾边（左下粗、右上细，像毛笔），尾迹是洇开的墨点
  // =====================================================================
  const INK = '#1d1b18', RICE = '#f4eddc';
  function inkFinish(src, r, o) {
    const w = src.width, h = src.height, img = readImg(src), d = img.data, A = alphaOf(img);
    const b = bbox(A, w, h, Math.ceil(6 * r)); if (!b) return { c: src };
    const inner = minF(A, w, h, 1.8 * r, b), halo = blurF(A, w, h, 2.2 * r, b), sh = 1.2 * r, S = new Float32Array(w * h);
    for (let y = b.y0; y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++) S[y * w + x] = sample(A, w, h, x + sh, y - sh);
    const O = maxF(S, w, h, 1.05 * r, b), O1 = maxF(A, w, h, 0.6 * r, b);
    const dry = noise(41, 1.4 * r), dry2 = noise(43, 5 * r), grain = noise(47, 2 * r);
    const [hr, hg, hb] = rgbOf(o.col || '#888888'), out = new ImageData(w, h), q = out.data;
    for (let y = b.y0; y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++) {
      const i = y * w + x, a = A[i];
      const stroke = clamp(Math.max(O[i], O1[i]) - a * 0.9, 0, 1) * clamp(0.62 + 0.5 * dry(x, y) + 0.25 * dry2(x, y), 0, 1);
      let R = d[i * 4], G = d[i * 4 + 1], B = d[i * 4 + 2];
      if (a > 0.004) {
        const l = lumOf(R, G, B);
        if (l > 0.86) { R = 248; G = 242; B = 228; }
        else if (l < 0.2) { R = 29; G = 27; B = 24; }
        else {
          const gy = l * 255; R += (gy - R) * 0.15; G += (gy - G) * 0.15; B += (gy - B) * 0.15;
          const e = clamp(a - inner[i], 0, 1), k = 1 - 0.26 * e;                // 边缘积墨更深
          R *= k; G *= k; B *= k;
        }
      }
      const wa = a * (0.82 + 0.18 * grain(x, y)), ha = Math.max(0, halo[i] - a) * 0.3;
      let oa = ha, cr = hr * ha, cg = hg * ha, cb = hb * ha;                    // 往外洇开的淡色 → 颜色 → 墨线
      cr = R * wa + cr * (1 - wa); cg = G * wa + cg * (1 - wa); cb = B * wa + cb * (1 - wa); oa = wa + oa * (1 - wa);
      cr = 29 * stroke + cr * (1 - stroke); cg = 27 * stroke + cg * (1 - stroke); cb = 24 * stroke + cb * (1 - stroke); oa = stroke + oa * (1 - stroke);
      if (oa <= 0.004) continue;
      q[i * 4] = cr / oa; q[i * 4 + 1] = cg / oa; q[i * 4 + 2] = cb / oa; q[i * 4 + 3] = oa * 255;
    }
    return { c: put(out) };
  }
  // 一排远山：几座高低不同、略微歪斜的山峰叠在一起；山脊用干笔勾，山坡几笔皴擦，山头点苔，往下晕染进云雾里
  function inkBand(W, hgt, seed, alpha, r) {
    const R = rng(seed), top0 = hgt * 0.3, bh = Math.ceil(hgt * 2.3), [c, x] = off(W, bh, r);
    const n = 2 + Math.floor(R() * 2), peaks = [];
    for (let i = 0; i < n; i++) peaks.push({ cx: W * ((i + 0.15 + R() * 0.7) / n * 1.2 - 0.1), h: hgt * (0.5 + R() * 0.5), w: W * (0.1 + R() * 0.14), sk: (R() - 0.5) * 0.7 });
    const nz = noise(seed + 5, 14), nz2 = noise(seed + 9, 4);
    const ridge = px => {
      let top = 0;
      for (const p of peaks) { const t = (px - p.cx) / p.w, u = t * (t < 0 ? 1 + p.sk : 1 - p.sk); top = Math.max(top, p.h * Math.exp(-u * u * 1.4)); }
      return top0 + hgt - top - hgt * (0.1 + 0.07 * nz(px, 3)) - hgt * 0.025 * nz2(px, 5);
    };
    const pts = []; for (let px = -6; px <= W + 6; px += 3) pts.push([px, ridge(px)]);
    const gr = x.createLinearGradient(0, 0, 0, bh);                              // 没骨晕染：山头浓、往下淡进云雾里
    gr.addColorStop(0, rgba(INK, alpha)); gr.addColorStop(0.45, rgba(INK, alpha * 0.6)); gr.addColorStop(1, rgba(INK, 0));
    x.fillStyle = gr; x.beginPath(); x.moveTo(-6, bh); pts.forEach(([px, py]) => x.lineTo(px, py)); x.lineTo(W + 6, bh); x.closePath(); x.fill();
    x.lineCap = 'round';
    for (let i = 1; i < pts.length; i++) {                                       // 干笔勾出的山脊：粗细浓淡在变，偶尔断开
      const k = nz2(pts[i][0] * 2, 11);
      if (k < -0.3) continue;
      x.strokeStyle = rgba(INK, Math.min(0.85, alpha * (1.7 + k)));
      x.lineWidth = 0.7 + (k + 1) * 0.9;
      x.beginPath(); x.moveTo(pts[i - 1][0], pts[i - 1][1]); x.lineTo(pts[i][0], pts[i][1]); x.stroke();
    }
    x.lineWidth = 0.8;                                                           // 皴：顺着山坡往下的几笔短线
    for (let i = 0; i < 26; i++) {
      const px = R() * W, py = ridge(px), sl = (ridge(px + 3) - ridge(px - 3)) / 6, d = 5 + R() * hgt * 0.35;
      x.strokeStyle = rgba(INK, alpha * (0.7 + R() * 0.6));
      x.beginPath(); x.moveTo(px, py + 2); x.quadraticCurveTo(px + sl * d * 0.3, py + d * 0.5, px + sl * d * 0.9 + (R() - 0.5) * 3, py + d); x.stroke();
    }
    x.fillStyle = rgba(INK, Math.min(0.85, alpha * 2));                          // 点苔：山头的小树
    for (const p of peaks) for (let k = 0; k < 5; k++) {
      const px = p.cx + (R() - 0.5) * p.w * 0.9, py = ridge(px);
      x.beginPath(); x.ellipse(px, py - 1.5 - R() * 2, 1.1 + R() * 1.3, 0.9 + R() * 0.8, 0, 0, TAU); x.fill();
    }
    x.globalCompositeOperation = 'destination-out';                              // 中间车道一带淡一些，物体更清楚
    const mg = x.createLinearGradient(0, 0, W, 0);
    mg.addColorStop(0, 'rgba(0,0,0,0)'); mg.addColorStop(0.28, 'rgba(0,0,0,.4)'); mg.addColorStop(0.5, 'rgba(0,0,0,.62)'); mg.addColorStop(0.72, 'rgba(0,0,0,.4)'); mg.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = mg; x.fillRect(0, 0, W, bh);
    return { c, h: bh };
  }
  function seal(x, px, py, s) {
    x.fillStyle = '#c8372d'; x.globalAlpha = 0.85;
    x.beginPath(); x.moveTo(px + 3, py); x.arcTo(px + s, py, px + s, py + s, 3); x.arcTo(px + s, py + s, px, py + s, 3); x.arcTo(px, py + s, px, py, 3); x.arcTo(px, py, px + s, py, 3); x.fill();
    x.globalAlpha = 1; x.fillStyle = RICE; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = `700 ${s * 0.4}px "Kaiti SC", "STKaiti", "KaiTi", "Songti SC", serif`;
    x.fillText('双', px + s / 2, py + s * 0.29); x.fillText('行', px + s / 2, py + s * 0.71);
  }
  const ink = {
    id: 'ink', glow: false, light: true, ink: INK, fogCol: RICE,
    mine: { spike: '#24211d', core: '#f4eddc' },
    text: { font: px => `700 ${px}px "Kaiti SC", "STKaiti", "KaiTi", "Songti SC", serif`, stroke: 'rgba(244,237,220,.95)', strokeW: 5, map: DARKEN },
    trail: { n: 1, life: [0.4, 0.8], size: [4, 7], white: false },
    build(v, m) {
      const { W, H, dpr } = v, R = rng(23);
      const T = this.T = Math.ceil(H * 1.5);                                     // 宣纸 + 远山长卷画在同一张不透明的图上，慢慢往下流动
      let [c, x] = off(W, T, dpr, true);
      x.fillStyle = RICE; x.fillRect(0, 0, W, T);
      for (let i = 0; i < 6; i++) {                                              // 宣纸上淡淡的水渍（上下首尾相接）
        const bx = R() * W, by = R() * T, br = 60 + R() * 120;
        for (const dy of [0, -T, T]) {
          const sg = x.createRadialGradient(bx, by + dy, 0, bx, by + dy, br);
          sg.addColorStop(0, 'rgba(160,130,90,.06)'); sg.addColorStop(1, 'rgba(160,130,90,0)'); x.fillStyle = sg; x.fillRect(bx - br, by + dy - br, br * 2, br * 2);
        }
      }
      x.strokeStyle = 'rgba(150,125,90,.09)'; x.lineWidth = 0.6;                 // 纤维
      for (let i = 0; i < 240; i++) { const fx = R() * W, fy = 17 + R() * (T - 34), l = 4 + R() * 12, a = R() * TAU; x.beginPath(); x.moveTo(fx, fy); x.quadraticCurveTo(fx + Math.cos(a) * l * 0.5 + 2, fy + Math.sin(a) * l * 0.5, fx + Math.cos(a) * l, fy + Math.sin(a) * l); x.stroke(); }
      [[0.12, 0.16, 0.2], [0.45, 0.13, 0.15], [0.78, 0.19, 0.24]].forEach(([k, hk, al], i) => {
        const band = inkBand(W, H * hk, 70 + i * 11, al, dpr), y = T * k - band.h * 0.35;
        for (const dy of [0, -T, T]) x.drawImage(band.c, 0, y + dy, W, band.h);
      });
      this.scene = c;
      const sr = W * 0.085, ss = Math.ceil(sr * 2.4);                            // 红日（避开主页标题）：单独一张小图
      [c, x] = off(ss, ss, dpr);
      const sg = x.createRadialGradient(ss / 2, ss / 2, sr * 0.8, ss / 2, ss / 2, sr * 1.15);
      sg.addColorStop(0, 'rgba(206,70,52,.55)'); sg.addColorStop(1, 'rgba(206,70,52,0)');
      x.fillStyle = sg; x.beginPath(); x.arc(ss / 2, ss / 2, sr * 1.15, 0, TAU); x.fill();
      this.sun = { c, s: ss };
      [c, x] = off(32, 32, dpr); seal(x, 1, 1, 30); this.sealImg = c;              // 印章
      const TS = this.TS = 240;                                                  // 中线：一笔浓墨（干湿变化），也会流动
      [c, x] = off(14, TS, dpr);
      const nz = noise(7, 9, Math.round(TS / 9) || 1);
      for (let y = 0; y < TS; y += 1) {
        const wv = 2.4 + 0.9 * Math.sin(TAU * y / TS * 2) + 0.5 * Math.sin(TAU * y / TS * 5 + 1), dryk = nz(3, y);
        x.fillStyle = `rgba(29,27,24,${clamp(0.72 - Math.max(0, dryk) * 0.6, 0.15, 0.85).toFixed(3)})`;
        x.fillRect(7 - wv / 2 + Math.sin(TAU * y / TS) * 0.6, y, wv, 1.05);
      }
      this.mid = c;
      [c, x] = off(240, 70, dpr);                                                // 云雾：一团压扁的柔光，四边都淡到透明
      x.save(); x.translate(120, 35); x.scale(1, 70 / 240);
      const mg = x.createRadialGradient(0, 0, 0, 0, 0, 120);
      mg.addColorStop(0, 'rgba(250,246,236,.85)'); mg.addColorStop(0.55, 'rgba(250,246,236,.45)'); mg.addColorStop(1, 'rgba(250,246,236,0)');
      x.fillStyle = mg; x.fillRect(-120, -120, 240, 240); x.restore();
      const mistImg = c;
      this.mists = [0, 1, 2].map(i => {                                          // 每团雾按自己的宽度先画好，贴的时候不用缩放
        const w = Math.round(W * (0.8 + R() * 0.5)), [mc, mx] = off(w, 70, dpr);
        mx.drawImage(mistImg, 0, 0, w, 70);
        return { x: R() * W - 120, y: H * (0.15 + i * 0.3), vx: (R() < 0.5 ? -1 : 1) * (8 + R() * 8), w, c: mc };
      });
      this.birds = [0, 1, 2].map(i => ({ x: R() * W, y: H * (0.1 + R() * 0.35), vx: (R() < 0.5 ? -1 : 1) * (24 + R() * 18), ph: R() * TAU, s: 0.8 + R() * 0.5 }));
      [c, x] = off(64, 64, dpr);                                                 // 墨点飞溅
      const SR = rng(77);
      x.fillStyle = INK;
      for (let i = 0; i < 18; i++) { const a = SR() * TAU, dd = 18 + SR() * 12, rr = 0.8 + SR() * 2.4; x.globalAlpha = 0.5 + SR() * 0.5; x.beginPath(); x.arc(32 + Math.cos(a) * dd, 32 + Math.sin(a) * dd, rr, 0, TAU); x.fill(); }
      x.globalAlpha = 0.35; x.lineWidth = 2.2; x.strokeStyle = INK; x.beginPath(); x.arc(32, 32, 15, 0.3, TAU - 0.6); x.stroke();
      this.splash = c;
      this.washes.reset(dpr);
      this.fogCol = RICE;
    },
    under(g, v, m, s) {
      const T = this.T, d = v.dpr, y0 = snap((s.scroll * 0.3) % T, d), sun = this.sun;
      g.drawImage(this.scene, 0, y0 - T, v.W, T); g.drawImage(this.scene, 0, y0, v.W, T);
      g.globalCompositeOperation = 'multiply';                                   // 正片叠底：红日像是透在墨色后面
      g.drawImage(sun.c, snap(v.W * 0.82 - sun.s / 2, d), snap(v.H * 0.3 - sun.s / 2, d), sun.s, sun.s);
      g.globalCompositeOperation = 'source-over';
      g.drawImage(this.sealImg, 11, snap(v.H * 0.9 - 31, d), 32, 32);
    },
    back(g, v, m, s) {
      const { W, H, laneW } = v, dt = s.dt;
      for (const mi of this.mists) {                                             // 横向飘动的云雾
        mi.x += mi.vx * dt; mi.y += s.spd * 0.3 * dt;
        if (mi.y > H + 40) { mi.y = -60; mi.x = Math.random() * W - mi.w / 2; }
        if (mi.x > W + 20) mi.x = -mi.w - 20; else if (mi.x < -mi.w - 20) mi.x = W + 20;
        g.drawImage(mi.c, snap(mi.x, v.dpr), snap(mi.y - 30, v.dpr), mi.w, 70);
      }
      g.strokeStyle = 'rgba(29,27,24,.3)'; g.lineWidth = 2.2; g.lineCap = 'round'; g.setLineDash([0.1, 13]); g.lineDashOffset = -s.scroll;
      g.beginPath(); g.moveTo(laneW, 0); g.lineTo(laneW, H); g.moveTo(laneW * 3, 0); g.lineTo(laneW * 3, H); g.stroke();
      g.setLineDash([]); g.lineCap = 'butt';
      const TS = this.TS, y0 = snap(s.scroll % TS, v.dpr), mx = snap(W / 2 - 7, v.dpr);
      for (let y = y0 - TS; y < H; y += TS) g.drawImage(this.mid, mx, y, 14, TS);
      g.strokeStyle = 'rgba(29,27,24,.72)'; g.lineWidth = 1.6; g.lineCap = 'round';   // 飞鸟
      g.beginPath();
      for (const bd of this.birds) {
        bd.x += bd.vx * dt; bd.y += (s.spd * 0.08 + 3) * dt;
        if (bd.x > W + 30 || bd.x < -30 || bd.y > H * 0.6) { bd.vx = (Math.random() < 0.5 ? -1 : 1) * (24 + Math.random() * 18); bd.x = bd.vx > 0 ? -20 : W + 20; bd.y = H * (0.06 + Math.random() * 0.3); }
        const f = Math.sin(s.t * 7 + bd.ph), k = bd.s * 6, dir = bd.vx > 0 ? 1 : -1;
        g.moveTo(bd.x - k, bd.y - k * 0.45 * f); g.quadraticCurveTo(bd.x - k * 0.45, bd.y - k * 0.3 - k * 0.3 * f, bd.x + dir * 1, bd.y);
        g.quadraticCurveTo(bd.x + k * 0.45, bd.y - k * 0.3 - k * 0.3 * f, bd.x + k, bd.y - k * 0.45 * f);
      }
      g.stroke(); g.lineCap = 'butt';
    },
    finish: inkFinish,
    washes: stamps((col, r) => {                                                // 洇开的淡墨点：中间淡、边缘一圈稍深
      const [c, x] = off(24, 24, r);
      x.fillStyle = col; x.globalAlpha = 0.3; x.beginPath(); x.arc(12, 12, 10, 0, TAU); x.fill();
      x.globalAlpha = 0.45; x.strokeStyle = col; x.lineWidth = 1.6; x.stroke();
      x.globalAlpha = 0.35; x.beginPath(); x.arc(11, 11, 4.5, 0, TAU); x.fill();
      return c;
    }),
    parts(g, list) { drawStamps(g, list, this.washes, 1.1, 0.9); },
    ring(g, e, k, s, v) {
      const sz = (e.big ? 84 : 60) * (0.55 + k * 0.8);
      g.globalAlpha = (1 - k) * 0.85;
      spin(g, this.splash, e.x, e.y, sz, sz, e.a0, s, v);
      g.globalAlpha = 1;
    },
  };

  // =====================================================================
  // 5. 像素原野：俯视的像素草地（花、草丛、石子路），中间一条流动的小溪，云影飘过、蝴蝶飞舞；
  //    所有物体都是整格像素、1 像素深色描边，位置对齐像素格，不旋转
  // =====================================================================
  const PX = {
    g1: [86, 176, 84], g2: [98, 187, 93], g3: [76, 162, 77], tuft: [66, 146, 69], bank: [58, 135, 64],
    stone: [214, 226, 172], stoneSh: [60, 118, 62], sand: [226, 210, 140], water: [62, 142, 220], deep: [52, 124, 205], hi: [170, 222, 255],
  };
  function pixelFinish(src, r, o, P) {
    const w = src.width, h = src.height, B = Math.max(1, Math.round(P * r)), aw = Math.ceil(w / B), ah = Math.ceil(h / B);
    const d = readImg(src).data, art = new ImageData(aw, ah), q = art.data, M = new Uint8Array(aw * ah);
    const cnt = new Map();
    for (let ay = 0; ay < ah; ay++) for (let ax = 0; ax < aw; ax++) {
      let sa = 0, n = 0; cnt.clear();
      let best = -1, bc = 0;
      for (let y = ay * B; y < Math.min(h, ay * B + B); y++) for (let x = ax * B; x < Math.min(w, ax * B + B); x++) {
        const i = (y * w + x) * 4, a = d[i + 3]; sa += a; n++;
        if (a < 140) continue;
        const key = ((d[i] >> 4) << 8) | ((d[i + 1] >> 4) << 4) | (d[i + 2] >> 4), c = (cnt.get(key) || 0) + 1;   // 取这一格里最多的颜色：不混色，边缘干净
        cnt.set(key, c);
        if (c > best) { best = c; bc = i; }
      }
      if (!n || sa / n < 0.45 * 255 || best < 0) continue;
      const j = (ay * aw + ax) * 4;
      q[j] = d[bc]; q[j + 1] = d[bc + 1]; q[j + 2] = d[bc + 2]; q[j + 3] = 255; M[ay * aw + ax] = 1;
    }
    for (let ay = 0; ay < ah; ay++) for (let ax = 0; ax < aw; ax++) {             // 1 像素深色描边
      const k = ay * aw + ax; if (M[k]) continue;
      if ((ax > 0 && M[k - 1] === 1) || (ax < aw - 1 && M[k + 1] === 1) || (ay > 0 && M[k - aw] === 1) || (ay < ah - 1 && M[k + aw] === 1)) {
        q[k * 4] = 24; q[k * 4 + 1] = 30; q[k * 4 + 2] = 38; q[k * 4 + 3] = 255; M[k] = 2;
      }
    }
    const lo = canvas(aw, ah); lo.getContext('2d').putImageData(art, 0, 0);
    const c = canvas(w, h), x = c.getContext('2d');
    x.imageSmoothingEnabled = false; x.drawImage(lo, 0, 0, aw * B, ah * B);
    return { c };
  }
  const pixel = {
    id: 'pixel', glow: false, light: false, ink: '#ffffff', fogCol: '#e3f1d6', pixel: true,
    mine: { spike: '#2b2d42', core: '#f4f4e6' },
    text: { font: px => `800 ${px}px "Courier New", ui-monospace, -apple-system, "PingFang SC", sans-serif`, stroke: '#14240f', strokeW: 4, pixel: 1.5, map: { '#ffd54a': '#ffe14d' } },
    trail: { n: 1, life: [0.2, 0.45], size: [1, 2], white: false },
    build(v, m) {
      const { W, H, dpr } = v, P = this.P = Math.max(2, Math.min(4, Math.round(W / 130))), R = rng(9);
      this.key = 'P' + P;                                                        // 精灵缓存要区分像素格大小
      const aw = this.aw = Math.ceil(W / P) + 1, AT = this.AT = 32 * Math.ceil(H / P / 32) + 32;
      const c = canvas(aw, AT), x = c.getContext('2d'), img = x.createImageData(aw, AT), d = img.data;
      const n1 = noise(3, 8, AT / 8), n2 = noise(4, 16, AT / 16);
      const set = (px, py, col) => { if (px < 0 || px >= aw) return; py = ((py % AT) + AT) % AT; const i = (py * aw + px) * 4; d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = 255; };
      for (let py = 0; py < AT; py++) for (let px = 0; px < aw; px++) {          // 大块的浅色草斑，边缘用棋盘格抖动过渡
        const q = 0.55 * n1(px, py) + n2(px, py), chk = (px + py) & 1;
        set(px, py, q > 0.3 + (chk ? 0.06 : -0.06) ? PX.g2 : q < -0.62 + (chk ? 0.05 : -0.05) ? PX.g3 : PX.g1);
      }
      for (let i = 0, n = aw * AT / 230; i < n; i++) { const px = (R() * aw) | 0, py = (R() * AT) | 0; set(px, py + 1, PX.tuft); set(px + 1, py, PX.tuft); set(px + 2, py + 1, PX.tuft); }   // 草丛
      for (let i = 0, n = aw * AT / 1500; i < n; i++) {                          // 小花
        const px = 2 + (R() * (aw - 4)) | 0, py = (R() * AT) | 0, pc = R() < 0.5 ? [246, 246, 232] : [255, 150, 182];
        set(px - 1, py, pc); set(px + 1, py, pc); set(px, py - 1, pc); set(px, py + 1, pc); set(px, py, [255, 214, 74]);
      }
      const cx = this.cx = Math.round(aw / 2 - 0.5), lanes = [Math.round(v.laneW / P), Math.round(v.laneW * 3 / P)];
      lanes.forEach(lx => { for (let py = 0; py < AT; py += 8) { set(lx - 1, py, PX.stone); set(lx, py, PX.stone); set(lx - 1, py + 1, PX.stoneSh); set(lx, py + 1, PX.stoneSh); } });   // 石子小路
      for (let py = 0; py < AT; py++) { set(cx - 4, py, PX.bank); set(cx + 4, py, PX.bank); set(cx - 3, py, PX.sand); set(cx + 3, py, PX.sand); }   // 小溪两岸
      x.putImageData(img, 0, 0);
      this.tile = c;
      const RW = 5, rc = canvas(RW, 32), rx = rc.getContext('2d'), ri = rx.createImageData(RW, 32), rd = ri.data;   // 溪水：会比地面流得更快
      for (let py = 0; py < 32; py++) for (let px = 0; px < RW; px++) { const col = px === 2 ? PX.deep : PX.water, i = (py * RW + px) * 4; rd[i] = col[0]; rd[i + 1] = col[1]; rd[i + 2] = col[2]; rd[i + 3] = 255; }
      [[1, 3], [3, 9], [2, 15], [1, 22], [3, 27]].forEach(([px, py]) => { for (const yy of [py, py + 1]) { const i = (yy % 32 * RW + px) * 4; rd[i] = PX.hi[0]; rd[i + 1] = PX.hi[1]; rd[i + 2] = PX.hi[2]; } });
      rx.putImageData(ri, 0, 0);
      this.river = rc;
      const sw = 44, shh = 26, sc = canvas(sw, shh), sx = sc.getContext('2d'), sn = noise(12, 5);   // 云影
      sx.fillStyle = 'rgba(16,52,20,.16)';
      for (let py = 0; py < shh; py++) for (let px = 0; px < sw; px++) { const ex = (px - sw / 2) / (sw / 2), ey = (py - shh / 2) / (shh / 2); if (ex * ex + ey * ey + sn(px, py) * 0.35 < 0.85) sx.fillRect(px, py, 1, 1); }
      this.shadow = sc;
      this.shadows = [0, 1].map(i => ({ x: R() * W, y: R() * H, vx: 6 + R() * 6 }));
      this.flies = [0, 1].map(i => ({ side: i, ph: R() * TAU, y: H * (0.25 + R() * 0.4), col: i ? '#fff6a8' : '#ffffff' }));
      this.fogCol = '#e3f1d6';
    },
    under(g, v, m, s) {
      const P = this.P, AT = this.AT, TH = AT * P, y0 = Math.floor((s.scroll % TH) / P) * P, sm = g.imageSmoothingEnabled;
      g.imageSmoothingEnabled = false;
      g.drawImage(this.tile, 0, y0 - TH, this.aw * P, TH); g.drawImage(this.tile, 0, y0, this.aw * P, TH);
      const RT = 32 * P, ry = Math.floor(((s.scroll * 1.35 + s.t * 30) % RT) / P) * P, rx = (this.cx - 2) * P;
      for (let y = ry - RT; y < v.H; y += RT) g.drawImage(this.river, rx, y, 5 * P, RT);
      for (const sh of this.shadows) {                                           // 云影：跟着地面走，同时慢慢横飘
        sh.x += sh.vx * s.dt; sh.y += s.spd * s.dt;
        if (sh.y > v.H + 40 || sh.x > v.W + 40) { sh.y = -100 - Math.random() * v.H * 0.5; sh.x = Math.random() * v.W - 60; }
        g.drawImage(this.shadow, Math.round(sh.x / P) * P, Math.round(sh.y / P) * P, 44 * P, 26 * P);
      }
      g.imageSmoothingEnabled = sm;
    },
    back(g, v, m, s) {                                                           // 两只像素蝴蝶在两边的车道外沿飞
      const P = this.P, up = Math.floor(s.t * 8) % 2;
      for (const f of this.flies) {
        const fx = (f.side ? v.W - v.laneW * 0.22 : v.laneW * 0.22) + Math.sin(s.t * 0.9 + f.ph) * v.laneW * 0.16;
        const fy = f.y + Math.sin(s.t * 1.7 + f.ph * 2) * 24;
        const bx = Math.round(fx / P) * P, by = Math.round(fy / P) * P;
        g.fillStyle = f.col;
        if (up) { g.fillRect(bx - P, by - P, P, P); g.fillRect(bx + P, by - P, P, P); }
        else { g.fillRect(bx - P, by, P, P); g.fillRect(bx + P, by, P, P); }
        g.fillStyle = '#3a2a1a'; g.fillRect(bx, by - P, P, P * 2);
      }
    },
    finish(src, r, o) { return pixelFinish(src, r, o, this.P); },
    parts(g, list) {
      const P = this.P;
      let lc = null;
      for (let i = 0; i < list.length; i++) {
        const q = list[i], sz = q.size > 3 ? P * 2 : P;
        g.globalAlpha = q.life / q.max > 0.5 ? 1 : 0.6;
        if (q.col !== lc) { g.fillStyle = q.col; lc = q.col; }
        g.fillRect(Math.round(q.x / P) * P, Math.round(q.y / P) * P, sz, sz);
      }
      g.globalAlpha = 1;
    },
    ring(g, e, k) {                                                              // 像素“十字星”往外扩
      const P = this.P, cx = Math.round(e.x / P) * P, cy = Math.round(e.y / P) * P, dd = Math.round((2 + (e.big ? 9 : 6) * k)) * P;
      g.globalAlpha = k < 0.7 ? 1 : (1 - k) / 0.3;
      g.fillStyle = e.col;
      g.fillRect(cx - dd - P, cy, P * 2, P); g.fillRect(cx + dd, cy, P * 2, P); g.fillRect(cx, cy - dd - P, P, P * 2); g.fillRect(cx, cy + dd, P, P * 2);
      const d2 = Math.round(dd * 0.7 / P) * P;
      g.fillStyle = '#ffffff';
      g.fillRect(cx - d2, cy - d2, P, P); g.fillRect(cx + d2, cy - d2, P, P); g.fillRect(cx - d2, cy + d2, P, P); g.fillRect(cx + d2, cy + d2, P, P);
      g.globalAlpha = 1;
    },
  };

  const ALL = { neon, sketch, anime, ink, pixel };
  return { get: id => ALL[id] || neon, textSprite, ALL };
})();
