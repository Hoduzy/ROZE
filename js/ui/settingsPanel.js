// 설정 패널: 타이틀의 설정 화면과 게임 중 메뉴가 함께 쓴다.
import * as Audio from '../core/audio.js';
import * as Save from '../core/save.js';
import { DEFAULT_SETTINGS } from '../core/game.js';

const SPEED_LABEL = ['', '느림', '보통', '빠름', '즉시'];

export function openSettings(G, parent, { onClose, inGame = false } = {}) {
  const el = document.createElement('div');
  el.className = 'panel-wrap settings-wrap';
  const s = G.settings;
  el.innerHTML = `<div class="panel settings-panel">
    <div class="panel-title">SETTINGS <small>설정</small></div>
    <button class="btn tiny dark panel-close" aria-label="닫기">✕</button>
    <div class="set-row"><label>배경음악</label><input type="range" min="0" max="100" step="5" data-k="bgm"><span class="set-val" data-v="bgm"></span></div>
    <div class="set-row"><label>효과음</label><input type="range" min="0" max="100" step="5" data-k="sfx"><span class="set-val" data-v="sfx"></span></div>
    <div class="set-row"><label>텍스트 속도</label><div class="seg" data-seg="textSpeed">${[1, 2, 3, 4].map((v) => `<button class="btn small" data-val="${v}">${SPEED_LABEL[v]}</button>`).join('')}</div></div>
    <div class="set-row"><label>대사 자동 넘김</label><button class="btn small toggle" data-t="autoAdvance"></button></div>
    <div class="set-row"><label>화면 흔들림</label><button class="btn small toggle" data-t="shake"></button></div>
    <div class="set-row"><label>움직임 줄이기</label><button class="btn small toggle" data-t="reduceMotion"></button></div>
    <div class="set-row"><label>튜토리얼</label><button class="btn small dark set-tutorial">다음 새 게임에서 다시 보기</button></div>
    ${inGame ? '' : '<div class="set-row danger"><label>데이터 초기화</label><button class="btn small dark set-reset">모든 기록 지우기</button></div>'}
    <div class="set-msg"></div>
  </div>`;
  parent.appendChild(el);
  const msg = el.querySelector('.set-msg');
  const sync = () => {
    el.querySelectorAll('input[data-k]').forEach((i) => {
      i.value = Math.round(s[i.dataset.k] * 100);
      el.querySelector(`[data-v="${i.dataset.k}"]`).textContent = i.value;
    });
    el.querySelectorAll('[data-seg] button').forEach((b) => b.classList.toggle('active', Number(b.dataset.val) === s.textSpeed));
    el.querySelectorAll('[data-t]').forEach((b) => {
      b.textContent = s[b.dataset.t] ? '켜짐' : '꺼짐';
      b.classList.toggle('on', !!s[b.dataset.t]);
    });
    el.querySelector('.set-tutorial').textContent = G.meta.tutorialDone ? '다음 새 게임에서 다시 보기' : '다음 새 게임에서 진행됨 ✔';
  };
  const save = () => {
    G.saveSettings();
    G.applySettings?.();
    sync();
  };
  el.querySelectorAll('input[data-k]').forEach((i) =>
    i.addEventListener('input', () => {
      s[i.dataset.k] = Number(i.value) / 100;
      save();
      if (i.dataset.k === 'sfx') Audio.sfx('tick');
    }),
  );
  el.querySelectorAll('[data-seg] button').forEach((b) =>
    b.addEventListener('click', () => {
      s.textSpeed = Number(b.dataset.val);
      save();
    }),
  );
  el.querySelectorAll('[data-t]').forEach((b) =>
    b.addEventListener('click', () => {
      s[b.dataset.t] = !s[b.dataset.t];
      save();
    }),
  );
  el.querySelector('.set-tutorial').addEventListener('click', () => {
    G.meta.tutorialDone = false;
    G.saveMeta();
    msg.textContent = '다음 새 게임의 첫 매치가 튜토리얼로 진행된다.';
    sync();
  });
  const reset = el.querySelector('.set-reset');
  if (reset) {
    let step = 0;
    reset.addEventListener('click', () => {
      step++;
      if (step === 1) {
        reset.textContent = '정말 지울까? (1/2)';
        reset.classList.replace('dark', 'red');
        msg.textContent = 'VIP 등급, 갤러리, 이어하기 기록이 모두 사라진다.';
      } else if (step === 2) {
        reset.textContent = '마지막 확인: 지운다 (2/2)';
        msg.textContent = '한 번 더 누르면 되돌릴 수 없다.';
      } else {
        Save.clearAll();
        G.meta = G.newMeta();
        G.run = null;
        Object.assign(s, DEFAULT_SETTINGS);
        save();
        reset.textContent = '초기화 완료';
        reset.disabled = true;
        msg.textContent = '모든 기록을 지웠다.';
      }
    });
  }
  const close = () => {
    el.remove();
    onClose?.();
  };
  el.querySelector('.panel-close').addEventListener('click', close);
  el.addEventListener('click', (e) => e.target === el && close());
  sync();
  return { el, close };
}
