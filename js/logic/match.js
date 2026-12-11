// 매치 엔진(순수 로직). UI와 시뮬레이터가 같은 엔진을 쓴다.
// 한 턴: beginTurn(딜) → [swap(교체)…] → confirm(셔플) → [useTrick…] → assign(배분·공개·판정) → endTurn(하우스 룰·교대)
// 모든 메서드는 애니메이션에 쓸 이벤트 배열을 돌려준다.
import { CONFIG, cardValue, expectedValue, judge, otherSide, valueBand } from './rules.js';
import { Shoe, makeJoker, makeSleeveAce } from './deck.js';
import { TRICKS, trickThreshold, poolForSuit, unlockedTricks, isLastTrick } from './tricks.js';
import { HOUSE_RULES, pickHouseRule, buyoutCost } from './houseRules.js';
import { trackKnowledge } from './roseAI.js';

export class Match {
  /**
   * @param {object} o
   * @param {number} o.night 1~4
   * @param {object} o.run   { chips, hand:[trickId], handLimit, trickLevels:{id:1|2}, freeSwaps }
   * @param {object} o.rng   시드 가능한 난수(core/rng.js)
   * @param {number} [o.playerLine]  플레이어 기본 라인(VIP·상점 보너스 포함)
   * @param {string} [o.firstActive] 'player' | 'rose'
   * @param {string[]} [o.permanentRules] 매수할 수 없는 상시 룰(4밤 마지막 매치의 라스트 콜)
   * @param {string[][]} [o.scriptedSets] 튜토리얼 고정 세트(턴 순서대로)
   */
  constructor(o) {
    this.cfg = o.config || CONFIG;
    const cfg = this.cfg;
    this.night = o.night;
    this.run = o.run;
    this.rng = o.rng;
    this.playerLineBase = o.playerLine ?? cfg.playerBaseLine;
    this.roseLineBase = o.roseLine ?? cfg.roseLines[this.night - 1];
    this.roseTrack = o.roseTrack ?? cfg.roseTrack[this.night - 1];
    this.shuffleCfg = o.shuffle ?? cfg.shuffle[this.night - 1];
    this.permanentRules = [...(o.permanentRules || [])];
    this.scripted = o.scriptedSets || null;
    this.allowHouseRules = o.allowHouseRules !== false;
    this.shoe = new Shoe(this.rng);
    this.turn = 0;
    this.active = null;
    this.nextActive = o.firstActive || 'player';
    this.totals = { player: 0, rose: 0 };
    this.breathPenalty = 0;
    this.houseRules = []; // [{id, turn}]
    this.buyouts = 0;
    this.highRollerSeen = false;
    this.roseBonusTurns = 0;
    this.slots = [null, null, null];
    this.preShuffle = [null, null, null];
    this.faceUp = false;
    this.blindThisTurn = false;
    this.known = [false, false, false];
    this.roseKnown = [null, null, null];
    this.swapsThisTurn = 0;
    this.phase = 'idle'; // idle → swap → trick → resolved → (idle | over)
    this.fx = null;
    this.result = null; // 'win' | 'lose' | 'draw'
    this.overkill = false;
    this.lastJudge = null;
    this.pendingDiscard = false;
    this.lastShuffle = null;
    this.rewards = null;
    this.stats = {
      turns: 0, tricksUsed: 0, trickUse: {}, playerBlackjacks: 0, roseBlackjacks: 0,
      vipGain: 0, swaps: 0, buyouts: 0, rulesAdded: 0, jokers: 0,
    };
  }

