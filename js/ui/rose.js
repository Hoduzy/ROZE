// 로제 스프라이트: 아래 끝 기준 정렬, 숨쉬기(1.000↔1.006, 4초 주기)와 아주 작은 흔들림.
// 표정마다 그림 속 얼굴 위치·크기가 조금씩 달라서 data/rose_offsets.json(tools/align_rose.mjs가 계산)의 보정값을
// 각 표정 이미지에 따로 적용한다. 숨쉬기·흔들림은 바깥 상자에 걸리므로 항상 정렬된 위치를 기준으로 움직인다.
//
// 표정 전환: 이전·새 표정 140ms 크로스페이드 + 새 표정이 4px 아래에서 easeOutBack으로 제자리, scale 0.985 → 1.
//   (움직임 줄이기 설정이면 크로스페이드만)
// 덜 자주 바꾸기: 바뀐 표정은 최소 1.2초 유지(그 사이 요청은 마지막 것만 기억했다가 적용), 같은 표정이면 연출 없음,
//   { lock: 'rose_decide' } 로 건 표정(로제 턴의 고민)은 그 표정이 올 때까지 다른 표정으로 바뀌지 않는다.
import { tweens, Ease } from '../core/tween.js';
import { setImg } from '../assets/loader.js';
import { G } from '../core/game.js';

export const FACE_HOLD_MS = 1200;
export const FACE_XFADE_MS = 140;
const POP_MS = 320;
const POP_DY = 4;
const POP_SCALE = 0.985;

const instances = new Set();

/** 표정 보정값 { offsetX, offsetY, scale } (원본 이미지 픽셀 기준) */
export function roseOffset(face) {
  const o = G.data?.roseOffsets?.faces?.[face];
  return { offsetX: o?.offsetX || 0, offsetY: o?.offsetY || 0, scale: o?.scale || 1 };
}
function imageSize() {
  return G.data?.roseOffsets?.imageSize || 1254;
}
/** 보정값을 바꾼 뒤(디버그 도구) 화면의 모든 로제에 다시 적용 */
export function refreshRoseOffsets() {
  for (const r of instances) {
    if (r.el.isConnected) r.applyOffsets();
    else instances.delete(r);
  }
}

