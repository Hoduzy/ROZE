// 테이블 화면(핵심). 엔진(logic/match.js)이 돌려주는 이벤트를 받아 연출하고, 플레이어 입력을 엔진 호출로 바꾼다.
import { tweens, Ease, wait, lerp } from '../core/tween.js';
import { on } from '../core/input.js';
import { toLogical } from '../core/scale.js';
import { createRng } from '../core/rng.js';
import * as Audio from '../core/audio.js';
import { assetUrl, isPlaceholder, setImg } from '../assets/loader.js';
import { TRICK_IMAGE } from '../assets/manifest.js';
import { Match } from '../logic/match.js';
import { roseWantsSwap, roseChooseAssignment } from '../logic/roseAI.js';
import { TRICKS, trickThreshold } from '../logic/tricks.js';
import { HOUSE_RULES } from '../logic/houseRules.js';
import { valueBand, SUIT_SYMBOL, cardLabel } from '../logic/rules.js';
import * as P from '../logic/progression.js';
import { CardView, CARD_W, CARD_H, cardFrontHTML } from '../ui/cards.js';
import { Camera } from '../ui/camera.js';
import { RoseSprite } from '../ui/rose.js';
import { LAYOUT } from '../ui/layout.js';
import { Gauges, StatsPanel, RulesBanner, TrickHand, reasonText, fmtWon, fmtNum, fmtSigned } from '../ui/hud.js';
import { DialogueBox, Bubble, showClueItem } from '../ui/dialogue.js';
import * as FX from '../ui/fx.js';
import { Tutorial } from '../ui/tutorial.js';
import { openMenu } from '../ui/menu.js';

const RESULT_KEYS = new Set(['overkill', 'rose_lose_match', 'rose_win_match', 'draw']);
const ABORT = Symbol('abort');
const FORCED = Symbol('forced');
const SLOT_X = [660, 900, 1140];
const SHOE = { x: 300, y: 930 };
const DISCARD = { x: 1450, y: 1250 };
const PLAYER_PILE = { x: 190, y: 1300 };
const ROSE_PILE = { x: 1360, y: 846 };

export class TableScene {
  static fresh = true;
  constructor(G) {
    this.G = G;
    this.el = document.createElement('div');
    this.el.className = 'scene scene-table';
    this.build();
  }

  get slotY() {
    return LAYOUT.TABLE_LINE + 150;
  }

  build() {
    const el = this.el;
    el.innerHTML = '';
    this.bg = document.createElement('img');
    this.bg.className = 'tbl-bg';
    this.world = document.createElement('div');
    this.world.className = 'tbl-world';
    el.append(this.bg, this.world);

    this.roseLayer = document.createElement('div');
    this.roseLayer.className = 'tbl-rose-layer';
    this.world.appendChild(this.roseLayer);
    this.rose = new RoseSprite(this.roseLayer, { size: LAYOUT.ROSE_SIZE, bottom: LAYOUT.TABLE_LINE + LAYOUT.ROSE_SINK, centerX: LAYOUT.ROSE_X });

    this.tableLayer = document.createElement('div');
    this.tableLayer.className = 'tbl-table';
    this.felt = document.createElement('div');
    this.felt.className = 'tbl-felt';
    this.tableImg = document.createElement('img');
    this.tableImg.className = 'tbl-table-img';
    this.tableLayer.append(this.felt, this.tableImg);
    this.world.appendChild(this.tableLayer);

    this.guideRail = document.createElement('div');
    this.guideRail.className = 'dbg-guide rail';
    this.guideBase = document.createElement('div');
    this.guideBase.className = 'dbg-guide base';
    this.world.append(this.guideRail, this.guideBase);

    this.piles = document.createElement('div');
    this.piles.className = 'tbl-piles';
    this.piles.innerHTML = `
      <div class="pile pile-shoe" data-tip-title="슈" data-tip="매치마다 52장 덱을 새로 섞는다. 3장 미만이 남으면 버림 더미를 다시 섞는다."><div class="pile-stack"></div><div class="pile-label">SHOE <b class="shoe-n">52</b></div></div>
      <div class="pile pile-discard" data-tip-title="버림 더미" data-tip="배분 때 남은 카드가 버려진다."><div class="pile-label">DISCARD</div></div>
      <div class="pile-zone pile-zone-player">내 카드</div>
      <div class="pile-zone pile-zone-rose">ROSÉ</div>`;
    this.world.appendChild(this.piles);

    this.cardsLayer = document.createElement('div');
    this.cardsLayer.className = 'tbl-cards';
    this.world.appendChild(this.cardsLayer);

    // 플레이어의 두 손: hands.png를 반으로 나눠 왼손·오른손을 화면 아래 양 구석에 붙인다.
    // 원본의 잘린 소매 끝(바깥쪽·아래쪽)은 늘 무대 밖으로 나가게 둔다(css .tbl-hand). 카드 위, 버튼·트릭 손패 아래.
    this.hands = document.createElement('div');
    this.hands.className = 'tbl-hands';
    this.hands.innerHTML = '<div class="tbl-hand left"><img alt=""></div><div class="tbl-hand right"><img alt=""></div>';
    this.world.appendChild(this.hands);

    this.actionBar = document.createElement('div');
    this.actionBar.className = 'tbl-actions';
    this.actionBar.dataset.noswipe = '1';
    this.world.appendChild(this.actionBar);


    this.trickHand = new TrickHand(this.world, {
      onUse: (i) => this.onTrickTap(i),
      onDiscard: (i) => this.onDiscardTap(i),
    });

    // 화면 고정 HUD
    this.hud = document.createElement('div');
    this.hud.className = 'tbl-hud';
    el.appendChild(this.hud);
    this.gauges = new Gauges(this.hud);
    this.stats = new StatsPanel(this.hud);
    this.rules = new RulesBanner(this.hud, { onBuyout: (id) => this.onBuyout(id) });
    this.rules.canBuyNow = () => this.isPlayerInputPhase();
    this.prompt = document.createElement('div');
    this.prompt.className = 'tbl-prompt hidden';
    this.hud.appendChild(this.prompt);
    this.bubble = new Bubble(this.hud, 'rose-bubble');
    this.camUp = document.createElement('button');
    this.camUp.className = 'cam-arrow cam-up';
    this.camUp.innerHTML = '▲<span>로제</span>';
    this.camUp.dataset.tip = '고개 들기 (W / ↑ / 휠 / 스와이프)';
    this.camDown = document.createElement('button');
    this.camDown.className = 'cam-arrow cam-down';
    this.camDown.innerHTML = '<span>테이블</span>▼';
    this.camDown.dataset.tip = '테이블 보기 (S / ↓ / 휠 / 스와이프)';
    this.camUp.addEventListener('click', () => this.camera.set('up'));
    this.camDown.addEventListener('click', () => this.camera.set('down'));
    this.hud.append(this.camUp, this.camDown);
    this.menuBtn = document.createElement('button');
    this.menuBtn.className = 'btn tiny ghost tbl-menu';
    this.menuBtn.textContent = '☰ 메뉴';
    this.menuBtn.addEventListener('click', () => openMenu(this.G, this.el));
    this.hud.appendChild(this.menuBtn);
    this.info = document.createElement('div');
    this.info.className = 'tbl-info hidden';
    this.hud.appendChild(this.info);
    this.overlay = document.createElement('div');
    this.overlay.className = 'tbl-overlay';
    el.appendChild(this.overlay);
    // 로제가 대화창으로 말하면 반드시 보이게: 카메라를 올리거나(가능하면), 내려 둬야 하는 순간이면 얼굴 창을 띄운다
    this.dlg = new DialogueBox(el, {
      onLine: (name) => (name === '로제' ? this.roseOnStage('dlg') : this.hideInset('dlg')),
      onHide: () => this.roseOffStage(),
    });
    this.roseInset = document.createElement('div');
    this.roseInset.className = 'rose-inset hidden';
    this.roseInset.innerHTML = '<img alt="">';
    this.hud.appendChild(this.roseInset);
    this.insetFor = null;
    // 배분 버튼 상자: 월드(카메라 레이어) 밖, 화면 고정 층에 둔다. 튜토리얼 안내·대화창보다 위(css .card-pop)
    this.cardPop = document.createElement('div');
    this.cardPop.className = 'card-pop hidden';
    this.cardPop.dataset.noswipe = '1';
    el.appendChild(this.cardPop);
    this.cardPopSlot = null;
    this.camRestore = null;
    this.holdCamDown = false;
    this.rose.onFace = (face) => {
      if (this.insetFor) setImg(this.roseInset.firstChild, face);
    };

    this.camera = new Camera({
      world: this.world,
      bg: this.bg,
      hands: this.hands,
      onChange: (v) => {
        // 카메라가 올라가면 로제가 직접 보이므로 얼굴 창은 닫는다
        if (v === 'up') this.hideInset();
        // 화면 고정 층의 배분 상자는 카메라를 따라가지 않으니 시점이 바뀌면 닫는다
        if (this.cardPopSlot != null) this.closeCardPop();
        this.camUp.classList.toggle('hidden', v === 'up');
        this.hud.classList.toggle('view-down', v === 'down');
        this.camDown.classList.toggle('hidden', v === 'down');
      },
    });
  }

