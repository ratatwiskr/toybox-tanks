import type { AudioSettings } from './sound-toggle';
import type { AudioSession } from './session';

export interface AudioControls {
  readonly musicRow: HTMLElement;
  readonly effectsRow: HTMLElement;
  remove(): void;
  sync(): void;
}

interface SliderRow {
  readonly row: HTMLLabelElement;
  readonly input: HTMLInputElement;
}

// Left/right adjust the value (design rule 4). Up/down stay free for menu focus
// movement; Home/End/Page keys remain local to the slider.
const SLIDER_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown']);

export function createAudioControls(
  audio: AudioSession,
  settings: AudioSettings,
  clearInput: () => void,
): AudioControls {
  const abort = new AbortController();
  const options = { signal: abort.signal };

  function update(): void {
    settings.music = music.input.valueAsNumber;
    settings.effects = effects.input.valueAsNumber;
    audio.setLevels(settings);
    sync();
  }

  function sync(): void {
    music.input.value = String(settings.music);
    effects.input.value = String(settings.effects);
  }

  function sliderRow(labelText: string, value: number, name: string): SliderRow {
    const row = document.createElement('label');
    row.className = 'option-row';
    const label = document.createElement('span');
    label.textContent = labelText;
    const input = document.createElement('input');
    input.type = 'range';
    input.min = '0';
    input.max = '1';
    input.step = '0.05';
    input.value = String(value);
    input.setAttribute('aria-label', name);
    input.addEventListener('input', update, options);
    row.append(label, input);
    // Keep slider keys local, but let Escape, Tab, and up/down reach the menu so
    // the player can leave or move off a focused slider.
    for (const type of ['keydown', 'keyup', 'pointerdown'] as const) {
      row.addEventListener(
        type,
        (event) => {
          clearInput();
          if (event instanceof KeyboardEvent && !SLIDER_KEYS.has(event.key)) {
            return;
          }
          event.stopPropagation();
        },
        options,
      );
    }
    return { row, input };
  }

  const music = sliderRow('Music', settings.music, 'Music volume');
  const effects = sliderRow('Effects', settings.effects, 'Effects volume');

  return {
    musicRow: music.row,
    effectsRow: effects.row,
    sync,
    remove() {
      abort.abort();
      music.row.remove();
      effects.row.remove();
    },
  };
}
