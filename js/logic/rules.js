// 게임 규칙 상수와 순수 함수. DOM 없음 — node --test와 tools/sim.mjs에서 그대로 쓴다.
// 수치는 11장 밸런스 시뮬레이션으로 조정된 최종값(DESIGN_NOTES.md 참고).

export const SUITS = ['S', 'H', 'D', 'C'];
export const SUIT_SYMBOL = { S: '♠', H: '♥', D: '♦', C: '♣' };
export const SUIT_NAME = { S: '스페이드', H: '하트', D: '다이아', C: '클럽' };
export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
export const BASE_VALUES = { A: 1, 2: 2, 3: 3, 4: 4, 5: 5, 6: 6, 7: 7, 8: 8, 9: 9, 10: 10, J: -1, Q: -3, K: 0 };
export const NUMERIC_RANKS = new Set(['A', '2', '3', '4', '5', '6', '7', '8', '9', '10']);

export const CONFIG = {
  playerBaseLine: 21,
  roseLines: [22, 23, 25, 28],
  winsNeeded: [2, 3, 3, 3],
  /** 교체 비용: 무료 교체를 다 쓴 다음부터 */
  swapCosts: [20, 40, 80],
  /** 밤별 몬테 셔플: 교환 횟수 / 한 번 교환 시간(ms) */
  shuffle: [
    { swaps: 3, ms: 450 },
    { swaps: 5, ms: 320 },
    { swaps: 7, ms: 240 },
    { swaps: 9, ms: 180 },
  ],
  /** 로제가 셔플 후 각 카드 위치를 아는 확률(카드마다 독립) */
  roseTrack: [0, 0.35, 0.45, 0.55],
  overkillMargin: 6,
  jokerChance: 1 / 3,
  /** 하우스 룰 추가 주기(밤별, 매치 턴 수가 이 값의 배수일 때) */
  houseRuleEvery: [2, 3, 3, 3],
  maxHouseRules: 2,
  buyoutBase: 60,
  buyoutStep: 40,
  handLimit: 4,
  handLimitMax: 6,
  chips: {
    start: 100,
    win: 100,
    overkill: 80,
    blackjack: 50,
    draw: 30,
    turn: 5,
    overflow: 30,
    tax: 20,
  },
  debt: 100_000_000,
};

export const isNumeric = (rank) => NUMERIC_RANKS.has(rank);

/**
 * 카드 값. ctx = { houseEdge, queenExit }
 * 조커는 받는 순간 jokerValue(0 또는 15)가 정해진다. 아직 정해지지 않았으면 null.
 */
export function cardValue(card, ctx = {}) {
  if (!card) return 0;
  if (card.rank === 'JOKER') return card.jokerValue ?? null;
  let v = BASE_VALUES[card.rank];
  if (card.rank === 'Q' && ctx.queenExit) v = 0;
  if (ctx.houseEdge && isNumeric(card.rank)) v += 1;
  return v;
}

/** 아직 정해지지 않은 조커의 기댓값(0/15 반반) */
export const JOKER_EXPECTED = 7.5;

export function expectedValue(card, ctx = {}) {
  if (!card) return 0;
  if (card.rank === 'JOKER') return card.jokerValue ?? JOKER_EXPECTED;
  return cardValue(card, ctx);
}

/** 값 범위 분류: 저(≤3) / 중(4~6) / 고(7+) */
export function valueBand(v) {
  if (v <= 3) return 'low';
  if (v <= 6) return 'mid';
  return 'high';
}

/**
 * 한 사람의 상태 판정.
 * @returns 'ok' | 'bust' | 'blackjack' | 'exact' (exact = 라스트 콜로 블랙잭 리셋 없이 생존)
 */
export function statusOf(total, line, lastCall = false) {
  if (total > line) return 'bust';
  if (total === line) return lastCall ? 'exact' : 'blackjack';
  return 'ok';
}

/**
 * 배분 직후 판정.
 * @returns {{player, rose, outcome: null|'win'|'lose'|'draw', overkill: boolean}}
 */
export function judge(totals, lines, { lastCall = false, overkillMargin = CONFIG.overkillMargin } = {}) {
  const player = statusOf(totals.player, lines.player, lastCall);
  const rose = statusOf(totals.rose, lines.rose, lastCall);
  let outcome = null;
  let overkill = false;
  if (player === 'bust' && rose === 'bust') outcome = 'draw';
  else if (player === 'bust') outcome = 'lose';
  else if (rose === 'bust') {
    outcome = 'win';
    overkill = totals.rose >= lines.rose + overkillMargin;
  }
  return { player, rose, outcome, overkill };
}

export function otherSide(who) {
  return who === 'player' ? 'rose' : 'player';
}

export function cardLabel(card) {
  if (!card) return '';
  if (card.rank === 'JOKER') return 'JOKER';
  return card.rank + (card.suit ? SUIT_SYMBOL[card.suit] : '');
}
