import { decimal } from '../app/format';
import type { CircuitPlayer } from '../app/player';
import { panelRef } from '../app/panels';
import { tr } from '../i18n';
import { CircuitView } from './CircuitView';
import { Button } from './controls';
import { BackIcon, ForwardIcon, PauseIcon, PlayIcon } from './icons';

const SPEEDS = [0.5, 1, 2, 4];

/** Pemutar di bawah kanvas: cerita babak saat ini, kendali waktu, dan sirkuitnya. */
export function Transport({ player }: { player: CircuitPlayer }) {
  const { sections } = player.program.value;
  const section = sections[player.section.value];
  const playing = player.playing.value;
  const speed = player.speed.value;
  return (
    <section class="dock" ref={panelRef('bottom')} aria-label={tr('Circuit player', 'Pemutar sirkuit')}>
      <div class="story">
        <PlayerButtons player={player} playing={playing} />
        <div aria-live="polite">
          <h3>{section?.title()}</h3>
          <p>{section?.text()}</p>
        </div>
        <button type="button" class="speed" aria-label={tr('Change speed', 'Ganti kecepatan')} onClick={() => { player.speed.value = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]; }}>
          {decimal(speed, speed < 1 ? 1 : 0)}×
        </button>
      </div>
      <CircuitView player={player} />
    </section>
  );
}

export function PlayerButtons({ player, playing }: { player: CircuitPlayer; playing: boolean }) {
  const done = player.position.value >= player.length.value;
  return (
    <div class="player">
      <Button kind="icon" label={tr('Step back', 'Mundur satu langkah')} onClick={() => player.step(-1)} disabled={player.position.value <= 0}><BackIcon /></Button>
      <Button kind="icon" class="play" label={playing ? tr('Pause', 'Jeda') : done ? tr('Replay', 'Putar ulang') : tr('Play', 'Putar')} onClick={() => player.toggle()}>
        {playing ? <PauseIcon /> : <PlayIcon />}
      </Button>
      <Button kind="icon" label={tr('Step forward', 'Maju satu langkah')} onClick={() => player.step(1)} disabled={done}><ForwardIcon /></Button>
    </div>
  );
}
