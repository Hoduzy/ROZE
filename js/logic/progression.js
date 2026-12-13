// 진행 구조: 런/밤/마커/VIP/빚/단서/상점/슬롯/엔딩 판정. DOM 없음.
import { CONFIG } from './rules.js';
import { TRICKS, unlockedTricks } from './tricks.js';

// ───────── VIP 등급 (영구 성장) ─────────
export const VIP_RANKS = [
  { rank: 1, points: 50, reward: '밤 시작 시 반지 거울 1장' },
  { rank: 2, points: 150, reward: '마커 +1' },
  { rank: 3, points: 300, reward: '플레이어 라인 +1' },
  { rank: 4, points: 500, reward: '마커 +1 (총 2)' },
  { rank: 5, points: 800, reward: '밤 시작 트릭 2장' },
  { rank: 6, points: 1200, reward: '마커 +1 (총 3)' },
];

export function vipRank(points) {
  let r = 0;
  for (const v of VIP_RANKS) if (points >= v.points) r = v.rank;
  return r;
}
export const vipMarkers = (rank) => (rank >= 6 ? 3 : rank >= 4 ? 2 : rank >= 2 ? 1 : 0);
export const vipLineBonus = (rank) => (rank >= 3 ? 1 : 0);
export const vipStartTricks = (rank) => (rank >= 5 ? 2 : rank >= 1 ? 1 : 0);
export function nextVipRank(points) {
  return VIP_RANKS.find((v) => points < v.points) || null;
}

// ───────── 단서 ─────────
export const CLUE_IDS = [
  'clue_ledger', 'clue_drink_note', 'clue_old_chip', 'clue_photo',
  'clue_receipt', 'clue_contract_draft', 'clue_letter', 'clue_ring',
];
export const CLUE_NIGHT = {
  clue_ledger: 1, clue_drink_note: 1, clue_old_chip: 2, clue_photo: 2,
  clue_receipt: 3, clue_contract_draft: 3, clue_letter: 4, clue_ring: 4,
};
export const SAFE_CODE = '0314';

// ───────── 상점 ─────────
export const SHOP = {
  trick_lv2: { id: 'trick_lv2', name: '트릭 Lv2 강화', price: 150 },
  hand_plus: { id: 'hand_plus', name: '손패 +1', price: 200 },
  line_plus: { id: 'line_plus', name: '플레이어 라인 +1', price: 250 },
  free_swap: { id: 'free_swap', name: '턴당 무료 교체 +1', price: 300 },
};

// ───────── 슬롯머신 ─────────
export const SLOT_SYMBOLS = ['rose', 'S', 'H', 'D', 'C', '7'];
export const SLOT_BETS = [10, 30, 50];
export const SLOT_SPINS_PER_NIGHT = 10;

export function newMeta() {
  return {
    vipPoints: 0,
    carryChips: 0,
    gallery: { endings: [], clues: [], faces: [], special: [] },
    tutorialDone: false,
    runs: 0,
    clears: 0,
  };
}

export function newRun(meta) {
  const rank = vipRank(meta.vipPoints);
  const carry = meta.carryChips || 0;
  meta.carryChips = 0;
  return {
    v: 1,
    night: 1,
    wins: 0,
    overkills: 0,
    matchesThisNight: 0,
    markers: vipMarkers(rank),
    markersLost: 0,
    chips: CONFIG.chips.start + carry,
    carried: carry,
    hand: [],
    handLimit: CONFIG.handLimit,
    trickLevels: {},
    freeSwaps: 1,
    freeSwapBought: false,
    lineShop: 0,
    clues: [],
    debt: CONFIG.debt,
    firstActive: 'player',
    lastMatchOverkill: false,
    pendingClueReactions: [],
    tutorialPending: !meta.tutorialDone,
    flags: {
      bartenderTalks: 0,
      catTalkedNights: [],
      hasKey: false,
      safeOpened: false,
      safeHintBought: false,
      slotSpins: 0,
      ringAsked: false,
      // 숨겨진 사무실: 서랍 속 물건 발견 / 특별 이벤트 완료 / 다음 매치 첫 대사 대기
      specialOfficeClue: false,
      specialOfficeDone: false,
      specialOfficeMatchLine: false,
      sofaNight: 0,
    },
    stats: { matches: 0, wins: 0, losses: 0, draws: 0, overkills: 0 },
    savePoint: null,
  };
}

