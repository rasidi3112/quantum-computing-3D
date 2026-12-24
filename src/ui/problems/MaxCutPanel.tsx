import { decimal, percentage } from '../../app/format';
import { GRAPHS, maxcut } from '../../problems/maxcut';
import { Bars } from '../charts';
import { Button, Segments } from '../controls';
import { Cites, Honest } from './shared';

export function MaxCutPanel() {
  const { graph, layout } = GRAPHS[maxcut.preset.value];
  const optimum = maxcut.optimum.value;
  const results = maxcut.results.value;
  const sampled = maxcut.sampled.value;
  const climbing = maxcut.climbing.value;
  return (
    <>
      <h1>Bagi jaringan jadi dua kubu</h1>
      <p class="lead">Tujuannya memotong garis sebanyak mungkin. Sirkuitnya punya dua kenop sudut, dan setiap titik di lanskap ini satu pengaturan yang benar-benar disimulasikan.</p>
      <Segments label="Jaringan" value={maxcut.preset.value} options={GRAPHS.map((g, i) => ({ value: i, text: g.name }))} onChange={(i) => maxcut.choose(i)} />
      <Network layout={layout} edges={graph.edges} assignment={sampled?.assignment ?? null} />
      <div class="row">
        <Button kind={maxcut.progress.value >= 1 ? 'plain' : 'primary'} onClick={() => maxcut.climb()} disabled={climbing}>{maxcut.progress.value >= 1 ? 'Daki dari titik lain' : 'Daki ke puncak'}</Button>
        <Button kind={maxcut.progress.value >= 1 ? 'primary' : 'plain'} onClick={() => maxcut.measure()} disabled={climbing}>Ukur 200×</Button>
      </div>
      {sampled && (
        <div class={`result ${sampled.cut === optimum ? 'good' : ''}`}>
          <span class="big">{sampled.cut} dari {graph.edges.length} garis terpotong</span>
          <p>{sampled.cut === optimum ? `Ini memang yang terbanyak. Pembagian terbaik muncul pada ${percentage(sampled.share, 0)} pengukuran.` : `Yang terbaik ${optimum}. Coba lapis lebih banyak atau ukur lagi.`}</p>
        </div>
      )}
      <Segments label="Lapis sirkuit saat mengukur" value={maxcut.layers.value} options={[1, 2, 3].map((n) => ({ value: n, text: String(n) }))} onChange={(n) => { maxcut.layers.value = n; }} />
      <div class="stack">
        <h3>Rata-rata dibanding pembagian terbaik</h3>
        {results.length > 0
          ? <Bars nameWidth="52px" rows={results.map((r, i) => ({ name: `${i + 1} lapis`, value: r.value / optimum, shown: percentage(r.value / optimum, 1), hit: i + 1 === maxcut.layers.value }))} />
          : <p class="sources">Sedang menghitung sudut terbaik untuk 1 sampai 3 lapis.</p>}
        <p>Menambah lapis mendekatkan rata-ratanya ke pembagian terbaik, dengan sirkuit yang makin panjang dan makin rentan derau.</p>
      </div>
      <Honest title="Belum terbukti unggul">
        Belum ada bukti bahwa cara ini mengalahkan komputer biasa untuk soal seperti ini. Jaringan {graph.nodes} simpul bahkan bisa dicoba semuanya: hanya {2 ** graph.nodes} kemungkinan. Rata-rata {decimal(maxcut.current.value, 2)} garis pada posisimu sekarang.
      </Honest>
      <Cites ids={['farhi']} />
    </>
  );
}

function Network({ layout, edges, assignment }: { layout: readonly (readonly [number, number])[]; edges: readonly (readonly [number, number])[]; assignment: number | null }) {
  const [w, h] = [330, 168];
  const at = (i: number): [number, number] => [w / 2 + (layout[i][0] - 0.5) * 230, 16 + layout[i][1] * (h - 32)];
  const side = (i: number): number => (assignment === null ? -1 : (assignment >> i) & 1);
  return (
    <div>
    <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={assignment === null ? 'Jaringan sebelum dibagi' : 'Jaringan setelah dibagi dua kubu'} style={{ width: '100%', display: 'block' }}>
      {edges.map(([a, b]) => {
        const [x1, y1] = at(a);
        const [x2, y2] = at(b);
        const cut = assignment !== null && side(a) !== side(b);
        return <line key={`${a}-${b}`} x1={x1} y1={y1} x2={x2} y2={y2} stroke={cut ? '#eeeae1' : '#4a5359'} stroke-width={cut ? 2.2 : 1.6} stroke-dasharray={cut ? '5 5' : undefined} />;
      })}
      {layout.map((_, i) => {
        const [x, y] = at(i);
        const s = side(i);
        return (
          <g key={i}>
            <circle cx={x} cy={y} r="11" fill={s === 0 ? '#cb8d22' : s === 1 ? '#4c8fe6' : '#2c3439'} stroke="#0e1214" stroke-width="2" />
            <text x={x} y={y + 0.5} text-anchor="middle" dominant-baseline="central" fill={s === -1 ? '#eeeae1' : '#0b0d0e'} style={{ fontSize: 12, fontWeight: 650 }}>{i + 1}</text>
          </g>
        );
      })}
    </svg>
    </div>
  );
}
