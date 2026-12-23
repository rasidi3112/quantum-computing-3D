import { Mesh, MeshStandardMaterial, PlaneGeometry, Vector4 } from 'three';

/** Lantai gelap setengah tembus: pantulan digambar di bawahnya, garis kisi mengikuti petak data. */
export class StageFloor {
  readonly mesh: Mesh<PlaneGeometry, MeshStandardMaterial>;
  private readonly grid = { value: new Vector4(1, 1, 1, 1) };
  private readonly gridStrength = { value: 0 };

  constructor() {
    const material = new MeshStandardMaterial({ color: 0x0c1013, roughness: 0.62, metalness: 0.1, transparent: true, envMapIntensity: 0.2 });
    material.onBeforeCompile = (shader) => {
      shader.uniforms.grid = this.grid;
      shader.uniforms.gridStrength = this.gridStrength;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vFloor;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFloor = position.xz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vFloor;\nuniform vec4 grid;\nuniform float gridStrength;')
        .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
          {
            vec2 local = vFloor / grid.xy + 0.5;
            vec2 cells = local * grid.zw;
            vec2 width = fwidth(cells);
            vec2 line = abs(fract(cells - 0.5) - 0.5) / max(width, 1e-6);
            float inside = step(0.0, local.x) * step(local.x, 1.0) * step(0.0, local.y) * step(local.y, 1.0);
            float fine = 1.0 - smoothstep(0.25, 0.6, max(width.x, width.y));
            float mark = (1.0 - smoothstep(0.4, 1.3, min(line.x, line.y))) * inside * fine;
            diffuseColor.rgb += vec3(0.2, 0.24, 0.28) * mark * gridStrength;
            // Pantulan lebih kuat pada sudut landai.
            vec3 toEye = normalize(vViewPosition);
            float facing = abs(dot(toEye, normalize(vNormal)));
            diffuseColor.a = mix(0.8, 0.95, smoothstep(0.05, 0.7, facing));
          }`);
    };
    this.mesh = new Mesh(new PlaneGeometry(160, 160).rotateX(-Math.PI / 2), material);
    this.mesh.receiveShadow = true;
    this.mesh.renderOrder = 1;
  }

  setGrid(width: number, depth: number, columns: number, rows: number): void {
    this.grid.value.set(width, depth, columns, rows);
    this.gridStrength.value = 1;
  }

  hideGrid(): void {
    this.gridStrength.value = 0;
  }
}
