// HUD: 오른쪽 세로 게이지(ROSÉ / YOU), 오른쪽 위 상태(칩·마커·빚·밤/승수), 왼쪽 위 하우스 룰 배너, 아래 트릭 손패(부채꼴).
import { tweens, Ease, lerp } from '../core/tween.js';
import { assetUrl } from '../assets/loader.js';
import { TRICK_IMAGE } from '../assets/manifest.js';
import { TRICKS, trickThreshold } from '../logic/tricks.js';
import { SUIT_SYMBOL, CONFIG } from '../logic/rules.js';
import { HOUSE_RULES } from '../logic/houseRules.js';
import * as Audio from '../core/audio.js';
import { G } from '../core/game.js';

export const fmtNum = (n) => Math.round(n).toLocaleString('ko-KR');
export const fmtWon = (n) => '₩' + fmtNum(n);
export const fmtSigned = (v) => (v < 0 ? '−' + Math.abs(v) : String(v));

// ───────── 게이지 ─────────
class Gauge {
  constructor(parent, who, label) {
    this.who = who;
    this.el = document.createElement('div');
    this.el.className = `gauge gauge-${who}`;
    this.el.dataset.tipTitle = who === 'player' ? 'YOU — 내 열기(HEAT)' : 'ROSÉ — 로제의 열기';
    this.el.dataset.tip = '합계가 라인을 넘으면 버스트(패배), 정확히 라인이면 블랙잭(합계 0으로 리셋). 트릭은 합계가 문턱 이상일 때만 쓸 수 있다.';
    this.el.innerHTML = `
      <div class="gauge-label">${label}</div>
      <div class="gauge-num">0</div>
      <div class="gauge-bar"><div class="gauge-fill"></div><div class="gauge-line"></div><div class="gauge-zone"></div></div>
      <div class="gauge-linebox">LINE <b>21</b></div>
      <div class="gauge-slack">여유 21</div>`;
    parent.appendChild(this.el);
    this.num = this.el.querySelector('.gauge-num');
    this.fill = this.el.querySelector('.gauge-fill');
    this.lineBox = this.el.querySelector('.gauge-linebox b');
    this.slackEl = this.el.querySelector('.gauge-slack');
    this.zone = this.el.querySelector('.gauge-zone');
    this.total = 0;
    this.line = 21;
    this.shown = 0;
  }
  render(v = this.shown) {
    this.shown = v;
    this.num.textContent = fmtSigned(Math.round(v));
    const ratio = Math.max(0, Math.min(1.12, v / Math.max(1, this.line)));
    this.fill.style.transform = `scaleY(${ratio / 1.12})`;
    this.lineBox.textContent = this.line;
    const slack = this.line - Math.round(v);
    this.slackEl.textContent = slack < 0 ? 'BUST' : slack === 0 ? 'LINE!' : `여유 ${slack}`;
    this.el.classList.toggle('danger', slack >= 0 && slack <= 4);
    this.el.classList.toggle('over', slack < 0);
    // 위험 구간(라인−4 ~ 라인) 표시
    const zoneH = Math.min(1, 4 / Math.max(1, this.line)) / 1.12;
    this.zone.style.height = `${zoneH * 100}%`;
    this.zone.style.bottom = `${((this.line - 4) / Math.max(1, this.line) / 1.12) * 100}%`;
  }
  setLine(line) {
    this.line = line;
    this.render();
  }
  set(total, line) {
    this.total = total;
    if (line != null) this.line = line;
    this.render(total);
  }
  /** 카운트업 + 숫자 펀치 */
  async countTo(to, dur = 520) {
    const from = this.shown;
    this.total = to;
    if (from === to) {
      this.render(to);
      return;
    }
    let lastInt = Math.round(from);
    await tweens.to({
      duration: dur,
      ease: Ease.easeOutCubic,
      update: (e) => {
        const v = lerp(from, to, e);
        const i = Math.round(v);
        if (i !== lastInt) {
          lastInt = i;
          Audio.sfx('tick');
        }
        this.render(v);
      },
    });
    this.render(to);
    this.punch();
  }
  punch(scale = 1.35) {
    tweens.to({ duration: 360, ease: Ease.easeOutBack, update: (e) => (this.num.style.transform = `scale(${lerp(scale, 1, e)})`) });
  }
}

export class Gauges {
  constructor(parent) {
    this.el = document.createElement('div');
    this.el.className = 'gauges';
    parent.appendChild(this.el);
    this.rose = new Gauge(this.el, 'rose', 'ROSÉ');
    this.player = new Gauge(this.el, 'player', 'YOU');
  }
  get(who) {
    return who === 'player' ? this.player : this.rose;
  }
}