  layout() {
    const tl = LAYOUT.TABLE_LINE;
    const tableH = 1920 * (1024 / 1536);
    const realTable = !isPlaceholder('table');
    const ratio = realTable ? LAYOUT.TABLE_RAIL_RATIO : LAYOUT.TABLE_RAIL_RATIO_PLACEHOLDER;
    const imgTop = tl - tableH * ratio;
    this.tableImg.style.top = imgTop + 'px';
    this.tableImg.style.height = tableH + 'px';
    // 실제 그림은 레일 + 펠트 윗부분만 있으므로, 그림 아래 끝부터 같은 색 펠트를 이어 붙인다
    this.el.classList.toggle('real-table', realTable);
    this.felt.style.top = (realTable ? imgTop + tableH * 0.9 : tl) + 'px';
    if (realTable) this.felt.style.setProperty('--felt-real', LAYOUT.FELT_COLOR);
    this.rose.layout({ size: LAYOUT.ROSE_SIZE, bottom: tl + LAYOUT.ROSE_SINK, centerX: LAYOUT.ROSE_X });
    const sy = this.slotY;
    this.piles.querySelector('.pile-shoe').style.top = sy - CARD_H / 2 + 'px';
    this.piles.querySelector('.pile-discard').style.top = DISCARD.y - CARD_H / 2 + 'px';
    this.actionBar.style.top = sy + CARD_H / 2 + 40 + 'px';
    this.guideRail.style.top = tl + 'px';
    this.guideRail.dataset.label = `TABLE_LINE ${tl}`;
    this.guideBase.style.top = tl + LAYOUT.ROSE_SINK + 'px';
    this.guideBase.dataset.label = `캐릭터 아래 끝 ${tl + LAYOUT.ROSE_SINK} (SINK ${LAYOUT.ROSE_SINK})`;
  }

  // ───────── 씬 수명주기 ─────────
  enter(params = {}) {
    this.aborted = false;
    this.bg.src = assetUrl('bg_room');
    this.tableImg.src = assetUrl('table');
    for (const im of this.hands.querySelectorAll('img')) im.src = assetUrl('hands');
    this.layout();
    this.aiRng = createRng();
    this.offs = [
      on('key', (k) => this.onKey(k)),
      on('wheel', ({ dir }) => this.camera.set(dir === 'down' ? 'down' : 'up')),
      on('swipe', ({ dir }) => this.camera.set(dir === 'up' ? 'down' : 'up')),
    ];
    this.G.debugTable = this;
    this.musicTense = null;
    Audio.preloadBgm('table', 'tension', 'lounge');
    Audio.warmBgm('tension');
    if (this.G.run?.night === 4) Audio.preloadBgm('ending');
    this.startMatch(params);
  }
  exit() {
    this.aborted = true;
    this.offs?.forEach((f) => f());
    this.resolveAction?.({ type: 'abort' });
    FX.setEdgePulse(0);
    Audio.heartbeat(false);
    Audio.duckBgm(false);
    tweens.timeScale = 1;
    this.G.debugTable = null;
    this.tutorial?.destroy();
    this.tutorial = null;
  }
  update(dt) {
    this.rose.update(dt);
  }

  guard() {
    if (this.aborted) throw ABORT;
    if (this.forced) throw FORCED;
  }
  async w(ms) {
    await wait(ms);
    this.guard();
  }

  onKey({ key }) {
    if (this.G.currentName !== 'table') return false;
    if (key === 'w' || key === 'W' || key === 'ArrowUp') {
      this.camera.set('up');
      return true;
    }
    if (key === 's' || key === 'S' || key === 'ArrowDown') {
      this.camera.set('down');
      return true;
    }
    return false;
  }

  // ───────── 매치 준비 ─────────
  startMatch(params = {}) {
    const G = this.G;
    const run = G.run;
    const opts = P.matchOptions(run, G.meta);
    this.matchOpts = opts;
    this.match = new Match({
      night: run.night,
      run,
      rng: createRng(),
      playerLine: opts.playerLine,
      roseLine: opts.roseLine,
      firstActive: opts.firstActive,
      permanentRules: opts.permanentRules,
      scriptedSets: opts.scriptedSets,
    });
    this.tutorialMode = !!opts.tutorial || !!params.tutorial;
    this.views = [null, null, null];
    this.pileCards = { player: [], rose: [] };
    this.cardsLayer.innerHTML = '';
    this.discardCount = 0;
    this.selection = { take: null, feed: null };
    this.hideInfo();
    this.closeCardPop();
    this.setPrompt('');
    this.actionBar.innerHTML = '';
    this.rose.setFace('rose_idle', true);
    this.refreshAll(false);
    this.updateMusic();
    this.camera.set('up', true);
    this.flow().catch((e) => {
      if (e !== ABORT) console.error(e);
    });
  }

  refreshAll(animateChips = true) {
    const m = this.match;
    const run = this.G.run;
    const lines = m.lines();
    this.gauges.player.set(m.totals.player, lines.player);
    this.gauges.rose.set(m.totals.rose, lines.rose);
    this.refreshStats(animateChips);
    this.rules.set(m);
    this.trickHand.render(run, m);
    this.updateShoeCount();
  }
  refreshStats(animate = true) {
    const run = this.G.run;
    const c = P.nightConfig(run.night);
    this.stats.set({ night: run.night, wins: run.wins, winsNeeded: c.winsNeeded, needOverkill: c.needOverkill, overkills: run.overkills, chips: run.chips, markers: run.markers, debt: run.debt });
    if (!animate) this.stats.setChips(run.chips, false);
  }
  refreshLines() {
    const lines = this.match.lines();
    this.gauges.player.setLine(lines.player);
    this.gauges.rose.setLine(lines.rose);
    for (const v of this.views) if (v && v.card) v.setValue(this.match.value(v.card));
    this.updateDanger();
  }
  updateShoeCount() {
    const n = this.match.shoe.draw.length;
    this.piles.querySelector('.shoe-n').textContent = n;
    const stack = this.piles.querySelector('.pile-stack');
    const layers = Math.max(1, Math.min(8, Math.ceil(n / 7)));
    if (stack.childElementCount !== layers) {
      stack.innerHTML = '';
      for (let i = 0; i < layers; i++) {
        const d = document.createElement('img');
        d.src = assetUrl('card_back');
        d.style.transform = `translate(${-i * 1.5}px, ${-i * 3}px)`;
        stack.appendChild(d);
      }
    }
  }
  updateDanger() {
    const m = this.match;
    const slack = m.lines().player - m.totals.player;
    const danger = slack >= 0 && slack <= 4 && !m.over;
    FX.setEdgePulse(danger ? (slack <= 2 ? 110 : 84) : 0, slack <= 2 ? 0.9 : 0.6);
    Audio.heartbeat(danger, slack <= 2 ? 110 : 84);
    this.updateMusic();
  }

  /**
   * 테이블 음악: 평소 bgm_table, 하이라이트면 bgm_tension.
   * 하이라이트 = 4밤 마지막 매치 전체 / 내 합계 ≥ 내 라인 −4 / 로제 합계 ≥ 로제 라인 −2.
   * 들어갈 때 1초, 풀리면 1.5초 크로스페이드. 매치가 끝난 뒤(결과 연출)에는 바꾸지 않는다.
   */
  updateMusic() {
    const m = this.match;
    if (!m) return;
    if (m.over && this.musicTense != null) return;
    const lines = m.lines();
    const pSlack = lines.player - m.totals.player;
    const rSlack = lines.rose - m.totals.rose;
    const tense = P.isFinalMatch(this.G.run) || (pSlack >= 0 && pSlack <= 4) || (rSlack >= 0 && rSlack <= 2);
    if (tense === this.musicTense) return;
    const first = this.musicTense == null;
    this.musicTense = tense;
    if (tense) Audio.playBgm('tension', { fade: first ? 0.8 : 1 });
    else Audio.playBgm('table', { fade: first ? 0.8 : 1.5 });
  }

  /** 대사(말풍선). 대사와 표정은 카드와 무관한 셔플 백에서 뽑는다 */
  say(key, fallbackFace, ms) {
    const line = this.G.lines.pick(key);
    if (!line) return null;
    // 로제 턴의 고민 표정은 결정 표정이 올 때까지 유지
    const face = line.face || fallbackFace || 'rose_idle';
    // 결정 대사(표정이 무엇이든)와 매치 결과는 고민 잠금을 푼다. 결과 표정은 유지 시간도 기다리지 않는다
    if (key === 'rose_decide' || RESULT_KEYS.has(key)) this.rose.lock = null;
    const opts = key === 'rose_turn_think' && face === 'rose_think' ? { lock: 'rose_decide' } : RESULT_KEYS.has(key) ? { force: true } : {};
    this.rose.setFace(face, false, opts);
    const dur = this.bubble.say(line.text, ms);
    // 카드 쪽을 보고 있을 때(내 턴)는 카메라를 뺏지 않고 말풍선 옆에 얼굴 창을 띄운다
    if (this.camera.view === 'down') {
      this.showInset('bubble');
      const id = (this.insetToken = {});
      tweens.wait(dur || 2500, { realTime: true }).then(() => {
        if (this.insetToken === id) this.hideInset('bubble');
      });
    }
    return line;
  }

