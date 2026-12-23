import { Color, DirectionalLight, FogExp2, Group, Plane, Raycaster, Scene, Vector2, Vector3, type WebGLRenderer } from 'three';
import type { Look } from '../engine/pipeline';
import { ScaleCamera, VIEW, type ScaleKey } from '../engine/scaleCamera';
import { createStudioEnvironment, KeyLight } from '../engine/studio';
import type { Activity, Stage, Viewport } from '../engine/viewer';
import type { StateVector } from '../quantum/state';
import { AmplitudeField, type FieldLayout, type FieldMode } from './amplitudeField';
import { BlochSpheres } from './bloch';
import { StageFloor } from './floor';
import { EnergyLandscape } from './landscape';
import { MoleculeCloud } from './molecule';
import { SurfaceLattice } from './surfaceLattice';

export interface Pose {
  readonly span: number;
  readonly focusY: number;
  readonly azimuth: number;
  readonly elevation: number;
  /** Pengali rentang di layar tegak, untuk isi yang melebar. */
  readonly portrait?: number;
}

export type StateScene = 'medan' | 'bloch' | 'molekul' | 'lanskap' | 'kode';

const BACKDROP = new Color(0x07090b);
const deg = (v: number): number => (v * Math.PI) / 180;
const SWING = Math.PI * 40;

/** Jalur kamera tiap adegan: rentang dekat, wajar, dan jauh. */
function keysFor(span: number, focusY: number, azimuth: number, elevation: number): ScaleKey[] {
  const key = (s: number, e: number): ScaleKey => ({
    logSpan: Math.log10(s), focusY, azimuth, elevation: deg(e), minElevation: deg(3), maxElevation: deg(87), swing: SWING,
  });
  return [key(span * 0.14, elevation * 0.8), key(span, elevation), key(span * 2.6, elevation * 1.2)];
}

/**
 * Panggung matematika: bukan tempat fisik. Semua yang tampil di sini dibaca langsung
 * dari vektor keadaan simulator.
 */
export class StateStage implements Stage {
  readonly scene = new Scene();
  readonly controls: ScaleCamera;
  readonly look: Look = { aoRadius: 0.7, aoIntensity: 2.2, bloom: 0.55, exposure: 1, aperture: 0.045 };
  readonly field = new AmplitudeField();
  readonly bloch = new BlochSpheres();
  readonly molecule = new MoleculeCloud();
  readonly landscape = new EnergyLandscape();
  readonly lattice = new SurfaceLattice();
  /** Dipanggil tiap bingkai untuk memajukan waktu; mengembalikan true bila isi berubah. */
  onTick: ((dt: number) => boolean) | null = null;
  current: StateScene = 'medan';
  /** Hanya isi yang diskalakan; lampu dan bayangannya tetap dalam satuan pandang. */
  private readonly content = new Group();
  private readonly floor = new StageFloor();
  private readonly key: KeyLight;
  private readonly renderer: WebGLRenderer;
  private lastScale = 0;
  private homeSpan = 12;
  private changed = true;

  constructor(renderer: WebGLRenderer) {
    this.renderer = renderer;
    this.controls = new ScaleCamera(keysFor(12, 1, 0.5, 26), Math.log10(12));
    this.scene.background = BACKDROP;
    this.scene.fog = new FogExp2(BACKDROP, 0.019);
    this.scene.environment = createStudioEnvironment(renderer);
    this.scene.environmentIntensity = 0.62;
    this.key = new KeyLight(new Vector3(-0.5, 0.95, 0.5), 0xfff1df, 1.7, 9.5, 0.09);
    const rim = new DirectionalLight(0x8fbcf5, 1.2);
    rim.position.set(12, 6, -14);
    this.content.add(this.floor.mesh, this.field.group, this.bloch.group, this.molecule.group, this.landscape.group, this.lattice.group);
    this.scene.add(this.key.light, rim, this.content);
    this.show('medan', { span: 12, focusY: 1, azimuth: 0.5, elevation: 26 }, true);
  }

