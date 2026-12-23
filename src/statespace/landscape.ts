import {
  BufferAttribute, Color, Group, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, PlaneGeometry, SphereGeometry, Vector3,
} from 'three';
import { TubeBuilder } from '../engine/geometry';

export interface LandscapeData {
  readonly columns: number;
  readonly rows: number;
  readonly values: Float32Array;
  readonly gammaMax: number;
  readonly betaMax: number;
}

export const LANDSCAPE_SIZE = { width: 10.4, depth: 6.6, height: 2.9 } as const;

/** Lanskap nilai harapan <C>(gamma, beta): setiap titik adalah satu simulasi sirkuit. */
export class EnergyLandscape {
  readonly group = new Group();
  private surface: Mesh<PlaneGeometry, MeshPhysicalMaterial> | null = null;
  private trail: Mesh | null = null;
  private readonly marker: Mesh;
  private data: LandscapeData | null = null;
  private range = { low: 0, high: 1 };

  constructor() {
    this.marker = new Mesh(new SphereGeometry(0.13, 40, 28), new MeshPhysicalMaterial({ color: 0xffffff, emissive: 0xffd9a0, emissiveIntensity: 2.4, roughness: 0.2 }));
    this.marker.castShadow = true;
    this.group.add(this.marker);
  }

  setData(data: LandscapeData): void {
    this.data = data;
    const { columns, rows, values } = data;
    let low = Infinity;
    let high = -Infinity;
    for (const v of values) {
      low = Math.min(low, v);
      high = Math.max(high, v);
    }
    this.range = { low, high };
    if (this.surface) {
      this.group.remove(this.surface);
      this.surface.geometry.dispose();
      this.surface.material.dispose();
    }
    const { width, depth, height } = LANDSCAPE_SIZE;
    const geometry = new PlaneGeometry(width, depth, columns - 1, rows - 1).rotateX(-Math.PI / 2);
    const position = geometry.getAttribute('position') as BufferAttribute;
    const colors = new Float32Array(position.count * 3);
    const ramp = [0x122a4e, 0x1f5f8f, 0x4c9a9c, 0xd9a95a, 0xffd792].map((c) => new Color(c));
    const mixed = new Color();
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < columns; c++) {
        const i = r * columns + c;
        const t = (values[i] - low) / (high - low || 1);
        position.setY(i, 0.06 + t * height);
        const k = Math.min(ramp.length - 2, Math.floor(t * (ramp.length - 1)));
        mixed.copy(ramp[k]).lerp(ramp[k + 1], t * (ramp.length - 1) - k);
        colors.set([mixed.r, mixed.g, mixed.b], i * 3);
      }
    }
    geometry.setAttribute('color', new BufferAttribute(colors, 3));
    geometry.computeVertexNormals();
    const material = new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.12, clearcoat: 0.45, clearcoatRoughness: 0.25, side: 2 });
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying float vLift;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLift = position.y;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vLift;')
        .replace('#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
          {
            float level = (vLift - 0.06) / ${height.toFixed(2)} * 14.0;
            float line = 1.0 - smoothstep(0.5, 1.4, abs(fract(level + 0.5) - 0.5) / max(fwidth(level), 1e-5));
            totalEmissiveRadiance += vColor.rgb * (0.05 + 0.75 * line);
          }`);
    };
    this.surface = new Mesh(geometry, material);
    this.surface.castShadow = true;
    this.surface.receiveShadow = true;
    this.group.add(this.surface);
  }

  /** Titik permukaan untuk sepasang sudut. */
  pointAt(gamma: number, beta: number, value: number, out = new Vector3()): Vector3 {
    const { data, range } = this;
    if (!data) return out;
    const { width, depth, height } = LANDSCAPE_SIZE;
    return out.set((gamma / data.gammaMax - 0.5) * width, 0.06 + ((value - range.low) / (range.high - range.low || 1)) * height, (beta / data.betaMax - 0.5) * depth);
  }

  /** Jejak pendakian sampai langkah tertentu, dengan bola di ujungnya. */
  setPath(points: readonly Vector3[]): void {
    if (this.trail) {
      this.group.remove(this.trail);
      this.trail.geometry.dispose();
      this.trail = null;
    }
    const last = points[points.length - 1];
    this.marker.visible = Boolean(last);
    if (last) this.marker.position.copy(last).add(new Vector3(0, 0.13, 0));
    if (points.length < 2) return;
    const lifted = points.map((p) => p.clone().add(new Vector3(0, 0.05, 0)));
    const geometry = new TubeBuilder().add(lifted, 0.032, 10).build();
    this.trail = new Mesh(geometry, new MeshStandardMaterial({ color: 0xffffff, emissive: 0xffe3b8, emissiveIntensity: 1.5, roughness: 0.4 }));
    this.trail.castShadow = true;
    this.group.add(this.trail);
  }
}
