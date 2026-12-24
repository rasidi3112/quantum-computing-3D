import { computed, signal } from '@preact/signals';
import { Vector3 } from 'three';
import { decimal } from '../app/format';
import { text, tr, type Text } from '../i18n';
import { bestCut, CutExpectation, cutSize, qaoaCircuit, type Graph } from '../quantum/algorithms/maxcut';
import { run } from '../quantum/circuit';
import { createRng } from '../quantum/rng';
import { sampleCounts } from '../quantum/sampling';
import { LANDSCAPE_SIZE } from '../statespace/landscape';
import type { StateStage } from '../statespace/stateStage';
import { compute } from '../workers/client';
import type { Controller, SceneLabel } from './types';

export interface GraphPreset {
  readonly name: Text;
  readonly graph: Graph;
  /** Koordinat 0..1 untuk gambar jaringan. */
  readonly layout: readonly (readonly [number, number])[];
}

export const GRAPHS: readonly GraphPreset[] = [
  {
    name: text('Prism', 'Prisma'),
    graph: { nodes: 6, edges: [[0, 1], [1, 2], [2, 0], [3, 4], [4, 5], [5, 3], [0, 3], [1, 4], [2, 5]] },
    layout: [[0.5, 0.06], [0.95, 0.88], [0.05, 0.88], [0.5, 0.4], [0.68, 0.7], [0.32, 0.7]],
  },
  {
    name: text('Ring', 'Cincin'),
    graph: { nodes: 6, edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0]] },
    layout: Array.from({ length: 6 }, (_, i) => [0.5 + 0.44 * Math.sin((i * Math.PI) / 3), 0.5 - 0.44 * Math.cos((i * Math.PI) / 3)] as const),
  },
  {
    name: text('House', 'Rumah'),
    graph: { nodes: 7, edges: [[0, 1], [0, 2], [1, 2], [1, 3], [2, 4], [3, 4], [3, 5], [4, 6], [5, 6], [1, 4]] },
    layout: [[0.5, 0.04], [0.2, 0.32], [0.8, 0.32], [0.2, 0.64], [0.8, 0.64], [0.2, 0.95], [0.8, 0.95]],
  },
];

const GAMMA_MAX = Math.PI;
const BETA_MAX = Math.PI / 2;
const GRID = { columns: 132, rows: 88 };

class MaxCut implements Controller {
  readonly preset = signal(0);
  readonly layers = signal(1);
  /** Hasil optimasi untuk 1, 2, dan 3 lapis. */
  readonly results = signal<readonly { angles: number[]; value: number }[]>([]);
  readonly climbing = signal(false);
  readonly progress = signal(0);
  /** Pembagian simpul terbaik dari 200 kali ukur. */
  readonly sampled = signal<{ assignment: number; cut: number; share: number } | null>(null);
  readonly graph = computed(() => GRAPHS[this.preset.value].graph);
  readonly optimum = computed(() => bestCut(this.graph.value).size);
  /** Rata-rata potongan pada titik jejak saat ini (satu lapis). */
  readonly current = signal(0);
  readonly angles = signal<readonly number[]>([1.05, 0.98]);
  private evaluator = new CutExpectation(GRAPHS[0].graph);
  private path: number[][] = [];
  private points: Vector3[] = [];
  private stage: StateStage | null = null;
  private dirty = true;
  private seed = 21;
  private request = 0;

  choose(preset: number): void {
    this.preset.value = preset;
    this.reset();
    if (this.stage) this.enter(this.stage);
  }

  private reset(): void {
    this.evaluator = new CutExpectation(this.graph.value);
    this.sampled.value = null;
    this.results.value = [];
    this.layers.value = 1;
    this.climbing.value = false;
    this.progress.value = 0;
    this.path = [];
    this.angles.value = [1.05, 0.98];
    this.current.value = this.evaluator.evaluate(this.angles.value);
    const ticket = ++this.request;
    void compute('qaoaLayers', { graph: this.graph.value, layers: 3 }).then((results) => {
      if (ticket === this.request) this.results.value = results;
    });
  }

  /** Mendaki lanskap mengikuti kemiringan sampai puncak terdekat. */
  climb(): void {
    this.sampled.value = null;
    this.path = this.visiblePath();
    this.angles.value = this.path[0];
    this.progress.value = 0;
    this.climbing.value = true;
  }

