import {
  AdditiveBlending, BoxGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, RepeatWrapping, Vector3, Color,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Assembly, at, chamfered, hermite, TubeBuilder, turned } from '../engine/geometry';
import type { Materials } from '../engine/materials';
import { painted, roughnessVariation } from '../engine/textures';
import { createRng } from '../quantum/rng';
import { CEILING, FLOOR, stageOf } from './dimensions';

/** Muka depan instrumen rak: konektor, tombol, dan layar kecil digambar sebagai tekstur. */
function rackFace(seed: number) {
  const rng = createRng(seed);
  return painted(512, 1024, (g) => {
    g.fillStyle = '#15181b';
    g.fillRect(0, 0, 512, 1024);
    let y = 8;
    while (y < 1000) {
      const units = rng() < 0.55 ? 1 : rng() < 0.6 ? 2 : 3;
      const h = Math.min(units * 44 - 5, 1016 - y);
      const tone = [34, 46, 58, 200][Math.floor(rng() * 3.35)];
      g.fillStyle = `rgb(${tone},${tone + 2},${tone + 5})`;
      g.fillRect(14, y, 484, h);
      g.fillStyle = 'rgba(255,255,255,0.09)';
      g.fillRect(14, y, 484, 1.5);
      g.fillStyle = 'rgba(0,0,0,0.5)';
      g.fillRect(14, y + h - 2, 484, 2);
      const kind = rng();
      if (kind < 0.55) {
        // Deretan konektor SMA
        const rows = units === 1 ? 1 : 2;
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < 16; c++) {
            const cx = 58 + c * 25.5;
            const cy = y + (h * (r + 1)) / (rows + 1);
            g.fillStyle = '#b98f4b';
            g.beginPath();
            g.arc(cx, cy, 6.2, 0, 7);
            g.fill();
            g.fillStyle = '#1b1510';
            g.beginPath();
            g.arc(cx, cy, 2.6, 0, 7);
            g.fill();
          }
        }
      } else if (kind < 0.78) {
        g.fillStyle = '#0a1518';
        g.fillRect(40, y + 7, 150, h - 14);
        g.strokeStyle = 'rgba(110,190,215,0.75)';
        g.lineWidth = 1.5;
        g.beginPath();
        for (let x = 0; x < 140; x++) {
          const v = Math.sin(x * 0.42) * Math.exp(-(((x - 70) / 30) ** 2));
          g.lineTo(45 + x, y + h / 2 + v * (h / 2 - 11));
        }
        g.stroke();
        for (let k = 0; k < 5; k++) {
          g.fillStyle = '#5b6168';
          g.beginPath();
          g.arc(230 + k * 46, y + h / 2, 8, 0, 7);
          g.fill();
        }
      } else {
        // Kisi ventilasi
        g.fillStyle = 'rgba(0,0,0,0.6)';
        for (let x = 44; x < 470; x += 9) g.fillRect(x, y + 9, 4.5, h - 18);
      }
      y += h + 5;
    }
  });
}

/** Panel depan lemari gas: diagram pipa, katup, dan penunjuk tekanan. */
function gasPanel() {
  return painted(512, 1331, (g) => {
    g.fillStyle = '#d9dad6';
    g.fillRect(0, 0, 512, 1331);
    g.fillStyle = '#2a3136';
    g.fillRect(36, 36, 440, 210);
    g.fillStyle = '#9fd0dd';
    g.font = '600 52px Archivo, Arial, sans-serif';
    ['P1   0.42 mbar', 'P2   518 mbar', 'P3   76 mbar'].forEach((text, i) => g.fillText(text, 64, 100 + i * 56));
    g.strokeStyle = '#5b666d';
    g.lineWidth = 7;
    g.beginPath();
    g.moveTo(90, 330);
    g.lineTo(420, 330);
    g.lineTo(420, 960);
    g.lineTo(90, 960);
    g.closePath();
    g.moveTo(90, 540);
    g.lineTo(420, 540);
    g.moveTo(90, 750);
    g.lineTo(420, 750);
    g.moveTo(255, 330);
    g.lineTo(255, 960);
    g.stroke();
    for (const [x, y] of [[90, 435], [255, 435], [420, 435], [90, 645], [255, 645], [420, 645], [90, 855], [255, 855], [420, 855]]) {
      g.fillStyle = '#f3f3ef';
      g.strokeStyle = '#39434a';
      g.lineWidth = 6;
      g.beginPath();
      g.arc(x, y, 33, 0, 7);
      g.fill();
      g.stroke();
      g.fillStyle = (x + y) % 2 ? '#2f8f6a' : '#a33f31';
      g.beginPath();
      g.arc(x, y, 14, 0, 7);
      g.fill();
    }
    g.fillStyle = '#b9bbb6';
    for (let y = 1060; y < 1290; y += 26) g.fillRect(70, y, 372, 11);
  });
}

