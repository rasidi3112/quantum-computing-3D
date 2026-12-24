import { decimal, percent, thousands } from '../../app/format';
import { tr } from '../../i18n';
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
  const average = decimal(classicalAverage(size), 1);
  const top = percent(successProbability(size, best));
  const curve = Array.from({ length: limit * 6 + 1 }, (_, i) => [i / 6, successProbability(size, i / 6)] as const);
  return (
    <>
      <h1>{tr(`Find one box among ${size}`, `Cari satu kotak di antara ${size}`)}</h1>
      <p class="lead">
        {tr(`Only one box holds the answer. Opening them one by one takes ${average} tries on average. Grover needs only ${best} questions, with a ${top} chance of success.`, `Hanya satu kotak berisi jawaban. Membukanya satu per satu butuh rata-rata ${average} kali. Grover cukup bertanya ${best} kali, dengan peluang berhasil ${top}.`)}
      </p>
      <Segments
        label={tr('Number of boxes', 'Banyaknya kotak')}
        value={grover.qubits.value}
        options={[3, 4, 5, 6].map((n) => ({ value: n, text: String(2 ** n) }))}
        onChange={(n) => grover.setQubits(n)}
      />
      <p>{tr('Click or tap a column to move the answer. The algorithm is not told where it is; it may only ask an oracle "is it this one?"', 'Klik atau ketuk sebuah kolom untuk memindahkan jawabannya. Algoritmanya tidak diberi tahu letaknya, hanya boleh bertanya "yang ini benar?" kepada orakel.')}</p>
      <Slider label={tr('Iterations', 'Jumlah iterasi')} value={grover.iterations.value} min={0} max={limit} step={1} shown={`${grover.iterations.value}${grover.iterations.value === best ? tr(' (best)', ' (terbaik)') : ''}`} onInput={(k) => grover.setIterations(k)} />
      <LineChart
        title={tr('Chance of finding the answer', 'Peluang menemukan jawaban')}
        summary={tr(`The chance rises to ${top} at iteration ${best}, then falls again.`, `Peluang naik sampai ${top} pada iterasi ke-${best}, lalu turun lagi.`)}
        series={[{ name: tr('chance', 'peluang'), color: GOLD, points: curve }]}
        x={{ min: 0, max: limit, ticks: Array.from({ length: Math.floor(limit / 2) + 1 }, (_, i) => i * 2), format: (v) => decimal(v, Number.isInteger(v) ? 0 : 1), name: tr('iterations', 'iterasi') }}
        y={{ min: 0, max: 1, ticks: [0, 0.5, 1], format: (v) => `${Math.round(v * 100)}%`, name: tr('chance', 'peluang') }}
        marker={{ x: Math.min(done, limit), y: successProbability(size, done), text: percent(successProbability(size, done)) }}
        onPick={(x) => grover.setIterations(Math.round(x))}
      />
      <p>{tr('More iterations are not always better. Past the peak, the amplitude turns away from the answer.', 'Lebih banyak iterasi tidak selalu lebih baik. Lewat dari puncaknya, amplitudo berbalik menjauhi jawaban.')}</p>
      <div class="stack">
        <div><Button kind="primary" onClick={() => grover.measure()}>{tr('Open one box', 'Buka satu kotak')}</Button></div>
        {opened !== null && (
          <div class={`result ${opened === target ? 'good' : 'bad'}`}>
            <span class="big">{tr('Box', 'Kotak')} {opened + 1}</span>
            <p>{opened === target ? tr('Correct. That is the answer.', 'Benar. Jawabannya ketemu.') : tr(`Not this one. The answer is in box ${target + 1}. Measurement is random, so sometimes it has to be repeated.`, `Bukan. Jawabannya di kotak ${target + 1}. Pengukuran bersifat acak, jadi kadang perlu diulang.`)}</p>
          </div>
        )}
      </div>
      <PhaseLegend>{tr('Column height = amplitude. Gold is positive, blue is negative and below the floor.', 'Tinggi kolom = amplitudo. Emas positif, biru negatif di bawah lantai.')}</PhaseLegend>
      <dl class="facts">
        <div><dt>{tr('≈ 785', '± 785')}</dt><dd>{tr(`steps for ${thousands(1_000_000)} boxes, compared with ${thousands(500_000)} one-by-one openings on average`, `langkah untuk ${thousands(1_000_000)} kotak, dibanding rata-rata ${thousands(500_000)} pembukaan satu per satu`)}</dd></div>
      </dl>
      <Honest title={tr('How good is it?', 'Seberapa hebat?')}>
        {tr('The speedup is a square root, not exponential, and it is proven that it can hardly get any faster. In a real problem the oracle is a circuit that can check an answer, not one that already stores it.', 'Percepatannya akar kuadrat, bukan eksponensial, dan sudah terbukti hampir tidak bisa lebih cepat lagi. Orakel di soal nyata adalah rangkaian yang bisa memeriksa jawaban, bukan yang sudah menyimpannya.')}
      </Honest>
      <Cites ids={['grover']} />
    </>
  );
}
