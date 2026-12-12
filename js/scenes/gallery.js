// 갤러리: 엔딩 CG(잠긴 건 실루엣), 단서 도감, 로제 표정 모음(본 것만), VIP 등급 현황.
import { assetUrl } from '../assets/loader.js';
import { ROSE_FACES } from '../assets/manifest.js';
import * as P from '../logic/progression.js';
import { ENDING_TITLES } from './ending.js';
import { fmtNum } from '../ui/hud.js';
import * as Audio from '../core/audio.js';

const TABS = [
  ['cg', '엔딩 CG'],
  ['clues', '단서 도감'],
  ['faces', '로제 표정'],
  ['vip', 'VIP 등급'],
];
const FACE_NAME = {
  rose_greet: '인사', rose_idle: '여유', rose_tease: '놀림', rose_think: '고민', rose_decide: '결정', rose_gift: '선물',
  rose_impressed: '감탄', rose_warning: '경고', rose_cheat: '눈감아줌', rose_houserule: '하우스 룰', rose_blackjack: '블랙잭',
  rose_win: '승리', rose_lose: '패배', rose_clue: '무심', rose_true: '진심',
};
const VIP_REWARD = ['밤 시작 시 반지 거울 1장', '마커 +1', '플레이어 라인 +1', '마커 +1 (총 2)', '밤 시작 트릭 2장', '마커 +1 (총 3)'];

export class GalleryScene {
  static fresh = true;
  constructor(G) {
    this.G = G;
    this.el = document.createElement('div');
    this.el.className = 'scene scene-gallery';
    this.el.innerHTML = `<img class="bg-full dim" alt="">
      <div class="gal-head"><div class="gal-title">GALLERY</div>
        <div class="gal-tabs">${TABS.map(([k, t]) => `<button class="btn small dark" data-tab="${k}">${t}</button>`).join('')}</div>
        <button class="btn small red gal-back">◀ 타이틀</button></div>
      <div class="gal-body"></div>`;
    this.el.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => this.show(b.dataset.tab)));
    this.el.querySelector('.gal-back').addEventListener('click', () => G.goto('title'));
  }
  enter() {
    this.el.querySelector('.bg-full').src = assetUrl('key_art');
    this.show('cg');
  }
  exit() {}
  update() {}
  show(tab) {
    const G = this.G;
    const g = G.meta.gallery;
    this.el.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
    const body = this.el.querySelector('.gal-body');
    if (tab === 'cg') {
      body.innerHTML = `<div class="gal-grid cg-grid">${P.GALLERY_CGS
        .map(({ end, cg, part }) => {
          const open = g.endings.includes(end);
          const [a, b] = ENDING_TITLES[end];
          const title = part ? `${a} #${part}` : a;
          return `<button class="gal-card ${open ? '' : 'locked'}" data-cg="${open ? cg : ''}"><img src="${assetUrl(cg)}" alt=""><span><b>${title}</b>${open ? b : '???'}</span></button>`;
        })
        .join('')}</div><div class="gal-note">엔딩 ${g.endings.length}/5</div>`;
      body.querySelectorAll('[data-cg]').forEach((c) =>
        c.addEventListener('click', () => {
          if (!c.dataset.cg) return;
          Audio.sfx('button');
          const v = document.createElement('div');
          v.className = 'cg-view';
          v.innerHTML = `<img src="${assetUrl(c.dataset.cg)}" alt="">`;
          v.addEventListener('click', () => v.remove());
          this.el.appendChild(v);
        }),
      );
    } else if (tab === 'clues') {
      body.innerHTML = `<div class="gal-grid clue-grid">${P.CLUE_IDS.map((id) => {
        const info = G.data.clues[id] || {};
        const open = g.clues.includes(id);
        return `<div class="clue-entry ${open ? '' : 'locked'}"><img src="${assetUrl(id)}" alt=""><div><b>${open ? info.name : '???'}</b>
          <small>${info.night}밤 · ${open ? info.where : '아직 찾지 못했다'}</small><p>${open ? info.desc : ''}</p></div></div>`;
      }).join('')}</div><div class="gal-note">단서 ${g.clues.length}/8 — 한 판에서 단서 8개 + 마지막 매치 오버킬 승리 = ?</div>`;
    } else if (tab === 'faces') {
      body.innerHTML = `<div class="gal-grid face-grid">${ROSE_FACES.map((f) => {
        const open = g.faces.includes(f);
        return `<div class="face-entry ${open ? '' : 'locked'}"><img src="${assetUrl(f)}" alt=""><span>${open ? FACE_NAME[f] || f : '???'}</span></div>`;
      }).join('')}</div><div class="gal-note">본 표정 ${g.faces.filter((f) => ROSE_FACES.includes(f)).length}/${ROSE_FACES.length}</div>`;
    } else {
      const pts = G.meta.vipPoints;
      const rank = P.vipRank(pts);
      body.innerHTML = `<div class="vip-table"><div class="vip-now">현재 <b>VIP ${rank}</b> · ${fmtNum(pts)} pt</div>
        ${P.VIP_RANKS.map((v, i) => `<div class="vip-row ${rank >= v.rank ? 'got' : ''}"><b>${v.rank}</b><span>${fmtNum(v.points)} pt</span><em>${VIP_REWARD[i]}</em><i>${rank >= v.rank ? '달성' : ''}</i></div>`).join('')}
        <div class="gal-note">포인트 = 내가 받은 양수 카드 값의 누적 합. 게임오버 후에도 유지된다. 클리어 ${G.meta.clears || 0}회 · 플레이 ${G.meta.runs || 0}회</div></div>`;
    }
  }
}