export function nightConfig(night) {
  return {
    night,
    roseLine: CONFIG.roseLines[night - 1],
    winsNeeded: CONFIG.winsNeeded[night - 1],
    needOverkill: night === 3,
  };
}

export function playerLine(run, meta) {
  return CONFIG.playerBaseLine + vipLineBonus(vipRank(meta.vipPoints)) + (run.lineShop || 0);
}

/** 밤 시작: 손패를 비우고 VIP 시작 트릭 지급 */
export function startNight(run, meta, rng) {
  run.hand = [];
  run.wins = 0;
  run.overkills = 0;
  run.matchesThisNight = 0;
  run.firstActive = 'player';
  run.flags.slotSpins = 0;
  const rank = vipRank(meta.vipPoints);
  const n = vipStartTricks(rank);
  const gifts = [];
  if (n >= 1) gifts.push('mirror');
  if (n >= 2) {
    const pool = unlockedTricks(run.night).filter((id) => id !== 'mirror');
    gifts.push(rng.pick(pool));
  }
  run.hand.push(...gifts);
  return { gifts };
}

export function isNightCleared(run) {
  const c = nightConfig(run.night);
  return run.wins >= c.winsNeeded && (!c.needOverkill || run.overkills >= 1);
}

/** 4밤의 마지막 매치(이기면 클리어) — 라스트 콜 상시 적용 */
export function isFinalMatch(run) {
  return run.night === 4 && run.wins >= nightConfig(4).winsNeeded - 1;
}

/** 지금부터 빚을 0으로 만들기까지 필요한 최소 승수 */
export function remainingRequiredWins(run) {
  const c = nightConfig(run.night);
  let here = Math.max(0, c.winsNeeded - run.wins);
  if (c.needOverkill && run.overkills < 1) here = Math.max(1, here);
  let later = 0;
  for (let n = run.night + 1; n <= 4; n++) later += nightConfig(n).winsNeeded;
  return here + later;
}

/** 이번 승리로 줄어드는 빚. 4번째 밤 마지막 승리에서 정확히 0이 된다 */
export function debtCutForWin(run) {
  const r = Math.max(1, remainingRequiredWins(run));
  if (r === 1) return run.debt;
  return Math.floor(run.debt / r / 10000) * 10000;
}

export function matchOptions(run, meta) {
  const c = nightConfig(run.night);
  const tutorial = run.night === 1 && run.matchesThisNight === 0 && run.tutorialPending;
  return {
    night: run.night,
    playerLine: playerLine(run, meta),
    roseLine: c.roseLine,
    firstActive: tutorial ? 'player' : run.firstActive,
    permanentRules: isFinalMatch(run) ? ['last_call'] : [],
    tutorial,
    scriptedSets: tutorial ? TUTORIAL_SETS : null,
  };
}

/** 튜토리얼: 처음 세 턴은 정해진 카드 (플레이어 → 로제 → 플레이어) */
export const TUTORIAL_SETS = [
  ['2H', 'KS', '9C'],
  ['4D', 'QC', '7S'],
  ['3S', '8D', 'JH'],
];

/**
 * 매치 결과 반영.
 * @param result { outcome: 'win'|'lose'|'draw', overkill, vipGain }
 * @returns { next, debtCut, rankUp, keyGained, nightCleared, markerGained }
 *   next: 'lounge' | 'night_end' | 'balcony' | 'bad_end' | 'rematch' | 'ending'
 */
