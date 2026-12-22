import { Color } from 'three';

/**
 * Warna fase kuantum: roda warna OKLCH dengan terang dan kroma tetap, sehingga tidak ada
 * fase yang tampak "lebih penting". Fase 0 = emas, fase pi (tanda minus) = biru.
 */
export const PHASE_HUE = 80;
const LIGHTNESS = 0.78;
const CHROMA = 0.142;

export function phaseColor(angle: number, target = new Color()): Color {
  const h = ((PHASE_HUE * Math.PI) / 180) + angle;
  const a = CHROMA * Math.cos(h);
  const b = CHROMA * Math.sin(h);
  const l = (LIGHTNESS + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (LIGHTNESS - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (LIGHTNESS - 0.0894841775 * a - 1.291485548 * b) ** 3;
  // Keluaran linear, sesuai ruang kerja three.js
  return target.setRGB(
    Math.max(0, 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    Math.max(0, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    Math.max(0, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  );
}

/** Versi CSS dari warna yang sama, untuk legenda dan grafik. */
export const phaseCss = (angle: number): string => `oklch(${LIGHTNESS} ${CHROMA} ${(PHASE_HUE + (angle * 180) / Math.PI).toFixed(1)})`;

export const PHASE_GLSL = /* glsl */ `
vec3 phaseColor(float angle) {
  float h = ${((PHASE_HUE * Math.PI) / 180).toFixed(6)} + angle;
  float a = ${CHROMA} * cos(h);
  float b = ${CHROMA} * sin(h);
  float l = pow(${LIGHTNESS} + 0.3963377774 * a + 0.2158037573 * b, 3.0);
  float m = pow(${LIGHTNESS} - 0.1055613458 * a - 0.0638541728 * b, 3.0);
  float s = pow(${LIGHTNESS} - 0.0894841775 * a - 1.291485548 * b, 3.0);
  return max(vec3(0.0), vec3(
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s));
}`;
