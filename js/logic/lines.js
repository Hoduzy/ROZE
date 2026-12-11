// 대사 선택기(셔플 백). 같은 이벤트에서 같은 대사가 연속으로 나오지 않는다.
// ★ 이 모듈은 이벤트 키와 자체 난수만 받는다. 카드·합계·셔플 정보는 절대 받지 않으므로
//   로제의 대사·표정·고민 시간은 카드 정보와 무관하다(로직상 보장, tests/lines.test.mjs).

export class LinePicker {
  /**
   * @param {object} table  { eventKey: [{text, face}] }
   * @param {object} rng    core/rng.js 난수 (게임 엔진 난수와 별개의 것을 쓴다)
   */
  constructor(table, rng) {
    this.table = table || {};
    this.rng = rng;
    this.bags = {};
    this.last = {};
  }
  has(key) {
    return Array.isArray(this.table[key]) && this.table[key].length > 0;
  }
  /** key의 대사 하나 */
  pick(key) {
    const list = this.table[key];
    if (!Array.isArray(list) || !list.length) return null;
    let bag = this.bags[key];
    if (!bag || !bag.length) {
      bag = this.rng.shuffle(list.map((_, i) => i));
      // 새 백의 첫 대사가 직전 대사와 같으면 자리 바꿈
      if (bag.length > 1 && bag[bag.length - 1] === this.last[key]) {
        const t = bag[0];
        bag[0] = bag[bag.length - 1];
        bag[bag.length - 1] = t;
      }
      this.bags[key] = bag;
    }
    const idx = bag.pop();
    this.last[key] = idx;
    const line = list[idx];
    return typeof line === 'string' ? { text: line, face: null } : line;
  }
  /** 로제 턴 고민 시간(1.2~2.6초) — 카드와 무관한 랜덤 */
  thinkTime() {
    return 1200 + Math.floor(this.rng.next() * 1400);
  }
}
