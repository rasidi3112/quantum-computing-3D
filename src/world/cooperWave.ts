import { DoubleSide, Mesh, PlaneGeometry, ShaderMaterial } from 'three';
import { PHASE_GLSL } from '../statespace/phase';

/**
 * Gelombang pasangan Cooper di sekitar penghalang (ilustrasi). Tinggi lembaran = besar
 * gelombang, warna = fasenya. Peluruhan di dalam oksida diperlunak supaya terlihat.
 */
export class CooperWave {
  readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>;

  constructor() {
    const material = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      uniforms: { difference: { value: Math.PI / 2 }, opacity: { value: 0 } },
      vertexShader: /* glsl */ `
        uniform float difference;
        varying vec2 vWave; varying vec3 vNormalView; varying vec2 vPlace;
        vec2 wave(float y) {
          const float HALF = 0.75; const float DECAY = 1.55;
          vec2 below = vec2(1.0, 0.0) * exp(-DECAY * max(0.0, y + HALF));
          vec2 above = vec2(cos(difference), sin(difference)) * exp(-DECAY * max(0.0, HALF - y));
          if (y < -HALF) return vec2(1.0, 0.0) + (above - above * step(y, -HALF));
          if (y > HALF) return vec2(cos(difference), sin(difference));
          return below + above;
        }
        void main() {
          float h = 0.02;
          vec2 here = wave(position.y);
          float rise = (min(1.0, length(wave(position.y + h))) - min(1.0, length(wave(position.y - h)))) / (2.0 * h);
          vWave = here; vPlace = position.xy;
          vec3 p = vec3(position.xy, 0.55 + 1.75 * min(1.0, length(here)));
          vNormalView = normalize(normalMatrix * normalize(vec3(0.0, -1.75 * rise, 1.0)));
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        ${PHASE_GLSL}
        uniform float opacity;
        varying vec2 vWave; varying vec3 vNormalView; varying vec2 vPlace;
        void main() {
          vec3 n = normalize(vNormalView);
          vec3 tint = phaseColor(atan(vWave.y, vWave.x));
          float light = 0.42 + 0.75 * abs(dot(n, normalize(vec3(-0.35, 0.55, 0.75))));
          vec2 rows = abs(fract(vPlace * vec2(1.0, 2.0)) - 0.5) / fwidth(vPlace * vec2(1.0, 2.0));
          float line = 1.0 - smoothstep(0.5, 1.4, min(rows.x, rows.y));
          float edge = smoothstep(3.4, 2.7, abs(vPlace.x)) * smoothstep(4.6, 3.6, abs(vPlace.y));
          gl_FragColor = vec4(tint * (light + 0.65 * line), opacity * edge * (0.66 + 0.3 * line));
        }`,
    });
    this.mesh = new Mesh(new PlaneGeometry(6.8, 9.2, 1, 240), material);
    this.mesh.renderOrder = 9;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  set difference(value: number) {
    this.mesh.material.uniforms.difference.value = value;
  }

  set opacity(value: number) {
    this.mesh.material.uniforms.opacity.value = value;
    this.mesh.visible = value > 0.01;
  }
}
