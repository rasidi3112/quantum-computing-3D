import { applyOp, touchedQubits, type Circuit } from './circuit';
import { gateMatrix } from './gates';
import type { Rng } from './rng';
import { StateVector } from './state';

/** Ambil `shots` hasil ukur dari sebuah distribusi peluang. */
export function sampleCounts(probabilities: ArrayLike<number>, shots: number, rng: Rng): Uint32Array {
  const n = probabilities.length;
  const cumulative = new Float64Array(n);
  let sum = 0;
  for (let i = 0; i < n; i++) {
    sum += probabilities[i];
    cumulative[i] = sum;
  }
  const counts = new Uint32Array(n);
  for (let k = 0; k < shots; k++) {
    const u = rng() * sum;
    let lo = 0;
    let hi = n - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cumulative[mid] > u) hi = mid;
      else lo = mid + 1;
    }
    counts[lo]++;
  }
  return counts;
}

/** Jumlahkan distribusi penuh menjadi distribusi beberapa qubit saja. */
export function marginal(probabilities: ArrayLike<number>, qubits: readonly number[]): Float64Array {
  const out = new Float64Array(2 ** qubits.length);
  for (let i = 0; i < probabilities.length; i++) {
    let key = 0;
    for (let k = 0; k < qubits.length; k++) key |= ((i >> qubits[k]) & 1) << k;
    out[key] += probabilities[i];
  }
  return out;
}

const PAULIS = [gateMatrix('x'), gateMatrix('y'), gateMatrix('z')] as const;

/**
 * Percobaan dengan derau: setelah tiap operasi, setiap qubit yang terlibat terkena
 * galat acak X, Y, atau Z dengan peluang `errorRate` (kanal depolarisasi, metode lintasan).
 * Hasilnya jumlah kemunculan tiap keadaan basis setelah semua qubit diukur.
 */
export function sampleNoisy(circuit: Circuit, errorRate: number, shots: number, rng: Rng): Uint32Array {
  const counts = new Uint32Array(2 ** circuit.qubits);
  const touched = circuit.ops.map((op) => (op.kind === 'measure' ? [] : touchedQubits(op, circuit.qubits)));
  const collapses = circuit.ops.some((op) => op.kind === 'measure');
  const state = new StateVector(circuit.qubits);
  const probabilities = new Float64Array(state.size);
  let cleanShots = 0;

  const runShot = (errors: Map<number, readonly [number, number][]>): void => {
    state.re.fill(0);
    state.im.fill(0);
    state.re[0] = 1;
    const bits = new Int8Array(circuit.bits).fill(-1);
    circuit.ops.forEach((op, i) => {
      const outcome = op.kind === 'measure' && rng() < state.probabilityOfOne(op.qubit) ? 1 : 0;
      applyOp(state, op, 1, bits, outcome);
      for (const [qubit, pauli] of errors.get(i) ?? []) state.applyMatrix(qubit, PAULIS[pauli]);
    });
    state.probabilities(probabilities);
  };

  for (let shot = 0; shot < shots; shot++) {
    const errors = new Map<number, [number, number][]>();
    for (let i = 0; i < touched.length; i++) {
      for (const qubit of touched[i]) {
        if (rng() < errorRate) {
          const list = errors.get(i) ?? [];
          list.push([qubit, Math.floor(rng() * 3)]);
          errors.set(i, list);
        }
      }
    }
    if (errors.size === 0 && !collapses) {
      cleanShots++;
      continue;
    }
    runShot(errors);
    counts[sampleCounts(probabilities, 1, rng).indexOf(1)]++;
  }
  if (cleanShots > 0) {
    runShot(new Map());
    sampleCounts(probabilities, cleanShots, rng).forEach((c, i) => {
      counts[i] += c;
    });
  }
  return counts;
}
