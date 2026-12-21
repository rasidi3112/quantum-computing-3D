import {
  FloatType, GLSL3, HalfFloatType, Mesh, BufferAttribute, BufferGeometry, LinearFilter, NearestFilter,
  NoBlending, OrthographicCamera, RawShaderMaterial, WebGLRenderTarget, type Texture, type WebGLRenderer,
} from 'three';
import { smoothstep } from './math';

const VERTEX = /* glsl */ `
precision highp float;
in vec3 position;
out vec2 vUv;
void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 1.0, 1.0); }`;

const FRAGMENT = /* glsl */ `
precision highp float;
uniform sampler2D current;
uniform sampler2D history;
uniform sampler2D frozen;
uniform float weight;
uniform float fade;
in vec2 vUv;
out vec4 color;
void main() {
  // Batasi kilau ekstrem supaya satu sampel tidak meninggalkan bintik terang.
  vec3 now = min(texture(current, vUv).rgb, vec3(24.0));
  vec3 result = weight >= 1.0 ? now : mix(texture(history, vUv).rgb, now, weight);
  if (fade > 0.0) result = mix(result, texture(frozen, vUv).rgb, fade);
  color = vec4(result, 1.0);
}`;

/**
 * Akumulasi progresif: selama kamera diam, tiap bingkai digambar dengan sedikit geseran
 * piksel, bukaan lensa, dan posisi lampu, lalu dirata-ratakan. Hasilnya menuju gambar
 * dengan anti-alias, blur lensa, dan bayangan lembut yang benar secara optik.
 */
export class Accumulator {
  /** Banyaknya sampel yang sudah terkumpul; 0 berarti mulai dari awal. */
  samples = 0;
  private read: WebGLRenderTarget;
  private write: WebGLRenderTarget;
  private readonly frozen: WebGLRenderTarget;
  private fade = 0;
  private readonly material: RawShaderMaterial;
  private readonly quad: Mesh;
  private readonly camera = new OrthographicCamera();

  constructor(renderer: WebGLRenderer) {
    // Presisi penuh mencegah gradien gelap bergaris setelah ratusan sampel.
    const type = renderer.extensions.has('EXT_color_buffer_float') ? FloatType : HalfFloatType;
    const linear = renderer.extensions.has('OES_texture_float_linear') || type === HalfFloatType;
    const filter = linear ? LinearFilter : NearestFilter;
    this.read = new WebGLRenderTarget(1, 1, { depthBuffer: false, minFilter: filter, magFilter: filter, type });
    this.write = this.read.clone();
    this.frozen = new WebGLRenderTarget(1, 1, { depthBuffer: false, type: HalfFloatType });
    this.material = new RawShaderMaterial({
      glslVersion: GLSL3,
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: {
        current: { value: null as Texture | null },
        history: { value: null as Texture | null },
        frozen: { value: null as Texture | null },
        weight: { value: 1 },
        fade: { value: 0 },
      },
      depthTest: false,
      depthWrite: false,
      blending: NoBlending,
    });
    const triangle = new BufferGeometry();
    triangle.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.quad = new Mesh(triangle, this.material);
    this.quad.frustumCulled = false;
  }

  /** Bekukan gambar terakhir (`latest`) lalu larutkan perlahan ke adegan baru. */
  beginDissolve(renderer: WebGLRenderer, latest: Texture): void {
    const { uniforms } = this.material;
    uniforms.current.value = latest;
    uniforms.weight.value = 1;
    uniforms.fade.value = 0;
    renderer.setRenderTarget(this.frozen);
    renderer.render(this.quad, this.camera);
    this.samples = 0;
    this.fade = 1;
  }

  get dissolving(): boolean {
    return this.fade > 0;
  }

  /**
   * Campurkan bingkai baru ke riwayat. `minimumWeight` > 0 menjadikannya rata-rata berjalan,
   * untuk adegan yang punya gerak halus terus-menerus.
   */
  blend(renderer: WebGLRenderer, input: Texture, minimumWeight: number, dt: number): WebGLRenderTarget {
    const { uniforms } = this.material;
    this.fade = Math.max(0, this.fade - dt / 0.7);
    uniforms.current.value = input;
    uniforms.history.value = this.read.texture;
    uniforms.frozen.value = this.frozen.texture;
    uniforms.weight.value = this.samples === 0 ? 1 : Math.max(minimumWeight, 1 / (this.samples + 1));
    uniforms.fade.value = smoothstep(0, 1, this.fade);
    renderer.setRenderTarget(this.write);
    renderer.render(this.quad, this.camera);
    [this.read, this.write] = [this.write, this.read];
    // Selama larutan berjalan, riwayat tercampur gambar lama sehingga tidak boleh dipakai.
    this.samples = this.fade > 0 ? 0 : this.samples + 1;
    return this.read;
  }

  setSize(width: number, height: number): void {
    for (const target of [this.read, this.write, this.frozen]) target.setSize(width, height);
    this.samples = 0;
    this.fade = 0;
  }
}
