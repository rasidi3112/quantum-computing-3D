import { signal } from '@preact/signals';
import { Vector3, type Vector2 } from 'three';
import { tr } from '../i18n';
import { SurfaceCode } from '../quantum/algorithms/surfaceCode';
import { createRng } from '../quantum/rng';
import type { StateStage } from '../statespace/stateStage';
import { compute } from '../workers/client';
import type { Controller, SceneLabel } from './types';

export type CodeDistance = 3 | 5 | 7;
export const CURVE_RATES = [0.01, 0.02, 0.03, 0.045, 0.06, 0.075, 0.09, 0.105, 0.12, 0.14, 0.16, 0.18] as const;

class Correction implements Controller {
  readonly distance = signal<CodeDistance>(5);
  readonly rate = signal(0.06);
  readonly errors = signal<Uint8Array>(new Uint8Array(25));
  readonly fired = signal<readonly number[]>([]);
  readonly correction = signal<Uint8Array | null>(null);
  readonly failed = signal(false);
  readonly curve = signal<readonly { distance: number; values: number[] }[]>([]);
  readonly computing = signal(false);
  private code = new SurfaceCode(5);
  private stage: StateStage | null = null;
  private seed = 40;
  private dirty = true;

  constructor() {
    this.setErrors([7, 16]);
  }

  private setErrors(qubits: readonly number[]): void {
    const errors = new Uint8Array(this.code.dataQubits);
    for (const q of qubits) if (q < errors.length) errors[q] = 1;
    this.apply(errors);
  }

  private apply(errors: Uint8Array): void {
    this.errors.value = errors;
    this.fired.value = this.code.syndrome(errors);
    this.correction.value = null;
    this.failed.value = false;
    this.dirty = true;
  }

  setDistance(distance: CodeDistance): void {
    this.distance.value = distance;
    this.code = new SurfaceCode(distance);
    // Contoh awal selalu dalam batas yang pasti bisa diperbaiki: (d - 1) / 2 galat.
    this.setErrors({ 3: [4], 5: [7, 16], 7: [9, 24, 40] }[distance]);
    if (this.stage) this.enter(this.stage);
  }

  /** Kenai tiap qubit data dengan galat balik-bit berpeluang `rate`. */
  inject(): void {
    this.apply(this.code.randomErrors(this.rate.value, createRng(this.seed++)));
  }

  toggle(qubit: number): void {
    const errors = Uint8Array.from(this.errors.value);
    errors[qubit] ^= 1;
    this.apply(errors);
  }

  /** Dekoder hanya melihat pemeriksa yang menyala, tidak pernah melihat galat aslinya. */
  decode(): void {
    const correction = this.code.decode(this.fired.value);
    this.correction.value = correction;
    this.failed.value = this.code.isLogicalError(this.errors.value, correction);
    this.dirty = true;
  }

  async runCurve(): Promise<void> {
    if (this.computing.value || this.curve.value.length > 0) return;
    this.computing.value = true;
    try {
      this.curve.value = await compute('codeCurve', { distances: [3, 5, 7], rates: [...CURVE_RATES], trials: 6000, seed: 9 });
    } finally {
      this.computing.value = false;
    }
  }

  enter(stage: StateStage): void {
    this.stage = stage;
    stage.lattice.configure(this.code);
    stage.show('kode', { span: 10.2, focusY: 0.1, azimuth: 0.62, elevation: 44 });
    this.dirty = true;
  }

  tick(stage: StateStage): boolean {
    if (!this.dirty) return false;
    this.dirty = false;
    stage.lattice.show({ errors: this.errors.value, fired: this.fired.value, correction: this.correction.value, failed: this.failed.value });
    return true;
  }

  pick(stage: StateStage, ndc: Vector2): void {
    const hit = stage.groundPoint(ndc, 0.25);
    if (!hit) return;
    const qubit = stage.lattice.pick(hit.x, hit.z);
    if (qubit >= 0) this.toggle(qubit);
  }

  labels(stage: StateStage): SceneLabel[] {
    const d = this.distance.value;
    const top = stage.lattice.position(-0.95, (d - 1) / 2);
    const bottom = stage.lattice.position(d - 0.05, (d - 1) / 2);
    return [
      { id: 'atas', text: tr('top edge', 'tepi atas'), point: top.add(new Vector3(0, 0.05, 0)), tone: 'redup' },
      { id: 'bawah', text: tr('bottom edge', 'tepi bawah'), point: bottom.add(new Vector3(0, 0.05, 0)), tone: 'redup' },
    ];
  }
}

export const correction = new Correction();
