#!/usr/bin/env node
// 로제 표정 자동 정렬: assets/img/char/rose_*.png 를 분석해서 표정마다 보정값(offsetX, offsetY, scale)을 계산하고
// data/rose_offsets.json 에 저장한다. 이미지를 바꾸면 다시 돌리면 된다.
//
//   node tools/align_rose.mjs            → 계산 + 저장
//   node tools/align_rose.mjs --dry      → 저장하지 않고 표만 출력
//
// 측정값(이미지 픽셀, 투명 영역 제외)
//   top      머리 꼭대기: 가운데 50% 열에서 불투명 픽셀이 처음 나오는 행 (옆에 든 소품은 무시)
//   center   몸 좌우 중심: 이미지 높이 65% 지점(±2% 띠의 중앙값)에서 불투명 구간의 가운데
//   shoulder 어깨 폭: 같은 지점의 불투명 폭
// 측정값만으로 맞춘 값(measured.naive)과, 머리 영역 정합으로 구한 실제 보정값을 함께 저장한다(아래 register 주석 참고).
// 보정값은 아래 가운데를 기준점으로 scale 한 뒤 offset 만큼 옮긴다.
//   x' = W/2 + (x − W/2)·scale + offsetX,   y' = H + (y − H)·scale + offsetY
// 수동 미세 조정은 ?debug=1 → "표정 정렬" 도구에서 하고, 나온 JSON을 이 파일에 붙여 넣는다.
// (다시 계산하면 수동 조정값은 덮어쓰인다. 수동 조정을 남기려면 --keep-manual 로 manual:true 인 표정은 건너뛴다)
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHAR_DIR = path.join(ROOT, 'assets/img/char');
const OUT = path.join(ROOT, 'data/rose_offsets.json');
const BASE = 'rose_idle';
const ALPHA = 128; // 이 값 이상이면 불투명으로 본다
const SHOULDER_ROW = 0.65;
const SCALE_MIN = 0.9;
const SCALE_MAX = 1.1;

/** 최소 PNG 디코더(비인터레이스, 비트 깊이 8 또는 팔레트 1/2/4/8). → { width, height, alpha: Uint8Array } */
export function decodePngAlpha(buf) {
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  for (let i = 0; i < 8; i++) if (buf[i] !== sig[i]) throw new Error('PNG가 아니다');
  let pos = 8;
  let width = 0;
  let height = 0;
  let depth = 0;
  let type = 0;
  let interlace = 0;
  let trns = null;
  let plte = null;
  const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const name = buf.toString('ascii', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (name === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      depth = data[8];
      type = data[9];
      interlace = data[12];
    } else if (name === 'tRNS') trns = Buffer.from(data);
    else if (name === 'PLTE') plte = Buffer.from(data);
    else if (name === 'IDAT') idat.push(data);
    else if (name === 'IEND') break;
    pos += 12 + len;
  }
  if (interlace) throw new Error('인터레이스 PNG는 지원하지 않는다');
  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[type];
  if (!channels) throw new Error('알 수 없는 PNG 색 형식 ' + type);
  if (type !== 3 && depth !== 8) throw new Error('비트 깊이 8만 지원한다');
  const bpp = Math.max(1, (channels * depth) >> 3);
  const stride = Math.ceil((width * channels * depth) / 8);
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const px = Buffer.alloc(stride * height);
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < height; y++) {
    const f = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const out = px.subarray(y * stride, (y + 1) * stride);
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? out[i - bpp] : 0;
      const b = prev[i];
      const c = i >= bpp ? prev[i - bpp] : 0;
      let v = line[i];
      if (f === 1) v += a;
      else if (f === 2) v += b;
      else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      out[i] = v & 255;
    }
    prev = out;
  }
  const alpha = new Uint8Array(width * height);
  const gray = new Uint8Array(width * height);
  const lum = (r, g, b) => (r * 77 + g * 150 + b * 29) >> 8;
  for (let y = 0; y < height; y++) {
    const row = px.subarray(y * stride, (y + 1) * stride);
    for (let x = 0; x < width; x++) {
      let a = 255;
      let l = 0;
      if (type === 6) {
        a = row[x * 4 + 3];
        l = lum(row[x * 4], row[x * 4 + 1], row[x * 4 + 2]);
      } else if (type === 2) l = lum(row[x * 3], row[x * 3 + 1], row[x * 3 + 2]);
      else if (type === 4) {
        a = row[x * 2 + 1];
        l = row[x * 2];
      } else if (type === 0) l = row[x];
      else {
        const bit = x * depth;
        const idx = (row[bit >> 3] >> (8 - depth - (bit & 7))) & ((1 << depth) - 1);
        a = trns && idx < trns.length ? trns[idx] : 255;
        l = plte ? lum(plte[idx * 3], plte[idx * 3 + 1], plte[idx * 3 + 2]) : 0;
      }
      alpha[y * width + x] = a;
      gray[y * width + x] = l;
    }
  }
  return { width, height, alpha, gray };
}

