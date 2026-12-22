// Duo Dash — 原创音频引擎（Web Audio，无外部音频文件）
//
// 音乐：每张地图一首 16 小节原创乐曲（A/B 两段）。打开游戏时由后台 Worker 里的纯 JS 合成器预先渲染成 4 条分轨：
//       0 铺底（和弦垫 / 琶音 / 轻镲）  1 律动（底鼓 / 贝斯）  2 主旋律（军鼓 / 旋律 / 镲片）  3 高潮（密镲 / 高八度琶音 / 上升音）
//       播放时只有 4 个循环的音频缓冲，按游戏进度淡入淡出分轨 —— 主线程不再实时排音符，游戏再忙也不会卡音。
// 音效：启动时直接用 JS 合成成短音频缓冲，每次播放只需一个节点；界面点击是干脆的“咔哒”，不是乐音。
// iOS：音频会话设为 playback —— 静音模式也能响、音量跟随“媒体音量”而不是铃声音量；
//      切到后台再回来、来电打断之后，下一次触摸会自动恢复，恢复不了就整个重建音频上下文。
'use strict';

const Music = (() => {
  const AC = window.AudioContext || window.webkitAudioContext;
  const ua = navigator.userAgent || '';
  const isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  const MUSIC_VOL = 0.6, SFX_VOL = 0.9, DUCK = 0.28;
  const FX_SR = 44100, TAU = Math.PI * 2;
  let SR = 32000;            // 乐曲渲染采样率：足够清晰，内存只有 48k 的三分之二

  let ctx = null, master = null, musicBus = null, sfxBus = null;
  let musicOn = true, sfxOn = true;
  let level = 0, tempo = 1, ducked = false, hidden = false;
  let want = null;           // 想要播放的曲子 { id }；null = 停止
  let inst = null;           // 正在播放的曲目实例
  let lastId = 'neon';
  let needRebuild = false, lastRebuild = -1e9, lastVerify = -1e9, lastPoke = -1e9, voices = 0;

  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
  const rng = seed => { let s = seed >>> 0; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; };
  const quiet = p => { if (p && p.catch) p.catch(() => {}); return p; };

  // ================= iOS 音频会话：静音键开着也要响 =================
  function setSession() {
    try { const s = navigator.audioSession; if (s && s.type !== 'playback') s.type = 'playback'; } catch (e) {}
  }
  // 老版本 iOS（没有 navigator.audioSession）的兜底：循环播放一段无声 <audio>，系统就会把网页音频当作“媒体播放”
  let silentEl = null;
  function silentSrc() {
    const n = 2000, b = new Uint8Array(44 + n), v = new DataView(b.buffer);
    const w = (o, s) => { for (let i = 0; i < s.length; i++) b[o + i] = s.charCodeAt(i); };
    w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true);
    v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 8000, true);
    v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, 'data'); v.setUint32(40, n, true);
    b.fill(128, 44);
    let s = ''; for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
    return 'data:audio/wav;base64,' + btoa(s);
  }
  function silentOn() {
    if (!isIOS || navigator.audioSession) return;   // iOS 16.4+ 直接用 audioSession；更老的系统才需要这个兜底
    if (silentEl && !silentEl.paused) return;
    try {
      if (!silentEl) {
        silentEl = document.createElement('audio');
        silentEl.setAttribute('x-webkit-airplay', 'deny');
        silentEl.setAttribute('playsinline', '');
        silentEl.loop = true; silentEl.preload = 'auto'; silentEl.src = silentSrc();
      }
      quiet(silentEl.play());
    } catch (e) {}
  }
  function silentOff() { try { if (silentEl) silentEl.pause(); } catch (e) {} }

  // ================= 音频上下文（坏了就重建）=================
  function build() {
    if (!AC) return false;
    try { ctx = new AC({ latencyHint: 'interactive' }); } catch (e) { try { ctx = new AC(); } catch (e2) { ctx = null; return false; } }
    const comp = ctx.createDynamicsCompressor();       // 轻度限幅，防止音乐和音效叠加爆音
    comp.threshold.value = -6; comp.knee.value = 6; comp.ratio.value = 8; comp.attack.value = 0.002; comp.release.value = 0.18;
    master = ctx.createGain(); master.connect(comp); comp.connect(ctx.destination);
    musicBus = ctx.createGain(); musicBus.gain.value = musicOn ? MUSIC_VOL : 0; musicBus.connect(master);
    sfxBus = ctx.createGain(); sfxBus.gain.value = sfxOn ? SFX_VOL : 0; sfxBus.connect(master);
    inst = null; voices = 0; fxBufs = {};
    return true;
  }
  // 在用户手势里播一个 1 采样的静音缓冲并 resume —— iOS 以此解锁音频
  function poke() {
    lastPoke = performance.now();
    try { const s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 1, ctx.sampleRate); s.connect(ctx.destination); s.start(0); } catch (e) {}
    try { quiet(ctx.resume && ctx.resume()); } catch (e) {}
  }
  // 每次触摸抬起 / 点击 / 按键都会调用：确保音频是活的
  function heal(gesture) {
    setSession();
    if (gesture && !document.hidden) hidden = false;
    if (hidden) return;
    if (!ctx) {
      if (!gesture || !build()) return;
      poke(); silentOn(); sync(); verifySoon();
      return;
    }
    if (gesture && (needRebuild || ctx.state === 'closed') && performance.now() - lastRebuild > 1200) { rebuild(); return; }
    if (ctx.state !== 'running') {
      const c = ctx;
      try { const p = c.resume(); if (p && p.then) p.then(() => { if (c === ctx) verifySoon(); }, () => {}); } catch (e) {}
      if (gesture) {
        poke(); silentOn();
        // resume 之后仍然不动（iOS 上可能卡在 interrupted），下一次触摸就重建
        setTimeout(() => { if (c === ctx && c.state !== 'running' && !hidden && !document.hidden) needRebuild = true; }, 500);
      }
    } else if (gesture) {
      silentOn();
      if (performance.now() - lastVerify > 4000) verifySoon();
    }
  }
  // 检查音频时钟真的在走（iOS 偶尔出现状态是 running 却没有声音）
  function verifySoon() {
    if (!ctx) return;
    lastVerify = performance.now();
    const c = ctx, t0 = c.currentTime, w0 = performance.now();
    setTimeout(() => {
      if (c !== ctx || c.state !== 'running' || hidden || document.hidden) return;
      const wall = (performance.now() - w0) / 1000, adv = c.currentTime - t0;
      if (wall > 0.3 && adv < wall * 0.3) needRebuild = true;
    }, 600);
  }
  function rebuild() {
    lastRebuild = performance.now(); needRebuild = false;
    const old = ctx; ctx = null; inst = null;
    try { if (old && old.close) quiet(old.close()); } catch (e) {}
    if (!build()) return;
    poke(); silentOn(); sync(); verifySoon();
  }
  // 切到后台：真正暂停音频（不然 playback 会话下可能在后台继续响）
  function suspend() {
    hidden = true; silentOff();
    if (ctx && ctx.state === 'running') { try { quiet(ctx.suspend()); } catch (e) {} }
  }
  // 回到前台：先试着直接恢复；不行的话，下一次触摸会再修
  function resume() { hidden = false; heal(false); }

  // ================= 参数平滑（自己记住当前值，避免取消自动化时的跳变爆音）=================
  const ps = new WeakMap();
  function ramp(p, v, dur) {
    if (!ctx) return;
    const now = ctx.currentTime, st = ps.get(p);
    let cur = p.value;
    if (st) { const k = st.t1 > st.t0 ? Math.min(1, Math.max(0, (now - st.t0) / (st.t1 - st.t0))) : 1; cur = st.v0 + (st.v1 - st.v0) * k; }
    try {
      p.cancelScheduledValues(now);
      p.setValueAtTime(cur, now);
      if (dur > 0) p.linearRampToValueAtTime(v, now + dur); else p.setValueAtTime(v, now);
    } catch (e) { try { p.value = v; } catch (e2) {} }
    ps.set(p, { v0: cur, v1: v, t0: now, t1: now + Math.max(0, dur) });
  }

  // ================= 乐曲播放 =================
  const songs = {};          // id -> { stems: AudioBuffer[4], loop, norm, ready }
  let queue = Promise.resolve();
  function prepare(id) {
    if (!SONGS[id]) return Promise.resolve(null);
    let s = songs[id];
    if (!s) {
      s = songs[id] = { id, ready: false, used: 0 };
      s.promise = queue = queue.then(() => {
        if (want && want.id !== id && !s.keep) { delete songs[id]; return null; }   // 已经切走了，不渲染
        return renderSong(id, s);
      }).catch(e => { console.warn('music render failed', e); if (songs[id] === s) delete songs[id]; return null; });
    }
    s.used = performance.now();
    return s.promise;
  }
  function evict() {               // 最多缓存 2 首（每首约 30 MB）
    const keep = new Set([want && want.id, inst && inst.id]);
    const all = Object.values(songs).filter(s => s.ready);
    const old = all.filter(s => !keep.has(s.id)).sort((a, b) => a.used - b.used);
    let n = all.length;
    while (n > 2 && old.length) { delete songs[old.shift().id]; n--; }
  }
  const stemOn = k => (k <= level ? 1 : 0);
  function startInst(slot) {
    const stems = toBuffers(slot);
    if (!stems) return null;
    const t0 = ctx.currentTime + 0.04;
    const fade = ctx.createGain(); fade.gain.value = 0; fade.connect(musicBus);
    const srcs = [], gains = [];
    stems.forEach((buf, k) => {
      const s = ctx.createBufferSource();
      s.buffer = buf; s.loop = true; s.loopStart = 0; s.loopEnd = slot.loop;
      s.playbackRate.value = tempo;
      const g = ctx.createGain(); g.gain.value = stemOn(k) * slot.norm;
      s.connect(g); g.connect(fade); s.start(t0);
      srcs.push(s); gains.push(g);
    });
    const it = { id: slot.id, slot, srcs, gains, fade };
    ramp(fade.gain, ducked ? DUCK : 1, 0.35);
    return it;
  }
  function endInst(it, fade, tape) {
    if (!it || !ctx) return;
    ramp(it.fade.gain, 0, fade);
    if (tape) it.srcs.forEach(s => ramp(s.playbackRate, 0.25, fade));   // 撞车时“磁带停转”
    const end = ctx.currentTime + fade + 0.05;
    it.srcs.forEach(s => { try { s.stop(end); } catch (e) {} });
    setTimeout(() => { try { it.fade.disconnect(); } catch (e) {} }, (fade + 0.4) * 1000);
  }
  function sync() {
    if (!ctx) return;
    if (!want || !musicOn) { if (inst) { endInst(inst, 0.5, false); inst = null; } return; }   // 音乐关掉时连播放都停掉，省电
    const slot = songs[want.id];
    if (!slot || !slot.ready) { prepare(want.id); return; }    // 渲染好后会再调用 sync
    if (inst && inst.id === want.id) { applyLevel(0.5); return; }
    if (inst) endInst(inst, 0.6, false);
    inst = startInst(slot);
  }
  function applyLevel(dur) {
    if (!inst) return;
    inst.gains.forEach((g, k) => ramp(g.gain, stemOn(k) * inst.slot.norm, dur));
  }
  function play(id, lvl = 0) {
    if (!SONGS[id]) return;
    lastId = id; want = { id };
    const up = lvl > level; level = lvl;
    if (musicOn) prepare(id);
    if (!ctx) return;
    if (inst && inst.id === id) applyLevel(up ? 0.3 : 0.8); else sync();
  }
  function stop(fade = 0.6) { want = null; if (inst) { endInst(inst, fade, true); inst = null; } }
  function setLevel(l) { if (l === level) return; const up = l > level; level = l; applyLevel(up ? 0.2 : 0.9); }
  function setTempo(m) { tempo = m; if (inst) inst.srcs.forEach(s => ramp(s.playbackRate, m, 0.35)); }
  function duck(on) { ducked = on; if (inst) ramp(inst.fade.gain, on ? DUCK : 1, 0.25); }
  function setMusic(on) { musicOn = on; if (musicBus) ramp(musicBus.gain, on ? MUSIC_VOL : 0, 0.15); sync(); }
  function setSfx(on) { sfxOn = on; if (sfxBus) ramp(sfxBus.gain, on ? SFX_VOL : 0, on ? 0.003 : 0.04); }

  // ================= 乐曲渲染：交给后台 Worker 里的纯 JS 合成器（不占主线程）=================
  let worker = null, workerFailed = false;
  const jobs = {};
  function getWorker() {
    if (worker || workerFailed || typeof Worker === 'undefined' || !window.Blob || !window.URL) return worker;
    try {
      const src = "'use strict';\n" + SYNTH.toString() +
        '\nconst S = SYNTH();\nself.onmessage = e => { const d = e.data; try { const res = S.renderSong(d.cfg, d.sr); const tr = []; res.stems.forEach(st => st.forEach(a => tr.push(a.buffer))); self.postMessage({ id: d.id, ok: true, stems: res.stems, loopF: res.loopF, peak: res.peak }, tr); } catch (err) { self.postMessage({ id: d.id, ok: false, err: String((err && err.stack) || err) }); } };';
      worker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
      worker.onmessage = e => { const j = jobs[e.data.id]; if (!j) return; delete jobs[e.data.id]; if (e.data.ok) j.done(e.data); else j.fail(new Error(e.data.err)); };
      worker.onerror = e => {                 // Worker 不可用：改在主线程合成
        if (e && e.preventDefault) e.preventDefault();
        workerFailed = true; worker = null;
        Object.keys(jobs).forEach(id => { const j = jobs[id]; delete jobs[id]; j.local(); });
      };
    } catch (e) { workerFailed = true; worker = null; }
    return worker;
  }
  function renderSong(id, slot) {
    return new Promise((resolve, reject) => {
      const cfg = SONGS[id];
      const done = res => { finishSong(slot, res); resolve(slot); };
      const local = () => setTimeout(() => { try { done(SYNTH().renderSong(cfg, SR)); } catch (e) { reject(e); } }, 0);
      const w = getWorker();
      if (!w) { local(); return; }
      // 后台线程 10 秒都没回音（被系统限制之类）：这一首改在主线程合成，之后也不再用后台线程
      const timer = setTimeout(() => { if (jobs[id]) { delete jobs[id]; workerFailed = true; worker = null; local(); } }, 10000);
      jobs[id] = { done: r => { clearTimeout(timer); done(r); }, fail: e => { clearTimeout(timer); reject(e); }, local: () => { clearTimeout(timer); local(); } };
      w.postMessage({ id, cfg, sr: SR });
    });
  }
  function finishSong(slot, res) {
    slot.frames = res.loopF; slot.sr = SR; slot.loop = res.loopF / SR;
    slot.norm = res.peak > 0.01 ? 0.92 / res.peak : 1;
    slot.raw = res.stems; slot.stems = null;
    toBuffers(slot);
    slot.ready = true;
    evict(); sync();
  }
  let canCtor = null;
  function toBuffers(slot) {
    if (slot.stems) return slot.stems;
    if (!slot.raw) return null;
    if (canCtor === null) { try { new AudioBuffer({ length: 1, numberOfChannels: 1, sampleRate: SR }); canCtor = true; } catch (e) { canCtor = false; } }
    const mk = canCtor ? len => new AudioBuffer({ length: len, numberOfChannels: 2, sampleRate: slot.sr })
      : ctx ? len => ctx.createBuffer(2, len, slot.sr) : null;
    if (!mk) return null;
    slot.stems = slot.raw.map(([l, r]) => {
      const b = mk(l.length);
      if (b.copyToChannel) { b.copyToChannel(l, 0); b.copyToChannel(r, 1); } else { b.getChannelData(0).set(l); b.getChannelData(1).set(r); }
      return b;
    });
    slot.raw = null;
    return slot.stems;
  }

  // ================= 音效：启动时用 JS 直接合成 =================
  let fxData = null, fxBufs = {};
  function buildFx() {
    const ex = (t, tau) => Math.exp(-t / tau);
    const att = (t, a) => (t < a ? t / a : 1);
    function biq(type, f, q) {
      let b0, b1, b2, a1, a2, x1 = 0, x2 = 0, y1 = 0, y2 = 0;
      function set(fr, qq) {
        const w = TAU * Math.min(fr, FX_SR * 0.45) / FX_SR, cs = Math.cos(w), al = Math.sin(w) / (2 * qq), d0 = 1 + al;
        let n0, n1, n2;
        if (type === 'lp') { n0 = (1 - cs) / 2; n1 = 1 - cs; n2 = n0; }
        else if (type === 'hp') { n0 = (1 + cs) / 2; n1 = -(1 + cs); n2 = n0; }
        else { n0 = al; n1 = 0; n2 = -al; }
        b0 = n0 / d0; b1 = n1 / d0; b2 = n2 / d0; a1 = -2 * cs / d0; a2 = (1 - al) / d0;
      }
      set(f, q);
      return { set, run(x) { const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; return y; } };
    }
    function synth(dur, fn, peak) {
      const n = Math.round(dur * FX_SR), d = new Float32Array(n);
      for (let i = 0; i < n; i++) d[i] = fn(i / FX_SR, i);
      let m = 0; for (let i = 0; i < n; i++) { const a = Math.abs(d[i]); if (a > m) m = a; }
      const k = m > 0 ? peak / m : 1, fo = Math.min(n, Math.round(FX_SR * 0.008));
      for (let i = 0; i < n; i++) d[i] *= k * (i > n - fo ? (n - i) / fo : 1);
      return d;
    }
    const bell = (f, t, dec) => t < 0 ? 0 : att(t, 0.002) * (Math.sin(TAU * f * t + 0.8 * Math.sin(TAU * 2 * f * t) * ex(t, 0.06)) * ex(t, dec) + 0.2 * Math.sin(TAU * 3 * f * t) * ex(t, dec * 0.3));
    const saw = ph => (ph / TAU) % 1 * 2 - 1;
    const D = {};

    // 界面按钮：干脆的“咔哒”—— 滤波噪声瞬态 + 很短的木质共鸣，没有音高
    { const r = rng(11), a = biq('bp', 3600, 1.1), b = biq('bp', 1300, 3);
      D.click = synth(0.045, t => { const n = r() * 2 - 1; return att(t, 0.0004) * (a.run(n) * 1.5 * ex(t, 0.0026) + b.run(n) * 1.0 * ex(t, 0.007)); }, 0.6); }
    // 经典版 / 创意版、音乐开关、标签页：一下干脆的“嗒”——单个瞬态，没有音高、没有尾音
    { const r = rng(12), a = biq('hp', 5200, 0.8), b = biq('bp', 2300, 1.0), c = biq('bp', 820, 1.6);
      D.toggle = synth(0.032, t => {
        const n = r() * 2 - 1;
        return att(t, 0.0003) * (a.run(n) * 1.1 * ex(t, 0.0009) + b.run(n) * 1.3 * ex(t, 0.0022) + c.run(n) * 0.9 * ex(t, 0.0045));
      }, 0.66); }
    // 换道：很轻的“咻”
    { const r = rng(13), bp = biq('bp', 1800, 1.3); let ph = 0;
      D.tick = synth(0.06, (t, i) => {
        if ((i & 15) === 0) bp.set(1700 + 2800 * Math.min(1, t / 0.035), 1.3);
        ph += TAU * (1000 + 1000 * Math.min(1, t / 0.03)) / FX_SR;
        return att(t, 0.0015) * (bp.run(r() * 2 - 1) * 1.3 * ex(t, 0.011) + Math.sin(ph) * 0.12 * ex(t, 0.007));
      }, 0.5); }
    // 吃晶石：柔和的马林巴“叮”，三个音区，播放时按地图调式变调
    for (const m of [64, 72, 80]) {
      const f = mtof(m), r = rng(m), hp = biq('hp', 2500, 0.7);
      D['blip' + m] = synth(0.4, t => att(t, 0.0015) * (Math.sin(TAU * f * t) * ex(t, 0.12) + 0.3 * Math.sin(TAU * 2 * f * t) * ex(t, 0.05)
        + 0.16 * Math.sin(TAU * 3.93 * f * t) * ex(t, 0.02) + 0.1 * hp.run(r() * 2 - 1) * ex(t, 0.004)), 0.55);
    }
    // 撞车：低频冲击 + 下沉的噪声 + 一点失真
    { const r = rng(17), lp = biq('lp', 6000, 0.8); let ph = 0, ph2 = 0;
      D.crash = synth(1.1, (t, i) => {
        if ((i & 31) === 0) lp.set(180 + 6000 * ex(t, 0.16), 0.9);
        ph += TAU * (40 + 95 * ex(t, 0.08)) / FX_SR;
        ph2 += TAU * (55 + 240 * ex(t, 0.2)) / FX_SR;
        return att(t, 0.001) * (Math.sin(ph) * ex(t, 0.3) + lp.run(r() * 2 - 1) * 0.9 * ex(t, 0.3) + Math.tanh(saw(ph2) * 2) * 0.2 * ex(t, 0.22));
      }, 0.9); }
    // 狂热中撞碎尖刺雷
    { const r = rng(16), bp = biq('bp', 2200, 0.9); let ph = 0;
      D.smash = synth(0.3, t => {
        ph += TAU * (85 + 220 * ex(t, 0.025)) / FX_SR;
        return att(t, 0.0008) * (bp.run(r() * 2 - 1) * 1.4 * ex(t, 0.03) + Math.sin(ph) * 0.8 * ex(t, 0.06) + 0.14 * Math.sin(TAU * 2637 * t) * ex(t, 0.06));
      }, 0.75); }
    // 道具：上行琶音 + 一点“充能”扫频
    { const fs = [60, 64, 67, 72, 76].map(mtof), lp = biq('lp', 800, 0.9); let ph = 0;
      D.power = synth(0.65, (t, i) => {
        if ((i & 31) === 0) lp.set(600 + 3400 * Math.min(1, t / 0.3), 1.2);
        ph += TAU * (220 + 660 * Math.min(1, t / 0.3)) / FX_SR;
        let v = lp.run(saw(ph)) * 0.25 * att(t, 0.01) * (t > 0.25 ? ex(t - 0.25, 0.06) : 1);
        for (let k = 0; k < fs.length; k++) v += bell(fs[k], t - k * 0.05, 0.16) * 0.55;
        return v;
      }, 0.62); }
    { const fs = [72, 76, 79, 84, 88, 91].map(mtof);
      D.gold = synth(0.7, t => { let v = 0; for (let k = 0; k < fs.length; k++) v += bell(fs[k], t - k * 0.035, 0.14) * (1 - k * 0.06); return v; }, 0.58); }
    { const fs = [67, 72, 76, 79, 84].map(mtof);
      D.mission = synth(1.0, t => { let v = 0; for (let k = 0; k < fs.length; k++) v += bell(fs[k], t - k * 0.075, k === fs.length - 1 ? 0.35 : 0.18); return v; }, 0.6); }
    // 创意版升级：轻快的上行四个音，最后一个音留一点尾巴
    { const fs = [67, 71, 74, 79].map(mtof);
      D.level = synth(0.75, t => { let v = 0; for (let k = 0; k < fs.length; k++) v += bell(fs[k], t - k * 0.055, k === 3 ? 0.3 : 0.11) * (k === 3 ? 1 : 0.75); return v; }, 0.58); }
    // 护盾挡住：金属“叮”
    { const r = rng(14), hp = biq('hp', 4000, 0.7), f = 1046;
      D.shield = synth(0.75, t => att(t, 0.001) * (Math.sin(TAU * f * t) * ex(t, 0.28) + 0.55 * Math.sin(TAU * f * 2.76 * t) * ex(t, 0.1)
        + 0.3 * Math.sin(TAU * f * 5.4 * t) * ex(t, 0.04) + 0.4 * hp.run(r() * 2 - 1) * ex(t, 0.01)), 0.6); }
    // 随机事件预警：“嘀-嘟 嘀-嘟”
    { const lp = biq('lp', 2400, 0.8); let ph = 0;
      D.event = synth(0.72, t => {
        const seg = Math.floor(t / 0.15), tt = t - seg * 0.15;
        if (seg > 3) return lp.run(0);
        ph += TAU * (seg % 2 ? 622 : 831) / FX_SR;
        return lp.run((Math.sin(ph) + 0.3 * Math.sin(3 * ph) + 0.12 * Math.sin(5 * ph)) * att(tt, 0.004) * ex(tt, 0.08));
      }, 0.48); }
    // 狂热：呼啸上升 + 闪光琶音
    { const r = rng(15), bp = biq('bp', 400, 1.2), fs = [72, 76, 79, 84, 88, 91].map(mtof);
      D.fever = synth(1.05, (t, i) => {
        if ((i & 31) === 0) bp.set(300 + 6500 * Math.min(1, t / 0.5), 1.3);
        let v = bp.run(r() * 2 - 1) * 1.3 * Math.min(1, t / 0.4) * (t > 0.45 ? ex(t - 0.45, 0.1) : 1);
        for (let k = 0; k < fs.length; k++) v += bell(fs[k], t - 0.3 - k * 0.045, 0.14) * 0.45;
        return v;
      }, 0.68); }
    // 牧牧：“汪汪！”（带共振峰的短促吠声）
    { const r = rng(18), f1 = biq('bp', 800, 2.4), f2 = biq('bp', 1700, 3.2), nb = biq('bp', 2600, 1.1); let ph = 0;
      D.bark = synth(0.42, t => {
        const k = t < 0.17 ? 0 : 1, tt = t - k * 0.18, on = tt >= 0 && tt < 0.15;
        let src = 0, e = 0;
        if (on) {
          const f0 = (k ? 470 : 540) * (1 + 0.22 * Math.sin(Math.PI * Math.min(1, tt / 0.04))) * (1 - 0.3 * Math.min(1, tt / 0.13));
          ph += TAU * f0 / FX_SR; src = saw(ph);
          e = att(tt, 0.005) * (tt < 0.06 ? 1 : ex(tt - 0.06, 0.028));
        }
        return (f1.run(src) * 1.1 + f2.run(src) * 0.8) * e + nb.run(r() * 2 - 1) * 0.5 * (on ? ex(tt, 0.018) : 0);
      }, 0.8); }
    fxData = D;
  }
  function fxBuf(name) {
    if (fxBufs[name]) return fxBufs[name];
    if (!fxData) buildFx();
    const d = fxData[name]; if (!d) return null;
    const b = ctx.createBuffer(1, d.length, FX_SR);
    if (b.copyToChannel) b.copyToChannel(d, 0); else b.getChannelData(0).set(d);
    return (fxBufs[name] = b);
  }
  function sfx(name, o) {
    if (!ctx || !sfxOn || hidden || voices > 16) return;
    // 没在运行就不排队（否则恢复时会一下子全冒出来）；唯一例外：刚刚在手势里请求启动的那一瞬间
    if (ctx.state !== 'running' && !(ctx.state === 'suspended' && performance.now() - lastPoke < 400)) return;
    const buf = fxBuf(name); if (!buf) return;
    const s = ctx.createBufferSource(); s.buffer = buf;
    let node = s;
    if (o && o.rate && o.rate !== 1) s.playbackRate.value = o.rate;
    if (o && o.vol !== undefined && o.vol !== 1) { const g = ctx.createGain(); g.gain.value = o.vol; node.connect(g); node = g; }
    if (o && o.pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = o.pan; node.connect(p); node = p; }
    node.connect(sfxBus);
    voices++;
    const c = ctx;
    s.onended = () => { if (c === ctx && voices > 0) voices--; try { node.disconnect(); } catch (e) {} };
    s.start();
  }
  // 把旋律类音效移到当前地图的调上（±6 个半音以内）
  const keyRate = () => { const c = SONGS[lastId]; let t = (((c ? c.root : 60) - 60) % 12 + 12) % 12; if (t > 6) t -= 12; return Math.pow(2, t / 12); };

  let combo = 0, lastCol = 0;
  function sfxCollect(side) {
    const now = performance.now();
    if (now - lastCol > 1200) combo = 0;            // 停顿超过 1.2 秒，音高回到起点
    lastCol = now;
    const c = SONGS[lastId] || SONGS.neon, P = c.pent || [0, 2, 4, 7, 9];
    const base = 60 + ((c.root - 60) % 12 + 12) % 12;
    const k = combo++ % 8, note = base + P[k % 5] + 12 * Math.floor(k / 5);
    const src = note < 68 ? 64 : note < 76 ? 72 : 80;
    sfx('blip' + src, { rate: Math.pow(2, (note - src) / 12), pan: side ? 0.35 : -0.35, vol: 0.8 });
  }

  // 预先合成音效（不阻塞首屏）
  setSession();
  setTimeout(() => { if (!fxData) buildFx(); }, 30);

  // 调试 / 试听导出用
  function debugStream() { heal(true); const d = ctx.createMediaStreamDestination(); master.connect(d); return d.stream; }
  function mixdown(id, lv = 3) {
    const s = songs[id]; if (!s || !s.ready) return null;
    const out = [new Float32Array(s.frames), new Float32Array(s.frames)];
    const src = toBuffers(s) || s.raw.map(([l, r]) => ({ getChannelData: c => (c ? r : l) }));
    src.forEach((b, k) => { if (k > lv) return; for (let c = 0; c < 2; c++) { const d = b.getChannelData(c), o = out[c]; for (let i = 0; i < s.frames; i++) o[i] += d[i] * s.norm; } });
    return { sr: s.sr, data: out };
  }

  return {
    heal, unlock: () => heal(true), prepare, play, stop, setLevel, setTempo, duck, setMusic, setSfx, suspend, resume,
    sfxCollect,
    sfxCrash: () => { sfx('crash'); combo = 0; },
    sfxSwitch: side => sfx('tick', { pan: side ? 0.4 : -0.4, vol: 0.42, rate: side ? 1.08 : 1 }),
    sfxUi: () => sfx('click', { vol: 0.85 }),
    sfxToggle: () => sfx('toggle', { vol: 0.9 }),
    sfxPower: () => sfx('power', { rate: keyRate(), vol: 0.8 }),
    sfxGold: () => sfx('gold', { rate: keyRate(), vol: 0.75 }),
    sfxShield: () => sfx('shield', { vol: 0.75 }),
    sfxEvent: () => sfx('event', { vol: 0.7 }),
    sfxMission: () => sfx('mission', { rate: keyRate(), vol: 0.8 }),
    sfxLevel: () => sfx('level', { rate: keyRate(), vol: 0.75 }),
    sfxFever: () => sfx('fever', { rate: keyRate(), vol: 0.8 }),
    sfxSmash: () => sfx('smash', { vol: 0.7 }),
    sfxBark: () => sfx('bark', { vol: 0.9 }),
    resetCombo: () => { combo = 0; },
    get level() { return level; },
    debugStream, mixdown,
    _state: () => ({ ctx: ctx ? ctx.state : 'none', inst: inst && inst.id, want: want && want.id, level, tempo, ducked, needRebuild, voices,
      ready: Object.keys(songs).filter(k => songs[k].ready), rate: inst ? inst.srcs[0].playbackRate.value : null, time: ctx ? ctx.currentTime : 0 }),
    _ctx: () => ctx,
    _fx: () => { if (!fxData) buildFx(); return fxData; },
  };
})();

