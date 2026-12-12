// 대화 시스템: 대화창(타이핑·탭 진행·선택지·스킵), 말풍선(자동으로 사라짐), 비주얼노벨 무대 + 스크립트 실행기, 단서 확대 연출.
import { tweens, Ease, wait } from '../core/tween.js';
import { G } from '../core/game.js';
import { on } from '../core/input.js';
import { assetUrl, setImg } from '../assets/loader.js';
import * as Audio from '../core/audio.js';
import { RoseSprite } from './rose.js';
import * as FX from './fx.js';

const CPS = [0, 26, 48, 90, 100000];

export class DialogueBox {
  constructor(parent, opts = {}) {
    this.el = document.createElement('div');
    this.el.className = 'dlg hidden';
    this.el.innerHTML = `
      <div class="dlg-name"></div>
      <div class="dlg-text"></div>
      <div class="dlg-next">▼</div>
      <div class="dlg-choices"></div>`;
    parent.appendChild(this.el);
    this.nameEl = this.el.querySelector('.dlg-name');
    this.textEl = this.el.querySelector('.dlg-text');
    this.nextEl = this.el.querySelector('.dlg-next');
    this.choicesEl = this.el.querySelector('.dlg-choices');
    this.skipping = false;
    this._advance = null;
    this._typing = null;
    this.visible = false;
    // 화자가 바뀔 때·대사가 끝날 때·창이 닫힐 때 알림(캐릭터를 화면에 보이게 하는 데 쓴다)
    this.onLine = opts.onLine || null;
    this.onLineEnd = opts.onLineEnd || null;
    this.onHide = opts.onHide || null;
    this.el.addEventListener('click', (e) => {
      if (e.target.closest('.dlg-choice')) return;
      this.advance();
    });
    this.offKey = on('key', ({ key }) => {
      if (!this.visible || !this.el.isConnected) return false;
      if (key === ' ' || key === 'Enter') {
        this.advance();
        return true;
      }
      return false;
    });
  }
  show() {
    if (this.visible) return;
    this.visible = true;
    this.el.classList.remove('hidden');
  }
  hide() {
    const was = this.visible;
    this.visible = false;
    this.el.classList.add('hidden');
    if (was) this.onHide?.();
  }
  advance() {
    if (this._typing) {
      this._typing.complete();
      return;
    }
    if (this._advance) {
      const r = this._advance;
      this._advance = null;
      r();
    }
  }
  /** 대사 한 줄. name이 비면 내레이션, '나'면 독백 */
  async say(name, text, opts = {}) {
    this.show();
    this.onLine?.(name, opts);
    try {
      await this.sayLine(name, text, opts);
    } finally {
      this.onLineEnd?.(name, opts);
    }
  }
  async sayLine(name, text, opts = {}) {
    this.choicesEl.innerHTML = '';
    this.el.classList.toggle('narration', !name);
    this.el.classList.toggle('mono', name === '나');
    this.el.classList.toggle('rose', name === '로제');
    this.nameEl.textContent = name || '';
    this.nameEl.style.display = name ? '' : 'none';
    this.nextEl.style.visibility = 'hidden';
    const full = String(text ?? '');
    const speed = CPS[G.settings.textSpeed] || CPS[2];
    if (this.skipping || speed > 9999) {
      this.textEl.textContent = full;
    } else {
      this.textEl.textContent = '';
      let shown = 0;
      const voice = name === '로제' ? 'rose' : name === '블랑' ? 'cat' : 'other';
      const p = tweens.to({
        duration: (full.length / speed) * 1000,
        ease: Ease.linear,
        realTime: true,
        update: (_, t) => {
          const n = Math.floor(full.length * t);
          if (n !== shown) {
            if (Math.floor(n / 2) !== Math.floor(shown / 2) && full[n - 1] && full[n - 1].trim()) Audio.sfx('blip', { voice });
            shown = n;
            this.textEl.textContent = full.slice(0, n);
          }
        },
      });
      this._typing = p.tween;
      await p;
      this._typing = null;
      this.textEl.textContent = full;
    }
    this.nextEl.style.visibility = 'visible';
    if (this.skipping) {
      await wait(30, { realTime: true });
      return;
    }
    await new Promise((resolve) => {
      this._advance = resolve;
      if (G.settings.autoAdvance || opts.auto) {
        const ms = opts.autoMs ?? 900 + full.length * 45;
        tweens.wait(ms, { realTime: true }).then(() => {
          if (this._advance === resolve) this.advance();
        });
      }
    });
  }
  /** 선택지. options: [{t, ...}] → 고른 인덱스 */
  choose(options, prompt) {
    this.show();
    this.skipping = false;
    this.el.classList.add('choosing');
    if (prompt != null) {
      this.textEl.textContent = prompt;
      this.nameEl.style.display = 'none';
    }
    this.nextEl.style.visibility = 'hidden';
    this.choicesEl.innerHTML = '';
    return new Promise((resolve) => {
      options.forEach((o, i) => {
        const b = document.createElement('button');
        b.className = 'btn dlg-choice' + (o.disabled ? '' : '');
        b.textContent = o.t;
        if (o.disabled) b.disabled = true;
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          this.el.classList.remove('choosing');
          this.choicesEl.innerHTML = '';
          resolve(i);
        });
        this.choicesEl.appendChild(b);
      });
    });
  }
  destroy() {
    this.offKey?.();
    this.el.remove();
  }
}

