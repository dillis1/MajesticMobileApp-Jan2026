/**
 * Healthspan v1.2 Utility Functions
 */

/**
 * Clamp a value between min and max bounds.
 * Used across hazard curves and service calculations.
 */
export function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}