/** 한 행의 불투명 구간(가장 왼쪽 ~ 가장 오른쪽, 3픽셀 미만 점은 무시) */
function rowSpan(img, y) {
  const { width, alpha } = img;
  let left = -1;
  let right = -1;
  let run = 0;
  for (let x = 0; x < width; x++) {
    if (alpha[y * width + x] >= ALPHA) {
      run++;
      if (run >= 3) {
        if (left < 0) left = x - 2;
        right = x;
      }
    } else run = 0;
  }
  return left < 0 ? null : { left, right };
}

export function measure(img) {
  const { width, height, alpha } = img;
  const x0 = Math.floor(width * 0.25);
  const x1 = Math.ceil(width * 0.75);
  let top = 0;
  outer: for (let y = 0; y < height; y++) {
    let n = 0;
    for (let x = x0; x < x1; x++) if (alpha[y * width + x] >= ALPHA && ++n >= 3) break;
    if (n >= 3) {
      top = y;
      break outer;
    }
  }
  const centers = [];
  const widths = [];
  const band = Math.round(height * 0.02);
  const mid = Math.round(height * SHOULDER_ROW);
  for (let y = mid - band; y <= mid + band; y++) {
    const s = rowSpan(img, y);
    if (!s) continue;
    centers.push((s.left + s.right + 1) / 2);
    widths.push(s.right - s.left + 1);
  }
  const med = (a) => {
    const b = a.slice().sort((p, q) => p - q);
    return b.length ? b[b.length >> 1] : 0;
  };
  return { top, center: med(centers), shoulder: med(widths) };
}

const round = (v, d = 1) => Math.round(v * 10 ** d) / 10 ** d;

// ── 머리 영역 정합(registration) ──
// 실제 그림은 머리 꼭대기가 이미지 위 끝에 닿아 잘려 있고(top≈0), 65% 지점 폭은 머리카락·팔 포즈에 따라 ±20% 흔들린다.
// 그래서 측정값만으로 scale을 정하면 얼굴이 10%씩 작아지고 아래 끝이 떠 버린다.
// 실제 보정값은 머리 영역(위 2~52%, 가운데 60%)의 명암이 기준 표정과 가장 잘 겹치는 (scale, x, y)를 찾아 정하고,
// 측정값(top·center·shoulder)은 참고용으로 같이 저장한다.
const REGION = { y0: 0.02, y1: 0.52, x0: 0.2, x1: 0.8 };
const MAX_LIFT = 40; // 아래 끝이 기준선보다 이만큼(px, 원본 기준) 이상 뜨지 않게 (테이블 레일·화면 아래에 가려지는 여유)

function shrink(img, N) {
  const { width: W, height: H, alpha, gray } = img;
  const out = new Float32Array(N * N);
  const k = W / N;
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      let sum = 0;
      let n = 0;
      const sy0 = Math.floor(y * k);
      const sy1 = Math.floor((y + 1) * k);
      const sx0 = Math.floor(x * k);
      const sx1 = Math.floor((x + 1) * k);
      for (let sy = sy0; sy < sy1; sy++)
        for (let sx = sx0; sx < sx1; sx++) {
          const i = sy * W + sx;
          const a = alpha[i] / 255;
          sum += gray[i] * a + 128 * (1 - a);
          n++;
        }
      out[y * N + x] = sum / n;
    }
  return out;
}

function cost(base, face, N, s, dx, dy) {
  const x0 = Math.floor(N * REGION.x0);
  const x1 = Math.floor(N * REGION.x1);
  const y0 = Math.floor(N * REGION.y0);
  const y1 = Math.floor(N * REGION.y1);
  let e = 0;
  for (let y = y0; y < y1; y++) {
    const fy = Math.round(N + (y - N - dy) / s);
    for (let x = x0; x < x1; x++) {
      const fx = Math.round(N / 2 + (x - N / 2 - dx) / s);
      const v = fx >= 0 && fx < N && fy >= 0 && fy < N ? face[fy * N + fx] : 128;
      const d = base[y * N + x] - v;
      e += d * d;
    }
  }
  return e;
}

