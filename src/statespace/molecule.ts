import {
  AdditiveBlending, BoxGeometry, DataTexture, DataUtils, FrontSide, Group, HalfFloatType, LinearFilter, Mesh, MeshPhysicalMaterial, PlaneGeometry,
  RedFormat, ShaderMaterial, SphereGeometry, Vector3,
} from 'three';
import { BOHR_PER_ANGSTROM, type GaussianCloud } from '../quantum/algorithms/hydrogen';

const WIDTH = 224;
const HEIGHT = 112;
/** Setengah lebar dan jari-jari daerah gambar, bohr. */
const HALF = 5.4;
const RADIUS = 3.4;
/** Satuan dunia per bohr. */
export const MOLECULE_SCALE = 1.35;

const COMMON = /* glsl */ `
precision highp float;
uniform highp sampler2D density;
float rho(vec3 p) {
  vec2 uv = vec2(p.x / ${(HALF * 2).toFixed(2)} + 0.5, length(p.yz) / ${RADIUS.toFixed(2)});
  if (uv.x <= 0.0 || uv.x >= 1.0 || uv.y >= 1.0) return 0.0;
  return texture2D(density, uv).r;
}`;

/**
 * Awan elektron H2 dari fungsi gelombang yang sedang dihitung. Kerapatannya simetris
 * terhadap sumbu molekul, jadi cukup disimpan sebagai tekstur dua dimensi.
 */
export class MoleculeCloud {
  readonly group = new Group();
  private readonly texture: DataTexture;
  private readonly data = new Uint16Array(WIDTH * HEIGHT);
  private readonly nuclei: Mesh[];
  private readonly cloud: ShaderMaterial;

