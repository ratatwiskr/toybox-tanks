import { describe, expect, it, vi } from 'vitest';

import { createSoundToggle, soundButtonMarkup } from '../../src/audio/sound-toggle';

interface FakeButton {
  innerHTML: string;
  attributes: Record<string, string>;
  dataset: { action?: string };
  setAttribute(name: string, value: string): void;
}

function button(action = 'sound'): FakeButton {
  return {
    innerHTML: '',
    attributes: {},
    dataset: { action },
    setAttribute(name: string, value: string) {
      this.attributes[name] = value;
    },
  };
}

describe('soundButtonMarkup', () => {
  it('renders a decorative speaker icon before the visible label', () => {
    const on = soundButtonMarkup(false);
    expect(on).toContain('class="sound-icon"');
    expect(on).toContain('aria-hidden="true"');
    expect(on).toContain('focusable="false"');
    expect(on).toContain('<span class="sound-label">Sound on</span>');
    expect(soundButtonMarkup(true)).toContain('<span class="sound-label">Sound off</span>');
  });
});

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

    expect(buttons[0]?.innerHTML).toContain('Sound on');
    expect(buttons[0]?.innerHTML).toContain('sound-icon');
    expect(buttons[0]?.attributes['aria-pressed']).toBe('true');
    expect(buttons[1]?.attributes['aria-pressed']).toBe('true');
    expect(buttons[2]?.innerHTML).toBe('');

    await toggle.toggle();

    expect(settings.muted).toBe(true);
    expect(audio.unlock).toHaveBeenCalledTimes(1);
    expect(audio.setLevels).toHaveBeenCalledWith(settings);
    expect(calls).toEqual(['unlock', 'setLevels']);
    expect(buttons[0]?.innerHTML).toContain('Sound off');
    expect(buttons[0]?.attributes['aria-pressed']).toBe('false');
    expect(buttons[1]?.innerHTML).toContain('Sound off');

    await toggle.toggle();

    expect(settings.muted).toBe(false);
    expect(buttons[0]?.innerHTML).toContain('Sound on');
    expect(buttons[0]?.attributes['aria-pressed']).toBe('true');
  });
});
