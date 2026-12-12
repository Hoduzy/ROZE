// 비주얼노벨 장면 씬: 오프닝, 밤 시작/끝 장면을 data/story.ko.json 스크립트로 재생한다. 스킵 가능.
import { VnStage } from '../ui/dialogue.js';
import { runThen } from '../core/flow.js';
import * as Audio from '../core/audio.js';
import { openMenu } from '../ui/menu.js';

export class OpeningScene {
  static fresh = true;
  constructor(G) {
    this.G = G;
    this.el = document.createElement('div');
    this.el.className = 'scene scene-vn';
    this.stage = new VnStage(this.el);
    const menu = document.createElement('button');
    menu.className = 'btn tiny ghost vn-menu';
    menu.textContent = '☰ 메뉴';
    menu.addEventListener('click', (e) => {
      e.stopPropagation();
      openMenu(G, this.el);
    });
    this.el.appendChild(menu);
    this.alive = false;
  }
  async enter(params = {}) {
    this.alive = true;
    const G = this.G;
    const script = G.data.story[params.script];
    this.stage.setBg(params.bg || 'bg_room', true);
    // 오프닝·밤 시작/끝 이야기: 라운지 곡을 작게
    Audio.playBgm('lounge', { volume: 0.6 });
    Audio.preloadBgm('table');
    // 진입 전환이 끝난 뒤 시작
    setTimeout(() => this.play(script, params), 0);
  }
  async play(script, params) {
    if (!this.alive) return;
    if (Array.isArray(script)) await this.stage.run(script, { skippable: params.skippable !== false });
    if (!this.alive) return;
    this.stage.box.hide();
    this.alive = false;
    runThen(params.then);
  }
  exit() {
    this.alive = false;
    this.stage.cancel();
  }
  update(dt) {
    this.stage.update(dt);
  }
}
