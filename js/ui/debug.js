// 디버그 모드(?debug=1): 밤 점프, 칩/트릭/단서 지급, 뒤집힌 카드 값 보기, 강제 승패, 엔딩 바로 보기, VIP 포인트,
// 라운지/사무실 클릭 영역 편집(드래그로 위치·크기 수정 + JSON 출력), 테이블 레일 선/캐릭터 기준선 조정, 로제 표정 정렬.
import * as P from '../logic/progression.js';
import { TRICK_IDS, TRICKS } from '../logic/tricks.js';
import { createRng } from '../core/rng.js';
import { LAYOUT } from './layout.js';
import * as Save from '../core/save.js';
import { toLogical } from '../core/scale.js';
import { placeholderKeys } from '../assets/loader.js';
import { MANIFEST } from '../assets/manifest.js';

export function initDebug(G) {
  window.__HE = G;
  import('../core/audio.js').then((A) => (G.audio = A));
  const root = document.createElement('div');
  root.className = 'dbg';
  root.innerHTML = `
    <button class="dbg-toggle">DEBUG</button>
    <div class="dbg-panel hidden">
      <section><h4>진행</h4>
        <div class="row">밤 점프 <button data-night="1">1</button><button data-night="2">2</button><button data-night="3">3</button><button data-night="4">4</button></div>
        <div class="row"><button data-act="chips">칩 +500</button><button data-act="key">열쇠</button><button data-act="marker">마커 +1</button></div>
        <div class="row">VIP 포인트 <input type="number" class="dbg-vip" value="0" style="width:90px"><button data-act="vip">설정</button></div>
      </section>
      <section><h4>트릭</h4>
        <div class="row"><select class="dbg-trick">${TRICK_IDS.map((id) => `<option value="${id}">${TRICKS[id].name}</option>`).join('')}</select><button data-act="trick">지급</button><button data-act="trick-lv2">Lv2</button><button data-act="all-tricks">전부</button></div>
      </section>
      <section><h4>단서</h4>
        <div class="row">${P.CLUE_IDS.map((id, i) => `<button data-clue="${id}">${i + 1}</button>`).join('')}<button data-act="all-clues">7개</button></div>
      </section>
      <section><h4>테이블</h4>
        <div class="row"><label><input type="checkbox" class="dbg-reveal"> 뒤집힌 카드 값 보기</label></div>
        <div class="row"><button data-force="win">강제 승리</button><button data-force="overkill">오버킬 승리</button><button data-force="lose">강제 패배</button><button data-force="draw">무승부</button></div>
      </section>
      <section><h4>엔딩 바로 보기</h4>
        <div class="row"><button data-ending="bad">BAD</button><button data-ending="normal">NORMAL</button><button data-ending="good">GOOD</button><button data-ending="true">TRUE</button><button data-ending="secret">SECRET</button></div>
      </section>
      <section><h4>클릭 영역 (라운지/사무실)</h4>
        <div class="row"><label><input type="checkbox" class="dbg-hot"> 영역 표시 + 드래그 편집</label></div>
        <textarea class="dbg-json" readonly></textarea>
        <div class="row"><button data-act="copy-json">JSON 복사</button><button data-act="reset-hot">편집 초기화</button></div>
      </section>
      <section><h4>표정 정렬</h4>
        <div class="row"><button data-act="face-align">표정 정렬 도구 열기</button></div>
        <div class="row"><small>기준 표정을 겹쳐 보며 표정별 위치·크기 보정. 결과는 data/rose_offsets.json</small></div>
      </section>
      <section><h4>이미지 상태</h4>
        <div class="row dbg-assets"></div>
      </section>
      <section><h4>테이블 선 · 캐릭터 기준선</h4>
        <div class="row"><label><input type="checkbox" class="dbg-guides"> 기준선 표시</label></div>
        ${['TABLE_LINE:500:1000', 'ROSE_SINK:-100:250', 'ROSE_SIZE:500:1200', 'ROSE_X:500:1400'].map((s) => {
          const [k, a, b] = s.split(':');
          return `<div class="row slider"><span>${k}</span><input type="range" min="${a}" max="${b}" data-layout="${k}" value="${LAYOUT[k]}"><b data-out="${k}">${LAYOUT[k]}</b></div>`;
        }).join('')}
        <textarea class="dbg-layout" readonly></textarea>
        <div class="row"><button data-act="layout-reset">기본값으로</button></div>
      </section>
    </div>`;
  document.body.appendChild(root);
  {
    const ph = placeholderKeys();
    const total = Object.keys(MANIFEST).length;
    root.querySelector('.dbg-assets').innerHTML = `실제 이미지 ${total - ph.length}/${total} · 플레이스홀더 ${ph.length}<br><small>${ph.join(', ') || '없음'}</small>`;
  }
  const panel = root.querySelector('.dbg-panel');
  root.querySelector('.dbg-toggle').addEventListener('click', () => panel.classList.toggle('hidden'));

  const ensureRun = () => {
    if (!G.run) {
      G.run = P.newRun(G.meta);
      G.run.tutorialPending = false;
      P.startNight(G.run, G.meta, createRng());
    }
    return G.run;
  };
  const refresh = () => G.debugTable?.refreshAll?.();

  panel.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const run = G.run;
    if (b.dataset.night) {
      const r = ensureRun();
      r.night = Number(b.dataset.night);
      if (r.night >= 3) r.flags.hasKey = r.flags.hasKey || false;
      r.tutorialPending = false;
      P.startNight(r, G.meta, createRng());
      G.saveRun('night_start');
      G.goto('table');
      return;
    }
    if (b.dataset.clue) {
      const r = ensureRun();
      if (!r.clues.includes(b.dataset.clue)) {
        r.clues.push(b.dataset.clue);
        if (!G.meta.gallery.clues.includes(b.dataset.clue)) G.meta.gallery.clues.push(b.dataset.clue);
        G.saveMeta();
      }
      return;
    }
    if (b.dataset.force) {
      G.debugTable?.debugForce(b.dataset.force);
      return;
    }
    if (b.dataset.ending) {
      const r = ensureRun();
      if (b.dataset.ending === 'true' || b.dataset.ending === 'secret') r.clues = P.CLUE_IDS.slice();
      G.goto('ending', { ending: b.dataset.ending, debug: true });
      return;
    }
    switch (b.dataset.act) {
      case 'face-align':
        import('./faceAlign.js').then((m) => (G.faceAlign = m.openFaceAlign(G)));
        panel.classList.add('hidden');
        break;
      case 'chips':
        ensureRun().chips += 500;
        refresh();
        break;
      case 'key':
        ensureRun().flags.hasKey = true;
        break;
      case 'marker':
        ensureRun().markers++;
        refresh();
        break;
      case 'vip':
        G.meta.vipPoints = Math.max(0, Number(root.querySelector('.dbg-vip').value) || 0);
        G.saveMeta();
        break;
      case 'trick': {
        const r = ensureRun();
        r.hand.push(root.querySelector('.dbg-trick').value);
        refresh();
        break;
      }
      case 'trick-lv2': {
        const r = ensureRun();
        r.trickLevels[root.querySelector('.dbg-trick').value] = 2;
        refresh();
        break;
      }
      case 'all-tricks': {
        const r = ensureRun();
        r.handLimit = 6;
        r.hand = TRICK_IDS.slice(0, 6);
        refresh();
        break;
      }
      case 'all-clues': {
        const r = ensureRun();
        for (const id of P.CLUE_IDS.filter((c) => c !== 'clue_ring')) if (!r.clues.includes(id)) r.clues.push(id);
        break;
      }
      case 'copy-json': {
        const ta = root.querySelector('.dbg-json');
        ta.select();
        try {
          navigator.clipboard?.writeText(ta.value);
        } catch (err) {
          /* 무시 */
        }
        break;
      }
      case 'reset-hot':
        Save.remove('hotspotOverride');
        location.reload();
        break;
      case 'layout-reset':
        Save.remove('layoutOverride');
        location.reload();
        break;
      default:
        break;
    }
  });

  root.querySelector('.dbg-reveal').addEventListener('change', (e) => document.body.classList.toggle('dbg-reveal', e.target.checked));
  root.querySelector('.dbg-guides').addEventListener('change', (e) => {
    document.body.classList.toggle('dbg-guides', e.target.checked);
    G.debugTable?.layout?.();
  });

  // ── 레이아웃 슬라이더 ──
  const layoutOut = root.querySelector('.dbg-layout');
  const writeLayout = () => {
    const vals = { TABLE_LINE: LAYOUT.TABLE_LINE, ROSE_SINK: LAYOUT.ROSE_SINK, ROSE_SIZE: LAYOUT.ROSE_SIZE, ROSE_X: LAYOUT.ROSE_X };
    layoutOut.value = '// js/ui/layout.js 의 LAYOUT에 옮겨 적으세요\n' + Object.entries(vals).map(([k, v]) => `${k}: ${v},`).join('\n');
    Save.store('layoutOverride', vals);
  };
  root.querySelectorAll('[data-layout]').forEach((inp) => {
    inp.addEventListener('input', () => {
      const k = inp.dataset.layout;
      LAYOUT[k] = Number(inp.value);
      root.querySelector(`[data-out="${k}"]`).textContent = inp.value;
      G.debugTable?.layout?.();
      writeLayout();
    });
  });
  writeLayout();

  // ── 클릭 영역 편집 ──
  const hotCb = root.querySelector('.dbg-hot');
  const jsonOut = root.querySelector('.dbg-json');
  const applyHotEdit = () => {
    document.body.classList.toggle('dbg-hotspots', hotCb.checked);
    const scene = G.current;
    if (!scene || !scene.hotspotLayer) return;
    scene.hotspotLayer.querySelectorAll('.hotspot').forEach((h) => enableDrag(h, scene));
    writeJson();
  };
  hotCb.addEventListener('change', applyHotEdit);
  document.addEventListener('scene-change', () => setTimeout(applyHotEdit, 50));

  function writeJson() {
    jsonOut.value = JSON.stringify(G.data.hotspots, null, 1);
  }

  function enableDrag(el, scene) {
    if (el._dbg) return;
    el._dbg = true;
    const handle = document.createElement('div');
    handle.className = 'hot-resize';
    el.appendChild(handle);
    let mode = null;
    let start = null;
    const down = (e) => {
      if (!document.body.classList.contains('dbg-hotspots')) return;
      e.preventDefault();
      e.stopPropagation();
      mode = e.target === handle ? 'resize' : 'move';
      const p = toLogical(e.clientX, e.clientY);
      start = { p, x: parseFloat(el.style.left), y: parseFloat(el.style.top), w: parseFloat(el.style.width), h: parseFloat(el.style.height) };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up, { once: true });
    };
    const box = scene.hotspotLayer.getBoundingClientRect();
    const move = (e) => {
      const p = toLogical(e.clientX, e.clientY);
      const lw = scene.hotspotLayer.offsetWidth;
      const lh = scene.hotspotLayer.offsetHeight;
      const dx = ((p.x - start.p.x) / lw) * 100;
      const dy = ((p.y - start.p.y) / lh) * 100;
      if (mode === 'move') {
        el.style.left = (start.x + dx).toFixed(1) + '%';
        el.style.top = (start.y + dy).toFixed(1) + '%';
      } else {
        el.style.width = Math.max(2, start.w + dx).toFixed(1) + '%';
        el.style.height = Math.max(2, start.h + dy).toFixed(1) + '%';
      }
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      const id = el.dataset.id;
      const list = scene.hotspotKey === 'cat' ? null : G.data.hotspots[scene.hotspotKey];
      const h = list?.find((x) => x.id === id);
      if (h) {
        h.x = Number(parseFloat(el.style.left).toFixed(1));
        h.y = Number(parseFloat(el.style.top).toFixed(1));
        h.w = Number(parseFloat(el.style.width).toFixed(1));
        h.h = Number(parseFloat(el.style.height).toFixed(1));
      } else if (id && id.startsWith('cat') && G.data.hotspots.cat) {
        const n = G.run?.night || 1;
        const c = G.data.hotspots.cat[n];
        if (c) {
          c.x = Number(parseFloat(el.style.left).toFixed(1));
          c.y = Number(parseFloat(el.style.top).toFixed(1));
          c.w = Number(parseFloat(el.style.width).toFixed(1));
          c.h = Number(parseFloat(el.style.height).toFixed(1));
        }
      }
      Save.store('hotspotOverride', G.data.hotspots);
      writeJson();
      void box;
    };
    el.addEventListener('pointerdown', down, true);
  }
}

/** 디버그 모드에서 편집한 클릭 영역(이 브라우저에만 저장)을 반영 */
export function hotspotOverride() {
  return Save.load('hotspotOverride', null);
}
