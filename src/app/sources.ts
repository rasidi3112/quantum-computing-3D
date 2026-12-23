/** Sumber yang benar-benar dibaca saat menyusun angka di aplikasi ini. */
export interface Source {
  readonly title: string;
  readonly detail: string;
  readonly url: string;
}

export const SOURCES = {
  krinner: {
    title: 'Krinner dkk., EPJ Quantum Technology 6, 2 (2019)',
    detail: 'Suhu tiap pelat, jarak antar pelat, jenis kabel, redaman 60 dB, penguat 40 dB',
    url: 'https://doi.org/10.1140/epjqt/s40507-019-0072-0',
  },
  transmon: {
    title: 'Koch dkk., Physical Review A 76, 042319 (2007)',
    detail: 'Rancangan transmon dan alasan qubit ini tahan derau muatan',
    url: 'https://arxiv.org/abs/cond-mat/0703002',
  },
  zeng: {
    title: 'Zeng dkk., J. Phys. D 48, 395308 (2015)',
    detail: 'Tebal oksida 1 sampai 2 nm; kurang dari 10% luasnya membawa sebagian besar arus',
    url: 'https://arxiv.org/abs/1407.0173',
  },
  princeton: {
    title: 'Princeton, Nature (November 2025)',
    detail: 'Transmon tantalum di silikon dengan masa hidup di atas 1 milidetik',
    url: 'https://www.princeton.edu/news/2025/11/05/princeton-puts-quantum-computing-fast-track-new-qubit',
  },
  willow: {
    title: 'Google Quantum AI, Nature 638, 920 (2025)',
    detail: 'Kode permukaan jarak 7: galat 0,143% per siklus, turun 2,14 kali tiap jarak naik dua',
    url: 'https://arxiv.org/abs/2408.13687',
  },
  gidney: {
    title: 'Gidney, arXiv 2505.15917 (2025)',
    detail: 'RSA-2048: kurang dari satu juta qubit berderau, kurang dari seminggu',
    url: 'https://arxiv.org/abs/2505.15917',
  },
  pinnacle: {
    title: 'Pinnacle, arXiv 2602.11457 (2026, pracetak)',
    detail: 'RSA-2048: kurang dari 100.000 qubit fisik dengan kode qLDPC, belum ditelaah sejawat',
    url: 'https://arxiv.org/abs/2602.11457',
  },
  advantage: {
    title: 'IBM dan University of Chicago (30 Juli 2026)',
    detail: 'Klaim keunggulan kuantum dengan 70 qubit logis pada soal buatan, bukan soal terapan',
    url: 'https://newsroom.ibm.com/2026-07-30-ibm-and-the-university-of-chicago-demonstrate-quantum-advantage,-establishing-trusted-quantum-computation-on-logical-circuits',
  },
  hangleiter: {
    title: 'Has quantum advantage been achieved? arXiv 2603.09901 (2026)',
    detail: 'Tinjauan: keunggulan sudah tercapai, tetapi skalabilitas dan verifikasi masih punya celah',
    url: 'https://arxiv.org/abs/2603.09901',
  },
  grover: {
    title: 'Grover, STOC 1996',
    detail: 'Pencarian dalam sekitar akar N langkah; hampir tidak bisa dipercepat lagi',
    url: 'https://arxiv.org/abs/quant-ph/9605043',
  },
  omalley: {
    title: "O'Malley dkk., Physical Review X 6, 031007 (2016)",
    detail: 'Energi H₂ dihitung di qubit superkonduktor sungguhan dengan cara yang sama',
    url: 'https://arxiv.org/abs/1512.06860',
  },
  farhi: {
    title: 'Farhi, Goldstone, Gutmann, arXiv 1411.4028 (2014)',
    detail: 'Algoritma QAOA dan jaminannya untuk MaxCut',
    url: 'https://arxiv.org/abs/1411.4028',
  },
  threshold: {
    title: 'Wang, Harrington, Preskill, Annals of Physics 303, 31 (2003)',
    detail: 'Ambang sekitar 10,3% untuk pencocokan bobot minimum dengan pemeriksaan sempurna',
    url: 'https://arxiv.org/abs/quant-ph/0207088',
  },
} as const satisfies Record<string, Source>;

export type SourceId = keyof typeof SOURCES;
