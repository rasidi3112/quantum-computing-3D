import { computed, signal } from '@preact/signals';
import { Vector3 } from 'three';
import { CircuitPlayer } from '../app/player';
import { text, type Text } from '../i18n';
import { gate, type Circuit, type Op } from '../quantum/circuit';
import type { GateName } from '../quantum/gates';
import { createRng } from '../quantum/rng';
import { sampleCounts } from '../quantum/sampling';
import { basisLabel } from '../quantum/state';
import { toOpenQasm } from '../quantum/qasm';
import type { StateStage } from '../statespace/stateStage';
import { compute } from '../workers/client';
import { percent } from '../app/format';
import type { Controller, SceneLabel } from './types';

/** Alat yang bisa ditaruh di sirkuit. Gerbang dua qubit memakai satu kontrol. */
export type Tool = GateName | 'cx' | 'cz' | 'swap';

export interface Placed {
  readonly id: number;
  readonly tool: Tool;
  readonly column: number;
  /** Qubit pertama: target, atau kontrol untuk cx/cz. */
  readonly a: number;
  readonly b?: number;
  readonly angle?: number;
}

export interface Draft {
  readonly qubits: number;
  readonly gates: readonly Placed[];
}

export const MAX_QUBITS = 6;
export const COLUMNS = 22;

const BELL: Draft = { qubits: 2, gates: [{ id: 1, tool: 'h', column: 0, a: 0 }, { id: 2, tool: 'cx', column: 1, a: 0, b: 1 }] };
const GHZ: Draft = {
  qubits: 4,
  gates: [
    { id: 1, tool: 'h', column: 0, a: 0 }, { id: 2, tool: 'cx', column: 1, a: 0, b: 1 },
    { id: 3, tool: 'cx', column: 2, a: 1, b: 2 }, { id: 4, tool: 'cx', column: 3, a: 2, b: 3 },
  ],
};
// Rahasia 101: dua CNOT menuju qubit bantu menandai bit yang bernilai 1.
const BERNSTEIN_VAZIRANI: Draft = {
  qubits: 4,
  gates: [
    { id: 1, tool: 'x', column: 0, a: 3 },
    ...[0, 1, 2, 3].map((q) => ({ id: 2 + q, tool: 'h' as const, column: 1, a: q })),
    { id: 6, tool: 'cx', column: 2, a: 0, b: 3 }, { id: 7, tool: 'cx', column: 3, a: 2, b: 3 },
    ...[0, 1, 2].map((q) => ({ id: 8 + q, tool: 'h' as const, column: 4, a: q })),
  ],
};
// Fase menanjak pi, pi/2, pi/4 pada tiap qubit: hasil transformasi Fourier dari bilangan 1.
const PHASE_WAVE: Draft = {
  qubits: 3,
  gates: [
    ...[0, 1, 2].map((q) => ({ id: 1 + q, tool: 'h' as const, column: 0, a: q })),
    { id: 4, tool: 'p', column: 1, a: 0, angle: Math.PI / 4 }, { id: 5, tool: 'p', column: 1, a: 1, angle: Math.PI / 2 }, { id: 6, tool: 'p', column: 1, a: 2, angle: Math.PI },
  ],
};

export const TEMPLATES: readonly { readonly name: Text; readonly draft: Draft }[] = [
  { name: text('Bell', 'Bell'), draft: BELL },
  { name: text('GHZ', 'GHZ'), draft: GHZ },
  { name: text('Bernstein-Vazirani', 'Bernstein-Vazirani'), draft: BERNSTEIN_VAZIRANI },
  { name: text('Phase wave', 'Gelombang fase'), draft: PHASE_WAVE },
];

export function occupied(placed: Placed): number[] {
  if (placed.b === undefined) return [placed.a];
  const [lo, hi] = [Math.min(placed.a, placed.b), Math.max(placed.a, placed.b)];
  return Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
}

function toOp(p: Placed): Op {
  switch (p.tool) {
    case 'cx':
      return gate('x', p.b!, [p.a]);
    case 'cz':
      return gate('z', p.b!, [p.a]);
    case 'swap':
      return { kind: 'swap', a: p.a, b: p.b! };
    default:
      return gate(p.tool, p.a, [], p.angle);
  }
}

class Builder implements Controller {
  readonly player = new CircuitPlayer();
  readonly draft = signal<Draft>(GHZ);
  readonly counts = signal<readonly number[]>([]);
  readonly errorRate = signal(0);
  readonly measuring = signal(false);
  readonly ordered = computed(() => this.draft.value.gates.toSorted((x, y) => x.column - y.column || x.a - y.a));
  readonly circuit = computed<Circuit>(() => ({ qubits: this.draft.value.qubits, bits: 0, ops: this.ordered.value.map(toOp) }));
  readonly qasm = computed(() => toOpenQasm(this.circuit.value));
  readonly canUndo = signal(false);
  readonly canRedo = signal(false);
  private readonly past: Draft[] = [];
  private readonly future: Draft[] = [];
  private stage: StateStage | null = null;
  private dirty = true;
  private lastPosition = -1;
  private seed = 70;

  constructor() {
    this.sync(true);
  }

  private commit(next: Draft): void {
    this.past.push(this.draft.value);
    if (this.past.length > 100) this.past.shift();
    this.future.length = 0;
    this.draft.value = next;
    this.sync(false);
  }

