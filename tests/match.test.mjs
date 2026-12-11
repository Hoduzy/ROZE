import test from 'node:test';
import assert from 'node:assert/strict';
import { Match } from '../js/logic/match.js';
import { parseCard, makeJoker } from '../js/logic/deck.js';
import { createRng } from '../js/core/rng.js';
import { CONFIG } from '../js/logic/rules.js';
import { roseChooseAssignment, trackKnowledge, consistentWorlds } from '../js/logic/roseAI.js';
import { trickThreshold } from '../js/logic/tricks.js';

const c = parseCard;
const mkRun = (extra = {}) => ({ chips: 100, hand: [], handLimit: 4, trickLevels: {}, freeSwaps: 1, ...extra });

/** 지정 카드로 트릭 단계까지 진행한 매치 */
function setup({ night = 1, run = mkRun(), totals, cards = ['5H', '6S', '7D'], active = 'player', seed = 1, rules = [], permanent = [] } = {}) {
  const m = new Match({ night, run, rng: createRng(seed), firstActive: active, permanentRules: permanent });
  for (const id of rules) m.houseRules.push({ id, turn: 0 });
  m.beginTurn();
  m.confirm();
  m.slots = cards.map((s) => (s === 'JOKER' ? makeJoker() : c(s)));
  if (totals) m.totals = { ...totals };
  return m;
}

test('정확히 라인이면 블랙잭: 합계 0으로 리셋 + 칩 50', () => {
  const m = setup({ totals: { player: 15, rose: 0 }, cards: ['6H', '2S', '3D'] });
  const chips0 = m.run.chips;
  const ev = m.assign(0, 1);
  assert.ok(ev.some((e) => e.type === 'blackjack' && e.who === 'player'));
  assert.equal(m.totals.player, 0);
  assert.equal(m.run.chips, chips0 + 50 + CONFIG.chips.turn);
  assert.equal(m.phase, 'resolved');
});

test('라스트 콜: 정확히 라인이면 리셋 없이 생존', () => {
  const m = setup({ totals: { player: 15, rose: 0 }, cards: ['6H', '2S', '3D'], permanent: ['last_call'] });
  const ev = m.assign(0, 1);
  assert.ok(ev.some((e) => e.type === 'exact' && e.who === 'player'));
  assert.equal(m.totals.player, 21);
  assert.equal(m.phase, 'resolved');
});

test('동시 버스트 = 무승부, 칩 +30', () => {
  const m = setup({ totals: { player: 18, rose: 18 }, cards: ['10H', '9S', '3D'] });
  const chips0 = m.run.chips;
  m.assign(0, 1);
  assert.equal(m.result, 'draw');
  assert.equal(m.run.chips, chips0 + 30 + CONFIG.chips.turn);
});

test('플레이어만 버스트 = 패배, 로제만 버스트 = 승리', () => {
  const a = setup({ totals: { player: 18, rose: 0 }, cards: ['10H', '2S', '3D'] });
  a.assign(0, 1);
  assert.equal(a.result, 'lose');
  const b = setup({ totals: { player: 0, rose: 18 }, cards: ['2H', '5S', '3D'] });
  const chips0 = b.run.chips;
  b.assign(0, 1);
  assert.equal(b.result, 'win');
  assert.equal(b.overkill, false);
  assert.equal(b.run.chips, chips0 + 100 + CONFIG.chips.turn);
});

test('오버킬: 로제 라인 + overkillMargin 이상이면 추가 보상', () => {
  const m = setup({ totals: { player: 0, rose: 21 }, cards: ['2H', '10S', '3D'] });
  m.champagneTest = true;
  m.fx.champagne = 1;
  const chips0 = m.run.chips;
  m.totals.rose = 21; // 21 + 10 = 31 = 21 + 10 → 오버킬
  m.assign(0, 1);
  assert.equal(m.result, 'win');
  assert.equal(m.overkill, true);
  assert.equal(m.run.chips, chips0 + 100 + 80 + CONFIG.chips.turn);
});

