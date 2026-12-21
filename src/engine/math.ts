export const clamp = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Boleh dipakai terbalik (lo > hi) untuk transisi menurun. */
export function smoothstep(lo: number, hi: number, x: number): number {
  const t = clamp((x - lo) / (hi - lo), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Pendekatan eksponensial yang tidak bergantung laju bingkai. */
export const damp = (from: number, to: number, rate: number, dt: number): number => lerp(from, to, 1 - Math.exp(-rate * dt));

/** Deret Halton: titik acak semu yang tersebar rata, untuk sampel anti-alias dan bukaan lensa. */
export function halton(index: number, base: number): number {
  let result = 0;
  let fraction = 1 / base;
  for (let i = index; i > 0; i = Math.floor(i / base)) {
    result += (i % base) * fraction;
    fraction /= base;
  }
  return result;
}

/** Titik ke-`index` pada cakram satuan (pemetaan konsentris dari Halton 2 dan 3). */
export function discSample(index: number): readonly [number, number] {
  const u = 2 * halton(index, 2) - 1;
  const v = 2 * halton(index, 3) - 1;
  if (u === 0 && v === 0) return [0, 0];
  const horizontal = Math.abs(u) > Math.abs(v);
  const r = horizontal ? u : v;
  const phi = horizontal ? (Math.PI / 4) * (v / u) : Math.PI / 2 - (Math.PI / 4) * (u / v);
  return [r * Math.cos(phi), r * Math.sin(phi)];
}

/**
 * Interpolasi halus tanpa lonjakan melalui pasangan (x, y) yang x-nya menaik
 * (Hermite kubik monoton Fritsch-Carlson).
 */
export function monotoneCurve(points: readonly (readonly [number, number])[]): (x: number) => number {
  const n = points.length;
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const slopes = Array.from({ length: n - 1 }, (_, i) => (ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  const tangents = ys.map((_, i) => {
    if (i === 0) return slopes[0];
    if (i === n - 1) return slopes[n - 2];
    const [a, b] = [slopes[i - 1], slopes[i]];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  return (x) => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0;
    while (x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i];
    const t = (x - xs[i]) / h;
    const t2 = t * t;
    const t3 = t2 * t;
    return (
      (2 * t3 - 3 * t2 + 1) * ys[i] +
      (t3 - 2 * t2 + t) * h * tangents[i] +
      (3 * t2 - 2 * t3) * ys[i + 1] +
      (t3 - t2) * h * tangents[i + 1]
    );
  };
}
