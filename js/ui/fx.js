// 화면 효과: <canvas> 파티클, 화면 흔들림, 플래시, 비네트, 컷인 텍스트.
import { G } from '../core/game.js';
import { tweens, Ease } from '../core/tween.js';

let canvas = null;
let c2d = null;
const particles = [];
const MAX_PARTICLES = 360;
let shakeT = 0;
let shakeDur = 0;
let shakeAmp = 0;
let flashEl = null;
let vignetteEl = null;
let edgePulseEl = null;
let edgePulse = 0;
let edgePulseRate = 0;
let edgePulseT = 0;

const COLORS = { ink: '#111', paper: '#f3ead8', rose: '#c3173f', gold: '#d4a63a', wine: '#6e1028' };

export function initFx(cv) {
  canvas = cv;
  c2d = cv.getContext('2d');
  const overlay = document.getElementById('overlay-root');
  flashEl = document.createElement('div');
  flashEl.className = 'fx-flash';
  vignetteEl = document.createElement('div');
  vignetteEl.className = 'fx-vignette';
  edgePulseEl = document.createElement('div');
  edgePulseEl.className = 'fx-edge';
  overlay.prepend(edgePulseEl);
  overlay.prepend(vignetteEl);
  overlay.prepend(flashEl);
}

function reduced() {
  return !!G.settings?.reduceMotion;
}

export function updateFx(dt) {
  if (!c2d) return;
  const s = dt / 1000;
  c2d.clearRect(0, 0, 1920, 1080);
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    if (p.life <= 0) {
      particles.splice(i, 1);
      continue;
    }
    p.vy += p.g * s;
    p.vx *= 1 - p.drag * s;
    p.vy *= 1 - p.drag * s;
    p.x += p.vx * s;
    p.y += p.vy * s;
    p.rot += p.vr * s;
    const a = Math.min(1, p.life / p.fade);
    drawParticle(p, a);
  }
  // 화면 흔들림
  const root = G.sceneRoot;
  if (root) {
    if (shakeT > 0) {
      shakeT -= dt;
      const k = Math.max(0, shakeT / shakeDur);
      const amp = shakeAmp * k * k;
      root.style.transform = `translate(${(Math.random() * 2 - 1) * amp}px, ${(Math.random() * 2 - 1) * amp}px)`;
      if (shakeT <= 0) root.style.transform = '';
    }
  }
  // 가장자리 맥동(심장 박동)
  if (edgePulseEl) {
    if (edgePulseRate > 0) {
      edgePulseT += dt;
      const period = 60000 / edgePulseRate;
      const ph = (edgePulseT % period) / period;
      const beat = Math.max(0, Math.sin(ph * Math.PI * 2)) ** 6 + 0.6 * Math.max(0, Math.sin((ph - 0.18) * Math.PI * 2)) ** 8;
      edgePulse = 0.25 + beat * 0.75;
      edgePulseEl.style.opacity = String(edgePulse * edgePulseIntensity);
    } else if (edgePulse > 0) {
      edgePulse = Math.max(0, edgePulse - dt / 400);
      edgePulseEl.style.opacity = String(edgePulse * edgePulseIntensity);
    }
  }
}
let edgePulseIntensity = 0.8;

function drawParticle(p, a) {
  c2d.save();
  c2d.globalAlpha = a;
  c2d.translate(p.x, p.y);
  c2d.rotate(p.rot);
  const r = p.size;
  switch (p.type) {
    case 'chip': {
      c2d.scale(1, 0.35 + 0.65 * Math.abs(Math.cos(p.rot * 1.7)));
      c2d.fillStyle = p.color || COLORS.rose;
      c2d.strokeStyle = COLORS.ink;
      c2d.lineWidth = 3;
      c2d.beginPath();
      c2d.arc(0, 0, r, 0, Math.PI * 2);
      c2d.fill();
      c2d.stroke();
      c2d.fillStyle = COLORS.paper;
      c2d.beginPath();
      c2d.arc(0, 0, r * 0.55, 0, Math.PI * 2);
      c2d.fill();
      c2d.setLineDash([4, 4]);
      c2d.strokeStyle = p.color || COLORS.rose;
      c2d.beginPath();
      c2d.arc(0, 0, r * 0.8, 0, Math.PI * 2);
      c2d.stroke();
      break;
    }
    case 'sparkle': {
      c2d.fillStyle = p.color || COLORS.gold;
      c2d.beginPath();
      for (let i = 0; i < 8; i++) {
        const rr = i % 2 === 0 ? r : r * 0.28;
        const ang = (i / 8) * Math.PI * 2;
        c2d.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
      }
      c2d.closePath();
      c2d.fill();
      break;
    }
    case 'bubble': {
      c2d.strokeStyle = p.color || '#fff6d8';
      c2d.lineWidth = 2.5;
      c2d.beginPath();
      c2d.arc(0, 0, r, 0, Math.PI * 2);
      c2d.stroke();
      c2d.fillStyle = 'rgba(255,255,255,.5)';
      c2d.beginPath();
      c2d.arc(-r * 0.35, -r * 0.35, r * 0.25, 0, Math.PI * 2);
      c2d.fill();
      break;
    }
    case 'shard': {
      c2d.fillStyle = p.color || COLORS.paper;
      c2d.strokeStyle = COLORS.ink;
      c2d.lineWidth = 2.5;
      c2d.beginPath();
      c2d.moveTo(-r, -r * 0.6);
      c2d.lineTo(r, -r * 0.2);
      c2d.lineTo(-r * 0.2, r);
      c2d.closePath();
      c2d.fill();
      c2d.stroke();
      break;
    }
    case 'petal': {
      c2d.fillStyle = p.color || COLORS.rose;
      c2d.strokeStyle = COLORS.ink;
      c2d.lineWidth = 2;
      c2d.beginPath();
      c2d.ellipse(0, 0, r, r * 0.55, 0, 0, Math.PI * 2);
      c2d.fill();
      c2d.stroke();
      break;
    }
    case 'ring': {
      c2d.strokeStyle = p.color || COLORS.gold;
      c2d.lineWidth = Math.max(1, 10 * a);
      c2d.beginPath();
      c2d.arc(0, 0, r * (1 + (1 - a) * 3), 0, Math.PI * 2);
      c2d.stroke();
      break;
    }
    default: {
      c2d.fillStyle = p.color || COLORS.paper;
      c2d.beginPath();
      c2d.arc(0, 0, r, 0, Math.PI * 2);
      c2d.fill();
    }
  }
  c2d.restore();
}

