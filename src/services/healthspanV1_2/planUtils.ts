/**
 * Plan minute aggregation — single source of truth for summing zone minutes.
 * Tolerates partial/undefined input for resilience to cache shape changes.
 */

export type PlanMinutesShape = {
  zone1: number;
  zones2to3: number;
  zones4to5: number;
  strength: number;
};

/**
 * Sum minutes across zone1, zones2to3, zones4to5, strength.
 * Defaults each key to 0 when missing so callers can guard only on object presence.
 */
export function sumMinutes(
  x?: Partial<PlanMinutesShape>
): number {
  if (x == null) return 0;
  return (
    (x.zone1 ?? 0) +
    (x.zones2to3 ?? 0) +
    (x.zones4to5 ?? 0) +
    (x.strength ?? 0)
  );
}
