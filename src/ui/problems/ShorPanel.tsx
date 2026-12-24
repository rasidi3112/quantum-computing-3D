import { thousands } from '../../app/format';
import { tr } from '../../i18n';
import { shor, type Reading } from '../../problems/shor';
import { gcd, powMod } from '../../quantum/algorithms/shor';
import { Button, Segments } from '../controls';
import { Cites, Honest, PhaseLegend } from './shared';

export function ShorPanel() {
  const modulus = shor.modulus.value;
  const base = shor.base.value;
  const { countQubits, workQubits } = shor.setup.value;
  const [latest, ...older] = shor.readings.value;
  const amplitudes = thousands(2 ** (countQubits + workQubits));
  return (
    <>
      <h1>{tr('Factor', 'Faktorkan')} {modulus}</h1>
      <p class="lead">{tr('Factoring a number comes down to finding when a sequence repeats. A quantum computer finds that period through interference.', 'Memfaktorkan bilangan bisa diubah menjadi mencari kapan sebuah deret berulang. Komputer kuantum menemukan periodenya lewat interferensi.')}</p>
      <Segments<15 | 21> label={tr('Number', 'Bilangan')} value={modulus} options={[{ value: 15, text: '15' }, { value: 21, text: '21' }]} onChange={(n) => shor.choose(n, n === 15 ? 7 : 2)} />
      <Segments label={tr('Base, pick one', 'Basis, pilih satu')} value={base} options={shor.bases.value.slice(0, 7).map((a) => ({ value: a, text: String(a) }))} onChange={(a) => shor.choose(modulus, a)} />
      <div class="stack">
        <h3>{tr('Remainder of', 'Sisa pembagian')} {base}<sup>x</sup> {tr('divided by', 'oleh')} {modulus}</h3>
        <div class="series" aria-label={`${tr('Sequence', 'Deret')} ${shor.series.value.join(', ')}`}>
          {shor.series.value.map((v, i) => <span key={i} class={v === 1 ? 'start' : ''}>{v}</span>)}
        </div>
        <p>{tr('The sequence keeps returning to 1. The distance between those 1s is the period. For numbers hundreds of digits long, computing it one by one is out of the question.', 'Deretnya kembali ke 1 berulang kali. Jarak antar angka 1 itulah periodenya. Untuk bilangan ratusan digit, menghitungnya satu per satu mustahil.')}</p>
      </div>
      <div class="stack">
        <div><Button kind="primary" onClick={() => shor.measure()}>{tr('Measure the counting register', 'Ukur register hitung')}</Button></div>
        {latest && <ReadingCard reading={latest} modulus={modulus} base={base} range={2 ** countQubits} />}
        {older.length > 0 && <p class="sources">{tr('Earlier results', 'Hasil ukur sebelumnya')}: {older.map((r) => r.measured).join(', ')}</p>}
      </div>
      <PhaseLegend>{tr(`Each column is one of ${amplitudes} amplitudes. Height = probability, color = phase.`, `Tiap kolom satu dari ${amplitudes} amplitudo. Tinggi = peluang, warna = fase.`)}</PhaseLegend>
      <div class="stack">
        <h3>{tr('How close is this to real encryption?', 'Seberapa dekat ke sandi sungguhan?')}</h3>
        <dl class="facts">
          <div><dt>&lt; {tr('1 million', '1 juta')}</dt><dd>{tr('noisy qubits to break RSA-2048 in less than a week, according to a 2025 estimate', 'qubit berderau untuk membobol RSA-2048 dalam waktu kurang dari seminggu, menurut perkiraan 2025')}</dd></div>
          <div><dt>&lt; {tr('100,000', '100 ribu')}</dt><dd>{tr('according to a 2026 preprint that uses a newer kind of error-correcting code, not yet peer reviewed', 'menurut pracetak 2026 dengan kode koreksi jenis baru, belum ditelaah sejawat')}</dd></div>
        </dl>
        <p>{tr("No machine of that size exists yet. Shor's speedup is relative to the best known classical method, and it has not been proven that a fast classical method does not exist.", 'Belum ada mesin sebesar itu. Percepatan Shor dibandingkan dengan metode klasik terbaik yang diketahui, dan belum terbukti bahwa metode klasik yang cepat tidak ada.')}</p>
      </div>
      <Honest>
        {tr('Each multiplication block runs as one whole operation. On real hardware every block is broken into many basic gates, and that is the most expensive part.', 'Blok perkalian dijalankan sebagai satu operasi utuh. Di perangkat asli tiap blok dipecah menjadi banyak gerbang dasar, dan itulah bagian termahalnya.')}
      </Honest>
      <Cites ids={['gidney', 'pinnacle']} />
    </>
  );
}

function ReadingCard({ reading, modulus, base, range }: { reading: Reading; modulus: number; base: number; range: number }) {
  const { measured, verdict } = reading;
  const outcome = tr(`${measured} of ${range}`, `${measured} dari ${range}`);
  const divisor = gcd(measured, range) || 1;
  const fraction = measured === 0 ? '0' : `${measured / divisor}/${range / divisor}`;
  if (verdict.kind === 'factored') {
    const root = powMod(base, verdict.period / 2, modulus);
    return (
      <div class="result good">
        <span class="big">{modulus} = {verdict.factors[0]} × {verdict.factors[1]}</span>
        <ul class="steps">
          <li><span>{tr('Measured', 'Hasil ukur')}</span><b>{outcome}</b></li>
          <li><span>{tr('As a fraction', 'Sebagai pecahan')}</span><b>{measured}/{range}{divisor > 1 ? ` = ${fraction}` : ''}</b></li>
          <li><span>{tr('Period, from continued fractions', 'Periode, lewat pecahan berlanjut')}</span><b>{verdict.period}</b></li>
          <li><span>{tr('Remainder of', 'Sisa')} {base}<sup>{verdict.period / 2}</sup> {tr('divided by', 'dibagi')} {modulus}</span><b>{root}</b></li>
          <li><span>{tr(`GCD of ${root} − 1 and ${root} + 1 with ${modulus}`, `FPB dari ${root} − 1 dan ${root} + 1 dengan ${modulus}`)}</span><b>{gcd(root - 1, modulus)} {tr('and', 'dan')} {gcd(root + 1, modulus)}</b></li>
        </ul>
      </div>
    );
  }
  const message = {
    zero: tr('A result of 0 carries no hint about the period. This is normal. Measure again.', 'Hasil 0 tidak membawa petunjuk tentang periodenya. Ini wajar terjadi. Ukur lagi.'),
    'no-period': tr('This fraction does not give a matching period. Measure again.', 'Pecahannya tidak menghasilkan periode yang cocok. Ukur lagi.'),
    'odd-period': tr('The period is odd, so it cannot be halved. Change the base and try again.', 'Periodenya ganjil, sehingga tidak bisa dibagi dua. Ganti basis lalu ulangi.'),
    'trivial-root': tr(`The period was found, but base ${base} only gives trivial factors. Change the base and try again.`, `Periodenya ketemu, tetapi basis ${base} hanya menghasilkan faktor sepele. Ganti basis lalu ulangi.`),
  }[verdict.kind];
  return (
    <div class="result bad">
      <span class="big">{outcome}</span>
      <p>{message}</p>
    </div>
  );
}