/** 파티클 방출. opts: {x,y,type,count,speed,spread,angle,gravity,life,size,color,drag} */
export function emit(opts) {
  const count = Math.round((opts.count ?? 20) * (reduced() ? 0.35 : 1));
  for (let i = 0; i < count; i++) {
    if (particles.length >= MAX_PARTICLES) particles.shift();
    const ang = (opts.angle ?? -Math.PI / 2) + (Math.random() - 0.5) * (opts.spread ?? Math.PI * 2);
    const sp = (opts.speed ?? 400) * (0.45 + Math.random() * 0.75);
    const life = (opts.life ?? 1200) * (0.6 + Math.random() * 0.6);
    const colors = opts.colors;
    particles.push({
      type: opts.type || 'dot',
      x: opts.x + (Math.random() - 0.5) * (opts.jitter ?? 0),
      y: opts.y + (Math.random() - 0.5) * (opts.jitterY ?? opts.jitter ?? 0),
      vx: Math.cos(ang) * sp,
      vy: Math.sin(ang) * sp,
      g: opts.gravity ?? 900,
      drag: opts.drag ?? 0.6,
      rot: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * (opts.spin ?? 8),
      life,
      fade: Math.min(life, opts.fade ?? 400),
      size: (opts.size ?? 10) * (0.7 + Math.random() * 0.6),
      color: colors ? colors[Math.floor(Math.random() * colors.length)] : opts.color,
    });
  }
}

export function clearParticles() {
  particles.length = 0;
}

export function shake(amp = 14, dur = 380) {
  if (!G.settings?.shake || reduced()) return;
  shakeAmp = amp;
  shakeDur = dur;
  shakeT = dur;
}

export function flash(color = 'rgba(255,255,255,.85)', dur = 420) {
  if (!flashEl) return;
  flashEl.style.background = color;
  const peak = reduced() ? 0.35 : 1;
  return tweens.to({ duration: dur, ease: 'easeOutCubic', realTime: true, update: (e) => (flashEl.style.opacity = String(peak * (1 - e))) });
}

export function vignette(color = 'rgba(195,23,63,.75)', dur = 700) {
  if (!vignetteEl) return;
  vignetteEl.style.setProperty('--vig', color);
  return tweens.to({ duration: dur, ease: 'easeOutCubic', realTime: true, update: (e) => (vignetteEl.style.opacity = String(1 - e)) });
}

/** 라인 근접 시 화면 가장자리 맥동. bpm=0이면 끔 */
export function setEdgePulse(bpm, intensity = 0.8) {
  edgePulseRate = reduced() ? 0 : bpm;
  edgePulseIntensity = intensity;
  if (bpm > 0 && reduced()) edgePulseEl.style.opacity = String(0.35 * intensity);
}

/** 컷인 텍스트(예: "HOUSE BROKE", "소매 속 에이스!") */
export async function cutIn(text, opts = {}) {
  const overlay = document.getElementById('overlay-root');
  const el = document.createElement('div');
  el.className = 'cutin ' + (opts.className || '');
  const band = document.createElement('div');
  band.className = 'cutin-band';
  const t = document.createElement('div');
  t.className = 'cutin-text';
  t.textContent = text;
  band.appendChild(t);
  if (opts.sub) {
    const s = document.createElement('div');
    s.className = 'cutin-sub';
    s.textContent = opts.sub;
    band.appendChild(s);
  }
  el.appendChild(band);
  overlay.appendChild(el);
  const hold = opts.hold ?? 700;
  const slam = !!opts.slam;
  await tweens.to({
    duration: slam ? 260 : 320,
    ease: slam ? Ease.easeOutBack : Ease.easeOutCubic,
    realTime: true,
    update: (e) => {
      band.style.transform = `scaleY(${Math.min(1, e * 1.3)})`;
      t.style.transform = slam ? `scale(${2.6 - 1.6 * e}) rotate(${-4 * (1 - e) - 3}deg)` : `translateX(${(1 - e) * 600}px)`;
      el.style.opacity = String(Math.min(1, e * 2));
    },
  });
  if (slam) {
    shake(22, 420);
  }
  await tweens.wait(hold, { realTime: true });
  await tweens.to({
    duration: 260,
    ease: Ease.easeInCubic,
    realTime: true,
    update: (e) => {
      el.style.opacity = String(1 - e);
      if (!slam) t.style.transform = `translateX(${-e * 600}px)`;
    },
  });
  el.remove();
}
