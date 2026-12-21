import { symmetricEigenvalues } from './density';

/** Banyaknya keadaan muatan di tiap sisi nol; cukup untuk konvergen pada rentang yang dipakai. */
const CUTOFF = 14;

export interface TransmonLevels {
  /** Energi tiap tingkat di atas keadaan dasar, GHz. */
  readonly levels: readonly number[];
  /** Energi dasar diukur dari dasar sumur potensial, GHz. */
  readonly ground: number;
  readonly frequency: number;
  /** Selisih jarak 1-2 terhadap 0-1; nol berarti tingkatnya berjarak sama. */
  readonly anharmonicity: number;
}

/**
 * Tingkat energi transmon dari Hamiltonian kotak pasangan Cooper,
 * H = 4 E_C n^2 - (E_J / 2) (|n><n+1| + |n+1><n|), didiagonalkan pada basis muatan
 * (Koch dkk. 2007). Energi dalam GHz (dibagi h).
 */
export function transmonLevels(josephson: number, charging: number): TransmonLevels {
  const size = 2 * CUTOFF + 1;
  const matrix = new Float64Array(size * size);
  for (let i = 0; i < size; i++) {
    matrix[i * size + i] = 4 * charging * (i - CUTOFF) ** 2;
    if (i + 1 < size) {
      matrix[i * size + i + 1] = -josephson / 2;
      matrix[(i + 1) * size + i] = -josephson / 2;
    }
  }
  const values = symmetricEigenvalues(matrix, size);
  const levels = values.slice(0, 6).map((v) => v - values[0]);
  return { levels, ground: values[0] + josephson, frequency: levels[1], anharmonicity: levels[2] - 2 * levels[1] };
}
