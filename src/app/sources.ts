import { text, type Text } from '../i18n';

/** Sumber yang benar-benar dibaca saat menyusun angka di aplikasi ini. */
export interface Source {
  readonly title: Text;
  readonly detail: Text;
  readonly url: string;
}

export const SOURCES = {
  krinner: {
    title: text('Krinner et al., EPJ Quantum Technology 6, 2 (2019)', 'Krinner dkk., EPJ Quantum Technology 6, 2 (2019)'),
    detail: text('Temperature of each plate, plate spacing, cable types, 60 dB attenuation, 40 dB amplifier', 'Suhu tiap pelat, jarak antar pelat, jenis kabel, redaman 60 dB, penguat 40 dB'),
    url: 'https://doi.org/10.1140/epjqt/s40507-019-0072-0',
  },
  transmon: {
    title: text('Koch et al., Physical Review A 76, 042319 (2007)', 'Koch dkk., Physical Review A 76, 042319 (2007)'),
    detail: text('The transmon design and why this qubit resists charge noise', 'Rancangan transmon dan alasan qubit ini tahan derau muatan'),
    url: 'https://arxiv.org/abs/cond-mat/0703002',
  },
  zeng: {
    title: text('Zeng et al., J. Phys. D 48, 395308 (2015)', 'Zeng dkk., J. Phys. D 48, 395308 (2015)'),
    detail: text('Oxide 1 to 2 nm thick; less than 10% of its area carries most of the current', 'Tebal oksida 1 sampai 2 nm; kurang dari 10% luasnya membawa sebagian besar arus'),
    url: 'https://arxiv.org/abs/1407.0173',
  },
  princeton: {
    title: text('Princeton, Nature (November 2025)', 'Princeton, Nature (November 2025)'),
    detail: text('Tantalum-on-silicon transmon with a lifetime above 1 millisecond', 'Transmon tantalum di silikon dengan masa hidup di atas 1 milidetik'),
    url: 'https://www.princeton.edu/news/2025/11/05/princeton-puts-quantum-computing-fast-track-new-qubit',
  },
  willow: {
    title: text('Google Quantum AI, Nature 638, 920 (2025)', 'Google Quantum AI, Nature 638, 920 (2025)'),
    detail: text('Distance-7 surface code: 0.143% error per cycle, 2.14 times lower for every step of two in distance', 'Kode permukaan jarak 7: galat 0,143% per siklus, turun 2,14 kali tiap jarak naik dua'),
    url: 'https://arxiv.org/abs/2408.13687',
  },
  gidney: {
    title: text('Gidney, arXiv 2505.15917 (2025)', 'Gidney, arXiv 2505.15917 (2025)'),
    detail: text('RSA-2048: fewer than one million noisy qubits, less than a week', 'RSA-2048: kurang dari satu juta qubit berderau, kurang dari seminggu'),
    url: 'https://arxiv.org/abs/2505.15917',
  },
  pinnacle: {
    title: text('Pinnacle, arXiv 2602.11457 (2026, preprint)', 'Pinnacle, arXiv 2602.11457 (2026, pracetak)'),
    detail: text('RSA-2048: fewer than 100,000 physical qubits with qLDPC codes, not yet peer reviewed', 'RSA-2048: kurang dari 100.000 qubit fisik dengan kode qLDPC, belum ditelaah sejawat'),
    url: 'https://arxiv.org/abs/2602.11457',
  },
  advantage: {
    title: text('IBM and the University of Chicago (July 30, 2026)', 'IBM dan University of Chicago (30 Juli 2026)'),
    detail: text('A claim of quantum advantage with 70 logical qubits on a constructed problem, not an applied one', 'Klaim keunggulan kuantum dengan 70 qubit logis pada soal buatan, bukan soal terapan'),
    url: 'https://newsroom.ibm.com/2026-07-30-ibm-and-the-university-of-chicago-demonstrate-quantum-advantage,-establishing-trusted-quantum-computation-on-logical-circuits',
  },
  hangleiter: {
    title: text('Has quantum advantage been achieved? arXiv 2603.09901 (2026)', 'Has quantum advantage been achieved? arXiv 2603.09901 (2026)'),
    detail: text('Review: advantage has been reached, but scalability and verification still have gaps', 'Tinjauan: keunggulan sudah tercapai, tetapi skalabilitas dan verifikasi masih punya celah'),
    url: 'https://arxiv.org/abs/2603.09901',
  },
  grover: {
    title: text('Grover, STOC 1996', 'Grover, STOC 1996'),
    detail: text('Search in about the square root of N steps; it can hardly be made any faster', 'Pencarian dalam sekitar akar N langkah; hampir tidak bisa dipercepat lagi'),
    url: 'https://arxiv.org/abs/quant-ph/9605043',
  },
  omalley: {
    title: text("O'Malley et al., Physical Review X 6, 031007 (2016)", "O'Malley dkk., Physical Review X 6, 031007 (2016)"),
    detail: text('The energy of H₂ computed the same way on real superconducting qubits', 'Energi H₂ dihitung di qubit superkonduktor sungguhan dengan cara yang sama'),
    url: 'https://arxiv.org/abs/1512.06860',
  },
  farhi: {
    title: text('Farhi, Goldstone, Gutmann, arXiv 1411.4028 (2014)', 'Farhi, Goldstone, Gutmann, arXiv 1411.4028 (2014)'),
    detail: text('The QAOA algorithm and its guarantee for MaxCut', 'Algoritma QAOA dan jaminannya untuk MaxCut'),
    url: 'https://arxiv.org/abs/1411.4028',
  },
  threshold: {
    title: text('Wang, Harrington, Preskill, Annals of Physics 303, 31 (2003)', 'Wang, Harrington, Preskill, Annals of Physics 303, 31 (2003)'),
    detail: text('Threshold of about 10.3% for minimum-weight matching with perfect checks', 'Ambang sekitar 10,3% untuk pencocokan bobot minimum dengan pemeriksaan sempurna'),
    url: 'https://arxiv.org/abs/quant-ph/0207088',
  },
} as const satisfies Record<string, Source>;

export type SourceId = keyof typeof SOURCES;