export function applyMatchResult(run, meta, result) {
  const out = { next: null, debtCut: 0, rankUp: null, keyGained: false, nightCleared: false, markerGained: 0 };
  const before = vipRank(meta.vipPoints);
  meta.vipPoints += Math.max(0, result.vipGain || 0);
  const after = vipRank(meta.vipPoints);
  if (after > before) {
    out.rankUp = after;
    for (let r = before + 1; r <= after; r++) {
      if (r === 2 || r === 4 || r === 6) {
        run.markers++;
        out.markerGained++;
      }
    }
  }
  run.stats.matches++;
  run.matchesThisNight++;
  if (result.outcome === 'win') {
    const wasFinal = isFinalMatch(run);
    out.debtCut = debtCutForWin(run);
    run.debt -= out.debtCut;
    run.wins++;
    run.stats.wins++;
    if (result.overkill) {
      run.overkills++;
      run.stats.overkills++;
    }
    run.firstActive = 'rose'; // 다음 매치는 직전 매치 패자가 먼저
    out.nightCleared = isNightCleared(run);
    // 사무실 열쇠: 오버킬 즉시가 아니라, 3밤을 (3승 + 오버킬로) 끝낸 마지막 매치 뒤에 받는다.
    // 4밤으로 넘어가기 전 라운지에서 바로 사무실에 들어갈 수 있고, 4밤에도 계속 쓸 수 있다(4밤 편지).
    if (run.night === 3 && out.nightCleared && !run.flags.hasKey) {
      run.flags.hasKey = true;
      out.keyGained = true;
    }
    if (run.night === 4 && out.nightCleared) {
      run.lastMatchOverkill = !!(wasFinal && result.overkill);
      out.next = 'ending';
    } else {
      out.next = 'lounge';
    }
  } else if (result.outcome === 'lose') {
    run.stats.losses++;
    run.firstActive = 'player';
    if (run.markers > 0) {
      run.markers--;
      run.markersLost++;
      out.next = 'balcony';
    } else {
      out.next = 'bad_end';
    }
  } else {
    run.stats.draws++;
    out.next = 'rematch';
  }
  if (run.tutorialPending && run.night === 1) {
    run.tutorialPending = false;
    meta.tutorialDone = true;
  }
  return out;
}

/** 다음 밤으로 */
export function advanceNight(run) {
  run.night = Math.min(4, run.night + 1);
}

/**
 * 4밤 클리어 시 엔딩 판정.
 * @returns 'true' | 'secret' | 'choice' | 'normal'  (choice는 "다음에도 오겠다/떠난다" 선택 필요)
 */
export function determineEnding(run) {
  const n = run.clues.length;
  if (n >= 8 && run.lastMatchOverkill) return run.markersLost === 0 ? 'secret' : 'true';
  if (n >= 4) return 'choice';
  return 'normal';
}

export function endingFromChoice(choice) {
  return choice === 'stay' ? 'good' : 'normal';
}

export const ENDING_CG = {
  bad: 'end_contract',
  normal: 'end_freedom',
  good: 'end_stay',
  true: 'end_true',
  secret: 'end_secret',
};

/** 갤러리 CG 목록(엔딩 하나에 CG가 여러 장일 수 있다). 해당 엔딩을 보면 열린다 */
export const GALLERY_CGS = [
  { end: 'bad', cg: 'end_contract' },
  { end: 'bad', cg: 'end_contract_alt', part: 2 },
  { end: 'normal', cg: 'end_freedom' },
  { end: 'good', cg: 'end_stay' },
  { end: 'true', cg: 'end_true' },
  { end: 'secret', cg: 'end_secret' },
];

/** 런 종료 처리(갤러리 기록, 게임오버 시 칩 50% 이월) */
export function finishRun(meta, run, ending) {
  const g = meta.gallery;
  const add = (arr, v) => {
    if (!arr.includes(v)) arr.push(v);
  };
  add(g.endings, ending);
  if (ending === 'secret') add(g.endings, 'true');
  for (const c of run.clues) add(g.clues, c);
  if (ending === 'bad') meta.carryChips = Math.floor(Math.max(0, run.chips) * 0.5);
  else meta.clears = (meta.clears || 0) + 1;
  meta.runs = (meta.runs || 0) + 1;
}

// ───────── 단서 ─────────
export const hasClue = (run, id) => run.clues.includes(id);

