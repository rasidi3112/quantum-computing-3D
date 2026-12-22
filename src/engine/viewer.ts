import {
  PCFShadowMap, SRGBColorSpace, Vector3, WebGLRenderer, type PerspectiveCamera, type Scene,
} from 'three';
import { damp, discSample, halton } from './math';
import { Pipeline, type Look } from './pipeline';

/** Seberapa banyak adegan berubah pada bingkai ini. */
export type Activity = 'moving' | 'subtle' | 'still';

export interface Insets {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export interface Viewport {
  /** Ukuran kanvas dalam piksel CSS. */
  readonly width: number;
  readonly height: number;
  /** Area bebas yang tidak tertutup panel. */
  readonly freeWidth: number;
  readonly freeHeight: number;
}

export interface Stage {
  readonly scene: Scene;
  readonly camera: PerspectiveCamera;
  readonly look: Look;
  /** Jarak dari kamera ke bidang fokus. */
  focusDistance: number;
  update(dt: number, viewport: Viewport): Activity;
  /** Geser sumber cahaya sedikit pada sampel ke-n supaya bayangan menjadi lembut. */
  jitter(sample: number): void;
}

const STILL_SAMPLES = 144;
const MAX_PIXELS = 2_700_000;
const MIN_SCALE = 0.55;

export class Viewer {
  readonly renderer: WebGLRenderer;
  readonly canvas: HTMLCanvasElement;
  /** Dipanggil tiap bingkai setelah kamera final, untuk label DOM. */
  onFrame: ((viewport: Viewport) => void) | null = null;
  private readonly pipeline: Pipeline;
  private stage: Stage | null = null;
  private readonly targetInsets: Insets = { left: 0, right: 0, top: 0, bottom: 0 };
  /** Panel yang sedang menutupi kanvas, sudah dihaluskan. */
  readonly insets: Insets = { left: 0, right: 0, top: 0, bottom: 0 };
  private width = 1;
  private height = 1;
  private scale = 1;
  private last = 0;
  private slowWindows = 0;
  private fastWindows = 0;
  private ceiling = 1;
  private movingTime = 0;
  private movingFrames = 0;
  private dirty = true;
  private readonly right = new Vector3();
  private readonly up = new Vector3();
  private readonly savedPosition = new Vector3();

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.renderer = new WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, depth: false, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.autoClear = false;
    this.renderer.setClearColor(0x000000, 1);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.info.autoReset = false;
    this.pipeline = new Pipeline(this.renderer, 4);
    new ResizeObserver(() => this.resize()).observe(canvas.parentElement ?? canvas);
    this.resize();
  }

  start(): void {
    this.renderer.setAnimationLoop((now) => this.frame(now));
  }

  setStage(stage: Stage, dissolve: boolean): void {
    if (this.stage === stage) return;
    if (dissolve && this.stage) this.pipeline.beginDissolve();
    this.stage = stage;
    this.pipeline.setStage(stage.scene, stage.camera);
    this.renderer.shadowMap.needsUpdate = true;
    this.dirty = true;
  }

  /** Panel yang menutupi kanvas; titik fokus digeser ke tengah area yang tersisa. */
  setInsets(insets: Insets, immediate = false): void {
    Object.assign(this.targetInsets, insets);
    if (immediate) Object.assign(this.insets, insets);
    this.dirty = true;
  }

  invalidate(): void {
    this.dirty = true;
  }

  private resize(): void {
    const parent = this.canvas.parentElement ?? this.canvas;
    this.width = Math.max(1, parent.clientWidth);
    this.height = Math.max(1, parent.clientHeight);
    this.applySize();
  }

  private applySize(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const budget = Math.sqrt(MAX_PIXELS / (this.width * this.height));
    const ratio = Math.min(dpr, budget) * this.scale;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(this.width, this.height, false);
    this.pipeline.setSize(Math.floor(this.width * ratio), Math.floor(this.height * ratio));
    this.dirty = true;
  }

