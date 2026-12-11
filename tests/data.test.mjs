// 대사 데이터 검사: 9장 최소 개수, 표정 키, 5장 금지 표현
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ROSE_FACES } from '../js/assets/manifest.js';
import { TRICKS } from '../js/logic/tricks.js';
import { HOUSE_RULES } from '../js/logic/houseRules.js';
import { CLUE_IDS } from '../js/logic/progression.js';

const D = JSON.parse(readFileSync(new URL('../data/dialogue.ko.json', import.meta.url), 'utf8'));

const MIN = {
  match_start: 10, player_turn_hover: 16, player_change_set: 6, rose_turn_think: 12, rose_decide: 8,
  rose_gift: 10, player_good_move: 8, player_near_bust: 10, player_blackjack: 6, rose_blackjack: 6,
  houserule_bought_out: 6, rose_win_match: 10, rose_lose_match: 10, overkill: 6, draw: 6, vip_rank_up: 6,
  balcony: 8, bartender: 8,
};
for (const id of Object.keys(TRICKS)) MIN['trick_' + id] = 3;
for (const id of Object.keys(HOUSE_RULES)) MIN['houserule_' + id] = 2;
for (const id of CLUE_IDS) MIN['clue_reaction_' + id] = 2;
for (let n = 1; n <= 4; n++) MIN['cat_hint_' + n] = 5;

test('dialogue.ko.json: 9장 이벤트 키별 최소 개수', () => {
  for (const [k, n] of Object.entries(MIN)) {
    assert.ok(Array.isArray(D[k]), `키 없음: ${k}`);
    assert.ok(D[k].length >= n, `${k}: ${D[k].length} < ${n}`);
  }
});

test('dialogue.ko.json: 로제 대사의 표정 키는 실제 표정 에셋', () => {
  for (const [k, list] of Object.entries(D)) {
    for (const l of list) {
      assert.equal(typeof l.text, 'string');
      if (l.face) assert.ok(ROSE_FACES.includes(l.face), `${k}: ${l.face}`);
    }
  }
});

export const FORBIDDEN = ['좋아해', '보고 싶었', '보고싶었', '걱정했', '사랑해'];

test('5장: 엔딩 전 대사에 직접적인 애정 표현 없음, 느낌표 남발 없음', () => {
  for (const [k, list] of Object.entries(D)) {
    for (const l of list) {
      for (const f of FORBIDDEN) assert.ok(!l.text.includes(f), `${k}: "${l.text}"`);
      assert.ok(!/!!|！/.test(l.text), `${k}: 느낌표 남발 "${l.text}"`);
    }
  }
});

const S = JSON.parse(readFileSync(new URL('../data/story.ko.json', import.meta.url), 'utf8'));
const lineCount = (arr) => (arr || []).filter((c) => c && typeof c.t === 'string' && !c.choice).length;

test('story.ko.json: 9장 분량(오프닝 30+, 밤 장면 8~15, 단서 독백 3~5, 엔딩 15~30)', () => {
  assert.ok(lineCount(S.opening) >= 30, 'opening ' + lineCount(S.opening));
  for (let n = 1; n <= 4; n++) {
    for (const k of ['night_start_' + n, 'night_end_' + n]) {
      const c = lineCount(S[k]);
      assert.ok(c >= 8 && c <= 15, `${k}: ${c}`);
    }
  }
  for (const id of CLUE_IDS) {
    const c = lineCount(S['clue_found_' + id]);
    assert.ok(c >= 3 && c <= 5, `clue_found_${id}: ${c}`);
  }
  const ending = {
    bad: lineCount(S.ending_bad),
    normal: lineCount(S.ending_normal),
    good: lineCount(S.ending_choice) + lineCount(S.ending_good),
    leave: lineCount(S.ending_choice) + lineCount(S.ending_leave),
    true: lineCount(S.ending_true),
    secret: lineCount(S.ending_secret),
  };
  for (const [k, c] of Object.entries(ending)) assert.ok(c >= 15 && c <= 30, `ending ${k}: ${c}`);
  for (const k of ['ending_bad', 'ending_normal', 'ending_good', 'ending_leave', 'ending_true', 'ending_secret']) {
    assert.ok(S[k].some((c) => c.cg), `${k}: 엔딩 CG가 장면 중간에 나와야 한다`);
  }
  assert.ok(Array.isArray(S.credits) && S.credits.length > 3);
});

test('5장: 엔딩(TRUE/SECRET) 전 모든 스토리 대사에 직접적인 애정 표현 없음', () => {
  const walk = (v, path) => {
    if (typeof v === 'string') {
      for (const f of FORBIDDEN) assert.ok(!v.includes(f), `${path}: "${v}"`);
    } else if (Array.isArray(v)) v.forEach((x, i) => walk(x, path + '[' + i + ']'));
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, path + '.' + k);
  };
  for (const [k, v] of Object.entries(S)) {
    if (k === 'ending_true' || k === 'ending_secret') continue;
    walk(v, k);
  }
});

test('스토리의 로제 표정 키는 실제 에셋', () => {
  const walk = (v) => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') {
      if (typeof v.f === 'string') assert.ok(ROSE_FACES.includes(v.f), v.f);
      if (typeof v.rose === 'string') assert.ok(ROSE_FACES.includes(v.rose), v.rose);
      Object.values(v).forEach(walk);
    }
  };
  walk(S);
});
