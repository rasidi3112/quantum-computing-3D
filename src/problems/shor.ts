import { computed, signal } from '@preact/signals';
import { Vector3 } from 'three';
import { CircuitPlayer } from '../app/player';
import { text, tr } from '../i18n';
import { convergentDenominators, interpretMeasurement, powMod, shorCircuit, shorSetup, validBases, type ShorVerdict } from '../quantum/algorithms/shor';
import { createRng } from '../quantum/rng';
import { marginal, sampleCounts } from '../quantum/sampling';
import type { StateStage } from '../statespace/stateStage';
import { percent } from '../app/format';
import type { Controller, SceneLabel } from './types';

export interface Reading {
  readonly measured: number;
  readonly denominators: readonly number[];
  readonly verdict: ShorVerdict;
}

const FIELD = { width: 15.4, depth: 5.4 };

class ShorProblem implements Controller {
  readonly player = new CircuitPlayer();
  readonly modulus = signal<15 | 21>(15);
  readonly base = signal(7);
  readonly readings = signal<readonly Reading[]>([]);
  readonly bases = computed(() => validBases(this.modulus.value));
  readonly setup = computed(() => shorSetup(this.modulus.value, this.base.value));
  /** Deret a^x mod N, untuk memperlihatkan periodenya. */
  readonly series = computed(() => Array.from({ length: 13 }, (_, x) => powMod(this.base.value, x, this.modulus.value)));
  private marks = { superposed: 0, entangled: 0, transformed: 0 };
  private stage: StateStage | null = null;
  private seed = 3;
  private dirty = true;
  private lastPosition = -1;
  private lastScale = 0;
  private peaks: { y: number; p: number }[] = [];

  constructor() {
    this.rebuild();
  }

  choose(modulus: 15 | 21, base: number): void {
    this.modulus.value = modulus;
    this.base.value = base;
    this.rebuild();
    if (this.stage) this.enter(this.stage);
  }

  private rebuild(): void {
    const setup = this.setup.value;
    const program = shorCircuit(setup);
    this.marks = program;
    const { modulus, base, countQubits, workQubits } = setup;
    const inputs = 2 ** countQubits;
    this.player.load({
      circuit: program.circuit,
      wires: [...Array.from({ length: workQubits }, (_, i) => `y${i}`), ...Array.from({ length: countQubits }, (_, i) => `x${i}`)],
      sections: [
        { from: 0, title: text('All inputs at once', 'Semua masukan sekaligus'), text: text(`The counting register becomes a superposition of every x from 0 to ${inputs - 1}.`, `Register hitung menjadi superposisi semua x dari 0 sampai ${inputs - 1}.`) },
        { from: program.superposed, title: text(`Compute ${base}ˣ mod ${modulus}`, `Hitung ${base}ˣ mod ${modulus}`), text: text('Each x becomes entangled with its result. Columns move to the row of that result, and the pattern repeats.', 'Setiap x terikat dengan hasil fungsinya. Kolom berpindah ke baris hasil, dan polanya berulang.') },
        { from: program.entangled, title: text('Fourier transform', 'Transformasi Fourier'), text: text('Interference cancels the values that are out of step with the period and reinforces those that are in step.', 'Interferensi menghapus nilai yang tidak selaras dengan periode dan menguatkan yang selaras.') },
        { from: program.transformed, title: text('Ready to measure', 'Siap diukur'), text: text(`Peaks remain near multiples of ${inputs}/r. One peak is often enough to work out the period r.`, `Tersisa puncak di sekitar kelipatan ${inputs}/r. Dari satu puncak, periode r sering sudah bisa dihitung.`) },
      ],
    });
    this.readings.value = [];
    const final = marginal(this.player.simulation.value.at(program.transformed).state.probabilities(), this.countRegister());
    this.peaks = [...final].map((p, y) => ({ y, p })).filter(({ p }) => p > 0.045).toSorted((a, b) => b.p - a.p).slice(0, 6);
    this.dirty = true;
  }

  private countRegister(): number[] {
    const { workQubits, countQubits } = this.setup.value;
    return Array.from({ length: countQubits }, (_, k) => workQubits + k);
  }

  measure(): void {
    this.player.seek(this.player.length.value);
    const setup = this.setup.value;
    const p = marginal(this.player.snapshot().state.probabilities(), this.countRegister());
    const measured = sampleCounts(p, 1, createRng(this.seed++)).indexOf(1);
    const reading: Reading = {
      measured,
      denominators: convergentDenominators(measured, 2 ** setup.countQubits, setup.modulus),
      verdict: interpretMeasurement(measured, setup),
    };
    this.readings.value = [reading, ...this.readings.value].slice(0, 5);
  }

  enter(stage: StateStage): void {
    this.stage = stage;
    const { workQubits, countQubits } = this.setup.value;
    const columns = 2 ** countQubits;
    const rows = 2 ** workQubits;
    stage.configureField(workQubits + countQubits, { columns, rows, ...FIELD, place: (i) => [i >> workQubits, rows - 1 - (i & (rows - 1))] });
    stage.show('medan', { span: 12.6, focusY: 0.7, azimuth: 0.4, elevation: 33, portrait: 1.5 });
    this.dirty = true;
  }

  tick(stage: StateStage, dt: number): boolean {
    const moved = this.player.tick(dt);
    const at = this.player.position.value;
    const settling = Math.abs(stage.field.fullScale - this.lastScale) > 1e-9;
    this.lastScale = stage.field.fullScale;
    if (!moved && !this.dirty && !settling && at === this.lastPosition) return false;
    stage.setState(this.player.snapshot().state, 'peluang', dt, this.dirty, false);
    this.dirty = false;
    this.lastPosition = at;
    return true;
  }

  labels(): SceneLabel[] {
    const { workQubits, countQubits } = this.setup.value;
    const columns = 2 ** countQubits;
    const rows = 2 ** workQubits;
    const x = (value: number): number => ((value + 0.5) / columns - 0.5) * FIELD.width;
    const z = (value: number): number => ((rows - 1 - value + 0.5) / rows - 0.5) * FIELD.depth;
    const front = FIELD.depth / 2 + 0.42;
    const at = this.player.position.value;
    const out: SceneLabel[] = [];
    if (at < this.marks.transformed) {
      for (const v of [0, columns / 4, columns / 2, (3 * columns) / 4, columns - 1]) out.push({ id: `x${v}`, text: v === 0 ? 'x = 0' : String(v), point: new Vector3(x(v), 0, front), tone: 'redup' });
    } else {
      for (const { y, p } of this.peaks) out.push({ id: `puncak${y}`, text: String(y), detail: percent(p), point: new Vector3(x(y), 0, front), tone: 'emas' });
    }
    if (at > this.marks.superposed) {
      const values = [...new Set(this.series.value)].slice(0, 6);
      for (const v of values) out.push({ id: `y${v}`, text: tr(`remainder ${v}`, `sisa ${v}`), point: new Vector3(-FIELD.width / 2 - 0.5, 0, z(v)), tone: 'redup' });
    }
    return out;
  }
}

export const shor = new ShorProblem();
