import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Radii, Spacing, Typography } from '../constants/designTokens';
import { useDailyPlan } from '../hooks/useDailyPlan';
import { useHealthProfile } from '../hooks/useHealthProfile';
import MicroActionsSection from './dailyPlan/MicroActionsSection';
import FullHealthPlan from './dailyPlan/FullHealthPlan';
import { buildMicroActions } from '../services/MicroActionSelector';
import {
  recordShownBatch,
  recordCompleted,
  recordSkipped,
  saveDailyBuild,
  loadDailyBuild,
} from '../utils/MicroActionStorage';
import type { BuildResult } from '../types/libraryAction';

interface Props {
  onBack: () => void;
  tabBarHeight: number;
}

export default function DailyPlanScreen({ onBack, tabBarHeight }: Props) {
  const insets = useSafeAreaInsets();
  const { plan, loading, generating, error, canGenerate, regenerate } = useDailyPlan();
  const { profile, loading: profileLoading } = useHealthProfile();

  // ── Library selection state ────────────────────────────────────────────
  const [buildResult, setBuildResult] = useState<BuildResult | null>(null);
  const [microActionsLoading, setMicroActionsLoading] = useState(false);
  const lastBuildKeyRef = useRef<string | null>(null);
  const shownKeyRef = useRef<string | null>(null);

  /**
   * Content-based profile key — stable across re-renders with same profile data.
   * 'unloaded' only while the profile fetch is in-flight (profileLoading===true).
   * If the fetch fails, profileLoading becomes false and key becomes 'null' so
   * the build proceeds with empty avoidIfTags rather than blocking forever.
   */
  const profileFilterKey = profileLoading
    ? 'unloaded'
    : profile
      ? JSON.stringify({
          pregnant:   profile.pregnant,
          conditions: profile.chronicConditions.map(c => c.conditionName.toLowerCase()).sort(),
          allergies:  profile.allergies.map(a => a.allergenName.toLowerCase()).sort(),
          meds:       profile.medications.map(m => m.medicationName.toLowerCase()).sort(),
          sex:        profile.sex,
          dob:        profile.dateOfBirth,
          alcohol:    profile.alcoholDrinksPerWeek ?? null,
          hbp:        profile.highBloodPressure ?? null,
        })
      : 'null'; // fetch settled but returned null (error / new user)

  useEffect(() => {
    if (!plan) return;
    // Hold until profile is no longer actively loading — prevents transient
    // display of actions contraindicated for the user's conditions.
    if (profileFilterKey === 'unloaded') return;

    // buildKey is keyed to date + profile state only (not planRev).
    // Micro-actions are day-locked: regenerating the health plan mid-day
    // does not shuffle the actions. A meaningful profile change (e.g. adding
    // a condition) changes profileFilterKey → new buildKey → cache miss → rebuild.
    const buildKey = `${plan.plan_date}_${profileFilterKey}`;
    if (lastBuildKeyRef.current === buildKey && buildResult) return; // idempotent
    lastBuildKeyRef.current = buildKey;

    let cancelled = false;

    // Cache-first: check AsyncStorage before running the full selection algorithm.
    // No spinner on a cache hit — the result loads fast enough to skip it.
    loadDailyBuild(buildKey).then(async cached => {
      if (cancelled) return;

      if (cached) {
        // recordShownBatch was already called when this build was first created.
        setBuildResult(cached as BuildResult);
        return;
      }

      // Cache miss → run full build
      setMicroActionsLoading(true);

      let result: BuildResult;
      try {
        result = await buildMicroActions(plan, profile ?? null);
      } catch (e) {
        if (!cancelled) setMicroActionsLoading(false);
        console.warn('[DailyPlanScreen] buildMicroActions failed:', e);
        return;
      }

      if (cancelled) return;

      // Record shown BEFORE rendering so recordSkipped / recordCompleted
      // never read from unwritten ActionRecords.
      // shownKey includes profileFilterKey: a profile change causes a new build
      // with different actions that must be recorded separately.
      // recordShownCore is idempotent so shared actions are not double-written.
      const shownKey = buildKey;
      if (shownKeyRef.current !== shownKey) {
        shownKeyRef.current = shownKey;
        await recordShownBatch(result.selectedMeta);
      }

      // Persist so re-opens and navigations on the same day are instant.
      await saveDailyBuild(buildKey, result);

      if (cancelled) return;
      setBuildResult(result);
      setMicroActionsLoading(false);
    }).catch(e => {
      if (!cancelled) setMicroActionsLoading(false);
      console.warn('[DailyPlanScreen] build cache/load failed:', e);
    });

    return () => { cancelled = true; };
  }, [plan?.plan_date, profileFilterKey]);

  const regenDisabled = generating || loading || !canGenerate;

  return (
    <View style={[styles.root, { backgroundColor: Colors.BG_PRIMARY }]}>
      <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
        <TouchableOpacity onPress={onBack} style={styles.backBtn} activeOpacity={0.7}>
          <Text style={styles.backChevron}>‹</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Daily Plan</Text>
        <TouchableOpacity
          onPress={regenerate}
          style={styles.regenBtn}
          activeOpacity={0.7}
          disabled={regenDisabled}
        >
          <Text style={[styles.regenText, regenDisabled && { opacity: 0.4 }]}>
            {generating ? '…' : '↻'}
          </Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: Spacing.H_MARGIN,
          paddingTop: 10,
          paddingBottom: tabBarHeight + 20,
        }}
        showsVerticalScrollIndicator={false}
      >
        {loading && (
          <View style={styles.centerState}>
            <ActivityIndicator color={Colors.BLUE} />
            <Text style={styles.stateText}>Loading your plan…</Text>
          </View>
        )}

        {!loading && error && plan && (
          <View style={styles.errorBanner}>
            <Text style={styles.errorBannerText}>{error}</Text>
          </View>
        )}

        {!loading && error && !plan && (
          <View style={styles.centerState}>
            <Text style={styles.errorText}>{error}</Text>
            <TouchableOpacity style={styles.retryBtn} onPress={regenerate}>
              <Text style={styles.retryText}>Try again</Text>
            </TouchableOpacity>
          </View>
        )}

        {!loading && !error && !plan && (
          <View style={styles.centerState}>
            <Text style={styles.stateText}>No plan yet.</Text>
            <TouchableOpacity style={styles.retryBtn} onPress={regenerate}>
              <Text style={styles.retryText}>
                {generating ? 'Generating…' : 'Generate plan'}
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {!loading && plan && (
          <>
            {microActionsLoading && !buildResult && (
              <View style={styles.microActionsLoader}>
                <ActivityIndicator color={Colors.BLUE} size="small" />
              </View>
            )}

            {buildResult && (
              <MicroActionsSection
                key={plan.plan_date}
                microActions={buildResult.microActions}
                onComplete={(actionId, tile, cadence, level) =>
                  recordCompleted(actionId, tile, cadence, level)
                }
                onSkip={(actionId, tile, subcategoryId) =>
                  recordSkipped(actionId, tile, subcategoryId)
                }
              />
            )}

            <FullHealthPlan plan={plan} />
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.H_MARGIN,
    paddingBottom: 10,
    borderBottomWidth: 0.5,
    borderBottomColor: Colors.BORDER_SUBTLE,
  },
  backBtn: {
    width: 36, height: 36, alignItems: 'center', justifyContent: 'center',
    marginLeft: -8,
  },
  backChevron: {
    color: Colors.TEXT_WHITE, fontSize: 30, lineHeight: 32, fontWeight: '300',
  },
  headerTitle: {
    flex: 1,
    color: Colors.TEXT_WHITE,
    fontSize: 17,
    fontWeight: '600',
    textAlign: 'center',
  },
  regenBtn: {
    width: 36, height: 36, alignItems: 'center', justifyContent: 'center',
    marginRight: -8,
  },
  regenText: { color: Colors.BLUE, fontSize: 20, fontWeight: '500' },
  sectionHeading: {
    color: Colors.TEXT_SECONDARY,
    fontSize: Typography.FONT_SECTION,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 10,
    marginTop: 4,
  },
  placeholderCard: {
    backgroundColor: Colors.BG_CARD,
    borderWidth: 0.5,
    borderColor: Colors.BORDER_DEFAULT,
    borderRadius: Radii.TILE,
    padding: 16,
    marginBottom: 12,
  },
  placeholderLabel: {
    color: Colors.TEXT_WHITE, fontSize: Typography.FONT_ITEM_TITLE, fontWeight: '600',
    marginBottom: 6,
  },
  placeholderBody: {
    color: Colors.TEXT_PRIMARY, fontSize: 13, lineHeight: 18,
  },
  placeholderDriver: {
    color: Colors.TEXT_SECONDARY, fontSize: 12, marginTop: 6, fontStyle: 'italic',
  },
  centerState: {
    alignItems: 'center', justifyContent: 'center', paddingVertical: 60, gap: 12,
  },
  stateText: { color: Colors.TEXT_SECONDARY, fontSize: 14 },
  errorText: { color: '#f87171', fontSize: 14, textAlign: 'center' },
  errorBanner: {
    backgroundColor: '#2a0e0e',
    borderWidth: 0.5,
    borderColor: '#3a1a1a',
    borderRadius: Radii.TILE,
    padding: 12,
    marginBottom: 12,
  },
  errorBannerText: { color: '#f87171', fontSize: 13 },
  retryBtn: {
    backgroundColor: '#0e1f3a',
    borderWidth: 0.5,
    borderColor: Colors.BORDER_BLUE,
    borderRadius: Radii.PILL,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  retryText: { color: Colors.BLUE, fontSize: 13, fontWeight: '600' },
  microActionsLoader: {
    alignItems: 'center',
    paddingVertical: 24,
  },
});
