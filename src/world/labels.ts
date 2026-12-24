import { Vector3 } from 'three';
import { decimal } from '../app/format';
import { text, tr, type Text } from '../i18n';
import { QUBITS, TARGET } from './chipLayout';
import { CRYO_STAGES, stageOf, type CryoStage } from './dimensions';
import { LATTICE_CONSTANT } from './lattice';

/** Keterangan yang menempel pada titik fisik; tampil pada rentang zoom tertentu. */
export interface HardwareLabel {
  readonly id: string;
  readonly text: Text;
  readonly detail?: Text;
  readonly side: 'kiri' | 'kanan';
  /** Rentang pandang (meter) saat label tampil. */
  readonly range: readonly [number, number];
  /** Titik dalam meter; boleh bergantung pada arah kanan kamera. */
  readonly point: (cameraRight: Vector3) => Vector3;
  /** Penting: tetap ditampilkan di layar sempit. */
  readonly essential?: boolean;
  /** Berada di dalam tabung pelindung, jadi hilang saat tabungnya terpasang. */
  readonly inside?: boolean;
}

const fixed = (x: number, y: number, z: number, scale = 1) => (): Vector3 => new Vector3(x, y, z).multiplyScalar(scale);

const TEMPERATURES: Record<CryoStage['id'], [Text, Text?]> = {
  flange: [text('295 K', '295 K'), text('room temperature', 'suhu ruang')],
  fifty: [text('35 K', '35 K')],
  four: [text('2.9 K', '2,9 K'), text('outer space: 2.7 K', 'antariksa: 2,7 K')],
  still: [text('0.88 K', '0,88 K')],
  cold: [text('0.082 K', '0,082 K')],
  mixing: [text('0.006 K', '0,006 K'), text('coldest point', 'titik terdingin')],
};

const plates: HardwareLabel[] = CRYO_STAGES.map((stage) => ({
  id: `pelat-${stage.id}`,
  text: TEMPERATURES[stage.id][0],
  ...(TEMPERATURES[stage.id][1] ? { detail: TEMPERATURES[stage.id][1] } : {}),
  side: 'kanan',
  range: [0.78, 2.5],
  essential: true,
  inside: stage.id !== 'flange',
  point: (right) => new Vector3(right.x, 0, right.z).normalize().multiplyScalar(stage.radius).setY(stage.y),
}));

const MM = 1e-3;
const neighbor = QUBITS.find((q) => q.column === TARGET.column + 2 && q.row === 0)!;
const far = QUBITS.find((q) => q.column === 1 && q.row === 1)!;

