// 에셋 로더. manifest의 모든 이미지를 미리 불러오고, 실패하면 게임 그림체(흑백 + 로즈 레드, 굵은 잉크 테두리)의
// 플레이스홀더 SVG를 즉석에서 만든다. 실제 PNG를 넣으면 코드 수정 없이 그대로 쓰인다.
import { MANIFEST, KEY_GROUP } from './manifest.js';

const INK = '#111111';
const PAPER = '#f3ead8';
const ROSE = '#c3173f';
const WINE = '#6e1028';
const WINE2 = '#8c1c39';
const GOLD = '#d4a63a';
const FELT = '#173029';

const assets = {};

export function getAsset(key) {
  return assets[key] || { url: placeholderFor(key), placeholder: true };
}
export function assetUrl(key) {
  return getAsset(key).url;
}
export function isPlaceholder(key) {
  return getAsset(key).placeholder;
}
/**
 * <img>에 에셋을 건다. 표시 중에 로딩이 실패해도(경로 오타, 대소문자 등) 빈칸 대신 플레이스홀더를 보여 주고
 * 콘솔에 경로를 경고로 남긴다.
 */
export function setImg(img, key) {
  const url = assetUrl(key);
  img.dataset.asset = key;
  img.onerror = () => {
    if (img.dataset.asset !== key) return;
    const ph = placeholderFor(key);
    if (img.src === ph) return;
    console.warn(`[HOUSE EDGE] 이미지 표시 실패: ${MANIFEST[key] || key} → 플레이스홀더로 대신 그린다`);
    img.src = ph;
  };
  if (img.getAttribute('src') !== url) img.src = url;
  return img;
}

export function placeholderKeys() {
  return Object.keys(MANIFEST).filter((k) => isPlaceholder(k));
}