test('음수 카드: Q는 합계를 줄인다(0 아래로도)', () => {
  const m = setup({ totals: { player: 1, rose: 0 }, cards: ['QH', '2S', '3D'] });
  m.assign(0, 1);
  assert.equal(m.totals.player, -2);
});

test('조커: 받는 순간 0 또는 15로 확정', () => {
  const seen = new Set();
  for (let s = 1; s < 40; s++) {
    const m = setup({ seed: s, totals: { player: 0, rose: 0 }, cards: ['JOKER', '2S', '3D'] });
    const ev = m.assign(0, 1);
    const r = ev.find((e) => e.type === 'receive' && e.who === 'player');
    assert.ok(r.value === 0 || r.value === 15);
    assert.equal(r.card.jokerValue, r.value);
    seen.add(r.value);
  }
  assert.deepEqual([...seen].sort((a, b) => a - b), [0, 15]);
});

test('조커 투입 룰: 딜할 때 세트에 조커가 섞일 수 있다', () => {
  let jokers = 0;
  for (let s = 1; s < 60; s++) {
    const m = new Match({ night: 2, run: mkRun(), rng: createRng(s) });
    m.houseRules.push({ id: 'joker', turn: 0 });
    const ev = m.beginTurn();
    if (ev[0].cards.some((x) => x.joker)) jokers++;
  }
  assert.ok(jokers > 5 && jokers < 45, `jokers=${jokers}`);
});

test('트릭 획득: 자기 턴에 자기가 받은 카드의 문양만', () => {
  const m = setup({ totals: { player: 0, rose: 0 }, cards: ['5S', '4H', '3D'] });
  const ev = m.assign(0, 1);
  const g = ev.find((e) => e.type === 'gainTrick');
  assert.ok(g);
  assert.equal(g.id, 'champagne'); // 1밤 ♠ 풀은 샴페인 세례뿐
  // 로제 턴에 로제가 먹인 카드로는 얻지 않는다
  const r = setup({ active: 'rose', totals: { player: 0, rose: 0 }, cards: ['5S', '4H', '3D'] });
  const ev2 = r.assign(0, 1);
  assert.equal(ev2.filter((e) => e.type === 'gainTrick').length, 0);
});

test('조커로는 트릭을 얻지 않는다', () => {
  const m = setup({ totals: { player: 0, rose: 0 }, cards: ['JOKER', '4H', '3D'] });
  const ev = m.assign(0, 1);
  assert.equal(ev.filter((e) => e.type === 'gainTrick').length, 0);
});

test('손패 한도 초과: 한 장 버리면 칩 +30', () => {
  const run = mkRun({ hand: ['mirror', 'mirror', 'breath', 'tear'] });
  const m = setup({ run, totals: { player: 0, rose: 0 }, cards: ['5S', '4H', '3D'] });
  m.assign(0, 1);
  assert.equal(m.pendingDiscard, true);
  assert.equal(run.hand.length, 5);
  assert.throws(() => m.endTurn());
  const chips0 = run.chips;
  m.discardTrick(4);
  assert.equal(run.hand.length, 4);
  assert.equal(run.chips, chips0 + 30);
  assert.equal(m.pendingDiscard, false);
  m.endTurn();
});

test('트릭 문턱: 문턱 미만이면 불가, 정확히 문턱이면 가능, 써도 합계는 그대로', () => {
  const run = mkRun({ hand: ['champagne'] });
  const m = setup({ run, totals: { player: 11, rose: 0 } });
  assert.equal(m.canUseTrick(0).ok, false);
  assert.equal(m.canUseTrick(0).reason, 'heat');
  m.totals.player = 12;
  assert.equal(m.canUseTrick(0).ok, true);
  m.useTrick(0);
  assert.equal(m.totals.player, 12);
  assert.equal(m.fx.champagne, 2);
});

