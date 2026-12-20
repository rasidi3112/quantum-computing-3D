/**
 * Matriks uniter 2x2, urutan [m00, m01, m10, m11] dengan pasangan (riil, imajiner).
 */
export type Matrix2 = readonly [
  number, number, number, number,
  number, number, number, number,
];

const R = Math.SQRT1_2;

export const IDENTITY: Matrix2 = [1, 0, 0, 0, 0, 0, 1, 0];

export type FixedGate = 'h' | 'x' | 'y' | 'z' | 's' | 'sdg' | 't' | 'tdg' | 'sx';
export type RotationGate = 'rx' | 'ry' | 'rz' | 'p';
export type GateName = FixedGate | RotationGate;

const FIXED: Record<FixedGate, Matrix2> = {
  h: [R, 0, R, 0, R, 0, -R, 0],
  x: [0, 0, 1, 0, 1, 0, 0, 0],
  y: [0, 0, 0, -1, 0, 1, 0, 0],
  z: [1, 0, 0, 0, 0, 0, -1, 0],
  s: [1, 0, 0, 0, 0, 0, 0, 1],
  sdg: [1, 0, 0, 0, 0, 0, 0, -1],
  t: [1, 0, 0, 0, 0, 0, R, R],
  tdg: [1, 0, 0, 0, 0, 0, R, -R],
  sx: [0.5, 0.5, 0.5, -0.5, 0.5, -0.5, 0.5, 0.5],
};

export function isRotation(name: GateName): name is RotationGate {
  return name === 'rx' || name === 'ry' || name === 'rz' || name === 'p';
}

/** Matriks sebuah gerbang; `angle` (radian) hanya dipakai gerbang rotasi. */
export function gateMatrix(name: GateName, angle = 0): Matrix2 {
  const c = Math.cos(angle / 2);
  const s = Math.sin(angle / 2);
  switch (name) {
    case 'rx':
      return [c, 0, 0, -s, 0, -s, c, 0];
    case 'ry':
      return [c, 0, -s, 0, s, 0, c, 0];
    case 'rz':
      return [c, -s, 0, 0, 0, 0, c, s];
    case 'p':
      return [1, 0, 0, 0, 0, 0, Math.cos(angle), Math.sin(angle)];
    default:
      return FIXED[name];
  }
}

/** Sudut fase pada cabang (-pi, pi]; -1 selalu dibaca sebagai +pi. */
function principalAngle(re: number, im: number): number {
  const angle = Math.atan2(im, re);
  return angle < -Math.PI + 1e-9 ? angle + 2 * Math.PI : angle;
}

/**
 * Pangkat pecahan U^t lewat dekomposisi spektral.
 * Dipakai untuk animasi: keadaan di tengah gerbang adalah evolusi uniter sungguhan,
 * bukan campuran gambar awal dan akhir.
 */
export function matrixPower(m: Matrix2, t: number): Matrix2 {
  if (t === 1) return m;
  if (t === 0) return IDENTITY;
  const [ar, ai, br, bi, cr, ci, dr, di] = m;
  const trR = ar + dr;
  const trI = ai + di;
  const detR = ar * dr - ai * di - (br * cr - bi * ci);
  const detI = ar * di + ai * dr - (br * ci + bi * cr);
  // akar dari (tr^2 - 4 det)
  const discR = trR * trR - trI * trI - 4 * detR;
  const discI = 2 * trR * trI - 4 * detI;
  const mag = Math.hypot(discR, discI);
  const rootR = Math.sqrt(Math.max(0, (mag + discR) / 2));
  const rootI = Math.sign(discI || 1) * Math.sqrt(Math.max(0, (mag - discR) / 2));
  const l1R = (trR + rootR) / 2;
  const l1I = (trI + rootI) / 2;
  const l2R = (trR - rootR) / 2;
  const l2I = (trI - rootI) / 2;
  const angle1 = principalAngle(l1R, l1I) * t;
  const angle2 = principalAngle(l2R, l2I) * t;
  const gap = rootR * rootR + rootI * rootI;
  if (gap < 1e-20) {
    const c = Math.cos(angle1);
    const s = Math.sin(angle1);
    return [c, s, 0, 0, 0, 0, c, s];
  }
  // U^t = k1 U + k0 I, dengan k1 = (e1 - e2)/(l1 - l2) dan k0 = e2 - k1 l2
  const e1R = Math.cos(angle1);
  const e1I = Math.sin(angle1);
  const e2R = Math.cos(angle2);
  const e2I = Math.sin(angle2);
  const nR = e1R - e2R;
  const nI = e1I - e2I;
  const k1R = (nR * rootR + nI * rootI) / gap;
  const k1I = (nI * rootR - nR * rootI) / gap;
  const k0R = e2R - (k1R * l2R - k1I * l2I);
  const k0I = e2I - (k1R * l2I + k1I * l2R);
  return [
    k1R * ar - k1I * ai + k0R, k1R * ai + k1I * ar + k0I,
    k1R * br - k1I * bi, k1R * bi + k1I * br,
    k1R * cr - k1I * ci, k1R * ci + k1I * cr,
    k1R * dr - k1I * di + k0R, k1R * di + k1I * dr + k0I,
  ];
}