  // ───────── 상태 조회 ─────────
  hasRule(id) {
    return this.permanentRules.includes(id) || this.houseRules.some((r) => r.id === id);
  }
  get activeRuleIds() {
    return [...this.permanentRules, ...this.houseRules.map((r) => r.id)];
  }
  valueCtx() {
    return { houseEdge: this.hasRule('house_edge'), queenExit: this.hasRule('queen_exit') };
  }
  value(card) {
    return cardValue(card, this.valueCtx());
  }
  expValue(card) {
    return expectedValue(card, this.valueCtx());
  }
  lines() {
    const hr = this.hasRule('high_roller') ? 3 : 0;
    return {
      player: this.playerLineBase - this.breathPenalty - hr,
      rose: this.roseLineBase - hr,
    };
  }
  slack(who) {
    return this.lines()[who] - this.totals[who];
  }
  get over() {
    return this.phase === 'over';
  }
  freeSwaps() {
    return this.active === 'player' ? this.run.freeSwaps ?? 1 : 1;
  }
  swapCost() {
    const idx = this.swapsThisTurn - this.freeSwaps();
    if (idx < 0) return 0;
    return this.cfg.swapCosts[Math.min(idx, this.cfg.swapCosts.length - 1)];
  }
  maxSwaps() {
    return this.freeSwaps() + this.cfg.swapCosts.length;
  }
  canSwap() {
    if (this.phase !== 'swap' || !this.faceUp || this.blindThisTurn) return false;
    if (this.swapsThisTurn >= this.maxSwaps()) return false;
    if (this.active === 'player' && this.run.chips < this.swapCost()) return false;
    return true;
  }
  trickLevel(id) {
    return this.run.trickLevels?.[id] || 1;
  }
  buyoutCost() {
    return buyoutCost(this.buyouts, this.cfg);
  }
  hiddenSlots() {
    return [0, 1, 2].filter((i) => this.slots[i] && !this.known[i]);
  }
  liveSlots() {
    return [0, 1, 2].filter((i) => this.slots[i]);
  }

  // ───────── 턴 진행 ─────────
  beginTurn() {
    if (this.phase !== 'idle') throw new Error('beginTurn: phase ' + this.phase);
    this.turn++;
    this.stats.turns = this.turn;
    this.active = this.nextActive;
    this.fx = { champagne: 1, insurance: 0, insuranceBonus: false, tear: null, handswap: false, handswapChance: 0, locked: false, used: [] };
    this.swapsThisTurn = 0;
    this.known = [false, false, false];
    this.roseKnown = [null, null, null];
    this.blindThisTurn = this.hasRule('blind_deal');
    this.slots = this._dealSet();
    this.preShuffle = this.slots.slice();
    this.faceUp = !this.blindThisTurn;
    this.phase = 'swap';
    return [{ type: 'deal', active: this.active, cards: this.slots.slice(), faceUp: this.faceUp, turn: this.turn }];
  }

  _dealSet() {
    let cards;
    const script = this.scripted && this.scripted[this.turn - 1];
    if (script && this.swapsThisTurn === 0) {
      cards = script.map((spec) => this.shoe.take(spec));
    } else {
      cards = this.shoe.deal(3);
    }
    if (this.hasRule('joker') && this.rng.chance(this.cfg.jokerChance)) {
      const i = this.rng.int(3);
      this.shoe.discardCards([cards[i]]);
      cards[i] = makeJoker();
      this.stats.jokers++;
    }
    return cards;
  }

  /** 세트 교체. 매 턴 첫 교체 무료, 이후 20 → 40 → 80칩 */
  swap() {
    if (!this.canSwap()) throw new Error('swap not allowed');
    const cost = this.swapCost();
    if (this.active === 'player') this.run.chips -= cost;
    this.shoe.discardCards(this.slots);
    this.swapsThisTurn++;
    this.stats.swaps++;
    this.slots = this._dealSet();
    this.preShuffle = this.slots.slice();
    return [{ type: 'swapSet', cost, cards: this.slots.slice(), swapsThisTurn: this.swapsThisTurn }];
  }

  _genSwaps(n) {
    const pairs = [[0, 1], [1, 2], [0, 2]];
    const out = [];
    let prev = -1;
    for (let k = 0; k < n; k++) {
      let p = this.rng.int(3);
      if (p === prev) p = (p + 1 + this.rng.int(2)) % 3;
      prev = p;
      out.push(pairs[p].slice());
    }
    return out;
  }

