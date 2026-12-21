import { gate, type Circuit, type Op } from '../circuit';

/** Jumlah iterasi terbaik untuk satu jawaban di antara `size` kemungkinan. */
export function optimalIterations(size: number): number {
  const theta = Math.asin(1 / Math.sqrt(size));
  return Math.max(1, Math.round(Math.PI / (4 * theta) - 0.5));
}

/** Peluang teoretis menemukan jawaban setelah k iterasi: sin^2((2k+1) theta). */
export function successProbability(size: number, iterations: number): number {
  return Math.sin((2 * iterations + 1) * Math.asin(1 / Math.sqrt(size))) ** 2;
}

/** Rata-rata pembukaan kotak kalau dicari satu per satu tanpa mengulang. */
export function classicalAverage(size: number): number {
  return (size + 1) / 2;
}

export function groverCircuit(qubits: number, marked: number, iterations: number): Circuit {
  const ops: Op[] = Array.from({ length: qubits }, (_, q) => gate('h', q));
  for (let k = 0; k < iterations; k++) {
    ops.push({ kind: 'oracle', marked: [marked] }, { kind: 'diffusion' });
  }
  return { qubits, bits: 0, ops };
}
