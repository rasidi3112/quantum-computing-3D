import { BoxGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, PlaneGeometry, Quaternion, Vector2, Vector3 } from 'three';
import { Assembly, at, StripBuilder, TubeBuilder } from '../engine/geometry';
import { painted } from '../engine/textures';
import { chipLines, CPW, POCKET, QUBITS, TARGET } from './chipLayout';
import { CHIP } from './dimensions';
import type { FilmMaterials } from './filmMaterials';

/** Chip 16 transmon dalam milimeter; titik nol lokal = sambungan qubit tujuan. */
export function buildChip(film: FilmMaterials): Group {
  const offset = new Vector2(-TARGET.x, -TARGET.z);
  const group = new Group();
  group.name = 'chip';
  const parts = new Assembly();
  const lines = chipLines().map((line) => ({ ...line, path: line.path.map((p) => p.clone().add(offset)) }));
  const { width, depth, thickness } = CHIP;

  parts.add(film.dieSide, new BoxGeometry(width, thickness, depth), at(offset.x, -thickness / 2 - 0.0012, offset.y));

  // Bidang tanah superkonduktor dengan jendela untuk qubit tujuan (diisi lapisan skala berikutnya)
  const corner = (sx: number, sz: number, w: number, d: number, x: number, z: number): Vector2 => new Vector2(x + (sx * w) / 2, z + (sz * d) / 2);
  const box = (w: number, d: number, x: number, z: number): Vector2[] => [corner(-1, -1, w, d, x, z), corner(1, -1, w, d, x, z), corner(1, 1, w, d, x, z), corner(-1, 1, w, d, x, z)];
  const ground = new StripBuilder().polygon(box(width - 0.24, depth - 0.24, offset.x, offset.y), [box(POCKET.size, POCKET.size, 0, 0)]);
  parts.add(film.ground, ground.build());

  const margin = new StripBuilder();
  const etched = new StripBuilder();
  const metal = new StripBuilder();
  for (const { path } of lines) {
    margin.add(path, CPW.center + 2 * CPW.gap + 0.05);
    etched.add(path, CPW.center + 2 * CPW.gap);
    metal.add(path, CPW.center);
  }
  // Celah penggandeng di ujung resonator baca
  for (const line of lines) {
    if (line.kind !== 'feed') continue;
    const [start] = line.path;
    etched.rect(start.x, start.y, CPW.center + 2 * CPW.gap, 0.05);
    metal.rect(start.x, start.y + Math.sign(start.y - offset.y) * 0.014, 0.05, 0.012);
  }
  for (const q of QUBITS) {
    const x = q.x + offset.x;
    const z = q.z + offset.y;
    if (q !== TARGET) {
      etched.rect(x, z, POCKET.size, POCKET.size, 0.02);
      for (const s of [-1, 1]) {
        metal.rect(x, z + s * (POCKET.padGap + POCKET.padHeight) / 2, POCKET.padWidth, POCKET.padHeight, 0.014);
        metal.add([new Vector2(x, z + s * 0.017), new Vector2(x, z)], (t) => 0.007 * (1 - t) + 0.0012);
        for (const d of [-1, 1]) {
          metal.rect(x + d * (POCKET.padWidth - POCKET.couplerWidth) / 2, z + s * POCKET.couplerOffset, POCKET.couplerWidth, POCKET.couplerHeight, 0.006);
        }
      }
    }
    // Landasan kawat di tepi chip
    const edge = z + q.outward * (depth / 2 - 0.5 - Math.abs(q.z));
    const taper = [new Vector2(x, edge - q.outward * 0.25), new Vector2(x, edge)];
    margin.rect(x, edge + q.outward * 0.06, 0.62, 0.66, 0.03);
    etched.add(taper, (t) => 0.03 + 0.43 * t);
    etched.rect(x, edge + q.outward * 0.14, 0.46, 0.34, 0.02);
    metal.add(taper, (t) => 0.014 + 0.226 * t);
    metal.rect(x, edge + q.outward * 0.11, 0.24, 0.24, 0.015);
  }
  // Saluran penghubung yang masuk ke kantong qubit selain tujuan
  for (const line of lines) {
    for (const end of [line.path[0], line.path[line.path.length - 1]]) {
      for (const q of QUBITS) {
        if (q === TARGET) continue;
        const dx = end.x - (q.x + offset.x);
        const dz = end.y - (q.z + offset.y);
        if (Math.abs(Math.abs(dx) - POCKET.size / 2) < 1e-6 && Math.abs(dz) < 0.2) {
          metal.add([end, new Vector2(q.x + offset.x + Math.sign(dx) * (POCKET.padWidth / 2 - 0.01), end.y)], CPW.center);
        }
      }
    }
  }
  parts.add(film.margin, margin.build());
  parts.add(film.etched, etched.build());
  parts.add(film.line, metal.build());
  parts.add(film.wire, wirebonds(offset));
  group.add(parts.build(), airbridges(lines, film), engraving(offset));
  group.traverse((o) => {
    // Film setipis ini tidak menghasilkan bayangan yang terlihat.
    if (o instanceof Mesh && (o.material as MeshStandardMaterial).polygonOffset) o.castShadow = false;
  });
  return group;
}