/** Ruang lab: lantai epoksi, rak kendali, rangka gantung, dan bundel kabel ke flensa atas. */
export function buildLab(materials: Materials): Group {
  const parts = new Assembly();
  const rng = createRng(77);
  const group = new Group();
  group.name = 'lab';

  const variation = roughnessVariation(256, 31, 0.62, 1);
  variation.repeat.set(5, 5);
  const floorMaterial = new MeshStandardMaterial({ name: 'lantai', color: 0x32383c, roughness: 0.34, metalness: 0.0, roughnessMap: variation });
  const floor = new Mesh(new PlaneGeometry(13, 13).rotateX(-Math.PI / 2), floorMaterial);
  floor.position.y = FLOOR;
  floor.receiveShadow = true;
  group.add(floor);

  const wall = new MeshStandardMaterial({ name: 'dinding', color: 0x3a4348, roughness: 0.85 });
  const seams = painted(1024, 512, (g) => {
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 1024, 512);
    g.fillStyle = 'rgba(0,0,0,0.35)';
    for (let x = 0; x < 1024; x += 128) g.fillRect(x, 0, 2, 512);
    g.fillRect(0, 330, 1024, 2);
  });
  seams.wrapS = RepeatWrapping;
  seams.repeat.set(1.6, 1);
  wall.map = seams;
  const wallHeight = CEILING - FLOOR;
  for (const [x, z, rotation] of [[0, -3.9, 0], [-5.2, 0, Math.PI / 2], [5.2, 0, -Math.PI / 2], [0, 6, Math.PI]] as const) {
    const mesh = new Mesh(new PlaneGeometry(13, wallHeight), wall);
    mesh.position.set(x, FLOOR + wallHeight / 2, z);
    mesh.rotation.y = rotation;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  // Langit-langit dengan lampu garis yang redup
  const ceiling = new Mesh(new PlaneGeometry(13, 13).rotateX(Math.PI / 2), new MeshStandardMaterial({ color: 0x23292d, roughness: 0.9 }));
  ceiling.position.y = CEILING;
  group.add(ceiling);
  const lamp = new MeshBasicMaterial({ color: new Color(0xeaf2ff).multiplyScalar(1.7) });
  for (const x of [-3.2, -1.1, 1.1, 3.2]) {
    parts.add(materials.aluminium, new BoxGeometry(0.17, 0.05, 2.5), at(x, CEILING - 0.03, -1.6));
    parts.add(lamp, new BoxGeometry(0.1, 0.006, 2.4), at(x, CEILING - 0.058, -1.6));
  }

  // Gawang penyangga: dua tiang di sisi, sehingga bagian depan mesin tetap terbuka
  const flangeY = stageOf('flange').y;
  const beamY = flangeY + 0.075;
  for (const s of [-1, 1]) {
    parts.add(materials.black, new RoundedBoxGeometry(0.1, beamY - FLOOR, 0.14, 3, 0.01), at(s * 1.02, (beamY + FLOOR) / 2, -0.12));
    parts.add(materials.darkSteel, new RoundedBoxGeometry(0.24, 0.022, 0.62, 3, 0.006), at(s * 1.02, FLOOR + 0.011, -0.12));
    parts.add(materials.black, new RoundedBoxGeometry(2.14, 0.09, 0.07, 3, 0.01), at(0, beamY, -0.12 + s * 0.2));
    parts.add(materials.darkSteel, new RoundedBoxGeometry(0.09, 0.03, 0.56, 2, 0.005), at(s * 0.3, flangeY + 0.023, 0));
  }

  // Rak instrumen
  const lamps: { position: Vector3; color: number; turn: number }[] = [];
  const racks: { x: number; z: number; turn: number }[] = [
    { x: -2.35, z: -2.75, turn: 0.32 }, { x: -1.6, z: -3.05, turn: 0.18 }, { x: 1.55, z: -3.05, turn: -0.18 },
    { x: 2.3, z: -2.78, turn: -0.32 }, { x: 3.05, z: -2.3, turn: -0.62 }, { x: -3.1, z: -2.25, turn: 0.62 },
  ];
  racks.forEach(({ x, z, turn }, index) => {
    const frame = new Matrix4().makeRotationY(turn).setPosition(x, FLOOR, z);
    parts.add(materials.black, new RoundedBoxGeometry(0.66, 1.98, 0.78, 2, 0.012), frame.clone().multiply(at(0, 1.02, -0.02)));
    const face = new Mesh(new PlaneGeometry(0.56, 1.8), new MeshStandardMaterial({ map: rackFace(index * 17 + 3), roughness: 0.5, metalness: 0.35 }));
    face.applyMatrix4(frame.clone().multiply(at(0, 1.04, 0.3745)));
    group.add(face);
    for (const s of [-1, 1]) parts.add(materials.aluminium, new RoundedBoxGeometry(0.018, 1.82, 0.02, 1, 0.003), frame.clone().multiply(at(s * 0.292, 1.04, 0.38)));
    for (let k = 0; k < 22; k++) {
      const color = [0x49d6a4, 0x49d6a4, 0x5fb4ff, 0xffb347][Math.floor(rng() * 4)];
      const p = new Vector3(-0.24 + rng() * 0.48, 0.2 + rng() * 1.65, 0.384).applyMatrix4(frame);
      lamps.push({ position: p, color, turn });
    }
    // Kabel tambal di muka rak
    const patch = new TubeBuilder();
    for (let k = 0; k < 9; k++) {
      const a = new Vector3(-0.22 + rng() * 0.44, 0.5 + rng() * 1.2, 0.38).applyMatrix4(frame);
      const b = new Vector3(-0.22 + rng() * 0.44, 0.4 + rng() * 1.2, 0.38).applyMatrix4(frame);
      const out = new Vector3(0, 0, 0.35).applyMatrix4(new Matrix4().makeRotationY(turn));
      patch.add(hermite(a, out.clone().setY(-0.25), b, out.clone().negate().setY(-0.1), 18), 0.0042, 6);
    }
    parts.add(index % 2 ? materials.cableBlue : materials.rubber, patch.build());
  });
  // Lampu indikator sebagai pendar lembut, supaya blur lensa menjadi cakram halus
  const glow = painted(64, 64, (g) => {
    const gradient = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(0.3, 'rgba(255,255,255,0.5)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gradient;
    g.fillRect(0, 0, 64, 64);
  });
  for (const color of new Set(lamps.map((l) => l.color))) {
    const material = new MeshBasicMaterial({ color: new Color(color).multiplyScalar(2.6), map: glow, transparent: true, depthWrite: false, blending: AdditiveBlending });
    const own = lamps.filter((l) => l.color === color);
    const mesh = new InstancedMesh(new PlaneGeometry(0.036, 0.036), material, own.length);
    own.forEach((l, i) => mesh.setMatrixAt(i, new Matrix4().makeRotationY(l.turn).setPosition(l.position)));
    mesh.computeBoundingSphere();
    group.add(mesh);
  }

  // Tray kabel dan bundel RF dari rak ke flensa atas
  const trayY = CEILING - 0.42;
  for (const z of [-2.55]) {
    for (const s of [-0.14, 0.14]) parts.add(materials.aluminium, new BoxGeometry(6.4, 0.05, 0.006), at(0, trayY, z + s));
    for (let x = -3.1; x <= 3.1; x += 0.22) parts.add(materials.aluminium, new BoxGeometry(0.02, 0.006, 0.28), at(x, trayY - 0.022, z));
  }
  const bundle = new TubeBuilder();
  const blueBundle = new TubeBuilder();
  for (let k = 0; k < 34; k++) {
    const sx = k % 2 ? 1 : -1;
    const start = new Vector3(sx * (1.3 + rng() * 1.2), trayY + rng() * 0.03, -2.55 + (rng() - 0.5) * 0.22);
    const a = ((k % 2 ? 34 : 146) + (rng() - 0.5) * 34) * (Math.PI / 180);
    const end = new Vector3(Math.cos(a) * 0.17, flangeY + 0.02, Math.sin(a) * 0.17);
    const path = hermite(start, new Vector3(-sx * 1.6, 0.35, 1.6), end, new Vector3(0, -1.35 - rng() * 0.3, 0.1), 40);
    (k % 3 === 0 ? blueBundle : bundle).add(path, 0.0034, 6);
  }
  parts.add(materials.rubber, bundle.build());
  parts.add(materials.cableBlue, blueBundle.build());

  // Kompresor helium di dekat dinding, dengan dua selang ke kepala pulse tube
  const compressor = new Vector3(1.02, FLOOR, -3.3);
  parts.add(materials.ceramic, new RoundedBoxGeometry(0.62, 0.62, 0.56, 3, 0.02), at(compressor.x, FLOOR + 0.33, compressor.z));
  for (let k = 0; k < 9; k++) parts.add(materials.rubber, new BoxGeometry(0.42, 0.014, 0.01), at(compressor.x, FLOOR + 0.16 + k * 0.036, compressor.z + 0.281));
  const hoses = new TubeBuilder();
  const ribbed = (t: number): number => 0.019 + 0.0012 * Math.sin(t * 900);
  for (const s of [-1, 1]) {
    const end = new Vector3(compressor.x + s * 0.11, FLOOR + 0.63, compressor.z - 0.05);
    hoses.add(hermite(new Vector3(0.03 + s * 0.03, 1.43, -0.2), new Vector3(0.2, 0.95, -1.4), end, new Vector3(0, -3.1, -0.2), 64), ribbed, 14);
    parts.add(materials.goldBright, turned(chamfered([[0, 0], [0.032, 0], [0.032, 0.03], [0.024, 0.05], [0, 0.05]], 0.003), 24), at(end.x, FLOOR + 0.635, end.z));
  }

  // Lemari penanganan gas: tempat campuran helium diputar dan dibersihkan
  const cabinet = new Matrix4().makeRotationY(0.95).setPosition(-3.25, FLOOR, -1.3);
  parts.add(materials.ceramic, new RoundedBoxGeometry(0.7, 1.75, 0.62, 3, 0.02), cabinet.clone().multiply(at(0, 0.9, 0)));
  const panel = new Mesh(new PlaneGeometry(0.6, 1.56), new MeshStandardMaterial({ map: gasPanel(), roughness: 0.48, metalness: 0.1 }));
  panel.applyMatrix4(cabinet.clone().multiply(at(0, 0.93, 0.3125)));
  group.add(panel);
  const inlet = new Vector3(0, 1.77, 0).applyMatrix4(cabinet);
  hoses.add(hermite(new Vector3(-0.25, 1.407, 0), new Vector3(-2.2, 0.25, -0.2), inlet, new Vector3(-0.4, -2.3, -0.3), 60), 0.04, 24);
  parts.add(materials.steel, turned(chamfered([[0, 0], [0.062, 0], [0.062, 0.022], [0, 0.022]], 0.003), 40), at(inlet.x, inlet.y - 0.005, inlet.z));
  parts.add(materials.steelTube, hoses.build());

  // Bejana nitrogen cair untuk perangkap dingin
  parts.add(materials.steelSatin, turned(chamfered([
    [0, 0], [0.2, 0], [0.23, 0.05], [0.23, 0.52], [0.19, 0.6], [0.075, 0.66], [0.075, 0.76], [0.09, 0.76], [0.09, 0.79], [0, 0.79],
  ], 0.012), 64), at(-2.4, FLOOR, -0.75));

  group.add(parts.build());
  return group;
}
