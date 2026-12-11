// 오디오: 효과음과 BGM (10장에서 WebAudio 합성으로 완성 예정)
let ctx = null;
const settings = { bgm: 0.5, sfx: 0.8 };

export function applySettings(s) {
  settings.bgm = s.bgm;
  settings.sfx = s.sfx;
}
export function unlock() {
  if (ctx) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) ctx = new AC();
  } catch (e) {
    ctx = null;
  }
}
export function sfx(name, opts) {}
export function playBgm(name) {}
export function stopBgm() {}
export function heartbeat(on) {}
export function isUnlocked() {
  return !!ctx;
}
