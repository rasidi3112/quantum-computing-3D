import { CylinderGeometry, Group, Matrix4, MeshPhysicalMaterial, TorusGeometry, Vector2, Vector3 } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  Assembly, at, capScrew, chamfered, circleLoop, hermite, placed, plate, roundedRectLoop, TubeBuilder, turned, type Loop, type Profile,
} from '../engine/geometry';
import type { Materials } from '../engine/materials';
import { COAX_RADIUS, CRYO_STAGES, stageOf, type CryoStage } from './dimensions';
import type { SignalPath } from './signals';

type TreeKind = 'input' | 'output' | 'spare';

/** Satu "pohon kabel": 16 jalur koaksial yang menembus semua pelat. */
export interface CableTree {
  readonly kind: TreeKind;
  /** Sudut di bidang XZ, derajat; 90 = depan. */
  readonly angle: number;
  readonly pitch: number;
}

export const TREES: readonly CableTree[] = [
  { kind: 'input', angle: 34, pitch: 0.0128 },
  { kind: 'output', angle: 146, pitch: 0.0182 },
  { kind: 'spare', angle: 214, pitch: 0.0128 },
  { kind: 'spare', angle: 326, pitch: 0.0128 },
];

const TREE_RADIUS = 0.153;
const COLUMNS = 8;
const ROW_GAP = 0.02;
const UP = new Vector3(0, 1, 0);

/** Posisi jalur di bidang pelat, beserta arah radial dan lateral pohonnya. */
export function linePosition(tree: CableTree, column: number, row: number): { x: number; z: number; radial: Vector3; lateral: Vector3 } {
  const a = (tree.angle * Math.PI) / 180;
  const radial = new Vector3(Math.cos(a), 0, Math.sin(a));
  const lateral = new Vector3(-Math.sin(a), 0, Math.cos(a));
  const r = TREE_RADIUS + (row - 0.5) * ROW_GAP;
  const s = (column - (COLUMNS - 1) / 2) * tree.pitch;
  return { x: radial.x * r + lateral.x * s, z: radial.z * r + lateral.z * s, radial, lateral };
}

type RunStyle = 'loop' | 'bow' | 'straight';

/**
 * Satu ruas koaksial di antara dua pelat. Lengkung dan gelungnya bukan hiasan:
 * kabel perlu kelonggaran karena logam menyusut saat didinginkan ratusan kelvin.
 */
function coaxRun(x: number, z: number, radial: Vector3, lateral: Vector3, top: number, bottom: number, style: RunStyle, side: number): Vector3[] {
  const points: Vector3[] = [];
  const push = (u: number, y: number, v: number): void => {
    points.push(new Vector3(x + radial.x * u + lateral.x * v, y, z + radial.z * u + lateral.z * v));
  };
  const height = top - bottom;
  if (style === 'loop') {
    const radius = Math.min(0.024, height * 0.17);
    const center = (top + bottom) / 2 + height * 0.03;
    const shift = 0.0031;
    for (let i = 0; i < 6; i++) push(0, top + (center - top) * (i / 6), 0);
    for (let i = 0; i <= 34; i++) {
      const phi = (i / 34) * Math.PI * 2;
      push(side * radius * (1 - Math.cos(phi)), center - radius * Math.sin(phi), (shift * i) / 34);
    }
    for (let i = 1; i <= 8; i++) {
      const t = i / 8;
      push(0, center + (bottom - center) * t, shift * (1 - t * t * (3 - 2 * t)));
    }
    return points;
  }
  const amplitude = style === 'bow' ? Math.min(0.026, height * 0.2) : 0.006;
  for (let i = 0; i <= 28; i++) {
    const t = i / 28;
    push(side * amplitude * Math.sin(Math.PI * t) ** 2, top - height * t, 0);
  }
  return points;
}

const STYLES: Record<string, RunStyle> = {
  'flange-fifty': 'straight',
  'fifty-four': 'bow',
  'four-still': 'loop',
  'still-cold': 'bow',
  'cold-mixing': 'bow',
};

