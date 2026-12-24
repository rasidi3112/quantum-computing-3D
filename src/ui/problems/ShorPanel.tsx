import { thousands } from '../../app/format';
import { shor, type Reading } from '../../problems/shor';
import { gcd, powMod } from '../../quantum/algorithms/shor';
import { Button, Segments } from '../controls';
import { Cites, Honest, PhaseLegend } from './shared';

export function ShorPanel() {
  const modulus = shor.modulus.value;
  const base = shor.base.value;
  const { countQubits, workQubits } = shor.setup.value;
  const [latest, ...older] = shor.readings.value;
  return (
    <>
      <h1>Faktorkan {modulus}</h1>
      <p class="lead">Memfaktorkan bilangan ternyata sama dengan mencari kapan sebuah deret berulang. Komputer kuantum menemukan periodenya lewat interferensi.</p>
      <Segments<15 | 21> label="Bilangan" value={modulus} options={[{ value: 15, text: '15' }, { value: 21, text: '21' }]} onChange={(n) => shor.choose(n, n === 15 ? 7 : 2)} />
      <Segments label="Basis, pilih satu" value={base} options={shor.bases.value.slice(0, 7).map((a) => ({ value: a, text: String(a) }))} onChange={(a) => shor.choose(modulus, a)} />
      <div class="stack">
        <h3>Sisa pembagian {base}<sup>x</sup> oleh {modulus}</h3>
        <div class="series" aria-label={`Deret ${shor.series.value.join(', ')}`}>
          {shor.series.value.map((v, i) => <span key={i} class={v === 1 ? 'start' : ''}>{v}</span>)}
        </div>
        <p>Deretnya kembali ke 1 berulang kali. Jarak antar angka 1 itulah periodenya. Untuk bilangan ratusan digit, menghitungnya satu per satu mustahil.</p>
      </div>
      <div class="stack">
        <div><Button kind="primary" onClick={() => shor.measure()}>Ukur register hitung</Button></div>
        {latest && <ReadingCard reading={latest} modulus={modulus} base={base} range={2 ** countQubits} />}
        {older.length > 0 && <p class="sources">Hasil ukur sebelumnya: {older.map((r) => r.measured).join(', ')}</p>}
      </div>
      <PhaseLegend>Tiap kolom satu dari {thousands(2 ** (countQubits + workQubits))} amplitudo. Tinggi = peluang, warna = fase.</PhaseLegend>
      <div class="stack">
        <h3>Seberapa dekat ke sandi sungguhan?</h3>
        <dl class="facts">
          <div><dt>&lt; 1 juta</dt><dd>qubit berderau untuk membobol RSA-2048 dalam waktu kurang dari seminggu, menurut perkiraan 2025</dd></div>
          <div><dt>&lt; 100 ribu</dt><dd>menurut pracetak 2026 dengan kode koreksi jenis baru, belum ditelaah sejawat</dd></div>
        </dl>
        <p>Belum ada mesin sebesar itu. Percepatan Shor dibandingkan dengan metode klasik terbaik yang diketahui, dan belum terbukti bahwa metode klasik yang cepat tidak ada.</p>
      </div>
      <Honest>
        Blok perkalian dijalankan sebagai satu operasi utuh. Di perangkat asli tiap blok dipecah menjadi banyak gerbang dasar, dan itulah bagian termahalnya.
      </Honest>
      <Cites ids={['gidney', 'pinnacle']} />
    </>
  );
}

function ReadingCard({ reading, modulus, base, range }: { reading: Reading; modulus: number; base: number; range: number }) {
  const { measured, verdict } = reading;
  const divisor = gcd(measured, range) || 1;
  const fraction = measured === 0 ? '0' : `${measured / divisor}/${range / divisor}`;
  if (verdict.kind === 'factored') {
    const root = powMod(base, verdict.period / 2, modulus);
    return (
      <div class="result good">
        <span class="big">{modulus} = {verdict.factors[0]} × {verdict.factors[1]}</span>
        <ul class="steps">
          <li><span>Hasil ukur</span><b>{measured} dari {range}</b></li>
          <li><span>Pecahan terdekat</span><b>{measured}/{range}{divisor > 1 ? ` = ${fraction}` : ''}</b></li>
          <li><span>Periode, lewat pecahan berlanjut</span><b>{verdict.period}</b></li>
          <li><span>Sisa {base}<sup>{verdict.period / 2}</sup> dibagi {modulus}</span><b>{root}</b></li>
          <li><span>FPB dari {root} − 1 dan {root} + 1 dengan {modulus}</span><b>{gcd(root - 1, modulus)} dan {gcd(root + 1, modulus)}</b></li>
        </ul>
      </div>
    );
  }
  const message = {
    zero: 'Hasil 0 tidak membawa petunjuk tentang periodenya. Ini wajar terjadi. Ukur lagi.',
    'no-period': 'Pecahannya tidak menghasilkan periode yang cocok. Ukur lagi.',
    'odd-period': `Periodenya ganjil, sehingga tidak bisa dibagi dua. Ganti basis lalu ulangi.`,
    'trivial-root': `Periodenya ketemu, tetapi basis ${base} hanya menghasilkan faktor sepele. Ganti basis lalu ulangi.`,
  }[verdict.kind];
  return (
    <div class="result bad">
      <span class="big">{measured} dari {range}</span>
      <p>{message}</p>
    </div>
  );
}
