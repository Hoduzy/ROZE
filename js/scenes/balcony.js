// 발코니: 마커를 잃었을 때. 블랑의 짧은 대사 → 같은 밤 계속(승수 유지).
import { DialogueBox } from '../ui/dialogue.js';
import { assetUrl } from '../assets/loader.js';
import * as Audio from '../core/audio.js';
import * as FX from '../ui/fx.js';
import { tweens, Ease } from '../core/tween.js';

export class BalconyScene {
  static fresh = true;
  constructor(G) {
    this.G = G;
    this.el = document.createElement('div');
    this.el.className = 'scene scene-balcony';
    this.el.innerHTML = `<img class="bg-full" alt=""><img class="balcony-cat" alt="블랑"><div class="balcony-markers"></div>`;
    this.dlg = new DialogueBox(this.el);
    this.btn = document.createElement('button');
    this.btn.className = 'btn red room-exit hidden';
    this.btn.textContent = '테이블로 돌아가기 ▶';
    this.btn.addEventListener('click', () => {
      Audio.sfx('button');
      G.goto('table');
    });
    this.el.appendChild(this.btn);
  }
  enter() {
    this.alive = true;
    const G = this.G;
    this.el.querySelector('.bg-full').src = assetUrl('bg_balcony');
    const cat = this.el.querySelector('.balcony-cat');
    cat.src = assetUrl('cat_idle');
    const m = this.el.querySelector('.balcony-markers');
    m.innerHTML = `<small>남은 마커</small>${G.run.markers > 0 ? Array.from({ length: G.run.markers }, () => '<i class="marker-icon"></i>').join('') : '<span class="none">없음</span>'}`;
    // 발코니: 라운지 곡을 작게, 유리 너머처럼 먹먹하게
    Audio.playBgm('lounge', { volume: 0.5, lowpass: true });
    setTimeout(() => this.play(), 400);
  }
  async play() {
    if (!this.alive) return;
    const G = this.G;
    for (let i = 0; i < 3; i++) FX.emit({ x: 300 + i * 600, y: -30, type: 'bubble', count: 6, speed: 60, angle: Math.PI / 2, spread: 0.6, gravity: 30, life: 3000, size: 6 });
    const intro = G.data.story.balcony_intro?.[0];
    if (intro) await this.dlg.say('', intro.t);
    const cat = this.el.querySelector('.balcony-cat');
    cat.src = assetUrl('cat_talk');
    tweens.to({ duration: 360, ease: Ease.easeOutBack, update: (e) => (cat.style.transform = `translateY(${-16 * Math.sin(e * Math.PI)}px)`) });
    const line = G.lines.pick('balcony');
    if (line && this.alive) await this.dlg.say('블랑', line.text);
    if (!this.alive) return;
    cat.src = assetUrl('cat_idle');
    this.dlg.hide();
    this.btn.classList.remove('hidden');
  }
  exit() {
    this.alive = false;
  }
  update() {}
}
