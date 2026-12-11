// 타이틀 화면 (임시: 3단계 테스트용)
import { assetUrl } from '../assets/loader.js';
import * as P from '../logic/progression.js';
import { createRng } from '../core/rng.js';

export class TitleScene {
  constructor(G) {
    this.G = G;
    this.el = document.createElement('div');
    this.el.className = 'scene scene-title';
    this.el.innerHTML = `<img class="bg-full" alt=""><div class="logo">HOUSE EDGE</div><div class="logo-sub">La Vie en Rose</div><button class="btn red" style="position:absolute;left:810px;top:700px;width:300px">새 게임</button>`;
    this.el.querySelector('button').addEventListener('click', () => {
      const G = this.G;
      G.run = P.newRun(G.meta);
      G.run.tutorialPending = false;
      P.startNight(G.run, G.meta, createRng());
      G.goto('table');
    });
  }
  enter() {
    this.el.querySelector('img').src = assetUrl('key_art');
  }
  exit() {}
  update() {}
}