// ================= 乐曲合成器（纯 JS、零依赖；在后台 Worker 里运行，Worker 不可用时在主线程兜底）=================
// 带限振荡器（PolyBLEP）+ 双二阶滤波 + 指数包络 + 乒乓延迟 + 8 线 FDN 混响；所有音色参数沿用原来的 Web Audio 版本。
function SYNTH() {
  const TAU = Math.PI * 2, Q1 = 1.122;                     // Q1：Web Audio 低通默认 Q=1dB 对应的线性 Q
  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
  const rng = seed => { let s = seed >>> 0; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; };
  const WAVE = { sine: 0, triangle: 1, sawtooth: 2, square: 3, pulse: 4 };
  const panL = p => Math.cos((p + 1) * Math.PI / 4), panR = p => Math.sin((p + 1) * Math.PI / 4);

  function blep(t, dt) {
    if (t < dt) { t /= dt; return t + t - t * t - 1; }
    if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; }
    return 0;
  }
  function osc(w, ph, dt) {
    if (w === 0) return Math.sin(TAU * ph);
    if (w === 1) return 1 - 4 * Math.abs(ph - 0.5);
    if (w === 2) return 2 * ph - 1 - blep(ph, dt);
    if (w === 4) { let p3 = ph + 0.75; if (p3 >= 1) p3 -= 1; return (ph < 0.25 ? 1 : -1) + blep(ph, dt) - blep(p3, dt) + 0.5; }   // 25% 脉冲波（减掉直流）
    let p2 = ph + 0.5; if (p2 >= 1) p2 -= 1;
    return (ph < 0.5 ? 1 : -1) + blep(ph, dt) - blep(p2, dt);
  }
  function BQ(sr) { this.sr = sr; this.b0 = 1; this.b1 = this.b2 = this.a1 = this.a2 = 0; this.x1 = this.x2 = this.y1 = this.y2 = 0; }
  BQ.prototype.set = function (type, f, q) {          // type 0 低通 1 高通 2 带通
    const w = TAU * Math.min(f, this.sr * 0.45) / this.sr, cs = Math.cos(w), al = Math.sin(w) / (2 * q), d0 = 1 + al;
    let n0, n1, n2;
    if (type === 0) { n0 = (1 - cs) / 2; n1 = 1 - cs; n2 = n0; }
    else if (type === 1) { n0 = (1 + cs) / 2; n1 = -(1 + cs); n2 = n0; }
    else { n0 = al; n1 = 0; n2 = -al; }
    this.b0 = n0 / d0; this.b1 = n1 / d0; this.b2 = n2 / d0; this.a1 = -2 * cs / d0; this.a2 = (1 - al) / d0;
  };
  BQ.prototype.run = function (x) {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y; return y;
  };
  // 0.0001 → peak（a 秒）→ 0.0001（dec 秒），与 Web Audio 的 exponentialRamp 一致
  function Env(sr, a, peak, dec) {
    this.aS = Math.max(1, Math.round(a * sr)); this.dS = Math.max(1, Math.round(dec * sr));
    this.ka = Math.pow(peak / 1e-4, 1 / this.aS); this.kd = Math.pow(1e-4 / peak, 1 / this.dS);
    this.v = 1e-4; this.j = 0;
  }
  Env.prototype.next = function () { const j = this.j++; this.v *= j < this.aS ? this.ka : this.kd; return this.v; };

  // ---------- 作曲：16 小节 = A 段（主题 + 回应）+ B 段（抬高音区的新乐句，结尾停在属和弦上引回开头）----------
  function compose(cfg) {
    const r = rng(cfg.seed), R = cfg.rhythms, mel = new Array(256).fill(null);
    const l = cfg.scale.length, k7 = l / 7, lo = Math.round(5 * k7), hi = Math.round(14 * k7), step = Math.max(3, Math.round(4 * k7));
    let cur = Math.round(7 * k7) + Math.floor(r() * 3 * k7);
    const chordDegs = bar => { const p = bar >= 8 ? cfg.progB : cfg.prog, d = p[bar % 4]; return [d, d + 2, d + 4]; };
    const makeBar = (bar, rhythm) => {
      const ch = chordDegs(bar);
      for (let i = 0; i < 16; i++) {
        const v = rhythm[i];
        if (v === '.' || v === '-') continue;
        const strong = i % 4 === 0;                       // 强拍只用和弦音，弱拍允许经过音
        let cands = [];
        for (let n = cur - step; n <= cur + step; n++) {
          const isChord = ch.some(c => ((n - c) % l + l) % l === 0);
          if ((strong && !isChord) || n < lo || n > hi) continue;
          cands.push({ n, w: (isChord ? 3 : 1) / (1 + Math.abs(n - cur)) });
        }
        if (!cands.length) cands = [{ n: cur, w: 1 }];
        let tot = 0; for (const c of cands) tot += c.w;
        let x = r() * tot, pick = cands[0].n;
        for (const c of cands) { x -= c.w; if (x <= 0) { pick = c.n; break; } }
        let len = 1; while (i + len < 16 && rhythm[i + len] === '-') len++;
        mel[bar * 16 + i] = { n: pick, len };
        cur = pick;
      }
    };
    const copy = (from, to, shift = 0) => { for (let i = 0; i < 32; i++) { const m = mel[from * 16 + i]; mel[to * 16 + i] = m && { n: m.n + shift, len: m.len }; } };
    for (let b = 0; b < 4; b++) makeBar(b, R[b % R.length]);
    copy(0, 4);
    if (cfg.liftB) copy(2, 6, 2);
    else { cur = Math.round(9 * k7); for (let b = 6; b < 8; b++) makeBar(b, R[(b + 1) % R.length]); }
    cur = Math.round(9 * k7) + Math.floor(r() * 2);
    for (let b = 8; b < 12; b++) makeBar(b, R[(b + 2) % R.length]);
    copy(8, 12);
    makeBar(14, R[(cfg.seed + 1) % R.length]);
    makeBar(15, 'x---x-------....');
    return mel;
  }

  // ---------- 混响：半采样率运行的 8 线 FDN（预延迟 + 3 级全通扩散 + Hadamard 反馈 + 高频阻尼，RT60≈1.8 s）----------
  function reverb(S, L, R, N, sr) {
    const hs = sr / 2, M = (N >> 1) + 1, pre = Math.round(0.012 * hs), AG = 0.6, H = 0.35355339;
    const ad0 = Math.max(2, Math.round(142 * hs / 44100)), ad1 = Math.max(2, Math.round(107 * hs / 44100)), ad2 = Math.max(2, Math.round(379 * hs / 44100));
    const A0 = new Float32Array(ad0), A1 = new Float32Array(ad1), A2 = new Float32Array(ad2);
    let q0 = 0, q1 = 0, q2 = 0;
    const base = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617];
    const len = new Int32Array(8), off = new Int32Array(8), g = new Float64Array(8);
    let tot = 0;
    for (let k = 0; k < 8; k++) { len[k] = Math.round(base[k] * 1.25 * hs / 44100); off[k] = tot; tot += len[k]; g[k] = Math.pow(10, -3 * len[k] / (1.8 * hs)); }
    const buf = new Float32Array(tot), pos = new Int32Array(8), lp = new Float64Array(8), X = new Float64Array(8), Y = new Float64Array(8);
    const damp = 1 - Math.exp(-TAU * 4500 / hs);
    const oL = new Float32Array(M + 1), oR = new Float32Array(M + 1);
    for (let m = 0; m < M; m++) {
      const si = 2 * (m - pre);
      let s = si >= 0 && si + 1 < N ? (S[si] + S[si + 1]) * 0.5 : 0;
      let wd = A0[q0], w = s + AG * wd; s = wd - AG * w; A0[q0] = w; if (++q0 === ad0) q0 = 0;
      wd = A1[q1]; w = s + AG * wd; s = wd - AG * w; A1[q1] = w; if (++q1 === ad1) q1 = 0;
      wd = A2[q2]; w = s + AG * wd; s = wd - AG * w; A2[q2] = w; if (++q2 === ad2) q2 = 0;
      for (let k = 0; k < 8; k++) X[k] = buf[off[k] + pos[k]];
      oL[m] = X[0] - X[1] + X[2] - X[3] + X[4] - X[5] + X[6] - X[7];
      oR[m] = X[0] + X[1] - X[2] - X[3] + X[4] + X[5] - X[6] - X[7];
      const a0 = X[0] + X[1], a1 = X[0] - X[1], a2 = X[2] + X[3], a3 = X[2] - X[3], a4 = X[4] + X[5], a5 = X[4] - X[5], a6 = X[6] + X[7], a7 = X[6] - X[7];
      const b0 = a0 + a2, b1 = a1 + a3, b2 = a0 - a2, b3 = a1 - a3, b4 = a4 + a6, b5 = a5 + a7, b6 = a4 - a6, b7 = a5 - a7;
      Y[0] = b0 + b4; Y[1] = b1 + b5; Y[2] = b2 + b6; Y[3] = b3 + b7; Y[4] = b0 - b4; Y[5] = b1 - b5; Y[6] = b2 - b6; Y[7] = b3 - b7;
      for (let k = 0; k < 8; k++) {
        const l = (lp[k] += (Y[k] * H - lp[k]) * damp);
        buf[off[k] + pos[k]] = ((k & 1) ? -s : s) + l * g[k];
        if (++pos[k] === len[k]) pos[k] = 0;
      }
    }
    const G = REVERB_GAIN;
    for (let i = 0; i < N; i++) {
      const m = i >> 1, f = (i & 1) * 0.5;
      L[i] += (oL[m] + (oL[m + 1] - oL[m]) * f) * G;
      R[i] += (oR[m] + (oR[m + 1] - oR[m]) * f) * G;
    }
  }
  const REVERB_GAIN = 0.134;                 // 校准到与归一化卷积混响相同的响度（白噪声增益≈0.41）

  // ---------- 一条分轨 ----------
  function renderStem(cfg, stem, sr, sp, N, mel) {
    const L = new Float32Array(N), R = new Float32Array(N), S = new Float32Array(N);   // 干声左右 + 混响发送
    const DI = stem === 2 ? new Float32Array(N) : null;                                 // 乒乓延迟发送
    const SEND = [0.34, 0.34, 0.24, 0.32][stem] * (cfg.wet == null ? 1 : cfg.wet);
    let sent = false;
    const r = rng(cfg.seed * 31 + stem * 7 + 1);
    const nz = new Float32Array(65536); for (let i = 0; i < 65536; i++) nz[i] = r() * 2 - 1;
    const wA = WAVE[cfg.arpWave], wB = WAVE[cfg.bassWave], wL = WAVE[cfg.leadWave];
    const at = t => Math.round(t * sr);
    const D = cfg.drums;
    const deg = n => { const s = cfg.scale, l = s.length, o = Math.floor(n / l); return cfg.root + 12 * o + s[((n % l) + l) % l]; };
    const chordAt = bar => { const p = bar >= 8 ? cfg.progB : cfg.prog, d = p[bar % 4]; return [d, d + 2, d + 4].map(deg); };

    function noiseHit(t, type, f, q, a, peak, dec, pan, snd) {
      const s0 = at(t); if (s0 >= N) return;
      const e = new Env(sr, a, peak, dec), n = Math.min(N - s0, e.aS + e.dS);
      const bq = new BQ(sr); bq.set(type, f, q);
      const gl = pan ? panL(pan) : 1, gr = pan ? panR(pan) : 1, sv = snd ? SEND : 0;
      if (sv) sent = true;
      const o = (r() * 65536) | 0;
      for (let j = 0; j < n; j++) {
        const v = bq.run(nz[(o + j) & 65535]) * e.next(), i = s0 + j;
        L[i] += v * gl; R[i] += v * gr; S[i] += v * sv;
      }
    }
    function tone(t, w, f0, f1, sweep, a, peak, dec, snd) {
      const s0 = at(t); if (s0 >= N) return;
      const e = new Env(sr, a, peak, dec), n = Math.min(N - s0, e.aS + e.dS);
      const sw = Math.max(1, at(sweep)), k = Math.pow(f1 / f0, 1 / sw), sv = snd ? SEND : 0;
      if (sv) sent = true;
      let f = f0, ph = 0;
      for (let j = 0; j < n; j++) {
        if (j < sw) f *= k;
        const dt = f / sr, v = osc(w, ph, dt) * e.next(), i = s0 + j;
        ph += dt; if (ph >= 1) ph -= 1;
        L[i] += v; R[i] += v; S[i] += v * sv;
      }
    }
    const KIT = cfg.kit || 'std';
    const kick = KIT === 'soft' ? (t, v) => tone(t, 0, 120, 50, 0.12, 0.003, 0.7 * v, 0.4, false)
      : KIT === 'chip' ? (t, v) => tone(t, 1, 240, 50, 0.05, 0.0005, 0.8 * v, 0.14, false)
      : (t, v) => { tone(t, 0, 150, 44, 0.11, 0.002, 0.8 * v, 0.34, false); noiseHit(t, 1, 2500, Q1, 0.0005, 0.2 * v, 0.012, 0, false); };
    const snare = KIT === 'soft' ? (t, v) => { tone(t, 0, 1150, 1100, 0.01, 0.0005, 0.2 * v, 0.06, true); tone(t, 1, 575, 560, 0.01, 0.0005, 0.16 * v, 0.05, true); }   // 木鱼
      : KIT === 'chip' ? (t, v) => { noiseHit(t, 2, 3000, 0.6, 0.0005, 0.45 * v, 0.1, 0, true); tone(t, 3, 260, 140, 0.04, 0.0005, 0.1 * v, 0.05, true); }
      : (t, v) => { noiseHit(t, 1, 1400, Q1, 0.001, 0.34 * v, 0.17, 0, true); tone(t, 1, 220, 140, 0.08, 0.001, 0.28 * v, 0.09, true); };
    const hat = KIT === 'soft' ? (t, v, open) => noiseHit(t, 2, 7000, 1.2, 0.006, 0.07 * v, open ? 0.14 : 0.05, 0.3, false)   // 沙锤
      : KIT === 'chip' ? (t, v, open) => noiseHit(t, 1, 9500, Q1, 0.0005, 0.11 * v, open ? 0.09 : 0.02, 0.12, false)
      : (t, v, open) => noiseHit(t, 1, 7500, Q1, 0.001, 0.12 * v, open ? 0.17 : 0.035, 0.18, false);
    const crash = KIT === 'soft' ? t => { const f = mtof(cfg.root + 24); tone(t, 0, f, f, 0.01, 0.002, 0.07, 2.2, true); tone(t, 0, f * 2.76, f * 2.76, 0.01, 0.002, 0.03, 1.2, true); }   // 磬
      : KIT === 'chip' ? t => noiseHit(t, 1, 4000, Q1, 0.001, 0.14, 0.6, 0, true)
      : t => noiseHit(t, 1, 5200, Q1, 0.002, 0.17, 1.6, 0, true);
    const drop = KIT === 'soft' ? t => tone(t, 0, 80, 36, 0.6, 0.004, 0.3, 0.8, false)
      : KIT === 'chip' ? t => tone(t, 1, 200, 40, 0.5, 0.002, 0.35, 0.6, false)
      : t => tone(t, 0, 95, 32, 0.7, 0.004, 0.45, 0.8, false);
    function clap(t, v) {
      const s0 = at(t); if (s0 >= N) return;
      const n = Math.min(N - s0, at(0.2)), bq = new BQ(sr); bq.set(2, 1800, 1.2);
      const o = (r() * 65536) | 0, pk = 0.4 * v, b1 = at(0.012), b2 = at(0.024), bl = at(0.01), tl = Math.max(1, at(0.2) - b2 - bl);
      sent = true;
      for (let j = 0; j < n; j++) {
        const jj = j < b1 ? j : j < b2 ? j - b1 : j - b2;
        const e = jj < bl ? pk * Math.pow(0.05 / pk, jj / bl) : j < b2 ? 0.05 : 0.05 * Math.pow(2e-3, Math.min(1, (jj - bl) / tl));
        const x = bq.run(nz[(o + j) & 65535]) * e, i = s0 + j;
        L[i] += x; R[i] += x; S[i] += x * SEND;
      }
    }
    function riser(t, dur) {
      const s0 = at(t); if (s0 >= N) return;
      const nd = at(dur), n = Math.min(N - s0, nd), n97 = Math.max(1, nd * 0.97);
      const bq = new BQ(sr), o = (r() * 65536) | 0;
      sent = true;
      for (let j = 0; j < n; j++) {
        if ((j & 31) === 0) bq.set(2, 300 * Math.pow(7000 / 300, j / nd), 1.6);
        const e = j < n97 ? 1e-4 * Math.pow(1800, j / n97) : 0.18 * Math.max(0, 1 - (j - n97) / (nd - n97));
        const x = bq.run(nz[(o + j) & 65535]) * e, i = s0 + j;
        L[i] += x; R[i] += x; S[i] += x * SEND;
      }
    }
    const QB = Math.pow(10, 5 / 20);
    function bass(t, m, dur) {
      const s0 = at(t); if (s0 >= N) return;
      const e = new Env(sr, 0.004, 0.3, dur * 0.95), n = Math.min(N - s0, e.aS + e.dS);
      const f = mtof(m), d1 = f / sr, d2 = f / 2 / sr, sw = Math.max(1, at(dur)), bq = new BQ(sr), c0 = cfg.bassCut;
      let p1 = 0, p2 = 0;
      for (let j = 0; j < n; j++) {
        if ((j & 15) === 0) bq.set(0, j < sw ? c0 * Math.pow(140 / c0, j / sw) : 140, QB);
        const x = bq.run(osc(wB, p1, d1) + 0.6 * Math.sin(TAU * p2)) * e.next(), i = s0 + j;
        p1 += d1; if (p1 >= 1) p1 -= 1; p2 += d2; if (p2 >= 1) p2 -= 1;
        L[i] += x; R[i] += x;
      }
    }
    function ks(t, m, vol, pan) {
      const s0 = at(t); if (s0 >= N) return;
      const D = sr / mtof(m) - 0.5;
      let Li = Math.floor(D), fr = D - Li; if (fr < 0.2) { Li--; fr++; }
      const C = (1 - fr) / (1 + fr), buf = new Float32Array(Li), n = Math.min(N - s0, at(cfg.ksLen || 0.8));
      const o = (r() * 65536) | 0, br = cfg.ksBright || 0.6, fb = cfg.ksDecay || 0.995, gl = panL(pan), gr = panR(pan);
      let lp = 0, mean = 0;
      for (let j = 0; j < Li; j++) { lp += (nz[(o + j) & 65535] - lp) * br; buf[j] = lp; mean += lp; }   // 拨的那一下：磨圆一点的噪声
      mean /= Li; for (let j = 0; j < Li; j++) buf[j] -= mean;
      sent = true;
      let p = 0, last = 0, ax = 0, ay = 0;
      const fadeS = Math.min(n, at(0.03)), atkS = Math.max(1, at(0.0015));   // 1.5 ms 起音，避免咔哒声
      for (let j = 0; j < n; j++) {
        const v = buf[p], avg = 0.5 * (v + last); last = v;
        const ap = C * avg + ax - C * ay; ax = avg; ay = ap;
        buf[p] = ap * fb; if (++p === Li) p = 0;
        const x = v * vol * (j < atkS ? j / atkS : j > n - fadeS ? (n - j) / fadeS : 1), i = s0 + j;
        L[i] += x * gl; R[i] += x * gr; S[i] += x * SEND;
      }
    }
    function pluck(t, m, vol, pan) {
      if (cfg.arpWave === 'ks') return ks(t, m, vol * (cfg.ksVol || 1.6), pan);
      const s0 = at(t); if (s0 >= N) return;
      const e = new Env(sr, 0.002, vol, 0.18), n = Math.min(N - s0, e.aS + e.dS);
      const d = mtof(m) / sr, bq = new BQ(sr), sw = at(0.16), gl = panL(pan), gr = panR(pan);
      sent = true;
      let ph = 0;
      for (let j = 0; j < n; j++) {
        if ((j & 15) === 0) bq.set(0, j < sw ? 4000 * Math.pow(0.125, j / sw) : 500, Q1);
        const x = bq.run(osc(wA, ph, d)) * e.next(), i = s0 + j;
        ph += d; if (ph >= 1) ph -= 1;
        L[i] += x * gl; R[i] += x * gr; S[i] += x * SEND;
      }
    }
    // 铺底的“呼吸感”：跟着底鼓位置压低和弦垫（setTargetAtTime 的逐采样模拟）
    let P = null;
    if (stem === 0) {
      P = new Float32Array(N);
      const ev = [];
      for (let s = 0; s < 256 + 32; s++) {
        const i = s & 15, bar = (s >> 4) % 16;
        if (D.kick[i] === 'x' && !(bar === 15 && i >= 12)) ev.push([at(s * sp), 0.5, 0.004], [at(s * sp + 0.03), 1, sp * 0.9]);
      }
      let v = 1, tg = 1, c = 0, k = 0;
      for (let i = 0; i < N; i++) {
        while (k < ev.length && ev[k][0] <= i) { tg = ev[k][1]; c = 1 - Math.exp(-1 / (ev[k][2] * sr)); k++; }
        v += (tg - v) * c; P[i] = v;
      }
    }
    function pad(t, notes, dur, vol) {
      const s0 = at(t); if (s0 >= N) return;
      // 线性起音 + 长释放：相邻和弦交叉淡化，小节线上不再出现“断气”
      const aS = Math.max(1, at(dur * 0.12)), hS = at(dur * 0.9), eS = at(dur + 0.6), n = Math.min(N - s0, eS);
      const kd = Math.pow(1e-4 / vol, 1 / (eS - hS));
      const nv = notes.length * 2, ph = new Float64Array(nv), dt = new Float64Array(nv);
      notes.forEach((m, k) => {
        dt[2 * k] = mtof(m) * Math.pow(2, -9 / 1200) / sr; dt[2 * k + 1] = mtof(m) * Math.pow(2, 9 / 1200) / sr;
        ph[2 * k] = r(); ph[2 * k + 1] = r();
      });
      const bl = new BQ(sr), br = new BQ(sr); bl.set(0, 1400, Q1); br.set(0, 1400, Q1);
      const g1 = panL(-0.45), g2 = panR(-0.45);              // 左偏声部 L=g1 R=g2，右偏声部反过来
      sent = true;
      let e = 0;
      for (let j = 0; j < n; j++) {
        let a = 0, b = 0;
        for (let v = 0; v < nv; v += 2) {
          let p = ph[v], d = dt[v]; a += 2 * p - 1 - blep(p, d); p += d; if (p >= 1) p -= 1; ph[v] = p;
          p = ph[v + 1]; d = dt[v + 1]; b += 2 * p - 1 - blep(p, d); p += d; if (p >= 1) p -= 1; ph[v + 1] = p;
        }
        e = j < aS ? vol * j / aS : j < hS ? vol : e * kd;
        const yl = bl.run(a * g1 + b * g2) * e, yr = br.run(a * g2 + b * g1) * e, i = s0 + j, pm = P ? P[i] : 1;
        L[i] += yl * pm; R[i] += yr * pm; S[i] += (yl + yr) * 0.5 * SEND;
      }
    }
    const C7 = Math.pow(2, 7 / 1200), LB = cfg.leadBright || 1;
    function lead(t, m, dur, vol) {
      const s0 = at(t); if (s0 >= N) return;
      const aS = Math.max(1, at(0.012)), hS = Math.max(aS + 1, at(Math.max(0.013, dur * 0.7))), eS = Math.max(hS + 1, at(dur + 0.1));
      const n = Math.min(N - s0, eS), ka = Math.pow(vol / 1e-4, 1 / aS), kd = Math.pow(1e-4 / vol, 1 / (eS - hS));
      const f = mtof(m), sw = at(Math.max(0.05, dur)), bq = new BQ(sr);
      let p1 = r(), p2 = r(), e = 1e-4, d1 = 0, d2 = 0;
      sent = true;
      for (let j = 0; j < n; j++) {
        const i = s0 + j;
        if ((j & 15) === 0) {
          bq.set(0, (j < sw ? 4800 * Math.pow(1700 / 4800, j / sw) : 1700) * LB, Q1);
          const vib = Math.pow(2, 8 / 1200 * Math.sin(TAU * 5.3 * i / sr));      // 5.3 Hz、±8 音分的颤音
          d1 = f * vib * C7 / sr; d2 = f * vib / C7 / sr;
        }
        e = j < aS ? e * ka : j < hS ? vol : e * kd;
        const x = bq.run(osc(wL, p1, d1) + osc(wL, p2, d2)) * e;
        p1 += d1; if (p1 >= 1) p1 -= 1; p2 += d2; if (p2 >= 1) p2 -= 1;
        L[i] += x; R[i] += x; S[i] += x * SEND; DI[i] += x;
      }
    }
    const arp = (i, t, ch, vol, up) => {
      const idx = cfg.arpOrder[i % cfg.arpOrder.length];
      pluck(t, ch[idx % 3] + 12 * Math.floor(idx / 3) + up, vol * (cfg.arpVol || 1), i % 2 ? 0.28 : -0.28);
    };
    const bassNote = (ch, bp) => {
      let m = ch[0] - 12; while (m > 52) m -= 12; while (m < 40) m += 12;            // 贝斯固定在 E2–E3，手机外放也听得见
      return m + (bp === 'o' ? 12 : 0) + (bp === '5' ? 7 : 0);
    };

    for (let s = 0; s < 256; s++) {
      const bar = s >> 4, i = s & 15, B = bar >= 8;
      const t = s * sp + ((i & 1) ? sp * (cfg.swing || 0) : 0);
      const ch = chordAt(bar);
      const brk = bar === 15 && i >= 12;                    // 段落末尾留一个小空拍
      const arpOn = cfg.arpPat[i % cfg.arpPat.length] !== '.';
      if (stem === 0) {
        if (i === 0 && cfg.padVol !== 0) pad(t, B ? ch.map(n => n - 12).concat(ch[0]) : ch.map(n => n - 12), sp * 16, cfg.padVol || 0.05);
        if (i % 2 === 0 && arpOn) arp(i, t, ch, 0.06, 0);
        if (D.hat[i] === 'x') hat(t, 0.55, false);
      } else if (stem === 1) {
        if (!brk && D.kick[i] === 'x') kick(t, 1);
        const bp = ((B && cfg.bassPatB) || cfg.bassPat)[i];
        if (!brk && bp !== '.') bass(t, bassNote(ch, bp), sp * 1.6);
        if (i % 2 === 1 && arpOn) arp(i, t, ch, 0.06, 0);
        if (D.hat[i] === 'o') hat(t, 0.8, true);
      } else if (stem === 2) {
        if (D.snare[i] === 'x') (cfg.clap ? clap : snare)(t, 1);
        if (D.snare[i] === 'g') snare(t, 0.35);
        if (bar === 7 && i >= 12) snare(t, 0.5 + (i - 12) * 0.15);
        if (bar === 15 && i >= 8) snare(t, 0.3 + (i - 8) * 0.09);
        if (s === 0 || s === 128) crash(t);
        const note = mel[s];
        if (note) lead(t, deg(note.n) + (cfg.leadOct || 0), sp * note.len * 0.92, cfg.leadVol);
      } else {
        if (D.hat[i] === '.') hat(t, 0.42, false);
        if (arpOn) arp(i, t, ch, 0.038, 12);
        if (KIT !== 'soft' && (s === 7 * 16 || s === 15 * 16)) riser(t, sp * 16);
        if (s === 128) drop(t);
      }
    }

    if (DI) {                                               // 乒乓延迟（附点八分，反馈 0.3，3 kHz 低通）
      const D3 = Math.round(sp * 3 * sr), bl = new Float32Array(D3), br = new Float32Array(D3);
      const c = 1 - Math.exp(-TAU * 3000 / sr), gl = panL(-0.6), gr = panR(-0.6);
      let p = 0, lpv = 0;
      for (let i = 0; i < N; i++) {
        const ol = bl[p], orr = br[p];
        bl[p] = DI[i] + 0.3 * orr;
        lpv += (ol - lpv) * c; br[p] = lpv;
        if (++p === D3) p = 0;
        const yl = ol * 0.26, yr = orr * 0.26;
        L[i] += yl * gl + yr * gr; R[i] += yl * gr + yr * gl; S[i] += (yl + yr) * SEND;
      }
    }
    if (sent) reverb(S, L, R, N, sr);
    return [L, R];
  }

  function renderSong(cfg, sr) {
    const stepF = Math.round(sr * 60 / cfg.bpm / 4), sp = stepF / sr;      // 16 分音符 = 整数个采样，循环严丝合缝
    const loopF = stepF * 256, tailF = Math.round(sr * 2.5), N = loopF + tailF;
    const mel = compose(cfg), stems = [];
    for (let k = 0; k < 4; k++) {
      const [L, R] = renderStem(cfg, k, sr, sp, N, mel);
      for (let i = 0; i < tailF; i++) { L[i] += L[loopF + i]; R[i] += R[loopF + i]; }   // 尾巴叠回开头，循环无缝
      stems.push([L.subarray(0, loopF), R.subarray(0, loopF)]);
    }
    let peak = 0;                                           // 按“全部分轨叠加”的峰值做响度归一化
    for (let c = 0; c < 2; c++) {
      const a = stems[0][c], b = stems[1][c], d = stems[2][c], e = stems[3][c];
      for (let i = 0; i < loopF; i++) { const v = a[i] + b[i] + d[i] + e[i]; if (v > peak) peak = v; else if (-v > peak) peak = -v; }
    }
    return { stems, loopF, peak };
  }
  return { renderSong, reverb, _test: { osc, BQ, Env } };
}

