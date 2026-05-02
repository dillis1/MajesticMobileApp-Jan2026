import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  LayoutAnimation,
  Linking,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  UIManager,
  View,
} from 'react-native';
import type {
  ExerciseTile,
  GenericTile,
  MicroActionTile,
  MicroActions,
  NutritionTile,
} from '../../types/dailyPlan';
import type { LibraryCadence } from '../../types/libraryCommon';

// Design tokens straight from the HTML reference — kept local on purpose so
// this section matches the spec exactly without leaking bespoke colors into
// the shared palette.
const C = {
  CARD_BG: '#12122a',
  BORDER: '#2a2a3a',
  BORDER_SOFT: '#1c1c30',
  LABEL_DEFAULT: '#e0e0e0',
  LABEL_ALT: '#888',
  DONE_GREEN: '#4ade80',
  DONE_BG: '#1a3a1a',
  SKIP: '#3a3a5a',
  SKIP_ACTIVE: '#666',
  SKIPPED_LABEL: '#3a3a3a',
  SKIPPED_ALT_LABEL: '#333',
  CHECK_BORDER: '#3a3a5a',
  ALT_CHECK_BORDER: '#2a2a4a',
  CAT: '#888',
  BLUE: '#3b8af5',
  WHY_BG: '#0e0e24',
  WHY_BG_BORDER: '#1a1a30',
  WHY_TEXT: '#aaa',
  WHY_BULLET: '#888',
  WHY_BULLET_TITLE: '#bbb',
  BANNER_FULL_BG: '#0a1a0e',
  BANNER_FULL_BORDER: '#1a3a1e',
  BANNER_FULL_TITLE: '#5ecb8a',
  BANNER_FULL_SUB: '#3a6a42',
  BANNER_PARTIAL_BG: '#0e1a12',
  BANNER_PARTIAL_BORDER: '#1a2a1e',
  BANNER_PARTIAL_TITLE: '#7aaa82',
};

if (
  Platform.OS === 'android' &&
  UIManager.setLayoutAnimationEnabledExperimental
) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

// ---------- Adapter ----------

interface UIOption {
  label: string;
  rationale: string;
  // Library metadata — present when tiles come from MicroActionSelector.
  // actionId is distinct per slot (primary, alt1, alt2).
  actionId: string;
  cadence: LibraryCadence;
  level: 0 | 1 | 2;
  subcategoryId: string;
}

/** Placeholder values used when library metadata is absent (e.g. legacy AI tiles). */
const FALLBACK_META: Pick<UIOption, 'actionId' | 'cadence' | 'level' | 'subcategoryId'> = {
  actionId: '',
  cadence: 'recurring',
  level: 0,
  subcategoryId: '',
};

interface UITile {
  sourceDrivers?: string[];  // 1–2 health driver strings → attribution chips in Why drawer
  // Unique per tile so state maps (checked/skipped/opts/why) don't collide.
  // Exercise/nutrition/labtest are reserved; generic tiles use their `type`
  // (sleep, stress, recovery, etc.).
  key: string;
  category: string;
  whyIntro: string;
  options: UIOption[]; // 1 for labtest, up to 3 for exercise/nutrition/generic
}

function exerciseToUI(tile: ExerciseTile): UITile {
  const ex = [...(tile.exercises ?? [])]
    .sort((a, b) => (a.priority ?? 99) - (b.priority ?? 99))
    .slice(0, 3);
  return {
    key: 'exercise',
    category: 'Exercise',
    whyIntro: tile.why_intro || '',
    sourceDrivers: tile.source_drivers,
    options: ex.map(e => {
      // Use levelShown to pick the right level text; fall back to level 0
      const lvl = e.levelShown ?? 0;
      const levelObj = e.levels?.find(l => l.level === lvl) ?? e.levels?.[0];
      return {
        label: levelObj?.action_text || e.name,
        rationale: levelObj?.short_why || e.why_bullet_why || e.health_driver || '',
        actionId: e.actionId ?? FALLBACK_META.actionId,
        cadence: (e.cadence ?? FALLBACK_META.cadence) as LibraryCadence,
        level: (e.levelShown ?? FALLBACK_META.level) as 0 | 1 | 2,
        subcategoryId: e.subcategoryId ?? FALLBACK_META.subcategoryId,
      };
    }),
  };
}

