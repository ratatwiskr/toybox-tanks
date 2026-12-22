import { describe, expect, it, vi } from 'vitest';
import { createAudioSession, type Playback } from '../../src/audio/session';
import { soundForEvent } from '../../src/audio/events';
import type { SimulationEvent } from '../../src/sim/types';

function setup(allowed = true) {
  const playback = {
    unlock: vi.fn(() => Promise.resolve(allowed)),
    effect: vi.fn(),
    music: vi.fn(),
    stopEffects: vi.fn(),
    levels: vi.fn(),
    dispose: vi.fn(),
  } satisfies Playback;
  return { playback, audio: createAudioSession(playback) };
}

describe('audio session', () => {
  it('maps lethal damage to one tank-pop cue, hits to tank cues and defeat to silence', () => {
    expect(soundForEvent({ type: 'shot', faction: 'player' })).toBe('cannonFirePlayer');
    expect(soundForEvent({ type: 'shot', faction: 'enemy' })).toBe('cannonFireEnemy');
    expect(soundForEvent({ type: 'damage', faction: 'player', destroyed: false })).toBe(
      'tankHitPlayer',
    );
    expect(soundForEvent({ type: 'damage', faction: 'enemy', destroyed: false })).toBe(
      'tankHitEnemy',
    );
    expect(soundForEvent({ type: 'damage', faction: 'player', destroyed: true })).toBe(
      'tankPopPlayer',
    );
    expect(soundForEvent({ type: 'damage', faction: 'enemy', destroyed: true })).toBe(
      'tankPopEnemy',
    );
    expect(soundForEvent({ type: 'outcome', state: 'defeat' })).toBeNull();
    expect(soundForEvent({ type: 'outcome', state: 'cleared' })).toBe('roomClear');
    expect(soundForEvent({ type: 'outcome', state: 'completed' })).toBe('gameComplete');
    expect(soundForEvent({ type: 'wave-clear', wave: 2 })).toBe('waveClear');
    expect(soundForEvent({ type: 'wave-revive', id: 'p2' })).toBe('waveRevive');
  });

  it('maps mine, arc, telegraph and revive events to their own cues', () => {
    expect(soundForEvent({ type: 'mine', action: 'laid', faction: 'player' })).toBe('minePlace');
    expect(soundForEvent({ type: 'mine', action: 'warning', faction: 'player' })).toBe(
      'mineArmTick',
    );
    expect(soundForEvent({ type: 'mine', action: 'detonated', faction: 'player' })).toBe(
      'explosionMine',
    );
    expect(soundForEvent({ type: 'arc', action: 'charging', faction: 'player' })).toBe(
      'mortarCharge',
    );
    expect(soundForEvent({ type: 'arc', action: 'canceled', faction: 'player' })).toBe(
      'mortarCancel',
    );
    expect(soundForEvent({ type: 'arc', action: 'launched', faction: 'player' })).toBe(
      'mortarLaunch',
    );
    expect(soundForEvent({ type: 'arc', action: 'launched', faction: 'enemy' })).toBe(
      'lobberLaunch',
    );
    expect(soundForEvent({ type: 'arc', action: 'whistle', faction: 'player' })).toBe(
      'mortarWhistle',
    );
    expect(soundForEvent({ type: 'arc', action: 'whistle', faction: 'enemy' })).toBe(
      'lobberWhistle',
    );
    expect(soundForEvent({ type: 'arc', action: 'landed', faction: 'player' })).toBe(
      'explosionMortar',
    );
    expect(soundForEvent({ type: 'arc', action: 'landed', faction: 'enemy' })).toBe(
      'explosionLobber',
    );
    expect(soundForEvent({ type: 'enemy-telegraph', id: 's0' })).toBe('enemyTelegraph');
    expect(soundForEvent({ type: 'revive', id: 'p2', action: 'tick' })).toBe('reviveTick');
    expect(soundForEvent({ type: 'revive', id: 'p2', action: 'complete' })).toBe('reviveComplete');
  });

  it('drops cues before activation rather than replaying them', async () => {
    const { audio, playback } = setup();
    const batch: SimulationEvent[] = [{ type: 'shot', faction: 'player' }];
    audio.consume(batch);
    expect(playback.effect).not.toHaveBeenCalled();
    await audio.unlock();
    expect(playback.effect).not.toHaveBeenCalled();
    audio.consume(batch);
    audio.consume([{ type: 'shot', faction: 'enemy' }]);
    expect(playback.effect.mock.calls).toEqual([['cannonFirePlayer'], ['cannonFireEnemy']]);
  });

  it('stays playable when activation is blocked or rejects', async () => {
    const { audio, playback } = setup(false);
    audio.setState('playing');
    expect(await audio.unlock()).toBe(false);
    audio.consume([{ type: 'shot', faction: 'player' }]);
    expect(playback.effect).not.toHaveBeenCalled();
    playback.unlock.mockRejectedValueOnce(new Error('blocked'));
    expect(await audio.unlock()).toBe(false);
  });

  it('does not start delayed music if the game paused while unlocking', async () => {
    const { audio, playback } = setup();
    audio.setState('playing');
    const activation = audio.unlock();
    audio.setState('paused');
    await activation;
    expect(playback.music).toHaveBeenLastCalledWith('pause');
  });

  it('pauses, clears voices, resumes, and resets without an extra outcome cue', async () => {
    const { audio, playback } = setup();
    await audio.unlock();
    audio.setState('playing');
    expect(playback.music).toHaveBeenLastCalledWith('play');
    audio.setState('paused');
    expect(playback.stopEffects).toHaveBeenCalledTimes(1);
    expect(playback.music).toHaveBeenLastCalledWith('pause');
    audio.setState('playing');
    audio.consume([{ type: 'outcome', state: 'completed' }]);
    audio.setState('completed');
    expect(playback.effect.mock.calls).toEqual([['gameComplete']]);
    expect(playback.music).toHaveBeenLastCalledWith('stop');
    audio.reset();
    audio.setState('playing');
    expect(playback.stopEffects).toHaveBeenCalledTimes(2);
    expect(playback.music).toHaveBeenLastCalledWith('play');
  });

  it('applies/clamps volumes, silences muted cues, and preserves settings on reset', async () => {
    const { audio, playback } = setup();
    await audio.unlock();
    audio.setLevels({ muted: true, music: 2, effects: -1 });
    expect(playback.levels).toHaveBeenLastCalledWith({ muted: true, music: 1, effects: 0 });
    audio.consume([{ type: 'shot', faction: 'player' }]);
    audio.reset();
    audio.setState('playing');
    expect(playback.effect).not.toHaveBeenCalled();
    expect(playback.music).toHaveBeenLastCalledWith('pause');
    audio.setLevels({ muted: false, music: 0.2, effects: 0.7 });
    expect(playback.music).toHaveBeenLastCalledWith('play');
  });

  it('plays direct UI cues only after activation and while unmuted', async () => {
    const { audio, playback } = setup();
    audio.play('uiClick');
    expect(playback.effect).not.toHaveBeenCalled();
    await audio.unlock();
    audio.play('uiClick');
    expect(playback.effect.mock.calls).toEqual([['uiClick']]);
    audio.setLevels({ muted: true, music: 0.2, effects: 0.7 });
    audio.play('uiLaunch');
    expect(playback.effect.mock.calls).toEqual([['uiClick']]);
    audio.setLevels({ muted: false, music: 0.2, effects: 0.7 });
    audio.play('uiLaunch');
    expect(playback.effect.mock.calls).toEqual([['uiClick'], ['uiLaunch']]);
    audio.dispose();
    audio.play('uiClick');
    expect(playback.effect.mock.calls).toHaveLength(2);
  });

  it('disposes once and does not resurrect a delayed activation', async () => {
    const { audio, playback } = setup();
    audio.setState('playing');
    const activation = audio.unlock();
    audio.dispose();
    audio.dispose();
    playback.music.mockClear();
    expect(await activation).toBe(false);
    audio.setState('playing');
    audio.reset();
    audio.consume([{ type: 'shot', faction: 'player' }]);
    expect(playback.dispose).toHaveBeenCalledTimes(1);
    expect(playback.music).not.toHaveBeenCalled();
    expect(playback.effect).not.toHaveBeenCalled();
  });
});
