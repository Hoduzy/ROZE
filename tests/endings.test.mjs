// 엔딩 5종 도달 가능성: 로직만으로 런 전체를 자동 플레이해 각 엔딩에 실제로 도달하는지 검증한다.
// (화면 없이 progression + match + bots만 사용. 라운지 행동은 정책 함수로 흉내 낸다)
import test from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../js/logic/progression.js';
import { Match } from '../js/logic/match.js';
import { playMatch } from '../js/logic/bots.js';
import { createRng } from '../js/core/rng.js';

/** 라운지에서 단서를 모으는 정책 */
function collectClues(run, meta, want) {
  if (want <= run.clues.length) return;
  const tryFind = (id) => run.clues.length < want && P.findClue(run, meta, id);
  tryFind('clue_ledger');
  if (run.clues.length < want && run.flags.bartenderTalks < 2) {
    P.talkBartender(run, meta);
    P.talkBartender(run, meta);
  }
  tryFind('clue_old_chip');
  if (run.night >= 2) P.talkCat(run);
  tryFind('clue_photo');
  tryFind('clue_receipt');
  if (run.clues.length < want && run.flags.hasKey && P.hasClue(run, 'clue_old_chip')) P.trySafe(run, meta, P.SAFE_CODE);
  tryFind('clue_letter');
}

/**
 * 런 하나를 끝까지 자동 플레이.
 * @param opts.clues 모을 단서 수 목표, opts.choice 'stay'|'leave', opts.vip 시작 VIP 포인트
 * @returns { ending, run }
 */
export function autoRun(seed, opts = {}) {
  const rng = createRng(seed);
  const meta = P.newMeta();
  meta.tutorialDone = true;
  meta.vipPoints = opts.vip ?? 0;
  const run = P.newRun(meta);
  P.startNight(run, meta, rng);
  const want = opts.clues ?? 0;
  for (let guard = 0; guard < 400; guard++) {
    // 마지막 매치 직전 반지 선택지
    if (P.isFinalMatch(run) && want >= 8) P.findClue(run, meta, 'clue_ring');
    const o = P.matchOptions(run, meta);
    const m = new Match({ ...o, run, rng });
    // 오버킬이 필요한 3밤, TRUE 엔딩을 노리는 마지막 매치에서는 오버킬을 노린다
    const wantOverkill = (run.night === 3 && run.overkills === 0) || (P.isFinalMatch(run) && want >= 8);
    playMatch(m, 'skilled', rng, { track: opts.track ?? 0.9, wantOverkill });
    const res = P.applyMatchResult(run, meta, { outcome: m.result, overkill: m.overkill, vipGain: m.stats.vipGain });
    switch (res.next) {
      case 'bad_end':
        P.finishRun(meta, run, 'bad');
        return { ending: 'bad', run, meta };
      case 'ending': {
        const det = P.determineEnding(run);
        const ending = det === 'choice' ? P.endingFromChoice(opts.choice || 'leave') : det;
        P.finishRun(meta, run, ending);
        return { ending, run, meta };
      }
      case 'lounge':
        collectClues(run, meta, want);
        if (res.nightCleared) {
          P.advanceNight(run);
          P.startNight(run, meta, rng);
        }
        break;
      default:
        break; // rematch, balcony: 같은 밤 계속
    }
  }
  return { ending: null, run, meta };
}

function findSeed(pred, opts, max = 4000) {
  for (let s = 1; s <= max; s++) {
    const r = autoRun(s, opts);
    if (pred(r)) return { seed: s, ...r };
  }
  return null;
}

test('BAD 엔딩: 마커 없이 패배하면 전속 딜러 계약 (게임오버, 칩 50% 이월)', () => {
  const r = findSeed((x) => x.ending === 'bad', { vip: 0, track: 0.3 });
  assert.ok(r, 'BAD 엔딩에 도달하는 시드가 있어야 한다');
  assert.ok(r.meta.gallery.endings.includes('bad'));
  assert.equal(r.meta.carryChips, Math.floor(Math.max(0, r.run.chips) * 0.5));
});

test('NORMAL 엔딩: 단서 4개 미만으로 4밤 클리어', () => {
  const r = findSeed((x) => x.ending === 'normal', { vip: 1200, clues: 0 });
  assert.ok(r);
  assert.ok(r.run.clues.length < 4);
  assert.equal(r.run.debt, 0);
});

test('NORMAL 엔딩(선택): 단서 4개 이상 + "떠난다"', () => {
  const r = findSeed((x) => x.ending === 'normal' && x.run.clues.length >= 4, { vip: 1200, clues: 5, choice: 'leave' });
  assert.ok(r);
});

test('GOOD 엔딩: 단서 4개 이상 + "다음에도 오겠다"', () => {
  const r = findSeed((x) => x.ending === 'good', { vip: 1200, clues: 5, choice: 'stay' });
  assert.ok(r);
  assert.ok(r.run.clues.length >= 4);
});

test('TRUE 엔딩: 단서 8개 + 마지막 매치 오버킬 (마커를 잃은 적 있음)', () => {
  const r = findSeed((x) => x.ending === 'true' && x.run.markersLost > 0, { vip: 1200, clues: 8 });
  assert.ok(r, 'TRUE 엔딩에 도달하는 시드가 있어야 한다');
  assert.equal(r.run.clues.length, 8);
  assert.ok(r.run.lastMatchOverkill);
  assert.ok(r.meta.gallery.endings.includes('true'));
});

test('SECRET 엔딩: TRUE 조건 + 마커를 한 번도 잃지 않음 (갤러리에 TRUE도 기록)', () => {
  const r = findSeed((x) => x.ending === 'secret', { vip: 1200, clues: 8 });
  assert.ok(r, 'SECRET 엔딩에 도달하는 시드가 있어야 한다');
  assert.equal(r.run.markersLost, 0);
  assert.ok(r.meta.gallery.endings.includes('secret') && r.meta.gallery.endings.includes('true'));
});

test('단서 8개는 정상적인 라운지 행동만으로 한 판 안에 모두 모을 수 있다', () => {
  const r = findSeed((x) => x.ending && x.run.clues.length === 8, { vip: 1200, clues: 8 });
  assert.ok(r);
  assert.deepEqual([...r.run.clues].sort(), [...P.CLUE_IDS].sort());
});