function nutritionToUI(tile: NutritionTile): UITile {
  const opts = [...(tile.options ?? [])]
    .sort((a, b) => (a.highlighted === b.highlighted ? 0 : a.highlighted ? -1 : 1))
    .slice(0, 3);
  return {
    key: 'nutrition',
    category: 'Nutrition',
    whyIntro: tile.why_intro || '',
    sourceDrivers: tile.source_drivers,
    options: opts.map(o => ({
      label: o.title,
      rationale: o.short_why || o.health_driver || '',
      actionId: o.actionId ?? FALLBACK_META.actionId,
      cadence: (o.cadence ?? FALLBACK_META.cadence) as LibraryCadence,
      level: (o.level ?? FALLBACK_META.level) as 0 | 1 | 2,
      subcategoryId: o.subcategoryId ?? FALLBACK_META.subcategoryId,
    })),
  };
}

function genericToUI(tile: GenericTile): UITile | null {
  const actions = (tile.actions ?? []).slice(0, 3);
  if (actions.length === 0) return null;
  return {
    key: tile.type, // 'sleep', 'stress', 'recovery', etc.
    category: tile.label || capitalize(tile.type),
    whyIntro: tile.why_intro || '',
    sourceDrivers: tile.source_drivers,
    options: actions.map(a => ({
      label: a.action_text,
      rationale: a.short_why || '',
      actionId: a.actionId ?? FALLBACK_META.actionId,
      cadence: (a.cadence ?? FALLBACK_META.cadence) as LibraryCadence,
      level: (a.level ?? FALLBACK_META.level) as 0 | 1 | 2,
      subcategoryId: a.subcategoryId ?? FALLBACK_META.subcategoryId,
    })),
  };
}

