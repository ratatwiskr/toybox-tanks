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
  textContent: string | null;
  setAttribute(name: string, value: string): void;
}

export interface SoundButtonRoot {
  querySelectorAll(selector: string): Iterable<SoundButton>;
}

export function createSoundToggle(
  audio: AudioLike,
  settings: AudioSettings,
  root: SoundButtonRoot,
) {
  const label = (): string => (settings.muted ? 'Sound off' : 'Sound on');
  const sync = (): void => {
    for (const button of root.querySelectorAll('[data-action="sound"]')) {
      button.textContent = label();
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
