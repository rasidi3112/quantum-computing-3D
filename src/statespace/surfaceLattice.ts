import {
  Color, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, SphereGeometry, TorusGeometry, Vector2, Vector3,
} from 'three';
import { plate, TubeBuilder } from '../engine/geometry';
import type { SurfaceCode } from '../quantum/algorithms/surfaceCode';

export interface CodeView {
  readonly errors: Uint8Array;
  readonly fired: readonly number[];
  /** Kosong sebelum dekoder dijalankan. */
  readonly correction: Uint8Array | null;
  readonly failed: boolean;
}

const COLORS = {
  data: new Color(0xd9dee6),
  error: new Color(0xff5a3c),
  fixed: new Color(0x5b9cf0),
  tileZ: new Color(0x1f3c5e),
  tileX: new Color(0x2a2d33),
  fired: new Color(0xffb84d),
};

/** Kisi kode permukaan: ubin = pemeriksa, bola = qubit data. */
export class SurfaceLattice {
  readonly group = new Group();
  private code: SurfaceCode | null = null;
  private pitch = 1;
  private data: InstancedMesh<SphereGeometry, MeshPhysicalMaterial> | null = null;
  private tiles: Mesh[] = [];
  private readonly overlay = new Group();

  constructor() {
    this.group.add(this.overlay);
  }

  /** Posisi dunia qubit data atau titik pecahan pada kisi. */
  position(row: number, column: number, y = 0, out = new Vector3()): Vector3 {
    const half = ((this.code?.distance ?? 1) - 1) / 2;
    return out.set((column - half) * this.pitch, y, (row - half) * this.pitch);
  }

