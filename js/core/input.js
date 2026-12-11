// 입력 통합: 마우스/터치(포인터 이벤트), 키보드, 휠, 스와이프, 길게 누르기/우클릭 툴팁.
import { toLogical } from './scale.js';

const handlers = { key: new Set(), wheel: new Set(), swipe: new Set() };
let tooltipEl = null;
let suppressClickUntil = 0;
let stageEl = null;
let buttonSound = null;

export function on(type, fn) {
  handlers[type].add(fn);
  return () => handlers[type].delete(fn);
}

function emit(type, payload) {
  for (const fn of Array.from(handlers[type])) {
    try {
      if (fn(payload) === true) break; // true를 돌려주면 소비
    } catch (e) {
      console.warn(e);
    }
  }
}

export function setButtonSound(fn) {
  buttonSound = fn;
}

export function initInput(stage, overlay) {
  stageEl = stage;
  tooltipEl = document.createElement('div');
  tooltipEl.className = 'tooltip hidden';
  overlay.appendChild(tooltipEl);

  window.addEventListener('keydown', (e) => {
    if (e.repeat && !['ArrowUp', 'ArrowDown'].includes(e.key)) return;
    emit('key', { key: e.key, code: e.code, event: e });
  });

  let wheelLock = 0;
  stage.addEventListener(
    'wheel',
    (e) => {
      const now = performance.now();
      if (Math.abs(e.deltaY) < 8 || now < wheelLock) return;
      wheelLock = now + 280;
      emit('wheel', { dir: e.deltaY > 0 ? 'down' : 'up' });
    },
    { passive: true }
  );

  // 스와이프 + 길게 누르기
  let start = null;
  let lpTimer = 0;
  stage.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch') document.body.classList.add('touch');
    hideTooltip();
    const p = toLogical(e.clientX, e.clientY);
    start = { x: p.x, y: p.y, t: performance.now(), id: e.pointerId, target: e.target };
    const tipEl = e.target.closest && e.target.closest('[data-tip]');
    clearTimeout(lpTimer);
    if (tipEl) {
      lpTimer = setTimeout(() => {
        showTooltip(tipEl);
        suppressClickUntil = performance.now() + 600;
        start = null;
      }, 480);
    }
    const btn = e.target.closest && e.target.closest('.btn, button, [data-sfx]');
    if (btn && !btn.disabled && buttonSound) buttonSound(btn);
  });
  stage.addEventListener('pointermove', (e) => {
    if (!start || start.id !== e.pointerId) return;
    const p = toLogical(e.clientX, e.clientY);
    if (Math.hypot(p.x - start.x, p.y - start.y) > 16) clearTimeout(lpTimer);
  });
  const end = (e) => {
    clearTimeout(lpTimer);
    if (!start || start.id !== e.pointerId) return;
    const p = toLogical(e.clientX, e.clientY);
    const dx = p.x - start.x;
    const dy = p.y - start.y;
    const dt = performance.now() - start.t;
    const noSwipe = start.target.closest && start.target.closest('[data-noswipe]');
    if (!noSwipe && dt < 700 && Math.abs(dy) > 90 && Math.abs(dy) > Math.abs(dx) * 1.4) {
      emit('swipe', { dir: dy < 0 ? 'up' : 'down' });
      suppressClickUntil = performance.now() + 250;
    }
    start = null;
  };
  stage.addEventListener('pointerup', end);
  stage.addEventListener('pointercancel', () => {
    clearTimeout(lpTimer);
    start = null;
  });
  stage.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    const tipEl = e.target.closest && e.target.closest('[data-tip]');
    if (tipEl) showTooltip(tipEl);
  });
  // 툴팁을 띄운 직후의 클릭은 무시(길게 누르기 → 의도치 않은 실행 방지)
  stage.addEventListener(
    'click',
    (e) => {
      if (performance.now() < suppressClickUntil) {
        e.stopPropagation();
        e.preventDefault();
      }
    },
    true
  );
  // iOS 더블탭 확대 방지
  document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });
  document.addEventListener('gesturestart', (e) => e.preventDefault());
}

export function showTooltip(el, text) {
  if (!tooltipEl || !stageEl) return;
  const msg = text || el.getAttribute('data-tip');
  if (!msg) return;
  tooltipEl.innerHTML = '';
  const title = el.getAttribute('data-tip-title');
  if (title) {
    const t = document.createElement('b');
    t.textContent = title;
    tooltipEl.appendChild(t);
  }
  const body = document.createElement('span');
  body.textContent = msg;
  tooltipEl.appendChild(body);
  tooltipEl.classList.remove('hidden');
  const r = el.getBoundingClientRect();
  const a = toLogical(r.left, r.top);
  const b = toLogical(r.right, r.bottom);
  const tw = Math.min(520, tooltipEl.offsetWidth || 400);
  const th = tooltipEl.offsetHeight || 80;
  let x = (a.x + b.x) / 2 - tw / 2;
  let y = a.y - th - 14;
  if (y < 10) y = b.y + 14;
  x = Math.max(10, Math.min(1920 - tw - 10, x));
  y = Math.max(10, Math.min(1080 - th - 10, y));
  tooltipEl.style.transform = `translate(${x}px, ${y}px)`;
  clearTimeout(showTooltip._t);
  showTooltip._t = setTimeout(hideTooltip, 3800);
}

export function hideTooltip() {
  if (tooltipEl) tooltipEl.classList.add('hidden');
}