  /** 대화창으로 로제가 말할 때 */
  roseOnStage() {
    if (this.camera.view === 'up') {
      this.hideInset('dlg');
      return;
    }
    if (this.holdCamDown) {
      // 튜토리얼이 카드·손패를 가리키는 중: 카메라는 그대로, 얼굴 창
      this.showInset('dlg');
      return;
    }
    if (this.camRestore == null) this.camRestore = 'down';
    this.hideInset('dlg');
    this.camera.set('up');
  }
  /** 대화창이 닫힐 때: 대사 때문에 올렸던 카메라를 되돌린다 */
  roseOffStage() {
    this.hideInset('dlg');
    const v = this.camRestore;
    this.camRestore = null;
    if (v && !this.aborted && this.camera.view === 'up') this.camera.set(v);
  }
  showInset(kind) {
    this.insetFor = kind;
    setImg(this.roseInset.firstChild, this.rose.face || 'rose_idle');
    this.roseInset.classList.toggle('at-dlg', kind === 'dlg');
    this.roseInset.classList.remove('hidden');
  }
  hideInset(kind) {
    if (kind && this.insetFor !== kind) return;
    this.insetFor = null;
    this.roseInset.classList.add('hidden');
  }

  setPrompt(text) {
    this.prompt.textContent = text || '';
    this.prompt.classList.toggle('hidden', !text);
    if (this.cardPopSlot != null) this.avoidPrompt();
  }

  isPlayerInputPhase() {
    return !!this.awaitingInput && this.match.active === 'player' && !this.match.over;
  }

  // ───────── 플레이어 입력 대기 ─────────
  nextAction() {
    this.awaitingInput = true;
    return new Promise((resolve) => {
      this.resolveAction = (a) => {
        this.awaitingInput = false;
        this.resolveAction = null;
        resolve(a);
      };
    }).then((a) => {
      if (a.type === 'abort') throw ABORT;
      if (a.type === 'force') throw FORCED;
      return a;
    });
  }
  act(a) {
    if (this.resolveAction) this.resolveAction(a);
  }

  // ───────── 흐름 ─────────
  async flow() {
    const m = this.match;
    this.guard();
    if (this.tutorialMode) {
      this.tutorial = new Tutorial(this);
    }
    try {
      await this.intro();
      let guard = 0;
      while (!m.over && guard++ < 300) {
        const ev = m.beginTurn();
        this.refreshLines();
        this.rules.set(m);
        if (m.active === 'player') await this.playerTurn(ev);
        else await this.roseTurn(ev);
        this.guard();
        if (m.over) break;
        await this.afterTurn();
      }
    } catch (e) {
      if (e !== FORCED) throw e;
      this.forced = false;
      tweens.timeScale = 1;
      this.dlg.hide();
      this.closeCardPop();
      document.querySelectorAll('.trick-zoom').forEach((x) => x.remove());
      this.tutorial?.destroy();
      this.tutorial = null;
    }
    // 강제 결과가 guard를 거치지 않고 루프를 빠져나온 경우에도 플래그를 정리한다
    this.dlg.skipping = false;
    if (this.forced) {
      this.forced = false;
      tweens.timeScale = 1;
      this.dlg.hide();
      this.tutorial?.destroy();
      this.tutorial = null;
    }
    await this.outro();
  }

  async intro() {
    const G = this.G;
    const run = G.run;
    const m = this.match;
    const c = P.nightConfig(run.night);
    await this.w(350);
    // 타이틀 카드
    const final = P.isFinalMatch(run);
    await this.titleCard(`${run.night}번째 밤`, final ? 'FINAL MATCH — 라스트 콜' : `MATCH ${run.stats.matches + 1} · ${run.wins}/${c.winsNeeded}승`);
    // 단서 반응
    while (run.pendingClueReactions.length) {
      const clue = run.pendingClueReactions.shift();
      const line = G.lines.pick('clue_reaction_' + clue);
      if (line) {
        this.rose.setFace(line.face || 'rose_clue');
        await this.dlg.say('로제', line.text);
        this.guard();
      }
    }
    this.dlg.hide();
    // 반지 선택지 (단서 7개 + 마지막 매치)
    if (final && P.canFindClue(run, 'clue_ring')) {
      await this.ringChoice();
    }
    if (this.tutorial) {
      await this.tut('intro');
    } else if (P.takeSpecialMatchLine(run)) {
      // 숨겨진 사무실 특별 이벤트 다음 매치: 한 번만 다른 첫 대사
      G.saveRun(run.savePoint);
      for (const l of G.data.story.special_office_match || []) {
        if (l.f) this.rose.setFace(l.f);
        await this.dlg.say(l.s || '로제', l.t);
        this.guard();
      }
      this.dlg.hide();
    } else {
      this.say('match_start', 'rose_greet');
      await this.w(900);
    }
    if (final) {
      this.say('final_match', 'rose_decide');
      await this.w(700);
    }
  }

  async ringChoice() {
    const G = this.G;
    const run = this.G.run;
    this.rose.setFace('rose_idle');
    const story = G.data.story.ring_choice || [];
    const pre = story.filter((x) => !x.choice);
    for (const l of pre.slice(0, 2)) {
      if (l.f) this.rose.setFace(l.f);
      await this.dlg.say(l.s || '', l.t);
      this.guard();
    }
    const idx = await this.dlg.choose([{ t: '그 반지, 보여줄래?' }, { t: '…아니야. 시작하자.' }]);
    this.guard();
    if (idx === 0) {
      const lines = G.data.story.ring_show || [];
      for (const l of lines) {
        if (l.f) this.rose.setFace(l.f);
        await this.dlg.say(l.s || '', l.t);
        this.guard();
      }
      this.dlg.hide();
      P.findClue(run, G.meta, 'clue_ring');
      run.pendingClueReactions = run.pendingClueReactions.filter((c) => c !== 'clue_ring');
      G.saveMeta();
      const info = G.data.clues.clue_ring || {};
      await showClueItem(this.overlay, 'clue_ring', info);
      const mono = G.data.story.clue_found_clue_ring || [];
      for (const l of mono) {
        await this.dlg.say(l.s || '나', l.t);
        this.guard();
      }
    } else {
      const l = (G.data.story.ring_decline || [])[0];
      if (l) {
        this.rose.setFace(l.f || 'rose_tease');
        await this.dlg.say('로제', l.t);
      }
    }
    this.dlg.hide();
  }

  async titleCard(title, sub) {
    const el = document.createElement('div');
    el.className = 'title-card';
    el.innerHTML = `<div class="tc-title"></div><div class="tc-sub"></div>`;
    el.querySelector('.tc-title').textContent = title;
    el.querySelector('.tc-sub').textContent = sub;
    this.overlay.appendChild(el);
    Audio.sfx('whoosh');
    await tweens.to({ duration: 380, ease: Ease.easeOutCubic, update: (e) => { el.style.opacity = String(e); el.style.transform = `translateX(${(1 - e) * -120}px)`; } });
    await this.w(900);
    await tweens.to({ duration: 300, update: (e) => (el.style.opacity = String(1 - e)) });
    el.remove();
  }

  // ───────── 플레이어 턴 ─────────
  async playerTurn(dealEv) {
    const m = this.match;
    this.camera.set('down');
    this.rose.setFace(this.aiRng.chance(0.5) ? 'rose_idle' : 'rose_tease');
    await this.animDeal(dealEv[0]);
    await this.tut('deal');
    // 교체 단계
    while (true) {
      this.showSwapBar();
      this.trickHand.render(this.G.run, m);
      const a = await this.nextAction();
      this.actionBar.innerHTML = '';
      if (a.type === 'swap') {
        if (!m.canSwap()) continue;
        const ev = m.swap();
        this.refreshStats();
        if (this.aiRng.chance(0.7)) this.say('player_change_set', 'rose_tease');
        await this.animSwapSet(ev[0]);
      } else if (a.type === 'confirm') break;
      else if (a.type === 'buyout') await this.doBuyout(a.id);
    }
    const sev = m.confirm();
    await this.animShuffle(sev[0]);
    await this.tut('shuffle');
    // 트릭 + 배분 단계
    this.selection = { take: null, feed: null };
    this.trickHand.render(this.G.run, m);
    while (true) {
      this.showAssignBar();
      this.trickHand.render(this.G.run, m);
      const a = await this.nextAction();
      this.closeCardPop();
      if (a.type === 'trick') {
        await this.useTrickFlow(a.index, a.target);
        const fx = this.match.fx;
        if (fx.tear != null || fx.used[fx.used.length - 1] === 'reshuffle') this.selection = { take: null, feed: null };
        this.syncMarks();
      } else if (a.type === 'buyout') {
        await this.doBuyout(a.id);
      } else if (a.type === 'assign') {
        const { take, feed } = this.selection;
        if (!m.canAssign(take, feed)) continue;
        this.actionBar.innerHTML = '';
        this.setPrompt('');
        const ev = m.assign(take, feed);
        await this.animResolve(ev);
        break;
      }
    }
    this.hideInfo();
    await this.handleOverflow();
  }