function bellows(radius: number, from: number, to: number, waves: number, depth: number): Profile {
  const steps = waves * 10;
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    return [radius + depth * Math.sin(t * waves * Math.PI * 2 - Math.PI / 2), from + (to - from) * t] as const;
  });
}

function cylinderProfile(radius: number, bottom: number, top: number, bevel: number): Profile {
  return chamfered([[0, bottom], [radius, bottom], [radius, top], [0, top]], bevel);
}

function ring(count: number, radius: number, y: number, phase = 0, x = 0, z = 0): Matrix4[] {
  return Array.from({ length: count }, (_, i) => {
    const a = phase + (i / count) * Math.PI * 2;
    return at(x + Math.cos(a) * radius, y, z + Math.sin(a) * radius);
  });
}

function plateHoles(stage: CryoStage): Loop[] {
  const holes: Loop[] = [];
  const blocked: { x: number; z: number; r: number }[] = [{ x: 0, z: 0, r: 0.078 }, { x: 0.0388, z: -0.145, r: 0.07 }];
  for (const tree of TREES) {
    for (let c = 0; c < COLUMNS; c++) {
      const { x, z } = linePosition(tree, c, 0);
      const outer = linePosition(tree, c, 1);
      blocked.push({ x: (x + outer.x) / 2, z: (z + outer.z) / 2, r: 0.03 });
    }
  }
  for (const a of [0, 120, 240]) {
    const r = stage.radius - 0.02;
    blocked.push({ x: Math.cos((a * Math.PI) / 180) * r, z: Math.sin((a * Math.PI) / 180) * r, r: 0.021 });
  }
  for (let r = 0.088; r < stage.radius - 0.012; r += 0.0245) {
    const count = Math.round((2 * Math.PI * r) / 0.027);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + r * 9;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      if (blocked.every((b) => Math.hypot(b.x - x, b.z - z) > b.r)) holes.push(circleLoop(x, z, i % 5 === 0 ? 0.0036 : 0.0023, 12));
    }
  }
  return holes;
}

