import './controls.css';
import type { AudioSettings } from './sound-toggle';
import type { AudioSession } from './session';

export interface AudioControls {
  remove(): void;
  sync(): void;
}

export function createAudioControls(
  parent: HTMLElement,
  audio: AudioSession,
  settings: AudioSettings,
  clearInput: () => void,
  onSettingsChange?: () => void,
): AudioControls {
  const tools = parent.querySelector<HTMLElement>('.tools');
  if (tools === null) {
    throw new Error('Missing toolbar for audio controls');
  }
  const controls = document.createElement('details');
  controls.className = 'audio-controls';
  const summary = document.createElement('summary');
  summary.textContent = 'Audio';
  const panel = document.createElement('fieldset');
  panel.className = 'audio-panel';
  const legend = document.createElement('legend');
  legend.textContent = 'Audio settings';
  panel.append(legend);
  controls.append(summary, panel);
  const enable = document.createElement('button');
  enable.type = 'button';
  enable.textContent = 'Enable audio';
  const mute = document.createElement('button');
  mute.type = 'button';
  mute.textContent = 'Mute audio';
  mute.setAttribute('aria-pressed', 'false');
  panel.append(enable, mute);
  function slider(labelText: string, value: string): HTMLInputElement {
    const label = document.createElement('label');
    label.textContent = labelText;
    const input = document.createElement('input');
    input.type = 'range';
    input.min = '0';
    input.max = '1';
    input.step = '0.05';
    input.value = value;
    label.append(input);
    panel.append(label);
    return input;
  }

  const music = slider('Music volume', String(settings.music));
  const effects = slider('Effects volume', String(settings.effects));
  const close = document.createElement('button');
  close.type = 'button';
  close.textContent = 'Close audio settings';
  panel.append(close);

  function sync(): void {
    mute.setAttribute('aria-pressed', String(settings.muted));
    mute.textContent = settings.muted ? 'Unmute audio' : 'Mute audio';
    music.value = String(settings.music);
    effects.value = String(settings.effects);
  }

  function update(): void {
    settings.music = music.valueAsNumber;
    settings.effects = effects.valueAsNumber;
    audio.setLevels(settings);
    sync();
    onSettingsChange?.();
  }
  const abort = new AbortController();
  const options = { signal: abort.signal };
  enable.addEventListener(
    'click',
    () => {
      void audio.unlock().then((ready) => {
        enable.textContent = ready ? 'Audio context ready · retry' : 'Enable audio · retry';
      });
    },
    options,
  );
  mute.addEventListener(
    'click',
    () => {
      settings.muted = !settings.muted;
      update();
    },
    options,
  );
  close.addEventListener(
    'click',
    () => {
      controls.open = false;
      summary.focus({ preventScroll: true });
    },
    options,
  );
  music.addEventListener('input', update, options);
  effects.addEventListener('input', update, options);
  controls.addEventListener(
    'keydown',
    (event) => {
      if (event.code === 'Escape') {
        controls.open = false;
        summary.focus({ preventScroll: true });
        event.preventDefault();
      }
    },
    options,
  );
  for (const type of ['keydown', 'keyup', 'pointerdown']) {
    controls.addEventListener(
      type,
      (event) => {
        clearInput();
        event.stopPropagation();
      },
      options,
    );
  }
  tools.append(controls);
  sync();
  return {
    sync,
    remove() {
      abort.abort();
      controls.remove();
    },
  };
}