  get camera() {
    return this.controls.camera;
  }

  get focusDistance(): number {
    return this.controls.focusDistance;
  }

  /** Pilih isi panggung dan pose kameranya. */
  show(scene: StateScene, pose: Pose, immediate = false): void {
    const portrait = window.innerWidth < window.innerHeight;
    const span = pose.span * (portrait ? pose.portrait ?? 1.12 : 1);
    this.current = scene;
    this.field.group.visible = scene === 'medan' || scene === 'bloch';
    this.bloch.group.visible = scene === 'bloch';
    this.molecule.group.visible = scene === 'molekul';
    this.landscape.group.visible = scene === 'lanskap';
    this.lattice.group.visible = scene === 'kode';
    if (scene !== 'medan' && scene !== 'bloch') this.floor.hideGrid();
    this.homeSpan = span;
    this.controls.setKeys(keysFor(span, pose.focusY, pose.azimuth, pose.elevation));
    if (immediate) this.controls.jumpTo(Math.log10(span));
    else this.controls.flyTo(Math.log10(span), 1.1);
    this.changed = true;
  }

  home(): void {
    this.controls.flyTo(Math.log10(this.homeSpan), 0.9);
  }

  configureField(qubits: number, layout: FieldLayout, offset = new Vector3(), height?: number): void {
    this.field.configure(qubits, layout, height);
    this.field.group.position.copy(offset);
    this.floor.setGrid(layout.width, layout.depth, layout.columns, layout.rows);
    this.floor.mesh.position.copy(offset).setY(0);
    this.changed = true;
  }

  setState(state: StateVector, mode: FieldMode, dt: number, snap: boolean, record: boolean): void {
    this.field.update(state, mode, dt, snap);
    if (this.current === 'bloch') this.bloch.update(state, record);
    this.changed = true;
  }

  markChanged(): void {
    this.changed = true;
  }

  update(dt: number, viewport: Viewport): Activity {
    if (this.onTick?.(dt)) this.changed = true;
    const moved = this.controls.update(dt, viewport);
    const scale = this.controls.worldPerMeter;
    this.content.scale.setScalar(scale);
    this.content.position.y = -this.controls.focusHeight * scale;
    if (scale !== this.lastScale || this.changed) {
      this.lastScale = scale;
      this.renderer.shadowMap.needsUpdate = true;
    }
    const busy = moved || this.changed;
    this.changed = false;
    return busy ? 'moving' : 'still';
  }

  jitter(sample: number): void {
    this.key.jitter(sample);
    if (sample > 0) this.renderer.shadowMap.needsUpdate = true;
  }

  project(point: Vector3, viewport: Viewport, out = new Vector3()): Vector3 {
    const scale = this.controls.worldPerMeter;
    out.copy(point);
    out.y -= this.controls.focusHeight;
    out.multiplyScalar(scale).applyMatrix4(this.camera.matrixWorldInverse).applyMatrix4(this.camera.projectionMatrix);
    out.x = (out.x * 0.5 + 0.5) * viewport.width;
    out.y = (0.5 - out.y * 0.5) * viewport.height;
    return out;
  }

  /** Titik di bidang mendatar pada ketinggian tertentu di bawah kursor (koordinat panggung). */
  groundPoint(ndc: Vector2, height: number): Vector3 | null {
    const scale = this.controls.worldPerMeter;
    const ray = new Raycaster();
    ray.setFromCamera(ndc, this.camera);
    const plane = new Plane(new Vector3(0, 1, 0), -(height - this.controls.focusHeight) * scale);
    const hit = ray.ray.intersectPlane(plane, new Vector3());
    if (!hit) return null;
    hit.divideScalar(scale);
    hit.y += this.controls.focusHeight;
    return hit;
  }
}

export { VIEW };