  constructor() {
    this.texture = new DataTexture(this.data, WIDTH, HEIGHT, RedFormat, HalfFloatType);
    this.texture.minFilter = LinearFilter;
    this.texture.magFilter = LinearFilter;
    this.cloud = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: FrontSide,
      uniforms: { density: { value: this.texture } },
      vertexShader: /* glsl */ `
        varying vec3 vOrigin; varying vec3 vRay;
        void main() {
          vOrigin = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
          vRay = position - vOrigin;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        ${COMMON}
        varying vec3 vOrigin; varying vec3 vRay;
        vec3 gradient(vec3 p) {
          const float h = 0.05;
          return vec3(rho(p + vec3(h, 0, 0)) - rho(p - vec3(h, 0, 0)), rho(p + vec3(0, h, 0)) - rho(p - vec3(0, h, 0)), rho(p + vec3(0, 0, h)) - rho(p - vec3(0, 0, h)));
        }
        void main() {
          vec3 dir = normalize(vRay);
          // Batasi ke elipsoid pembungkus awan, jadi piksel dan langkah kosong tidak dihitung.
          vec3 size = vec3(${HALF.toFixed(2)}, ${RADIUS.toFixed(2)}, ${RADIUS.toFixed(2)});
          vec3 o = vOrigin / size;
          vec3 d = dir / size;
          float qa = dot(d, d);
          float qb = dot(o, d);
          float disc = qb * qb - qa * (dot(o, o) - 1.0);
          if (disc <= 0.0) discard;
          float root = sqrt(disc);
          float near = max((-qb - root) / qa, 0.0);
          float far = (-qb + root) / qa;
          if (far <= near) discard;
          const int STEPS = 40;
          float stepSize = (far - near) / float(STEPS);
          float jitter = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
          float t = near + stepSize * jitter;
          float previous = 0.0;
          vec3 color = vec3(0.0);
          float through = 1.0;
          for (int i = 0; i < STEPS; i++) {
            vec3 p = vOrigin + dir * t;
            float value = rho(p);
            // Cahaya awan sebanding dengan kerapatan elektron.
            vec3 tint = mix(vec3(0.07, 0.18, 0.46), vec3(1.0, 0.6, 0.2), smoothstep(0.015, 0.26, value));
            color += through * tint * value * stepSize * 1.55;
            through *= exp(-value * stepSize * 0.55);
            // Kulit permukaan pada tiga nilai kerapatan tetap: 0,02 - 0,08 - 0,22 elektron per bohr^3.
            if (max(previous, value) > 0.02) for (int k = 0; k < 3; k++) {
              float level = k == 0 ? 0.02 : k == 1 ? 0.08 : 0.22;
              if ((previous - level) * (value - level) < 0.0) {
                float s = (level - previous) / (value - previous);
                vec3 hit = p - dir * stepSize * (1.0 - s);
                vec3 n = normalize(gradient(hit) + 1e-9);
                float facing = abs(dot(n, dir));
                float rim = pow(1.0 - facing, 2.6);
                vec3 light = normalize(vec3(-0.55, 0.75, 0.6));
                float spec = pow(max(0.0, dot(reflect(dir, -n * sign(dot(n, -dir))), light)), 42.0);
                vec3 shell = mix(vec3(0.3, 0.55, 1.0), vec3(1.0, 0.72, 0.36), float(k) * 0.5);
                float opacity = (0.025 + 0.55 * rim) * (k == 0 ? 0.6 : 0.85);
                color += through * (shell * opacity * 0.95 + spec * 0.4);
                through *= 1.0 - opacity * 0.5;
              }
            }
            if (through < 0.02) break;
            previous = value;
            t += stepSize;
          }
          gl_FragColor = vec4(color, 1.0 - through);
        }`,
    });
    // Warna sudah dikalikan alfa di shader.
    this.cloud.premultipliedAlpha = true;
    const box = new Mesh(new BoxGeometry(HALF * 2, RADIUS * 2, RADIUS * 2), this.cloud);
    box.renderOrder = 3;

    const core = new MeshPhysicalMaterial({ color: 0xffffff, emissive: 0xffe2b0, emissiveIntensity: 1.6, roughness: 0.3 });
    this.nuclei = [0, 1].map(() => new Mesh(new SphereGeometry(0.085, 32, 24), core));

    const contours = new Mesh(new PlaneGeometry(HALF * 2, RADIUS * 2).rotateX(-Math.PI / 2), new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: { density: { value: this.texture } },
      vertexShader: 'varying vec3 vPoint; void main() { vPoint = vec3(position.x, 0.0, position.z); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        ${COMMON}
        varying vec3 vPoint;
        void main() {
          float value = rho(vPoint);
          // Garis kontur berjarak dua kali lipat, seperti peta topografi.
          float level = log2(max(value, 1e-5) / 0.0025);
          float width = fwidth(level);
          float line = 1.0 - smoothstep(0.6, 1.5, abs(fract(level + 0.5) - 0.5) / max(width, 1e-5));
          vec3 tint = mix(vec3(0.2, 0.42, 0.8), vec3(1.0, 0.65, 0.28), smoothstep(1.0, 7.0, level));
          gl_FragColor = vec4(tint * line * step(0.0, level) * 0.5, 1.0);
        }`,
    }));
    contours.position.y = -RADIUS + 0.02;
    contours.renderOrder = 2;
    this.group.add(box, ...this.nuclei, contours);
    this.group.scale.setScalar(MOLECULE_SCALE);
    this.group.position.y = RADIUS * MOLECULE_SCALE;
  }

  update(cloud: GaussianCloud, bondAngstrom: number): void {
    const half = (bondAngstrom * BOHR_PER_ANGSTROM) / 2;
    for (let row = 0; row < HEIGHT; row++) {
      const r2 = (((row + 0.5) / HEIGHT) * RADIUS) ** 2;
      for (let column = 0; column < WIDTH; column++) {
        const x = ((column + 0.5) / WIDTH - 0.5) * HALF * 2;
        let sum = 0;
        for (const [weight, exponent, center] of cloud.terms) {
          const power = exponent * (r2 + (x - center) ** 2);
          if (power < 18) sum += weight * Math.exp(-power);
        }
        this.data[row * WIDTH + column] = DataUtils.toHalfFloat(sum);
      }
    }
    this.texture.needsUpdate = true;
    this.nuclei[0].position.set(-half, 0, 0);
    this.nuclei[1].position.set(half, 0, 0);
  }

  /** Posisi inti dalam satuan dunia. */
  nucleus(index: 0 | 1, out = new Vector3()): Vector3 {
    return out.copy(this.nuclei[index].position).multiplyScalar(MOLECULE_SCALE).add(this.group.position);
  }
}
