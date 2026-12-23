import { Matrix4, Vector3 } from 'three';
import { tileableNoise } from '../engine/textures';
import { createRng } from '../quantum/rng';

export const LATTICE_CONSTANT = 0.40495;

export type Species = 'logam-bawah' | 'logam-atas' | 'aluminium-oksida' | 'oksigen';

export interface AtomCloud {
  /** x, y, z (nm) dan jari-jari gambar per atom, diurutkan dari yang terdekat dengan pusat. */
  readonly spheres: Float32Array;
  readonly species: Uint8Array;
  /** Banyaknya atom di bagian tengah, yang cukup digambar saat zoom sudah sangat dekat. */
  readonly nearCount: number;
}

export const SPECIES: readonly Species[] = ['logam-bawah', 'logam-atas', 'aluminium-oksida', 'oksigen'];
const RADII = [0.1432, 0.1432, 0.092, 0.122];

/** Kotak yang diisi atom: selembar tipis yang lebar, dan bagian tengah yang lebih dalam. */
const WIDE = { x: 96, topX: 79.5, bottom: -30.6, top: 60.4, front: 0.36, back: 0.06 };
/** Lebar pinggiran tempat atom menipis, supaya petaknya tidak berbatas tajam. */
const FEATHER = 16;
const DEEP = { x: 17, y: 10.5, back: -2.1 };
const MIDDLE = { x: 31, y: 18, back: -0.3 };

/**
 * Daerah penghalang pada skala atom: aluminium kristal (fcc, bidang 111 sejajar antarmuka,
 * seperti film hasil penguapan) mengapit oksida amorf setebal 1 sampai 2 nm.
 */
