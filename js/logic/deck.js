// 덱과 슈. 매치마다 52장 표준 덱을 새로 섞어 슈로 쓰고, 3장 미만 남으면 버림 더미를 다시 섞는다.
import { SUITS, RANKS } from './rules.js';

let specialSeq = 0;

export function createDeck() {
  const cards = [];
  for (const s of SUITS) for (const r of RANKS) cards.push({ id: `${r}${s}`, rank: r, suit: s });
  return cards;
}

export function makeJoker() {
  return { id: `JOKER-${++specialSeq}`, rank: 'JOKER', suit: null, joker: true, jokerValue: null };
}

/** 소매 속 에이스로 바꿔치기된 카드 */
export function makeSleeveAce() {
  return { id: `SLEEVE-${++specialSeq}`, rank: 'A', suit: 'S', sleeve: true };
}

/** 카드 사양 문자열('7H', 'QS', 'JOKER') → 카드 */
export function parseCard(spec) {
  if (spec === 'JOKER') return makeJoker();
  const suit = spec.slice(-1);
  const rank = spec.slice(0, -1);
  return { id: `${rank}${suit}`, rank, suit };
}

export class Shoe {
  constructor(rng) {
    this.rng = rng;
    this.draw = rng.shuffle(createDeck());
    this.discard = [];
    this.reshuffles = 0;
  }
  /** 남은 장수가 n 미만이면 버림 더미를 섞어 아래에 붙인다 */
  ensure(n = 3) {
    if (this.draw.length < n && this.discard.length) {
      this.draw.push(...this.rng.shuffle(this.discard));
      this.discard = [];
      this.reshuffles++;
      return true;
    }
    return false;
  }
  deal(n = 3) {
    this.ensure(n);
    return this.draw.splice(0, n);
  }
  /** 특정 카드를 슈에서 꺼낸다(튜토리얼 고정 카드용). 슈에 없으면 버림 더미에서, 그래도 없으면 새로 만든다 */
  take(spec) {
    const want = parseCard(spec);
    if (want.joker) return want;
    for (const pile of [this.draw, this.discard]) {
      const i = pile.findIndex((c) => c.id === want.id);
      if (i >= 0) return pile.splice(i, 1)[0];
    }
    return want;
  }
  peek(n = 1) {
    this.ensure(n);
    return this.draw.slice(0, n);
  }
  discardCards(cards) {
    for (const c of cards) if (c && !c.joker && !c.sleeve) this.discard.push(c);
  }
}
