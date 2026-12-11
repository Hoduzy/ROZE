// 플레이어 봇(시뮬레이터·자동 플레이 테스트용). DOM 없음.
//  - random: 추적 0%, 트릭 안 씀, 배분 랜덤
//  - skilled: 셔플 추적 확률 60%, 트릭을 탐욕적으로 사용, 교체·하우스 룰 매수를 합리적으로 판단
import { trackKnowledge, bestAssignment, roseWantsSwap, roseChooseAssignment } from './roseAI.js';
import { trickThreshold } from './tricks.js';
import { Match } from './match.js';

export function playRoseTurn(m, rng) {
  if (roseWantsSwap(m, rng)) m.swap();
  m.confirm();
  const { take, feed } = roseChooseAssignment(m, rng);
  return m.assign(take, feed);
}

function discardOverflow(m) {
  const order = ['counting', 'reshuffle', 'hawkeye', 'mirror', 'insurance', 'breath', 'ace', 'tear', 'handswap', 'champagne'];
  while (m.pendingDiscard) {
    let best = 0;
    let bestRank = 99;
    m.run.hand.forEach((id, i) => {
      const r = order.indexOf(id);
      if (r < bestRank) {
        bestRank = r;
        best = i;
      }
    });
    m.discardTrick(best);
  }
}

export function playRandomTurn(m, rng) {
  m.confirm();
  const live = m.liveSlots();
  const t = rng.pick(live);
  const f = rng.pick(live.filter((i) => i !== t));
  const ev = m.assign(t, f);
  while (m.pendingDiscard) m.discardTrick(rng.int(m.run.hand.length));
  return ev;
}

function ruleHarm(m, id) {
  const lines = m.lines();
  const pS = lines.player - m.totals.player;
  const rS = lines.rose - m.totals.rose;
  switch (id) {
    case 'high_roller': return pS <= 6 || pS < rS ? 3 : 1;
    case 'blind_deal': return 2;
    case 'tax': return m.run.hand.length >= 2 ? 2 : 0.5;
    case 'house_edge': return pS <= 6 ? 2 : 1;
    case 'last_call': return 1;
    case 'joker': return pS <= 8 ? 1.5 : 0.5;
    case 'queen_exit': return 0.8;
    case 'dealer_first': return 2.5;
    default: return 1;
  }
}

