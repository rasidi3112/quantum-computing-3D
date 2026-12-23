import { BufferAttribute, BufferGeometry, Color, Group, Mesh, MeshStandardMaterial, Vector2, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { smoothstep } from '../engine/math';
import { Assembly, plate, StripBuilder } from '../engine/geometry';
import { createRng } from '../quantum/rng';
import type { FilmMaterials } from './filmMaterials';
import { FILM, JUNCTION_PATCH, SUBSTRATE } from './transmon';

/**
 * Sambungan Josephson Al/AlOx/Al gaya "Manhattan" dalam mikrometer: dua jari aluminium
 * yang bersilangan, dipisahkan oksida setebal 1 sampai 2 nm. Separuh depannya dibelah
 * pada bidang z = 0 supaya lapisannya kelihatan.
 */
const HALF_BOTTOM = 0.075;
const HALF_TOP = 0.08;
const HALF_BARRIER = FILM.barrier / 2;
/** Ujung-ujung irisan pada elektroda bawah. */
const CUT = { left: -0.34, right: 0.22 } as const;

/** Beri kekasaran tepi khas hasil litografi, kecuali pada bidang belah. */
function roughen(points: readonly Vector2[], step: number, amplitude: number, seed: number): Vector2[] {
  const rng = createRng(seed);
  const out: Vector2[] = [];
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length];
    const length = p.distanceTo(q);
    out.push(p.clone());
    if (p.y === 0 && q.y === 0) return;
    const count = Math.min(260, Math.floor(length / step));
    const normal = new Vector2(q.y - p.y, p.x - q.x).divideScalar(length);
    let drift = 0;
    for (let k = 1; k < count; k++) {
      drift = drift * 0.72 + (rng() - 0.5) * amplitude;
      const fade = Math.min(1, k / 3, (count - k) / 3);
      out.push(p.clone().lerp(q, k / count).addScaledVector(normal, drift * fade));
    }
  });
  return out;
}

/** Permukaan dari deretan penampang; tiap jalur antar titik penampang punya normal halus sendiri. */
function loft(sections: readonly (readonly Vector3[])[]): BufferGeometry {
  const bands: BufferGeometry[] = [];
  const n = sections.length;
  for (let k = 0; k < sections[0].length - 1; k++) {
    const positions = new Float32Array(n * 6);
    const uvs = new Float32Array(n * 4);
    const indices: number[] = [];
    sections.forEach((section, i) => {
      const [a, b] = [section[k], section[k + 1]];
      positions.set([a.x, a.y, a.z, b.x, b.y, b.z], i * 6);
      uvs.set([a.x + a.y, a.z, b.x + b.y, b.z], i * 4);
      if (i < n - 1) {
        const p = i * 2;
        indices.push(p, p + 1, p + 2, p + 1, p + 3, p + 2);
      }
    });
    const band = new BufferGeometry();
    band.setAttribute('position', new BufferAttribute(positions, 3));
    band.setAttribute('uv', new BufferAttribute(uvs, 2));
    band.setIndex(indices);
    band.computeVertexNormals();
    bands.push(band);
  }
  return mergeGeometries(bands)!;
}

function topElectrode(): BufferGeometry {
  const rng = createRng(4);
  const sections: Vector3[][] = [];
  const zs: number[] = [];
  for (let z = 0; z > -0.24; z -= 0.004) zs.push(z);
  for (let z = -0.24; z > -2.2; z -= 0.02) zs.push(z);
  for (let z = -2.2; z >= -JUNCTION_PATCH / 2 - 0.05; z -= 0.12) zs.push(z);
  let [left, right] = [0, 0];
  for (const z of zs) {
    const overlap = z >= -HALF_BOTTOM - FILM.barrier;
    const lower = overlap ? HALF_BARRIER : SUBSTRATE;
    // Lapisan atas mengikuti undakan elektroda di bawahnya.
    const drop = smoothstep(HALF_BOTTOM + 0.012, HALF_BOTTOM + 0.075, -z);
    const upper = (HALF_BARRIER + FILM.top) * (1 - drop) + (SUBSTRATE + FILM.top) * drop;
    left = left * 0.75 + (rng() - 0.5) * 0.004;
    right = right * 0.75 + (rng() - 0.5) * 0.004;
    const widen = smoothstep(1.05, 2.0, -z);
    const half = HALF_TOP + (0.45 - HALF_TOP) * widen;
    const [l, r] = [-half + left, half + right];
    const b = 0.007;
    sections.push([
      new Vector3(l, lower, z), new Vector3(l, upper - b, z), new Vector3(l + b * 0.3, upper - b * 0.3, z), new Vector3(l + b, upper, z),
      new Vector3(r - b, upper, z), new Vector3(r - b * 0.3, upper - b * 0.3, z), new Vector3(r, upper - b, z), new Vector3(r, lower, z),
    ]);
  }
  return loft(sections);
}

