import { gateMatrix, matrixPower, type GateName } from './gates';
import { createRng } from './rng';
import { StateVector } from './state';

export interface GateOp {
  readonly kind: 'gate';
  readonly gate: GateName;
  readonly target: number;
  readonly controls: readonly number[];
  readonly angle?: number;
  /** Bila ada, gerbang hanya jalan jika bit klasik ini bernilai 1. */
  readonly ifBit?: number;
}

export interface SwapOp {
  readonly kind: 'swap';
  readonly a: number;
  readonly b: number;
}

/** exp(-i angle/2 Z⊗Z) */
export interface ZzOp {
  readonly kind: 'zz';
  readonly a: number;
  readonly b: number;
  readonly angle: number;
}

/** Orakel Grover: balik tanda satu jawaban. */
export interface OracleOp {
  readonly kind: 'oracle';
  readonly marked: readonly number[];
}

/** Difusi Grover: 2|s><s| - I, pencerminan terhadap rata-rata amplitudo. */
export interface DiffusionOp {
  readonly kind: 'diffusion';
}

/** |x>|y> -> |x>|y * factor mod modulus>, terkendali satu qubit hitung. */
export interface ModMulOp {
  readonly kind: 'modmul';
  readonly control: number;
  readonly factor: number;
  readonly modulus: number;
  /** Register kerja selalu qubit 0 .. workQubits-1. */
  readonly workQubits: number;
}

export interface MeasureOp {
  readonly kind: 'measure';
  readonly qubit: number;
  readonly bit: number;
}

export type Op = GateOp | SwapOp | ZzOp | OracleOp | DiffusionOp | ModMulOp | MeasureOp;

export interface Circuit {
  readonly qubits: number;
  readonly bits: number;
  readonly ops: readonly Op[];
}

export function gate(name: GateName, target: number, controls: readonly number[] = [], angle?: number): GateOp {
  return angle === undefined
    ? { kind: 'gate', gate: name, target, controls }
    : { kind: 'gate', gate: name, target, controls, angle };
}

export function maskOf(qubits: readonly number[]): number {
  let mask = 0;
  for (const q of qubits) mask |= 1 << q;
  return mask;
}

/** Qubit yang disentuh sebuah operasi. */
export function touchedQubits(op: Op, qubits: number): number[] {
  switch (op.kind) {
    case 'gate':
      return [...op.controls, op.target];
    case 'swap':
    case 'zz':
      return [op.a, op.b];
    case 'measure':
      return [op.qubit];
    case 'modmul':
      return [...Array.from({ length: op.workQubits }, (_, q) => q), op.control];
    case 'oracle':
    case 'diffusion':
      return Array.from({ length: qubits }, (_, q) => q);
  }
}

/**
 * Permutasi dengan pangkat pecahan: di setiap siklus, amplitudo diputar lewat
 * eigenfasenya (transformasi Fourier pada siklus), jadi tetap uniter untuk t berapa pun.
 */
function applyCycle(state: StateVector, cycle: readonly number[], t: number): void {
  const n = cycle.length;
  if (n < 2) return;
  const { re, im } = state;
  if (t === 1) {
    const lastR = re[cycle[n - 1]];
    const lastI = im[cycle[n - 1]];
    for (let k = n - 1; k > 0; k--) {
      re[cycle[k]] = re[cycle[k - 1]];
      im[cycle[k]] = im[cycle[k - 1]];
    }
    re[cycle[0]] = lastR;
    im[cycle[0]] = lastI;
    return;
  }
  const inR = cycle.map((i) => re[i]);
  const inI = cycle.map((i) => im[i]);
  const outR = cycle.map(() => 0);
  const outI = cycle.map(() => 0);
  for (let k = 0; k < n; k++) {
    const signed = 2 * k <= n ? k : k - n;
    let cR = 0;
    let cI = 0;
    for (let j = 0; j < n; j++) {
      const w = (2 * Math.PI * k * j) / n;
      cR += inR[j] * Math.cos(w) - inI[j] * Math.sin(w);
      cI += inR[j] * Math.sin(w) + inI[j] * Math.cos(w);
    }
    // Pergeseran satu langkah punya eigenfase +2 pi k / n pada basis ini.
    for (let j = 0; j < n; j++) {
      const w = (-2 * Math.PI * k * j) / n + (2 * Math.PI * signed * t) / n;
      outR[j] += (cR * Math.cos(w) - cI * Math.sin(w)) / n;
      outI[j] += (cR * Math.sin(w) + cI * Math.cos(w)) / n;
    }
  }
  for (let j = 0; j < n; j++) {
    re[cycle[j]] = outR[j];
    im[cycle[j]] = outI[j];
  }
}

function multiplicationCycles(factor: number, modulus: number, size: number): number[][] {
  const seen = new Uint8Array(size);
  const cycles: number[][] = [];
  for (let y = 0; y < modulus; y++) {
    if (seen[y]) continue;
    const cycle: number[] = [];
    let v = y;
    while (!seen[v]) {
      seen[v] = 1;
      cycle.push(v);
      v = (v * factor) % modulus;
    }
    if (cycle.length > 1) cycles.push(cycle);
  }
  return cycles;
}