export function canFindClue(run, id) {
  if (hasClue(run, id)) return false;
  const f = run.flags;
  switch (id) {
    case 'clue_ledger': return run.night >= 1;
    case 'clue_drink_note': return f.bartenderTalks >= 2;
    case 'clue_old_chip': return run.night >= 2;
    case 'clue_photo': return run.night >= 2 && f.catTalkedNights.length > 0;
    case 'clue_receipt': return run.night >= 3 && f.hasKey;
    case 'clue_contract_draft': return run.night >= 3 && f.hasKey && f.safeOpened;
    case 'clue_letter': return run.night >= 4 && f.hasKey;
    case 'clue_ring': return run.night === 4 && isFinalMatch(run) && CLUE_IDS.filter((c) => c !== 'clue_ring').every((c) => hasClue(run, c));
    default: return false;
  }
}

/** 단서 획득. 새로 얻었으면 true */
export function findClue(run, meta, id) {
  if (!canFindClue(run, id)) return false;
  run.clues.push(id);
  run.pendingClueReactions.push(id);
  if (meta && !meta.gallery.clues.includes(id)) meta.gallery.clues.push(id);
  return true;
}

export function talkBartender(run, meta) {
  run.flags.bartenderTalks++;
  let clue = null;
  if (run.flags.bartenderTalks >= 2 && findClue(run, meta, 'clue_drink_note')) clue = 'clue_drink_note';
  return { count: run.flags.bartenderTalks, clue };
}

export function talkCat(run) {
  if (!run.flags.catTalkedNights.includes(run.night)) run.flags.catTalkedNights.push(run.night);
}

export const SAFE_HINT_PRICE = 200;
export function canBuySafeHint(run) {
  return run.night >= 3 && !run.flags.safeHintBought && run.chips >= SAFE_HINT_PRICE;
}
export function buySafeHint(run) {
  if (!canBuySafeHint(run)) return false;
  run.chips -= SAFE_HINT_PRICE;
  run.flags.safeHintBought = true;
  return true;
}

/** 금고 다이얼. 맞으면 계약서 초안 획득 */
export function trySafe(run, meta, code) {
  if (code !== SAFE_CODE) return { ok: false };
  run.flags.safeOpened = true;
  const clue = findClue(run, meta, 'clue_contract_draft') ? 'clue_contract_draft' : null;
  return { ok: true, clue };
}

// ───────── 상점 ─────────
export function shopCheck(run, itemId, trickId) {
  const item = SHOP[itemId];
  if (!item) return { ok: false, reason: 'unknown' };
  if (run.chips < item.price) return { ok: false, reason: 'chips' };
  switch (itemId) {
    case 'trick_lv2':
      if (!trickId || !TRICKS[trickId]) return { ok: false, reason: 'trick' };
      if ((run.trickLevels[trickId] || 1) >= 2) return { ok: false, reason: 'max' };
      if (TRICKS[trickId].unlock > run.night) return { ok: false, reason: 'locked' };
      break;
    case 'hand_plus':
      if (run.handLimit >= CONFIG.handLimitMax) return { ok: false, reason: 'max' };
      break;
    case 'line_plus':
      if (run.lineShop >= 2) return { ok: false, reason: 'max' };
      break;
    case 'free_swap':
      if (run.freeSwapBought) return { ok: false, reason: 'max' };
      break;
    default:
      break;
  }
  return { ok: true };
}

export function buy(run, itemId, trickId) {
  const chk = shopCheck(run, itemId, trickId);
  if (!chk.ok) return chk;
  run.chips -= SHOP[itemId].price;
  switch (itemId) {
    case 'trick_lv2':
      run.trickLevels[trickId] = 2;
      break;
    case 'hand_plus':
      run.handLimit++;
      break;
    case 'line_plus':
      run.lineShop++;
      break;
    case 'free_swap':
      run.freeSwapBought = true;
      run.freeSwaps = 2;
      break;
    default:
      break;
  }
  return { ok: true };
}

// ───────── 슬롯머신 ─────────
export function slotPayout(reels, bet) {
  const [a, b, c] = reels;
  if (a === b && b === c) {
    if (a === '7') return { mult: 20, payout: bet * 20, kind: 'jackpot' };
    if (a === 'rose') return { mult: 10, payout: bet * 10, kind: 'rose' };
    return { mult: 5, payout: bet * 5, kind: 'suit' };
  }
  if (a === b || b === c || a === c) return { mult: 1.5, payout: Math.floor(bet * 1.5), kind: 'pair' };
  return { mult: 0, payout: 0, kind: 'none' };
}

