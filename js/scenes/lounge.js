// VIP 라운지: 매치 승리 후 탐색/상점/슬롯/단서/블랑. 테이블로 돌아가기 또는 밤 마무리.
import { Room } from '../ui/room.js';
import { DialogueBox, showClueItem } from '../ui/dialogue.js';
import { StatsPanel, fmtNum, trickName } from '../ui/hud.js';
import { SlotPanel } from '../ui/slot.js';
import { setImg } from '../assets/loader.js';
import { TRICKS } from '../logic/tricks.js';
import { CONFIG } from '../logic/rules.js';
import * as P from '../logic/progression.js';
import * as Audio from '../core/audio.js';
import * as FX from '../ui/fx.js';
import { tweens, Ease, wait } from '../core/tween.js';
import { createRng } from '../core/rng.js';
import { finishNight } from '../core/flow.js';
import { openMenu } from '../ui/menu.js';
import { on } from '../core/input.js';

export class LoungeScene {
  static fresh = true;
  constructor(G) {
    this.G = G;
    this.el = document.createElement('div');
    this.el.className = 'scene scene-lounge';
    this.room = new Room(this.el, 'bg_lounge', 'lounge');
    this.hotspotLayer = this.room.layer;
    this.hotspotKey = 'lounge';
    this.rng = createRng();
    // 상단 HUD
    this.hud = document.createElement('div');
    this.hud.className = 'room-hud';
    this.el.appendChild(this.hud);
    this.stats = new StatsPanel(this.hud);
    this.vip = document.createElement('div');
    this.vip.className = 'vip-badge';
    this.hud.appendChild(this.vip);
    // 하단 버튼
    this.backBtn = document.createElement('button');
    this.backBtn.className = 'btn red room-exit';
    this.backBtn.addEventListener('click', () => this.leave());
    this.el.appendChild(this.backBtn);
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
    this.alive = false;
  }

  enter(params = {}) {
    const G = this.G;
    this.alive = true;
    this.params = params;
    this.nightCleared = params.nightCleared ?? P.isNightCleared(G.run);
    this.room.setBg();
    G.saveRun('lounge');
    G.saveMeta();
    this.refresh();
    this.buildHotspots();
    this.place.textContent = this.nightCleared ? G.data.story.lounge?.enter_cleared || '' : G.data.story.lounge?.enter || '';
    Audio.playBgm('lounge');
    Audio.preloadBgm('table', 'tension');
    this.offs = [on('key', ({ key }) => key === 'Escape' && this.closePanels())];
    if (params.keyGained) setTimeout(() => this.alive && this.announceKey(), 500);
  }
  exit() {
    this.alive = false;
    this.offs?.forEach((f) => f());
    this.dlg.hide();
  }
  update() {}

  refresh() {
    const run = this.G.run;
    const c = P.nightConfig(run.night);
    this.stats.set({ night: run.night, wins: run.wins, winsNeeded: c.winsNeeded, needOverkill: c.needOverkill, overkills: run.overkills, chips: run.chips, markers: run.markers, debt: run.debt });
    const rank = P.vipRank(this.G.meta.vipPoints);
    const next = P.nextVipRank(this.G.meta.vipPoints);
    this.vip.innerHTML = `<b>VIP ${rank}</b><small>${fmtNum(this.G.meta.vipPoints)} pt${next ? ` / 다음 ${fmtNum(next.points)}` : ' · MAX'}</small>`;
    this.backBtn.textContent = this.nightCleared ? '밤을 마무리한다 ▶' : '테이블로 돌아가기 ▶';
    this.backBtn.classList.toggle('gold', this.nightCleared);
  }

