/**
 * Edit Plan Screen — Steppers for weekly targets
 * @see docs/majestic-adaptive-plan-spec-v1.md Section 10
 */

import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import Button from './ui/Button';
import { HEALTH_COLORS, CARD_BORDER } from '../constants/healthConstants';
import {
  PlanId,
  WeeklyTargets,
  CompletedMinutes,
  PLAN_GUIDANCE,
  STEPS_TARGET_DEFAULT,
} from '../types/plan';

const STEP = 5;
const MIN = 0;
const MAX = 999;
const STEPS_STEP_DAILY = 1000; // steps per day per tap

function snapStepsPerDayToNearest1000(stepsPerDay: number, min: number, max: number): number {
  const snapped = Math.round(stepsPerDay / STEPS_STEP_DAILY) * STEPS_STEP_DAILY;
  return Math.max(min, Math.min(max, snapped));
}

const CATEGORY_KEYS: { key: keyof CompletedMinutes; label: string }[] = [
  { key: 'zone1', label: 'Zone 1' },
  { key: 'zones2to3', label: 'Zones 2–3' },
  { key: 'zones4to5', label: 'Zones 4–5' },
  { key: 'strength', label: 'Strength' },
];

const PLAN_LABELS_MAP: Record<PlanId, string> = {
  feel_better: 'Feel Better',
  improve_cardio: 'Improve Cardio Fitness',
  get_stronger: 'Get Stronger',
};

interface EditPlanScreenProps {
  visible: boolean;
  onClose: () => void;
  planId: PlanId;
  weeklyTargets: WeeklyTargets;
  fourWeekAverage: CompletedMinutes | null;
  stepsFourWeekAverage: number | null;
  stepsDataAvailable: boolean;
  getRecommendedTargets: (planId: PlanId) => WeeklyTargets;
  resetToRecommended: () => Promise<void>;
  userHasOverridden?: boolean;
  onSave: (planId: PlanId, weeklyTargets: WeeklyTargets) => Promise<void>;
}

const formatSteps = (n: number): string => n.toLocaleString('en-US');

