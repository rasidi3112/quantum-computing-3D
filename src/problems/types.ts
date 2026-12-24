import type { Vector2, Vector3 } from 'three';
import type { StateStage } from '../statespace/stateStage';

export interface SceneLabel {
  readonly id: string;
  readonly text: string;
  readonly detail?: string;
  /** Posisi dalam satuan panggung. */
  readonly point: Vector3;
  readonly tone?: 'terang' | 'redup' | 'emas';
}

/** Penghubung antara satu masalah dan panggung 3D. */
export interface Controller {
  enter(stage: StateStage): void;
  /** Majukan waktu; true bila gambar perlu diperbarui. */
  tick(stage: StateStage, dt: number): boolean;
  labels(stage: StateStage): SceneLabel[];
  /** Klik pada panggung; `ndc` adalah koordinat layar -1..1. */
  pick?(stage: StateStage, ndc: Vector2): void;
}
