// 오디오: 효과음은 파일 없이 WebAudio로 합성. BGM은 assets/audio/bgm_*.mp3가 있으면 재생하고,
// 없으면 WebAudio로 만든 라운지 재즈풍 루프(워킹 베이스 + 일렉 피아노 코드)로 대체. 씬 전환 시 크로스페이드.
// iOS 정책: 첫 사용자 입력(타이틀 첫 탭)에서 unlock()으로 컨텍스트를 연다.
import { AUDIO } from '../assets/manifest.js';

let ctx = null;
let master = null;
let sfxBus = null;
let bgmBus = null;
let noiseBuf = null;
const settings = { bgm: 0.55, sfx: 0.8 };
const lastPlayed = {};

export function applySettings(s) {
  settings.bgm = s.bgm ?? settings.bgm;
  settings.sfx = s.sfx ?? settings.sfx;
  if (!ctx) return;
  sfxBus.gain.setTargetAtTime(settings.sfx, ctx.currentTime, 0.05);
  bgmBus.gain.setTargetAtTime(settings.bgm * 0.6, ctx.currentTime, 0.05);
}

export function isUnlocked() {
  return !!ctx && ctx.state === 'running';
}

export function unlock() {
  try {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.9;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 4;
      master.connect(comp);
      comp.connect(ctx.destination);
      sfxBus = ctx.createGain();
      bgmBus = ctx.createGain();
      sfxBus.connect(master);
      bgmBus.connect(master);
      applySettings(settings);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1.5, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume();
    if (pendingBgm) {
      const n = pendingBgm;
      pendingBgm = null;
      playBgm(n);
    }
  } catch (e) {
    ctx = null;
  }
}

// ───────── 합성 도구 ─────────
function env(g, t, a, peak, d, sustain = 0.0001) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0001, sustain), t + a + d);
}

function tone({ f = 440, f2 = null, type = 'sine', t = 0, a = 0.005, d = 0.2, v = 0.3, out = sfxBus, detune = 0, pan = 0 }) {
  const now = ctx.currentTime + t;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, now);
  if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), now + a + d);
  o.detune.value = detune;
  env(g, now, a, v, d);
  let node = g;
  if (pan && ctx.createStereoPanner) {
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    g.connect(p);
    node = p;
  }
  o.connect(g);
  node.connect(out);
  o.start(now);
  o.stop(now + a + d + 0.05);
}

function noise({ t = 0, a = 0.002, d = 0.15, v = 0.3, filter = 'bandpass', f = 2000, f2 = null, q = 1, out = sfxBus }) {
  const now = ctx.currentTime + t;
  const s = ctx.createBufferSource();
  s.buffer = noiseBuf;
  const fl = ctx.createBiquadFilter();
  fl.type = filter;
  fl.frequency.setValueAtTime(f, now);
  if (f2) fl.frequency.exponentialRampToValueAtTime(f2, now + a + d);
  fl.Q.value = q;
  const g = ctx.createGain();
  env(g, now, a, v, d);
  s.connect(fl);
  fl.connect(g);
  g.connect(out);
  s.start(now, Math.random() * 0.5);
  s.stop(now + a + d + 0.05);
}

