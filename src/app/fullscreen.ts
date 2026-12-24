import { clean, factsOpen } from './store';

/**
 * Layar penuh yang bersih: semua panel dan label hilang, tinggal gambar 3D-nya.
 * Kalau peramban menolak layar penuh (misalnya di iPhone), panelnya tetap disembunyikan.
 */
export function enterFullscreen(): void {
  clean.value = true;
  document.querySelector<HTMLElement>('#scene')?.focus({ preventScroll: true });
  document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => undefined);
}

export function exitFullscreen(): void {
  clean.value = false;
  if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
}

/** Pasang tombol F dan Esc, dan ikuti bila pengguna keluar lewat peramban. */
export function watchFullscreen(): void {
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement) clean.value = false;
    // Izin layar penuh bisa datang setelah pengguna terlanjur keluar.
    else if (!clean.value) exitFullscreen();
  });
  window.addEventListener('keydown', (event) => {
    const typing = event.target instanceof HTMLInputElement && event.target.type !== 'range';
    if (typing || factsOpen.value || event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.key === 'Escape' && clean.value) exitFullscreen();
    if (event.key.toLowerCase() !== 'f') return;
    if (clean.value) exitFullscreen();
    else enterFullscreen();
  });
}
