import { decimal, percentage } from '../../app/format';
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
  return (
    <>
      <h1>Banyak qubit rapuh menjadi satu yang tahan</h1>
      <p class="lead">Bola adalah qubit data. Ubin memeriksa tetangganya tanpa melihat isinya, lalu menyala bila ada yang janggal.</p>
      <Segments<CodeDistance> label={`Ukuran kode: ${2 * distance * distance - 1} qubit fisik untuk 1 qubit logis`} value={distance} options={([3, 5, 7] as const).map((d) => ({ value: d, text: `${d} × ${d}` }))} onChange={(d) => correction.setDistance(d)} />
      <Slider label="Peluang galat tiap qubit" value={correction.rate.value} min={0.01} max={0.2} step={0.005} shown={percentage(correction.rate.value)} onInput={(v) => { correction.rate.value = v; }} />
      <div class="row">
        <Button kind={fired > 0 && !decoded ? 'plain' : 'primary'} onClick={() => correction.inject()}>Beri galat acak</Button>
        <Button kind={fired > 0 && !decoded ? 'primary' : 'plain'} onClick={() => correction.decode()} disabled={decoded !== null}>Perbaiki</Button>
      </div>
      <div class={`result ${decoded ? (failed ? 'bad' : 'good') : ''}`} aria-live="polite">
        <span class="big">{decoded ? (failed ? 'Gagal' : 'Berhasil') : `${fired} pemeriksa menyala`}</span>
        <p>
          {decoded
            ? failed
              ? 'Tebakan dekoder menyambung galat menjadi rantai dari tepi atas ke tepi bawah. Semua pemeriksa padam, tetapi isi qubit logisnya sudah terbalik.'
              : 'Cincin biru adalah koreksi yang dipilih. Kalau letaknya tidak persis sama dengan galatnya pun tidak apa-apa, selama isinya tidak berubah.'
            : errors === 0
              ? 'Belum ada galat. Klik atau ketuk sebuah bola untuk memberinya galat.'
              : `Ada ${errors} galat sebenarnya. Dekoder tidak boleh melihatnya, hanya ubin yang menyala. Klik atau ketuk bola untuk menambah atau mencabut galat.`}
        </p>
      </div>
      <div class="stack">
        {curve.length === 0 ? (
          <>
            <h3>Apakah kode lebih besar selalu lebih aman?</h3>
            <p>Uji dengan 216.000 percobaan acak yang semuanya dihitung di perangkatmu.</p>
            <div><Button onClick={() => void correction.runCurve()} disabled={correction.computing.value}>{correction.computing.value ? 'Menghitung…' : 'Jalankan percobaannya'}</Button></div>
          </>
        ) : (
          <>
            <LineChart
              title="Peluang qubit logis rusak"
              summary="Di bawah sekitar sepuluh persen, kode yang lebih besar lebih aman. Di atasnya justru lebih buruk."
              series={curve.map((c) => ({ name: `${c.distance} × ${c.distance}`, color: RAMP[c.distance], points: CURVE_RATES.map((r, i) => [r, c.values[i]] as const) }))}
              x={{ min: 0, max: 0.18, ticks: [0, 0.06, 0.12, 0.18], format: (v) => `${decimal(v * 100, Math.abs(v * 100 - Math.round(v * 100)) < 1e-6 ? 0 : 1)}%`, name: 'galat fisik' }}
              y={{ min: 0, max: 0.4, ticks: [0, 0.1, 0.2, 0.3, 0.4], format: (v) => `${decimal(v * 100, Math.abs(v * 100 - Math.round(v * 100)) < 1e-6 ? 0 : 1)}%`, name: 'galat logis' }}
              reference={{ x: 0.103, text: 'ambang 10,3%' }}
            />
            <p>Garisnya bersilangan. Di kiri ambang, menambah qubit menekan galat. Di kanannya, menambah qubit hanya menambah sumber galat.</p>
          </>
        )}
      </div>
      <dl class="facts">
        <div><dt>± 1%</dt><dd>ambang pada perangkat nyata, karena pemeriksaannya sendiri juga bisa salah</dd></div>
        <div><dt>0,143%</dt><dd>galat per siklus kode 7 × 7 di chip Google; sudah di bawah ambang</dd></div>
      </dl>
      <Honest>
        Yang disimulasikan hanya galat balik-bit, dengan pemeriksaan sempurna. Galat fase ditangani ubin abu-abu dengan cara yang sama.
      </Honest>
      <Cites ids={['threshold', 'willow']} />
    </>
  );
}
