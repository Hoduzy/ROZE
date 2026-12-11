// 시드 가능한 난수 생성기(mulberry32). 게임 로직, 시뮬레이터, 테스트가 모두 이것을 쓴다.

export function createRng(seed) {
  let s = (seed == null ? (Date.now() ^ (Math.random() * 0x7fffffff)) : seed) >>> 0;
  const rng = {
    next() {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    int(n) {
      return Math.floor(rng.next() * n);
    },
    range(a, b) {
      return a + rng.next() * (b - a);
    },
    chance(p) {
      return rng.next() < p;
    },
    pick(arr) {
      return arr[rng.int(arr.length)];
    },
    shuffle(arr) {
      for (let i = arr.length - 1; i > 0; i--) {
        const j = rng.int(i + 1);
        const tmp = arr[i];
        arr[i] = arr[j];
        arr[j] = tmp;
      }
      return arr;
    },
    /** items 중 weights에 비례해 하나를 고른다 */
    weighted(items, weights) {
      const total = weights.reduce((a, b) => a + Math.max(0, b), 0);
      if (total <= 0) return rng.pick(items);
      let r = rng.next() * total;
      for (let i = 0; i < items.length; i++) {
        r -= Math.max(0, weights[i]);
        if (r < 0) return items[i];
      }
      return items[items.length - 1];
    },
    getState() {
      return s;
    },
    setState(v) {
      s = v >>> 0;
    },
    /** 독립된 하위 난수열 */
    fork() {
      return createRng(Math.floor(rng.next() * 0xffffffff));
    },
  };
  return rng;
}
