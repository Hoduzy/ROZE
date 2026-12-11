// 밸런스 시뮬레이터: js/logic만 사용해 매치를 대량으로 돌린다.  node tools/sim.mjs [매치수] [시드]
//  - 랜덤 봇: 추적 0%, 트릭 안 씀, 배분 랜덤
//  - 숙련 봇: 셔플 추적 확률 60%, 트릭을 탐욕적으로 사용, 교체를 합리적으로 판단, 하우스 룰 매수 판단
// 밤별로 평균 턴 수, 승률, 무승부율, 오버킬율, 블랙잭 빈도, 트릭 사용 빈도를 출력하고 11장 목표와 비교한다.
import { createRng } from '../js/core/rng.js';
import { CONFIG } from '../js/logic/rules.js';
import { Match } from '../js/logic/match.js';
import { playMatch, simRun } from '../js/logic/bots.js';

const N = Number(process.argv[2] || 10000);
const SEED = Number(process.argv[3] || 20261211);
const asJson = process.argv.includes('--json');

export const TARGETS = {
  turns: [5, 9],
  skilled: { 1: [70, 80], 2: [60, 70], 3: [50, 60], 4: [40, 50] },
  random1: [40, 55],
  overkill3: 15,
  draw: 10,
};

/**
 * 한 밤을 N매치 시뮬레이션. 손패와 칩은 "밤 하나"처럼 4매치마다 초기화하고 그 사이에는 유지한다.
 * @returns 통계
 */
export function simulateNight(night, bot, n, seed, opts = {}) {
  const rng = createRng(seed);
  const s = { n, wins: 0, losses: 0, draws: 0, overkills: 0, turns: 0, playerBJ: 0, roseBJ: 0, tricks: 0, rules: 0, buyouts: 0, swaps: 0, trickUse: {} };
  let run = simRun();
  let first = 'player';
  let nightOverkill = false;
  for (let i = 0; i < n; i++) {
    if (i % 4 === 0) {
      run = simRun();
      first = 'player';
      nightOverkill = false;
    }
    const m = new Match({
      night,
      run,
      rng,
      firstActive: first,
      permanentRules: opts.lastCall ? ['last_call'] : [],
    });
    // 오버킬이 필요한 3밤에서는 아직 오버킬이 없으면 노린다(사람도 그렇게 한다)
    playMatch(m, bot, rng, { track: 0.6, wantOverkill: night === 3 && !nightOverkill });
    s.turns += m.turn;
    s.playerBJ += m.stats.playerBlackjacks;
    s.roseBJ += m.stats.roseBlackjacks;
    s.tricks += m.stats.tricksUsed;
    s.rules += m.stats.rulesAdded;
    s.buyouts += m.stats.buyouts;
    s.swaps += m.stats.swaps;
    for (const [k, v] of Object.entries(m.stats.trickUse)) s.trickUse[k] = (s.trickUse[k] || 0) + v;
    if (m.result === 'win') {
      s.wins++;
      if (m.overkill) {
        s.overkills++;
        nightOverkill = true;
      }
      first = 'rose';
    } else if (m.result === 'lose') {
      s.losses++;
      first = 'player';
    } else s.draws++;
  }
  const pct = (x) => (100 * x) / n;
  return {
    night,
    bot,
    avgTurns: s.turns / n,
    winRate: pct(s.wins),
    lossRate: pct(s.losses),
    drawRate: pct(s.draws),
    overkillRate: pct(s.overkills),
    blackjackPerMatch: (s.playerBJ + s.roseBJ) / n,
    playerBJPerMatch: s.playerBJ / n,
    tricksPerMatch: s.tricks / n,
    rulesPerMatch: s.rules / n,
    buyoutsPerMatch: s.buyouts / n,
    trickUse: s.trickUse,
  };
}

export function runAll(n = N, seed = SEED) {
  const rows = [];
  for (let night = 1; night <= 4; night++) {
    rows.push(simulateNight(night, 'skilled', n, seed + night * 101));
    rows.push(simulateNight(night, 'random', n, seed + night * 997));
  }
  rows.push({ ...simulateNight(4, 'skilled', n, seed + 77777, { lastCall: true }), note: '4밤 마지막 매치(라스트 콜 상시)' });
  return rows;
}

