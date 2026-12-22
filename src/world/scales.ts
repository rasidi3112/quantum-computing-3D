import type { ScaleKey } from '../engine/scaleCamera';

const deg = (value: number): number => (value * Math.PI) / 180;
const FULL = Math.PI * 40;

export type LevelId = 'lab' | 'kriostat' | 'sampel' | 'chip' | 'transmon' | 'sambungan' | 'atom';

/** Pose kamera yang disarankan di sepanjang zoom, dari ruangan sampai atom. */
export const SCALE_KEYS: readonly ScaleKey[] = [
  { logSpan: Math.log10(4.6), focusY: 0.72, azimuth: 0.3, elevation: deg(7), minElevation: deg(1), maxElevation: deg(28), swing: FULL },
  { logSpan: Math.log10(3.5), focusY: 0.74, azimuth: 0.34, elevation: deg(6), minElevation: deg(0), maxElevation: deg(28), swing: FULL },
  { logSpan: Math.log10(1.5), focusY: 0.615, azimuth: 0.42, elevation: deg(2.5), minElevation: deg(-9), maxElevation: deg(30), swing: FULL },
  { logSpan: Math.log10(0.36), focusY: 0.062, azimuth: 0.3, elevation: deg(5), minElevation: deg(-12), maxElevation: deg(16), swing: FULL },
  { logSpan: Math.log10(0.085), focusY: 0.0, azimuth: 0.36, elevation: deg(33), minElevation: deg(6), maxElevation: deg(48), swing: FULL },
  { logSpan: Math.log10(0.0165), focusY: 0, azimuth: 0.42, elevation: deg(43), minElevation: deg(14), maxElevation: deg(86), swing: FULL },
  { logSpan: Math.log10(1.05e-3), focusY: 0, azimuth: 0.46, elevation: deg(48), minElevation: deg(16), maxElevation: deg(87), swing: FULL },
  { logSpan: Math.log10(3e-5), focusY: 0, azimuth: 0.5, elevation: deg(44), minElevation: deg(20), maxElevation: deg(86), swing: FULL },
  { logSpan: Math.log10(8e-7), focusY: 0, azimuth: 0.52, elevation: deg(37), minElevation: deg(14), maxElevation: deg(80), swing: 1.3 },
  { logSpan: Math.log10(9e-8), focusY: 0, azimuth: 0.42, elevation: deg(22), minElevation: deg(4), maxElevation: deg(60), swing: 0.9 },
  { logSpan: Math.log10(8.5e-9), focusY: 0, azimuth: 0.36, elevation: deg(13), minElevation: deg(-6), maxElevation: deg(42), swing: 0.8 },
  { logSpan: Math.log10(3.6e-9), focusY: 0, azimuth: 0.36, elevation: deg(13), minElevation: deg(-6), maxElevation: deg(42), swing: 0.8 },
];

/** Rentang pandang tujuan tiap tingkat, meter. */
export const LEVEL_SPAN: Record<LevelId, number> = {
  lab: 3.5,
  kriostat: 1.5,
  sampel: 0.36,
  chip: 0.0205,
  transmon: 1.05e-3,
  sambungan: 8e-7,
  atom: 8.5e-9,
};

export const LEVEL_ORDER: readonly LevelId[] = ['lab', 'kriostat', 'sampel', 'chip', 'transmon', 'sambungan', 'atom'];

/** Tingkat yang paling dekat dengan rentang pandang tertentu. */
export function nearestLevel(logSpan: number): LevelId {
  let best: LevelId = 'lab';
  for (const id of LEVEL_ORDER) {
    if (Math.abs(Math.log10(LEVEL_SPAN[id]) - logSpan) < Math.abs(Math.log10(LEVEL_SPAN[best]) - logSpan)) best = id;
  }
  return best;
}
