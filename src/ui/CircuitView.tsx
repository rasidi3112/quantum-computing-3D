import { useEffect, useRef } from 'preact/hooks';
import type { CircuitPlayer } from '../app/player';
import { tr } from '../i18n';
import { touchedQubits, type Op } from '../quantum/circuit';

const NAMES: Record<string, string> = { sdg: 'S†', tdg: 'T†', sx: '√X', rx: 'Rx', ry: 'Ry', rz: 'Rz', p: 'P' };
export const gateText = (name: string): string => NAMES[name] ?? name.toUpperCase();

/** Susun operasi ke kolom serapat mungkin tanpa kabel yang bertabrakan. */
function pack(ops: readonly Op[], qubits: number): { column: number; low: number; high: number }[] {
  const free = Array.from({ length: qubits }, () => 0);
  return ops.map((op) => {
    const touched = touchedQubits(op, qubits);
    const low = Math.min(...touched);
    const high = Math.max(...touched);
    const column = Math.max(...free.slice(low, high + 1));
    free.fill(column + 1, low, high + 1);
    return { column, low, high };
  });
}

/** Diagram sirkuit; klik sebuah gerbang untuk melompat tepat setelahnya. */
export function CircuitView({ player }: { player: CircuitPlayer }) {
  const { circuit, wires } = player.program.value;
  const at = player.position.value;
  const scroller = useRef<HTMLDivElement>(null);
  const n = circuit.qubits;
  const spacing = Math.min(26, Math.max(9, 84 / Math.max(1, n - 1)));
  const box = Math.min(21, spacing * 0.84);
  const step = Math.max(17, box + 12);
  const left = 40;
  const top = box / 2 + 5;
  const places = pack(circuit.ops, n);
  const columns = Math.max(0, ...places.map((p) => p.column + 1));
  const width = left + columns * step + 18;
  const height = top * 2 + (n - 1) * spacing;
  const y = (qubit: number): number => top + qubit * spacing;
  const x = (column: number): number => left + column * step + step / 2 + 2;
  const now = Math.min(circuit.ops.length - 1, Math.floor(at));
  const cursor = at >= circuit.ops.length ? x(columns - 1) + step / 2 : at <= 0 ? left - 2 : x(places[now]?.column ?? 0) - step / 2 + step * (at - now);
  const roomy = box >= 16;

  useEffect(() => {
    const element = scroller.current;
    if (!element || !player.playing.value) return;
    const center = cursor - element.clientWidth / 2;
    if (Math.abs(element.scrollLeft - center) > element.clientWidth * 0.3) element.scrollTo({ left: center, behavior: 'smooth' });
  }, [Math.round(cursor / 24)]);

  return (
    <div class="circuit" ref={scroller}>
      <svg width={width} height={height} role="img" aria-label={tr(`Circuit with ${n} qubits and ${circuit.ops.length} operations`, `Sirkuit ${n} qubit dengan ${circuit.ops.length} operasi`)}>
        {wires.map((name, q) => (
          <g key={name}>
            {(roomy || q % 4 === 0) && <text class="name" x={left - 10} y={y(q)}>{name}</text>}
            <line class="wire" x1={left - 4} x2={width - 6} y1={y(q)} y2={y(q)} />
          </g>
        ))}
        {circuit.ops.map((op, i) => {
          const { column, low, high } = places[i];
          const state = at >= i + 1 - 1e-6 ? 'done' : at > i ? 'now' : 'next';
          return (
            <g key={i} class={`op ${state}`} onClick={() => player.seek(i + 1)}>
              <OpGlyph op={op} x={x(column)} y={y} box={box} low={low} high={high} roomy={roomy} />
            </g>
          );
        })}
        <line class="cursor" x1={cursor} x2={cursor} y1={0} y2={height} />
      </svg>
    </div>
  );
}

interface GlyphProps {
  readonly op: Op;
  readonly x: number;
  readonly y: (qubit: number) => number;
  readonly box: number;
  readonly low: number;
  readonly high: number;
  readonly roomy: boolean;
}

export function OpGlyph({ op, x, y, box, low, high, roomy }: GlyphProps) {
  const half = box / 2;
  const square = (qubit: number, text: string) => (
    <g>
      <rect class="box" x={x - half} y={y(qubit) - half} width={box} height={box} rx={Math.min(5, box * 0.22)} />
      {roomy && <text x={x} y={y(qubit) + 0.5} style={{ fontSize: text.length > 1 ? 11 : 12.5 }}>{text}</text>}
    </g>
  );
  const node = (qubit: number) => <circle class="node" cx={x} cy={y(qubit)} r={Math.max(2.4, box * 0.17)} />;
  const link = <line class="link" x1={x} x2={x} y1={y(low)} y2={y(high)} />;
  const wide = (text: string) => (
    <g>
      <rect class="box" x={x - half - 1} y={y(low) - half} width={box + 2} height={y(high) - y(low) + box} rx="5" />
      <text x={x} y={(y(low) + y(high)) / 2} transform={`rotate(-90 ${x} ${(y(low) + y(high)) / 2})`} style={{ fontSize: Math.min(12, box + 1) }}>{text}</text>
    </g>
  );
  switch (op.kind) {
    case 'gate':
      if (op.controls.length > 0 && op.gate === 'x') {
        const r = half * 0.72;
        return (
          <g>
            {link}{op.controls.map(node)}
            <circle class="ring" cx={x} cy={y(op.target)} r={r} />
            <path class="link" d={`M${x - r} ${y(op.target)}h${2 * r}M${x} ${y(op.target) - r}v${2 * r}`} />
          </g>
        );
      }
      if (op.controls.length > 0 && (op.gate === 'z' || op.gate === 'p')) return <g>{link}{op.controls.map(node)}{node(op.target)}</g>;
      return <g>{op.controls.length > 0 && link}{op.controls.map(node)}{square(op.target, gateText(op.gate))}</g>;
    case 'swap': {
      const r = half * 0.42;
      const cross = (q: number) => <path class="link" d={`M${x - r} ${y(q) - r}l${2 * r} ${2 * r}M${x + r} ${y(q) - r}l${-2 * r} ${2 * r}`} />;
      return <g>{link}{cross(op.a)}{cross(op.b)}</g>;
    }
    case 'zz':
      return <g>{link}{square(op.a, 'Z')}{square(op.b, 'Z')}</g>;
    case 'measure':
      return square(op.qubit, 'M');
    case 'oracle':
      return wide(tr('mark', 'tandai'));
    case 'diffusion':
      return wide(tr('reflect', 'cermin'));
    case 'modmul':
      return (
        <g>
          {link}{node(op.control)}
          <rect class="box" x={x - half} y={y(0) - half} width={box} height={y(op.workQubits - 1) - y(0) + box} rx="4" />
          <text x={x} y={(y(0) + y(op.workQubits - 1)) / 2} transform={`rotate(-90 ${x} ${(y(0) + y(op.workQubits - 1)) / 2})`} style={{ fontSize: 10.5 }}>×{op.factor}</text>
        </g>
      );
  }
}
