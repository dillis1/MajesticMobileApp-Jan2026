import type { DailyPlan, ExerciseTile, GenericTile, MicroActions, NutritionTile } from '../types/dailyPlan';
import type {
  BuildResult,
  LibraryAction,
  MicroActionStrategy,
  SelectedActionMeta,
} from '../types/libraryAction';
import type { UserProfileResponse } from '../types/healthProfile';
import { profileToAvoidIfTags } from '../utils/profileToAvoidIfTags';
import { profileToGoodIfTags } from '../utils/profileToGoodIfTags';
import {
  getDaysSinceLastShown,
  getSkipsThisWeek,
  getAppearancesThisWeek,
  getLastVariantIndex,
  isRetired,
  loadScoringContext,
  remainingDaysInISOWeek,
  type ScoringContext,
} from '../utils/MicroActionStorage';
import { parseMicroActionStrategy } from './MicroActionNormalizer';

// ---------- Library ----------

// Bundled at module init — works offline, no async fetch latency
// eslint-disable-next-line @typescript-eslint/no-var-requires
const LIBRARY: LibraryAction[] = require('../../content-library/output/micro_actions_library.json');

// All unique subcategory IDs in the library — passed to loadScoringContext
// so MicroActionStorage stays decoupled from the library JSON.
const SUBCATEGORY_IDS: string[] = [...new Set(LIBRARY.map(a => a.subcategory_id))];

// Pre-index by tile for fast candidate lookup
const LIBRARY_BY_TILE: Record<string, LibraryAction[]> = {};
for (const action of LIBRARY) {
  if (!LIBRARY_BY_TILE[action.tile]) LIBRARY_BY_TILE[action.tile] = [];
  LIBRARY_BY_TILE[action.tile].push(action);
}

// All valid tile IDs (from library)
const ALL_TILE_IDS = Object.keys(LIBRARY_BY_TILE);

// Semantic conflict pairs: never show both tiles in the same session.
// Whichever of the pair scores higher wins; the lower-scoring tile is excluded.
// sleep↔recovery both address sleep behaviour; breathing↔stress both use breathing techniques.
const TILE_CONFLICTS: Record<string, string> = {
  sleep:     'recovery',
  recovery:  'sleep',
  breathing: 'stress',
  stress:    'breathing',
};

// ---------- Entry point ----------

/**
 * Select 9 library actions (3 tiles × 3 slots) for today's micro-actions section.
 * @param plan  The server's daily plan (used for strategy parsing only)
 * @param profile  User profile for safety filtering (null = proceed with empty avoidIfTags)
 */
export async function buildMicroActions(
  plan: DailyPlan,
  profile: UserProfileResponse | null,
): Promise<BuildResult> {
  const strategy = parseMicroActionStrategy(plan);
  const ctx = await loadScoringContext(SUBCATEGORY_IDS);

  const avoidIfTags = profile ? profileToAvoidIfTags(profile) : new Set<string>();
  const goodIfTags = profile ? profileToGoodIfTags(profile) : new Set<string>();

  // Step 1: Score and pick top-3 tiles, enforcing semantic conflict exclusion
  const tileScores = scoreTiles(strategy, ctx);
  const sortedTiles = [...ALL_TILE_IDS].sort((a, b) => (tileScores[b] ?? 0) - (tileScores[a] ?? 0));
  const selectedTiles: string[] = [];
  for (const tile of sortedTiles) {
    if (selectedTiles.length === 3) break;
    const conflict = TILE_CONFLICTS[tile];
    if (!conflict || !selectedTiles.includes(conflict)) {
      selectedTiles.push(tile);
    }
  }

  // Step 2: For each tile, select 3 distinct actions
  const globallySelectedIds = new Set<string>();
  const allSelectedMeta: SelectedActionMeta[] = [];
  const builtTiles: Array<GenericTile | NutritionTile | ExerciseTile> = [];

  for (const tile of selectedTiles) {
    const candidates = (LIBRARY_BY_TILE[tile] ?? []).filter(action =>
      passesHardGates(action, ctx, avoidIfTags, globallySelectedIds),
    );

    const scored = candidates
      .map(action => ({ action, score: scoreAction(action, strategy, tile, goodIfTags, ctx) }))
      .sort((a, b) => b.score - a.score);

    // Two-pass diversity selection
    const picked = selectWithDiversity(scored, 3);

    // Fallback: relax cooldown if we couldn't fill 3 slots
    if (picked.length < 3) {
      const relaxed = (LIBRARY_BY_TILE[tile] ?? [])
        .filter(a => !isRetired(a.id, ctx) && !avoidIfTags.size || ![...avoidIfTags].some(t => a.avoid_if.includes(t)))
        .filter(a => !globallySelectedIds.has(a.id) && !picked.some(p => p.action.id === a.id))
        .map(action => ({ action, score: scoreAction(action, strategy, tile, goodIfTags, ctx) }))
        .sort((a, b) => b.score - a.score);
      const fill = selectWithDiversity(relaxed, 3 - picked.length, new Set(picked.map(p => p.action.subcategory_id)));
      picked.push(...fill);
    }

    // Register selected IDs globally to prevent cross-tile duplicates
    for (const { action } of picked) globallySelectedIds.add(action.id);

    // Build tile object and selectedMeta entries
    const slots: Array<'primary' | 'alt1' | 'alt2'> = ['primary', 'alt1', 'alt2'];
    const tileActions = picked.map(({ action }, i) => {
      const levelShown = (strategy.starting_intensity[tile] ?? 0) as 0 | 1 | 2;
      const variantCount = Math.max(1, action.copy_variants.length);
      const variantIndex = (getLastVariantIndex(action.id, ctx) + 1) % variantCount;
      const slot = slots[i] ?? 'alt2';

      allSelectedMeta.push({
        actionId: action.id,
        tile,
        subcategoryId: action.subcategory_id,
        cadence: action.cadence,
        levelShown,
        variantIndex,
        slot,
      });

      return { action, levelShown, variantIndex, slot };
    });

    if (tileActions.length === 0) continue; // shouldn't happen after fallback, but guard it

    const sourceDrivers = (strategy.tile_driver_attribution[tile] ?? []).slice(0, 2);
    builtTiles.push(buildTileObject(tile, strategy, tileActions, sourceDrivers));
  }

  const microActions: MicroActions = { tiles: builtTiles as MicroActions['tiles'] };
  return { microActions, selectedMeta: allSelectedMeta };
}

