// 전역 게임 컨텍스트. 씬, 설정, 영구 데이터(meta), 현재 런(run)을 한곳에서 관리한다.
import * as Save from './save.js';
import { tweens } from './tween.js';
import { newMeta } from '../logic/progression.js';

export const DEFAULT_SETTINGS = {
  bgm: 0.55,
  sfx: 0.8,
  textSpeed: 2, // 1 느림, 2 보통, 3 빠름, 4 즉시
  autoAdvance: false,
  shake: true,
  reduceMotion: false,
};

export const G = {
  stage: null,
  sceneRoot: null,
  overlayRoot: null,
  data: null,
  settings: { ...DEFAULT_SETTINGS },
  meta: null,
  run: null,
  scenes: {},
  current: null,
  currentName: null,
  debug: false,
  busy: false,
  sceneParams: null,

  newMeta,
  saveSettings() {
    Save.store('settings', this.settings);
  },
  saveMeta() {
    Save.store('meta', this.meta);
  },
  /** 런 저장. point: 'night_start' | 'lounge' */
  saveRun(point) {
    if (!this.run) return;
    this.run.savePoint = point;
    Save.store('run', this.run);
  },
  clearRun() {
    this.run = null;
    Save.remove('run');
  },
  loadSavedRun() {
    return Save.load('run', null);
  },

  async goto(name, params = {}, opts = {}) {
    let next = this.scenes[name];
    if (!next) throw new Error('unknown scene ' + name);
    if (this._transitioning) {
      // 전환 중이면 끝난 다음 실행
      await this._transitioning;
    }
    // 비동기 흐름을 가진 씬은 들어갈 때마다 새 인스턴스(이전 흐름은 exit에서 중단된 채로 남는다)
    if (next.constructor.fresh) {
      next = new next.constructor(this);
      this.scenes[name] = next;
    }
    let resolveT;
    this._transitioning = new Promise((r) => (resolveT = r));
    const fade = document.getElementById('fade');
    const dur = opts.fast ? 180 : 360;
    try {
      if (this.current) {
        fade.style.pointerEvents = 'auto';
        await tweens.to({ duration: dur, ease: 'easeInOutCubic', realTime: true, update: (e) => (fade.style.opacity = e) });
        try {
          await this.current.exit?.();
        } catch (e) {
          console.warn(e);
        }
        this.current.el?.remove();
        document.dispatchEvent(new CustomEvent('scene-exit'));
      } else {
        fade.style.opacity = 1;
      }
      this.current = next;
      this.currentName = name;
      this.sceneParams = params;
      if (next.el) this.sceneRoot.appendChild(next.el);
      await next.enter?.(params);
      document.dispatchEvent(new CustomEvent('scene-change', { detail: name }));
      await tweens.to({ duration: dur, ease: 'easeInOutCubic', realTime: true, update: (e) => (fade.style.opacity = 1 - e) });
      fade.style.pointerEvents = 'none';
    } finally {
      this._transitioning = null;
      resolveT();
    }
  },
};
