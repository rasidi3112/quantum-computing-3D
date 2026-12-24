import { decimal, percent, thousands } from '../../app/format';
import { grover } from '../../problems/grover';
import { classicalAverage, successProbability } from '../../quantum/algorithms/grover';
import { LineChart } from '../charts';
import { Button, Segments, Slider } from '../controls';
import { Cites, GOLD, Honest, PhaseLegend } from './shared';

export function GroverPanel() {
  const size = grover.size.value;
  const best = grover.best.value;
  const done = grover.done.value;
  const limit = Math.min(14, best * 2 + 2);
  const opened = grover.opened.value;
  const target = grover.target.value;
  const curve = Array.from({ length: limit * 6 + 1 }, (_, i) => [i / 6, successProbability(size, i / 6)] as const);
  return (
    <>
      <h1>Cari satu kotak di antara {size}</h1>
      <p class="lead">
        Hanya satu kotak berisi jawaban. Membukanya satu per satu butuh rata-rata {decimal(classicalAverage(size), 1)} kali. Grover cukup bertanya {best} kali, dengan peluang berhasil {percent(successProbability(size, best))}.
      </p>
      <Segments
        label="Banyaknya kotak"
        value={grover.qubits.value}
        options={[3, 4, 5, 6].map((n) => ({ value: n, text: String(2 ** n) }))}
        onChange={(n) => grover.setQubits(n)}
      />
      <p>Klik atau ketuk sebuah kolom untuk memindahkan jawabannya. Algoritmanya tidak diberi tahu letaknya, hanya boleh bertanya "yang ini benar?" kepada orakel.</p>
      <Slider label="Jumlah iterasi" value={grover.iterations.value} min={0} max={limit} step={1} shown={`${grover.iterations.value}${grover.iterations.value === best ? ' (terbaik)' : ''}`} onInput={(k) => grover.setIterations(k)} />
      <LineChart
        title="Peluang menemukan jawaban"
        summary={`Peluang naik sampai ${percent(successProbability(size, best))} pada iterasi ke-${best}, lalu turun lagi.`}
        series={[{ name: 'peluang', color: GOLD, points: curve }]}
        x={{ min: 0, max: limit, ticks: Array.from({ length: Math.floor(limit / 2) + 1 }, (_, i) => i * 2), format: (v) => decimal(v, Number.isInteger(v) ? 0 : 1), name: 'iterasi' }}
        y={{ min: 0, max: 1, ticks: [0, 0.5, 1], format: (v) => `${Math.round(v * 100)}%`, name: 'peluang' }}
        marker={{ x: Math.min(done, limit), y: successProbability(size, done), text: percent(successProbability(size, done)) }}
        onPick={(x) => grover.setIterations(Math.round(x))}
      />
      <p>Lebih banyak iterasi tidak selalu lebih baik. Lewat dari puncaknya, amplitudo berbalik menjauhi jawaban.</p>
      <div class="stack">
        <div><Button kind="primary" onClick={() => grover.measure()}>Buka satu kotak</Button></div>
        {opened !== null && (
          <div class={`result ${opened === target ? 'good' : 'bad'}`}>
            <span class="big">Kotak {opened + 1}</span>
            <p>{opened === target ? 'Benar. Jawabannya ketemu.' : `Bukan. Jawabannya di kotak ${target + 1}. Pengukuran bersifat acak, jadi kadang perlu diulang.`}</p>
          </div>
        )}
      </div>
      <PhaseLegend>Tinggi kolom = amplitudo. Emas positif, biru negatif di bawah lantai.</PhaseLegend>
      <dl class="facts">
        <div><dt>± 785</dt><dd>langkah untuk {thousands(1_000_000)} kotak, dibanding rata-rata {thousands(500_000)} pembukaan satu per satu</dd></div>
      </dl>
      <Honest title="Seberapa hebat?">
        Percepatannya akar kuadrat, bukan eksponensial, dan sudah terbukti hampir tidak bisa lebih cepat lagi. Orakel di soal nyata adalah rangkaian yang bisa memeriksa jawaban, bukan yang sudah menyimpannya.
      </Honest>
      <Cites ids={['grover']} />
    </>
  );
}
