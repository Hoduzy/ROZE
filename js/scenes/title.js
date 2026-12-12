// 타이틀: key_art 배경, 금색 잉크 테두리 로고, 메뉴(새 게임/이어하기/갤러리/설정/크레딧), 은은한 칩 파티클.
import { assetUrl } from '../assets/loader.js';
import * as Audio from '../core/audio.js';
import * as FX from '../ui/fx.js';
import { tweens, Ease } from '../core/tween.js';
import { newGame, continueGame, hasContinue } from '../core/flow.js';
import * as P from '../logic/progression.js';
import { fmtNum } from '../ui/hud.js';

export class TitleScene {
  static fresh = true;
  constructor(G) {
    this.G = G;
    this.el = document.createElement('div');
    this.el.className = 'scene scene-title';
    this.el.innerHTML = `
      <img class="bg-full title-bg" alt="">
      <div class="title-vignette"></div>
      <div class="logo-wrap">
        <img class="title-emblem" alt="">
        <div class="logo">HOUSE EDGE</div>
        <div class="logo-sub">La Vie en Rose</div>
      </div>
      <div class="title-menu">
        <button class="btn red tm-new">새 게임</button>
        <button class="btn tm-continue">이어하기</button>
        <button class="btn dark tm-gallery">갤러리</button>
        <button class="btn dark tm-settings">설정</button>
        <button class="btn dark tm-credits">크레딧</button>
      </div>
      <div class="title-vip"></div>
      <div class="title-tap">TAP TO START</div>
      <div class="title-ver">v1.0 · 가로 화면 권장</div>`;
    const q = (s) => this.el.querySelector(s);
    q('.tm-new').addEventListener('click', () => this.onNew());
    q('.tm-continue').addEventListener('click', () => {
      if (!continueGame()) this.refresh();
    });
    q('.tm-gallery').addEventListener('click', () => G.goto('gallery'));
    q('.tm-settings').addEventListener('click', () => G.goto('settings'));
    q('.tm-credits').addEventListener('click', () => this.showCredits());
    // 첫 탭: 오디오 잠금 해제 + 메뉴 등장
    this.tap = q('.title-tap');
    this.el.addEventListener('pointerdown', () => this.unlock(), { once: true });
  }
  enter() {
    this.alive = true;
    this.el.querySelector('.title-bg').src = assetUrl('key_art');
    this.el.querySelector('.title-emblem').src = assetUrl('emblem');
    this.refresh();
    this.t = 0;
    this.chipT = 0;
    const logo = this.el.querySelector('.logo-wrap');
    tweens.to({ duration: 1200, ease: Ease.easeOutCubic, update: (e) => {
      logo.style.opacity = String(e);
      logo.style.transform = `translateY(${(1 - e) * 40}px) scale(${0.96 + 0.04 * e})`;
    } });
    const menu = this.el.querySelector('.title-menu');
    menu.querySelectorAll('.btn').forEach((b, i) => {
      b.style.opacity = '0';
      tweens.to({ duration: 500, delay: 500 + i * 90, ease: Ease.easeOutBack, update: (e) => {
        b.style.opacity = String(Math.min(1, e));
        b.style.transform = `translateX(${(1 - e) * 60}px)`;
      } });
    });
    Audio.preloadBgm('title');
    if (Audio.isUnlocked()) {
      this.tap.classList.add('hidden');
      this.startMusic();
    }
  }
  unlock() {
    // iOS: 첫 탭(사용자 입력) 안에서 오디오를 열고 바로 타이틀 곡을 튼다
    Audio.unlock();
    this.tap.classList.add('hidden');
    this.startMusic();
  }
  startMusic() {
    // 타이틀에 머무는 동안은 반복. 새 게임 직전에 쓸 곡은 조금 뒤에 미리 받아 둔다
    Audio.playBgm('title', { loop: true });
    setTimeout(() => this.G.currentName === 'title' && Audio.preloadBgm('lounge', 'table'), 4000);
  }
  refresh() {
    const G = this.G;
    const can = hasContinue();
    const c = this.el.querySelector('.tm-continue');
    c.disabled = !can;
    c.classList.toggle('red', false);
    if (can) {
      const run = G.loadSavedRun();
      c.innerHTML = `이어하기 <small>${run.night}밤 · ${run.wins}승</small>`;
    } else c.textContent = '이어하기';
    const rank = P.vipRank(G.meta.vipPoints);
    const g = G.meta.gallery;
    this.el.querySelector('.title-vip').innerHTML = `VIP <b>${rank}</b> · ${fmtNum(G.meta.vipPoints)} pt · 엔딩 ${g.endings.length}/5 · 단서 ${g.clues.length}/8${G.meta.carryChips ? ` · 이월 칩 ${fmtNum(G.meta.carryChips)}` : ''}`;
  }
  onNew() {
    const G = this.G;
    if (hasContinue() && !this.confirmNew) {
      this.confirmNew = true;
      const b = this.el.querySelector('.tm-new');
      b.textContent = '저장을 덮어쓰고 시작?';
      setTimeout(() => {
        if (!this.alive) return;
        this.confirmNew = false;
        b.textContent = '새 게임';
      }, 3000);
      return;
    }
    G.clearRun();
    newGame();
  }
  showCredits() {
    const G = this.G;
    const el = document.createElement('div');
    el.className = 'panel-wrap';
    el.innerHTML = `<div class="panel credits-panel"><div class="panel-title">CREDITS</div>
      <button class="btn tiny dark panel-close" aria-label="닫기">✕</button>
      ${(G.data.story.credits || []).map((l) => (l ? `<p>${l}</p>` : '<br>')).join('')}</div>`;
    this.el.appendChild(el);
    const close = () => el.remove();
    el.querySelector('.panel-close').addEventListener('click', close);
    el.addEventListener('click', (e) => e.target === el && close());
  }
  exit() {
    this.alive = false;
  }
  update(dt) {
    this.t += dt;
    this.chipT -= dt;
    if (this.chipT <= 0) {
      this.chipT = 700 + Math.random() * 600;
      FX.emit({ x: 100 + Math.random() * 1720, y: -40, type: Math.random() < 0.3 ? 'petal' : 'chip', count: 1, speed: 80, angle: Math.PI / 2, spread: 0.4, gravity: 120, life: 9000, size: 14, drag: 0.1 });
    }
  }
}
