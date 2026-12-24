import '@fontsource-variable/archivo/wdth.css';
import './ui/styles.css';
import { effect } from '@preact/signals';
import { render } from 'preact';
import { watchFullscreen } from './app/fullscreen';
import { onPanelsChange } from './app/panels';
import { Runtime } from './app/runtime';
import { failure, loading } from './app/store';
import { language, tr } from './i18n';
import { App } from './ui/App';

const canvas = document.querySelector<HTMLCanvasElement>('#scene')!;
const labels = document.querySelector<HTMLElement>('#labels')!;
const mount = document.querySelector<HTMLElement>('#ui')!;

// Kanvas dan elemen <html> berada di luar Preact, jadi bahasanya diperbarui di sini.
effect(() => {
  document.documentElement.lang = language.value;
  canvas.setAttribute('aria-label', tr(
    '3D view. Drag to rotate, scroll or pinch to zoom, arrow keys to rotate, plus and minus to zoom.',
    'Tampilan 3D. Geser untuk memutar, gulir atau cubit untuk memperbesar, panah untuk memutar, plus dan minus untuk zoom.',
  ));
});

render(<App runtime={null} />, mount);

try {
  const runtime = new Runtime(canvas, labels);
  render(<App runtime={runtime} />, mount);
  onPanelsChange((insets) => runtime.viewer.setInsets(insets));
  watchFullscreen();
  await runtime.start();
  if (import.meta.env.DEV) Object.assign(window, { runtime });
} catch (error) {
  console.error(error);
  loading.value = null;
  failure.value = tr(
    'This browser does not provide WebGL 2, or its graphics acceleration is turned off. Try updating the browser or turning on hardware acceleration.',
    'Peramban ini tidak menyediakan WebGL 2, atau akselerasi grafisnya sedang mati. Coba perbarui peramban atau aktifkan akselerasi perangkat keras.',
  );
}
