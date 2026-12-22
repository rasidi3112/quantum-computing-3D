import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Color, Mesh, ShaderMaterial, Vector2, type Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { polylineLength, StripBuilder, TubeBuilder } from '../engine/geometry';
import { PHASE_GLSL } from '../statespace/phase';
import { chipLines, CPW, TARGET } from './chipLayout';
import { COAX_RADIUS } from './dimensions';

/** Satu ruas kabel, titiknya berurutan dari atas ke bawah. */
export interface SignalPath {
  readonly kind: 'masuk' | 'keluar';
  readonly lane: number;
  readonly points: readonly Vector3[];
}

/**
 * Lapisan ilustrasi: pulsa gelombang mikro aslinya tak terlihat dan bergerak mendekati
 * kecepatan cahaya. Di sini ia dibuat bercahaya dan diperlambat miliaran kali.
 */
export class SignalOverlay {
  readonly cables: Mesh;
  readonly resonators: Mesh;
  private readonly time = { value: 0 };

  constructor(paths: readonly SignalPath[]) {
    const pieces: BufferGeometry[] = [];
    for (const { kind, lane, points } of paths) {
      const geometry = new TubeBuilder().add(points, COAX_RADIUS * 1.5, 6).build();
      const count = geometry.getAttribute('position').count;
      const travel = new Float32Array(count * 2);
      const uv = geometry.getAttribute('uv');
      const top = points[0].y;
      for (let i = 0; i < count; i++) {
        // Jarak tempuh dari puncak mesin: tinggi ruas ditambah panjang di dalam ruas.
        const down = 1.3 - top + uv.getY(i);
        travel[i * 2] = (kind === 'masuk' ? down : 3 - down) + lane * 0.137;
        travel[i * 2 + 1] = kind === 'masuk' ? 0 : 1;
      }
      geometry.setAttribute('travel', new BufferAttribute(travel, 2));
      pieces.push(geometry);
    }
    this.cables = new Mesh(mergeGeometries(pieces)!, new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: { time: this.time, warm: { value: new Color(0xffb347) }, cool: { value: new Color(0x5aa6ff) } },
      vertexShader: 'attribute vec2 travel; varying vec2 vTravel; void main() { vTravel = travel; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform float time; uniform vec3 warm; uniform vec3 cool; varying vec2 vTravel;
        void main() {
          float phase = fract((vTravel.x - time * 0.3) / 0.52);
          float pulse = exp(-pow((phase - 0.6) / 0.05, 2.0)) + 0.28 * exp(-pow((phase - 0.47) / 0.11, 2.0));
          vec3 color = mix(warm, cool, vTravel.y);
          gl_FragColor = vec4(color * pulse * 7.0, 1.0);
        }`,
    }));

    // Resonator setengah gelombang: medan listrik terkuat di kedua ujung, nol di tengah.
    const strips: BufferGeometry[] = [];
    chipLines().forEach((line, index) => {
      if (!line.gigahertz) return;
      const path = line.path.map((p) => p.clone().sub(new Vector2(TARGET.x, TARGET.z)));
      const geometry = new StripBuilder().add(path, CPW.center * 1.5).build();
      const total = polylineLength(path);
      const along = new Float32Array((geometry.getAttribute('position').count / 2) * 4);
      let sum = 0;
      path.forEach((p, i) => {
        if (i > 0) sum += p.distanceTo(path[i - 1]);
        along.set([sum / total, index, sum / total, index], i * 4);
      });
      geometry.setAttribute('travel', new BufferAttribute(along, 2));
      strips.push(geometry);
    });
    this.resonators = new Mesh(mergeGeometries(strips)!, new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -6,
      polygonOffsetUnits: -30,
      uniforms: { time: this.time },
      vertexShader: 'attribute vec2 travel; varying vec2 vTravel; void main() { vTravel = travel; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        ${PHASE_GLSL}
        uniform float time; varying vec2 vTravel;
        void main() {
          float field = cos(3.14159265 * vTravel.x) * cos(time * 3.2 + vTravel.y * 1.7);
          gl_FragColor = vec4(phaseColor(field > 0.0 ? 0.0 : 3.14159265) * field * field * 5.5, 1.0);
        }`,
    }));
    this.resonators.position.y = 0.0004;
    for (const mesh of [this.cables, this.resonators]) {
      mesh.renderOrder = 8;
      mesh.visible = false;
      mesh.frustumCulled = false;
    }
  }

  advance(dt: number): void {
    this.time.value += dt;
  }

  set visible(on: boolean) {
    this.cables.visible = on;
    this.resonators.visible = on;
  }
}