function svgUrl(svg) {
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

function loadImage(url, timeout = 10000) {
  return new Promise((resolve) => {
    const img = new Image();
    let done = false;
    const finish = (ok) => {
      if (done) return;
      done = true;
      clearTimeout(t);
      resolve(ok ? img : null);
    };
    const t = setTimeout(() => finish(false), timeout);
    img.onload = () => finish(img.naturalWidth > 0);
    img.onerror = () => finish(false);
    img.decoding = 'async';
    img.src = url;
  });
}

/** 모든 이미지를 불러온다. onProgress(0~1) */
export async function loadAll(onProgress = () => {}) {
  const keys = Object.keys(MANIFEST);
  let done = 0;
  const queue = keys.slice();
  const worker = async () => {
    while (queue.length) {
      const key = queue.shift();
      const img = await loadImage(MANIFEST[key]);
      if (img) {
        assets[key] = { url: MANIFEST[key], placeholder: false, img };
      } else {
        assets[key] = { url: placeholderFor(key), placeholder: true };
        console.warn(`[HOUSE EDGE] 이미지를 불러오지 못했다: ${MANIFEST[key]} (키 ${key}) → 플레이스홀더로 대신 그린다`);
      }
      done++;
      onProgress(done / keys.length);
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  // 플레이스홀더 디코딩도 미리 해 둔다(첫 표시 때 깜빡임 방지)
  await Promise.all(
    keys
      .filter((k) => assets[k].placeholder)
      .map((k) => loadImage(assets[k].url, 4000).then((img) => (assets[k].img = img)))
  );
  return assets;
}

// ───────────────────────── 플레이스홀더 생성 ─────────────────────────

const cache = {};
export function placeholderFor(key) {
  if (cache[key]) return cache[key];
  const group = KEY_GROUP[key];
  let svg;
  if (group === 'char') svg = roseSvg(key);
  else if (group === 'cat') svg = catSvg(key);
  else if (key === 'table') svg = tableSvg();
  else if (group === 'bg') svg = bgSvg(key);
  else if (group === 'cg') svg = cgSvg(key);
  else if (key === 'card_back') svg = cardBackSvg();
  else if (key === 'chip') svg = chipSvg();
  else if (key === 'emblem') svg = emblemSvg();
  else if (key === 'hands') svg = handsSvg();
  else if (group === 'trick') svg = iconSvg(key, TRICK_ICON[key]);
  else if (group === 'clue') svg = iconSvg(key, CLUE_ICON[key]);
  else svg = iconSvg(key, { sym: '?', name: key, color: INK });
  cache[key] = svgUrl(svg);
  return cache[key];
}

const halftone = (id, color, op = 0.22, step = 18, r = 3) => `
  <pattern id="${id}" width="${step}" height="${step}" patternUnits="userSpaceOnUse">
    <circle cx="${step / 4}" cy="${step / 4}" r="${r}" fill="${color}" opacity="${op}"/>
    <circle cx="${(step * 3) / 4}" cy="${(step * 3) / 4}" r="${r}" fill="${color}" opacity="${op}"/>
  </pattern>`;

const roseGlyph = (cx, cy, s, fill = ROSE, stroke = INK) => `
  <g transform="translate(${cx} ${cy}) scale(${s})">
    <path d="M-34 30 C-60 -6 -40 -48 0 -52 C40 -48 60 -6 34 30 C20 46 -20 46 -34 30Z" fill="${fill}" stroke="${stroke}" stroke-width="7" stroke-linejoin="round"/>
    <path d="M-18 4 C-22 -22 18 -30 20 -6 C22 12 0 20 -8 8 C-14 -2 -2 -12 6 -6" fill="none" stroke="${stroke}" stroke-width="6" stroke-linecap="round"/>
    <path d="M0 44 L0 92" stroke="${stroke}" stroke-width="8" stroke-linecap="round"/>
    <path d="M0 70 C-26 56 -40 66 -44 76 C-26 84 -10 80 0 70Z" fill="${stroke}"/>
    <path d="M0 62 C22 48 38 54 42 64 C26 74 10 72 0 62Z" fill="${stroke}"/>
  </g>`;

// ── 로제 ──
const FACE_LABEL = {
  rose_greet: '인사', rose_idle: '평소', rose_tease: '놀림', rose_think: '고민', rose_decide: '결정',
  rose_gift: '선물', rose_impressed: '감탄', rose_warning: '경고', rose_cheat: '눈감아줌', rose_houserule: '하우스 룰',
  rose_blackjack: '블랙잭', rose_win: '승리', rose_lose: '패배(쿨)', rose_clue: '무심', rose_true: '진심',
};

function faceFeatures(key) {
  const L = 452, R = 572, EY = 318, MY = 404;
  const sw = (w) => `stroke="${PAPER}" stroke-width="${w}" stroke-linecap="round" fill="none"`;
  const st = sw(11);
  const fill = `fill="${PAPER}"`;
  const lid = (x, tilt = 0) => `<path d="M${x - 30} ${EY + tilt} Q${x} ${EY - 12} ${x + 30} ${EY - tilt}" ${st}/><path d="M${x - 22} ${EY + 8} Q${x} ${EY + 16} ${x + 22} ${EY + 8}" ${sw(7)}/>`;
  const happy = (x) => `<path d="M${x - 28} ${EY + 8} Q${x} ${EY - 22} ${x + 28} ${EY + 8}" ${st}/>`;
  const closed = (x) => `<path d="M${x - 28} ${EY} Q${x} ${EY + 18} ${x + 28} ${EY}" ${st}/>`;
  const round = (x, px = 0) => `<ellipse cx="${x}" cy="${EY}" rx="24" ry="28" ${fill} stroke="${INK}" stroke-width="5"/><circle cx="${x + px}" cy="${EY + 4}" r="11" fill="${INK}"/>`;
  const sharp = (x, dir) => `<path d="M${x - 30} ${EY - dir * 10} L${x + 30} ${EY + dir * 10}" ${st}/><circle cx="${x}" cy="${EY + 12}" r="8" ${fill}/>`;
  const narrow = (x) => `<path d="M${x - 30} ${EY + 4} L${x + 30} ${EY + 4}" ${st}/><path d="M${x - 30} ${EY - 26} L${x + 30} ${EY - 14 * (x < 512 ? -1 : 1) - 20}" ${sw(8)}/>`;
  const smile = `<path d="M${MY + 64} ${MY} Q512 ${MY + 30} ${MY + 152} ${MY}" ${st}/>`;
  const smirk = `<path d="M482 ${MY + 6} Q520 ${MY + 22} 552 ${MY - 8}" ${st}/>`;
  const flat = `<path d="M488 ${MY + 6} L536 ${MY + 6}" ${st}/>`;
  const oMouth = `<ellipse cx="512" cy="${MY + 8}" rx="13" ry="17" ${fill} stroke="${INK}" stroke-width="5"/>`;
  const wide = `<path d="M470 ${MY - 4} Q512 ${MY + 44} 554 ${MY - 4} Z" ${fill} stroke="${INK}" stroke-width="5"/>`;
  const blush = `<path d="M408 372 l18 -10 M424 380 l18 -10 M582 372 l18 -10 M598 380 l18 -10" stroke="${ROSE}" stroke-width="8" stroke-linecap="round"/>`;
  const sparkle = (x, y, s = 1) => `<path transform="translate(${x} ${y}) scale(${s})" d="M0 -40 L9 -9 L40 0 L9 9 L0 40 L-9 9 L-40 0 L-9 -9Z" fill="${GOLD}" stroke="${INK}" stroke-width="5"/>`;
  const hand = (x, y) => `<g transform="translate(${x} ${y})"><path d="M-40 40 C-50 0 -30 -30 0 -34 C30 -30 44 -6 40 30 Z" fill="${WINE2}" stroke="${INK}" stroke-width="9"/></g>`;
  switch (key) {
    case 'rose_greet': return happy(L) + happy(R) + smile + `<g transform="rotate(-12 760 520)">${hand(760, 520)}</g>`;
    case 'rose_idle': return lid(L) + lid(R) + smirk;
    case 'rose_tease': return lid(L) + happy(R) + smirk + `<path d="M${L - 30} ${EY - 40} Q${L} ${EY - 52} ${L + 30} ${EY - 40}" ${sw(8)}/>` + `<path d="M548 ${MY - 4} q6 18 -4 26" stroke="${ROSE}" stroke-width="9" fill="none" stroke-linecap="round"/>`;
    case 'rose_think': return round(L, 10) + round(R, 10) + flat + hand(560, 470) + `<text x="700" y="250" font-size="90" font-weight="900" fill="${PAPER}" stroke="${INK}" stroke-width="5" font-family="Georgia,serif">…</text>`;
    case 'rose_decide': return sharp(L, 1) + sharp(R, -1) + smirk;
    case 'rose_gift': return happy(L) + happy(R) + smile + `<g transform="translate(700 560) rotate(14)"><rect x="-46" y="-66" width="92" height="132" rx="10" fill="${PAPER}" stroke="${INK}" stroke-width="8"/><text x="0" y="18" text-anchor="middle" font-size="56" fill="${ROSE}" font-family="Georgia,serif">♥</text></g>`;
    case 'rose_impressed': return round(L) + round(R) + oMouth + sparkle(300, 220, 0.8);
    case 'rose_warning': return narrow(L) + narrow(R) + flat + `<text x="300" y="250" font-size="110" font-weight="900" fill="${ROSE}" stroke="${INK}" stroke-width="6" font-family="Arial Black,sans-serif">!</text>`;
    case 'rose_cheat': return closed(L) + lid(R) + smirk + `<path d="M612 380 L612 470" stroke="${WINE2}" stroke-width="26" stroke-linecap="round"/><path d="M612 380 L612 470" stroke="${INK}" stroke-width="6" stroke-linecap="round" opacity=".6"/>`;
    case 'rose_houserule': return sharp(L, 1) + sharp(R, -1) + smirk + hand(770, 420) + `<path d="M820 340 l30 -30 M840 380 l44 -8 M800 320 l6 -40" stroke="${GOLD}" stroke-width="10" stroke-linecap="round"/>`;
    case 'rose_blackjack': return closed(L) + closed(R) + wide + sparkle(260, 200) + sparkle(780, 240, 0.7);
    case 'rose_win': return lid(L, 4) + lid(R, 4) + wide + sparkle(760, 200, 0.7);
    case 'rose_lose': return closed(L) + closed(R) + smirk + `<path d="M330 600 q-30 -40 -10 -80 M694 600 q30 -40 10 -80" stroke="${PAPER}" stroke-width="8" fill="none" stroke-linecap="round"/>`;
    case 'rose_clue': return `<path d="M${L - 26} ${EY} L${L + 26} ${EY}" ${st}/><circle cx="${L + 18}" cy="${EY + 6}" r="8" ${fill}/><path d="M${R - 26} ${EY} L${R + 26} ${EY}" ${st}/><circle cx="${R + 18}" cy="${EY + 6}" r="8" ${fill}/>` + flat;
    case 'rose_true': return happy(L) + happy(R) + `<path d="M486 ${MY + 2} Q512 ${MY + 18} 538 ${MY + 2}" ${st}/>` + blush;
    default: return lid(L) + lid(R) + smirk;
  }
}

function roseSvg(key) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">
  <defs>${halftone('ht', INK, 0.28, 20, 3.2)}</defs>
  <g stroke="${INK}" stroke-width="14" stroke-linejoin="round">
    <path d="M512 92 C300 92 250 300 262 470 C270 610 226 720 196 812 L828 812 C798 720 754 610 762 470 C774 300 724 92 512 92Z" fill="${WINE}"/>
    <path d="M300 640 C330 600 410 584 452 574 L572 574 C614 584 694 600 724 640 C770 720 760 860 740 1024 L284 1024 C264 860 254 720 300 640Z" fill="${WINE}"/>
    <path d="M446 470 L446 586 Q512 640 578 586 L578 470Z" fill="${WINE2}"/>
    <ellipse cx="512" cy="336" rx="124" ry="152" fill="${WINE2}"/>
    <path d="M388 310 C392 190 470 160 520 164 C600 168 650 220 640 330 C610 262 560 236 512 232 C470 250 420 270 388 310Z" fill="${WINE}"/>
    <path d="M396 300 C350 420 360 560 330 690 C320 740 300 800 280 860" fill="none" stroke-width="40" stroke="${WINE}"/>
    <path d="M628 300 C674 420 664 560 694 690 C704 740 724 800 744 860" fill="none" stroke-width="40" stroke="${WINE}"/>
    <path d="M420 640 Q512 760 604 640" fill="none" stroke-width="10"/>
  </g>
  <path d="M300 640 C330 600 410 584 452 574 L572 574 C614 584 694 600 724 640 C770 720 760 860 740 1024 L284 1024 C264 860 254 720 300 640Z" fill="url(#ht)"/>
  ${roseGlyph(640, 196, 0.9)}
  ${faceFeatures(key)}
  <rect x="332" y="700" width="360" height="84" rx="18" fill="${INK}" stroke="${PAPER}" stroke-width="5"/>
  <text x="512" y="738" text-anchor="middle" font-size="30" font-weight="700" fill="${PAPER}" font-family="Arial,sans-serif">${key}</text>
  <text x="512" y="772" text-anchor="middle" font-size="26" fill="${ROSE}" font-family="sans-serif">${FACE_LABEL[key] || ''}</text>
</svg>`;
}

// ── 블랑(흰 고양이) ──
function catSvg(key) {
  const talk = key === 'cat_talk';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">
  <g stroke="${INK}" stroke-width="16" stroke-linejoin="round" stroke-linecap="round">
    <path d="M690 880 C860 880 900 760 830 690 C790 650 740 690 770 730" fill="none" stroke-width="44"/>
    <path d="M690 880 C860 880 900 760 830 690 C790 650 740 690 770 730" fill="none" stroke="${PAPER}" stroke-width="20"/>
    <path d="M330 900 C300 760 330 600 420 540 L620 540 C710 600 740 760 700 900Z" fill="${PAPER}"/>
    <path d="M360 330 L340 170 L450 260Z M664 330 L684 170 L574 260Z" fill="${PAPER}"/>
    <ellipse cx="512" cy="380" rx="190" ry="160" fill="${PAPER}"/>
    <path d="M370 210 L380 280 M654 210 L644 280" stroke="${ROSE}" stroke-width="14"/>
    <path d="M400 900 L400 830 M620 900 L620 830" stroke-width="12"/>
  </g>
  <g fill="${INK}">
    <ellipse cx="440" cy="370" rx="${talk ? 18 : 22}" ry="${talk ? 8 : 26}"/>
    <ellipse cx="584" cy="370" rx="${talk ? 18 : 22}" ry="${talk ? 8 : 26}"/>
    <path d="M498 420 L526 420 L512 436Z"/>
  </g>
  ${talk ? `<path d="M486 450 Q512 492 538 450 Z" fill="${ROSE}" stroke="${INK}" stroke-width="8"/><path d="M760 250 q40 -10 60 -50 M780 300 q50 0 80 -30" stroke="${INK}" stroke-width="12" fill="none" stroke-linecap="round"/>`
    : `<path d="M478 450 Q495 466 512 446 Q529 466 546 450" stroke="${INK}" stroke-width="8" fill="none" stroke-linecap="round"/>`}
  <path d="M330 420 L230 400 M330 444 L236 456 M694 420 L794 400 M694 444 L788 456" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>
  <path d="M440 560 Q512 600 584 560" stroke="${ROSE}" stroke-width="18" fill="none"/>
  <circle cx="512" cy="600" r="18" fill="${GOLD}" stroke="${INK}" stroke-width="6"/>
  <rect x="362" y="940" width="300" height="64" rx="16" fill="${INK}"/>
  <text x="512" y="984" text-anchor="middle" font-size="34" fill="${PAPER}" font-family="Arial,sans-serif">${key}</text>
</svg>`;
}

// ── 테이블 ── (위 55%는 투명, 레일 선이 y=563 일직선)
function tableSvg() {
  const rail = 563;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1536 1024" width="1536" height="1024" preserveAspectRatio="none">
  <defs>${halftone('fd', '#000', 0.25, 14, 2.4)}
    <linearGradient id="rl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f0cf6a"/><stop offset=".5" stop-color="${GOLD}"/><stop offset="1" stop-color="#8a6420"/></linearGradient></defs>
  <rect x="0" y="${rail}" width="1536" height="${1024 - rail}" fill="${FELT}"/>
  <rect x="0" y="${rail}" width="1536" height="${1024 - rail}" fill="url(#fd)"/>
  <path d="M168 1024 Q768 690 1368 1024" fill="none" stroke="${GOLD}" stroke-width="5" opacity=".55"/>
  <path d="M300 1024 Q768 780 1236 1024" fill="none" stroke="${GOLD}" stroke-width="3" stroke-dasharray="14 12" opacity=".45"/>
  <text x="768" y="${rail + 150}" text-anchor="middle" font-size="40" letter-spacing="18" fill="${GOLD}" opacity=".35" font-family="Georgia,serif">LA VIE EN ROSE</text>
  <rect x="-10" y="${rail - 16}" width="1556" height="40" fill="url(#rl)" stroke="${INK}" stroke-width="8"/>
  <rect x="-10" y="${rail + 24}" width="1556" height="14" fill="#3a1d10" stroke="${INK}" stroke-width="4"/>
</svg>`;
}

// ── 배경 ──
const BG_DEF = {
  bg_room: { base: '#2a2326', dot: '#000', label: 'VIP ROOM' },
  bg_lounge: { base: '#2c2528', dot: '#000', label: 'VIP LOUNGE' },
  bg_office: { base: '#262427', dot: '#000', label: "OWNER'S OFFICE" },
  bg_balcony: { base: '#1d2128', dot: '#000', label: 'BALCONY' },
  op_alley: { base: '#1c1d21', dot: '#000', label: 'ALLEY' },
  op_entrance: { base: '#241c1f', dot: '#000', label: 'ENTRANCE' },
  key_art: { base: '#1a1416', dot: '#000', label: 'HOUSE EDGE' },
};

function bgFurniture(key) {
  const K = INK;
  const p = (x) => (x / 100) * 1536;
  const q = (y) => (y / 100) * 1024;
  const rect = (x, y, w, h, fill = K, extra = '') => `<rect x="${p(x)}" y="${q(y)}" width="${p(w)}" height="${q(h)}" fill="${fill}" ${extra}/>`;
  switch (key) {
    case 'bg_room':
      return `
      <path d="M0 0 L240 0 Q200 400 260 1024 L0 1024Z M1536 0 L1296 0 Q1336 400 1276 1024 L1536 1024Z" fill="${WINE}" stroke="${K}" stroke-width="10"/>
      <g transform="translate(768 90)" stroke="${K}" stroke-width="8" fill="none">
        <path d="M0 -90 L0 30"/><path d="M-200 60 Q0 170 200 60"/><path d="M-130 110 Q0 200 130 110"/>
        ${[-200, -130, -60, 0, 60, 130, 200].map((x) => `<path d="M${x} ${70 + Math.abs(x) * -0.1} l0 60" stroke="${GOLD}"/>`).join('')}
      </g>
      ${rect(28, 30, 14, 40, '#1f1a1c', `stroke="${K}" stroke-width="8"`)}${rect(58, 30, 14, 40, '#1f1a1c', `stroke="${K}" stroke-width="8"`)}
      ${roseGlyph(768, 420, 1.4, WINE2)}
      <path d="M0 760 L1536 760" stroke="${K}" stroke-width="10"/>`;
    case 'bg_lounge':
      return `
      ${rect(1, 38, 17, 54, '#1b1517', `stroke="${K}" stroke-width="10"`)}
      ${rect(1, 34, 17, 6, WINE, `stroke="${K}" stroke-width="8"`)}
      <g fill="${PAPER}" opacity=".5">${[3, 6, 9, 12, 15].map((x) => `<rect x="${p(x)}" y="${q(16)}" width="16" height="70" rx="6"/>`).join('')}</g>
      <path d="M${p(2)} ${q(14)} L${p(17)} ${q(14)} M${p(2)} ${q(26)} L${p(17)} ${q(26)}" stroke="${K}" stroke-width="10"/>
      <ellipse cx="${p(9)}" cy="${q(56)}" rx="${p(3)}" ry="${q(12)}" fill="${K}" opacity=".85"/><circle cx="${p(9)}" cy="${q(41)}" r="${p(2.4)}" fill="${K}" opacity=".85"/>
      ${rect(19, 36, 10, 52, '#2a2024', `stroke="${K}" stroke-width="10" rx="18"`)}
      ${rect(20.5, 44, 7, 12, PAPER, `stroke="${K}" stroke-width="8"`)}
      <text x="${p(24)}" y="${q(53)}" text-anchor="middle" font-size="44" fill="${ROSE}" font-family="Georgia,serif">7 7 7</text>
      ${rect(21, 38, 6, 4, ROSE, `stroke="${K}" stroke-width="6"`)}
      <ellipse cx="${p(38)}" cy="${q(68)}" rx="${p(8.5)}" ry="${q(8)}" fill="#163027" stroke="${K}" stroke-width="10"/>
      <ellipse cx="${p(38)}" cy="${q(66)}" rx="${p(4)}" ry="${q(4)}" fill="${WINE}" stroke="${K}" stroke-width="8"/>
      <path d="M${p(31)} ${q(76)} L${p(31)} ${q(90)} M${p(45)} ${q(76)} L${p(45)} ${q(90)}" stroke="${K}" stroke-width="16"/>
      ${rect(48, 56, 12, 32, '#21191c', `stroke="${K}" stroke-width="10"`)}
      ${rect(47, 52, 14, 5, GOLD, `stroke="${K}" stroke-width="8"`)}
      <rect x="${p(51)}" y="${q(46)}" width="${p(5)}" height="${q(6)}" fill="${PAPER}" stroke="${K}" stroke-width="6" transform="rotate(-6 ${p(53)} ${q(49)})"/>
      ${rect(62, 18, 9, 22, '#1a1416', `stroke="${GOLD}" stroke-width="14"`)}
      <circle cx="${p(66.5)}" cy="${q(27)}" r="${p(1.8)}" fill="${PAPER}" opacity=".4"/><rect x="${p(64)}" y="${q(30)}" width="${p(5)}" height="${q(8)}" fill="${PAPER}" opacity=".3"/>
      ${rect(73, 26, 12, 64, '#3a1a22', `stroke="${K}" stroke-width="12"`)}
      <circle cx="${p(83)}" cy="${q(60)}" r="10" fill="${GOLD}" stroke="${K}" stroke-width="5"/>
      <text x="${p(79)}" y="${q(36)}" text-anchor="middle" font-size="26" fill="${GOLD}" font-family="Georgia,serif">PRIVATE</text>
      ${rect(87, 10, 12, 72, '#2a3442', `stroke="${K}" stroke-width="12"`)}
      <path d="M${p(93)} ${q(10)} L${p(93)} ${q(82)} M${p(87)} ${q(46)} L${p(99)} ${q(46)}" stroke="${K}" stroke-width="10"/>
      <g stroke="#9fb3c8" stroke-width="3" opacity=".5">${[0, 1, 2, 3, 4, 5, 6].map((i) => `<path d="M${p(88 + i * 1.6)} ${q(14 + (i % 3) * 9)} l-12 40"/>`).join('')}</g>
      <path d="M0 ${q(92)} L1536 ${q(92)}" stroke="${K}" stroke-width="10"/>`;
    case 'bg_office':
      return `
      ${rect(4, 14, 20, 56, '#1e1a1c', `stroke="${K}" stroke-width="10"`)}
      ${[26, 40, 54].map((y) => `<path d="M${p(4)} ${q(y)} L${p(24)} ${q(y)}" stroke="${K}" stroke-width="10"/>`).join('')}
      <g fill="${WINE}" stroke="${K}" stroke-width="5">${[5, 7, 9, 13, 16, 19].map((x, i) => `<rect x="${p(x)}" y="${q(16 + (i % 2) * 14)}" width="${p(1.6)}" height="${q(9)}"/>`).join('')}</g>
      ${rect(28, 50, 32, 8, '#3a2418', `stroke="${K}" stroke-width="10"`)}
      ${rect(30, 58, 28, 32, '#2a1a14', `stroke="${K}" stroke-width="10"`)}
      ${rect(35, 72, 18, 14, '#3a2418', `stroke="${K}" stroke-width="8"`)}
      <circle cx="${p(44)}" cy="${q(79)}" r="9" fill="${GOLD}" stroke="${K}" stroke-width="4"/>
      <rect x="${p(40)}" y="${q(46)}" width="${p(8)}" height="${q(5)}" fill="${PAPER}" stroke="${K}" stroke-width="6" transform="rotate(4 ${p(44)} ${q(48)})"/>
      ${rect(70, 50, 16, 40, '#2b2d30', `stroke="${K}" stroke-width="12"`)}
      <circle cx="${p(78)}" cy="${q(68)}" r="${p(3.2)}" fill="#55585c" stroke="${K}" stroke-width="10"/>
      <path d="M${p(78)} ${q(68)} l${p(2.4)} 0" stroke="${GOLD}" stroke-width="10"/>
      ${rect(38, 10, 24, 30, '#1a2230', `stroke="${K}" stroke-width="12"`)}
      ${roseGlyph(p(78), q(30), 0.9, WINE2)}
      <path d="M0 ${q(90)} L1536 ${q(90)}" stroke="${K}" stroke-width="10"/>`;
    case 'bg_balcony':
      return `
      <circle cx="1180" cy="200" r="90" fill="${PAPER}" opacity=".9" stroke="${K}" stroke-width="10"/>
      <path d="M0 620 L80 620 L80 460 L180 460 L180 560 L260 560 L260 380 L380 380 L380 600 L470 600 L470 500 L560 500 L560 640 L700 640 L700 420 L800 420 L800 580 L900 580 L900 470 L1010 470 L1010 620 L1130 620 L1130 520 L1240 520 L1240 640 L1360 640 L1360 440 L1460 440 L1460 620 L1536 620 L1536 760 L0 760Z" fill="#0d0f13" stroke="${K}" stroke-width="6"/>
      <g fill="${GOLD}" opacity=".55">${Array.from({ length: 40 }, (_, i) => `<rect x="${(i * 131) % 1500 + 20}" y="${470 + ((i * 53) % 220)}" width="10" height="14"/>`).join('')}</g>
      <rect x="0" y="760" width="1536" height="264" fill="#18161a" stroke="${K}" stroke-width="10"/>
      <path d="M0 700 L1536 700" stroke="${K}" stroke-width="22"/>
      ${Array.from({ length: 25 }, (_, i) => `<path d="M${i * 64 + 10} 700 L${i * 64 + 10} 900" stroke="${K}" stroke-width="12"/>`).join('')}
      <g stroke="#9fb3c8" stroke-width="3" opacity=".35">${Array.from({ length: 50 }, (_, i) => `<path d="M${(i * 97) % 1536} ${(i * 61) % 700} l-14 50"/>`).join('')}</g>`;
    case 'op_alley':
      return `
      <path d="M0 0 L420 140 L420 860 L0 1024Z" fill="#141416" stroke="${K}" stroke-width="10"/>
      <path d="M1536 0 L1116 140 L1116 860 L1536 1024Z" fill="#141416" stroke="${K}" stroke-width="10"/>
      <rect x="420" y="140" width="696" height="720" fill="#1f2026"/>
      <path d="M0 1024 L420 860 L1116 860 L1536 1024Z" fill="#0f0f12"/>
      <ellipse cx="760" cy="940" rx="220" ry="26" fill="#3a3f4a" opacity=".6"/>
      <rect x="140" y="240" width="160" height="60" fill="${ROSE}" opacity=".75" stroke="${K}" stroke-width="6" transform="skewY(18)"/>
      <g stroke="#9fb3c8" stroke-width="3" opacity=".45">${Array.from({ length: 70 }, (_, i) => `<path d="M${(i * 89) % 1536} ${(i * 47) % 960} l-12 46"/>`).join('')}</g>`;
    case 'op_entrance':
      return `
      <rect x="520" y="200" width="496" height="700" fill="#2a0f18" stroke="${K}" stroke-width="14"/>
      <rect x="560" y="240" width="200" height="640" fill="#3a1a22" stroke="${K}" stroke-width="8"/>
      <rect x="776" y="240" width="200" height="640" fill="#3a1a22" stroke="${K}" stroke-width="8"/>
      ${roseGlyph(768, 470, 1.2)}
      <text x="768" y="150" text-anchor="middle" font-size="64" font-style="italic" fill="${ROSE}" stroke="${K}" stroke-width="3" font-family="Georgia,serif">La Vie en Rose</text>
      <path d="M0 900 L1536 900" stroke="${K}" stroke-width="10"/>
      <g stroke="#9fb3c8" stroke-width="3" opacity=".35">${Array.from({ length: 50 }, (_, i) => `<path d="M${(i * 97) % 1536} ${(i * 61) % 900} l-12 46"/>`).join('')}</g>`;
    case 'key_art':
      return `
      <g transform="translate(768 560)">
        ${[-3, -2, -1, 0, 1, 2, 3].map((i) => `<g transform="rotate(${i * 12}) translate(0 -260)"><rect x="-90" y="-130" width="180" height="260" rx="14" fill="${i % 2 ? PAPER : WINE}" stroke="${K}" stroke-width="10"/><text x="0" y="30" text-anchor="middle" font-size="110" fill="${i % 2 ? ROSE : PAPER}" font-family="Georgia,serif">${['♠', '♥', '♦', '♣', '♥', '♦', '♠'][i + 3]}</text></g>`).join('')}
      </g>
      ${roseGlyph(768, 600, 2.6)}`;
    default:
      return '';
  }
}

function bgSvg(key) {
  const d = BG_DEF[key] || { base: '#222', dot: '#000', label: key };
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1536 1024" width="1536" height="1024" preserveAspectRatio="xMidYMid slice">
  <defs>${halftone('ht', '#ffffff', 0.05, 22, 3.4)}${halftone('ht2', '#000000', 0.35, 12, 2.2)}</defs>
  <rect width="1536" height="1024" fill="${d.base}"/>
  <rect width="1536" height="1024" fill="url(#ht)"/>
  ${bgFurniture(key)}
  <rect y="824" width="1536" height="200" fill="url(#ht2)"/>
  <text x="1500" y="1000" text-anchor="end" font-size="26" fill="${PAPER}" opacity=".35" font-family="Arial,sans-serif">${key}.png (placeholder)</text>
</svg>`;
}

// ── 엔딩 CG ──
const CG_DEF = {
  end_contract: { title: '전속 딜러 계약', sub: 'BAD END', art: () => `
    <g transform="translate(768 500) rotate(-6)"><rect x="-300" y="-360" width="600" height="720" fill="${PAPER}" stroke="${INK}" stroke-width="14"/>
    ${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => `<path d="M-230 ${-260 + i * 56} L${150 - (i % 3) * 60} ${-260 + i * 56}" stroke="${INK}" stroke-width="10" opacity=".5"/>`).join('')}
    <path d="M-230 240 L120 240" stroke="${INK}" stroke-width="8"/>${roseGlyph(190, 230, 1.0)}</g>
    <path d="M380 880 L700 640" stroke="${INK}" stroke-width="26" stroke-linecap="round"/><path d="M700 640 L730 616" stroke="${GOLD}" stroke-width="18" stroke-linecap="round"/>` },
  end_freedom: { title: '자유', sub: 'NORMAL END', art: () => `
    <rect x="560" y="160" width="416" height="760" fill="#e8dcc2" stroke="${INK}" stroke-width="14"/>
    <path d="M560 160 L420 230 L420 980 L560 920Z" fill="#3a1a22" stroke="${INK}" stroke-width="12"/>
    <ellipse cx="768" cy="700" rx="60" ry="200" fill="${INK}"/><circle cx="768" cy="470" r="60" fill="${INK}"/>
    <g stroke="#9fb3c8" stroke-width="4" opacity=".4">${Array.from({ length: 40 }, (_, i) => `<path d="M${(i * 97) % 1536} ${(i * 61) % 1000} l-12 46"/>`).join('')}</g>` },
  end_stay: { title: '단골 손님', sub: 'GOOD END', art: () => `
    <rect x="420" y="560" width="700" height="60" fill="${GOLD}" stroke="${INK}" stroke-width="12"/>
    <rect x="640" y="440" width="260" height="120" fill="${PAPER}" stroke="${INK}" stroke-width="10"/><text x="770" y="520" text-anchor="middle" font-size="50" fill="${ROSE}" font-family="Georgia,serif">RESERVED</text>
    <path d="M520 560 L540 400 L600 400 L620 560Z M920 560 L940 400 L1000 400 L1020 560Z" fill="none" stroke="${INK}" stroke-width="12"/>
    ${roseGlyph(560, 330, 0.8)}` },
  end_true: { title: '라비앙로즈', sub: 'TRUE END', art: () => `
    ${Array.from({ length: 26 }, (_, i) => `<ellipse cx="${(i * 173) % 1500 + 20}" cy="${(i * 97) % 960 + 30}" rx="26" ry="14" fill="${ROSE}" stroke="${INK}" stroke-width="5" transform="rotate(${i * 37} ${(i * 173) % 1500 + 20} ${(i * 97) % 960 + 30})"/>`).join('')}
    <circle cx="768" cy="520" r="150" fill="none" stroke="${GOLD}" stroke-width="40"/><circle cx="768" cy="520" r="150" fill="none" stroke="${INK}" stroke-width="8"/>
    <path d="M740 370 L768 330 L796 370 L768 400Z" fill="${PAPER}" stroke="${INK}" stroke-width="8"/>` },
  end_secret: { title: '무패의 끝', sub: 'SECRET END', art: () => `
    <g transform="translate(768 520)"><rect x="-200" y="-300" width="400" height="600" rx="20" fill="${PAPER}" stroke="${INK}" stroke-width="16"/>
    <path d="M-120 -100 L-60 -180 L0 -120 L60 -180 L120 -100 L100 0 L-100 0Z" fill="${GOLD}" stroke="${INK}" stroke-width="10"/>
    <text x="0" y="120" text-anchor="middle" font-size="64" font-weight="900" fill="${INK}" font-family="Georgia,serif">HOUSE</text>
    <path d="M-220 230 L220 -40" stroke="${ROSE}" stroke-width="30"/></g>` },
};

function cgSvg(key) {
  const d = CG_DEF[key];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1536 1024" width="1536" height="1024" preserveAspectRatio="xMidYMid slice">
  <defs>${halftone('ht', '#000', 0.25, 16, 2.6)}</defs>
  <rect width="1536" height="1024" fill="#cfc4ae"/>
  <rect width="1536" height="1024" fill="url(#ht)"/>
  ${d ? d.art() : ''}
  <rect x="40" y="40" width="1456" height="944" fill="none" stroke="${INK}" stroke-width="20"/>
  <text x="80" y="140" font-size="46" font-weight="900" fill="${ROSE}" font-family="Georgia,serif">${d ? d.sub : ''}</text>
  <text x="80" y="200" font-size="40" fill="${INK}" font-family="sans-serif">${d ? d.title : key}</text>
  <text x="1480" y="964" text-anchor="end" font-size="24" fill="${INK}" opacity=".5" font-family="Arial,sans-serif">${key}.png (placeholder)</text>
</svg>`;
}

// ── UI ──
function cardBackSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1536" width="1024" height="1536">
  <defs><pattern id="lat" width="80" height="80" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
    <rect width="80" height="80" fill="${WINE}"/><path d="M0 0 L80 0 M0 0 L0 80" stroke="${ROSE}" stroke-width="10"/></pattern></defs>
  <rect x="20" y="20" width="984" height="1496" rx="70" fill="${PAPER}" stroke="${INK}" stroke-width="40"/>
  <rect x="100" y="100" width="824" height="1336" rx="30" fill="url(#lat)" stroke="${INK}" stroke-width="22"/>
  <circle cx="512" cy="768" r="230" fill="${PAPER}" stroke="${INK}" stroke-width="22"/>
  ${roseGlyph(512, 740, 2.6)}
</svg>`;
}

function chipSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">
  <circle cx="512" cy="512" r="460" fill="${ROSE}" stroke="${INK}" stroke-width="40"/>
  ${Array.from({ length: 8 }, (_, i) => `<rect x="472" y="56" width="80" height="140" fill="${PAPER}" stroke="${INK}" stroke-width="14" transform="rotate(${i * 45} 512 512)"/>`).join('')}
  <circle cx="512" cy="512" r="300" fill="${PAPER}" stroke="${INK}" stroke-width="24"/>
  <circle cx="512" cy="512" r="250" fill="none" stroke="${ROSE}" stroke-width="12" stroke-dasharray="30 20"/>
  ${roseGlyph(512, 500, 2.6)}
</svg>`;
}

function emblemSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">
  <circle cx="512" cy="512" r="440" fill="none" stroke="${GOLD}" stroke-width="30"/>
  <circle cx="512" cy="512" r="440" fill="none" stroke="${INK}" stroke-width="8"/>
  ${roseGlyph(512, 470, 4.4)}
</svg>`;
}

function handsSvg() {
  const hand = (flip) => `
  <g transform="${flip ? 'translate(1536 0) scale(-1 1)' : ''}">
    <path d="M120 1024 C150 900 220 820 330 780 C400 756 470 760 520 790 C560 812 560 850 520 860 C480 870 440 852 400 856 L470 900 C500 920 490 960 450 962 L380 950 C360 1000 330 1024 300 1024Z" fill="#e2d5bd" stroke="${INK}" stroke-width="14" stroke-linejoin="round"/>
    <path d="M120 1024 C140 960 170 920 210 900 L260 1024Z" fill="${INK}"/>
    <path d="M410 860 L450 880 M380 820 L430 830" stroke="${INK}" stroke-width="8" stroke-linecap="round"/>
  </g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1536 1024" width="1536" height="1024">${hand(false)}${hand(true)}</svg>`;
}

// ── 트릭/단서 아이콘 ──
const TRICK_ICON = {
  trick_mirror: { sym: '◇', name: '반지 거울', color: ROSE },
  trick_hawkeye: { sym: '◉', name: '매의 눈', color: ROSE },
  trick_counting: { sym: '#', name: '카운팅 노트', color: ROSE },
  trick_breath: { sym: '~', name: '숨 고르기', color: ROSE },
  trick_insurance: { sym: '+', name: '인슈어런스', color: ROSE },
  trick_ace: { sym: 'A', name: '소매 속 에이스', color: INK },
  trick_reshuffle: { sym: '↻', name: '판 갈이', color: INK },
  trick_tear: { sym: '✕', name: '카드 찢기', color: INK },
  trick_champagne: { sym: '✦', name: '샴페인 세례', color: INK },
  trick_swap: { sym: '⇄', name: '손바꿈', color: INK },
};
const CLUE_ICON = {
  clue_ledger: { sym: '▤', name: '예약 장부', color: INK },
  clue_drink_note: { sym: '✎', name: '바텐더 메모', color: INK },
  clue_old_chip: { sym: '◎', name: '오래된 칩', color: ROSE },
  clue_photo: { sym: '▣', name: '오래된 사진', color: INK },
  clue_receipt: { sym: '₩', name: '거래 영수증', color: INK },
  clue_contract_draft: { sym: '§', name: '계약서 초안', color: ROSE },
  clue_letter: { sym: '✉', name: '부치지 못한 편지', color: ROSE },
  clue_ring: { sym: '○', name: '반지', color: GOLD },
};

function iconSvg(key, d) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">
  <defs>${halftone('ht', INK, 0.12, 24, 4)}</defs>
  <rect x="72" y="72" width="880" height="880" rx="140" fill="${PAPER}" stroke="${INK}" stroke-width="40"/>
  <rect x="72" y="72" width="880" height="880" rx="140" fill="url(#ht)"/>
  <rect x="132" y="132" width="760" height="760" rx="100" fill="none" stroke="${ROSE}" stroke-width="12" stroke-dasharray="40 24"/>
  <text x="512" y="600" text-anchor="middle" font-size="380" font-weight="900" fill="${d.color}" stroke="${INK}" stroke-width="12" paint-order="stroke" font-family="Georgia,'Times New Roman',serif">${d.sym}</text>
  <rect x="172" y="740" width="680" height="120" rx="30" fill="${INK}"/>
  <text x="512" y="822" text-anchor="middle" font-size="64" font-weight="700" fill="${PAPER}" font-family="sans-serif">${d.name}</text>
</svg>`;
}
