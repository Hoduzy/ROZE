// 사무실: 열쇠(3밤 오버킬)로 들어간다. 책상(영수증), 금고(4자리 다이얼, 계약서 초안), 서랍(4밤 편지), 선반/그림.
import { Room } from '../ui/room.js';
import { DialogueBox, showClueItem } from '../ui/dialogue.js';
import { StatsPanel } from '../ui/hud.js';
import * as P from '../logic/progression.js';
import * as Audio from '../core/audio.js';
import * as FX from '../ui/fx.js';
import { tweens, Ease } from '../core/tween.js';
import { createRng } from '../core/rng.js';
import { openMenu } from '../ui/menu.js';

export class OfficeScene {
  static fresh = true;
  constructor(G) {
    this.G = G;
    this.el = document.createElement('div');
    this.el.className = 'scene scene-office';
    this.room = new Room(this.el, 'bg_office', 'office');
    this.hotspotLayer = this.room.layer;
    this.hotspotKey = 'office';
    this.rng = createRng();
    this.hud = document.createElement('div');
    this.hud.className = 'room-hud';
    this.el.appendChild(this.hud);
    this.stats = new StatsPanel(this.hud);
    const back = document.createElement('button');
    back.className = 'btn red room-exit';
    back.textContent = '◀ 라운지로';
    back.addEventListener('click', () => {
      if (this.busy) return;
      Audio.sfx('button');
      G.goto('lounge', {});
    });
    this.el.appendChild(back);
    const menu = document.createElement('button');
    menu.className = 'btn tiny dark room-menu';
    menu.innerHTML = '☰ 메뉴';
    menu.addEventListener('click', () => openMenu(G, this.el));
    this.el.appendChild(menu);
    this.place = document.createElement('div');
    this.place.className = 'room-place';
    this.el.appendChild(this.place);
    this.overlay = document.createElement('div');
    this.overlay.className = 'room-overlay';
    this.el.appendChild(this.overlay);
    this.dlg = new DialogueBox(this.el);
    this.busy = false;
  }
  enter() {
    const G = this.G;
    this.alive = true;
    this.room.setBg();
    this.room.build(G.data.hotspots.office, (id) => this.onHotspot(id));
    this.place.textContent = G.data.story.office?.enter || '';
    this.refresh();
    Audio.playBgm('lounge');
    Audio.preloadBgm('table');
  }
  exit() {
    this.alive = false;
  }
  update() {}
  refresh() {
    const run = this.G.run;
    const c = P.nightConfig(run.night);
    this.stats.set({ night: run.night, wins: run.wins, winsNeeded: c.winsNeeded, needOverkill: c.needOverkill, overkills: run.overkills, chips: run.chips, markers: run.markers, debt: run.debt });
    this.room.mark('desk', P.canFindClue(run, 'clue_receipt'));
    this.room.mark('safe', !run.flags.safeOpened);
    this.room.mark('drawer', P.canFindClue(run, 'clue_letter'));
  }
  async lock(fn) {
    if (this.busy || !this.alive) return;
    this.busy = true;
    this.room.setEnabled(false);
    try {
      await fn();
    } finally {
      this.busy = false;
      if (this.alive) {
        this.room.setEnabled(true);
        this.dlg.hide();
        this.refresh();
      }
    }
  }
  narrate(key) {
    const s = this.G.data.story.office?.[key];
    const list = Array.isArray(s) ? s : [s || ''];
    return this.dlg.say('', list[this.rng.int(list.length)]);
  }
  async foundClue(id) {
    const G = this.G;
    G.saveMeta();
    this.dlg.hide();
    await showClueItem(this.overlay, id, G.data.clues[id]);
    for (const l of G.data.story['clue_found_' + id] || []) await this.dlg.say(l.s || '나', l.t);
    G.saveRun('lounge');
  }
  onHotspot(id) {
    const run = this.G.run;
    const meta = this.G.meta;
    switch (id) {
      case 'shelf':
        return this.lock(() => this.narrate('shelf'));
      case 'painting':
        return this.lock(() => this.narrate('window'));
      case 'desk':
        return this.lock(async () => {
          if (P.findClue(run, meta, 'clue_receipt')) await this.foundClue('clue_receipt');
          else await this.narrate('desk_none');
        });
      case 'drawer':
        return this.lock(async () => {
          if (P.canFindClue(run, 'clue_letter')) {
            await this.dlg.say('', '서랍 안에 봉하지 않은 편지 한 통. 수신인은… 나.');
            // 엔딩 전까지 "읽지 않기"만 선택 가능
            await this.dlg.choose([{ t: '읽지 않는다' }], this.G.data.story.office?.letter_choice || '편지를 읽을까?');
            P.findClue(run, meta, 'clue_letter');
            await this.foundClue('clue_letter');
          } else if (P.hasClue(run, 'clue_letter')) await this.narrate('drawer_none');
          else await this.narrate('drawer_locked');
        });
      case 'safe':
        if (run.flags.safeOpened) return this.lock(() => this.narrate('safe_open'));
        return this.lock(() => this.safeDial());
      default:
        return null;
    }
  }