  /**
   * Sesuaikan resolusi dengan kemampuan perangkat, hanya dari bingkai yang benar-benar bergerak.
   * Jeda panjang (tab tersembunyi, jendela tertutup) diabaikan. Sekali sebuah tingkat terbukti
   * terlalu berat, tingkat itu tidak dicoba lagi supaya resolusi tidak naik-turun.
   */
  private watchPerformance(rawDt: number, moving: boolean): void {
    if (!moving || document.hidden || rawDt > 0.12) {
      this.movingTime = 0;
      this.movingFrames = 0;
      return;
    }
    this.movingTime += rawDt;
    this.movingFrames++;
    if (this.movingFrames < 40) return;
    const average = this.movingTime / this.movingFrames;
    this.movingTime = 0;
    this.movingFrames = 0;
    if (average > 1 / 34) {
      this.fastWindows = 0;
      if (++this.slowWindows < 2 || this.scale <= MIN_SCALE) return;
      this.slowWindows = 0;
      this.ceiling = this.scale * 0.99;
      this.scale = Math.max(MIN_SCALE, this.scale * 0.84);
      this.applySize();
    } else {
      this.slowWindows = 0;
      const next = Math.min(1, this.scale / 0.84);
      if (average > 1 / 55 || this.scale >= 1 || next > this.ceiling || ++this.fastWindows < 4) return;
      this.fastWindows = 0;
      this.scale = next;
      this.applySize();
    }
  }

  private frame(now: number): void {
    const { stage, pipeline } = this;
    const rawDt = this.last === 0 ? 1 / 60 : (now - this.last) / 1000;
    this.last = now;
    if (!stage) return;
    const dt = Math.min(rawDt, 0.05);

    let shifting = false;
    for (const side of ['left', 'right', 'top', 'bottom'] as const) {
      const next = damp(this.insets[side], this.targetInsets[side], 7, dt);
      if (Math.abs(next - this.targetInsets[side]) > 0.4) shifting = true;
      this.insets[side] = Math.abs(next - this.targetInsets[side]) > 0.4 ? next : this.targetInsets[side];
    }
    const viewport: Viewport = {
      width: this.width,
      height: this.height,
      freeWidth: Math.max(80, this.width - this.insets.left - this.insets.right),
      freeHeight: Math.max(80, this.height - this.insets.top - this.insets.bottom),
    };

    let activity = stage.update(dt, viewport);
    if (shifting || this.dirty) activity = 'moving';
    this.dirty = false;
    const { accumulator } = pipeline;
    if (activity === 'moving') accumulator.samples = 0;
    this.watchPerformance(rawDt, activity === 'moving');
    if (activity === 'still' && accumulator.samples >= STILL_SAMPLES && !accumulator.dissolving) return;

    const { camera } = stage;
    const sample = activity === 'subtle' ? accumulator.samples % 32 : accumulator.samples;
    this.savedPosition.copy(camera.position);
    camera.aspect = this.width / this.height;
    camera.updateProjectionMatrix();
    const shiftX = (this.insets.left - this.insets.right) / this.width;
    const shiftY = (this.insets.bottom - this.insets.top) / this.height;
    camera.projectionMatrix.elements[8] -= shiftX;
    camera.projectionMatrix.elements[9] -= shiftY;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    camera.updateMatrixWorld();
    this.onFrame?.(viewport);

    stage.jitter(activity === 'moving' ? 0 : sample);
    if (sample > 0 && activity !== 'moving') this.applyLens(camera, stage, sample);
    this.renderer.info.reset();
    pipeline.render(stage.scene, camera, stage.look, activity !== 'moving', activity === 'subtle' ? 0.34 : 0, dt);
    camera.position.copy(this.savedPosition);
    camera.updateMatrixWorld();
  }

  /** Geser piksel (anti-alias) dan titik pandang di dalam bukaan lensa (blur kedalaman). */
  private applyLens(camera: PerspectiveCamera, stage: Stage, sample: number): void {
    const { width, height } = this.pipeline.size;
    const e = camera.projectionMatrix.elements;
    e[8] -= ((halton(sample, 2) - 0.5) * 2) / width;
    e[9] -= ((halton(sample, 3) - 0.5) * 2) / height;
    // Bukaan melebar bertahap: gambar tampak seperti kamera yang sedang mencari fokus.
    const aperture = stage.look.aperture * Math.min(1, sample / 10);
    if (aperture > 0) {
      const [dx, dy] = discSample(sample);
      const lx = dx * aperture;
      const ly = dy * aperture;
      this.right.setFromMatrixColumn(camera.matrixWorld, 0);
      this.up.setFromMatrixColumn(camera.matrixWorld, 1);
      camera.position.addScaledVector(this.right, lx).addScaledVector(this.up, ly);
      e[8] -= (e[0] * lx) / stage.focusDistance;
      e[9] -= (e[5] * ly) / stage.focusDistance;
      camera.updateMatrixWorld();
    }
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }

  /** Untuk pemeriksaan kinerja di konsol. */
  get stats(): { samples: number; triangles: number; calls: number; scale: number; pixels: string } {
    const { render } = this.renderer.info;
    const { width, height } = this.pipeline.size;
    return { samples: this.pipeline.accumulator.samples, triangles: render.triangles, calls: render.calls, scale: this.scale, pixels: `${width}x${height}` };
  }
}
