import type { SourceId } from '../app/sources';
import { text, type Language, type Text } from '../i18n';
import type { LevelId } from '../world/scales';
import { levelsEn } from './levels.en';
import { levelsId } from './levels.id';

export interface LevelContent {
  readonly title: string;
  readonly size: string;
  readonly lead: string;
  readonly body: readonly string[];
  readonly facts: readonly (readonly [value: string, meaning: string])[];
  /** Apa yang disederhanakan atau hanya ilustrasi pada tampilan ini. */
  readonly honest: string;
  readonly sources: readonly SourceId[];
}

export const LEVEL_NAMES: Record<LevelId, Text> = {
  lab: text('Lab', 'Ruang lab'),
  kriostat: text('Dilution fridge', 'Kulkas dilusi'),
  sampel: text('Coldest stage', 'Tahap terdingin'),
  chip: text('Chip', 'Chip'),
  transmon: text('One qubit', 'Satu qubit'),
  sambungan: text('Junction', 'Sambungan'),
  atom: text('Atoms', 'Atom'),
};

/** Tulisan tombol yang membawa pengguna ke tingkat tersebut. */
export const LEVEL_ENTER: Record<LevelId, Text> = {
  lab: text('Back to the lab', 'Kembali ke ruang lab'),
  kriostat: text('Zoom in to the fridge', 'Masuk ke kulkas dilusi'),
  sampel: text('Zoom in to the coldest stage', 'Masuk ke tahap terdingin'),
  chip: text('Zoom in to the chip', 'Masuk ke chip'),
  transmon: text('Zoom in to one qubit', 'Masuk ke satu qubit'),
  sambungan: text('Zoom in to the junction', 'Masuk ke sambungan'),
  atom: text('Zoom in to the atoms', 'Masuk ke atom'),
};

export const LEVELS: Record<Language, Record<LevelId, LevelContent>> = { en: levelsEn, id: levelsId };
