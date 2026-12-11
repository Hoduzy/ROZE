// 로제 스프라이트: 아래 끝 기준 정렬, 숨쉬기(1.000↔1.006, 4초 주기)와 아주 작은 흔들림, 표정 150ms 크로스페이드 + easeOutBack.
import { tweens, Ease } from '../core/tween.js';
import { assetUrl } from '../assets/loader.js';
import { G } from '../core/game.js';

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
    this.pop = 1;
    this.alpha = 1;
    this.layout(opts);
    this.setFace(opts.face || 'rose_idle', true);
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
  }
  setFace(face, instant = false) {
    if (!face || face === this.face) return;
    this.face = face;
    try {
      const faces = G.meta?.gallery?.faces;
      if (faces && !faces.includes(face)) {
        faces.push(face);
        G.saveMeta();
      }
    } catch (e) {
      /* 갤러리 기록 실패는 무시 */
    }
    const url = assetUrl(face);
    if (instant) {
      this.front.src = url;
      this.front.style.opacity = '1';
      this.backImg.style.opacity = '0';
      return;
    }
    // 뒤 이미지에 새 표정을 깔고 크로스페이드
    const incoming = this.backImg;
    const outgoing = this.front;
    incoming.src = url;
    this.front = incoming;
    this.backImg = outgoing;
    tweens.cancelGroup(this);
    tweens.to({
      duration: 150,
      group: this,
      update: (e) => {
        incoming.style.opacity = String(e);
        outgoing.style.opacity = String(1 - e);
      },
    });
    if (!G.settings.reduceMotion) {
      tweens.to({ duration: 320, ease: Ease.easeOutBack, group: this, update: (e) => (this.pop = 0.975 + 0.025 * e) });
    }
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
    this.el.style.transform = `translateX(${sway}px) rotate(${rot}deg) scale(${breath * this.pop})`;
  }
  setVisible(v) {
    this.el.style.visibility = v ? 'visible' : 'hidden';
  }
}
