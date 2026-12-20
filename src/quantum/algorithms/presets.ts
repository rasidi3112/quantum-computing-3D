import { gate, type Circuit, type Op } from '../circuit';

export function bellCircuit(): Circuit {
  return { qubits: 2, bits: 0, ops: [gate('h', 0), gate('x', 1, [0])] };
}

export function ghzCircuit(qubits: number): Circuit {
  const ops: Op[] = [gate('h', 0)];
  for (let q = 1; q < qubits; q++) ops.push(gate('x', q, [q - 1]));
  return { qubits, bits: 0, ops };
}

/** Teleportasi: keadaan qubit 0 pindah ke qubit 2 dengan bantuan dua bit klasik. */
export function teleportCircuit(theta = 1.1, phi = 0.7): Circuit {
  return {
    qubits: 3,
    bits: 2,
    ops: [
      gate('ry', 0, [], theta),
      gate('rz', 0, [], phi),
      gate('h', 1),
      gate('x', 2, [1]),
      gate('x', 1, [0]),
      gate('h', 0),
      { kind: 'measure', qubit: 0, bit: 0 },
      { kind: 'measure', qubit: 1, bit: 1 },
      { kind: 'gate', gate: 'x', target: 2, controls: [], ifBit: 1 },
      { kind: 'gate', gate: 'z', target: 2, controls: [], ifBit: 0 },
    ],
  };
}

/** Bernstein-Vazirani: menemukan string rahasia dalam satu kali tanya. */
export function bernsteinVaziraniCircuit(secret: number, bits: number): Circuit {
  const ancilla = bits;
  const ops: Op[] = [gate('x', ancilla)];
  for (let q = 0; q <= bits; q++) ops.push(gate('h', q));
  for (let q = 0; q < bits; q++) if ((secret >> q) & 1) ops.push(gate('x', ancilla, [q]));
  for (let q = 0; q < bits; q++) ops.push(gate('h', q));
  return { qubits: bits + 1, bits: 0, ops };
}

export function qftCircuit(qubits: number, input: number): Circuit {
  const ops: Op[] = [];
  for (let q = 0; q < qubits; q++) if ((input >> q) & 1) ops.push(gate('x', q));
  for (let j = qubits - 1; j >= 0; j--) {
    ops.push(gate('h', j));
    for (let k = j - 1; k >= 0; k--) ops.push(gate('p', j, [k], Math.PI / 2 ** (j - k)));
  }
  for (let i = 0; i < Math.floor(qubits / 2); i++) ops.push({ kind: 'swap', a: i, b: qubits - 1 - i });
  return { qubits, bits: 0, ops };
}