/**
 * Terapkan satu operasi sejauh `t` (0..1). `bits` adalah register klasik;
 * operasi ukur membaca hasilnya dari `outcome`.
 */
export function applyOp(state: StateVector, op: Op, t: number, bits: Int8Array, outcome: 0 | 1 = 0): void {
  if (t <= 0) return;
  switch (op.kind) {
    case 'gate': {
      if (op.ifBit !== undefined && bits[op.ifBit] !== 1) return;
      state.applyMatrix(op.target, matrixPower(gateMatrix(op.gate, op.angle), t), maskOf(op.controls));
      return;
    }
    case 'swap': {
      const a = 1 << op.a;
      const b = 1 << op.b;
      for (let i = 0; i < state.size; i++) {
        if (i & a && !(i & b)) applyCycle(state, [i, (i ^ a) | b], t);
      }
      return;
    }
    case 'zz':
      state.applyParityPhase(op.a, op.b, op.angle * t);
      return;
    case 'oracle': {
      const c = Math.cos(Math.PI * t);
      const s = Math.sin(Math.PI * t);
      for (const index of op.marked) state.rotate(index, c, s);
      return;
    }
    case 'diffusion': {
      // Komponen |s> tetap, komponen tegak lurus mendapat fase e^{i pi t}.
      const { re, im, size } = state;
      let mR = 0;
      let mI = 0;
      for (let i = 0; i < size; i++) {
        mR += re[i];
        mI += im[i];
      }
      mR /= size;
      mI /= size;
      const c = Math.cos(Math.PI * t);
      const s = Math.sin(Math.PI * t);
      for (let i = 0; i < size; i++) {
        const dR = re[i] - mR;
        const dI = im[i] - mI;
        re[i] = mR + dR * c - dI * s;
        im[i] = mI + dR * s + dI * c;
      }
      return;
    }
    case 'modmul': {
      const work = 2 ** op.workQubits;
      const cycles = multiplicationCycles(op.factor, op.modulus, work);
      const control = 1 << op.control;
      for (let base = 0; base < state.size; base += work) {
        if (!(base & control)) continue;
        for (const cycle of cycles) applyCycle(state, cycle.map((y) => base + y), t);
      }
      return;
    }
    case 'measure':
      state.collapse(op.qubit, outcome, t);
      if (t === 1) bits[op.bit] = outcome;
      return;
  }
}

export interface Snapshot {
  /** Milik simulasi; salin bila perlu disimpan. */
  readonly state: StateVector;
  readonly bits: Int8Array;
}

/**
 * Pemutar sirkuit yang bisa digeser maju-mundur. Hasil ukur ditentukan oleh seed,
 * jadi menggeser waktu bolak-balik selalu memberi cerita yang sama.
 */
export class Simulation {
  readonly circuit: Circuit;
  private readonly checkpoints = new Map<number, { state: StateVector; bits: Int8Array }>();
  private readonly outcomes: (0 | 1)[] = [];
  private readonly stride: number;
  private readonly scratch: StateVector;

  constructor(circuit: Circuit, seed = 1) {
    this.circuit = circuit;
    this.stride = circuit.qubits <= 8 ? 1 : circuit.qubits <= 12 ? 4 : 10;
    this.scratch = new StateVector(circuit.qubits);
    const rng = createRng(seed);
    const state = new StateVector(circuit.qubits);
    const bits = new Int8Array(circuit.bits).fill(-1);
    circuit.ops.forEach((op, i) => {
      if (i % this.stride === 0) this.checkpoints.set(i, { state: state.clone(), bits: bits.slice() });
      const outcome = op.kind === 'measure' && rng() < state.probabilityOfOne(op.qubit) ? 1 : 0;
      this.outcomes[i] = outcome;
      applyOp(state, op, 1, bits, outcome);
    });
    this.checkpoints.set(circuit.ops.length, { state, bits });
  }

  get length(): number {
    return this.circuit.ops.length;
  }

  /** Keadaan pada posisi waktu pecahan, misalnya 3.4 = 40% di dalam operasi ke-4. */
  at(position: number): Snapshot {
    const { ops } = this.circuit;
    const clamped = Math.min(Math.max(position, 0), ops.length);
    const whole = Math.floor(clamped);
    const fraction = clamped - whole;
    let from = whole;
    while (!this.checkpoints.has(from)) from--;
    const saved = this.checkpoints.get(from)!;
    const state = this.scratch.copyFrom(saved.state);
    const bits = saved.bits.slice();
    for (let i = from; i < whole; i++) applyOp(state, ops[i], 1, bits, this.outcomes[i]);
    if (fraction > 0) applyOp(state, ops[whole], fraction, bits, this.outcomes[whole]);
    return { state, bits };
  }
}

/** Jalankan sirkuit sampai selesai dan kembalikan keadaan akhirnya. */
export function run(circuit: Circuit, seed = 1): Snapshot {
  return new Simulation(circuit, seed).at(circuit.ops.length);
}
