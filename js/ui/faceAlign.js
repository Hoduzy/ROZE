// 디버그(?debug=1) "표정 정렬" 도구: 표정마다 보정값(offsetX, offsetY, scale)을 눈으로 미세 조정한다.
// - 기준 표정(rose_idle)을 반투명으로 겹쳐 보는 어니언 스킨
// - 표정을 하나씩 넘기며 화살표 키(Shift = 10px)·드래그로 위치, 슬라이더로 크기 조정
// - 바꾼 값은 이 브라우저에 바로 적용(localStorage)되고, 결과 JSON을 data/rose_offsets.json 에 붙여 넣으면 모두에게 반영된다.
import { ROSE_FACES } from '../assets/manifest.js';
import { assetUrl } from '../assets/loader.js';
import * as Save from '../core/save.js';
import { refreshRoseOffsets } from './rose.js';

const BOX = 560;

export function openFaceAlign(G) {
  if (document.querySelector('.fa')) return;
  const data = G.data.roseOffsets || (G.data.roseOffsets = { faces: {} });
  data.faces = data.faces || {};
  const base = data.base || 'rose_idle';
  const size = data.imageSize || 1254;
  const k = BOX / size;
  // 처음 상태(파일 값)를 기억해 두고 "되돌리기"에 쓴다
  const original = JSON.parse(JSON.stringify(data.faces));
  const faces = ROSE_FACES.slice();
  let idx = Math.max(0, faces.indexOf('rose_greet'));
  const get = (f) => {
    const o = data.faces[f] || (data.faces[f] = { offsetX: 0, offsetY: 0, scale: 1 });
    return o;
  };

  const el = document.createElement('div');
  el.className = 'fa';
  el.innerHTML = `
    <div class="fa-stage" style="width:${BOX}px;height:${BOX}px">
      <img class="fa-cur" alt="" draggable="false">
      <img class="fa-onion" alt="" draggable="false">
      <div class="fa-guide fa-guide-v"></div><div class="fa-guide fa-guide-h"></div>
    </div>
    <div class="fa-side">
      <h3>표정 정렬</h3>
      <div class="fa-row"><button data-a="prev">◀</button><select class="fa-sel">${faces.map((f) => `<option value="${f}">${f}</option>`).join('')}</select><button data-a="next">▶</button></div>
      <label class="fa-row"><input type="checkbox" class="fa-on" checked> 어니언 스킨 (기준: ${base})</label>
      <div class="fa-row">투명도 <input type="range" class="fa-op" min="10" max="90" value="45"></div>
      <div class="fa-row">X <b class="fa-x"></b> Y <b class="fa-y"></b></div>
      <div class="fa-row">크기 <input type="range" class="fa-scale" min="0.85" max="1.15" step="0.001"><b class="fa-s"></b></div>
      <p class="fa-help">화살표 키 = 1px, Shift + 화살표 = 10px (원본 이미지 기준) · 그림을 드래그해도 움직인다 · Esc 닫기</p>
      <div class="fa-row"><button data-a="zero">이 표정 0으로</button><button data-a="revert">이 표정 되돌리기</button></div>
      <textarea class="fa-json" readonly></textarea>
      <div class="fa-row"><button data-a="copy">JSON 복사</button><button data-a="clear">저장한 조정 지우기</button><button data-a="close">닫기</button></div>
      <p class="fa-help">복사한 JSON을 data/rose_offsets.json 에 붙여 넣으면 모든 플레이어에게 적용된다.</p>
    </div>`;
  document.body.appendChild(el);
  const $ = (s) => el.querySelector(s);
  const cur = $('.fa-cur');
  const onion = $('.fa-onion');

  const place = (img, f) => {
    const o = get(f);
    img.style.transform = `translate(${o.offsetX * k}px, ${o.offsetY * k}px) scale(${o.scale})`;
  };
  const json = () => {
    const out = { ...data, faces: {} };
    for (const f of Object.keys(data.faces).sort()) {
      const { offsetX, offsetY, scale, manual, measured } = data.faces[f];
      out.faces[f] = { offsetX, offsetY, scale, ...(manual ? { manual: true } : {}), ...(measured ? { measured } : {}) };
    }
    return JSON.stringify(out, null, 2);
  };
  const render = () => {
    const f = faces[idx];
    $('.fa-sel').value = f;
    cur.src = assetUrl(f);
    onion.src = assetUrl(base);
    onion.style.display = $('.fa-on').checked && f !== base ? '' : 'none';
    onion.style.opacity = String($('.fa-op').value / 100);
    place(cur, f);
    place(onion, base);
    const o = get(f);
    $('.fa-x').textContent = o.offsetX.toFixed(1);
    $('.fa-y').textContent = o.offsetY.toFixed(1);
    $('.fa-scale').value = o.scale;
    $('.fa-s').textContent = Number(o.scale).toFixed(3);
    $('.fa-json').value = json();
  };
  const commit = () => {
    const f = faces[idx];
    get(f).manual = true;
    // 이 브라우저에 저장 + 화면의 로제에 바로 적용
    const saved = Save.load('roseOffsetOverride', {}) || {};
    const { offsetX, offsetY, scale } = get(f);
    saved[f] = { offsetX: round(offsetX), offsetY: round(offsetY), scale: round(scale, 4), manual: true };
    Save.store('roseOffsetOverride', saved);
    refreshRoseOffsets();
    render();
  };
  const move = (dx, dy) => {
    const o = get(faces[idx]);
    o.offsetX = round(o.offsetX + dx);
    o.offsetY = round(o.offsetY + dy);
    commit();
  };

  el.addEventListener('click', (e) => {
    const a = e.target.closest('button')?.dataset.a;
    if (!a) return;
    const f = faces[idx];
    if (a === 'prev') idx = (idx + faces.length - 1) % faces.length;
    if (a === 'next') idx = (idx + 1) % faces.length;
    if (a === 'zero') {
      Object.assign(get(f), { offsetX: 0, offsetY: 0, scale: 1 });
      commit();
    }
    if (a === 'revert') {
      data.faces[f] = JSON.parse(JSON.stringify(original[f] || { offsetX: 0, offsetY: 0, scale: 1 }));
      const saved = Save.load('roseOffsetOverride', {}) || {};
      delete saved[f];
      Save.store('roseOffsetOverride', saved);
      refreshRoseOffsets();
    }
    if (a === 'clear') {
      Save.store('roseOffsetOverride', {});
      data.faces = JSON.parse(JSON.stringify(original));
      refreshRoseOffsets();
    }
    if (a === 'copy') {
      const t = $('.fa-json');
      t.select();
      navigator.clipboard?.writeText(t.value).catch(() => document.execCommand('copy'));
    }
    if (a === 'close') return close();
    render();
  });
  $('.fa-sel').addEventListener('change', (e) => {
    idx = faces.indexOf(e.target.value);
    render();
  });
  $('.fa-on').addEventListener('change', render);
  $('.fa-op').addEventListener('input', render);
  $('.fa-scale').addEventListener('input', (e) => {
    get(faces[idx]).scale = round(Number(e.target.value), 4);
    commit();
  });

  // 드래그: 화면 픽셀 → 원본 픽셀
  let drag = null;
  $('.fa-stage').addEventListener('pointerdown', (e) => {
    drag = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  });
  $('.fa-stage').addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = (e.clientX - drag.x) / k;
    const dy = (e.clientY - drag.y) / k;
    if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return;
    drag = { x: e.clientX, y: e.clientY };
    move(dx, dy);
  });
  $('.fa-stage').addEventListener('pointerup', () => (drag = null));

  const onKey = (e) => {
    const step = e.shiftKey ? 10 : 1;
    const map = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (map[e.key] && e.target.tagName !== 'SELECT') move(...map[e.key]);
    else if (e.key === 'Escape') close();
    else if (e.key === 'PageDown' || e.key === ']') {
      idx = (idx + 1) % faces.length;
      render();
    } else if (e.key === 'PageUp' || e.key === '[') {
      idx = (idx + faces.length - 1) % faces.length;
      render();
    } else return;
    // 게임 쪽 키 입력(카메라 등)으로 새지 않게
    e.preventDefault();
    e.stopImmediatePropagation();
  };
  window.addEventListener('keydown', onKey, true);
  function close() {
    window.removeEventListener('keydown', onKey, true);
    el.remove();
  }
  render();
  return { el, close, select: (f) => ((idx = Math.max(0, faces.indexOf(f))), render()), move, render };
}

function round(v, d = 1) {
  return Math.round(v * 10 ** d) / 10 ** d;
}
