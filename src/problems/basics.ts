import { signal } from '@preact/signals';
import { Vector3 } from 'three';
import { CircuitPlayer, type Program } from '../app/player';
import { bellCircuit, ghzCircuit } from '../quantum/algorithms/presets';
import { gate, run } from '../quantum/circuit';
import { createRng } from '../quantum/rng';
import { sampleCounts } from '../quantum/sampling';
import { basisLabel } from '../quantum/state';
import type { StateStage } from '../statespace/stateStage';
import { percent } from '../app/format';
import type { Controller, SceneLabel } from './types';

export type BasicPreset = 'koin' | 'bell' | 'ghz';

const PROGRAMS: Record<BasicPreset, Program> = {
  koin: {
    circuit: { qubits: 1, bits: 0, ops: [gate('h', 0)] },
    wires: ['q0'],
    sections: [
      { from: 0, title: 'Mulai dari 0', text: 'Panah menunjuk ke atas: kalau diukur, hasilnya pasti 0.' },
      { from: 1, title: 'Superposisi', text: 'Gerbang Hadamard memutar panah ke samping. Peluang 0 dan 1 kini sama besar.' },
    ],
  },
  bell: {
    circuit: bellCircuit(),
    wires: ['q0', 'q1'],
    sections: [
      { from: 0, title: 'Dua qubit bernilai 0', text: 'Keduanya masih punya keadaan sendiri-sendiri.' },
      { from: 1, title: 'Satu dibuat superposisi', text: 'q0 bisa 0 atau 1, q1 masih pasti 0.' },
      { from: 2, title: 'Terikat', text: 'Gerbang CNOT membuat hasil keduanya selalu sama. Panahnya hilang: masing-masing qubit tidak lagi punya keadaan sendiri.' },
    ],
  },
  ghz: {
    circuit: ghzCircuit(3),
    wires: ['q0', 'q1', 'q2'],
    sections: [
      { from: 0, title: 'Tiga qubit bernilai 0', text: 'Belum ada hubungan apa pun.' },
      { from: 1, title: 'Satu superposisi', text: 'Hanya q0 yang belum pasti.' },
      { from: 2, title: 'Ikatan menjalar', text: 'q1 ikut terikat dengan q0.' },
      { from: 3, title: 'Keadaan GHZ', text: 'Ketiganya terikat: hasilnya 000 atau 111, tidak pernah campuran.' },
    ],
  },
};

export interface ChshResult {
  readonly value: number;
  readonly error: number;
}

class Basics implements Controller {
  readonly player = new CircuitPlayer();
  readonly preset = signal<BasicPreset>('bell');
  readonly counts = signal<readonly number[]>([]);
  readonly chsh = signal<ChshResult | null>(null);
  private stage: StateStage | null = null;
  private seed = 11;
  private snap = true;

  constructor() {
    this.choose('bell');
  }

  choose(preset: BasicPreset): void {
    this.preset.value = preset;
    this.player.load(PROGRAMS[preset]);
    this.counts.value = [];
    this.chsh.value = null;
    if (this.stage) this.enter(this.stage);
  }

  /** Ulangi seluruh percobaan `shots` kali dan catat hasilnya. */
  measure(shots: number): void {
    this.player.seek(this.player.length.value);
    const { circuit } = this.player.program.value;
    const result = sampleCounts(run(circuit).state.probabilities(), shots, createRng(this.seed++));
    this.counts.value = [...result].map((c, i) => c + (this.counts.value[i] ?? 0));
  }

  resetCounts(): void {
    this.counts.value = [];
  }

  /**
   * Uji CHSH: ukur pasangan Bell pada empat pasangan sudut. Teori apa pun yang hasilnya
   * sudah ditentukan sejak awal secara lokal tidak bisa melewati 2.
   */
  runChsh(shots = 2000): void {
    const angles: [number, number, number][] = [[0, 1, 1], [0, 3, -1], [2, 1, 1], [2, 3, 1]];
    let value = 0;
    let variance = 0;
    for (const [a, b, sign] of angles) {
      const circuit = { ...bellCircuit(), ops: [...bellCircuit().ops, gate('ry', 0, [], (-a * Math.PI) / 4), gate('ry', 1, [], (-b * Math.PI) / 4)] };
      const c = sampleCounts(run(circuit).state.probabilities(), shots, createRng(this.seed++));
      const correlation = (c[0] + c[3] - c[1] - c[2]) / shots;
      value += sign * correlation;
      variance += (1 - correlation ** 2) / shots;
    }
    this.chsh.value = { value, error: Math.sqrt(variance) };
  }

  enter(stage: StateStage): void {
    this.stage = stage;
    const { qubits } = this.player.program.value.circuit;
    const gap = 3.05;
    const centers = Array.from({ length: qubits }, (_, q) => new Vector3((q - (qubits - 1) / 2) * gap, 2.5, -1.5));
    stage.bloch.configure(centers, 1.22);
    const columns = 2 ** qubits;
    const cell = Math.min(1.25, 8.6 / columns);
    stage.configureField(qubits, { columns, rows: 1, width: columns * cell, depth: cell, place: (i) => [i, 0] }, new Vector3(0, 0, 2.2), 1.75);
    stage.show('bloch', { span: 6.9 + qubits * 1.15, focusY: 1.75, azimuth: 0.3, elevation: 17 });
    this.snap = true;
  }

  tick(stage: StateStage, dt: number): boolean {
    const moved = this.player.tick(dt);
    const key = this.player.position.value;
    if (!moved && !this.snap && key === this.lastKey) return false;
    this.lastKey = key;
    stage.setState(this.player.snapshot().state, 'peluang', dt, true, true);
    this.snap = false;
    return true;
  }

  private lastKey = -1;

  labels(stage: StateStage): SceneLabel[] {
    const { qubits } = this.player.program.value.circuit;
    const { state } = this.player.snapshot();
    const out: SceneLabel[] = stage.bloch.centers.flatMap((c, q) => [
      { id: `nol${q}`, text: '|0⟩', point: c.clone().add(new Vector3(0, 1.42, 0)), tone: 'redup' as const },
      { id: `satu${q}`, text: '|1⟩', point: c.clone().add(new Vector3(0, -1.42, 0)), tone: 'redup' as const },
    ]);
    for (const { a, b, bits } of stage.bloch.links) {
      if (bits < 0.05) continue;
      const middle = stage.bloch.centers[a].clone().lerp(stage.bloch.centers[b], 0.5).add(new Vector3(0, 2.55 + 0.75 * (b - a - 1), 0));
      out.push({ id: `ikat${a}${b}`, text: `berbagi ${bits.toFixed(1).replace('.', ',')} bit`, point: middle, tone: 'emas' });
    }
    for (let i = 0; i < 2 ** qubits; i++) {
      const top = stage.field.topOf(i, state, 'peluang').add(stage.field.group.position);
      out.push({ id: `basis${i}`, text: basisLabel(i, qubits), detail: percent(state.probability(i)), point: top.setY(top.y + 0.28) });
    }
    return out;
  }
}

export const basics = new Basics();