/** 기준 이미지와 머리 영역이 가장 잘 겹치는 보정값(원본 픽셀 단위) */
export function register(baseImg, faceImg) {
  const W = baseImg.width;
  let best = { s: 1, dx: 0, dy: 0 };
  // 거친 탐색 → 고운 탐색
  const passes = [
    { N: 128, sR: [0.94, 1.06, 0.01], d: 14, step: 1 },
    { N: 320, sR: [-0.012, 0.012, 0.003], d: 4, step: 0.5, around: true },
  ];
  for (const p of passes) {
    const base = shrink(baseImg, p.N);
    const face = shrink(faceImg, p.N);
    const k = W / p.N;
    const c = { s: best.s, dx: (best.dx / W) * p.N, dy: (best.dy / W) * p.N };
    const sList = [];
    for (let v = p.sR[0]; v <= p.sR[1] + 1e-9; v += p.sR[2]) sList.push(p.around ? c.s + v : v);
    let bestE = Infinity;
    let found = best;
    for (const s of sList)
      for (let dx = -p.d; dx <= p.d; dx += p.step)
        for (let dy = -p.d; dy <= p.d; dy += p.step) {
          const X = (p.around ? c.dx : 0) + dx;
          const Y = (p.around ? c.dy : 0) + dy;
          if (Y * k < -MAX_LIFT) continue;
          const e = cost(base, face, p.N, s, X, Y);
          if (e < bestE) {
            bestE = e;
            found = { s, dx: X * k, dy: Y * k };
          }
        }
    best = found;
  }
  return { offsetX: round(best.dx), offsetY: round(best.dy), scale: round(best.s, 4) };
}

export function solve(base, m, W, H) {
  const raw = m.shoulder ? base.shoulder / m.shoulder : 1;
  const scale = Math.min(SCALE_MAX, Math.max(SCALE_MIN, raw));
  const offsetX = base.center - W / 2 - (m.center - W / 2) * scale;
  const offsetY = base.top - H - (m.top - H) * scale;
  return { offsetX: round(offsetX), offsetY: round(offsetY), scale: round(scale, 4) };
}

function main() {
  const dry = process.argv.includes('--dry');
  const keepManual = process.argv.includes('--keep-manual');
  const files = fs.readdirSync(CHAR_DIR).filter((f) => /^rose_.*\.png$/.test(f)).sort();
  const prev = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : null;
  const measured = {};
  const images = {};
  let size = null;
  for (const f of files) {
    const img = decodePngAlpha(fs.readFileSync(path.join(CHAR_DIR, f)));
    images[f.replace(/\.png$/, '')] = img;
    size = size || { width: img.width, height: img.height };
    if (img.width !== size.width || img.height !== size.height) console.warn(`! ${f}: 크기가 다르다 (${img.width}×${img.height})`);
    measured[f.replace(/\.png$/, '')] = { ...measure(img), width: img.width, height: img.height };
  }
  const base = measured[BASE];
  if (!base) throw new Error(BASE + '.png 가 없다');
  const faces = {};
  const rows = [];
  for (const [face, m] of Object.entries(measured)) {
    const naive = solve(base, m, m.width, m.height);
    let o = face === BASE ? { offsetX: 0, offsetY: 0, scale: 1 } : register(images[BASE], images[face]);
    if (keepManual && prev?.faces?.[face]?.manual) {
      const { offsetX, offsetY, scale } = prev.faces[face];
      o = { offsetX, offsetY, scale, manual: true };
    }
    faces[face] = { ...o, measured: { top: m.top, center: round(m.center), shoulder: m.shoulder, naive } };
    rows.push([face.padEnd(16), String(m.top).padStart(5), String(round(m.center)).padStart(8), String(m.shoulder).padStart(6), String(o.offsetX).padStart(7), String(o.offsetY).padStart(7), String(o.scale).padStart(7), `  (측정값만: ${naive.offsetX}, ${naive.offsetY}, ${naive.scale})`].join(' '));
  }
  console.log('face              top   center  shldr   offX    offY   scale');
  console.log(rows.join('\n'));
  const out = {
    _comment: 'tools/align_rose.mjs 가 만든 표정별 보정값. 단위는 원본 이미지 픽셀(imageSize 기준). 아래 가운데 기준으로 scale 후 offset 만큼 이동.',
    base: BASE,
    imageSize: size.width,
    faces,
  };
  if (!dry) {
    fs.writeFileSync(OUT, JSON.stringify(out, null, 2) + '\n');
    console.log('→ ' + path.relative(ROOT, OUT));
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
