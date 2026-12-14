#!/usr/bin/env node
// 클릭 판정(hit test) 점검: 화면에 보이는 버튼이 실제로 눌리는지 document.elementFromPoint 로 확인한다.
//   node tools/hit_test.mjs                      → 기본 해상도들로 모두 검사
//   node tools/hit_test.mjs 1366x1024            → 지정한 해상도만
// 필요: Playwright(Chromium). 실패가 하나라도 있으면 종료 코드 1.
//
// 상황
//  1) 튜토리얼 첫 매치: 카드 3장을 하나씩 눌렀을 때, 배분 버튼("내가 받기", "로제에게 주기") 두 개의
//     중심점에서 elementFromPoint 가 그 버튼(또는 그 안쪽)을 돌려주는지. 버튼이 카드 아래에 뜨는지, 최소 160×72인지.
import { createRequire } from 'node:module';

// `node --test` 는 이름 패턴(*_test.mjs)으로 이 파일도 집어 든다. 브라우저 점검은 직접 실행할 때만 한다.
if (process.env.NODE_TEST_CONTEXT) {
  console.log('hit_test: node --test 아래에서는 건너뛴다 (직접 실행: node tools/hit_test.mjs)');
  process.exit(0);
}
import { startServer } from './serve.mjs';

const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch (e) {
  console.error('Playwright가 필요하다: npm i -D playwright (또는 전역 설치)');
  process.exit(2);
}

const VIEWPORTS = (process.argv.slice(2).length ? process.argv.slice(2) : ['1920x1080', '2048x1536', '1366x1024', '2388x1668', '1280x720']).map((s) => s.split('x').map(Number));

const server = await startServer(0);
const base = `http://127.0.0.1:${server.address().port}/?debug=1`;
const browser = await chromium.launch();
let failed = 0;
const ok = (cond, msg) => {
  console.log(`${cond ? '  ✔' : '  ✘'} ${msg}`);
  if (!cond) failed++;
};

