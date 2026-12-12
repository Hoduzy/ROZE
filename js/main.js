// 진입점: 스케일링, 입력, 데이터/에셋 로딩, 씬 매니저, 메인 루프.
import { initScale } from './core/scale.js';
import { initInput, setButtonSound } from './core/input.js';
import { tweens } from './core/tween.js';
import * as Save from './core/save.js';
import * as Audio from './core/audio.js';
import { G, DEFAULT_SETTINGS } from './core/game.js';
import { loadAll, placeholderKeys } from './assets/loader.js';
import { newMeta, galleryOf } from './logic/progression.js';
import { LinePicker } from './logic/lines.js';
import { createRng } from './core/rng.js';
import { applyLayoutOverrides } from './ui/layout.js';
import { initFx, updateFx, clearParticles } from './ui/fx.js';
import { SCENES } from './scenes/index.js';

async function loadJson(path, fallback) {
  try {
    const res = await fetch(path, { cache: 'no-cache' });
    if (!res.ok) throw new Error(res.status);
    return await res.json();
  } catch (e) {
    console.warn('데이터 로드 실패', path, e);
    return fallback;
  }
}

function applyMotionSettings() {
  document.body.classList.toggle('reduce-motion', !!G.settings.reduceMotion);
  Audio.applySettings(G.settings);
}

async function boot() {
  const stage = document.getElementById('stage');
  G.stage = stage;
  G.sceneRoot = document.getElementById('scene-root');
  G.overlayRoot = document.getElementById('overlay-root');
  initScale(stage);
  initInput(stage, G.overlayRoot);
  setButtonSound((btn) => Audio.sfx(btn.dataset.sfx || 'button'));
  initFx(document.getElementById('fx'));
  // 씬이 바뀌면 이전 씬의 파티클(꽃잎, 칩 등)을 지운다
  document.addEventListener('scene-exit', () => clearParticles());
  // 브라우저 정책: 첫 탭/키 입력에서 오디오 잠금 해제
  const unlockAudio = () => Audio.unlock();
  document.addEventListener('pointerdown', unlockAudio, { once: true, capture: true });
  document.addEventListener('keydown', unlockAudio, { once: true, capture: true });

  const params = new URLSearchParams(location.search);
  G.debug = params.get('debug') === '1';

  G.settings = { ...DEFAULT_SETTINGS, ...(Save.load('settings', {}) || {}) };
  const meta = Save.load('meta', null);
  G.meta = meta && typeof meta === 'object' ? { ...newMeta(), ...meta } : newMeta();
  galleryOf(G.meta);
  applyMotionSettings();
  G.applySettings = applyMotionSettings;

  const fill = document.querySelector('#boot .boot-fill');
  const setProgress = (p) => (fill.style.transform = `scaleX(${p})`);

  const [dialogue, story, clues, hotspots, roseOffsets] = await Promise.all([
    loadJson('data/dialogue.ko.json', {}),
    loadJson('data/story.ko.json', {}),
    loadJson('data/clues.ko.json', {}),
    loadJson('data/hotspots.json', { lounge: [], office: [] }),
    loadJson('data/rose_offsets.json', { faces: {} }),
  ]);
  G.data = { dialogue, story, clues, hotspots, roseOffsets };
  // 대사 선택기: 게임 엔진과 별개의 난수. 카드 정보를 받지 않는다.
  G.lines = new LinePicker(dialogue, createRng());
  applyLayoutOverrides(G.debug);
  if (G.debug) {
    const o = Save.load('hotspotOverride', null);
    if (o && typeof o === 'object') G.data.hotspots = { ...G.data.hotspots, ...o };
    // 디버그 "표정 정렬" 도구에서 바꾼 값(이 브라우저에만 저장)
    const r = Save.load('roseOffsetOverride', null);
    if (r && typeof r === 'object') G.data.roseOffsets = { ...G.data.roseOffsets, faces: { ...(G.data.roseOffsets.faces || {}), ...r } };
  }
  setProgress(0.1);
  await loadAll((p) => setProgress(0.1 + p * 0.9));
  const ph = placeholderKeys();
  if (ph.length) console.info(`[HOUSE EDGE] 플레이스홀더로 그린 이미지 ${ph.length}개 (assets/img/에 같은 이름의 PNG를 넣으면 자동 교체):`, ph.join(', '));
  if (document.fonts && document.fonts.ready) {
    await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1500))]);
  }

  for (const [name, Cls] of Object.entries(SCENES)) G.scenes[name] = new Cls(G);

  // 메인 루프
  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(50, Math.max(0, now - last));
    last = now;
    tweens.update(dt);
    try {
      G.current?.update?.(dt * tweens.timeScale * tweens.speed, dt);
    } catch (e) {
      console.error(e);
    }
    updateFx(dt * tweens.timeScale);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);

  const bootEl = document.getElementById('boot');
  await G.goto('title');
  bootEl.remove();

  if (G.debug) {
    const { initDebug } = await import('./ui/debug.js');
    initDebug(G);
  }
}

boot().catch((e) => {
  console.error(e);
  const b = document.querySelector('#boot .boot-text');
  if (b) b.textContent = '로딩 중 문제가 생겼습니다. 새로고침해 주세요.';
});
