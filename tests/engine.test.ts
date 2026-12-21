import { describe, expect, it } from 'vitest';
import { bernsteinVaziraniCircuit, bellCircuit, ghzCircuit, qftCircuit, teleportCircuit } from '../src/quantum/algorithms/presets';
import { gate, run, Simulation, type Circuit, type Op } from '../src/quantum/circuit';
import { blochVector, mutualInformation, pairEntropy, qubitEntropy } from '../src/quantum/density';
import { gateMatrix, matrixPower, type GateName, type Matrix2 } from '../src/quantum/gates';
import { toOpenQasm } from '../src/quantum/qasm';
import { createRng } from '../src/quantum/rng';
import { marginal, sampleCounts, sampleNoisy } from '../src/quantum/sampling';
import { StateVector } from '../src/quantum/state';

type C = readonly [number, number];
const mul = (a: C, b: C): C => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const entry = (m: Matrix2, r: number, c: number): C => [m[(r * 2 + c) * 2], m[(r * 2 + c) * 2 + 1]];

/** Simulator pembanding yang sengaja lugu: matriks 2^n x 2^n penuh dari definisi. */
function denseRun(circuit: Circuit): C[] {
  const size = 2 ** circuit.qubits;
  let v: C[] = Array.from({ length: size }, (_, i) => [i === 0 ? 1 : 0, 0]);
  for (const op of circuit.ops) {
    if (op.kind !== 'gate') throw new Error('hanya gerbang dasar');
    const m = gateMatrix(op.gate, op.angle);
    v = Array.from({ length: size }, (_, row): C => {
      let sum: C = [0, 0];
      for (let column = 0; column < size; column++) {
        const active = op.controls.every((c) => (column >> c) & 1);
        const othersEqual = (row & ~(1 << op.target)) === (column & ~(1 << op.target));
        if (!othersEqual) continue;
        const element: C = active
          ? entry(m, (row >> op.target) & 1, (column >> op.target) & 1)
          : [row === column ? 1 : 0, 0];
        const term = mul(element, v[column]);
        sum = [sum[0] + term[0], sum[1] + term[1]];
      }
      return sum;
    });
  }
  return v;
}

const NAMES: GateName[] = ['h', 'x', 'y', 'z', 's', 'sdg', 't', 'tdg', 'sx', 'rx', 'ry', 'rz', 'p'];

function randomCircuit(qubits: number, length: number, seed: number): Circuit {
  const rng = createRng(seed);
  const ops: Op[] = Array.from({ length }, () => {
    const order = Array.from({ length: qubits }, (_, q) => q).toSorted(() => rng() - 0.5);
    const controls = order.slice(1, 1 + Math.floor(rng() * 3));
    return gate(NAMES[Math.floor(rng() * NAMES.length)], order[0], controls, rng() * 6 - 3);
  });
  return { qubits, bits: 0, ops };
}

describe('mesin vektor keadaan', () => {
  it('sama dengan simulator matriks penuh pada 20 sirkuit acak', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const circuit = randomCircuit(4, 25, seed);
      const { state } = run(circuit);
      denseRun(circuit).forEach(([re, im], i) => {
        expect(state.re[i]).toBeCloseTo(re, 10);
        expect(state.im[i]).toBeCloseTo(im, 10);
      });
    }
  });

  it('menjaga total peluang tetap 1, juga di tengah gerbang', () => {
    const simulation = new Simulation(randomCircuit(5, 30, 99));
    for (let p = 0; p <= 30; p += 0.37) expect(simulation.at(p).state.norm()).toBeCloseTo(1, 10);
  });

  it('memberi keadaan yang sama saat waktu digeser maju atau mundur', () => {
    const simulation = new Simulation(teleportCircuit(), 7);
    const forward = [0, 2.5, 6.3, 8, 10].map((p) => simulation.at(p).state.clone());
    [10, 8, 6.3, 2.5, 0].forEach((p, k) => {
      expect(simulation.at(p).state.fidelity(forward[4 - k])).toBeCloseTo(1, 10);
    });
  });
});

describe('gerbang pecahan', () => {
  it('U^t uniter dan U^a U^b = U^(a+b)', () => {
    for (const name of NAMES) {
      const m = gateMatrix(name, 1.234);
      for (const t of [0.2, 0.5, 0.83]) {
        const state = new StateVector(1);
        state.applyMatrix(0, gateMatrix('ry', 0.9));
        state.applyMatrix(0, gateMatrix('rz', 0.4));
        const whole = state.clone();
        state.applyMatrix(0, matrixPower(m, t));
        expect(state.norm()).toBeCloseTo(1, 12);
        state.applyMatrix(0, matrixPower(m, 1 - t));
        whole.applyMatrix(0, m);
        for (let i = 0; i < 2; i++) {
          expect(state.re[i]).toBeCloseTo(whole.re[i], 10);
          expect(state.im[i]).toBeCloseTo(whole.im[i], 10);
        }
      }
    }
  });
});

