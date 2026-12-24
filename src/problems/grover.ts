import { computed, signal } from '@preact/signals';
import type { Vector2 } from 'three';
import { percent } from '../app/format';
import { CircuitPlayer, type Section } from '../app/player';
import { text, tr } from '../i18n';
import { groverCircuit, optimalIterations, successProbability } from '../quantum/algorithms/grover';
import { createRng } from '../quantum/rng';
import { sampleCounts } from '../quantum/sampling';
import { squareLayout } from '../statespace/amplitudeField';
import type { StateStage } from '../statespace/stateStage';
import type { Controller, SceneLabel } from './types';

class GroverProblem implements Controller {
  readonly player = new CircuitPlayer();
  readonly qubits = signal(4);
  readonly target = signal(11);
  readonly iterations = signal(3);
  /** Kotak yang terbuka pada pengukuran terakhir. */
  readonly opened = signal<number | null>(null);
  readonly size = computed(() => 2 ** this.qubits.value);
  readonly best = computed(() => optimalIterations(this.size.value));
  /** Banyaknya iterasi yang sudah selesai pada posisi waktu sekarang. */
  readonly done = computed(() => Math.max(0, Math.floor((this.player.position.value - this.qubits.value) / 2 + 1e-6)));
  readonly chance = computed(() => {
    void this.player.position.value;
    return this.player.snapshot().state.probability(this.target.value);
  });
  private seed = 5;
  private dirty = true;
  private lastPosition = -1;

  constructor() {
    this.rebuild(0);
  }

  private rebuild(position: number): void {
    const n = this.qubits.value;
    const k = this.iterations.value;
    const size = this.size.value;
    const sections: Section[] = [
      { from: 0, title: text('Every box is closed', 'Semua kotak tertutup'), text: text('All qubits are at 0.', 'Semua qubit bernilai 0.') },
      { from: n, title: text('Spread evenly', 'Sebar rata'), text: text(`Hadamard gates give all ${size} boxes the same probability.`, `Gerbang Hadamard memberi ${size} kotak peluang yang sama.`) },
    ];
    for (let i = 0; i < k; i++) {
      const chance = successProbability(size, i + 1);
      sections.push(
        {
          from: n + 2 * i + 1,
          title: text(`Iteration ${i + 1}: mark`, `Iterasi ${i + 1}: tandai`),
          text: text("The oracle flips the sign of the answer's amplitude. Its probability has not changed at all yet.", 'Orakel membalik tanda amplitudo jawaban. Peluangnya belum berubah sedikit pun.'),
        },
        {
          from: n + 2 * i + 2,
          title: text(`Iteration ${i + 1}: reflect`, `Iterasi ${i + 1}: cerminkan`),
          text: () => tr(`Every amplitude is reflected about the average. The probability of the answer becomes ${percent(chance)}.`, `Semua amplitudo dicerminkan terhadap rata-ratanya. Peluang jawaban menjadi ${percent(chance)}.`),
        },
      );
    }
    this.player.load({
      circuit: groverCircuit(n, this.target.value, k),
      sections,
      wires: Array.from({ length: n }, (_, q) => `q${q}`),
    }, position);
    this.opened.value = null;
    this.dirty = true;
  }

  setQubits(qubits: number): void {
    this.qubits.value = qubits;
    this.target.value = Math.min(this.target.value, 2 ** qubits - 1);
    this.iterations.value = optimalIterations(2 ** qubits);
    this.rebuild(0);
    if (this.stage) this.enter(this.stage);
  }

  setTarget(target: number): void {
    this.target.value = target;
    this.rebuild(Math.min(this.player.position.value, this.qubits.value));
  }

  setIterations(iterations: number): void {
    this.iterations.value = iterations;
    this.rebuild(Math.min(this.player.position.value, this.qubits.value + 2 * iterations));
  }

  measure(): void {
    this.player.seek(this.player.length.value);
    const counts = sampleCounts(this.player.snapshot().state.probabilities(), 1, createRng(this.seed++));
    this.opened.value = counts.indexOf(1);
  }

  private stage: StateStage | null = null;

  enter(stage: StateStage): void {
    this.stage = stage;
    const layout = squareLayout(this.qubits.value);
    stage.configureField(this.qubits.value, layout);
    stage.show('medan', { span: 11.4, focusY: 0.75, azimuth: 0.55, elevation: 30 });
    this.dirty = true;
  }

  tick(stage: StateStage, dt: number): boolean {
    const moved = this.player.tick(dt);
    const at = this.player.position.value;
    const settling = Math.abs(stage.field.fullScale - this.lastScale) > 1e-6;
    this.lastScale = stage.field.fullScale;
    if (!moved && !this.dirty && !settling && at === this.lastPosition) return false;
    stage.setState(this.player.snapshot().state, 'amplitudo', dt, this.dirty, false);
    this.dirty = false;
    this.lastPosition = at;
    return true;
  }

  private lastScale = 0;

  pick(stage: StateStage, ndc: Vector2): void {
    const hit = stage.groundPoint(ndc, 0);
    if (!hit) return;
    const index = stage.field.pick(hit.x, hit.z, this.size.value);
    if (index >= 0) this.setTarget(index);
  }

  labels(stage: StateStage): SceneLabel[] {
    const { state } = this.player.snapshot();
    const target = this.target.value;
    const point = stage.field.topOf(target, state, 'amplitudo');
    point.y += 0.35;
    const out: SceneLabel[] = [{ id: 'jawaban', text: tr(`box ${target + 1}`, `kotak ${target + 1}`), detail: percent(state.probability(target)), point, tone: 'emas' }];
    const opened = this.opened.value;
    if (opened !== null && opened !== target) {
      const other = stage.field.topOf(opened, state, 'amplitudo');
      other.y += 0.35;
      out.push({ id: 'terbuka', text: tr(`opened: box ${opened + 1}`, `terbuka: kotak ${opened + 1}`), point: other });
    }
    return out;
  }
}

export const grover = new GroverProblem();
