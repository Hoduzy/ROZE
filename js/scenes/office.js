// 사무실: 열쇠(3밤을 오버킬 포함으로 끝내면 받는다)로 들어간다. 책상(영수증), 금고(4자리 다이얼, 계약서 초안), 서랍(4밤 편지), 선반/그림,
// 소파(일반 소파 이벤트 / 서랍 속 숨겨진 물건을 본 뒤에는 특별 이벤트, 한 런에 한 번).
import { Room } from '../ui/room.js';
import { DialogueBox, VnStage, showClueItem } from '../ui/dialogue.js';
import { assetUrl } from '../assets/loader.js';
import { StatsPanel } from '../ui/hud.js';
import * as P from '../logic/progression.js';
import * as Audio from '../core/audio.js';
import * as FX from '../ui/fx.js';
import { tweens, Ease } from '../core/tween.js';
import { createRng } from '../core/rng.js';
import { openMenu } from '../ui/menu.js';
import { finishNight } from '../core/flow.js';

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
    this.stage?.cancel();
    Audio.heartbeat(false);
    Audio.duckBgm(false);
  }
  update(dt) {
    this.stage?.update(dt);
  }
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
          } else if (P.canFindSpecialOfficeClue(run)) await this.findSpecialItem();
          else if (P.hasClue(run, 'clue_letter')) await this.narrate('drawer_none');
          else await this.narrate('drawer_locked');
        });
      case 'sofa':
        // 숨겨진 물건을 발견했을 때만(그리고 아직 안 봤을 때만) 특별 이벤트. 아니면 기존 소파
        return this.lock(() => (P.sofaEventKind(run) === 'special' ? this.specialEvent() : this.sofaNormal()));
      case 'safe':
        if (run.flags.safeOpened) return this.lock(() => this.narrate('safe_open'));
        return this.lock(() => this.safeDial());
      default:
        return null;
    }
  }

  // ───────── 소파 / 숨겨진 사무실 ─────────

  /** 서랍 속 숨겨진 물건: 서랍 내부 그림을 보여 준 뒤 발견 처리(이벤트는 시작하지 않는다) */
  async findSpecialItem() {
    const G = this.G;
    const run = G.run;
    const lines = G.data.story.office?.special_drawer || [];
    for (const l of lines) {
      if (!this.alive) return;
      if (l.call === 'drawer_cg') {
        this.dlg.hide();
        await this.showDrawerCg();
        // 그림을 확인한 뒤에 획득
        if (P.findSpecialOfficeClue(run)) G.saveRun('lounge');
        continue;
      }
      await this.dlg.say(l.s || '', l.t);
    }
    // 만약 대사 데이터가 비어 있어도 발견은 처리한다
    if (P.findSpecialOfficeClue(run)) G.saveRun('lounge');
  }

  /** 서랍 내부 그림(탭하면 닫힘). 움직임 줄이기면 줌 없이 페이드만 */
  async showDrawerCg() {
    const el = document.createElement('div');
    el.className = 'special-drawer';
    el.innerHTML = `<img alt=""><div class="special-drawer-card"><div class="clue-zoom-label">숨겨진 물건</div><div class="clue-zoom-name">서랍 깊숙한 곳</div><div class="clue-zoom-hint">탭해서 닫기</div></div>`;
    const img = el.querySelector('img');
    img.src = assetUrl('special_office_drawer');
    this.el.appendChild(el);
    Audio.sfx('clue');
    const still = this.G.settings.reduceMotion;
    await tweens.to({
      duration: 700,
      ease: Ease.easeOutCubic,
      update: (e) => {
        el.style.opacity = String(e);
        if (!still) img.style.transform = `scale(${1.06 - 0.06 * e})`;
      },
    });
    await new Promise((resolve) => el.addEventListener('click', resolve, { once: true }));
    await tweens.to({ duration: 300, update: (e) => (el.style.opacity = String(1 - e)) });
    el.remove();
  }

  /** 대화 장면(배경 = 사무실)을 사무실 위에 띄워 스크립트를 재생한다 */
  async playScene(key, onCommand, vars = {}) {
    const stage = new VnStage(this.el, { onCommand });
    Object.assign(stage.vars, vars);
    stage.el.classList.add('office-vn');
    stage.setBg('bg_office', true);
    this.stage = stage;
    try {
      await stage.run(this.G.data.story[key] || [], { skippable: true });
      return stage.vars;
    } finally {
      this.stage = null;
      if (this.alive) {
        await tweens.to({ duration: 300, update: (e) => (stage.el.style.opacity = String(1 - e)) });
      }
      stage.destroy();
    }
  }

  /** 기존 일반 소파: 밤마다 한 번 로제와 마주치고(CG 1), 그 뒤로는 짧은 묘사 */
  async sofaNormal() {
    const run = this.G.run;
    if (run.flags.sofaNight === run.night) return this.narrate('sofa');
    run.flags.sofaNight = run.night;
    await this.playScene('office_sofa', (cmd) => {
      if (cmd === 'door_close') Audio.sfx('door', true);
    });
    this.G.saveRun('lounge');
  }

  /** 특별 이벤트(CG 2 → 시간 경과 → CG 3). 밤을 이미 끝낸 상태면 바로 다음 밤으로, 아니면 라운지로 */
  async specialEvent() {
    const G = this.G;
    const run = G.run;
    const nextNight = P.isNightCleared(run) && run.night < 4;
    const black = document.createElement('div');
    black.className = 'office-black';
    const fade = (to, ms) => {
      const from = Number(black.style.opacity || 0);
      return tweens.to({ duration: ms, ease: Ease.easeInOutCubic, update: (e) => (black.style.opacity = String(from + (to - from) * e)) });
    };
    const skipping = () => !!this.stage?.box.skipping;
    try {
      await this.playScene('office_special', async (cmd) => {
        const stage = this.stage;
        if (!stage) return;
        if (!black.isConnected) stage.el.insertBefore(black, stage.box.el);
        switch (cmd) {
          case 'door_open':
            Audio.sfx('door');
            break;
          case 'door_close':
            Audio.sfx('door', true);
            break;
          case 'intimate':
            // BGM을 낮추고 심장 박동
            Audio.duckBgm(true, 0.35);
            Audio.heartbeat(true, 68, 0.45);
            break;
          case 'heartbeat_rise': {
            // 약 3초: 대화창을 숨기고 심장 박동을 점점 크게
            stage.box.hide();
            const steps = skipping() ? 1 : 6;
            for (let i = 1; i <= steps; i++) {
              Audio.heartbeat(true, 68 + i * 6, 0.45 + i * 0.15);
              if (!skipping()) await tweens.wait(500, { realTime: true });
            }
            break;
          }
          case 'blackout':
            // 검게 페이드 아웃(직접적인 묘사 없이 시간 경과로)
            await fade(1, skipping() ? 100 : 1400);
            Audio.heartbeat(false);
            if (!skipping()) await tweens.wait(900, { realTime: true });
            break;
          case 'timeskip':
            Audio.duckBgm(true, 0.6);
            await fade(0, skipping() ? 100 : 1600);
            break;
          default:
            break;
        }
      }, { nextNight });
    } finally {
      Audio.heartbeat(false);
      Audio.duckBgm(false);
    }
    // 끝까지 본 경우에만 완료(도중에 나가면 다음에 다시)
    if (!this.alive) return;
    P.completeSpecialOffice(run, G.meta);
    G.saveMeta();
    G.saveRun('lounge');
    // 소파 이벤트를 봤으면 라운지를 거치지 않고 바로 다음 날(밤 끝 장면 → 다음 밤)
    if (nextNight) finishNight();
    else G.goto('lounge', {});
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
