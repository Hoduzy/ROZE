// 논리 해상도 1920×1080을 실제 화면에 비율 유지로 맞춘다. 남는 영역은 검은 레터박스.
export const W = 1920;
export const H = 1080;

const state = { scale: 1, offX: 0, offY: 0 };
const listeners = new Set();

export function initScale(stage) {
  const fit = () => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const s = Math.min(vw / W, vh / H);
    state.scale = s;
    state.offX = Math.round((vw - W * s) / 2);
    state.offY = Math.round((vh - H * s) / 2);
    stage.style.transform = `translate(${state.offX}px, ${state.offY}px) scale(${s})`;
    document.body.classList.toggle('is-portrait', vh > vw * 1.05);
    for (const fn of listeners) fn(state);
  };
  window.addEventListener('resize', fit);
  window.addEventListener('orientationchange', () => setTimeout(fit, 120));
  if (window.visualViewport) window.visualViewport.addEventListener('resize', fit);
  fit();
  return state;
}

export function onResize(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** 화면 좌표 → 논리 좌표 */
export function toLogical(clientX, clientY) {
  return { x: (clientX - state.offX) / state.scale, y: (clientY - state.offY) / state.scale };
}

export function getScale() {
  return state.scale;
}