const SFX = {
  button: () => {
    tone({ f: 660, f2: 520, type: 'triangle', d: 0.07, v: 0.18 });
    noise({ d: 0.03, v: 0.08, f: 4000 });
  },
  tick: () => tone({ f: 1800, type: 'square', d: 0.02, v: 0.05 }),
  blip: (o = {}) => {
    const base = o.voice === 'rose' ? 230 : o.voice === 'cat' ? 520 : 340;
    tone({ f: base * (0.95 + Math.random() * 0.1), type: o.voice === 'rose' ? 'sine' : 'triangle', a: 0.004, d: 0.05, v: o.voice === 'rose' ? 0.09 : 0.06 });
  },
  flip: () => {
    noise({ d: 0.07, v: 0.22, f: 3000, f2: 1200, q: 0.8 });
    tone({ f: 900, f2: 1400, type: 'triangle', d: 0.05, v: 0.05 });
  },
  slide: () => noise({ a: 0.02, d: 0.16, v: 0.16, filter: 'lowpass', f: 2400, f2: 600 }),
  place: () => {
    noise({ d: 0.05, v: 0.25, filter: 'lowpass', f: 1200 });
    tone({ f: 140, f2: 90, d: 0.08, v: 0.15 });
  },
  swap: () => {
    noise({ a: 0.01, d: 0.09, v: 0.16, f: 1800, f2: 3200, q: 1.4 });
  },
  lift: () => noise({ a: 0.03, d: 0.12, v: 0.1, filter: 'highpass', f: 1500 }),
  chip: () => {
    for (let i = 0; i < 3; i++) {
      tone({ f: 2400 + Math.random() * 1600, type: 'triangle', t: i * 0.045, d: 0.06, v: 0.08 });
      noise({ t: i * 0.045, d: 0.03, v: 0.06, f: 6000, q: 3 });
    }
  },
  slowmo: () => {
    tone({ f: 300, f2: 90, type: 'sawtooth', a: 0.05, d: 0.6, v: 0.06 });
    noise({ a: 0.1, d: 0.6, v: 0.08, filter: 'lowpass', f: 800, f2: 200 });
  },
  bust: () => {
    tone({ f: 120, f2: 40, type: 'sine', a: 0.005, d: 0.5, v: 0.55 });
    noise({ d: 0.45, v: 0.35, filter: 'lowpass', f: 900, f2: 120 });
    tone({ f: 220, f2: 80, type: 'sawtooth', d: 0.3, v: 0.08 });
  },
  blackjack: () => {
    [523, 659, 784, 1047, 1319].forEach((f, i) => tone({ f, type: 'triangle', t: i * 0.07, d: 0.5, v: 0.14 }));
    [1568, 2093].forEach((f, i) => tone({ f, type: 'sine', t: 0.35 + i * 0.05, d: 0.6, v: 0.06 }));
  },
  overkill: () => {
    const seq = [[392, 0], [392, 0.12], [392, 0.24], [523, 0.36], [659, 0.6], [784, 0.84]];
    seq.forEach(([f, t]) => {
      tone({ f, type: 'sawtooth', t, a: 0.01, d: 0.22, v: 0.1 });
      tone({ f: f / 2, type: 'square', t, a: 0.01, d: 0.2, v: 0.05 });
    });
    [523, 659, 784, 1047].forEach((f) => tone({ f, type: 'triangle', t: 1.0, a: 0.02, d: 1.2, v: 0.08 }));
    noise({ t: 1.0, d: 0.8, v: 0.12, filter: 'highpass', f: 5000 });
  },
  win: () => [659, 784, 988].forEach((f, i) => tone({ f, type: 'triangle', t: i * 0.1, d: 0.35, v: 0.14 })),
  lose: () => [330, 294, 220].forEach((f, i) => tone({ f, type: 'sine', t: i * 0.16, d: 0.5, v: 0.16 })),
  draw: () => [440, 440].forEach((f, i) => tone({ f, type: 'triangle', t: i * 0.18, d: 0.25, v: 0.12 })),
  trick: () => {
    noise({ a: 0.01, d: 0.22, v: 0.2, f: 900, f2: 5000, q: 1.2 });
    [1568, 2093, 2637].forEach((f, i) => tone({ f, type: 'sine', t: 0.12 + i * 0.05, d: 0.25, v: 0.06 }));
  },
  trickGain: () => [880, 1175, 1568].forEach((f, i) => tone({ f, type: 'triangle', t: i * 0.06, d: 0.18, v: 0.09 })),
  rip: () => {
    noise({ a: 0.01, d: 0.3, v: 0.35, filter: 'bandpass', f: 1200, f2: 3500, q: 0.6 });
    noise({ t: 0.08, a: 0.005, d: 0.15, v: 0.2, filter: 'highpass', f: 3000 });
  },
  mirror: () => [1760, 2217, 2637].forEach((f, i) => tone({ f, type: 'sine', t: i * 0.04, d: 0.4, v: 0.06 })),
  shield: () => {
    tone({ f: 330, f2: 660, type: 'triangle', a: 0.02, d: 0.3, v: 0.12 });
    tone({ f: 495, f2: 990, type: 'sine', a: 0.02, d: 0.35, v: 0.08 });
  },
  pop: () => tone({ f: 500, f2: 900, type: 'sine', d: 0.08, v: 0.15 }),
  snap: () => noise({ d: 0.04, v: 0.3, f: 3000, q: 2 }),
  stamp: () => {
    tone({ f: 90, f2: 45, a: 0.003, d: 0.35, v: 0.6 });
    noise({ d: 0.2, v: 0.35, filter: 'lowpass', f: 700 });
    tone({ f: 180, f2: 120, type: 'square', d: 0.12, v: 0.06 });
  },
  whoosh: () => noise({ a: 0.12, d: 0.35, v: 0.18, filter: 'bandpass', f: 400, f2: 2400, q: 0.7 }),
  clue: () => {
    [784, 988, 1175, 1568].forEach((f, i) => tone({ f, type: 'triangle', t: i * 0.09, d: 0.45, v: 0.1 }));
    noise({ t: 0.3, d: 0.6, v: 0.05, filter: 'highpass', f: 6000 });
  },
  rankup: () => {
    [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone({ f, type: 'square', t: i * 0.08, d: 0.18, v: 0.06 }));
    tone({ f: 1047, type: 'triangle', t: 0.6, d: 0.9, v: 0.12 });
  },
  slotSpin: () => {
    for (let i = 0; i < 16; i++) tone({ f: 900 + (i % 2) * 200, type: 'square', t: i * 0.07 * (1 + i * 0.04), d: 0.02, v: 0.03 });
  },
  slotStop: () => {
    noise({ d: 0.05, v: 0.3, filter: 'lowpass', f: 1500 });
    tone({ f: 200, f2: 120, d: 0.08, v: 0.2 });
  },
  jackpot: () => {
    for (let i = 0; i < 14; i++) tone({ f: [1047, 1319, 1568, 2093][i % 4], type: 'square', t: i * 0.07, d: 0.12, v: 0.05 });
    SFX.chip();
    setTimeout(() => ctx && SFX.chip(), 250);
    setTimeout(() => ctx && SFX.chip(), 500);
  },
  heart: (v = 1) => {
    tone({ f: 70, f2: 45, a: 0.005, d: 0.14, v: 0.45 * v });
    tone({ f: 62, f2: 40, t: 0.18, a: 0.005, d: 0.16, v: 0.32 * v });
  },
};

