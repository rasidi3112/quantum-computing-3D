import { gate, type Circuit, type Op } from '../circuit';

export type Edge = readonly [number, number];

export interface Graph {
  readonly nodes: number;
  readonly edges: readonly Edge[];
}

/** Jumlah sisi yang terpotong bila simpul dibagi dua menurut bit `assignment`. */
export function cutSize(graph: Graph, assignment: number): number {
  let cut = 0;
  for (const [a, b] of graph.edges) cut += ((assignment >> a) ^ (assignment >> b)) & 1;
  return cut;
}

export function bestCut(graph: Graph): { size: number; assignments: number[] } {
  let size = -1;
  let assignments: number[] = [];
  for (let z = 0; z < 2 ** graph.nodes; z++) {
    const cut = cutSize(graph, z);
    if (cut > size) {
      size = cut;
      assignments = [];
    }
    if (cut === size) assignments.push(z);
  }
  return { size, assignments };
}

/** Parameter QAOA: `angles` = [gamma1, beta1, gamma2, beta2, ...]. */
export function qaoaCircuit(graph: Graph, angles: readonly number[]): Circuit {
  const ops: Op[] = Array.from({ length: graph.nodes }, (_, q) => gate('h', q));
  for (let layer = 0; layer < angles.length; layer += 2) {
    // exp(-i gamma C), C = jumlah (1 - ZZ)/2; konstanta global dibuang.
    for (const [a, b] of graph.edges) ops.push({ kind: 'zz', a, b, angle: -angles[layer] });
    for (let q = 0; q < graph.nodes; q++) ops.push(gate('rx', q, [], 2 * angles[layer + 1]));
  }
  return { qubits: graph.nodes, bits: 0, ops };
}

/** Penghitung cepat nilai harapan potongan <C>; dipakai untuk memetakan seluruh lanskap. */
export class CutExpectation {
  private readonly cuts: Float64Array;
  private readonly re: Float64Array;
  private readonly im: Float64Array;
  private readonly graph: Graph;

  constructor(graph: Graph) {
    this.graph = graph;
    const size = 2 ** graph.nodes;
    this.cuts = Float64Array.from({ length: size }, (_, z) => cutSize(graph, z));
    this.re = new Float64Array(size);
    this.im = new Float64Array(size);
  }

  evaluate(angles: readonly number[]): number {
    const { cuts, re, im } = this;
    const size = cuts.length;
    re.fill(1 / Math.sqrt(size));
    im.fill(0);
    for (let layer = 0; layer < angles.length; layer += 2) {
      const gamma = angles[layer];
      const cb = Math.cos(angles[layer + 1]);
      const sb = Math.sin(angles[layer + 1]);
      for (let z = 0; z < size; z++) {
        const c = Math.cos(gamma * cuts[z]);
        const s = -Math.sin(gamma * cuts[z]);
        const r = re[z];
        re[z] = r * c - im[z] * s;
        im[z] = r * s + im[z] * c;
      }
      for (let q = 0; q < this.graph.nodes; q++) {
        const bit = 1 << q;
        for (let i = 0; i < size; i++) {
          if (i & bit) continue;
          const j = i | bit;
          const xr = re[i];
          const xi = im[i];
          const yr = re[j];
          const yi = im[j];
          re[i] = cb * xr + sb * yi;
          im[i] = cb * xi - sb * yr;
          re[j] = cb * yr + sb * xi;
          im[j] = cb * yi - sb * xr;
        }
      }
    }
    let sum = 0;
    for (let z = 0; z < size; z++) sum += cuts[z] * (re[z] ** 2 + im[z] ** 2);
    return sum;
  }

  /** Nilai <C> untuk satu lapis pada kisi gamma x beta. */
  landscape(columns: number, rows: number, gammaMax: number, betaMax: number): Float32Array {
    const out = new Float32Array(columns * rows);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < columns; c++) {
        out[r * columns + c] = this.evaluate([(gammaMax * c) / (columns - 1), (betaMax * r) / (rows - 1)]);
      }
    }
    return out;
  }

  /** Pendakian gradien dengan langkah yang menyesuaikan diri; mengembalikan seluruh jejaknya. */
  climb(start: readonly number[], maxSteps = 200): { path: number[][]; value: number } {
    let point = [...start];
    let value = this.evaluate(point);
    let step = 0.08;
    const path = [[...point]];
    const h = 1e-4;
    for (let k = 0; k < maxSteps && step > 1e-5; k++) {
      const gradient = point.map((_, i) => {
        const up = [...point];
        const down = [...point];
        up[i] += h;
        down[i] -= h;
        return (this.evaluate(up) - this.evaluate(down)) / (2 * h);
      });
      const candidate = point.map((v, i) => v + step * gradient[i]);
      const next = this.evaluate(candidate);
      if (next > value) {
        const gain = next - value;
        point = candidate;
        value = next;
        step *= 1.25;
        path.push([...point]);
        if (gain < 1e-9) break;
      } else {
        step *= 0.4;
      }
    }
    return { path, value };
  }
}

/** Naikkan jumlah lapis satu per satu, memakai hasil lapis sebelumnya sebagai titik awal. */
export function optimizeLayers(graph: Graph, layers: number): { angles: number[]; value: number }[] {
  const evaluator = new CutExpectation(graph);
  const results: { angles: number[]; value: number }[] = [];
  let seeds: number[][] = [];
  for (let g = 1; g <= 7; g++) for (let b = 1; b <= 5; b++) seeds.push([(g * Math.PI) / 8, (b * Math.PI) / 12]);
  for (let p = 1; p <= layers; p++) {
    let best = { angles: seeds[0], value: -Infinity };
    for (const seed of seeds) {
      const { path, value } = evaluator.climb(seed);
      if (value > best.value) best = { angles: path[path.length - 1], value };
    }
    results.push(best);
    const last = best.angles.slice(-2);
    // Lapis baru bersudut nol memberi nilai yang sama, jadi hasilnya tak mungkin turun.
    seeds = [
      [...best.angles, 0.01, 0.01],
      [...best.angles, last[0], last[1] * 0.5],
      [...best.angles, last[0] * 0.5, last[1] * 0.5],
      [best.angles[0] * 0.6, best.angles[1], ...best.angles],
    ];
  }
  return results;
}
