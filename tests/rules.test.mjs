import test from 'node:test';
import assert from 'node:assert/strict';
import { cardValue, statusOf, judge, CONFIG, expectedValue, valueBand } from '../js/logic/rules.js';
import { createDeck, Shoe, parseCard, makeJoker } from '../js/logic/deck.js';
import { createRng } from '../js/core/rng.js';

const c = parseCard;

test('카드 값(시뮬레이션 조정 후): A=1, 숫자 그대로, J=-1, Q=-3, K=0', () => {
  assert.equal(cardValue(c('AS')), 1);
  assert.equal(cardValue(c('7H')), 7);
  assert.equal(cardValue(c('10D')), 10);
  assert.equal(cardValue(c('JC')), -1);
  assert.equal(cardValue(c('QS')), -3);
  assert.equal(cardValue(c('KH')), 0);
});

test('하우스 엣지: 숫자 카드(A~10)만 +1, 그림 카드는 그대로', () => {
  const ctx = { houseEdge: true };
  assert.equal(cardValue(c('AS'), ctx), 2);
  assert.equal(cardValue(c('10S'), ctx), 11);
  assert.equal(cardValue(c('JS'), ctx), -1);
  assert.equal(cardValue(c('QS'), ctx), -3);
  assert.equal(cardValue(c('KS'), ctx), 0);
});

test('퀸의 퇴장: Q는 0', () => {
  assert.equal(cardValue(c('QH'), { queenExit: true }), 0);
  assert.equal(cardValue(c('QH'), { queenExit: true, houseEdge: true }), 0);
});

test('조커: 받기 전에는 값 없음, 기댓값 7.5, 하우스 엣지 영향 없음', () => {
  const j = makeJoker();
  assert.equal(cardValue(j), null);
  assert.equal(expectedValue(j), 7.5);
  j.jokerValue = 15;
  assert.equal(cardValue(j, { houseEdge: true }), 15);
});

test('상태 판정 경계값: 라인 초과=버스트, 정확히 라인=블랙잭, 라스트 콜이면 생존', () => {
  assert.equal(statusOf(22, 21), 'bust');
  assert.equal(statusOf(21, 21), 'blackjack');
  assert.equal(statusOf(20, 21), 'ok');
  assert.equal(statusOf(21, 21, true), 'exact');
  assert.equal(statusOf(-4, 21), 'ok');
});

test('판정: 동시 버스트=무승부, 한쪽만 버스트', () => {
  assert.equal(judge({ player: 22, rose: 24 }, { player: 21, rose: 23 }).outcome, 'draw');
  assert.equal(judge({ player: 22, rose: 10 }, { player: 21, rose: 23 }).outcome, 'lose');
  assert.equal(judge({ player: 10, rose: 24 }, { player: 21, rose: 23 }).outcome, 'win');
  assert.equal(judge({ player: 21, rose: 23 }, { player: 21, rose: 23 }).outcome, null);
});

test('오버킬: 로제 합계가 라인+10 이상일 때만', () => {
  const lines = { player: 21, rose: 23 };
  assert.equal(judge({ player: 5, rose: 23 + CONFIG.overkillMargin }, lines).overkill, true);
  assert.equal(judge({ player: 5, rose: 23 + CONFIG.overkillMargin - 1 }, lines).overkill, false);
  // 무승부일 때는 오버킬 없음
  assert.equal(judge({ player: 30, rose: 40 }, lines).overkill, false);
});

test('값 범위 분류: 저 0~3(음수 포함) / 중 4~6 / 고 7+', () => {
  assert.equal(valueBand(-2), 'low');
  assert.equal(valueBand(3), 'low');
  assert.equal(valueBand(4), 'mid');
  assert.equal(valueBand(6), 'mid');
  assert.equal(valueBand(7), 'high');
});

test('덱: 52장, 중복 없음', () => {
  const d = createDeck();
  assert.equal(d.length, 52);
  assert.equal(new Set(d.map((x) => x.id)).size, 52);
});

test('슈: 3장 미만 남으면 버림 더미를 섞어 다시 쓴다', () => {
  const shoe = new Shoe(createRng(1));
  const dealt = [];
  for (let i = 0; i < 17; i++) dealt.push(...shoe.deal(3)); // 51장
  assert.equal(shoe.draw.length, 1);
  shoe.discardCards(dealt);
  const next = shoe.deal(3);
  assert.equal(next.length, 3);
  assert.equal(shoe.reshuffles, 1);
  assert.equal(shoe.draw.length + shoe.discard.length + 3, 52);
});

test('슈: 조커와 바꿔치기 에이스는 버림 더미에 들어가지 않는다', () => {
  const shoe = new Shoe(createRng(2));
  shoe.discardCards([makeJoker(), { id: 'SLEEVE-x', rank: 'A', suit: 'S', sleeve: true }]);
  assert.equal(shoe.discard.length, 0);
});

test('난수: 같은 시드면 같은 수열', () => {
  const a = createRng(42);
  const b = createRng(42);
  for (let i = 0; i < 20; i++) assert.equal(a.next(), b.next());
});