export function sfx(name, opts) {
  if (!ctx || ctx.state !== 'running' || settings.sfx <= 0) return;
  const fn = SFX[name];
  if (!fn) return;
  // 같은 효과음이 한 프레임에 몰리지 않게
  const now = performance.now();
  if (lastPlayed[name] && now - lastPlayed[name] < (name === 'blip' ? 30 : 25)) return;
  lastPlayed[name] = now;
  try {
    fn(opts);
  } catch (e) {
    /* 오디오 실패는 게임을 멈추지 않는다 */
  }
}

// ───────── 심장 박동 (버스트 직전) ─────────
let heartTimer = 0;
let heartBpm = 0;
export function heartbeat(on, bpm = 84) {
  if (!on) {
    heartBpm = 0;
    clearTimeout(heartTimer);
    heartTimer = 0;
    return;
  }
  const was = heartBpm;
  heartBpm = bpm;
  if (was) return;
  const beat = () => {
    if (!heartBpm) return;
    sfx('heart', 1);
    heartTimer = setTimeout(beat, 60000 / heartBpm);
  };
  beat();
}

// ───────── BGM ─────────
const FILE = { table: 'bgm_table', lounge: 'bgm_lounge', ending: 'bgm_ending', title: 'bgm_lounge' };
const buffers = {};
const missing = new Set();
let current = null; // { name, gain, stop() }
let pendingBgm = null;

async function loadBuffer(key) {
  if (buffers[key]) return buffers[key];
  if (missing.has(key)) return null;
  const url = AUDIO[key];
  if (!url) {
    missing.add(key);
    return null;
  }
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(String(res.status));
    const arr = await res.arrayBuffer();
    const buf = await new Promise((resolve, reject) => {
      const p = ctx.decodeAudioData(arr, resolve, reject);
      if (p && p.then) p.then(resolve, reject);
    });
    buffers[key] = buf;
    return buf;
  } catch (e) {
    missing.add(key);
    return null;
  }
}

