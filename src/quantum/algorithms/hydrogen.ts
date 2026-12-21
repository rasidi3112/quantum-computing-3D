import { gate, type Circuit } from '../circuit';
import type { StateVector } from '../state';

/**
 * Molekul H2 dalam basis minimal STO-3G, dihitung dari nol:
 * integral Gauss -> orbital molekul -> Hamiltonian 4 qubit (Jordan-Wigner).
 * Semua besaran dalam satuan atom (hartree, bohr) kecuali disebut lain.
 */
export const BOHR_PER_ANGSTROM = 1.8897261246;

/** STO-3G hidrogen (zeta 1.24): eksponen dan koefisien kontraksi. */
const EXPONENTS = [3.425250914, 0.6239137298, 0.168855404] as const;
const COEFFICIENTS = [0.1543289673, 0.5353281423, 0.4446345422] as const;
/** Koefisien yang sudah memuat normalisasi primitif Gauss. */
const WEIGHTS = EXPONENTS.map((a, i) => COEFFICIENTS[i] * ((2 * a) / Math.PI) ** 0.75);

/** Fungsi Boys orde nol, F0(t) = integral_0^1 exp(-t u^2) du. */
export function boys0(t: number): number {
  if (t > 35) return 0.5 * Math.sqrt(Math.PI / t);
  let term = 1;
  let sum = 1;
  for (let i = 1; i < 400 && term > 1e-17 * sum; i++) {
    term *= (2 * t) / (2 * i + 1);
    sum += term;
  }
  return Math.exp(-t) * sum;
}

type Tensor4 = number[][][][];

interface AtomicIntegrals {
  readonly overlap: number;
  readonly core: number[][];
  readonly repulsion: Tensor4;
}

function atomicIntegrals(distance: number): AtomicIntegrals {
  const centers = [0, distance];
  const overlap = [[0, 0], [0, 0]];
  const core = [[0, 0], [0, 0]];
  const primitives = EXPONENTS.map((a, i) => ({ a, w: WEIGHTS[i] }));
  for (let m = 0; m < 2; m++) {
    for (let n = 0; n < 2; n++) {
      const r2 = (centers[m] - centers[n]) ** 2;
      for (const f of primitives) {
        for (const g of primitives) {
          const p = f.a + g.a;
          const mu = (f.a * g.a) / p;
          const w = f.w * g.w * Math.exp(-mu * r2);
          const s = w * (Math.PI / p) ** 1.5;
          const center = (f.a * centers[m] + g.a * centers[n]) / p;
          overlap[m][n] += s;
          core[m][n] += mu * (3 - 2 * mu * r2) * s;
          for (const nucleus of centers) core[m][n] -= ((2 * Math.PI) / p) * w * boys0(p * (center - nucleus) ** 2);
        }
      }
    }
  }
  const repulsion: Tensor4 = [0, 1].map((i) => [0, 1].map((j) => [0, 1].map((k) => [0, 1].map((l) => {
    let sum = 0;
    for (const f of primitives) for (const g of primitives) {
      const p = f.a + g.a;
      const P = (f.a * centers[i] + g.a * centers[j]) / p;
      const kp = f.w * g.w * Math.exp(-((f.a * g.a) / p) * (centers[i] - centers[j]) ** 2);
      for (const h of primitives) for (const e of primitives) {
        const q = h.a + e.a;
        const Q = (h.a * centers[k] + e.a * centers[l]) / q;
        const kq = h.w * e.w * Math.exp(-((h.a * e.a) / q) * (centers[k] - centers[l]) ** 2);
        sum += ((2 * Math.PI ** 2.5) / (p * q * Math.sqrt(p + q))) * kp * kq * boys0(((p * q) / (p + q)) * (P - Q) ** 2);
      }
    }
    return sum;
  }))));
  return { overlap: overlap[0][1], core, repulsion };
}

export interface PauliTerm {
  /** Dibaca dari qubit 3 ke qubit 0, misalnya "ZZII". */
  readonly label: string;
  readonly coefficient: number;
}

export interface HydrogenModel {
  readonly bondAngstrom: number;
  /** Tumpang tindih dua orbital atom. */
  readonly overlap: number;
  /** Hamiltonian total (termasuk tolakan inti) pada basis 16 keadaan, baris-mayor, riil. */
  readonly hamiltonian: Float64Array;
  readonly hartreeFock: number;
  /** Energi dasar eksak dalam basis ini (full CI). */
  readonly exact: number;
  /** Sudut ansatz yang mencapai energi eksak. */
  readonly optimalAngle: number;
}