// ---------- Tile scoring ----------

function scoreTiles(
  strategy: MicroActionStrategy,
  ctx: ScoringContext,
): Record<string, number> {
  const scores: Record<string, number> = {};
  const remaining = remainingDaysInISOWeek();

  for (const tile of ALL_TILE_IDS) {
    const tileWeight = strategy.tile_weights[tile] ?? 0;
    const freqTarget = strategy.weekly_frequency_targets[tile] ?? 1;
    const appearances = getAppearancesThisWeek(tile, ctx);

    // Overdue bonus: if appearances are behind the frequency target
    const daysElapsed = 7 - remaining;
    const expectedByNow = (daysElapsed / 7) * freqTarget;
    const overdueRatio = Math.max(0, expectedByNow - appearances) / freqTarget;
    const overdueBonus = overdueRatio * 0.5;

    // Repetition penalty: if appearances are ahead of target
    const repetitionPenalty = Math.max(0, appearances - freqTarget) * 0.25;

    scores[tile] = tileWeight + overdueBonus - repetitionPenalty;
  }

  return scores;
}

// ---------- Action scoring ----------

function scoreAction(
  action: LibraryAction,
  strategy: MicroActionStrategy,
  tile: string,
  goodIfTags: Set<string>,
  ctx: ScoringContext,
): number {
  const subcatWeight = strategy.subcategory_weights[action.subcategory_id] ?? 0;

  const goodIfBonus = action.good_if.filter(tag => goodIfTags.has(tag)).length * 0.3;

  const daysSince = getDaysSinceLastShown(action.id, ctx);
  const recencyBonus = daysSince === Infinity ? 1.0 : Math.min(daysSince / 7, 1.0);

  const targetIntensity = strategy.starting_intensity[tile] ?? 0;
  const difficultyPenalty = Math.abs(action.difficulty - targetIntensity) * 0.3;

  const skipsThisWeek = getSkipsThisWeek(action.subcategory_id, ctx);
  const skipPenalty = skipsThisWeek * 0.4;

  return subcatWeight + goodIfBonus + recencyBonus - difficultyPenalty - skipPenalty;
}

// ---------- Hard gates ----------

function passesHardGates(
  action: LibraryAction,
  ctx: ScoringContext,
  avoidIfTags: Set<string>,
  globallySelectedIds: Set<string>,
): boolean {
  if (isRetired(action.id, ctx)) return false;

  // Cooldown gate (cooldown_days === 0 means daily, always eligible)
  if (action.cooldown_days > 0) {
    const daysSince = getDaysSinceLastShown(action.id, ctx);
    if (daysSince !== Infinity && daysSince < action.cooldown_days) return false;
  }

  // Safety gate
  if (avoidIfTags.size > 0 && action.avoid_if.some(tag => avoidIfTags.has(tag))) return false;

  // Cross-tile uniqueness
  if (globallySelectedIds.has(action.id)) return false;

  return true;
}

// ---------- Intra-tile diversity selection ----------