export function playBgm(name) {
  if (!ctx) {
    pendingBgm = name;
    return;
  }
  if (current && current.name === name) return;
  const token = {};
  playBgm.token = token;
  const prev = current;
  const gain = ctx.createGain();
  gain.gain.value = 0.0001;
  gain.connect(bgmBus);
  const ch = { name, gain, stop: () => {} };
  current = ch;
  if (prev) fadeOut(prev);
  (async () => {
    const buf = await loadBuffer(FILE[name] || 'bgm_lounge');
    if (playBgm.token !== token) return;
    if (buf) {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.connect(gain);
      src.start();
      ch.stop = () => {
        try {
          src.stop(ctx.currentTime + 1.3);
        } catch (e) {
          /* 이미 멈춤 */
        }
      };
    } else {
      ch.stop = startSynth(name, gain);
    }
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(1, ctx.currentTime + 1.2);
  })();
}

function fadeOut(ch) {
  const t = ctx.currentTime;
  ch.gain.gain.cancelScheduledValues(t);
  ch.gain.gain.setValueAtTime(Math.max(0.0001, ch.gain.gain.value), t);
  ch.gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
  setTimeout(() => {
    ch.stop();
    ch.gain.disconnect();
  }, 1400);
}

export function stopBgm() {
  if (!ctx || !current) return;
  fadeOut(current);
  current = null;
}

// ───────── 합성 재즈 루프 ─────────
// 코드 진행(루트 MIDI, 코드 구성음 반음 간격)
const N = (m) => 440 * Math.pow(2, (m - 69) / 12);
const CH = {
  m7: [0, 3, 7, 10],
  dom7: [0, 4, 7, 10],
  maj7: [0, 4, 7, 11],
  m7b5: [0, 3, 6, 10],
  m6: [0, 3, 7, 9],
};
const SONGS = {
  // 라운지: Dm7 G7 Cmaj7 A7 | Dm7 G7 Em7 A7  (88bpm)
  lounge: { bpm: 88, drums: true, prog: [[50, 'm7'], [43, 'dom7'], [48, 'maj7'], [45, 'dom7'], [50, 'm7'], [43, 'dom7'], [52, 'm7'], [45, 'dom7']] },
  // 테이블: 마이너, 긴장감  Am7 D7 Gmaj7 Cmaj7 | F#m7b5 B7 Em6 Em6 (92bpm)
  table: { bpm: 92, drums: true, prog: [[45, 'm7'], [50, 'dom7'], [43, 'maj7'], [48, 'maj7'], [42, 'm7b5'], [47, 'dom7'], [40, 'm6'], [40, 'm6']] },
  // 엔딩: 느리고 성긴 피아노  Fmaj7 Em7 Dm7 Cmaj7 (72bpm)
  ending: { bpm: 72, drums: false, prog: [[41, 'maj7'], [40, 'm7'], [38, 'm7'], [48, 'maj7'], [41, 'maj7'], [40, 'm7'], [43, 'dom7'], [48, 'maj7']] },
  // 타이틀: 라운지 진행, 드럼 없이
  title: { bpm: 80, drums: false, prog: [[50, 'm7'], [43, 'dom7'], [48, 'maj7'], [45, 'dom7']] },
};