const EditPlanScreen: React.FC<EditPlanScreenProps> = ({
  visible,
  onClose,
  planId,
  weeklyTargets,
  fourWeekAverage,
  stepsFourWeekAverage,
  stepsDataAvailable,
  getRecommendedTargets,
  resetToRecommended,
  userHasOverridden,
  onSave,
}) => {
  const [selectedPlanId, setSelectedPlanId] = useState<PlanId>(planId);
  const [targets, setTargets] = useState<WeeklyTargets>({ ...weeklyTargets });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (visible) {
      setSelectedPlanId(planId);
      setTargets({ ...weeklyTargets });
    }
  }, [visible, planId, weeklyTargets]);

  const clamp = (v: number) => Math.max(MIN, Math.min(MAX, Math.round(v / STEP) * STEP));

  const increment = (key: keyof CompletedMinutes) => {
    setTargets((prev) => ({
      ...prev,
      [key]: clamp(prev[key] + STEP),
    }));
  };

  const decrement = (key: keyof CompletedMinutes) => {
    setTargets((prev) => ({
      ...prev,
      [key]: clamp(prev[key] - STEP),
    }));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave(selectedPlanId, targets);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const guidance = PLAN_GUIDANCE[selectedPlanId];
  const stepsRange = guidance.steps;
  const recommended = getRecommendedTargets(selectedPlanId);
  const clampStepsPerDay = (v: number) =>
    Math.max(stepsRange.min, Math.min(stepsRange.max, Math.round(v / STEPS_STEP_DAILY) * STEPS_STEP_DAILY));
  const stepsIncrement = () => {
    setTargets((prev) => {
      const stepsPerDay = Math.round((prev.stepsPerWeek ?? STEPS_TARGET_DEFAULT) / 7);
      const next = clampStepsPerDay(stepsPerDay + STEPS_STEP_DAILY);
      return { ...prev, stepsPerWeek: next * 7 };
    });
  };
  const stepsDecrement = () => {
    setTargets((prev) => {
      const stepsPerDay = Math.round((prev.stepsPerWeek ?? STEPS_TARGET_DEFAULT) / 7);
      const next = clampStepsPerDay(stepsPerDay - STEPS_STEP_DAILY);
      return { ...prev, stepsPerWeek: next * 7 };
    });
  };

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Text style={styles.title}>Edit Plan</Text>
            <Button title="Cancel" variant="secondary" onPress={onClose} />
          </View>

          <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
            {/* Plan selector */}
            <View style={styles.planSection}>
              <Text style={styles.sectionLabel}>Plan</Text>
              <View style={styles.planChips}>
                {(['feel_better', 'improve_cardio', 'get_stronger'] as PlanId[]).map((id) => (
                  <TouchableOpacity
                    key={id}
                    style={[styles.planChip, selectedPlanId === id && styles.planChipActive]}
                    onPress={() => setSelectedPlanId(id)}
                  >
                    <Text style={[styles.planChipText, selectedPlanId === id && styles.planChipTextActive]}>
                      {PLAN_LABELS_MAP[id]}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* Steppers per category */}
            {CATEGORY_KEYS.map(({ key, label }) => {
              const range = guidance[key];
              const recent = fourWeekAverage ? Math.round(fourWeekAverage[key]) : null;
              return (
                <View key={key} style={styles.stepperSection}>
                  <Text style={styles.categoryLabel}>{label} (weekly)</Text>
                  <View style={styles.stepperRow}>
                    <TouchableOpacity style={styles.stepperBtn} onPress={() => decrement(key)}>
                      <Text style={styles.stepperBtnText}>−</Text>
                    </TouchableOpacity>
                    <Text style={styles.stepperValue}>{targets[key]} min / week</Text>
                    <TouchableOpacity style={styles.stepperBtn} onPress={() => increment(key)}>
                      <Text style={styles.stepperBtnText}>+</Text>
                    </TouchableOpacity>
                  </View>
                  <Text style={styles.guidanceText}>Typical for this plan: {range.min}–{range.max} min</Text>
                  <Text style={styles.recommendedText}>Recommended: {recommended[key]} min</Text>
                  {recent !== null && (
                    <Text style={styles.recentText}>Your recent average (4-week): {recent} min</Text>
                  )}
                </View>
              );
            })}

            {/* Steps (daily) */}
            <View style={styles.stepperSection}>
              <Text style={styles.categoryLabel}>Steps (daily)</Text>
              <View style={styles.stepperRow}>
                <TouchableOpacity style={styles.stepperBtn} onPress={stepsDecrement}>
                  <Text style={styles.stepperBtnText}>−</Text>
                </TouchableOpacity>
                <Text style={styles.stepperValue}>
                  {formatSteps(Math.round((targets.stepsPerWeek ?? STEPS_TARGET_DEFAULT) / 7))} steps / day
                </Text>
                <TouchableOpacity style={styles.stepperBtn} onPress={stepsIncrement}>
                  <Text style={styles.stepperBtnText}>+</Text>
                </TouchableOpacity>
              </View>
              <Text style={styles.guidanceText}>
                Typical for this plan: {formatSteps(stepsRange.min)}–{formatSteps(stepsRange.max)} steps/day
              </Text>
              <Text style={styles.recommendedText}>
                Recommended: {formatSteps(Math.round((recommended.stepsPerWeek ?? STEPS_TARGET_DEFAULT) / 7))} steps/day
              </Text>
              {stepsDataAvailable && stepsFourWeekAverage !== null ? (
                <Text style={styles.recentText}>
                  Your recent average: {formatSteps(Math.round(stepsFourWeekAverage / 7))} steps/day
                </Text>
              ) : (
                <Text style={styles.recentText}>Unavailable —</Text>
              )}
            </View>

            {userHasOverridden && (
              <View style={styles.resetRow}>
                <Button title="Reset to recommended" variant="secondary" onPress={() => resetToRecommended().then(onClose)} />
              </View>
            )}

            <Text style={styles.footer}>Your plan defines intent. Daily training minutes adapt with Readiness; steps stay fixed at weekly ÷ 7.</Text>
          </ScrollView>

          <View style={styles.footerBtn}>
            <Button title="Save" variant="primary" onPress={handleSave} disabled={saving} />
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#1A1A1D',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '85%',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: CARD_BORDER.borderColor,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  scroll: { maxHeight: 400 },
  scrollContent: { padding: 20, paddingBottom: 20 },
  planSection: {
    marginBottom: 24,
  },
  sectionLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
    marginBottom: 10,
  },
  planChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  planChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  planChipActive: {
    backgroundColor: HEALTH_COLORS.primary,
  },
  planChipText: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.9)',
  },
  planChipTextActive: {
    color: '#FFFFFF',
  },
  stepperSection: {
    marginBottom: 24,
  },
  categoryLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: '#FFFFFF',
    marginBottom: 8,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  stepperBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.15)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  stepperBtnText: {
    fontSize: 24,
    color: '#FFFFFF',
    fontWeight: '300',
  },
  stepperValue: {
    flex: 1,
    fontSize: 16,
    color: '#FFFFFF',
    textAlign: 'center',
  },
  guidanceText: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.6)',
    marginTop: 8,
  },
  recommendedText: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.85)',
    marginTop: 4,
  },
  resetRow: {
    marginTop: 16,
    marginBottom: 8,
  },
  recentText: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.5)',
    marginTop: 4,
  },
  footer: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.5)',
    lineHeight: 18,
    marginTop: 8,
  },
  footerBtn: {
    padding: 20,
    paddingBottom: 36,
    borderTopWidth: 1,
    borderTopColor: CARD_BORDER.borderColor,
  },
});

export default EditPlanScreen;
