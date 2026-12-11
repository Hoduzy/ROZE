// 타이틀 화면 (임시: 1단계 뼈대)
import { assetUrl } from '../assets/loader.js';

export class TitleScene {
  constructor(G) {
    this.G = G;
    this.el = document.createElement('div');
    this.el.className = 'scene scene-title';
    this.el.innerHTML = `<img class="bg-full" alt=""><div class="logo">HOUSE EDGE</div><div class="logo-sub">La Vie en Rose</div>`;
  }
  enter() {
    this.el.querySelector('img').src = assetUrl('key_art');
  }
  exit() {}
  update() {}
}