export function buildCryostat(materials: Materials, signals: SignalPath[]): Group {
  const parts = new Assembly();
  const kapton = new MeshPhysicalMaterial({ name: 'kapton', color: 0xa8580f, roughness: 0.34, metalness: 0, clearcoat: 0.5 });
  const screw = capScrew(0.0037, 0.004);
  const bigScrew = capScrew(0.0058, 0.0062);
  const screws: Matrix4[] = [];
  const bigScrews: Matrix4[] = [];

  // Pelat suhu
  for (const stage of CRYO_STAGES) {
    const { radius, thickness, y } = stage;
    const isFlange = stage.id === 'flange';
    const geometry = plate({
      outer: circleLoop(0, 0, radius, 160),
      holes: isFlange ? [] : plateHoles(stage),
      bottom: -thickness / 2,
      top: thickness / 2,
      bevel: 0.0009,
      texel: 0.16,
      circularGrain: !isFlange,
    });
    parts.add(isFlange ? materials.steel : materials.goldPlate, geometry, at(0, y, 0));
    screws.push(...ring(isFlange ? 36 : 24, radius - 0.0085, y + thickness / 2, 0.13));
  }

  // Tiang penyangga
  for (let i = 0; i < CRYO_STAGES.length - 1; i++) {
    const upper = CRYO_STAGES[i];
    const lower = CRYO_STAGES[i + 1];
    const top = upper.y - upper.thickness / 2;
    const bottom = lower.y + lower.thickness / 2;
    const r = lower.radius - 0.02;
    const body = i < 2 ? 0.0085 : 0.0062;
    const collar = body + 0.0045;
    const rod = turned(cylinderProfile(body, bottom, top, 0.0004), 28);
    const collars = turned(chamfered([[0, 0], [collar, 0], [collar, 0.013], [body, 0.016], [0, 0.016]], 0.0009), 28);
    const flip = new Matrix4().makeRotationX(Math.PI);
    for (const degrees of [0, 120, 240]) {
      const a = (degrees * Math.PI) / 180;
      const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
      parts.add(i < 2 ? materials.steelTube : materials.carbon, rod, at(x, 0, z));
      parts.add(materials.gold, collars, at(x, bottom, z), at(x, top, z).multiply(flip));
      bigScrews.push(at(x, upper.y + upper.thickness / 2, z));
    }
  }

  buildCableTrees(parts, materials, screws, signals);
  buildDilutionUnit(parts, materials, screws);
  buildPulseTube(parts, materials, screws);

  // Pita kabel DC berisolasi Kapton
  const loom = new TubeBuilder();
  for (const degrees of [100, 266]) {
    const a = (degrees * Math.PI) / 180;
    const radial = new Vector3(Math.cos(a), 0, Math.sin(a));
    const lateral = new Vector3(-Math.sin(a), 0, Math.cos(a));
    for (let i = 0; i < CRYO_STAGES.length - 1; i++) {
      const upper = CRYO_STAGES[i];
      const lower = CRYO_STAGES[i + 1];
      const from = radial.clone().multiplyScalar(upper.radius - 0.045).setY(upper.y - upper.thickness / 2);
      const to = radial.clone().multiplyScalar(lower.radius - 0.045).setY(lower.y + lower.thickness / 2);
      const pull = new Vector3(0, -(from.y - to.y) * 1.1, 0);
      const bulge = radial.clone().multiplyScalar(0.05);
      const path = hermite(from, pull.clone().add(bulge), to, pull.clone().sub(bulge), 22);
      for (let k = 0; k < 9; k++) loom.add(path.map((p) => p.clone().addScaledVector(lateral, (k - 4) * 0.0019)), 0.00095, 5);
      parts.add(materials.copper, new RoundedBoxGeometry(0.03, 0.007, 0.012, 2, 0.001), placed(to.clone().setY(to.y + 0.0035), UP, -a + Math.PI / 2));
    }
  }
  parts.add(kapton, loom.build());

  parts.instanced(materials.steel, screw, screws);
  parts.instanced(materials.steel, bigScrew, bigScrews);
  const group = parts.build();
  group.name = 'kriostat';
  return group;
}