/** Muka irisan: butir kolumnar dengan rona sedikit berbeda, seperti citra elektron. */
function cutFace(x0: number, x1: number, y0: number, y1: number, seed: number, tint: Color): BufferGeometry {
  const rng = createRng(seed);
  const positions: number[] = [];
  const colors: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const z = 0.00004;
  let [bottom, top] = [x0, x0];
  while (bottom < x1 - 1e-6 || top < x1 - 1e-6) {
    const width = 0.018 + rng() * 0.017;
    const nextBottom = bottom + width > x1 - 0.01 ? x1 : bottom + width;
    const nextTop = nextBottom === x1 ? x1 : Math.min(x1, Math.max(top + 0.006, nextBottom + (rng() - 0.5) * 0.012));
    const shade = 0.8 + rng() * 0.32;
    const base = positions.length / 3;
    for (const [x, y] of [[bottom, y0], [nextBottom, y0], [nextTop, y1], [top, y1]]) {
      positions.push(x, y, z);
      normals.push(0, 0, 1);
      uvs.push(x, y);
      colors.push(tint.r * shade, tint.g * shade, tint.b * shade);
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    [bottom, top] = [nextBottom, nextTop];
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3));
  geometry.setIndex(indices);
  return geometry;
}

export function buildJunction(film: FilmMaterials): Group {
  const parts = new Assembly();
  const p = JUNCTION_PATCH / 2;
  parts.add(film.silicon, new StripBuilder().rect(0, 0, JUNCTION_PATCH, JUNCTION_PATCH, 0, SUBSTRATE).build());

  const outline = [
    [-0.58 - 0.45, p + 0.05], [-1.35, 4], [-1.35, 1.95], [-1.0, 1.1], [-1.0, -HALF_BOTTOM], [CUT.right, -HALF_BOTTOM], [CUT.right, 0], [CUT.left, 0],
    [CUT.left, HALF_BOTTOM], [-0.8, HALF_BOTTOM], [-0.8, 1.1], [-0.45, 1.95], [-0.45, 4], [-0.58 + 0.45, p + 0.05],
  ].map(([x, z]) => new Vector2(x, z));
  parts.add(film.aluminium, plate({
    outer: { points: roughen(outline, 0.011, 0.005, 12), smooth: true }, bottom: SUBSTRATE, top: -HALF_BARRIER, bevel: 0.0018, texel: 1,
  }));
  parts.add(film.aluminium, topElectrode());

  // Oksida asli bening dan tak kasatmata dari atas; warnanya hanya penanda pada bidang irisan.
  const oxide = new MeshStandardMaterial({ name: 'oksida', color: 0xe07f36, metalness: 0, roughness: 0.5, emissive: 0xe07f36, emissiveIntensity: 0.22 });
  const band = new BufferGeometry();
  const [x0, x1, y] = [CUT.left, CUT.right, HALF_BARRIER];
  band.setAttribute('position', new BufferAttribute(new Float32Array([x0, -y, 0.00005, x1, -y, 0.00005, x1, y, 0.00005, x0, y, 0.00005]), 3));
  band.setAttribute('normal', new BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), 3));
  band.setAttribute('uv', new BufferAttribute(new Float32Array(8), 2));
  band.setIndex([0, 1, 2, 0, 2, 3]);
  parts.add(oxide, band);

  const section = new MeshStandardMaterial({ name: 'irisan', vertexColors: true, metalness: 0.55, roughness: 0.5 });
  parts.add(section,
    mergeGeometries([
      cutFace(CUT.left, CUT.right, SUBSTRATE, -HALF_BARRIER, 31, new Color(0x7288ad)),
      cutFace(-HALF_TOP + 0.001, HALF_TOP - 0.001, HALF_BARRIER, HALF_BARRIER + FILM.top - 0.002, 57, new Color(0xa39d90)),
    ])!);
  const group = parts.build();
  group.name = 'sambungan';
  for (const child of group.children) if (child instanceof Mesh && child.material === film.silicon) child.castShadow = false;
  return group;
}
