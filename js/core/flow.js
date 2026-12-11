// 게임 진행 흐름: 새 게임 / 이어하기 / 밤 시작 / 밤 마무리. 씬들이 공유한다.
import { G } from './game.js';
import { createRng } from './rng.js';
import * as P from '../logic/progression.js';

/** 새 게임: 새 런 → 오프닝 → 1밤 시작 장면 → 테이블(첫 매치는 튜토리얼) */
export function newGame(opts = {}) {
  G.run = P.newRun(G.meta);
  if (opts.forceTutorial) G.run.tutorialPending = true;
  P.startNight(G.run, G.meta, createRng());
  G.saveMeta();
  G.saveRun('night_start');
  G.goto('opening', { script: 'opening', skippable: true, then: { scene: 'opening', params: { script: 'night_start_1', skippable: true, then: { scene: 'table' } } } });
}

/** 밤 시작 장면 → 테이블 (자동 저장) */
export function beginNight() {
  G.saveRun('night_start');
  G.goto('opening', { script: 'night_start_' + G.run.night, skippable: true, then: { scene: 'table' } });
}

/** 밤 클리어 후 라운지에서 "밤을 마무리한다": 밤 끝 장면 → 다음 밤 */
export function finishNight() {
  const run = G.run;
  const n = run.night;
  G.goto('opening', {
    script: 'night_end_' + n,
    skippable: true,
    then: {
      call: () => {
        P.advanceNight(run);
        const { gifts } = P.startNight(run, G.meta, createRng());
        run.nightGifts = gifts;
        beginNight();
      },
    },
  });
}

/** 저장된 런이 있는가 */
export function hasContinue() {
  const saved = G.loadSavedRun();
  return !!P.reviveRun(saved, G.meta);
}

/** 이어하기: 마지막 저장 지점부터 */
export function continueGame() {
  const run = P.reviveRun(G.loadSavedRun(), G.meta);
  if (!run) return false;
  G.run = run;
  switch (run.savePoint) {
    case 'lounge':
      G.goto('lounge', { resumed: true, nightCleared: P.isNightCleared(run) });
      break;
    case 'table':
      G.goto('table');
      break;
    case 'night_start':
    default:
      beginNight();
      break;
  }
  return true;
}

/** 다음 장면으로 (opening 씬의 then 처리) */
export function runThen(then) {
  if (!then) return G.goto('title');
  if (then.call) return then.call();
  return G.goto(then.scene, then.params || {});
}
