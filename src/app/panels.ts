import type { Insets } from '../engine/viewer';

type Side = keyof Insets;

/**
 * Panel mendaftarkan elemennya di sini. Dari ukurannya dihitung area kanvas yang
 * benar-benar bebas, sehingga objek 3D selalu berada di tengah area itu.
 */
const elements = new Map<Side, Set<HTMLElement>>();
let listener: ((insets: Insets) => void) | null = null;

function measure(): void {
  const insets: Insets = { left: 0, right: 0, top: 0, bottom: 0 };
  const { innerWidth, innerHeight } = window;
  for (const [side, set] of elements) {
    for (const element of set) {
      const box = element.getBoundingClientRect();
      if (box.width === 0 || box.height === 0) continue;
      let covered = { left: box.right, right: innerWidth - box.left, top: box.bottom, bottom: innerHeight - box.top }[side];
      // Lembar bawah yang sedang dibuka penuh menutupi 3D sementara; objeknya tidak perlu ikut mengecil.
      if (element.classList.contains('open')) covered = Math.min(covered, innerHeight * 0.45);
      insets[side] = Math.max(insets[side], covered);
    }
  }
  listener?.(insets);
}

const observer = new ResizeObserver(measure);
window.addEventListener('resize', measure);

export function onPanelsChange(callback: (insets: Insets) => void): void {
  listener = callback;
  measure();
}

/** Ref Preact: `<aside ref={panelRef('right')}>`. */
const refs = new Map<Side, (element: HTMLElement | null) => () => void>();
export function panelRef(side: Side): (element: HTMLElement | null) => (() => void) | undefined {
  let ref = refs.get(side);
  if (!ref) {
    ref = (element) => {
      if (!element) return () => undefined;
      const set = elements.get(side) ?? new Set();
      elements.set(side, set);
      set.add(element);
      observer.observe(element);
      measure();
      return () => {
        set.delete(element);
        observer.unobserve(element);
        measure();
      };
    };
    refs.set(side, ref);
  }
  return ref;
}
