import { language } from '../i18n';

/** Angka mengikuti bahasa aktif: 1.5 dalam bahasa Inggris, 1,5 dalam bahasa Indonesia. */
export function decimal(value: number, digits: number): string {
  const plain = value.toFixed(digits).replace('-', '−');
  return language.value === 'id' ? plain.replace('.', ',') : plain;
}

const UNITS: readonly [number, string][] = [[1, 'm'], [1e-2, 'cm'], [1e-3, 'mm'], [1e-6, 'µm'], [1e-9, 'nm']];

/** Panjang dalam satuan yang enak dibaca, misalnya 1,5 m atau 8,5 nm. */
export function length(meters: number): string {
  for (const [size, name] of UNITS) {
    if (meters >= size * 0.995) {
      const value = meters / size;
      return `${value >= 100 ? Math.round(value) : decimal(value, value >= 10 ? 0 : 1).replace(/[.,]0$/, '')} ${name}`;
    }
  }
  return `${decimal(meters / 1e-9, 2)} nm`;
}

export function thousands(value: number): string {
  return Math.round(value).toLocaleString(language.value === 'id' ? 'id-ID' : 'en-US');
}

export const percentage = (value: number, digits = 1): string => `${decimal(value * 100, digits)}%`;

/** Persentase ringkas untuk label: 50%, 47,3%, 0%. */
export function percent(value: number): string {
  const p = value * 100;
  const digits = Math.abs(p - Math.round(p)) < 0.05 ? 0 : 1;
  return `${decimal(p, digits)}%`;
}