// ================= 五张地图各自的原创曲风（霓虹电子 / 手绘原声 / 动画片头 / 五声古风 / 8-bit）=================
// 鼓型字符串：16 格 = 1 小节。x 击打，o 开镲，g 鬼音，. 休止
// prog / progB：A 段 / B 段的和弦级数（音阶内的三和弦）；pent：吃晶石音效用的五声音阶
const SONGS = {
  // 霓虹都市：明亮的 synth-pop，A 小调，四拍底鼓
  neon: {
    bpm: 132, root: 57, scale: [0, 2, 3, 5, 7, 8, 10], prog: [0, 5, 2, 6], progB: [5, 6, 0, 4], seed: 7, pent: [0, 3, 5, 7, 10],
    drums: { kick: 'x...x...x...x...', snare: '....x.......x..g', hat: '..x...x...x...x.' },
    bassPat: 'x.xo.xx.x.xo.xxo', bassPatB: 'xoxo.xxoxoxo.xxo', bassWave: 'sawtooth', bassCut: 1100,
    arpPat: 'xxxxxxxxxxxxxxxx', arpOrder: [0, 1, 2, 3, 2, 1], arpWave: 'square',
    leadWave: 'square', leadVol: 0.075, leadOct: 0, liftB: true,
    rhythms: ['x.x.x-x.x---x.x.', 'x-x.x.x---x.x.x.', 'x.x.x-x.x.x.x---', 'x---x.x.x-x.x...'],
  },
  // 涂鸦本：轻快的原声小品，C 大调，带摇摆；尤克里里似的拨弦 + 拍手
  sketch: {
    bpm: 116, root: 60, scale: [0, 2, 4, 5, 7, 9, 11], prog: [0, 4, 5, 3], progB: [3, 4, 5, 4], seed: 1207, swing: 0.2, pent: [0, 2, 4, 7, 9],
    drums: { kick: 'x.....x...x.....', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.' },
    bassPat: 'x...x.o...x.5...', bassWave: 'triangle', bassCut: 900,
    arpPat: 'x.xxx.xx', arpOrder: [0, 1, 2, 1, 3, 2], arpWave: 'ks', ksDecay: 0.992, ksLen: 0.5, ksBright: 0.7,
    leadWave: 'triangle', leadVol: 0.11, leadOct: 0, liftB: false, clap: true,
    rhythms: ['x.x.x---x.x.x---', 'x---x.x.x.x-----', 'x.x.x.x.x---x.x.', 'x-x.x---x.x.x---'],
  },
  // 晴空之上：明亮的动画片头曲风格，A 大调，八度跳的贝斯 + 16 分琶音
  anime: {
    bpm: 148, root: 57, scale: [0, 2, 4, 5, 7, 9, 11], prog: [3, 4, 2, 5], progB: [5, 3, 0, 4], seed: 4242, pent: [0, 2, 4, 7, 9],
    drums: { kick: 'x.....x.x...x...', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.xo' },
    bassPat: 'xoxoxoxoxoxoxoxo', bassPatB: 'xoxoxoxoxoxox.xo', bassWave: 'sawtooth', bassCut: 1300,
    arpPat: 'xxxxxxxxxxxxxxxx', arpOrder: [0, 1, 2, 3, 2, 1], arpWave: 'square',
    leadWave: 'sawtooth', leadVol: 0.085, leadOct: 0, liftB: true,
    rhythms: ['x.x.x-x.x---x.x.', 'x-x.x.x-x---x.x.', 'x.x.x.x.x-x-x---', 'x---x.x.x.x.x...'],
  },
  // 水墨山水：五声音阶的古风小调（D 宫）；古筝似的拨弦 + 笛子似的长音，木鱼、沙锤代替军鼓和镲
  ink: {
    bpm: 100, root: 50, scale: [0, 2, 4, 7, 9], prog: [0, 3, 4, 1], progB: [3, 4, 0, 1], seed: 808, pent: [0, 2, 4, 7, 9],
    kit: 'soft', wet: 1.25, padVol: 0.035,
    drums: { kick: 'x.......x.x.....', snare: '...x.....x....x.', hat: '..x...x...x...x.' },
    bassPat: 'x.......x...5...', bassWave: 'sine', bassCut: 500,
    arpPat: 'x.x.xx.x', arpOrder: [0, 1, 2, 3, 4, 5, 4, 3], arpWave: 'ks', ksDecay: 0.997, ksLen: 1.1, ksBright: 0.55,
    leadWave: 'sine', leadVol: 0.085, leadOct: 12, liftB: false,
    rhythms: ['x---x-x-x-------', 'x.x.x---x---x---', 'x-------x.x.x---', 'x---x---x-x-x---'],
  },
  // 像素原野：8-bit 风格的轻快小曲，G 大调；25% 脉冲波主旋律 + 方波琶音 + 三角波贝斯，几乎不加混响
  pixel: {
    bpm: 150, root: 55, scale: [0, 2, 4, 5, 7, 9, 11], prog: [0, 3, 4, 0], progB: [5, 3, 1, 4], seed: 3131, pent: [0, 2, 4, 7, 9],
    kit: 'chip', wet: 0.35, padVol: 0,
    drums: { kick: 'x...x...x...x...', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.' },
    bassPat: 'x.x.x.x.x.x.x.x.', bassPatB: 'xoxox.x.xoxox.x.', bassWave: 'triangle', bassCut: 2400,
    arpPat: 'xxxxxxxxxxxxxxxx', arpOrder: [0, 1, 2], arpWave: 'square', arpVol: 2,
    leadWave: 'pulse', leadVol: 0.06, leadOct: 0, leadBright: 1.6, liftB: true,
    rhythms: ['x.x.x.x-x.x.x---', 'x-x.x.x.x---x.x.', 'x.x.x---x.x.x.x.', 'x---x-x-x.x.x---'],
  },
};
