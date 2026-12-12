// 로제 표정 보정값(data/rose_offsets.json)과 계산 도구(tools/align_rose.mjs) 검사
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { decodePngAlpha, measure } from '../tools/align_rose.mjs';
import { ROSE_FACES } from '../js/assets/manifest.js';

const data = JSON.parse(fs.readFileSync(new URL('../data/rose_offsets.json', import.meta.url), 'utf8'));

test('표정 15장 모두 보정값이 있다', () => {
  assert.equal(data.base, 'rose_idle');
  for (const f of ROSE_FACES) {
    const o = data.faces[f];
    assert.ok(o, f + ' 보정값 없음');
    assert.ok(Number.isFinite(o.offsetX) && Number.isFinite(o.offsetY) && Number.isFinite(o.scale), f);
    assert.ok(o.scale >= 0.85 && o.scale <= 1.15, f + ' scale 범위');
    assert.ok(Math.abs(o.offsetX) < data.imageSize * 0.1 && Math.abs(o.offsetY) < data.imageSize * 0.1, f + ' 이동량이 너무 크다');
  }
  assert.deepEqual([data.faces.rose_idle.offsetX, data.faces.rose_idle.offsetY, data.faces.rose_idle.scale], [0, 0, 1]);
});

test('아래 끝이 기준선 위로 많이 뜨지 않는다(테이블 레일·화면 아래에 가려지는 범위)', () => {
  for (const f of ROSE_FACES) assert.ok(data.faces[f].offsetY >= -40, f);
});

test('PNG 디코더 + 측정: 저장된 측정값과 같다', () => {
  const buf = fs.readFileSync(new URL('../assets/img/char/rose_idle.png', import.meta.url));
  const img = decodePngAlpha(buf);
  assert.equal(img.width, data.imageSize);
  const m = measure(img);
  assert.equal(m.top, data.faces.rose_idle.measured.top);
  assert.equal(m.shoulder, data.faces.rose_idle.measured.shoulder);
});
