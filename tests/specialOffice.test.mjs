// 숨겨진 사무실 특별 이벤트: 발견 조건, 소파 분기, 한 번만, 저장/불러오기, 갤러리
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as P from '../js/logic/progression.js';

const S = JSON.parse(fs.readFileSync(new URL('../data/story.ko.json', import.meta.url), 'utf8'));
const H = JSON.parse(fs.readFileSync(new URL('../data/hotspots.json', import.meta.url), 'utf8'));

function run(night) {
  const meta = P.newMeta();
  const r = P.newRun(meta);
  r.night = night;
  return { meta, r };
}

test('3번째 밤부터 서랍에서 발견, 발견만으로 이벤트가 끝나지 않는다', () => {
  for (const n of [1, 2]) assert.equal(P.canFindSpecialOfficeClue(run(n).r), false);
  const { r } = run(3);
  assert.equal(P.sofaEventKind(r), 'normal');
  assert.equal(P.findSpecialOfficeClue(r), true);
  assert.equal(r.flags.specialOfficeClue, true);
  assert.equal(r.flags.specialOfficeDone, false, '발견만으로 이벤트 완료가 되면 안 된다');
  assert.equal(P.findSpecialOfficeClue(r), false, '두 번 발견되지 않는다');
  assert.equal(P.sofaEventKind(r), 'special');
  // 엔딩 조건 단서(8개)에는 들어가지 않는다
  assert.ok(!r.clues.includes(P.SPECIAL_OFFICE_CLUE));
});

test('특별 이벤트는 한 번만, 끝나면 소파는 일반으로 돌아가고 갤러리 CG 2장이 열린다', () => {
  const { meta, r } = run(4);
  P.findSpecialOfficeClue(r);
  P.completeSpecialOffice(r, meta);
  assert.equal(P.sofaEventKind(r), 'normal');
  assert.equal(P.canFindSpecialOfficeClue(r), false);
  assert.deepEqual(meta.gallery.special.slice().sort(), ['special_office', 'special_office_after']);
  // 다음 매치 첫 대사는 한 번만
  assert.equal(P.takeSpecialMatchLine(r), true);
  assert.equal(P.takeSpecialMatchLine(r), false);
});

test('저장 후 불러와도 조건이 유지된다 (예전 세이브도 안전)', () => {
  const { meta, r } = run(3);
  P.findSpecialOfficeClue(r);
  const back = P.reviveRun(JSON.parse(JSON.stringify(r)), meta);
  assert.equal(P.sofaEventKind(back), 'special');
  const old = JSON.parse(JSON.stringify(r));
  delete old.flags.specialOfficeClue;
  delete old.flags.specialOfficeDone;
  assert.equal(P.sofaEventKind(P.reviveRun(old, meta)), 'normal');
  const oldMeta = { gallery: { endings: [], clues: [], faces: [] } };
  assert.deepEqual(P.galleryOf(oldMeta).special, []);
});

test('데이터: 소파 클릭 영역, 이벤트 대사, 선택지 두 개가 합류, TRUE 엔딩 추가 대사는 조건부', () => {
  assert.ok(H.office.some((h) => h.id === 'sofa'));
  for (const k of ['drawer', 'desk', 'safe', 'shelf', 'painting']) assert.ok(H.office.some((h) => h.id === k), '기존 영역 유지: ' + k);
  const sp = S.office_special;
  const choice = sp.find((c) => c.choice);
  assert.equal(choice.choice.length, 2);
  const labels = new Set(sp.filter((c) => c.label).map((c) => c.label));
  for (const o of choice.choice) assert.ok(labels.has(o.goto));
  assert.ok(sp.some((c) => c.cg === 'special_office') && sp.some((c) => c.cg === 'special_office_after'));
  assert.ok(S.office_sofa.some((c) => c.cg === 'office_sofa'));
  const t = S.ending_true;
  const i = t.findIndex((c) => c.if === 'specialOffice');
  assert.ok(i > 0 && t.slice(i).some((c) => c.label === 'so_true_end'));
  assert.equal(S.special_office_match.length, 2);
});