test('트릭은 로제 턴에는 쓸 수 없다', () => {
  const run = mkRun({ hand: ['mirror'] });
  const m = setup({ run, active: 'rose', totals: { player: 10, rose: 0 } });
  assert.equal(m.canUseTrick(0).reason, 'phase');
});

test('조건을 만족하면 한 턴에 여러 장 사용', () => {
  const run = mkRun({ hand: ['mirror', 'mirror', 'champagne'] });
  const m = setup({ run, totals: { player: 12, rose: 0 } });
  m.useTrick(0, 0);
  m.useTrick(0, 1);
  m.useTrick(0);
  assert.deepEqual(m.fx.used, ['mirror', 'mirror', 'champagne']);
  assert.equal(m.known.filter(Boolean).length, 2);
});

test('인슈어런스 문턱은 내 라인−5', () => {
  assert.equal(trickThreshold('insurance', 21), 16);
  const run = mkRun({ hand: ['insurance'] });
  const m = setup({ night: 2, run, totals: { player: 16, rose: 0 }, cards: ['10H', '2S', '3D'] });
  assert.equal(m.canUseTrick(0).ok, true);
  m.useTrick(0);
  m.assign(0, 1); // 26 > 21 → 20으로 고정
  assert.equal(m.totals.player, 20);
  assert.equal(m.result, null);
});

test('샴페인 세례: 상대에게 가는 양수 카드만 ×2, 음수/0은 그대로', () => {
  const run = mkRun({ hand: ['champagne', 'champagne'] });
  const m = setup({ run, totals: { player: 12, rose: 0 }, cards: ['2H', '7S', '3D'] });
  m.useTrick(0);
  m.assign(0, 1);
  assert.equal(m.totals.rose, 14);
  const m2 = setup({ run: mkRun({ hand: ['champagne'] }), totals: { player: 12, rose: 5 }, cards: ['2H', 'QS', '3D'] });
  m2.useTrick(0);
  m2.assign(0, 1);
  assert.equal(m2.totals.rose, 2);
});

test('카드 찢기: 나는 받지 않고 남은 2장 중 1장 먹이기, 이후 트릭 잠금', () => {
  const run = mkRun({ hand: ['tear', 'mirror'] });
  const m = setup({ run, totals: { player: 10, rose: 0 }, cards: ['9H', '7S', '3D'] });
  m.useTrick(0, 0);
  assert.equal(m.slots[0], null);
  assert.equal(m.canUseTrick(0).reason, 'locked');
  assert.equal(m.canAssign(1, 2), false);
  assert.equal(m.canAssign(null, 1), true);
  m.assign(null, 1);
  assert.equal(m.totals.player, 10);
  assert.equal(m.totals.rose, 7);
});

test('손바꿈 Lv2: 상대가 2장을 받는다', () => {
  const run = mkRun({ hand: ['handswap'], trickLevels: { handswap: 2 } });
  const m = setup({ night: 2, run, totals: { player: 14, rose: 0 }, cards: ['9H', '7S', '3D'] });
  m.useTrick(0);
  const ev = m.assign(0, 1);
  assert.ok(ev.find((e) => e.type === 'handswap').success);
  assert.equal(m.totals.player, 14);
  assert.equal(m.totals.rose, 16);
});

test('숨 고르기: 합계 −6, 이번 매치 라인 −1', () => {
  const run = mkRun({ hand: ['breath'] });
  const m = setup({ run, totals: { player: 9, rose: 0 } });
  m.useTrick(0);
  assert.equal(m.totals.player, 3);
  assert.equal(m.lines().player, 20);
});

