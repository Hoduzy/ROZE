# ASSETS — 이미지 · 사운드 규칙

이미지는 **아래 파일명 그대로** `assets/img/<폴더>/<파일명>.png` 에 넣으면 코드 수정 없이 바로 반영된다.
파일이 없거나 읽지 못하면 게임 그림체(흑백 + 로즈 레드, 굵은 잉크 테두리)에 맞춘 **플레이스홀더 SVG를 자동으로 만든다**.
(경로 목록의 원본: `js/assets/manifest.js`, 플레이스홀더 생성: `js/assets/loader.js`)

## 1. 파일 목록과 규격

**현재 상태: 53장 모두 실제 그림이 들어가 있다(플레이스홀더 0).** 실제 그림은 팔레트(인덱스 컬러) PNG + 투명도라 용량이 작다.

| 폴더 | 파일 (.png) | 규격 |
|---|---|---|
| `char` | rose_greet, rose_idle, rose_tease, rose_think, rose_decide, rose_gift, rose_impressed, rose_warning, rose_cheat, rose_houserule, rose_blackjack, rose_win, rose_lose, rose_clue, rose_true | 지시서 1024×1024 / **실제 1254×1254**, 투명 배경, 허리에서 이미지 아래 끝으로 일직선 잘림 |
| `cat` | cat_idle, cat_talk | 1254×1254 투명 |
| `bg` | bg_room, table, bg_lounge, bg_office, bg_balcony, op_alley, op_entrance, key_art | 1536×1024. `table.png`는 위가 투명하고 아래에 레일 + 펠트. 실제 그림은 레일 윗선이 높이의 74%(760px) 지점 |
| `cg` | end_contract, **end_contract_alt**, end_freedom, end_stay, end_true, end_secret, office_sofa, special_office_drawer, special_office, special_office_after | 1536×1024. `end_contract_alt`는 지시서 표에 없던 추가 컷. 사무실 4장은 숨겨진 사무실 이벤트용 |
| `ui` | card_back (1024×1536), chip (1254²), emblem (1254²), hands (1536×1024 투명) | |
| `trick` | trick_mirror, trick_hawkeye, trick_counting, trick_breath, trick_insurance, trick_ace, trick_reshuffle, trick_tear, trick_champagne, trick_swap | 1254×1254 투명 |
| `clue` | clue_ledger, clue_drink_note, clue_old_chip, clue_photo, clue_receipt, clue_contract_draft, clue_letter, clue_ring | 1254×1254 투명 |

카드 앞면(숫자·문양·조커)은 이미지 없이 코드로 그린다.

## 2. 어디에 쓰이나

| 이미지 | 쓰이는 곳 |
|---|---|
| `rose_*` 15종 | 테이블 위 로제(표정은 대사 키마다 지정, `data/dialogue.ko.json`), 오프닝·엔딩 대화 장면, 갤러리 "표정" 탭. `rose_true`는 TRUE/SECRET 엔딩에서만 |
| `cat_idle` / `cat_talk` | 라운지의 고양이 "불량"(대화 중엔 talk), 발코니 |
| `bg_room` | 테이블 화면 뒤 벽(카메라를 올리면 보임), 엔딩 기본 배경 |
| `table` | 테이블 화면 펠트·레일. 레일이 이미지 높이 55% 지점에 오도록 그린다 |
| `bg_lounge` | VIP 라운지(밤 사이 탐색) |
| `bg_office` | 로제의 사무실 |
| `bg_balcony` | 발코니(마커 회복 이벤트) |
| `op_alley` / `op_entrance` | 오프닝 — 비 오는 골목 / 카지노 입구 |
| `key_art` | 타이틀 배경, 갤러리·설정 배경 |
| `end_contract` | BAD 엔딩(계약서 서명 장면) |
| `end_contract_alt` | BAD 엔딩 마지막 컷(`end_contract` 다음, "그 손끝이…" 대사부터), 갤러리 "BAD END #2" |
| `end_freedom` | NORMAL 엔딩, GOOD 엔딩에서 "떠난다"를 고른 경우 |
| `end_stay` | GOOD 엔딩("남는다") |
| `end_true` | TRUE 엔딩 |
| `end_secret` | SECRET 엔딩 |
| `office_sofa` | 사무실 소파 — 일반 소파 이벤트(CG 1, 밤마다 한 번) |
| `special_office_drawer` | 사무실 서랍 속 숨겨진 물건(3밤부터, 단서 `clue_condom` 발견 연출) |
| `special_office` | 숨겨진 사무실 특별 이벤트(CG 2), 갤러리 "특별 CG #1" |
| `special_office_after` | 특별 이벤트 직후(CG 3), 갤러리 "특별 CG #2" |
| `card_back` | 덱(슈), 뒤집힌 카드, 몬테 셔플 |
| `chip` | HUD 칩 표시, 결과 화면, 칩 분수 연출 |
| `emblem` | 타이틀 로고 위 엠블럼 |
| `hands` | 테이블 화면 맨 아래 플레이어의 두 손 |
| `trick_*` | 손패 트릭 카드, 트릭 획득·사용 컷인 |
| `clue_*` | 단서 발견 확대 연출, 갤러리 "단서" 탭 |