  /** 4자리 다이얼 금고 */
  safeDial() {
    return new Promise((resolve) => {
      const run = this.G.run;
      const digits = [0, 0, 0, 0];
      const el = document.createElement('div');
      el.className = 'panel-wrap';
      el.innerHTML = `<div class="panel safe-panel">
        <div class="panel-title">SAFE <small>${this.G.data.story.office?.safe_hint || ''}</small></div>
        <button class="btn tiny dark panel-close" aria-label="닫기">✕</button>
        <div class="safe-door"><div class="safe-dials">${digits
          .map(
            (_, i) => `<div class="safe-dial" data-i="${i}">
            <button class="btn small dark dial-up" aria-label="올리기">▲</button>
            <div class="dial-face"><div class="dial-num">0</div></div>
            <button class="btn small dark dial-down" aria-label="내리기">▼</button></div>`,
          )
          .join('')}</div></div>
        <div class="safe-msg">${run.flags.safeHintBought ? '블랑: "오래된 칩 테두리의 날짜."' : '오래된 칩, 날짜… 뭔가 떠오를 것 같다.'}</div>
        <button class="btn red safe-open">열기</button></div>`;
      this.el.appendChild(el);
      const close = () => {
        el.remove();
        resolve();
      };
      el.querySelector('.panel-close').addEventListener('click', close);
      const set = (i, d) => {
        digits[i] = (digits[i] + d + 10) % 10;
        const face = el.querySelector(`.safe-dial[data-i="${i}"] .dial-num`);
        Audio.sfx('tick');
        tweens.to({
          duration: 180,
          ease: Ease.easeOutCubic,
          update: (e) => {
            face.style.transform = `translateY(${(1 - e) * d * -30}px)`;
            face.style.opacity = String(0.3 + 0.7 * e);
          },
        });
        face.textContent = String(digits[i]);
      };
      el.querySelectorAll('.safe-dial').forEach((d) => {
        const i = Number(d.dataset.i);
        d.querySelector('.dial-up').addEventListener('click', () => set(i, 1));
        d.querySelector('.dial-down').addEventListener('click', () => set(i, -1));
        d.querySelector('.dial-face').addEventListener('wheel', (e) => {
          e.preventDefault();
          set(i, e.deltaY < 0 ? 1 : -1);
        });
      });
      el.querySelector('.safe-open').addEventListener('click', async () => {
        const res = P.trySafe(run, this.G.meta, digits.join(''));
        const msg = el.querySelector('.safe-msg');
        if (!res.ok) {
          Audio.sfx('lose');
          FX.shake(8, 220);
          msg.textContent = '…철컥. 열리지 않는다.';
          const door = el.querySelector('.safe-door');
          tweens.to({ duration: 360, update: (e) => (door.style.transform = `translateX(${Math.sin(e * Math.PI * 6) * 14 * (1 - e)}px)`) });
          return;
        }
        Audio.sfx('clue');
        msg.textContent = '딸깍. 금고가 열렸다.';
        await tweens.to({ duration: 500, ease: Ease.easeInOutCubic, update: (e) => (el.querySelector('.safe-door').style.transform = `perspective(900px) rotateY(${-70 * e}deg)`) });
        el.remove();
        if (res.clue) await this.foundClue(res.clue);
        resolve();
      });
    });
  }
}
