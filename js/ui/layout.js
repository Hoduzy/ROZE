// 테이블 화면 레이아웃 상수. 실제 이미지를 넣은 뒤 ?debug=1 의 "테이블 선" 슬라이더로 맞추고 값을 여기에 옮겨 적는다.
import * as Save from '../core/save.js';

export const LAYOUT = {
  /** 무대(월드) 크기: 1920×1620. 화면은 위(0) 또는 아래(540)를 보여준다 */
  WORLD_H: 1620,
  CAM_DOWN: 540,
  /** 테이블 레일 선(월드 y). table.png 레일의 윗선이 이 선에 맞춰진다 */
  TABLE_LINE: 800,
  /** table.png에서 레일 윗선이 있는 높이 비율 (실제 그림: 760/1024) */
  TABLE_RAIL_RATIO: 0.742,
  /** 플레이스홀더 테이블 그림의 레일 비율 */
  TABLE_RAIL_RATIO_PLACEHOLDER: 0.55,
  /** 실제 table.png의 펠트 색(그림 아래쪽에서 이어지는 바닥) */
  FELT_COLOR: '#6c2d3d',
  /** 캐릭터 이미지 아래 끝이 레일보다 이만큼 아래(테이블이 허리를 가림) */
  ROSE_SINK: 46,
  /** 캐릭터 표시 크기(정사각) */
  ROSE_SIZE: 840,
  /** 캐릭터 가로 중심 */
  ROSE_X: 960,
};

/** 디버그 모드에서 조정한 값(이 브라우저에만 저장)을 반영 */
export function applyLayoutOverrides(debug) {
  if (!debug) return;
  const o = Save.load('layoutOverride', null);
  if (o && typeof o === 'object') {
    for (const k of ['TABLE_LINE', 'ROSE_SINK', 'ROSE_SIZE', 'ROSE_X']) if (typeof o[k] === 'number') LAYOUT[k] = o[k];
  }
}
