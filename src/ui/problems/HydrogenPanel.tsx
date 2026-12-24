import { decimal } from '../../app/format';
import { hydrogen } from '../../problems/hydrogen';
import { LineChart } from '../charts';
import { Button, Slider } from '../controls';
import { BLUE, Cites, GOLD, Honest } from './shared';

/** Ketelitian yang diperlukan agar laju reaksi bisa diramalkan, hartree. */
const CHEMICAL_ACCURACY = 1.6e-3;

export function HydrogenPanel() {
  const bond = hydrogen.bond.value;
  const model = hydrogen.model.value;
  const energy = hydrogen.energy.value;
  const gap = energy - model.exact;
  const good = gap < CHEMICAL_ACCURACY;
  const searching = hydrogen.searching.value;
  return (
    <>
      <h1>Hitung energi molekul hidrogen</h1>
      <p class="lead">Ini pekerjaan paling alami untuk komputer kuantum: meniru alam yang memang kuantum. Awan di tengah adalah dua elektron yang mengikat dua proton.</p>
      <Slider label="Jarak kedua atom" value={bond} min={0.4} max={3} step={0.005} shown={`${decimal(bond, 3)} Å`} onInput={(v) => hydrogen.setBond(v)} />
      <Slider label="Kenop sirkuit (θ)" value={hydrogen.theta.value} min={-0.9} max={1.3} step={0.001} shown={decimal(hydrogen.theta.value, 3)} onInput={(v) => hydrogen.setTheta(v)} />
      <div><Button kind="primary" onClick={() => hydrogen.search()} disabled={searching}>{searching ? `Mencari, langkah ${hydrogen.steps.value}` : 'Cari energi terendah'}</Button></div>
      <div class={`result ${good ? 'good' : ''}`}>
        <span class="big">{decimal(energy, 4)} hartree</span>
        <p>
          {good
            ? 'Selisihnya dari jawaban eksak sudah di dalam ketelitian kimia.'
            : <>Masih <strong class="num">{decimal(gap * 1000, 1)}</strong> milihartree di atas jawaban eksak. Putar kenopnya, atau biarkan optimasi yang mencari.</>}
        </p>
      </div>
      <LineChart
        title="Energi saat ikatan ditarik"
        summary={`Energi terendah berada di sekitar 0,735 angstrom. Energi eksak pada jarak ini ${decimal(model.exact, 4)} hartree.`}
        series={[
          { name: 'eksak', color: GOLD, points: hydrogen.curve.map((p) => [p.bond, p.exact] as const) },
          { name: 'tanpa keterikatan', color: BLUE, points: hydrogen.curve.map((p) => [p.bond, p.hartreeFock] as const) },
        ]}
        x={{ min: 0.3, max: 3.2, ticks: [0.5, 1, 1.5, 2, 2.5, 3], format: (v) => decimal(v, v % 1 === 0 ? 0 : Math.abs(v * 2 - Math.round(v * 2)) < 1e-9 ? 1 : 2), name: 'Å' }}
        y={{ min: -1.2, max: -0.4, ticks: [-1.2, -1, -0.8, -0.6, -0.4], format: (v) => decimal(v, Math.abs(v * 10 - Math.round(v * 10)) < 1e-9 ? 1 : 3), name: 'hartree' }}
        marker={{ x: Math.min(3.2, bond), y: energy }}
        onPick={(v) => hydrogen.setBond(Math.min(3, Math.max(0.4, v)))}
      />
      <p>Garis biru adalah metode Hartree-Fock, yang menganggap elektron tidak saling terikat. Makin jauh atomnya ditarik, makin meleset ia. Di wilayah inilah komputer kuantum diharapkan berguna.</p>
      <dl class="facts">
        <div><dt>4 qubit</dt><dd>satu untuk tiap orbital dan arah spin, dengan 17 gerbang</dd></div>
        <div><dt>{hydrogen.terms.value.length} suku</dt><dd>besaran yang harus diukur lalu dijumlahkan untuk mendapat energinya</dd></div>
      </dl>
      <Honest>
        Dihitung dari nol dengan himpunan orbital terkecil (STO-3G), sehingga energi terendahnya −1,137. Nilai sebenarnya sekitar −1,174 hartree. Molekul sekecil ini masih mudah bagi laptop; manfaatnya baru terasa untuk molekul yang jauh lebih besar. Ukuran inti dibuat ribuan kali lebih besar supaya terlihat.
      </Honest>
      <Cites ids={['omalley']} />
    </>
  );
}
