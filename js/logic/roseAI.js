// 로제 AI. 로제도 셔플을 "눈으로 추적"한다 — 카드마다 독립적으로 밤별 확률만큼 위치를 안다.
// 대사·표정·고민 시간은 이 모듈과 무관하다(lines.js 참고). 로제는 트릭을 쓰지 않고 하우스 룰을 쓴다.
import { statusOf } from './rules.js';

/**
 * 셔플 후 각 슬롯의 카드를 확률 p로 안다. 두 장을 알면 나머지 한 장은 소거법으로 안다.
 * @returns {Array<object|null>} 슬롯별로 아는 카드(모르면 null)
 */
export function trackKnowledge(slots, p, rng) {
  const known = slots.map((c) => (c && rng.chance(p) ? c : null));
  const unknown = slots.map((c, i) => (c && !known[i] ? i : -1)).filter((i) => i >= 0);
  if (unknown.length === 1) known[unknown[0]] = slots[unknown[0]];
  return known;
}

function permutations(arr) {
  if (arr.length <= 1) return [arr.slice()];
  const out = [];
  arr.forEach((x, i) => {
    const rest = arr.slice(0, i).concat(arr.slice(i + 1));
    for (const p of permutations(rest)) out.push([x, ...p]);
  });
  return out;
}

/**
 * 아는 정보와 모순되지 않는 모든 "슬롯 배치". 세트의 구성(어떤 카드 3장인지)은 공개 때 봤으므로 알고,
 * 위치를 모르는 카드들은 모르는 슬롯에 고르게 섞여 있다고 본다.
 */
export function consistentWorlds(slots, known) {
  const unknownSlots = [];
  const unknownCards = [];
  slots.forEach((c, i) => {
    if (c && !known[i]) {
      unknownSlots.push(i);
      unknownCards.push(c);
    }
  });
  if (!unknownSlots.length) return [slots.slice()];
  return permutations(unknownCards).map((perm) => {
    const w = slots.slice();
    unknownSlots.forEach((s, k) => (w[s] = perm[k]));
    return w;
  });
}

/** 카드 값 결과 분포. 정해지지 않은 조커는 0/15 반반 */
export function valueOutcomes(match, card) {
  if (card.rank === 'JOKER' && card.jokerValue == null) return [{ v: 0, p: 0.5 }, { v: 15, p: 0.5 }];
  return [{ v: match.value(card), p: 1 }];
}

/**
 * 한쪽(me) 관점의 결과 점수. myT/oppT는 배분 후 합계, myL/oppL은 라인.
 */
export function outcomeScore(myT, myL, oppT, oppL, lastCall, overkillAt = 0) {
  const ms = statusOf(myT, myL, lastCall);
  const os = statusOf(oppT, oppL, lastCall);
  if (ms === 'bust' && os === 'bust') return -40;
  if (ms === 'bust') return -100;
  if (os === 'bust') return 100 + Math.min(20, oppT - oppL) + (overkillAt && oppT >= oppL + overkillAt ? 60 : 0);
  let s = 0;
  if (ms === 'blackjack') s += 25;
  if (os === 'blackjack') s -= 30;
  const myAfter = ms === 'blackjack' ? 0 : myT;
  const oppAfter = os === 'blackjack' ? 0 : oppT;
  s += 18 * (oppAfter / oppL) - 14 * (Math.max(0, myAfter) / myL);
  return s;
}

/** 로제의 교체 판단 */
export function roseWantsSwap(match, rng) {
  if (!match.canSwap() || match.swapsThisTurn > 0) return false; // 첫(무료) 교체만
  const lines = match.lines();
  const slack = lines.rose - match.totals.rose;
  const pSlack = lines.player - match.totals.player;
  const vals = match.slots.map((c) => match.expValue(c));
  const busting = vals.filter((v) => v > slack).length;
  if (match.night >= 3) {
    // 플레이어를 몰아붙일 수 있는 고값 카드가 있으면 유지하는 경향
    const pressure = vals.some((v) => v >= 6 && v > pSlack - 2 && v <= slack);
    if (pressure && rng.chance(0.75)) return false;
  }
  return busting >= 2 && slack <= 6;
}

/** 로제의 배분: 아는 카드 중 자기 몫은 블랙잭/가장 안전한 카드, 플레이어 몫은 버스트시키거나 라인에 가장 가깝게. 모르면 랜덤 */
export function roseChooseAssignment(match, rng) {
  const live = match.liveSlots();
  if (match.blindThisTurn || match.roseKnown.every((k) => !k)) {
    const a = rng.pick(live);
    const rest = live.filter((i) => i !== a);
    return { take: a, feed: rng.pick(rest) };
  }
  return bestAssignment(match, 'rose', match.roseKnown, rng);
}

/**
 * 기대 점수가 가장 높은 배분. who = 배분하는 쪽, known = 그쪽이 아는 슬롯 카드.
 * opts: { champagne, handswapChance, tear }
 */
export function bestAssignment(match, who, known, rng, opts = {}) {
  const live = match.liveSlots();
  const worlds = consistentWorlds(match.slots, known);
  const lines = match.lines();
  const lastCall = match.hasRule('last_call');
  const opp = who === 'player' ? 'rose' : 'player';
  const myL = lines[who];
  const oppL = lines[opp];
  const champ = opts.champagne || 1;
  const hs = opts.handswapChance || 0;
  const insurance = opts.insurance || 0;
  // 오버킬이 필요한 밤: 상대를 라인+여유 이상으로 터뜨리는 결과에 가산점
  const okAt = opts.wantOverkill ? match.cfg?.overkillMargin ?? 10 : 0;
  const candidates = [];
  const tear = match.fx?.tear;
  for (const t of tear != null ? [null] : live) {
    for (const f of live) {
      if (f === t) continue;
      let score = 0;
      for (const w of worlds) {
        const tOut = t == null ? [{ v: 0, p: 1 }] : valueOutcomes(match, w[t]);
        const fOut = valueOutcomes(match, w[f]);
        for (const a of tOut) {
          for (const b of fOut) {
            const feedV = b.v > 0 ? b.v * champ : b.v;
            const takeAsOpp = a.v > 0 ? a.v * champ : a.v;
            let myT = match.totals[who] + a.v;
            if (insurance && myT > myL) myT = myL - insurance;
            const normal = outcomeScore(myT, myL, match.totals[opp] + feedV, oppL, lastCall, okAt);
            let s = normal;
            if (hs > 0 && t != null) {
              const swapped = outcomeScore(match.totals[who], myL, match.totals[opp] + feedV + takeAsOpp, oppL, lastCall, okAt);
              s = hs * swapped + (1 - hs) * normal;
            }
            score += s * a.p * b.p;
          }
        }
      }
      score /= worlds.length;
      candidates.push({ take: t, feed: f, score: score + rng.next() * 0.01 });
    }
  }
  candidates.sort((x, y) => y.score - x.score);
  return { take: candidates[0].take, feed: candidates[0].feed, score: candidates[0].score };
}