function buildCableTrees(parts: Assembly, materials: Materials, screws: Matrix4[], signals: SignalPath[]): void {
  const stainless = new TubeBuilder();
  const superconducting = new TubeBuilder();
  const nuts: Matrix4[] = [];
  const attenuators: Matrix4[] = [];
  const flip = new Matrix4().makeRotationX(Math.PI);

  // Konektor SMA: mur segi enam dan ulir
  const nut = turned(chamfered([[0, 0], [0.0045, 0], [0.0045, 0.0032], [0.0031, 0.0032], [0.0031, 0.0105], [0, 0.0105]], 0.0004), 6);
  const attenuator = turned(
    chamfered([[0, 0], [0.0046, 0], [0.0046, 0.004], [0.0037, 0.004], [0.0037, 0.0155], [0.0046, 0.0155], [0.0046, 0.0205], [0, 0.0205]], 0.0004),
    18,
  );

  for (const tree of TREES) {
    const spin = -(tree.angle * Math.PI) / 180 + Math.PI / 2;
    const width = (COLUMNS - 1) * tree.pitch + 0.03;
    const panelOutline = roundedRectLoop(0, 0, width, ROW_GAP + 0.026, 0.005);
    const center = new Vector3(Math.cos((tree.angle * Math.PI) / 180) * TREE_RADIUS, 0, Math.sin((tree.angle * Math.PI) / 180) * TREE_RADIUS);

    CRYO_STAGES.forEach((stage, index) => {
      const half = stage.thickness / 2 + 0.0026;
      const panel = plate({ outer: panelOutline, bottom: -half, top: half, bevel: 0.0007 });
      const frame = placed(center.clone().setY(stage.y), UP, spin);
      parts.add(index === 0 ? materials.aluminium : materials.copper, panel, frame);
      for (const sx of [-1, 0, 1]) for (const sz of [-1, 1]) {
        screws.push(frame.clone().multiply(at(sx * (width / 2 - 0.006), half, sz * (ROW_GAP / 2 + 0.0085))));
      }

      const attenuated = tree.kind !== 'output' && (stage.id === 'four' || stage.id === 'cold' || stage.id === 'mixing');
      for (let row = 0; row < 2; row++) {
        for (let column = 0; column < COLUMNS; column++) {
          const { x, z, radial, lateral } = linePosition(tree, column, row);
          const topFace = stage.y + half;
          nuts.push(at(x, topFace, z), at(x, stage.y - half, z).multiply(flip));
          if (attenuated) {
            attenuators.push(at(x, topFace + 0.0095, z));
            nuts.push(at(x, topFace + 0.039, z).multiply(flip));
          }
          const next = CRYO_STAGES[index + 1];
          if (!next) continue;
          const nextHalf = next.thickness / 2 + 0.0026;
          const nextAttenuated = tree.kind !== 'output' && (next.id === 'four' || next.id === 'cold' || next.id === 'mixing');
          const amplifier = tree.kind === 'output' && next.id === 'four';
          const start = stage.y - half - 0.009;
          const end = next.y + nextHalf + (nextAttenuated ? 0.037 : amplifier ? 0.047 : 0.009);
          const style = STYLES[`${stage.id}-${next.id}`];
          const path = coaxRun(x, z, radial, lateral, start, end, style, row === 0 ? -1 : 1);
          const cold = tree.kind === 'output' && index >= 2;
          (cold ? superconducting : stainless).add(path, COAX_RADIUS, 8);
          if (tree.kind !== 'spare') signals.push({ kind: tree.kind === 'input' ? 'masuk' : 'keluar', lane: row * COLUMNS + column, points: path });
        }
      }

      // Batang penjepit atenuator, jalur panas ke pelat
      if (attenuated) {
        for (const row of [-1, 1]) {
          const bar = new RoundedBoxGeometry(width - 0.012, 0.006, 0.0045, 2, 0.0006);
          parts.add(materials.gold, bar, frame.clone().multiply(at(0, half + 0.02, row * (ROW_GAP / 2 + 0.0062))));
        }
      }

      // Penguat HEMT di tahap 4 K pada jalur keluar
      if (tree.kind === 'output' && stage.id === 'four') {
        const body = new RoundedBoxGeometry(0.0155, 0.026, 0.0125, 2, 0.0008);
        const lid = new RoundedBoxGeometry(0.0125, 0.0225, 0.0135, 2, 0.0006);
        for (let row = 0; row < 2; row++) {
          for (let column = 0; column < COLUMNS; column++) {
            const { x, z } = linePosition(tree, column, row);
            const pose = placed(new Vector3(x, stage.y + half + 0.0235, z), UP, spin);
            parts.add(materials.goldBright, body, pose);
            parts.add(materials.aluminium, lid, pose);
            nuts.push(at(x, stage.y + half + 0.047, z).multiply(flip));
          }
        }
      }
    });
  }
  parts.add(materials.coax, stainless.build());
  parts.add(materials.niobium, superconducting.build());
  parts.instanced(materials.goldBright, nut, nuts);
  parts.instanced(materials.gold, attenuator, attenuators);
}