## 3. 지금 어떤 이미지가 플레이스홀더인지 확인하는 법

- **디버그 패널**: `?debug=1` 로 접속 → 오른쪽 위 `DEBUG` → **"이미지 상태"** 칸에 `실제 이미지 n/53 · 플레이스홀더 m`과 플레이스홀더 키 목록이 나온다.
- **브라우저 콘솔**: 시작할 때 `[HOUSE EDGE] 플레이스홀더로 그린 이미지 m개 ...` 와 키 목록이 `console.info`로 한 번 찍힌다(전부 실제 이미지면 찍히지 않는다).
- 이미지가 없는 동안 브라우저 개발자 도구의 Network 탭에 `404` 가 보이는 것은 정상이다(없는 파일을 확인하는 과정).

## 4. 넣은 뒤 맞출 것 (디버그 모드)

1. **테이블 선 / 로제 위치**: `?debug=1` → "테이블 선 · 캐릭터 기준선"에서 `기준선 표시`를 켜고 슬라이더로 맞춘다.
   - `TABLE_LINE` 레일 높이(월드 y), `ROSE_SINK` 로제 아래 끝이 레일보다 얼마나 아래에 있을지(테이블이 허리를 가리도록 +), `ROSE_SIZE` 로제 크기, `ROSE_X` 가로 중심.
   - 맞춘 값은 이 브라우저에만 저장된다. 아래 텍스트 칸에 나오는 값을 `js/ui/layout.js` 의 `LAYOUT` 에 옮겨 적으면 모두에게 반영된다.
   - **현재 값(실제 그림 기준)**: `TABLE_LINE 800`, `TABLE_RAIL_RATIO 0.742`, `ROSE_SINK 46`, `ROSE_SIZE 840`, `ROSE_X 960`. 그림 아래 끝부터는 같은 색 펠트(`FELT_COLOR #6c2d3d`)를 이어 붙인다. `hands.png`는 반으로 나눠 왼손(x 0–700)·오른손(x 700–1536)을 화면 아래 양 구석에 따로 붙인다. 잘린 소매 끝은 무대 좌우·아래 끝 밖으로 나가게 두고 바깥쪽 60px은 마스크로 지운다(css `.tbl-hand`). 카드 위, 버튼·트릭 손패 아래.
2. **로제 표정 정렬**: 표정 그림마다 얼굴 위치·크기가 조금씩 달라서 표정별 보정값을 `data/rose_offsets.json` 에 둔다.
   - 자동: `node tools/align_rose.mjs` — 머리 꼭대기·몸 중심·어깨 폭(높이 65%)을 재고, 머리 영역이 `rose_idle` 과 가장 잘 겹치는 (offsetX, offsetY, scale)을 찾아 저장한다. `rose_*.png` 를 바꾸면 다시 돌린다(`--keep-manual` 이면 수동 조정한 표정은 그대로 둔다).
   - 수동: `?debug=1` → "표정 정렬 도구 열기". 기준 표정이 반투명(청록)으로 겹쳐 보이고, 화살표 키(Shift = 10px)·드래그로 위치, 슬라이더로 크기를 맞춘다. 결과는 바로 이 브라우저에 적용되고, `JSON 복사` 한 내용을 `data/rose_offsets.json` 에 붙여 넣으면 모두에게 반영된다.
   - 단위는 원본 이미지 픽셀(1254 기준), 아래 가운데를 기준점으로 scale 한 뒤 offset 만큼 옮긴다.
