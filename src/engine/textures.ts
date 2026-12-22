import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RGBAFormat, RepeatWrapping, SRGBColorSpace, CanvasTexture, UnsignedByteType, type Texture } from 'three';
import { createRng } from '../quantum/rng';

function repeating(texture: Texture): Texture {
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

/** Derau nilai yang bisa diulang tanpa sambungan, beberapa oktaf. */
export function tileableNoise(size: number, cells: number, octaves: number, seed: number): Float32Array {
  const out = new Float32Array(size * size);
  let amplitude = 1;
  let total = 0;
  for (let o = 0; o < octaves; o++) {
    const n = cells * 2 ** o;
    const rng = createRng(seed + o * 101);
    const lattice = Float32Array.from({ length: n * n }, () => rng());
    for (let y = 0; y < size; y++) {
      const fy = (y / size) * n;
      const y0 = Math.floor(fy);
      const ty = fy - y0;
      const sy = ty * ty * (3 - 2 * ty);
      for (let x = 0; x < size; x++) {
        const fx = (x / size) * n;
        const x0 = Math.floor(fx);
        const tx = fx - x0;
        const sx = tx * tx * (3 - 2 * tx);
        const a = lattice[(y0 % n) * n + (x0 % n)];
        const b = lattice[(y0 % n) * n + ((x0 + 1) % n)];
        const c = lattice[((y0 + 1) % n) * n + (x0 % n)];
        const d = lattice[((y0 + 1) % n) * n + ((x0 + 1) % n)];
        out[y * size + x] += amplitude * (a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy);
      }
    }
    total += amplitude;
    amplitude *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}

/** Peta normal dari medan ketinggian yang bisa diulang. */
export function normalFromHeight(height: Float32Array, size: number, strength: number): Texture {
  const pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const l = height[y * size + ((x + size - 1) % size)];
      const r = height[y * size + ((x + 1) % size)];
      const u = height[((y + size - 1) % size) * size + x];
      const d = height[((y + 1) % size) * size + x];
      const nx = (l - r) * strength;
      const ny = (u - d) * strength;
      const k = 1 / Math.hypot(nx, ny, 1);
      pixels.set([(nx * k * 0.5 + 0.5) * 255, (ny * k * 0.5 + 0.5) * 255, (k * 0.5 + 0.5) * 255, 255], (y * size + x) * 4);
    }
  }
  return repeating(new DataTexture(pixels, size, size, RGBAFormat, UnsignedByteType));
}

/** Goresan mikro acak: ciri logam yang sudah dipegang dan dirakit tangan. */
export function scratchHeight(size: number, count: number, seed: number): Float32Array {
  const rng = createRng(seed);
  const height = new Float32Array(size * size);
  for (let k = 0; k < count; k++) {
    let x = rng() * size;
    let y = rng() * size;
    const angle = rng() * Math.PI * 2;
    const bend = (rng() - 0.5) * 0.012;
    const steps = 20 + rng() * size * 0.35;
    const depth = 0.15 + rng() * rng() * 0.85;
    for (let s = 0; s < steps; s++) {
      const w = angle + bend * s;
      x += Math.cos(w);
      y += Math.sin(w);
      const i = ((Math.floor(y) % size) + size) % size;
      const j = ((Math.floor(x) % size) + size) % size;
      const edge = Math.min(1, s / 12, (steps - s) / 12);
      height[i * size + j] -= depth * edge;
    }
  }
  return height;
}

/** Variasi kekasaran halus (kanal hijau) untuk noda dan bekas sentuhan. */
export function roughnessVariation(size: number, seed: number, low: number, high: number): Texture {
  const noise = tileableNoise(size, 4, 5, seed);
  const pixels = new Uint8Array(size * size * 4);
  for (let i = 0; i < noise.length; i++) {
    const t = Math.min(1, Math.max(0, (noise[i] - 0.32) / 0.36));
    const v = (low + (high - low) * t) * 255;
    pixels.set([v, v, v, 255], i * 4);
  }
  return repeating(new DataTexture(pixels, size, size, RGBAFormat, UnsignedByteType));
}

/** Tekstur warna dari gambar kanvas 2D. */
export function painted(width: number, height: number, draw: (context: CanvasRenderingContext2D) => void): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Kanvas 2D tidak tersedia');
  draw(context);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}