function buildDilutionUnit(parts: Assembly, materials: Materials, screws: Matrix4[]): void {
  const flange = stageOf('flange');
  const fifty = stageOf('fifty');
  const four = stageOf('four');
  const still = stageOf('still');
  const cold = stageOf('cold');
  const mixing = stageOf('mixing');

  // Jalur pompa helium-3, dengan bellow di antara pelat
  parts.add(materials.steelTube, turned(cylinderProfile(0.03, fifty.y, flange.y, 0.001), 56));
  parts.add(materials.steelTube, turned(bellows(0.03, four.y + 0.05, fifty.y - 0.05, 12, 0.0026), 56));
  parts.add(materials.steelTube, turned(cylinderProfile(0.0285, still.y, four.y + 0.05, 0.001), 56));
  parts.add(materials.steelTube, turned(cylinderProfile(0.0285, fifty.y - 0.05, fifty.y, 0.001), 56));
  for (const stage of [fifty, four, still]) {
    const top = stage.y + stage.thickness / 2;
    const collar = turned(chamfered([[0.02, top], [0.047, top], [0.047, top + 0.009], [0.02, top + 0.009]], 0.0012), 64);
    parts.add(materials.gold, collar);
    screws.push(...ring(12, 0.0405, top + 0.009));
  }

  // Bejana still
  const stillBottom = still.y - still.thickness / 2;
  parts.add(materials.gold, turned(chamfered([
    [0, stillBottom - 0.07], [0.047, stillBottom - 0.07], [0.047, stillBottom - 0.008], [0.058, stillBottom - 0.008], [0.058, stillBottom], [0, stillBottom],
  ], 0.0014), 72));
  screws.push(...ring(14, 0.0525, stillBottom - 0.008).map((m) => m.multiply(new Matrix4().makeRotationX(Math.PI))));

  // Penukar panas kontinu: pipa di dalam pipa yang digulung
  const coil = new TubeBuilder();
  const coilTop = stillBottom - 0.078;
  const coilBottom = cold.y + 0.012;
  for (const [radius, turns, tube] of [[0.038, 6.5, 0.0033], [0.0275, 6.5, 0.0026]] as const) {
    const path = Array.from({ length: 260 }, (_, i) => {
      const t = i / 259;
      const a = t * turns * Math.PI * 2;
      const ease = Math.min(1, t * 9, (1 - t) * 9);
      const r = radius * (0.35 + 0.65 * ease * (2 - ease));
      return new Vector3(Math.cos(a) * r, coilTop + 0.01 + (coilBottom - 0.02 - coilTop) * t, Math.sin(a) * r);
    });
    coil.add(path, tube, 12);
  }
  parts.add(materials.coax, coil.build());

  // Penukar panas bertingkat berisi perak sinter
  const discs = [cold.y - 0.022, cold.y - 0.043, cold.y - 0.064];
  for (const y of discs) {
    parts.add(materials.silver, turned(cylinderProfile(0.041, y - 0.0065, y + 0.0065, 0.0014), 64));
    parts.add(materials.gold, turned(chamfered([[0.036, y - 0.0025], [0.0455, y - 0.0025], [0.0455, y + 0.0025], [0.036, y + 0.0025]], 0.0006), 64));
  }
  const links = new TubeBuilder();
  for (let i = 0; i < 3; i++) {
    const a = 1.1 + i * 2.1;
    const top = i === 0 ? cold.y : discs[i - 1] - 0.005;
    links.add([0, 1, 2, 3, 4, 5, 6].map((k) => new Vector3(Math.cos(a) * 0.03, top + (discs[i] - top) * (k / 6), Math.sin(a) * 0.03)), 0.0028, 10);
  }
  for (const a of [0.7, 2.6, 4.4]) {
    const start = new Vector3(Math.cos(a) * 0.032, discs[2] - 0.005, Math.sin(a) * 0.032);
    const end = new Vector3(Math.cos(a) * 0.03, mixing.y + 0.05, Math.sin(a) * 0.03);
    links.add(hermite(start, new Vector3(0, -0.02, 0), end, new Vector3(0, -0.02, 0), 8), 0.0028, 10);
  }
  parts.add(materials.coax, links.build());

  // Ruang pencampuran: titik terdingin di mesin
  const base = mixing.y + mixing.thickness / 2;
  parts.add(materials.goldBright, turned(chamfered([
    [0, base], [0.059, base], [0.059, base + 0.0075], [0.048, base + 0.0075], [0.048, base + 0.041], [0.052, base + 0.041], [0.052, base + 0.047], [0, base + 0.047],
  ], 0.0014), 80));
  screws.push(...ring(16, 0.0538, base + 0.0075));
}

