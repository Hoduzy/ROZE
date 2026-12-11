// 카메라 "고개 들기": 무대 1920×1620 중 위(로제 + 레일) 또는 아래(카드 + 손 + 트릭 손패)를 보여준다.
// 전환 480ms easeInOutCubic, 배경은 0.6배만 움직여 시차를 준다.
import { tweens, Ease, lerp } from '../core/tween.js';
import { LAYOUT } from './layout.js';
import { G } from '../core/game.js';

export class Camera {
  constructor({ world, bg, hands, onChange }) {
    this.world = world;
    this.bg = bg;
    this.hands = hands;
    this.y = 0;
    this.view = 'up';
    this.onChange = onChange;
    this.locked = false;
    this.apply();
  }
  apply() {
    this.world.style.transform = `translate3d(0, ${-this.y}px, 0)`;
    if (this.bg) this.bg.style.transform = `translate3d(0, ${-this.y * 0.6}px, 0)`;
    if (this.hands) {
      const k = this.y / LAYOUT.CAM_DOWN;
      this.hands.style.opacity = String(Math.max(0, (k - 0.35) / 0.65));
    }
  }
  set(view, instant = false) {
    if (view !== 'up' && view !== 'down') return Promise.resolve();
    const changed = view !== this.view;
    this.view = view;
    const to = view === 'down' ? LAYOUT.CAM_DOWN : 0;
    tweens.cancelGroup(this);
    if (instant || Math.abs(this.y - to) < 1) {
      this.y = to;
      this.apply();
      if (changed) this.onChange?.(view);
      return Promise.resolve();
    }
    const from = this.y;
    const dur = G.settings.reduceMotion ? 200 : 480;
    if (changed) this.onChange?.(view);
    return tweens.to({
      duration: dur,
      ease: Ease.easeInOutCubic,
      group: this,
      update: (e) => {
        this.y = lerp(from, to, e);
        this.apply();
      },
    });
  }
  toggle() {
    return this.set(this.view === 'up' ? 'down' : 'up');
  }
}
