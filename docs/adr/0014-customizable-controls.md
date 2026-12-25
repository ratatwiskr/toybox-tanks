# ADR 0014 — Customizable controls and tank movement scheme

## Status

Accepted

## Context

Issue #122 asked for per-player keyboard and gamepad controls that players can
rebind, persist locally, and optionally switch between screen-relative
(`directional`) movement and classic hull-relative (`tank`) controls. The
project keeps adapters as command producers and simulation DOM-free and
deterministic.

## Decision

- `src/input/bindings.ts` owns the versioned profile schema (`version: 1`),
  default P1/P2 keyboard and gamepad bindings, per-player device mode,
  movement scheme, deadzone, trigger threshold, validation, storage
  (`toybox-tanks.controls`), conflict queries, and reset helpers. Defaults match
  the previous hardcoded keyboard and gamepad mappings, with keyboard `cancel`
  defaults added for both players. Defaults have no conflicts.
- `src/input/routing.ts` owns gamepad slot assignment, including co-op touch-P1
  routing and the optional P1↔P2 pad swap (applied only when two pads are
  assigned in co-op), plus movement-scheme projection.
- Adapters read the active profiles and emit the same `Command`. A missing or
  invalid stored profile falls back per field to defaults; storage failures are
  ignored so gameplay keeps working.
- Tank movement uses an explicit optional `Command.drive`
  (`{ throttle, steer }`) intent. When present, the sim rotates `hullAngle` at
  `CONFIG.hullTurnSpeed`, applies the same hull delta to `Tank.angle` so the
  turret keeps its hull-relative offset, moves along the hull facing, skips
  `updateHullHeading`, and still applies absolute `aim` or `turn` on top. When
  absent, directional movement is unchanged. Adapters and UI never read
  `Tank.hullAngle` or duplicate sim movement math.
- Conflict detection warns and allows same-player, cross-player key, and
  reserved system-key (`Escape`, `KeyR`, `Backquote`) overlaps. System keys and
  gamepad menu controls stay fixed so pause, retry, debug, confirm/back, and
  menu navigation always work.
- Capture runs through the existing keyboard listener and the single gamepad
  poll loop. While capturing, gameplay/menu callbacks are suppressed, held
  inputs are cleared, Escape cancels without wiping the binding, and exiting
  re-arms the gamepad neutral guard.

## Consequences

Controls apply immediately after a change and persist across sessions. The
simulation contract stays deterministic: replays and tests supply `drive`
intent the same way adapters do. Physical gamepad rebinding, rollover, and
device-disconnect checks remain manual hardware checks.
