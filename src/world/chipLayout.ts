import { Vector2 } from 'three';
import { fillet, polylineLength } from '../engine/geometry';
import { CHIP } from './dimensions';

/**
 * Tata letak chip dalam milimeter, relatif terhadap pusat chip.
 *
 * Topologinya tangga 2 x 8: 16 transmon dan 22 resonator bus, seperti prosesor 16 qubit
 * IBM (ibmqx5). Setiap transmon punya resonator baca sendiri. Ukuran bantalan mengikuti
 * nilai bawaan TransmonPocket pada Qiskit Metal.
 */
export const POCKET = { size: 0.65, padWidth: 0.455, padHeight: 0.09, padGap: 0.03, couplerWidth: 0.125, couplerHeight: 0.03, couplerOffset: 0.135 } as const;
/** Pandu gelombang koplanar: konduktor tengah dan celah di tiap sisi. */
export const CPW = { center: 0.02, gap: 0.013 } as const;

const LIGHT_SPEED = 299_792_458;
/** Silikon pada suhu kriogenik: permitivitas 11,45; separuh medan ada di vakum. */
const EFFECTIVE_PERMITTIVITY = (11.45 + 1) / 2;

/** Panjang resonator setengah gelombang (mm) untuk frekuensi tertentu (GHz). */
export function halfWaveLength(gigahertz: number): number {
  return (LIGHT_SPEED / (2 * gigahertz * 1e9 * Math.sqrt(EFFECTIVE_PERMITTIVITY))) * 1e3;
}

export interface Qubit {
  readonly column: number;
  readonly row: 0 | 1;
  readonly x: number;
  readonly z: number;
  /** Arah menuju tepi chip: -1 atau +1 pada sumbu z. */
  readonly outward: 1 | -1;
  readonly readoutGigahertz: number;
}

export const QUBITS: readonly Qubit[] = [0, 1].flatMap((row) =>
  Array.from({ length: CHIP.columns }, (_, column) => ({
    column,
    row: row as 0 | 1,
    x: (column - (CHIP.columns - 1) / 2) * CHIP.pitch,
    z: (row === 0 ? -1 : 1) * CHIP.rowOffset,
    outward: (row === 0 ? -1 : 1) as 1 | -1,
    // Frekuensi baca dibuat berbeda supaya tetangga tidak saling mengganggu.
    readoutGigahertz: 6.86 + 0.06 * ((column * 3 + row * 4) % 8),
  })),
);

export const TARGET = QUBITS.find((q) => q.column === CHIP.targetColumn && q.row === CHIP.targetRow)!;

export interface Line {
  readonly kind: 'readout' | 'bus' | 'feed';
  readonly path: readonly Vector2[];
  readonly gigahertz?: number;
}

const BUS_GIGAHERTZ = 6.31;
const BEND = 0.052;
const HALF = POCKET.size / 2;

/** Cari amplitudo liku-liku yang membuat panjang jalur tepat sama dengan target. */
function tuneLength(build: (amplitude: number) => Vector2[], target: number, low: number, high: number): Vector2[] {
  let [lo, hi] = [low, high];
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (polylineLength(fillet(build(mid), BEND, 6)) < target) lo = mid;
    else hi = mid;
  }
  const path = fillet(build((lo + hi) / 2), BEND, 9);
  const error = Math.abs(polylineLength(path) - target);
  if (error > 0.02) throw new Error(`Resonator ${target.toFixed(2)} mm tidak muat (selisih ${error.toFixed(3)} mm)`);
  return path;
}

function readoutLine(q: Qubit): Line[] {
  const s = q.outward;
  const start = q.z + s * POCKET.couplerOffset;
  const first = q.z + s * 0.82;
  const rows = 6;
  const step = 0.3;
  const end = first + s * (rows - 1) * step;
  const finish = end + s * 0.42;
  const path = tuneLength((w) => {
    const points = [new Vector2(q.x - HALF, start), new Vector2(q.x - 0.47, start), new Vector2(q.x - 0.47, first)];
    for (let r = 0; r < rows; r++) {
      const side = r % 2 === 0 ? 1 : -1;
      points.push(new Vector2(q.x + side * w, first + s * r * step));
      if (r < rows - 1) points.push(new Vector2(q.x + side * w, first + s * (r + 1) * step));
    }
    points.push(new Vector2(q.x, end), new Vector2(q.x, finish));
    return points;
  }, halfWaveLength(q.readoutGigahertz), 0.1, 0.86);
  const edge = s * (CHIP.depth / 2 - 0.5);
  return [
    { kind: 'readout', path, gigahertz: q.readoutGigahertz },
    // Celah kecil sebelum jalur umpan: di sinilah resonator tergandeng lewat kapasitansi.
    { kind: 'feed', path: [new Vector2(q.x, finish + s * 0.012), new Vector2(q.x, edge - s * 0.24)] },
  ];
}

function horizontalBus(a: Qubit, b: Qubit): Line {
  const s = a.outward;
  const outer = a.z + s * POCKET.couplerOffset;
  const inner = a.z - s * POCKET.couplerOffset;
  const x0 = a.x + 0.47;
  const runs = 7;
  const step = 0.138;
  const path = tuneLength((h) => {
    const points = [new Vector2(a.x + HALF, outer), new Vector2(x0, outer)];
    for (let r = 0; r < runs; r++) {
      const side = r % 2 === 0 ? 1 : -1;
      points.push(new Vector2(x0 + r * step, a.z + s * side * h));
      if (r < runs - 1) points.push(new Vector2(x0 + (r + 1) * step, a.z + s * side * h));
    }
    points.push(new Vector2(x0 + (runs - 1) * step, inner), new Vector2(b.x - HALF, inner));
    return points;
  }, halfWaveLength(BUS_GIGAHERTZ), 0.2, 0.86);
  return { kind: 'bus', path, gigahertz: BUS_GIGAHERTZ };
}

function verticalBus(top: Qubit, bottom: Qubit): Line {
  const zTop = top.z + POCKET.couplerOffset;
  const zBottom = bottom.z - POCKET.couplerOffset;
  const x = top.x + 0.395;
  const rows = 9;
  const first = -0.86;
  const step = (2 * 0.86) / (rows - 1);
  const path = tuneLength((w) => {
    const points = [new Vector2(top.x + HALF, zTop), new Vector2(x, zTop), new Vector2(x, first)];
    for (let r = 0; r < rows; r++) {
      const target = r % 2 === 0 ? x - w : x;
      const z = first + r * step;
      points.push(new Vector2(target, z));
      if (r < rows - 1) points.push(new Vector2(target, z + step));
    }
    // Baris ganjil terakhir berakhir di kiri; kembali ke kanan menuju qubit bawah.
    points.pop();
    points.push(new Vector2(x, first + (rows - 1) * step), new Vector2(x, zBottom), new Vector2(bottom.x + HALF, zBottom));
    return points;
  }, halfWaveLength(BUS_GIGAHERTZ), 0.3, 1.2);
  return { kind: 'bus', path, gigahertz: BUS_GIGAHERTZ };
}

export function chipLines(): Line[] {
  const lines = QUBITS.flatMap(readoutLine);
  for (const row of [0, 1]) {
    const line = QUBITS.filter((q) => q.row === row);
    for (let i = 0; i < line.length - 1; i++) lines.push(horizontalBus(line[i], line[i + 1]));
  }
  for (let c = 0; c < CHIP.columns; c++) {
    lines.push(verticalBus(QUBITS.find((q) => q.row === 0 && q.column === c)!, QUBITS.find((q) => q.row === 1 && q.column === c)!));
  }
  return lines;
}
