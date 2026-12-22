import {
  BufferAttribute, BufferGeometry, Group, InstancedMesh, Matrix4, Mesh, Quaternion, ShapeUtils, Vector2, Vector3,
  type Material,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export type Profile = readonly (readonly [radius: number, y: number])[];

/** Matriks dari posisi, arah sumbu-Y lokal, putaran pada sumbu itu, dan skala. */
export function placed(position: Vector3, axis = new Vector3(0, 1, 0), spin = 0, scale = 1): Matrix4 {
  const rotation = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), axis.clone().normalize());
  rotation.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), spin));
  return new Matrix4().compose(position, rotation, new Vector3(scale, scale, scale));
}

export const at = (x: number, y: number, z: number): Matrix4 => new Matrix4().makeTranslation(x, y, z);

class MeshData {
  readonly positions: number[] = [];
  readonly normals: number[] = [];
  readonly uvs: number[] = [];
  readonly indices: number[] = [];

  vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number): number {
    this.positions.push(x, y, z);
    this.normals.push(nx, ny, nz);
    this.uvs.push(u, v);
    return this.positions.length / 3 - 1;
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(this.positions), 3));
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(this.normals), 3));
    geometry.setAttribute('uv', new BufferAttribute(new Float32Array(this.uvs), 2));
    geometry.setIndex(new BufferAttribute(new Uint32Array(this.indices), 1));
    return geometry;
  }
}

/** Kumpulan tabung (kabel, pipa) yang digabung menjadi satu geometri. */
export class TubeBuilder {
  private readonly data = new MeshData();

  add(path: readonly Vector3[], radius: number | ((t: number) => number), sides = 10): this {
    const { data } = this;
    const count = path.length;
    const tangent = new Vector3();
    const previous = new Vector3();
    const normal = new Vector3();
    const binormal = new Vector3();
    const axis = new Vector3();
    let length = 0;
    const base = data.positions.length / 3;
    for (let i = 0; i < count; i++) {
      tangent.subVectors(path[Math.min(i + 1, count - 1)], path[Math.max(i - 1, 0)]).normalize();
      if (i === 0) {
        axis.set(Math.abs(tangent.y) > 0.9 ? 1 : 0, Math.abs(tangent.y) > 0.9 ? 0 : 1, 0);
        normal.crossVectors(axis, tangent).normalize();
      } else {
        // Bingkai transport paralel: penampang tidak terpuntir di sepanjang tikungan.
        axis.crossVectors(previous, tangent);
        const sine = axis.length();
        if (sine > 1e-9) normal.applyAxisAngle(axis.divideScalar(sine), Math.atan2(sine, previous.dot(tangent)));
        length += path[i].distanceTo(path[i - 1]);
      }
      previous.copy(tangent);
      binormal.crossVectors(tangent, normal);
      const r = typeof radius === 'number' ? radius : radius(i / (count - 1));
      for (let k = 0; k <= sides; k++) {
        const angle = (k / sides) * Math.PI * 2;
        const c = Math.cos(angle);
        const s = Math.sin(angle);
        const nx = normal.x * c + binormal.x * s;
        const ny = normal.y * c + binormal.y * s;
        const nz = normal.z * c + binormal.z * s;
        data.vertex(path[i].x + nx * r, path[i].y + ny * r, path[i].z + nz * r, nx, ny, nz, k / sides, length);
      }
    }
    const ring = sides + 1;
    for (let i = 0; i < count - 1; i++) {
      for (let k = 0; k < sides; k++) {
        const a = base + i * ring + k;
        data.indices.push(a, a + 1, a + ring, a + 1, a + ring + 1, a + ring);
      }
    }
    return this;
  }

  build(): BufferGeometry {
    return this.data.build();
  }
}

