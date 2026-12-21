import type { Rng } from '../rng';

/**
 * Kode permukaan terotasi berjarak d (ganjil): d^2 qubit data dan d^2 - 1 qubit pemeriksa.
 * Yang disimulasikan adalah galat balik-bit (X) dengan pemeriksaan sempurna, model
 * "code capacity"; ini cara baku yang efisien karena kodenya stabilizer.
 */
export interface Check {
  /** Pemeriksa Z mendeteksi galat X, dan sebaliknya. */
  readonly type: 'Z' | 'X';
  /** Titik pusat ubin dalam koordinat qubit data. */
  readonly row: number;
  readonly column: number;
  readonly data: readonly number[];
}

/** Penanda tepi atas atau bawah pada graf pencocokan. */
const BOUNDARY = -1;

export class SurfaceCode {
  readonly distance: number;
  readonly checks: readonly Check[];
  /** Pemeriksa Z saja, urutannya sama dengan vektor sindrom. */
  readonly detectors: readonly Check[];
  private readonly pairDistance: Int16Array;
  private readonly boundaryDistance: Int16Array;
  private readonly adjacency: { data: number; to: number }[][];

  constructor(distance: number) {
    if (distance < 3 || distance % 2 === 0) throw new RangeError('Jarak kode harus ganjil dan minimal 3');
    this.distance = distance;
    const d = distance;
    const checks: Check[] = [];
    for (let i = -1; i < d; i++) {
      for (let j = -1; j < d; j++) {
        const type = (((i + j) % 2) + 2) % 2 === 0 ? 'Z' : 'X';
        const inRows = i >= 0 && i < d - 1;
        const inColumns = j >= 0 && j < d - 1;
        const bulk = inRows && inColumns;
        const horizontalEdge = !inRows && inColumns && type === 'X';
        const verticalEdge = inRows && !inColumns && type === 'Z';
        if (!bulk && !horizontalEdge && !verticalEdge) continue;
        const data: number[] = [];
        for (const [r, c] of [[i, j], [i, j + 1], [i + 1, j], [i + 1, j + 1]]) {
          if (r >= 0 && r < d && c >= 0 && c < d) data.push(r * d + c);
        }
        checks.push({ type, row: i + 0.5, column: j + 0.5, data });
      }
    }
    this.checks = checks;
    this.detectors = checks.filter((c) => c.type === 'Z');
    const n = this.detectors.length;
    this.adjacency = Array.from({ length: n }, () => []);
    for (let q = 0; q < d * d; q++) {
      const touching = this.detectors.flatMap((c, k) => (c.data.includes(q) ? [k] : []));
      if (touching.length === 1) this.adjacency[touching[0]].push({ data: q, to: BOUNDARY });
      else {
        this.adjacency[touching[0]].push({ data: q, to: touching[1] });
        this.adjacency[touching[1]].push({ data: q, to: touching[0] });
      }
    }
    this.pairDistance = new Int16Array(n * n).fill(-1);
    this.boundaryDistance = new Int16Array(n).fill(-1);
    for (let source = 0; source < n; source++) {
      const queue = [source];
      this.pairDistance[source * n + source] = 0;
      for (let head = 0; head < queue.length; head++) {
        const node = queue[head];
        const steps = this.pairDistance[source * n + node];
        for (const { to } of this.adjacency[node]) {
          if (to === BOUNDARY) {
            const known = this.boundaryDistance[source];
            if (known < 0 || steps + 1 < known) this.boundaryDistance[source] = steps + 1;
          } else if (this.pairDistance[source * n + to] < 0) {
            this.pairDistance[source * n + to] = steps + 1;
            queue.push(to);
          }
        }
      }
    }
  }

  get dataQubits(): number {
    return this.distance ** 2;
  }

  /** Indeks pemeriksa yang menyala untuk pola galat tertentu. */
  syndrome(errors: ArrayLike<number>): number[] {
    const fired: number[] = [];
    this.detectors.forEach((check, k) => {
      let parity = 0;
      for (const q of check.data) parity ^= errors[q];
      if (parity) fired.push(k);
    });
    return fired;
  }

