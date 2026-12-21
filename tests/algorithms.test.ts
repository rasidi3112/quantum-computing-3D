import { describe, expect, it } from 'vitest';
import { groverCircuit, optimalIterations, successProbability } from '../src/quantum/algorithms/grover';
import { bestCut, CutExpectation, cutSize, optimizeLayers, qaoaCircuit, type Graph } from '../src/quantum/algorithms/maxcut';
import { convergentDenominators, interpretMeasurement, shorCircuit, shorSetup, validBases } from '../src/quantum/algorithms/shor';
import { run, Simulation } from '../src/quantum/circuit';
import { marginal } from '../src/quantum/sampling';

describe('Grover', () => {
  it('cocok dengan rumus sin^2((2k+1) theta)', () => {
    for (let n = 2; n <= 7; n++) {
      for (let k = 0; k <= 6; k++) {
        const { state } = run(groverCircuit(n, 2 ** n - 2, k));
        expect(state.probability(2 ** n - 2)).toBeCloseTo(successProbability(2 ** n, k), 10);
      }
    }
  });

  it('nilai buku teks untuk 8 kotak: 78,125% lalu 94,53125%', () => {
    expect(successProbability(8, 1)).toBeCloseTo(0.78125, 12);
    expect(successProbability(8, 2)).toBeCloseTo(0.9453125, 12);
    expect([4, 8, 16, 32, 64, 256].map(optimalIterations)).toEqual([1, 2, 3, 4, 6, 12]);
  });

  it('terlalu banyak iterasi justru menurunkan peluang', () => {
    expect(successProbability(16, 6)).toBeLessThan(0.1);
  });
});

describe('Shor', () => {
  it('N=15, a=7: puncak tepat di 0, 64, 128, 192 masing-masing 25%', () => {
    const setup = shorSetup(15, 7);
    const { circuit } = shorCircuit(setup);
    expect(circuit.qubits).toBe(12);
    const p = marginal(run(circuit).state.probabilities(), Array.from({ length: 8 }, (_, k) => 4 + k));
    for (let y = 0; y < 256; y++) expect(p[y]).toBeCloseTo(y % 64 === 0 ? 0.25 : 0, 10);
  });

  it('setelah pangkat modular, register kerja berisi tepat a^x mod N', () => {
    const setup = shorSetup(21, 2);
    const program = shorCircuit(setup);
    const { state } = new Simulation(program.circuit).at(program.entangled);
    const count = 2 ** setup.countQubits;
    let value = 1;
    for (let x = 0; x < count; x++) {
      expect(state.probability(x * 32 + value)).toBeCloseTo(1 / count, 10);
      value = (value * 2) % 21;
    }
  });

  it('N=21, a=2: distribusi sama dengan rumus analitik', () => {
    const setup = shorSetup(21, 2);
    const M = 2 ** setup.countQubits;
    const { circuit } = shorCircuit(setup);
    const p = marginal(run(circuit).state.probabilities(), Array.from({ length: setup.countQubits }, (_, k) => setup.workQubits + k));
    const r = 6;
    for (let y = 0; y < M; y += 7) {
      let expected = 0;
      for (let x0 = 0; x0 < r; x0++) {
        let re = 0;
        let im = 0;
        for (let x = x0; x < M; x += r) {
          re += Math.cos((2 * Math.PI * x * y) / M);
          im += Math.sin((2 * Math.PI * x * y) / M);
        }
        expected += (re * re + im * im) / (M * M);
      }
      expect(p[y]).toBeCloseTo(expected, 9);
    }
  });

  it('pengolahan klasik: 15 = 3 x 5, 21 = 3 x 7, dan kasus gagal dikenali', () => {
    const setup = shorSetup(15, 7);
    expect(interpretMeasurement(192, setup)).toEqual({ kind: 'factored', period: 4, factors: [3, 5] });
    expect(interpretMeasurement(64, setup)).toEqual({ kind: 'factored', period: 4, factors: [3, 5] });
    expect(interpretMeasurement(0, setup)).toEqual({ kind: 'zero' });
    expect(interpretMeasurement(128, shorSetup(15, 14))).toEqual({ kind: 'trivial-root', period: 2 });
    expect(interpretMeasurement(171, shorSetup(21, 2))).toEqual({ kind: 'factored', period: 6, factors: [3, 7] });
    expect(interpretMeasurement(171, shorSetup(21, 5)).kind).toBe('trivial-root');
  });

  it('pecahan berlanjut 171/1024 menemukan penyebut 6', () => {
    expect(convergentDenominators(171, 1024, 21)).toContain(6);
    expect(validBases(15)).toEqual([2, 4, 7, 8, 11, 13, 14]);
  });
});

describe('MaxCut QAOA', () => {
  const ring: Graph = { nodes: 6, edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0]] };

  it('penghitung cepat sama dengan sirkuit penuh', () => {
    const graph: Graph = { nodes: 5, edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0], [0, 2]] };
    const angles = [0.7, 0.3, 1.1, 0.5];
    const p = run(qaoaCircuit(graph, angles)).state.probabilities();
    let expected = 0;
    p.forEach((value, z) => {
      expected += value * cutSize(graph, z);
    });
    expect(new CutExpectation(graph).evaluate(angles)).toBeCloseTo(expected, 10);
  });

  it('cincin 6 simpul mencapai rasio (2p+1)/(2p+2) seperti hasil Farhi dkk.', () => {
    expect(bestCut(ring).size).toBe(6);
    const [one, two] = optimizeLayers(ring, 2);
    expect(one.value / 6).toBeCloseTo(3 / 4, 4);
    expect(two.value / 6).toBeCloseTo(5 / 6, 3);
  });
});
