import test from 'node:test';
import assert from 'node:assert/strict';
import { LinePicker } from '../js/logic/lines.js';
import { createRng } from '../js/core/rng.js';

const table = {
  a: [{ text: '1', face: 'rose_tease' }, { text: '2', face: 'rose_tease' }, { text: '3', face: 'rose_tease' }],
  one: [{ text: 'only', face: 'rose_idle' }],
};

test('셔플 백: 같은 대사가 연속으로 나오지 않는다', () => {
  const p = new LinePicker(table, createRng(7));
  let prev = null;
  for (let i = 0; i < 300; i++) {
    const l = p.pick('a');
    assert.notEqual(l.text, prev);
    prev = l.text;
  }
});

test('셔플 백: 한 바퀴 안에 모든 대사가 한 번씩', () => {
  const p = new LinePicker(table, createRng(3));
  const seen = new Set([p.pick('a').text, p.pick('a').text, p.pick('a').text]);
  assert.equal(seen.size, 3);
});

test('없는 이벤트는 null', () => {
  const p = new LinePicker(table, createRng(1));
  assert.equal(p.pick('nope'), null);
  assert.equal(p.pick('one').text, 'only');
});

test('로직상 보장: 대사·고민 시간은 카드 정보를 입력으로 받지 않는다(같은 시드 → 같은 결과)', () => {
  // LinePicker의 공개 API는 (이벤트 키)만 받는다. 카드 상태가 무엇이든 결과는 시드에만 의존한다.
  assert.equal(LinePicker.prototype.pick.length, 1);
  assert.equal(LinePicker.prototype.thinkTime.length, 0);
  const runA = () => {
    const p = new LinePicker(table, createRng(99));
    return Array.from({ length: 12 }, () => [p.pick('a').text, p.thinkTime()]);
  };
  assert.deepEqual(runA(), runA());
  const p = new LinePicker(table, createRng(5));
  for (let i = 0; i < 100; i++) {
    const t = p.thinkTime();
    assert.ok(t >= 1200 && t <= 2600);
  }
});
