import { useEffect } from 'preact/hooks';
import type { Runtime } from '../app/runtime';
import { panelRef } from '../app/panels';
import { factsOpen, failure, loading, view, type View } from '../app/store';
import { BuilderView } from './BuilderView';
import { Button } from './controls';
import { FactsDialog } from './FactsDialog';
import { MachineView } from './MachineView';
import { ProblemView } from './ProblemView';

const VIEWS: readonly { readonly id: View; readonly name: string }[] = [
  { id: 'mesin', name: 'Jelajahi mesin' },
  { id: 'masalah', name: 'Pecahkan masalah' },
  { id: 'rakit', name: 'Rakit sirkuit' },
];

export function App({ runtime }: { runtime: Runtime | null }) {
  const progress = loading.value;
  const current = view.value;
  useEffect(() => {
    document.querySelector<HTMLElement>('#app')!.dataset.view = current;
  }, [current]);
  return (
    <>
      {runtime && !progress && (
        <>
          <header class="topbar" ref={panelRef('top')}>
            <nav class="views" aria-label="Bagian utama">
              {VIEWS.map(({ id, name }) => <button key={id} type="button" aria-current={view.value === id ? 'page' : undefined} onClick={() => { view.value = id; }}>{name}</button>)}
            </nav>
            <Button onClick={() => { factsOpen.value = true; }}>Fakta dan sumber</Button>
          </header>
          {view.value === 'mesin' && <MachineView runtime={runtime} />}
          {view.value === 'masalah' && <ProblemView runtime={runtime} />}
          {view.value === 'rakit' && <BuilderView runtime={runtime} />}
          <FactsDialog />
        </>
      )}
      <div class={`loading ${progress || failure.value ? '' : 'done'}`} role="status">
        {failure.value ? (
          <>
            <h1>Tampilan 3D tidak bisa dibuka</h1>
            <p>{failure.value}</p>
          </>
        ) : (
          <>
            <h1>Komputer kuantum, dari ruang lab sampai atomnya</h1>
            <div class="progress"><i style={{ width: `${progress ? (progress.done / progress.total) * 100 : 100}%` }} /></div>
            <p>{progress?.label}</p>
          </>
        )}
      </div>
    </>
  );
}