  configure(code: SurfaceCode): void {
    this.code = code;
    this.pitch = 7.2 / code.distance;
    for (const tile of this.tiles) {
      this.group.remove(tile);
      tile.geometry.dispose();
      (tile.material as MeshPhysicalMaterial).dispose();
    }
    if (this.data) {
      this.group.remove(this.data);
      this.data.geometry.dispose();
      this.data.material.dispose();
    }
    const gap = this.pitch * 0.045;
    this.tiles = code.checks.map((check) => {
      const corners = check.data.map((q) => new Vector2(q % code.distance, Math.floor(q / code.distance)));
      let outline: Vector2[];
      if (corners.length === 4) {
        const h = 0.5;
        outline = [[-h, -h], [h, -h], [h, h], [-h, h]].map(([x, z]) => new Vector2((check.column + x), (check.row + z)));
      } else {
        // Pemeriksa di tepi hanya menyentuh dua qubit: digambar setengah lingkaran.
        const middle = corners[0].clone().add(corners[1]).multiplyScalar(0.5);
        const outward = new Vector2(check.column, check.row).sub(middle).normalize();
        const along = corners[1].clone().sub(corners[0]).multiplyScalar(0.5);
        outline = Array.from({ length: 21 }, (_, i) => {
          const a = Math.PI * (i / 20);
          return middle.clone().addScaledVector(along, Math.cos(a)).addScaledVector(outward, Math.sin(a) * 0.5);
        });
      }
      const center = outline.reduce((s, p) => s.add(p), new Vector2()).divideScalar(outline.length);
      const half = (code.distance - 1) / 2;
      const points = outline.map((p) => {
        const shrunk = p.clone().lerp(center, 0).sub(center);
        const length = shrunk.length() * this.pitch;
        shrunk.multiplyScalar(this.pitch * Math.max(0, 1 - gap / Math.max(length, 1e-6)));
        return new Vector2((center.x - half) * this.pitch + shrunk.x, (center.y - half) * this.pitch + shrunk.y);
      });
      const material = new MeshPhysicalMaterial({
        color: check.type === 'Z' ? COLORS.tileZ : COLORS.tileX, roughness: 0.35, metalness: 0.25, clearcoat: 0.5, emissive: COLORS.fired, emissiveIntensity: 0,
      });
      const mesh = new Mesh(plate({ outer: { points, smooth: false }, bottom: 0.02, top: 0.13, bevel: 0.03, texel: 1 }), material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.group.add(mesh);
      return mesh;
    });
    const count = code.dataQubits;
    this.data = new InstancedMesh(new SphereGeometry(this.pitch * 0.17, 40, 28), new MeshPhysicalMaterial({ roughness: 0.22, metalness: 0.35, clearcoat: 0.6 }), count);
    this.data.castShadow = true;
    this.data.receiveShadow = true;
    const matrix = new Matrix4();
    const p = new Vector3();
    for (let q = 0; q < count; q++) {
      this.position(Math.floor(q / code.distance), q % code.distance, 0.13 + this.pitch * 0.12, p);
      this.data.setMatrixAt(q, matrix.makeTranslation(p));
      this.data.setColorAt(q, COLORS.data);
    }
    this.data.computeBoundingSphere();
    this.group.add(this.data);
  }

  show(view: CodeView): void {
    const { code, data } = this;
    if (!code || !data) return;
    for (let q = 0; q < code.dataQubits; q++) {
      const wrong = view.errors[q] === 1;
      const corrected = view.correction?.[q] === 1;
      data.setColorAt(q, wrong ? (corrected ? COLORS.fixed : COLORS.error) : corrected ? COLORS.fixed : COLORS.data);
    }
    data.instanceColor!.needsUpdate = true;
    const fired = new Set(view.fired.map((k) => code.detectors[k]));
    code.checks.forEach((check, i) => {
      const material = this.tiles[i].material as MeshPhysicalMaterial;
      material.emissiveIntensity = fired.has(check) && !view.correction ? 1.25 : fired.has(check) ? 0.25 : 0;
    });

    for (const child of [...this.overlay.children]) {
      this.overlay.remove(child);
      if (child instanceof Mesh) {
        child.geometry.dispose();
        (child.material as MeshBasicMaterial).dispose();
      }
    }
    const y = 0.13 + this.pitch * 0.12;
    const glow = (color: Color, strength: number): MeshBasicMaterial => new MeshBasicMaterial({ color: color.clone().multiplyScalar(strength) });
    for (let q = 0; q < code.dataQubits; q++) {
      const at = this.position(Math.floor(q / code.distance), q % code.distance, y);
      if (view.errors[q]) {
        const mark = new Mesh(new TorusGeometry(this.pitch * 0.25, this.pitch * 0.018, 12, 56).rotateX(Math.PI / 2), glow(COLORS.error, 2.4));
        mark.position.copy(at);
        this.overlay.add(mark);
      }
      if (view.correction?.[q]) {
        const mark = new Mesh(new TorusGeometry(this.pitch * 0.32, this.pitch * 0.014, 12, 56).rotateX(Math.PI / 2), glow(COLORS.fixed, 2.4));
        mark.position.copy(at);
        this.overlay.add(mark);
      }
    }
    if (view.correction) {
      // Garis koreksi: jalur yang dipilih dekoder di antara pemeriksa yang menyala
      const tubes = new TubeBuilder();
      let any = false;
      code.detectors.forEach((check) => {
        for (const q of check.data) {
          if (!view.correction![q]) continue;
          const from = this.position(check.row, check.column, 0.2);
          const to = this.position(Math.floor(q / code.distance), q % code.distance, 0.2);
          tubes.add([from, to], this.pitch * 0.022, 8);
          any = true;
        }
      });
      if (any) this.overlay.add(new Mesh(tubes.build(), glow(COLORS.fixed, 1.8)));
      if (view.failed) this.drawLogicalChain(view, glow(COLORS.error, 2.2));
    }
  }

  /** Sisa galat setelah koreksi: rantai yang membentang dari tepi atas ke tepi bawah. */
  private drawLogicalChain(view: CodeView, material: MeshBasicMaterial): void {
    const { code } = this;
    if (!code) return;
    const d = code.distance;
    const left = view.errors.map((e, q) => e ^ (view.correction?.[q] ?? 0));
    const height = 0.13 + this.pitch * 0.34;
    const place = (q: number): Vector3 => this.position(Math.floor(q / d), q % d, height);
    const tubes = new TubeBuilder();
    for (const check of code.detectors) {
      const ends = check.data.filter((q) => left[q] === 1);
      if (ends.length !== 2) continue;
      tubes.add([place(ends[0]), this.position(check.row, check.column, height), place(ends[1])], this.pitch * 0.035, 12);
    }
    for (let c = 0; c < d; c++) {
      if (left[c]) tubes.add([place(c), this.position(-0.62, c, height)], this.pitch * 0.035, 12);
      const bottom = (d - 1) * d + c;
      if (left[bottom]) tubes.add([place(bottom), this.position(d - 0.38, c, height)], this.pitch * 0.035, 12);
    }
    this.overlay.add(new Mesh(tubes.build(), material));
  }

  /** Qubit data terdekat dengan titik di lantai, atau -1. */
  pick(x: number, z: number): number {
    const { code } = this;
    if (!code) return -1;
    const half = (code.distance - 1) / 2;
    const c = Math.round(x / this.pitch + half);
    const r = Math.round(z / this.pitch + half);
    if (c < 0 || r < 0 || c >= code.distance || r >= code.distance) return -1;
    const p = this.position(r, c);
    return Math.hypot(p.x - x, p.z - z) < this.pitch * 0.42 ? r * code.distance + c : -1;
  }
}
