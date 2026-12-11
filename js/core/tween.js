// requestAnimationFrame 기반 트윈 시스템. 모든 시간은 main 루프가 넘겨주는 deltaTime(ms)로 진행된다.

export const Ease = {
  linear: (t) => t,
  easeInQuad: (t) => t * t,
  easeOutQuad: (t) => 1 - (1 - t) * (1 - t),
  easeInCubic: (t) => t * t * t,
  easeOutCubic: (t) => 1 - Math.pow(1 - t, 3),
  easeInOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  easeOutBack: (t) => {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  },
  easeOutElastic: (t) => {
    if (t === 0 || t === 1) return t;
    const c4 = (2 * Math.PI) / 3;
    return Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * c4) + 1;
  },
  easeInOutSine: (t) => -(Math.cos(Math.PI * t) - 1) / 2,
};

export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

class Tween {
  constructor(opts) {
    this.duration = Math.max(0, opts.duration ?? 300);
    this.delay = opts.delay ?? 0;
    this.ease = typeof opts.ease === 'function' ? opts.ease : Ease[opts.ease] || Ease.easeOutCubic;
    this.onUpdate = opts.update || null;
    this.onComplete = opts.complete || null;
    this.elapsed = 0;
    this.done = false;
    this.useRealTime = !!opts.realTime;
    this.group = opts.group || null;
    this.promise = new Promise((res) => (this._resolve = res));
  }
  step(dt) {
    if (this.done) return;
    if (this.delay > 0) {
      this.delay -= dt;
      if (this.delay > 0) return;
      dt = -this.delay;
      this.delay = 0;
    }
    this.elapsed += dt;
    const t = this.duration === 0 ? 1 : Math.min(1, this.elapsed / this.duration);
    if (this.onUpdate) this.onUpdate(this.ease(t), t);
    if (t >= 1) this.finish();
  }
  finish() {
    if (this.done) return;
    this.done = true;
    if (this.onComplete) this.onComplete();
    this._resolve();
  }
  /** 즉시 끝 상태로 점프 */
  complete() {
    if (this.done) return;
    if (this.onUpdate) this.onUpdate(1, 1);
    this.finish();
  }
  cancel() {
    if (this.done) return;
    this.done = true;
    this._resolve();
  }
}

export class TweenManager {
  constructor() {
    this.tweens = [];
    this.timeScale = 1; // 슬로모션용
    this.speed = 1; // 움직임 줄이기 등 전역 배속
    this.now = 0;
  }
  update(dtReal) {
    const dt = dtReal * this.timeScale * this.speed;
    this.now += dt;
    // 반복 중 추가되는 트윈도 다음 프레임부터 진행
    const list = this.tweens.slice();
    for (const tw of list) tw.step(tw.useRealTime ? dtReal : dt);
    if (list.length) this.tweens = this.tweens.filter((t) => !t.done);
  }
  /** 값 트윈: update(e, t) 콜백에 이징된 진행도(0~1)를 준다 */
  to(opts) {
    const tw = new Tween(opts);
    this.tweens.push(tw);
    if (tw.duration === 0 && tw.delay <= 0) tw.step(0);
    const p = tw.promise;
    p.tween = tw;
    return p;
  }
  /** 숫자 하나를 from→to로 */
  num(from, to, duration, ease, update, extra = {}) {
    return this.to({ duration, ease, ...extra, update: (e) => update(lerp(from, to, e)) });
  }
  wait(ms, extra = {}) {
    return this.to({ duration: ms, ...extra });
  }
  cancelGroup(group) {
    for (const t of this.tweens) if (t.group === group) t.cancel();
  }
  completeGroup(group) {
    for (const t of this.tweens) if (t.group === group) t.complete();
  }
  clear() {
    for (const t of this.tweens) t.cancel();
    this.tweens = [];
  }
}

export const tweens = new TweenManager();
export const wait = (ms, extra) => tweens.wait(ms, extra);