  /** Jalur galat terpendek (daftar qubit data) dari satu pemeriksa ke pemeriksa lain atau ke tepi. */
  private path(from: number, to: number): number[] {
    const n = this.detectors.length;
    const previous = new Map<number, { node: number; data: number }>();
    const queue = [from];
    const seen = new Uint8Array(n);
    seen[from] = 1;
    for (let head = 0; head < queue.length; head++) {
      const node = queue[head];
      for (const edge of this.adjacency[node]) {
        if (edge.to === to) {
          const out = [edge.data];
          for (let at = node; at !== from; ) {
            const step = previous.get(at)!;
            out.push(step.data);
            at = step.node;
          }
          return out;
        }
        if (edge.to !== BOUNDARY && !seen[edge.to]) {
          seen[edge.to] = 1;
          previous.set(edge.to, { node, data: edge.data });
          queue.push(edge.to);
        }
      }
    }
    throw new Error('Graf pencocokan terputus');
  }

  /**
   * Pencocokan sempurna berbobot minimum yang eksak, lewat pemrograman dinamis atas himpunan bagian.
   * Setiap titik menyala dipasangkan dengan titik lain atau dengan tepi terdekat.
   */
  match(fired: readonly number[]): [number, number][] {
    const m = fired.length;
    if (m === 0) return [];
    if (m > 20) throw new RangeError('Terlalu banyak titik menyala untuk pencocokan eksak');
    const n = this.detectors.length;
    const full = 2 ** m;
    const cost = new Int32Array(full);
    const choice = new Int8Array(full);
    for (let mask = 1; mask < full; mask++) {
      const i = 31 - Math.clz32(mask & -mask);
      const rest = mask & (mask - 1);
      let best = this.boundaryDistance[fired[i]] + cost[rest];
      let pick = -1;
      for (let left = rest; left; left &= left - 1) {
        const j = 31 - Math.clz32(left & -left);
        const total = this.pairDistance[fired[i] * n + fired[j]] + cost[rest ^ (1 << j)];
        if (total < best) {
          best = total;
          pick = j;
        }
      }
      cost[mask] = best;
      choice[mask] = pick;
    }
    const pairs: [number, number][] = [];
    for (let mask = full - 1; mask; ) {
      const i = 31 - Math.clz32(mask & -mask);
      const j = choice[mask];
      pairs.push([fired[i], j < 0 ? BOUNDARY : fired[j]]);
      mask &= mask - 1;
      if (j >= 0) mask ^= 1 << j;
    }
    return pairs;
  }

  /** Koreksi yang dipilih dekoder: 1 berarti qubit data itu dibalik. */
  decode(fired: readonly number[]): Uint8Array {
    const correction = new Uint8Array(this.dataQubits);
    for (const [a, b] of this.match(fired)) for (const q of this.path(a, b)) correction[q] ^= 1;
    return correction;
  }

  /** Benar bila sisa galat setelah koreksi membentang dari tepi atas ke bawah. */
  isLogicalError(errors: ArrayLike<number>, correction: ArrayLike<number>): boolean {
    let parity = 0;
    for (let c = 0; c < this.distance; c++) parity ^= errors[c] ^ correction[c];
    return parity === 1;
  }

  randomErrors(rate: number, rng: Rng): Uint8Array {
    return Uint8Array.from({ length: this.dataQubits }, () => (rng() < rate ? 1 : 0));
  }

  /** Perkiraan Monte Carlo laju galat logis per putaran koreksi. */
  logicalErrorRate(rate: number, trials: number, rng: Rng): number {
    let failures = 0;
    for (let k = 0; k < trials; k++) {
      const errors = this.randomErrors(rate, rng);
      const fired = this.syndrome(errors);
      if (this.isLogicalError(errors, this.decode(fired))) failures++;
    }
    return failures / trials;
  }
}
