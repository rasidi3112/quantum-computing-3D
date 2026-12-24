import { decimal, thousands } from '../../app/format';
import { text, tr, type Text } from '../../i18n';
import { basics, type BasicPreset } from '../../problems/basics';
import { basisLabel } from '../../quantum/state';
import { Bars } from '../charts';
import { Button, Segments } from '../controls';
import { Honest, PhaseLegend } from './shared';

const TEXT: Record<BasicPreset, { title: Text; lead: Text; body: Text }> = {
  koin: {
    title: text('One qubit, two amplitudes', 'Satu qubit, dua amplitudo'),
    lead: text('Before it is measured, a qubit holds an amplitude for 0 and one for 1. A measurement returns only one number, with a probability equal to the squared size of its amplitude.', 'Sebelum diukur, qubit menyimpan amplitudo untuk 0 dan untuk 1. Saat diukur yang keluar hanya satu angka, dengan peluang sebesar kuadrat besar amplitudonya.'),
    body: text('So superposition is not "0 and 1 at once" that you can read out together. It sets the probabilities, and its amplitudes can reinforce or cancel each other.', 'Jadi superposisi bukan "0 dan 1 sekaligus" yang bisa dibaca dua-duanya. Ia menentukan peluang, dan amplitudonya bisa saling menguatkan atau menghapus.'),
  },
  bell: {
    title: text('Two qubits, one state', 'Dua qubit, satu keadaan'),
    lead: text('Measure both again and again: the result is always 00 or 11, never different. That is entanglement.', 'Ukur keduanya berkali-kali: hasilnya selalu 00 atau 11, tidak pernah berbeda. Itulah keterikatan.'),
    body: text('Each side sees random numbers, so entanglement cannot send messages faster than light. The match only shows once the two records are compared.', 'Tiap sisi melihat angka acak, sehingga keterikatan tidak bisa dipakai mengirim pesan lebih cepat dari cahaya. Kecocokannya baru tampak setelah kedua catatan dibandingkan.'),
  },
  ghz: {
    title: text('Three qubits entangled at once', 'Tiga qubit terikat sekaligus'),
    lead: text('The result is 000 or 111. If even one qubit is lost or measured, the entanglement of all three collapses.', 'Hasilnya 000 atau 111. Kalau satu qubit saja lepas atau terukur, ikatan seluruhnya ikut runtuh.'),
    body: text('Because it is this fragile, making such a state with dozens of qubits is a standard test for a quantum computer.', 'Karena serapuh itu, membuat keadaan seperti ini dengan puluhan qubit menjadi ujian baku bagi sebuah komputer kuantum.'),
  },
};

export function BasicsPanel() {
  const preset = basics.preset.value;
  const { circuit } = basics.player.program.value;
  const counts = basics.counts.value;
  const total = counts.reduce((a, b) => a + b, 0);
  const chsh = basics.chsh.value;
  const { title, lead, body } = TEXT[preset];
  return (
    <>
      <h1>{title()}</h1>
      <p class="lead">{lead()}</p>
      <Segments<BasicPreset>
        label={tr('Experiment', 'Percobaan')}
        value={preset}
        options={[{ value: 'koin', text: '1 qubit' }, { value: 'bell', text: tr('Bell pair', 'Pasangan Bell') }, { value: 'ghz', text: tr('3 qubits', '3 qubit') }]}
        onChange={(v) => basics.choose(v)}
      />
      <div class="stack">
        <div class="row">
          <Button kind="primary" onClick={() => basics.measure(1)}>{tr('Measure once', 'Ukur sekali')}</Button>
          <Button onClick={() => basics.measure(500)}>{tr('Measure 500×', 'Ukur 500×')}</Button>
          {total > 0 && <Button kind="quiet" onClick={() => basics.resetCounts()}>{tr('Clear', 'Hapus')}</Button>}
        </div>
        {total > 0 && (
          <>
            <Bars rows={counts.map((c, i) => ({ name: basisLabel(i, circuit.qubits), value: c, shown: `${thousands(c)}×` }))} />
            <p class="sources">{tr(`${thousands(total)} ${total === 1 ? 'measurement' : 'measurements'}`, `${thousands(total)} kali pengukuran`)}</p>
          </>
        )}
      </div>
      <p>{body()}</p>
      {preset === 'bell' && (
        <div class="stack">
          <h3>{tr('How is this different from a pair of twin coins?', 'Apa bedanya dengan sepasang koin kembar?')}</h3>
          <p>{tr('Twin coins always match too, because their result was fixed from the start. The CHSH test tells the two apart: explanations of that kind can score 2 at most.', 'Koin kembar juga selalu cocok, karena hasilnya sudah ditentukan sejak awal. Uji CHSH membedakannya: penjelasan semacam itu paling tinggi memberi skor 2.')}</p>
          <div><Button onClick={() => basics.runChsh()}>{tr('Run the CHSH test', 'Jalankan uji CHSH')}</Button></div>
          {chsh && (
            <div class="result good">
              <span class="big">{decimal(chsh.value, 2)} ± {decimal(chsh.error, 2)}</span>
              <p>{tr('Clearly above the limit of 2, from 8,000 measurements. So the results cannot have been stored in each qubit from the start. The limit in quantum theory is 2√2, about 2.83.', 'Jelas melewati batas 2, dihitung dari 8.000 kali ukur. Jadi hasilnya tidak mungkin sudah tersimpan sejak awal di tiap qubit. Batas menurut teori kuantum adalah 2√2, sekitar 2,83.')}</p>
            </div>
          )}
        </div>
      )}
      <PhaseLegend>{tr('Column color shows the phase: gold is plus, blue is minus.', 'Warna kolom menunjukkan fase: emas tanda plus, biru tanda minus.')}</PhaseLegend>
      <Honest title={tr('The sphere is a map, not an object', 'Bola itu peta, bukan benda')}>
        {tr('The Bloch sphere maps the state of one qubit; the real qubit is an electrical circuit. When a qubit is fully entangled, its arrow shrinks to a point because it no longer has a state of its own.', 'Bola Bloch memetakan keadaan satu qubit; qubit aslinya rangkaian listrik. Saat qubit terikat penuh, panahnya menyusut jadi titik karena ia tidak lagi punya keadaan sendiri.')}
      </Honest>
    </>
  );
}
