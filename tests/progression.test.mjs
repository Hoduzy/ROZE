import test from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../js/logic/progression.js';
import { createRng } from '../js/core/rng.js';

const fresh = () => {
  const meta = P.newMeta();
  const run = P.newRun(meta);
  P.startNight(run, meta, createRng(1));
  return { meta, run };
};

function winOnce(run, meta, overkill = false) {
  return P.applyMatchResult(run, meta, { outcome: 'win', overkill, vipGain: 0 });
}

test('빚 1억은 4번째 밤 마지막 승리에서 정확히 0 (3밤 오버킬 지연 포함)', () => {
  for (const extraNight3 of [0, 1, 3]) {
    const { meta, run } = fresh();
    let lastNext = null;
    for (let night = 1; night <= 4; night++) {
      if (night > 1) {
        P.advanceNight(run);
        P.startNight(run, meta, createRng(night));
      }
      let guard = 0;
      while (!P.isNightCleared(run) && guard++ < 20) {
        const ok = night === 3 ? run.wins >= 2 + extraNight3 : false;
        const r = winOnce(run, meta, ok);
        lastNext = r.next;
        assert.ok(run.debt >= 0);
        if (!(night === 4 && P.isNightCleared(run))) assert.ok(run.debt > 0, `debt hit 0 early at night ${night}`);
      }
    }
    assert.equal(run.debt, 0);
    assert.equal(lastNext, 'ending');
  }
});

test('밤 클리어 조건: 1밤 2승, 3밤은 3승 + 오버킬', () => {
  const { meta, run } = fresh();
  winOnce(run, meta);
  assert.equal(P.isNightCleared(run), false);
  winOnce(run, meta);
  assert.equal(P.isNightCleared(run), true);
  run.night = 3;
  P.startNight(run, meta, createRng(1));
  for (let i = 0; i < 3; i++) winOnce(run, meta);
  assert.equal(P.isNightCleared(run), false);
  const r = winOnce(run, meta, true);
  assert.equal(r.keyGained, true);
  assert.equal(P.isNightCleared(run), true);
});

test('사무실 열쇠: 3밤 오버킬 즉시가 아니라 3밤을 끝낸 마지막 매치 뒤에', () => {
  const { meta, run } = fresh();
  run.night = 3;
  P.startNight(run, meta, createRng(1));
  const first = winOnce(run, meta, true); // 첫 매치 오버킬
  assert.equal(first.keyGained, false);
  assert.equal(run.flags.hasKey, false);
  assert.equal(winOnce(run, meta).keyGained, false);
  const last = winOnce(run, meta); // 3승째 = 밤 클리어
  assert.equal(last.nightCleared, true);
  assert.equal(last.keyGained, true);
  assert.equal(last.next, 'lounge', '4밤 전에 라운지(→ 사무실)로');
  assert.equal(P.canFindClue(run, 'clue_receipt'), true);
});

test('마커: 있으면 소모하고 발코니, 없으면 BAD', () => {
  const { meta, run } = fresh();
  run.markers = 1;
  assert.equal(P.applyMatchResult(run, meta, { outcome: 'lose' }).next, 'balcony');
  assert.equal(run.markersLost, 1);
  assert.equal(P.applyMatchResult(run, meta, { outcome: 'lose' }).next, 'bad_end');
});

test('무승부는 재대결, 다음 매치 선공은 직전 패자', () => {
  const { meta, run } = fresh();
  assert.equal(P.applyMatchResult(run, meta, { outcome: 'draw' }).next, 'rematch');
  winOnce(run, meta);
  assert.equal(run.firstActive, 'rose');
  run.markers = 1;
  P.applyMatchResult(run, meta, { outcome: 'lose' });
  assert.equal(run.firstActive, 'player');
});

test('VIP 등급과 보상', () => {
  assert.equal(P.vipRank(0), 0);
  assert.equal(P.vipRank(50), 1);
  assert.equal(P.vipRank(1199), 5);
  assert.equal(P.vipRank(1200), 6);
  assert.equal(P.vipMarkers(2), 1);
  assert.equal(P.vipMarkers(4), 2);
  assert.equal(P.vipMarkers(6), 3);
  assert.equal(P.vipLineBonus(3), 1);
  const meta = P.newMeta();
  meta.vipPoints = 900;
  const run = P.newRun(meta);
  assert.equal(run.markers, 2);
  const { gifts } = P.startNight(run, meta, createRng(1));
  assert.equal(gifts.length, 2);
  assert.equal(gifts[0], 'mirror');
  assert.equal(P.playerLine(run, meta), 22);
});

test('VIP 등급 상승 중 마커 보상은 즉시 지급', () => {
  const { meta, run } = fresh();
  meta.vipPoints = 140;
  const r = P.applyMatchResult(run, meta, { outcome: 'win', vipGain: 20 });
  assert.equal(r.rankUp, 2);
  assert.equal(run.markers, 1);
});

test('엔딩 판정', () => {
  const { run } = fresh();
  run.clues = ['a', 'b', 'c'];
  assert.equal(P.determineEnding(run), 'normal');
  run.clues = ['a', 'b', 'c', 'd'];
  assert.equal(P.determineEnding(run), 'choice');
  assert.equal(P.endingFromChoice('stay'), 'good');
  assert.equal(P.endingFromChoice('leave'), 'normal');
  run.clues = P.CLUE_IDS.slice();
  run.lastMatchOverkill = false;
  assert.equal(P.determineEnding(run), 'choice');
  run.lastMatchOverkill = true;
  run.markersLost = 1;
  assert.equal(P.determineEnding(run), 'true');
  run.markersLost = 0;
  assert.equal(P.determineEnding(run), 'secret');
});

