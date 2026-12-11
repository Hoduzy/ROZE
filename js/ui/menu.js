// 게임 중 메뉴: 계속하기 / 설정 / 타이틀로(확인)
import { openSettings } from './settingsPanel.js';

export function openMenu(G, parent) {
  if (parent.querySelector('.game-menu')) return;
  const el = document.createElement('div');
  el.className = 'game-menu';
  el.innerHTML = `<div class="gm-panel"><div class="gm-title">MENU</div>
    <button class="btn gm-resume">계속하기</button>
    <button class="btn dark gm-settings">설정</button>
    <button class="btn dark gm-title-btn">타이틀로</button>
    <div class="gm-note">진행은 밤 시작과 라운지에서 자동 저장된다.</div></div>`;
  parent.appendChild(el);
  el.addEventListener('click', (e) => e.target === el && el.remove());
  el.querySelector('.gm-resume').addEventListener('click', () => el.remove());
  el.querySelector('.gm-settings').addEventListener('click', () => {
    el.style.display = 'none';
    openSettings(G, parent, { inGame: true, onClose: () => (el.style.display = '') });
  });
  const tb = el.querySelector('.gm-title-btn');
  let armed = false;
  tb.addEventListener('click', () => {
    if (!armed) {
      armed = true;
      tb.textContent = '정말? 마지막 저장 지점부터 이어할 수 있다';
      tb.classList.replace('dark', 'red');
      return;
    }
    el.remove();
    G.goto('title');
  });
}
