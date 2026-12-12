// 이미지 키 → 경로. 파일명과 경로는 ASSETS.md의 표와 동일하며 절대 바꾸지 않는다.
// 실제 PNG를 이 경로에 넣으면 코드 수정 없이 바로 반영된다(없으면 loader.js가 플레이스홀더를 만든다).

export const ROSE_FACES = [
  'rose_greet', 'rose_idle', 'rose_tease', 'rose_think', 'rose_decide', 'rose_gift', 'rose_impressed',
  'rose_warning', 'rose_cheat', 'rose_houserule', 'rose_blackjack', 'rose_win', 'rose_lose', 'rose_clue', 'rose_true',
];

export const GROUPS = {
  char: ROSE_FACES,
  cat: ['cat_idle', 'cat_talk'],
  bg: ['bg_room', 'table', 'bg_lounge', 'bg_office', 'bg_balcony', 'op_alley', 'op_entrance', 'key_art'],
  cg: [
    'end_contract', 'end_contract_alt', 'end_freedom', 'end_stay', 'end_true', 'end_secret',
    // 사무실: 일반 소파(CG 1), 숨겨진 서랍, 특별 이벤트(CG 2), 직후(CG 3)
    'office_sofa', 'special_office_drawer', 'special_office', 'special_office_after',
  ],
  ui: ['card_back', 'chip', 'emblem', 'hands'],
  trick: [
    'trick_mirror', 'trick_hawkeye', 'trick_counting', 'trick_breath', 'trick_insurance',
    'trick_ace', 'trick_reshuffle', 'trick_tear', 'trick_champagne', 'trick_swap',
  ],
  clue: [
    'clue_ledger', 'clue_drink_note', 'clue_old_chip', 'clue_photo', 'clue_receipt',
    'clue_contract_draft', 'clue_letter', 'clue_ring',
  ],
};

export const SIZES = {
  char: [1024, 1024],
  cat: [1024, 1024],
  bg: [1536, 1024],
  cg: [1536, 1024],
  trick: [1024, 1024],
  clue: [1024, 1024],
  card_back: [1024, 1536],
  chip: [1024, 1024],
  emblem: [1024, 1024],
  hands: [1536, 1024],
};

export const MANIFEST = {};
export const KEY_GROUP = {};
for (const [group, keys] of Object.entries(GROUPS)) {
  for (const key of keys) {
    MANIFEST[key] = `assets/img/${group}/${key}.png`;
    KEY_GROUP[key] = group;
  }
}

export const AUDIO = {
  bgm_title: 'assets/audio/bgm_title.mp3',
  bgm_table: 'assets/audio/bgm_table.mp3',
  bgm_tension: 'assets/audio/bgm_tension.mp3',
  bgm_lounge: 'assets/audio/bgm_lounge.mp3',
  bgm_ending: 'assets/audio/bgm_ending.mp3',
  bgm_theme_vocal: 'assets/audio/bgm_theme_vocal.mp3',
};

/**
 * BGM 곡 목록. id는 코드·스토리에서 부르는 이름.
 *  loop: 반복 여부. loopStart/loopEnd(초): 반복 구간(곡 끝 페이드아웃 앞, 첫머리와 가장 닮은 지점. tools/에서 측정).
 *  resume: 다른 곡으로 갔다 돌아오면 이어서 재생.
 *  loopable: 평소엔 한 번만 재생하지만 화면에 따라 반복할 수 있음(타이틀).
 */
export const BGM_TRACKS = {
  title: { file: 'bgm_title', name: '메인 테마', loop: false, loopable: true },
  table: { file: 'bgm_table', name: '라비앙로즈의 테이블', loop: true, resume: true, loopStart: 0, loopEnd: 153.282 },
  tension: { file: 'bgm_tension', name: '올인', loop: true, resume: true, loopStart: 0, loopEnd: 155.2129 },
  lounge: { file: 'bgm_lounge', name: 'VIP 라운지', loop: true, resume: true, loopStart: 0, loopEnd: 149.9967 },
  ending: { file: 'bgm_ending', name: '장미빛 새벽', loop: false },
  // 주제가 파일은 아직 없다. assets/audio/bgm_theme_vocal.mp3를 넣고 present를 지우면(또는 true) 크레딧·갤러리에서 바로 쓰인다.
  // (없는 파일을 매번 요청하면 콘솔에 404가 찍히므로 표시해 둔다)
  theme_vocal: { file: 'bgm_theme_vocal', name: '주제가', loop: false, present: false },
};

/** 트릭 id → 이미지 키 */
export const TRICK_IMAGE = {
  mirror: 'trick_mirror',
  hawkeye: 'trick_hawkeye',
  counting: 'trick_counting',
  breath: 'trick_breath',
  insurance: 'trick_insurance',
  ace: 'trick_ace',
  reshuffle: 'trick_reshuffle',
  tear: 'trick_tear',
  champagne: 'trick_champagne',
  handswap: 'trick_swap',
};
