import { decimal, thousands } from '../../app/format';
import { basics, type BasicPreset } from '../../problems/basics';
import { basisLabel } from '../../quantum/state';
import { Bars } from '../charts';
import { Button, Segments } from '../controls';
import { Honest, PhaseLegend } from './shared';

const TEXT: Record<BasicPreset, { title: string; lead: string; body: string }> = {
  koin: {
    title: 'Satu qubit, dua amplitudo',
    lead: 'Sebelum diukur, qubit menyimpan amplitudo untuk 0 dan untuk 1. Saat diukur yang keluar hanya satu angka, dengan peluang kuadrat amplitudonya.',
    body: 'Jadi superposisi bukan "0 dan 1 sekaligus" yang bisa dibaca dua-duanya. Ia menentukan peluang, dan amplitudonya bisa saling menguatkan atau menghapus.',
  },
  bell: {
    title: 'Dua qubit, satu keadaan',
    lead: 'Ukur keduanya berkali-kali: hasilnya selalu 00 atau 11, tidak pernah berbeda. Itulah keterikatan.',
    body: 'Tiap sisi melihat angka acak, sehingga keterikatan tidak bisa dipakai mengirim pesan lebih cepat dari cahaya. Kecocokannya baru tampak setelah kedua catatan dibandingkan.',
  },
  ghz: {
    title: 'Tiga qubit terikat sekaligus',
    lead: 'Hasilnya 000 atau 111. Kalau satu qubit saja lepas atau terukur, ikatan seluruhnya ikut runtuh.',
    body: 'Karena serapuh itu, membuat keadaan seperti ini dengan puluhan qubit menjadi ujian baku bagi sebuah komputer kuantum.',
  },
};

export function BasicsPanel() {
  const preset = basics.preset.value;
  const { circuit } = basics.player.program.value;
  const counts = basics.counts.value;
  const total = counts.reduce((a, b) => a + b, 0);
  const chsh = basics.chsh.value;
  const text = TEXT[preset];
  return (
    <>
      <h1>{text.title}</h1>
      <p class="lead">{text.lead}</p>
      <Segments<BasicPreset>
        label="Percobaan"
        value={preset}
        options={[{ value: 'koin', text: '1 qubit' }, { value: 'bell', text: 'Pasangan Bell' }, { value: 'ghz', text: '3 qubit' }]}
        onChange={(v) => basics.choose(v)}
      />
      <div class="stack">
        <div class="row">
          <Button kind="primary" onClick={() => basics.measure(1)}>Ukur sekali</Button>
          <Button onClick={() => basics.measure(500)}>Ukur 500×</Button>
          {total > 0 && <Button kind="quiet" onClick={() => basics.resetCounts()}>Hapus</Button>}
        </div>
        {total > 0 && (
          <>
            <Bars rows={counts.map((c, i) => ({ name: basisLabel(i, circuit.qubits), value: c, shown: `${thousands(c)}×` }))} />
            <p class="sources">{thousands(total)} kali pengukuran</p>
          </>
        )}
      </div>
      <p>{text.body}</p>
      {preset === 'bell' && (
        <div class="stack">
          <h3>Apa bedanya dengan sepasang koin kembar?</h3>
          <p>Koin kembar juga selalu cocok, karena hasilnya sudah ditentukan sejak awal. Uji CHSH membedakannya: penjelasan semacam itu paling tinggi memberi skor 2.</p>
          <div><Button onClick={() => basics.runChsh()}>Jalankan uji CHSH</Button></div>
          {chsh && (
            <div class="result good">
              <span class="big">{decimal(chsh.value, 2)} ± {decimal(chsh.error, 2)}</span>
              <p>Jelas melewati batas 2, dihitung dari 8.000 kali ukur. Jadi hasilnya tidak mungkin sudah tersimpan sejak awal di tiap qubit. Batas menurut teori kuantum adalah 2√2, sekitar 2,83.</p>
            </div>
          )}
        </div>
      )}
      <PhaseLegend>Warna kolom menunjukkan fase: emas tanda plus, biru tanda minus.</PhaseLegend>
      <Honest title="Bola itu peta, bukan benda">
        Bola Bloch memetakan keadaan satu qubit; qubit aslinya rangkaian listrik. Saat qubit terikat penuh, panahnya menyusut jadi titik karena ia tidak lagi punya keadaan sendiri.
      </Honest>
    </>
  );
}
