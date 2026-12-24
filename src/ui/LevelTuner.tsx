import { computed, signal } from '@preact/signals';
import { decimal } from '../app/format';
import { tr } from '../i18n';
import { transmonLevels } from '../quantum/transmon';
import { Slider } from './controls';

const josephson = signal(12);
const charging = signal(0.3);
const result = computed(() => transmonLevels(josephson.value, charging.value));

const W = 330;
const H = 176;
const PAD = 10;

/** Setel rangkaiannya, lihat tingkat energinya. Dihitung dengan mendiagonalkan Hamiltonian transmon. */
export function LevelTuner() {
  const ej = josephson.value;
  const { levels, ground, frequency, anharmonicity } = result.value;
  const difference = decimal(Math.abs(anharmonicity) * 1000, 0);
  const top = 2 * ej * 1.04;
  const x = (phi: number): number => W / 2 + (phi / Math.PI) * (W / 2 - 46);
  const y = (energy: number): number => H - PAD - (energy / top) * (H - 2 * PAD);
  const well = Array.from({ length: 81 }, (_, i) => {
    const phi = -Math.PI + (i / 80) * 2 * Math.PI;
    return `${x(phi).toFixed(1)},${y(ej * (1 - Math.cos(phi))).toFixed(1)}`;
  }).join(' ');
  const bound = levels.map((level, k) => ({ k, energy: ground + level })).filter(({ energy }) => energy < 2 * ej);
  return (
    <section class="stack">
      <h3>{tr('Tune the qubit yourself', 'Setel qubitnya sendiri')}</h3>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={tr(`Energy well with levels 0 and 1 spaced ${decimal(frequency, 2)} gigahertz apart`, `Sumur energi dengan tingkat 0 ke 1 berjarak ${decimal(frequency, 2)} gigahertz`)} style={{ width: '100%', display: 'block' }}>
        <polyline points={well} fill="none" stroke="#66727a" stroke-width="2" stroke-linejoin="round" />
        {bound.map(({ k, energy }) => {
          const reach = Math.acos(Math.max(-1, 1 - energy / ej));
          const used = k < 2;
          return (
            <g key={k}>
              <line x1={x(-reach)} x2={x(reach)} y1={y(energy)} y2={y(energy)} stroke={used ? '#cb8d22' : '#7e8a91'} stroke-width={used ? 2.6 : 1.5} />
              {k < 4 && <text x={x(reach) + 8} y={y(energy) + 4} fill={used ? '#eeeae1' : '#8b8d88'} style={{ fontSize: 13, fontWeight: used ? 650 : 500 }}>{k}</text>}
            </g>
          );
        })}
      </svg>
      <Slider label={tr('Junction strength', 'Kekuatan sambungan')} value={ej} min={5} max={30} step={0.1} shown={`${decimal(ej, 1)} GHz`} onInput={(v) => { josephson.value = v; }} />
      <Slider label={tr('Charging energy (small pads = large)', 'Energi muatan (bantalan kecil = besar)')} value={charging.value} min={0.1} max={0.6} step={0.005} shown={`${decimal(charging.value, 2)} GHz`} onInput={(v) => { charging.value = v; }} />
      <dl class="facts">
        <div><dt>{decimal(frequency, 2)} GHz</dt><dd>{tr('gap from 0 to 1, the pulse frequency for this qubit', 'jarak 0 ke 1, frekuensi pulsa untuk qubit ini')}</dd></div>
        <div><dt>{decimal(frequency + anharmonicity, 2)} GHz</dt><dd>{tr(`gap from 1 to 2, a difference of ${difference} MHz. The closer these two gaps are, the more easily a pulse leaks into level 2`, `jarak 1 ke 2; bedanya ${difference} MHz. Makin mirip kedua jarak ini, makin mudah pulsa bocor ke tingkat 2`)}</dd></div>
      </dl>
    </section>
  );
}
