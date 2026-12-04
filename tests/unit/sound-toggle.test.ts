import { describe, expect, it, vi } from 'vitest';

import { createSoundToggle } from '../../src/audio/sound-toggle';

interface FakeButton {
  textContent: string;
  attributes: Record<string, string>;
  dataset: { action?: string };
  setAttribute(name: string, value: string): void;
}

function button(action = 'sound'): FakeButton {
  return {
    textContent: '',
    attributes: {},
    dataset: { action },
    setAttribute(name: string, value: string) {
      this.attributes[name] = value;
    },
  };
}

describe('createSoundToggle', () => {
  it('toggles muted, unlocks then applies levels, and syncs all sound buttons', async () => {
    const calls: string[] = [];
    const audio = {
      unlock: vi.fn(() => {
        calls.push('unlock');
        return Promise.resolve(true);
      }),
      setLevels: vi.fn(() => {
        calls.push('setLevels');
      }),
    };
    const settings = { muted: false, music: 0.2, effects: 0.7 };
    const buttons = [button(), button(), button('other')];
    const root = {
      querySelectorAll: vi.fn(() => buttons.filter((entry) => entry.dataset.action === 'sound')),
    };

    const toggle = createSoundToggle(audio, settings, root);
    toggle.sync();

    expect(buttons[0]?.textContent).toBe('Sound on');
    expect(buttons[0]?.attributes['aria-pressed']).toBe('true');
    expect(buttons[1]?.attributes['aria-pressed']).toBe('true');
    expect(buttons[2]?.textContent).toBe('');

    await toggle.toggle();

    expect(settings.muted).toBe(true);
    expect(audio.unlock).toHaveBeenCalledTimes(1);
    expect(audio.setLevels).toHaveBeenCalledWith(settings);
    expect(calls).toEqual(['unlock', 'setLevels']);
    expect(buttons[0]?.textContent).toBe('Sound off');
    expect(buttons[0]?.attributes['aria-pressed']).toBe('false');
    expect(buttons[1]?.textContent).toBe('Sound off');

    await toggle.toggle();

    expect(settings.muted).toBe(false);
    expect(buttons[0]?.textContent).toBe('Sound on');
    expect(buttons[0]?.attributes['aria-pressed']).toBe('true');
  });
});
