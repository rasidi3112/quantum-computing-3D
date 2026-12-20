import type { Matrix2 } from './gates';

/**
 * Vektor keadaan n qubit: 2^n amplitudo kompleks.
 *
 * Konvensi little-endian (sama seperti Qiskit): qubit 0 adalah bit terkecil,
 * jadi label |q2 q1 q0> dibaca dari kanan.
 */
export class StateVector {
  readonly qubits: number;
  readonly size: number;
  readonly re: Float64Array;
  readonly im: Float64Array;

  constructor(qubits: number, index = 0) {
    if (!Number.isInteger(qubits) || qubits < 1 || qubits > 20) {
      throw new RangeError(`Jumlah qubit harus 1 sampai 20, diterima ${qubits}`);
    }
    this.qubits = qubits;
    this.size = 2 ** qubits;
    if (index < 0 || index >= this.size) throw new RangeError(`Indeks basis ${index} di luar jangkauan`);
    this.re = new Float64Array(this.size);
    this.im = new Float64Array(this.size);
    this.re[index] = 1;
  }

  clone(): StateVector {
    return new StateVector(this.qubits).copyFrom(this);
  }

  copyFrom(other: StateVector): this {
    if (other.qubits !== this.qubits) throw new RangeError('Jumlah qubit tidak sama');
    this.re.set(other.re);
    this.im.set(other.im);
    return this;
  }

  /** Jumlah seluruh peluang; harus selalu 1 untuk evolusi uniter. */
  norm(): number {
    let sum = 0;
    for (let i = 0; i < this.size; i++) sum += this.re[i] ** 2 + this.im[i] ** 2;
    return sum;
  }

  /** Aturan Born: peluang hasil ukur = |amplitudo|^2. */
  probability(index: number): number {
    return this.re[index] ** 2 + this.im[index] ** 2;
  }

  probabilities(out = new Float64Array(this.size)): Float64Array {
    for (let i = 0; i < this.size; i++) out[i] = this.re[i] ** 2 + this.im[i] ** 2;
    return out;
  }

  /** Terapkan matriks 2x2 pada `target`, hanya bila semua bit di `controls` bernilai 1. */
  applyMatrix(target: number, m: Matrix2, controls = 0): void {
    const { re, im, size } = this;
    const bit = 1 << target;
    const [ar, ai, br, bi, cr, ci, dr, di] = m;
    for (let i = 0; i < size; i++) {
      if (i & bit || (i & controls) !== controls) continue;
      const j = i | bit;
      const xr = re[i];
      const xi = im[i];
      const yr = re[j];
      const yi = im[j];
      re[i] = ar * xr - ai * xi + br * yr - bi * yi;
      im[i] = ar * xi + ai * xr + br * yi + bi * yr;
      re[j] = cr * xr - ci * xi + dr * yr - di * yi;
      im[j] = cr * xi + ci * xr + dr * yi + di * yr;
    }
  }

  /** Kalikan fase e^{i angle} pada basis yang semua bit `mask`-nya 1. */
  applyPhase(mask: number, angle: number): void {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    for (let i = 0; i < this.size; i++) {
      if ((i & mask) === mask) this.rotate(i, c, s);
    }
  }

  /** exp(-i angle/2 Z⊗Z): fase bergantung pada kesamaan dua bit. */
  applyParityPhase(a: number, b: number, angle: number): void {
    const c = Math.cos(angle / 2);
    const s = Math.sin(angle / 2);
    for (let i = 0; i < this.size; i++) {
      const odd = ((i >> a) ^ (i >> b)) & 1;
      this.rotate(i, c, odd ? s : -s);
    }
  }

  /** Kalikan satu amplitudo dengan (c + i s). */
  rotate(index: number, c: number, s: number): void {
    const xr = this.re[index];
    const xi = this.im[index];
    this.re[index] = xr * c - xi * s;
    this.im[index] = xr * s + xi * c;
  }

  probabilityOfOne(qubit: number): number {
    const bit = 1 << qubit;
    let sum = 0;
    for (let i = 0; i < this.size; i++) if (i & bit) sum += this.re[i] ** 2 + this.im[i] ** 2;
    return sum;
  }

  /**
   * Proyeksi hasil ukur. `strength` 1 berarti runtuh penuh; nilai di antaranya
   * adalah pengukuran lemah, dipakai agar keruntuhan terlihat bergerak.
   */
  collapse(qubit: number, outcome: 0 | 1, strength = 1): void {
    const bit = 1 << qubit;
    const keep = 1 - strength;
    let sum = 0;
    for (let i = 0; i < this.size; i++) {
      const match = ((i & bit) !== 0) === (outcome === 1);
      if (!match) {
        this.re[i] *= keep;
        this.im[i] *= keep;
      }
      sum += this.re[i] ** 2 + this.im[i] ** 2;
    }
    if (sum < 1e-300) throw new Error('Hasil ukur ini berpeluang nol');
    const scale = 1 / Math.sqrt(sum);
    for (let i = 0; i < this.size; i++) {
      this.re[i] *= scale;
      this.im[i] *= scale;
    }
  }

  /** |<this|other>|^2 */
  fidelity(other: StateVector): number {
    let r = 0;
    let m = 0;
    for (let i = 0; i < this.size; i++) {
      r += this.re[i] * other.re[i] + this.im[i] * other.im[i];
      m += this.re[i] * other.im[i] - this.im[i] * other.re[i];
    }
    return r * r + m * m;
  }
}

/** Label basis, misalnya indeks 5 dengan 4 qubit menjadi "0101". */
export function basisLabel(index: number, qubits: number): string {
  return index.toString(2).padStart(qubits, '0');
}
