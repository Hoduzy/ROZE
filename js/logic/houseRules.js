// 하우스 룰(로제의 반격). 매치 턴 수가 3의 배수가 될 때 하나씩 추가된다.

export const HOUSE_RULES = {
  house_edge: { id: 'house_edge', name: '하우스 엣지', from: 1, desc: '숫자 카드(A~10)의 값 +1.' },
  blind_deal: { id: 'blind_deal', name: '블라인드 딜', from: 1, desc: '세트를 공개하지 않고 바로 셔플한다. 교체 불가.' },
  joker: { id: 'joker', name: '조커 투입', from: 2, desc: '딜할 때마다 1/3 확률로 세트 1장이 조커(받는 순간 0 또는 15).' },
  high_roller: { id: 'high_roller', name: '하이 롤러', from: 2, desc: '양쪽 라인 −3. 이번 매치 보상 2배.' },
  dealer_first: { id: 'dealer_first', name: '딜러 우선', from: 3, desc: '다음 턴도 로제 턴. 한 번 발동하면 사라진다.' },
  tax: { id: 'tax', name: '세금', from: 3, desc: '트릭 1장 쓸 때마다 20칩.' },
  last_call: { id: 'last_call', name: '라스트 콜', from: 4, desc: '블랙잭 리셋 무효. 정확히 라인이면 그냥 생존.' },
  queen_exit: { id: 'queen_exit', name: '퀸의 퇴장', from: 4, desc: 'Q가 −2 대신 0.' },
};

export const HOUSE_RULE_IDS = Object.keys(HOUSE_RULES);

export function availableRules(night) {
  return HOUSE_RULE_IDS.filter((id) => HOUSE_RULES[id].from <= night);
}

/**
 * 로제가 지금 자기에게 유리한 룰을 우선해서 고른다(가중 랜덤).
 * view: { night, totals, lines, active, handSize, chips, activeRules: [] }
 */
export function ruleWeights(view) {
  const pSlack = view.lines.player - view.totals.player;
  const rSlack = view.lines.rose - view.totals.rose;
  const pHeat = view.totals.player / Math.max(1, view.lines.player);
  const w = {};
  // 숫자 카드 +1: 플레이어가 라인에 가까울수록 위협적
  w.house_edge = 1 + (pSlack <= 6 ? 1.2 : 0) + (rSlack > pSlack ? 0.6 : 0);
  // 블라인드 딜: 정보 싸움을 지운다. 플레이어가 트릭을 많이 쥐고 있을수록
  w.blind_deal = 0.9 + view.handSize * 0.25;
  // 조커: 15가 나오면 누구든 터진다 — 로제 여유가 클 때 유리
  w.joker = 0.8 + (rSlack > pSlack ? 1.2 : 0.2);
  // 하이 롤러: 양쪽 라인 −3. 로제 여유가 더 크면 유리
  w.high_roller = 0.6 + Math.max(0, rSlack - pSlack) * 0.35;
  // 딜러 우선: 로제가 여유 있을 때 턴을 더 가져가는 것이 유리
  w.dealer_first = 0.7 + (rSlack >= 8 ? 1.2 : 0) + (pSlack <= 5 ? 0.6 : 0);
  // 세금: 트릭과 칩을 압박
  w.tax = 0.4 + view.handSize * 0.35 + (view.chips < 60 ? 0.6 : 0);
  // 라스트 콜: 플레이어가 블랙잭에 가까울수록
  w.last_call = 0.8 + pHeat * 1.4;
  // 퀸의 퇴장: 음수 카드를 지운다
  w.queen_exit = 0.8 + (pSlack <= 6 ? 0.8 : 0);
  return w;
}

export function pickHouseRule(view, rng) {
  const candidates = availableRules(view.night).filter((id) => !view.activeRules.includes(id));
  if (!candidates.length) return null;
  const w = ruleWeights(view);
  return rng.weighted(candidates, candidates.map((id) => w[id] ?? 1));
}

export function buyoutCost(buyoutsThisMatch, cfg) {
  return cfg.buyoutBase + cfg.buyoutStep * buyoutsThisMatch;
}
