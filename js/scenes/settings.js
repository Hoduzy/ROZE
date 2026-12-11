// 설정 화면 (타이틀에서 진입)
import { assetUrl } from '../assets/loader.js';
import { openSettings } from '../ui/settingsPanel.js';

export class SettingsScene {
  static fresh = true;
  constructor(G) {
    this.G = G;
    this.el = document.createElement('div');
    this.el.className = 'scene scene-settings';
    this.el.innerHTML = '<img class="bg-full dim" alt="">';
  }
  enter() {
    this.el.querySelector('img').src = assetUrl('key_art');
    openSettings(this.G, this.el, { onClose: () => this.G.goto('title') });
  }
  exit() {}
  update() {}
}
