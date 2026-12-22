/**
 * Ukuran kriostat, meter. Titik nol adalah sambungan Josephson di permukaan chip,
 * karena ke situlah seluruh zoom menuju.
 *
 * Jarak antar pelat (200, 290, 250, 170, 140 mm) dan suhunya mengikuti tabel 1
 * Krinner dkk., EPJ Quantum Technology 6, 2 (2019) untuk kulkas dilusi Bluefors XLD400.
 */
export interface CryoStage {
  readonly id: 'flange' | 'fifty' | 'four' | 'still' | 'cold' | 'mixing';
  readonly y: number;
  readonly radius: number;
  readonly thickness: number;
}

export const CRYO_STAGES = [
  { id: 'flange', y: 1.245, radius: 0.335, thickness: 0.016 },
  { id: 'fifty', y: 1.045, radius: 0.292, thickness: 0.01 },
  { id: 'four', y: 0.755, radius: 0.262, thickness: 0.01 },
  { id: 'still', y: 0.505, radius: 0.236, thickness: 0.009 },
  { id: 'cold', y: 0.335, radius: 0.218, thickness: 0.008 },
  { id: 'mixing', y: 0.195, radius: 0.205, thickness: 0.009 },
] as const satisfies readonly CryoStage[];

export const stageOf = (id: CryoStage['id']): CryoStage => CRYO_STAGES.find((s) => s.id === id)!;

/** Tinggi titik nol dari lantai lab. */
export const FLOOR = -0.98;
export const CEILING = 2.5;

/** Kabel koaksial semi-kaku UT-085: diameter 0,085 inci. */
export const COAX_RADIUS = 0.00108;

/** Kemasan chip, meter. */
export const PACKAGE = { width: 0.064, depth: 0.046, height: 0.011 } as const;

/** Chip, milimeter. */
export const CHIP = {
  width: 18,
  depth: 11.4,
  thickness: 0.5,
  columns: 8,
  pitch: 1.95,
  rowOffset: 1.4,
  /** Kolom dan baris transmon yang menjadi tujuan zoom. */
  targetColumn: 4,
  targetRow: 0,
} as const;