  private sync(reconfigure: boolean): void {
    this.canUndo.value = this.past.length > 0;
    this.canRedo.value = this.future.length > 0;
    this.counts.value = [];
    const { circuit } = this;
    this.player.load({ circuit: circuit.value, sections: [], wires: Array.from({ length: circuit.value.qubits }, (_, q) => `q${q}`) }, circuit.value.ops.length);
    this.dirty = true;
    if (this.stage && (reconfigure || this.stage.bloch.centers.length !== circuit.value.qubits)) this.enter(this.stage);
  }

  undo(): void {
    const previous = this.past.pop();
    if (!previous) return;
    this.future.push(this.draft.value);
    this.draft.value = previous;
    this.sync(true);
  }

  redo(): void {
    const next = this.future.pop();
    if (!next) return;
    this.past.push(this.draft.value);
    this.draft.value = next;
    this.sync(true);
  }

  load(draft: Draft): void {
    this.commit(draft);
    this.sync(true);
    this.player.seek(0);
    this.player.toggle();
  }

  clear(): void {
    this.commit({ ...this.draft.value, gates: [] });
  }

  setQubits(qubits: number): void {
    const gates = this.draft.value.gates.filter((g) => Math.max(g.a, g.b ?? 0) < qubits);
    this.commit({ qubits, gates });
    this.sync(true);
  }

  /** Taruh gerbang; bila selnya terisi, gerbang lama diganti. */
  place(tool: Tool, column: number, qubit: number): void {
    const { qubits, gates } = this.draft.value;
    const two = tool === 'cx' || tool === 'cz' || tool === 'swap';
    if (two && qubits < 2) return;
    const partner = two ? (qubit + 1 < qubits ? qubit + 1 : qubit - 1) : undefined;
    const id = gates.reduce((m, g) => Math.max(m, g.id), 0) + 1;
    const rotation = tool === 'rx' || tool === 'ry' || tool === 'rz' || tool === 'p';
    const placed: Placed = {
      id, tool, column, a: qubit, ...(partner === undefined ? {} : { b: partner }), ...(rotation ? { angle: Math.PI / 2 } : {}),
    };
    const cells = new Set(occupied(placed));
    this.commit({ qubits, gates: [...gates.filter((g) => g.column !== column || !occupied(g).some((q) => cells.has(q))), placed] });
  }

  update(id: number, change: Partial<Pick<Placed, 'a' | 'b' | 'angle'>>): void {
    const { qubits, gates } = this.draft.value;
    const next = gates.map((g) => (g.id === id ? { ...g, ...change } : g));
    const changed = next.find((g) => g.id === id);
    if (!changed) return;
    const cells = new Set(occupied(changed));
    this.commit({ qubits, gates: next.filter((g) => g.id === id || g.column !== changed.column || !occupied(g).some((q) => cells.has(q))) });
  }

  remove(id: number): void {
    this.commit({ ...this.draft.value, gates: this.draft.value.gates.filter((g) => g.id !== id) });
  }

  async measure(shots: number): Promise<void> {
    if (this.measuring.value) return;
    this.player.seek(this.player.length.value);
    const errorRate = this.errorRate.value;
    const seed = this.seed++;
    if (errorRate === 0) {
      this.counts.value = [...sampleCounts(this.player.snapshot().state.probabilities(), shots, createRng(seed))];
      return;
    }
    this.measuring.value = true;
    const before = this.draft.value;
    try {
      const counts = await compute('noisyCounts', { circuit: this.circuit.value, errorRate, shots, seed });
      if (this.draft.value === before) this.counts.value = [...counts];
    } finally {
      this.measuring.value = false;
    }
  }

  enter(stage: StateStage): void {
    this.stage = stage;
    const { qubits } = this.draft.value;
    const gap = 2.15;
    const radius = 0.82;
    const centers = Array.from({ length: qubits }, (_, q) => new Vector3((q - (qubits - 1) / 2) * gap, 1.9, -2.4));
    stage.bloch.configure(centers, radius);
    const low = Math.min(qubits, 4);
    const columns = 2 ** low;
    const rows = 2 ** (qubits - low);
    const cell = Math.min(1.15, 9.4 / columns);
    stage.configureField(qubits, { columns, rows, width: columns * cell, depth: rows * cell, place: (i) => [i & (columns - 1), i >> low] }, new Vector3(0, 0, 0.9 + (rows * cell) / 2), 1.9);
    stage.show('bloch', { span: 8.2 + qubits * 0.72, focusY: 0.95, azimuth: 0.3, elevation: 24 });
    this.dirty = true;
  }

  tick(stage: StateStage, dt: number): boolean {
    const moved = this.player.tick(dt);
    const at = this.player.position.value;
    if (!moved && !this.dirty && at === this.lastPosition) return false;
    stage.setState(this.player.snapshot().state, 'peluang', dt, true, true);
    this.dirty = false;
    this.lastPosition = at;
    return true;
  }

  labels(stage: StateStage): SceneLabel[] {
    const { qubits } = this.draft.value;
    const { state } = this.player.snapshot();
    const out: SceneLabel[] = stage.bloch.centers.map((c, q) => ({ id: `q${q}`, text: `q${q}`, point: c.clone().add(new Vector3(0, -1.08, 0)), tone: 'redup' as const }));
    const ranked = Array.from({ length: state.size }, (_, i) => ({ i, p: state.probability(i) })).filter(({ p }) => p > 0.02).toSorted((x, y) => y.p - x.p).slice(0, 8);
    for (const { i, p } of ranked) {
      const top = stage.field.topOf(i, state, 'peluang').add(stage.field.group.position);
      out.push({ id: `b${i}`, text: basisLabel(i, qubits), detail: percent(p), point: top.setY(top.y + 0.26) });
    }
    return out;
  }
}

export const builder = new Builder();
