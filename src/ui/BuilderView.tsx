import { signal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { decimal, percentage, thousands } from '../app/format';
import { panelRef } from '../app/panels';
import type { Runtime } from '../app/runtime';
import { labelsOn, sheetOpen, narrow } from '../app/store';
import { builder, COLUMNS, MAX_QUBITS, occupied, TEMPLATES, type Placed, type Tool } from '../problems/builder';
import { basisLabel } from '../quantum/state';
import { Bars } from './charts';
import { gateText, OpGlyph } from './CircuitView';
import { Button, Segments, Slider, Toggle } from './controls';
import { CloseIcon, RedoIcon, UndoIcon } from './icons';
import { Grip, Zoomers } from './MachineView';
import { Honest, PhaseLegend } from './problems/shared';
import { PlayerButtons } from './Transport';

const TOOLS: readonly (readonly { readonly tool: Tool; readonly text: string; readonly hint: string }[])[] = [
  [
    { tool: 'h', text: 'H', hint: 'Hadamard: membuat superposisi' },
    { tool: 'x', text: 'X', hint: 'X: membalik 0 dan 1' },
    { tool: 'y', text: 'Y', hint: 'Y: membalik bit dan fase' },
    { tool: 'z', text: 'Z', hint: 'Z: membalik tanda pada 1' },
    { tool: 's', text: 'S', hint: 'S: fase seperempat putaran' },
    { tool: 't', text: 'T', hint: 'T: fase seperdelapan putaran' },
  ],
  [
    { tool: 'rx', text: 'Rx', hint: 'Rx: putar pada sumbu x' },
    { tool: 'ry', text: 'Ry', hint: 'Ry: putar pada sumbu y' },
    { tool: 'rz', text: 'Rz', hint: 'Rz: putar pada sumbu z' },
    { tool: 'p', text: 'P', hint: 'P: beri fase pada 1' },
  ],
  [
    { tool: 'cx', text: 'CX', hint: 'CNOT: balik target bila kontrol bernilai 1' },
    { tool: 'cz', text: 'CZ', hint: 'CZ: balik tanda bila keduanya bernilai 1' },
    { tool: 'swap', text: 'Tukar', hint: 'Tukar isi dua qubit' },
  ],
];

const HINTS = new Map(TOOLS.flat().map((t) => [t.tool, t.hint]));
const tool = signal<Tool>('h');
const selected = signal<number | null>(null);
const showCode = signal(false);
const copied = signal(false);

export function BuilderView({ runtime }: { runtime: Runtime }) {
  const { player } = builder;
  return (
    <>
      <section class="composer" ref={panelRef('bottom')} aria-label="Perakit sirkuit">
        <div class="palette">
          {TOOLS.map((group, i) => (
            <>
              {i > 0 && <span class="gap" />}
              {group.map((t) => (
                <button key={t.tool} type="button" class="chip" aria-pressed={tool.value === t.tool} title={t.hint} onPointerDown={(event) => startDrag(event, t.tool)} onClick={() => { tool.value = t.tool; }}>
                  {t.text}
                </button>
              ))}
            </>
          ))}
          <span class="gap" />
          <Button kind="icon" label="Urungkan" onClick={() => builder.undo()} disabled={!builder.canUndo.value}><UndoIcon /></Button>
          <Button kind="icon" label="Ulangi" onClick={() => builder.redo()} disabled={!builder.canRedo.value}><RedoIcon /></Button>
          <span class="gap" />
          <PlayerButtons player={player} playing={player.playing.value} />
          <Zoomers runtime={runtime} />
        </div>
        <Board />
      </section>
      <BuilderPanel />
    </>
  );
}

/** Seret dari palet langsung ke papan; ketuk biasa hanya memilih alat. */
function startDrag(event: PointerEvent, chosen: Tool): void {
  const start = { x: event.clientX, y: event.clientY };
  const finish = (end: PointerEvent): void => {
    window.removeEventListener('pointerup', finish);
    if (Math.hypot(end.clientX - start.x, end.clientY - start.y) < 12) return;
    const cell = document.elementFromPoint(end.clientX, end.clientY)?.closest<SVGElement>('[data-column]');
    if (!cell) return;
    tool.value = chosen;
    place(Number(cell.dataset.column), Number(cell.dataset.qubit));
  };
  (event.target as HTMLElement).releasePointerCapture?.(event.pointerId);
  window.addEventListener('pointerup', finish);
}

function place(column: number, qubit: number): void {
  builder.place(tool.value, column, qubit);
  const added = builder.draft.value.gates[builder.draft.value.gates.length - 1];
  selected.value = added.angle !== undefined || added.b !== undefined ? added.id : null;
}

function Board() {
  const { qubits, gates } = builder.draft.value;
  const { player } = builder;
  const root = useRef<HTMLDivElement>(null);
  const cell = 42;
  const row = narrow.value ? 32 : 38;
  const left = 36;
  const box = narrow.value ? 25 : 28;
  const y = (q: number): number => 8 + row / 2 + q * row;
  const x = (c: number): number => left + c * cell + cell / 2;
  const at = player.position.value;
  const ordered = builder.ordered.value;
  const progress = new Map(ordered.map((g, i) => [g.id, at >= i + 1 - 1e-6 ? 'done' : at > i ? 'now' : 'next']));
  const ops = builder.circuit.value.ops;

  useEffect(() => {
    const press = (event: KeyboardEvent): void => {
      const typing = event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement;
      if (typing) return;
      if ((event.key === 'Delete' || event.key === 'Backspace') && selected.value !== null) {
        event.preventDefault();
        builder.remove(selected.value);
        selected.value = null;
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        if (event.shiftKey) builder.redo();
        else builder.undo();
      }
    };
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  }, []);

  return (
    <div class="board" ref={root}>
      <svg class="circuitboard" width={left + COLUMNS * cell + 8} height={qubits * row + 16}>
        <g class="circuit">
          {Array.from({ length: qubits }, (_, q) => (
            <g key={q}>
              <text class="name" x={left - 10} y={y(q)} style={{ fontSize: 13 }}>q{q}</text>
              <line class="wire" x1={left - 2} x2={left + COLUMNS * cell} y1={y(q)} y2={y(q)} />
            </g>
          ))}
        </g>
        {Array.from({ length: COLUMNS }, (_, c) => Array.from({ length: qubits }, (__, q) => (
          <rect key={`${c}-${q}`} class="cell" data-column={c} data-qubit={q} x={left + c * cell + 1} y={y(q) - row / 2 + 1} width={cell - 2} height={row - 2} rx="6" role="button" aria-label={`Kolom ${c + 1}, qubit ${q}`} onClick={() => place(c, q)} />
        )))}
        <g class="circuit">
          {gates.map((g) => {
            const span = occupied(g);
            const op = ops[ordered.indexOf(g)];
            return (
              <g
                key={g.id}
                class={`op placed ${progress.get(g.id)} ${selected.value === g.id ? 'selected' : ''}`}
                role="button"
                tabIndex={0}
                aria-label={`${gateText(g.tool)} di kolom ${g.column + 1}, qubit ${span.join(' dan ')}`}
                onClick={() => { selected.value = selected.value === g.id ? null : g.id; }}
                onKeyDown={(event) => { if (event.key === 'Enter') selected.value = g.id; }}
              >
                <rect x={x(g.column) - cell / 2 + 1} y={y(span[0]) - row / 2} width={cell - 2} height={y(span[span.length - 1]) - y(span[0]) + row} fill="transparent" />
                <OpGlyph op={op} x={x(g.column)} y={y} box={box} low={span[0]} high={span[span.length - 1]} roomy />
              </g>
            );
          })}
        </g>
      </svg>
    </div>
  );
}

function BuilderPanel() {
  const { qubits, gates } = builder.draft.value;
  const counts = builder.counts.value;
  const total = counts.reduce((a, b) => a + b, 0);
  const picked = gates.find((g) => g.id === selected.value) ?? null;
  const noise = builder.errorRate.value;
  const { state } = builder.player.snapshot();
  void builder.player.position.value;
  const exact = Array.from({ length: state.size }, (_, i) => ({ i, p: state.probability(i) }));
  const rows = (total > 0 ? counts.map((c, i) => ({ i, p: c / total })) : exact).filter(({ p }) => p > 0.0005).toSorted((a, b) => b.p - a.p).slice(0, 8);
  return (
    <aside class={`panel ${sheetOpen.value ? 'open' : ''}`} ref={panelRef(narrow.value ? 'bottom' : 'right')}>
      <Grip />
      <div class="scroll">
        <h1>Rakit sirkuitmu sendiri</h1>
        <p class="lead">Pilih gerbang, lalu ketuk selnya. Keadaan di atas dihitung ulang seketika.</p>
        {picked ? <Inspector gate={picked} qubits={qubits} /> : <p>{HINTS.get(tool.value)}.</p>}
        <Segments label="Jumlah qubit" value={qubits} options={Array.from({ length: MAX_QUBITS }, (_, i) => ({ value: i + 1, text: String(i + 1) }))} onChange={(n) => { builder.setQubits(n); selected.value = null; }} />
        <div class="field">
          <span class="caption">Mulai dari contoh</span>
          <div class="row">
            {Object.entries(TEMPLATES).map(([name, draft]) => <button key={name} type="button" class="toggle" onClick={() => { builder.load(draft); selected.value = null; }}>{name}</button>)}
            <button type="button" class="toggle" onClick={() => { builder.clear(); selected.value = null; }}>Kosongkan</button>
          </div>
        </div>
        <div class="stack">
          <h3>{total > 0 ? `Hasil ${thousands(total)} kali ukur` : 'Peluang tiap hasil'}</h3>
          <Bars nameWidth={`${Math.max(34, qubits * 9 + 8)}px`} rows={rows.map(({ i, p }) => ({ name: basisLabel(i, qubits), value: p, shown: percentage(p) }))} />
          <p class="sources">Dibaca dari kanan: angka paling kanan adalah q0.</p>
          <div class="row">
            <Button kind="primary" onClick={() => void builder.measure(1000)} disabled={builder.measuring.value}>{builder.measuring.value ? 'Mengukur…' : 'Ukur 1.000×'}</Button>
          </div>
        </div>
        <Slider label="Derau tiap gerbang" value={noise} min={0} max={0.1} step={0.0025} shown={percentage(noise, 2)} onInput={(v) => { builder.errorRate.value = v; }} />
        <p>Derau membuat tiap qubit yang disentuh gerbang berpeluang terkena galat acak. Naikkan sedikit, lalu ukur: hasil yang tadinya mustahil mulai muncul.</p>
        <PhaseLegend>Tinggi kolom = peluang, warna = fase.</PhaseLegend>
        <div class="stack">
          <div class="row">
            <Button onClick={() => { showCode.value = !showCode.value; }}>{showCode.value ? 'Sembunyikan OpenQASM' : 'Lihat OpenQASM'}</Button>
            {showCode.value && <Button onClick={() => void copy()}>{copied.value ? 'Tersalin' : 'Salin'}</Button>}
            <Toggle on={labelsOn.value} onChange={(on) => { labelsOn.value = on; }}>Label</Toggle>
          </div>
          {showCode.value && <pre>{builder.qasm.value}</pre>}
        </div>
        <Honest title="Bisa dibawa ke mesin sungguhan">
          Kode OpenQASM 3 itu format umum. Sirkuit kecil seperti ini bisa dijalankan di layanan komputer kuantum yang menerimanya, dan hasilnya akan berderau.
        </Honest>
      </div>
    </aside>
  );
}

async function copy(): Promise<void> {
  try {
    await navigator.clipboard.writeText(builder.qasm.value);
    copied.value = true;
    setTimeout(() => { copied.value = false; }, 1600);
  } catch {
    // Papan klip bisa ditolak peramban; kodenya tetap terlihat dan bisa dipilih manual.
    showCode.value = true;
  }
}

function Inspector({ gate, qubits }: { gate: Placed; qubits: number }) {
  const others = Array.from({ length: qubits }, (_, q) => q);
  const pair = gate.b !== undefined;
  const first = gate.tool === 'swap' ? 'Qubit pertama' : 'Kontrol';
  const second = gate.tool === 'swap' ? 'Qubit kedua' : 'Target';
  return (
    <div class="result">
      <div class="row" style={{ justifyContent: 'space-between' }}>
        <h3>{HINTS.get(gate.tool)}</h3>
        <Button kind="quiet" class="icon" label="Selesai" onClick={() => { selected.value = null; }}><CloseIcon /></Button>
      </div>
      {gate.angle !== undefined && (
        <Slider label="Sudut" value={gate.angle} min={-Math.PI} max={Math.PI} step={Math.PI / 24} shown={`${decimal(gate.angle / Math.PI, 2)} π`} onInput={(angle) => builder.update(gate.id, { angle })} />
      )}
      {pair && (
        <>
          <Segments label={first} value={gate.a} options={others.map((q) => ({ value: q, text: `q${q}` }))} onChange={(a) => builder.update(gate.id, a === gate.b ? { a, b: gate.a } : { a })} />
          <Segments label={second} value={gate.b!} options={others.map((q) => ({ value: q, text: `q${q}` }))} onChange={(b) => builder.update(gate.id, b === gate.a ? { b, a: gate.b! } : { b })} />
        </>
      )}
      <div><Button onClick={() => { builder.remove(gate.id); selected.value = null; }}>Hapus gerbang</Button></div>
    </div>
  );
}
