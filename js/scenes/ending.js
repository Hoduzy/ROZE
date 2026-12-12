// 엔딩: 4밤 클리어(또는 BAD) → 엔딩 판정 → 스크립트(CG는 장면 중간에 페이드인) → 크레딧 롤 → 갤러리 기록 → 타이틀.
import { VnStage } from '../ui/dialogue.js';
import * as P from '../logic/progression.js';
import * as Audio from '../core/audio.js';
import * as FX from '../ui/fx.js';
import { tweens, Ease, wait } from '../core/tween.js';

export const ENDING_TITLES = {
  bad: ['BAD END', '전속 딜러 계약'],
  normal: ['NORMAL END', '자유'],
  good: ['GOOD END', '단골 손님'],
  true: ['TRUE END', '라비앙로즈'],
  secret: ['SECRET END', '무패의 끝'],
};

export class EndingScene {
  static fresh = true;
  constructor(G) {
    this.G = G;
    this.el = document.createElement('div');
    this.el.className = 'scene scene-vn scene-ending';
    this.stage = new VnStage(this.el);
  }
  enter(params = {}) {
    this.alive = true;
    this.params = params;
    this.stage.setBg('bg_room', true);
    // 엔딩 장면: bgm_ending(반복 없음). 크레딧용 주제가는 미리 받아 둔다(없으면 엔딩 곡을 이어서)
    Audio.playBgm('ending');
    Audio.preloadBgm('theme_vocal');
    setTimeout(() => this.play(), 0);
  }
  exit() {
    this.alive = false;
    this.stage.cancel();
  }
  update(dt) {
    this.stage.update(dt);
  }

  async runScript(key) {
    if (!this.alive) return {};
    const s = this.G.data.story[key];
    // TRUE 엔딩의 추가 대사: 이번 판에서 숨겨진 사무실 특별 이벤트를 본 경우에만
    this.stage.vars.specialOffice = !!this.G.run?.flags?.specialOfficeDone;
    return this.stage.run(s || [], { skippable: true });
  }

  async play() {
    const G = this.G;
    const run = G.run;
    let ending = this.params.ending || null;
    if (ending === 'bad') {
      await this.runScript('ending_bad');
    } else if (ending) {
      // 디버그: 엔딩 직접 재생
      if (ending === 'good') await this.runScript('ending_good');
      else if (ending === 'normal') await this.runScript('ending_normal');
      else {
        await this.runScript('ending_true');
        if (ending === 'secret') await this.runScript('ending_secret');
      }
    } else {
      await this.runScript('night_end_4');
      const det = run ? P.determineEnding(run) : 'normal';
      if (det === 'secret' || det === 'true') {
        await this.runScript('ending_true');
        if (det === 'secret') {
          await this.endCard('true');
          await this.runScript('ending_secret');
        }
        ending = det;
      } else if (det === 'choice') {
        const vars = await this.runScript('ending_choice');
        ending = P.endingFromChoice(vars.choice);
        await this.runScript(ending === 'good' ? 'ending_good' : 'ending_leave');
      } else {
        await this.runScript('ending_normal');
        ending = 'normal';
      }
    }
    if (!this.alive) return;
    // 기록
    if (run) {
      P.finishRun(G.meta, run, ending);
      G.clearRun();
    } else if (!G.meta.gallery.endings.includes(ending)) {
      G.meta.gallery.endings.push(ending);
    }
    G.saveMeta();
    this.stage.box.hide();
    await this.endCard(ending);
    if (!this.alive) return;
    await this.credits(ending);
  }

  async endCard(ending) {
    if (!this.alive) return;
    const [a, b] = ENDING_TITLES[ending] || ['END', ''];
    Audio.sfx(ending === 'bad' ? 'lose' : 'win');
    await FX.cutIn(a, { sub: b, hold: 1600, className: ending === 'bad' ? '' : 'gold' });
  }

  async credits(ending) {
    const G = this.G;
    // 크레딧 롤: 주제가가 있으면 주제가, 없으면 엔딩 곡을 이어서(이미 끝났으면 처음부터)
    if (await Audio.bgmAvailable('theme_vocal')) Audio.playBgm('theme_vocal', { fade: 1.2 });
    else Audio.playBgm('ending');
    if (!this.alive) return;
    const el = document.createElement('div');
    el.className = 'credits';
    const lines = G.data.story.credits || [];
    el.innerHTML = `<div class="credits-roll">${lines.map((l, i) => (i === 0 ? `<h1>${l}</h1>` : i === 1 ? `<h2>${l}</h2>` : l ? `<p>${l}</p>` : '<br>')).join('')}
      <p class="credits-ending">${(ENDING_TITLES[ending] || []).join(' — ')}</p>
      <p class="credits-note">엔딩이 갤러리에 기록되었다. (${G.meta.gallery.endings.length}/5)</p></div>
      <button class="btn small ghost credits-skip">타이틀로 ▶</button>`;
    this.el.appendChild(el);
    const roll = el.querySelector('.credits-roll');
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      Audio.sfx('button');
      G.goto('title');
    };
    el.querySelector('.credits-skip').addEventListener('click', finish);
    FX.emit({ x: 960, y: -30, type: 'petal', count: 30, speed: 120, angle: Math.PI / 2, spread: 1.4, gravity: 50, life: 7000, size: 16, drag: 0.2 });
    const h = roll.offsetHeight;
    await tweens.to({ duration: 16000, ease: Ease.linear, update: (e) => (roll.style.transform = `translateY(${1080 - (1080 + h) * e * 0.85}px)`) });
    if (!this.alive || done) return;
    await wait(1200);
    el.querySelector('.credits-skip').textContent = '타이틀로 ▶';
    el.querySelector('.credits-skip').classList.add('pulse');
  }
}