export class RoseSprite {
  constructor(parent, opts = {}) {
    this.el = document.createElement('div');
    this.el.className = 'rose-sprite' + (opts.className ? ' ' + opts.className : '');
    this.a = document.createElement('img');
    this.b = document.createElement('img');
    this.a.alt = this.b.alt = '';
    this.el.append(this.a, this.b);
    parent.appendChild(this.el);
    this.front = this.a;
    this.backImg = this.b;
    this.b.style.opacity = '0';
    this.face = null;
    this.t = Math.random() * 4000;
    this.changedAt = -Infinity;
    this.pending = null;
    this.pendingTimer = 0;
    this.lock = null;
    this.layout(opts);
    this.setFace(opts.face || 'rose_idle', true);
    instances.add(this);
  }
  layout({ size, bottom, centerX }) {
    if (size != null) this.size = size;
    if (bottom != null) this.bottom = bottom;
    if (centerX != null) this.centerX = centerX;
    const s = this.size;
    Object.assign(this.el.style, {
      width: s + 'px',
      height: s + 'px',
      left: this.centerX - s / 2 + 'px',
      top: this.bottom - s + 'px',
    });
    this.applyOffsets();
  }
  /** 표정 보정 + 전환 연출(dy px, k 배)을 이미지에 건다 */
  placeImg(img, face, dy = 0, k = 1) {
    if (!img || !face) return;
    const o = roseOffset(face);
    const px = (this.size || 0) / imageSize();
    img.style.transform = `translate(${(o.offsetX * px).toFixed(2)}px, ${(o.offsetY * px + dy).toFixed(2)}px) scale(${(o.scale * k).toFixed(4)})`;
  }
  applyOffsets() {
    this.placeImg(this.front, this.face);
    if (this.backImg.dataset.face) this.placeImg(this.backImg, this.backImg.dataset.face);
  }
  /**
   * 표정 바꾸기.
   * instant=true: 연출·대기 없이 바로(장면 초기화용, 잠금도 푼다)
   * opts.lock: 이 표정을 opts.lock 표정이 올 때까지 유지 / opts.force: 대기·잠금 무시
   */
  setFace(face, instant = false, opts = {}) {
    if (!face) return;
    if (instant) {
      this.clearPending();
      this.lock = null;
      this.show(face, true, opts);
      return;
    }
    if (!opts.force) {
      // 고민 중이면 결정 표정 전까지 무시(대기 중인 고민 요청도 같은 규칙)
      const lockUntil = this.lock?.until || this.pending?.opts.lock;
      if (lockUntil && face !== lockUntil) return;
    }
    if (face === this.face) {
      // 같은 표정: 전환 연출 없음. 대기 중이던 다른 표정 요청은 취소
      this.clearPending();
      if (opts.lock) this.lock = { until: opts.lock };
      return;
    }
    const left = this.changedAt + FACE_HOLD_MS - performance.now();
    if (left > 0 && !opts.force) {
      // 최소 유지 시간 안: 마지막 요청만 기억했다가 적용
      this.pending = { face, opts };
      if (!this.pendingTimer) {
        this.pendingTimer = setTimeout(() => {
          this.pendingTimer = 0;
          const p = this.pending;
          this.pending = null;
          if (p && this.el.isConnected) this.setFace(p.face, false, { ...p.opts, force: true });
        }, left + 10);
      }
      return;
    }
    this.clearPending();
    this.show(face, false, opts);
  }
  clearPending() {
    this.pending = null;
    if (this.pendingTimer) clearTimeout(this.pendingTimer);
    this.pendingTimer = 0;
  }
  /** 실제 교체 */
  show(face, instant, opts = {}) {
    if (this.lock && face === this.lock.until) this.lock = null;
    if (opts.lock) this.lock = { until: opts.lock };
    if (face === this.face && !instant) return;
    this.face = face;
    // 장면 초기화(instant)는 '바뀐 표정'으로 치지 않는다 → 그다음 첫 표정은 바로 바뀐다
    this.changedAt = instant ? -Infinity : performance.now();
    this.onFace?.(face);
    try {
      const faces = G.meta?.gallery?.faces;
      if (faces && !faces.includes(face)) {
        faces.push(face);
        G.saveMeta();
      }
    } catch (e) {
      /* 갤러리 기록 실패는 무시 */
    }
    tweens.cancelGroup(this);
    if (instant) {
      setImg(this.front, face);
      this.front.dataset.face = face;
      this.placeImg(this.front, face);
      this.front.style.opacity = '1';
      this.backImg.style.opacity = '0';
      return;
    }
    // 뒤 이미지에 새 표정을 깔고 크로스페이드
    const incoming = this.backImg;
    const outgoing = this.front;
    setImg(incoming, face);
    incoming.dataset.face = face;
    this.front = incoming;
    this.backImg = outgoing;
    // 새 표정이 위에 오게
    incoming.style.zIndex = '1';
    outgoing.style.zIndex = '0';
    const from = Number(outgoing.style.opacity || 1);
    tweens.to({
      duration: FACE_XFADE_MS,
      group: this,
      realTime: true,
      update: (e) => {
        incoming.style.opacity = String(e);
        outgoing.style.opacity = String(from * (1 - e));
      },
    });
    if (G.settings?.reduceMotion) {
      this.placeImg(incoming, face);
      return;
    }
    tweens.to({
      duration: POP_MS,
      ease: Ease.easeOutBack,
      group: this,
      realTime: true,
      update: (e) => this.placeImg(incoming, face, POP_DY * (1 - e), POP_SCALE + (1 - POP_SCALE) * e),
    });
  }
  update(dt) {
    this.t += dt;
    if (G.settings.reduceMotion) {
      this.el.style.transform = '';
      return;
    }
    const breath = 1 + 0.003 * (1 + Math.sin((this.t / 4000) * Math.PI * 2));
    const sway = Math.sin((this.t / 7300) * Math.PI * 2) * 2.5;
    const rot = Math.sin((this.t / 9100) * Math.PI * 2) * 0.25;
    this.el.style.transform = `translateX(${sway}px) rotate(${rot}deg) scale(${breath})`;
  }
  setVisible(v) {
    this.el.style.visibility = v ? 'visible' : 'hidden';
  }
  destroy() {
    this.clearPending();
    tweens.cancelGroup(this);
    instances.delete(this);
    this.el.remove();
  }
}