/** Potong setiap sudut tajam profil bubut; tepi tipis inilah yang menangkap kilau. */
export function chamfered(profile: Profile, size: number): Profile {
  const out: [number, number][] = [];
  profile.forEach((point, i) => {
    const before = profile[i - 1];
    const after = profile[i + 1];
    if (!before || !after || point[0] < 1e-9) {
      out.push([point[0], point[1]]);
      return;
    }
    const a = [before[0] - point[0], before[1] - point[1]];
    const b = [after[0] - point[0], after[1] - point[1]];
    const la = Math.hypot(a[0], a[1]);
    const lb = Math.hypot(b[0], b[1]);
    if ((a[0] * b[0] + a[1] * b[1]) / (la * lb) < -0.98) {
      out.push([point[0], point[1]]);
      return;
    }
    const ca = Math.min(size, la * 0.45);
    const cb = Math.min(size, lb * 0.45);
    out.push([point[0] + (a[0] / la) * ca, point[1] + (a[1] / la) * ca], [point[0] + (b[0] / lb) * cb, point[1] + (b[1] / lb) * cb]);
  });
  return out;
}

/** Benda bubut dari profil (jari-jari, y), dari sumbu bawah ke luar, naik, lalu kembali ke sumbu. */
export function turned(profile: Profile, segments = 48, arc = Math.PI * 2, start = 0): BufferGeometry {
  const data = new MeshData();
  for (let i = 0; i < profile.length - 1; i++) {
    const [r0, y0] = profile[i];
    const [r1, y1] = profile[i + 1];
    const length = Math.hypot(r1 - r0, y1 - y0);
    if (length < 1e-12) continue;
    const nr = (y1 - y0) / length;
    const ny = -(r1 - r0) / length;
    const base = data.positions.length / 3;
    for (let k = 0; k <= segments; k++) {
      const angle = start + (k / segments) * arc;
      const c = Math.cos(angle);
      const s = Math.sin(angle);
      data.vertex(r0 * c, y0, r0 * s, nr * c, ny, nr * s, (k / segments) * 6, y0 * 8);
      data.vertex(r1 * c, y1, r1 * s, nr * c, ny, nr * s, (k / segments) * 6, y1 * 8);
    }
    for (let k = 0; k < segments; k++) {
      const a = base + k * 2;
      data.indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  return data.build();
}

export interface Loop {
  readonly points: readonly Vector2[];
  /** Halus untuk lengkung, tajam untuk poligon bersudut. */
  readonly smooth: boolean;
}

export function circleLoop(x: number, z: number, radius: number, segments: number): Loop {
  const points = Array.from({ length: segments }, (_, i) => {
    const angle = (i / segments) * Math.PI * 2;
    return new Vector2(x + Math.cos(angle) * radius, z + Math.sin(angle) * radius);
  });
  return { points, smooth: true };
}

/** Persegi panjang bersudut bulat yang boleh diputar. */
export function roundedRectLoop(x: number, z: number, width: number, depth: number, radius: number, rotation = 0, arc = 6): Loop {
  const points: Vector2[] = [];
  const corners = [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]] as const;
  for (const [sx, sz, quarter] of corners) {
    for (let i = 0; i <= arc; i++) {
      const angle = (quarter + i / arc) * (Math.PI / 2);
      const px = sx * (width / 2 - radius) + Math.cos(angle) * radius;
      const pz = sz * (depth / 2 - radius) + Math.sin(angle) * radius;
      points.push(new Vector2(x + px * Math.cos(rotation) - pz * Math.sin(rotation), z + px * Math.sin(rotation) + pz * Math.cos(rotation)));
    }
  }
  return { points, smooth: true };
}

export interface PlateOptions {
  readonly outer: Loop;
  readonly holes?: readonly Loop[];
  readonly bottom: number;
  readonly top: number;
  readonly bevel?: number;
  /** Skala UV planar (satuan panjang per ulangan tekstur). */
  readonly texel?: number;
  /** Tambahkan tangen melingkar untuk serat bubut anisotropik. */
  readonly circularGrain?: boolean;
}

/** Pelat datar berlubang dengan tepi yang dibevel dan normal lengkung yang mulus. */
export function plate({ outer, holes = [], bottom, top, bevel = 0, texel = 0.2, circularGrain = false }: PlateOptions): BufferGeometry {
  const data = new MeshData();
  const oriented = [outer, ...holes].map((loop, index) => {
    const ccw = ShapeUtils.area([...loop.points]) > 0;
    const points = ccw === (index === 0) ? [...loop.points] : loop.points.toReversed();
    return { points, smooth: loop.smooth };
  });

  const inset = oriented.map(({ points, smooth }) => {
    const n = points.length;
    // Normal kanan arah jalan selalu menjauhi bahan, untuk tepi luar maupun lubang.
    const edges = points.map((p, i) => {
      const q = points[(i + 1) % n];
      const d = new Vector2(q.x - p.x, q.y - p.y).normalize();
      return new Vector2(d.y, -d.x);
    });
    const miters = points.map((_, i) => {
      const a = edges[(i + n - 1) % n];
      const b = edges[i];
      return new Vector2(a.x + b.x, a.y + b.y).divideScalar(Math.max(0.3, 1 + a.dot(b)));
    });
    const caps = points.map((p, i) => new Vector2(p.x - miters[i].x * bevel, p.y - miters[i].y * bevel));
    const pointNormals = miters.map((m) => m.clone().normalize());

    const bands: [readonly Vector2[], number, readonly Vector2[], number, number][] = bevel > 0
      ? [[caps, top, points, top - bevel, 1], [points, top - bevel, points, bottom + bevel, 0], [points, bottom + bevel, caps, bottom, -1]]
      : [[points, top, points, bottom, 0]];
    for (const [upper, yUpper, lower, yLower, lift] of bands) {
      const k = lift === 0 ? 1 : Math.SQRT1_2;
      const ny = lift * Math.SQRT1_2;
      let along = 0;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const ni = smooth ? pointNormals[i] : edges[i];
        const nj = smooth ? pointNormals[j] : edges[i];
        const next = along + points[i].distanceTo(points[j]);
        const a = data.vertex(lower[i].x, yLower, lower[i].y, ni.x * k, ny, ni.y * k, along / texel, yLower / texel);
        const b = data.vertex(lower[j].x, yLower, lower[j].y, nj.x * k, ny, nj.y * k, next / texel, yLower / texel);
        const c = data.vertex(upper[j].x, yUpper, upper[j].y, nj.x * k, ny, nj.y * k, next / texel, yUpper / texel);
        const d = data.vertex(upper[i].x, yUpper, upper[i].y, ni.x * k, ny, ni.y * k, along / texel, yUpper / texel);
        data.indices.push(a, c, b, a, d, c);
        along = next;
      }
    }
    return caps;
  });

  const triangles = ShapeUtils.triangulateShape(inset[0], inset.slice(1));
  const flat = inset.flat();
  for (const [y, ny] of [[top, 1], [bottom, -1]] as const) {
    const base = data.positions.length / 3;
    for (const p of flat) data.vertex(p.x, y, p.y, 0, ny, 0, p.x / texel, p.y / texel);
    for (const [a, b, c] of triangles) data.indices.push(base + a, base + (ny > 0 ? c : b), base + (ny > 0 ? b : c));
  }

  const geometry = data.build();
  if (circularGrain) {
    const { positions } = data;
    const tangents = new Float32Array((positions.length / 3) * 4);
    for (let i = 0; i < positions.length / 3; i++) {
      const x = positions[i * 3];
      const z = positions[i * 3 + 2];
      const r = Math.hypot(x, z) || 1;
      tangents.set([-z / r, 0, x / r, 1], i * 4);
    }
    geometry.setAttribute('tangent', new BufferAttribute(tangents, 4));
  }
  return geometry;
}

