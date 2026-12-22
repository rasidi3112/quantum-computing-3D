import { CylinderGeometry, Group, Matrix4, MeshStandardMaterial, RingGeometry, Vector2, Vector3 } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  Assembly, at, capScrew, chamfered, circleLoop, fillet, hermite, placed, plate, roundedRectLoop, StripBuilder, TubeBuilder, turned,
} from '../engine/geometry';
import type { Materials } from '../engine/materials';
import { linePosition, TREES } from './cryostat';
import { CHIP, COAX_RADIUS, PACKAGE, stageOf } from './dimensions';
import type { SignalPath } from './signals';

const MM = 1e-3;

/** Pusat chip relatif terhadap sambungan yang menjadi titik nol, meter. */
export const CHIP_CENTER = new Vector3(
  -(CHIP.targetColumn - (CHIP.columns - 1) / 2) * CHIP.pitch * MM,
  0,
  (CHIP.targetRow === 0 ? 1 : -1) * CHIP.rowOffset * MM,
);

/** Posisi x kolom qubit relatif terhadap pusat chip, milimeter. */
export const columnX = (column: number): number => (column - (CHIP.columns - 1) / 2) * CHIP.pitch;

const PORT_PITCH = 4.7 * MM;
const portZ = (index: number): number => (index - 3.5) * PORT_PITCH;

/** Sirkulator ke-n: 8 di kanan, 8 di kiri, tergantung di bawah pelat terdingin. */
function circulatorPose(index: number): { position: Vector3; side: 1 | -1 } {
  const side = index < 8 ? 1 : -1;
  const k = index % 8;
  const x = side * (k % 2 === 0 ? 0.112 : 0.145);
  const z = -0.058 + Math.floor(k / 2) * 0.034;
  return { position: new Vector3(x, 0.176, z), side };
}

export function buildSampleStage(materials: Materials, signals: SignalPath[]): Group {
  const parts = new Assembly();
  const mixing = stageOf('mixing');
  const under = mixing.y - mixing.thickness / 2;
  const screw = capScrew(0.0021, 0.0022);
  const plateScrew = capScrew(0.0037, 0.004);
  const screws: Matrix4[] = [];
  const plateScrews: Matrix4[] = [];
  const center = CHIP_CENTER;

  // Jari dingin: tiang emas dan landasan tempat kemasan dibaut
  const platformTop = -PACKAGE.height + 0.0005;
  for (const degrees of [196, 270, 344]) {
    const a = (degrees * Math.PI) / 180;
    const [x, z] = [Math.cos(a) * 0.057 + center.x, Math.sin(a) * 0.057 + center.z];
    parts.add(materials.gold, turned(chamfered([
      [0, platformTop], [0.0095, platformTop], [0.0095, platformTop + 0.008], [0.0062, platformTop + 0.01], [0.0062, under - 0.012],
      [0.0105, under - 0.01], [0.0105, under], [0, under],
    ], 0.0007), 36), at(x, 0, z));
  }
  const platformHoles = Array.from({ length: 26 }, (_, i) => {
    const a = (i / 26) * Math.PI * 2;
    return circleLoop(Math.cos(a) * 0.0605, Math.sin(a) * 0.0605, i % 2 ? 0.0021 : 0.0013, 14);
  });
  parts.add(materials.gold, plate({ outer: circleLoop(0, 0, 0.0665, 128), holes: platformHoles, bottom: -0.007, top: 0, bevel: 0.0008, texel: 0.1 }), at(center.x, platformTop, center.z));

  buildPackage(parts, materials, screws, platformTop);

  // Sirkulator: memisahkan sinyal masuk dari sinyal pantulan yang membawa hasil baca
  const body = new RoundedBoxGeometry(0.0255, 0.021, 0.0265, 3, 0.0012);
  const cap = new CylinderGeometry(0.0085, 0.0085, 0.0014, 40);
  const nut = turned(chamfered([[0, 0], [0.0043, 0], [0.0043, 0.003], [0.0031, 0.003], [0.0031, 0.0085], [0, 0.0085]], 0.0004), 6);
  const nuts: Matrix4[] = [];
  const coldLines = new TubeBuilder();
  const inputLines = new TubeBuilder();
  const [input, output] = [TREES[0], TREES[1]];
  const down = new Matrix4().makeRotationX(Math.PI);
  for (let n = 0; n < 16; n++) {
    const { position, side } = circulatorPose(n);
    parts.add(materials.darkSteel, body, at(position.x, position.y, position.z));
    parts.add(materials.gold, cap, placed(new Vector3(position.x, position.y, position.z + 0.0137), new Vector3(0, 0, 1)));
    plateScrews.push(...[-1, 1].map((s) => at(position.x + s * 0.0095, position.y - 0.0105, position.z).multiply(down)));

    // Jalur chip -> sirkulator, delapan di tiap sisi seperti sepasang sayap
    const k = n % 8;
    const port = new Vector3(center.x + side * (PACKAGE.width / 2 + 0.0072), -0.0042, center.z + portZ(k));
    const top = new Vector3(position.x, position.y - 0.0185, position.z);
    nuts.push(at(position.x, position.y - 0.0105, position.z).multiply(down));
    const reach = 0.17 + (k % 2) * 0.07;
    const wing = hermite(top, new Vector3(0, -0.3, 0), port, new Vector3(-side * reach, 0, 0), 46);
    coldLines.add(wing, COAX_RADIUS, 10);
    signals.push({ kind: 'masuk', lane: n, points: wing });

    // Sirkulator -> pohon kabel masuk dan keluar
    for (const [tree, builder, offset] of [[input, inputLines, 1], [output, coldLines, -1]] as const) {
      const line = linePosition(tree, k, n < 8 === (tree === input) ? 0 : 1);
      const start = new Vector3(line.x, under - 0.0116, line.z);
      const socket = new Vector3(position.x, position.y, position.z - 0.0133);
      socket.x += offset * 0.0055;
      nuts.push(placed(socket, new Vector3(0, 0, -1)));
      const end = socket.clone().add(new Vector3(0, 0, -0.0085));
      const sag = 0.07 + (n % 8) * 0.006;
      const jumper = hermite(start, new Vector3(0, -sag * 1.5, 0), end, new Vector3(0, sag * 0.35, 0.09), 30);
      builder.add(jumper, COAX_RADIUS, 8);
      signals.push({ kind: tree === input ? 'masuk' : 'keluar', lane: n, points: jumper });
    }
  }
  parts.add(materials.niobium, coldLines.build());
  parts.add(materials.coax, inputLines.build());
  parts.instanced(materials.goldBright, nut, nuts);
  parts.instanced(materials.steel, screw, screws);
  parts.instanced(materials.steel, plateScrew, plateScrews);
  const group = parts.build();
  group.name = 'tahap-sampel';
  return group;
}

