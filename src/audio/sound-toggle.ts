export interface AudioSettings {
  muted: boolean;
  music: number;
  effects: number;
}

export interface AudioLike {
  unlock(): Promise<boolean>;
  setLevels(levels: AudioSettings): void;
}

interface SoundButton {
  innerHTML: string;
  setAttribute(name: string, value: string): void;
}

export interface SoundButtonRoot {
  querySelectorAll(selector: string): Iterable<SoundButton>;
}

const SPEAKER_BASE =
  '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor"/><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>';
const SPEAKER_ON =
  '<path d="M15 9a4 4 0 0 1 0 6M17.8 6.6a7.5 7.5 0 0 1 0 10.8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>';
const SPEAKER_OFF =
  '<path d="M15.5 9.5l4 5m0-5l-4 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>';

export function soundButtonMarkup(muted: boolean): string {
  const label = muted ? 'Sound off' : 'Sound on';
  return `<svg class="sound-icon" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">${SPEAKER_BASE}${muted ? SPEAKER_OFF : SPEAKER_ON}</svg><span class="sound-label">${label}</span>`;
}

export function createSoundToggle(
  audio: AudioLike,
  settings: AudioSettings,
  root: SoundButtonRoot,
) {
  const sync = (): void => {
    for (const button of root.querySelectorAll('[data-action="sound"]')) {
      button.innerHTML = soundButtonMarkup(settings.muted);
      button.setAttribute('aria-pressed', String(!settings.muted));
    }
  };
  const toggle = async (): Promise<void> => {
    settings.muted = !settings.muted;
    await audio.unlock();
    audio.setLevels(settings);
    sync();
  };
  return { toggle, sync, settings };
}
