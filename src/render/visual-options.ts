export type VisualOptions = {
  readonly shellTrails: boolean;
  readonly haloGuides: boolean;
};

// Presentation-only switches. They never feed simulation state or tuning.
export const DEFAULT_VISUAL_OPTIONS: VisualOptions = {
  shellTrails: true,
  haloGuides: true,
};
