// 카드 뷰: 앞면은 이미지 없이 코드로 그린다(크림색 바탕, 굵은 잉크 테두리, ♥♦ 로즈 레드, ♠♣ 검정, 조커 금색).
// 위치/회전/플립은 JS 상태 → CSS transform. 3D 플립은 perspective + rotateY.
import { tweens, Ease, lerp } from '../core/tween.js';
import { assetUrl } from '../assets/loader.js';
import { SUIT_SYMBOL, cardLabel } from '../logic/rules.js';

export const CARD_W = 180;
export const CARD_H = 270;

const fmtVal = (v) => (v == null ? '?' : v < 0 ? '−' + Math.abs(v) : String(v));

export function cardFrontHTML(card, value) {
  if (!card) return '';
  if (card.rank === 'JOKER') {
    const v = card.jokerValue == null ? '0/15' : fmtVal(card.jokerValue);
    return `<div class="cf joker"><div class="cf-joker-star">✦</div><div class="cf-joker-word">JOKER</div><div class="cf-val">${v}</div></div>`;
  }
  const red = card.suit === 'H' || card.suit === 'D';
  const sym = SUIT_SYMBOL[card.suit] || '';
  const face = ['J', 'Q', 'K'].includes(card.rank);
  const center = face
    ? `<div class="cf-face"><span class="cf-face-r">${card.rank}</span><span class="cf-face-s">${sym}</span></div>`
    : `<div class="cf-center">${sym}</div>`;
  return `<div class="cf ${red ? 'red' : 'black'}${card.sleeve ? ' sleeve' : ''}">
    <div class="cf-corner tl"><span class="r">${card.rank}</span><span class="s">${sym}</span></div>
    ${center}
    <div class="cf-corner br"><span class="r">${card.rank}</span><span class="s">${sym}</span></div>
    <div class="cf-val">${fmtVal(value)}</div>
    ${card.sleeve ? '<div class="cf-sleeve">SLEEVE</div>' : ''}
  </div>`;
}

export class CardView {
  constructor(parent, card = null, opts = {}) {
    this.card = card;
    this.el = document.createElement('div');
    this.el.className = 'card' + (opts.small ? ' small' : '');
    this.inner = document.createElement('div');
    this.inner.className = 'card-inner';
    this.front = document.createElement('div');
    this.front.className = 'card-face card-front';
    this.back = document.createElement('div');
    this.back.className = 'card-face card-back';
    const img = document.createElement('img');
    img.src = assetUrl('card_back');
    img.alt = '';
    this.back.appendChild(img);
    this.inner.append(this.front, this.back);
    this.shadow = document.createElement('div');
    this.shadow.className = 'card-shadow';
    this.el.append(this.shadow, this.inner);
    this.s = { x: opts.x ?? 0, y: opts.y ?? 0, rot: opts.rot ?? 0, scale: opts.scale ?? 1, angle: opts.faceUp ? 0 : 180, lift: 0, alpha: 1 };
    this.value = opts.value ?? null;
    if (card) this.setCard(card, this.value);
    parent.appendChild(this.el);
    this.apply();
  }
  setCard(card, value) {
    this.card = card;
    this.value = value;
    this.front.innerHTML = cardFrontHTML(card, value);
    this.el.dataset.cardId = card ? card.id : '';
    this.el.dataset.dbg = card ? `${cardLabel(card)} (${value ?? '?'})` : '';
  }
  setValue(value) {
    if (value === this.value || !this.card) return;
    this.setCard(this.card, value);
  }
  get faceUp() {
    return this.s.angle < 90;
  }
  apply() {
    const s = this.s;
    this.el.style.transform = `translate3d(${s.x - CARD_W / 2}px, ${s.y - CARD_H / 2 - s.lift}px, 0) rotate(${s.rot}deg) scale(${s.scale})`;
    this.inner.style.transform = `rotateY(${s.angle}deg)`;
    this.shadow.style.transform = `translate(${8 + s.lift * 0.35}px, ${10 + s.lift * 0.6}px) scale(${1 + s.lift / 300})`;
    this.shadow.style.opacity = String(0.35 + Math.min(0.3, s.lift / 200));
    this.el.style.opacity = String(s.alpha);
  }
  setPos(p) {
    Object.assign(this.s, p);
    this.apply();
  }
  /** 속성 트윈 */
  moveTo(target, duration = 400, ease = Ease.easeOutCubic, extra = {}) {
    const from = { ...this.s };
    const keys = Object.keys(target);
    return tweens.to({
      duration,
      ease,
      ...extra,
      update: (e) => {
        for (const k of keys) this.s[k] = lerp(from[k], target[k], e);
        if (extra.arc) this.s.y += Math.sin(e * Math.PI) * extra.arc;
        this.apply();
      },
    });
  }
  flip(faceUp, duration = 360, extra = {}) {
    const to = faceUp ? 0 : 180;
    if (Math.abs(this.s.angle - to) < 1) return Promise.resolve();
    const from = this.s.angle;
    return tweens.to({
      duration,
      ease: Ease.easeInOutCubic,
      ...extra,
      update: (e) => {
        this.s.angle = lerp(from, to, e);
        this.s.lift = Math.max(this.s.lift, 0) + 0; // 유지
        this.el.style.zIndex = this.el.style.zIndex;
        this.apply();
      },
    });
  }
  setFaceUp(faceUp) {
    this.s.angle = faceUp ? 0 : 180;
    this.apply();
  }
  setMark(mark) {
    this.el.classList.toggle('mark-take', mark === 'take');
    this.el.classList.toggle('mark-feed', mark === 'feed');
    this.el.classList.toggle('mark-discard', mark === 'discard');
  }
  setBand(band) {
    this.el.classList.remove('band-low', 'band-mid', 'band-high');
    if (band) this.el.classList.add('band-' + band);
  }
  setTag(text, cls = '') {
    if (!this.tag) {
      this.tag = document.createElement('div');
      this.tag.className = 'card-tag';
      this.el.appendChild(this.tag);
    }
    this.tag.textContent = text || '';
    this.tag.className = 'card-tag ' + cls + (text ? '' : ' hidden');
  }
  destroy() {
    this.el.remove();
  }
}
