import { signal } from '@preact/signals';
import { tr } from '../i18n';
import type { LevelId } from '../world/scales';

export type View = 'mesin' | 'masalah' | 'rakit';
export type ProblemId = 'dasar' | 'grover' | 'shor' | 'hidrogen' | 'maxcut' | 'koreksi';

export const view = signal<View>('mesin');
export const problem = signal<ProblemId>('grover');
export const level = signal<LevelId>('kriostat');
/** log10 rentang pandang saat ini (meter), untuk penggaris skala. */
export const logSpan = signal(Math.log10(1.5));
/** Meter per piksel CSS di bidang fokus, untuk batang skala. */
export const metersPerPixel = signal(1e-3);

export const labelsOn = signal(true);
export const signalsOn = signal(false);
export const shieldsOn = signal(false);
export const waveOn = signal(false);
export const phaseDifference = signal(Math.PI / 2);

export const factsOpen = signal(false);
/** Layar penuh tanpa panel dan label. */
export const clean = signal(false);
/** Panel bawah di layar sempit: ringkas atau terbuka. */
export const sheetOpen = signal(false);

export const loading = signal<{ done: number; total: number; label: string } | null>({ done: 0, total: 1, label: tr('Getting ready', 'Menyiapkan') });
export const failure = signal<string | null>(null);

const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
export const reducedMotion = signal(motion.matches);
motion.addEventListener('change', () => {
  reducedMotion.value = motion.matches;
});

export const narrow = signal(window.innerWidth < 900);
window.addEventListener('resize', () => {
  narrow.value = window.innerWidth < 900;
});
