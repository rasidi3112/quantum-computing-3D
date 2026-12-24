import { computed, signal } from '@preact/signals';
import { clamp } from '../engine/math';
import type { Text } from '../i18n';
import { Simulation, type Circuit, type Op, type Snapshot } from '../quantum/circuit';

/** Satu babak cerita di sepanjang sirkuit. */
export interface Section {
  readonly from: number;
  readonly title: Text;
  readonly text: Text;
}

export interface Program {
  readonly circuit: Circuit;
  readonly sections: readonly Section[];
  /** Nama tiap kabel, dari qubit 0. */
  readonly wires: readonly string[];
}

/** Lama putar satu operasi dalam detik; gerbang fase kecil lewat lebih cepat. */
function duration(op: Op, crowded: boolean): number {
  switch (op.kind) {
    case 'oracle':
    case 'diffusion':
      return 1.05;
    case 'modmul':
      return 0.95;
    case 'measure':
      return 0.8;
    case 'gate':
      return crowded ? (op.gate === 'p' ? 0.1 : 0.22) : 0.75;
    default:
      return crowded ? 0.16 : 0.6;
  }
}

/** Pemutar sirkuit: posisi waktu adalah bilangan pecahan, 3,4 berarti 40% di dalam operasi ke-4. */
export class CircuitPlayer {
  readonly program = signal<Program>({ circuit: { qubits: 1, bits: 0, ops: [] }, sections: [], wires: ['q0'] });
  readonly position = signal(0);
  readonly playing = signal(false);
  readonly speed = signal(1);
  readonly seed = signal(1);
  readonly simulation = computed(() => new Simulation(this.program.value.circuit, this.seed.value));
  readonly length = computed(() => this.program.value.circuit.ops.length);
  readonly section = computed(() => {
    const { sections } = this.program.value;
    const at = this.position.value;
    let current = 0;
    sections.forEach((s, i) => {
      if (at >= s.from - 1e-6) current = i;
    });
    return current;
  });

  load(program: Program, position = 0, playing = false): void {
    this.program.value = program;
    this.position.value = clamp(position, 0, program.circuit.ops.length);
    this.playing.value = playing;
  }

  /** Keadaan saat ini; di dalam operasi, waktu dihaluskan agar gerakannya tidak kaku. */
  snapshot(): Snapshot {
    const at = this.position.value;
    const whole = Math.floor(at);
    const f = at - whole;
    return this.simulation.value.at(whole + f * f * (3 - 2 * f));
  }

  tick(dt: number): boolean {
    if (!this.playing.value) return false;
    const { ops } = this.program.value.circuit;
    let at = this.position.value;
    let left = dt * this.speed.value;
    while (left > 0 && at < ops.length) {
      const index = Math.floor(at);
      const total = duration(ops[index], ops.length > 24);
      const remaining = (1 - (at - index)) * total;
      if (left < remaining) {
        at += left / total;
        left = 0;
      } else {
        at = index + 1;
        left -= remaining;
      }
    }
    this.position.value = at;
    if (at >= ops.length) this.playing.value = false;
    return true;
  }

  toggle(): void {
    if (!this.playing.value && this.position.value >= this.length.value) this.position.value = 0;
    this.playing.value = !this.playing.value;
  }

  seek(position: number): void {
    this.playing.value = false;
    this.position.value = clamp(position, 0, this.length.value);
  }

  step(direction: 1 | -1): void {
    const at = this.position.value;
    this.seek(direction > 0 ? Math.floor(at + 1e-6) + 1 : Math.ceil(at - 1e-6) - 1);
  }
}
