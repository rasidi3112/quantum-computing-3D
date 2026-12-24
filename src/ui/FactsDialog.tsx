import { useEffect, useRef } from 'preact/hooks';
import { SOURCES } from '../app/sources';
import { factsOpen } from '../app/store';
import { Button } from './controls';
import { CloseIcon } from './icons';

const MYTHS: readonly (readonly [string, string])[] = [
  ['"Mencoba semua jawaban sekaligus"', 'Superposisi memang memuat banyak kemungkinan, tetapi pengukuran hanya memberi satu hasil acak. Algoritmanya berguna karena interferensi memperbesar peluang jawaban yang benar.'],
  ['"Lebih cepat untuk segala hal"', 'Hanya untuk soal tertentu yang punya pola yang bisa dimanfaatkan. Untuk pekerjaan sehari-hari komputer biasa tetap lebih baik.'],
  ['"Keterikatan mengirim pesan secepat kilat"', 'Tidak. Tiap sisi hanya melihat angka acak. Polanya baru terlihat setelah kedua catatan dibandingkan lewat saluran biasa.'],
  ['"Qubit itu bola yang berputar"', 'Bola Bloch adalah peta keadaannya. Qubit di mesin ini rangkaian listrik; di mesin lain bisa ion, atom, atau foton.'],
  ['"Besok semua sandi jebol"', 'RSA dan kurva eliptik memang rentan pada mesin masa depan, dan penggantinya sudah distandarkan sejak 2024. Sandi seperti AES-256 jauh lebih tahan: Grover hanya memangkas kekuatannya setara separuh jumlah bit.'],
];

const STATUS: readonly (readonly [string, string])[] = [
  ['Memfaktorkan bilangan', 'Jauh lebih cepat daripada metode klasik terbaik yang diketahui, di atas kertas. Mesin tahan galat sebesar yang diperlukan belum ada.'],
  ['Mencari dalam data tak berurut', 'Terbukti lebih cepat, sebatas akar kuadrat. Tidak bisa lebih dari itu.'],
  ['Kimia dan bahan', 'Paling menjanjikan. Molekul kecil sudah dihitung di perangkat nyata; molekul yang benar-benar sulit belum.'],
  ['Optimasi', 'Belum ada bukti unggul atas komputer biasa.'],
  ['Koreksi galat', 'Sudah bekerja dalam skala kecil: menambah qubit terbukti menurunkan galat.'],
  ['Keunggulan kuantum', 'Beberapa tim mengklaimnya pada soal yang sengaja dirancang, misalnya IBM dan University of Chicago pada Juli 2026 dengan 70 qubit logis. Manfaat praktis di luar soal semacam itu masih diperdebatkan.'],
];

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
          <h2 id="judul-fakta">Yang bisa, yang belum, dan yang salah kaprah</h2>
          <Button kind="icon" label="Tutup" onClick={() => { factsOpen.value = false; }}><CloseIcon /></Button>
        </header>
        <section>
          <h3>Salah kaprah yang sering beredar</h3>
          <ul class="claims">{MYTHS.map(([claim, truth]) => <li key={claim}><strong>{claim}</strong><span>{truth}</span></li>)}</ul>
        </section>
        <section>
          <h3>Keadaannya per Desember 2026</h3>
          <ul class="claims">{STATUS.map(([topic, text]) => <li key={topic}><strong>{topic}</strong><span>{text}</span></li>)}</ul>
        </section>
        <section>
          <h3>Bagaimana simulasi ini bekerja</h3>
          <p>
            Komputermu menghitung vektor keadaan lengkap, sampai 15 qubit atau 32.768 bilangan kompleks. Kolom, panah, dan awan elektron dibaca langsung dari situ. Gerak di tengah gerbang pun evolusi kuantum yang sah, bukan peralihan gambar. Hasilnya diuji otomatis terhadap rumus dan nilai dari literatur.
          </p>
        </section>
        <section>
          <h3>Sumber</h3>
          <ul class="cites">
            {Object.values(SOURCES).map((s) => <li key={s.url}><a href={s.url} target="_blank" rel="noreferrer">{s.title}</a><span>{s.detail}</span></li>)}
          </ul>
        </section>
      </div>
    </dialog>
  );
}
