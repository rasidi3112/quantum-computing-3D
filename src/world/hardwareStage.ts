import { Color, DirectionalLight, FogExp2, Group, Scene, Vector3, type WebGLRenderer } from 'three';
import { monotoneCurve, smoothstep } from '../engine/math';
import { createMaterials } from '../engine/materials';
import type { Look } from '../engine/pipeline';
import { ScaleCamera } from '../engine/scaleCamera';
import { createStudioEnvironment, KeyLight } from '../engine/studio';
import type { Activity, Stage, Viewport } from '../engine/viewer';
import { tr } from '../i18n';
import { BarrierAtoms } from './atoms';
import { buildChip } from './chip';
import { CooperWave } from './cooperWave';
import { buildCryostat } from './cryostat';
import { createFilmMaterials } from './filmMaterials';
import { buildJunction } from './junction';
import { buildLab } from './lab';
import { buildSampleStage } from './sampleStage';
import { LEVEL_SPAN, SCALE_KEYS } from './scales';
import { Shields } from './shields';
import { SignalOverlay, type SignalPath } from './signals';
import { buildTransmon } from './transmon';

/** Satu lapisan skala: isinya dimodelkan dalam satuannya sendiri, tampil pada rentang zoom tertentu. */
interface Layer {
  readonly group: Group;
  /** Meter per satuan lokal. */
  readonly unit: number;
  /** Rentang pandang (meter) saat lapisan ini perlu digambar. */
  readonly from: number;
  readonly to: number;
}

const log = Math.log10;
const BACKDROP = new Color(0x06080a);
const KEY_DIRECTION = new Vector3(-0.62, 0.72, 0.66);
const RIM_DIRECTION = new Vector3(0.9, 0.35, -0.75);

const CURVES = {
  fog: monotoneCurve([[log(4e-9), 0.012], [log(1e-6), 0.02], [log(0.01), 0.02], [log(0.4), 0.021], [log(1.5), 0.0165], [log(3.5), 0.0085], [log(4.6), 0.007]]),
  aperture: monotoneCurve([[log(4e-9), 0.1], [log(1e-6), 0.13], [log(0.02), 0.12], [log(0.36), 0.15], [log(1.5), 0.12], [log(3.5), 0.045], [log(4.6), 0.03]]),
  environment: monotoneCurve([[log(0.02), 1.05], [log(0.4), 1], [log(1.5), 0.92], [log(3.5), 0.55], [log(4.6), 0.5]]),
};

export class HardwareStage implements Stage {
  readonly scene = new Scene();
  readonly controls: ScaleCamera;
  readonly look: Look = { aoRadius: 0.6, aoIntensity: 2.6, bloom: 0.4, exposure: 1, aperture: 0.1 };
  /** Pilihan tampilan dari antarmuka. */
  readonly options = { shields: false, signals: false, wave: false, phaseDifference: Math.PI / 2 };
  private readonly layers: Layer[] = [];
  private readonly key: KeyLight;
  private readonly fog = new FogExp2(BACKDROP, 0.012);
  private readonly renderer: WebGLRenderer;
  private atoms: BarrierAtoms | null = null;
  private shields: Shields | null = null;
  private signals: SignalOverlay | null = null;
  private readonly wave = new CooperWave();
  private waveOpacity = 0;
  private lastPhase = NaN;
  private lastScale = 0;

  constructor(renderer: WebGLRenderer) {
    this.renderer = renderer;
    renderer.localClippingEnabled = true;
    this.controls = new ScaleCamera(SCALE_KEYS, log(LEVEL_SPAN.kriostat));
    this.scene.background = BACKDROP;
    this.scene.fog = this.fog;
    this.scene.environment = createStudioEnvironment(renderer);
    this.key = new KeyLight(KEY_DIRECTION, 0xfff0dc, 2.7, 9.5, 0.075);
    const rim = new DirectionalLight(0x9cc7ff, 1.7);
    rim.position.copy(RIM_DIRECTION).multiplyScalar(20);
    this.scene.add(this.key.light, rim);
  }

  get camera() {
    return this.controls.camera;
  }

  get focusDistance(): number {
    return this.controls.focusDistance;
  }

  /** Benar saat tabung pelindung menutupi isi mesin. */
  get covered(): boolean {
    return this.shields?.covering ?? false;
  }

