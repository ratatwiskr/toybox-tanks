# Audio

## Assets and replacement

Audio lives in `src/assets/audio/music/` and `src/assets/audio/sfx/`.
`src/audio/assets.ts` imports the supplied MP3/WAV files directly through Vite.
Do not replace these imports with root-relative runtime URLs. Existing build
configuration uses relative hosted paths and a high inline limit in single mode.
Production artifact inclusion and `file://` playback still require release tests.

Stable sound IDs are mapped centrally in `src/audio/assets.ts` and
`src/audio/events.ts`. To replace a clip, replace its asset or change its import.
To add a sound, extend the ID union, asset mapping/list, and semantic mapping,
then test the authoritative trigger. No generic event bus. Filenames are
`snake_case` and match the sound IDs by game-event prefix; keep them free of
numeric or version prefixes. Shared events have separate duplicate files so each
can be replaced later without changing the other.

Historical file renames and removed clips are recorded in git history and
`docs/history/assets-and-audio-2026-11.md`. Defeat has no dedicated cue: no
suitable clip has been selected; it stays deferred with owner agreement. Lethal
damage emits one tank-pop cue; area blasts emit their own explosion cue
separately. Nonlethal hit cues exist in the mapping but are unreachable under the
current one-hit ruleset (ADR 0006).

No sound plays merely for rejected fire, empty magazines, or invulnerable damage.
Consecutive wall-bounce pitch scaling is not implemented; the single ricochet
clip plays at normal pitch.

## Simulation event contract

`stepWorld` returns fresh structured events for that call; callers consume each
batch once after every fixed step. Event types belong to the simulation types; the
audio event map consumes them without changing combat rules:

- `terrain` separates `bounce`, `wall`, `bumper`, `cork`, `corkBreak`, and
  `shellCollision`.
- `enemy-telegraph` fires once when a sentry, roamer, bruiser, or lobber starts
  its wind-up (including a bruiser bank plan).
- `arc` covers `charging`, `canceled`, `launched`, `whistle`, and `landed` for
  both player Mortar arcs and enemy Lobber poms. Player and Lobber cues map from
  the event faction. Whistle and warning timings come from simulation config, not
  from the audio layer.
- `mine` emits `laid` for both player and Prankster placement, repeats `warning`
  at the configured fuse cadence during the fuse window, and `detonated` on blast.
- `revive` carries `action: 'tick' | 'complete'`; ticks fire at the configured
  cadence while reviving. Horde `wave-revive` has its own cue.
- A Mortar charge emits `canceled` for explicit cancel, driving, blocked fire,
  damage, and horde wave clear.
- UI cues call the audio session directly and do not go through simulation
  events. Fullscreen and rotate-hint dismiss buttons emit the same `uiClick` as
  dialog and pause buttons.

Exact event names and payloads live in `src/sim/` and `src/audio/events.ts`; use
those as the contract when adding or changing sounds.

## Provenance

Owner-supplied assets. Creator, generation tool/source, licensing, and
attribution terms have not been provided. No attribution or redistribution
rights are inferred. Resolve provenance before declaring redistribution/licensing
complete.

## Playback and controls

Audio is application-owned and optional; failure never blocks gameplay. Eligible
keyboard/pointer interactions try activation; Enable audio provides an explicit
keyboard-accessible retry path for controller-only play or blocked activation.
Mute plus separate music/effects sliders are session-local. Audio-control keys
are isolated from gameplay input. Default levels, concurrent-voice cap, and
fade/whistle values live in `src/audio/` and simulation config; the current mix
levels are design choices pending audible review.

Effects are decoded once on activation; cues before readiness are discarded,
never queued for later. Finished voices disconnect; oldest voices are stopped
when the cap is reached. Asset/playback diagnostics are bounded by distinct key.
Music loops only during active gameplay, pauses on pause/focus loss, and stops
on outcomes/menu/errors. Pause stops active gameplay effects; resume does not
queue cues. Room loads/retry/replay stop old voices and restart music; the launch
clunk is played after that reset. The short `uiClick` voice is preserved when
the same click resets or pauses the scene, so the click remains audible before
`uiLaunch` or the pause transition; dispose still stops it. Outcome cues fire
from committed outcomes, with defeat priority and no final-room double jingle.
Direct UI cues use the same readiness and mute gate as simulation cues.

## Verification limits

Automated tests cover event mapping and playback ordering. Audible listening,
hardware audio checks, and browser release playback were not verified by the
implementing agent. Real playtesting of mix balance, whistle lead timing,
telegraph clarity, UI click/launch levels, and overlapping blasts remains an
owner check; see `docs/verification.md#manual-and-hardware-checks`.
