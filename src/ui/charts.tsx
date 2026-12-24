import { useState } from 'preact/hooks';
import { tr } from '../i18n';

export interface Series {
  readonly name: string;
  readonly color: string;
  readonly points: readonly (readonly [x: number, y: number])[];
}

interface LineChartProps {
  readonly title: string;
  readonly summary: string;
  readonly series: readonly Series[];
  readonly x: { readonly min: number; readonly max: number; readonly ticks: readonly number[]; readonly format: (v: number) => string; readonly name: string };
  readonly y: { readonly min: number; readonly max: number; readonly ticks: readonly number[]; readonly format: (v: number) => string; readonly name: string };
  /** Titik posisi pengguna saat ini. */
  readonly marker?: { readonly x: number; readonly y: number; readonly text?: string } | undefined;
  /** Garis acuan vertikal bernama. */
  readonly reference?: { readonly x: number; readonly text: string } | undefined;
  readonly height?: number;
  readonly onPick?: ((x: number) => void) | undefined;
}

const WIDTH = 330;
const PAD = { left: 44, right: 14, top: 12, bottom: 24 };

/** Grafik garis kecil dengan pembacaan saat disentuh, dan tabel sebagai jalur alternatif. */
export function LineChart({ title, summary, series, x, y, marker, reference, height = 168, onPick }: LineChartProps) {
  const [hover, setHover] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const w = WIDTH - PAD.left - PAD.right;
  const h = height - PAD.top - PAD.bottom;
  const sx = (v: number): number => PAD.left + ((v - x.min) / (x.max - x.min)) * w;
  const sy = (v: number): number => PAD.top + (1 - (Math.min(y.max, Math.max(y.min, v)) - y.min) / (y.max - y.min)) * h;
  const columns = series[0]?.points ?? [];
  const nearest = (event: { currentTarget: EventTarget & SVGSVGElement; clientX: number }): number => {
    const box = event.currentTarget.getBoundingClientRect();
    const value = x.min + (((event.clientX - box.left) / box.width) * WIDTH - PAD.left) / w * (x.max - x.min);
    let best = 0;
    columns.forEach(([px], i) => {
      if (Math.abs(px - value) < Math.abs(columns[best][0] - value)) best = i;
    });
    return best;
  };
  const at = hover === null ? null : columns[hover];

  return (
    <figure class="chart">
      <div class="head">
        <h3>{title}</h3>
        <button type="button" class="link" onClick={() => setTable(!table)}>{table ? tr('Show chart', 'Lihat grafik') : tr('Show numbers', 'Lihat angka')}</button>
      </div>
      {series.length > 1 && (
        <div class="legend">
          {series.map((s) => <span key={s.name}><i style={{ background: s.color }} />{s.name}</span>)}
        </div>
      )}
      {table ? (
        <div class="tablewrap">
          <table>
            <thead><tr><th>{x.name}</th>{series.map((s) => <th key={s.name}>{s.name}</th>)}</tr></thead>
            <tbody>
              {columns.map(([px], i) => (
                <tr key={px}><td>{x.format(px)}</td>{series.map((s) => <td key={s.name}>{y.format(s.points[i]?.[1] ?? 0)}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div class="plot">
          <svg
            viewBox={`0 0 ${WIDTH} ${height}`}
            role="img"
            aria-label={`${title}. ${summary}`}
            style={{ cursor: onPick ? 'pointer' : 'default' }}
            onPointerMove={(event) => {
              const index = nearest(event);
              setHover(index);
              if (onPick && event.buttons === 1) onPick(columns[index][0]);
            }}
            onPointerLeave={() => setHover(null)}
            onClick={(event) => onPick?.(columns[nearest(event)][0])}
          >
            {y.ticks.map((t) => (
              <g key={t}>
                <line class="grid" x1={PAD.left} x2={WIDTH - PAD.right} y1={sy(t)} y2={sy(t)} />
                <text x={PAD.left - 7} y={sy(t)} text-anchor="end" dominant-baseline="central">{y.format(t)}</text>
              </g>
            ))}
            <line class="baseline" x1={PAD.left} x2={WIDTH - PAD.right} y1={PAD.top + h} y2={PAD.top + h} />
            {x.ticks.map((t) => <text key={t} x={sx(t)} y={height - 6} text-anchor="middle">{x.format(t)}</text>)}
            {reference && (
              <g>
                <line class="reference" x1={sx(reference.x)} x2={sx(reference.x)} y1={PAD.top} y2={PAD.top + h} />
                <text x={sx(reference.x) + 6} y={PAD.top + 8}>{reference.text}</text>
              </g>
            )}
            {series.map((s) => (
              <polyline key={s.name} points={s.points.map(([px, py]) => `${sx(px).toFixed(1)},${sy(py).toFixed(1)}`).join(' ')} fill="none" stroke={s.color} stroke-width="2" stroke-linejoin="round" stroke-linecap="round" />
            ))}
            {marker && (
              <g>
                <circle cx={sx(marker.x)} cy={sy(marker.y)} r="5" fill="#eeeae1" stroke="#0e1214" stroke-width="2" />
                {marker.text && <text class="strong" x={sx(marker.x)} y={sy(marker.y) - 12} text-anchor="middle">{marker.text}</text>}
              </g>
            )}
            {at && <line class="cross" x1={sx(at[0])} x2={sx(at[0])} y1={PAD.top} y2={PAD.top + h} />}
          </svg>
          {at && hover !== null && (
            <div class="tooltip" style={{ left: `${(sx(at[0]) / WIDTH) * 100}%`, transform: at[0] > (x.min + x.max) / 2 ? 'translateX(calc(-100% - 10px))' : 'translateX(10px)' }}>
              <div><b>{x.format(at[0])}</b> <span>{x.name}</span></div>
              {series.map((s) => <div key={s.name}><i style={{ background: s.color }} /><b>{y.format(s.points[hover]?.[1] ?? 0)}</b> <span>{s.name}</span></div>)}
            </div>
          )}
        </div>
      )}
    </figure>
  );
}

export interface BarRow {
  readonly name: string;
  readonly value: number;
  readonly shown: string;
  readonly hit?: boolean;
}

/** Hasil pengukuran sebagai batang mendatar; panjang relatif terhadap yang terbesar. */
export function Bars({ rows, nameWidth }: { rows: readonly BarRow[]; nameWidth?: string }) {
  const top = Math.max(...rows.map((r) => r.value), 1e-12);
  return (
    <div class="bars" style={nameWidth ? { '--name': nameWidth } : undefined}>
      {rows.map((row) => (
        <div class="bar" key={row.name} title={`${row.name}: ${row.shown}`}>
          <span>{row.name}</span>
          <span class="track"><i class={row.hit ? 'hit' : ''} style={{ width: `${(row.value / top) * 100}%` }} /></span>
          <b>{row.shown}</b>
        </div>
      ))}
    </div>
  );
}