function capitalize(s: string): string {
  if (!s) return '';
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function buildUITiles(micro: MicroActions): UITile[] {
  const out: UITile[] = [];
  for (const t of (micro.tiles ?? []).slice(0, 3)) {
    if (t.type === 'exercise') out.push(exerciseToUI(t));
    else if (t.type === 'nutrition') out.push(nutritionToUI(t));
    else {
      const ui = genericToUI(t);
      if (ui) out.push(ui);
    }
  }
  return out;
}

// ---------- UI ----------

interface Props {
  microActions: MicroActions;
  /** Called when the user checks an action. Fires on check, not on un-check. */
  onComplete?: (actionId: string, tile: string, cadence: LibraryCadence, level: 0 | 1 | 2) => void;
  /** Called when the user skips an action. Fires on skip, not on un-skip. */
  onSkip?: (actionId: string, tile: string, subcategoryId: string) => void;
}

type BoolMap = Record<string, Record<number, boolean>>;

export default function MicroActionsSection({ microActions, onComplete, onSkip }: Props) {
  const tiles = useMemo(() => buildUITiles(microActions), [microActions]);

  const [checked, setChecked] = useState<BoolMap>({});
  const [skipped, setSkipped] = useState<BoolMap>({});
  const [optsOpen, setOptsOpen] = useState<Record<string, boolean>>({});
  const [whyOpen, setWhyOpen] = useState<Record<string, boolean>>({});

  const tier = useMemo<'none' | 'partial' | 'full'>(() => {
    if (tiles.length === 0) return 'none';
    // Spec step 1: banner only fires once EVERY item across every tile is
    // either checked or skipped. A single check doesn't trigger anything.
    const allResolved = tiles.every(t => {
      for (let i = 0; i < t.options.length; i++) {
        if (!checked[t.key]?.[i] && !skipped[t.key]?.[i]) return false;
      }
      return true;
    });
    if (!allResolved) return 'none';
    const hasCheckIn = (key: string, count: number) => {
      for (let i = 0; i < count; i++) if (checked[key]?.[i]) return true;
      return false;
    };
    const hasAnyCheck = tiles.some(t => hasCheckIn(t.key, t.options.length));
    if (!hasAnyCheck) return 'none'; // all skipped → no banner
    const hasCheckPerTile = tiles.every(t => hasCheckIn(t.key, t.options.length));
    return hasCheckPerTile ? 'full' : 'partial';
  }, [tiles, checked, skipped]);

  const completed = tier !== 'none';

  const toggleCheck = (tileKey: string, idx: number) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    const wasChecked = !!checked[tileKey]?.[idx];
    setChecked(prev => ({
      ...prev,
      [tileKey]: { ...(prev[tileKey] || {}), [idx]: !wasChecked },
    }));
    if (!wasChecked) {
      // Checking: clear any skipped flag so a row only lives in one state
      setSkipped(prev => ({
        ...prev,
        [tileKey]: { ...(prev[tileKey] || {}), [idx]: false },
      }));
      // Fire onComplete for the specific action that was checked
      if (onComplete) {
        const tile = tiles.find(t => t.key === tileKey);
        const option = tile?.options[idx];
        if (option?.actionId) {
          onComplete(option.actionId, tileKey, option.cadence, option.level);
        }
      }
    }
  };

  const toggleSkip = (tileKey: string, idx: number) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    const wasSkipped = !!skipped[tileKey]?.[idx];
    // Per spec: skipping an item unchecks it
    if (checked[tileKey]?.[idx]) {
      setChecked(prev => ({
        ...prev,
        [tileKey]: { ...(prev[tileKey] || {}), [idx]: false },
      }));
    }
    setSkipped(prev => ({
      ...prev,
      [tileKey]: { ...(prev[tileKey] || {}), [idx]: !wasSkipped },
    }));
    if (!wasSkipped) {
      // Skipping: fire onSkip for the specific action that was skipped
      if (onSkip) {
        const tile = tiles.find(t => t.key === tileKey);
        const option = tile?.options[idx];
        if (option?.actionId) {
          onSkip(option.actionId, tileKey, option.subcategoryId);
        }
      }
    }
  };

  const toggleOpts = (tileKey: string) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setOptsOpen(prev => ({ ...prev, [tileKey]: !prev[tileKey] }));
  };

  const toggleWhy = (tileKey: string) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setWhyOpen(prev => ({ ...prev, [tileKey]: !prev[tileKey] }));
  };

  if (!tiles.length) return null;

  return (
    <View style={{ marginBottom: 14 }}>
      <CompletionBanner tier={tier} />

      <Text style={styles.sectionLabel}>
        {completed ? 'Completed today' : 'Three easy micro-actions'}
      </Text>

      {tiles.map(tile => {
        const checksForTile = checked[tile.key] || {};
        const skipsForTile = skipped[tile.key] || {};
        const showOpts = !completed && tile.options.length > 1 && !!optsOpen[tile.key];
        const showMoreBtn = !completed && tile.options.length > 1;
        const showWhyBtn = !completed;
        const isWhyOpen = !completed && !!whyOpen[tile.key];

        return (
          <View key={tile.key} style={styles.tile}>
            <View style={styles.row}>
              <PrimaryRow
                category={tile.category}
                option={tile.options[0]}
                checked={!!checksForTile[0]}
                skipped={!!skipsForTile[0]}
                onCheck={() => toggleCheck(tile.key, 0)}
                onSkip={() => toggleSkip(tile.key, 0)}
                showMoreBtn={showMoreBtn}
                moreOpen={!!optsOpen[tile.key]}
                onToggleOpts={() => toggleOpts(tile.key)}
              />

              {showOpts && (
                <View style={{ marginTop: 4 }}>
                  <View style={styles.altDivider} />
                  {tile.options.slice(1).map((opt, i) => {
                    const idx = i + 1;
                    return (
                      <AltRow
                        key={idx}
                        option={opt}
                        checked={!!checksForTile[idx]}
                        skipped={!!skipsForTile[idx]}
                        onCheck={() => toggleCheck(tile.key, idx)}
                        onSkip={() => toggleSkip(tile.key, idx)}
                      />
                    );
                  })}
                </View>
              )}
            </View>

            {tile.key === 'lab' && (
              <TouchableOpacity
                activeOpacity={0.7}
                style={styles.questLink}
                onPress={() => Linking.openURL('https://appointment.questdiagnostics.com/find-location/as-location-finder')}
              >
                <Text style={styles.questLinkText}>Find a Quest near you ↗</Text>
              </TouchableOpacity>
            )}

            {showWhyBtn && (
              <TouchableOpacity
                activeOpacity={0.7}
                onPress={() => toggleWhy(tile.key)}
                style={styles.whyBtn}
              >
                <Text style={styles.whyBtnText}>
                  Why this matters {isWhyOpen ? '↑' : '↓'}
                </Text>
              </TouchableOpacity>
            )}

            {isWhyOpen && (
              <View style={styles.whyDrawer}>
                {!!tile.whyIntro && (
                  <Text style={styles.whyIntro}>{tile.whyIntro}</Text>
                )}
                <View style={styles.whyBullets}>
                  {tile.options.map((opt, i) => (
                    <Text key={i} style={styles.whyBullet}>
                      <Text style={styles.whyBulletTitle}>{opt.label}</Text>
                      {opt.rationale ? ` — ${opt.rationale}` : ''}
                    </Text>
                  ))}
                </View>
                {(tile.sourceDrivers?.length ?? 0) > 0 && (
                  <View style={styles.driverChipsRow}>
                    <Text style={styles.driverChipsLabel}>Based on: </Text>
                    {tile.sourceDrivers!.map((d, i) => (
                      <View key={i} style={styles.driverChip}>
                        <Text style={styles.driverChipText} numberOfLines={1}>
                          {d.length > 30 ? `${d.slice(0, 28)}…` : d}
                        </Text>
                      </View>
                    ))}
                  </View>
                )}
              </View>
            )}
          </View>
        );
      })}
    </View>
  );
}