/** Belokkan setiap sudut polyline menjadi busur berjari-jari tetap. */
export function fillet(points: readonly Vector2[], radius: number, segments = 8): Vector2[] {
  const out: Vector2[] = [points[0].clone()];
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i];
    const a = points[i - 1].clone().sub(p);
    const b = points[i + 1].clone().sub(p);
    const la = a.length();
    const lb = b.length();
    a.divideScalar(la);
    b.divideScalar(lb);
    const angle = Math.acos(Math.min(1, Math.max(-1, a.dot(b))));
    if (angle > Math.PI - 1e-3 || angle < 1e-3) {
      out.push(p.clone());
      continue;
    }
    const cut = Math.min(radius / Math.tan(angle / 2), la / 2, lb / 2);
    const r = cut * Math.tan(angle / 2);
    const start = p.clone().addScaledVector(a, cut);
    const center = p.clone().addScaledVector(a.clone().add(b).normalize(), r / Math.sin(angle / 2));
    const from = Math.atan2(start.y - center.y, start.x - center.x);
    const sweep = (Math.PI - angle) * Math.sign(a.x * b.y - a.y * b.x) * -1;
    for (let k = 0; k <= segments; k++) {
      const w = from + (sweep * k) / segments;
      out.push(new Vector2(center.x + Math.cos(w) * r, center.y + Math.sin(w) * r));
    }
  }
  out.push(points[points.length - 1].clone());
  return out;
}

