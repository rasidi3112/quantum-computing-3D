import { Group, Mesh, Vector2 } from 'three';
import { Assembly, circleLoop, plate, roundedRectLoop, StripBuilder, type Loop } from '../engine/geometry';
import { CPW, POCKET } from './chipLayout';
import type { FilmMaterials } from './filmMaterials';

/** Ketebalan film dan elektroda, mikrometer. Titik nol = tengah lapisan penghalang. */
export const FILM = { barrier: 0.0015, bottom: 0.03, top: 0.06, pad: 0.2 } as const;
export const SUBSTRATE = -(FILM.barrier / 2 + FILM.bottom);
/** Sisi petak substrat yang diambil alih lapisan sambungan, mikrometer. */
export const JUNCTION_PATCH = 14;

const loop = (points: readonly (readonly [number, number])[]): Loop => ({ points: points.map(([x, z]) => new Vector2(x, z)), smooth: false });

/** Transmon tujuan dalam mikrometer: dua bantalan kapasitor dengan satu sambungan di tengahnya. */
export function buildTransmon(film: FilmMaterials): Group {
  const parts = new Assembly();
  const um = 1000;
  const size = POCKET.size * um;
  const top = SUBSTRATE + FILM.pad;

  const square = (s: number): Vector2[] => [new Vector2(-s / 2, -s / 2), new Vector2(s / 2, -s / 2), new Vector2(s / 2, s / 2), new Vector2(-s / 2, s / 2)];
  parts.add(film.silicon, new StripBuilder().polygon(square(size + 4), [square(JUNCTION_PATCH)], SUBSTRATE).build());

  // Bibir bidang tanah di sekeliling kantong, dengan celah untuk empat saluran
  const slot = ((CPW.center + 2 * CPW.gap) * um) / 2;
  const couple = POCKET.couplerOffset * um;
  const half = size / 2;
  const rim = 26;
  for (const side of [-1, 1]) {
    const spans = [[-half - rim, -couple - slot], [-couple + slot, couple - slot], [couple + slot, half + rim]];
    for (const [a, b] of spans) {
      parts.add(film.pad, plate({ outer: roundedRectLoop(side * (half + rim / 2), (a + b) / 2, rim, b - a, 1.2), bottom: SUBSTRATE, top, bevel: 0.04, texel: 40 }));
    }
    parts.add(film.pad, plate({ outer: roundedRectLoop(0, side * (half + rim / 2), size, rim, 1.2), bottom: SUBSTRATE, top, bevel: 0.04, texel: 40 }));
  }

  for (const s of [-1, 1]) {
    const z = (s * (POCKET.padGap + POCKET.padHeight) * um) / 2;
    parts.add(film.pad, plate({ outer: roundedRectLoop(0, z, POCKET.padWidth * um, POCKET.padHeight * um, 14, 0, 14), bottom: SUBSTRATE, top, bevel: 0.05, texel: 40 }));
    for (const d of [-1, 1]) {
      const x = d * ((POCKET.padWidth - POCKET.couplerWidth) / 2) * um;
      parts.add(film.pad, plate({ outer: roundedRectLoop(x, s * couple, POCKET.couplerWidth * um, POCKET.couplerHeight * um, 6, 0, 10), bottom: SUBSTRATE, top, bevel: 0.05, texel: 40 }));
      const from = d * (POCKET.padWidth / 2) * um - d * 6;
      const to = d * (half + rim);
      parts.add(film.pad, plate({ outer: roundedRectLoop((from + to) / 2, s * couple, Math.abs(to - from), CPW.center * um, 1, 0, 6), bottom: SUBSTRATE, top, bevel: 0.05, texel: 40 }));
    }
    // Tambalan yang menyambungkan kaki aluminium ke bantalan niobium
    parts.add(film.aluminium, plate({ outer: roundedRectLoop(0, s * 19.5, 11, 7, 0.8), bottom: top - 0.02, top: top + 0.1, bevel: 0.03, texel: 1 }));
  }

  // Kaki aluminium yang meruncing menuju sambungan
  const edge = JUNCTION_PATCH / 2;
  const legTop = SUBSTRATE + FILM.top;
  const taper = (z: number): number => 0.45 + 2.6 * Math.max(0, (Math.abs(z) - JUNCTION_PATCH / 2) / 11.5) ** 1.4;
  for (const s of [-1, 1]) {
    const x = s > 0 ? -0.9 : 0;
    const steps = 14;
    const right: [number, number][] = [];
    const left: [number, number][] = [];
    for (let i = 0; i <= steps; i++) {
      const z = edge - 0.05 + ((18.5 - edge) * i) / steps;
      const shift = x * Math.max(0, 1 - (z - 4) / 9);
      right.push([shift + taper(z), s * z]);
      left.unshift([shift - taper(z), s * z]);
    }
    parts.add(film.aluminium, plate({ outer: loop([...right, ...left]), bottom: SUBSTRATE, top: legTop, bevel: 0.012, texel: 1 }));
  }
  const group = parts.build();
  group.name = 'transmon';
  for (const child of group.children) if (child instanceof Mesh && child.material === film.silicon) child.castShadow = false;
  return group;
}

export { circleLoop, loop };
