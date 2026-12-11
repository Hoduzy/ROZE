// 라운지 슬롯머신 패널. 3릴, 베팅 10/30/50, 밤마다 10회. 심볼은 코드로 그린 잉크풍 SVG.
import { tweens, Ease, wait } from '../core/tween.js';
import * as Audio from '../core/audio.js';
import * as FX from './fx.js';
import * as P from '../logic/progression.js';
import { createRng } from '../core/rng.js';
import { fmtNum } from './hud.js';

const INK = '#141013';
const ROSE = '#c3173f';
const PAPER = '#f3ead8';
const GOLD = '#d9a93f';

export function slotSymbolSvg(sym) {
  const wrap = (inner) => `<svg viewBox="0 0 120 120" width="120" height="120" xmlns="http://www.w3.org/2000/svg">${inner}</svg>`;
  switch (sym) {
    case 'rose':
      return wrap(`
        <path d="M60 96 L60 64" stroke="${INK}" stroke-width="7" stroke-linecap="round"/>
        <path d="M60 82 Q44 74 40 86 Q52 92 60 84" fill="#2d5a3a" stroke="${INK}" stroke-width="4"/>
        <circle cx="60" cy="46" r="26" fill="${ROSE}" stroke="${INK}" stroke-width="6"/>
        <path d="M60 46 m-12 0 a12 12 0 1 1 12 12 a7 7 0 1 1 -6 -9" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>`);
    case '7':
      return wrap(`<text x="60" y="94" text-anchor="middle" font-family="Georgia,'Playfair Display',serif" font-weight="900" font-size="104" fill="${GOLD}" stroke="${INK}" stroke-width="6" paint-order="stroke">7</text>`);
    default: {
      const glyph = { S: '♠', H: '♥', D: '♦', C: '♣' }[sym];
      const red = sym === 'H' || sym === 'D';
      return wrap(`<text x="60" y="92" text-anchor="middle" font-family="Georgia,serif" font-size="96" fill="${red ? ROSE : PAPER}" stroke="${INK}" stroke-width="6" paint-order="stroke">${glyph}</text>`);
    }
  }
}

const TILE = 150;

