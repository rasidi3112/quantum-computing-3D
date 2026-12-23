import {
  BufferAttribute, DataTexture, FloatType, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshDepthMaterial, MeshPhysicalMaterial,
  NearestFilter, RGBADepthPacking, RGBAFormat, Vector2, Vector3, type BufferGeometry, type WebGLProgramParametersWithUniforms,
} from 'three';
import { plate } from '../engine/geometry';
import { damp } from '../engine/math';
import type { StateVector } from '../quantum/state';
import { PHASE_GLSL } from './phase';

export interface FieldLayout {
  readonly columns: number;
  readonly rows: number;
  /** Ukuran total petak dalam satuan dunia. */
  readonly width: number;
  readonly depth: number;
  /** Indeks basis -> (kolom, baris). */
  readonly place: (index: number) => readonly [column: number, row: number];
}

/** `peluang`: tinggi = |a|^2. `amplitudo`: tinggi = bagian riil a, bisa negatif. */
export type FieldMode = 'peluang' | 'amplitudo';

/** Tinggi kolom penuh bawaan, satuan dunia. */
export const FIELD_HEIGHT = 3.1;
const TEXTURE_WIDTH = 256;

/** Tata letak umum: bit rendah menjadi kolom, bit tinggi menjadi baris. */
export function squareLayout(qubits: number): FieldLayout {
  const low = Math.ceil(qubits / 2);
  const columns = 2 ** low;
  const rows = 2 ** (qubits - low);
  const cell = Math.min(1.7, 9.6 / columns);
  return { columns, rows, width: columns * cell, depth: rows * cell, place: (i) => [i & (columns - 1), i >> low] };
}

const VERTEX_HEAD = /* glsl */ `
attribute vec4 cell;
uniform highp sampler2D amplitudes;
uniform float gain;
uniform float signedMode;
uniform float fullHeight;
varying vec3 vTint;
varying float vLevel;
varying float vHeight;
${PHASE_GLSL}
vec4 readAmplitude() {
  int index = int(cell.w + 0.5);
  return texelFetch(amplitudes, ivec2(index % ${TEXTURE_WIDTH}, index / ${TEXTURE_WIDTH}), 0);
}`;

const VERTEX_BODY = /* glsl */ `
vec4 amplitude = readAmplitude();
float probability = dot(amplitude.xy, amplitude.xy);
float level = mix(probability, amplitude.x, signedMode) * gain;
float base = 0.018;
float tall = abs(level) * fullHeight;
bool top = transformed.y > 0.5;
// Bevel tidak ikut meregang: jaraknya dihitung dari puncak kolom.
float bevel = (1.0 - transformed.y) * min(cell.z, 0.35);
float y = top ? base + tall - min(bevel, (base + tall) * 0.5) : 0.0;
if (level < 0.0 && signedMode > 0.5) y = top ? base : -tall;
transformed.y = y;
vHeight = y;
vLevel = clamp(abs(level), 0.0, 1.0);
float phase = probability > 1e-9 ? atan(amplitude.y, amplitude.x) : 0.0;
vTint = mix(vec3(0.16, 0.19, 0.23), phaseColor(phase), smoothstep(0.0, 0.012, vLevel));`;

/** Hamparan amplitudo: satu kolom untuk setiap keadaan basis, langsung dari vektor keadaan. */
export class AmplitudeField {
  readonly group = new Group();
  layout: FieldLayout | null = null;
  /** Peluang (atau amplitudo) yang setara dengan kolom setinggi penuh. */
  fullScale = 1;
  private mesh: Mesh<InstancedBufferGeometry, MeshPhysicalMaterial> | null = null;
  private mirror: Mesh<InstancedBufferGeometry, MeshPhysicalMaterial> | null = null;
  private data = new Float32Array(0);
  private texture: DataTexture | null = null;
  private readonly uniforms = {
    amplitudes: { value: null as DataTexture | null },
    gain: { value: 1 },
    signedMode: { value: 0 },
    fullHeight: { value: FIELD_HEIGHT },
  };

  /** Tinggi kolom penuh pada adegan ini. */
  get height(): number {
    return this.uniforms.fullHeight.value;
  }

  configure(qubits: number, layout: FieldLayout, columnHeight = FIELD_HEIGHT): void {
    this.dispose();
    this.uniforms.fullHeight.value = columnHeight;
    this.layout = layout;
    const count = 2 ** qubits;
    const height = Math.ceil(count / TEXTURE_WIDTH);
    this.data = new Float32Array(TEXTURE_WIDTH * height * 4);
    this.texture = new DataTexture(this.data, TEXTURE_WIDTH, height, RGBAFormat, FloatType);
    this.texture.minFilter = NearestFilter;
    this.texture.magFilter = NearestFilter;
    this.uniforms.amplitudes.value = this.texture;

    const cellX = layout.width / layout.columns;
    const cellZ = layout.depth / layout.rows;
    const fill = count > 600 ? 0.86 : 0.78;
    const half = [(cellX * fill) / 2, (cellZ * fill) / 2];
    const corner = Math.min(...half) * 0.16;
    const outline = {
      points: [[-half[0], -half[1]], [half[0], -half[1]], [half[0], half[1]], [-half[0], half[1]]].map(([x, z]) => new Vector2(x, z)),
      smooth: false,
    };
    // Bevel digambar sebagai 1 satuan di puncak; shader mengubahnya menjadi ukuran tetap.
    const column = plate({ outer: outline, bottom: 0, top: 1, bevel: corner, texel: 1 });
    const position = column.getAttribute('position') as BufferAttribute;
    for (let i = 0; i < position.count; i++) {
      const y = position.getY(i);
      position.setY(i, y > 0.5 ? 1 - (1 - y) / Math.max(corner, 1e-6) * (corner / Math.min(cellX, cellZ, 0.35)) : 0);
    }
    const cells = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      const [c, r] = layout.place(i);
      cells.set([(c + 0.5) * cellX - layout.width / 2, (r + 0.5) * cellZ - layout.depth / 2, Math.min(cellX, cellZ), i], i * 4);
    }
    const geometry = instancedFrom(column, cells);