  /**
   * Lanskapnya periodik, jadi pendakian bisa melewati tepi peta. Pilih titik awal yang
   * lintasannya tetap di dalam peta dan cukup panjang untuk diikuti mata.
   */
  private visiblePath(): number[][] {
    let fallback: number[][] = [[...this.angles.value]];
    for (let attempt = 0; attempt < 60; attempt++) {
      const rng = createRng(this.seed++);
      const start = [0.1 + rng() * (GAMMA_MAX - 0.2), 0.08 + rng() * (BETA_MAX - 0.16)];
      const { path } = this.evaluator.climb(start);
      const inside = path.every(([g, b]) => g > 0.02 && g < GAMMA_MAX - 0.02 && b > 0.02 && b < BETA_MAX - 0.02);
      if (!inside) continue;
      const [end] = path.slice(-1);
      if (Math.hypot(end[0] - start[0], (end[1] - start[1]) * 1.6) > 0.85) return path;
      fallback = path;
    }
    return fallback;
  }

  /** Jalankan sirkuit pada sudut terbaik lalu ukur 200 kali. */
  measure(): void {
    const layers = this.layers.value;
    const best = this.results.value[layers - 1];
    const angles = layers === 1 && !best ? this.angles.value : best?.angles ?? this.angles.value;
    const shots = 200;
    const counts = sampleCounts(run(qaoaCircuit(this.graph.value, angles)).state.probabilities(), shots, createRng(this.seed++));
    let assignment = 0;
    let cut = -1;
    let share = 0;
    counts.forEach((count, z) => {
      if (count === 0) return;
      const size = cutSize(this.graph.value, z);
      if (size > cut) {
        cut = size;
        assignment = z;
      }
      if (size === this.optimum.value) share += count / shots;
    });
    this.sampled.value = { assignment, cut, share };
  }

  enter(stage: StateStage): void {
    this.stage = stage;
    if (this.results.value.length === 0) this.reset();
    stage.landscape.setData({ ...GRID, gammaMax: GAMMA_MAX, betaMax: BETA_MAX, values: this.evaluator.landscape(GRID.columns, GRID.rows, GAMMA_MAX, BETA_MAX) });
    stage.show('lanskap', { span: 13.4, focusY: 0.8, azimuth: 0.4, elevation: 37, portrait: 1.18 });
    this.dirty = true;
  }

  tick(stage: StateStage, dt: number): boolean {
    if (this.climbing.value) {
      this.progress.value = Math.min(1, this.progress.value + dt / 2.6);
      const at = Math.max(1, Math.ceil(this.progress.value * (this.path.length - 1)));
      this.angles.value = this.path[at];
      this.current.value = this.evaluator.evaluate(this.path[at]);
      this.points = this.onSurface(stage, this.path.slice(0, at + 1));
      if (this.progress.value >= 1) this.climbing.value = false;
      this.dirty = true;
    } else if (this.dirty && this.path.length === 0) {
      const [g, b] = this.angles.value;
      this.points = [stage.landscape.pointAt(g, b, this.current.value, new Vector3())];
    }
    if (!this.dirty) return false;
    this.dirty = false;
    stage.landscape.setPath(this.points);
    return true;
  }

  /** Jejak dirapatkan dan tiap titiknya dihitung ulang, supaya garisnya menempel di permukaan. */
  private onSurface(stage: StateStage, path: readonly number[][]): Vector3[] {
    const at = (g: number, b: number): Vector3 => stage.landscape.pointAt(g, b, this.evaluator.evaluate([g, b]), new Vector3());
    const out = [at(path[0][0], path[0][1])];
    for (let i = 1; i < path.length; i++) {
      const [[g0, b0], [g1, b1]] = [path[i - 1], path[i]];
      const pieces = Math.max(1, Math.ceil(Math.hypot(g1 - g0, b1 - b0) / 0.03));
      for (let k = 1; k <= pieces; k++) out.push(at(g0 + ((g1 - g0) * k) / pieces, b0 + ((b1 - b0) * k) / pieces));
    }
    return out;
  }

  labels(): SceneLabel[] {
    const { width, depth } = LANDSCAPE_SIZE;
    const last = this.points[this.points.length - 1];
    const out: SceneLabel[] = [
      { id: 'gamma', text: tr('angle γ', 'sudut γ'), point: new Vector3(0, 0, depth / 2 + 0.5), tone: 'redup' },
      { id: 'beta', text: tr('angle β', 'sudut β'), point: new Vector3(width / 2 + 0.55, 0, 0), tone: 'redup' },
    ];
    if (last) out.push({ id: 'posisi', text: tr(`${decimal(this.current.value, 2)} lines`, `${decimal(this.current.value, 2)} garis`), detail: tr('cut on average', 'rata-rata terpotong'), point: last.clone().add(new Vector3(0, 0.55, 0)), tone: 'emas' });
    return out;
  }
}

export const maxcut = new MaxCut();
