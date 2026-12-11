// 트릭 카드 정의. "문턱이지 비용이 아니다": 내 합계가 문턱 이상이면 쓸 수 있고, 써도 합계는 줄지 않는다.

export const TRICKS = {
  mirror: {
    id: 'mirror', name: '반지 거울', suit: 'D', threshold: 2, unlock: 1, target: 'hidden',
    lv1: '뒤집힌 카드 1장을 확인한다.',
    lv2: '30% 확률로 1장을 더 확인한다.',
  },
  hawkeye: {
    id: 'hawkeye', name: '매의 눈', suit: 'D', threshold: 4, unlock: 2,
    lv1: '방금 셔플을 0.4배속으로 다시 재생한다.',
    lv2: '재생 중 카드 테두리에 값 범위 색(저 0~3 / 중 4~6 / 고 7+)이 보인다.',
  },
  counting: {
    id: 'counting', name: '카운팅 노트', suit: 'D', threshold: 3, unlock: 3,
    lv1: '남은 슈의 저/중/고 장수와 이번 세트 평균을 본다.',
    lv2: '다음 세트의 1장을 미리 본다.',
  },
  breath: {
    id: 'breath', name: '숨 고르기', suit: 'H', threshold: 6, unlock: 1,
    lv1: '내 합계 −6. 대신 이번 매치 내 라인 −1.',
    lv2: '내 합계 −8. 대신 이번 매치 내 라인 −1.',
  },
  insurance: {
    id: 'insurance', name: '인슈어런스', suit: 'H', threshold: 'line-5', unlock: 2,
    lv1: '이번 턴에 버스트하면 합계를 라인−1로 고정한다.',
    lv2: '라인−2로 고정하고 트릭 1장을 얻는다.',
  },
  ace: {
    id: 'ace', name: '소매 속 에이스', suit: 'C', threshold: 8, unlock: 2, target: 'hidden',
    lv1: '지정한 뒤집힌 카드를 A(1)로 바꿔치기한다. 원래 카드는 모른다.',
    lv2: '바꿔치기한 원래 카드를 확인한다.',
  },
  reshuffle: {
    id: 'reshuffle', name: '판 갈이', suit: 'C', threshold: 8, unlock: 3,
    lv1: '세트 3장을 다시 앞면으로 공개한 뒤 새로 셔플한다.',
    lv2: '새 셔플의 교환 횟수 −2.',
  },
  tear: {
    id: 'tear', name: '카드 찢기', suit: 'C', threshold: 10, unlock: 1, target: 'any', last: true,
    lv1: '카드 1장을 찢어 없앤다. 이번 턴 나는 받지 않고, 남은 2장 중 1장을 먹이고 1장은 버린다.',
    lv2: '찢은 카드를 확인한다.',
  },
  champagne: {
    id: 'champagne', name: '샴페인 세례', suit: 'S', threshold: 12, unlock: 1,
    lv1: '이번 턴 상대에게 가는 카드 값 ×2 (음수/0은 그대로).',
    lv2: '×3.',
  },
  handswap: {
    id: 'handswap', name: '손바꿈', suit: 'S', threshold: 14, unlock: 2, last: true,
    lv1: '50% 확률로 이번 턴 나는 받지 않고 상대가 2장을 받는다(실패 시 평소대로).',
    lv2: '100% 성공.',
  },
};

export const TRICK_IDS = Object.keys(TRICKS);

/** 트릭 문턱. 인슈어런스는 "내 라인 − 5" */
export function trickThreshold(id, playerLine) {
  const t = TRICKS[id].threshold;
  if (t === 'line-5') return playerLine - 5;
  return t;
}

export function unlockedTricks(night) {
  return TRICK_IDS.filter((id) => TRICKS[id].unlock <= night);
}

/** 해당 문양 풀에서 해금된 트릭 */
export function poolForSuit(suit, night) {
  return TRICK_IDS.filter((id) => TRICKS[id].suit === suit && TRICKS[id].unlock <= night);
}

/** 이 트릭을 쓰면 그 턴 트릭 사용이 끝난다(배분 방식을 바꾸는 트릭) */
export function isLastTrick(id) {
  return !!TRICKS[id].last;
}
