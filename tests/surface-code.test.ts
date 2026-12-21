import { describe, expect, it } from 'vitest';
import { SurfaceCode } from '../src/quantum/algorithms/surfaceCode';
import { createRng } from '../src/quantum/rng';

function survives(code: SurfaceCode, qubits: readonly number[]): boolean {
  const errors = new Uint8Array(code.dataQubits);
  for (const q of qubits) errors[q] ^= 1;
  const correction = code.decode(code.syndrome(errors));
  const residual = errors.map((e, q) => e ^ correction[q]);
  expect(code.syndrome(residual)).toEqual([]);
  return !code.isLogicalError(errors, correction);
}

describe('kode permukaan', () => {
  it('jarak 3 memakai 9 qubit data dan 8 pemeriksa, total 17 qubit', () => {
    const code = new SurfaceCode(3);
    expect(code.dataQubits + code.checks.length).toBe(17);
    expect(new SurfaceCode(7).dataQubits + new SurfaceCode(7).checks.length).toBe(97);
  });

  it('semua pemeriksa X dan Z saling komut', () => {
    for (const d of [3, 5, 7]) {
      const { checks } = new SurfaceCode(d);
      for (const x of checks.filter((c) => c.type === 'X')) {
        for (const z of checks.filter((c) => c.type === 'Z')) {
          expect(x.data.filter((q) => z.data.includes(q)).length % 2).toBe(0);
        }
      }
    }
  });

  it('jarak 3 memperbaiki semua galat tunggal, jarak 5 semua galat ganda', () => {
    const three = new SurfaceCode(3);
    for (let q = 0; q < 9; q++) expect(survives(three, [q])).toBe(true);
    const five = new SurfaceCode(5);
    for (let a = 0; a < 25; a++) for (let b = a + 1; b < 25; b++) expect(survives(five, [a, b])).toBe(true);
  });

  it('jarak 7 memperbaiki galat rangkap tiga', () => {
    const seven = new SurfaceCode(7);
    const rng = createRng(11);
    for (let k = 0; k < 3000; k++) {
      expect(survives(seven, [0, 1, 2].map(() => Math.floor(rng() * 49)))).toBe(true);
    }
  });

  it('di bawah ambang kode besar lebih baik, di atas ambang justru lebih buruk', () => {
    const rate = (d: number, p: number): number => new SurfaceCode(d).logicalErrorRate(p, 4000, createRng(d * 100 + p * 1000));
    const low = [3, 5, 7].map((d) => rate(d, 0.04));
    expect(low[1]).toBeLessThan(low[0]);
    expect(low[2]).toBeLessThan(low[1]);
    expect(rate(7, 0.16)).toBeGreaterThan(rate(3, 0.16));
  });
});
