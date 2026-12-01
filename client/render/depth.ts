/**
 * Explicit render order. Layering must not depend on creation order: the council
 * panel is created before the agent views, so it needs a number, not luck.
 */
export const DEPTH = {
  FLOOR: 0,
  LANDMARK: 10,
  LANDMARK_LABEL: 15,
  AGENT: 20,
  COUNCIL: 30,
  HUD: 40,
} as const;