export function buildBarrierAtoms(): AtomCloud {
  const noise = tileableNoise(64, 5, 3, 40);
  const surface = (x: number, z: number, shift: number): number => {
    const u = Math.floor(((x / 40 + 9 + shift) % 1) * 64);
    const v = Math.floor(((z / 40 + 4.5 + shift * 0.7) % 1) * 64);
    return noise[v * 64 + u] - 0.5;
  };
  const edgeRng = createRng(77);
  const lowerFace = (x: number, z: number): number => -0.74 + 0.85 * surface(x, z, 0);
  const upperFace = (x: number, z: number): number => 0.74 + 0.95 * surface(x, z, 0.37);
  const inside = (x: number, y: number, z: number): boolean => {
    if (z > WIDE.front || Math.abs(x) > (y > 0 ? WIDE.topX : WIDE.x) || y < WIDE.bottom || y > WIDE.top) return false;
    if (Math.abs(x) <= DEEP.x && Math.abs(y) <= DEEP.y) return z >= DEEP.back;
    if (Math.abs(x) <= MIDDLE.x && Math.abs(y) <= MIDDLE.y) return z >= MIDDLE.back;
    return z >= WIDE.back && (y > 0 || edgeRng() < (WIDE.x - Math.abs(x)) / FEATHER);
  };

  const spheres: number[] = [];
  const species: number[] = [];
  const add = (x: number, y: number, z: number, kind: number): void => {
    spheres.push(x, y, z, RADII[kind]);
    species.push(kind);
  };

  // Butir kolumnar: [batas kiri, batas kanan, putaran pada sumbu 111, kemiringan kecil]
  const grains = {
    lower: [[-110, -88, 0.5, 0.01], [-88, -64, 0.12, -0.02], [-64, -42, 0.66, -0.01], [-42, -19, 0.31, 0.03], [-19, 3.5, 0.02, -0.02], [3.5, 24, 0.55, 0.035], [24, 47, 0.83, 0], [47, 71, 0.2, 0.02], [71, 110, 0.7, -0.01]],
    upper: [[-110, -58, 0.45, -0.01], [-58, -36, 0.2, 0.02], [-36, -10.5, 0.72, -0.03], [-10.5, 12.5, 0.4, 0.025], [12.5, 38, 0.1, -0.02], [38, 62, 0.9, 0.01], [62, 110, 0.3, -0.02]],
  } as const;
  const spacing = LATTICE_CONSTANT / Math.sqrt(2);
  const layer = LATTICE_CONSTANT / Math.sqrt(3);
  const rowStep = (spacing * Math.sqrt(3)) / 2;
  const point = new Vector3();
  for (const [side, list] of Object.entries(grains) as ['lower' | 'upper', typeof grains.lower | typeof grains.upper][]) {
    for (const [x0, x1, spin, tilt] of list) {
      const rotation = new Matrix4().makeRotationZ(tilt).multiply(new Matrix4().makeRotationY(spin));
      const center = Math.max(-WIDE.x, Math.min(WIDE.x, (x0 + x1) / 2));
      const reach = (Math.min(x1, WIDE.x) - Math.max(x0, -WIDE.x)) / 2 + 3;
      const columns = Math.ceil(reach / spacing) + 6;
      const rows = Math.ceil(reach / rowStep) + 6;
      const layers = Math.ceil((side === 'lower' ? -WIDE.bottom : WIDE.top) / layer) + 4;
      const direction = side === 'lower' ? -1 : 1;
      for (let l = 0; l <= layers; l++) {
        // Susunan ABC khas fcc
        const stack = (l * direction * 1 + 300) % 3;
        for (let r = -rows; r <= rows; r++) {
          for (let c = -columns; c <= columns; c++) {
            point.set((c + (((r % 2) + 2) % 2) / 2 + stack / 2) * spacing, direction * (l * layer + 0.35), (r + stack / 3) * rowStep).applyMatrix4(rotation);
            const x = point.x + center;
            const { y, z } = point;
            // Batas butir sedikit bergelombang
            const wave = 0.35 * Math.sin(y * 0.9 + x0);
            if (x < x0 + wave + 0.1 || x > x1 + 0.35 * Math.sin(y * 0.9 + x1) - 0.1 || !inside(x, y, z)) continue;
            if (side === 'lower' ? y < lowerFace(x, z) : y > upperFace(x, z)) add(x, y, z, side === 'lower' ? 0 : 1);
          }
        }
      }
    }
  }

  // Oksida amorf: penempatan acak berurutan dengan jarak minimum setara ikatan Al-O
  const rng = createRng(1234);
  const minimum = 0.196;
  const cells = new Map<number, number[]>();
  const oxide: Vector3[] = [];
  const key = (i: number, j: number, k: number): number => (i + 400) * 1_000_000 + (j + 40) * 1000 + (k + 40);
  const attempts = 340_000;
  for (let n = 0; n < attempts; n++) {
    const deep = rng() < 0.5;
    const x = (rng() * 2 - 1) * (deep ? DEEP.x : WIDE.x);
    const z = deep ? DEEP.back + rng() * (WIDE.front - DEEP.back) : WIDE.back + rng() * (WIDE.front - WIDE.back);
    const low = lowerFace(x, z) + 0.16;
    const high = upperFace(x, z) - 0.16;
    const y = low + rng() * (high - low);
    const [i, j, k] = [Math.floor(x / minimum), Math.floor(y / minimum), Math.floor(z / minimum)];
    let free = true;
    search: for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
      for (const index of cells.get(key(i + a, j + b, k + c)) ?? []) {
        const o = oxide[index];
        if ((o.x - x) ** 2 + (o.y - y) ** 2 + (o.z - z) ** 2 < minimum * minimum) {
          free = false;
          break search;
        }
      }
    }
    if (!free) continue;
    const id = key(i, j, k);
    cells.set(id, [...(cells.get(id) ?? []), oxide.length]);
    oxide.push(new Vector3(x, y, z));
    add(x, y, z, rng() < 0.58 ? 3 : 2);
  }

  const isNear = (i: number): boolean => Math.abs(spheres[i * 4]) <= MIDDLE.x && Math.abs(spheres[i * 4 + 1]) <= MIDDLE.y;
  const order = species.map((_, i) => i);
  const sorted = [...order.filter(isNear), ...order.filter((i) => !isNear(i))];
  return {
    spheres: Float32Array.from({ length: spheres.length }, (_, k) => spheres[sorted[k >> 2] * 4 + (k & 3)]),
    species: Uint8Array.from(sorted, (i) => species[i]),
    nearCount: order.filter(isNear).length,
  };
}
