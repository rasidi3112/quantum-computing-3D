import type { ComponentChildren } from 'preact';
import { SOURCES, type SourceId } from '../../app/sources';
import { tr } from '../../i18n';
import { phaseCss } from '../../statespace/phase';

export const GOLD = 'var(--gold-chart)';
export const BLUE = 'var(--blue-chart)';

export function Honest({ title = tr('What is simplified here', 'Yang disederhanakan di sini'), children }: { title?: string; children: ComponentChildren }) {
  return (
    <div class="honest">
      <h3>{title}</h3>
      <p>{children}</p>
    </div>
  );
}

export function Cites({ ids }: { ids: readonly SourceId[] }) {
  return (
    <p class="sources">
      {tr('Sources', 'Sumber')}: {ids.map((id, i) => <span key={id}>{i > 0 && '; '}<a href={SOURCES[id].url} target="_blank" rel="noreferrer">{SOURCES[id].title()}</a></span>)}
    </p>
  );
}

const WHEEL = `conic-gradient(from 90deg, ${Array.from({ length: 25 }, (_, i) => phaseCss((-i / 24) * 2 * Math.PI)).join(', ')})`;

/** Legenda warna fase, dipakai di semua adegan yang memperlihatkan amplitudo. */
export function PhaseLegend({ children }: { children: ComponentChildren }) {
  return (
    <div class="phase">
      <i style={{ background: WHEEL }} />
      <span>{children}</span>
    </div>
  );
}