  showSwapBar() {
    const m = this.match;
    const cost = m.swapCost();
    const can = m.canSwap();
    const blind = m.blindThisTurn;
    this.actionBar.innerHTML = '';
    const swapBtn = document.createElement('button');
    swapBtn.className = 'btn dark';
    swapBtn.dataset.tipTitle = '세트 교체';
    swapBtn.dataset.tip = '이 세트를 버리고 새로 3장을 받는다. 매 턴 첫 교체는 무료, 이후 20 → 40 → 80칩.';
    swapBtn.innerHTML = blind ? '교체 불가(블라인드)' : `↻ 교체 <small>${cost === 0 ? '무료' : cost + '칩'}</small>`;
    swapBtn.disabled = !can;
    swapBtn.addEventListener('click', () => this.act({ type: 'swap' }));
    const go = document.createElement('button');
    go.className = 'btn red';
    go.innerHTML = '이걸로 간다 ▶';
    go.dataset.tip = '세트를 확정하면 카드가 뒤집히고 셔플된다. 눈으로 따라가라.';
    go.addEventListener('click', () => this.act({ type: 'confirm' }));
    this.actionBar.append(swapBtn, go);
    this.setPrompt(blind ? '블라인드 딜 — 세트를 보지 못한 채 셔플된다' : '세트를 받을까, 바꿀까?');
  }

  showAssignBar() {
    const m = this.match;
    const { take, feed } = this.selection;
    const tear = m.fx.tear != null;
    this.actionBar.innerHTML = '';
    const ok = document.createElement('button');
    ok.className = 'btn red';
    ok.textContent = '확정';
    ok.disabled = !m.canAssign(take, feed);
    ok.addEventListener('click', () => this.act({ type: 'assign' }));
    const hint = document.createElement('div');
    hint.className = 'assign-hint';
    hint.innerHTML = tear
      ? `<span class="hk feed">먹이기</span> 1장을 고르면 남은 1장은 버린다`
      : `<span class="hk take">내가 받기</span> 1장 · <span class="hk feed">먹이기</span> 1장 · 남은 1장은 버림`;
    this.actionBar.append(hint, ok);
    if (m.pendingDiscard) this.setPrompt('넘친 트릭을 먼저 버려라');
    else this.setPrompt(tear ? '찢고 남은 카드 중 로제에게 먹일 1장을 고른다' : '카드를 탭해서 배분을 정한다. 트릭은 아래 손패에서.');
  }

  // 카드 탭 → 팝업(내가 받기 / 먹이기)
  onCardTap(slot) {
    const m = this.match;
    if (this.targeting) {
      this.targeting(slot);
      return;
    }
    if (!this.awaitingInput || m.active !== 'player' || m.phase !== 'trick' || !m.slots[slot]) return;
    if (!this.hoverCooldown || performance.now() > this.hoverCooldown) {
      if (this.aiRng.chance(0.45)) {
        this.say('player_turn_hover', 'rose_tease');
        this.hoverCooldown = performance.now() + 5000;
      }
    }
    this.openCardPop(slot);
  }

