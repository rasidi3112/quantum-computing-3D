import type { ComponentType } from 'preact';
import { panelRef } from '../app/panels';
import type { Runtime } from '../app/runtime';
import { labelsOn, narrow, problem, sheetOpen, type ProblemId } from '../app/store';
import type { CircuitPlayer } from '../app/player';
import { text, tr, type Text } from '../i18n';
import { basics } from '../problems/basics';
import { grover } from '../problems/grover';
import { shor } from '../problems/shor';
import { Toggle } from './controls';
import { Grip, Zoomers } from './MachineView';
import { BasicsPanel } from './problems/BasicsPanel';
import { CorrectionPanel } from './problems/CorrectionPanel';
import { GroverPanel } from './problems/GroverPanel';
import { HydrogenPanel } from './problems/HydrogenPanel';
import { MaxCutPanel } from './problems/MaxCutPanel';
import { ShorPanel } from './problems/ShorPanel';
import { Transport } from './Transport';

interface Entry {
  readonly id: ProblemId;
  readonly name: Text;
  /** Seberapa unggul dibanding komputer biasa, apa adanya. */
  readonly standing: Text;
  readonly Panel: ComponentType;
  readonly player?: CircuitPlayer;
}

const ENTRIES: readonly Entry[] = [
  { id: 'dasar', name: text('Entanglement', 'Keterikatan'), standing: text('The basis for the rest', 'Dasar semua yang lain'), Panel: BasicsPanel, player: basics.player },
  { id: 'grover', name: text('Search', 'Mencari'), standing: text('Proven, square root', 'Terbukti, akar kuadrat'), Panel: GroverPanel, player: grover.player },
  { id: 'shor', name: text('Factoring', 'Memfaktorkan'), standing: text('Very fast, no machine yet', 'Sangat cepat, mesinnya belum ada'), Panel: ShorPanel, player: shor.player },
  { id: 'hidrogen', name: text('Molecular energy', 'Energi molekul'), standing: text('Most promising', 'Paling menjanjikan'), Panel: HydrogenPanel },
  { id: 'maxcut', name: text('Splitting a network', 'Membagi jaringan'), standing: text('No proven advantage', 'Belum terbukti unggul'), Panel: MaxCutPanel },
  { id: 'koreksi', name: text('Fighting errors', 'Melawan galat'), standing: text('Needed for everything', 'Syarat untuk semuanya'), Panel: CorrectionPanel },
];

export function ProblemView({ runtime }: { runtime: Runtime }) {
  const entry = ENTRIES.find((e) => e.id === problem.value)!;
  const { Panel, player } = entry;
  return (
    <>
      <nav class="problems" ref={panelRef(narrow.value ? 'top' : 'left')} aria-label={tr('Choose a problem', 'Pilih masalah')}>
        {ENTRIES.map((e) => (
          <button key={e.id} type="button" aria-current={e.id === entry.id} onClick={() => { problem.value = e.id; }}>
            <strong>{e.name()}</strong>
            <span>{e.standing()}</span>
          </button>
        ))}
        {!narrow.value && (
          <div class="row" style={{ padding: '6px 6px 4px' }}>
            <Zoomers runtime={runtime} />
            <Toggle on={labelsOn.value} onChange={(on) => { labelsOn.value = on; }}>{tr('Labels', 'Label')}</Toggle>
          </div>
        )}
      </nav>
      {player && <Transport key={entry.id} player={player} />}
      <aside class={`panel ${sheetOpen.value ? 'open' : ''}`} ref={panelRef(narrow.value ? 'bottom' : 'right')}>
        <Grip />
        <div class="scroll" key={entry.id}><Panel /></div>
      </aside>
    </>
  );
}
