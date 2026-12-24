import { useEffect, useRef } from 'preact/hooks';
import { SOURCES } from '../app/sources';
import { factsOpen } from '../app/store';
import { text, tr, type Text } from '../i18n';
import { Button } from './controls';
import { CloseIcon } from './icons';

interface Claim {
  readonly topic: Text;
  readonly answer: Text;
}

const MYTHS: readonly Claim[] = [
  {
    topic: text('"It tries every answer at once"', '"Mencoba semua jawaban sekaligus"'),
    answer: text('A superposition does hold many possibilities, but a measurement gives only one random result. The algorithms are useful because interference raises the probability of the right answer.', 'Superposisi memang memuat banyak kemungkinan, tetapi pengukuran hanya memberi satu hasil acak. Algoritmanya berguna karena interferensi memperbesar peluang jawaban yang benar.'),
  },
  {
    topic: text('"It is faster at everything"', '"Lebih cepat untuk segala hal"'),
    answer: text('Only for certain problems with a pattern it can exploit. For everyday work an ordinary computer is still better.', 'Hanya untuk soal tertentu yang punya pola yang bisa dimanfaatkan. Untuk pekerjaan sehari-hari komputer biasa tetap lebih baik.'),
  },
  {
    topic: text('"Entanglement sends messages instantly"', '"Keterikatan mengirim pesan secepat kilat"'),
    answer: text('It does not. Each side only sees random numbers. The pattern shows once the two records are compared over an ordinary channel.', 'Tidak. Tiap sisi hanya melihat angka acak. Polanya baru terlihat setelah kedua catatan dibandingkan lewat saluran biasa.'),
  },
  {
    topic: text('"A qubit is a spinning ball"', '"Qubit itu bola yang berputar"'),
    answer: text('The Bloch sphere is a map of its state. The qubits in this machine are electrical circuits; in other machines they can be ions, atoms or photons.', 'Bola Bloch adalah peta keadaannya. Qubit di mesin ini rangkaian listrik; di mesin lain bisa ion, atom, atau foton.'),
  },
  {
    topic: text('"All encryption breaks tomorrow"', '"Besok semua sandi jebol"'),
    answer: text('RSA and elliptic curves are indeed vulnerable to a future machine, and their replacements have been standardized since 2024. Ciphers like AES-256 hold up far better: Grover only cuts their strength to that of half the number of bits.', 'RSA dan kurva eliptik memang rentan pada mesin masa depan, dan penggantinya sudah distandarkan sejak 2024. Sandi seperti AES-256 jauh lebih tahan: Grover hanya memangkas kekuatannya setara separuh jumlah bit.'),
  },
];

const STATUS: readonly Claim[] = [
  {
    topic: text('Factoring numbers', 'Memfaktorkan bilangan'),
    answer: text('Far faster than the best known classical methods, on paper. An error-corrected machine of the required size does not exist yet.', 'Jauh lebih cepat daripada metode klasik terbaik yang diketahui, di atas kertas. Mesin tahan galat sebesar yang diperlukan belum ada.'),
  },
  {
    topic: text('Searching unsorted data', 'Mencari dalam data tak berurut'),
    answer: text('Proven to be faster, by a square root. It cannot do better than that.', 'Terbukti lebih cepat, sebatas akar kuadrat. Tidak bisa lebih dari itu.'),
  },
  {
    topic: text('Chemistry and materials', 'Kimia dan bahan'),
    answer: text('The most promising. Small molecules have been computed on real devices; the truly hard ones have not.', 'Paling menjanjikan. Molekul kecil sudah dihitung di perangkat nyata; molekul yang benar-benar sulit belum.'),
  },
  {
    topic: text('Optimization', 'Optimasi'),
    answer: text('No proof of an advantage over ordinary computers yet.', 'Belum ada bukti unggul atas komputer biasa.'),
  },
  {
    topic: text('Error correction', 'Koreksi galat'),
    answer: text('Already works on a small scale: adding qubits has been shown to lower the error.', 'Sudah bekerja dalam skala kecil: menambah qubit terbukti menurunkan galat.'),
  },
  {
    topic: text('Quantum advantage', 'Keunggulan kuantum'),
    answer: text('Several teams claim it on problems designed for the purpose, for example IBM and the University of Chicago in July 2026 with 70 logical qubits. Practical benefit beyond such problems is still debated.', 'Beberapa tim mengklaimnya pada soal yang sengaja dirancang, misalnya IBM dan University of Chicago pada Juli 2026 dengan 70 qubit logis. Manfaat praktis di luar soal semacam itu masih diperdebatkan.'),
  },
];

function Claims({ items }: { items: readonly Claim[] }) {
  return <ul class="claims">{items.map(({ topic, answer }, i) => <li key={i}><strong>{topic()}</strong><span>{answer()}</span></li>)}</ul>;
}

export function FactsDialog() {
  const dialog = useRef<HTMLDialogElement>(null);
  const open = factsOpen.value;
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
  }, [open]);
  return (
    <dialog
      ref={dialog}
      aria-labelledby="judul-fakta"
      onClose={() => { factsOpen.value = false; }}
      onClick={(event) => { if (event.target === dialog.current) factsOpen.value = false; }}
    >
      <div class="inner">
        <header>
          <h2 id="judul-fakta">{tr('What works, what does not yet, and what people get wrong', 'Yang bisa, yang belum, dan yang salah kaprah')}</h2>
          <Button kind="icon" label={tr('Close', 'Tutup')} onClick={() => { factsOpen.value = false; }}><CloseIcon /></Button>
        </header>
        <section>
          <h3>{tr('Common misconceptions', 'Salah kaprah yang sering beredar')}</h3>
          <Claims items={MYTHS} />
        </section>
        <section>
          <h3>{tr('Where things stand in December 2026', 'Keadaannya per Desember 2026')}</h3>
          <Claims items={STATUS} />
        </section>
        <section>
          <h3>{tr('How this simulation works', 'Bagaimana simulasi ini bekerja')}</h3>
          <p>
            {tr('Your computer calculates the full state vector, up to 15 qubits or 32,768 complex numbers. The columns, arrows and electron cloud are read directly from it. Even the motion in the middle of a gate is valid quantum evolution, not a blend of two pictures. The results are tested automatically against formulas and published values.', 'Komputermu menghitung vektor keadaan lengkap, sampai 15 qubit atau 32.768 bilangan kompleks. Kolom, panah, dan awan elektron dibaca langsung dari situ. Gerak di tengah gerbang pun evolusi kuantum yang sah, bukan peralihan gambar. Hasilnya diuji otomatis terhadap rumus dan nilai dari literatur.')}
          </p>
        </section>
        <section>
          <h3>{tr('Sources', 'Sumber')}</h3>
          <ul class="cites">
            {Object.values(SOURCES).map((s) => <li key={s.url}><a href={s.url} target="_blank" rel="noreferrer">{s.title()}</a><span>{s.detail()}</span></li>)}
          </ul>
        </section>
      </div>
    </dialog>
  );
}
