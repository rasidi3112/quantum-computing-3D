import type { Runtime } from '../app/runtime';
import { length } from '../app/format';
import { level, logSpan } from '../app/store';
import { panelRef } from '../app/panels';
import { LEVEL_NAMES } from '../content/levels';
import { tr } from '../i18n';
import { LEVEL_ORDER, LEVEL_SPAN, SCALE_KEYS } from '../world/scales';

const TOP = Math.max(...SCALE_KEYS.map((k) => k.logSpan));
const BOTTOM = Math.min(...SCALE_KEYS.map((k) => k.logSpan));
const place = (value: number): number => ((TOP - value) / (TOP - BOTTOM)) * 100;

const DECADES = Array.from({ length: 9 }, (_, i) => -i);
const MINORS = DECADES.flatMap((d) => [2, 3, 4, 5, 6, 7, 8, 9].map((m) => d + Math.log10(m))).filter((v) => v < TOP && v > BOTTOM);

/** Penggaris logaritmik dari meter sampai nanometer; sekaligus kendali zoom. */
export function Ruler({ runtime }: { runtime: Runtime }) {
  const drag = (event: PointerEvent & { currentTarget: HTMLElement }): void => {
    const box = event.currentTarget.getBoundingClientRect();
    const t = Math.min(1, Math.max(0, (event.clientY - box.top) / box.height));
    runtime.setSpan(TOP - t * (TOP - BOTTOM));
  };
  return (
    <div class="ruler" ref={panelRef('left')}>
      {MINORS.map((v) => <i key={v} class="tick" style={{ top: `${place(v)}%` }} />)}
      {DECADES.map((d) => (
        <div key={d}>
          <i class="tick major" style={{ top: `${place(d)}%` }} />
          <span class="decade" style={{ top: `${place(d)}%` }}>{length(10 ** d)}</span>
        </div>
      ))}
      <div
        class="axis"
        role="slider"
        tabIndex={0}
        aria-label={tr('Field of view', 'Bidang pandang')}
        aria-orientation="vertical"
        aria-valuemin={BOTTOM}
        aria-valuemax={TOP}
        aria-valuenow={Number(logSpan.value.toFixed(2))}
        aria-valuetext={length(10 ** logSpan.value)}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          drag(event);
        }}
        onPointerMove={(event) => {
          if (event.buttons & 1) drag(event);
        }}
        onKeyDown={(event) => {
          const step = event.key === 'ArrowDown' ? -0.25 : event.key === 'ArrowUp' ? 0.25 : 0;
          if (!step) return;
          event.preventDefault();
          runtime.zoom(step);
        }}
      />
      {LEVEL_ORDER.map((id) => (
        <button key={id} type="button" class="stop" aria-current={level.value === id ? 'step' : undefined} style={{ top: `${place(Math.log10(LEVEL_SPAN[id]))}%` }} onClick={() => runtime.goTo(id)}>
          {LEVEL_NAMES[id]()}
        </button>
      ))}
      <div class="handle" style={{ top: `${place(logSpan.value)}%` }}>
        <span>{length(10 ** logSpan.value)}</span>
        <i />
      </div>
    </div>
  );
}