// ───────── 상태 패널 ─────────
export class StatsPanel {
  constructor(parent) {
    this.el = document.createElement('div');
    this.el.className = 'stats';
    this.el.innerHTML = `
      <div class="stat stat-night" data-tip-title="밤 / 승수" data-tip=""></div>
      <div class="stat stat-chips" data-tip-title="칩" data-tip="교체, 하우스 룰 매수, 상점, 슬롯머신, 금고 힌트에 쓴다. 턴마다 +5, 승리 +100, 블랙잭 +50."><img alt=""><span></span></div>
      <div class="stat stat-markers" data-tip-title="마커(목숨)" data-tip="마커가 있을 때 지면 하나를 쓰고 같은 밤을 계속한다. VIP 등급으로 늘어난다."></div>
      <div class="stat stat-debt" data-tip-title="빚 잔액" data-tip="이길 때마다 줄어든다. 4번째 밤의 마지막 승리로 0이 된다."><small>빚</small><span></span></div>`;
    this.el.querySelector('.stat-chips img').src = assetUrl('chip');
    parent.appendChild(this.el);
    this.chipsEl = this.el.querySelector('.stat-chips span');
    this.shownChips = null;
  }
  set({ night, wins, winsNeeded, needOverkill, overkills, chips, markers, debt }) {
    const n = this.el.querySelector('.stat-night');
    n.innerHTML = `<b>${night}</b>밤 <span>${wins}/${winsNeeded}승</span>${needOverkill ? `<em class="${overkills ? 'ok' : ''}">오버킬 ${overkills ? '✔' : '필요'}</em>` : ''}`;
    n.dataset.tip = needOverkill ? `3번째 밤은 3승 + 오버킬 1회 이상이 필요하다. 오버킬: 로제 합계가 로제 라인 +${CONFIG.overkillMargin} 이상으로 버스트.` : `이번 밤은 ${winsNeeded}승이면 클리어.`;
    const m = this.el.querySelector('.stat-markers');
    m.innerHTML = '<small>마커</small>' + (markers > 0 ? Array.from({ length: markers }, () => '<i class="marker-icon"></i>').join('') : '<span class="none">없음</span>');
    this.el.querySelector('.stat-debt span').textContent = fmtWon(debt);
    this.setChips(chips, this.shownChips != null);
  }
  setChips(chips, animate = true) {
    const from = this.shownChips ?? chips;
    this.shownChips = chips;
    if (!animate || from === chips) {
      this.chipsEl.textContent = fmtNum(chips);
      return;
    }
    tweens.to({ duration: 500, update: (e) => (this.chipsEl.textContent = fmtNum(lerp(from, chips, e))) });
    const box = this.el.querySelector('.stat-chips');
    box.classList.remove('gain', 'loss');
    void box.offsetWidth;
    box.classList.add(chips > from ? 'gain' : 'loss');
  }
}

// ───────── 하우스 룰 배너 ─────────
export class RulesBanner {
  constructor(parent, { onBuyout }) {
    this.el = document.createElement('div');
    this.el.className = 'rules';
    parent.appendChild(this.el);
    this.onBuyout = onBuyout;
    this.pop = document.createElement('div');
    this.pop.className = 'rule-pop hidden';
    parent.appendChild(this.pop);
    this.pop.addEventListener('click', (e) => {
      if (e.target === this.pop) this.closePop();
    });
  }
  set(match) {
    this.match = match;
    this.el.innerHTML = '';
    const list = [
      ...match.permanentRules.map((id) => ({ id, permanent: true })),
      ...match.houseRules.map((r) => ({ id: r.id, permanent: false })),
    ];
    for (const r of list) {
      const def = HOUSE_RULES[r.id];
      const b = document.createElement('button');
      b.className = 'rule-ribbon' + (r.permanent ? ' permanent' : '');
      b.dataset.rule = r.id;
      b.innerHTML = `<span class="rule-name">${def.name}</span>${r.permanent ? '<span class="rule-perm">상시</span>' : ''}`;
      b.addEventListener('click', () => this.openPop(r.id, r.permanent));
      this.el.appendChild(b);
    }
  }
  ribbonEl(id) {
    return this.el.querySelector(`[data-rule="${id}"]`);
  }
  openPop(id, permanent) {
    const def = HOUSE_RULES[id];
    const m = this.match;
    const cost = m.buyoutCost();
    const can = !permanent && m.canBuyout(id) && this.canBuyNow?.();
    this.pop.innerHTML = `
      <div class="rule-card">
        <div class="rule-card-title">${def.name}</div>
        <div class="rule-card-desc">${def.desc}</div>
        ${permanent ? '<div class="rule-card-note">마지막 매치 상시 룰 — 매수할 수 없다.</div>' : `<div class="rule-card-note">매수 비용 ${cost}칩 (같은 매치에서 매수할 때마다 +40)</div>`}
        <div class="rule-card-btns">
          ${permanent ? '' : `<button class="btn red small rule-buy" ${can ? '' : 'disabled'}>매수 ${cost}칩</button>`}
          <button class="btn small rule-close">닫기</button>
        </div>
      </div>`;
    this.pop.classList.remove('hidden');
    this.pop.querySelector('.rule-close').addEventListener('click', () => this.closePop());
    const buy = this.pop.querySelector('.rule-buy');
    if (buy)
      buy.addEventListener('click', () => {
        this.closePop();
        this.onBuyout?.(id);
      });
  }
  closePop() {
    this.pop.classList.add('hidden');
  }
}

