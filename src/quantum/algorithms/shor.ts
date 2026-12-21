import { gate, type Circuit, type Op } from '../circuit';

export function gcd(a: number, b: number): number {
  return b === 0 ? Math.abs(a) : gcd(b, a % b);
}

export function powMod(base: number, exponent: number, modulus: number): number {
  let result = 1 % modulus;
  let factor = base % modulus;
  for (let e = exponent; e > 0; e = Math.floor(e / 2)) {
    if (e % 2 === 1) result = (result * factor) % modulus;
    factor = (factor * factor) % modulus;
  }
  return result;
}

export interface ShorSetup {
  /** Bilangan yang difaktorkan. */
  readonly modulus: number;
  readonly base: number;
  readonly workQubits: number;
  readonly countQubits: number;
}

/** 2n qubit hitung cukup untuk menjamin pecahan berlanjut menemukan periodenya. */
export function shorSetup(modulus: number, base: number): ShorSetup {
  if (gcd(base, modulus) !== 1) throw new RangeError(`${base} dan ${modulus} harus saling prima`);
  const workQubits = Math.ceil(Math.log2(modulus));
  return { modulus, base, workQubits, countQubits: 2 * workQubits };
}

/** Basis yang sah: saling prima dengan N, dan bukan 1. */
export function validBases(modulus: number): number[] {
  return Array.from({ length: modulus - 2 }, (_, i) => i + 2).filter((a) => gcd(a, modulus) === 1);
}

/** Transformasi Fourier kuantum balik pada qubit `start .. start+count-1`. */
export function inverseQft(start: number, count: number): Op[] {
  const ops: Op[] = [];
  for (let i = 0; i < Math.floor(count / 2); i++) ops.push({ kind: 'swap', a: start + i, b: start + count - 1 - i });
  for (let j = 0; j < count; j++) {
    for (let k = 0; k < j; k++) ops.push(gate('p', start + j, [start + k], -Math.PI / 2 ** (j - k)));
    ops.push(gate('h', start + j));
  }
  return ops;
}

export interface ShorProgram {
  readonly circuit: Circuit;
  /** Batas tiap babak pada daftar operasi. */
  readonly superposed: number;
  readonly entangled: number;
  readonly transformed: number;
}

/** Sirkuit pencarian periode f(x) = a^x mod N. */
export function shorCircuit({ modulus, base, workQubits, countQubits }: ShorSetup): ShorProgram {
  const ops: Op[] = [gate('x', 0)];
  for (let k = 0; k < countQubits; k++) ops.push(gate('h', workQubits + k));
  const superposed = ops.length;
  for (let k = 0; k < countQubits; k++) {
    ops.push({
      kind: 'modmul',
      control: workQubits + k,
      factor: powMod(base, 2 ** k, modulus),
      modulus,
      workQubits,
    });
  }
  const entangled = ops.length;
  ops.push(...inverseQft(workQubits, countQubits));
  return {
    circuit: { qubits: workQubits + countQubits, bits: 0, ops },
    superposed,
    entangled,
    transformed: ops.length,
  };
}

/** Penyebut konvergen pecahan berlanjut dari numerator/denominator, dibatasi `limit`. */
export function convergentDenominators(numerator: number, denominator: number, limit: number): number[] {
  const out: number[] = [];
  let [n, d] = [numerator, denominator];
  let [previous, current] = [1, 0];
  while (d !== 0) {
    const quotient = Math.floor(n / d);
    [n, d] = [d, n - quotient * d];
    [previous, current] = [current, quotient * current + previous];
    if (current > limit) break;
    if (current > 0) out.push(current);
  }
  return out;
}

export type ShorVerdict =
  | { readonly kind: 'zero' }
  | { readonly kind: 'no-period'; readonly candidate: number }
  | { readonly kind: 'odd-period'; readonly period: number }
  | { readonly kind: 'trivial-root'; readonly period: number }
  | { readonly kind: 'factored'; readonly period: number; readonly factors: readonly [number, number] };

/**
 * Pengolahan klasik setelah pengukuran: pecahan berlanjut, cek periode, lalu FPB.
 * Seperti praktik umum, kelipatan kecil dari penyebut ikut dicoba.
 */
export function interpretMeasurement(measured: number, setup: ShorSetup): ShorVerdict {
  const { modulus, base, countQubits } = setup;
  if (measured === 0) return { kind: 'zero' };
  const denominators = convergentDenominators(measured, 2 ** countQubits, modulus);
  let period = 0;
  search: for (const d of denominators) {
    for (let multiple = d; multiple < modulus; multiple += d) {
      if (multiple / d > 4) break;
      if (powMod(base, multiple, modulus) === 1) {
        period = multiple;
        break search;
      }
    }
  }
  if (period === 0) return { kind: 'no-period', candidate: denominators[denominators.length - 1] ?? 1 };
  if (period % 2 === 1) return { kind: 'odd-period', period };
  const root = powMod(base, period / 2, modulus);
  if (root === modulus - 1) return { kind: 'trivial-root', period };
  const p = gcd(root - 1, modulus);
  const q = gcd(root + 1, modulus);
  const factor = p > 1 && p < modulus ? p : q;
  if (factor <= 1 || factor >= modulus) return { kind: 'trivial-root', period };
  const other = modulus / factor;
  return { kind: 'factored', period, factors: factor < other ? [factor, other] : [other, factor] };
}
