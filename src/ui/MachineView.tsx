import type { Runtime } from '../app/runtime';
import { decimal, length } from '../app/format';
import { panelRef } from '../app/panels';
import { SOURCES } from '../app/sources';
import { labelsOn, level, metersPerPixel, phaseDifference, sheetOpen, shieldsOn, signalsOn, waveOn, narrow } from '../app/store';
import { LEVEL_ENTER, LEVELS } from '../content/levels';
import { language, tr } from '../i18n';
import { LEVEL_ORDER } from '../world/scales';
import { Button, Slider, Toggle } from './controls';
import { DownIcon, MinusIcon, PlusIcon, ResetIcon, UpIcon } from './icons';
import { LevelTuner } from './LevelTuner';
import { Ruler } from './Ruler';

export function MachineView({ runtime }: { runtime: Runtime }) {
  const id = level.value;
  const content = LEVELS[language.value][id];
  const index = LEVEL_ORDER.indexOf(id);
  const next = LEVEL_ORDER[index + 1];
  return (
    <>
      <Ruler runtime={runtime} />
      <div class="viewbar" ref={panelRef('bottom')}>
        <Zoomers runtime={runtime} />
        <Toggle on={labelsOn.value} onChange={(on) => { labelsOn.value = on; }}>{tr('Labels', 'Label')}</Toggle>
        {(id === 'lab' || id === 'kriostat') && <Toggle on={shieldsOn.value} onChange={(on) => { shieldsOn.value = on; }}>{tr('Shields', 'Pelindung')}</Toggle>}
        {(id === 'kriostat' || id === 'sampel' || id === 'chip' || id === 'transmon') && <Toggle on={signalsOn.value} onChange={(on) => { signalsOn.value = on; }}>{tr('Signals', 'Sinyal')}</Toggle>}
        {(id === 'atom' || id === 'sambungan') && (
          <Toggle on={waveOn.value} onChange={(on) => {
            waveOn.value = on;
            if (on && level.value !== 'atom') runtime.goTo('atom');
          }}>{tr('Wave', 'Gelombang')}</Toggle>
        )}
        <ScaleBar />
      </div>
      <aside class={`panel ${sheetOpen.value ? 'open' : ''}`} ref={panelRef(narrow.value ? 'bottom' : 'right')}>
        <Grip />
        <div class="scroll" key={id}>
          <div class="stack">
            <p class="size">{content.size}</p>
            <h1>{content.title}</h1>
          </div>
          <p class="lead">{content.lead}</p>
          {id === 'atom' && waveOn.value && <WaveControl />}
          {signalsOn.value && (id === 'kriostat' || id === 'sampel' || id === 'chip' || id === 'transmon') && <SignalNote chip={id === 'chip' || id === 'transmon'} />}
          <div class="stack">{content.body.map((text) => <p key={text}>{text}</p>)}</div>
          {id === 'transmon' && <LevelTuner />}
          <dl class="facts">
            {content.facts.map(([value, meaning]) => <div key={value}><dt>{value}</dt><dd>{meaning}</dd></div>)}
          </dl>
          <div class="honest">
            <h3>{tr('What is simplified here', 'Yang disederhanakan di sini')}</h3>
            <p>{content.honest}</p>
          </div>
          <p class="sources">
            {tr('Sources', 'Sumber')}: {content.sources.map((s, i) => <span key={s}>{i > 0 && '; '}<a href={SOURCES[s].url} target="_blank" rel="noreferrer">{SOURCES[s].title()}</a></span>)}
          </p>
        </div>
        <footer>
          <Button kind="icon" label={tr('Up one level', 'Naik satu tingkat')} onClick={() => runtime.step(-1)} disabled={index === 0}><UpIcon /></Button>
          {next
            ? <Button kind="primary" onClick={() => runtime.step(1)}>{LEVEL_ENTER[next]()} <DownIcon /></Button>
            : <Button kind="primary" onClick={() => runtime.goTo('lab')}>{LEVEL_ENTER.lab()} <UpIcon /></Button>}
        </footer>
      </aside>
    </>
  );
}

export function Grip() {
  return (
    <button
      type="button"
      class="grip"
      aria-expanded={sheetOpen.value}
      aria-label={sheetOpen.value ? tr('Collapse panel', 'Ciutkan panel') : tr('Expand panel', 'Lebarkan panel')}
      hidden={!narrow.value}
      onClick={() => { sheetOpen.value = !sheetOpen.value; }}
    />
  );
}

export function Zoomers({ runtime }: { runtime: Runtime }) {
  const [out, into, reset] = [tr('Zoom out', 'Perkecil'), tr('Zoom in', 'Perbesar'), tr('Reset the view', 'Kembalikan pandangan')];
  return (
    <div class="zoomers">
      <button type="button" aria-label={out} title={out} onClick={() => runtime.zoom(0.3)}><MinusIcon /></button>
      <button type="button" aria-label={into} title={into} onClick={() => runtime.zoom(-0.3)}><PlusIcon /></button>
      <button type="button" aria-label={reset} title={reset} onClick={() => runtime.resetView()}><ResetIcon /></button>
    </div>
  );
}

function ScaleBar() {
  const perPixel = metersPerPixel.value;
  const target = perPixel * 130;
  const power = 10 ** Math.floor(Math.log10(target));
  const size = [5, 2, 1].map((m) => m * power).find((v) => v <= target) ?? power;
  return (
    <div class="scalebar" aria-hidden="true">
      <span>{length(size)}</span>
      <i style={{ width: `${size / perPixel}px` }} />
    </div>
  );
}

function SignalNote({ chip }: { chip: boolean }) {
  return (
    <div class="honest">
      <h3>{tr('The signals you see are an illustration', 'Sinyal yang kamu lihat adalah ilustrasi')}</h3>
      <p>
        {chip
          ? tr('The glow in a resonator depicts its electric field: strongest at both ends, zero in the middle, and changing sign billions of times per second.', 'Cahaya di resonator menggambarkan medan listriknya: paling kuat di kedua ujung, nol di tengah, dan berganti tanda miliaran kali per detik.')
          : tr('Gold goes down to the chip, blue carries the answer back up. Real pulses are invisible and travel at about 70% of the speed of light.', 'Emas turun ke chip, biru membawa jawaban ke atas. Pulsa aslinya tak kasatmata dan melesat sekitar 70% kecepatan cahaya.')}
      </p>
    </div>
  );
}

function WaveControl() {
  const phi = phaseDifference.value;
  return (
    <div class="stack">
      <Slider label={tr('Phase difference between the two sides', 'Beda fase kedua sisi')} value={phi} min={0} max={2 * Math.PI} step={0.01} shown={`${decimal(phi / Math.PI, 2)} π`} onInput={(v) => { phaseDifference.value = v; }} />
      <dl class="facts">
        <div><dt>{decimal(Math.sin(phi) + 0, 2)}</dt><dd>{tr('current relative to its maximum, from the Josephson relation', 'arus dibanding arus maksimum, mengikuti hubungan Josephson')} <span class="math">I = I₀ sin φ</span></dd></div>
      </dl>
      <p class="sources">{tr('Sheet height = size of the wave, color = its phase. The decay inside the oxide is softened so you can see it.', 'Tinggi lembaran = besar gelombang, warna = fasenya. Peluruhan di dalam oksida diperlunak supaya terlihat.')}</p>
    </div>
  );
}