3. **클릭 영역(라운지·사무실·고양이)**: "클릭 영역"에서 `영역 표시 + 드래그 편집`을 켜면 영역이 보인다. 영역을 드래그해 옮기고 오른쪽 아래 모서리 손잡이로 크기를 바꾼 뒤 `JSON 복사` → `data/hotspots.json` 에 붙여 넣는다. 좌표는 배경 이미지 기준 퍼센트(x, y, w, h)라 해상도와 무관하다.

## 5. 사운드

| 파일 | 곡 이름(갤러리) | 쓰이는 곳 | 재생 | 길이 · 용량 |
|---|---|---|---|---|
| `bgm_title.mp3` | 메인 테마 | 타이틀(머무는 동안 반복) | 한 번 / 타이틀에서만 반복 | 3:14 · 4.4MB |
| `bgm_table.mp3` | 라비앙로즈의 테이블 | 테이블 평소 | 끊김 없는 반복 (0 → 153.282초) | 2:41 · 3.7MB |
| `bgm_tension.mp3` | 올인 | 테이블 하이라이트 | 끊김 없는 반복 (0 → 155.213초) | 2:43 · 3.7MB |
| `bgm_lounge.mp3` | VIP 라운지 | 오프닝(60%), 라운지·사무실, 발코니(50% + 로우패스) | 끊김 없는 반복 (0 → 149.997초) | 2:54 · 4.0MB |
| `bgm_ending.mp3` | 장미빛 새벽 | 엔딩 장면, (주제가가 없으면) 크레딧 | 한 번 | 2:58 · 4.1MB |
| `bgm_theme_vocal.mp3` | 주제가 | 크레딧 롤 | 한 번 | **아직 없음** |

모든 파일은 `assets/audio/` 에 둔다. 파일이 없는 곡은 WebAudio 합성 재즈 루프로 대체된다(파일이 있으면 항상 파일 우선).

- **가공 기준**: 앞뒤 무음(-55dB 이하) 제거 → 2패스 loudnorm으로 **-16 LUFS** (트루피크 -1.5dB) → 48kHz **192kbps CBR mp3**, 메타데이터 제거. 원본·wav는 저장소에 올리지 않는다(`.gitignore`).
  ```
  ffmpeg -i in.mp3 -af "silenceremove=start_periods=1:start_threshold=-55dB,areverse,silenceremove=start_periods=1:start_threshold=-55dB,areverse,loudnorm=I=-16:TP=-1.5:LRA=11:measured_I=..:measured_TP=..:measured_LRA=..:measured_thresh=..:offset=..:linear=true" -ar 48000 tmp.wav
  ffmpeg -i tmp.wav -map_metadata -1 -c:a libmp3lame -b:a 192k out.mp3
  ```
- **반복 지점**: 반복 곡들은 끝에 페이드아웃이 있어서, 페이드 직전에 곡 첫머리와 가장 비슷한 지점을 반복 끝(`loopEnd`, 초)으로 골랐다. 값은 `js/assets/manifest.js` 의 `BGM_TRACKS`. 재생할 때 반복 끝 80ms에 곡 첫머리를 등전력 크로스페이드로 미리 섞어 두므로 이음새가 들리지 않는다. 곡을 바꾸면 `loopEnd` 를 다시 잡아야 한다(없으면 곡 전체를 반복).
- **주제가 추가**: `bgm_theme_vocal.mp3` 를 넣고 `BGM_TRACKS.theme_vocal` 의 `present: false` 를 지우면 크레딧과 갤러리에서 바로 쓰인다.

효과음(카드, 셔플, 칩, 버스트, 블랙잭, 심장 박동 등)은 전부 WebAudio로 합성하므로 파일이 필요 없다.