// ───────── 트릭 손패 ─────────
export class TrickHand {
  constructor(parent, { onUse, onDiscard }) {
    this.el = document.createElement('div');
    this.el.className = 'trick-hand';
    this.el.dataset.noswipe = '1';
    parent.appendChild(this.el);
    this.onUse = onUse;
    this.onDiscard = onDiscard;
    this.views = [];
    this.mode = 'idle'; // idle | use | discard
  }
  render(run, match) {
    this.run = run;
    this.match = match;
    const hand = run.hand;
    this.el.innerHTML = '';
    this.views = [];
    const n = hand.length;
    const limit = run.handLimit;
    const spread = Math.min(14, 60 / Math.max(1, n));
    const step = Math.min(190, 760 / Math.max(1, n));
    hand.forEach((id, i) => {
      const def = TRICKS[id];
      const line = match ? match.lines().player : 21;
      const th = trickThreshold(id, line);
      const total = match ? match.totals.player : 0;
      const usable = match ? match.canUseTrick(i) : { ok: false, reason: 'phase' };
      const lockedHeat = total < th;
      const lv = run.trickLevels[id] || 1;
      const b = document.createElement('button');
      b.className = 'trick-card' + (lockedHeat ? ' locked' : '') + (usable.ok ? ' ready' : '') + (this.mode === 'discard' ? ' discardable' : '');
      const off = i - (n - 1) / 2;
      const rot = off * spread;
      const x = off * step;
      const y = Math.abs(off) * Math.abs(off) * 6;
      b.style.transform = `translate(${x}px, ${y}px) rotate(${rot}deg)`;
      b.innerHTML = `
        <img alt="" src="${assetUrl(TRICK_IMAGE[id])}">
        <div class="tc-suit ${def.suit === 'H' || def.suit === 'D' ? 'red' : ''}">${SUIT_SYMBOL[def.suit]}</div>
        <div class="tc-th">문턱 <b>${th}</b></div>
        <div class="tc-name">${def.name}</div>
        ${lv >= 2 ? '<div class="tc-lv">Lv2</div>' : ''}
        ${lockedHeat ? '<div class="tc-lock">🔒</div>' : ''}`;
      b.addEventListener('click', () => this.tap(i));
      this.el.appendChild(b);
      this.views.push(b);
    });
    const cap = document.createElement('div');
    cap.className = 'trick-cap';
    cap.textContent = `트릭 ${n}/${limit}`;
    this.el.appendChild(cap);
  }
  cardEl(i) {
    return this.views[i];
  }
  tap(i) {
    if (this.mode === 'discard') {
      this.onDiscard?.(i);
      return;
    }
    this.onUse?.(i);
  }
}

export function ruleName(id) {
  return HOUSE_RULES[id]?.name || id;
}
export function trickName(id) {
  return TRICKS[id]?.name || id;
}

export function reasonText(reason, chk) {
  switch (reason) {
    case 'heat': return `열기가 부족해. 내 합계가 ${chk?.threshold} 이상이어야 쓸 수 있다.`;
    case 'phase': return '트릭은 내 턴, 셔플이 끝난 뒤에만 쓸 수 있다.';
    case 'locked': return '이번 턴은 이미 배분 방식을 바꾸는 트릭을 썼다.';
    case 'tax': return '세금(20칩)을 낼 칩이 없다.';
    case 'nohidden': return '확인할 뒤집힌 카드가 없다.';
    case 'already': return '이번 턴에 이미 적용 중이다.';
    case 'discard': return '먼저 넘친 트릭을 버려야 한다.';
    default: return '지금은 쓸 수 없다.';
  }
}

export { G };