test('소매 속 에이스: 지정 카드가 A(1)로', () => {
  const run = mkRun({ hand: ['ace'] });
  const m = setup({ night: 2, run, totals: { player: 8, rose: 0 }, cards: ['9H', '7S', '3D'] });
  const ev = m.useTrick(0, 0);
  assert.equal(m.slots[0].rank, 'A');
  assert.equal(ev.find((e) => e.type === 'aceSwap').old, null); // Lv1은 원래 카드를 모른다
  m.assign(0, 1);
  assert.equal(m.totals.player, 9);
});

test('교체 비용: 첫 교체 무료, 이후 20 → 40 → 80', () => {
  const run = mkRun({ chips: 500 });
  const m = new Match({ night: 1, run, rng: createRng(3) });
  m.beginTurn();
  const costs = [];
  while (m.canSwap()) costs.push(m.swap()[0].cost);
  assert.deepEqual(costs, [0, 20, 40, 80]);
  assert.equal(run.chips, 500 - 140);
});

test('교체: 무료 교체 +1 구매 시 두 번 무료', () => {
  const run = mkRun({ chips: 500, freeSwaps: 2 });
  const m = new Match({ night: 1, run, rng: createRng(3) });
  m.beginTurn();
  assert.equal(m.swap()[0].cost, 0);
  assert.equal(m.swap()[0].cost, 0);
  assert.equal(m.swap()[0].cost, 20);
});

test('블라인드 딜: 공개 없이 셔플, 교체 불가', () => {
  const m = new Match({ night: 1, run: mkRun(), rng: createRng(5) });
  m.houseRules.push({ id: 'blind_deal', turn: 0 });
  const ev = m.beginTurn();
  assert.equal(ev[0].faceUp, false);
  assert.equal(m.canSwap(), false);
});

test('밤별 셔플 교환 횟수', () => {
  for (const [night, n] of [[1, 3], [2, 5], [3, 7], [4, 9]]) {
    const m = new Match({ night, run: mkRun(), rng: createRng(night) });
    m.beginTurn();
    const ev = m.confirm();
    assert.equal(ev[0].swaps.length, n);
  }
});

test('셔플은 실제 위치 교환을 그대로 반영한다', () => {
  const m = new Match({ night: 4, run: mkRun(), rng: createRng(9) });
  m.beginTurn();
  const before = m.slots.slice();
  const [ev] = m.confirm();
  const sim = before.slice();
  for (const [a, b] of ev.swaps) [sim[a], sim[b]] = [sim[b], sim[a]];
  assert.deepEqual(sim.map((x) => x.id), m.slots.map((x) => x.id));
});

test('하우스 룰: 3의 배수 턴마다 추가, 최대 2개(가장 오래된 것이 빠짐)', () => {
  const m = new Match({ night: 4, run: mkRun({ chips: 1000 }), rng: createRng(11) });
  const added = [];
  for (let t = 1; t <= 9; t++) {
    m.beginTurn();
    m.confirm();
    m.slots = [c('KH'), c('KS'), c('KD')]; // 값 0 — 아무도 터지지 않음
    m.assign(0, 1);
    while (m.pendingDiscard) m.discardTrick(0);
    const ev = m.endTurn();
    const hr = ev.find((e) => e.type === 'houseRule');
    if (hr) added.push(t);
    assert.ok(m.houseRules.length <= 2);
    m.phase = 'idle';
  }
  assert.deepEqual(added, [3, 6, 9]);
});

test('하우스 룰 중첩: 하이 롤러는 양쪽 라인 −3, 보상 2배', () => {
  const m = setup({ night: 2, totals: { player: 0, rose: 17 }, cards: ['2H', '5S', '3D'], rules: ['high_roller', 'house_edge'] });
  m.highRollerSeen = true;
  assert.deepEqual(m.lines(), { player: 18, rose: 20 });
  const chips0 = m.run.chips;
  m.assign(0, 1); // 로제 17 + (5+1) = 23 > 20 → 승리
  assert.equal(m.result, 'win');
  assert.equal(m.run.chips, chips0 + 200 + CONFIG.chips.turn);
});

