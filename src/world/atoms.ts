import {
  Color, GLSL3, InstancedBufferAttribute, InstancedBufferGeometry, BufferAttribute, Mesh, ShaderMaterial, UniformsLib, UniformsUtils, Vector3,
} from 'three';
import { smoothstep } from '../engine/math';
import { buildBarrierAtoms } from './lattice';

const VERTEX = /* glsl */ `
#include <common>
in vec4 sphere;
in float kind;
uniform float grow;
uniform vec3 palette[4];
out vec2 vCorner;
out vec3 vCenter;
out float vRadius;
out vec3 vAlbedo;
out vec3 vRay;
void main() {
  vec4 center = modelViewMatrix * vec4(sphere.xyz, 1.0);
  float scale = length(modelViewMatrix[0].xyz);
  vRadius = sphere.w * scale * grow;
  vCenter = center.xyz;
  vAlbedo = palette[int(kind + 0.5)];
  // Papan gambar menghadap kamera dan cukup lebar untuk siluet bola dalam perspektif.
  float distance = length(center.xyz);
  float reach = vRadius * distance / sqrt(max(distance * distance - vRadius * vRadius, 1e-6)) * 1.02;
  vec3 forward = center.xyz / distance;
  vec3 right = normalize(cross(forward, vec3(0.0, 1.0, 0.0)));
  vec3 up = cross(right, forward);
  vec3 corner = center.xyz + (right * position.x + up * position.y) * reach;
  vRay = corner;
  gl_Position = projectionMatrix * vec4(corner, 1.0);
}`;

const FRAGMENT = /* glsl */ `
#include <common>
uniform mat4 projectionMatrix;
uniform vec3 keyDirection;
uniform vec3 rimDirection;
uniform float fogDensity;
uniform vec3 fogColor;
in vec3 vCenter;
in float vRadius;
in vec3 vAlbedo;
in vec3 vRay;
out vec4 color;

vec3 shade(vec3 n, vec3 v, vec3 albedo) {
  vec3 key = normalize((viewMatrix * vec4(keyDirection, 0.0)).xyz);
  vec3 rim = normalize((viewMatrix * vec4(rimDirection, 0.0)).xyz);
  float up = dot(n, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz));
  float diffuse = max(0.0, dot(n, key) * 0.8 + 0.2);
  vec3 light = vec3(1.0, 0.94, 0.86) * diffuse * diffuse * 1.9
    + vec3(0.42, 0.62, 0.95) * max(0.0, dot(n, rim)) * 0.9
    + mix(vec3(0.03, 0.034, 0.042), vec3(0.2, 0.225, 0.27), up * 0.5 + 0.5);
  vec3 h = normalize(key + v);
  float spec = pow(max(0.0, dot(n, h)), 60.0) * 1.1 + pow(max(0.0, dot(n, normalize(rim + v))), 40.0) * 0.5;
  float fresnel = pow(1.0 - max(0.0, dot(n, v)), 4.0) * 0.22;
  return albedo * light + (spec + fresnel) * mix(vec3(1.0), albedo * 1.5, 0.5);
}

void main() {
  vec3 ray = normalize(vRay);
  float along = dot(ray, vCenter);
  float miss = dot(vCenter, vCenter) - along * along;
  float inside = vRadius * vRadius - miss;
  float edge = inside / max(fwidth(inside), 1e-9);
  if (edge < -0.5) discard;
  vec3 hit = ray * (along - sqrt(max(inside, 0.0)));
  vec3 normal = normalize(hit - vCenter);
  vec4 clip = projectionMatrix * vec4(hit, 1.0);
  gl_FragDepth = clip.z / clip.w * 0.5 + 0.5;
  vec3 lit = shade(normal, -ray, vAlbedo);
  float haze = 1.0 - exp(-fogDensity * fogDensity * dot(hit, hit));
  color = vec4(mix(lit, fogColor, haze), clamp(edge + 0.5, 0.0, 1.0));
}`;

/** Atom digambar sebagai bola analitik per piksel, jadi bulatnya sempurna di zoom berapa pun. */
export class BarrierAtoms {
  readonly mesh: Mesh;
  private readonly material: ShaderMaterial;
  private readonly geometry = new InstancedBufferGeometry();
  private readonly counts: { near: number; all: number };

  constructor(keyDirection: Vector3, rimDirection: Vector3) {
    const { spheres, species, nearCount } = buildBarrierAtoms();
    const { geometry } = this;
    this.counts = { near: nearCount, all: species.length };
    geometry.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    geometry.setAttribute('sphere', new InstancedBufferAttribute(spheres, 4));
    geometry.setAttribute('kind', new InstancedBufferAttribute(species, 1));
    geometry.instanceCount = species.length;
    this.material = new ShaderMaterial({
      name: 'atom',
      glslVersion: GLSL3,
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: UniformsUtils.merge([UniformsLib.fog, {
        grow: { value: 1 },
        palette: { value: [0x8099c0, 0xd2cab8, 0x9aa3b2, 0xd9502a].map((c) => new Color(c)) },
        keyDirection: { value: keyDirection.clone().normalize() },
        rimDirection: { value: rimDirection.clone().normalize() },
      }]),
      alphaToCoverage: true,
      fog: true,
    });
    this.mesh = new Mesh(geometry, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.name = 'atom';
  }

  /** Atom tumbuh dari permukaan irisan saat zoom mendekat, jadi tidak muncul mendadak. */
  update(span: number): void {
    const growth = smoothstep(1.5e-7, 8e-8, span);
    this.material.uniforms.grow.value = Math.max(0.001, growth);
    this.mesh.visible = growth > 0.01;
    this.geometry.instanceCount = span < 2.2e-8 ? this.counts.near : this.counts.all;
  }
}
