import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Color, ConeGeometry, CylinderGeometry, DoubleSide, Group, Line, LineBasicMaterial, Mesh,
  MeshBasicMaterial, MeshPhysicalMaterial, Quaternion, ShaderMaterial, SphereGeometry, TorusGeometry, Vector3,
} from 'three';
import { blochVector, mutualInformation } from '../quantum/density';
import type { StateVector } from '../quantum/state';
import { TubeBuilder } from '../engine/geometry';

const TRAIL = 140;
const UP = new Vector3(0, 1, 0);

/** Sumbu Bloch ke dunia: z ke atas, y ke kanan, x ke arah penonton. */
export const blochToWorld = (x: number, y: number, z: number, out = new Vector3()): Vector3 => out.set(y, z, x);

interface Sphere {
  readonly group: Group;
  readonly shaft: Mesh;
  readonly tip: Mesh;
  readonly core: Mesh;
  readonly trail: Line;
  readonly points: Vector3[];
}

/** Bola Bloch untuk tiap qubit, dibaca dari matriks densitas tereduksi (bukan digambar manual). */
export class BlochSpheres {
  readonly group = new Group();
  /** Panjang panah tiap qubit pada pembaruan terakhir. */
  readonly lengths: number[] = [];
  readonly centers: Vector3[] = [];
  /** Informasi bersama pasangan terkuat, bit. */
  links: { a: number; b: number; bits: number }[] = [];
  private spheres: Sphere[] = [];
  private readonly bridge = new Group();
  private radius = 1;
  private readonly glass: ShaderMaterial;
  private readonly wire = new MeshBasicMaterial({ color: new Color(0x9fb0c0).multiplyScalar(0.55), transparent: true, opacity: 0.5, depthWrite: false });
  private readonly arrowMaterial = new MeshPhysicalMaterial({ color: 0xf4c777, emissive: 0xe59a35, emissiveIntensity: 0.55, metalness: 0.4, roughness: 0.28 });
  private readonly bridgeMaterial = new MeshBasicMaterial({ color: new Color(0xf0b95b).multiplyScalar(1.5), transparent: true, opacity: 0.85, blending: AdditiveBlending, depthWrite: false });

