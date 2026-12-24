import { effect, untracked } from '@preact/signals';
import { Vector2, Vector3 } from 'three';
import type { Stage, Viewport } from '../engine/viewer';
import { Viewer } from '../engine/viewer';
import { language } from '../i18n';
import { basics } from '../problems/basics';
import { builder } from '../problems/builder';
import { correction } from '../problems/correction';
import { grover } from '../problems/grover';
import { hydrogen } from '../problems/hydrogen';
import { maxcut } from '../problems/maxcut';
import { shor } from '../problems/shor';
import type { Controller } from '../problems/types';
import { StateStage } from '../statespace/stateStage';
import { HardwareStage } from '../world/hardwareStage';
import { HARDWARE_LABELS } from '../world/labels';
import { LEVEL_ORDER, LEVEL_SPAN, nearestLevel, type LevelId } from '../world/scales';
import { LabelLayer, type ScreenLabel } from './labelLayer';
import {
  clean, factsOpen, labelsOn, level, loading, logSpan, metersPerPixel, narrow, phaseDifference, problem, reducedMotion, shieldsOn, signalsOn, view, waveOn,
  type ProblemId,
} from './store';

export const CONTROLLERS: Record<ProblemId, Controller> = {
  dasar: basics, grover, shor, hidrogen: hydrogen, maxcut, koreksi: correction,
};

/** Penghubung antara sinyal antarmuka dan dua panggung 3D. */
export class Runtime {
  readonly viewer: Viewer;
  readonly hardware: HardwareStage;
  readonly state: StateStage;
  private readonly labels: LabelLayer;
  private active: Controller | null = null;

  constructor(canvas: HTMLCanvasElement, labelRoot: HTMLElement) {
    this.viewer = new Viewer(canvas);
    this.hardware = new HardwareStage(this.viewer.renderer);
    this.state = new StateStage(this.viewer.renderer);
    this.labels = new LabelLayer(labelRoot);
  }

  async start(): Promise<void> {
    const pause = (): Promise<void> => new Promise((resolve) => {
      setTimeout(resolve);
    });
    await this.hardware.build(async (done, total, label) => {
      loading.value = { done, total, label };
      await pause();
    });
    this.state.onTick = (dt) => this.active?.tick(this.state, dt) ?? false;
    this.viewer.onFrame = (viewport) => this.drawLabels(viewport);
    this.connect();
    this.attachInput();
    loading.value = null;
    if (!reducedMotion.value && view.value === 'mesin') {
      // Pembuka: masuk dari ruangan menuju mesin.
      this.hardware.controls.jumpTo(Math.log10(3.9));
      this.hardware.controls.flyTo(Math.log10(LEVEL_SPAN.kriostat), 3.4);
    }
    this.viewer.start();
  }

  private connect(): void {
    effect(() => {
      Object.assign(this.hardware.options, {
        shields: shieldsOn.value, signals: signalsOn.value, wave: waveOn.value, phaseDifference: phaseDifference.value,
      });
      this.viewer.invalidate();
    });
    effect(() => {
      void labelsOn.value;
      void narrow.value;
      void language.value;
      void clean.value;
      this.viewer.invalidate();
    });
    let previous: Stage | null = null;
    effect(() => {
      const where = view.value;
      const which = problem.value;
      // Hanya `view` dan `problem` yang boleh memicu perpindahan panggung.
      untracked(() => {
        const stage: Stage = where === 'mesin' ? this.hardware : this.state;
        if (where === 'mesin') this.active = null;
        else {
          this.active = where === 'rakit' ? builder : CONTROLLERS[which];
          this.active.enter(this.state);
        }
        this.labels.clear();
        this.viewer.setStage(stage, previous !== null);
        previous = stage;
      });
    });
  }

  private attachInput(): void {
    const { canvas } = this.viewer;
    // Satu kanvas dipakai dua panggung: kendali hanya aktif untuk panggung yang sedang tampil.
    this.hardware.controls.attach(canvas, () => view.value === 'mesin');
    this.state.controls.attach(canvas, () => view.value !== 'mesin');
    let start: { x: number; y: number; time: number } | null = null;
    canvas.addEventListener('pointerdown', (event) => {
      start = { x: event.clientX, y: event.clientY, time: performance.now() };
    });
    canvas.addEventListener('pointerup', (event) => {
      if (!start || view.value === 'mesin') return;
      const still = Math.hypot(event.clientX - start.x, event.clientY - start.y) < 6 && performance.now() - start.time < 450;
      start = null;
      if (!still || !this.active?.pick) return;
      const box = canvas.getBoundingClientRect();
      const ndc = new Vector2(((event.clientX - box.left) / box.width) * 2 - 1, 1 - ((event.clientY - box.top) / box.height) * 2);
      this.active.pick(this.state, ndc);
      this.viewer.invalidate();
    });
  }

  goTo(target: LevelId): void {
    const destination = Math.log10(LEVEL_SPAN[target]);
    if (reducedMotion.value) this.hardware.controls.jumpTo(destination);
    else this.hardware.controls.flyTo(destination);
  }

  step(direction: 1 | -1): void {
    const next = LEVEL_ORDER[LEVEL_ORDER.indexOf(level.value) + direction];
    if (next) this.goTo(next);
  }

  /** Dipakai penggaris: langsung ke rentang pandang tertentu. */
  setSpan(value: number): void {
    this.hardware.controls.slideTo(value);
  }

  zoom(decades: number): void {
    (view.value === 'mesin' ? this.hardware : this.state).controls.zoomBy(decades);
  }

  resetView(): void {
    if (view.value === 'mesin') this.goTo(level.value);
    else this.state.home();
  }

  private drawLabels(viewport: Viewport): void {
    const { insets } = this.viewer;
    if (view.value === 'mesin') {
      const { controls } = this.hardware;
      logSpan.value = controls.logSpan;
      level.value = nearestLevel(controls.logSpan);
      metersPerPixel.value = controls.span / Math.min(viewport.freeHeight, viewport.freeWidth * 1.12);
      if (!labelsOn.value || clean.value || factsOpen.value) {
        this.labels.clear();
        return;
      }
      const right = new Vector3().setFromMatrixColumn(controls.camera.matrixWorld, 0);
      const items: ScreenLabel[] = HARDWARE_LABELS
        .filter((l) => !(l.inside && this.hardware.covered) && controls.span >= l.range[0] && controls.span <= l.range[1] && (!narrow.value || l.essential))
        .map((l) => {
          const p = this.hardware.project(l.point(right), viewport);
          return { id: l.id, text: l.text(), detail: narrow.value ? undefined : l.detail?.(), x: p.x, y: p.y, visible: p.z < 1, side: l.side };
        });
      this.labels.drawCallouts(items, viewport, insets);
      return;
    }
    if (!labelsOn.value || clean.value || !this.active || factsOpen.value) {
      this.labels.clear();
      return;
    }
    this.labels.drawTags(this.active.labels(this.state).map((l) => {
      const p = this.state.project(l.point, viewport);
      return { id: l.id, text: l.text, detail: l.detail, x: p.x, y: p.y, visible: p.z < 1, tone: l.tone ?? 'terang' };
    }), viewport, insets);
  }
}
