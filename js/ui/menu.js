// 게임 중 메뉴
import { G as Game } from '../core/game.js';

export function openMenu(G, parent) {
  if (parent.querySelector('.game-menu')) return;
  const el = document.createElement('div');
  el.className = 'game-menu';
  el.innerHTML = `<div class="gm-panel"><div class="gm-title">MENU</div>
    <button class="btn gm-resume">계속하기</button>
    <button class="btn dark gm-title-btn">타이틀로</button></div>`;
  parent.appendChild(el);
  el.querySelector('.gm-resume').addEventListener('click', () => el.remove());
  el.querySelector('.gm-title-btn').addEventListener('click', () => {
    el.remove();
    G.goto('title');
  });
}
export { Game };
