// Duo Dash — 原创程序化配乐引擎（Web Audio，全部实时合成，无外部音频文件）
// 每张地图有自己的速度、调式、和弦进行、音色和鼓型；随分数提升逐层加入乐器。
'use strict';

const Music = (() => {
  let ctx = null, master, musicBus, sfxBus, delayIn, noiseBuf;
  let cfg = null, timer = null, step = 0, nextTime = 0, playing = false;
  let level = 0;            // 0 菜单（轻）  1 开局  2 中段  3 高潮
  let melody = [];          // 预生成的 8 小节旋律（每格 16 分音符，null 为休止）
  let musicOn = true, sfxOn = true;
  let tempo = 1;            // 速度倍率（慢动作道具会把它调低）

  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

  function init() {
    if (ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4;
    master = ctx.createGain(); master.gain.value = 0.9;
    master.connect(comp); comp.connect(ctx.destination);
    musicBus = ctx.createGain(); musicBus.gain.value = musicOn ? 0.5 : 0; musicBus.connect(master);
    sfxBus = ctx.createGain(); sfxBus.gain.value = sfxOn ? 0.75 : 0; sfxBus.connect(master);

    // 乒乓延迟（给主旋律加空间感）
    delayIn = ctx.createGain(); delayIn.gain.value = 1;
    const dl = ctx.createDelay(1.0), dr = ctx.createDelay(1.0);
    const fb = ctx.createGain(); fb.gain.value = 0.32;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3200;
    const out = ctx.createGain(); out.gain.value = 0.28;
    dl.delayTime.value = 0.3; dr.delayTime.value = 0.3;
    delayIn.connect(dl); dl.connect(lp); lp.connect(dr); dr.connect(fb); fb.connect(dl);
    if (ctx.createStereoPanner) {
      const pl = ctx.createStereoPanner(); pl.pan.value = -0.6;
      const pr = ctx.createStereoPanner(); pr.pan.value = 0.6;
      dl.connect(pl); dr.connect(pr); pl.connect(out); pr.connect(out);
    } else { dl.connect(out); dr.connect(out); }
    out.connect(musicBus);
    Music._delays = [dl, dr];

    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }

  // iOS 需要在用户手势中解锁音频
  function unlock() {
    init();
    if (!ctx) return;
    if (ctx.state !== 'running') ctx.resume();
    const b = ctx.createBuffer(1, 1, 22050), s = ctx.createBufferSource();
    s.buffer = b; s.connect(ctx.destination); s.start(0);
  }

  // ---------- 乐器 ----------
  function env(g, t, a, peak, dec, sus = 0.0001) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(Math.max(sus, 0.0001), t + a + dec);
  }
  function noise(t, dur) {
    const s = ctx.createBufferSource(); s.buffer = noiseBuf;
    s.start(t, Math.random() * 0.5, dur + 0.05); return s;
  }
  function kick(t, v = 1) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    env(g, t, 0.002, 0.9 * v, 0.32);
    o.connect(g); g.connect(musicBus); o.start(t); o.stop(t + 0.4);
  }
  function snare(t, v = 1) {
    const n = noise(t, 0.2), f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = 'highpass'; f.frequency.value = 1400;
    env(g, t, 0.001, 0.38 * v, 0.16);
    n.connect(f); f.connect(g); g.connect(musicBus);
    const o = ctx.createOscillator(), g2 = ctx.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(220, t); o.frequency.exponentialRampToValueAtTime(140, t + 0.08);
    env(g2, t, 0.001, 0.3 * v, 0.09);
    o.connect(g2); g2.connect(musicBus); o.start(t); o.stop(t + 0.15);
  }
  function clap(t, v = 1) {
    const f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = 'bandpass'; f.frequency.value = 1800; f.Q.value = 1.2;
    f.connect(g); g.connect(musicBus);
    g.gain.setValueAtTime(0.0001, t);
    [0, 0.012, 0.024].forEach(o => {
      g.gain.setValueAtTime(0.4 * v, t + o); g.gain.exponentialRampToValueAtTime(0.05, t + o + 0.01);
    });
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    noise(t, 0.22).connect(f);
  }
  function hat(t, v = 1, open = false) {
    const n = noise(t, open ? 0.2 : 0.05), f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = 'highpass'; f.frequency.value = 7500;
    env(g, t, 0.001, 0.14 * v, open ? 0.16 : 0.035);
    n.connect(f); f.connect(g); g.connect(musicBus);
  }
  function bass(t, m, dur, wave, cutoff = 900) {
    const o = ctx.createOscillator(), o2 = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = wave; o2.type = 'sine';
    o.frequency.value = mtof(m); o2.frequency.value = mtof(m - 12);
    f.type = 'lowpass'; f.Q.value = 6;
    f.frequency.setValueAtTime(cutoff, t); f.frequency.exponentialRampToValueAtTime(140, t + dur);
    env(g, t, 0.004, 0.32, dur * 0.95);
    o.connect(f); o2.connect(f); f.connect(g); g.connect(musicBus);
    o.start(t); o2.start(t); o.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
  }
  function lead(t, m, dur, wave, vol = 0.12, send = true) {
    const g = ctx.createGain(), f = ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.setValueAtTime(5200, t); f.frequency.exponentialRampToValueAtTime(1800, t + dur);
    [-7, 7].forEach(det => {
      const o = ctx.createOscillator(); o.type = wave; o.frequency.value = mtof(m); o.detune.value = det;
      o.connect(f); o.start(t); o.stop(t + dur + 0.1);
    });
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.setValueAtTime(vol, t + dur * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.08);
    f.connect(g); g.connect(musicBus); if (send) g.connect(delayIn);
  }
  function pluck(t, m, vol, wave, bus) {
    const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
    o.type = wave; o.frequency.value = mtof(m);
    f.type = 'lowpass'; f.frequency.setValueAtTime(4200, t); f.frequency.exponentialRampToValueAtTime(500, t + 0.15);
    env(g, t, 0.002, vol, 0.17);
    o.connect(f); f.connect(g); g.connect(bus || musicBus);
    o.start(t); o.stop(t + 0.25);
  }
  function pad(t, notes, dur, vol = 0.045) {
    const f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = 'lowpass'; f.frequency.value = 1300;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.25);
    g.gain.setValueAtTime(vol, t + dur * 0.8);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    notes.forEach(m => [-10, 10].forEach(det => {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = det;
      o.connect(f); o.start(t); o.stop(t + dur + 0.05);
    }));
    f.connect(g); g.connect(musicBus);
  }

  // ---------- 作曲 ----------
  function rng(seed) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }; }
  function deg(n) { const s = cfg.scale, o = Math.floor(n / s.length); return cfg.root + 12 * o + s[((n % s.length) + s.length) % s.length]; }
  function chordOf(bar) { const d = cfg.prog[bar % cfg.prog.length]; return [d, d + 2, d + 4]; }

  // 原创旋律：按小节节奏型 + 和弦音优先 + 级进走向，固定种子生成，前 4 小节为主题，后 4 小节为变奏
  function compose() {
    const r = rng(cfg.seed);
    const rhythms = cfg.rhythms;
    melody = new Array(128).fill(null);
    let cur = 7 + Math.floor(r() * 3);
    const makeBar = (bar, rhythm) => {
      const ch = chordOf(bar);
      for (let i = 0; i < 16; i++) {
        const v = rhythm[i];
        if (v === '.' || v === '-') continue;
        // 强拍选和弦音，弱拍允许经过音
        const strong = i % 4 === 0;
        let cands = [];
        for (let n = cur - 4; n <= cur + 4; n++) {
          const isChord = ch.some(c => ((n - c) % 7 + 7) % 7 === 0);
          if (strong && !isChord) continue;
          if (n < 5 || n > 14) continue;
          cands.push({ n, w: (isChord ? 3 : 1) / (1 + Math.abs(n - cur)) });
        }
        if (!cands.length) cands = [{ n: cur, w: 1 }];
        let tot = cands.reduce((a, c) => a + c.w, 0), x = r() * tot;
        let pick = cands[0].n;
        for (const c of cands) { x -= c.w; if (x <= 0) { pick = c.n; break; } }
        let len = 1; while (i + len < 16 && rhythm[i + len] === '-') len++;
        melody[bar * 16 + i] = { n: pick, len };
        cur = pick;
      }
    };
    // A 段
    for (let b = 0; b < 4; b++) makeBar(b, rhythms[b % rhythms.length]);
    // A' 段：前两小节重复主题；后两小节要么把主题上移三度，要么重新生成一个新的结尾
    for (let i = 0; i < 32; i++) melody[64 + i] = melody[i] && { ...melody[i] };
    if (cfg.liftB) {
      for (let i = 32; i < 64; i++) melody[64 + i] = melody[i] && { n: melody[i].n + 2, len: melody[i].len };
    } else {
      cur = 9;
      for (let b = 6; b < 8; b++) makeBar(b, rhythms[(b + 1) % rhythms.length]);
    }
  }

  function scheduleStep(s, t) {
    const sp = 60 / (cfg.bpm * tempo) / 4;            // 16 分音符时长
    const i = s % 16, bar = Math.floor(s / 16);
    const L = level;
    const swing = (i % 2 === 1) ? sp * (cfg.swing || 0) : 0;
    t += swing;
    const ch = chordOf(bar).map(deg);

    // 鼓
    const D = cfg.drums;
    if (L >= 1 && D.kick[i] === 'x') kick(t);
    if (L >= 2 && D.snare[i] === 'x') (cfg.clap ? clap : snare)(t);
    if (L >= 2 && D.snare[i] === 'g') snare(t, 0.35);
    if (D.hat[i] === 'x') hat(t, L === 0 ? 0.5 : 1);
    if (D.hat[i] === 'o' && L >= 1) hat(t, 0.8, true);
    if (L >= 3 && D.hat[i] === '.' ) hat(t, 0.45);
    if (L >= 2 && bar % 8 === 7 && i >= 12) snare(t, 0.5 + (i - 12) * 0.15);

    // 贝斯
    if (L >= 1) {
      const bp = cfg.bassPat[i];
      if (bp !== '.') {
        const root = ch[0] - 24 + (bp === 'o' ? 12 : 0) + (bp === '5' ? 7 : 0);
        bass(t, root, sp * 1.6, cfg.bassWave, cfg.bassCut);
      }
    }
    // 琶音
    const arpOn = L === 0 ? (i % 2 === 0) : true;
    if (arpOn && cfg.arpPat[i % cfg.arpPat.length] !== '.') {
      const idx = cfg.arpOrder[i % cfg.arpOrder.length];
      const n = ch[idx % 3] + 12 * Math.floor(idx / 3) + (L >= 3 ? 12 : 0);
      pluck(t, n, L === 0 ? 0.05 : 0.07, cfg.arpWave);
    }
    // 铺底和弦
    if (i === 0) pad(t, ch.map(n => n - 12), sp * 16 + 0.05, L === 0 ? 0.05 : 0.04);
    // 主旋律
    if (L >= 2) {
      const note = melody[s % 128];
      if (note) lead(t, deg(note.n) + (cfg.leadOct || 0), sp * note.len * 0.92, cfg.leadWave, cfg.leadVol || 0.1);
    }
  }

  function tick() {
    if (!playing || !ctx) return;
    const sp = 60 / (cfg.bpm * tempo) / 4;
    while (nextTime < ctx.currentTime + 0.15) {
      scheduleStep(step, nextTime);
      nextTime += sp; step++;
    }
  }

  function play(mapCfg, lvl = 0) {
    init(); if (!ctx) return;
    const changed = cfg !== mapCfg;
    cfg = mapCfg; level = lvl;
    if (Music._delays) Music._delays.forEach(d => d.delayTime.setValueAtTime(60 / cfg.bpm * 0.75, ctx.currentTime));
    if (changed || !playing) {
      compose();
      if (!playing || changed) { step = 0; nextTime = ctx.currentTime + 0.06; }
    }
    musicBus.gain.cancelScheduledValues(ctx.currentTime);
    musicBus.gain.setValueAtTime(musicOn ? 0.5 : 0, ctx.currentTime);
    playing = true;
    if (!timer) timer = setInterval(tick, 25);
  }
  function setLevel(l) { level = l; }
  function stop(fade = 0.4) {
    if (!ctx) return;
    playing = false;
    musicBus.gain.cancelScheduledValues(ctx.currentTime);
    musicBus.gain.setValueAtTime(musicBus.gain.value, ctx.currentTime);
    musicBus.gain.linearRampToValueAtTime(0, ctx.currentTime + fade);
  }

  // ---------- 音效 ----------
  let combo = 0;
  function sfxCollect(side) {
    if (!ctx || !sfxOn) return;
    const t = ctx.currentTime;
    const sc = cfg ? cfg.scale : [0, 2, 4, 7, 9];
    const base = (cfg ? cfg.root : 60) + 12;
    const k = combo++ % 8;
    const m = base + 12 * Math.floor(k / sc.length) + sc[k % sc.length] + (side ? 7 : 0);
    pluck(t, m + 12, 0.22, 'square', sfxBus);
    pluck(t + 0.05, m + 19, 0.12, 'triangle', sfxBus);
  }
  function sfxCrash() {
    if (!ctx || !sfxOn) return;
    const t = ctx.currentTime;
    const n = noise(t, 0.7), f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = 'lowpass'; f.frequency.setValueAtTime(5000, t); f.frequency.exponentialRampToValueAtTime(120, t + 0.6);
    env(g, t, 0.003, 0.7, 0.6);
    n.connect(f); f.connect(g); g.connect(sfxBus);
    const o = ctx.createOscillator(), g2 = ctx.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(320, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.5);
    env(g2, t, 0.003, 0.3, 0.5);
    o.connect(g2); g2.connect(sfxBus); o.start(t); o.stop(t + 0.6);
    combo = 0;
  }
  function sfxSwitch() {
    if (!ctx || !sfxOn) return;
    const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(900, t); o.frequency.exponentialRampToValueAtTime(1500, t + 0.05);
    env(g, t, 0.001, 0.06, 0.05);
    o.connect(g); g.connect(sfxBus); o.start(t); o.stop(t + 0.08);
  }
  function sfxUi() {
    if (!ctx || !sfxOn) return;
    const t = ctx.currentTime;
    pluck(t, 84, 0.12, 'triangle', sfxBus);
  }
  function resetCombo() { combo = 0; }
  function setTempo(m) { tempo = m; }

  // 创意模式音效
  function arp(notes, gap, wave, vol) {
    if (!ctx || !sfxOn) return;
    const t = ctx.currentTime;
    notes.forEach((m, i) => pluck(t + i * gap, m, vol, wave, sfxBus));
  }
  const sfxPower = () => arp([72, 76, 79, 84], 0.05, 'square', 0.16);
  const sfxGold = () => arp([84, 88, 91, 96, 100], 0.035, 'triangle', 0.2);
  const sfxShield = () => arp([91, 79, 91], 0.06, 'triangle', 0.2);
  const sfxEvent = () => arp([76, 71, 76, 71], 0.11, 'square', 0.12);
  const sfxMission = () => arp([67, 72, 76, 79, 84, 88], 0.06, 'triangle', 0.18);
  function sfxFever() {
    if (!ctx || !sfxOn) return;
    const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(880, t + 0.5);
    f.type = 'lowpass'; f.frequency.setValueAtTime(400, t); f.frequency.exponentialRampToValueAtTime(6000, t + 0.5);
    env(g, t, 0.01, 0.25, 0.6);
    o.connect(f); f.connect(g); g.connect(sfxBus); o.start(t); o.stop(t + 0.7);
    arp([72, 76, 79, 84, 88, 91], 0.045, 'square', 0.12);
  }
  // 合成的小狗叫声："汪！"
  function sfxBark() {
    if (!ctx || !sfxOn) return;
    const t = ctx.currentTime;
    [0, 0.17].forEach((d, i) => {
      const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(i ? 520 : 600, t + d); o.frequency.exponentialRampToValueAtTime(i ? 300 : 340, t + d + 0.11);
      f.type = 'bandpass'; f.frequency.value = 1100; f.Q.value = 2.5;
      env(g, t + d, 0.008, 0.5, 0.12);
      o.connect(f); f.connect(g); g.connect(sfxBus); o.start(t + d); o.stop(t + d + 0.16);
      const n = noise(t + d, 0.08), nf = ctx.createBiquadFilter(), ng = ctx.createGain();
      nf.type = 'bandpass'; nf.frequency.value = 1800; env(ng, t + d, 0.002, 0.18, 0.06);
      n.connect(nf); nf.connect(ng); ng.connect(sfxBus);
    });
  }
  function sfxSmash() {
    if (!ctx || !sfxOn) return;
    const t = ctx.currentTime, n = noise(t, 0.15), f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = 'bandpass'; f.frequency.value = 2500; env(g, t, 0.002, 0.4, 0.12);
    n.connect(f); f.connect(g); g.connect(sfxBus);
    pluck(t, 96, 0.12, 'square', sfxBus);
  }

  function setMusic(on) { musicOn = on; if (ctx) musicBus.gain.setValueAtTime(on && playing ? 0.5 : 0, ctx.currentTime); }
  function setSfx(on) { sfxOn = on; if (ctx) sfxBus.gain.setValueAtTime(on ? 0.75 : 0, ctx.currentTime); }
  function suspend() { if (ctx && ctx.state === 'running') ctx.suspend(); }
  function resume() { if (ctx && ctx.state !== 'running') ctx.resume(); }

  // 仅用于开发时录制试听
  function debugStream() { init(); const d = ctx.createMediaStreamDestination(); master.connect(d); return d.stream; }

  return { debugStream, unlock, play, stop, setLevel, sfxCollect, sfxCrash, sfxSwitch, sfxUi, resetCombo, setTempo, sfxPower, sfxGold, sfxShield, sfxEvent, sfxMission, sfxFever, sfxSmash, sfxBark, setMusic, setSfx, suspend, resume,
    get level() { return level; } };
})();

