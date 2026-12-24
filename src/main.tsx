import '@fontsource-variable/archivo/wdth.css';
import './ui/styles.css';
import { render } from 'preact';
import { onPanelsChange } from './app/panels';
import { Runtime } from './app/runtime';
import { failure, loading } from './app/store';
import { App } from './ui/App';

const canvas = document.querySelector<HTMLCanvasElement>('#scene')!;
const labels = document.querySelector<HTMLElement>('#labels')!;
const mount = document.querySelector<HTMLElement>('#ui')!;

render(<App runtime={null} />, mount);

try {
  const runtime = new Runtime(canvas, labels);
  render(<App runtime={runtime} />, mount);
  onPanelsChange((insets) => runtime.viewer.setInsets(insets));
  await runtime.start();
  if (import.meta.env.DEV) Object.assign(window, { runtime });
} catch (error) {
  console.error(error);
  loading.value = null;
  failure.value = 'Peramban ini tidak menyediakan WebGL 2, atau akselerasi grafisnya sedang mati. Coba perbarui peramban atau aktifkan akselerasi perangkat keras.';
}