// ---------- Subcomponents ----------

interface PrimaryRowProps {
  category: string;
  option: UIOption;
  checked: boolean;
  skipped: boolean;
  onCheck: () => void;
  onSkip: () => void;
  showMoreBtn: boolean;
  moreOpen: boolean;
  onToggleOpts: () => void;
}

function PrimaryRow({
  category,
  option,
  checked,
  skipped,
  onCheck,
  onSkip,
  showMoreBtn,
  moreOpen,
  onToggleOpts,
}: PrimaryRowProps) {
  return (
    <>
      <View style={styles.top}>
        <Text style={styles.cat}>{category}</Text>
        <Text
          style={[
            styles.label,
            // Order matters: checked must come last so a row with both
            // flags set renders green (per spec "checked wins").
            skipped && styles.labelSkipped,
            checked && styles.labelDone,
          ]}
        >
          {option.label}
        </Text>
        <CheckCircle checked={checked} onPress={onCheck} />
      </View>
      <View style={styles.bottom}>
        {showMoreBtn ? (
          <TouchableOpacity activeOpacity={0.7} onPress={onToggleOpts} hitSlop={8}>
            <Text style={styles.moreBtn}>
              {moreOpen ? '− fewer' : '+2 options'}
            </Text>
          </TouchableOpacity>
        ) : (
          <View />
        )}
        <TouchableOpacity activeOpacity={0.7} onPress={onSkip} hitSlop={8}>
          <Text style={[styles.skipBtn, skipped && styles.skipBtnActive]}>
            Skip
          </Text>
        </TouchableOpacity>
      </View>
    </>
  );
}

interface AltRowProps {
  option: UIOption;
  checked: boolean;
  skipped: boolean;
  onCheck: () => void;
  onSkip: () => void;
}

function AltRow({ option, checked, skipped, onCheck, onSkip }: AltRowProps) {
  return (
    <View style={styles.altRow}>
      <Text
        style={[
          styles.altLabel,
          // checked wins over skipped — see PrimaryRow comment.
          skipped && styles.altLabelSkipped,
          checked && styles.altLabelDone,
        ]}
      >
        {option.label}
      </Text>
      <AltCheckCircle checked={checked} onPress={onCheck} />
      <TouchableOpacity activeOpacity={0.7} onPress={onSkip} hitSlop={8}>
        <Text style={[styles.altSkip, skipped && styles.altSkipActive]}>Skip</Text>
      </TouchableOpacity>
    </View>
  );
}

function CheckCircle({ checked, onPress }: { checked: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity
      activeOpacity={0.7}
      onPress={onPress}
      hitSlop={6}
      style={[styles.check, checked && styles.checkDone]}
    >
      <Text style={[styles.checkMark, checked && styles.checkMarkDone]}>✓</Text>
    </TouchableOpacity>
  );
}

function AltCheckCircle({ checked, onPress }: { checked: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity
      activeOpacity={0.7}
      onPress={onPress}
      hitSlop={6}
      style={[styles.altCheck, checked && styles.altCheckDone]}
    >
      <Text style={[styles.altCheckMark, checked && styles.altCheckMarkDone]}>✓</Text>
    </TouchableOpacity>
  );
}

// ---------- Completion banner ----------