test('단서 조건: 사진은 블랑과 대화 후, 사무실은 열쇠, 반지는 7개 + 마지막 매치', () => {
  const { meta, run } = fresh();
  assert.equal(P.findClue(run, meta, 'clue_ledger'), true);
  assert.equal(P.findClue(run, meta, 'clue_ledger'), false);
  assert.equal(P.talkBartender(run, meta).clue, null);
  assert.equal(P.talkBartender(run, meta).clue, 'clue_drink_note');
  run.night = 2;
  assert.equal(P.canFindClue(run, 'clue_photo'), false);
  P.talkCat(run);
  assert.equal(P.canFindClue(run, 'clue_photo'), true);
  run.night = 3;
  assert.equal(P.canFindClue(run, 'clue_receipt'), false);
  run.flags.hasKey = true;
  assert.equal(P.canFindClue(run, 'clue_receipt'), true);
  assert.equal(P.trySafe(run, meta, '1234').ok, false);
  assert.equal(P.trySafe(run, meta, '0314').clue, 'clue_contract_draft');
  assert.equal(P.canFindClue(run, 'clue_letter'), false);
  run.night = 4;
  for (const id of ['clue_old_chip', 'clue_photo', 'clue_receipt', 'clue_letter']) assert.equal(P.findClue(run, meta, id), true);
  run.wins = 1;
  assert.equal(P.canFindClue(run, 'clue_ring'), false);
  run.wins = 2;
  assert.equal(P.canFindClue(run, 'clue_ring'), true);
  assert.equal(P.findClue(run, meta, 'clue_ring'), true);
  assert.equal(run.clues.length, 8);
  assert.equal(meta.gallery.clues.length, 8);
});

test('4밤 마지막 매치에는 라스트 콜 상시 적용', () => {
  const { meta, run } = fresh();
  run.night = 4;
  run.wins = 2;
  assert.deepEqual(P.matchOptions(run, meta).permanentRules, ['last_call']);
  run.wins = 1;
  assert.deepEqual(P.matchOptions(run, meta).permanentRules, []);
});

test('슬롯 배당', () => {
  assert.equal(P.slotPayout(['7', '7', '7'], 10).payout, 200);
  assert.equal(P.slotPayout(['rose', 'rose', 'rose'], 10).payout, 100);
  assert.equal(P.slotPayout(['H', 'H', 'H'], 30).payout, 150);
  assert.equal(P.slotPayout(['H', 'S', 'H'], 30).payout, 45);
  assert.equal(P.slotPayout(['H', 'S', 'H'], 10).payout, 15);
  assert.equal(P.slotPayout(['H', 'S', 'D'], 50).payout, 0);
});

test('슬롯: 밤마다 최대 10회', () => {
  const { run } = fresh();
  run.chips = 10000;
  const rng = createRng(3);
  let n = 0;
  while (P.spinSlot(run, 10, rng)) n++;
  assert.equal(n, 10);
});

test('상점 한도: 손패 최대 6, 라인 +2, 무료 교체 1회, Lv2는 트릭마다 1회', () => {
  const { run } = fresh();
  run.chips = 10000;
  assert.equal(P.buy(run, 'hand_plus').ok, true);
  assert.equal(P.buy(run, 'hand_plus').ok, true);
  assert.equal(P.buy(run, 'hand_plus').ok, false);
  assert.equal(run.handLimit, 6);
  assert.equal(P.buy(run, 'line_plus').ok, true);
  assert.equal(P.buy(run, 'line_plus').ok, true);
  assert.equal(P.buy(run, 'line_plus').ok, false);
  assert.equal(P.buy(run, 'free_swap').ok, true);
  assert.equal(P.buy(run, 'free_swap').ok, false);
  assert.equal(run.freeSwaps, 2);
  assert.equal(P.buy(run, 'trick_lv2', 'mirror').ok, true);
  assert.equal(P.buy(run, 'trick_lv2', 'mirror').ok, false);
  assert.equal(P.buy(run, 'trick_lv2', 'counting').reason, 'locked');
});

test('게임오버: 칩 50% 이월, 갤러리 유지', () => {
  const { meta, run } = fresh();
  run.chips = 301;
  P.findClue(run, meta, 'clue_ledger');
  P.finishRun(meta, run, 'bad');
  assert.equal(meta.carryChips, 150);
  assert.ok(meta.gallery.endings.includes('bad'));
  const run2 = P.newRun(meta);
  assert.equal(run2.chips, 250);
  assert.equal(meta.carryChips, 0);
  assert.equal(run2.clues.length, 0);
  assert.ok(meta.gallery.clues.includes('clue_ledger'));
});

test('금고 힌트: 3밤부터 200칩, 1회', () => {
  const { run } = fresh();
  run.chips = 1000;
  assert.equal(P.canBuySafeHint(run), false);
  run.night = 3;
  assert.equal(P.buySafeHint(run), true);
  assert.equal(P.buySafeHint(run), false);
  assert.equal(run.chips, 800);
});

test('저장 데이터 복구', () => {
  const meta = P.newMeta();
  assert.equal(P.reviveRun(null, meta), null);
  assert.equal(P.reviveRun({ v: 99 }, meta), null);
  const r = P.reviveRun({ v: 1, night: 9, flags: { hasKey: true } }, meta);
  assert.equal(r.night, 4);
  assert.equal(r.flags.hasKey, true);
  assert.equal(r.flags.slotSpins, 0);
});
