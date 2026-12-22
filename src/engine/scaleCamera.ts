import { PerspectiveCamera, Vector3 } from 'three';
import { clamp, damp, lerp, monotoneCurve } from './math';
import type { Viewport } from './viewer';

/** Lebar pandang acuan dalam satuan dunia; seluruh adegan diskalakan agar rentang ini tetap. */
export const VIEW = 10;

const FOV = 28;

/** Pose yang disarankan pada skala tertentu. Sudut dalam radian. */
export interface ScaleKey {
  /** log10 dari rentang pandang dalam meter. */
  readonly logSpan: number;
  /** Tinggi titik fokus di atas pusat zoom, meter. */
  readonly focusY: number;
  readonly azimuth: number;
  readonly elevation: number;
  readonly minElevation: number;
  readonly maxElevation: number;
  /** Batas putaran kiri-kanan dari azimuth yang disarankan. */
  readonly swing: number;
}

interface Flight {
  readonly from: { logSpan: number; azimuth: number; elevation: number };
  readonly to: { logSpan: number; azimuth: number; elevation: number };
  readonly seconds: number;
  time: number;
}

/**
 * Kamera "pangkat sepuluh": kamera selalu berjarak tetap, yang berubah adalah skala dunia.
 * Dengan begitu zoom dari ruangan sampai atom tetap presisi dan cahayanya konsisten.
 */
export class ScaleCamera {
  readonly camera = new PerspectiveCamera(FOV, 1, 0.4, 900);
  logSpan: number;
  /** Simpangan pengguna terhadap pose yang disarankan. */
  private azimuthOffset = 0;
  private elevationOffset = 0;
  private targetLogSpan: number;
  private targetAzimuth = 0;
  private targetElevation = 0;
  private readonly pan = new Vector3();
  private readonly targetPan = new Vector3();
  private flight: Flight | null = null;
  private distance = 1;
  private lastPose: number[] = [];
  private curves!: Record<'focusY' | 'azimuth' | 'elevation' | 'minElevation' | 'maxElevation' | 'swing', (x: number) => number>;
  minLogSpan = 0;
  maxLogSpan = 0;
  constructor(keys: readonly ScaleKey[], startLogSpan: number) {
    this.setKeys(keys);
    this.logSpan = startLogSpan;
    this.targetLogSpan = startLogSpan;
  }

  /** Ganti jalur pose, misalnya saat isi panggung berubah. */
  setKeys(keys: readonly ScaleKey[]): void {
    const sorted = keys.toSorted((a, b) => a.logSpan - b.logSpan);
    const curve = (pick: (key: ScaleKey) => number): ((x: number) => number) => monotoneCurve(sorted.map((k) => [k.logSpan, pick(k)]));
    this.curves = {
      focusY: curve((k) => Math.asinh(k.focusY * 1e4)),
      azimuth: curve((k) => k.azimuth),
      elevation: curve((k) => k.elevation),
      minElevation: curve((k) => k.minElevation),
      maxElevation: curve((k) => k.maxElevation),
      swing: curve((k) => k.swing),
    };
    this.minLogSpan = sorted[0].logSpan;
    this.maxLogSpan = sorted[sorted.length - 1].logSpan;
  }

  /** Rentang pandang saat ini, meter. */
  get span(): number {
    return 10 ** this.logSpan;
  }

  /** Meter ke satuan dunia. */
  get worldPerMeter(): number {
    return VIEW / this.span;
  }

  get focusHeight(): number {
    return Math.sinh(this.curves.focusY(this.logSpan)) / 1e4;
  }

  get focusDistance(): number {
    return this.distance;
  }

  get flying(): boolean {
    return this.flight !== null;
  }

  zoomBy(decades: number): void {
    this.flight = null;
    this.targetLogSpan = clamp(this.targetLogSpan + decades, this.minLogSpan, this.maxLogSpan);
    // Selagi masuk lebih dalam, geseran dikembalikan perlahan ke jalur utama.
    if (decades < 0) this.targetPan.multiplyScalar(Math.max(0, 1 + decades * 1.4));
  }