/** Jalur papan sirkuit dari tepi chip ke konektor, milimeter relatif pusat chip. */
function boardTraces(): { path: Vector2[]; column: number; side: 1 | -1; row: 1 | -1 }[] {
  const traces: { path: Vector2[]; column: number; side: 1 | -1; row: 1 | -1 }[] = [];
  for (const row of [-1, 1] as const) {
    for (let column = 0; column < CHIP.columns; column++) {
      const side = column < CHIP.columns / 2 ? -1 : 1;
      const rank = side < 0 ? column : CHIP.columns - 1 - column;
      const x = columnX(column);
      const lane = 7.5 + rank * 1.75;
      const exit = (rank + 0.5) * 4.7;
      const corner = 13.6 + (3 - rank) * 0.6;
      traces.push({
        column,
        side,
        row,
        path: fillet([
          new Vector2(x, row * (CHIP.depth / 2 + 0.28)),
          new Vector2(x, row * lane),
          new Vector2(side * corner, row * lane),
          new Vector2(side * (corner + 6.4), row * exit),
          new Vector2(side * 27.7, row * exit),
        ], 1.5, 10),
      });
    }
  }
  return traces;
}

function buildPackage(parts: Assembly, materials: Materials, screws: Matrix4[], platformTop: number): void {
  const board = new MeshStandardMaterial({ name: 'papan-sirkuit', color: 0x123032, roughness: 0.4, metalness: 0.1 });
  const { width, depth } = PACKAGE;
  const place = at(CHIP_CENTER.x, 0, CHIP_CENTER.z);
  const floor = -0.0017;
  const outline = roundedRectLoop(0, 0, width, depth, 0.0032, 0, 10);
  const holes = [-1, 1].flatMap((sx) => [-1, 1].map((sz) => circleLoop(sx * (width / 2 - 0.0034), sz * (depth / 2 - 0.0034), 0.0012, 20)));

  parts.add(materials.gold, plate({ outer: outline, bottom: platformTop, top: floor, bevel: 0.0004, texel: 0.05 }), place);
  parts.add(materials.gold, plate({
    outer: outline, holes: [roundedRectLoop(0, 0, 0.0562, 0.0382, 0.0018, 0, 8), ...holes], bottom: floor, top: 0.0013, bevel: 0.0003, texel: 0.05,
  }), place);
  parts.add(board, plate({
    outer: roundedRectLoop(0, 0, 0.056, 0.038, 0.0016, 0, 8),
    holes: [roundedRectLoop(0, 0, (CHIP.width + 0.7) * MM, (CHIP.depth + 0.7) * MM, 0.0004, 0, 4)],
    bottom: floor, top: -0.00004, bevel: 0.00006, texel: 0.02,
  }), place);
  parts.add(materials.gold, new RoundedBoxGeometry((CHIP.width + 0.3) * MM, 0.0012, (CHIP.depth + 0.3) * MM, 1, 0.0001), at(CHIP_CENTER.x, floor + 0.0006, CHIP_CENTER.z));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    screws.push(at(CHIP_CENTER.x + sx * (width / 2 - 0.0034), 0.0013, CHIP_CENTER.z + sz * (depth / 2 - 0.0034)));
  }

  // Jalur emas, bidang tanah di sekitar chip, dan pagar via
  const copper = new StripBuilder();
  const vias: Matrix4[] = [];
  const traces = boardTraces();
  const toMeters = (p: Vector2): Vector2 => p.clone().multiplyScalar(MM);
  const placedVias: Vector2[] = [];
  const clearOf = (path: readonly Vector2[], v: Vector2): number => {
    let nearest = Infinity;
    for (let i = 1; i < path.length; i++) {
      const [a, b] = [path[i - 1], path[i]];
      const l2 = a.distanceToSquared(b) || 1;
      const t = Math.min(1, Math.max(0, ((v.x - a.x) * (b.x - a.x) + (v.y - a.y) * (b.y - a.y)) / l2));
      nearest = Math.min(nearest, Math.hypot(v.x - a.x - t * (b.x - a.x), v.y - a.y - t * (b.y - a.y)));
    }
    return nearest;
  };
  for (const { path } of traces) {
    copper.add(path.map(toMeters), 0.36 * MM);
    let carried = 0;
    for (let i = 1; i < path.length; i++) {
      const step = path[i].clone().sub(path[i - 1]);
      const length = step.length();
      const normal = new Vector2(-step.y, step.x).divideScalar(length || 1);
      for (let s = 0.95 - carried; s < length; s += 0.95) {
        const p = path[i - 1].clone().addScaledVector(step, s / length);
        for (const o of [-0.74, 0.74]) {
          const v = p.clone().addScaledVector(normal, o);
          const onBoard = Math.abs(v.x) < 26.6 && Math.abs(v.y) < 18.2 && (Math.abs(v.x) > 10.4 || Math.abs(v.y) > 6.9);
          if (onBoard && traces.every((t) => clearOf(t.path, v) > 0.55) && placedVias.every((other) => other.distanceTo(v) > 0.72)) {
            placedVias.push(v);
            vias.push(at(CHIP_CENTER.x + v.x * MM, -0.00001, CHIP_CENTER.z + v.y * MM));
          }
        }
      }
      carried = (carried + length) % 0.95;
    }
  }
  // Pita tanah berlapis emas di sekeliling lubang chip, tempat kawat bond mendarat
  const inner = [(CHIP.width + 0.8) / 2, (CHIP.depth + 0.8) / 2];
  for (const row of [-1, 1]) {
    let from = -inner[0] - 0.75;
    for (let column = 0; column <= CHIP.columns; column++) {
      const to = column === CHIP.columns ? inner[0] + 0.75 : columnX(column) - 0.36;
      copper.rect(((from + to) / 2) * MM, row * (inner[1] + 0.33) * MM, (to - from) * MM, 0.62 * MM, 0.04 * MM);
      from = to + 0.72;
    }
  }
  for (const side of [-1, 1]) copper.rect(side * (inner[0] + 0.4) * MM, 0, 0.7 * MM, (inner[1] * 2 - 0.05) * MM, 0.04 * MM);
  parts.add(materials.gold, copper.build(), place);
  parts.instanced(materials.goldBright, new RingGeometry(0.00013, 0.00027, 14).rotateX(-Math.PI / 2), vias);

  // Konektor tepi
  const connector = turned(chamfered([
    [0, 0], [0.00215, 0], [0.00215, 0.0022], [0.0018, 0.0022], [0.0018, 0.0052], [0.0021, 0.0052], [0.0021, 0.0072], [0, 0.0072],
  ], 0.0002), 28);
  const connectors: Matrix4[] = [];
  for (const side of [-1, 1]) {
    for (let k = 0; k < 8; k++) {
      connectors.push(placed(new Vector3(CHIP_CENTER.x + side * (width / 2 - 0.0002), -0.0042, CHIP_CENTER.z + portZ(k)), new Vector3(side, 0, 0)));
    }
  }
  parts.instanced(materials.goldBright, connector, connectors);
}