export function polylineLength(points: readonly Vector2[]): number {
  let sum = 0;
  for (let i = 1; i < points.length; i++) sum += points[i].distanceTo(points[i - 1]);
  return sum;
}

/** Pita datar pada bidang XZ; dipakai untuk jalur sirkuit di chip dan papan. */
export class StripBuilder {
  private readonly data = new MeshData();

  add(path: readonly Vector2[], width: number | ((t: number) => number), y = 0): this {
    const { data } = this;
    const n = path.length;
    const base = data.positions.length / 3;
    for (let i = 0; i < n; i++) {
      const before = path[Math.max(0, i - 1)];
      const after = path[Math.min(n - 1, i + 1)];
      const a = new Vector2().subVectors(path[i], before);
      const b = new Vector2().subVectors(after, path[i]);
      if (i === 0) a.copy(b);
      if (i === n - 1) b.copy(a);
      a.normalize();
      b.normalize();
      const miter = new Vector2(-(a.y + b.y), a.x + b.x).divideScalar(Math.max(0.35, 1 + a.dot(b)));
      const half = (typeof width === 'number' ? width : width(i / (n - 1))) / 2;
      data.vertex(path[i].x + miter.x * half, y, path[i].y + miter.y * half, 0, 1, 0, path[i].x + miter.x * half, path[i].y + miter.y * half);
      data.vertex(path[i].x - miter.x * half, y, path[i].y - miter.y * half, 0, 1, 0, path[i].x - miter.x * half, path[i].y - miter.y * half);
    }
    for (let i = 0; i < n - 1; i++) {
      const a = base + i * 2;
      data.indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
    return this;
  }

  /** Bidang datar dari poligon, opsional berlubang. */
  polygon(outer: readonly Vector2[], holes: readonly (readonly Vector2[])[] = [], y = 0): this {
    const { data } = this;
    const contour = ShapeUtils.area([...outer]) > 0 ? [...outer] : outer.toReversed();
    const inner = holes.map((h) => (ShapeUtils.area([...h]) < 0 ? [...h] : h.toReversed()));
    const base = data.positions.length / 3;
    for (const p of [contour, ...inner].flat()) data.vertex(p.x, y, p.y, 0, 1, 0, p.x, p.y);
    for (const [a, b, c] of ShapeUtils.triangulateShape(contour, inner)) data.indices.push(base + a, base + c, base + b);
    return this;
  }

  rect(x: number, z: number, width: number, depth: number, radius = 0, y = 0): this {
    if (radius > 0) return this.polygon(roundedRectLoop(x, z, width, depth, radius).points, [], y);
    const [w, d] = [width / 2, depth / 2];
    return this.polygon([new Vector2(x - w, z - d), new Vector2(x + w, z - d), new Vector2(x + w, z + d), new Vector2(x - w, z + d)], [], y);
  }

  build(): BufferGeometry {
    return this.data.build();
  }
}

/** Kurva Hermite kubik antara dua titik dengan arah masuk dan keluar tertentu. */
export function hermite(p0: Vector3, m0: Vector3, p1: Vector3, m1: Vector3, count: number): Vector3[] {
  return Array.from({ length: count + 1 }, (_, i) => {
    const t = i / count;
    const t2 = t * t;
    const t3 = t2 * t;
    return new Vector3()
      .addScaledVector(p0, 2 * t3 - 3 * t2 + 1)
      .addScaledVector(m0, t3 - 2 * t2 + t)
      .addScaledVector(p1, 3 * t2 - 2 * t3)
      .addScaledVector(m1, t3 - t2);
  });
}

/** Sekrup kepala soket segi enam, kepala di y = 0..height. */
export function capScrew(radius: number, height: number): BufferGeometry {
  const hex: Loop = {
    points: Array.from({ length: 6 }, (_, i) => new Vector2(Math.cos((i * Math.PI) / 3) * radius * 0.56, Math.sin((i * Math.PI) / 3) * radius * 0.56)),
    smooth: false,
  };
  const head = plate({ outer: circleLoop(0, 0, radius, 20), holes: [hex], bottom: 0, top: height, bevel: radius * 0.1 });
  const floor = turned([[0, height * 0.35], [radius * 0.62, height * 0.35], [0, height * 0.36]], 6);
  return mergeGeometries([head, floor])!;
}

/** Geometri bawaan three.js ada yang tanpa indeks; samakan supaya bisa digabung. */
function withIndex(geometry: BufferGeometry): BufferGeometry {
  if (!geometry.index) {
    const count = geometry.getAttribute('position').count;
    geometry.setIndex(new BufferAttribute(Uint32Array.from({ length: count }, (_, i) => i), 1));
  }
  geometry.clearGroups();
  return geometry;
}

/** Bangun banyak bagian statis lalu gabungkan per material supaya jumlah draw call kecil. */
export class Assembly {
  private readonly parts = new Map<Material, BufferGeometry[]>();
  private readonly instances: InstancedMesh[] = [];

