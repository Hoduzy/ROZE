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
  cg: ['end_contract', 'end_contract_alt', 'end_freedom', 'end_stay', 'end_true', 'end_secret'],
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
  bgm_table: 'assets/audio/bgm_table.mp3',
  bgm_lounge: 'assets/audio/bgm_lounge.mp3',
  bgm_ending: 'assets/audio/bgm_ending.mp3',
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