/** Kawat aluminium 25 mikrometer dari tepi chip ke papan sirkuit. */
function wirebonds(offset: Vector2) {
  const wires = new TubeBuilder();
  const bond = (from: Vector2, to: Vector2, height: number): void => {
    const path = Array.from({ length: 13 }, (_, i) => {
      const t = i / 12;
      const lift = Math.sin(Math.PI * Math.min(1, t * 1.18) ** 0.8) * (1 - t * 0.12);
      return new Vector3(from.x + (to.x - from.x) * t + offset.x, 0.012 + Math.max(0, lift) * height * (t < 1 ? 1 : 0), from.y + (to.y - from.y) * t + offset.y);
    });
    wires.add(path, 0.0125, 6);
  };
  const [hx, hz] = [CHIP.width / 2, CHIP.depth / 2];
  for (const side of [-1, 1]) {
    for (let x = -hx + 0.35; x <= hx - 0.34; x += 0.2) {
      const near = QUBITS.some((q) => Math.abs(q.x - x) < 0.4);
      if (!near) bond(new Vector2(x, side * (hz - 0.24)), new Vector2(x + 0.02, side * (hz + 0.62)), 0.3);
    }
    for (let z = -hz + 0.4; z <= hz - 0.39; z += 0.2) bond(new Vector2(side * (hx - 0.24), z), new Vector2(side * (hx + 0.66), z + 0.015), 0.3);
  }
  for (const q of QUBITS) {
    for (const k of [-1, 0, 1]) bond(new Vector2(q.x + k * 0.07, q.outward * (hz - 0.36)), new Vector2(q.x + k * 0.09, q.outward * (hz + 0.5)), 0.24);
  }
  return wires.build();
}

/** Jembatan udara yang menyatukan bidang tanah di kedua sisi pandu gelombang. */
function airbridges(lines: readonly { path: readonly Vector2[] }[], film: FilmMaterials): InstancedMesh {
  const span = CPW.center + 2 * CPW.gap + 0.022;
  const strap = new StripBuilder();
  strap.add(Array.from({ length: 13 }, (_, i) => new Vector2((i / 12 - 0.5) * span, 0)), 0.011);
  const geometry = strap.build();
  const position = geometry.getAttribute('position');
  for (let i = 0; i < position.count; i++) {
    const t = Math.abs(position.getX(i)) / (span / 2);
    position.setY(i, 0.0062 * Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.25) / 0.75) ** 2)) + 0.0002);
  }
  geometry.computeVertexNormals();
  const matrices: Matrix4[] = [];
  for (const { path } of lines) {
    let travelled = 0.16;
    for (let i = 1; i < path.length; i++) {
      const [a, b] = [path[i - 1], path[i]];
      const length = a.distanceTo(b);
      if (length < 0.12) {
        travelled += length;
        continue;
      }
      for (let s = Math.max(0.06, 0.3 - travelled); s < length - 0.05; s += 0.3) {
        const p = a.clone().lerp(b, s / length);
        const angle = Math.atan2(b.y - a.y, b.x - a.x) + Math.PI / 2;
        matrices.push(new Matrix4().compose(new Vector3(p.x, 0, p.y), new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), -angle), new Vector3(1, 1, 1)));
        travelled = length - s;
      }
    }
  }
  const material = film.wire.clone();
  material.side = 2;
  const mesh = new InstancedMesh(geometry, material, matrices.length);
  matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function engraving(offset: Vector2): Mesh {
  const mask = painted(1024, 128, (g) => {
    g.fillStyle = '#000';
    g.fillRect(0, 0, 1024, 128);
    g.fillStyle = '#fff';
    g.font = '600 78px "Helvetica Neue", Arial, sans-serif';
    g.textBaseline = 'middle';
    g.fillText('16Q · Nb / Si', 12, 68);
  });
  const material = new MeshStandardMaterial({ color: 0xf0f4fa, metalness: 1, roughness: 0.25, alphaMap: mask, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -16 });
  const mesh = new Mesh(new PlaneGeometry(2.6, 0.325).rotateX(-Math.PI / 2), material);
  mesh.position.set(offset.x + CHIP.width / 2 - 1.75, 0, offset.y + CHIP.depth / 2 - 0.42);
  return mesh;
}
