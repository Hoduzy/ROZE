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