  _applySwaps(swaps) {
    for (const [a, b] of swaps) {
      const t = this.slots[a];
      this.slots[a] = this.slots[b];
      this.slots[b] = t;
    }
  }

  /** 세트 확정: 카드가 뒤집히고 몬테 셔플 */
  confirm() {
    if (this.phase !== 'swap') throw new Error('confirm: phase ' + this.phase);
    this.preShuffle = this.slots.slice();
    const swaps = this._genSwaps(this.shuffleCfg.swaps);
    this._applySwaps(swaps);
    this.lastShuffle = { swaps, ms: this.shuffleCfg.ms, before: this.preShuffle.slice() };
    this.faceUp = false;
    this.phase = 'trick';
    if (this.active === 'rose' && !this.blindThisTurn) {
      this.roseKnown = trackKnowledge(this.slots, this.roseTrack, this.rng);
    }
    return [{ type: 'shuffle', swaps, ms: this.shuffleCfg.ms, blind: this.blindThisTurn }];
  }

  // ───────── 트릭 ─────────
  canUseTrick(index) {
    const id = this.run.hand[index];
    if (!id) return { ok: false, reason: 'none' };
    const threshold = trickThreshold(id, this.lines().player);
    const base = { id, threshold };
    if (this.active !== 'player' || this.phase !== 'trick') return { ...base, ok: false, reason: 'phase' };
    if (this.pendingDiscard) return { ...base, ok: false, reason: 'discard' };
    if (this.totals.player < threshold) return { ...base, ok: false, reason: 'heat' };
    if (this.fx.locked) return { ...base, ok: false, reason: 'locked' };
    if (this.hasRule('tax') && this.run.chips < this.cfg.chips.tax) return { ...base, ok: false, reason: 'tax' };
    switch (id) {
      case 'mirror':
        if (!this.hiddenSlots().length) return { ...base, ok: false, reason: 'nohidden' };
        break;
      case 'champagne':
        if (this.fx.champagne > 1) return { ...base, ok: false, reason: 'already' };
        break;
      case 'insurance':
        if (this.fx.insurance > 0) return { ...base, ok: false, reason: 'already' };
        break;
      case 'hawkeye':
        if (!this.lastShuffle) return { ...base, ok: false, reason: 'phase' };
        break;
      default:
        break;
    }
    return { ...base, ok: true };
  }