    const material = new MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.26, metalness: 0.08, clearcoat: 0.7, clearcoatRoughness: 0.18 });
    this.inject(material, false);
    this.mesh = new Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    const depth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
    this.inject(depth, false);
    this.mesh.customDepthMaterial = depth;

    const reflected = new MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0.05 });
    this.inject(reflected, true);
    this.mirror = new Mesh(geometry, reflected);
    this.mirror.scale.y = -1;
    this.mirror.frustumCulled = false;
    this.group.add(this.mesh, this.mirror);
  }

  private inject(material: MeshPhysicalMaterial | MeshDepthMaterial, mirrored: boolean): void {
    material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${VERTEX_HEAD}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERTEX_BODY}\ntransformed.xz += cell.xy;`);
      if (material instanceof MeshDepthMaterial) return;
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vTint;\nvarying float vLevel;\nvarying float vHeight;\nuniform float fullHeight;')
        .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
          diffuseColor.rgb = vTint * ${mirrored ? '0.22' : '0.5'};`)
        .replace('#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
          {
            // Inti kolom menyala makin kuat bila peluangnya makin besar.
            float glow = 0.1 + 0.95 * vLevel;
            float lift = smoothstep(0.0, fullHeight, abs(vHeight));
            totalEmissiveRadiance += vTint * glow * (0.35 + 0.9 * lift)${mirrored ? ' * exp(-abs(vHeight) * 1.5)' : ''};
          }`);
    };
    material.customProgramCacheKey = () => `amplitudo-${mirrored}-${material.type}`;
  }

  /** Salin keadaan ke tekstur dan sesuaikan skala tinggi secara halus. */
  update(state: StateVector, mode: FieldMode, dt: number, snap: boolean): void {
    if (!this.texture || !this.mesh || !this.mirror) return;
    const { data } = this;
    let peak = 0;
    const signed = mode === 'amplitudo';
    for (let i = 0; i < state.size; i++) {
      const re = state.re[i];
      const im = state.im[i];
      data[i * 4] = re;
      data[i * 4 + 1] = im;
      const value = signed ? Math.hypot(re, im) : re * re + im * im;
      if (value > peak) peak = value;
    }
    this.texture.needsUpdate = true;
    // Skala dibulatkan ke atas ke 1-2-5 supaya angka sumbunya mudah dibaca.
    const target = niceCeil(peak);
    this.fullScale = snap ? target : damp(this.fullScale, target, 6, dt);
    if (Math.abs(this.fullScale - target) < target * 0.002) this.fullScale = target;
    this.uniforms.gain.value = 1 / this.fullScale;
    this.uniforms.signedMode.value = signed ? 1 : 0;
    this.mirror.visible = !signed;
  }

  /** Posisi puncak kolom, untuk menempelkan label. */
  topOf(index: number, state: StateVector, mode: FieldMode, out = new Vector3()): Vector3 {
    const { layout } = this;
    if (!layout) return out;
    const [c, r] = layout.place(index);
    const value = mode === 'amplitudo' ? state.re[index] : state.probability(index);
    return out.set(
      ((c + 0.5) / layout.columns - 0.5) * layout.width,
      Math.max(0, value / this.fullScale) * this.height,
      ((r + 0.5) / layout.rows - 0.5) * layout.depth,
    );
  }

  /** Kolom di bawah titik lantai tertentu, atau -1. */
  pick(x: number, z: number, count: number): number {
    const { layout } = this;
    if (!layout) return -1;
    const c = Math.floor((x / layout.width + 0.5) * layout.columns);
    const r = Math.floor((z / layout.depth + 0.5) * layout.rows);
    if (c < 0 || r < 0 || c >= layout.columns || r >= layout.rows) return -1;
    for (let i = 0; i < count; i++) {
      const [pc, pr] = layout.place(i);
      if (pc === c && pr === r) return i;
    }
    return -1;
  }

  private dispose(): void {
    for (const mesh of [this.mesh, this.mirror]) {
      if (!mesh) continue;
      this.group.remove(mesh);
      mesh.geometry.dispose();
      mesh.material.dispose();
      mesh.customDepthMaterial?.dispose();
    }
    this.texture?.dispose();
  }
}

function instancedFrom(source: BufferGeometry, cells: Float32Array): InstancedBufferGeometry {
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', source.getAttribute('position'));
  geometry.setAttribute('normal', source.getAttribute('normal'));
  geometry.setIndex(source.index);
  geometry.setAttribute('cell', new InstancedBufferAttribute(cells, 4));
  geometry.instanceCount = cells.length / 4;
  return geometry;
}

/** Bulatkan ke atas ke 1, 2, atau 5 kali pangkat sepuluh. */
export function niceCeil(value: number): number {
  if (value <= 0) return 1;
  const power = 10 ** Math.floor(Math.log10(value * 0.999));
  for (const step of [1, 2, 5, 10]) if (value <= step * power * 1.001) return step * power;
  return 10 * power;
}
