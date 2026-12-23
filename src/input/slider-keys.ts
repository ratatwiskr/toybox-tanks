// Keys that adjust a range input locally so the menu does not consume them.
// Up/down stay free for menu focus movement.
export const SLIDER_KEYS: ReadonlySet<string> = new Set([
  'ArrowLeft',
  'ArrowRight',
  'Home',
  'End',
  'PageUp',
  'PageDown',
]);
