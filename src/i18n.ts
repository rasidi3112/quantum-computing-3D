import { signal } from '@preact/signals';

export type Language = 'en' | 'id';

const KEY = 'language';

/** Pilihan yang tersimpan, lalu bahasa peramban, lalu Inggris. */
function initial(): Language {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(KEY);
  } catch {
    // Penyimpanan bisa diblokir peramban; pilihannya cukup berlaku selama halaman terbuka.
  }
  if (saved === 'en' || saved === 'id') return saved;
  const known = navigator.languages.map((l) => l.slice(0, 2).toLowerCase()).find((l) => l === 'en' || l === 'id');
  return known === 'id' ? 'id' : 'en';
}

export const language = signal<Language>(initial());

export function setLanguage(next: Language): void {
  language.value = next;
  try {
    localStorage.setItem(KEY, next);
  } catch {
    // Lihat catatan di initial().
  }
}

/** Teks dalam bahasa aktif. Komponen yang memanggilnya ikut diperbarui saat bahasanya diganti. */
export const tr = (en: string, id: string): string => (language.value === 'id' ? id : en);

/** Teks di dalam data: dipilih saat ditampilkan, jadi selalu mengikuti bahasa aktif. */
export type Text = () => string;
export const text = (en: string, id: string): Text => () => tr(en, id);
