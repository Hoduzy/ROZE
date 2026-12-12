// 튜토리얼: 1밤 첫 매치. 로제가 직접 규칙을 알려주고, 해당 UI를 스포트라이트로 강조한다.
// 처음 세 턴은 정해진 카드(progression.TUTORIAL_SETS). 대사는 data/story.ko.json의 tutorial.
import { toLogical } from '../core/scale.js';
import { tweens, Ease } from '../core/tween.js';

const SPOTS = {
  gauges: '.gauges',
  playerGauge: '.gauge-player',
  roseGauge: '.gauge-rose',
  cards: '.tbl-cards',
  actions: '.tbl-actions',
  tricks: '.trick-hand',
  rules: '.rules',
  camUp: '.cam-up',
  camDown: '.cam-down',
  stats: '.stats',
  shoe: '.pile-shoe',
};

// 카메라가 아래(카드 쪽)에 있어야 보이는 곳
const LOWER_SPOTS = new Set(['cards', 'actions', 'tricks', 'camDown', 'shoe']);

export class Tutorial {
  constructor(table) {
    this.table = table;
    this.G = table.G;
    this.done = new Set();
    this.turnEnds = 0;
    this.spot = document.createElement('div');
    this.spot.className = 'tut-spot hidden';
    this.block = document.createElement('div');
    this.block.className = 'tut-block hidden';
    table.el.append(this.block, this.spot);
    this.alive = true;
  }

  lines(key) {
    const t = this.G.data.story.tutorial || {};
    return Array.isArray(t[key]) ? t[key] : [];
  }

  async step(name) {
    if (!this.alive) return;
    let key = name;
    if (name === 'turnEnd') {
      this.turnEnds++;
      key = 'turnEnd' + this.turnEnds;
    }
    if (this.done.has(key)) return;
    this.done.add(key);
    const list = this.lines(key);
    if (!list.length) return;
    const t = this.table;
    this.block.classList.remove('hidden');
    for (const l of list) {
      if (!this.alive) break;
      if (l.cam && t.camera.view !== l.cam) {
        t.camera.set(l.cam);
        await new Promise((r) => setTimeout(r, 520));
      }
      this.highlight(l.spot);
      // 아래쪽(카드·손패·버튼)을 가리키는 줄은 카메라를 내려 둔 채 로제 얼굴 창으로 말한다
      t.holdCamDown = l.cam === 'down' || LOWER_SPOTS.has(l.spot);
      if (l.f) t.rose.setFace(l.f);
      await t.dlg.say(l.s ?? '로제', l.t);
    }
    t.holdCamDown = false;
    this.highlight(null);
    this.block.classList.add('hidden');
    t.dlg.hide();
    if (key === 'turnEnd3') this.finish();
  }

  highlight(key) {
    const sel = key && SPOTS[key];
    let r = null;
    if (key === 'cards') {
      // 세트 카드 3장을 감싸는 영역
      const cards = [...this.table.el.querySelectorAll('.tbl-cards .card')].map((c) => c.getBoundingClientRect()).filter((b) => b.width);
      if (cards.length) r = { left: Math.min(...cards.map((b) => b.left)), top: Math.min(...cards.map((b) => b.top)), right: Math.max(...cards.map((b) => b.right)), bottom: Math.max(...cards.map((b) => b.bottom)) };
    } else {
      const target = sel && this.table.el.querySelector(sel);
      if (target && target.getBoundingClientRect().width) r = target.getBoundingClientRect();
    }
    if (!r) {
      this.spot.classList.add('hidden');
      return;
    }
    const a = toLogical(r.left, r.top);
    const b = toLogical(r.right, r.bottom);
    const pad = 14;
    const s = this.spot.style;
    const wasHidden = this.spot.classList.contains('hidden');
    this.spot.classList.remove('hidden');
    const to = { x: a.x - pad, y: a.y - pad, w: b.x - a.x + pad * 2, h: b.y - a.y + pad * 2 };
    const from = wasHidden ? { x: to.x - 40, y: to.y - 40, w: to.w + 80, h: to.h + 80 } : { x: parseFloat(s.left), y: parseFloat(s.top), w: parseFloat(s.width), h: parseFloat(s.height) };
    tweens.to({
      duration: 320,
      ease: Ease.easeOutCubic,
      update: (e) => {
        s.left = from.x + (to.x - from.x) * e + 'px';
        s.top = from.y + (to.y - from.y) * e + 'px';
        s.width = from.w + (to.w - from.w) * e + 'px';
        s.height = from.h + (to.h - from.h) * e + 'px';
      },
    });
  }

  finish() {
    this.alive = false;
    this.destroy();
  }

  destroy() {
    this.alive = false;
    this.spot.remove();
    this.block.remove();
  }
}