async function tutorialAllocation([w, h]) {
  console.log(`\n[튜토리얼 배분 버튼] ${w}×${h}`);
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(base);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForFunction(() => window.__HE?.currentName === 'title', null, { timeout: 20000 });
  await page.mouse.click(w * 0.3, h * 0.8);
  await page.locator('.tm-new').click();
  // 오프닝 건너뛰기 → 테이블(튜토리얼)
  for (let i = 0; i < 200; i++) {
    if (await page.evaluate(() => window.__HE.currentName === 'table' && !!window.__HE.debugTable?.tutorial)) break;
    const choice = page.locator('.dlg-choice').filter({ visible: true });
    const skip = page.locator('.vn-skip').filter({ visible: true });
    if (await choice.count()) await choice.first().click().catch(() => {});
    else if (await skip.count()) await skip.click().catch(() => {});
    else await page.locator('.dlg:not(.hidden)').filter({ visible: true }).first().click().catch(() => {});
    await page.waitForTimeout(250);
  }
  // 튜토리얼 대사를 넘기며 카드를 고르는 단계까지
  let reached = false;
  for (let i = 0; i < 300; i++) {
    const st = await page.evaluate(() => {
      const t = window.__HE.debugTable;
      const m = t?.match;
      return { input: !!t?.awaitingInput, phase: m?.phase, slots: m ? m.slots.filter(Boolean).length : 0, dlg: !!document.querySelector('.scene-table .dlg:not(.hidden)') };
    });
    if (st.input && st.phase === 'trick' && st.slots === 3 && !st.dlg) {
      reached = true;
      break;
    }
    if (st.dlg) await page.locator('.scene-table .dlg:not(.hidden)').click().catch(() => {});
    else if (st.input && st.phase !== 'trick') await page.evaluate(() => window.__HE.debugTable.act({ type: 'confirm' }));
    await page.waitForTimeout(250);
  }
  ok(reached, '튜토리얼에서 카드를 고르는 단계에 도달');
  if (!reached) console.log('   상태:', await page.evaluate(() => ({ scene: window.__HE.currentName, tut: !!window.__HE.debugTable?.tutorial, phase: window.__HE.debugTable?.match?.phase, input: window.__HE.debugTable?.awaitingInput })));
  if (!reached) return page.close();
  await page.waitForTimeout(600);
  for (let slot = 0; slot < 3; slot++) {
    // 카드 중심을 실제로 누른다(카드 자체도 눌려야 한다)
    const card = await page.evaluate((slot) => {
      const v = window.__HE.debugTable.views[slot];
      const r = v.el.getBoundingClientRect();
      const x = r.left + r.width / 2;
      const y = r.top + r.height / 2;
      const hit = document.elementFromPoint(x, y);
      return { x, y, hit: !!hit && v.el.contains(hit), top: r.top, bottom: r.bottom, left: r.left, right: r.right };
    }, slot);
    ok(card.hit, `카드 ${slot + 1}: 카드 중심이 눌린다`);
    await page.mouse.click(card.x, card.y);
    await page.waitForTimeout(400);
    const res = await page.evaluate(() => {
      const pop = document.querySelector('.card-pop:not(.hidden)');
      if (!pop) return null;
      const scale = (() => {
        const st = document.getElementById('stage');
        return st.getBoundingClientRect().width / 1920;
      })();
      return [...pop.querySelectorAll('button')].map((b) => {
        const r = b.getBoundingClientRect();
        const x = r.left + r.width / 2;
        const y = r.top + r.height / 2;
        const hit = document.elementFromPoint(x, y);
        // 눈에 보이는 맨 위 요소: pointer-events:none 인 안내 문구·얼굴 창도 '가림'으로 친다
        const st = document.createElement('style');
        st.textContent = '* { pointer-events: auto !important; }';
        document.head.appendChild(st);
        const top = document.elementsFromPoint(x, y).find((e) => {
          const cs = getComputedStyle(e);
          return cs.visibility !== 'hidden' && parseFloat(cs.opacity) > 0.05 && !/^(HTML|BODY)$/.test(e.tagName) && !['stage', 'viewport', 'scene-root', 'fx', 'overlay-root'].includes(e.id) && !e.classList.contains('scene') && !e.classList.contains('tbl-actions') && !e.classList.contains('tbl-hud');
        });
        st.remove();
        return {
          visual: !!top && b.contains(top),
          visualBy: top ? `${top.tagName.toLowerCase()}${top.id ? '#' + top.id : ''}.${top.className}` : 'none',
          label: b.textContent.trim(),
          hit: !!hit && b.contains(hit),
          by: hit ? (hit.className || hit.tagName) + '' : 'none',
          w: r.width / scale,
          h: r.height / scale,
          top: r.top,
          clipped: b.scrollWidth > b.clientWidth + 1,
          inView: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight,
        };
      });
    });
    if (process.env.HIT_SHOTS) await page.screenshot({ path: `${process.env.HIT_SHOTS}/hit_${w}x${h}_${slot}.png` });
    ok(!!res && res.length === 2, `카드 ${slot + 1}: 배분 버튼 2개가 뜬다 (${res ? res.map((b) => b.label).join(', ') : '없음'})`);
    for (const b of res || []) {
      ok(b.hit, `카드 ${slot + 1} "${b.label}": 중심점이 버튼을 가리킨다${b.hit ? '' : ' (가린 것: ' + b.by + ')'}`);
      ok(b.visual, `카드 ${slot + 1} "${b.label}": 화면에서 가려지지 않는다${b.visual ? '' : ' (위에 그려진 것: ' + b.visualBy + ')'}`);
      ok(b.top >= card.bottom - 30, `카드 ${slot + 1} "${b.label}": 카드 아래에 뜬다`);
      ok(b.w >= 159 && b.h >= 71, `카드 ${slot + 1} "${b.label}": 크기 ${Math.round(b.w)}×${Math.round(b.h)} ≥ 160×72`);
      ok(!b.clipped && b.inView, `카드 ${slot + 1} "${b.label}": 글자가 잘리지 않고 화면 안`);
    }
    // 실제로 눌러서 선택이 바뀌는지(첫 번째 버튼)
    if (res?.[0]?.hit) {
      const before = await page.evaluate(() => JSON.stringify(window.__HE.debugTable.selection));
      const pt = await page.evaluate(() => {
        const r = document.querySelector('.card-pop:not(.hidden) button').getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      });
      await page.mouse.click(pt.x, pt.y);
      await page.waitForTimeout(300);
      const after = await page.evaluate(() => JSON.stringify(window.__HE.debugTable.selection));
      ok(before !== after, `카드 ${slot + 1}: 버튼을 누르면 배분이 바뀐다 (${after})`);
    }
  }
  ok(errs.length === 0, '페이지 에러 없음' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await page.close();
}

for (const vp of VIEWPORTS) await tutorialAllocation(vp);
await browser.close();
server.close();
console.log(failed ? `\n실패 ${failed}건` : '\n모두 통과');
process.exit(failed ? 1 : 0);
