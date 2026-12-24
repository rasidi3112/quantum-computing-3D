import { decimal, percentage } from '../../app/format';
import { tr } from '../../i18n';
import { correction, CURVE_RATES, type CodeDistance } from '../../problems/correction';
import { LineChart } from '../charts';
import { Button, Segments, Slider } from '../controls';
import { Cites, Honest } from './shared';

/** Jarak kode berurutan, jadi warnanya satu rona dari gelap ke terang. */
const RAMP: Record<number, string> = { 3: '#3c75bf', 5: '#66a0ee', 7: '#afd4ff' };

export function CorrectionPanel() {
  const distance = correction.distance.value;
  const errors = correction.errors.value.reduce((a, b) => a + b, 0);
  const fired = correction.fired.value.length;
  const decoded = correction.correction.value;
  const failed = correction.failed.value;
  const curve = correction.curve.value;
  const physical = 2 * distance * distance - 1;
  return (
    <>
      <h1>{tr('Many fragile qubits become one sturdy one', 'Banyak qubit rapuh menjadi satu yang tahan')}</h1>
      <p class="lead">{tr('The balls are data qubits. The tiles check their neighbors without looking at the contents, and light up when something is off.', 'Bola adalah qubit data. Ubin memeriksa tetangganya tanpa melihat isinya, lalu menyala bila ada yang janggal.')}</p>
      <Segments<CodeDistance> label={tr(`Code size: ${physical} physical qubits for 1 logical qubit`, `Ukuran kode: ${physical} qubit fisik untuk 1 qubit logis`)} value={distance} options={([3, 5, 7] as const).map((d) => ({ value: d, text: `${d} × ${d}` }))} onChange={(d) => correction.setDistance(d)} />
      <Slider label={tr('Chance of an error on each qubit', 'Peluang galat tiap qubit')} value={correction.rate.value} min={0.01} max={0.2} step={0.005} shown={percentage(correction.rate.value)} onInput={(v) => { correction.rate.value = v; }} />
      <div class="row">
        <Button kind={fired > 0 && !decoded ? 'plain' : 'primary'} onClick={() => correction.inject()}>{tr('Add random errors', 'Beri galat acak')}</Button>
        <Button kind={fired > 0 && !decoded ? 'primary' : 'plain'} onClick={() => correction.decode()} disabled={decoded !== null}>{tr('Correct them', 'Perbaiki')}</Button>
      </div>
      <div class={`result ${decoded ? (failed ? 'bad' : 'good') : ''}`} aria-live="polite">
        <span class="big">{decoded ? (failed ? tr('Failed', 'Gagal') : tr('Success', 'Berhasil')) : tr(`${fired} ${fired === 1 ? 'check' : 'checks'} lit`, `${fired} pemeriksa menyala`)}</span>
        <p>
          {decoded
            ? failed
              ? tr("The decoder's guess joined the errors into a chain from the top edge to the bottom edge. Every check is dark, but the logical qubit has been flipped.", 'Tebakan dekoder menyambung galat menjadi rantai dari tepi atas ke tepi bawah. Semua pemeriksa padam, tetapi isi qubit logisnya sudah terbalik.')
              : tr('The blue rings are the chosen correction. They do not have to match the errors exactly, as long as the contents stay the same.', 'Cincin biru adalah koreksi yang dipilih. Kalau letaknya tidak persis sama dengan galatnya pun tidak apa-apa, selama isinya tidak berubah.')
            : errors === 0
              ? tr('No errors yet. Click or tap a ball to give it one.', 'Belum ada galat. Klik atau ketuk sebuah bola untuk memberinya galat.')
              : tr(`${errors === 1 ? 'There is 1 real error' : `There are ${errors} real errors`}. The decoder may not see that, only the tiles that light up. Click or tap a ball to add or remove an error.`, `Ada ${errors} galat sebenarnya. Dekoder tidak boleh melihatnya, hanya ubin yang menyala. Klik atau ketuk bola untuk menambah atau mencabut galat.`)}
        </p>
      </div>
      <div class="stack">
        {curve.length === 0 ? (
          <>
            <h3>{tr('Is a bigger code always safer?', 'Apakah kode lebih besar selalu lebih aman?')}</h3>
            <p>{tr('Test it with 216,000 random trials, all computed on your device.', 'Uji dengan 216.000 percobaan acak yang semuanya dihitung di perangkatmu.')}</p>
            <div><Button onClick={() => void correction.runCurve()} disabled={correction.computing.value}>{correction.computing.value ? tr('Computing…', 'Menghitung…') : tr('Run the trials', 'Jalankan percobaannya')}</Button></div>
          </>
        ) : (
          <>
            <LineChart
              title={tr('Chance that the logical qubit fails', 'Peluang qubit logis rusak')}
              summary={tr('Below about ten percent, a bigger code is safer. Above that it is worse.', 'Di bawah sekitar sepuluh persen, kode yang lebih besar lebih aman. Di atasnya justru lebih buruk.')}
              series={curve.map((c) => ({ name: `${c.distance} × ${c.distance}`, color: RAMP[c.distance], points: CURVE_RATES.map((r, i) => [r, c.values[i]] as const) }))}
              x={{ min: 0, max: 0.18, ticks: [0, 0.06, 0.12, 0.18], format: (v) => `${decimal(v * 100, Math.abs(v * 100 - Math.round(v * 100)) < 1e-6 ? 0 : 1)}%`, name: tr('physical error', 'galat fisik') }}
              y={{ min: 0, max: 0.4, ticks: [0, 0.1, 0.2, 0.3, 0.4], format: (v) => `${decimal(v * 100, Math.abs(v * 100 - Math.round(v * 100)) < 1e-6 ? 0 : 1)}%`, name: tr('logical error', 'galat logis') }}
              reference={{ x: 0.103, text: tr('threshold 10.3%', 'ambang 10,3%') }}
            />
            <p>{tr('The lines cross. Left of the threshold, more qubits suppress errors. Right of it, more qubits only add more sources of error.', 'Garisnya bersilangan. Di kiri ambang, menambah qubit menekan galat. Di kanannya, menambah qubit hanya menambah sumber galat.')}</p>
          </>
        )}
      </div>
      <dl class="facts">
        <div><dt>{tr('≈ 1%', '± 1%')}</dt><dd>{tr('threshold on real hardware, because the checks themselves can also be wrong', 'ambang pada perangkat nyata, karena pemeriksaannya sendiri juga bisa salah')}</dd></div>
        <div><dt>{decimal(0.143, 3)}%</dt><dd>{tr("error per cycle of the 7 × 7 code on Google's chip, already below the threshold", 'galat per siklus kode 7 × 7 di chip Google; sudah di bawah ambang')}</dd></div>
      </dl>
      <Honest>
        {tr('Only bit-flip errors are simulated, with perfect checks. Phase errors are handled by the gray tiles in the same way.', 'Yang disimulasikan hanya galat balik-bit, dengan pemeriksaan sempurna. Galat fase ditangani ubin abu-abu dengan cara yang sama.')}
      </Honest>
      <Cites ids={['threshold', 'willow']} />
    </>
  );
}