/** Orbital spin: 0 = ikat naik, 1 = ikat turun, 2 = antiikat naik, 3 = antiikat turun. */
function annihilate(state: number, orbital: number): { state: number; sign: number } | null {
  if (!(state & (1 << orbital))) return null;
  let parity = 0;
  for (let k = 0; k < orbital; k++) parity ^= (state >> k) & 1;
  return { state: state ^ (1 << orbital), sign: parity ? -1 : 1 };
}

function create(state: number, orbital: number): { state: number; sign: number } | null {
  if (state & (1 << orbital)) return null;
  let parity = 0;
  for (let k = 0; k < orbital; k++) parity ^= (state >> k) & 1;
  return { state: state | (1 << orbital), sign: parity ? -1 : 1 };
}

export function hydrogenModel(bondAngstrom: number): HydrogenModel {
  const distance = bondAngstrom * BOHR_PER_ANGSTROM;
  const atomic = atomicIntegrals(distance);
  const s = atomic.overlap;
  const mo = [
    [1 / Math.sqrt(2 * (1 + s)), 1 / Math.sqrt(2 * (1 + s))],
    [1 / Math.sqrt(2 * (1 - s)), -1 / Math.sqrt(2 * (1 - s))],
  ];
  const one = (p: number, q: number): number => {
    let sum = 0;
    for (let m = 0; m < 2; m++) for (let n = 0; n < 2; n++) sum += mo[p][m] * mo[q][n] * atomic.core[m][n];
    return sum;
  };
  const two = (p: number, q: number, r: number, t: number): number => {
    let sum = 0;
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) for (let k = 0; k < 2; k++) for (let l = 0; l < 2; l++) {
      sum += mo[p][i] * mo[q][j] * mo[r][k] * mo[t][l] * atomic.repulsion[i][j][k][l];
    }
    return sum;
  };
  const h = [0, 1].map((p) => [0, 1].map((q) => one(p, q)));
  const g = [0, 1].map((p) => [0, 1].map((q) => [0, 1].map((r) => [0, 1].map((t) => two(p, q, r, t)))));
  const nuclear = 1 / distance;

  const hamiltonian = new Float64Array(256);
  const spatial = (orbital: number): number => orbital >> 1;
  const spin = (orbital: number): number => orbital & 1;
  for (let column = 0; column < 16; column++) {
    hamiltonian[column * 16 + column] += nuclear;
    for (let q = 0; q < 4; q++) {
      const first = annihilate(column, q);
      if (!first) continue;
      for (let p = 0; p < 4; p++) {
        if (spin(p) !== spin(q)) continue;
        const last = create(first.state, p);
        if (last) hamiltonian[last.state * 16 + column] += h[spatial(p)][spatial(q)] * first.sign * last.sign;
      }
    }
    // 1/2 sum (pr|qs) a+_p a+_q a_s a_r
    for (let r = 0; r < 4; r++) {
      const a = annihilate(column, r);
      if (!a) continue;
      for (let t = 0; t < 4; t++) {
        const b = annihilate(a.state, t);
        if (!b) continue;
        for (let q = 0; q < 4; q++) {
          if (spin(q) !== spin(t)) continue;
          const c = create(b.state, q);
          if (!c) continue;
          for (let p = 0; p < 4; p++) {
            if (spin(p) !== spin(r)) continue;
            const d = create(c.state, p);
            if (!d) continue;
            hamiltonian[d.state * 16 + column] +=
              0.5 * g[spatial(p)][spatial(r)][spatial(q)][spatial(t)] * a.sign * b.sign * c.sign * d.sign;
          }
        }
      }
    }
  }

  // Dua elektron, spin total nol, simetri g: cukup matriks 2x2 antara |0011> dan |1100>.
  const lower = hamiltonian[3 * 16 + 3];
  const upper = hamiltonian[12 * 16 + 12];
  const mix = hamiltonian[12 * 16 + 3];
  const exact = (lower + upper) / 2 - Math.hypot((upper - lower) / 2, mix);
  // Ansatz: cos(theta)|0011> - sin(theta)|1100>
  const optimalAngle = 0.5 * Math.atan2(2 * mix, upper - lower);
  return { bondAngstrom, overlap: s, hamiltonian, hartreeFock: lower, exact, optimalAngle };
}