  openCardPop(slot) {
    const m = this.match;
    const tear = m.fx.tear != null;
    const sel = this.selection;
    const v = this.views[slot];
    if (!v) return;
    this.cardPop.innerHTML = '';
    const mk = (label, cls, fn) => {
      const b = document.createElement('button');
      b.className = 'btn small ' + cls;
      b.textContent = label;
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        fn();
        this.closeCardPop();
        this.syncMarks();
        this.showAssignBar();
      });
      this.cardPop.appendChild(b);
    };
    if (sel.take === slot || sel.feed === slot) {
      mk('취소', '', () => {
        if (sel.take === slot) sel.take = null;
        if (sel.feed === slot) sel.feed = null;
      });
    }
    if (!tear && sel.take !== slot) mk('내가 받기', 'take', () => {
      if (sel.feed === slot) sel.feed = null;
      sel.take = slot;
    });
    if (sel.feed !== slot) mk('로제에게 주기', 'red feed', () => {
      if (sel.take === slot) sel.take = null;
      sel.feed = slot;
    });
    this.cardPopSlot = slot;
    this.cardPop.classList.remove('hidden');
    this.placeCardPop(slot);
    for (const vv of this.views) vv?.el.classList.toggle('focused', vv === v);
    v.moveTo({ lift: 26 }, 160);
    Audio.sfx('lift');
    this.avoidPrompt();
  }
  // 고른 카드 바로 아래(로제 반대쪽)에 띄운다. 무대 좌표 = 월드 좌표 − 카메라(목표 시점 기준)
  placeCardPop(slot) {
    const camY = this.camera.view === 'down' ? LAYOUT.CAM_DOWN : 0;
    const pop = this.cardPop;
    const w = pop.offsetWidth;
    const h = pop.offsetHeight;
    const x = Math.max(20 + w / 2, Math.min(1900 - w / 2, SLOT_X[slot]));
    let y = this.slotY + CARD_H / 2 - camY + 18;
    if (y + h > 1060) y = 1060 - h;
    pop.style.left = x + 'px';
    pop.style.top = y + 'px';
  }
  // 안내 문구가 배분 상자나 고른 카드와 겹치면 빈 자리로 옮긴다(위쪽 가운데 → 아래쪽 가운데 순)
  avoidPrompt() {
    const p = this.prompt;
    p.classList.remove('alt-top', 'alt-bottom');
    if (p.classList.contains('hidden') || this.cardPopSlot == null) return;
    const toRect = (el) => {
      const r = el.getBoundingClientRect();
      const a = toLogical(r.left, r.top);
      const b = toLogical(r.right, r.bottom);
      return { l: a.x, t: a.y, r: b.x, b: b.y };
    };
    const camY = this.camera.view === 'down' ? LAYOUT.CAM_DOWN : 0;
    const card = { l: SLOT_X[this.cardPopSlot] - CARD_W / 2, r: SLOT_X[this.cardPopSlot] + CARD_W / 2, t: this.slotY - CARD_H / 2 - 30 - camY, b: this.slotY + CARD_H / 2 - camY };
    const busy = [toRect(this.cardPop), card];
    const hit = (r) => busy.some((o) => r.l < o.r && r.r > o.l && r.t < o.b && r.b > o.t);
    if (!hit(toRect(p))) return;
    for (const cls of ['alt-top', 'alt-bottom']) {
      p.classList.add(cls);
      if (!hit(toRect(p))) return;
      p.classList.remove(cls);
    }
    p.classList.add('alt-top');
  }
  closeCardPop() {
    this.cardPopSlot = null;
    this.prompt.classList.remove('alt-top', 'alt-bottom');
    this.cardPop.classList.add('hidden');
    for (const vv of this.views) {
      if (!vv) continue;
      vv.el.classList.remove('focused');
    }
    this.syncMarks();
  }
  syncMarks() {
    const sel = this.selection;
    this.views.forEach((v, i) => {
      if (!v) return;
      const mark = sel.take === i ? 'take' : sel.feed === i ? 'feed' : null;
      v.setMark(mark);
      v.setTag(mark === 'take' ? '내가 받기' : mark === 'feed' ? '먹이기' : '', mark || '');
      const lift = mark ? 18 : 0;
      if (Math.abs(v.s.lift - lift) > 0.5) v.moveTo({ lift }, 160);
    });
  }

  // ───────── 로제 턴 ─────────
  async roseTurn(dealEv) {
    const m = this.match;
    this.camera.set('up');
    this.setPrompt('로제의 턴');
    this.trickHand.render(this.G.run, m);
    await this.animDeal(dealEv[0]);
    await this.w(350);
    if (roseWantsSwap(m, this.aiRng)) {
      const ev = m.swap();
      await this.w(300);
      await this.animSwapSet(ev[0]);
    }
    await this.w(250);
    const sev = m.confirm();
    await this.animShuffle(sev[0]);
    // 고민: 대사와 시간은 카드와 무관하게 랜덤
    this.say('rose_turn_think', 'rose_think');
    await this.w(this.G.lines.thinkTime());
    const { take, feed } = roseChooseAssignment(m, this.aiRng);
    this.say('rose_decide', 'rose_decide');
    await this.w(650);
    this.setPrompt('');
    const ev = m.assign(take, feed);
    await this.animResolve(ev);
  }

  // ───────── 턴 종료 ─────────
  async afterTurn() {
    const m = this.match;
    const ev = m.endTurn();
    for (const e of ev) {
      if (e.type === 'houseRule') await this.animHouseRule(e);
      if (e.type === 'dealerFirst') {
        this.setPrompt('딜러 우선 — 이번 턴도 로제');
        await this.w(700);
      }
    }
    this.rules.set(m);
    this.refreshLines();
    await this.tut('turnEnd');
  }

  // ───────── 애니메이션: 딜 / 교체 / 셔플 ─────────
  slotPos(i) {
    return { x: SLOT_X[i], y: this.slotY };
  }
  async animDeal(ev) {
    const m = this.match;
    this.clearSetViews();
    const cards = ev.cards;
    const views = cards.map((card) => new CardView(this.cardsLayer, card, { x: SHOE.x, y: SHOE.y, faceUp: false, value: m.value(card) }));
    this.views = views;
    views.forEach((v, i) => {
      v.el.addEventListener('click', () => this.onCardTap(this.views.indexOf(v)));
      v.el.dataset.noswipe = '1';
      v.el.dataset.slot = i;
    });
    this.updateShoeCount();
    const fly = views.map((v, i) =>
      (async () => {
        await this.w(i * 110);
        Audio.sfx('slide');
        const p = this.slotPos(i);
        await v.moveTo({ x: p.x, y: p.y, rot: (this.aiRng.next() - 0.5) * 6, scale: 1 }, 380, Ease.easeOutCubic, { arc: -60 });
        if (ev.faceUp) {
          Audio.sfx('flip');
          await v.flip(true, 300);
        }
        await v.moveTo({ rot: 0 }, 160, Ease.easeOutBack);
      })()
    );
    await Promise.all(fly);
    this.guard();
  }
  clearSetViews() {
    for (const v of this.views) v?.destroy();
    this.views = [null, null, null];
  }
  async animSwapSet(ev) {
    // 기존 3장 → 버림 더미, 새 3장 딜
    const old = this.views.filter(Boolean);
    Audio.sfx('slide');
    await Promise.all(old.map((v, i) => v.moveTo({ x: DISCARD.x, y: DISCARD.y, rot: 10 - i * 7, scale: 0.9 }, 340, Ease.easeInCubic, { delay: i * 60 })));
    old.forEach((v) => v.destroy());
    this.views = [null, null, null];
    this.refreshStats();
    await this.animDeal({ cards: ev.cards, faceUp: true });
  }
  async animShuffle(ev) {
    // 뒤집기
    const vs = this.views;
    await Promise.all(vs.map((v, i) => (v ? (async () => { await this.w(i * 70); if (v.faceUp) { Audio.sfx('flip'); await v.flip(false, 260); } })() : null)));
    await this.w(220);
    await this.playSwaps(ev.swaps, ev.ms);
    this.guard();
  }
  /** 몬테 셔플: 실제 위치 교환을 그대로 보여준다(호를 그리며 교차) */
  async playSwaps(swaps, ms, opts = {}) {
    for (const [a, b] of swaps) {
      const va = this.views[a];
      const vb = this.views[b];
      const pa = this.slotPos(a);
      const pb = this.slotPos(b);
      const arc = Math.abs(a - b) === 2 ? 120 : 80;
      if (va) va.el.style.zIndex = '20';
      if (vb) vb.el.style.zIndex = '10';
      const pr = [];
      if (va) pr.push(va.moveTo({ x: pb.x, y: pb.y }, ms, Ease.easeInOutCubic, { arc: -arc }));
      if (vb) pr.push(vb.moveTo({ x: pa.x, y: pa.y }, ms, Ease.easeInOutCubic, { arc: arc * 0.6 }));
      await Promise.all(pr);
      Audio.sfx('swap');
      this.views[a] = vb;
      this.views[b] = va;
      if (va) va.el.style.zIndex = '';
      if (vb) vb.el.style.zIndex = '';
      this.guard();
    }
    this.views.forEach((v, i) => v && (v.el.dataset.slot = i));
  }

  // ───────── 애니메이션: 배분 · 공개 · 판정 ─────────
  async animResolve(events) {
    const G = this.G;
    const m = this.match;
    const assign = events.find((e) => e.type === 'assign');
    const result = events.find((e) => e.type === 'result');
    const receives = events.filter((e) => e.type === 'receive');
    this.closeCardPop();
    this.views.forEach((v) => v && (v.setMark(null), v.setTag('')));
    const act = assign.active;
    // 1) 태그를 달고 제자리에서 공개
    const tagFor = (slot) => {
      if (slot === assign.take) return act === 'player' ? ['내가 받기', 'take'] : ['로제', 'feed'];
      if (slot === assign.feed) return act === 'player' ? ['먹이기 → 로제', 'feed'] : ['로제가 준 카드', 'take'];
      return ['버림', 'discard'];
    };
    this.camera.set(act === 'player' ? 'down' : 'up');
    const order = [assign.discard[0], assign.take, assign.feed].filter((x) => x != null);
    const decisiveSlot = result ? (result.outcome === 'lose' ? receives.find((r) => r.who === 'player')?.slot : receives.find((r) => r.who === 'rose')?.slot ?? assign.feed) : null;
    for (const slot of order) {
      const v = this.views[slot];
      if (!v) continue;
      const [t, cls] = tagFor(slot);
      v.setTag(t, cls);
      v.setValue(m.value(v.card));
      if (slot === decisiveSlot && !G.settings.reduceMotion) {
        // 결정적인 마지막 공개: 0.3배속 슬로모션 600ms
        tweens.timeScale = 0.3;
        Audio.sfx('slowmo');
        const p = v.flip(true, 180);
        await wait(600, { realTime: true });
        tweens.timeScale = 1;
        await p;
      } else {
        Audio.sfx('flip');
        await v.flip(true, 260);
      }
      await this.w(120);
    }
    // 손바꿈 결과
    const hs = events.find((e) => e.type === 'handswap');
    if (hs) {
      await FX.cutIn(hs.success ? '손바꿈 성공!' : '손바꿈 실패…', { hold: 450, className: hs.success ? 'gold' : '' });
      this.guard();
    }
    await this.w(380);
    // 2) 날아가기 + 카운트업
    const discardViews = assign.discard.map((s) => this.views[s]).filter(Boolean);
    for (const v of discardViews) {
      Audio.sfx('slide');
      v.setTag('');
      v.moveTo({ x: DISCARD.x, y: DISCARD.y, rot: 14, scale: 0.85 }, 360, Ease.easeInCubic).then(() => v.destroy());
    }
    for (const r of receives) {
      const v = this.views[r.slot];
      if (!v) continue;
      this.views[r.slot] = null;
      v.setTag('');
      v.setMark(null);
      // 조커는 받는 순간 값이 정해진다
      if (r.card.rank === 'JOKER') v.setCard(r.card, r.value);
      await this.flyToPile(v, r.who);
      if (r.mult > 1) {
        this.floatText(r.who, `×${r.mult}`, 'mult');
        FX.emit({ x: 1760, y: 300, type: 'bubble', count: 24, speed: 260, gravity: -200, life: 1300, size: 10 });
      }
      await this.gauges.get(r.who).countTo(r.to);
      this.guard();
      this.floatText(r.who, (r.value >= 0 ? '+' : '−') + Math.abs(r.value), r.value >= 7 ? 'big' : '');
      // 반응 대사(공개 이후의 공개 정보에만 반응)
      if (act === 'rose' && r.who === 'player' && !r.fromTake && !result) this.say('rose_gift', 'rose_gift');
      if (act === 'player' && r.who === 'rose' && r.value >= 7 && !result) this.say('player_good_move', 'rose_impressed');
    }
    this.views.forEach((v) => v?.destroy());
    this.views = [null, null, null];
    // 3) 트릭 획득
    for (const e of events.filter((x) => x.type === 'gainTrick')) await this.animGainTrick(e);
    // 4) 인슈어런스
    const ins = events.find((e) => e.type === 'insurance');
    if (ins) {
      Audio.sfx('shield');
      FX.flash('rgba(240,207,106,.55)', 380);
      await FX.cutIn('인슈어런스!', { hold: 400, className: 'gold', sub: `버스트 대신 ${ins.to}` });
      await this.gauges.player.countTo(ins.to, 420);
    }
    // 5) 버스트 / 블랙잭
    const st = events.find((e) => e.type === 'status');
    for (const who of ['player', 'rose']) {
      if (st[who] === 'bust') await this.animBust(who);
    }
    for (const e of events.filter((x) => x.type === 'blackjack')) await this.animBlackjack(e);
    for (const e of events.filter((x) => x.type === 'exact')) {
      this.floatText(e.who, 'LAST CALL — 생존', 'gold');
      await this.w(600);
    }
    this.refreshStats();
    this.refreshLines();
    this.trickHand.render(G.run, m);
    if (!result) {
      const slack = m.lines().player - m.totals.player;
      if (slack >= 0 && slack <= 3 && this.aiRng.chance(0.75)) this.say('player_near_bust', 'rose_warning');
    }
    this.updateDanger();
    await this.w(300);
  }

  async flyToPile(v, who) {
    const pile = this.pileCards[who];
    const n = pile.length;
    const target = who === 'player'
      ? { x: PLAYER_PILE.x + (n % 8) * 40, y: PLAYER_PILE.y + Math.floor(n / 8) * 30, rot: -6 + (n % 3) * 4, scale: 0.55 }
      : { x: ROSE_PILE.x + (n % 8) * 30, y: ROSE_PILE.y + Math.floor(n / 8) * 24, rot: 4 - (n % 3) * 4, scale: 0.45 };
    Audio.sfx('slide');
    v.el.style.zIndex = '30';
    await v.moveTo({ ...target, lift: 0 }, 420, Ease.easeOutCubic, { arc: who === 'player' ? -80 : -140 });
    v.el.style.zIndex = '';
    Audio.sfx('place');
    // 쌓인 카드는 정적 요소로 바꿔 가볍게
    const mini = document.createElement('div');
    mini.className = 'pile-card ' + who;
    mini.innerHTML = cardFrontHTML(v.card, v.value);
    mini.style.transform = `translate(${target.x - CARD_W / 2}px, ${target.y - CARD_H / 2}px) rotate(${target.rot}deg) scale(${target.scale})`;
    this.cardsLayer.appendChild(mini);
    pile.push(mini);
    v.destroy();
  }

  floatText(who, text, cls = '') {
    const el = document.createElement('div');
    el.className = 'float-text ' + cls;
    el.textContent = text;
    const x = who === 'player' ? 1820 : 1700;
    el.style.left = x + 'px';
    el.style.top = '520px';
    this.hud.appendChild(el);
    tweens.to({ duration: 1100, ease: Ease.easeOutCubic, update: (e) => { el.style.transform = `translate(-50%, ${-e * 90}px) scale(${1 + (1 - e) * 0.3})`; el.style.opacity = String(e < 0.7 ? 1 : (1 - e) / 0.3); } }).then(() => el.remove());
  }

  async animBust(who) {
    Audio.sfx('bust');
    FX.shake(26, 520);
    FX.vignette('rgba(195,23,63,.85)', 900);
    FX.flash('rgba(195,23,63,.45)', 380);
    // 그 사람 앞의 카드가 튕겨 흩어진다
    const pile = this.pileCards[who];
    pile.forEach((el, i) => {
      const dx = (Math.random() - 0.5) * 900;
      const dy = -300 - Math.random() * 400;
      const r = (Math.random() - 0.5) * 720;
      const base = el.style.transform;
      tweens.to({ duration: 900, ease: Ease.easeOutCubic, delay: i * 30, update: (e) => { el.style.transform = `${base} translate(${dx * e}px, ${dy * e + 900 * e * e}px) rotate(${r * e}deg)`; el.style.opacity = String(1 - e); } });
    });
    const g = this.gauges.get(who);
    g.el.classList.add('busted');
    await FX.cutIn('BUST', { hold: 500, slam: true, sub: who === 'player' ? '라인 초과' : '로제 라인 초과' });
    g.el.classList.remove('busted');
    this.guard();
  }

  async animBlackjack(e) {
    const G = this.G;
    Audio.duckBgmFor(2400);
    Audio.sfx('blackjack');
    FX.flash('rgba(240,207,106,.85)', 520);
    const x = e.who === 'player' ? 1820 : 1700;
    FX.emit({ x, y: 600, type: 'chip', count: 40, speed: 900, angle: -Math.PI / 2, spread: 1.0, gravity: 1500, life: 1600, size: 16 });
    FX.emit({ x, y: 500, type: 'sparkle', count: 30, speed: 600, gravity: 300, life: 1200, size: 14 });
    const cut = FX.cutIn('BLACKJACK', { hold: 500, className: 'gold', sub: e.who === 'player' ? `합계 리셋 · 칩 +${e.chips}` : '로제 합계 리셋' });
    // 합계 0으로 "되감기"
    const g = this.gauges.get(e.who);
    const from = e.from;
    await tweens.to({ duration: 900, ease: Ease.easeInOutCubic, update: (k) => g.render(lerp(from, 0, k)) });
    g.set(0);
    g.punch(1.6);
    await cut;
    // 쌓인 카드 정리
    for (const el of this.pileCards[e.who]) el.classList.add('spent');
    this.say(e.who === 'player' ? 'player_blackjack' : 'rose_blackjack', e.who === 'player' ? 'rose_blackjack' : 'rose_decide');
    this.refreshStats();
    this.guard();
  }

  async animGainTrick(e) {
    const G = this.G;
    const def = TRICKS[e.id];
    Audio.sfx('trickGain');
    const el = document.createElement('div');
    el.className = 'trick-gain';
    el.innerHTML = `<img src="${assetUrl(TRICK_IMAGE[e.id])}" alt=""><div>${def.name}</div><small>${e.reason === 'insurance' ? '인슈어런스 보너스' : SUIT_SYMBOL[def.suit] + ' 트릭 획득'}</small>`;
    this.overlay.appendChild(el);
    await tweens.to({ duration: 420, ease: Ease.easeOutBack, update: (k) => { el.style.opacity = String(Math.min(1, k * 2)); el.style.transform = `translate(-50%, -50%) scale(${0.4 + 0.6 * k})`; } });
    await this.w(500);
    await tweens.to({ duration: 380, ease: Ease.easeInCubic, update: (k) => { el.style.transform = `translate(-50%, ${-50 + k * 300}%) scale(${1 - 0.6 * k})`; el.style.opacity = String(1 - k); } });
    el.remove();
    this.trickHand.render(G.run, this.match);
  }

  async animHouseRule(e) {
    const def = HOUSE_RULES[e.id];
    this.camera.set('up');
    this.rose.setFace('rose_houserule');
    Audio.sfx('snap');
    await this.w(300);
    const line = this.G.lines.pick('houserule_' + e.id);
    if (line) this.bubble.say(line.text, 3200);
    // 룰 카드가 테이블에 내리꽂힌다
    const card = document.createElement('div');
    card.className = 'rule-slam';
    card.innerHTML = `<div class="rs-label">HOUSE RULE</div><div class="rs-name">${def.name}</div><div class="rs-desc">${def.desc}</div>`;
    this.overlay.appendChild(card);
    await tweens.to({ duration: 360, ease: Ease.easeInCubic, update: (k) => { card.style.opacity = String(Math.min(1, k * 3)); card.style.transform = `translate(-50%, -50%) scale(${2.4 - 1.4 * k}) rotate(${-14 + 10 * k}deg)`; } });
    Audio.sfx('stamp');
    FX.shake(18, 360);
    FX.emit({ x: 960, y: 560, type: 'shard', count: 16, speed: 500, gravity: 900, life: 900, size: 10, colors: ['#c3173f', '#f3ead8'] });
    if (e.removed) this.setPrompt(`${HOUSE_RULES[e.removed].name} 해제 — 룰은 동시에 2개까지`);
    await this.w(1300);
    await tweens.to({ duration: 420, ease: Ease.easeInOutCubic, update: (k) => { card.style.transform = `translate(${-50 - k * 330}%, ${-50 - k * 330}%) scale(${1 - 0.7 * k}) rotate(${-4 * (1 - k)}deg)`; card.style.opacity = String(1 - k); } });
    card.remove();
    this.rules.set(this.match);
    this.refreshLines();
    const rib = this.rules.ribbonEl(e.id);
    if (rib) {
      rib.classList.add('new');
      setTimeout(() => rib.classList.remove('new'), 1200);
    }
    this.setPrompt('');
    this.guard();
  }

  // ───────── 트릭 사용 ─────────
  onTrickTap(i) {
    const m = this.match;
    const id = this.G.run.hand[i];
    if (!id) return;
    const def = TRICKS[id];
    const lv = this.G.run.trickLevels[id] || 1;
    const chk = m.canUseTrick(i);
    const th = trickThreshold(id, m.lines().player);
    const panel = document.createElement('div');
    panel.className = 'trick-zoom';
    panel.innerHTML = `
      <div class="tz-card">
        <img alt="" src="${assetUrl(TRICK_IMAGE[id])}">
        <div class="tz-body">
          <div class="tz-name">${def.name} <span class="tz-suit">${SUIT_SYMBOL[def.suit]}</span> ${lv >= 2 ? '<span class="tz-lv">Lv2</span>' : ''}</div>
          <div class="tz-th">문턱 <b>${th}</b> — 내 합계가 ${th} 이상이면 사용 가능 (써도 합계는 줄지 않는다)</div>
          <div class="tz-desc">${def.lv1}</div>
          <div class="tz-desc2 ${lv >= 2 ? 'on' : ''}">Lv2: ${def.lv2}</div>
          ${def.last ? '<div class="tz-note">배분 방식을 바꾸는 트릭 — 그 턴의 마지막에만 쓸 수 있다.</div>' : ''}
          ${m.hasRule('tax') ? '<div class="tz-note">세금: 사용 시 20칩</div>' : ''}
          <div class="tz-reason">${chk.ok ? '' : reasonText(chk.reason, chk)}</div>
          <div class="tz-btns"><button class="btn red tz-use" ${chk.ok && this.isPlayerInputPhase() ? '' : 'disabled'}>사용</button><button class="btn tz-close">닫기</button></div>
        </div>
      </div>`;
    this.overlay.appendChild(panel);
    const close = () => panel.remove();
    panel.addEventListener('click', (e) => {
      if (e.target === panel) close();
    });
    panel.querySelector('.tz-close').addEventListener('click', close);
    panel.querySelector('.tz-use').addEventListener('click', async () => {
      close();
      if (def.target) {
        const target = await this.pickTarget(id);
        if (target == null) return;
        this.act({ type: 'trick', index: i, target });
      } else this.act({ type: 'trick', index: i });
    });
    this.camera.set('down');
  }

  pickTarget(id) {
    const m = this.match;
    const valid = (s) => m.slots[s] && (id === 'mirror' ? !m.known[s] : true);
    this.setPrompt(id === 'tear' ? '찢을 카드를 탭' : id === 'ace' ? '바꿔치기할 카드를 탭' : '확인할 카드를 탭');
    this.views.forEach((v, s) => v && v.el.classList.toggle('targetable', valid(s)));
    const cancel = document.createElement('button');
    cancel.className = 'btn small target-cancel';
    cancel.textContent = '취소';
    this.actionBar.appendChild(cancel);
    return new Promise((resolve) => {
      const done = (s) => {
        this.targeting = null;
        this.views.forEach((v) => v && v.el.classList.remove('targetable'));
        cancel.remove();
        this.setPrompt('');
        resolve(s);
      };
      cancel.addEventListener('click', () => done(null));
      this.targeting = (s) => {
        if (valid(s)) done(s);
      };
    });
  }

  async useTrickFlow(index, target) {
    const G = this.G;
    const m = this.match;
    const id = G.run.hand[index];
    const chk = m.canUseTrick(index);
    if (!chk.ok) return;
    // 카드가 화면 중앙으로 날아와 빛나며 찢어지듯 사라진다
    await this.animTrickCard(id, index);
    const events = m.useTrick(index, target);
    this.trickHand.render(G.run, m);
    this.refreshStats();
    const line = G.lines.pick('trick_' + id);
    if (line) {
      this.rose.setFace(line.face || 'rose_cheat');
      this.bubble.say(line.text, 3000);
    }
    for (const e of events) {
      switch (e.type) {
        case 'peek': {
          const v = this.views[e.slot];
          if (v) {
            Audio.sfx('mirror');
            v.el.classList.add('peeked');
            FX.emit({ x: SLOT_X[e.slot], y: 400, type: 'sparkle', count: 18, speed: 300, gravity: 0, life: 900, size: 10, colors: ['#fff', '#f0cf6a'] });
            await v.flip(true, 320);
            v.setTag(e.bonus ? '거울(보너스)' : '거울', 'peek');
          }
          break;
        }
        case 'replay':
          await this.animReplay(e);
          break;
        case 'count':
          this.showCountInfo(e);
          break;
        case 'breath':
          FX.emit({ x: 1820, y: 600, type: 'bubble', count: 20, speed: 200, gravity: -300, life: 1400, size: 12, color: '#bfe3ff' });
          await this.gauges.player.countTo(e.to, 600);
          this.refreshLines();
          this.floatText('player', 'LINE −1', '');
          break;
        case 'insuranceOn':
          this.gauges.player.el.classList.add('insured');
          this.floatText('player', `보험: ${e.fixTo}`, 'gold');
          break;
        case 'aceSwap': {
          const v = this.views[e.slot];
          if (v) {
            if (e.old) {
              v.setCard(e.old, m.value(e.old));
              await v.flip(true, 260);
              await this.w(500);
            }
            const ghost = new CardView(this.cardsLayer, e.old || v.card, { ...this.slotPos(e.slot), faceUp: !!e.old });
            ghost.moveTo({ x: DISCARD.x, y: DISCARD.y, rot: 20, scale: 0.85 }, 380, Ease.easeInCubic).then(() => ghost.destroy());
            v.setCard(e.card, m.value(e.card));
            v.setFaceUp(false);
            await v.flip(true, 300);
            v.setTag('소매 속 에이스', 'peek');
            v.el.classList.add('peeked');
          }
          break;
        }
        case 'reshuffle':
          await this.animReshuffle(e);
          break;
        case 'tear':
          await this.animTear(e);
          break;
        case 'champagneOn':
          Audio.sfx('pop');
          for (let k = 0; k < 3; k++) FX.emit({ x: 1700, y: 1080, type: 'bubble', count: 30, speed: 900, angle: -Math.PI / 2, spread: 0.6, gravity: 300, life: 1800, size: 12, color: '#fff3c4' });
          this.gauges.rose.el.classList.add('champagne');
          this.floatText('rose', `×${e.mult}`, 'mult');
          break;
        case 'handswapOn':
          this.gauges.player.el.classList.add('handswap');
          this.floatText('player', `손바꿈 ${Math.round(e.chance * 100)}%`, 'gold');
          break;
        default:
          break;
      }
      this.guard();
    }
    this.syncMarks();
    await this.tut('trickUsed');
  }

  async animTrickCard(id, index) {
    const def = TRICKS[id];
    const src = this.trickHand.cardEl(index);
    const el = document.createElement('div');
    el.className = 'trick-fly';
    el.innerHTML = `<div class="tf-half l"><img src="${assetUrl(TRICK_IMAGE[id])}" alt=""></div><div class="tf-half r"><img src="${assetUrl(TRICK_IMAGE[id])}" alt=""></div>`;
    this.overlay.appendChild(el);
    if (src) src.style.visibility = 'hidden';
    Audio.sfx('trick');
    await tweens.to({ duration: 360, ease: Ease.easeOutBack, update: (k) => { el.style.transform = `translate(-50%, ${-50 + (1 - k) * 160}%) scale(${0.5 + 0.7 * k}) rotate(${(1 - k) * 20}deg)`; el.style.opacity = String(Math.min(1, k * 2)); } });
    el.classList.add('glow');
    FX.emit({ x: 960, y: 540, type: 'sparkle', count: 30, speed: 700, gravity: 100, life: 900, size: 14 });
    const cut = FX.cutIn(def.name + '!', { hold: 420 });
    await this.w(260);
    const [l, r] = el.querySelectorAll('.tf-half');
    Audio.sfx('rip');
    FX.emit({ x: 960, y: 540, type: 'shard', count: 20, speed: 600, gravity: 1200, life: 900, size: 9 });
    await tweens.to({ duration: 420, ease: Ease.easeInCubic, update: (k) => { l.style.transform = `translate(${-k * 160}px, ${k * 120}px) rotate(${-k * 30}deg)`; r.style.transform = `translate(${k * 160}px, ${k * 160}px) rotate(${k * 34}deg)`; el.style.opacity = String(1 - k); } });
    el.remove();
    await cut;
  }

  async animReplay(e) {
    // 방금 셔플을 0.4배속으로 다시 재생(Lv2는 값 범위 색 테두리)
    const m = this.match;
    const views = this.views;
    const byId = new Map(views.filter(Boolean).map((v) => [v.card.id, v]));
    const before = e.before.map((c) => (c ? byId.get(c.id) || null : null));
    await Promise.all(views.map((v) => v && tweens.to({ duration: 200, update: (k) => (v.el.style.opacity = String(1 - k * 0.7)) })));
    this.views = before;
    before.forEach((v, i) => {
      if (!v) return;
      const p = this.slotPos(i);
      v.setPos({ x: p.x, y: p.y });
      if (e.ranges && v.card) v.setBand(valueBand(m.expValue(v.card)));
    });
    await Promise.all(before.map((v) => v && tweens.to({ duration: 200, update: (k) => (v.el.style.opacity = String(0.3 + k * 0.7)) })));
    this.setPrompt('매의 눈 — 0.4배속 리플레이');
    await this.w(400);
    await this.playSwaps(e.swaps, e.ms);
    await this.w(e.ranges ? 1400 : 300);
    this.views.forEach((v) => v && v.setBand(null));
    this.setPrompt('');
  }

  async animReshuffle(e) {
    for (const v of this.views) v?.el.classList.remove('peeked');
    await Promise.all(this.views.map((v) => v && v.flip(true, 280)));
    this.views.forEach((v) => v && v.setTag(''));
    await this.w(900);
    await Promise.all(this.views.map((v) => v && v.flip(false, 260)));
    await this.w(200);
    await this.playSwaps(e.swaps, e.ms);
  }

  async animTear(e) {
    const v = this.views[e.slot];
    if (!v) return;
    if (e.card) {
      await v.flip(true, 260);
      await this.w(500);
    }
    Audio.sfx('rip');
    FX.emit({ x: SLOT_X[e.slot], y: this.slotY - this.camera.y, type: 'shard', count: 30, speed: 700, gravity: 1400, life: 1100, size: 11 });
    FX.shake(10, 260);
    await tweens.to({ duration: 380, ease: Ease.easeInCubic, update: (k) => { v.el.style.clipPath = `polygon(0 0, ${100 - k * 50}% 0, ${100 - k * 60}% 100%, 0 100%)`; v.s.rot = k * -30; v.s.y = this.slotY + k * 200; v.s.alpha = 1 - k; v.apply(); } });
    v.destroy();
    this.views[e.slot] = null;
  }

  showCountInfo(e) {
    const prev = e.preview ? `<div class="ci-prev"><span>다음 세트 1장</span><div class="ci-mini">${cardFrontHTML(e.preview, this.match.value(e.preview))}</div></div>` : '';
    this.info.innerHTML = `
      <div class="ci-title">카운팅 노트 <button class="ci-x">✕</button></div>
      <div class="ci-row"><span class="ci-band low">저 0~3</span><b>${e.counts.low}</b></div>
      <div class="ci-row"><span class="ci-band mid">중 4~6</span><b>${e.counts.mid}</b></div>
      <div class="ci-row"><span class="ci-band high">고 7+</span><b>${e.counts.high}</b></div>
      <div class="ci-row"><span>남은 슈</span><b>${e.remaining}장</b></div>
      <div class="ci-row"><span>이번 세트 평균</span><b>${e.avg.toFixed(1)}</b></div>${prev}`;
    this.info.classList.remove('hidden');
    this.info.querySelector('.ci-x').addEventListener('click', () => this.hideInfo());
  }
  hideInfo() {
    this.info.classList.add('hidden');
    this.gauges?.player.el.classList.remove('insured', 'handswap');
    this.gauges?.rose.el.classList.remove('champagne');
  }

  // ───────── 손패 초과 ─────────
  async handleOverflow() {
    const m = this.match;
    if (!m.pendingDiscard) return;
    this.camera.set('down');
    this.trickHand.mode = 'discard';
    this.trickHand.render(this.G.run, m);
    this.setPrompt(`손패가 가득 찼다 — 버릴 트릭 1장을 탭 (+${m.cfg.chips.overflow}칩)`);
    while (m.pendingDiscard) {
      const a = await this.nextAction();
      if (a.type === 'discard') {
        m.discardTrick(a.index);
        Audio.sfx('chip');
        this.refreshStats();
        this.trickHand.render(this.G.run, m);
      }
    }
    this.trickHand.mode = 'idle';
    this.trickHand.render(this.G.run, m);
    this.setPrompt('');
  }
  onDiscardTap(i) {
    this.act({ type: 'discard', index: i });
  }

  // ───────── 하우스 룰 매수 ─────────
  onBuyout(id) {
    if (!this.isPlayerInputPhase()) return;
    this.act({ type: 'buyout', id });
  }
  async doBuyout(id) {
    const m = this.match;
    if (!m.canBuyout(id)) return;
    const rib = this.rules.ribbonEl(id);
    m.buyout(id);
    Audio.sfx('chip');
    this.refreshStats();
    if (rib) {
      rib.classList.add('torn');
      await this.w(420);
    }
    this.rules.set(m);
    this.refreshLines();
    this.say('houserule_bought_out', 'rose_lose');
    this.trickHand.render(this.G.run, m);
  }

  // ───────── 결과 ─────────
  async outro() {
    const G = this.G;
    const m = this.match;
    const run = G.run;
    FX.setEdgePulse(0);
    Audio.heartbeat(false);
    this.setPrompt('');
    this.actionBar.innerHTML = '';
    this.camera.set('up');
    // 결과 연출 동안 BGM을 30%로 낮춰 효과음이 잘 들리게
    Audio.duckBgm(true, 0.3);
    await this.w(400);
    const outcome = m.result;
    if (outcome === 'win' && m.overkill) {
      Audio.sfx('overkill');
      FX.flash('rgba(255,255,255,.9)', 500);
      for (let k = 0; k < 4; k++) FX.emit({ x: 300 + k * 440, y: 700, type: 'chip', count: 30, speed: 1300, angle: -Math.PI / 2, spread: 1.4, gravity: 1600, life: 2000, size: 18 });
      await FX.cutIn('HOUSE BROKE', { slam: true, hold: 1000, className: 'broke', sub: '오버킬 — 하우스 파산' });
      this.say('overkill', 'rose_lose', 3400);
    } else if (outcome === 'win') {
      Audio.sfx('win');
      this.say('rose_lose_match', 'rose_lose', 3400);
    } else if (outcome === 'lose') {
      Audio.sfx('lose');
      this.say('rose_win_match', 'rose_win', 3400);
    } else {
      Audio.sfx('draw');
      this.say('draw', 'rose_idle', 3400);
    }
    await this.w(1200);
    const vipBefore = P.vipRank(G.meta.vipPoints);
    const res = P.applyMatchResult(run, G.meta, { outcome, overkill: m.overkill, vipGain: m.stats.vipGain });
    G.saveMeta();
    await this.resultScreen(outcome, m, res);
    Audio.duckBgm(false);
    if (res.rankUp) await this.rankUp(vipBefore, res.rankUp, res);
    this.guard();
    // 다음으로
    switch (res.next) {
      case 'rematch':
        this.startMatch();
        return;
      case 'lounge':
        G.goto('lounge', { fromWin: true, nightCleared: res.nightCleared, keyGained: res.keyGained });
        return;
      case 'balcony':
        G.saveRun('table');
        G.goto('balcony', {});
        return;
      case 'bad_end':
        G.goto('ending', { ending: 'bad' });
        return;
      case 'ending':
        G.goto('ending', {});
        return;
      default:
        G.goto('title');
    }
  }

  async resultScreen(outcome, m, res) {
    const el = document.createElement('div');
    el.className = 'result ' + outcome + (m.overkill ? ' overkill' : '');
    const big = outcome === 'win' ? (m.overkill ? 'OVERKILL' : 'YOU WIN') : outcome === 'lose' ? 'YOU LOSE' : 'DRAW';
    const sub = outcome === 'win' ? '로제 버스트' : outcome === 'lose' ? '버스트' : '동시 버스트 — 같은 조건으로 재대결';
    const rows = [];
    const r = m.rewards || { base: 0, overkill: 0, mult: 1 };
    if (outcome === 'win') rows.push(['매치 승리', r.base]);
    if (r.overkill) rows.push(['오버킬 보너스', r.overkill]);
    if (outcome === 'draw') rows.push(['무승부', r.base]);
    if (r.mult > 1) rows.push(['하이 롤러 ×2 적용', null]);
    rows.push(['VIP 포인트', '+' + m.stats.vipGain]);
    if (res.debtCut) rows.push(['빚 감면', '−' + fmtWon(res.debtCut)]);
    if (res.keyGained) rows.push(['사무실 열쇠', '획득']);
    if (outcome === 'lose') rows.push([res.next === 'balcony' ? '마커 1개 소모' : '마커 없음', '']);
    el.innerHTML = `
      <div class="result-big">${big}</div>
      <div class="result-sub">${sub}</div>
      <div class="result-final">ROSÉ ${fmtSigned(m.totals.rose)} / ${m.lines().rose} · YOU ${fmtSigned(m.totals.player)} / ${m.lines().player}</div>
      <div class="result-rows"></div>
      <div class="result-total"><img alt="" src="${assetUrl('chip')}"><span>${fmtNum(this.G.run.chips)}</span></div>
      <button class="btn red result-next">계속</button>`;
    const rowsEl = el.querySelector('.result-rows');
    this.overlay.appendChild(el);
    await tweens.to({ duration: 420, ease: Ease.easeOutBack, update: (k) => { el.style.opacity = String(Math.min(1, k * 2)); el.querySelector('.result-big').style.transform = `scale(${2 - k})`; } });
    for (const [label, val] of rows) {
      const row = document.createElement('div');
      row.className = 'result-row';
      row.innerHTML = `<span>${label}</span><b></b>`;
      rowsEl.appendChild(row);
      const b = row.querySelector('b');
      if (typeof val === 'number') {
        Audio.sfx('chip');
        await tweens.num(0, val, 380, Ease.easeOutCubic, (v) => (b.textContent = '+' + fmtNum(v)));
      } else b.textContent = val ?? '';
      await this.w(140);
    }
    this.refreshStats();
    const btn = el.querySelector('.result-next');
    if (res.next === 'rematch') btn.textContent = '재대결';
    await new Promise((resolve) => {
      btn.addEventListener('click', resolve, { once: true });
      if (this.G.autoplay) setTimeout(resolve, 50);
    });
    el.remove();
  }

  async rankUp(before, after, res) {
    const G = this.G;
    const v = P.VIP_RANKS.find((x) => x.rank === after);
    const el = document.createElement('div');
    el.className = 'rankup';
    el.innerHTML = `<div class="ru-label">VIP RANK UP</div><div class="ru-rank">${after}</div><div class="ru-reward">${v ? v.reward : ''}</div>`;
    this.overlay.appendChild(el);
    Audio.sfx('rankup');
    FX.flash('rgba(240,207,106,.8)', 600);
    for (let k = 0; k < 3; k++) FX.emit({ x: 960, y: 560, type: 'sparkle', count: 30, speed: 900, gravity: 200, life: 1600, size: 16 });
    FX.emit({ x: 960, y: 900, type: 'chip', count: 40, speed: 1200, angle: -Math.PI / 2, spread: 1.2, gravity: 1500, life: 2000, size: 16 });
    await tweens.to({ duration: 600, ease: Ease.easeOutElastic, update: (k) => (el.style.transform = `translate(-50%, -50%) scale(${k})`) });
    const line = G.lines.pick('vip_rank_up');
    if (line) {
      this.rose.setFace(line.face || 'rose_tease');
      this.bubble.say(line.text, 3000);
    }
    await this.w(2200);
    await tweens.to({ duration: 300, update: (k) => (el.style.opacity = String(1 - k)) });
    el.remove();
  }

  async tut(step) {
    if (this.tutorial && this.cardPopSlot != null) this.closeCardPop();
    if (this.tutorial) await this.tutorial.step(step);
    this.guard();
  }

  // ───────── 디버그 ─────────
  debugForce(outcome) {
    const m = this.match;
    if (!m || m.over) return;
    m.forceResult(outcome === 'overkill' ? 'win' : outcome, outcome === 'overkill');
    this.forced = true;
    // 튜토리얼/대화 대기 중이어도 바로 결과로
    this.tutorial?.destroy();
    this.dlg.skipping = true;
    this.dlg.advance();
    this.resolveAction?.({ type: 'force' });
  }
}