function CompletionBanner({ tier }: { tier: 'none' | 'partial' | 'full' }) {
  const prevTier = useRef<'none' | 'partial' | 'full'>('none');
  // Full-reward animation: scale 0.92→1.0, opacity 0→1, pulse 1.0→1.04→1.0.
  const circleScale = useRef(new Animated.Value(0.92)).current;
  const circleOpacity = useRef(new Animated.Value(0)).current;
  const markOpacity = useRef(new Animated.Value(0)).current;
  const textOpacity = useRef(new Animated.Value(0)).current;
  const textTranslate = useRef(new Animated.Value(5)).current;

  useEffect(() => {
    if (tier === 'none') {
      prevTier.current = 'none';
      return;
    }
    const isFull = tier === 'full';
    const isUpgrade = prevTier.current !== tier;
    if (!isUpgrade) return;

    // Reset & play. Partial is text-only; full adds the check animation.
    textOpacity.setValue(0);
    textTranslate.setValue(5);
    if (isFull) {
      circleScale.setValue(0.92);
      circleOpacity.setValue(0);
      markOpacity.setValue(0);
      Animated.sequence([
        Animated.parallel([
          Animated.timing(circleScale, {
            toValue: 1.0,
            duration: 350,
            easing: Easing.out(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(circleOpacity, {
            toValue: 1,
            duration: 350,
            easing: Easing.out(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.sequence([
            Animated.delay(150),
            Animated.timing(markOpacity, {
              toValue: 1,
              duration: 220,
              useNativeDriver: true,
            }),
          ]),
          Animated.sequence([
            Animated.delay(200),
            Animated.parallel([
              Animated.timing(textOpacity, {
                toValue: 1,
                duration: 300,
                useNativeDriver: true,
              }),
              Animated.timing(textTranslate, {
                toValue: 0,
                duration: 300,
                useNativeDriver: true,
              }),
            ]),
          ]),
        ]),
        // Single pulse 1.0 → 1.04 → 1.0
        Animated.sequence([
          Animated.timing(circleScale, {
            toValue: 1.04,
            duration: 125,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(circleScale, {
            toValue: 1.0,
            duration: 125,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ]),
      ]).start();
    } else {
      // Partial: text fade only.
      Animated.parallel([
        Animated.timing(textOpacity, {
          toValue: 1,
          duration: 350,
          useNativeDriver: true,
        }),
        Animated.timing(textTranslate, {
          toValue: 0,
          duration: 350,
          useNativeDriver: true,
        }),
      ]).start();
    }
    prevTier.current = tier;
  }, [tier, circleScale, circleOpacity, markOpacity, textOpacity, textTranslate]);

  if (tier === 'none') return null;

  const isFull = tier === 'full';
  return (
    <View
      style={[
        styles.banner,
        isFull
          ? {
              backgroundColor: C.BANNER_FULL_BG,
              borderColor: C.BANNER_FULL_BORDER,
            }
          : {
              backgroundColor: C.BANNER_PARTIAL_BG,
              borderColor: C.BANNER_PARTIAL_BORDER,
            },
      ]}
    >
      {isFull && (
        <Animated.View
          style={[
            styles.bannerCheck,
            {
              opacity: circleOpacity,
              transform: [{ scale: circleScale }],
            },
          ]}
        >
          <Animated.Text style={[styles.bannerCheckMark, { opacity: markOpacity }]}>
            ✓
          </Animated.Text>
        </Animated.View>
      )}
      <Animated.View
        style={{
          opacity: textOpacity,
          transform: [{ translateY: textTranslate }],
          flex: 1,
        }}
      >
        <Text
          style={[
            styles.bannerTitle,
            {
              color: isFull ? C.BANNER_FULL_TITLE : C.BANNER_PARTIAL_TITLE,
            },
          ]}
        >
          {isFull ? 'All done for today.' : 'Nice work today.'}
        </Text>
        {isFull && (
          <Text style={[styles.bannerSub, { color: C.BANNER_FULL_SUB }]}>
            Great work.
          </Text>
        )}
      </Animated.View>
    </View>
  );
}

// ---------- Styles ----------

const styles = StyleSheet.create({
  sectionLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#666',
    letterSpacing: 0.88, // 0.08em × 11
    textTransform: 'uppercase',
    paddingBottom: 8,
  },
  tile: {
    backgroundColor: C.CARD_BG,
    borderWidth: 0.5,
    borderColor: C.BORDER,
    borderRadius: 18,
    overflow: 'hidden',
    marginBottom: 10,
  },
  row: {
    paddingHorizontal: 14,
    paddingTop: 13,
    paddingBottom: 10,
  },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  cat: {
    fontSize: 11,
    color: C.CAT,
    fontWeight: '600',
    minWidth: 62,
    letterSpacing: 0.2,
    marginRight: 10,
  },
  label: {
    fontSize: 13,
    color: C.LABEL_DEFAULT,
    fontWeight: '500',
    flex: 1,
    marginRight: 10,
  },
  labelDone: {
    color: C.DONE_GREEN,
    textDecorationLine: 'line-through',
    textDecorationColor: C.DONE_GREEN,
  },
  labelSkipped: {
    color: C.SKIPPED_LABEL,
    textDecorationLine: 'line-through',
  },
  check: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1.5,
    borderColor: C.CHECK_BORDER,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  checkDone: {
    backgroundColor: C.DONE_BG,
    borderColor: C.DONE_GREEN,
  },
  checkMark: {
    color: '#444',
    fontSize: 13,
    fontWeight: '700',
  },
  checkMarkDone: {
    color: C.DONE_GREEN,
  },
  bottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 7,
    paddingLeft: 72,
  },
  moreBtn: {
    fontSize: 11,
    color: C.BLUE,
  },
  skipBtn: {
    fontSize: 11,
    color: C.SKIP,
  },
  skipBtnActive: {
    color: C.SKIP_ACTIVE,
  },
  altDivider: {
    height: 0.5,
    backgroundColor: C.BORDER_SOFT,
    marginLeft: 72,
    marginTop: 6,
  },
  altRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 7,
    paddingLeft: 72,
  },
  altLabel: {
    fontSize: 12,
    color: C.LABEL_ALT,
    flex: 1,
    marginRight: 8,
  },
  altLabelDone: {
    color: C.DONE_GREEN,
    textDecorationLine: 'line-through',
    textDecorationColor: C.DONE_GREEN,
  },
  altLabelSkipped: {
    color: C.SKIPPED_ALT_LABEL,
    textDecorationLine: 'line-through',
  },
  altCheck: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: C.ALT_CHECK_BORDER,
    alignItems: 'center',
    justifyContent: 'center',
  },
  altCheckDone: {
    backgroundColor: C.DONE_BG,
    borderColor: C.DONE_GREEN,
  },
  altCheckMark: {
    fontSize: 10,
    color: '#333',
    fontWeight: '700',
  },
  altCheckMarkDone: {
    color: C.DONE_GREEN,
  },
  altSkip: {
    fontSize: 10,
    color: C.ALT_CHECK_BORDER,
    paddingLeft: 6,
  },
  altSkipActive: {
    color: '#444',
  },
  // Why button sits flush inside the tile, separated from the action row
  // by a thin top border. No own background, no rounding (tile clips it).
  whyBtn: {
    borderTopWidth: 0.5,
    borderTopColor: C.BORDER_SOFT,
    paddingTop: 10,
    paddingBottom: 8,
    paddingHorizontal: 14,
    alignItems: 'center',
  },
  whyBtnText: {
    fontSize: 11,
    color: '#555',
  },
  questLink: {
    borderTopWidth: 0.5,
    borderTopColor: C.BORDER_SOFT,
    paddingTop: 10,
    paddingBottom: 8,
    paddingHorizontal: 14,
    alignItems: 'center',
  },
  questLinkText: {
    fontSize: 11,
    color: C.BLUE,
    fontWeight: '500',
  },
  whyDrawer: {
    backgroundColor: C.WHY_BG,
    borderTopWidth: 0.5,
    borderTopColor: C.WHY_BG_BORDER,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  whyIntro: {
    fontSize: 12,
    color: C.WHY_TEXT,
    lineHeight: 19,
  },
  whyBullets: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 0.5,
    borderTopColor: C.WHY_BG_BORDER,
    gap: 8,
  },
  whyBullet: {
    fontSize: 11,
    color: C.WHY_BULLET,
    lineHeight: 16,
  },
  whyBulletTitle: {
    fontWeight: '700',
    color: C.WHY_BULLET_TITLE,
  },
  driverChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    marginTop: 10,
    gap: 6,
  },
  driverChipsLabel: {
    fontSize: 11,
    color: C.WHY_BULLET,
  },
  driverChip: {
    backgroundColor: '#1a1a35',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderWidth: 0.5,
    borderColor: '#2a2a4a',
  },
  driverChipText: {
    fontSize: 11,
    color: C.WHY_BULLET_TITLE,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 18,
    borderWidth: 0.5,
    marginBottom: 10,
  },
  bannerCheck: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: C.BANNER_FULL_TITLE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bannerCheckMark: {
    color: C.BANNER_FULL_TITLE,
    fontSize: 16,
    fontWeight: '700',
  },
  bannerTitle: {
    fontSize: 14,
    fontWeight: '600',
  },
  bannerSub: {
    fontSize: 12,
    marginTop: 2,
  },
});