describe('keterikatan', () => {
  it('pasangan Bell: 50/50, panah Bloch nol, informasi bersama 2 bit', () => {
    const { state } = run(bellCircuit());
    expect([...state.probabilities()].map((p) => Number(p.toFixed(12)))).toEqual([0.5, 0, 0, 0.5]);
    expect(blochVector(state, 0).length).toBeCloseTo(0, 12);
    expect(qubitEntropy(state, 0)).toBeCloseTo(1, 12);
    expect(pairEntropy(state, 0, 1)).toBeCloseTo(0, 8);
    expect(mutualInformation(state, 0, 1)).toBeCloseTo(2, 8);
  });

  it('GHZ: hanya semua 0 atau semua 1', () => {
    const { state } = run(ghzCircuit(5));
    expect(state.probability(0)).toBeCloseTo(0.5, 12);
    expect(state.probability(31)).toBeCloseTo(0.5, 12);
    expect(mutualInformation(state, 0, 4)).toBeCloseTo(1, 8);
  });

  it('melanggar batas klasik CHSH sampai 2 akar 2', () => {
    const correlation = (a: number, b: number): number => {
      const { state } = run({ ...bellCircuit(), ops: [...bellCircuit().ops, gate('ry', 0, [], -a), gate('ry', 1, [], -b)] });
      const p = state.probabilities();
      return p[0] + p[3] - p[1] - p[2];
    };
    const [a, a2, b, b2] = [0, Math.PI / 2, Math.PI / 4, (3 * Math.PI) / 4];
    const s = correlation(a, b) - correlation(a, b2) + correlation(a2, b) + correlation(a2, b2);
    expect(s).toBeCloseTo(2 * Math.SQRT2, 10);
  });

  it('arah Bloch mengikuti konvensi baku', () => {
    const plusI = run({ qubits: 1, bits: 0, ops: [gate('h', 0), gate('s', 0)] }).state;
    const v = blochVector(plusI, 0);
    expect([v.x, v.y, v.z].map((n) => Math.round(n * 1e9) / 1e9 + 0)).toEqual([0, 1, 0]);
  });
});

describe('protokol', () => {
  it('teleportasi memindahkan keadaan persis untuk setiap hasil ukur', () => {
    const source = run({ qubits: 1, bits: 0, ops: teleportCircuit().ops.slice(0, 2) }).state;
    const expected = blochVector(source, 0);
    const seen = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      const { state, bits } = run(teleportCircuit(), seed);
      const got = blochVector(state, 2);
      seen.add([...bits].join(''));
      expect(got.x).toBeCloseTo(expected.x, 10);
      expect(got.y).toBeCloseTo(expected.y, 10);
      expect(got.z).toBeCloseTo(expected.z, 10);
    }
    expect(seen.size).toBe(4);
  });

  it('Bernstein-Vazirani menemukan semua rahasia 4 bit dalam satu tanya', () => {
    for (let secret = 0; secret < 16; secret++) {
      const p = marginal(run(bernsteinVaziraniCircuit(secret, 4)).state.probabilities(), [0, 1, 2, 3]);
      expect(p[secret]).toBeCloseTo(1, 10);
    }
  });

  it('QFT sama dengan transformasi Fourier diskret', () => {
    for (const input of [0, 1, 5, 14]) {
      const { state } = run(qftCircuit(4, input));
      for (let y = 0; y < 16; y++) {
        const w = (2 * Math.PI * input * y) / 16;
        expect(state.re[y]).toBeCloseTo(Math.cos(w) / 4, 10);
        expect(state.im[y]).toBeCloseTo(Math.sin(w) / 4, 10);
      }
    }
  });
});

describe('pengambilan sampel', () => {
  it('mengikuti aturan Born dalam batas statistik', () => {
    const p = [0.1, 0.2, 0.3, 0.4];
    const shots = 40000;
    sampleCounts(p, shots, createRng(3)).forEach((count, i) => {
      const sigma = Math.sqrt(shots * p[i] * (1 - p[i]));
      expect(Math.abs(count - shots * p[i])).toBeLessThan(4.5 * sigma);
    });
  });

  it('derau nol identik dengan ideal; derau besar merusak korelasi Bell', () => {
    const clean = sampleNoisy(bellCircuit(), 0, 2000, createRng(5));
    expect(clean[1] + clean[2]).toBe(0);
    // Galat depolarisasi setelah tiap gerbang: pola 01 dan 10 mulai muncul.
    const p = 0.1;
    const noisy = sampleNoisy(bellCircuit(), p, 20000, createRng(5));
    // Balik-bit terjadi pada 2/3 galat; dua qubit di gerbang terakhir, satu di gerbang pertama tak mengubah paritas.
    const flip = (2 * p) / 3;
    const expected = 2 * flip * (1 - flip);
    expect((noisy[1] + noisy[2]) / 20000).toBeCloseTo(expected, 1);
  });
});

describe('OpenQASM', () => {
  it('menulis sirkuit Bell dan gerbang bersyarat', () => {
    expect(toOpenQasm(bellCircuit())).toContain('ctrl @ x q[0], q[1];');
    const teleport = toOpenQasm(teleportCircuit(Math.PI / 4, Math.PI / 2));
    expect(teleport).toContain('ry(pi/4) q[0];');
    expect(teleport).toContain('c[0] = measure q[0];');
    expect(teleport).toContain('if (c[1]) { x q[2]; }');
  });
});