export function energyExpectation(model: HydrogenModel, state: StateVector): number {
  const { hamiltonian } = model;
  let energy = 0;
  for (let r = 0; r < 16; r++) {
    for (let c = 0; c < 16; c++) {
      const value = hamiltonian[r * 16 + c];
      if (value !== 0) energy += value * (state.re[r] * state.re[c] + state.im[r] * state.im[c]);
    }
  }
  return energy;
}

/** Uraikan Hamiltonian menjadi jumlahan operator Pauli yang bisa diukur di perangkat. */
export function pauliTerms(model: HydrogenModel): PauliTerm[] {
  const letters = ['I', 'X', 'Y', 'Z'] as const;
  const terms: PauliTerm[] = [];
  for (let code = 0; code < 256; code++) {
    const kinds = [0, 1, 2, 3].map((q) => (code >> (2 * q)) & 3);
    let sum = 0;
    let imaginary = 0;
    for (let c = 0; c < 16; c++) {
      let row = c;
      let phase = 0;
      for (let q = 0; q < 4; q++) {
        const one = (c >> q) & 1;
        if (kinds[q] === 1) row ^= 1 << q;
        else if (kinds[q] === 2) {
          row ^= 1 << q;
          phase += one ? 3 : 1;
        } else if (kinds[q] === 3 && one) phase += 2;
      }
      // tr(P H) = jumlah P[row, c] H[c, row]
      const value = model.hamiltonian[c * 16 + row];
      phase %= 4;
      if (phase === 0) sum += value;
      else if (phase === 2) sum -= value;
      else imaginary += phase === 1 ? value : -value;
    }
    if (Math.abs(imaginary) > 1e-9) throw new Error('Hamiltonian seharusnya riil');
    if (Math.abs(sum / 16) > 1e-10) {
      terms.push({ label: [3, 2, 1, 0].map((q) => letters[kinds[q]]).join(''), coefficient: sum / 16 });
    }
  }
  return terms.toSorted((a, b) => Math.abs(b.coefficient) - Math.abs(a.coefficient));
}

/**
 * Ansatz UCCD satu parameter: exp(-i theta X3 X2 X1 Y0) pada keadaan Hartree-Fock,
 * menghasilkan cos(theta)|0011> - sin(theta)|1100>.
 */
export function hydrogenAnsatz(theta: number): Circuit {
  return {
    qubits: 4,
    bits: 0,
    ops: [
      gate('x', 0),
      gate('x', 1),
      gate('rx', 0, [], Math.PI / 2),
      gate('h', 1),
      gate('h', 2),
      gate('h', 3),
      gate('x', 1, [0]),
      gate('x', 2, [1]),
      gate('x', 3, [2]),
      gate('rz', 3, [], 2 * theta),
      gate('x', 3, [2]),
      gate('x', 2, [1]),
      gate('x', 1, [0]),
      gate('rx', 0, [], -Math.PI / 2),
      gate('h', 1),
      gate('h', 2),
      gate('h', 3),
    ],
  };
}

/** Kerapatan elektron sebagai jumlahan Gauss, siap digambar per piksel. */
export interface GaussianCloud {
  /** [bobot, eksponen, posisi z] per suku. */
  readonly terms: readonly (readonly [number, number, number])[];
}

/**
 * Kerapatan elektron rho(r) = n_g |sigma_g|^2 + n_u |sigma_u|^2 untuk bilangan hunian tertentu,
 * dengan inti di z = -R/2 dan +R/2.
 */
export function electronDensity(model: HydrogenModel, bondingOccupation: number): GaussianCloud {
  const half = (model.bondAngstrom * BOHR_PER_ANGSTROM) / 2;
  const s = model.overlap;
  const g = bondingOccupation / (2 * (1 + s));
  const u = (2 - bondingOccupation) / (2 * (1 - s));
  const terms: [number, number, number][] = [];
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      const a = EXPONENTS[i];
      const b = EXPONENTS[j];
      const p = a + b;
      const w = WEIGHTS[i] * WEIGHTS[j];
      if (j >= i) {
        const twice = j === i ? 1 : 2;
        terms.push([(g + u) * w * twice, p, -half], [(g + u) * w * twice, p, half]);
      }
      // Suku silang A-B, teorema perkalian Gauss.
      const cross = 2 * (g - u) * w * Math.exp(-((a * b) / p) * (2 * half) ** 2);
      terms.push([cross, p, ((b - a) * half) / p]);
    }
  }
  return { terms };
}