  buildHotspots() {
    const G = this.G;
    const run = G.run;
    this.room.build(G.data.hotspots.lounge, (id, b) => this.onHotspot(id, b));
    const cp = G.data.hotspots.cat?.[run.night] || G.data.hotspots.cat?.['1'];
    if (cp) {
      const cat = this.room.add({ id: 'cat', label: '블랑', ...cp }, () => this.talkCat(), 'hotspot-cat');
      const img = document.createElement('img');
      setImg(img, 'cat_idle');
      img.alt = '블랑';
      cat.prepend(img);
      this.catImg = img;
    }
    this.updateMarks();
  }
  updateMarks() {
    const run = this.G.run;
    this.room.mark('desk', P.canFindClue(run, 'clue_ledger'));
    this.room.mark('frame', P.canFindClue(run, 'clue_photo'));
    this.room.mark('office', run.flags.hasKey);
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
        this.updateMarks();
      }
    }
  }
  narrate(key) {
    const s = this.G.data.story.lounge?.[key];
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
    switch (id) {
      case 'bar':
        return this.lock(() => this.bar());
      case 'slot':
        return this.openSlot();
      case 'roulette':
        return this.lock(() => this.narrate('roulette'));
      case 'desk':
        return this.lock(async () => {
          if (P.findClue(run, this.G.meta, 'clue_ledger')) await this.foundClue('clue_ledger');
          else await this.narrate('desk_none');
        });
      case 'frame':
        return this.lock(async () => {
          if (P.findClue(run, this.G.meta, 'clue_photo')) await this.foundClue('clue_photo');
          else if (P.hasClue(run, 'clue_photo')) await this.narrate('frame_none');
          else await this.narrate('frame_locked');
        });
      case 'office':
        if (run.flags.hasKey) {
          Audio.sfx('swap');
          this.G.goto('office', {});
          return;
        }
        return this.lock(() => this.narrate('office_locked'));
      case 'window':
        return this.lock(() => this.narrate('balcony'));
      default:
        return null;
    }
  }

  async bar() {
    const G = this.G;
    const idx = await this.dlg.choose([{ t: '바텐더와 이야기한다' }, { t: '상점을 본다' }, { t: '그만둔다' }], '바. 바텐더가 잔을 닦고 있다.');
    if (idx === 0) {
      const res = P.talkBartender(G.run, G.meta);
      const line = G.lines.pick('bartender');
      if (line) await this.dlg.say('바텐더', line.text);
      if (res.clue) {
        await this.dlg.say('바텐더', '아, 그리고… 이건 못 본 걸로 해주세요.');
        await this.foundClue(res.clue);
      }
    } else if (idx === 1) {
      this.dlg.hide();
      await this.openShop();
    }
  }

  async talkCat() {
    return this.lock(async () => {
      const G = this.G;
      const run = G.run;
      P.talkCat(run);
      if (this.catImg) {
        setImg(this.catImg, 'cat_talk');
        tweens.to({ duration: 300, ease: Ease.easeOutBack, update: (e) => (this.catImg.style.transform = `translateY(${-14 * Math.sin(e * Math.PI)}px)`) });
      }
      const line = G.lines.pick('cat_hint_' + run.night);
      if (line) await this.dlg.say('블랑', line.text);
      // 3밤부터: 금고 비밀번호 힌트 (200칩)
      if (run.night >= 3 && !run.flags.safeOpened) {
        if (run.flags.safeHintBought) {
          await this.dlg.say('블랑', '비밀번호? 이미 알려줬잖아. 오래된 칩 테두리. 0, 3, 1, 4.');
        } else {
          const can = P.canBuySafeHint(run);
          const idx = await this.dlg.choose([{ t: `금고 비밀번호 힌트를 산다 (${P.SAFE_HINT_PRICE}칩)`, disabled: !can }, { t: '됐어' }], '블랑이 꼬리로 사무실 쪽을 가리킨다.');
          if (idx === 0 && P.buySafeHint(run)) {
            Audio.sfx('chip');
            this.refresh();
            await this.dlg.say('블랑', '날짜를 봐. 오래된 칩 테두리에 새겨져 있던 거. 0, 3, 1, 4.');
            G.saveRun('lounge');
          } else if (!can && idx === 0) {
            await this.dlg.say('블랑', '칩이 모자라네. 공짜 정보는 없어.');
          }
        }
      }
      if (this.catImg) setImg(this.catImg, 'cat_idle');
    });
  }

  openSlot() {
    if (this.busy) return;
    this.busy = true;
    const run = this.G.run;
    this.slot = new SlotPanel(this.el, {
      run,
      onChange: () => {
        this.stats.setChips(run.chips);
      },
      onClose: () => {
        this.busy = false;
        this.slot = null;
        this.refresh();
        this.G.saveRun('lounge');
      },
      onLookUnder: async () => {
        this.slot.el.style.display = 'none';
        if (P.findClue(run, this.G.meta, 'clue_old_chip')) await this.foundClue('clue_old_chip');
        else await this.dlg.say('', this.G.data.story.lounge?.slot_under_none || '먼지뿐이다.');
        this.dlg.hide();
        if (this.slot) this.slot.el.style.display = '';
      },
    });
  }

  openShop() {
    return new Promise((resolve) => {
      const run = this.G.run;
      const el = document.createElement('div');
      el.className = 'panel-wrap';
      el.innerHTML = `<div class="panel shop-panel"><div class="panel-title">BAR <small>상점</small></div>
        <button class="btn tiny dark panel-close" aria-label="닫기">✕</button>
        <div class="shop-chips"></div><div class="shop-list"></div><div class="shop-msg"></div></div>`;
      this.el.appendChild(el);
      const close = () => {
        el.remove();
        this.G.saveRun('lounge');
        resolve();
      };
      el.querySelector('.panel-close').addEventListener('click', close);
      el.addEventListener('click', (e) => e.target === el && close());
      const msg = el.querySelector('.shop-msg');
      const reasonText = { chips: '칩이 모자라.', max: '더는 못 올려.', locked: '아직 해금되지 않았어.', trick: '트릭을 골라.' };
      const render = () => {
        el.querySelector('.shop-chips').innerHTML = `보유 칩 <b>${fmtNum(run.chips)}</b>`;
        const list = el.querySelector('.shop-list');
        const row = (id, title, desc, state) => {
          const chk = P.shopCheck(run, id);
          const price = P.SHOP[id].price;
          return `<div class="shop-item"><div><b>${title}</b><small>${desc}</small></div><div class="shop-state">${state || ''}</div>
            <button class="btn small ${chk.ok ? 'red' : 'dark'}" data-buy="${id}" ${chk.ok ? '' : 'disabled'}>${fmtNum(price)}칩</button></div>`;
        };
        const tricks = Object.keys(TRICKS)
          .filter((t) => TRICKS[t].unlock <= run.night)
          .map((t) => {
            const lv = run.trickLevels[t] || 1;
            const chk = P.shopCheck(run, 'trick_lv2', t);
            return `<button class="btn small trick-up ${lv >= 2 ? 'gold' : chk.ok ? '' : 'dark'}" data-trick="${t}" ${chk.ok ? '' : 'disabled'} data-tip-title="${TRICKS[t].name} Lv2" data-tip="${TRICKS[t].lv2}">${trickName(t)} ${lv >= 2 ? 'Lv2 ✔' : 'Lv1'}</button>`;
          })
          .join('');
        list.innerHTML =
          `<div class="shop-item shop-tricks"><div><b>트릭 Lv2 강화</b><small>트릭마다 ${P.SHOP.trick_lv2.price}칩. 길게 누르면 Lv2 효과.</small></div><div class="trick-ups">${tricks}</div></div>` +
          row('hand_plus', '손패 +1', `최대 ${CONFIG.handLimitMax}장`, `${run.handLimit}/${CONFIG.handLimitMax}`) +
          row('line_plus', '플레이어 라인 +1', '최대 +2', `+${run.lineShop}/2`) +
          row('free_swap', '턴당 무료 교체 +1', '1회 한정', run.freeSwapBought ? '구매함' : '');
        list.querySelectorAll('[data-buy]').forEach((b) =>
          b.addEventListener('click', () => {
            const r = P.buy(run, b.dataset.buy);
            if (r.ok) bought();
            else msg.textContent = reasonText[r.reason] || '';
          }),
        );
        list.querySelectorAll('[data-trick]').forEach((b) =>
          b.addEventListener('click', () => {
            const r = P.buy(run, 'trick_lv2', b.dataset.trick);
            if (r.ok) bought(b.dataset.trick);
            else msg.textContent = reasonText[r.reason] || '';
          }),
        );
      };
      const bought = (trick) => {
        Audio.sfx('chip');
        msg.textContent = trick ? `${trickName(trick)} Lv2. 바텐더가 윙크한다.` : '바텐더가 고개를 끄덕인다.';
        FX.emit({ x: 960, y: 300, type: 'sparkle', count: 24, speed: 500, gravity: 100, life: 900, size: 12 });
        this.stats.setChips(run.chips);
        render();
      };
      render();
    });
  }

  closePanels() {
    this.slot?.close();
  }

  async announceKey() {
    return this.lock(async () => {
      Audio.sfx('clue');
      FX.emit({ x: 1500, y: 500, type: 'sparkle', count: 30, speed: 500, gravity: 100, life: 1200, size: 14 });
      await this.dlg.say('', '세 번째 밤을 끝낸 보상. 로제가 작은 열쇠를 테이블 위로 밀어줬다. 사무실 열쇠다. 밤을 마무리하기 전에 들러 볼 수 있겠다.');
    });
  }

  leave() {
    if (this.busy) return;
    Audio.sfx('button');
    const G = this.G;
    if (this.nightCleared) finishNight();
    else {
      G.saveRun('table');
      G.goto('table');
    }
  }
}

void wait;
