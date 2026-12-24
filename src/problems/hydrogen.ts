import { computed, signal } from '@preact/signals';
import { Vector3 } from 'three';
import { decimal } from '../app/format';
import { electronDensity, energyExpectation, hydrogenAnsatz, hydrogenModel, pauliTerms } from '../quantum/algorithms/hydrogen';
import { run } from '../quantum/circuit';
import type { StateStage } from '../statespace/stateStage';
import type { Controller, SceneLabel } from './types';

export interface CurvePoint {
  readonly bond: number;
  readonly exact: number;
  readonly hartreeFock: number;
}

class Hydrogen implements Controller {
  /** Jarak antar inti, angstrom. */
  readonly bond = signal(0.735);
  /** Satu-satunya parameter sirkuit ansatz. */
  readonly theta = signal(0);
  readonly searching = signal(false);
  readonly model = computed(() => hydrogenModel(this.bond.value));
  /** Energi dihitung dengan benar-benar menjalankan sirkuit 4 qubit. */
  readonly energy = computed(() => this.energyAt(this.theta.value));
  readonly terms = computed(() => pauliTerms(this.model.value));
  readonly curve: readonly CurvePoint[] = Array.from({ length: 70 }, (_, i) => {
    const bond = 0.3 + (i / 69) * 2.9;
    const { exact, hartreeFock } = hydrogenModel(bond);
    return { bond, exact, hartreeFock };
  });
  /** E(theta) untuk jarak saat ini. */
  readonly sweep = computed(() => Array.from({ length: 61 }, (_, i) => {
    const theta = -0.9 + (i / 60) * 2.2;
    return { theta, energy: this.energyAt(theta) };
  }));
  readonly steps = signal(0);
  private dirty = true;
  private velocity = 0;
  private clock = 0;

  private energyAt(theta: number): number {
    return energyExpectation(this.model.value, run(hydrogenAnsatz(theta)).state);
  }

  setBond(bond: number): void {
    this.bond.value = bond;
    this.dirty = true;
  }

  setTheta(theta: number): void {
    this.searching.value = false;
    this.theta.value = theta;
    this.dirty = true;
  }

  /** Optimasi klasik: turunkan energi sedikit demi sedikit dengan mengubah sudut sirkuit. */
  search(): void {
    this.steps.value = 0;
    this.velocity = 0;
    this.clock = 0;
    this.searching.value = true;
  }

  enter(stage: StateStage): void {
    stage.show('molekul', { span: 11.8, focusY: 3.5, azimuth: 0.32, elevation: 15 });
    this.dirty = true;
  }

  tick(stage: StateStage, dt: number): boolean {
    if (this.searching.value) {
      this.clock += dt;
      while (this.clock > 0.05 && this.searching.value) {
        this.clock -= 0.05;
        const h = 1e-3;
        const theta = this.theta.value;
        const slope = (this.energyAt(theta + h) - this.energyAt(theta - h)) / (2 * h);
        this.velocity = this.velocity * 0.72 - slope * 0.12;
        this.theta.value = theta + this.velocity;
        this.steps.value++;
        if ((Math.abs(slope) < 2e-5 && Math.abs(this.velocity) < 2e-5) || this.steps.value > 240) this.searching.value = false;
      }
      this.dirty = true;
    }
    if (!this.dirty) return false;
    this.dirty = false;
    const model = this.model.value;
    stage.molecule.update(electronDensity(model, 2 * Math.cos(this.theta.value) ** 2), model.bondAngstrom);
    return true;
  }

  labels(stage: StateStage): SceneLabel[] {
    const left = stage.molecule.nucleus(0);
    const right = stage.molecule.nucleus(1);
    return [
      { id: 'inti1', text: 'proton', point: left.clone().add(new Vector3(0, 0.42, 0)), tone: 'redup' },
      { id: 'inti2', text: 'proton', point: right.clone().add(new Vector3(0, 0.42, 0)), tone: 'redup' },
      { id: 'jarak', text: `${decimal(this.bond.value, 3)} Å`, point: left.lerp(right, 0.5).add(new Vector3(0, -0.5, 0)), tone: 'emas' },
    ];
  }
}

export const hydrogen = new Hydrogen();
