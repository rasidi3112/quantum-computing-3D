import {
  BackSide, Color, DirectionalLight, Mesh, PMREMGenerator, Scene, ShaderMaterial, SphereGeometry, Vector3, Vector4,
  type Texture, type WebGLRenderer,
} from 'three';
import { discSample } from './math';

/** Softbox bertepi lembut pada kubah pantulan. Sudut dalam derajat; azimuth 0 = depan. */
interface Softbox {
  readonly azimuth: number;
  readonly elevation: number;
  readonly width: number;
  readonly height: number;
  readonly feather: number;
  readonly color: number;
  readonly power: number;
}

const SOFTBOXES: readonly Softbox[] = [
  { azimuth: -58, elevation: 26, width: 30, height: 74, feather: 7, color: 0xffe6c8, power: 8.5 },
  { azimuth: 118, elevation: 24, width: 16, height: 96, feather: 5, color: 0xb4d3f7, power: 9 },
  { azimuth: 34, elevation: 14, width: 7, height: 62, feather: 3, color: 0xffffff, power: 4.2 },
  { azimuth: -152, elevation: 22, width: 18, height: 70, feather: 6, color: 0x9cc2ee, power: 4 },
  { azimuth: 0, elevation: 88, width: 400, height: 34, feather: 12, color: 0xfff6ea, power: 3.2 },
  { azimuth: 150, elevation: -52, width: 220, height: 40, feather: 30, color: 0xffcf96, power: 0.28 },
];

/** Lingkungan pantulan buatan: ruang gelap dengan beberapa softbox, seperti foto produk. */
export function createStudioEnvironment(renderer: WebGLRenderer): Texture {
  const rad = Math.PI / 180;
  const material = new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    uniforms: {
      placement: { value: SOFTBOXES.map((b) => new Vector4(b.azimuth * rad, b.elevation * rad, (b.width * rad) / 2, (b.height * rad) / 2)) },
      light: { value: SOFTBOXES.map((b) => {
        const c = new Color(b.color).multiplyScalar(b.power);
        return new Vector4(c.r, c.g, c.b, b.feather * rad);
      }) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDirection;
      void main() { vDirection = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform vec4 placement[${SOFTBOXES.length}];
      uniform vec4 light[${SOFTBOXES.length}];
      varying vec3 vDirection;
      void main() {
        vec3 d = normalize(vDirection);
        float azimuth = atan(d.x, d.z);
        float elevation = asin(clamp(d.y, -1.0, 1.0));
        vec3 sum = mix(vec3(0.012, 0.013, 0.015), vec3(0.05, 0.058, 0.068), smoothstep(-0.25, 0.9, elevation));
        // Sapuan bergradasi: inilah yang dipantulkan permukaan datar, dari gelap di kaki langit ke terang di atas.
        float sweep = pow(smoothstep(0.12, 1.45, elevation), 1.7);
        sum += 0.52 * mix(vec3(0.62, 0.55, 0.47), vec3(0.5, 0.6, 0.74), 0.5 - 0.5 * cos(azimuth - 0.5)) * sweep * (0.62 + 0.38 * cos(azimuth * 2.0 - 0.9));
        for (int i = 0; i < ${SOFTBOXES.length}; i++) {
          float da = abs(mod(azimuth - placement[i].x + 3.14159265, 6.2831853) - 3.14159265) * max(0.25, cos(elevation));
          float de = abs(elevation - placement[i].y);
          float f = light[i].w;
          float mask = smoothstep(f, -f, da - placement[i].z) * smoothstep(f, -f, de - placement[i].w);
          sum += light[i].rgb * mask;
        }
        gl_FragColor = vec4(sum, 1.0);
      }`,
  });
  const dome = new Mesh(new SphereGeometry(10, 64, 40), material);
  const scene = new Scene();
  scene.add(dome);
  const generator = new PMREMGenerator(renderer);
  const target = generator.fromScene(scene, 0);
  generator.dispose();
  dome.geometry.dispose();
  material.dispose();
  return target.texture;
}

/** Lampu utama berbayangan dengan luas permukaan: posisinya digeser tiap sampel akumulasi. */
export class KeyLight {
  readonly light: DirectionalLight;
  private readonly direction = new Vector3();
  private readonly u = new Vector3();
  private readonly v = new Vector3();
  private readonly spread: number;

  constructor(direction: Vector3, color: number, intensity: number, reach: number, spread: number, mapSize = 2048) {
    this.light = new DirectionalLight(color, intensity);
    this.spread = spread;
    const { shadow } = this.light;
    this.light.castShadow = true;
    shadow.mapSize.set(mapSize, mapSize);
    Object.assign(shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 0.5, far: 44 });
    shadow.bias = -0.0006;
    shadow.normalBias = 0.012;
    shadow.radius = 2.2;
    this.aim(direction);
  }

  aim(direction: Vector3): void {
    this.direction.copy(direction).normalize();
    this.u.set(0, 1, 0).cross(this.direction).normalize();
    this.v.crossVectors(this.direction, this.u);
    this.jitter(0);
  }

  jitter(sample: number): void {
    const [a, b] = sample === 0 ? [0, 0] : discSample(sample);
    this.light.position
      .copy(this.direction)
      .addScaledVector(this.u, a * this.spread)
      .addScaledVector(this.v, b * this.spread)
      .multiplyScalar(20);
  }
}