/** 매치 중 짧은 대사: 로제 옆 말풍선. 진행을 막지 않고 자동으로 사라진다 */
export class Bubble {
  constructor(parent, cls = '') {
    this.el = document.createElement('div');
    this.el.className = 'bubble hidden ' + cls;
    this.text = document.createElement('div');
    this.text.className = 'bubble-text';
    this.el.appendChild(this.text);
    parent.appendChild(this.el);
    this._t = 0;
    this._id = 0;
  }
  /** → 표시 시간(ms) */
  say(text, ms) {
    if (!text) return 0;
    const id = ++this._id;
    this.text.textContent = text;
    this.el.classList.remove('hidden');
    this.el.classList.remove('pop');
    void this.el.offsetWidth;
    this.el.classList.add('pop');
    const dur = ms ?? Math.min(5200, 1800 + text.length * 70);
    tweens.wait(dur, { realTime: true }).then(() => {
      if (this._id === id) this.hide();
    });
    return dur;
  }
  hide() {
    this.el.classList.add('hidden');
  }
}

/** 비주얼노벨 무대(배경, CG, 로제, 블랑, 대화창) + 스크립트 실행 */
export class VnStage {
  constructor(parent, opts = {}) {
    this.el = document.createElement('div');
    this.el.className = 'vn';
    this.bgA = document.createElement('img');
    this.bgA.className = 'vn-bg';
    this.bgB = document.createElement('img');
    this.bgB.className = 'vn-bg';
    this.bgB.style.opacity = '0';
    this.charLayer = document.createElement('div');
    this.charLayer.className = 'vn-chars';
    this.cat = document.createElement('img');
    this.cat.className = 'vn-cat hidden';
    this.cg = document.createElement('img');
    this.cg.className = 'vn-cg hidden';
    this.el.append(this.bgA, this.bgB, this.charLayer, this.cg);
    this.charLayer.appendChild(this.cat);
    // 테이블이 없는 장면: 로제는 화면 가운데 아래, 허리 컷(가슴 위 그림이 대화창 위로 보이게)
    this.rose = new RoseSprite(this.charLayer, { size: 880, bottom: 1080 + 40, centerX: 960, face: 'rose_idle' });
    this.rose.setVisible(false);
    this.roseShown = false;
    this.catKey = null;
    this.catAuto = false;
    this.box = new DialogueBox(this.el, {
      // 블랑이 말하는 동안은 cat_talk, 끝나면 cat_idle
      onLine: (name) => {
        if (name === '블랑') this.catSpeaking(true);
      },
      onLineEnd: (name) => {
        if (name === '블랑') this.catSpeaking(false);
      },
    });
    this.skipBtn = document.createElement('button');
    this.skipBtn.className = 'btn tiny ghost vn-skip hidden';
    this.skipBtn.textContent = '스킵 ▶▶';
    this.skipBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.box.skipping = true;
      this.box.advance();
    });
    this.el.appendChild(this.skipBtn);
    parent.appendChild(this.el);
    this.bgKey = null;
    this.vars = {};
    this.onCommand = opts.onCommand || null;
  }
  update(dt) {
    if (this.roseShown) this.rose.update(dt);
  }
  setBg(key, instant = false) {
    if (key === this.bgKey) return Promise.resolve();
    this.bgKey = key;
    // 대사 때문에 자동으로 나온 블랑은 장면이 바뀌면 들어간다
    if (this.catAuto) this.showCat(null);
    else if (this.catKey) this.placeCat();
    if (instant) {
      this.bgA.src = assetUrl(key);
      this.bgA.style.opacity = '1';
      this.bgB.style.opacity = '0';
      return Promise.resolve();
    }
    const incoming = this.bgB;
    const outgoing = this.bgA;
    incoming.src = assetUrl(key);
    this.bgA = incoming;
    this.bgB = outgoing;
    incoming.style.zIndex = '1';
    outgoing.style.zIndex = '0';
    return tweens.to({ duration: 500, update: (e) => (incoming.style.opacity = String(e)) }).then(() => (outgoing.style.opacity = '0'));
  }
  async showRose(face, show = true) {
    if (!show) {
      if (!this.roseShown) return;
      this.roseShown = false;
      await tweens.to({ duration: 260, update: (e) => (this.rose.el.style.opacity = String(1 - e)) });
      this.rose.setVisible(false);
      return;
    }
    if (face) this.rose.setFace(face, !this.roseShown);
    if (!this.roseShown) {
      this.roseShown = true;
      this.rose.setVisible(true);
      this.rose.el.style.opacity = '0';
      await tweens.to({ duration: 360, update: (e) => (this.rose.el.style.opacity = String(e)) });
    }
  }
  /** 배경별 블랑 자리(1920×1080 화면 좌표). 없으면 CSS 기본값(오른쪽) */
  placeCat() {
    const P = VN_CAT_POS[this.bgKey];
    const st = this.cat.style;
    if (P) Object.assign(st, { left: P.x - P.size / 2 + 'px', top: P.y - P.size + 'px', width: P.size + 'px', height: P.size + 'px' });
    else st.left = st.top = st.width = st.height = '';
  }
  async showCat(key, auto = false) {
    if (!key) {
      this.catKey = null;
      this.catAuto = false;
      this.cat.classList.add('hidden');
      return;
    }
    this.catKey = key;
    this.catAuto = auto;
    this.placeCat();
    setImg(this.cat, key);
    this.cat.classList.remove('hidden');
  }
  catSpeaking(on) {
    if (on) {
      if (!this.catKey) this.showCat('cat_talk', true);
      else setImg(this.cat, 'cat_talk');
      if (!G.settings.reduceMotion) {
        tweens.to({ duration: 300, ease: Ease.easeOutBack, update: (e) => (this.cat.style.transform = `translateY(${-12 * Math.sin(e * Math.PI)}px)`) });
      }
    } else if (this.catKey) {
      setImg(this.cat, 'cat_idle');
      this.catKey = 'cat_idle';
    }
  }
  /** 로제 대사: 반드시 화면에 보이게(표정이 없으면 지금 표정 그대로) */
  async roseSpeaks(face) {
    if (this.roseShown) {
      if (face) this.rose.setFace(face);
      return;
    }
    await this.showRose(face || this.rose.face || 'rose_idle', true);
  }
  async showCg(key, instant = false) {
    if (key && instant) {
      // 화면이 가려진 동안(암전 등) 바로 바꾼다
      this.cg.src = assetUrl(key);
      this.cg.classList.remove('hidden');
      this.cg.style.opacity = '1';
      return;
    }
    if (!key) {
      await tweens.to({ duration: 500, update: (e) => (this.cg.style.opacity = String(1 - e)) });
      this.cg.classList.add('hidden');
      return;
    }
    // 이미 CG가 떠 있으면 이전 그림을 아래에 남겨 두고 새 그림을 겹쳐 띄운다(크로스페이드)
    let prev = null;
    if (!this.cg.classList.contains('hidden') && this.cg.style.opacity !== '0') {
      prev = this.cg.cloneNode();
      prev.style.opacity = '1';
      this.cg.before(prev);
    }
    this.cg.src = assetUrl(key);
    this.cg.classList.remove('hidden');
    this.cg.style.opacity = '0';
    await tweens.to({ duration: prev ? 1100 : 1400, ease: Ease.easeInOutCubic, update: (e) => (this.cg.style.opacity = String(e)) });
    prev?.remove();
  }
  /**
   * 스크립트 실행. 명령:
   *  {bg} {rose: face|false} {cat: key|false} {cg: key|false} {s, t, f} {t} {choice:[{t, v}], var}
   *  {label} {goto} {if:'var=값', goto} {wait} {sfx} {bgm} {fx} {call}
   */
  /** 씬을 떠날 때: 진행 중인 스크립트를 멈춘다(남은 줄의 효과음·연출이 다음 씬에서 터지지 않게) */
  cancel() {
    this.cancelled = true;
    this.box.skipping = true;
    this.box.advance();
  }

  async run(script, opts = {}) {
    if (!Array.isArray(script) || this.cancelled) return this.vars;
    this.skipBtn.classList.toggle('hidden', !opts.skippable);
    this.box.skipping = false;
    const labels = {};
    script.forEach((c, i) => {
      if (c && c.label) labels[c.label] = i;
    });
    let pc = 0;
    let guard = 0;
    while (pc < script.length && guard++ < 5000) {
      if (this.cancelled) break;
      const c = script[pc++];
      if (!c) continue;
      if (c.end) break;
      if (c.bg) await this.setBg(c.bg, !!c.instant);
      if ('rose' in c) await this.showRose(c.rose || null, !!c.rose);
      if ('cat' in c) await this.showCat(c.cat);
      if ('cg' in c) {
        this.box.hide();
        await this.showCg(c.cg, !!c.instant);
      }
      if (this.cancelled) break;
      if (c.sfx) Audio.sfx(c.sfx);
      if (c.bgm) Audio.playBgm(c.bgm);
      if (c.fx) runFx(c.fx);
      if (c.wait && !this.box.skipping) await wait(c.wait);
      if (c.call && this.onCommand) await this.onCommand(c.call, c);
      if (c.t != null && !c.choice) {
        if (c.s === '로제' || (c.f && !c.s)) await this.roseSpeaks(c.f);
        else if (c.f && this.roseShown) this.rose.setFace(c.f);
        await this.box.say(c.s || '', c.t);
      }
      if (c.choice) {
        const options = c.choice.filter((o) => !o.if || this.check(o.if));
        if (c.t != null && c.s) {
          if (c.s === '로제') await this.roseSpeaks(c.f);
          else if (c.f) this.rose.setFace(c.f);
          await this.box.say(c.s, c.t, { auto: true, autoMs: 10 });
        }
        const idx = await this.box.choose(options, c.s ? undefined : c.t);
        const o = options[idx];
        if (c.var) this.vars[c.var] = o.v ?? idx;
        if (o.goto && o.goto in labels) pc = labels[o.goto] + 1;
        continue;
      }
      if (c.if) {
        if (this.check(c.if) && c.goto in labels) pc = labels[c.goto] + 1;
        continue;
      }
      if (c.goto && c.goto in labels) pc = labels[c.goto] + 1;
    }
    this.box.skipping = false;
    this.skipBtn.classList.add('hidden');
    return this.vars;
  }
  check(cond) {
    const [k, v] = String(cond).split('=');
    if (v === undefined) return !!this.vars[k];
    return String(this.vars[k]) === v;
  }
  destroy() {
    this.box.destroy();
    this.el.remove();
  }
}

