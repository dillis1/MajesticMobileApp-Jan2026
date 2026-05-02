/**
 * Shared cadence type, extracted to break the circular import between
 * dailyPlan.ts (which needs LibraryCadence on its action types) and
 * libraryAction.ts (which needs MicroActions from dailyPlan.ts).
 * Zero dependencies — safe to import from anywhere.
 */
export type LibraryCadence = 'daily' | 'recurring' | 'occasional' | 'one_time';
