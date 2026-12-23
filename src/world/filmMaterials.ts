import { Color, MeshPhysicalMaterial, MeshStandardMaterial, Vector2 } from 'three';
import { normalFromHeight } from '../engine/textures';
import { createRng } from '../quantum/rng';

/** Ketinggian butir polikristal (diagram Voronoi yang bisa diulang). */
function grainHeight(size: number, cells: number, seed: number): Float32Array {
  const rng = createRng(seed);
  const points = Array.from({ length: cells * cells }, (_, i) => ({
    x: ((i % cells) + rng()) / cells,
    y: (Math.floor(i / cells) + rng()) / cells,
    level: rng(),
    tiltX: rng() - 0.5,
    tiltY: rng() - 0.5,
  }));
  const out = new Float32Array(size * size);
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const u = px / size;
      const v = py / size;
      let first = Infinity;
      let second = Infinity;
      let height = 0;
      const cx = Math.floor(u * cells);
      const cy = Math.floor(v * cells);
      for (let j = -1; j <= 1; j++) {
        for (let i = -1; i <= 1; i++) {
          const gx = (cx + i + cells) % cells;
          const gy = (cy + j + cells) % cells;
          const p = points[gy * cells + gx];
          const dx = u - (p.x + (cx + i - gx) / cells);
          const dy = v - (p.y + (cy + j - gy) / cells);
          const d = Math.hypot(dx, dy);
          if (d < first) {
            second = first;
            first = d;
            height = p.level * 0.5 + (dx * p.tiltX + dy * p.tiltY) * cells * 0.6;
          } else if (d < second) second = d;
        }
      }
      // Alur di batas butir
      out[py * size + px] = height + Math.min(1, (second - first) * cells * 4) * 0.7;
    }
  }
  return out;
}

/** Lubang perangkap fluks pada film superkonduktor, digambar di shader agar tajam di semua zoom. */
function withFluxHoles(material: MeshPhysicalMaterial): MeshPhysicalMaterial {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vChip;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvChip = position.xz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vChip;')
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        {
          const float PITCH = 0.05;
          vec2 cell = abs(fract(vChip / PITCH) - 0.5) * PITCH;
          float footprint = max(length(fwidth(vChip)), 1e-7);
          float edge = 0.0046 - max(cell.x, cell.y);
          float hole = smoothstep(-0.5, 0.5, edge / footprint);
          float coverage = mix(hole, 0.034, smoothstep(0.25, 0.6, footprint / PITCH));
          diffuseColor.rgb *= 1.0 - 0.86 * coverage;
        }`);
  };
  material.customProgramCacheKey = () => 'film-berlubang';
  return material;
}

/** Material lapisan tipis pada chip. Semua film sebidang, jadi urutannya memakai polygonOffset. */
export function createFilmMaterials() {
  const layered = (material: MeshStandardMaterial, order: number): void => {
    material.polygonOffset = true;
    material.polygonOffsetFactor = -order;
    material.polygonOffsetUnits = -order * 4;
  };
  const filmColor = new Color(0x6c7482);
  const ground = withFluxHoles(new MeshPhysicalMaterial({ name: 'film-tanah', color: filmColor, metalness: 1, roughness: 0.27 }));
  const margin = new MeshStandardMaterial({ name: 'film-pinggir', color: filmColor, metalness: 1, roughness: 0.27 });
  const etched = new MeshStandardMaterial({ name: 'silikon-celah', color: 0x1c222e, metalness: 0.8, roughness: 0.2 });
  const line = new MeshStandardMaterial({ name: 'film-jalur', color: 0xdfe6f0, metalness: 1, roughness: 0.2 });
  layered(margin, 1);
  layered(etched, 2);
  layered(line, 3);

  const grains = normalFromHeight(grainHeight(512, 22, 9), 512, 1.5);
  const aluminium = new MeshPhysicalMaterial({
    name: 'aluminium-butir', color: 0xb3bac5, metalness: 1, roughness: 0.34, normalMap: grains, normalScale: new Vector2(0.2, 0.2),
  });
  const pad = new MeshPhysicalMaterial({ name: 'bantalan', color: 0x9aa3b1, metalness: 1, roughness: 0.24 });
  return {
    ground,
    margin,
    etched,
    line,
    pad,
    aluminium,
    silicon: new MeshStandardMaterial({ name: 'silikon', color: 0x1c222e, metalness: 0.8, roughness: 0.2 }),
    dieSide: new MeshStandardMaterial({ name: 'sisi-chip', color: 0x2a2f38, metalness: 0.6, roughness: 0.4 }),
    wire: new MeshStandardMaterial({ name: 'kawat-bond', color: 0xe6e8ec, metalness: 1, roughness: 0.22 }),
  };
}

export type FilmMaterials = ReturnType<typeof createFilmMaterials>;
