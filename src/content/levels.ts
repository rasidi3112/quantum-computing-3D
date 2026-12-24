import type { SourceId } from '../app/sources';
import type { LevelId } from '../world/scales';

export interface LevelContent {
  readonly title: string;
  readonly size: string;
  readonly lead: string;
  readonly body: readonly string[];
  readonly facts: readonly (readonly [value: string, meaning: string])[];
  /** Apa yang disederhanakan atau hanya ilustrasi pada tampilan ini. */
  readonly honest: string;
  readonly sources: readonly SourceId[];
}

export const LEVEL_NAMES: Record<LevelId, string> = {
  lab: 'Ruang lab',
  kriostat: 'Kulkas dilusi',
  sampel: 'Tahap terdingin',
  chip: 'Chip',
  transmon: 'Satu qubit',
  sambungan: 'Sambungan',
  atom: 'Atom',
};

export const LEVELS: Record<LevelId, LevelContent> = {
  lab: {
    title: 'Komputer kuantum itu kecil. Kulkasnya yang besar.',
    size: 'Bidang pandang 3,5 meter',
    lead: 'Benda emas yang menggantung itu bukan prosesornya. Itu mesin pendingin. Prosesornya sebuah chip selebar kuku di ujung paling bawah.',
    body: [
      'Rak di sekelilingnya membuat pulsa gelombang mikro, mengirimnya turun lewat kabel, lalu mendengarkan jawabannya. Semua perintah ke qubit berbentuk pulsa seperti itu.',
    ],
    facts: [
      ['± 5 GHz', 'frekuensi pulsa untuk mengendalikan qubit, setetangga dengan Wi-Fi'],
      ['16 + 16', 'jalur masuk dan keluar yang dipakai chip 16 qubit ini'],
    ],
    honest: 'Tata ruangnya disederhanakan. Lab sungguhan lebih terang dan jauh lebih penuh kabel.',
    sources: ['krinner'],
  },
  kriostat: {
    title: 'Makin ke bawah, makin dingin',
    size: 'Tinggi sekitar 1,3 meter',
    lead: 'Lima pelat membawa suhu turun dari suhu ruang sampai beberapa milikelvin, lebih dari seratus kali lebih dingin daripada ruang antariksa.',
    body: [
      'Kenapa harus sedingin itu? Satu foton 5 GHz energinya setara panas pada 0,24 kelvin. Kalau chip lebih hangat dari itu, panas sendiri sudah cukup untuk membalik qubit dan merusak hitungan.',
      'Dua tahap teratas didinginkan mesin pulse tube berisi gas helium. Sisanya memakai campuran helium-3 dan helium-4: saat helium-3 larut ke helium-4, ia menyerap panas.',
    ],
    facts: [
      ['0,006 K', 'suhu pelat terbawah kulkas kosong; saat dipakai biasanya di bawah 0,02 K'],
      ['0,24 K', 'batas panas yang setara dengan satu foton qubit 5 GHz'],
    ],
    honest: 'Saat bekerja semua ini tertutup tabung logam dan hampa udara. Tidak ada kabut dan tidak ada yang menyala. Tekan "Pelindung" untuk melihatnya tertutup.',
    sources: ['krinner'],
  },
  sampel: {
    title: 'Enam belas kabel menjemput sinyal',
    size: 'Bidang pandang 36 sentimeter',
    lead: 'Chip dibaut pada landasan tembaga berlapis emas. Tembaganya mengalirkan panas keluar, emasnya menjaga permukaan sentuhnya bebas karat.',
    body: [
      'Tiap kabel melewati sirkulator, semacam bundaran satu arah untuk gelombang mikro. Pulsa masuk diteruskan ke chip. Pantulannya, yang membawa hasil baca, dibelokkan ke penguat.',
      'Di jalur masuk sinyalnya sengaja dilemahkan sejuta kali, supaya derau panas dari suhu ruang ikut hilang sebelum sampai ke chip.',
    ],
    facts: [
      ['60 dB', 'pelemahan jalur masuk: 20 dB di tiga pelat, total satu per sejuta daya'],
      ['40 dB', 'penguatan pertama jalur keluar, di pelat 2,9 K'],
    ],
    honest: 'Pada mesin sungguhan bagian ini masih dibungkus pelindung magnet. Di sini dibuka supaya chipnya terlihat.',
    sources: ['krinner'],
  },
  chip: {
    title: 'Chip 16 qubit',
    size: 'Chip berukuran 18 × 11,4 milimeter',
    lead: 'Enam belas kotak gelap itu qubitnya. Garis berkelok di antaranya adalah resonator, seperti senar yang disetel pada nada berbeda.',
    body: [
      'Panjang tiap garis menentukan nadanya. Penghubung antar qubit sepanjang 9,5 mm beresonansi di 6,3 GHz. Di model ini panjang semua garis dihitung dari rumus itu, bukan digambar sembarang.',
      'Lewat penghubung inilah dua qubit saling memengaruhi, dan di situlah gerbang dua qubit terjadi.',
    ],
    facts: [
      ['16', 'transmon, masing-masing dengan resonator baca sendiri'],
      ['22', 'resonator penghubung, membentuk tangga 2 × 8'],
    ],
    honest: 'Susunan tangganya mengikuti prosesor 16 qubit IBM (ibmqx5). Ukuran persisnya rancangan kami, bukan salinan chip tertentu.',
    sources: ['transmon'],
  },
  transmon: {
    title: 'Satu qubit adalah satu rangkaian listrik',
    size: 'Lebar qubit 0,65 milimeter',
    lead: 'Bukan partikel, bukan bola berputar. Dua bantalan logam, dan satu sambungan mungil di tengahnya.',
    body: [
      'Muatan bergoyang bolak-balik di antara kedua bantalan seperti ayunan. Menurut mekanika kuantum energinya bertingkat. Dua tingkat terbawah dipakai sebagai 0 dan 1.',
      'Pada ayunan biasa jarak antar tingkat selalu sama, sehingga 0 dan 1 tidak bisa dipilih sendiri. Sambungan di tengah membuat jaraknya berbeda. Tanpa itu, ini bukan qubit.',
    ],
    facts: [
      ['> 1 ms', 'masa hidup transmon yang sudah dicapai di lab (Princeton, 2025)'],
    ],
    honest: 'Titik-titik kecil di logam memang ada pada chip asli: lubang penjebak pusaran magnet. Warnanya kami beri kontras supaya mudah dibedakan.',
    sources: ['transmon', 'princeton'],
  },
  sambungan: {
    title: 'Sambungan Josephson',
    size: 'Bidang pandang 0,8 mikrometer',
    lead: 'Dua jari aluminium bersilangan. Di antara keduanya ada lapisan oksida setipis satu sampai dua nanometer.',
    body: [
      'Dalam superkonduktor, elektron berpasangan dan bergerak sebagai satu gelombang bersama. Gelombang itu menembus oksida tanpa hambatan listrik. Arusnya bergantung pada beda fase kedua sisi, dan sifat inilah yang membuat energi qubit tidak berjarak sama.',
    ],
    facts: [
      ['1–2 nm', 'tebal oksida, tidak rata di sepanjang sambungan'],
      ['< 10%', 'luas sambungan yang membawa sebagian besar arus'],
    ],
    honest: 'Pada skala ini cahaya tampak sudah terlalu kasar untuk membentuk gambar. Foto aslinya memakai mikroskop elektron. Warna di sini penanda, dan separuh depannya dibelah supaya lapisannya terlihat.',
    sources: ['zeng'],
  },
  atom: {
    title: 'Tembok setebal beberapa atom',
    size: 'Bidang pandang 8,5 nanometer',
    lead: 'Atas dan bawah: aluminium yang atomnya berbaris rapi. Tengah: oksida yang atomnya acak. Merah adalah oksigen.',
    body: [
      'Menurut fisika sehari-hari, elektron tidak bisa melewati tembok ini. Menurut mekanika kuantum gelombangnya tidak berhenti mendadak, melainkan meluruh. Karena temboknya sangat tipis, masih ada sisa di seberang. Sisa itulah yang mengalirkan arus.',
      'Tekan "Gelombang" untuk melihatnya, lalu ubah beda fasenya.',
    ],
    facts: [
      ['0,405 nm', 'jarak kisi kristal aluminium'],
      ['± 1,5 nm', 'tebal penghalang yang kamu lihat'],
    ],
    honest: 'Letak atomnya dibangkitkan dari struktur kristal aluminium dan jarak ikatan oksida, bukan hasil foto. Pasangan elektron berukuran ratusan nanometer, jauh lebih besar dari gambar ini, jadi kami menggambarnya sebagai gelombang, bukan bola yang melompat.',
    sources: ['zeng'],
  },
};