test('하우스 룰 매수: 60칩, 같은 매치에서 +40씩', () => {
  const m = setup({ run: mkRun({ chips: 500 }), rules: ['house_edge', 'blind_deal'] });
  assert.equal(m.buyoutCost(), 60);
  m.buyout('house_edge');
  assert.equal(m.buyoutCost(), 100);
  m.buyout('blind_deal');
  assert.equal(m.run.chips, 500 - 160);
  assert.equal(m.houseRules.length, 0);
});

test('상시 룰(라스트 콜)은 매수할 수 없다', () => {
  const m = setup({ permanent: ['last_call'] });
  assert.equal(m.canBuyout('last_call'), false);
});

test('딜러 우선: 다음 턴도 로제', () => {
  const m = new Match({ night: 3, run: mkRun(), rng: createRng(1), firstActive: 'player' });
  // 턴 1(P) 2(R) 3(P)
  for (let t = 1; t <= 2; t++) {
    m.beginTurn();
    m.confirm();
    m.slots = [c('JH'), c('JS'), c('JD')];
    m.assign(0, 1);
    m.endTurn();
  }
  m.beginTurn();
  m.confirm();
  m.slots = [c('JH'), c('JS'), c('JD')];
  m.assign(0, 1);
  // 강제로 딜러 우선을 추가
  m.allowHouseRules = false;
  m.houseRules.push({ id: 'dealer_first', turn: 3 });
  m.roseBonusTurns = 1;
  m.endTurn(); // 원래 로제 차례 → 로제
  assert.equal(m.nextActive, 'rose');
  m.beginTurn();
  m.confirm();
  m.slots = [c('JH'), c('JS'), c('JD')];
  m.assign(0, 1);
  const ev = m.endTurn(); // 원래 플레이어 차례 → 로제 (딜러 우선 발동 후 사라짐)
  assert.equal(m.nextActive, 'rose');
  assert.ok(ev.some((e) => e.type === 'dealerFirst'));
  assert.equal(m.houseRules.length, 0);
});

test('세금: 트릭마다 20칩, 칩이 모자라면 사용 불가', () => {
  const run = mkRun({ chips: 25, hand: ['mirror', 'mirror'] });
  const m = setup({ night: 3, run, totals: { player: 5, rose: 0 }, rules: ['tax'] });
  m.useTrick(0, 0);
  assert.equal(run.chips, 5);
  assert.equal(m.canUseTrick(0).reason, 'tax');
});

test('턴마다 칩 +5', () => {
  const m = setup({ totals: { player: 0, rose: 0 }, cards: ['JH', 'JS', 'JD'] });
  const chips0 = m.run.chips;
  m.assign(0, 1);
  assert.equal(m.run.chips, chips0 + 5);
});

test('로제 AI: 모두 알면 플레이어를 버스트시키는 카드를 먹인다', () => {
  const m = setup({ active: 'rose', totals: { player: 15, rose: 5 }, cards: ['2H', '9S', '3D'] });
  m.roseKnown = m.slots.slice();
  const a = roseChooseAssignment(m, createRng(1));
  assert.equal(a.feed, 1);
});

test('로제 AI: 블랙잭을 만들 수 있으면 자기 몫으로', () => {
  const m = setup({ active: 'rose', totals: { player: 2, rose: 19 }, cards: ['3H', '4S', '2D'] });
  m.roseKnown = m.slots.slice();
  const a = roseChooseAssignment(m, createRng(1));
  assert.equal(a.take, 0);
});

test('추적: 두 장을 알면 세 번째는 소거법으로 안다', () => {
  const slots = [c('2H'), c('3H'), c('4H')];
  const rng = { chance: (() => { let i = 0; return () => [true, true, false][i++]; })() };
  const k = trackKnowledge(slots, 0.5, rng);
  assert.ok(k.every(Boolean));
  assert.equal(consistentWorlds(slots, [slots[0], null, null]).length, 2);
});