function selectWithDiversity(
  scored: Array<{ action: LibraryAction; score: number }>,
  limit: number,
  alreadyUsedSubcats = new Set<string>(),
): Array<{ action: LibraryAction; score: number }> {
  const picked: Array<{ action: LibraryAction; score: number }> = [];
  const usedSubcats = new Set(alreadyUsedSubcats);

  // Pass 1: diversity — prefer different subcategories
  for (const item of scored) {
    if (picked.length >= limit) break;
    if (!usedSubcats.has(item.action.subcategory_id)) {
      picked.push(item);
      usedSubcats.add(item.action.subcategory_id);
    }
  }

  // Pass 2: fill — any remaining (already selected not repeated due to scored list ordering)
  if (picked.length < limit) {
    const pickedIds = new Set(picked.map(p => p.action.id));
    for (const item of scored) {
      if (picked.length >= limit) break;
      if (!pickedIds.has(item.action.id)) {
        picked.push(item);
        pickedIds.add(item.action.id);
      }
    }
  }

  return picked;
}

// ---------- Tile object builders ----------

function buildTileObject(
  tile: string,
  strategy: MicroActionStrategy,
  tileActions: Array<{
    action: LibraryAction;
    levelShown: 0 | 1 | 2;
    variantIndex: number;
    slot: 'primary' | 'alt1' | 'alt2';
  }>,
  sourceDrivers: string[] = [],
): GenericTile | NutritionTile | ExerciseTile {
  const label = capitalize(tile);

  // Shared why fields from the primary action
  const primary = tileActions[0];
  const whyIntro = primary.action.why.detail;
  const whyBulletState = '';
  const whyBulletWhy = primary.action.why.detail;
  const whyBulletImpact = primary.action.why.short;
  const healthDriver = primary.action.why.short;

  if (tile === 'exercise') {
    const exercises = tileActions.map(({ action, levelShown, slot }, i) => {
      const levelObj = action.levels.find(l => l.level === levelShown) ?? action.levels[0];
      return {
        name: subcatToLabel(action.subcategory_id),
        priority: i + 1,
        health_driver: action.why.short,
        why_intro: action.why.detail,
        why_bullet_state: whyBulletState,
        why_bullet_why: action.why.detail,
        why_bullet_impact: action.why.short,
        levels: action.levels.map(l => ({
          level: l.level,
          action_text: l.action_text,
          fallback: l.fallback,
          short_why: l.body,
        })),
        // Library metadata fields
        actionId: action.id,
        cadence: action.cadence,
        levelShown,
        subcategoryId: action.subcategory_id,
      };
    });

    return {
      type: 'exercise',
      label,
      why_intro: whyIntro,
      why_bullet_state: whyBulletState,
      why_bullet_why: whyBulletWhy,
      why_bullet_impact: whyBulletImpact,
      health_driver: healthDriver,
      source_drivers: sourceDrivers,
      exercises,
      breakdown_this_week: { zone1: 0, zones2to3: 0, zones4to5: 0, strength: 0, steps: 0 },
      breakdown_last_week: { zone1: 0, zones2to3: 0, zones4to5: 0, strength: 0, steps: 0 },
    } as ExerciseTile;
  }

  if (tile === 'nutrition') {
    const options = tileActions.map(({ action, levelShown }, i) => {
      const levelObj = action.levels.find(l => l.level === levelShown) ?? action.levels[0];
      return {
        id: action.id,
        title: levelObj?.action_text ?? action.levels[0].action_text,
        short_why: action.why.short,
        examples: [],
        health_driver: action.why.short,
        highlighted: i === 0, // primary is highlighted
        // Library metadata fields
        actionId: action.id,
        cadence: action.cadence,
        level: levelShown,
        subcategoryId: action.subcategory_id,
      };
    });

    return {
      type: 'nutrition',
      label,
      why_intro: whyIntro,
      why_bullet_state: whyBulletState,
      why_bullet_why: whyBulletWhy,
      why_bullet_impact: whyBulletImpact,
      health_driver: healthDriver,
      source_drivers: sourceDrivers,
      options,
    } as NutritionTile;
  }

  // Generic tile (breathing, hydration, sleep, mindfulness, recovery, stress, lifestyle)
  const actions = tileActions.map(({ action, levelShown }) => {
    const levelObj = action.levels.find(l => l.level === levelShown) ?? action.levels[0];
    return {
      action_text: levelObj?.action_text ?? action.levels[0].action_text,
      fallback: levelObj?.fallback ?? action.levels[0].fallback,
      short_why: action.why.short,
      // Library metadata fields
      actionId: action.id,
      cadence: action.cadence,
      level: levelShown,
      subcategoryId: action.subcategory_id,
    };
  });

  return {
    type: tile as GenericTile['type'],
    label,
    why_intro: whyIntro,
    why_bullet_state: whyBulletState,
    why_bullet_why: whyBulletWhy,
    why_bullet_impact: whyBulletImpact,
    health_driver: healthDriver,
    source_drivers: sourceDrivers,
    actions,
  } as GenericTile;
}

// ---------- Utilities ----------

function capitalize(s: string): string {
  if (!s) return '';
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function subcatToLabel(subcategoryId: string): string {
  // e.g. "exercise_zone2_cardio" → "Zone 2 Cardio"
  return subcategoryId
    .replace(/^exercise_/, '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, c => c.toUpperCase());
}