  add(material: Material, geometry: BufferGeometry, ...transforms: readonly Matrix4[]): this {
    const list = this.parts.get(material) ?? [];
    this.parts.set(material, list);
    withIndex(geometry);
    if (transforms.length === 0) list.push(geometry);
    for (const transform of transforms) list.push(geometry.clone().applyMatrix4(transform));
    return this;
  }

  /** Bagian berulang dalam jumlah besar (sekrup, konektor). */
  instanced(material: Material, geometry: BufferGeometry, transforms: readonly Matrix4[]): this {
    if (transforms.length === 0) return this;
    const mesh = new InstancedMesh(geometry, material, transforms.length);
    transforms.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.computeBoundingSphere();
    this.instances.push(mesh);
    return this;
  }

  build(): Group {
    const group = new Group();
    for (const [material, geometries] of this.parts) {
      const merged = geometries.length === 1 ? geometries[0] : mergeGeometries(geometries);
      if (!merged) throw new Error(`Atribut geometri tidak seragam untuk material "${material.name}"`);
      if (geometries.length > 1) for (const g of geometries) g.dispose();
      group.add(new Mesh(merged, material));
    }
    for (const mesh of this.instances) group.add(mesh);
    group.traverse((object) => {
      object.castShadow = true;
      object.receiveShadow = true;
    });
    return group;
  }
}