function startSynth(name, out) {
  const song = SONGS[name] || SONGS.lounge;
  const beat = 60 / song.bpm;
  let bar = 0;
  let beatIdx = 0;
  let next = ctx.currentTime + 0.1;
  const swing = beat * 0.66;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 2600;
  filter.connect(out);
  const bus = filter;
  const schedule = () => {
    while (next < ctx.currentTime + 0.4) {
      const [root, kind] = song.prog[bar % song.prog.length];
      const iv = CH[kind];
      const [nextRoot] = song.prog[(bar + 1) % song.prog.length];
      const t = next - ctx.currentTime;
      // 워킹 베이스: 1-3-5-접근음
      const walk = [root, root + iv[1], root + iv[2], nextRoot + (Math.random() < 0.5 ? 1 : -1)];
      const bn = walk[beatIdx] - 12;
      bassNote(N(bn), t, beat * 0.9, bus, song.drums ? 0.32 : 0.22);
      // 일렉 피아노 컴핑: 2박 엇박, 4박(혹은 1박 길게)
      if (song.drums) {
        if (beatIdx === 1 || (beatIdx === 3 && Math.random() < 0.6)) epChord(root + 12, iv, t + swing, beat * 0.7, bus, 0.07);
        if (beatIdx === 0 && Math.random() < 0.3) epChord(root + 12, iv, t, beat * 1.6, bus, 0.05);
      } else if (beatIdx === 0) {
        epChord(root + 12, iv, t, beat * 3.6, bus, 0.08);
      } else if (beatIdx === 2 && Math.random() < 0.5) {
        // 성긴 멜로디 한 음
        const m = root + 24 + iv[1 + Math.floor(Math.random() * 3)];
        epNote(N(m), t, beat * 1.5, bus, 0.05);
      }
      // 브러시 + 라이드
      if (song.drums) {
        ride(t, bus, beatIdx % 2 ? 0.05 : 0.035);
        if (beatIdx % 2 === 1) ride(t + swing, bus, 0.025);
        if (beatIdx === 1 || beatIdx === 3) brush(t, bus);
        if (beatIdx === 0 && bar % 2 === 0) kick(t, bus);
      }
      next += beat;
      beatIdx++;
      if (beatIdx >= 4) {
        beatIdx = 0;
        bar++;
      }
    }
  };
  schedule();
  const id = setInterval(schedule, 100);
  return () => {
    clearInterval(id);
    setTimeout(() => filter.disconnect(), 1500);
  };
}

function bassNote(f, t, d, out, v) {
  const now = ctx.currentTime + t;
  const o = ctx.createOscillator();
  o.type = 'triangle';
  o.frequency.value = f;
  const o2 = ctx.createOscillator();
  o2.type = 'sine';
  o2.frequency.value = f / 2;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(v, now + 0.015);
  g.gain.exponentialRampToValueAtTime(v * 0.4, now + 0.12);
  g.gain.exponentialRampToValueAtTime(0.0001, now + d);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 700;
  o.connect(lp);
  o2.connect(lp);
  lp.connect(g);
  g.connect(out);
  o.start(now);
  o2.start(now);
  o.stop(now + d + 0.05);
  o2.stop(now + d + 0.05);
}

function epNote(f, t, d, out, v) {
  const now = ctx.currentTime + t;
  const o = ctx.createOscillator();
  o.type = 'sine';
  o.frequency.value = f;
  const m = ctx.createOscillator(); // 벨 같은 배음(FM)
  m.frequency.value = f * 2;
  const mg = ctx.createGain();
  mg.gain.setValueAtTime(f * 0.6, now);
  mg.gain.exponentialRampToValueAtTime(1, now + 0.4);
  m.connect(mg);
  mg.connect(o.frequency);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(v, now + 0.01);
  g.gain.exponentialRampToValueAtTime(v * 0.5, now + 0.25);
  g.gain.exponentialRampToValueAtTime(0.0001, now + d);
  o.connect(g);
  g.connect(out);
  o.start(now);
  m.start(now);
  o.stop(now + d + 0.05);
  m.stop(now + d + 0.05);
}

function epChord(root, iv, t, d, out, v) {
  // 루트 생략 보이싱(3·5·7 + 9)
  const notes = [iv[1], iv[2], iv[3], 14].map((x) => root + x);
  notes.forEach((n, i) => epNote(N(n), t + i * 0.008, d, out, v));
}

function ride(t, out, v) {
  noise({ t, a: 0.002, d: 0.18, v, filter: 'highpass', f: 7000, q: 0.5, out });
}
function brush(t, out) {
  noise({ t, a: 0.02, d: 0.16, v: 0.05, filter: 'bandpass', f: 2500, q: 0.6, out });
}
function kick(t, out) {
  tone({ f: 90, f2: 45, t, a: 0.003, d: 0.2, v: 0.18, out });
}
