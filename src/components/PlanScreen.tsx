/**
 * Plan Screen — Full view on tap
 * Today, This Week, Last Week, Edit Plan, Reminders
 * @see docs/majestic-adaptive-plan-spec-v1.md Section 9
 */

import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Modal,
  TouchableOpacity,
  Pressable,
} from 'react-native';

const HORIZONTAL_PADDING = 16;
import { HEALTH_COLORS, CARD_BORDER } from '../constants/healthConstants';

/** iOS-style pill toggle — controllable hitbox, no native Switch quirks */
const Toggle = ({
  value,
  onChange,
}: {
  value: boolean;
  onChange: (v: boolean) => void;
}) => (
  <Pressable
    onPress={() => onChange(!value)}
    hitSlop={12}
    accessibilityRole="switch"
    accessibilityState={{ checked: value }}
    style={{
      width: 44,
      height: 26,
      borderRadius: 13,
      backgroundColor: value ? '#34C759' : '#E5E5EA',
      padding: 3,
      justifyContent: 'center',
    }}
  >
    <View
      style={{
        width: 20,
        height: 20,
        borderRadius: 10,
        backgroundColor: 'white',
        transform: [{ translateX: value ? 18 : 0 }],
      }}
    />
  </Pressable>
);
import Button from './ui/Button';
import type { PlanId, CompletedMinutes, DailyTargets, WeeklyTargets } from '../types/plan';
import type { PlanDerivedData } from '../hooks/usePlan';
import EditPlanScreen from './EditPlanScreen';

const PLAN_LABELS: Record<PlanId, string> = {
  feel_better: 'Feel Better',
  improve_cardio: 'Improve Cardio Fitness',
  get_stronger: 'Get Stronger',
};

const CATEGORY_LABELS: { key: keyof CompletedMinutes; label: string }[] = [
  { key: 'zone1', label: 'Zone 1' },
  { key: 'zones2to3', label: 'Zones 2–3' },
  { key: 'zones4to5', label: 'Zones 4–5' },
  { key: 'strength', label: 'Strength' },
];

const formatSteps = (n: number): string => n.toLocaleString('en-US');

interface PlanScreenProps {
  visible: boolean;
  onClose: () => void;
  planId: PlanId;
  planState: { userHasOverridden?: boolean } | null;
  zoneData: PlanDerivedData | null;
  onSavePlan: (planId: PlanId, weeklyTargets: WeeklyTargets, options?: { userHasOverridden?: boolean }) => Promise<void>;
  getRecommendedTargets: (planId: PlanId) => WeeklyTargets;
  resetToRecommended: () => Promise<void>;
  onRefetch?: () => Promise<void>;
}