  constructor() {
    this.glass = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      vertexShader: /* glsl */ `
        varying vec3 vNormalView; varying vec3 vToEye;
        void main() {
          vec4 p = modelViewMatrix * vec4(position, 1.0);
          vNormalView = normalize(normalMatrix * normal); vToEye = -p.xyz;
          gl_Position = projectionMatrix * p;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vNormalView; varying vec3 vToEye;
        void main() {
          float facing = abs(dot(normalize(vNormalView), normalize(vToEye)));
          float rim = pow(1.0 - facing, 3.2);
          vec3 color = mix(vec3(0.1, 0.16, 0.22), vec3(0.55, 0.72, 0.9), rim);
          gl_FragColor = vec4(color, 0.035 + 0.5 * rim);
        }`,
    });
    this.group.add(this.bridge);
  }

  configure(centers: readonly Vector3[], radius: number): void {
    for (const { group } of this.spheres) {
      this.group.remove(group);
      group.traverse((o) => {
        if (o instanceof Mesh || o instanceof Line) o.geometry.dispose();
      });
    }
    this.radius = radius;
    this.centers.length = 0;
    this.centers.push(...centers.map((c) => c.clone()));
    this.spheres = centers.map((center) => {
      const group = new Group();
      group.position.copy(center);
      group.scale.setScalar(radius);
      const shell = new Mesh(new SphereGeometry(1, 72, 48), this.glass);
      shell.renderOrder = 4;
      const ring = (rotateX: number, rotateY: number): Mesh => {
        const mesh = new Mesh(new TorusGeometry(1, 0.0055, 8, 144), this.wire);
        mesh.rotation.set(rotateX, rotateY, 0);
        mesh.renderOrder = 3;
        return mesh;
      };
      const axis = new Mesh(new CylinderGeometry(0.005, 0.005, 2, 8), this.wire);
      const cross = new Mesh(new CylinderGeometry(0.004, 0.004, 2, 8).rotateZ(Math.PI / 2), this.wire);
      const deep = new Mesh(new CylinderGeometry(0.004, 0.004, 2, 8).rotateX(Math.PI / 2), this.wire);
      const shaft = new Mesh(new CylinderGeometry(0.026, 0.026, 1, 20).translate(0, 0.5, 0), this.arrowMaterial);
      const tip = new Mesh(new ConeGeometry(0.075, 0.2, 32).translate(0, -0.1, 0), this.arrowMaterial);
      const core = new Mesh(new SphereGeometry(0.045, 24, 16), this.arrowMaterial);
      for (const mesh of [shaft, tip, core]) mesh.castShadow = true;
      const geometry = new BufferGeometry();
      geometry.setAttribute('position', new BufferAttribute(new Float32Array(TRAIL * 3), 3));
      geometry.setAttribute('color', new BufferAttribute(new Float32Array(TRAIL * 3), 3));
      const trail = new Line(geometry, new LineBasicMaterial({ vertexColors: true, blending: AdditiveBlending, transparent: true, depthWrite: false }));
      trail.frustumCulled = false;
      trail.renderOrder = 5;
      group.add(shell, ring(Math.PI / 2, 0), ring(0, 0), ring(0, Math.PI / 2), axis, cross, deep, shaft, tip, core, trail);
      this.group.add(group);
      return { group, shaft, tip, core, trail, points: [] };
    });
  }

  clearTrails(): void {
    for (const sphere of this.spheres) sphere.points.length = 0;
  }

  update(state: StateVector, record: boolean): void {
    const direction = new Vector3();
    const turn = new Quaternion();
    this.lengths.length = 0;
    this.spheres.forEach((sphere, q) => {
      const v = blochVector(state, q);
      this.lengths.push(v.length);
      blochToWorld(v.x, v.y, v.z, direction);
      const length = Math.min(1, v.length);
      const visible = length > 0.03;
      sphere.shaft.visible = visible;
      sphere.tip.visible = visible;
      if (visible) {
        turn.setFromUnitVectors(UP, direction.clone().normalize());
        const head = Math.min(1, length / 0.35);
        sphere.shaft.quaternion.copy(turn);
        sphere.shaft.scale.set(head, Math.max(0.001, length - 0.17 * head), head);
        sphere.tip.quaternion.copy(turn);
        sphere.tip.scale.setScalar(head);
        sphere.tip.position.copy(direction);
      }
      const last = sphere.points[sphere.points.length - 1];
      if (record && (!last || last.distanceToSquared(direction) > 4e-5)) {
        sphere.points.push(direction.clone());
        if (sphere.points.length > TRAIL) sphere.points.shift();
      }
      const position = sphere.trail.geometry.getAttribute('position') as BufferAttribute;
      const color = sphere.trail.geometry.getAttribute('color') as BufferAttribute;
      sphere.points.forEach((p, i) => {
        position.setXYZ(i, p.x, p.y, p.z);
        const fade = (i / sphere.points.length) ** 1.6 * 1.6;
        color.setXYZ(i, 1.0 * fade, 0.62 * fade, 0.22 * fade);
      });
      position.needsUpdate = true;
      color.needsUpdate = true;
      sphere.trail.geometry.setDrawRange(0, sphere.points.length);
    });
    this.updateLinks(state);
  }

  /** Lengkung penghubung setebal informasi bersama antar qubit. */
  private updateLinks(state: StateVector): void {
    const n = this.spheres.length;
    const links: { a: number; b: number; bits: number }[] = [];
    if (n > 1 && n <= 6) {
      for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
        const bits = mutualInformation(state, a, b);
        if (bits > 0.02) links.push({ a, b, bits });
      }
    }
    const changed = links.length !== this.links.length || links.some((l, i) => Math.abs(l.bits - this.links[i].bits) > 0.004 || l.a !== this.links[i].a || l.b !== this.links[i].b);
    this.links = links;
    if (!changed) return;
    for (const child of [...this.bridge.children]) {
      this.bridge.remove(child);
      (child as Mesh).geometry.dispose();
    }
    if (links.length === 0) return;
    const tubes = new TubeBuilder();
    for (const { a, b, bits } of links) {
      const [from, to] = [this.centers[a], this.centers[b]];
      const gap = from.distanceTo(to);
      const lift = this.radius * 1.12 + gap * 0.12 * (b - a);
      const path = Array.from({ length: 41 }, (_, i) => {
        const t = i / 40;
        return from.clone().lerp(to, t).add(new Vector3(0, this.radius * 1.02 + lift * 0.62 * Math.sin(Math.PI * t), 0));
      });
      tubes.add(path, 0.008 + 0.024 * Math.min(1, bits / 2), 10);
    }
    const mesh = new Mesh(tubes.build(), this.bridgeMaterial);
    mesh.renderOrder = 6;
    this.bridge.add(mesh);
  }
}
