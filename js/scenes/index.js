// 씬 등록부
import { TitleScene } from './title.js';
import { OpeningScene } from './opening.js';
import { TableScene } from './table.js';
import { LoungeScene } from './lounge.js';
import { OfficeScene } from './office.js';
import { BalconyScene } from './balcony.js';
import { EndingScene } from './ending.js';
import { GalleryScene } from './gallery.js';
import { SettingsScene } from './settings.js';

export const SCENES = {
  title: TitleScene,
  opening: OpeningScene,
  table: TableScene,
  lounge: LoungeScene,
  office: OfficeScene,
  balcony: BalconyScene,
  ending: EndingScene,
  gallery: GalleryScene,
  settings: SettingsScene,
};