function buildPulseTube(parts: Assembly, materials: Materials, screws: Matrix4[]): void {
  const [px, pz] = [0.0388, -0.145];
  const flange = stageOf('flange');
  const fifty = stageOf('fifty');
  const four = stageOf('four');
  const fiftyTop = fifty.y + fifty.thickness / 2;
  const fourTop = four.y + four.thickness / 2;

  parts.add(materials.steelTube, turned(cylinderProfile(0.025, fiftyTop + 0.03, flange.y, 0.001), 48), at(px - 0.028, 0, pz));
  parts.add(materials.steelTube, turned(cylinderProfile(0.017, fiftyTop + 0.03, flange.y, 0.001), 40), at(px + 0.027, 0, pz));
  parts.add(materials.copper, turned(cylinderProfile(0.06, fiftyTop + 0.012, fiftyTop + 0.031, 0.0016), 72), at(px, 0, pz));
  screws.push(...ring(10, 0.052, fiftyTop + 0.031, 0, px, pz));

  parts.add(materials.steelTube, turned(cylinderProfile(0.0145, fourTop + 0.03, fifty.y, 0.0008), 40), at(px - 0.016, 0, pz));
  parts.add(materials.steelTube, turned(cylinderProfile(0.0095, fourTop + 0.03, fifty.y, 0.0008), 32), at(px + 0.017, 0, pz));
  parts.add(materials.copper, turned(cylinderProfile(0.042, fourTop + 0.012, fourTop + 0.031, 0.0014), 64), at(px, 0, pz));
  screws.push(...ring(8, 0.036, fourTop + 0.031, 0.2, px, pz));

  // Anyaman tembaga: menyalurkan dingin tanpa meneruskan getaran pendingin
  const braids = new TubeBuilder();
  for (const [head, radius] of [[fiftyTop, 0.057], [fourTop, 0.039]] as const) {
    for (let k = 0; k < 7; k++) {
      const a = Math.PI * (0.12 + (k / 6) * 0.76);
      const direction = new Vector3(Math.cos(a), 0, Math.sin(a));
      const start = new Vector3(px, head + 0.022, pz).addScaledVector(direction, radius);
      const end = new Vector3(px, head + 0.002, pz).addScaledVector(direction, radius + 0.034);
      const path = hermite(start, direction.clone().multiplyScalar(0.06).setY(0.05), end, direction.clone().multiplyScalar(0.012).setY(-0.055), 16);
      braids.add(path, (t) => 0.0042 + 0.0006 * Math.sin(t * 90), 10);
    }
  }
  parts.add(materials.copper, braids.build());

  // Kepala pulse tube di atas flensa
  const top = flange.y + flange.thickness / 2;
  parts.add(materials.aluminium, turned(chamfered([
    [0, top], [0.085, top], [0.085, top + 0.016], [0.068, top + 0.016], [0.068, top + 0.13], [0.075, top + 0.13], [0.075, top + 0.15], [0, top + 0.15],
  ], 0.002), 64), at(px, 0, pz));
  parts.add(materials.black, turned(cylinderProfile(0.05, top + 0.15, top + 0.225, 0.003), 48), at(px, 0, pz));
  screws.push(...ring(12, 0.077, top + 0.016, 0, px, pz));

  // Siku jalur pompa dan sambungan KF
  const elbow = new TubeBuilder().add([
    ...Array.from({ length: 8 }, (_, i) => new Vector3(0, top + i * 0.012, 0)),
    ...Array.from({ length: 16 }, (_, i) => {
      const a = ((i + 1) / 16) * (Math.PI / 2);
      return new Vector3(-0.07 * (1 - Math.cos(a)), top + 0.084 + 0.07 * Math.sin(a), 0);
    }),
    ...Array.from({ length: 8 }, (_, i) => new Vector3(-0.07 - (i + 1) * 0.022, top + 0.154, 0)),
  ], 0.032, 40).build();
  parts.add(materials.steel, elbow);
  parts.add(materials.steel, new TorusGeometry(0.036, 0.006, 16, 64).rotateX(Math.PI / 2), at(0, top + 0.01, 0));
  parts.add(materials.steel, new CylinderGeometry(0.044, 0.044, 0.014, 64).rotateZ(Math.PI / 2), at(-0.246, top + 0.154, 0));
}

export const PULSE_TUBE = new Vector2(0.0388, -0.145);