// ---------- 五张地图各自的曲风 ----------
// 鼓型字符串：16 格 = 1 小节。x 击打，o 开镲，g 鬼音，. 休止
const SONGS = {
  // 霓虹都市：明亮的 synth-pop，A 小调，四拍底鼓
  neon: {
    bpm: 132, root: 57, scale: [0, 2, 3, 5, 7, 8, 10], prog: [0, 5, 2, 6], seed: 7,
    drums: { kick: 'x...x...x...x...', snare: '....x.......x..g', hat: '..x...x...x...x.' },
    bassPat: 'x.xo.xx.x.xo.xxo', bassWave: 'sawtooth', bassCut: 1100,
    arpPat: 'xxxxxxxxxxxxxxxx', arpOrder: [0, 1, 2, 3, 2, 1], arpWave: 'square',
    leadWave: 'square', leadVol: 0.09, leadOct: 12, liftB: true,
    rhythms: ['x.x.x-x.x---x.x.', 'x-x.x.x---x.x.x.', 'x.x.x-x.x.x.x---', 'x---x.x.x-x.x...'],
  },
  // 深海航道：带摇摆的 chillwave，D 多利亚
  ocean: {
    bpm: 112, root: 50, scale: [0, 2, 3, 5, 7, 9, 10], prog: [0, 3, 6, 4], seed: 21, swing: 0.18,
    drums: { kick: 'x.....x...x.....', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.xo' },
    bassPat: 'x.....x.o.x...5.', bassWave: 'triangle', bassCut: 700,
    arpPat: 'x.xx', arpOrder: [0, 2, 4, 1, 3, 5], arpWave: 'triangle',
    leadWave: 'triangle', leadVol: 0.14, leadOct: 12, liftB: false,
    rhythms: ['x---x.x-----x.x.', 'x.x.x---x-------', 'x---x---x.x.x---', 'x.x.x.x.x-------'],
  },
  // 落日沙丘：E 弗里几亚 + 律动鼓，带一点异域感
  desert: {
    bpm: 124, root: 52, scale: [0, 1, 4, 5, 7, 8, 10], prog: [0, 1, 0, 6], seed: 99,
    drums: { kick: 'x..x..x...x..x..', snare: '....x..g....x...', hat: 'x.xxx.xxx.xxx.xx' },
    bassPat: 'x..x..o...x..5..', bassWave: 'square', bassCut: 800,
    arpPat: 'x.x.x.x.', arpOrder: [0, 1, 2, 4], arpWave: 'sawtooth',
    leadWave: 'sawtooth', leadVol: 0.08, leadOct: 12, liftB: false, clap: true,
    rhythms: ['x-x.x---x.x.x---', 'x.x-x.x-x---x...', 'x---x.x.x-x-x...', 'x.x.x.x.x---x---'],
  },
  // 极光雪原：C 利底亚，空灵大调，晶莹的琶音
  snow: {
    bpm: 120, root: 60, scale: [0, 2, 4, 6, 7, 9, 11], prog: [0, 4, 5, 3], seed: 314,
    drums: { kick: 'x.......x.x.....', snare: '....x.......x...', hat: '..x...x...x...x.' },
    bassPat: 'x.......x.o.....', bassWave: 'sine', bassCut: 600,
    arpPat: 'xxxxxxxxxxxxxxxx', arpOrder: [0, 2, 4, 5, 4, 2], arpWave: 'triangle',
    leadWave: 'sine', leadVol: 0.16, leadOct: 12, liftB: true,
    rhythms: ['x---x---x.x.x---', 'x.x.x---x-------', 'x---x.x-x---x.x.', 'x-------x---x---'],
  },
  // 星际穿梭：高速电子，F# 小调，16 分贝斯
  space: {
    bpm: 145, root: 54, scale: [0, 2, 3, 5, 7, 8, 11], prog: [0, 5, 3, 4], seed: 2048,
    drums: { kick: 'x...x...x...x...', snare: '....x.......x.gx', hat: 'xxoxxxoxxxoxxxox' },
    bassPat: 'xxoxxxoxxxoxxxox', bassWave: 'sawtooth', bassCut: 1400,
    arpPat: 'xxxxxxxxxxxxxxxx', arpOrder: [0, 1, 2, 3, 4, 5, 4, 3], arpWave: 'square',
    leadWave: 'sawtooth', leadVol: 0.08, leadOct: 12, liftB: true,
    rhythms: ['x.x.x.x.x.x.x-x.', 'x-x-x.x.x.x.x---', 'x.x.x-x.x.x.x.x.', 'x---x.x.x.x.x---'],
  },
};