/** 숙련 봇 한 턴 */
export function playSkilledTurn(m, rng, opts = {}) {
  const track = opts.track ?? 0.6;
  const useTricks = opts.tricks !== false;
  const wantOverkill = !!opts.wantOverkill;
  // 하우스 룰 매수
  if (opts.buyout !== false) {
    for (const r of m.houseRules.slice()) {
      const harm = ruleHarm(m, r.id);
      if (harm >= 2 && m.canBuyout(r.id) && m.run.chips >= m.buyoutCost() + 40) m.buyout(r.id);
    }
  }
  // 교체 판단: 공개된 세트에서 내게 안전한 카드가 없거나, 상대에게 줄 만한 카드가 없으면
  const lines0 = m.lines();
  let guard = 0;
  while (m.canSwap() && guard++ < 4) {
    const mySlack = lines0.player - m.totals.player;
    const oppSlack = lines0.rose - m.totals.rose;
    const vals = m.slots.map((c) => m.expValue(c));
    const safe = vals.filter((v) => v <= mySlack).length;
    const maxV = Math.max(...vals);
    const bad = safe === 0 || (mySlack <= 6 && safe === 1 && rng.chance(0.5)) || (maxV <= 2 && oppSlack > 8);
    const cost = m.swapCost();
    if (!bad) break;
    if (cost > 0 && (cost > 40 || m.run.chips < cost + 60)) break;
    m.swap();
  }
  m.confirm();
  let known = m.blindThisTurn ? [null, null, null] : trackKnowledge(m.slots, track, rng);
  const reveal = (slot) => {
    known[slot] = m.slots[slot];
    const unk = [0, 1, 2].filter((i) => m.slots[i] && !known[i]);
    if (unk.length === 1 && !m.blindThisTurn) known[unk[0]] = m.slots[unk[0]];
  };
  // 트릭
  if (useTricks) {
    let loops = 0;
    let used = true;
    while (used && loops++ < 8) {
      used = false;
      const lines = m.lines();
      const mySlack = lines.player - m.totals.player;
      const unknown = [0, 1, 2].filter((i) => m.slots[i] && !known[i]);
      const knownVals = [0, 1, 2].filter((i) => m.slots[i] && known[i]).map((i) => m.expValue(m.slots[i]));
      const safeKnown = knownVals.some((v) => v <= mySlack);
      const taxOk = !m.hasRule('tax') || m.run.chips >= 60;
      if (!taxOk) break;
      const tryUse = (id, target = null) => {
        const idx = m.run.hand.indexOf(id);
        if (idx < 0) return false;
        const chk = m.canUseTrick(idx);
        if (!chk.ok) return false;
        const ev = m.useTrick(idx, target);
        for (const e of ev) {
          if (e.type === 'peek' || e.type === 'aceSwap') reveal(e.slot);
          if (e.type === 'replay') {
            const p = e.ranges ? 0.85 : track;
            for (const i of [0, 1, 2]) if (m.slots[i] && !known[i] && rng.chance(p)) known[i] = m.slots[i];
            const unk = [0, 1, 2].filter((i) => m.slots[i] && !known[i]);
            if (unk.length === 1) known[unk[0]] = m.slots[unk[0]];
          }
          if (e.type === 'reshuffle') known = trackKnowledge(m.slots, track, rng);
          if (e.type === 'tear') known[e.slot] = null;
        }
        return true;
      };
      if (unknown.length && tryUse('mirror', unknown[0])) { used = true; continue; }
      if (unknown.length >= 2 && tryUse('hawkeye')) { used = true; continue; }
      if (mySlack <= 5 && tryUse('breath')) { used = true; continue; }
      if (mySlack <= 5 && tryUse('insurance')) { used = true; continue; }
      if (!safeKnown && mySlack <= 6) {
        const target = unknown.length ? unknown[0] : [0, 1, 2].find((i) => m.slots[i]);
        if (target != null && tryUse('ace', target)) { used = true; continue; }
      }
      if (unknown.length === 3 && tryUse('reshuffle')) { used = true; continue; }
      if (tryUse('champagne')) { used = true; continue; }
      if (mySlack <= 3 && !safeKnown) {
        // 찢기: 가장 낮은(먹일 가치 없는) 카드나 모르는 카드를 찢는다
        const cands = [0, 1, 2].filter((i) => m.slots[i]);
        let target = cands[0];
        let low = Infinity;
        for (const i of cands) {
          const v = known[i] ? m.expValue(m.slots[i]) : 4.5;
          if (v < low) {
            low = v;
            target = i;
          }
        }
        if (tryUse('tear', target)) { used = true; continue; }
      }
      if (mySlack <= 4 && tryUse('handswap')) { used = true; continue; }
    }
  }
  const best = bestAssignment(m, 'player', known, rng, {
    champagne: m.fx.champagne,
    handswapChance: m.fx.handswap ? m.fx.handswapChance : 0,
    insurance: m.fx.insurance,
    wantOverkill,
  });
  const ev = m.assign(best.take, best.feed);
  discardOverflow(m);
  return ev;
}

/** 매치 하나를 끝까지 */
export function playMatch(m, bot, rng, opts = {}) {
  let guard = 0;
  while (!m.over && guard++ < 200) {
    m.beginTurn();
    if (m.active === 'rose') playRoseTurn(m, rng);
    else if (bot === 'random') playRandomTurn(m, rng);
    else playSkilledTurn(m, rng, opts);
    if (!m.over) m.endTurn();
  }
  return m;
}

/** 시뮬레이터용 간이 런 상태 */
export function simRun(extra = {}) {
  return { chips: 150, hand: [], handLimit: 4, trickLevels: {}, freeSwaps: 1, ...extra };
}

export function newSimMatch(night, run, rng, extra = {}) {
  return new Match({ night, run, rng, ...extra });
}