// VN 배경별 블랑 자리: 발밑 가운데(x, y)와 크기
const VN_CAT_POS = {
  // 오프닝 입구: 계단 난간 기둥 위에서 내려다본다
  op_entrance: { x: 612, y: 668, size: 250 },
};

function runFx(name) {
  switch (name) {
    case 'flash':
      FX.flash();
      break;
    case 'redflash':
      FX.flash('rgba(195,23,63,.7)');
      break;
    case 'shake':
      FX.shake(16, 420);
      break;
    case 'petals':
      for (let i = 0; i < 4; i++) FX.emit({ x: 200 + i * 500, y: -40, type: 'petal', count: 10, speed: 120, angle: Math.PI / 2, spread: 1.2, gravity: 60, life: 5000, size: 16, drag: 0.2 });
      break;
    case 'sparkle':
      FX.emit({ x: 960, y: 480, type: 'sparkle', count: 40, speed: 500, gravity: 200, life: 1400, size: 14 });
      break;
    default:
      break;
  }
}

/** 단서 확대 연출: 아이템 이미지가 커지며 이름·설명이 나온다. 탭하면 닫힘 */
export async function showClueItem(parent, clueId, info = {}) {
  const el = document.createElement('div');
  el.className = 'clue-zoom';
  el.innerHTML = `
    <div class="clue-zoom-rays"></div>
    <img class="clue-zoom-img" alt="">
    <div class="clue-zoom-card">
      <div class="clue-zoom-label">단서 획득</div>
      <div class="clue-zoom-name"></div>
      <div class="clue-zoom-desc"></div>
      <div class="clue-zoom-hint">탭해서 닫기</div>
    </div>`;
  el.querySelector('img').src = assetUrl(clueId);
  el.querySelector('.clue-zoom-name').textContent = info.name || clueId;
  el.querySelector('.clue-zoom-desc').textContent = info.desc || '';
  if (info.label) el.querySelector('.clue-zoom-label').textContent = info.label;
  parent.appendChild(el);
  Audio.sfx('clue');
  const img = el.querySelector('img');
  const card = el.querySelector('.clue-zoom-card');
  FX.emit({ x: 960, y: 420, type: 'sparkle', count: 30, speed: 600, gravity: 120, life: 1200, size: 14 });
  await tweens.to({
    duration: 700,
    ease: Ease.easeOutBack,
    update: (e) => {
      el.style.opacity = String(Math.min(1, e * 2));
      img.style.transform = `translate(-50%, -50%) scale(${0.2 + 0.8 * e}) rotate(${(1 - e) * -20}deg)`;
      card.style.transform = `translateY(${(1 - e) * 80}px)`;
    },
  });
  await new Promise((resolve) => {
    const close = () => {
      el.removeEventListener('click', close);
      offKey();
      resolve();
    };
    const offKey = on('key', ({ key }) => {
      if (key === ' ' || key === 'Enter' || key === 'Escape') {
        close();
        return true;
      }
      return false;
    });
    el.addEventListener('click', close);
  });
  await tweens.to({ duration: 260, update: (e) => (el.style.opacity = String(1 - e)) });
  el.remove();
}