  /** Bangun model bertahap supaya layar pemuatan tetap responsif. */
  async build(report: (done: number, total: number, label: string) => Promise<void>): Promise<void> {
    const materials = createMaterials();
    const film = createFilmMaterials();
    const paths: SignalPath[] = [];
    const wrap = (...objects: Group['children']): Group => new Group().add(...objects);
    const steps: [string, () => Layer][] = [
      [tr('Assembling the cryostat', 'Merakit kriostat'), () => ({ group: buildCryostat(materials, paths), unit: 1, from: 0.05, to: Infinity })],
      [tr('Mounting the chip package', 'Memasang kemasan chip'), () => ({ group: buildSampleStage(materials, paths), unit: 1, from: 0.0022, to: Infinity })],
      [tr('Routing the signal lines', 'Menarik jalur sinyal'), () => {
        this.signals = new SignalOverlay(paths);
        return { group: wrap(this.signals.cables), unit: 1, from: 0.03, to: Infinity };
      }],
      [tr('Printing the 16-qubit chip', 'Mencetak chip 16 qubit'), () => ({ group: buildChip(film).add(this.signals!.resonators), unit: 1e-3, from: 4e-5, to: 0.6 })],
      [tr('Making the transmon', 'Membuat transmon'), () => ({ group: buildTransmon(film), unit: 1e-6, from: 5e-7, to: 0.05 })],
      [tr('Growing the Josephson junction', 'Menumbuhkan sambungan Josephson'), () => ({ group: buildJunction(film), unit: 1e-6, from: 2.6e-8, to: 6e-4 })],
      [tr('Placing the atoms', 'Menyusun atom'), () => {
        this.atoms = new BarrierAtoms(KEY_DIRECTION, RIM_DIRECTION);
        return { group: wrap(this.atoms.mesh, this.wave.mesh), unit: 1e-9, from: 0, to: 1.6e-7 };
      }],
      [tr('Preparing the shields', 'Menyiapkan pelindung'), () => {
        this.shields = new Shields(materials);
        return { group: wrap(this.shields.group), unit: 1, from: 0.4, to: Infinity };
      }],
      [tr('Setting up the lab', 'Menata laboratorium'), () => ({ group: buildLab(materials), unit: 1, from: 0.22, to: Infinity })],
    ];
    for (const [i, [label, build]] of steps.entries()) {
      await report(i, steps.length, label);
      const layer = build();
      this.layers.push(layer);
      this.scene.add(layer.group);
    }
    await report(steps.length, steps.length, tr('Ready', 'Siap'));
  }

  update(dt: number, viewport: Viewport): Activity {
    const moved = this.controls.update(dt, viewport);
    const { span, logSpan, worldPerMeter, focusHeight } = this.controls;
    for (const { group, unit, from, to } of this.layers) {
      group.visible = span >= from && span <= to;
      if (!group.visible) continue;
      group.scale.setScalar(unit * worldPerMeter);
      group.position.set(0, -focusHeight * worldPerMeter, 0);
    }
    this.atoms?.update(span);
    this.fog.density = CURVES.fog(logSpan);
    this.look.aperture = CURVES.aperture(logSpan);
    this.scene.environmentIntensity = CURVES.environment(logSpan);

    const shielding = this.shields?.update(this.options.shields, span, worldPerMeter, focusHeight, dt) ?? false;
    if (worldPerMeter !== this.lastScale || shielding) {
      this.lastScale = worldPerMeter;
      this.renderer.shadowMap.needsUpdate = true;
    }
    const waving = this.updateWave(span, dt);
    if (this.signals) this.signals.visible = this.options.signals;
    if (moved || shielding || waving) {
      if (this.options.signals) this.signals?.advance(dt);
      return 'moving';
    }
    if (this.options.signals && span > 2.5e-4 && span < 2.6) {
      this.signals?.advance(dt);
      return 'subtle';
    }
    return 'still';
  }

  private updateWave(span: number, dt: number): boolean {
    const target = this.options.wave ? smoothstep(4.2e-8, 2.2e-8, span) : 0;
    const before = this.waveOpacity;
    const step = dt / 0.5;
    this.waveOpacity = target > before ? Math.min(target, before + step) : Math.max(target, before - step);
    this.wave.opacity = this.waveOpacity * 0.92;
    this.wave.difference = this.options.phaseDifference;
    const changed = this.waveOpacity !== before || (this.waveOpacity > 0 && this.lastPhase !== this.options.phaseDifference);
    this.lastPhase = this.options.phaseDifference;
    return changed;
  }

  jitter(sample: number): void {
    this.key.jitter(sample);
    if (sample > 0) this.renderer.shadowMap.needsUpdate = true;
  }

  /** Proyeksikan titik fisik (meter dari pusat zoom) ke piksel layar. */
  project(point: Vector3, viewport: Viewport, out = new Vector3()): Vector3 {
    const { worldPerMeter, focusHeight } = this.controls;
    out.copy(point);
    out.y -= focusHeight;
    out.multiplyScalar(worldPerMeter).applyMatrix4(this.camera.matrixWorldInverse).applyMatrix4(this.camera.projectionMatrix);
    out.x = (out.x * 0.5 + 0.5) * viewport.width;
    out.y = (0.5 - out.y * 0.5) * viewport.height;
    return out;
  }
}
