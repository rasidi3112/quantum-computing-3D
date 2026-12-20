import type { StateVector } from './state';

export interface BlochVector {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Panjang 1 = keadaan murni; kurang dari 1 = terikat dengan qubit lain. */
  readonly length: number;
}

/**
 * Vektor Bloch dari matriks densitas tereduksi satu qubit.
 * Untuk qubit yang terikat, panahnya memendek: arah tunggal memang tidak ada.
 */
export function blochVector(state: StateVector, qubit: number): BlochVector {
  const { re, im, size } = state;
  const bit = 1 << qubit;
  let p0 = 0;
  let p1 = 0;
  let cR = 0;
  let cI = 0;
  for (let i = 0; i < size; i++) {
    if (i & bit) continue;
    const j = i | bit;
    p0 += re[i] ** 2 + im[i] ** 2;
    p1 += re[j] ** 2 + im[j] ** 2;
    cR += re[i] * re[j] + im[i] * im[j];
    cI += im[i] * re[j] - re[i] * im[j];
  }
  const x = 2 * cR;
  const y = -2 * cI;
  const z = p0 - p1;
  return { x, y, z, length: Math.hypot(x, y, z) };
}

function binaryEntropy(p: number): number {
  if (p <= 1e-15 || p >= 1 - 1e-15) return 0;
  return -(p * Math.log2(p) + (1 - p) * Math.log2(1 - p));
}

/** Entropi von Neumann satu qubit (bit): 0 bila murni, 1 bila terikat maksimal. */
export function qubitEntropy(state: StateVector, qubit: number): number {
  return binaryEntropy((1 + Math.min(1, blochVector(state, qubit).length)) / 2);
}

/** Matriks densitas tereduksi dua qubit, 4x4 kompleks baris-mayor. */
export function pairDensity(state: StateVector, a: number, b: number): { re: Float64Array; im: Float64Array } {
  const { re, im, size } = state;
  const rho = { re: new Float64Array(16), im: new Float64Array(16) };
  const bitA = 1 << a;
  const bitB = 1 << b;
  for (let i = 0; i < size; i++) {
    if (i & (bitA | bitB)) continue;
    const idx = [i, i | bitA, i | bitB, i | bitA | bitB];
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        const p = idx[r];
        const q = idx[c];
        rho.re[r * 4 + c] += re[p] * re[q] + im[p] * im[q];
        rho.im[r * 4 + c] += im[p] * re[q] - re[p] * im[q];
      }
    }
  }
  return rho;
}

/** Nilai eigen matriks simetris riil n x n dengan rotasi Jacobi. */
export function symmetricEigenvalues(matrix: ArrayLike<number>, n: number): number[] {
  const a = Float64Array.from(matrix);
  for (let sweep = 0; sweep < 60; sweep++) {
    let off = 0;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) off += a[p * n + q] ** 2;
    if (off < 1e-26) break;
    for (let p = 0; p < n; p++) {
      for (let q = p + 1; q < n; q++) {
        const apq = a[p * n + q];
        if (Math.abs(apq) < 1e-18) continue;
        const theta = (a[q * n + q] - a[p * n + p]) / (2 * apq);
        const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
        const c = 1 / Math.sqrt(t * t + 1);
        const s = t * c;
        for (let k = 0; k < n; k++) {
          const kp = a[k * n + p];
          const kq = a[k * n + q];
          a[k * n + p] = c * kp - s * kq;
          a[k * n + q] = s * kp + c * kq;
        }
        for (let k = 0; k < n; k++) {
          const pk = a[p * n + k];
          const qk = a[q * n + k];
          a[p * n + k] = c * pk - s * qk;
          a[q * n + k] = s * pk + c * qk;
        }
      }
    }
  }
  return Array.from({ length: n }, (_, i) => a[i * n + i]).toSorted((x, y) => x - y);
}

/** Entropi von Neumann pasangan qubit (bit). */
export function pairEntropy(state: StateVector, a: number, b: number): number {
  const rho = pairDensity(state, a, b);
  // Matriks Hermit H = A + iB punya spektrum sama dengan [[A, -B], [B, A]] (tiap nilai dobel).
  const m = new Float64Array(64);
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      m[r * 8 + c] = rho.re[r * 4 + c];
      m[(r + 4) * 8 + c + 4] = rho.re[r * 4 + c];
      m[r * 8 + c + 4] = -rho.im[r * 4 + c];
      m[(r + 4) * 8 + c] = rho.im[r * 4 + c];
    }
  }
  let entropy = 0;
  for (const value of symmetricEigenvalues(m, 8)) {
    if (value > 1e-14) entropy -= (value * Math.log2(value)) / 2;
  }
  return entropy;
}

/** Informasi bersama dua qubit, 0 (tak berkorelasi) sampai 2 bit (pasangan Bell). */
export function mutualInformation(state: StateVector, a: number, b: number): number {
  return Math.max(0, qubitEntropy(state, a) + qubitEntropy(state, b) - pairEntropy(state, a, b));
}