export function canSpin(run, bet) {
  return SLOT_BETS.includes(bet) && run.flags.slotSpins < SLOT_SPINS_PER_NIGHT && run.chips >= bet;
}

export function spinSlot(run, bet, rng) {
  if (!canSpin(run, bet)) return null;
  run.chips -= bet;
  run.flags.slotSpins++;
  const reels = [rng.pick(SLOT_SYMBOLS), rng.pick(SLOT_SYMBOLS), rng.pick(SLOT_SYMBOLS)];
  const res = slotPayout(reels, bet);
  run.chips += res.payout;
  return { reels, ...res, bet };
}

// ───────── 숨겨진 사무실 특별 이벤트 ─────────
// 3밤부터 사무실 서랍에서 숨겨진 물건(clue_condom)을 발견할 수 있다. 엔딩 조건의 단서 8개와는 별개다.
// 발견만으로는 아무 일도 일어나지 않고, 그 뒤 소파를 눌렀을 때만 특별 이벤트가 시작된다(한 런에 한 번).
export const SPECIAL_OFFICE_CLUE = 'clue_condom';
/** 갤러리 '특별 CG' (이벤트를 마치면 둘 다 열린다) */
export const SPECIAL_CGS = [
  { cg: 'special_office', title: '오늘만큼은', sub: '숨겨진 사무실 #1' },
  { cg: 'special_office_after', title: '우리 둘만의 비밀', sub: '숨겨진 사무실 #2' },
];

export function canFindSpecialOfficeClue(run) {
  return !!run && run.night >= 3 && !run.flags.specialOfficeClue && !run.flags.specialOfficeDone;
}
/** 서랍에서 발견. 플래그만 저장하고 이벤트는 시작하지 않는다 */
export function findSpecialOfficeClue(run) {
  if (!canFindSpecialOfficeClue(run)) return false;
  run.flags.specialOfficeClue = true;
  return true;
}
/** 소파를 눌렀을 때: 'special'(특별 이벤트) / 'normal'(기존 소파) */
export function sofaEventKind(run) {
  return run?.flags.specialOfficeClue && !run.flags.specialOfficeDone ? 'special' : 'normal';
}
/** 특별 이벤트 완료: 다시 일어나지 않게 하고, 다음 매치 첫 대사를 예약하고, 갤러리 CG를 연다 */
export function completeSpecialOffice(run, meta) {
  run.flags.specialOfficeDone = true;
  run.flags.specialOfficeMatchLine = true;
  const g = galleryOf(meta);
  for (const { cg } of SPECIAL_CGS) if (!g.special.includes(cg)) g.special.push(cg);
}
/** 다음 매치 시작 때 한 번만 true */
export function takeSpecialMatchLine(run) {
  if (!run?.flags.specialOfficeMatchLine) return false;
  run.flags.specialOfficeMatchLine = false;
  return true;
}
/** 예전 세이브에 없는 갤러리 칸을 채운다 */
export function galleryOf(meta) {
  if (!meta.gallery || typeof meta.gallery !== 'object') meta.gallery = newMeta().gallery;
  const g = meta.gallery;
  for (const k of Object.keys(newMeta().gallery)) if (!Array.isArray(g[k])) g[k] = [];
  return g;
}

// ───────── 데이터 검증/복구 ─────────
/** 저장된 런을 불러올 때 누락 필드를 채운다 */
export function reviveRun(saved, meta) {
  if (!saved || typeof saved !== 'object' || saved.v !== 1) return null;
  const base = newRun({ ...meta, carryChips: 0 });
  const run = { ...base, ...saved, flags: { ...base.flags, ...(saved.flags || {}) }, stats: { ...base.stats, ...(saved.stats || {}) } };
  if (!Array.isArray(run.hand)) run.hand = [];
  if (!Array.isArray(run.clues)) run.clues = [];
  if (!Array.isArray(run.pendingClueReactions)) run.pendingClueReactions = [];
  run.night = Math.min(4, Math.max(1, run.night | 0));
  return run;
}