export class SlotPanel {
  constructor(parent, { run, onChange, onClose, onLookUnder }) {
    this.run = run;
    this.onChange = onChange;
    this.onClose = onClose;
    this.rng = createRng();
    this.bet = 10;
    this.spinning = false;
    this.el = document.createElement('div');
    this.el.className = 'panel-wrap';
    this.el.innerHTML = `
      <div class="panel slot-panel">
        <div class="panel-title">SLOT <small>장미 슬롯</small></div>
        <button class="btn tiny dark panel-close" aria-label="닫기">✕</button>
        <div class="slot-machine">
          <div class="slot-reels">${[0, 1, 2].map(() => '<div class="slot-reel"><div class="slot-strip"></div></div>').join('')}</div>
          <div class="slot-line"></div>
        </div>
        <div class="slot-result">베팅을 고르고 돌려.</div>
        <div class="slot-bets">${P.SLOT_BETS.map((b) => `<button class="btn small slot-bet" data-bet="${b}">${b}</button>`).join('')}</div>
        <div class="slot-row">
          <span class="slot-spins"></span>
          <button class="btn red slot-spin">SPIN</button>
        </div>
        <div class="slot-pay">7 7 7 ×20 · 🌹×3 ×10 · 같은 문양 ×3 ×5 · 두 개 ×1.5</div>
        <button class="btn tiny ghost slot-under">슬롯머신 아래를 살펴본다</button>
      </div>`;
    this.el.querySelector('.slot-pay').innerHTML = `${slotSymbolSvg('7')}×3 = ×20 · ${slotSymbolSvg('rose')}×3 = ×10 · 같은 문양 ×3 = ×5 · 두 개 일치 = ×1.5`;
    parent.appendChild(this.el);
    this.strips = [...this.el.querySelectorAll('.slot-strip')];
    this.current = ['7', 'rose', '7'];
    this.strips.forEach((s, i) => this.fill(s, [this.current[i]]));
    this.el.querySelectorAll('.slot-bet').forEach((b) =>
      b.addEventListener('click', () => {
        if (this.spinning) return;
        Audio.sfx('button');
        this.bet = Number(b.dataset.bet);
        this.refresh();
      }),
    );
    this.el.querySelector('.slot-spin').addEventListener('click', () => this.spin());
    this.el.querySelector('.panel-close').addEventListener('click', () => this.close());
    this.el.addEventListener('click', (e) => {
      if (e.target === this.el) this.close();
    });
    const under = this.el.querySelector('.slot-under');
    if (run.night >= 2) {
      under.addEventListener('click', () => {
        if (this.spinning) return;
        onLookUnder?.();
      });
    } else under.remove();
    this.refresh();
  }
  fill(strip, syms) {
    strip.innerHTML = syms.map((s) => `<div class="slot-tile">${slotSymbolSvg(s)}</div>`).join('');
  }
  refresh() {
    const left = P.SLOT_SPINS_PER_NIGHT - this.run.flags.slotSpins;
    this.el.querySelector('.slot-spins').textContent = `오늘 밤 남은 횟수 ${left}/${P.SLOT_SPINS_PER_NIGHT}`;
    this.el.querySelectorAll('.slot-bet').forEach((b) => b.classList.toggle('active', Number(b.dataset.bet) === this.bet));
    const can = P.canSpin(this.run, this.bet);
    this.el.querySelector('.slot-spin').disabled = !can || this.spinning;
    if (!this.spinning && !can) {
      const r = this.el.querySelector('.slot-result');
      if (left <= 0) r.textContent = '오늘 밤은 더 못 돌린다. 오너 지시.';
      else if (this.run.chips < this.bet) r.textContent = '칩이 모자라.';
    }
  }
  async spin() {
    if (this.spinning || !P.canSpin(this.run, this.bet)) return;
    this.spinning = true;
    Audio.sfx('button');
    const res = P.spinSlot(this.run, this.bet, this.rng);
    this.onChange?.(-this.bet);
    this.refresh();
    const resultEl = this.el.querySelector('.slot-result');
    resultEl.textContent = '…';
    resultEl.className = 'slot-result';
    Audio.sfx('slotSpin');
    const jobs = this.strips.map((strip, i) => {
      const n = 14 + i * 7;
      const syms = [this.current[i]];
      for (let k = 0; k < n; k++) syms.push(P.SLOT_SYMBOLS[this.rng.int(P.SLOT_SYMBOLS.length)]);
      syms.push(res.reels[i]);
      // 위에서 아래로 흘러내리게: 마지막 심볼이 맨 위
      syms.reverse();
      this.fill(strip, syms);
      const dist = (syms.length - 1) * TILE;
      strip.style.transform = `translateY(${-dist}px)`;
      return tweens
        .to({
          duration: 900 + i * 450,
          ease: Ease.easeOutCubic,
          update: (e) => (strip.style.transform = `translateY(${-dist * (1 - e)}px)`),
        })
        .then(() => {
          Audio.sfx('slotStop');
          this.fill(strip, [res.reels[i]]);
          strip.style.transform = 'translateY(0)';
          const tile = strip.firstChild;
          tweens.to({ duration: 260, ease: Ease.easeOutBack, update: (e) => (tile.style.transform = `scale(${1.25 - 0.25 * e})`) });
        });
    });
    await Promise.all(jobs);
    this.current = res.reels.slice();
    await wait(200);
    if (res.payout > 0) {
      this.onChange?.(res.payout);
      const big = res.kind === 'jackpot' || res.kind === 'rose';
      resultEl.textContent = res.kind === 'jackpot' ? `JACKPOT  +${fmtNum(res.payout)}` : res.kind === 'rose' ? `ROSE ×10  +${fmtNum(res.payout)}` : res.kind === 'suit' ? `같은 문양 ×5  +${fmtNum(res.payout)}` : `두 개 일치  +${fmtNum(res.payout)}`;
      resultEl.classList.add(big ? 'big' : 'win');
      Audio.sfx(big ? 'jackpot' : 'chip');
      const box = this.el.querySelector('.slot-machine').getBoundingClientRect();
      void box;
      FX.emit({ x: 960, y: 520, type: 'chip', count: big ? 70 : res.kind === 'suit' ? 30 : 10, speed: big ? 1200 : 800, angle: -Math.PI / 2, spread: 1.6, gravity: 1500, life: 1800, size: 16 });
      if (big) {
        FX.flash('rgba(217,169,63,.6)', 400);
        FX.shake(10, 300);
      }
    } else {
      resultEl.textContent = '꽝. 하우스 승.';
      resultEl.classList.add('lose');
    }
    this.spinning = false;
    this.refresh();
  }
  close() {
    if (this.spinning) return;
    this.el.remove();
    this.onClose?.();
  }
}