const PlanScreen: React.FC<PlanScreenProps> = ({
  visible,
  onClose,
  planId,
  planState,
  zoneData,
  onSavePlan,
  getRecommendedTargets,
  resetToRecommended,
  onRefetch,
}) => {
  const [showEditPlan, setShowEditPlan] = useState(false);

  useEffect(() => {
    if (visible && onRefetch) onRefetch();
  }, [visible, onRefetch]);
  const [remindersOn, setRemindersOn] = useState(false);
  const [morningOn, setMorningOn] = useState(true);
  const [middayOn, setMiddayOn] = useState(false);
  const [eveningOn, setEveningOn] = useState(false);

  if (!zoneData) {
    return (
      <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
        <View style={styles.modalContainer}>
          <View style={styles.header}>
            <Button title="Done" variant="secondary" onPress={onClose} />
          </View>
          <View style={styles.loading}>
            <Text style={styles.loadingText}>Loading plan...</Text>
          </View>
        </View>
      </Modal>
    );
  }

  const {
    todayPlanned,
    todayCompleted,
    progressTodayPct,
    thisWeekCompleted,
    thisWeekTarget,
    thisWeekStatus,
    lastWeekCompleted,
    lastWeekStatus,
    stepsToday,
    stepsThisWeek,
    stepsLastWeek,
    stepsTargetWeekly,
    stepsTargetDaily,
    stepsDataAvailable,
    stepsFourWeekAverage,
  } = zoneData;

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      <View style={styles.modalContainer}>
        <View style={styles.header}>
          <Text style={styles.screenTitle}>Plan</Text>
          <Button title="Done" variant="secondary" onPress={onClose} />
        </View>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* Plan selector */}
          <View style={styles.planSelector}>
            <View style={styles.planChips}>
              {(['feel_better', 'improve_cardio', 'get_stronger'] as PlanId[]).map((id) => (
                <TouchableOpacity
                  key={id}
                  style={[styles.planChip, planId === id && styles.planChipActive]}
                  onPress={() => planId !== id && onSavePlan(id, getRecommendedTargets(id), { userHasOverridden: false })}
                >
                  <Text style={[styles.planChipText, planId === id && styles.planChipTextActive]}>
                    {PLAN_LABELS[id]}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Today */}
          <View style={[styles.section, styles.sectionFirst]}>
            <Text style={styles.sectionTitle}>Today</Text>
            {CATEGORY_LABELS.map(({ key, label }) => {
              const planned = todayPlanned[key];
              if (planned <= 0) return null;
              const completed = todayCompleted[key];
              const fillPct = planned > 0 ? Math.min(100, (completed / planned) * 100) : 0;
              return (
                <View key={key} style={styles.weekRow}>
                  <View style={styles.categoryRow}>
                    <Text style={styles.categoryLabel}>{label}</Text>
                    <Text style={styles.categoryValue}>{Math.round(completed)} / {planned} min</Text>
                  </View>
                  <View style={styles.barTrack}>
                    <View style={[styles.barFill, { width: `${fillPct}%` }]} />
                  </View>
                </View>
              );
            })}
            {stepsTargetWeekly > 0 && stepsDataAvailable && (
              <View style={styles.weekRow}>
                <View style={styles.categoryRow}>
                  <Text style={styles.categoryLabel}>Steps</Text>
                  <Text style={styles.categoryValue}>
                    {stepsDataAvailable
                      ? `${formatSteps(stepsToday)} / ${formatSteps(stepsTargetDaily)}`
                      : 'Unavailable —'}
                  </Text>
                </View>
                {stepsDataAvailable && (
                  <View style={styles.barTrack}>
                    <View
                      style={[
                        styles.barFill,
                        {
                          width: `${Math.min(100, (stepsToday / stepsTargetDaily) * 100)}%`,
                        },
                      ]}
                    />
                  </View>
                )}
              </View>
            )}
            <View style={styles.progressRow}>
              <Text style={styles.progressLabel}>Progress Today</Text>
              <Text style={styles.progressValue}>{Math.round(progressTodayPct)}%</Text>
            </View>
            <Text style={styles.progressCaption}>Daily training minutes adjust based on Readiness; steps stay at weekly ÷ 7.</Text>
          </View>

          {/* This Week */}
          <View style={styles.section}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitle}>This Week</Text>
              {thisWeekStatus && (
                <Text style={styles.statusInline}>
                  {' · '}{thisWeekStatus === 'ahead' ? 'Ahead' : thisWeekStatus === 'behind' ? 'Behind' : 'On track'}
                </Text>
              )}
            </View>
            {CATEGORY_LABELS.map(({ key, label }) => {
              const target = thisWeekTarget[key];
              if (target <= 0) return null;
              const completed = thisWeekCompleted[key];
              const fillPct = target > 0 ? Math.min(100, (completed / target) * 100) : 0;
              return (
                <View key={key} style={styles.weekRow}>
                  <Text style={styles.categoryLabel}>{label}</Text>
                  <Text style={styles.categoryValue}>{Math.round(completed)} / {target} min</Text>
                  <View style={styles.barTrack}>
                    <View style={[styles.barFill, { width: `${fillPct}%` }]} />
                  </View>
                </View>
              );
            })}
            {stepsTargetWeekly > 0 && stepsDataAvailable && (
              <View style={styles.weekRow}>
                <Text style={styles.categoryLabel}>Steps</Text>
                <Text style={styles.categoryValue}>
                  {stepsDataAvailable
                    ? `${formatSteps(stepsThisWeek)} / ${formatSteps(stepsTargetWeekly)}`
                    : 'Unavailable —'}
                </Text>
                {stepsDataAvailable && (
                  <View style={styles.barTrack}>
                    <View
                      style={[
                        styles.barFill,
                        {
                          width: `${Math.min(100, (stepsThisWeek / stepsTargetWeekly) * 100)}%`,
                        },
                      ]}
                    />
                  </View>
                )}
              </View>
            )}
          </View>

          {/* Last Week */}
          <View style={styles.section}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitle}>Last Week</Text>
              {lastWeekStatus && (
                <Text style={styles.statusInline}>
                  {' · '}{lastWeekStatus === 'above_target' ? 'Above Target' : lastWeekStatus === 'slightly_under' ? 'Slightly Under Target' : 'On Target'}
                </Text>
              )}
            </View>
            {CATEGORY_LABELS.map(({ key, label }) => {
              const target = thisWeekTarget[key];
              if (target <= 0) return null;
              const completed = lastWeekCompleted[key];
              const fillPct = target > 0 ? Math.min(100, (completed / target) * 100) : 0;
              return (
                <View key={key} style={styles.weekRow}>
                  <Text style={styles.categoryLabel}>{label}</Text>
                  <Text style={styles.categoryValue}>{Math.round(completed)} / {target} min</Text>
                  <View style={styles.barTrack}>
                    <View style={[styles.barFill, { width: `${fillPct}%` }]} />
                  </View>
                </View>
              );
            })}
            {stepsTargetWeekly > 0 && stepsDataAvailable && (
              <View style={styles.weekRow}>
                <Text style={styles.categoryLabel}>Steps</Text>
                <Text style={styles.categoryValue}>
                  {stepsDataAvailable
                    ? `${formatSteps(stepsLastWeek)} / ${formatSteps(stepsTargetWeekly)}`
                    : 'Unavailable —'}
                </Text>
                {stepsDataAvailable && (
                  <View style={styles.barTrack}>
                    <View
                      style={[
                        styles.barFill,
                        {
                          width: `${Math.min(100, (stepsLastWeek / stepsTargetWeekly) * 100)}%`,
                        },
                      ]}
                    />
                  </View>
                )}
              </View>
            )}
          </View>

          {/* Edit Plan */}
          <View style={styles.section}>
            <Button title="Edit Plan" variant="primary" onPress={() => setShowEditPlan(true)} />
          </View>

          {/* Reminders (inside ScrollView) */}
          <View style={styles.remindersSection}>
          <Pressable style={styles.remindersHeaderRow} onPress={() => setRemindersOn((v) => !v)}>
            <Text style={styles.sectionTitle}>Reminders</Text>
            <Toggle value={remindersOn} onChange={setRemindersOn} />
          </Pressable>
            {remindersOn && (
              <>
                <Text style={styles.reminderHelper}>Get reminders for today's plan</Text>
                <Pressable style={styles.reminderRow} onPress={() => setMorningOn((v) => !v)}>
                  <Text style={styles.reminderLabel}>Morning (8–10am)</Text>
                  <Toggle value={morningOn} onChange={setMorningOn} />
                </Pressable>
                <Pressable style={styles.reminderRow} onPress={() => setMiddayOn((v) => !v)}>
                  <Text style={styles.reminderLabel}>Midday (12–2pm)</Text>
                  <Toggle value={middayOn} onChange={setMiddayOn} />
                </Pressable>
              <Pressable style={styles.reminderRow} onPress={() => setEveningOn((v) => !v)}>
                  <Text style={styles.reminderLabel}>Evening (5–7pm)</Text>
                  <Toggle value={eveningOn} onChange={setEveningOn} />
                </Pressable>
            </>
            )}
          </View>
        </ScrollView>
      </View>

      <EditPlanScreen
        visible={showEditPlan}
        onClose={() => setShowEditPlan(false)}
        planId={planId}
        weeklyTargets={thisWeekTarget}
        fourWeekAverage={zoneData.fourWeekAverage}
        stepsFourWeekAverage={zoneData.stepsFourWeekAverage}
        stepsDataAvailable={zoneData.stepsDataAvailable}
        getRecommendedTargets={getRecommendedTargets}
        resetToRecommended={resetToRecommended}
        userHasOverridden={planState?.userHasOverridden}
        onSave={(planId, targets) => onSavePlan(planId, targets, { userHasOverridden: true })}
      />
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalContainer: {
    flex: 1,
    backgroundColor: '#0D0D0F',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: HORIZONTAL_PADDING,
    paddingTop: 60,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: CARD_BORDER.borderColor,
  },
  screenTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: HORIZONTAL_PADDING, paddingTop: 20, paddingBottom: 40 },
  loading: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 16,
  },
  planSelector: {
    marginBottom: 24,
  },
  helperText: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.7)',
    marginBottom: 12,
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
  section: {
    marginTop: 28,
    marginBottom: 12,
  },
  sectionFirst: {
    marginTop: 16,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#FFFFFF',
    marginBottom: 12,
  },
  sectionSubtitle: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.6)',
    marginBottom: 12,
  },
  categoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
    gap: 12,
  },
  categoryLabel: {
    fontSize: 14,
    color: '#FFFFFF',
    width: 90,
  },
  categoryValue: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.9)',
    flex: 1,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    marginBottom: 4,
    gap: 6,
  },
  progressLabel: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.6)',
  },
  progressValue: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  progressCaption: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.5)',
  },
  weekRow: {
    marginBottom: 10,
  },
  barTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.15)',
    marginTop: 4,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 3,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  statusInline: {
    fontSize: 15,
    fontWeight: '500',
    color: 'rgba(255,255,255,0.75)',
  },
  reminderHelper: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.6)',
    marginBottom: 12,
  },
  remindersSection: {
    paddingBottom: 32,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.08)',
    flexShrink: 0,
  },
  remindersHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    width: '100%',
  },
  reminderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
  },
  reminderLabel: {
    fontSize: 15,
    marginRight: 16,
    flexShrink: 1,
    color: '#FFFFFF',
  },
});

export default PlanScreen;