  /** 트릭 사용. target은 슬롯 번호(반지 거울, 소매 속 에이스, 카드 찢기) */
  useTrick(index, target = null) {
    const chk = this.canUseTrick(index);
    if (!chk.ok) throw new Error('useTrick: ' + chk.reason);
    const id = chk.id;
    const def = TRICKS[id];
    const lv = this.trickLevel(id);
    if (def.target === 'hidden' && !(target != null && this.slots[target] && (id === 'ace' || !this.known[target]))) {
      throw new Error('useTrick: bad target');
    }
    if (def.target === 'any' && !(target != null && this.slots[target])) throw new Error('useTrick: bad target');
    this.run.hand.splice(index, 1);
    const events = [{ type: 'trick', id, level: lv, target }];
    if (this.hasRule('tax')) {
      this.run.chips -= this.cfg.chips.tax;
      events.push({ type: 'tax', amount: this.cfg.chips.tax });
    }
    this.stats.tricksUsed++;
    this.stats.trickUse[id] = (this.stats.trickUse[id] || 0) + 1;
    this.fx.used.push(id);
    switch (id) {
      case 'mirror': {
        this.known[target] = true;
        events.push({ type: 'peek', slot: target, card: this.slots[target] });
        if (lv >= 2 && this.rng.chance(0.3)) {
          const rest = this.hiddenSlots();
          if (rest.length) {
            const s = this.rng.pick(rest);
            this.known[s] = true;
            events.push({ type: 'peek', slot: s, card: this.slots[s], bonus: true });
          }
        }
        break;
      }
      case 'hawkeye': {
        const ranges = lv >= 2 ? this.lastShuffle.before.map((c) => (c ? valueBand(this.expValue(c)) : null)) : null;
        events.push({ type: 'replay', swaps: this.lastShuffle.swaps, ms: this.lastShuffle.ms / 0.4, before: this.lastShuffle.before.slice(), ranges });
        break;
      }
      case 'counting': {
        const counts = { low: 0, mid: 0, high: 0 };
        for (const c of this.shoe.draw) counts[valueBand(this.expValue(c))]++;
        const live = this.liveSlots().map((i) => this.expValue(this.slots[i]));
        const avg = live.length ? live.reduce((a, b) => a + b, 0) / live.length : 0;
        const preview = lv >= 2 ? this.shoe.peek(1)[0] || null : null;
        events.push({ type: 'count', counts, remaining: this.shoe.draw.length, avg, preview });
        break;
      }
      case 'breath': {
        const amt = lv >= 2 ? 8 : 6;
        const from = this.totals.player;
        this.totals.player -= amt;
        this.breathPenalty += 1;
        events.push({ type: 'breath', from, to: this.totals.player, lineDelta: -1 });
        break;
      }
      case 'insurance': {
        this.fx.insurance = lv >= 2 ? 2 : 1;
        this.fx.insuranceBonus = lv >= 2;
        events.push({ type: 'insuranceOn', fixTo: this.lines().player - this.fx.insurance });
        break;
      }
      case 'ace': {
        const old = this.slots[target];
        this.shoe.discardCards([old]);
        const ace = makeSleeveAce();
        this.slots[target] = ace;
        this.known[target] = true;
        events.push({ type: 'aceSwap', slot: target, card: ace, old: lv >= 2 ? old : null });
        break;
      }
      case 'reshuffle': {
        const n = Math.max(1, this.shuffleCfg.swaps - (lv >= 2 ? 2 : 0));
        const before = this.slots.slice();
        this.preShuffle = before.slice();
        const swaps = this._genSwaps(n);
        this._applySwaps(swaps);
        this.lastShuffle = { swaps, ms: this.shuffleCfg.ms, before };
        this.known = [false, false, false];
        events.push({ type: 'reshuffle', before, swaps, ms: this.shuffleCfg.ms });
        break;
      }
      case 'tear': {
        const card = this.slots[target];
        this.slots[target] = null;
        this.shoe.discardCards([card]);
        this.fx.tear = target;
        this.fx.locked = true;
        this.known[target] = false;
        events.push({ type: 'tear', slot: target, card: lv >= 2 ? card : null });
        break;
      }
      case 'champagne': {
        this.fx.champagne = lv >= 2 ? 3 : 2;
        events.push({ type: 'champagneOn', mult: this.fx.champagne });
        break;
      }
      case 'handswap': {
        this.fx.handswap = true;
        this.fx.handswapChance = lv >= 2 ? 1 : 0.5;
        this.fx.locked = true;
        events.push({ type: 'handswapOn', chance: this.fx.handswapChance });
        break;
      }
      default:
        break;
    }
    if (isLastTrick(id)) this.fx.locked = true;
    return events;
  }

  _gainTrick(suit, reason) {
    const night = this.night;
    const pool = suit ? poolForSuit(suit, night) : unlockedTricks(night);
    if (!pool.length) return [];
    const id = this.rng.pick(pool);
    this.run.hand.push(id);
    const limit = this.run.handLimit ?? this.cfg.handLimit;
    if (this.run.hand.length > limit) this.pendingDiscard = true;
    return [{ type: 'gainTrick', id, reason, overflow: this.pendingDiscard }];
  }