export const HARDWARE_LABELS: readonly HardwareLabel[] = [
  { id: 'rak', text: text('Control racks', 'Rak kendali'), detail: text('make pulses near 5 GHz', 'membuat pulsa sekitar 5 GHz'), side: 'kiri', range: [2.3, 9], point: fixed(-1.75, 0.95, -2.68), essential: true },
  { id: 'selang', text: text('Helium hoses', 'Selang helium'), detail: text('to the compressor', 'menuju kompresor'), side: 'kanan', range: [2.3, 9], point: fixed(0.62, 0.98, -2.1) },
  { id: 'kulkas', text: text('Dilution fridge', 'Kulkas dilusi'), detail: text('cools the chip', 'mendinginkan chip'), side: 'kanan', range: [2.3, 9], point: (r) => new Vector3(r.x, 0, r.z).multiplyScalar(0.26).setY(0.76), essential: true },
  { id: 'chip-lab', text: text('The chip is here', 'Chipnya di sini'), side: 'kiri', range: [0.78, 9], point: fixed(-0.03, 0, 0), essential: true },
  ...plates,
  { inside: true, id: 'gelung', text: text('Cable loops', 'Gelung kabel'), detail: text('slack for shrinking when cold', 'ruang untuk menyusut saat dingin'), side: 'kiri', range: [0.5, 1.25], point: fixed(-0.17, 0.64, 0.12) },
  { inside: true, id: 'still', text: text('Still', 'Bejana penguapan'), detail: text('helium-3 is pumped from here', 'helium-3 dipompa dari sini'), side: 'kiri', range: [0.4, 1.25], point: fixed(-0.045, 0.465, 0.03) },
  { inside: true, id: 'campur', text: text('Mixing chamber', 'Ruang pencampuran'), detail: text('helium-3 dissolves into helium-4', 'helium-3 larut ke helium-4'), side: 'kiri', range: [0.4, 1.25], point: fixed(-0.045, 0.225, 0.03) },

  { id: 'sirkulator', text: text('Circulator', 'Sirkulator'), detail: text('separates the reflection', 'memisahkan pantulan'), side: 'kiri', range: [0.14, 0.5], point: fixed(-0.145, 0.17, 0.044) },
  { id: 'kabel', text: text('Superconducting cable', 'Kabel superkonduktor'), detail: text('niobium-titanium', 'niobium-titanium'), side: 'kanan', range: [0.14, 0.5], point: fixed(0.127, 0.075, 0.02) },
  { id: 'kemasan', text: text('Chip package', 'Kemasan chip'), side: 'kanan', range: [0.05, 0.5], point: fixed(0.031, 0.0, 0.024), essential: true },
  { id: 'landasan', text: text('Gold-plated mount', 'Landasan berlapis emas'), detail: text('carries heat away', 'mengalirkan panas keluar'), side: 'kiri', range: [0.05, 0.5], point: fixed(-0.062, -0.011, 0.02) },

  { id: 'tujuan', text: text('We zoom into this qubit', 'Kita masuk ke qubit ini'), side: 'kanan', range: [0.0032, 0.045], point: fixed(0, 0, 0), essential: true },
  { id: 'transmon', text: text('Another qubit', 'Qubit lain'), side: 'kiri', range: [0.0075, 0.045], point: fixed(far.x - TARGET.x, 0, far.z - TARGET.z, MM) },
  { id: 'baca', text: text('Readout resonator', 'Resonator baca'), detail: text('one note for each qubit', 'satu nada untuk tiap qubit'), side: 'kanan', range: [0.0032, 0.045], point: fixed(neighbor.x - TARGET.x + 0.5, 0, -1.9, MM) },
  { id: 'bus', text: text('Coupling resonator', 'Resonator penghubung'), detail: text('9.5 mm, 6.3 GHz', '9,5 mm, 6,3 GHz'), side: 'kiri', range: [0.0032, 0.045], point: fixed(-1.1, 0, 0.45, MM) },
  { id: 'kawat', text: text('Wire bonds', 'Kawat bond'), detail: text('25 µm aluminum', 'aluminium 25 µm'), side: 'kiri', range: [0.0075, 0.045], point: fixed(-CHIP_LEFT(), 0.15, 1.2, MM) },

  { id: 'bantalan', text: text('Capacitor pad', 'Bantalan kapasitor'), detail: text('0.46 mm wide', 'lebar 0,46 mm'), side: 'kanan', range: [2.4e-4, 2.6e-3], point: fixed(170, 0, -60, 1e-6), essential: true },
  { id: 'inti', text: text('Josephson junction', 'Sambungan Josephson'), side: 'kiri', range: [6e-6, 2.6e-3], point: fixed(0, 0, 0), essential: true },
  { id: 'gandeng', text: text('Coupler', 'Penggandeng'), detail: text('where signals enter', 'jalan masuk sinyal'), side: 'kanan', range: [2.4e-4, 2.6e-3], point: fixed(170, 0, 135, 1e-6) },
  { id: 'lubang', text: text('Flux-trapping holes', 'Lubang perangkap fluks'), side: 'kiri', range: [2.4e-4, 1.6e-3], point: fixed(-425, 0, 425, 1e-6) },

  { id: 'bawah', text: text('Bottom electrode', 'Elektroda bawah'), detail: text('30 nm aluminum', 'aluminium 30 nm'), side: 'kiri', range: [1.6e-7, 2.6e-6], point: fixed(-0.6, 0, 0.02, 1e-6), essential: true },
  { id: 'atas', text: text('Top electrode', 'Elektroda atas'), detail: text('60 nm aluminum', 'aluminium 60 nm'), side: 'kanan', range: [1.6e-7, 2.6e-6], point: fixed(0.03, 0.04, -0.42, 1e-6), essential: true },
  { id: 'oksida', text: text('Oxide', 'Oksida'), detail: text('only 1 to 2 nm', 'hanya 1 sampai 2 nm'), side: 'kanan', range: [2.4e-8, 2.6e-6], point: fixed(0.03, 0, 0, 1e-6), essential: true },
  { id: 'silikon', text: text('Silicon', 'Silikon'), side: 'kiri', range: [1.6e-7, 2.6e-6], point: fixed(-0.18, -0.031, 0.26, 1e-6) },

  { id: 'al-atas', text: text('Aluminum', 'Aluminium'), detail: () => tr(`crystal, lattice constant ${decimal(LATTICE_CONSTANT, 3)} nm`, `kristal, jarak kisi ${decimal(LATTICE_CONSTANT, 3)} nm`), side: 'kanan', range: [0, 2.4e-8], point: fixed(1.9, 2.4, 0.3, 1e-9), essential: true },
  { id: 'alox', text: text('Aluminum oxide', 'Aluminium oksida'), detail: text('its atoms are disordered', 'susunan atomnya acak'), side: 'kanan', range: [0, 2.4e-8], point: fixed(2.2, 0, 0.3, 1e-9), essential: true },
  { id: 'al-bawah', text: text('Aluminum', 'Aluminium'), detail: text('bottom electrode', 'elektroda bawah'), side: 'kiri', range: [0, 2.4e-8], point: fixed(-2.4, -2.3, 0.3, 1e-9) },
];

function CHIP_LEFT(): number {
  return TARGET.x + 9.3;
}

export const mixingPlateY = stageOf('mixing').y;