  rotateBy(azimuth: number, elevation: number): void {
    this.flight = null;
    const swing = this.curves.swing(this.logSpan);
    const base = this.curves.elevation(this.logSpan);
    this.targetAzimuth = clamp(this.targetAzimuth + azimuth, -swing, swing);
    this.targetElevation = clamp(
      this.targetElevation + elevation,
      this.curves.minElevation(this.logSpan) - base,
      this.curves.maxElevation(this.logSpan) - base,
    );
  }

  /** Geseran dalam pecahan rentang pandang. */
  panBy(x: number, y: number): void {
    this.flight = null;
    const right = new Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0);
    const up = new Vector3().setFromMatrixColumn(this.camera.matrixWorld, 1);
    this.targetPan.addScaledVector(right, -x * VIEW).addScaledVector(up, y * VIEW).clampLength(0, VIEW * 0.75);
  }

  flyTo(logSpan: number, seconds?: number, azimuthOffset = 0, elevationOffset = 0): void {
    const distance = Math.abs(logSpan - this.logSpan);
    // Ambil arah putar terpendek.
    const turns = Math.round(this.azimuthOffset / (Math.PI * 2));
    this.azimuthOffset -= turns * Math.PI * 2;
    this.targetPan.set(0, 0, 0);
    this.flight = {
      from: { logSpan: this.logSpan, azimuth: this.azimuthOffset, elevation: this.elevationOffset },
      to: { logSpan: clamp(logSpan, this.minLogSpan, this.maxLogSpan), azimuth: azimuthOffset, elevation: elevationOffset },
      seconds: seconds ?? clamp(0.9 + distance * 0.72, 1.1, 6.5),
      time: 0,
    };
  }

  /** Geser rentang pandang dengan redaman, untuk penggaris yang diseret. */
  slideTo(logSpan: number): void {
    this.flight = null;
    this.targetLogSpan = clamp(logSpan, this.minLogSpan, this.maxLogSpan);
    this.targetPan.set(0, 0, 0);
  }

  /** Langsung ke pose tujuan tanpa gerak, untuk pengguna yang meminta sedikit animasi. */
  jumpTo(logSpan: number): void {
    this.flight = null;
    this.logSpan = clamp(logSpan, this.minLogSpan, this.maxLogSpan);
    this.targetLogSpan = this.logSpan;
    this.azimuthOffset = this.targetAzimuth = 0;
    this.elevationOffset = this.targetElevation = 0;
    this.pan.set(0, 0, 0);
    this.targetPan.set(0, 0, 0);
  }

  /** Mengembalikan true selama kamera masih bergerak. */
  update(dt: number, viewport: Viewport): boolean {
    if (this.flight) {
      const { flight } = this;
      flight.time += dt;
      const t = Math.min(1, flight.time / flight.seconds);
      const eased = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
      this.logSpan = lerp(flight.from.logSpan, flight.to.logSpan, eased);
      this.azimuthOffset = lerp(flight.from.azimuth, flight.to.azimuth, eased);
      this.elevationOffset = lerp(flight.from.elevation, flight.to.elevation, eased);
      this.targetLogSpan = this.logSpan;
      this.targetAzimuth = this.azimuthOffset;
      this.targetElevation = this.elevationOffset;
      if (t >= 1) this.flight = null;
    } else {
      this.logSpan = settle(this.logSpan, this.targetLogSpan, 9, dt, 2e-4);
      const swing = this.curves.swing(this.logSpan);
      this.targetAzimuth = clamp(this.targetAzimuth, -swing, swing);
      this.azimuthOffset = settle(this.azimuthOffset, this.targetAzimuth, 10, dt, 1e-4);
      this.elevationOffset = settle(this.elevationOffset, this.targetElevation, 10, dt, 1e-4);
    }
    this.pan.set(
      settle(this.pan.x, this.targetPan.x, 9, dt, 5e-4),
      settle(this.pan.y, this.targetPan.y, 9, dt, 5e-4),
      settle(this.pan.z, this.targetPan.z, 9, dt, 5e-4),
    );

    const reference = Math.min(viewport.freeHeight, viewport.freeWidth * 1.12);
    this.distance = ((VIEW * viewport.height) / reference / 2) / Math.tan((FOV * Math.PI) / 360);
    const azimuth = this.curves.azimuth(this.logSpan) + this.azimuthOffset;
    const elevation = clamp(
      this.curves.elevation(this.logSpan) + this.elevationOffset,
      this.curves.minElevation(this.logSpan),
      this.curves.maxElevation(this.logSpan),
    );
    this.camera.position.set(
      Math.sin(azimuth) * Math.cos(elevation) * this.distance,
      Math.sin(elevation) * this.distance,
      Math.cos(azimuth) * Math.cos(elevation) * this.distance,
    ).add(this.pan);
    this.camera.lookAt(this.pan);
    // Dibandingkan dengan bingkai sebelumnya, jadi lompatan dari luar pun terdeteksi.
    const pose = [this.logSpan, this.azimuthOffset, this.elevationOffset, this.pan.x, this.pan.y, this.pan.z, this.distance];
    const moved = pose.some((v, i) => Math.abs(v - (this.lastPose[i] ?? Infinity)) > 1e-7);
    this.lastPose = pose;
    return moved || this.flight !== null;
  }

  /** Pasang kendali tetikus, sentuh, roda, dan papan ketik; hanya bereaksi selama `enabled`. */
  attach(canvas: HTMLElement, enabled: () => boolean): void {
    const pointers = new Map<number, { x: number; y: number }>();
    let pinch = 0;
    canvas.addEventListener('pointerdown', (event) => {
      if (!enabled()) return;
      canvas.setPointerCapture(event.pointerId);
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      pinch = 0;
    });
    const release = (event: PointerEvent): void => {
      pointers.delete(event.pointerId);
      pinch = 0;
    };
    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', release);
    canvas.addEventListener('pointermove', (event) => {
      const previous = pointers.get(event.pointerId);
      if (!previous) return;
      const size = Math.min(canvas.clientWidth, canvas.clientHeight);
      const dx = (event.clientX - previous.x) / size;
      const dy = (event.clientY - previous.y) / size;
      previous.x = event.clientX;
      previous.y = event.clientY;
      if (pointers.size === 1) {
        if (event.buttons & 2 || event.shiftKey) this.panBy(dx, dy);
        else this.rotateBy(-dx * 3.4, dy * 2.6);
        return;
      }
      const [a, b] = [...pointers.values()];
      const spread = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch > 0) this.zoomBy(-Math.log10(spread / pinch) * 1.6);
      pinch = spread;
      this.panBy(dx / 2, dy / 2);
    });
    canvas.addEventListener('contextmenu', (event) => event.preventDefault());
    canvas.addEventListener('wheel', (event) => {
      event.preventDefault();
      if (!enabled()) return;
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1;
      const speed = event.ctrlKey ? 0.009 : 0.00135;
      this.zoomBy(clamp(event.deltaY * unit * speed, -0.35, 0.35));
    }, { passive: false });
    canvas.addEventListener('dblclick', (event) => {
      if (enabled()) this.zoomBy(event.shiftKey ? 0.6 : -0.6);
    });
    canvas.addEventListener('keydown', (event) => {
      if (!enabled()) return;
      const step = 0.12;
      const actions: Record<string, () => void> = {
        ArrowLeft: () => this.rotateBy(-step, 0),
        ArrowRight: () => this.rotateBy(step, 0),
        ArrowUp: () => this.rotateBy(0, step),
        ArrowDown: () => this.rotateBy(0, -step),
        '+': () => this.zoomBy(-0.25),
        '=': () => this.zoomBy(-0.25),
        '-': () => this.zoomBy(0.25),
      };
      const action = actions[event.key];
      if (!action) return;
      event.preventDefault();
      action();
    });
  }
}

/** Dekati target lalu berhenti tepat di sana, supaya adegan bisa benar-benar diam. */
function settle(from: number, to: number, rate: number, dt: number, epsilon: number): number {
  const next = damp(from, to, rate, dt);
  return Math.abs(next - to) < epsilon ? to : next;
}