  /** 손패 한도 초과 시 한 장 버리고 칩 +30 */
  discardTrick(index) {
    if (!this.pendingDiscard) throw new Error('discardTrick: nothing pending');
    const [id] = this.run.hand.splice(index, 1);
    this.run.chips += this.cfg.chips.overflow;
    const limit = this.run.handLimit ?? this.cfg.handLimit;
    this.pendingDiscard = this.run.hand.length > limit;
    return [{ type: 'discardTrick', id, chips: this.cfg.chips.overflow }];
  }

  // ───────── 하우스 룰 매수 ─────────
  canBuyout(ruleId) {
    if (this.over) return false;
    if (!this.houseRules.some((r) => r.id === ruleId)) return false;
    return this.run.chips >= this.buyoutCost();
  }
  buyout(ruleId) {
    if (!this.canBuyout(ruleId)) throw new Error('buyout not allowed');
    const cost = this.buyoutCost();
    this.run.chips -= cost;
    this.buyouts++;
    this.stats.buyouts++;
    this.houseRules = this.houseRules.filter((r) => r.id !== ruleId);
    if (ruleId === 'dealer_first') this.roseBonusTurns = 0;
    return [{ type: 'buyout', id: ruleId, cost }];
  }

  // ───────── 배분 · 공개 · 판정 ─────────
  canAssign(take, feed) {
    if (this.phase !== 'trick' || this.pendingDiscard) return false;
    const live = this.liveSlots();
    if (this.fx.tear != null) return take == null && live.includes(feed);
    return take !== feed && live.includes(take) && live.includes(feed);
  }

  /**
   * 활성 플레이어가 take 슬롯을 자기가 받고 feed 슬롯을 상대에게 먹인다. 나머지는 버린다.
   */
  assign(take, feed) {
    if (!this.canAssign(take, feed)) throw new Error(`assign: invalid ${take},${feed} phase=${this.phase}`);
    const act = this.active;
    const opp = otherSide(act);
    const events = [];
    const discard = this.liveSlots().filter((i) => i !== take && i !== feed);
    events.push({ type: 'assign', active: act, take, feed, discard, cards: this.slots.slice() });

    let swapped = false;
    if (this.fx.handswap && take != null) {
      swapped = this.rng.chance(this.fx.handswapChance);
      events.push({ type: 'handswap', success: swapped });
    }
    const deliveries = [];
    if (take != null) deliveries.push({ who: swapped ? opp : act, slot: take, card: this.slots[take], fromTake: true });
    deliveries.push({ who: opp, slot: feed, card: this.slots[feed], fromTake: false });

    for (const d of deliveries) {
      const card = d.card;
      if (card.rank === 'JOKER' && card.jokerValue == null) card.jokerValue = this.rng.chance(0.5) ? 15 : 0;
      const base = this.value(card);
      let mult = 1;
      if (act === 'player' && d.who === opp && this.fx.champagne > 1 && base > 0) mult = this.fx.champagne;
      const value = base * mult;
      const from = this.totals[d.who];
      this.totals[d.who] += value;
      if (d.who === 'player' && value > 0) this.stats.vipGain += value;
      events.push({ type: 'receive', who: d.who, slot: d.slot, card, base, mult, value, from, to: this.totals[d.who] });
    }

    // 트릭 획득: 플레이어가 자기 턴에 자기가 받은 카드의 문양
    const own = deliveries.find((d) => d.fromTake && d.who === 'player' && act === 'player');
    if (own && own.card.suit && !own.card.joker) events.push(...this._gainTrick(own.card.suit, 'suit'));

    const lines = this.lines();
    // 인슈어런스
    if (act === 'player' && this.fx.insurance > 0 && this.totals.player > lines.player) {
      const from = this.totals.player;
      this.totals.player = lines.player - this.fx.insurance;
      events.push({ type: 'insurance', from, to: this.totals.player });
      if (this.fx.insuranceBonus) events.push(...this._gainTrick(null, 'insurance'));
    }

    const lastCall = this.hasRule('last_call');
    const j = judge(this.totals, lines, { lastCall, overkillMargin: this.cfg.overkillMargin });
    this.lastJudge = { ...j, totals: { ...this.totals }, lines };
    events.push({ type: 'status', player: j.player, rose: j.rose, totals: { ...this.totals }, lines });

    for (const who of ['player', 'rose']) {
      const st = who === 'player' ? j.player : j.rose;
      if (st === 'blackjack') {
        const from = this.totals[who];
        this.totals[who] = 0;
        let chips = 0;
        if (who === 'player') {
          chips = this.cfg.chips.blackjack;
          this.run.chips += chips;
          this.stats.playerBlackjacks++;
        } else this.stats.roseBlackjacks++;
        events.push({ type: 'blackjack', who, from, chips });
      } else if (st === 'exact') {
        events.push({ type: 'exact', who });
      }
    }

    this.shoe.discardCards(this.slots.filter(Boolean));
    this.run.chips += this.cfg.chips.turn;
    events.push({ type: 'turnChips', amount: this.cfg.chips.turn });

    if (j.outcome) {
      this._finish(j.outcome, j.overkill, events);
    } else {
      this.phase = 'resolved';
    }
    return events;
  }