export function checkTargets(rows, warnings = []) {
  const issues = [];
  const get = (night, bot) => rows.find((r) => r.night === night && r.bot === bot && !r.note);
  for (const r of rows.filter((x) => !x.note)) {
    if (r.avgTurns < TARGETS.turns[0] || r.avgTurns > TARGETS.turns[1]) issues.push(`${r.night}밤 ${r.bot}: 평균 턴 ${r.avgTurns.toFixed(2)} (목표 5~9)`);
    if (r.drawRate > TARGETS.draw) {
      // 랜덤 봇은 자기 몫/먹일 몫을 눈감고 고르므로 "둘 다 버스트"가 구조적으로 잦다.
      // 숙련 봇(실제 플레이어에 가까운 쪽)의 무승부율을 기준으로 삼고 랜덤 봇은 경고로만 보고한다(DESIGN_NOTES 참고).
      (r.bot === 'random' ? warnings : issues).push(`${r.night}밤 ${r.bot}: 무승부율 ${r.drawRate.toFixed(1)}% (목표 ≤10%)`);
    }
  }
  for (let night = 1; night <= 4; night++) {
    const r = get(night, 'skilled');
    const [a, b] = TARGETS.skilled[night];
    if (r.winRate < a || r.winRate > b) issues.push(`${night}밤 숙련 봇 승률 ${r.winRate.toFixed(1)}% (목표 ${a}~${b}%)`);
  }
  const r1 = get(1, 'random');
  if (r1.winRate < TARGETS.random1[0] || r1.winRate > TARGETS.random1[1]) issues.push(`1밤 랜덤 봇 승률 ${r1.winRate.toFixed(1)}% (목표 40~55%)`);
  const r3 = get(3, 'skilled');
  if (r3.overkillRate < TARGETS.overkill3) issues.push(`3밤 숙련 봇 오버킬율 ${r3.overkillRate.toFixed(1)}% (목표 ≥15%)`);
  return issues;
}

export function formatTable(rows) {
  const head = '| 밤 | 봇 | 평균 턴 | 승률 | 패배율 | 무승부율 | 오버킬율 | 블랙잭/매치 | 트릭 사용/매치 | 하우스 룰/매치 |';
  const sep = '|---|---|---|---|---|---|---|---|---|---|';
  const lines = rows.map((r) => `| ${r.night}${r.note ? '*' : ''} | ${r.bot === 'skilled' ? '숙련' : '랜덤'} | ${r.avgTurns.toFixed(2)} | ${r.winRate.toFixed(1)}% | ${r.lossRate.toFixed(1)}% | ${r.drawRate.toFixed(1)}% | ${r.overkillRate.toFixed(1)}% | ${r.blackjackPerMatch.toFixed(2)} | ${r.tricksPerMatch.toFixed(2)} | ${r.rulesPerMatch.toFixed(2)} |`);
  return [head, sep, ...lines].join('\n');
}

const isMain = import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('sim.mjs');
if (isMain) {
  const t0 = Date.now();
  const rows = runAll(N, SEED);
  if (asJson) {
    console.log(JSON.stringify(rows, null, 1));
  } else {
    console.log(`HOUSE EDGE 밸런스 시뮬레이션 — 밤별 ${N.toLocaleString()}매치 × 봇 2종 (시드 ${SEED})\n`);
    console.log(formatTable(rows));
    console.log('\n* 4밤 마지막 매치(라스트 콜 상시 적용) 참고값');
    console.log('\n트릭 사용 분포(숙련 봇, 3밤):', JSON.stringify(rows.find((r) => r.night === 3 && r.bot === 'skilled').trickUse));
    console.log('\n주요 수치:', JSON.stringify({ roseLines: CONFIG.roseLines, roseTrack: CONFIG.roseTrack, overkillMargin: CONFIG.overkillMargin, shuffle: CONFIG.shuffle.map((x) => x.swaps), houseRuleEvery: CONFIG.houseRuleEvery }));
    const warnings = [];
    const issues = checkTargets(rows, warnings);
    console.log(issues.length ? '\n목표 범위 밖:\n - ' + issues.join('\n - ') : '\n✔ 11장 목표 지표가 모두 범위 안');
    if (warnings.length) console.log('참고(랜덤 봇 경고): ' + warnings.join(' / '));
    console.log(`\n(${((Date.now() - t0) / 1000).toFixed(1)}초)`);
    process.exitCode = issues.length ? 1 : 0;
  }
}
