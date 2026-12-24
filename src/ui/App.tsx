import { useEffect, useState } from 'preact/hooks';
import type { Runtime } from '../app/runtime';
import { enterFullscreen, exitFullscreen } from '../app/fullscreen';
import { panelRef } from '../app/panels';
import { clean, factsOpen, failure, loading, view, type View } from '../app/store';
import { language, setLanguage, text, tr, type Language, type Text } from '../i18n';
import { BuilderView } from './BuilderView';
import { Button } from './controls';
import { FactsDialog } from './FactsDialog';
import { ExpandIcon, ShrinkIcon } from './icons';
import { MachineView } from './MachineView';
import { ProblemView } from './ProblemView';

const VIEWS: readonly { readonly id: View; readonly name: Text }[] = [
  { id: 'mesin', name: text('Explore the machine', 'Jelajahi mesin') },
  { id: 'masalah', name: text('Solve problems', 'Pecahkan masalah') },
  { id: 'rakit', name: text('Build a circuit', 'Rakit sirkuit') },
];

const LANGUAGES: readonly { readonly code: Language; readonly name: string }[] = [
  { code: 'en', name: 'English' },
  { code: 'id', name: 'Bahasa Indonesia' },
];

export function App({ runtime }: { runtime: Runtime | null }) {
  const progress = loading.value;
  const current = view.value;
  useEffect(() => {
    document.querySelector<HTMLElement>('#app')!.dataset.view = current;
  }, [current]);
  return (
    <>
      {runtime && !progress && clean.value && <CleanScreen />}
      {runtime && !progress && !clean.value && (
        <>
          <header class="topbar" ref={panelRef('top')}>
            <nav class="views" aria-label={tr('Main sections', 'Bagian utama')}>
              {VIEWS.map(({ id, name }) => <button key={id} type="button" aria-current={view.value === id ? 'page' : undefined} onClick={() => { view.value = id; }}>{name()}</button>)}
            </nav>
            <div class="actions">
              <LanguageSwitch />
              <Button onClick={() => { factsOpen.value = true; }}>{tr('Facts and sources', 'Fakta dan sumber')}</Button>
              <Button kind="icon" label={tr('Full screen (F)', 'Layar penuh (F)')} onClick={enterFullscreen}><ExpandIcon /></Button>
            </div>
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
            <h1>{tr('The 3D view cannot be opened', 'Tampilan 3D tidak bisa dibuka')}</h1>
            <p>{failure.value}</p>
          </>
        ) : (
          <>
            <h1>{tr('A quantum computer, from the lab to its atoms', 'Komputer kuantum, dari ruang lab sampai atomnya')}</h1>
            <div class="progress"><i style={{ width: `${progress ? (progress.done / progress.total) * 100 : 100}%` }} /></div>
            <p>{progress?.label}</p>
          </>
        )}
      </div>
    </>
  );
}

/** Satu-satunya tombol di layar penuh. Ia menghilang saat tetikus diam supaya gambarnya bersih. */
function CleanScreen() {
  const [awake, setAwake] = useState(true);
  useEffect(() => {
    let timer = 0;
    const wake = (): void => {
      setAwake(true);
      clearTimeout(timer);
      timer = window.setTimeout(() => setAwake(false), 2200);
    };
    // Memutar gambar sambil menekan tetikus tidak perlu memunculkan tombolnya.
    const move = (event: PointerEvent): void => {
      if (event.buttons === 0) wake();
    };
    wake();
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', wake);
    window.addEventListener('focusin', wake);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', wake);
      window.removeEventListener('focusin', wake);
    };
  }, []);
  useEffect(() => {
    const { dataset } = document.querySelector<HTMLElement>('#app')!;
    dataset.clean = awake ? 'awake' : 'idle';
    return () => {
      delete dataset.clean;
    };
  }, [awake]);
  return (
    <div class="leave">
      <Button kind="icon" label={tr('Leave full screen (Esc)', 'Keluar dari layar penuh (Esc)')} onClick={exitFullscreen}><ShrinkIcon /></Button>
    </div>
  );
}

function LanguageSwitch() {
  return (
    <div class="languages" role="group" aria-label={tr('Language', 'Bahasa')}>
      {LANGUAGES.map(({ code, name }) => (
        <button key={code} type="button" lang={code} title={name} aria-label={name} aria-pressed={language.value === code} onClick={() => setLanguage(code)}>
          {code.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
