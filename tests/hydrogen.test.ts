import { describe, expect, it } from 'vitest';
import { electronDensity, energyExpectation, hydrogenAnsatz, hydrogenModel, pauliTerms } from '../src/quantum/algorithms/hydrogen';
import { run } from '../src/quantum/circuit';
import { symmetricEigenvalues } from '../src/quantum/density';

describe('H2 dalam basis STO-3G', () => {
  const model = hydrogenModel(0.735);

  it('cocok dengan nilai acuan pada 0,735 angstrom', () => {
    expect(model.hartreeFock).toBeCloseTo(-1.116998996754, 5);
    expect(model.exact).toBeCloseTo(-1.137306035753, 5);
    expect(symmetricEigenvalues(model.hamiltonian, 16)[0]).toBeCloseTo(model.exact, 9);
  });

  it('punya 15 suku Pauli dengan koefisien literatur', () => {
    const terms = pauliTerms(model);
    expect(terms).toHaveLength(15);
    const magnitudes = terms.filter((t) => t.label !== 'IIII').map((t) => Math.abs(t.coefficient)).toSorted((a, b) => b - a);
    const reference = [
      0.2257534922, 0.2257534922, 0.1746434307, 0.1721839326, 0.1721839326, 0.1689275387,
      0.1661454326, 0.1661454326, 0.1209126326, 0.1209126326, 0.0452327999, 0.0452327999, 0.0452327999, 0.0452327999,
    ];
    reference.forEach((value, i) => expect(magnitudes[i]).toBeCloseTo(value, 5));
    const identity = terms.find((t) => t.label === 'IIII')!.coefficient;
    expect(identity).toBeCloseTo(-0.8105479805 + 0.7199689944, 5);
  });

  it('sirkuit ansatz mencapai energi eksak pada sudut optimal', () => {
    expect(energyExpectation(model, run(hydrogenAnsatz(0)).state)).toBeCloseTo(model.hartreeFock, 9);
    expect(energyExpectation(model, run(hydrogenAnsatz(model.optimalAngle)).state)).toBeCloseTo(model.exact, 9);
    for (const bond of [0.4, 1.2, 2.5]) {
      const other = hydrogenModel(bond);
      expect(energyExpectation(other, run(hydrogenAnsatz(other.optimalAngle)).state)).toBeCloseTo(other.exact, 9);
    }
  });

  it('jarak ikatan optimum sekitar 0,735 angstrom dan molekul terurai jadi dua atom', () => {
    const energies = Array.from({ length: 61 }, (_, i) => hydrogenModel(0.5 + i * 0.01).exact);
    const best = 0.5 + energies.indexOf(Math.min(...energies)) * 0.01;
    expect(best).toBeGreaterThan(0.72);
    expect(best).toBeLessThan(0.75);
    // Energi satu atom H dalam STO-3G adalah -0,46658 hartree.
    expect(hydrogenModel(8).exact).toBeCloseTo(2 * -0.4665819, 4);
  });

  it('kerapatan elektron berjumlah tepat dua elektron', () => {
    for (const occupation of [2, 1.97, 1.2]) {
      const total = electronDensity(model, occupation).terms.reduce((sum, [w, p]) => sum + w * (Math.PI / p) ** 1.5, 0);
      expect(total).toBeCloseTo(2, 6);
    }
  });
});
