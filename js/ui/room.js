// 클릭 영역이 있는 배경 화면(라운지, 사무실) 공용 틀.
// 배경(3:2)을 1920×1280으로 놓고 위아래 100px씩 잘라 1920×1080에 맞춘다.
// 클릭 영역 좌표는 배경 이미지 전체 기준 퍼센트(data/hotspots.json) → 플레이스홀더 그림과 실제 그림 모두 같은 기준.
import { assetUrl } from '../assets/loader.js';
import * as Audio from '../core/audio.js';

export const ROOM_W = 1920;
export const ROOM_H = 1280;
export const ROOM_TOP = -100;

export class Room {
  /**
   * @param parent 씬 엘리먼트
   * @param bgKey 배경 에셋 키
   * @param hotspotKey data/hotspots.json의 목록 키
   */
  constructor(parent, bgKey, hotspotKey) {
    this.el = document.createElement('div');
    this.el.className = 'room';
    this.el.style.cssText = `position:absolute;left:0;top:${ROOM_TOP}px;width:${ROOM_W}px;height:${ROOM_H}px;`;
    this.bg = document.createElement('img');
    this.bg.className = 'room-bg';
    this.bg.alt = '';
    this.layer = document.createElement('div');
    this.layer.className = 'hotspot-layer';
    this.el.append(this.bg, this.layer);
    parent.appendChild(this.el);
    this.bgKey = bgKey;
    this.hotspotKey = hotspotKey;
    this.handlers = {};
  }
  setBg() {
    this.bg.src = assetUrl(this.bgKey);
  }
  /** 클릭 영역을 다시 그린다. list: [{id,label,x,y,w,h}] */
  build(list, onClick) {
    this.layer.querySelectorAll('.hotspot').forEach((h) => h.remove());
    for (const h of list || []) this.add(h, onClick);
  }
  add(h, onClick, extraClass = '') {
    const b = document.createElement('button');
    b.className = 'hotspot ' + extraClass;
    b.dataset.id = h.id;
    b.setAttribute('aria-label', h.label || h.id);
    b.style.left = h.x + '%';
    b.style.top = h.y + '%';
    b.style.width = h.w + '%';
    b.style.height = h.h + '%';
    if (h.label) {
      const tag = document.createElement('span');
      tag.className = 'hotspot-label';
      tag.textContent = h.label;
      // 핫스팟 아래쪽이 하단 UI(메뉴·돌아가기 버튼) 영역까지 내려가면 라벨을 위로 올린다.
      const SAFE_BOTTOM = 76;
      if (h.y + h.h > SAFE_BOTTOM && h.h > 0) {
        tag.style.bottom = Math.min(80, ((h.y + h.h - SAFE_BOTTOM) / h.h) * 100) + '%';
      }
      b.appendChild(tag);
    }
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      if (document.body.classList.contains('dbg-hotspots')) return;
      Audio.sfx('button');
      onClick(h.id, b);
    });
    this.layer.appendChild(b);
    return b;
  }
  /** 마크(새 단서 가능 등) 표시 */
  mark(id, on) {
    const b = this.layer.querySelector(`.hotspot[data-id="${id}"]`);
    b?.classList.toggle('has-new', !!on);
  }
  setEnabled(on) {
    this.layer.classList.toggle('disabled', !on);
  }
}
