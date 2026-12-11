// 진행 구조(밤/마커/VIP/엔딩). 2단계에서 완성.
export function newMeta() {
  return { vipPoints: 0, carryChips: 0, gallery: { endings: [], clues: [], faces: [] }, tutorialDone: false, runs: 0 };
}