  _finish(outcome, overkill, events) {
    this.phase = 'over';
    this.result = outcome;
    this.overkill = !!overkill && outcome === 'win';
    const mult = this.highRollerSeen ? 2 : 1;
    const c = this.cfg.chips;
    const rewards = { base: 0, overkill: 0, mult };
    if (outcome === 'win') {
      rewards.base = c.win * mult;
      if (this.overkill) rewards.overkill = c.overkill * mult;
    } else if (outcome === 'draw') {
      rewards.base = c.draw * mult;
    }
    rewards.total = rewards.base + rewards.overkill;
    this.run.chips += rewards.total;
    this.rewards = rewards;
    events.push({ type: 'result', outcome, overkill: this.overkill, rewards, totals: { ...this.totals }, lines: this.lines() });
  }

  /** 디버그용 강제 결과 */
  forceResult(outcome, overkill = false) {
    const events = [];
    this._finish(outcome, overkill, events);
    return events;
  }

  /** 턴 마무리: 하우스 룰 체크(3의 배수 턴) → 활성 플레이어 교대 */
  endTurn() {
    if (this.phase !== 'resolved') throw new Error('endTurn: phase ' + this.phase);
    if (this.pendingDiscard) throw new Error('endTurn: discard pending');
    const events = [];
    const every = [].concat(this.cfg.houseRuleEvery);
    if (this.allowHouseRules && this.turn % every[Math.min(this.night, every.length) - 1] === 0) {
      events.push(...this._addHouseRule());
    }
    let next = otherSide(this.active);
    if (this.roseBonusTurns > 0 && next === 'player') {
      next = 'rose';
      this.roseBonusTurns--;
      this.houseRules = this.houseRules.filter((r) => r.id !== 'dealer_first');
      events.push({ type: 'dealerFirst' });
    }
    this.nextActive = next;
    this.fx = null;
    this.phase = 'idle';
    events.push({ type: 'next', active: next });
    return events;
  }

  _addHouseRule() {
    const id = pickHouseRule(
      {
        night: this.night,
        totals: this.totals,
        lines: this.lines(),
        handSize: this.run.hand.length,
        chips: this.run.chips,
        activeRules: this.activeRuleIds,
      },
      this.rng
    );
    if (!id) return [];
    this.houseRules.push({ id, turn: this.turn });
    this.stats.rulesAdded++;
    let removed = null;
    if (this.houseRules.length > this.cfg.maxHouseRules) {
      removed = this.houseRules.shift().id;
      if (removed === 'dealer_first') this.roseBonusTurns = 0;
    }
    if (id === 'high_roller') this.highRollerSeen = true;
    if (id === 'dealer_first') this.roseBonusTurns = 1;
    return [{ type: 'houseRule', id, removed, name: HOUSE_RULES[id].name }];
  }
}
