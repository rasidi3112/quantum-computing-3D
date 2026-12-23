import { DoubleSide, Group, Mesh, Plane, Vector3, type MeshStandardMaterial } from 'three';
import { smoothstep } from '../engine/math';
import { chamfered, turned } from '../engine/geometry';
import type { Materials } from '../engine/materials';
import { stageOf, type CryoStage } from './dimensions';

/**
 * Tabung pelindung bersarang: penahan radiasi di tiap tahap suhu dan bejana vakum di luar.
 * Saat mesin bekerja semuanya terpasang, jadi "lampu gantung" emasnya tidak kelihatan.
 */
export class Shields {
  readonly group = new Group();
  private readonly cans: { mesh: Mesh; plane: Plane; top: number; bottom: number }[] = [];
  private progress = 0;
  private target = 0;

  constructor(materials: Materials) {
    const specs: [CryoStage['id'], number, number, MeshStandardMaterial][] = [
      ['still', 0.231, -0.075, materials.gold],
      ['four', 0.257, -0.115, materials.copper],
      ['fifty', 0.287, -0.155, materials.aluminium],
      ['flange', 0.327, -0.205, materials.steelSatin],
    ];
    for (const [id, radius, bottom, base] of specs) {
      const stage = stageOf(id);
      const top = stage.y - stage.thickness / 2;
      const wall = 0.003;
      const geometry = turned(chamfered([
        [0, bottom], [radius, bottom], [radius, top - 0.014], [radius + 0.009, top - 0.014], [radius + 0.009, top],
        [radius - wall, top], [radius - wall, bottom + wall], [0, bottom + wall],
      ], 0.003), 144);
      const plane = new Plane(new Vector3(0, 1, 0), 0);
      const material = base.clone();
      material.side = DoubleSide;
      material.clippingPlanes = [plane];
      material.clipShadows = true;
      const mesh = new Mesh(geometry, material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.group.add(mesh);
      this.cans.push({ mesh, plane, top, bottom });
    }
    this.group.visible = false;
  }

  /** Bagian dalam mesin sudah tertutup dan tidak kelihatan lagi. */
  get covering(): boolean {
    return this.progress > 0.45;
  }

  /** Mengembalikan true selama pelindung masih bergerak. */
  update(closed: boolean, span: number, worldPerMeter: number, focusHeight: number, dt: number): boolean {
    // Pelindung otomatis terbuka saat kamera masuk ke dalam mesin.
    this.target = closed && span > 0.62 ? 1 : 0;
    const before = this.progress;
    const step = dt / 2.4;
    this.progress = this.target > this.progress ? Math.min(this.target, this.progress + step) : Math.max(this.target, this.progress - step * 1.6);
    this.group.visible = this.progress > 0;
    this.cans.forEach(({ mesh, plane, top, bottom }, i) => {
      // Dipasang berurutan dari yang paling dalam.
      const own = smoothstep(i * 0.2, i * 0.2 + 0.4, this.progress);
      const edge = top + (bottom - 0.01 - top) * own;
      plane.constant = -(edge - focusHeight) * worldPerMeter;
      mesh.visible = own > 0.001;
    });
    return this.progress !== before;
  }
}
