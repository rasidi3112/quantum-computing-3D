import { describe, expect, it } from 'vitest';
import type { Vector2 } from 'three';
import { polylineLength } from '../src/engine/geometry';
import { chipLines, CPW, halfWaveLength, POCKET, QUBITS } from '../src/world/chipLayout';
import { CHIP } from '../src/world/dimensions';

const lines = chipLines();

function segmentDistance(a: Vector2, b: Vector2, c: Vector2, d: Vector2): number {
  const cross = (o: Vector2, p: Vector2, q: Vector2): number => (p.x - o.x) * (q.y - o.y) - (p.y - o.y) * (q.x - o.x);
  if (cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0) return 0;
  const pointTo = (p: Vector2, s: Vector2, e: Vector2): number => {
    const l2 = s.distanceToSquared(e);
    const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - s.x) * (e.x - s.x) + (p.y - s.y) * (e.y - s.y)) / l2));
    return Math.hypot(p.x - (s.x + t * (e.x - s.x)), p.y - (s.y + t * (e.y - s.y)));
  };
  return Math.min(pointTo(a, c, d), pointTo(b, c, d), pointTo(c, a, b), pointTo(d, a, b));
}

describe('tata letak chip', () => {
  it('16 transmon, 16 resonator baca, dan 22 resonator bus', () => {
    expect(QUBITS).toHaveLength(16);
    expect(lines.filter((l) => l.kind === 'readout')).toHaveLength(16);
    expect(lines.filter((l) => l.kind === 'bus')).toHaveLength(22);
  });

  it('panjang tiap resonator tepat setengah gelombang pada frekuensinya', () => {
    expect(halfWaveLength(7)).toBeCloseTo(8.58, 1);
    for (const line of lines) {
      if (line.gigahertz) expect(Math.abs(polylineLength(line.path) - halfWaveLength(line.gigahertz))).toBeLessThan(0.02);
    }
  });

  it('tidak ada jalur yang bersilangan atau saling menempel', () => {
    const clearance = CPW.center + 2 * CPW.gap;
    for (let i = 0; i < lines.length; i++) {
      for (let j = i + 1; j < lines.length; j++) {
        // Jalur umpan memang berhadapan dengan ujung resonatornya sendiri.
        if (lines[i].kind === 'readout' && lines[j].kind === 'feed' && lines[i].path.at(-1)!.distanceTo(lines[j].path[0]) < 0.02) continue;
        let nearest = Infinity;
        const [p, q] = [lines[i].path, lines[j].path];
        for (let a = 1; a < p.length; a++) for (let b = 1; b < q.length; b++) {
          nearest = Math.min(nearest, segmentDistance(p[a - 1], p[a], q[b - 1], q[b]));
        }
        expect(nearest, `jalur ${i} dan ${j}`).toBeGreaterThan(clearance);
      }
    }
  });

  it('jalur tidak menabrak kantong qubit dan tetap di dalam chip', () => {
    const half = POCKET.size / 2 - 1e-6;
    for (const { path } of lines) {
      for (const p of path) {
        expect(Math.abs(p.x)).toBeLessThan(CHIP.width / 2);
        expect(Math.abs(p.y)).toBeLessThan(CHIP.depth / 2);
        for (const q of QUBITS) expect(Math.abs(p.x - q.x) < half && Math.abs(p.y - q.z) < half).toBe(false);
      }
    }
  });
});
